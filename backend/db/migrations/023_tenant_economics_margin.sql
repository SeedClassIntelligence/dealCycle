-- ══════════════════════════════════════════════════════════════
-- Migration 023: Master Admin Tenant Unit-Economics & Margin Meter
-- Tracks plan tier, active-build upsell caps, Cycle AI spend caps,
-- R2 storage caps, and per-tenant support hours for live margin %.
-- ══════════════════════════════════════════════════════════════

CREATE TABLE IF NOT EXISTS org_billing_profiles (
  organization_id     VARCHAR(100) PRIMARY KEY REFERENCES organizations(id) ON DELETE CASCADE,
  plan_tier           VARCHAR(32) NOT NULL DEFAULT 'GROWTH'
    CHECK (plan_tier IN ('STARTER', 'GROWTH', 'SCALE', 'FOUNDING_PILOT', 'SINGLE_TENANT', 'ENTERPRISE')),
  is_verified_nonprofit BOOLEAN NOT NULL DEFAULT FALSE,
  monthly_revenue_usd NUMERIC(10,2) NOT NULL DEFAULT 1650.00 CHECK (monthly_revenue_usd >= 0),
  included_builds_cap INTEGER NOT NULL DEFAULT 5 CHECK (included_builds_cap >= 1),
  ai_budget_cap_usd   NUMERIC(10,2) NOT NULL DEFAULT 50.00 CHECK (ai_budget_cap_usd >= 0),
  storage_cap_gb      NUMERIC(10,2) NOT NULL DEFAULT 250.00 CHECK (storage_cap_gb >= 1),
  support_hours_cap   NUMERIC(6,2) NOT NULL DEFAULT 3.00 CHECK (support_hours_cap >= 0),
  infra_base_usd      NUMERIC(10,2) NOT NULL DEFAULT 18.00 CHECK (infra_base_usd >= 0),
  support_rate_usd    NUMERIC(10,2) NOT NULL DEFAULT 100.00 CHECK (support_rate_usd >= 0),
  notes               TEXT,
  updated_by          VARCHAR(140),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS org_support_logs (
  id              VARCHAR(64) PRIMARY KEY,
  organization_id VARCHAR(100) NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  logged_date     DATE NOT NULL DEFAULT CURRENT_DATE,
  hours           NUMERIC(5,2) NOT NULL CHECK (hours > 0 AND hours <= 100),
  category        VARCHAR(32) NOT NULL DEFAULT 'SUPPORT'
    CHECK (category IN ('ONBOARDING', 'TRAINING', 'SUPPORT', 'UNDERWRITING', 'CUSTOM_DEV')),
  summary         TEXT,
  logged_by       VARCHAR(140),
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_org_support_logs_org_date
  ON org_support_logs (organization_id, logged_date DESC);
