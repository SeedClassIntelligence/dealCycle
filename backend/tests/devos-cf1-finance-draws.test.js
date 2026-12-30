// ══════════════════════════════════════════════════════════════
// DEVOS-CF-1 ACCEPTANCE TEST SUITE (PRE-IMPLEMENTATION RED GATE)
// Post-Closing Financial Core (Rabbet Pattern):
//   1. Project Budget Lines & Exact NUMERIC(15,2) Precision
//   2. Change Orders (POTENTIAL -> APPROVED / REJECTED) & Live ACR Math
//   3. Lender Draw Builder & Lien Waiver Compliance Gate (Blocks MISSING)
//   4. Budget Overrun Guardrail on Draw Submission
//   5. Atomic Draw Funding -> Updates paid_to_date + Immutable Audit Trail
//   6. Cross-Tenant Isolation (Org B blocked from Org A financials)
// ══════════════════════════════════════════════════════════════

const fs = require('fs');
const path = require('path');
const {
  startTestServer,
  apiRequest,
  loginAs,
} = require('./helpers');
const { query } = require('../db/pool');

const SECURITY_FIXTURE_PATH = path.join(__dirname, 'fixtures', 'ef2-security-fixture.json');

async function setupCF1Fixture() {
  const fixture = JSON.parse(fs.readFileSync(SECURITY_FIXTURE_PATH, 'utf8'));
  await query(`
    INSERT INTO organizations (id, name, type, plan)
    VALUES ($1, $2, $3, $4)
    ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name
  `, [
    fixture.organizations[1].id,
    fixture.organizations[1].name,
    fixture.organizations[1].type,
    fixture.organizations[1].plan,
  ]);

  for (const u of fixture.users) {
    await query(`
      INSERT INTO users (id, org_id, name, email, password_hash, role, active)
      VALUES ($1, $2, $3, $4, $5, $6, $7)
      ON CONFLICT (id) DO UPDATE SET
        role = EXCLUDED.role,
        org_id = EXCLUDED.org_id,
        active = EXCLUDED.active,
        password_hash = EXCLUDED.password_hash
    `, [u.id, u.orgId, u.name, u.email.toLowerCase(), u.passwordHash, u.role, u.active]);
  }

  for (const m of fixture.memberships) {
    await query(`
      INSERT INTO memberships (id, user_id, organization_id, role_id, status)
      VALUES ($1, $2, $3, $4, $5)
      ON CONFLICT (user_id, organization_id) DO UPDATE SET
        role_id = EXCLUDED.role_id,
        status = EXCLUDED.status,
        updated_at = NOW()
    `, [m.id, m.userId, m.organizationId, m.role, m.status.toUpperCase()]);
  }
}

