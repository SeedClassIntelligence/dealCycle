-- ══════════════════════════════════════════════════════════════
-- Migration 019: Interactive Pre-Briefing Developer Tech Stack Audit
-- Captures structured developer pain points prior to auto-unlocking
-- the Executive Briefing room inside EvergreenWebinarRoom.
-- ══════════════════════════════════════════════════════════════

CREATE TABLE IF NOT EXISTS webinar_pre_audits (
  id                          TEXT PRIMARY KEY,
  registrant_id               TEXT UNIQUE REFERENCES webinar_registrants(id) ON DELETE CASCADE,
  full_name                   TEXT NOT NULL,
  organization_name           TEXT NOT NULL,
  email                       TEXT NOT NULL,
  pipeline_size               TEXT NOT NULL DEFAULT '3–5 active deals',
  primary_bottleneck          TEXT NOT NULL,
  current_tools               JSONB NOT NULL DEFAULT '[]'::jsonb,
  checked_gaps                JSONB NOT NULL DEFAULT '[]'::jsonb,
  gap_count                   INTEGER NOT NULL DEFAULT 0 CHECK (gap_count >= 0 AND gap_count <= 15),
  risk_tier                   TEXT NOT NULL DEFAULT 'FRANKENSTEIN_CREEP',
  pillar_predev_count         INTEGER NOT NULL DEFAULT 0 CHECK (pillar_predev_count >= 0 AND pillar_predev_count <= 5),
  pillar_draws_count          INTEGER NOT NULL DEFAULT 0 CHECK (pillar_draws_count >= 0 AND pillar_draws_count <= 5),
  pillar_accountability_count INTEGER NOT NULL DEFAULT 0 CHECK (pillar_accountability_count >= 0 AND pillar_accountability_count <= 5),
  biggest_pain_note           TEXT,
  recommended_chapter_key     TEXT,
  completed_at                TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_webinar_audit_completed
  ON webinar_pre_audits (completed_at DESC);

CREATE INDEX IF NOT EXISTS idx_webinar_audit_bottleneck
  ON webinar_pre_audits (primary_bottleneck);

CREATE INDEX IF NOT EXISTS idx_webinar_audit_risk_tier
  ON webinar_pre_audits (risk_tier, completed_at DESC);

ALTER TABLE webinar_registrants
  ADD COLUMN IF NOT EXISTS audit_completed_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS audit_gap_count INTEGER,
  ADD COLUMN IF NOT EXISTS audit_risk_tier TEXT,
  ADD COLUMN IF NOT EXISTS primary_bottleneck TEXT;
