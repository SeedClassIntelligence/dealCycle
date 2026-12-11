-- ══════════════════════════════════════════════════════════════
-- Migration 018: Evergreen Webinar Funnel, Watch-Time Tracking,
-- Behavioral Segmentation & Automated Email Sequence Queue
-- ══════════════════════════════════════════════════════════════

CREATE TABLE IF NOT EXISTS webinar_registrants (
  id                     TEXT PRIMARY KEY,
  full_name              TEXT NOT NULL,
  organization_name      TEXT NOT NULL,
  email                  TEXT NOT NULL,
  role_title             TEXT NOT NULL DEFAULT 'Managing Partner / VP Development',
  deployment_interest    TEXT NOT NULL DEFAULT 'Multi-Tenant SaaS',
  session_starts_at      TIMESTAMPTZ NOT NULL,
  registered_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  attended_at            TIMESTAMPTZ,
  left_at                TIMESTAMPTZ,
  max_watch_seconds      INTEGER NOT NULL DEFAULT 0,
  video_duration_seconds INTEGER NOT NULL DEFAULT 960,
  max_watch_pct          NUMERIC(5,2) NOT NULL DEFAULT 0,
  segment                TEXT NOT NULL DEFAULT 'REGISTERED',
  replay_expires_at      TIMESTAMPTZ NOT NULL,
  sandbox_booked_at      TIMESTAMPTZ,
  post_sequence_queued   TEXT,
  metadata_json          JSONB NOT NULL DEFAULT '{}'::jsonb
);

CREATE INDEX IF NOT EXISTS idx_webinar_reg_email
  ON webinar_registrants (LOWER(email), registered_at DESC);

CREATE INDEX IF NOT EXISTS idx_webinar_reg_segment
  ON webinar_registrants (segment, registered_at DESC);

CREATE TABLE IF NOT EXISTS webinar_email_queue (
  id              TEXT PRIMARY KEY,
  registrant_id   TEXT NOT NULL REFERENCES webinar_registrants(id) ON DELETE CASCADE,
  recipient_email TEXT NOT NULL,
  sequence_type   TEXT NOT NULL,
  step_key        TEXT NOT NULL,
  subject         TEXT NOT NULL,
  body_text       TEXT NOT NULL,
  scheduled_for   TIMESTAMPTZ NOT NULL,
  sent_at         TIMESTAMPTZ,
  status          TEXT NOT NULL DEFAULT 'PENDING',
  error_text      TEXT,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (registrant_id, step_key)
);

CREATE INDEX IF NOT EXISTS idx_webinar_email_due
  ON webinar_email_queue (status, scheduled_for ASC);

CREATE TABLE IF NOT EXISTS webinar_questions (
  id            TEXT PRIMARY KEY,
  registrant_id TEXT REFERENCES webinar_registrants(id) ON DELETE SET NULL,
  sender_name   TEXT NOT NULL,
  sender_email  TEXT NOT NULL,
  organization  TEXT,
  video_seconds INTEGER NOT NULL DEFAULT 0,
  chapter_label TEXT,
  question_text TEXT NOT NULL,
  status        TEXT NOT NULL DEFAULT 'NEW',
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_webinar_q_created
  ON webinar_questions (created_at DESC);
