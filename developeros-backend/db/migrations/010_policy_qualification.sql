-- DEVOS-DI-2 / WP4: Policy & Gate Engine (qualification).
-- Contract: docs/DEVOS-DI2-ACCEPTANCE-CONTRACT.md (revision 2, A1–A4), with
-- the founder-accepted defaults for the four open points (§10).
--
-- Policy is tenant data: this migration ships no policy, no criteria and no
-- thresholds. Tenant integrity is relational (composite same-tenant foreign
-- keys); published policy content, qualifications, candidate-attribute
-- versions and location-evidence versions are protected in the database.
-- DI-1 and EF-3 objects are used, not modified.
--
-- A2: the JSON type of a stored candidate value is deliberately NOT
-- constrained here. New writes are type-validated by the API; values loaded by
-- a historical import stay representable and evaluate to TYPE_MISMATCH.

-- ── Policy profiles ─────────────────────────────────────────────────────────
CREATE TABLE di_policy_profiles (
  id VARCHAR(64) PRIMARY KEY,
  organization_id VARCHAR(100) NOT NULL REFERENCES organizations(id) ON DELETE RESTRICT,
  name VARCHAR(255) NOT NULL,
  description TEXT,
  is_default BOOLEAN NOT NULL DEFAULT FALSE,
  created_by VARCHAR(100) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT di_policy_profiles_tenant_key UNIQUE (organization_id, id)
);
-- At most one default profile per organization.
CREATE UNIQUE INDEX di_policy_profiles_one_default ON di_policy_profiles (organization_id) WHERE is_default;

-- ── Policy versions ─────────────────────────────────────────────────────────
CREATE TABLE di_policy_versions (
  id VARCHAR(64) PRIMARY KEY,
  organization_id VARCHAR(100) NOT NULL REFERENCES organizations(id) ON DELETE RESTRICT,
  profile_id VARCHAR(64) NOT NULL,
  version INT NOT NULL CHECK (version >= 1),
  state VARCHAR(16) NOT NULL DEFAULT 'DRAFT' CHECK (state IN ('DRAFT', 'PUBLISHED', 'RETIRED')),
  content_hash VARCHAR(64),
  created_by VARCHAR(100) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  published_by VARCHAR(100),
  published_at TIMESTAMPTZ,
  retired_at TIMESTAMPTZ,
  CONSTRAINT di_policy_versions_tenant_key UNIQUE (organization_id, id),
  CONSTRAINT di_policy_versions_number_unique UNIQUE (profile_id, version),
  CONSTRAINT di_policy_versions_profile_same_tenant FOREIGN KEY (organization_id, profile_id)
    REFERENCES di_policy_profiles (organization_id, id) ON DELETE RESTRICT
);
-- At most one DRAFT per profile (the API answers 409 before this is reached).
CREATE UNIQUE INDEX di_policy_versions_one_draft ON di_policy_versions (organization_id, profile_id) WHERE state = 'DRAFT';

-- ── Policy criteria ─────────────────────────────────────────────────────────
CREATE TABLE di_policy_criteria (
  id VARCHAR(64) PRIMARY KEY,
  organization_id VARCHAR(100) NOT NULL REFERENCES organizations(id) ON DELETE RESTRICT,
  policy_version_id VARCHAR(64) NOT NULL,
  position INT NOT NULL CHECK (position >= 1),
  criterion_key VARCHAR(64) NOT NULL CHECK (criterion_key ~ '^[a-z0-9_.-]{1,64}$'),
  label TEXT NOT NULL CHECK (length(btrim(label)) > 0),
  kind VARCHAR(16) NOT NULL CHECK (kind IN ('HARD_VETO', 'HOLD', 'WATCH', 'CONDITION')),
  subject VARCHAR(96) NOT NULL,
  operator VARCHAR(8) NOT NULL CHECK (operator IN ('eq', 'neq', 'in', 'not_in', 'gt', 'gte', 'lt', 'lte', 'between')),
  operand JSONB NOT NULL,
  rationale TEXT,
  allow_not_applicable BOOLEAN NOT NULL DEFAULT FALSE,
  CONSTRAINT di_policy_criteria_key_unique UNIQUE (policy_version_id, criterion_key),
  CONSTRAINT di_policy_criteria_position_unique UNIQUE (policy_version_id, position),
  CONSTRAINT di_policy_criteria_version_same_tenant FOREIGN KEY (organization_id, policy_version_id)
    REFERENCES di_policy_versions (organization_id, id) ON DELETE RESTRICT
);
CREATE INDEX idx_di_policy_criteria_org_version ON di_policy_criteria (organization_id, policy_version_id, position);

