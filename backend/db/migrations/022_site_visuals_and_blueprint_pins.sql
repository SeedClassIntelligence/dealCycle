-- ══════════════════════════════════════════════════════════════
-- Migration 022: Verified Architect Design Parameters,
-- 360° Site-Pin Tour & Immutable SHA-256 GC Daily Photo Proof,
-- and Clickable Blueprint Sheet Callout Hyperlink Pins
-- ══════════════════════════════════════════════════════════════

-- 1. Architect-verified structural, unit, parking & material parameters per project
CREATE TABLE IF NOT EXISTS project_architect_specs (
  organization_id     VARCHAR(64) NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  project_id          VARCHAR(64) NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  building_count      INTEGER CHECK (building_count IS NULL OR building_count >= 0),
  stories             INTEGER CHECK (stories IS NULL OR stories >= 0),
  parapet_height      VARCHAR(48),
  construction_type   VARCHAR(80),
  total_units         INTEGER CHECK (total_units IS NULL OR total_units >= 0),
  unit_mix_summary    VARCHAR(240),
  avg_unit_sf         INTEGER CHECK (avg_unit_sf IS NULL OR avg_unit_sf >= 0),
  lot_acres           NUMERIC(8,2) CHECK (lot_acres IS NULL OR lot_acres >= 0),
  parking_provided    INTEGER CHECK (parking_provided IS NULL OR parking_provided >= 0),
  parking_required    INTEGER CHECK (parking_required IS NULL OR parking_required >= 0),
  setback_summary     VARCHAR(220),
  exterior_materials  TEXT,
  color_palette       VARCHAR(240),
  roof_canopy_style   VARCHAR(180),
  window_style        VARCHAR(180),
  climate_landscaping VARCHAR(180),
  amenities           TEXT,
  architect_notes     TEXT,
  verification_status VARCHAR(24) NOT NULL DEFAULT 'DRAFT'
    CHECK (verification_status IN ('DRAFT', 'ARCHITECT_VERIFIED')),
  verified_by         VARCHAR(140),
  verified_at         TIMESTAMPTZ,
  updated_by          VARCHAR(140),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (organization_id, project_id)
);

-- 2. Interactive clickable tour & jobsite-capture pins on a project's 2D site plan
CREATE TABLE IF NOT EXISTS site_tour_pins (
  id              VARCHAR(64) PRIMARY KEY,
  organization_id VARCHAR(64) NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  project_id      VARCHAR(64) NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  label           VARCHAR(120) NOT NULL,
  zone_type       VARCHAR(32) NOT NULL DEFAULT 'EXTERIOR'
    CHECK (zone_type IN ('EXTERIOR', 'INTERIOR', 'COURTYARD', 'PARKING', 'ELEVATION', 'ROOF_MEP')),
  x_pct           NUMERIC(5,2) NOT NULL CHECK (x_pct >= 0 AND x_pct <= 100),
  y_pct           NUMERIC(5,2) NOT NULL CHECK (y_pct >= 0 AND y_pct <= 100),
  floor_level     VARCHAR(48) NOT NULL DEFAULT 'Site Plan',
  notes           TEXT,
  created_by      VARCHAR(140),
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_site_tour_pins_proj
  ON site_tour_pins (organization_id, project_id, created_at ASC);

-- 3. Immutable raw GC/sub daily photos, 360° uploads & clearly separated AI concept renders
CREATE TABLE IF NOT EXISTS site_pin_captures (
  id                   VARCHAR(64) PRIMARY KEY,
  organization_id      VARCHAR(64) NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  pin_id               VARCHAR(64) NOT NULL REFERENCES site_tour_pins(id) ON DELETE CASCADE,
  project_id           VARCHAR(64) NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  capture_kind         VARCHAR(24) NOT NULL
    CHECK (capture_kind IN ('RAW_PHOTO', 'RAW_360', 'AI_CONCEPT', 'AI_360_CONCEPT')),
  is_raw_evidence      BOOLEAN NOT NULL DEFAULT TRUE,
  title                VARCHAR(180),
  captured_date        DATE NOT NULL DEFAULT CURRENT_DATE,
  trade_phase          VARCHAR(80),
  claimed_pct_complete INTEGER CHECK (claimed_pct_complete IS NULL OR (claimed_pct_complete >= 0 AND claimed_pct_complete <= 100)),
  file_rel_path        TEXT NOT NULL,
  sha256_hash          VARCHAR(64) NOT NULL,
  mime_type            VARCHAR(64) NOT NULL DEFAULT 'image/jpeg',
  byte_size            INTEGER NOT NULL DEFAULT 0,
  prompt_used          TEXT,
  notes                TEXT,
  ai_check_summary     TEXT,
  ai_checked_at        TIMESTAMPTZ,
  uploaded_by          VARCHAR(140),
  uploader_role        VARCHAR(64),
  created_at           TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_site_captures_pin_date
  ON site_pin_captures (pin_id, captured_date DESC, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_site_captures_org_proj
  ON site_pin_captures (organization_id, project_id, captured_date DESC);

-- 4. Clickable section / detail callout hyperlinks on blueprint sheets
CREATE TABLE IF NOT EXISTS blueprint_sheet_pins (
  id              VARCHAR(64) PRIMARY KEY,
  organization_id VARCHAR(64) NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  project_id      VARCHAR(64) NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  source_sheet    VARCHAR(120) NOT NULL,
  callout_label   VARCHAR(80) NOT NULL,
  target_sheet    VARCHAR(120) NOT NULL,
  x_pct           NUMERIC(5,2) NOT NULL CHECK (x_pct >= 0 AND x_pct <= 100),
  y_pct           NUMERIC(5,2) NOT NULL CHECK (y_pct >= 0 AND y_pct <= 100),
  note            VARCHAR(240),
  created_by      VARCHAR(140),
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_blueprint_pins_org_proj
  ON blueprint_sheet_pins (organization_id, project_id, source_sheet);
