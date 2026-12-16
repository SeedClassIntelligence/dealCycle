-- ══════════════════════════════════════════════════════════════
-- Migration 021: Construction Field Controls & Milestone Schedule
-- Lightweight owner-developer RFIs, Submittals, Daily Logs,
-- Punch Lists, and Milestones with Ball-in-Court tracking.
-- ══════════════════════════════════════════════════════════════

CREATE TABLE IF NOT EXISTS project_field_items (
  id               VARCHAR(64) PRIMARY KEY,
  organization_id  VARCHAR(64) NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  project_id       VARCHAR(64) NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  item_type        VARCHAR(24) NOT NULL CHECK (item_type IN ('RFI', 'SUBMITTAL', 'DAILY_LOG', 'PUNCH_LIST', 'MILESTONE')),
  code             VARCHAR(32) NOT NULL,
  title            VARCHAR(240) NOT NULL,
  discipline       VARCHAR(64) NOT NULL DEFAULT 'General',
  spec_section     VARCHAR(64),
  ball_in_court    VARCHAR(120),
  status           VARCHAR(32) NOT NULL DEFAULT 'OPEN',
  priority         VARCHAR(16) NOT NULL DEFAULT 'Normal',
  start_date       DATE,
  due_date         DATE,
  percent_complete INTEGER NOT NULL DEFAULT 0 CHECK (percent_complete >= 0 AND percent_complete <= 100),
  weather          VARCHAR(80),
  crew_count       INTEGER CHECK (crew_count IS NULL OR crew_count >= 0),
  description      TEXT,
  response_text    TEXT,
  created_by       VARCHAR(120),
  created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_field_items_org_proj_type
  ON project_field_items (organization_id, project_id, item_type, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_field_items_due
  ON project_field_items (project_id, due_date ASC)
  WHERE status NOT IN ('CLOSED', 'COMPLETE', 'APPROVED');
