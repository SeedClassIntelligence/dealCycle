// ══════════════════════════════════════════════════════════════
// backend/routes/cycleAi.js
// Cycle AI Assistant backed by Portable OpenRouter ZDR 4-Lane Router
// ══════════════════════════════════════════════════════════════
const express = require('express');
const router = express.Router();
const {
  LANES,
  CURATED_MODELS,
  TIER_LIMITS,
  ZDR_ENABLED,
  checkRpmBurst,
  getDailyUsage,
  recordDailyUsage,
  resolveRouteAndCallPlan,
  callOpenRouterWithFailover,
} = require('../services/cycleOpenRouter');

router.get('/models', async (req, res) => {
  const userId = req.user?.id || 'guest';
  const usage = await getDailyUsage(userId);
  res.json({
    configured: Boolean(process.env.OPENROUTER_API_KEY),
    zdr: ZDR_ENABLED,
    lanes: LANES,
    curatedModels: CURATED_MODELS,
    tierLimits: TIER_LIMITS,
    dailyUsage: usage,
  });
});

router.post('/chat', async (req, res, next) => {
  try {
    const {
      prompt,
      modelOverride = 'auto',
      hasImages = false,
      attachedChars = 0,
      sourceCount = 0,
      activeSkill = '',
      contextSnapshot = '',
      byokKey = '',
      planTier = 'pro',
    } = req.body || {};

    if (!prompt || !String(prompt).trim()) {
      return res.status(400).json({ error: 'Prompt is required.' });
    }

    const userId = req.user?.id || 'guest';
    const isByok = Boolean(byokKey && String(byokKey).trim());
    const tierKey = ['free', 'pro', 'master'].includes(String(planTier).toLowerCase())
      ? String(planTier).toLowerCase()
      : 'pro';
    const limits = TIER_LIMITS[tierKey];
    const dailyUsage = await getDailyUsage(userId);

    // Per-user throttling (BYOK skips platform throttling)
    if (!isByok) {
      const rpm = checkRpmBurst(userId, limits.rpm);
      if (!rpm.allowed) {
        return res.status(429).json({
          error: `Rate limit reached (${rpm.limit} requests/min on ${tierKey} tier). Please wait a few seconds.`,
        });
      }
      if (Number(dailyUsage.total_turns || 0) >= limits.dailyTurns) {
        return res.status(429).json({
          error: `Daily turn cap reached (${limits.dailyTurns} turns/day on ${tierKey} tier). Add a BYOK OpenRouter key or upgrade tier to continue.`,
        });
      }
    }

    const plan = resolveRouteAndCallPlan({
      prompt,
      modelOverride,
      hasImages,
      attachedChars,
      sourceCount,
      activeSkill,
      planTier: tierKey,
      byokKey,
      dailyUsage,
    });

    const apiKey = isByok ? String(byokKey).trim() : (process.env.OPENROUTER_API_KEY || '').trim();

    if (!apiKey) {
      return res.json({
        live: false,
        reply: null,
        routing: {
          lane: plan.lane,
          model: plan.model,
          fallbackModels: plan.modelsChain,
          zdr: plan.zdr,
          steppedDown: plan.steppedDown,
          visionSubstituted: plan.visionSubstituted,
          isByok: plan.isByok,
        },
        hint: 'Set OPENROUTER_API_KEY in backend/.env to stream live OpenRouter ZDR responses. Using local deterministic DealCycle intelligence in the meantime.',
      });
    }

    const systemPrompt = [
      'You are Cycle, the built-in Real Estate Development AI Operating System assistant inside DealCycle (dealcycle.co).',
      'Answer concisely, accurately, and directly using the live PostgreSQL workspace context provided below.',
      'Never invent numbers not present in the context; flag missing items clearly.',
      contextSnapshot ? `\nLIVE WORKSPACE CONTEXT:\n${String(contextSnapshot).slice(0, 12000)}` : '',
    ]
      .filter(Boolean)
      .join('\n');

    const result = await callOpenRouterWithFailover({
      apiKey,
      modelsChain: plan.modelsChain,
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: String(prompt).trim() },
      ],
    });

    if (!result.ok) {
      return res.status(502).json({
        error: `OpenRouter ZDR gateway error: ${result.error}`,
        routing: plan,
      });
    }

    if (!isByok) {
      await recordDailyUsage(userId, req.organizationId, plan.isPremium, 0);
    }

    res.json({
      live: true,
      reply: result.content,
      routing: {
        lane: plan.lane,
        model: result.usedModel || plan.model,
        fallbackModels: plan.modelsChain,
        zdr: plan.zdr,
        steppedDown: plan.steppedDown,
        visionSubstituted: plan.visionSubstituted,
        failoverAttempts: result.failoverAttempts || 0,
        isByok: plan.isByok,
      },
      usage: result.usage,
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
