// ══════════════════════════════════════════════════════════════
// backend/services/cycleOpenRouter.js
// Portable OpenRouter ZDR 4-Lane Multi-Model Auto-Router
// Strict ZDR (provider.zdr=true, data_collection="deny"),
// Vision Auto-Guard, Dual Failover, RPM + Daily Soft Step-Down
// ══════════════════════════════════════════════════════════════
const { query } = require('../db/pool');

const OPENROUTER_BASE_URL = (process.env.SEED_OPENROUTER_BASE_URL || 'https://openrouter.ai/api/v1').replace(/\/$/, '');
const ZDR_ENABLED = (process.env.SEED_OPENROUTER_ZDR || '1') !== '0';

const LANES = {
  fast: {
    lane: 'fast',
    purpose: 'Quick Q&A, triage, extraction, Free tier, soft step-down',
    primary: process.env.SEED_OPENROUTER_MODEL_FAST || 'z-ai/glm-5.3-flash',
    fallback: process.env.SEED_OPENROUTER_FALLBACK_FAST || 'deepseek/deepseek-v4.1-flash',
  },
  balanced: {
    lane: 'balanced',
    purpose: 'Everyday chat, tool loops, screenshots, long PDFs',
    primary: process.env.SEED_OPENROUTER_MODEL_BALANCED || 'openai/gpt-5.6-luna',
    fallback: process.env.SEED_OPENROUTER_FALLBACK_BALANCED || 'google/gemini-3.1-flash-lite',
  },
  coding: {
    lane: 'coding',
    purpose: 'Code, UI/web design, interactive HTML/React, SQL, debugging',
    primary: process.env.SEED_OPENROUTER_MODEL_CODING || 'openai/gpt-5.3-codex',
    fallback: process.env.SEED_OPENROUTER_FALLBACK_CODING || 'z-ai/glm-5.4',
  },
  reasoning: {
    lane: 'reasoning',
    purpose: 'Deep synthesis, strategy, audits, multi-doc briefs',
    primary: process.env.SEED_OPENROUTER_MODEL_REASONING || 'google/gemini-4-neon',
    fallback: process.env.SEED_OPENROUTER_FALLBACK_REASONING || 'anthropic/claude-sonnet-5.5',
  },
};

const CURATED_MODELS = [
  { id: 'auto', label: 'Auto · Best model per task (ZDR)', vision: true, inPer1M: 0, outPer1M: 0 },
  { id: 'google/gemini-4-neon', label: 'Gemini 4 Neon (1M ctx)', vision: true, inPer1M: 3.0, outPer1M: 15.0 },
  { id: 'google/gemini-4-hydrogen', label: 'Gemini 4 Hydrogen (1M ctx)', vision: true, inPer1M: 1.5, outPer1M: 7.5 },
  { id: 'anthropic/claude-sonnet-5.5', label: 'Claude Sonnet 5.5 (1M ctx)', vision: true, inPer1M: 2.0, outPer1M: 10.0 },
  { id: 'openai/gpt-5.3-codex', label: 'OpenAI GPT-5.3 Codex (400K ctx)', vision: true, inPer1M: 1.75, outPer1M: 14.0 },
  { id: 'openai/gpt-5.1-codex-mini', label: 'OpenAI GPT-5.1 Codex Mini (400K ctx)', vision: true, inPer1M: 0.25, outPer1M: 2.0 },
  { id: 'openai/gpt-5.6-luna', label: 'OpenAI GPT-5.6 Luna (1M ctx)', vision: true, inPer1M: 0.2, outPer1M: 1.2 },
  { id: 'z-ai/glm-5.4', label: 'GLM-5.4 (MIT, 1M ctx)', vision: true, inPer1M: 1.4, outPer1M: 4.4 },
  { id: 'deepseek/deepseek-v4-pro', label: 'DeepSeek V4 Pro (MIT, 1M ctx · Text)', vision: false, inPer1M: 0.89, outPer1M: 1.51 },
  { id: 'z-ai/glm-5.3-flash', label: 'GLM-5.3 Flash (MIT, 1M ctx)', vision: true, inPer1M: 0.04, outPer1M: 0.08 },
  { id: 'deepseek/deepseek-v4.1-flash', label: 'DeepSeek V4.1 Flash (1M ctx)', vision: false, inPer1M: 0.05, outPer1M: 0.48 },
];

const TEXT_ONLY_MODELS = new Set(['deepseek/deepseek-v4-pro', 'deepseek/deepseek-v4.1-flash']);

