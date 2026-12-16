-- -------------------------------------------------------------
-- 008_smart_intake_and_revisions.sql
-- DEVOS-DI-7:
--   1. Revision & Discipline Metadata on Blueprint/Document Vault
--   2. Human-in-the-Loop Smart Intake Queue (Dropzone / Portal / Email)
-- -------------------------------------------------------------

-- 1. Extend document_assets with drawing sheet & revision tracking
ALTER TABLE document_assets
  ADD COLUMN IF NOT EXISTS discipline VARCHAR(40) DEFAULT 'GENERAL',
  ADD COLUMN IF NOT EXISTS sheet_number VARCHAR(64),
  ADD COLUMN IF NOT EXISTS current_revision_label VARCHAR(32) DEFAULT 'Rev 1',
  ADD COLUMN IF NOT EXISTS linked_obligation_id VARCHAR(64) REFERENCES deal_obligations(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_doc_assets_sheet
  ON document_assets(organization_id, opportunity_id, sheet_number)
  WHERE sheet_number IS NOT NULL;

-- 2. Extend document_versions with revision labels & non-destructive supersession
ALTER TABLE document_versions
  ADD COLUMN IF NOT EXISTS revision_label VARCHAR(32) DEFAULT 'Rev 1',
  ADD COLUMN IF NOT EXISTS revision_notes TEXT,
  ADD COLUMN IF NOT EXISTS is_superseded BOOLEAN NOT NULL DEFAULT FALSE;

-- 3. Smart Intake Queue (Rabbet-style drop-and-confirm queue)
CREATE TABLE IF NOT EXISTS intake_queue_items (
  id VARCHAR(64) PRIMARY KEY,
  organization_id VARCHAR(64) NOT NULL REFERENCES organizations(id) ON DELETE RESTRICT,
  opportunity_id VARCHAR(64) NOT NULL REFERENCES opportunities(id) ON DELETE CASCADE,
  source_channel VARCHAR(32) NOT NULL DEFAULT 'DROPZONE' CHECK (
    source_channel IN ('DROPZONE', 'PUBLIC_PORTAL', 'EMAIL_INBOX', 'API')
  ),
  sender_email VARCHAR(255),
  filename VARCHAR(255) NOT NULL,
  mime_type VARCHAR(150) NOT NULL,
  size_bytes INTEGER NOT NULL CHECK (size_bytes >= 0),
  storage_key VARCHAR(500) NOT NULL,
  checksum_sha256 VARCHAR(128) NOT NULL,
  suggested_category VARCHAR(64) NOT NULL DEFAULT 'GENERAL',
  suggested_discipline VARCHAR(40) NOT NULL DEFAULT 'GENERAL',
  suggested_sheet_number VARCHAR(64),
  suggested_revision_label VARCHAR(32) NOT NULL DEFAULT 'Rev 1',
  suggested_title VARCHAR(255) NOT NULL,
  suggested_target_asset_id VARCHAR(64) REFERENCES document_assets(id) ON DELETE SET NULL,
  suggested_obligation_id VARCHAR(64) REFERENCES deal_obligations(id) ON DELETE SET NULL,
  classification_confidence NUMERIC(4,2) NOT NULL DEFAULT 0.70,
  classification_reason TEXT,
  status VARCHAR(32) NOT NULL DEFAULT 'PENDING_REVIEW' CHECK (
    status IN ('PENDING_REVIEW', 'CONFIRMED', 'REJECTED')
  ),
  confirmed_asset_id VARCHAR(64) REFERENCES document_assets(id) ON DELETE SET NULL,
  confirmed_version_id VARCHAR(64) REFERENCES document_versions(id) ON DELETE SET NULL,
  rejection_reason TEXT,
  uploaded_by VARCHAR(64) REFERENCES users(id) ON DELETE SET NULL,
  reviewed_by VARCHAR(64) REFERENCES users(id) ON DELETE SET NULL,
  reviewed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_intake_queue_opp
  ON intake_queue_items(organization_id, opportunity_id, status, created_at DESC);
