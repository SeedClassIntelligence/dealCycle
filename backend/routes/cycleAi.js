// ══════════════════════════════════════════════════════════════
// backend/routes/cycleAi.js
// Cycle AI Assistant — SeedReflections e521570 Multi-Model Stack
// ══════════════════════════════════════════════════════════════
const express = require('express');
const router = express.Router();
const {
  LANES,
  CURATED_MODELS,
  TIER_LIMITS,
  ZDR_ENABLED,
  MONTHLY_BUDGET_USD,
  checkHostedAbuseGate,
  discoverLocalOllamaModels,
  callLocalOllama,
  checkRpmBurst,
  estimateCostUsd,
  getMonthlySpendUsd,
  getDailyUsage,
  recordDailyUsage,
  resolveRouteAndCallPlan,
  callOpenRouterWithFailover,
} = require('../services/cycleOpenRouter');

router.get('/models', async (req, res) => {
  const userId = req.user?.id || 'guest';
  const [usage, monthlySpendUsd, ollamaModels] = await Promise.all([
    getDailyUsage(userId),
    getMonthlySpendUsd(),
    discoverLocalOllamaModels(),
  ]);
  // Put locally installed Ollama models first when discovered, followed by Auto + Curated ZDR catalog
  const combinedModels =
    ollamaModels.length > 0
      ? [CURATED_MODELS[0], ...ollamaModels, ...CURATED_MODELS.slice(1)]
      : CURATED_MODELS;

  res.json({
    configured: Boolean(process.env.OPENROUTER_API_KEY) || ollamaModels.length > 0,
    zdr: ZDR_ENABLED,
    ollamaCount: ollamaModels.length,
    lanes: LANES,
    curatedModels: combinedModels,
    tierLimits: TIER_LIMITS,
    monthlyBudgetUsd: MONTHLY_BUDGET_USD,
    monthlySpendUsd,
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
    const isLocalOllama = Boolean(modelOverride && String(modelOverride).startsWith('ollama/'));
    const isByok = Boolean(byokKey && String(byokKey).trim()) || isLocalOllama;

    // 1. Narrow Hosted Hard-Red-Line Abuse Gate (before spending any credit; never logs raw prompt)
    const abuse = checkHostedAbuseGate(prompt, isLocalOllama);
    if (abuse.blocked) {
      return res.status(400).json({
        error: 'Request blocked by hosted safety policy.',
        category: abuse.category,
      });
    }

    const tierKey = ['free', 'pro', 'master'].includes(String(planTier).toLowerCase())
      ? String(planTier).toLowerCase()
      : 'pro';
    const limits = TIER_LIMITS[tierKey];
    const [dailyUsage, monthlySpendUsd] = await Promise.all([
      getDailyUsage(userId),
      isByok ? Promise.resolve(0) : getMonthlySpendUsd(),
    ]);

    // 2. Per-user throttling & fail-closed monthly USD budget cap (BYOK & local Ollama bypass)
    if (!isByok) {
      if (monthlySpendUsd >= MONTHLY_BUDGET_USD) {
        return res.status(429).json({
          error: `Monthly platform AI budget cap ($${MONTHLY_BUDGET_USD.toFixed(2)}) reached. Connect a BYOK OpenRouter key or local Ollama model to continue.`,
        });
      }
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

    const systemPrompt = [
      'You are Cycle, the built-in Real Estate Development AI Operating System assistant inside DealCycle (dealcycle.co).',
      'Answer concisely, accurately, and directly using the live PostgreSQL workspace context provided below.',
      'Never invent numbers not present in the context; flag missing items clearly.',
      contextSnapshot ? `\nLIVE WORKSPACE CONTEXT:\n${String(contextSnapshot).slice(0, 12000)}` : '',
    ]
      .filter(Boolean)
      .join('\n');

    const messages = [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: String(prompt).trim() },
    ];

    // 3a. Local Ollama ($0 offline inference)
    if (plan.isLocalOllama) {
      const ollamaName = String(plan.model).replace(/^ollama\//, '');
      const localRes = await callLocalOllama({ modelName: ollamaName, messages });
      if (!localRes.ok) {
        return res.status(502).json({ error: localRes.error, routing: plan });
      }
      return res.json({
        live: true,
        reply: localRes.content,
        routing: {
          lane: 'local',
          model: localRes.usedModel,
          fallbackModels: [],
          zdr: true,
          steppedDown: false,
          visionSubstituted: false,
          isByok: true,
        },
        usage: localRes.usage,
      });
    }

    // 3b. OpenRouter ZDR Hosted / Self-Hosted vLLM-SGLang Gateway
    const apiKey = byokKey && String(byokKey).trim()
      ? String(byokKey).trim()
      : (process.env.OPENROUTER_API_KEY || '').trim();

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
        hint: 'Set OPENROUTER_API_KEY in backend/.env (or run local Ollama) to stream live AI responses.',
      });
    }

    const result = await callOpenRouterWithFailover({
      apiKey,
      modelsChain: plan.modelsChain,
      messages,
    });

    if (!result.ok) {
      return res.status(502).json({
        error: `OpenRouter ZDR gateway error: ${result.error}`,
        routing: plan,
      });
    }

    const costUsd = estimateCostUsd(result.usedModel || plan.model, result.usage);
    if (!isByok) {
      await recordDailyUsage(userId, req.organizationId, plan.isPremium, costUsd);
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
        estimatedCostUsd: costUsd,
      },
      usage: result.usage,
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
