-- ══════════════════════════════════════════════════════════════
-- Migration 016: Feasibility Pro Forma Versions & State QAP Profiles
-- ══════════════════════════════════════════════════════════════

CREATE TABLE IF NOT EXISTS feasibility_versions (
  id                TEXT PRIMARY KEY,
  organization_id   TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  project_name      TEXT NOT NULL,
  version_label     TEXT NOT NULL,
  inputs_json       JSONB NOT NULL,
  results_json      JSONB NOT NULL,
  provenance_json   JSONB DEFAULT '{}'::jsonb,
  notes             TEXT,
  created_by        TEXT,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_feas_versions_org
  ON feasibility_versions (organization_id, created_at DESC);

CREATE TABLE IF NOT EXISTS state_qap_profiles (
  id                  TEXT PRIMARY KEY,
  organization_id     TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  state_name          TEXT NOT NULL,
  qap_year            INTEGER NOT NULL DEFAULT 2026,
  source_filename     TEXT,
  per_applicant_cap   NUMERIC(14, 2),
  per_unit_cost_cap   NUMERIC(14, 2),
  dev_fee_cap_pct     NUMERIC(5, 2) DEFAULT 15.0,
  bond_cap_pct        NUMERIC(5, 2) DEFAULT 30.0,
  basis_boost_rules   TEXT,
  deadlines_summary   TEXT,
  scoring_highlights  JSONB DEFAULT '[]'::jsonb,
  raw_analysis_md     TEXT,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_qap_profiles_org
  ON state_qap_profiles (organization_id, created_at DESC);
