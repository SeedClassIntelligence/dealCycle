-- -------------------------------------------------------------
-- 005_development_intelligence_and_agreements.sql
-- DEVOS-DI-1 Development Intelligence & Multi-Party Onboarding:
--   1. External Organizations & Contacts (Relationship Intelligence)
--   2. Properties & Multi-Parcel Records (3-Tier Yield + Completeness)
--   3. Opportunities (Separate from Projects, Governed 12-Stage Lifecycle)
--   4. Deal-Scoped Party Onboarding & Multi-Party Portal Agreements
-- -------------------------------------------------------------

-- 1. External Organizations (Churches, Municipalities, CDCs, Landowners, Brokers, Lenders)
CREATE TABLE IF NOT EXISTS external_organizations (
  id VARCHAR(64) PRIMARY KEY,
  organization_id VARCHAR(64) NOT NULL REFERENCES organizations(id) ON DELETE RESTRICT,
  name VARCHAR(200) NOT NULL,
  entity_type VARCHAR(100) NOT NULL,
  city VARCHAR(120),
  state VARCHAR(32),
  relationship_lead VARCHAR(120),
  relationship_status VARCHAR(64) NOT NULL DEFAULT 'Prospective',
  notes TEXT,
  tags JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_by VARCHAR(64) REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_ext_orgs_tenant ON external_organizations(organization_id, name);

-- 2. Contacts (Separate from External Organizations)
CREATE TABLE IF NOT EXISTS contacts (
  id VARCHAR(64) PRIMARY KEY,
  organization_id VARCHAR(64) NOT NULL REFERENCES organizations(id) ON DELETE RESTRICT,
  external_organization_id VARCHAR(64) REFERENCES external_organizations(id) ON DELETE RESTRICT,
  name VARCHAR(200) NOT NULL,
  title VARCHAR(150),
  email VARCHAR(255),
  phone VARCHAR(64),
  notes TEXT,
  created_by VARCHAR(64) REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_contacts_tenant_org ON contacts(organization_id, external_organization_id);

-- 3. Properties (Site Intelligence with 3-Tier Yield & Information Completeness)
CREATE TABLE IF NOT EXISTS properties (
  id VARCHAR(64) PRIMARY KEY,
  organization_id VARCHAR(64) NOT NULL REFERENCES organizations(id) ON DELETE RESTRICT,
  name VARCHAR(200) NOT NULL,
  address VARCHAR(255),
  city VARCHAR(120),
  state VARCHAR(32),
  jurisdiction VARCHAR(150),
  ownership VARCHAR(200),
  asking_price NUMERIC(15,2) CHECK (asking_price IS NULL OR asking_price >= 0),
  acquisition_structure VARCHAR(100),
  zoning VARCHAR(120),
  future_land_use VARCHAR(120),
  overlay_districts TEXT,
  max_far NUMERIC(8,2),
  max_height_feet NUMERIC(8,2),
  parking_ratio NUMERIC(6,2),
  utilities_status VARCHAR(120),
  flood_risk VARCHAR(120),
  environmental_condition VARCHAR(120),
  geotech_condition VARCHAR(120),
  entitlement_pathway VARCHAR(150),
  theoretical_yield INTEGER CHECK (theoretical_yield IS NULL OR theoretical_yield >= 0),
  planning_yield INTEGER CHECK (planning_yield IS NULL OR planning_yield >= 0),
  underwritten_yield INTEGER CHECK (underwritten_yield IS NULL OR underwritten_yield >= 0),
  completeness_pct INTEGER NOT NULL DEFAULT 0 CHECK (completeness_pct BETWEEN 0 AND 100),
  created_by VARCHAR(64) REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_properties_tenant ON properties(organization_id, state, city);

-- 4. Parcels (One Property can hold one or many Parcels)
CREATE TABLE IF NOT EXISTS parcels (
  id VARCHAR(64) PRIMARY KEY,
  organization_id VARCHAR(64) NOT NULL REFERENCES organizations(id) ON DELETE RESTRICT,
  property_id VARCHAR(64) NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
  apn VARCHAR(120) NOT NULL,
  acreage NUMERIC(10,4) CHECK (acreage IS NULL OR acreage >= 0),
  existing_use VARCHAR(200),
  easements TEXT,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_property_parcel_apn UNIQUE (property_id, apn)
);

CREATE INDEX IF NOT EXISTS idx_parcels_property ON parcels(property_id);

-- 5. Opportunities (Separate aggregate from Projects; Governed 12-stage + terminal states)
CREATE TABLE IF NOT EXISTS opportunities (
  id VARCHAR(64) PRIMARY KEY,
  organization_id VARCHAR(64) NOT NULL REFERENCES organizations(id) ON DELETE RESTRICT,
  code VARCHAR(100),
  name VARCHAR(200) NOT NULL,
  source_type VARCHAR(100) NOT NULL,
  external_organization_id VARCHAR(64) REFERENCES external_organizations(id) ON DELETE RESTRICT,
  primary_contact_id VARCHAR(64) REFERENCES contacts(id) ON DELETE SET NULL,
  property_id VARCHAR(64) REFERENCES properties(id) ON DELETE RESTRICT,
  housing_concept VARCHAR(120),
  affordability_target VARCHAR(200),
  target_closing_date DATE,
  description TEXT,
  stage VARCHAR(64) NOT NULL DEFAULT 'intake' CHECK (stage IN (
    'lead', 'intake', 'initial_screen', 'site_qualification',
    'preliminary_underwriting', 'due_diligence', 'site_control',
    'full_underwriting', 'investment_committee', 'financing',
    'closing', 'development', 'declined', 'no_go', 'completed'
  )),
  decision_status VARCHAR(64) NOT NULL DEFAULT 'HOLD' CHECK (decision_status IN (
    'DECLINE', 'NO_GO', 'HOLD', 'WATCH', 'CONDITIONAL_GO', 'GO', 'INVESTMENT_COMMITTEE_APPROVED'
  )),
  promoted_project_id VARCHAR(64) REFERENCES projects(id) ON DELETE SET NULL,
  created_by VARCHAR(64) REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_opportunities_tenant_stage ON opportunities(organization_id, stage);
CREATE INDEX IF NOT EXISTS idx_opportunities_ext_org ON opportunities(organization_id, external_organization_id);

-- 6. Deal-Scoped Party Onboarding (Internal & External Collaborators per Opportunity)
CREATE TABLE IF NOT EXISTS opportunity_parties (
  id VARCHAR(64) PRIMARY KEY,
  organization_id VARCHAR(64) NOT NULL REFERENCES organizations(id) ON DELETE RESTRICT,
  opportunity_id VARCHAR(64) NOT NULL REFERENCES opportunities(id) ON DELETE CASCADE,
  party_role VARCHAR(120) NOT NULL,
  external_organization_id VARCHAR(64) REFERENCES external_organizations(id) ON DELETE RESTRICT,
  contact_id VARCHAR(64) REFERENCES contacts(id) ON DELETE SET NULL,
  user_id VARCHAR(64) REFERENCES users(id) ON DELETE SET NULL,
  signer_name VARCHAR(200) NOT NULL,
  signer_email VARCHAR(255) NOT NULL,
  access_level VARCHAR(64) NOT NULL DEFAULT 'EXTERNAL_PENDING_NDA' CHECK (access_level IN (
    'INTERNAL_TEAM', 'EXTERNAL_PENDING_NDA', 'EXTERNAL_ACTIVE', 'REVOKED'
  )),
  created_by VARCHAR(64) REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_opp_parties_opp ON opportunity_parties(organization_id, opportunity_id);

-- 7. Reusable Agreement Templates (NDAs, Co-Dev/JV, Fee Splits, CDC MOUs, LOIs, Consultant Engagements)
CREATE TABLE IF NOT EXISTS agreement_templates (
  id VARCHAR(64) PRIMARY KEY,
  organization_id VARCHAR(64) NOT NULL REFERENCES organizations(id) ON DELETE RESTRICT,
  code VARCHAR(100) NOT NULL,
  name VARCHAR(200) NOT NULL,
  agreement_type VARCHAR(64) NOT NULL,
  unlocks_deal_room BOOLEAN NOT NULL DEFAULT FALSE,
  body_template TEXT NOT NULL,
  created_by VARCHAR(64) REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_agreement_template_org_code UNIQUE (organization_id, code)
);

-- 8. Tailored Per-Deal Multi-Party Agreements
CREATE TABLE IF NOT EXISTS deal_agreements (
  id VARCHAR(64) PRIMARY KEY,
  organization_id VARCHAR(64) NOT NULL REFERENCES organizations(id) ON DELETE RESTRICT,
  opportunity_id VARCHAR(64) NOT NULL REFERENCES opportunities(id) ON DELETE CASCADE,
  template_id VARCHAR(64) REFERENCES agreement_templates(id) ON DELETE SET NULL,
  title VARCHAR(255) NOT NULL,
  agreement_type VARCHAR(64) NOT NULL DEFAULT 'GENERAL',
  unlocks_deal_room BOOLEAN NOT NULL DEFAULT FALSE,
  variables_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  rendered_body TEXT NOT NULL,
  checksum VARCHAR(128) NOT NULL,
  status VARCHAR(32) NOT NULL DEFAULT 'DRAFT' CHECK (status IN (
    'DRAFT', 'SENT', 'PARTIALLY_SIGNED', 'EXECUTED', 'VOIDED'
  )),
  sent_at TIMESTAMPTZ,
  executed_at TIMESTAMPTZ,
  created_by VARCHAR(64) REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_deal_agreements_opp ON deal_agreements(organization_id, opportunity_id);

-- 9. Multi-Party Agreement Signatures (Audit-Grade Execution Record)
CREATE TABLE IF NOT EXISTS agreement_signatures (
  id VARCHAR(64) PRIMARY KEY,
  organization_id VARCHAR(64) NOT NULL REFERENCES organizations(id) ON DELETE RESTRICT,
  deal_agreement_id VARCHAR(64) NOT NULL REFERENCES deal_agreements(id) ON DELETE CASCADE,
  opportunity_party_id VARCHAR(64) NOT NULL REFERENCES opportunity_parties(id) ON DELETE RESTRICT,
  signer_name VARCHAR(200) NOT NULL,
  signer_email VARCHAR(255) NOT NULL,
  status VARCHAR(32) NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'SIGNED', 'DECLINED')),
  typed_name VARCHAR(200),
  consent_accepted BOOLEAN NOT NULL DEFAULT FALSE,
  signed_at TIMESTAMPTZ,
  signer_ip VARCHAR(64),
  signature_hash VARCHAR(128),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_agreement_signer_party UNIQUE (deal_agreement_id, opportunity_party_id)
);

CREATE INDEX IF NOT EXISTS idx_agreement_sigs_agr ON agreement_signatures(deal_agreement_id);

-- 10. Seed DI-1 RBAC Permissions & Role Mappings
INSERT INTO permissions (id, name, description) VALUES
  ('relationships:read', 'Read partner relationships', 'View external organizations and contacts'),
  ('relationships:write', 'Manage partner relationships', 'Create and update external organizations and contacts'),
  ('properties:read', 'Read property intelligence', 'View properties, parcels, yields, and completeness'),
  ('properties:write', 'Manage property intelligence', 'Create and update properties and parcels'),
  ('opportunities:read', 'Read development opportunities', 'View opportunity pipeline and deal parties'),
  ('opportunities:write', 'Manage development opportunities', 'Create opportunities, advance stages, and onboard deal parties'),
  ('agreements:read', 'Read onboarding agreements', 'View agreement templates, deal agreements, and signature certificates'),
  ('agreements:write', 'Manage onboarding agreements', 'Create templates, generate per-deal agreements, and send for signature'),
  ('agreements:sign', 'Sign deal agreements', 'Execute portal signatures on deal agreements')
ON CONFLICT (id) DO NOTHING;

INSERT INTO role_permissions (role_id, permission_id) VALUES
  ('org-admin', 'relationships:read'),
  ('org-admin', 'relationships:write'),
  ('org-admin', 'properties:read'),
  ('org-admin', 'properties:write'),
  ('org-admin', 'opportunities:read'),
  ('org-admin', 'opportunities:write'),
  ('org-admin', 'agreements:read'),
  ('org-admin', 'agreements:write'),
  ('org-admin', 'agreements:sign'),
  ('developer', 'relationships:read'),
  ('developer', 'relationships:write'),
  ('developer', 'properties:read'),
  ('developer', 'properties:write'),
  ('developer', 'opportunities:read'),
  ('developer', 'opportunities:write'),
  ('developer', 'agreements:read'),
  ('developer', 'agreements:write'),
  ('developer', 'agreements:sign'),
  ('viewer', 'relationships:read'),
  ('viewer', 'properties:read'),
  ('viewer', 'opportunities:read'),
  ('viewer', 'agreements:read'),
  ('platform-admin', 'relationships:read'),
  ('platform-admin', 'properties:read'),
  ('platform-admin', 'opportunities:read'),
  ('platform-admin', 'agreements:read')
ON CONFLICT DO NOTHING;
