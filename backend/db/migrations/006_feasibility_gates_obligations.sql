-- -------------------------------------------------------------
-- 006_feasibility_gates_obligations.sql
-- DEVOS-DI-2 / DI-3 / DI-5:
--   1. Versioned Underwriting Models & Normalized Sources
--   2. Structured Gate Evaluations (Hard Vetoes + Policy Provenance)
--   3. Configurable 30-Party Obligation Templates & Deal Obligations
-- -------------------------------------------------------------

-- 1. Versioned Underwriting Models (Immutable once SUBMITTED / LOCKED)
CREATE TABLE IF NOT EXISTS underwriting_models (
  id VARCHAR(64) PRIMARY KEY,
  organization_id VARCHAR(64) NOT NULL REFERENCES organizations(id) ON DELETE RESTRICT,
  opportunity_id VARCHAR(64) NOT NULL REFERENCES opportunities(id) ON DELETE CASCADE,
  version_number INTEGER NOT NULL CHECK (version_number >= 1),
  label VARCHAR(200),
  status VARCHAR(32) NOT NULL DEFAULT 'DRAFT' CHECK (status IN ('DRAFT', 'SUBMITTED', 'LOCKED', 'SUPERSEDED')),
  inputs_json JSONB NOT NULL,
  metadata_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  results_json JSONB NOT NULL,
  completeness_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  policy_version_id VARCHAR(64) REFERENCES policy_versions(id) ON DELETE SET NULL,
  checksum VARCHAR(128) NOT NULL,
  created_by VARCHAR(64) REFERENCES users(id) ON DELETE SET NULL,
  submitted_by VARCHAR(64) REFERENCES users(id) ON DELETE SET NULL,
  submitted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_underwriting_opp_version UNIQUE (opportunity_id, version_number)
);

CREATE INDEX IF NOT EXISTS idx_uw_models_opp ON underwriting_models(organization_id, opportunity_id, version_number DESC);

