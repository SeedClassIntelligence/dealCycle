-- -------------------------------------------------------------
-- 009_construction_finance_draws.sql
-- DEVOS-CF-1: Post-Closing Financial Core (Rabbet Pattern)
--   1. Project Budget Lines (Exact NUMERIC(15,2) monetary precision)
--   2. Change Orders (POTENTIAL / APPROVED / REJECTED)
--   3. Lender Draw Requests & Package Snapshots
--   4. Draw Line Items & Lien Waiver Compliance Tracking
-- -------------------------------------------------------------

CREATE TABLE IF NOT EXISTS project_budget_lines (
  id VARCHAR(64) PRIMARY KEY,
  organization_id VARCHAR(64) NOT NULL REFERENCES organizations(id) ON DELETE RESTRICT,
  project_id VARCHAR(64) NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  cost_code VARCHAR(40) NOT NULL,
  name VARCHAR(200) NOT NULL,
  category VARCHAR(64) NOT NULL DEFAULT 'HARD_COSTS',
  original_budget NUMERIC(15,2) NOT NULL DEFAULT 0 CHECK (original_budget >= 0),
  committed_amount NUMERIC(15,2) NOT NULL DEFAULT 0 CHECK (committed_amount >= 0),
  uncommitted_forecast NUMERIC(15,2) NOT NULL DEFAULT 0 CHECK (uncommitted_forecast >= 0),
  paid_to_date NUMERIC(15,2) NOT NULL DEFAULT 0 CHECK (paid_to_date >= 0),
  created_by VARCHAR(64) REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_budget_line_project_code UNIQUE (project_id, cost_code)
);

CREATE INDEX IF NOT EXISTS idx_budget_lines_proj
  ON project_budget_lines(organization_id, project_id, cost_code);

CREATE TABLE IF NOT EXISTS change_orders (
  id VARCHAR(64) PRIMARY KEY,
  organization_id VARCHAR(64) NOT NULL REFERENCES organizations(id) ON DELETE RESTRICT,
  project_id VARCHAR(64) NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  budget_line_id VARCHAR(64) NOT NULL REFERENCES project_budget_lines(id) ON DELETE RESTRICT,
  co_number VARCHAR(40) NOT NULL,
  vendor_name VARCHAR(200) NOT NULL,
  description TEXT NOT NULL,
  amount NUMERIC(15,2) NOT NULL,
  status VARCHAR(32) NOT NULL DEFAULT 'POTENTIAL' CHECK (
    status IN ('POTENTIAL', 'APPROVED', 'REJECTED')
  ),
  approved_by VARCHAR(64) REFERENCES users(id) ON DELETE SET NULL,
  approved_at TIMESTAMPTZ,
  created_by VARCHAR(64) REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_change_orders_proj
  ON change_orders(organization_id, project_id, status);

CREATE TABLE IF NOT EXISTS draw_requests (
  id VARCHAR(64) PRIMARY KEY,
  organization_id VARCHAR(64) NOT NULL REFERENCES organizations(id) ON DELETE RESTRICT,
  project_id VARCHAR(64) NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  draw_number INTEGER NOT NULL CHECK (draw_number >= 1),
  period_end_date DATE,
  status VARCHAR(32) NOT NULL DEFAULT 'DRAFT' CHECK (
    status IN ('DRAFT', 'SUBMITTED', 'FUNDED', 'REJECTED')
  ),
  total_requested NUMERIC(15,2) NOT NULL DEFAULT 0 CHECK (total_requested >= 0),
  package_snapshot JSONB,
  submitted_by VARCHAR(64) REFERENCES users(id) ON DELETE SET NULL,
  submitted_at TIMESTAMPTZ,
  funded_by VARCHAR(64) REFERENCES users(id) ON DELETE SET NULL,
  funded_at TIMESTAMPTZ,
  created_by VARCHAR(64) REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_draw_project_number UNIQUE (project_id, draw_number)
);

CREATE INDEX IF NOT EXISTS idx_draws_proj
  ON draw_requests(organization_id, project_id, draw_number DESC);

CREATE TABLE IF NOT EXISTS draw_line_items (
  id VARCHAR(64) PRIMARY KEY,
  organization_id VARCHAR(64) NOT NULL REFERENCES organizations(id) ON DELETE RESTRICT,
  draw_request_id VARCHAR(64) NOT NULL REFERENCES draw_requests(id) ON DELETE CASCADE,
  budget_line_id VARCHAR(64) NOT NULL REFERENCES project_budget_lines(id) ON DELETE RESTRICT,
  vendor_name VARCHAR(200) NOT NULL,
  invoice_number VARCHAR(100) NOT NULL,
  description TEXT,
  amount NUMERIC(15,2) NOT NULL CHECK (amount > 0),
  lien_waiver_required BOOLEAN NOT NULL DEFAULT TRUE,
  lien_waiver_status VARCHAR(32) NOT NULL DEFAULT 'MISSING' CHECK (
    lien_waiver_status IN ('MISSING', 'CONDITIONAL_RECEIVED', 'UNCONDITIONAL_RECEIVED', 'WAIVED')
  ),
  lien_waiver_document_id VARCHAR(64) REFERENCES document_assets(id) ON DELETE SET NULL,
  created_by VARCHAR(64) REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_draw_items_draw
  ON draw_line_items(organization_id, draw_request_id);

-- RBAC Permissions for Construction Finance & Draws
INSERT INTO permissions (id, name, description) VALUES
  ('finance:read', 'Read project budgets, ACR, and draws', 'Inspect project budget lines, change orders, ACR, and lender draws'),
  ('finance:write', 'Manage budgets, change orders, and draft draws', 'Create budget lines, log change orders, build draws, and update lien waivers'),
  ('finance:approve', 'Approve change orders and fund draws', 'Approve change orders and mark lender draws funded')
ON CONFLICT (id) DO NOTHING;

INSERT INTO role_permissions (role_id, permission_id) VALUES
  ('org-admin', 'finance:read'),
  ('org-admin', 'finance:write'),
  ('org-admin', 'finance:approve'),
  ('developer', 'finance:read'),
  ('developer', 'finance:write'),
  ('viewer', 'finance:read'),
  ('platform-admin', 'finance:read')
ON CONFLICT DO NOTHING;
