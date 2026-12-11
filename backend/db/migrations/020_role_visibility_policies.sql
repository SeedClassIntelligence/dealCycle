-- ══════════════════════════════════════════════════════════════
-- Migration 020: Developer-Controlled 8-Role & Partner Visibility
-- Seeds specialized affordable housing / construction partner roles
-- and adds org-level role policies + individual partner overrides.
-- ══════════════════════════════════════════════════════════════

-- 1. Seed specialized organization-scoped partner roles
INSERT INTO roles (id, name, description, scope) VALUES
  ('gc', 'General Contractor (GC)', 'Field execution, SOW tasks, RFIs, submittals, daily logs, permits, and Section 3 workforce hours', 'organization'),
  ('architect_engineer', 'Architect / Civil / MEP Engineer', 'Design blueprints, renderings, SOW tasks, RFIs, submittals, and municipal permit corrections', 'organization'),
  ('subcontractor', 'Subcontractor / Trade Partner', 'Assigned trade tasks, drawings, daily logs, punch items, own contracts, and invoices', 'organization'),
  ('lender_syndicator', 'Lender / Syndicator / CPA', 'Capital stack, ACR budgets, lender draw desk, LIHTC feasibility review, QAP, and compliance docs', 'organization'),
  ('cdc_workforce', 'Nonprofit CDC / Workforce & Services', 'Workforce & CHW impact module, Section 3 tracking, project milestones, permits, and shared docs', 'organization')
ON CONFLICT (id) DO NOTHING;

-- 2. Baseline RBAC permissions for the 5 new roles (further gated by org_role_visibility_policies)
INSERT INTO role_permissions (role_id, permission_id) VALUES
  -- General Contractor
  ('gc', 'projects:read'),
  ('gc', 'tasks:read'), ('gc', 'tasks:create'), ('gc', 'tasks:update'), ('gc', 'tasks:status:update'),
  ('gc', 'permits:read'), ('gc', 'permits:status:update'), ('gc', 'permits:corrections:update'),
  ('gc', 'contracts:read'),
  ('gc', 'documents:read'), ('gc', 'documents:create'),
  ('gc', 'messages:read'), ('gc', 'messages:send'), ('gc', 'channels:read'),
  -- Architect / Engineer
  ('architect_engineer', 'projects:read'),
  ('architect_engineer', 'tasks:read'), ('architect_engineer', 'tasks:create'), ('architect_engineer', 'tasks:update'), ('architect_engineer', 'tasks:status:update'),
  ('architect_engineer', 'permits:read'), ('architect_engineer', 'permits:corrections:update'),
  ('architect_engineer', 'documents:read'), ('architect_engineer', 'documents:create'),
  ('architect_engineer', 'messages:read'), ('architect_engineer', 'messages:send'), ('architect_engineer', 'channels:read'),
  -- Subcontractor / Trade
  ('subcontractor', 'projects:read'),
  ('subcontractor', 'tasks:read'), ('subcontractor', 'tasks:status:update'),
  ('subcontractor', 'contracts:read'),
  ('subcontractor', 'documents:read'), ('subcontractor', 'documents:create'),
  ('subcontractor', 'messages:read'), ('subcontractor', 'messages:send'), ('subcontractor', 'channels:read'),
  -- Lender / Syndicator / CPA
  ('lender_syndicator', 'projects:read'),
  ('lender_syndicator', 'capital:read'),
  ('lender_syndicator', 'contracts:read'),
  ('lender_syndicator', 'permits:read'),
  ('lender_syndicator', 'documents:read'), ('lender_syndicator', 'documents:create'),
  ('lender_syndicator', 'messages:read'), ('lender_syndicator', 'messages:send'), ('lender_syndicator', 'channels:read'),
  -- Nonprofit CDC / Workforce & Supportive Services
  ('cdc_workforce', 'projects:read'),
  ('cdc_workforce', 'tasks:read'), ('cdc_workforce', 'tasks:status:update'),
  ('cdc_workforce', 'permits:read'),
  ('cdc_workforce', 'documents:read'), ('cdc_workforce', 'documents:create'),
  ('cdc_workforce', 'messages:read'), ('cdc_workforce', 'messages:send'), ('cdc_workforce', 'channels:read')
ON CONFLICT DO NOTHING;

-- 3. Organization-level role visibility matrix (customizable by Developer / Org Admin)
CREATE TABLE IF NOT EXISTS org_role_visibility_policies (
  organization_id VARCHAR(64) NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  role_id         VARCHAR(64) NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
  visible_views   JSONB NOT NULL DEFAULT '[]'::jsonb,
  field_locks     JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_by      VARCHAR(120),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (organization_id, role_id)
);

-- 4. Optional per-partner visibility & project-scope overrides
CREATE TABLE IF NOT EXISTS member_visibility_overrides (
  organization_id VARCHAR(64) NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  member_email    VARCHAR(255) NOT NULL,
  display_role_id VARCHAR(64) REFERENCES roles(id) ON DELETE SET NULL,
  visible_views   JSONB,
  field_locks     JSONB,
  project_scope   JSONB,
  notes           TEXT,
  updated_by      VARCHAR(120),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (organization_id, member_email)
);

CREATE INDEX IF NOT EXISTS idx_member_vis_org
  ON member_visibility_overrides (organization_id, updated_at DESC);
