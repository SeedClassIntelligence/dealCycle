require('dotenv').config();
const bcrypt = require('bcryptjs');
const { query, closePool } = require('../db/pool');
const { runMigrations } = require('../db/migrate');

async function main() {
  await runMigrations();
  const hash = await bcrypt.hash('DevOS2026!', 10);

  await query(`
    INSERT INTO organizations (id, name, type, plan)
    VALUES ('org1', 'KG Development Group', 'developer', 'Enterprise')
    ON CONFLICT (id) DO NOTHING
  `);

  await query(`
    INSERT INTO users (id, org_id, name, email, password_hash, role, active)
    VALUES ('u-kgdg-admin', 'org1', 'Darnell (Tenant 001 Admin)', 'admin@kgdg.dev', $1, 'admin', true)
    ON CONFLICT (id) DO UPDATE SET password_hash = EXCLUDED.password_hash, active = true
  `, [hash]);

  await query(`
    INSERT INTO memberships (id, user_id, organization_id, role_id, status)
    VALUES ('mem-kgdg-admin', 'u-kgdg-admin', 'org1', 'org-admin', 'ACTIVE')
    ON CONFLICT (user_id, organization_id) DO UPDATE SET role_id = 'org-admin', status = 'ACTIVE'
  `);

  await query(`
    INSERT INTO agreement_templates (
      id, organization_id, code, name, agreement_type, unlocks_deal_room, body_template, created_by
    )
    VALUES (
      'atpl-kgdg-nda', 'org1', 'DEVOS-NDA-ONBOARD-V1',
      'Development Onboarding & Mutual NDA', 'NDA_ONBOARDING', true,
      $1, 'u-kgdg-admin'
    )
    ON CONFLICT (organization_id, code) DO NOTHING
  `, [
    'MUTUAL NON-DISCLOSURE & DEVELOPMENT ONBOARDING AGREEMENT\n\n' +
    'Project: {{dealName}}\n' +
    'Lead Developer: {{developerName}}\n' +
    'Partner: {{partnerName}}\n' +
    'Proposed Fee Split / Terms: {{feeSplitPct}}\n\n' +
    'All confidential underwriting models, schematics, blueprints, and financial projections shared inside the DeveloperOS deal room are strictly confidential and governed by this agreement.',
  ]);

  await query(`
    INSERT INTO opportunities (
      id, organization_id, code, name, source_type, housing_concept, stage, decision_status, created_by
    )
    VALUES (
      'opp-bruce-street', 'org1', 'DEVOS-NV-2026-01',
      '800 N Bruce Street LIHTC (204u)', 'Landowner Direct',
      'Family Affordable (LIHTC)', 'preliminary_underwriting', 'CONDITIONAL_GO', 'u-kgdg-admin'
    )
    ON CONFLICT (id) DO NOTHING
  `);

  console.log('[SEED-LIVE] Tenant 001 (KG Development Group), admin@kgdg.dev, Bruce Street deal, and NDA template seeded cleanly.');
  await closePool();
}

main().catch(err => {
  console.error('[SEED-LIVE ERROR]', err);
  process.exit(1);
});
