-- ══════════════════════════════════════════════════════════════
-- Migration 013: Native In-Platform E-Signatures & Webhook Logs
-- ══════════════════════════════════════════════════════════════

CREATE TABLE IF NOT EXISTS document_signatures (
  id                TEXT PRIMARY KEY,
  organization_id   TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  project_id        TEXT REFERENCES projects(id) ON DELETE SET NULL,
  document_title    TEXT NOT NULL,
  document_type     TEXT NOT NULL DEFAULT 'Lien Waiver',
  document_body     TEXT NOT NULL,
  signer_name       TEXT NOT NULL,
  signer_email      TEXT NOT NULL,
  signer_role       TEXT NOT NULL DEFAULT 'Subcontractor',
  signature_mode    TEXT NOT NULL DEFAULT 'TYPED',
  signature_data    TEXT,
  status            TEXT NOT NULL DEFAULT 'PENDING',
  document_hash     TEXT,
  signer_ip         TEXT,
  signed_at         TIMESTAMPTZ,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_doc_signatures_org
  ON document_signatures (organization_id, created_at DESC);

CREATE TABLE IF NOT EXISTS automation_webhook_logs (
  id                TEXT PRIMARY KEY,
  organization_id   TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  template_key      TEXT NOT NULL,
  event_type        TEXT NOT NULL,
  target_url        TEXT NOT NULL,
  payload_json      JSONB NOT NULL,
  http_status       INTEGER,
  success           BOOLEAN NOT NULL DEFAULT FALSE,
  response_excerpt  TEXT,
  dispatched_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_webhook_logs_org
  ON automation_webhook_logs (organization_id, dispatched_at DESC);