const TIER_LIMITS = {
  free: {
    rpm: Number(process.env.SEED_AI_RPM_FREE || 6),
    dailyTurns: Number(process.env.SEED_AI_DAILY_TURNS_FREE || 25),
    softPremiumDaily: Number(process.env.SEED_AI_SOFT_PREMIUM_FREE || 5),
  },
  pro: {
    rpm: Number(process.env.SEED_AI_RPM_PRO || 15),
    dailyTurns: Number(process.env.SEED_AI_DAILY_TURNS_PRO || 120),
    softPremiumDaily: Number(process.env.SEED_AI_SOFT_PREMIUM_PRO || 40),
  },
  master: {
    rpm: Number(process.env.SEED_AI_RPM_MASTER || 30),
    dailyTurns: Number(process.env.SEED_AI_DAILY_TURNS_MASTER || 300),
    softPremiumDaily: Number(process.env.SEED_AI_SOFT_PREMIUM_MASTER || 120),
  },
};

// In-memory sliding 60s window for RPM burst throttling
const rpmBuckets = new Map();

function checkRpmBurst(userId, maxRpm) {
  const now = Date.now();
  const windowStart = now - 60_000;
  const arr = (rpmBuckets.get(userId) || []).filter((ts) => ts > windowStart);
  if (arr.length >= maxRpm) {
    rpmBuckets.set(userId, arr);
    return { allowed: false, current: arr.length, limit: maxRpm };
  }
  arr.push(now);
  rpmBuckets.set(userId, arr);
  return { allowed: true, current: arr.length, limit: maxRpm };
}

// ── Task Classification Order: coding -> reasoning -> fast -> balanced ──
function classifyLane({ prompt = '', hasImages = false, attachedChars = 0, sourceCount = 0, activeSkill = '' }) {
  const p = String(prompt).toLowerCase();
  const skill = String(activeSkill).toLowerCase();

  // 1. Coding
  if (
    /cod(e|ing)|design|sql|ui|frontend|backend/.test(skill) ||
    /\b(code|sql|react|html|css|typescript|javascript|api|endpoint|debug|refactor|bug|query|schema|migration|webhook|json)\b/.test(p)
  ) {
    return 'coding';
  }

  // 2. Reasoning
  if (
    /strategy|research|audit|underwrit/.test(skill) ||
    sourceCount >= 2 ||
    attachedChars >= 14000 ||
    /\b(strategy|synthesize|synthesis|compare|comparison|audit|underwrite|feasibility|pro forma|lihtc|9%|4%|twin|capital stack|gap|sensitivity|brief|memorandum|lender|syndicator|risk|entitlement)\b/.test(p)
  ) {
    return 'reasoning';
  }

  // 3. Fast
  if (
    p.length <= 180 &&
    !hasImages &&
    attachedChars < 2500 &&
    !skill &&
    /\b(what|when|who|status|list|count|quick|summary|summarize|check|lookup|show|how many)\b/.test(p)
  ) {
    return 'fast';
  }

  // 4. Default balanced
  return 'balanced';
}

// ── Vision Auto-Guard ──────────────────────────────────────────
function applyVisionGuard(primaryModel, fallbackModels, hasImages) {
  if (!hasImages) {
    return { model: primaryModel, fallbacks: fallbackModels, visionSubstituted: false };
  }
  let model = primaryModel;
  let visionSubstituted = false;
  if (TEXT_ONLY_MODELS.has(model)) {
    model = 'google/gemini-4-neon';
    visionSubstituted = true;
  }
  const safeFallbacks = fallbackModels.filter((m) => !TEXT_ONLY_MODELS.has(m));
  if (!safeFallbacks.includes('z-ai/glm-5.3-flash')) {
    safeFallbacks.push('z-ai/glm-5.3-flash');
  }
  return { model, fallbacks: safeFallbacks, visionSubstituted };
}

async function getDailyUsage(userId) {
  try {
    const { rows } = await query(
      `SELECT total_turns, premium_turns, estimated_cost_usd
       FROM ai_usage_daily
       WHERE user_id = $1 AND usage_date = CURRENT_DATE`,
      [userId]
    );
    return rows[0] || { total_turns: 0, premium_turns: 0, estimated_cost_usd: 0 };
  } catch {
    return { total_turns: 0, premium_turns: 0, estimated_cost_usd: 0 };
  }
}

