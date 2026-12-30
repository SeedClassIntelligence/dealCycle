-- =====================================================================
-- 024_pipeline_crm_audit_chain.sql
-- Institutional Readiness Upgrade:
--   1. Durable tenant-scoped PostgreSQL tables for Pre-Dev Deal Pipeline
--      and Partners / Relationship Intelligence CRM (eliminates client mocks)
--   2. Cryptographic SHA-256 hash chaining + IP tracking on immutable audit_events
-- =====================================================================

CREATE TABLE IF NOT EXISTS pipeline_deals (
  id                  VARCHAR(120) PRIMARY KEY,
  organization_id     VARCHAR(120) NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  code                VARCHAR(60)  NOT NULL,
  name                VARCHAR(255) NOT NULL,
  city                VARCHAR(120) NOT NULL DEFAULT '',
  state               VARCHAR(32)  NOT NULL DEFAULT '',
  stage               VARCHAR(64)  NOT NULL DEFAULT 'intake',
  decision_status     VARCHAR(64)  NOT NULL DEFAULT 'HOLD',
  source_type         VARCHAR(120) NOT NULL DEFAULT 'Direct Owner',
  organization_name   VARCHAR(255) NOT NULL DEFAULT '',
  underwritten_yield  INTEGER      NOT NULL DEFAULT 0,
  tdc                 NUMERIC(16,2) NOT NULL DEFAULT 0,
  payload             JSONB        NOT NULL,
  created_by          VARCHAR(120),
  created_at          TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  updated_at          TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_pipeline_deals_org ON pipeline_deals(organization_id, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_pipeline_deals_stage ON pipeline_deals(organization_id, stage);

CREATE TABLE IF NOT EXISTS crm_organizations (
  id                  VARCHAR(120) PRIMARY KEY,
  organization_id     VARCHAR(120) NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  name                VARCHAR(255) NOT NULL,
  type                VARCHAR(120) NOT NULL DEFAULT 'Faith-Based / Church',
  city                VARCHAR(120) NOT NULL DEFAULT '',
  state               VARCHAR(32)  NOT NULL DEFAULT '',
  relationship_lead   VARCHAR(255) NOT NULL DEFAULT '',
  relationship_status VARCHAR(64)  NOT NULL DEFAULT 'Active Partner',
  payload             JSONB        NOT NULL,
  created_by          VARCHAR(120),
  created_at          TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  updated_at          TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_crm_orgs_org ON crm_organizations(organization_id, updated_at DESC);

-- Add cryptographic hash chain + actor IP columns to immutable audit_events
ALTER TABLE audit_events ADD COLUMN IF NOT EXISTS prev_hash  VARCHAR(64);
ALTER TABLE audit_events ADD COLUMN IF NOT EXISTS event_hash VARCHAR(64);
ALTER TABLE audit_events ADD COLUMN IF NOT EXISTS ip_address VARCHAR(120);
