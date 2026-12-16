-- -------------------------------------------------------------
-- 010_tenant_onboarding_raci_approvals.sql
-- DEVOS-EF-4:
--   1. Self-Serve Tenant Onboarding Configs (Zero hard-coded tenant rules)
--   2. Explicit RACI Ownership Matrix per Lifecycle Stage
--   3. Configurable Multi-Step Sequential Approval Chains
--   4. Live Multi-Step Approval Requests with Role-Enforced Stepper
-- -------------------------------------------------------------

CREATE TABLE IF NOT EXISTS tenant_onboarding_configs (
  organization_id VARCHAR(64) PRIMARY KEY REFERENCES organizations(id) ON DELETE CASCADE,
  company_display_name VARCHAR(200) NOT NULL,
  primary_state VARCHAR(16) NOT NULL DEFAULT 'NV',
  min_unit_floor INTEGER NOT NULL DEFAULT 50 CHECK (min_unit_floor >= 1),
  default_dev_fee_cap_pct NUMERIC(5,2) NOT NULL DEFAULT 15.00 CHECK (default_dev_fee_cap_pct >= 0 AND default_dev_fee_cap_pct <= 50),
  material_change_threshold_pct NUMERIC(5,2) NOT NULL DEFAULT 5.00 CHECK (material_change_threshold_pct > 0 AND material_change_threshold_pct <= 50),
  enabled_modules JSONB NOT NULL DEFAULT '["feasibility","vault","agreements","obligations","finance"]'::jsonb,
  onboarding_completed BOOLEAN NOT NULL DEFAULT FALSE,
  completed_at TIMESTAMPTZ,
  updated_by VARCHAR(64) REFERENCES users(id) ON DELETE SET NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS raci_assignments (
  id VARCHAR(64) PRIMARY KEY,
  organization_id VARCHAR(64) NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  stage_key VARCHAR(64) NOT NULL,
  stage_label VARCHAR(160) NOT NULL,
  responsible_role VARCHAR(64) NOT NULL,
  accountable_role VARCHAR(64) NOT NULL,
  consulted_roles JSONB NOT NULL DEFAULT '[]'::jsonb,
  informed_roles JSONB NOT NULL DEFAULT '[]'::jsonb,
  updated_by VARCHAR(64) REFERENCES users(id) ON DELETE SET NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_raci_org_stage UNIQUE (organization_id, stage_key)
);

CREATE INDEX IF NOT EXISTS idx_raci_org ON raci_assignments(organization_id);

CREATE TABLE IF NOT EXISTS approval_chains (
  id VARCHAR(64) PRIMARY KEY,
  organization_id VARCHAR(64) NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  name VARCHAR(200) NOT NULL,
  entity_type VARCHAR(64) NOT NULL CHECK (
    entity_type IN ('CHANGE_ORDER', 'DRAW_REQUEST', 'DECISION', 'CONTRACT')
  ),
  min_amount NUMERIC(15,2) NOT NULL DEFAULT 0 CHECK (min_amount >= 0),
  steps JSONB NOT NULL DEFAULT '[]'::jsonb,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_by VARCHAR(64) REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_approval_chains_org ON approval_chains(organization_id, entity_type);

CREATE TABLE IF NOT EXISTS approval_requests (
  id VARCHAR(64) PRIMARY KEY,
  organization_id VARCHAR(64) NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  chain_id VARCHAR(64) NOT NULL REFERENCES approval_chains(id) ON DELETE RESTRICT,
  entity_type VARCHAR(64) NOT NULL,
  entity_id VARCHAR(100) NOT NULL,
  title VARCHAR(255) NOT NULL,
  amount NUMERIC(15,2) NOT NULL DEFAULT 0,
  current_step INTEGER NOT NULL DEFAULT 1 CHECK (current_step >= 1),
  status VARCHAR(32) NOT NULL DEFAULT 'IN_PROGRESS' CHECK (
    status IN ('IN_PROGRESS', 'APPROVED', 'REJECTED')
  ),
  step_history JSONB NOT NULL DEFAULT '[]'::jsonb,
  requested_by VARCHAR(64) REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_approval_requests_org
  ON approval_requests(organization_id, status, created_at DESC);

-- RBAC Permissions for Workspace Setup & Approvals
INSERT INTO permissions (id, name, description) VALUES
  ('workspace:read', 'Read tenant workspace config, RACI, and approvals', 'View onboarding guardrails, RACI ownership, and approval queues'),
  ('workspace:configure', 'Configure tenant guardrails, RACI, and approval chains', 'Edit organization onboarding config, RACI matrix, and approval chains'),
  ('approvals:participate', 'Submit and decide on multi-step approval requests', 'Create and act on approval steps matching user role')
ON CONFLICT (id) DO NOTHING;

INSERT INTO role_permissions (role_id, permission_id) VALUES
  ('org-admin', 'workspace:read'),
  ('org-admin', 'workspace:configure'),
  ('org-admin', 'approvals:participate'),
  ('developer', 'workspace:read'),
  ('developer', 'approvals:participate'),
  ('viewer', 'workspace:read'),
  ('platform-admin', 'workspace:read')
ON CONFLICT DO NOTHING;
