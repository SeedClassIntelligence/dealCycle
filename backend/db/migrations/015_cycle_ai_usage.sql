-- ══════════════════════════════════════════════════════════════
-- Migration 015: Cycle AI OpenRouter ZDR Daily Usage & Step-Down
-- ══════════════════════════════════════════════════════════════

CREATE TABLE IF NOT EXISTS ai_usage_daily (
  user_id            TEXT NOT NULL,
  usage_date         DATE NOT NULL DEFAULT CURRENT_DATE,
  organization_id    TEXT,
  total_turns        INTEGER NOT NULL DEFAULT 0,
  premium_turns      INTEGER NOT NULL DEFAULT 0,
  estimated_cost_usd NUMERIC(10, 5) NOT NULL DEFAULT 0,
  updated_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, usage_date)
);

CREATE INDEX IF NOT EXISTS idx_ai_usage_daily_org
  ON ai_usage_daily (organization_id, usage_date DESC);
