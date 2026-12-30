-- -------------------------------------------------------------
-- 012_invoices_and_automations.sql
-- In-Platform Vendor Invoice Circulation (with Duplicate Guardrail)
-- + Role-Based 1-Click Automation Templates & Webhook Connector
-- -------------------------------------------------------------

CREATE TABLE IF NOT EXISTS project_invoices (
  id VARCHAR(64) PRIMARY KEY,
  organization_id VARCHAR(64) NOT NULL REFERENCES organizations(id) ON DELETE RESTRICT,
  project_id VARCHAR(64) NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  vendor_name VARCHAR(200) NOT NULL,
  vendor_role VARCHAR(100) NOT NULL DEFAULT 'Subcontractor',
  invoice_number VARCHAR(100) NOT NULL,
  cost_code VARCHAR(40) NOT NULL DEFAULT '02-100',
  amount NUMERIC(15,2) NOT NULL CHECK (amount > 0),
  waiver_attached BOOLEAN NOT NULL DEFAULT FALSE,
  status VARCHAR(40) NOT NULL DEFAULT 'SUBMITTED',
  notes TEXT,
  submitted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  approved_at TIMESTAMPTZ,
  CONSTRAINT uq_project_vendor_invoice UNIQUE (project_id, vendor_name, invoice_number)
);

CREATE TABLE IF NOT EXISTS organization_automations (
  id VARCHAR(64) PRIMARY KEY,
  organization_id VARCHAR(64) NOT NULL REFERENCES organizations(id) ON DELETE RESTRICT,
  template_key VARCHAR(100) NOT NULL,
  enabled BOOLEAN NOT NULL DEFAULT TRUE,
  webhook_url TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_org_automation_key UNIQUE (organization_id, template_key)
);

CREATE INDEX IF NOT EXISTS idx_proj_invoices_org ON project_invoices(organization_id, project_id, submitted_at DESC);
CREATE INDEX IF NOT EXISTS idx_org_automations ON organization_automations(organization_id);