async function recordDailyUsage(userId, organizationId, isPremium, costUsd = 0) {
  try {
    await query(
      `INSERT INTO ai_usage_daily (user_id, usage_date, organization_id, total_turns, premium_turns, estimated_cost_usd, updated_at)
       VALUES ($1, CURRENT_DATE, $2, 1, $3, $4, NOW())
       ON CONFLICT (user_id, usage_date)
       DO UPDATE SET
         total_turns = ai_usage_daily.total_turns + 1,
         premium_turns = ai_usage_daily.premium_turns + $3,
         estimated_cost_usd = ai_usage_daily.estimated_cost_usd + $4,
         updated_at = NOW()`,
      [userId, organizationId || null, isPremium ? 1 : 0, Number(costUsd) || 0]
    );
  } catch {
    // non-fatal
  }
}

async function callOpenRouterWithFailover({ apiKey, modelsChain, messages }) {
  const retryableStatuses = new Set([429, 502, 503, 504]);
  let lastError = null;

  for (let i = 0; i < modelsChain.length; i++) {
    const currentModel = modelsChain[i];
    const remaining = modelsChain.slice(i);
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 35_000);
      const resp = await fetch(`${OPENROUTER_BASE_URL}/chat/completions`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
          'HTTP-Referer': process.env.DEALCYCLE_PUBLIC_URL || 'https://dealcycle.co',
          'X-Title': 'DealCycle',
        },
        body: JSON.stringify({
          model: currentModel,
          models: remaining,
          messages,
          stream: false,
          provider: ZDR_ENABLED
            ? { zdr: true, data_collection: 'deny' }
            : undefined,
        }),
        signal: controller.signal,
      });
      clearTimeout(timer);

      if (!resp.ok) {
        const errText = await resp.text().catch(() => '');
        lastError = `HTTP ${resp.status}: ${errText.slice(0, 200)}`;
        if (retryableStatuses.has(resp.status) && i < modelsChain.length - 1) {
          continue; // Client-side failover to next model
        }
        throw new Error(lastError);
      }

      const data = await resp.json();
      const content = data?.choices?.[0]?.message?.content || '';
      const usedModel = data?.model || currentModel;
      const usage = data?.usage || null;
      return { ok: true, content, usedModel, usage, failoverAttempts: i };
    } catch (err) {
      lastError = err?.message || 'OpenRouter network failure';
      if (i < modelsChain.length - 1) {
        continue;
      }
    }
  }

  return { ok: false, error: lastError || 'All OpenRouter ZDR models failed.' };
}

function resolveRouteAndCallPlan({
  prompt,
  modelOverride = 'auto',
  hasImages = false,
  attachedChars = 0,
  sourceCount = 0,
  activeSkill = '',
  planTier = 'pro',
  byokKey = '',
  dailyUsage = { total_turns: 0, premium_turns: 0 },
}) {
  const isByok = Boolean(byokKey && String(byokKey).trim());
  const tier = TIER_LIMITS[planTier] || TIER_LIMITS.pro;
  let lane = classifyLane({ prompt, hasImages, attachedChars, sourceCount, activeSkill });
  let steppedDown = false;

  const isDirectPick = modelOverride && modelOverride !== 'auto';
  const isPremiumLane = lane === 'coding' || lane === 'reasoning';

  // Graceful soft step-down for non-BYOK users once premium daily budget is reached
  if (!isByok && !isDirectPick && isPremiumLane && Number(dailyUsage.premium_turns || 0) >= tier.softPremiumDaily) {
    lane = 'fast';
    steppedDown = true;
  }

  const laneCfg = LANES[lane] || LANES.balanced;
  const rawPrimary = isDirectPick ? modelOverride : laneCfg.primary;
  const rawFallbacks = Array.from(
    new Set([rawPrimary, laneCfg.fallback, LANES.fast.primary].filter(Boolean))
  );

  const guarded = applyVisionGuard(rawPrimary, rawFallbacks, hasImages);
  const modelsChain = Array.from(new Set([guarded.model, ...guarded.fallbacks]));

  return {
    lane,
    model: guarded.model,
    modelsChain,
    zdr: ZDR_ENABLED,
    steppedDown,
    visionSubstituted: guarded.visionSubstituted,
    isByok,
    isPremium: lane === 'coding' || lane === 'reasoning',
  };
}

module.exports = {
  LANES,
  CURATED_MODELS,
  TIER_LIMITS,
  ZDR_ENABLED,
  checkRpmBurst,
  classifyLane,
  getDailyUsage,
  recordDailyUsage,
  resolveRouteAndCallPlan,
  callOpenRouterWithFailover,
};
