// ══════════════════════════════════════════════════════════════
// backend/routes/cycleAi.js
// Cycle AI Assistant — SeedReflections e521570 Multi-Model Stack
// ══════════════════════════════════════════════════════════════
const express = require('express');
const router = express.Router();
const { resolveEffectiveVisibility } = require('../middleware/visibility');
const {
  buildRoleFirewalledDossier,
  buildDeterministicDossierReply,
} = require('../services/dealContextAggregator');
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

// Live Role-Firewalled Deal-Wide Dossier inspection (shows which modules are loaded vs. redacted)
router.get('/dossier/:projectId', async (req, res, next) => {
  try {
    const policy = await resolveEffectiveVisibility(
      req.organizationId,
      req.authorization?.roleId,
      req.user?.email
    );
    const pid = req.params.projectId === 'auto' ? null : req.params.projectId;
    const dossier = await buildRoleFirewalledDossier({
      organizationId: req.organizationId,
      projectId: pid,
      policy,
    });
    res.json({
      roleId: policy.roleId,
      roleName: policy.roleName,
      project: dossier.project,
      includedModules: dossier.includedModules,
      lockedModules: dossier.lockedModules,
      mismatches: dossier.mismatches,
    });
  } catch (err) {
    next(err);
  }
});

router.post('/chat', async (req, res, next) => {
  try {
    const {
      prompt,
      projectId = null,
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

    const visPolicy = await resolveEffectiveVisibility(
      req.organizationId,
      req.authorization?.roleId,
      req.user?.email
    );
    const dossier = await buildRoleFirewalledDossier({
      organizationId: req.organizationId,
      projectId: projectId && projectId !== 'auto' ? String(projectId) : null,
      policy: visPolicy,
    });
    const dossierMeta = {
      project: dossier.project,
      includedModules: dossier.includedModules,
      lockedModules: dossier.lockedModules,
      mismatches: dossier.mismatches,
    };

    const lockedTopics = [];
    if (!visPolicy.isAdmin && visPolicy.fieldLocks) {
      if (!visPolicy.fieldLocks.canViewAcquisitionPrice) lockedTopics.push('acquisition/land purchase price');
      if (!visPolicy.fieldLocks.canViewDeveloperFee) lockedTopics.push('developer fees and sponsor equity waterfalls');
      if (!visPolicy.fieldLocks.canViewProFormaGap) lockedTopics.push('internal LIHTC pro forma assumptions and funding gaps');
      if (!visPolicy.fieldLocks.canViewBudgetsAndCOs) lockedTopics.push('project budgets, ACR lines, and change order dollars');
      if (!visPolicy.fieldLocks.canViewOtherContracts) lockedTopics.push('other vendors or partners contract values');
      if (!visPolicy.fieldLocks.canViewWorkforceCaseNotes) lockedTopics.push('CHW/resident workforce privacy case notes');
    }

    // Never trust unverified client financial snippets for restricted roles — only attach server-side firewalled dossier
    const safeClientNote =
      visPolicy.isAdmin && contextSnapshot ? `\nADDITIONAL ACTIVE SCREEN NOTE:\n${String(contextSnapshot).slice(0, 2000)}` : '';

    const systemPrompt = [
      'You are Cycle, the built-in Real Estate Development AI Operating System assistant inside DealCycle (dealcycle.co).',
      'Answer concisely, accurately, and directly using the live role-firewalled PostgreSQL deal dossier below.',
      'Cite concrete counts/codes (e.g., RFI-001, unit counts, parking stalls, capture dates). Never invent numbers not present in the dossier; flag mismatches and missing items clearly.',
      lockedTopics.length > 0
        ? `ROLE VISIBILITY FIREWALL (${visPolicy.roleName}): The following topics have been stripped and MUST NOT be disclosed, estimated, or reconstructed: ${lockedTopics.join(', ')}. If asked, explain politely that access is restricted by the organization's Developer Admin.`
        : '',
      `\nLIVE DEAL-WIDE POSTGRESQL DOSSIER:\n${dossier.text}`,
      safeClientNote,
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
        dossierMeta,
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
      const deterministicReply = buildDeterministicDossierReply(prompt, dossier, visPolicy);
      return res.json({
        live: false,
        reply: deterministicReply,
        dossierMeta,
        routing: {
          lane: plan.lane,
          model: plan.model,
          fallbackModels: plan.modelsChain,
          zdr: plan.zdr,
          steppedDown: plan.steppedDown,
          visionSubstituted: plan.visionSubstituted,
          isByok: plan.isByok,
        },
        hint: 'Answered from live role-firewalled PostgreSQL dossier. Add OPENROUTER_API_KEY (or local Ollama) for free-form LLM synthesis.',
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
      dossierMeta,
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

// In-memory cache for Neural TTS audio clips (avoids re-synthesizing identical page guides)
const ttsAudioCache = new Map();

// Studio Neural TTS (OpenAI gpt-4o-mini-tts / tts-1 or ElevenLabs — strictly MIT/Apache stack, zero GPL)
router.post('/tts', async (req, res) => {
  try {
    const text = String(req.body?.text || '').trim().slice(0, 1800);
    const voice = String(req.body?.voice || 'nova').trim();
    if (!text) return res.status(400).json({ error: 'Text is required.' });

    const cacheKey = `${voice}:${text}`;
    if (ttsAudioCache.has(cacheKey)) {
      res.setHeader('Content-Type', 'audio/mpeg');
      res.setHeader('X-TTS-Provider', 'cache');
      return res.send(ttsAudioCache.get(cacheKey));
    }

    const elevenKey = (process.env.ELEVENLABS_API_KEY || '').trim();
    const openaiKey = (process.env.OPENAI_API_KEY || '').trim();

    // 1. ElevenLabs Studio Neural Voice (if configured)
    if (elevenKey) {
      const voiceId = process.env.ELEVENLABS_VOICE_ID || '21m00Tcm4TlvDq8ikWAM'; // Rachel
      const elResp = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${voiceId}`, {
        method: 'POST',
        headers: {
          'xi-api-key': elevenKey,
          'Content-Type': 'application/json',
          Accept: 'audio/mpeg',
        },
        body: JSON.stringify({
          text,
          model_id: 'eleven_turbo_v2_5',
          voice_settings: { stability: 0.55, similarity_boost: 0.78 },
        }),
      });
      if (elResp.ok) {
        const buf = Buffer.from(await elResp.arrayBuffer());
        if (ttsAudioCache.size < 60) ttsAudioCache.set(cacheKey, buf);
        res.setHeader('Content-Type', 'audio/mpeg');
        res.setHeader('X-TTS-Provider', 'elevenlabs');
        return res.send(buf);
      }
    }

    // 2. OpenAI Studio Neural Voice (if configured)
    if (openaiKey) {
      const oResp = await fetch('https://api.openai.com/v1/audio/speech', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${openaiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model: 'tts-1',
          voice: ['alloy', 'echo', 'fable', 'onyx', 'nova', 'shimmer'].includes(voice) ? voice : 'nova',
          input: text,
        }),
      });
      if (oResp.ok) {
        const buf = Buffer.from(await oResp.arrayBuffer());
        if (ttsAudioCache.size < 60) ttsAudioCache.set(cacheKey, buf);
        res.setHeader('Content-Type', 'audio/mpeg');
        res.setHeader('X-TTS-Provider', 'openai');
        return res.send(buf);
      }
    }

    // 3. No cloud TTS key set — tell client cleanly to use enhanced Neural Browser Voice
    return res.status(204).end();
  } catch {
    return res.status(204).end();
  }
});

module.exports = router;
