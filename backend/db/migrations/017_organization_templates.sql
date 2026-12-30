-- ══════════════════════════════════════════════════════════════
-- Migration 017: Custom Organization Agreement Templates
-- ══════════════════════════════════════════════════════════════

CREATE TABLE IF NOT EXISTS organization_templates (
  id                TEXT PRIMARY KEY,
  organization_id   TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  name              TEXT NOT NULL,
  role              TEXT NOT NULL DEFAULT 'All Partners',
  category          TEXT NOT NULL DEFAULT 'LEGAL_AGREEMENT',
  description       TEXT,
  filename          TEXT,
  content           TEXT NOT NULL,
  created_by        TEXT,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_org_templates_org
  ON organization_templates (organization_id, created_at DESC);