-- ── Candidate attributes (Opportunity aggregate, versioned per key) ────────
CREATE TABLE di_candidate_attributes (
  id VARCHAR(100) PRIMARY KEY,
  organization_id VARCHAR(100) NOT NULL REFERENCES organizations(id) ON DELETE RESTRICT,
  opportunity_id VARCHAR(64) NOT NULL,
  attribute_key VARCHAR(64) NOT NULL CHECK (attribute_key IN (
    'proposed_units', 'affordable_units', 'proposed_stories', 'product_type', 'development_type', 'target_population')),
  value JSONB,
  value_status VARCHAR(16) NOT NULL CHECK (value_status IN ('KNOWN', 'UNKNOWN', 'NOT_APPLICABLE')),
  version INT NOT NULL CHECK (version >= 1),
  source_type VARCHAR(32) NOT NULL CHECK (source_type IN ('USER_ENTRY', 'PUBLIC_RECORD', 'DOCUMENT', 'CONNECTED_SYSTEM', 'SYSTEM_DERIVED')),
  source_reference TEXT,
  recorded_by VARCHAR(100) NOT NULL,
  recorded_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  -- Status discipline (not JSON type, see A2 above).
  CONSTRAINT di_candidate_attributes_value_matches_status CHECK (
    (value_status = 'KNOWN' AND value IS NOT NULL AND value <> 'null'::jsonb) OR
    (value_status <> 'KNOWN' AND value IS NULL)),
  -- Organization-led: equivalent to UNIQUE (opportunity_id, attribute_key, version)
  -- because the same-tenant FK pins organization_id to the opportunity's, and it
  -- lets a cross-tenant reference fail on the FK (23503) rather than on a collision.
  CONSTRAINT di_candidate_attributes_version_unique UNIQUE (organization_id, opportunity_id, attribute_key, version),
  CONSTRAINT di_candidate_attributes_same_tenant FOREIGN KEY (organization_id, opportunity_id)
    REFERENCES di_opportunities (organization_id, id) ON DELETE RESTRICT
);

