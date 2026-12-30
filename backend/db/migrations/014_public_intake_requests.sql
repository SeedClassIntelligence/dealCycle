-- ══════════════════════════════════════════════════════════════
-- Migration 014: Public Intake, Demo & Consulting Requests Queue
-- ══════════════════════════════════════════════════════════════

CREATE TABLE IF NOT EXISTS public_intake_requests (
  id                TEXT PRIMARY KEY,
  request_type      TEXT NOT NULL DEFAULT 'DEMO_ACCESS',
  organization_name TEXT NOT NULL,
  contact_name      TEXT,
  contact_email     TEXT NOT NULL,
  contact_phone     TEXT,
  role_or_segment   TEXT,
  property_address  TEXT,
  project_units     INTEGER,
  notes             TEXT,
  metadata_json     JSONB DEFAULT '{}'::jsonb,
  status            TEXT NOT NULL DEFAULT 'NEW',
  reviewed_by       TEXT,
  invite_link       TEXT,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_public_intake_status
  ON public_intake_requests (status, created_at DESC);