async function runCF1AcceptanceSuite() {
  console.log('\n===============================================================');
  console.log('RUNNING SUITE: DEVOS-CF-1 ACCEPTANCE TESTS');
  console.log('GOAL: Budget Lines, Change Orders, Live ACR, Lien Waivers & Draws');
  console.log('===============================================================\n');

  await startTestServer(3005, true);
  await setupCF1Fixture();

  const results = [];
  function record(testId, name, passed, reason = '') {
    if (passed) {
      console.log(`  [PASS] ${testId} - ${name}`);
      results.push({ testId, name, passed: true });
    } else {
      console.error(`  [RED]  ${testId} - ${name} : ${reason}`);
      results.push({ testId, name, passed: false, reason });
    }
  }

  const adminA = await loginAs('admin-a@tenant-a.com');
  const devA = await loginAs('dev-a@tenant-a.com');
  const adminB = await loginAs('admin-b@tenant-b.com');
  const authA = { Authorization: `Bearer ${adminA.token}` };
  const authDevA = { Authorization: `Bearer ${devA.token}` };
  const authB = { Authorization: `Bearer ${adminB.token}` };

  // Create a clean test project in Tenant A
  const projRes = await apiRequest('POST', '/api/projects', {
    headers: authDevA,
    body: {
      name: 'Bruce Street Active Construction',
      location: 'Las Vegas, NV',
      units: 204,
      phase: 'construction',
      totalBudget: 59440398,
    },
  });
  const projectId = projRes.body?.id;

  // ── 1. STRUCTURAL ───────────────────────────────────────────
  try {
    const tbls = await query(`
      SELECT table_name FROM information_schema.tables
      WHERE table_schema = 'public'
        AND table_name IN ('project_budget_lines', 'change_orders', 'draw_requests', 'draw_line_items')
    `);
    const ok = tbls.rows.length === 4;
    record('DEVOS-CF1-STRUCT-001', 'All 4 construction finance tables exist in PostgreSQL', ok,
      ok ? '' : `found ${tbls.rows.length}/4`);
  } catch (e) {
    record('DEVOS-CF1-STRUCT-001', 'All 4 construction finance tables exist in PostgreSQL', false, e.message);
  }

  // ── 2. CREATE BUDGET LINES ──────────────────────────────────
  let hardLineId = null;
  let softLineId = null;
  {
    const r1 = await apiRequest('POST', `/api/finance/projects/${projectId}/budget-lines`, {
      headers: authDevA,
      body: {
        costCode: '01-HARD',
        name: 'Hard Construction Costs',
        category: 'HARD_COSTS',
        originalBudget: 35000000,
        committedAmount: 34500000,
        uncommittedForecast: 500000,
      },
    });
    const r2 = await apiRequest('POST', `/api/finance/projects/${projectId}/budget-lines`, {
      headers: authDevA,
      body: {
        costCode: '02-SOFT',
        name: 'Architecture & Engineering',
        category: 'SOFT_COSTS',
        originalBudget: 2500000,
        committedAmount: 2200000,
        uncommittedForecast: 300000,
      },
    });
    hardLineId = r1.body?.budgetLine?.id;
    softLineId = r2.body?.budgetLine?.id;
    const ok = r1.status === 201 && r2.status === 201 && Boolean(hardLineId) && Boolean(softLineId);
    record('DEVOS-CF1-BUDGET-001', 'Creates project budget lines with exact monetary values', ok,
      ok ? '' : `r1=${r1.status}, r2=${r2.status}`);
  }

  // ── 3. BASELINE ANTICIPATED COST REPORT (ACR) ───────────────
  {
    const res = await apiRequest('GET', `/api/finance/projects/${projectId}/acr`, { headers: authDevA });
    const s = res.body?.summary;
    const ok = res.status === 200
      && Number(s?.originalBudget) === 37500000
      && Number(s?.totalCommitted) === 36700000
      && Number(s?.forecastAtCompletion) === 37500000
      && Number(s?.variance) === 0;
    record('DEVOS-CF1-ACR-001', 'Baseline ACR computes exact Original, Committed, Forecast & Variance ($0)', ok,
      ok ? '' : `status=${res.status}, summary=${JSON.stringify(s)}`);
  }

  // ── 4. POTENTIAL CHANGE ORDER SURFACES EARLY OVERRUN IN ACR ─
  let co1Id = null;
  {
    const coRes = await apiRequest('POST', `/api/finance/projects/${projectId}/change-orders`, {
      headers: authDevA,
      body: {
        budgetLineId: hardLineId,
        coNumber: 'CO-001',
        vendorName: 'Vegas General Contractors LLC',
        description: 'Unexpected caliche rock excavation',
        amount: 450000,
      },
    });
    co1Id = coRes.body?.changeOrder?.id;
    const acrRes = await apiRequest('GET', `/api/finance/projects/${projectId}/acr`, { headers: authDevA });
    const s = acrRes.body?.summary;
    const ok = coRes.status === 201
      && coRes.body?.changeOrder?.status === 'POTENTIAL'
      && Number(s?.potentialChangeOrders) === 450000
      && Number(s?.forecastAtCompletion) === 37950000
      && Number(s?.variance) === -450000;
    record('DEVOS-CF1-CO-001', 'Potential CO ($450k) surfaces projected overrun (-$450k variance) in live ACR', ok,
      ok ? '' : `co=${coRes.status}, summary=${JSON.stringify(s)}`);
  }

  // ── 5. APPROVING CHANGE ORDER MOVES AMOUNT TO COMMITTED ─────
  {
    const appRes = await apiRequest('PATCH', `/api/finance/change-orders/${co1Id}/status`, {
      headers: authA,
      body: { status: 'APPROVED' },
    });
    const acrRes = await apiRequest('GET', `/api/finance/projects/${projectId}/acr`, { headers: authDevA });
    const s = acrRes.body?.summary;
    const ok = appRes.status === 200
      && appRes.body?.changeOrder?.status === 'APPROVED'
      && Number(s?.approvedChangeOrders) === 450000
      && Number(s?.potentialChangeOrders) === 0
      && Number(s?.totalCommitted) === 37150000;
    record('DEVOS-CF1-CO-002', 'Approving CO moves $450k from Potential to Committed in ACR', ok,
      ok ? '' : `app=${appRes.status}, summary=${JSON.stringify(s)}`);
  }

  // ── 6. CREATE DRAFT DRAW & ADD PAY APP (MISSING LIEN WAIVER) ─
  let draw1Id = null;
  let drawItem1Id = null;
  {
    const dRes = await apiRequest('POST', `/api/finance/projects/${projectId}/draws`, {
      headers: authDevA,
      body: { periodEndDate: '2026-12-31' },
    });
    draw1Id = dRes.body?.draw?.id;

    const itemRes = await apiRequest('POST', `/api/finance/draws/${draw1Id}/items`, {
      headers: authDevA,
      body: {
        budgetLineId: hardLineId,
        vendorName: 'Vegas General Contractors LLC',
        invoiceNumber: 'AIA-G702-001',
        amount: 2500000,
        lienWaiverRequired: true,
        lienWaiverStatus: 'MISSING',
      },
    });
    drawItem1Id = itemRes.body?.item?.id;
    const ok = dRes.status === 201
      && dRes.body?.draw?.draw_number === 1
      && itemRes.status === 201
      && Number(itemRes.body?.drawTotal) === 2500000;
    record('DEVOS-CF1-DRAW-001', 'Creates Draw #1 and attaches Pay App ($2.5M) with MISSING lien waiver', ok,
      ok ? '' : `draw=${dRes.status}, item=${itemRes.status}`);
  }

  // ── 7. COMPLIANCE GATE: BLOCK SUBMIT WHEN LIEN WAIVER MISSING ─
  {
    const subRes = await apiRequest('POST', `/api/finance/draws/${draw1Id}/submit`, {
      headers: authDevA,
      body: {},
    });
    const ok = subRes.status === 422 && /lien waiver/i.test(subRes.body?.error || '');
    record('DEVOS-CF1-GATE-001', 'Compliance Gate blocks Draw #1 submission when lien waiver is MISSING (422)', ok,
      ok ? '' : `status=${subRes.status}, error=${subRes.body?.error}`);
  }

  // ── 8. RECEIVE CONDITIONAL LIEN WAIVER -> SUBMIT SUCCEEDS ───
  {
    const lwRes = await apiRequest('PATCH', `/api/finance/draw-items/${drawItem1Id}/lien-waiver`, {
      headers: authDevA,
      body: { lienWaiverStatus: 'CONDITIONAL_RECEIVED' },
    });
    const subRes = await apiRequest('POST', `/api/finance/draws/${draw1Id}/submit`, {
      headers: authDevA,
      body: {},
    });
    const pkg = subRes.body?.draw?.package_snapshot;
    const ok = lwRes.status === 200
      && subRes.status === 200
      && subRes.body?.draw?.status === 'SUBMITTED'
      && Number(pkg?.coverSheet?.totalRequested) === 2500000
      && Array.isArray(pkg?.lienWaiverChecklist)
      && pkg.lienWaiverChecklist.length === 1;
    record('DEVOS-CF1-DRAW-002', 'Receiving lien waiver unlocks 1-click Lender Draw Package submission', ok,
      ok ? '' : `lw=${lwRes.status}, sub=${subRes.status}, status=${subRes.body?.draw?.status}`);
  }

  // ── 9. FUNDING DRAW UPDATES paid_to_date ATOMICALLY ─────────
  {
    const fundRes = await apiRequest('POST', `/api/finance/draws/${draw1Id}/fund`, {
      headers: authA,
      body: {},
    });
    const acrRes = await apiRequest('GET', `/api/finance/projects/${projectId}/acr`, { headers: authDevA });
    const s = acrRes.body?.summary;
    const ok = fundRes.status === 200
      && fundRes.body?.draw?.status === 'FUNDED'
      && Number(s?.paidToDate) === 2500000;
    record('DEVOS-CF1-DRAW-003', 'Funding Draw #1 atomically updates budget paid_to_date to $2.5M', ok,
      ok ? '' : `fund=${fundRes.status}, paidToDate=${s?.paidToDate}`);
  }

  // ── 10. BUDGET OVERRUN GUARDRAIL ON DRAW #2 ─────────────────
  {
    const d2Res = await apiRequest('POST', `/api/finance/projects/${projectId}/draws`, {
      headers: authDevA,
      body: { periodEndDate: '2027-01-31' },
    });
    const draw2Id = d2Res.body?.draw?.id;
    await apiRequest('POST', `/api/finance/draws/${draw2Id}/items`, {
      headers: authDevA,
      body: {
        budgetLineId: softLineId,
        vendorName: 'Studio Architects',
        invoiceNumber: 'INV-999',
        amount: 3000000, // exceeds $2.5M soft cost budget!
        lienWaiverRequired: true,
        lienWaiverStatus: 'CONDITIONAL_RECEIVED',
      },
    });
    const subRes = await apiRequest('POST', `/api/finance/draws/${draw2Id}/submit`, {
      headers: authDevA,
      body: {},
    });
    const ok = subRes.status === 422 && /exceeds/i.test(subRes.body?.error || '');
    record('DEVOS-CF1-GATE-002', 'Compliance Gate blocks Draw #2 when line item exceeds budget (422)', ok,
      ok ? '' : `status=${subRes.status}, error=${subRes.body?.error}`);
  }

  // ── 11. LIST DRAWS INCLUDES LINE ITEMS ──────────────────────
  {
    const listRes = await apiRequest('GET', `/api/finance/projects/${projectId}/draws`, { headers: authDevA });
    const draws = listRes.body?.draws || [];
    const ok = listRes.status === 200 && draws.length === 2 && draws[0].items?.length >= 1;
    record('DEVOS-CF1-LIST-001', 'GET draws returns ordered draw requests with nested line items', ok,
      ok ? '' : `status=${listRes.status}, count=${draws.length}`);
  }

  // ── 12. CROSS-TENANT ISOLATION ──────────────────────────────
  {
    const acrB = await apiRequest('GET', `/api/finance/projects/${projectId}/acr`, { headers: authB });
    const drawsB = await apiRequest('GET', `/api/finance/projects/${projectId}/draws`, { headers: authB });
    const ok = acrB.status === 404 && drawsB.status === 404;
    record('DEVOS-CF1-SEC-001', 'Cross-tenant isolation blocks Org B from Org A ACR and Draws (404)', ok,
      ok ? '' : `acrB=${acrB.status}, drawsB=${drawsB.status}`);
  }

  const passedCount = results.filter(r => r.passed).length;
  const redCount = results.filter(r => !r.passed).length;
  console.log(`\nDEVOS-CF-1 SUMMARY: ${passedCount}/${results.length} PASSED (${redCount} RED)\n`);
  return { results, passedCount, redCount, total: results.length };
}

module.exports = { runCF1AcceptanceSuite };
