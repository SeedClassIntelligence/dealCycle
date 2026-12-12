// ══════════════════════════════════════════════════════════════
// scripts/seed-workforce-demo.js
// Cleans any unauthorized project references and seeds generic
// Development-Aligned Workforce & CDC Impact showcase records
// ══════════════════════════════════════════════════════════════
const { query, closePool } = require('../db/pool');
const { DEFAULT_SEVEN_GATES } = require('../db/repositories/workforce.repo');

async function main() {
  const orgId = 'org1';

  // Remove any unauthorized third-party project name if previously seeded
  await query(`DELETE FROM projects WHERE id = 'p-apch-rancho'`);
  await query(`
    UPDATE workforce_placements
    SET gc_partner = 'General Contractor Partner',
        training_location = 'On-Site / Partner Community Training Center',
        next_continuity_project = 'Next Partner Development in Pipeline'
    WHERE organization_id = $1
  `, [orgId]);
  await query(`
    UPDATE workforce_hours_logs
    SET employer = 'General Contractor Partner'
    WHERE organization_id = $1 AND employer ILIKE '%B&H%'
  `, [orgId]);
  await query(`
    UPDATE workforce_support_records
    SET referral_summary = 'Completed county childcare subsidy referral + partner onsite early-childhood intake.'
    WHERE organization_id = $1 AND referral_summary ILIKE '%Advent%'
  `, [orgId]);

  const { rows: projs } = await query('SELECT id FROM projects WHERE organization_id = $1 ORDER BY created_at ASC', [orgId]);
  const pid = projs[0]?.id;
  if (!pid) {
    console.log('[SEED-WORKFORCE] No projects found to seed.');
    await closePool();
    return;
  }

  await query(`
    INSERT INTO workforce_placements (
      id, organization_id, project_id, enabled, cdc_partner, gc_partner,
      training_location, cohort_size_target, classroom_hours_target, supervision_ratio,
      next_continuity_project, project_pct_complete, gates_json
    ) VALUES (
      $1, $2, $3, true, 'A Solution Group CDC', 'General Contractor Partner',
      'On-Site / Partner Community Training Center', 20, 240, '1:5',
      'Next Partner Development in Pipeline', 62, $4::jsonb
    )
    ON CONFLICT (project_id) DO NOTHING
  `, [`wfp_${pid}`, orgId, pid, JSON.stringify(DEFAULT_SEVEN_GATES)]);

  console.log('[SEED-WORKFORCE] Clean generic Development-Aligned Workforce showcase data verified!');
  await closePool();
}

main().catch((err) => {
  console.error('[SEED-WORKFORCE ERROR]', err);
  process.exit(1);
});
