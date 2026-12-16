-- -------------------------------------------------------------
-- 004_governance_foundation.sql
-- DEVOS-EF-3 Governance Foundation:
--   1. Immutable Audit & Event Ledger (append-only triggers)
--   2. Governed State Machine Transition History
--   3. Immutable Entity Versioning Framework
--   4. Tenant Policy Profiles & Versioned Rule Packs
-- -------------------------------------------------------------

-- 1. Append-only immutability trigger function
CREATE OR REPLACE FUNCTION prevent_immutable_ledger_mutation()
RETURNS TRIGGER AS $$
BEGIN
  RAISE EXCEPTION 'Immutable governance ledger violation: % is forbidden on %', TG_OP, TG_TABLE_NAME;
END;
$$ LANGUAGE plpgsql;

-- 2. Immutable Audit & Event Ledger
CREATE TABLE IF NOT EXISTS audit_events (
  id VARCHAR(64) PRIMARY KEY,
  organization_id VARCHAR(64) NOT NULL REFERENCES organizations(id) ON DELETE RESTRICT,
  actor_user_id VARCHAR(64) REFERENCES users(id) ON DELETE SET NULL,
  actor_membership_id VARCHAR(64) REFERENCES memberships(id) ON DELETE SET NULL,
  actor_role VARCHAR(64),
  event_type VARCHAR(100) NOT NULL,
  entity_type VARCHAR(64) NOT NULL,
  entity_id VARCHAR(64) NOT NULL,
  previous_state JSONB,
  new_state JSONB,
  correlation_id VARCHAR(64) NOT NULL,
  reason TEXT,
  related_decision_id VARCHAR(64),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_audit_events_org_created ON audit_events(organization_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_events_entity ON audit_events(organization_id, entity_type, entity_id);
CREATE INDEX IF NOT EXISTS idx_audit_events_type ON audit_events(organization_id, event_type);

DROP TRIGGER IF EXISTS trg_audit_events_no_update ON audit_events;
CREATE TRIGGER trg_audit_events_no_update
  BEFORE UPDATE ON audit_events
  FOR EACH ROW EXECUTE FUNCTION prevent_immutable_ledger_mutation();

DROP TRIGGER IF EXISTS trg_audit_events_no_delete ON audit_events;
CREATE TRIGGER trg_audit_events_no_delete
  BEFORE DELETE ON audit_events
  FOR EACH ROW EXECUTE FUNCTION prevent_immutable_ledger_mutation();

-- 3. Governed State Transition History
CREATE TABLE IF NOT EXISTS state_transitions (
  id VARCHAR(64) PRIMARY KEY,
  organization_id VARCHAR(64) NOT NULL REFERENCES organizations(id) ON DELETE RESTRICT,
  entity_type VARCHAR(64) NOT NULL,
  entity_id VARCHAR(64) NOT NULL,
  from_state VARCHAR(64),
  to_state VARCHAR(64) NOT NULL,
  actor_user_id VARCHAR(64) REFERENCES users(id) ON DELETE SET NULL,
  actor_membership_id VARCHAR(64) REFERENCES memberships(id) ON DELETE SET NULL,
  actor_role VARCHAR(64),
  reason TEXT,
  correlation_id VARCHAR(64) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_state_transitions_org ON state_transitions(organization_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_state_transitions_entity ON state_transitions(organization_id, entity_type, entity_id);

DROP TRIGGER IF EXISTS trg_state_transitions_no_update ON state_transitions;
CREATE TRIGGER trg_state_transitions_no_update
  BEFORE UPDATE ON state_transitions
  FOR EACH ROW EXECUTE FUNCTION prevent_immutable_ledger_mutation();

DROP TRIGGER IF EXISTS trg_state_transitions_no_delete ON state_transitions;
CREATE TRIGGER trg_state_transitions_no_delete
  BEFORE DELETE ON state_transitions
  FOR EACH ROW EXECUTE FUNCTION prevent_immutable_ledger_mutation();

-- 4. Immutable Entity Versioning Framework (Underwriting, Agreements, Documents)
CREATE TABLE IF NOT EXISTS entity_versions (
  id VARCHAR(64) PRIMARY KEY,
  organization_id VARCHAR(64) NOT NULL REFERENCES organizations(id) ON DELETE RESTRICT,
  entity_type VARCHAR(64) NOT NULL,
  entity_id VARCHAR(64) NOT NULL,
  version_number INTEGER NOT NULL CHECK (version_number >= 1),
  parent_version_id VARCHAR(64) REFERENCES entity_versions(id) ON DELETE RESTRICT,
  label VARCHAR(200),
  status VARCHAR(32) NOT NULL CHECK (status IN ('DRAFT', 'SUBMITTED', 'LOCKED', 'SUPERSEDED')) DEFAULT 'DRAFT',
  payload_json JSONB NOT NULL,
  checksum VARCHAR(128) NOT NULL,
  created_by VARCHAR(64) REFERENCES users(id) ON DELETE SET NULL,
  locked_by VARCHAR(64) REFERENCES users(id) ON DELETE SET NULL,
  locked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_entity_version_number UNIQUE (organization_id, entity_type, entity_id, version_number)
);

CREATE INDEX IF NOT EXISTS idx_entity_versions_lookup ON entity_versions(organization_id, entity_type, entity_id, version_number DESC);

-- 5. Tenant Policy Profiles & Versioned Policy Rules (with source citations & verification dates)
CREATE TABLE IF NOT EXISTS policy_profiles (
  id VARCHAR(64) PRIMARY KEY,
  organization_id VARCHAR(64) NOT NULL REFERENCES organizations(id) ON DELETE RESTRICT,
  code VARCHAR(100) NOT NULL,
  name VARCHAR(200) NOT NULL,
  category VARCHAR(64) NOT NULL DEFAULT 'underwriting_policy',
  created_by VARCHAR(64) REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_policy_profile_org_code UNIQUE (organization_id, code)
);

CREATE TABLE IF NOT EXISTS policy_versions (
  id VARCHAR(64) PRIMARY KEY,
  policy_profile_id VARCHAR(64) NOT NULL REFERENCES policy_profiles(id) ON DELETE RESTRICT,
  organization_id VARCHAR(64) NOT NULL REFERENCES organizations(id) ON DELETE RESTRICT,
  version_number INTEGER NOT NULL CHECK (version_number >= 1),
  status VARCHAR(32) NOT NULL CHECK (status IN ('DRAFT', 'ACTIVE', 'SUPERSEDED')) DEFAULT 'DRAFT',
  rules_json JSONB NOT NULL,
  source_citation TEXT,
  last_verified_at DATE,
  created_by VARCHAR(64) REFERENCES users(id) ON DELETE SET NULL,
  activated_by VARCHAR(64) REFERENCES users(id) ON DELETE SET NULL,
  activated_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_policy_version_number UNIQUE (policy_profile_id, version_number)
);

CREATE INDEX IF NOT EXISTS idx_policy_versions_org_active ON policy_versions(organization_id, policy_profile_id, status);

-- 6. Seed EF-3 Governance Permissions & Role Mappings
INSERT INTO permissions (id, name, description) VALUES
  ('audit:read', 'Read organization audit ledger', 'Query immutable audit and event history for the active organization'),
  ('governance:read', 'Read governance transitions and versions', 'Inspect state transition history, entity versions, and active policies'),
  ('governance:write', 'Create and lock entity versions', 'Create draft versions and lock/submit versions for governance review'),
  ('policies:manage', 'Manage organization policy profiles', 'Create, version, and activate organization development policies and rule packs')
ON CONFLICT (id) DO NOTHING;

INSERT INTO role_permissions (role_id, permission_id) VALUES
  ('org-admin', 'audit:read'),
  ('org-admin', 'governance:read'),
  ('org-admin', 'governance:write'),
  ('org-admin', 'policies:manage'),
  ('platform-admin', 'audit:read'),
  ('platform-admin', 'governance:read'),
  ('developer', 'governance:read'),
  ('developer', 'governance:write'),
  ('viewer', 'governance:read')
ON CONFLICT DO NOTHING;
