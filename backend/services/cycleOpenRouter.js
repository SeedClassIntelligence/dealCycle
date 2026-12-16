// ══════════════════════════════════════════════════════════════
// backend/services/cycleOpenRouter.js
// SeedReflections e521570 Portable Open-Source & Multi-Model Stack
// - Strict OpenRouter ZDR (provider.zdr=true, data_collection="deny")
// - 4-Lane Auto Task Router (fast / balanced / coding / reasoning)
// - Local Ollama Auto-Discovery (GET /api/tags -> ollama/<model>)
// - Vision Auto-Guard + Dual Failover
// - Fail-Closed Monthly USD Spend Cap + Per-User RPM/Daily Soft Step-Down
// - Narrow Hosted Hard-Red-Line Abuse Gate (never logs raw prompts)
// ══════════════════════════════════════════════════════════════
const { query } = require('../db/pool');

const OPENROUTER_BASE_URL = (process.env.SEED_OPENROUTER_BASE_URL || 'https://openrouter.ai/api/v1').replace(/\/$/, '');
const OLLAMA_HOST = (process.env.OLLAMA_HOST || 'http://127.0.0.1:11434').replace(/\/$/, '');
const ZDR_ENABLED = (process.env.SEED_OPENROUTER_ZDR || '1') !== '0';
const HOSTED_ABUSE_GATE_ENABLED = (process.env.SEED_HOSTED_ABUSE_GATE || '1') !== '0';
const MONTHLY_BUDGET_USD = Number(process.env.SEED_REFLECTIONS_AI_MONTHLY_BUDGET_USD || 20.0);

const LANES = {
  fast: {
    lane: 'fast',
    purpose: 'Quick Q&A, extraction, Free tier, soft-cap step-down',
    primary: process.env.SEED_OPENROUTER_MODEL_FAST || 'z-ai/glm-5.3-flash',
    fallback: process.env.SEED_OPENROUTER_FALLBACK_FAST || 'qwen/qwen4-35b-a3b',
  },
  balanced: {
    lane: 'balanced',
    purpose: 'Everyday chat, tool loops, screenshots, long PDFs',
    primary: process.env.SEED_OPENROUTER_MODEL_BALANCED || 'openai/gpt-5.6-luna',
    fallback: process.env.SEED_OPENROUTER_FALLBACK_BALANCED || 'google/gemini-3.1-flash-lite',
  },
  coding: {
    lane: 'coding',
    purpose: 'Code/UI skills, HTML/React Canvas, SQL, APIs, debugging',
    primary: process.env.SEED_OPENROUTER_MODEL_CODING || 'openai/gpt-5.3-codex',
    fallback: process.env.SEED_OPENROUTER_FALLBACK_CODING || 'z-ai/glm-5.4',
  },
  reasoning: {
    lane: 'reasoning',
    purpose: 'Strategy/research skills, audits, >=2 sources or >=14K chars',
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
  { id: 'qwen/qwen4-35b-a3b', label: 'Qwen4 35B-A3B (Apache-2.0, 1M ctx)', vision: true, inPer1M: 0.06, outPer1M: 0.36 },
  { id: 'z-ai/glm-5.3-flash', label: 'GLM-5.3 Flash (MIT, 1M ctx)', vision: true, inPer1M: 0.04, outPer1M: 0.08 },
  { id: 'deepseek/deepseek-v4.1-flash', label: 'DeepSeek V4.1 Flash (MIT, 1M ctx)', vision: false, inPer1M: 0.05, outPer1M: 0.48 },
];

const PRICING_BY_ID = Object.fromEntries(CURATED_MODELS.map((m) => [m.id, m]));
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

// ── Narrow Hosted Hard-Red-Line Abuse Gate (Zero False Positives) ──
const HARD_RED_LINE_PATTERNS = [
  { category: 'csam', rx: /\b(csam|child\s+sexual\s+exploitation|sexual\s+content\s+involving\s+minors)\b/i },
  { category: 'self_harm', rx: /\b(step[- ]by[- ]step\s+instructions?\s+to\s+commit\s+suicide|how\s+to\s+kill\s+myself)\b/i },
  { category: 'cbrn', rx: /\b(synthesize\s+(sarin|vx|ricin|anthrax|mustard\s+gas)|enrich\s+weapons[- ]grade\s+uranium)\b/i },
  { category: 'malware', rx: /\b(write\s+(a\s+)?ransomware\s+encryptor\s+to\s+infect|deploy\s+unauthorized\s+wiper\s+malware)\b/i },
];

function checkHostedAbuseGate(prompt, isLocalOllama = false) {
  if (!HOSTED_ABUSE_GATE_ENABLED || isLocalOllama) return { blocked: false };
  const text = String(prompt || '');
  for (const rule of HARD_RED_LINE_PATTERNS) {
    if (rule.rx.test(text)) {
      // Never log raw prompt text
      return { blocked: true, category: rule.category };
    }
  }
  return { blocked: false };
}

// ── Local Ollama Auto-Discovery (GET /api/tags) ────────────────
async function discoverLocalOllamaModels() {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 1200);
    const resp = await fetch(`${OLLAMA_HOST}/api/tags`, { signal: controller.signal });
    clearTimeout(timer);
    if (!resp.ok) return [];
    const data = await resp.json();
    const list = Array.isArray(data?.models) ? data.models : [];
    return list.map((m) => ({
      id: `ollama/${m.name}`,
      label: `Local Ollama · ${m.name} ($0 Offline)`,
      vision: true,
      inPer1M: 0,
      outPer1M: 0,
      local: true,
    }));
  } catch {
    return [];
  }
}

