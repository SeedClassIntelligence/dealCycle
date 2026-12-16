-- -------------------------------------------------------------
-- 007_decisions_documents_promotion.sql
-- DEVOS-DG-1 & DI-6:
--   1. Configurable Tenant Delegated Authority Rules
--   2. Immutable Formal Decision Records & Material Change Control
--   3. Versioned Blueprint / Schematic / File Vault (Auto-Aligned to Tenant, Deal & Project)
-- -------------------------------------------------------------

-- 1. Organization-Configurable Delegated Authority Rules (No hard-coded KG limits!)
CREATE TABLE IF NOT EXISTS authority_rules (
  id VARCHAR(64) PRIMARY KEY,
  organization_id VARCHAR(64) NOT NULL REFERENCES organizations(id) ON DELETE RESTRICT,
  role_id VARCHAR(64) NOT NULL REFERENCES roles(id) ON DELETE RESTRICT,
  max_capital_amount NUMERIC(15,2) NOT NULL DEFAULT 0 CHECK (max_capital_amount >= 0),
  allowed_scopes JSONB NOT NULL DEFAULT '[]'::jsonb,
  dual_approval_required BOOLEAN NOT NULL DEFAULT FALSE,
  created_by VARCHAR(64) REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_authority_rule_org_role UNIQUE (organization_id, role_id)
);

-- 2. Formal Decision Records (Preserved with Supersession & Material Change Flags)
CREATE TABLE IF NOT EXISTS decisions (
  id VARCHAR(64) PRIMARY KEY,
  organization_id VARCHAR(64) NOT NULL REFERENCES organizations(id) ON DELETE RESTRICT,
  opportunity_id VARCHAR(64) NOT NULL REFERENCES opportunities(id) ON DELETE CASCADE,
  decision_type VARCHAR(64) NOT NULL CHECK (decision_type IN (
    'DECLINE', 'NO_GO', 'HOLD', 'WATCH', 'CONDITIONAL_GO', 'GO', 'INVESTMENT_COMMITTEE_APPROVED'
  )),
  authorization_scope VARCHAR(120) NOT NULL,
  authorized_capital_limit NUMERIC(15,2) NOT NULL DEFAULT 0 CHECK (authorized_capital_limit >= 0),
  decision_maker_user_id VARCHAR(64) REFERENCES users(id) ON DELETE SET NULL,
  decision_maker_role VARCHAR(64) NOT NULL,
  underwriting_model_id VARCHAR(64) REFERENCES underwriting_models(id) ON DELETE SET NULL,
  policy_version_id VARCHAR(64) REFERENCES policy_versions(id) ON DELETE SET NULL,
  referenced_document_version_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
  conditions JSONB NOT NULL DEFAULT '[]'::jsonb,
  comments TEXT,
  reapproval_required BOOLEAN NOT NULL DEFAULT FALSE,
  reapproval_reason TEXT,
  superseded_by_decision_id VARCHAR(64) REFERENCES decisions(id) ON DELETE SET NULL,
  expires_at DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_decisions_opp ON decisions(organization_id, opportunity_id, created_at DESC);

-- 3. Versioned Document & Blueprint/Schematic Vault
CREATE TABLE IF NOT EXISTS document_assets (
  id VARCHAR(64) PRIMARY KEY,
  organization_id VARCHAR(64) NOT NULL REFERENCES organizations(id) ON DELETE RESTRICT,
  opportunity_id VARCHAR(64) REFERENCES opportunities(id) ON DELETE CASCADE,
  project_id VARCHAR(64) REFERENCES projects(id) ON DELETE SET NULL,
  category VARCHAR(64) NOT NULL DEFAULT 'GENERAL',
  title VARCHAR(255) NOT NULL,
  access_classification VARCHAR(64) NOT NULL DEFAULT 'INTERNAL',
  created_by VARCHAR(64) REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_doc_assets_opp ON document_assets(organization_id, opportunity_id);
CREATE INDEX IF NOT EXISTS idx_doc_assets_proj ON document_assets(organization_id, project_id);

CREATE TABLE IF NOT EXISTS document_versions (
  id VARCHAR(64) PRIMARY KEY,
  organization_id VARCHAR(64) NOT NULL REFERENCES organizations(id) ON DELETE RESTRICT,
  document_asset_id VARCHAR(64) NOT NULL REFERENCES document_assets(id) ON DELETE CASCADE,
  version_number INTEGER NOT NULL CHECK (version_number >= 1),
  filename VARCHAR(255) NOT NULL,
  mime_type VARCHAR(150) NOT NULL,
  size_bytes INTEGER NOT NULL CHECK (size_bytes >= 0),
  storage_key VARCHAR(500) NOT NULL,
  checksum_sha256 VARCHAR(128) NOT NULL,
  uploaded_by VARCHAR(64) REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_doc_asset_version UNIQUE (document_asset_id, version_number)
);

-- 4. Seed DG-1 / DI-6 RBAC Permissions
INSERT INTO permissions (id, name, description) VALUES
  ('decisions:read', 'Read formal decisions', 'Inspect opportunity decisions and authority rules'),
  ('decisions:issue', 'Issue formal decisions', 'Issue decisions subject to configured delegated authority caps'),
  ('decisions:authority:manage', 'Configure delegated authority rules', 'Define role spending limits and allowed authorization scopes'),
  ('documents_vault:read', 'Read blueprint and document vault', 'View and verify uploaded schematics, blueprints, and file versions'),
  ('documents_vault:write', 'Upload blueprints and documents', 'Upload and version schematics, blueprints, surveys, and deal files'),
  ('opportunities:promote', 'Promote approved opportunity to project', 'Execute controlled Opportunity-to-Project promotion')
ON CONFLICT (id) DO NOTHING;

INSERT INTO role_permissions (role_id, permission_id) VALUES
  ('org-admin', 'decisions:read'),
  ('org-admin', 'decisions:issue'),
  ('org-admin', 'decisions:authority:manage'),
  ('org-admin', 'documents_vault:read'),
  ('org-admin', 'documents_vault:write'),
  ('org-admin', 'opportunities:promote'),
  ('developer', 'decisions:read'),
  ('developer', 'decisions:issue'),
  ('developer', 'documents_vault:read'),
  ('developer', 'documents_vault:write'),
  ('viewer', 'decisions:read'),
  ('viewer', 'documents_vault:read'),
  ('platform-admin', 'decisions:read'),
  ('platform-admin', 'documents_vault:read')
ON CONFLICT DO NOTHING;