-- ── Location evidence (A3: whole-address snapshots per version) ────────────
CREATE TABLE di_location_evidence (
  id VARCHAR(100) PRIMARY KEY,
  organization_id VARCHAR(100) NOT NULL REFERENCES organizations(id) ON DELETE RESTRICT,
  property_id VARCHAR(64) NOT NULL,
  version INT NOT NULL CHECK (version >= 1),
  city VARCHAR(120),
  region VARCHAR(120),
  postal_code VARCHAR(32),
  country VARCHAR(64),
  source_type VARCHAR(32) NOT NULL CHECK (source_type IN ('USER_ENTRY', 'PUBLIC_RECORD', 'DOCUMENT', 'CONNECTED_SYSTEM', 'SYSTEM_DERIVED')),
  source_reference TEXT,
  recorded_by VARCHAR(100) NOT NULL,
  recorded_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  -- Contract UNIQUE (property_id, version), organization-led for the same reason
  -- as candidate attributes (the FK fixes organization_id to the property's).
  CONSTRAINT di_location_evidence_version_unique UNIQUE (organization_id, property_id, version),
  CONSTRAINT di_location_evidence_same_tenant FOREIGN KEY (organization_id, property_id)
    REFERENCES di_properties (organization_id, id) ON DELETE RESTRICT
);

-- ── Qualifications (append-only screening records) ─────────────────────────
CREATE TABLE di_qualifications (
  id VARCHAR(64) PRIMARY KEY,
  organization_id VARCHAR(100) NOT NULL REFERENCES organizations(id) ON DELETE RESTRICT,
  opportunity_id VARCHAR(64) NOT NULL,
  policy_version_id VARCHAR(64) NOT NULL,
  policy_content_hash VARCHAR(64) NOT NULL,
  as_of TIMESTAMPTZ NOT NULL,
  outcome VARCHAR(24) NOT NULL CHECK (outcome IN ('GO', 'CONDITIONAL_GO', 'WATCH', 'HOLD', 'NO_GO', 'INFORMATION_REQUIRED')),
  criteria_results JSONB NOT NULL CHECK (jsonb_typeof(criteria_results) = 'array'),
  inputs JSONB NOT NULL CHECK (jsonb_typeof(inputs) = 'object'),
  evaluated_by VARCHAR(100) NOT NULL,
  evaluated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  supersedes VARCHAR(64),
  -- Report fields kept with the record so it reads back exactly as issued.
  policy_profile_id VARCHAR(64),
  policy_version INT,
  run_precondition JSONB,
  gate0 JSONB,
  conditions JSONB,
  CONSTRAINT di_qualifications_tenant_key UNIQUE (organization_id, id),
  CONSTRAINT di_qualifications_opportunity_same_tenant FOREIGN KEY (organization_id, opportunity_id)
    REFERENCES di_opportunities (organization_id, id) ON DELETE RESTRICT,
  CONSTRAINT di_qualifications_policy_same_tenant FOREIGN KEY (organization_id, policy_version_id)
    REFERENCES di_policy_versions (organization_id, id) ON DELETE RESTRICT,
  CONSTRAINT di_qualifications_supersedes_same_tenant FOREIGN KEY (organization_id, supersedes)
    REFERENCES di_qualifications (organization_id, id) ON DELETE RESTRICT
);
CREATE INDEX idx_di_qualifications_org_opp ON di_qualifications (organization_id, opportunity_id, evaluated_at);

-- ── Published content is immutable ─────────────────────────────────────────
-- Versions: DRAFT may be edited or published; after publish the only change is
-- PUBLISHED → RETIRED (setting retired_at); identity and hash never change.
CREATE OR REPLACE FUNCTION devos_di_policy_version_guard() RETURNS trigger
LANGUAGE plpgsql SET search_path = public, pg_temp AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF OLD.state <> 'DRAFT' THEN
      RAISE EXCEPTION 'published policy version % cannot be deleted', OLD.id USING ERRCODE = '55000';
    END IF;
    RETURN OLD;
  END IF;
  IF NEW.id IS DISTINCT FROM OLD.id OR NEW.organization_id IS DISTINCT FROM OLD.organization_id THEN
    RAISE EXCEPTION 'policy version identity cannot change' USING ERRCODE = '55000';
  END IF;
  IF OLD.state = 'DRAFT' THEN
    IF NEW.state NOT IN ('DRAFT', 'PUBLISHED') THEN
      RAISE EXCEPTION 'a DRAFT policy version can only be published' USING ERRCODE = '55000';
    END IF;
    RETURN NEW;
  END IF;
  IF NEW.profile_id IS DISTINCT FROM OLD.profile_id OR NEW.version IS DISTINCT FROM OLD.version
     OR NEW.content_hash IS DISTINCT FROM OLD.content_hash OR NEW.published_by IS DISTINCT FROM OLD.published_by
     OR NEW.published_at IS DISTINCT FROM OLD.published_at OR NEW.created_by IS DISTINCT FROM OLD.created_by
     OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
    RAISE EXCEPTION 'published policy version % is immutable', OLD.id USING ERRCODE = '55000';
  END IF;
  IF OLD.state = 'PUBLISHED' AND NEW.state = 'RETIRED' THEN
    RETURN NEW;
  END IF;
  RAISE EXCEPTION 'policy version % cannot change from % to %', OLD.id, OLD.state, NEW.state USING ERRCODE = '55000';
END;
$$;
CREATE TRIGGER di_policy_versions_guard BEFORE UPDATE OR DELETE ON di_policy_versions
FOR EACH ROW EXECUTE FUNCTION devos_di_policy_version_guard();

-- Criteria may only be written while their version is DRAFT. FOR SHARE makes a
-- concurrent publish wait for (or be waited on by) the criteria write.
CREATE OR REPLACE FUNCTION devos_di_policy_criteria_guard() RETURNS trigger
LANGUAGE plpgsql SET search_path = public, pg_temp AS $$
DECLARE
  v_state TEXT;
BEGIN
  IF TG_OP IN ('UPDATE', 'DELETE') THEN
    SELECT state INTO v_state FROM di_policy_versions WHERE id = OLD.policy_version_id FOR SHARE;
    IF v_state IS DISTINCT FROM 'DRAFT' THEN
      RAISE EXCEPTION 'criteria of a % policy version are immutable', coalesce(v_state, 'missing') USING ERRCODE = '55000';
    END IF;
  END IF;
  IF TG_OP IN ('INSERT', 'UPDATE') THEN
    SELECT state INTO v_state FROM di_policy_versions WHERE id = NEW.policy_version_id FOR SHARE;
    IF v_state IS NOT NULL AND v_state <> 'DRAFT' THEN
      RAISE EXCEPTION 'criteria of a % policy version are immutable', v_state USING ERRCODE = '55000';
    END IF;
    RETURN NEW;
  END IF;
  RETURN OLD;
END;
$$;
CREATE TRIGGER di_policy_criteria_guard BEFORE INSERT OR UPDATE OR DELETE ON di_policy_criteria
FOR EACH ROW EXECUTE FUNCTION devos_di_policy_criteria_guard();

-- ── Append-only records (DI-1 guard functions, reused unchanged) ───────────
CREATE TRIGGER di_qualifications_no_update BEFORE UPDATE ON di_qualifications
FOR EACH ROW EXECUTE FUNCTION devos_di_block_history_update();
CREATE TRIGGER di_qualifications_no_delete BEFORE DELETE ON di_qualifications
FOR EACH ROW EXECUTE FUNCTION devos_di_block_history_delete();
CREATE TRIGGER di_candidate_attributes_no_update BEFORE UPDATE ON di_candidate_attributes
FOR EACH ROW EXECUTE FUNCTION devos_di_block_history_update();
CREATE TRIGGER di_candidate_attributes_no_delete BEFORE DELETE ON di_candidate_attributes
FOR EACH ROW EXECUTE FUNCTION devos_di_block_history_delete();
CREATE TRIGGER di_location_evidence_no_update BEFORE UPDATE ON di_location_evidence
FOR EACH ROW EXECUTE FUNCTION devos_di_block_history_update();
CREATE TRIGGER di_location_evidence_no_delete BEFORE DELETE ON di_location_evidence
FOR EACH ROW EXECUTE FUNCTION devos_di_block_history_delete();

-- ── EF-3 audit capture (existing frozen function) ──────────────────────────
DO $$
DECLARE
  t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY['di_policy_profiles', 'di_policy_versions', 'di_policy_criteria',
                           'di_candidate_attributes', 'di_location_evidence', 'di_qualifications'] LOOP
    EXECUTE format('CREATE TRIGGER devos_audit_capture AFTER INSERT OR UPDATE OR DELETE ON %I FOR EACH ROW EXECUTE FUNCTION devos_capture_audit_event()', t);
  END LOOP;
END $$;

-- ── Permissions (EF-2) ─────────────────────────────────────────────────────
INSERT INTO permissions (id, name, description) VALUES
  ('policies:read', 'View policies', 'Read the organization''s development policy profiles and versions'),
  ('policies:manage', 'Manage policies', 'Author, publish and retire development policy versions'),
  ('qualifications:read', 'View qualifications', 'Read policy screening results'),
  ('qualifications:run', 'Run qualification', 'Screen an opportunity against a published policy')
ON CONFLICT (id) DO NOTHING;

INSERT INTO role_permissions (role_id, permission_id) VALUES
  ('org-admin', 'policies:read'),
  ('org-admin', 'policies:manage'),
  ('org-admin', 'qualifications:read'),
  ('org-admin', 'qualifications:run'),
  ('developer', 'policies:read'),
  ('developer', 'qualifications:read'),
  ('developer', 'qualifications:run'),
  ('viewer', 'policies:read'),
  ('viewer', 'qualifications:read')
ON CONFLICT DO NOTHING;
-- platform-admin deliberately receives no DI-2 permission.