-- 2. Normalized Underwriting Sources (Committed vs. Uncommitted Tracking — NV Sec 6.6)
CREATE TABLE IF NOT EXISTS underwriting_sources (
  id VARCHAR(64) PRIMARY KEY,
  organization_id VARCHAR(64) NOT NULL REFERENCES organizations(id) ON DELETE RESTRICT,
  underwriting_model_id VARCHAR(64) NOT NULL REFERENCES underwriting_models(id) ON DELETE CASCADE,
  source_type VARCHAR(100) NOT NULL,
  name VARCHAR(200) NOT NULL,
  requested_amount NUMERIC(15,2) NOT NULL DEFAULT 0 CHECK (requested_amount >= 0),
  anticipated_amount NUMERIC(15,2) NOT NULL DEFAULT 0 CHECK (anticipated_amount >= 0),
  committed_amount NUMERIC(15,2) NOT NULL DEFAULT 0 CHECK (committed_amount >= 0),
  funded_amount NUMERIC(15,2) NOT NULL DEFAULT 0 CHECK (funded_amount >= 0),
  status VARCHAR(32) NOT NULL DEFAULT 'REQUESTED' CHECK (status IN ('REQUESTED', 'ANTICIPATED', 'COMMITTED', 'FUNDED', 'EXPIRED', 'DECLINED')),
  counterparty VARCHAR(200),
  expires_at DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_uw_sources_model ON underwriting_sources(underwriting_model_id);

-- 3. Structured Gate Evaluations (Policy Provenance + Hard Vetoes)
CREATE TABLE IF NOT EXISTS gate_evaluations (
  id VARCHAR(64) PRIMARY KEY,
  organization_id VARCHAR(64) NOT NULL REFERENCES organizations(id) ON DELETE RESTRICT,
  opportunity_id VARCHAR(64) NOT NULL REFERENCES opportunities(id) ON DELETE CASCADE,
  gate_code VARCHAR(64) NOT NULL,
  policy_version_id VARCHAR(64) REFERENCES policy_versions(id) ON DELETE SET NULL,
  status VARCHAR(32) NOT NULL CHECK (status IN ('PASS', 'FAIL', 'CONDITIONAL', 'INFORMATION_REQUIRED', 'NOT_APPLICABLE')),
  rules_passed JSONB NOT NULL DEFAULT '[]'::jsonb,
  rules_failed JSONB NOT NULL DEFAULT '[]'::jsonb,
  warnings JSONB NOT NULL DEFAULT '[]'::jsonb,
  missing_information JSONB NOT NULL DEFAULT '[]'::jsonb,
  hard_vetoes JSONB NOT NULL DEFAULT '[]'::jsonb,
  evaluated_by VARCHAR(64) REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_gate_evals_opp ON gate_evaluations(organization_id, opportunity_id, created_at DESC);

-- 4. Configurable Party & Obligation Templates (Global Seed + Tenant Customizable)
CREATE TABLE IF NOT EXISTS obligation_templates (
  id VARCHAR(64) PRIMARY KEY,
  organization_id VARCHAR(64) REFERENCES organizations(id) ON DELETE CASCADE,
  party_type VARCHAR(150) NOT NULL,
  deliverable TEXT NOT NULL,
  needed_by_stage VARCHAR(64) NOT NULL,
  blocks_stage VARCHAR(64),
  default_lead_days INTEGER NOT NULL DEFAULT 30,
  validity_days INTEGER,
  jurisdiction_tag VARCHAR(32),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. Deal Obligations (Two-Step Receipt->Accept, Expiry Tracking, Gate Blocking)
CREATE TABLE IF NOT EXISTS deal_obligations (
  id VARCHAR(64) PRIMARY KEY,
  organization_id VARCHAR(64) NOT NULL REFERENCES organizations(id) ON DELETE RESTRICT,
  opportunity_id VARCHAR(64) NOT NULL REFERENCES opportunities(id) ON DELETE CASCADE,
  template_id VARCHAR(64) REFERENCES obligation_templates(id) ON DELETE SET NULL,
  party_type VARCHAR(150) NOT NULL,
  party_name VARCHAR(200) NOT NULL,
  contact_email VARCHAR(255),
  deliverable TEXT NOT NULL,
  needed_by_stage VARCHAR(64) NOT NULL,
  blocks_stage VARCHAR(64),
  status VARCHAR(32) NOT NULL DEFAULT 'REQUESTED' CHECK (status IN (
    'REQUESTED', 'ACKNOWLEDGED', 'IN_PROGRESS', 'RECEIVED', 'UNDER_REVIEW',
    'ACCEPTED', 'REJECTED', 'WAIVED', 'OVERDUE', 'EXPIRED'
  )),
  due_date DATE,
  received_at TIMESTAMPTZ,
  accepted_at TIMESTAMPTZ,
  accepted_by VARCHAR(64) REFERENCES users(id) ON DELETE SET NULL,
  waived_at TIMESTAMPTZ,
  waived_by VARCHAR(64) REFERENCES users(id) ON DELETE SET NULL,
  waiver_reason TEXT,
  validity_days INTEGER,
  expires_at DATE,
  document_ref VARCHAR(200),
  review_notes TEXT,
  created_by VARCHAR(64) REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_deal_obligations_opp_block ON deal_obligations(organization_id, opportunity_id, blocks_stage, status);
CREATE INDEX IF NOT EXISTS idx_deal_obligations_portfolio ON deal_obligations(organization_id, status, due_date);

-- 6. Seed the 30-Party Starting Obligation Library (Global Templates: organization_id IS NULL)
INSERT INTO obligation_templates (id, organization_id, party_type, deliverable, needed_by_stage, blocks_stage, default_lead_days, validity_days, jurisdiction_tag) VALUES
  ('otpl-01', NULL, 'Landowner / seller', 'Parcel number, authority to sell/lease, encumbrances, signed purchase option or ground lease', 'site_control', 'site_control', 30, NULL, NULL),
  ('otpl-02', NULL, 'Sponsor / nonprofit partner', 'Entity documents, good-standing certificate, board approval, set-aside qualification, partnership terms', 'full_underwriting', 'investment_committee', 30, NULL, NULL),
  ('otpl-03', NULL, 'Developer', 'Sources and uses, developer fee & deferral schedule, guarantees, pre-dev budget & financials', 'full_underwriting', 'investment_committee', 21, NULL, NULL),
  ('otpl-04', NULL, 'Real estate and land-use attorney', 'Title review memo, entitlement path memo, option/ground-lease review, legal opinions, closing docs', 'due_diligence', 'site_control', 21, NULL, NULL),
  ('otpl-05', NULL, 'Title company', 'Title commitment, exception documents, ALTA survey review, title policy', 'due_diligence', 'site_control', 21, 180, NULL),
  ('otpl-06', NULL, 'Surveyor', 'ALTA/NSPS survey, boundary and easement drawing, topographic survey', 'due_diligence', 'due_diligence', 30, NULL, NULL),
  ('otpl-07', NULL, 'Civil engineer', 'Site layout, grading and drainage, utility plan, stormwater & traffic study, civil schematics', 'due_diligence', 'full_underwriting', 30, NULL, NULL),
  ('otpl-08', NULL, 'Architect', 'Concept & schematic design, unit mix & area tabulation, code/zoning analysis, construction drawings', 'full_underwriting', 'financing', 45, NULL, NULL),
  ('otpl-09', NULL, 'Geotechnical engineer', 'Soils report with foundation recommendations', 'due_diligence', 'due_diligence', 21, NULL, NULL),
  ('otpl-10', NULL, 'Environmental consultant', 'Phase I Environmental Site Assessment (180-day viability); Phase II if triggered', 'due_diligence', 'due_diligence', 21, 180, NULL),
  ('otpl-11', NULL, 'Appraiser', 'As-is land value and as-complete / as-stabilized market value appraisal', 'full_underwriting', 'financing', 30, 180, NULL),
  ('otpl-12', NULL, 'Market study analyst', 'Market study from state-approved analyst', 'full_underwriting', 'financing', 30, 180, 'NV'),
  ('otpl-13', NULL, 'Cost estimator / general contractor', 'Preliminary cost estimate, GMP/fixed price with schedule of values, bonds, insurance, licenses', 'full_underwriting', 'financing', 30, NULL, NULL),
  ('otpl-14', NULL, 'Equity investor / syndicator', 'LOI with credit pricing & terms, investment commitment, underwriting Q&A, closing docs', 'full_underwriting', 'closing', 30, 90, NULL),
  ('otpl-15', NULL, 'Lender / bond purchaser', 'Term sheet, commitment letter, rate lock, underwriting requests, loan documents', 'full_underwriting', 'closing', 30, 90, NULL),
  ('otpl-16', NULL, 'Bond counsel / issuer', 'Bond documents, tax-exempt bond opinion, regulatory agreement, reimbursement resolution', 'financing', 'closing', 30, NULL, NULL),
  ('otpl-17', NULL, 'Tax-credit counsel', 'Credit-structure legal opinion and partnership documents', 'financing', 'closing', 30, NULL, NULL),
  ('otpl-18', NULL, 'State housing agency (NHD)', 'Credit reservation or bond allocation, carryover & PIS allocations, required construction signage', 'financing', 'financing', 60, 1095, 'NV'),
  ('otpl-19', NULL, 'City planning and zoning', 'Zoning verification letter (ZVL), entitlement approvals, conditions of approval, site plan approval', 'due_diligence', 'financing', 30, NULL, NULL),
  ('otpl-20', NULL, 'City council / local government', 'Local bond authority approval (>=50% local bond authority in NV) and soft-funding resolutions', 'financing', 'financing', 45, NULL, 'NV'),
  ('otpl-21', NULL, 'City building, fire, and public works', 'Permit review comments, fire access approval, utility availability & will-serve', 'due_diligence', 'development', 30, NULL, NULL),
  ('otpl-22', NULL, 'County / city housing funds', 'HOME/CDBG/trust-fund application, binding award commitment (uncommitted gap not counted in NV)', 'full_underwriting', 'investment_committee', 45, 365, 'NV'),
  ('otpl-23', NULL, 'Housing authority', 'Voucher or rental-assistance commitment and HAP contract terms', 'full_underwriting', 'financing', 45, NULL, NULL),
  ('otpl-24', NULL, 'Utility providers', 'Will-serve letters, capacity confirmation, service points', 'due_diligence', 'due_diligence', 21, NULL, NULL),
  ('otpl-25', NULL, 'Energy and green rater', 'Energy plan and compliance certification (NV bond energy & weatherization requirements)', 'financing', 'financing', 30, NULL, 'NV'),
  ('otpl-26', NULL, 'Accessibility consultant', 'Fair Housing and Section 504 design review', 'full_underwriting', 'financing', 30, NULL, NULL),
  ('otpl-27', NULL, 'Property manager', 'Operating budget review, management agreement, lease-up & tenant selection plan, resident services', 'full_underwriting', 'financing', 30, NULL, NULL),
  ('otpl-28', NULL, 'Insurance broker', 'Builder risk, general liability, and property insurance quotes and lender-compliant certificates', 'financing', 'closing', 21, 365, NULL),
  ('otpl-29', NULL, 'Accountant / cost certifier', 'Basis and credit calculations, developer fee analysis, final cost certification', 'full_underwriting', 'development', 30, NULL, NULL),
  ('otpl-30', NULL, 'Community and neighbor representatives', 'Outreach meeting records and letters of support or concern', 'due_diligence', 'due_diligence', 21, NULL, NULL)
ON CONFLICT (id) DO NOTHING;

-- 7. Seed DI-2 / DI-3 / DI-5 RBAC Permissions
INSERT INTO permissions (id, name, description) VALUES
  ('underwriting:read', 'Read underwriting models', 'View deterministic feasibility calculations and saved versions'),
  ('underwriting:write', 'Create and edit underwriting drafts', 'Run feasibility calculations and create draft underwriting models'),
  ('underwriting:submit', 'Submit underwriting models', 'Lock and submit underwriting models after completeness audit'),
  ('gates:evaluate', 'Evaluate policy gates', 'Run tenant policy and hard-veto gate evaluations'),
  ('obligations:read', 'Read party obligations', 'View deal obligations, templates, and portfolio obligations ledger'),
  ('obligations:write', 'Manage party obligations', 'Create obligations and record receipt of deliverables'),
  ('obligations:accept', 'Accept delivered obligations', 'Perform step-2 acceptance review of received party obligations'),
  ('obligations:waive', 'Waive blocking obligations', 'Authorize audited waivers for gate-blocking obligations')
ON CONFLICT (id) DO NOTHING;

INSERT INTO role_permissions (role_id, permission_id) VALUES
  ('org-admin', 'underwriting:read'),
  ('org-admin', 'underwriting:write'),
  ('org-admin', 'underwriting:submit'),
  ('org-admin', 'gates:evaluate'),
  ('org-admin', 'obligations:read'),
  ('org-admin', 'obligations:write'),
  ('org-admin', 'obligations:accept'),
  ('org-admin', 'obligations:waive'),
  ('developer', 'underwriting:read'),
  ('developer', 'underwriting:write'),
  ('developer', 'underwriting:submit'),
  ('developer', 'gates:evaluate'),
  ('developer', 'obligations:read'),
  ('developer', 'obligations:write'),
  ('viewer', 'underwriting:read'),
  ('viewer', 'obligations:read'),
  ('platform-admin', 'underwriting:read'),
  ('platform-admin', 'obligations:read')
ON CONFLICT DO NOTHING;
