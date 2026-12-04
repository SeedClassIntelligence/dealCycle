-- -------------------------------------------------------------
-- 011_workforce_cdc_impact.sql
-- Development-Aligned Workforce & CDC Impact Module
-- Enforces 3-Record Privacy Separation:
--   1. Classroom Record (participants + 240h / 9-module curriculum)
--   2. Work Record (daily hours log + trade competency sign-offs)
--   3. Confidential CHW Support Record (isolated from GC & funders)
-- Plus 7-Gate Placement Package & Multi-Site Continuity
-- -------------------------------------------------------------

CREATE TABLE IF NOT EXISTS workforce_placements (
  id VARCHAR(64) PRIMARY KEY,
  organization_id VARCHAR(64) NOT NULL REFERENCES organizations(id) ON DELETE RESTRICT,
  project_id VARCHAR(64) UNIQUE NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  enabled BOOLEAN NOT NULL DEFAULT TRUE,
  cdc_partner VARCHAR(200) NOT NULL DEFAULT 'A Solution Group CDC',
  gc_partner VARCHAR(200) NOT NULL DEFAULT 'General Contractor Partner',
  training_location VARCHAR(255),
  cohort_size_target INT NOT NULL DEFAULT 20,
  classroom_hours_target INT NOT NULL DEFAULT 240,
  supervision_ratio VARCHAR(50) NOT NULL DEFAULT '1:5',
  active_trades TEXT NOT NULL DEFAULT 'Carpentry & Framing, Concrete, Electrical, Plumbing & HVAC, Finish Work, General Site',
  next_continuity_project VARCHAR(255),
  project_pct_complete INT NOT NULL DEFAULT 35,
  gates_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS workforce_participants (
  id VARCHAR(64) PRIMARY KEY,
  organization_id VARCHAR(64) NOT NULL REFERENCES organizations(id) ON DELETE RESTRICT,
  project_id VARCHAR(64) NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  full_name VARCHAR(200) NOT NULL,
  cohort_number INT NOT NULL DEFAULT 1,
  stage VARCHAR(50) NOT NULL DEFAULT 'training',
  primary_trade VARCHAR(100) NOT NULL DEFAULT 'Carpentry & Framing',
  classroom_hours INT NOT NULL DEFAULT 0,
  attendance_pct INT NOT NULL DEFAULT 100,
  osha30_issued BOOLEAN NOT NULL DEFAULT FALSE,
  cpr_issued BOOLEAN NOT NULL DEFAULT FALSE,
  idp_closed BOOLEAN NOT NULL DEFAULT FALSE,
  competency_signoffs INT NOT NULL DEFAULT 0,
  transfer_packet_ready BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS workforce_hours_logs (
  id VARCHAR(64) PRIMARY KEY,
  organization_id VARCHAR(64) NOT NULL REFERENCES organizations(id) ON DELETE RESTRICT,
  project_id VARCHAR(64) NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  participant_id VARCHAR(64) REFERENCES workforce_participants(id) ON DELETE SET NULL,
  participant_name VARCHAR(200) NOT NULL,
  work_date DATE NOT NULL DEFAULT CURRENT_DATE,
  employer VARCHAR(200) NOT NULL,
  trade VARCHAR(100) NOT NULL,
  tasks_performed TEXT NOT NULL,
  hours NUMERIC(6,2) NOT NULL CHECK (hours > 0),
  competency_item VARCHAR(255),
  supervisor_name VARCHAR(200) NOT NULL,
  supervisor_signed BOOLEAN NOT NULL DEFAULT TRUE,
  section3_eligible BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS workforce_support_records (
  id VARCHAR(64) PRIMARY KEY,
  organization_id VARCHAR(64) NOT NULL REFERENCES organizations(id) ON DELETE RESTRICT,
  project_id VARCHAR(64) NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  participant_code VARCHAR(80) NOT NULL,
  chw_name VARCHAR(200) NOT NULL,
  clinical_supervisor VARCHAR(200) NOT NULL DEFAULT 'Clinical Supervisor (NV Certified)',
  barrier_category VARCHAR(100) NOT NULL,
  voluntary_consent BOOLEAN NOT NULL DEFAULT TRUE,
  medicaid_enrolled BOOLEAN NOT NULL DEFAULT FALSE,
  followup_stage VARCHAR(40) NOT NULL DEFAULT 'active',
  referral_summary TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_wf_participants_proj ON workforce_participants(organization_id, project_id);
CREATE INDEX IF NOT EXISTS idx_wf_hours_proj ON workforce_hours_logs(organization_id, project_id, work_date DESC);
CREATE INDEX IF NOT EXISTS idx_wf_support_proj ON workforce_support_records(organization_id, project_id);
