// ══════════════════════════════════════════════════════════════
// scripts/seed-demo-showcase.js
// Idempotent rich showcase seed data for DealCycle Execution OS
// Run: node scripts/seed-demo-showcase.js
// ══════════════════════════════════════════════════════════════
const { query, closePool } = require('../db/pool');

async function seed() {
  const orgId = 'org1';

  const { rows: existingProjs } = await query(
    'SELECT id, name FROM projects WHERE organization_id = $1 ORDER BY created_at ASC',
    [orgId]
  );
  const p1Id = existingProjs[0]?.id || 'p-bruce-phase1';

  if (existingProjs.length === 0) {
    await query(`
      INSERT INTO projects (id, organization_id, name, type, city, program, units, affordable_units, budget, phase, phase_label, progress, status)
      VALUES ($1, $2, 'Bruce Street Phase I', '4% LIHTC Multifamily', 'Las Vegas, NV', '4% LIHTC', 204, 204, 58400000, 3, 'Design Dev', 46, 'on-track')
      ON CONFLICT (id) DO NOTHING
    `, [p1Id, orgId]);
  }

  // 2 additional showcase projects (At Risk + Blocked)
  const extraProjects = [
    ['p-silver-creek-wf', 'Silver Creek Workforce Lofts', 'Workforce / Mixed-Income', 'Henderson, NV', '4% Bond + HOME', 148, 90, 41200000, 4, 'Financing', 62, 'at-risk'],
    ['p-desert-palms-sr', 'Desert Palms Senior Residences', '9% LIHTC Senior (62+)', 'North Las Vegas, NV', '9% LIHTC', 120, 120, 34800000, 2, 'Entitlements', 28, 'blocked'],
  ];

  for (const [id, name, type, city, program, units, aff, budget, phase, phaseLabel, progress, status] of extraProjects) {
    await query(`
      INSERT INTO projects (id, organization_id, name, type, city, program, units, affordable_units, budget, phase, phase_label, progress, status)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
      ON CONFLICT (id) DO NOTHING
    `, [id, orgId, name, type, city, program, units, aff, budget, phase, phaseLabel, progress, status]);
  }

  // Partners (Architect, Civil, Structural, Landscape, GC)
  const demoPartners = [
    ['pt-demo-arch', orgId, 'Studio K Architecture', 'Architectural', 'SK'],
    ['pt-demo-civil', orgId, 'Desert Civil Engineers', 'Civil', 'DC'],
    ['pt-demo-struct', orgId, 'Apex Structural Group', 'Structural', 'AS'],
    ['pt-demo-land', orgId, 'Southwest Landscape Co.', 'Landscape', 'SL'],
    ['pt-demo-gc', orgId, 'Summit Builders GC', 'General Contractor', 'SB'],
  ];

  for (const [id, oid, name, role, init] of demoPartners) {
    await query(`
      INSERT INTO partners (id, org_id, name, role, initials)
      VALUES ($1, $2, $3, $4, $5)
      ON CONFLICT (id) DO NOTHING
    `, [id, oid, name, role, init]);
  }

  // Contracts (Executed, Pending, Missing Landscape)
  const demoContracts = [
    ['c-demo-arch', p1Id, 'pt-demo-arch', 'AIA B101 Architectural Services', 'executed', 1420000, 2],
    ['c-demo-civil', p1Id, 'pt-demo-civil', 'Civil Engineering & Grading', 'executed', 385000, 2],
    ['c-demo-struct', p1Id, 'pt-demo-struct', 'Structural Engineering Services', 'pending', 290000, 1],
    ['c-demo-land', p1Id, 'pt-demo-land', 'Landscape Architecture & Irrigation', 'missing', 145000, 1],
    ['c-demo-gc', p1Id, 'pt-demo-gc', 'AIA A102 GMP Construction Contract', 'executed', 38200000, 0],
  ];

  for (const [id, pid, partnerId, type, status, value, linkedCount] of demoContracts) {
    await query(`
      INSERT INTO contracts (id, project_id, partner_id, type, status, value, linked_task_count)
      VALUES ($1, $2, $3, $4, $5, $6, $7)
      ON CONFLICT (id) DO NOTHING
    `, [id, pid, partnerId, type, status, value, linkedCount]);
  }

  // SOW Tasks across all 4 disciplines (Civil, Arch, Structural, Landscape)
  const demoTasks = [
    ['t-demo-civil-1', p1Id, 'Final Grading & Storm Drain Plan Stamp', 'civil', 'pt-demo-civil', 'c-demo-civil', 'in-progress', '2026-12-20'],
    ['t-demo-arch-1', p1Id, '100% Construction Drawings (CD Set)', 'arch', 'pt-demo-arch', 'c-demo-arch', 'complete', '2026-11-15'],
    ['t-demo-struct-1', p1Id, 'Post-Tension Slab & Shear Wall Calcs', 'struct', 'pt-demo-struct', 'c-demo-struct', 'in-progress', '2026-12-28'],
    ['t-demo-land-1', p1Id, 'Drought-Tolerant Landscape & Irrigation Stamp', 'land', 'pt-demo-land', 'c-demo-land', 'blocked', '2026-12-18'],
    ['t-demo-civil-2', p1Id, 'Offsite Utility & Fire Hydrant Flow Test', 'civil', 'pt-demo-civil', 'c-demo-civil', 'not-started', '2027-01-10'],
    ['t-demo-arch-2', p1Id, 'ADA / Fair Housing Accessibility Audit', 'arch', 'pt-demo-arch', 'c-demo-arch', 'complete', '2026-11-28'],
  ];

  for (const [id, pid, title, discipline, partnerId, contractId, status, dueDate] of demoTasks) {
    await query(`
      INSERT INTO tasks (id, project_id, title, discipline, partner_id, contract_id, status, due_date)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
      ON CONFLICT (id) DO NOTHING
    `, [id, pid, title, discipline, partnerId, contractId, status, dueDate]);
  }

  // Permits + Numbered City Plan-Check Correction Items
  const demoPermits = [
    ['pm-demo-bldg', p1Id, 'Master Building Permit (204 Units)', 'City of Las Vegas — Bldg', 'Building', 'corrections', '2026-09-14', null],
    ['pm-demo-grad', p1Id, 'Mass Grading & Drainage Permit', 'City of Las Vegas — Public Works', 'Grading', 'approved', '2026-07-02', '2026-08-21'],
    ['pm-demo-fire', p1Id, 'Fire Sprinkler & Hydrant Flow Permit', 'Las Vegas Fire & Rescue', 'Fire', 'in-review', '2026-10-01', null],
  ];

  for (const [id, pid, name, jur, type, status, sub, app] of demoPermits) {
    await query(`
      INSERT INTO permits (id, project_id, name, jurisdiction, type, status, submitted_date, approved_date)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
      ON CONFLICT (id) DO NOTHING
    `, [id, pid, name, jur, type, status, sub, app]);
  }

  const demoCorrections = [
    ['cor-demo-1', 'pm-demo-bldg', 'Sheet A-104: Verify Type VA fire-rated corridor assembly UL listing.', 'in-progress'],
    ['cor-demo-2', 'pm-demo-bldg', 'Sheet C-201: Update storm drain invert elevation at Bruce St. tie-in.', 'not-started'],
    ['cor-demo-3', 'pm-demo-bldg', 'Sheet E-301: Add EV-ready conduit schedule for 15% of covered stalls.', 'complete'],
  ];

  for (const [id, pmId, text, status] of demoCorrections) {
    await query(`
      INSERT INTO permit_corrections (id, permit_id, text, status)
      VALUES ($1, $2, $3, $4)
      ON CONFLICT (id) DO NOTHING
    `, [id, pmId, text, status]);
  }

  // Capital Stack & Funding Sources
  await query(`
    INSERT INTO capital_stacks (id, project_id, total_cost)
    VALUES ('cs-demo-p1', $1, 58400000)
    ON CONFLICT (project_id) DO NOTHING
  `, [p1Id]);

  const { rows: csRows } = await query('SELECT id FROM capital_stacks WHERE project_id = $1', [p1Id]);
  const csId = csRows[0].id;

  const demoSources = [
    ['src-demo-1', csId, 'Senior Construction Loan (Tax-Exempt Bonds)', 'Senior Debt', 26500000, 45.4, 'Committed', '#10b981', '2027-01-15', null],
    ['src-demo-2', csId, '4% LIHTC Equity (Syndicator)', 'Tax Credit Equity', 21800000, 37.3, 'Committed', '#34d399', '2027-01-15', '45-Day Closing Commitment'],
    ['src-demo-3', csId, 'Clark County HOME / Housing Trust Soft Loan', 'Soft Funds', 6200000, 10.6, 'Committed', '#38bdf8', '2027-02-01', null],
    ['src-demo-4', csId, 'Deferred Developer Fee', 'Sponsor Deferral', 3900000, 6.7, 'Pending', '#f59e0b', null, null],
  ];

  for (const [id, stackId, name, type, amount, pct, status, color, deadline, alert] of demoSources) {
    await query(`
      INSERT INTO capital_sources (id, capital_stack_id, name, type, amount, pct, status, color, deadline, alert)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
      ON CONFLICT (id) DO NOTHING
    `, [id, stackId, name, type, amount, pct, status, color, deadline, alert]);
  }

  // Live ACR Budget Lines (populates ProjectFinancePanel!)
  const demoBudgetLines = [
    ['bl-demo-1', orgId, p1Id, '01-100', 'Land Acquisition & Closing', 'LAND', 4200000, 4200000, 4200000],
    ['bl-demo-2', orgId, p1Id, '02-100', 'Hard Construction (GMP)', 'HARD_COST', 38200000, 38200000, 9450000],
    ['bl-demo-3', orgId, p1Id, '03-100', 'Architecture & Engineering', 'SOFT_COST', 2450000, 2195000, 1480000],
    ['bl-demo-4', orgId, p1Id, '04-100', 'Permits, Impact & Utility Fees', 'SOFT_COST', 1650000, 1420000, 680000],
    ['bl-demo-5', orgId, p1Id, '05-100', 'Hard Cost Contingency (5%)', 'CONTINGENCY', 1910000, 0, 0],
    ['bl-demo-6', orgId, p1Id, '06-100', 'Developer Fee (15% Cap)', 'DEVELOPER_FEE', 6800000, 6800000, 1700000],
  ];

  for (const [id, oid, pid, code, desc, cat, orig, comm, paid] of demoBudgetLines) {
    await query(`
      INSERT INTO project_budget_lines (id, organization_id, project_id, cost_code, name, category, original_budget, committed_amount, paid_to_date)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
      ON CONFLICT (id) DO NOTHING
    `, [id, oid, pid, code, desc, cat, orig, comm, paid]);
  }

  // Additional Message Channels + realistic task-linked thread
  const demoChannels = [
    ['ch-demo-permits', p1Id, 'permits-and-plan-check', 'City plan-check comments & permit coordination'],
    ['ch-demo-finance', p1Id, 'capital-stack-and-draws', 'Lender draws, Baker Tilly CPA review & closing'],
  ];

  for (const [id, pid, name, desc] of demoChannels) {
    await query(`
      INSERT INTO channels (id, project_id, name, description)
      VALUES ($1, $2, $3, $4)
      ON CONFLICT (id) DO NOTHING
    `, [id, pid, name, desc]);
  }

  const demoMsgs = [
    ['msg-demo-1', 'ch-demo-permits', 'Maria Chen (Architect)', 'MC', '#10b981', 'Architect', '[SOW: Final Grading & Storm Drain Plan Stamp] Uploaded Sheet C-201 rev B addressing city storm drain invert comment.'],
    ['msg-demo-2', 'ch-demo-finance', 'Baker Tilly Advisory', 'BT', '#38bdf8', 'CPA / Cost Cert', 'Confirmed 25% Tax-Exempt Bond Test passes cleanly on current Bruce Street Phase I budget. Ready to review Draw #1 eligible basis.'],
  ];

  for (const [id, chId, sender, init, color, role, text] of demoMsgs) {
    await query(`
      INSERT INTO messages (id, channel_id, sender_name, sender_initials, sender_color, role, text)
      VALUES ($1, $2, $3, $4, $5, $6, $7)
      ON CONFLICT (id) DO NOTHING
    `, [id, chId, sender, init, color, role, text]);
  }

  // Team Members (populates Team Admin)
  const demoTeam = [
    ['tm-demo-1', orgId, 'Maria Chen', 'Architect', 'Bruce Street Phase I', 'Active'],
    ['tm-demo-2', orgId, 'Marcus Vance', 'VP Acquisitions', 'All Projects', 'Active'],
    ['tm-demo-3', orgId, 'Devon Brooks', 'Civil Engineer', 'Bruce Street Phase I, Silver Creek', 'Active'],
    ['tm-demo-4', orgId, 'Elena Morales', 'Lender / CPA Reviewer', 'Bruce Street Phase I', 'Active'],
  ];

  for (const [id, oid, name, role, projs, status] of demoTeam) {
    await query(`
      INSERT INTO team_members (id, organization_id, name, role, projects, status)
      VALUES ($1, $2, $3, $4, $5, $6)
      ON CONFLICT (id) DO NOTHING
    `, [id, oid, name, role, projs, status]);
  }

  console.log('[SEED-SHOWCASE] Complete DealCycle Execution showcase data seeded cleanly for Tenant 001!');
  await closePool();
}

seed().catch((err) => {
  console.error('[SEED-SHOWCASE ERROR]', err);
  process.exit(1);
});