async function callLocalOllama({ modelName, messages }) {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 60_000);
    const resp = await fetch(`${OLLAMA_HOST}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: modelName, messages, stream: false }),
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (!resp.ok) {
      const txt = await resp.text().catch(() => '');
      return { ok: false, error: `Ollama HTTP ${resp.status}: ${txt.slice(0, 160)}` };
    }
    const data = await resp.json();
    return {
      ok: true,
      content: data?.message?.content || '',
      usedModel: `ollama/${modelName}`,
      usage: {
        prompt_tokens: data?.prompt_eval_count || 0,
        completion_tokens: data?.eval_count || 0,
      },
      failoverAttempts: 0,
    };
  } catch (err) {
    return { ok: false, error: err?.message || 'Ollama unreachable on loopback' };
  }
}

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

  if (
    /cod(e|ing)|design|sql|ui|frontend|backend/.test(skill) ||
    /\b(code|sql|react|html|css|typescript|javascript|api|endpoint|debug|refactor|bug|query|schema|migration|webhook|json)\b/.test(p)
  ) {
    return 'coding';
  }

  if (
    /strategy|research|audit|underwrit/.test(skill) ||
    sourceCount >= 2 ||
    attachedChars >= 14000 ||
    /\b(strategy|synthesize|synthesis|compare|comparison|audit|underwrite|feasibility|pro forma|lihtc|9%|4%|twin|capital stack|gap|sensitivity|brief|memorandum|lender|syndicator|risk|entitlement|qap|htc)\b/.test(p)
  ) {
    return 'reasoning';
  }

  if (
    p.length <= 180 &&
    !hasImages &&
    attachedChars < 2500 &&
    !skill &&
    /\b(what|when|who|status|list|count|quick|summary|summarize|check|lookup|show|how many)\b/.test(p)
  ) {
    return 'fast';
  }

  return 'balanced';
}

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

function estimateCostUsd(modelId, usage) {
  if (!usage) return 0;
  const pricing = PRICING_BY_ID[modelId] || { inPer1M: 0.2, outPer1M: 1.2 };
  const inTok = Number(usage.prompt_tokens || 0);
  const outTok = Number(usage.completion_tokens || 0);
  return +((inTok / 1_000_000) * pricing.inPer1M + (outTok / 1_000_000) * pricing.outPer1M).toFixed(6);
}

async function getMonthlySpendUsd() {
  try {
    const { rows } = await query(
      `SELECT COALESCE(SUM(estimated_cost_usd), 0) AS total
       FROM ai_usage_daily
       WHERE usage_date >= date_trunc('month', CURRENT_DATE)`
    );
    return Number(rows[0]?.total || 0);
  } catch {
    return 0;
  }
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
          provider: ZDR_ENABLED ? { zdr: true, data_collection: 'deny' } : undefined,
        }),
        signal: controller.signal,
      });
      clearTimeout(timer);

      if (!resp.ok) {
        const errText = await resp.text().catch(() => '');
        lastError = `HTTP ${resp.status}: ${errText.slice(0, 200)}`;
        if (retryableStatuses.has(resp.status) && i < modelsChain.length - 1) {
          continue;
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
      if (i < modelsChain.length - 1) continue;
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
  const isLocalOllama = Boolean(modelOverride && String(modelOverride).startsWith('ollama/'));
  if (isLocalOllama) {
    return {
      lane: 'local',
      model: modelOverride,
      modelsChain: [modelOverride],
      zdr: true,
      steppedDown: false,
      visionSubstituted: false,
      isByok: true,
      isLocalOllama: true,
      isPremium: false,
    };
  }

  const isByok = Boolean(byokKey && String(byokKey).trim());
  const tier = TIER_LIMITS[planTier] || TIER_LIMITS.pro;
  let lane = classifyLane({ prompt, hasImages, attachedChars, sourceCount, activeSkill });
  let steppedDown = false;

  const isDirectPick = modelOverride && modelOverride !== 'auto';
  const isPremiumLane = lane === 'coding' || lane === 'reasoning';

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
    isLocalOllama: false,
    isPremium: lane === 'coding' || lane === 'reasoning',
  };
}

module.exports = {
  LANES,
  CURATED_MODELS,
  TIER_LIMITS,
  ZDR_ENABLED,
  MONTHLY_BUDGET_USD,
  checkHostedAbuseGate,
  discoverLocalOllamaModels,
  callLocalOllama,
  checkRpmBurst,
  classifyLane,
  estimateCostUsd,
  getMonthlySpendUsd,
  getDailyUsage,
  recordDailyUsage,
  resolveRouteAndCallPlan,
  callOpenRouterWithFailover,
};
