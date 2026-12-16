// ══════════════════════════════════════════════════════════════
// DEVOS-DI-2 / DI-3 ACCEPTANCE TEST SUITE (PRE-IMPLEMENTATION RED GATE)
// Authoritative Feasibility Studio, Policy/Gate Engine & Obligations Harness:
//   1. Bruce Street Golden Test Values (Base, 4 Sensitivities, 84u 9% Cap)
//   2. Mandatory 20+ Point Completeness Check & Uncommitted Gap Rule
//   3. Policy & Gate Engine (Hard Vetoes Cannot Be Overridden)
//   4. 30-Party Obligation Library, 2-Step Receipt->Accept, Expiry, Gate Blocking
// MUST FAIL (RED) prior to DEVOS-DI-2/DI-3 implementation.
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

async function setupDI23Fixture() {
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

const BRUCE_BASE_INPUTS = {
  n1: 110,
  n2: 94,
  sf1: 598,
  sf2: 884,
  baseUnitsForLandProration: 204,
  hardPSF: 190,
  land: 0,
  sitePerUnit: 20000,
  grossFactor: 1.15,
  hardCont: 0.05,
  aePct: 0.05,
  feesPerUnit: 14000,
  feeReimb: 0.10,
  miscPct: 0.06,
  finPct: 0.12,
  reservePerUnit: 5000,
  devFeePct: 0.15,
  price: 0.82,
  creditRate: 0.04,
  nonElig: 0.04,
  boost: false,
  rate: 0.06,
  amort: 35,
  dscr: 1.15,
  defPct: 0.50,
  otherSources: 0,
  ami: 94900,
  ua1: 90,
  ua2: 120,
  marketRent1: 1325,
  marketRent2: 1640,
  vacancy: 0.07,
  otherIncome: 25,
  opexPerUnit: 4700,
  tax: 1100,
  taxEx: true,
  tiers: [{ amiPct: 60, share: 1.0, isMarket: false }],
};

const COMPLETE_METADATA = {
  hardCostSource: 'GC Conceptual Estimate Oct 2026',
  landBasisSource: 'Owner Ground Lease Term Sheet',
  siteWorkBasis: 'Civil Schematic Estimate',
  softCostScheduleSource: 'KGDG Historical Benchmark',
  replacementReservePerUnit: 350,
  taxExemptionBasis: 'NRS 361.082 Welfare Exemption',
  insuranceQuoteSource: 'Broker Indicative Quote',
  utilityAllowanceSource: 'SNRHA 2026 Schedule',
  managementFeePct: 5.0,
  rentLimitYear: 2026,
  creditPriceSource: 'Syndicator LOI Oct 2026',
  loanTermsSource: 'Permanent Lender Term Sheet',
  siteControlStatus: 'Executed Option',
  qctDdaSource: 'HUD 2026 QCT/DDA Map',
};

function withinTolerance(actual, expected, tol = 2) {
  return typeof actual === 'number' && Math.abs(Math.round(actual) - expected) <= tol;
}

async function runDI23AcceptanceSuite() {
  console.log('\n===============================================================');
  console.log('RUNNING SUITE: DEVOS-DI-2 / DI-3 ACCEPTANCE TESTS');
  console.log('GOAL: Feasibility Studio Golden Math, Gate Engine & Obligations');
  console.log('===============================================================\n');

  await startTestServer(3005, true);
  await setupDI23Fixture();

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

  // Create a test opportunity in Tenant A for DI-2/DI-3 testing
  const oppRes = await apiRequest('POST', '/api/opportunities', {
    headers: authDevA,
    body: {
      name: '800 N Bruce Street LIHTC',
      code: 'DEVOS-NV-BRUCE-01',
      sourceType: 'Landowner Direct',
      stage: 'preliminary_underwriting',
    },
  });
  // Advance to preliminary_underwriting or start directly at intake
  let opportunityId = oppRes.body && oppRes.body.opportunity ? oppRes.body.opportunity.id : null;
  if (!opportunityId) {
    const oppFallback = await apiRequest('POST', '/api/opportunities', {
      headers: authDevA,
      body: { name: '800 N Bruce Street LIHTC', sourceType: 'Landowner Direct', stage: 'intake' },
    });
    opportunityId = oppFallback.body && oppFallback.body.opportunity ? oppFallback.body.opportunity.id : null;
  }

  // ─────────────────────────────────────────────────────────────
  // LAYER A — STRUCTURAL TESTS
  // ─────────────────────────────────────────────────────────────

  // DEVOS-DI23-STRUCT-001: Required tables exist
  try {
    const required = [
      'underwriting_models',
      'underwriting_sources',
      'gate_evaluations',
      'obligation_templates',
      'deal_obligations',
    ];
    const res = await query(`
      SELECT table_name FROM information_schema.tables
      WHERE table_schema = 'public' AND table_name = ANY($1::text[])
    `, [required]);
    const found = res.rows.map(r => r.table_name);
    const ok = found.length === required.length;
    record(
      'DEVOS-DI23-STRUCT-001',
      'All 5 DI-2/DI-3 tables exist (underwriting_models, underwriting_sources, gate_evaluations, obligation_templates, deal_obligations)',
      ok,
      ok ? '' : `Found ${found.length}/5 tables: [${found.join(', ')}]`
    );
  } catch (err) {
    record('DEVOS-DI23-STRUCT-001', 'DI-2/DI-3 tables exist', false, err.message);
  }

  // DEVOS-DI23-STRUCT-002: obligation_templates seeded with 30-party library
  try {
    const res = await apiRequest('GET', '/api/obligations/templates', { headers: authA });
    const templates = (res.body && res.body.templates) || [];
    const ok = res.status === 200 && templates.length >= 25;
    record(
      'DEVOS-DI23-STRUCT-002',
      'Configurable Party & Obligation Library is seeded with starting party obligations (>=25 templates)',
      ok,
      ok ? '' : `status=${res.status}, count=${templates.length}`
    );
  } catch (err) {
    record('DEVOS-DI23-STRUCT-002', 'Party obligation templates seeded', false, err.message);
  }

  // ─────────────────────────────────────────────────────────────
  // LAYER B1 — FEASIBILITY STUDIO GOLDEN MATH (SECTION 5)
  // ─────────────────────────────────────────────────────────────

  // DEVOS-DI3-GOLD-001: Base case 204u 4% reproduces all 8 golden figures
  try {
    const res = await apiRequest('POST', '/api/underwriting/calculate', {
      headers: authDevA,
      body: { inputs: BRUCE_BASE_INPUTS },
    });
    const r = res.body && res.body.results;
    const checks = r ? [
      ['tdc', r.tdc, 59440398],
      ['devFee', r.devFee, 7753095],
      ['gpr', r.gpr, 2600242],
      ['opex', r.opex, 958800],
      ['noi', r.noi, 1520625],
      ['debt', r.debt, 19325188],
      ['equity', r.equity, 18382032],
      ['gapAfter', r.gapAfter, 17856629],
    ] : [];
    const failed = checks.filter(([, act, exp]) => !withinTolerance(act, exp, 2));
    const ok = res.status === 200 && Boolean(r) && failed.length === 0;
    record(
      'DEVOS-DI3-GOLD-001',
      'Bruce Street 204u 4% Base Case reproduces all 8 golden test values to the dollar',
      ok,
      ok ? '' : (res.status !== 200 ? `Status ${res.status}` : `Mismatches: ${failed.map(f => `${f[0]}=${f[1]} vs ${f[2]}`).join('; ')}`)
    );
  } catch (err) {
    record('DEVOS-DI3-GOLD-001', 'Bruce Street base case golden math', false, err.message);
  }

  // DEVOS-DI3-GOLD-002: Boost ON -> gapAfter = $12,342,019
  try {
    const res = await apiRequest('POST', '/api/underwriting/calculate', {
      headers: authDevA,
      body: { inputs: { ...BRUCE_BASE_INPUTS, boost: true } },
    });
    const gapAfter = res.body?.results?.gapAfter;
    const ok = res.status === 200 && withinTolerance(gapAfter, 12342019, 2);
    record('DEVOS-DI3-GOLD-002', 'Sensitivity: 130% Basis Boost ON -> gapAfter = $12,342,019', ok, ok ? '' : `status=${res.status}, gapAfter=${gapAfter}`);
  } catch (err) {
    record('DEVOS-DI3-GOLD-002', 'Boost ON golden check', false, err.message);
  }

  // DEVOS-DI3-GOLD-003: Credit price 0.95 -> gapAfter = $14,942,404
  try {
    const res = await apiRequest('POST', '/api/underwriting/calculate', {
      headers: authDevA,
      body: { inputs: { ...BRUCE_BASE_INPUTS, price: 0.95 } },
    });
    const gapAfter = res.body?.results?.gapAfter;
    const ok = res.status === 200 && withinTolerance(gapAfter, 14942404, 2);
    record('DEVOS-DI3-GOLD-003', 'Sensitivity: Credit Price $0.95 -> gapAfter = $14,942,404', ok, ok ? '' : `status=${res.status}, gapAfter=${gapAfter}`);
  } catch (err) {
    record('DEVOS-DI3-GOLD-003', 'Credit price 0.95 golden check', false, err.message);
  }

  // DEVOS-DI3-GOLD-004: Hard cost $170/SF -> gapAfter = $14,670,201
  try {
    const res = await apiRequest('POST', '/api/underwriting/calculate', {
      headers: authDevA,
      body: { inputs: { ...BRUCE_BASE_INPUTS, hardPSF: 170 } },
    });
    const gapAfter = res.body?.results?.gapAfter;
    const ok = res.status === 200 && withinTolerance(gapAfter, 14670201, 2);
    record('DEVOS-DI3-GOLD-004', 'Sensitivity: Hard Cost $170/SF -> gapAfter = $14,670,201', ok, ok ? '' : `status=${res.status}, gapAfter=${gapAfter}`);
  } catch (err) {
    record('DEVOS-DI3-GOLD-004', 'Hard cost 170 golden check', false, err.message);
  }

  // DEVOS-DI3-GOLD-005: Loan rate -0.5pt (5.5%) -> gapAfter = $16,662,843
  try {
    const res = await apiRequest('POST', '/api/underwriting/calculate', {
      headers: authDevA,
      body: { inputs: { ...BRUCE_BASE_INPUTS, rate: 0.055 } },
    });
    const gapAfter = res.body?.results?.gapAfter;
    const ok = res.status === 200 && withinTolerance(gapAfter, 16662843, 2);
    record('DEVOS-DI3-GOLD-005', 'Sensitivity: Loan Rate 5.5% (-50bps) -> gapAfter = $16,662,843', ok, ok ? '' : `status=${res.status}, gapAfter=${gapAfter}`);
  } catch (err) {
    record('DEVOS-DI3-GOLD-005', 'Loan rate 5.5% golden check', false, err.message);
  }

  // DEVOS-DI3-GOLD-006: 84-unit 9% phase with $1.5M annual cap
  try {
    const res = await apiRequest('POST', '/api/underwriting/calculate', {
      headers: authDevA,
      body: {
        inputs: {
          ...BRUCE_BASE_INPUTS,
          n1: 45,
          n2: 39,
          creditRate: 0.09,
          price: 0.88,
          annualCreditCap: 1500000,
        },
      },
    });
    const r = res.body?.results;
    const checks = r ? [
      ['tdc', r.tdc, 24503049],
      ['creditsBeforeCap', r.creditsBeforeCap, 2079263],
      ['equity', r.equity, 13200000],
      ['debt', r.debt, 7965086],
      ['gapAfter', r.gapAfter, 1739938],
    ] : [];
    const failed = checks.filter(([, act, exp]) => !withinTolerance(act, exp, 2));
    const ok = res.status === 200 && Boolean(r) && failed.length === 0;
    record(
      'DEVOS-DI3-GOLD-006',
      '84-Unit 9% Phase with $1.5M NV Cap reproduces all 5 golden values',
      ok,
      ok ? '' : (res.status !== 200 ? `Status ${res.status}` : `Mismatches: ${failed.map(f => `${f[0]}=${f[1]} vs ${f[2]}`).join('; ')}`)
    );
  } catch (err) {
    record('DEVOS-DI3-GOLD-006', '84u 9% golden check', false, err.message);
  }

  // ─────────────────────────────────────────────────────────────
  // LAYER B2 — VERSIONED UNDERWRITING, COMPLETENESS CHECK & GATE ENGINE
  // ─────────────────────────────────────────────────────────────

  // DEVOS-DI3-COMP-001: Saving incomplete model and attempting submit blocks with missing-item list
  let incompleteModelId = null;
  try {
    const createRes = await apiRequest('POST', `/api/opportunities/${opportunityId}/underwriting`, {
      headers: authDevA,
      body: {
        label: 'Incomplete Draft v1',
        inputs: BRUCE_BASE_INPUTS,
        metadata: { hardCostSource: 'Placeholder' }, // Missing 13+ required completeness items!
        sources: [
          { sourceType: 'HOME', name: 'Clark County HOME', requestedAmount: 2500000, committedAmount: 0, status: 'REQUESTED' },
        ],
      },
    });
    incompleteModelId = createRes.body?.model?.id;
    const subRes = await apiRequest('POST', `/api/underwriting/${incompleteModelId || 'missing'}/submit`, {
      headers: authDevA,
    });
    const missingItems = subRes.body?.missingItems || [];
    const ok = createRes.status === 201 && subRes.status === 422 && Array.isArray(missingItems) && missingItems.length >= 10;
    record(
      'DEVOS-DI3-COMP-001',
      'Completeness check blocks underwriting submission (422) and lists all missing pro forma items',
      ok,
      ok ? '' : `create=${createRes.status}, submit=${subRes.status}, missingCount=${missingItems.length}`
    );
  } catch (err) {
    record('DEVOS-DI3-COMP-001', 'Completeness check blocks incomplete submission', false, err.message);
  }

  // DEVOS-DI3-COMP-002: Complete model submits, locks immutably, and excludes uncommitted gap sources
  let submittedModelId = null;
  try {
    const createRes = await apiRequest('POST', `/api/opportunities/${opportunityId}/underwriting`, {
      headers: authDevA,
      body: {
        label: 'Complete Submission v2',
        inputs: BRUCE_BASE_INPUTS,
        metadata: COMPLETE_METADATA,
        sources: [
          { sourceType: 'HOME', name: 'Uncommitted Soft Gap', requestedAmount: 5000000, committedAmount: 0, status: 'REQUESTED' },
          { sourceType: 'Housing Trust Fund', name: 'Committed Trust Award', requestedAmount: 1000000, committedAmount: 1000000, status: 'COMMITTED' },
        ],
      },
    });
    submittedModelId = createRes.body?.model?.id;
    const subRes = await apiRequest('POST', `/api/underwriting/${submittedModelId || 'missing'}/submit`, {
      headers: authDevA,
    });
    const m = subRes.body?.model;
    // Uncommitted $5M must NOT reduce gap; only committed $1M reduces gapAfter ($17,856,629 - $1,000,000 = $16,856,629)
    const committedGapOk = withinTolerance(m?.results_json?.gapAfterCommittedOnly, 16856629, 2);
    const ok = createRes.status === 201 && subRes.status === 200 && m?.status === 'SUBMITTED' && committedGapOk;
    record(
      'DEVOS-DI3-COMP-002',
      'Complete underwriting model submits, locks, and counts ONLY committed gap sources (NV Sec 6.6)',
      ok,
      ok ? '' : `create=${createRes.status}, sub=${subRes.status}, status=${m?.status}, gapCommitted=${m?.results_json?.gapAfterCommittedOnly}`
    );
  } catch (err) {
    record('DEVOS-DI3-COMP-002', 'Complete submission and committed gap rule', false, err.message);
  }

  // DEVOS-DI2-GATE-001: Gate Engine evaluates tenant policy and enforces hard veto (score cannot override)
  try {
    const polRes = await apiRequest('POST', '/api/governance/policies', {
      headers: authA,
      body: {
        code: 'KGDG-POLICY-2026',
        name: 'KGDG 2026 Underwriting Policy',
        category: 'underwriting_policy',
        sourceCitation: 'KGDG Board Resolution & NV 2026 QAP',
        lastVerifiedAt: '2026-03-25',
        rules: { minUnitsFloor: 125, devFeeMaxPct: 0.15, bondMinPct: 0.25, bondMaxPct: 0.30 },
      },
    });
    const profileId = polRes.body?.profileId;
    const versionId = polRes.body?.versionId;
    await apiRequest('POST', `/api/governance/policies/${profileId}/versions/${versionId}/activate`, {
      headers: authA,
      body: { reason: 'Activate policy for gate engine' },
    });

    // Evaluate a sub-scale 84-unit deal with devFeePct 0.18 (violates hard veto 15% cap!)
    const evalRes = await apiRequest('POST', `/api/opportunities/${opportunityId}/gates/evaluate`, {
      headers: authDevA,
      body: {
        gateCode: 'GATE_3_PRELIMINARY_ECONOMICS',
        policyProfileId: profileId,
        underwritingInputs: { ...BRUCE_BASE_INPUTS, n1: 45, n2: 39, devFeePct: 0.18 },
        weightedScoreOverrideAttempt: 99,
      },
    });
    const ev = evalRes.body?.evaluation;
    const ok = evalRes.status === 200 && ev?.status === 'FAIL' && Array.isArray(ev?.hard_vetoes) && ev.hard_vetoes.length > 0;
    record(
      'DEVOS-DI2-GATE-001',
      'Gate Engine returns structured evaluation and hard veto cannot be overridden by high score',
      ok,
      ok ? '' : `status=${evalRes.status}, evalStatus=${ev?.status}, vetoes=${JSON.stringify(ev?.hard_vetoes)}`
    );
  } catch (err) {
    record('DEVOS-DI2-GATE-001', 'Gate Engine hard veto enforcement', false, err.message);
  }

  // ─────────────────────────────────────────────────────────────
  // LAYER B3 — 30-PARTY OBLIGATIONS, 2-STEP RECEIPT->ACCEPT, EXPIRY, GATE BLOCKING
  // ─────────────────────────────────────────────────────────────

  // DEVOS-DI5-OBL-001: Instantiate blocking obligation on deal (Phase I ESA, 180-day expiry, blocks site_control)
  let obligationId = null;
  try {
    const res = await apiRequest('POST', `/api/opportunities/${opportunityId}/obligations`, {
      headers: authDevA,
      body: {
        partyType: 'Environmental consultant',
        partyName: 'GeoEnviro Partners LLC',
        deliverable: 'Phase I Environmental Site Assessment',
        neededByStage: 'due_diligence',
        blocksStage: 'site_control',
        dueDate: '2026-11-15',
        validityDays: 180,
      },
    });
    obligationId = res.body?.obligation?.id;
    const ok = res.status === 201 && Boolean(obligationId) && res.body?.obligation?.status === 'REQUESTED';
    record('DEVOS-DI5-OBL-001', 'Create gate-blocking Party Obligation record on opportunity', ok, ok ? '' : `status=${res.status}`);
  } catch (err) {
    record('DEVOS-DI5-OBL-001', 'Create obligation', false, err.message);
  }

  // DEVOS-DI5-OBL-002: Two-step receipt: RECEIVED does NOT clear gate blocker; only ACCEPTED clears it
  try {
    // Move opp up to due_diligence first (if needed)
    const oppNow = await apiRequest('GET', `/api/opportunities/${opportunityId}`, { headers: authA });
    if (oppNow.body?.opportunity?.stage === 'intake') {
      await apiRequest('PATCH', `/api/opportunities/${opportunityId}/stage`, { headers: authDevA, body: { stage: 'initial_screen' } });
      await apiRequest('PATCH', `/api/opportunities/${opportunityId}/stage`, { headers: authDevA, body: { stage: 'site_qualification' } });
      await apiRequest('PATCH', `/api/opportunities/${opportunityId}/stage`, { headers: authDevA, body: { stage: 'preliminary_underwriting' } });
    }
    await apiRequest('PATCH', `/api/opportunities/${opportunityId}/stage`, { headers: authDevA, body: { stage: 'due_diligence' } });

    // Mark obligation RECEIVED (not yet ACCEPTED)
    const recRes = await apiRequest('PATCH', `/api/obligations/${obligationId || 'missing'}/status`, {
      headers: authDevA,
      body: { status: 'RECEIVED', documentRef: 'doc-phase1-v1' },
    });

    // Attempt to advance into site_control while obligation is only RECEIVED -> MUST BLOCK (409)
    const blockedRes = await apiRequest('PATCH', `/api/opportunities/${opportunityId}/stage`, {
      headers: authDevA,
      body: { stage: 'site_control', reason: 'Trying to advance before acceptance' },
    });

    // Now ACCEPT the obligation -> advancing to site_control succeeds (200)
    const accRes = await apiRequest('PATCH', `/api/obligations/${obligationId || 'missing'}/status`, {
      headers: authA,
      body: { status: 'ACCEPTED', reviewNotes: 'Clean Phase I verified' },
    });
    const clearedRes = await apiRequest('PATCH', `/api/opportunities/${opportunityId}/stage`, {
      headers: authDevA,
      body: { stage: 'site_control', reason: 'Phase I accepted' },
    });

    const ok = recRes.status === 200 && blockedRes.status === 409 && accRes.status === 200 && clearedRes.status === 200;
    record(
      'DEVOS-DI5-OBL-002',
      'Two-step receipt: RECEIVED still blocks gate (409); ACCEPTED clears gate (200)',
      ok,
      ok ? '' : `rec=${recRes.status}, blocked=${blockedRes.status}, acc=${accRes.status}, cleared=${clearedRes.status}`
    );
  } catch (err) {
    record('DEVOS-DI5-OBL-002', 'Two-step receipt and gate blocking', false, err.message);
  }

  // DEVOS-DI5-OBL-003: Expired obligation blocks next gate again until renewed or waived
  let expiringOblId = null;
  try {
    const res = await apiRequest('POST', `/api/opportunities/${opportunityId}/obligations`, {
      headers: authDevA,
      body: {
        partyType: 'Title company',
        partyName: 'First Fidelity Title',
        deliverable: 'Title Commitment',
        neededByStage: 'site_control',
        blocksStage: 'full_underwriting',
        dueDate: '2026-01-01',
        expiresAt: '2026-06-01', // Already expired relative to Dec 2026!
      },
    });
    expiringOblId = res.body?.obligation?.id;
    // Even if marked ACCEPTED, because expiresAt is in the past, advancing to full_underwriting must block (409)
    await apiRequest('PATCH', `/api/obligations/${expiringOblId || 'missing'}/status`, {
      headers: authA,
      body: { status: 'ACCEPTED' },
    });
    const blockedExp = await apiRequest('PATCH', `/api/opportunities/${opportunityId}/stage`, {
      headers: authDevA,
      body: { stage: 'full_underwriting' },
    });
    const ok = res.status === 201 && blockedExp.status === 409;
    record(
      'DEVOS-DI5-OBL-003',
      'Expired obligation (past expiresAt) re-blocks gate advancement (409)',
      ok,
      ok ? '' : `create=${res.status}, blockedExp=${blockedExp.status}`
    );
  } catch (err) {
    record('DEVOS-DI5-OBL-003', 'Expired obligation blocks gate', false, err.message);
  }

  // DEVOS-DI5-OBL-004: Authorized waiver logs audit event and clears the gate
  try {
    const waiveRes = await apiRequest('POST', `/api/obligations/${expiringOblId || 'missing'}/waive`, {
      headers: authA,
      body: { reason: 'Updated title endorsement confirmed by counsel' },
    });
    const advRes = await apiRequest('PATCH', `/api/opportunities/${opportunityId}/stage`, {
      headers: authDevA,
      body: { stage: 'full_underwriting', reason: 'Title waived by admin' },
    });
    const ok = waiveRes.status === 200 && waiveRes.body?.obligation?.status === 'WAIVED' && advRes.status === 200;
    record(
      'DEVOS-DI5-OBL-004',
      'Authorized obligation waiver logs audit trail and unblocks gate advancement',
      ok,
      ok ? '' : `waive=${waiveRes.status}, adv=${advRes.status}`
    );
  } catch (err) {
    record('DEVOS-DI5-OBL-004', 'Authorized obligation waiver', false, err.message);
  }

  // DEVOS-DI5-OBL-005: Portfolio view returns "who owes us what" across deals
  try {
    const res = await apiRequest('GET', '/api/obligations/portfolio', { headers: authA });
    const items = res.body?.obligations || [];
    const ok = res.status === 200 && Array.isArray(items) && items.length >= 2;
    record(
      'DEVOS-DI5-OBL-005',
      'GET /api/obligations/portfolio returns tenant-wide "who owes us what" obligation ledger',
      ok,
      ok ? '' : `status=${res.status}, count=${items.length}`
    );
  } catch (err) {
    record('DEVOS-DI5-OBL-005', 'Portfolio obligations view', false, err.message);
  }

  // ─────────────────────────────────────────────────────────────
  // LAYER C — ADVERSARIAL TESTS
  // ─────────────────────────────────────────────────────────────

  // DEVOS-DI23-ADV-001: Submitted underwriting model is immutable (409 on PUT)
  try {
    const res = await apiRequest('PUT', `/api/underwriting/${submittedModelId || 'missing'}`, {
      headers: authDevA,
      body: { inputs: { ...BRUCE_BASE_INPUTS, hardPSF: 100 } },
    });
    const ok = res.status === 409;
    record('DEVOS-DI23-ADV-001', 'Mutating a SUBMITTED underwriting model is rejected with 409 Conflict', ok, ok ? '' : `Expected 409, got ${res.status}`);
  } catch (err) {
    record('DEVOS-DI23-ADV-001', 'Submitted underwriting immutability', false, err.message);
  }

  // DEVOS-DI23-ADV-002: Tenant B cannot read Tenant A underwriting models or obligations
  try {
    const tblRes = await query(`SELECT to_regclass('public.underwriting_models') AS t`);
    const exists = Boolean(tblRes.rows[0] && tblRes.rows[0].t);
    if (!exists) {
      record('DEVOS-DI23-ADV-002', 'Tenant B cannot read Tenant A underwriting models or obligations', false, 'DI-2/DI-3 tables do not exist yet');
    } else {
      const bModel = await apiRequest('GET', `/api/underwriting/${submittedModelId}`, { headers: authB });
      const bObl = await apiRequest('GET', '/api/obligations/portfolio', { headers: authB });
      const leaked = (bObl.body?.obligations || []).some(o => o.organization_id === 'org1');
      const ok = bModel.status === 404 && bObl.status === 200 && !leaked;
      record('DEVOS-DI23-ADV-002', 'Tenant B cannot read Tenant A underwriting models or obligations', ok, ok ? '' : `bModel=${bModel.status}, leaked=${leaked}`);
    }
  } catch (err) {
    record('DEVOS-DI23-ADV-002', 'Cross-tenant isolation DI-2/DI-3', false, err.message);
  }

  // DEVOS-DI23-ADV-003: Developer without waiver authority cannot waive a blocking obligation (403)
  try {
    const res = await apiRequest('POST', `/api/obligations/${obligationId || 'missing'}/waive`, {
      headers: authDevA,
      body: { reason: 'Unauthorized self-waiver' },
    });
    const ok = res.status === 403;
    record('DEVOS-DI23-ADV-003', 'Developer without obligations:waive permission receives 403 Forbidden', ok, ok ? '' : `Expected 403, got ${res.status}`);
  } catch (err) {
    record('DEVOS-DI23-ADV-003', 'Unauthorized waiver blocked', false, err.message);
  }

  // DEVOS-DI23-ADV-004: Negative or invalid inputs rejected by calculator (400)
  try {
    const res = await apiRequest('POST', '/api/underwriting/calculate', {
      headers: authDevA,
      body: { inputs: { ...BRUCE_BASE_INPUTS, n1: -10, hardPSF: -50 } },
    });
    const ok = res.status === 400;
    record('DEVOS-DI23-ADV-004', 'Calculator rejects negative units or negative hard cost with 400 Bad Request', ok, ok ? '' : `Expected 400, got ${res.status}`);
  } catch (err) {
    record('DEVOS-DI23-ADV-004', 'Negative input rejection', false, err.message);
  }

  // DEVOS-DI23-ADV-005: Waiving an obligation without a reason is rejected (400)
  try {
    const res = await apiRequest('POST', `/api/obligations/${obligationId || 'missing'}/waive`, {
      headers: authA,
      body: {},
    });
    const ok = res.status === 400;
    record('DEVOS-DI23-ADV-005', 'Obligation waiver without an audit reason is rejected (400)', ok, ok ? '' : `Expected 400, got ${res.status}`);
  } catch (err) {
    record('DEVOS-DI23-ADV-005', 'Waiver requires reason', false, err.message);
  }

  // DEVOS-DI23-ADV-006: Bond 25% test and NV 30% new-bond cap are computed accurately
  try {
    const res = await apiRequest('POST', '/api/underwriting/calculate', {
      headers: authDevA,
      body: { inputs: BRUCE_BASE_INPUTS },
    });
    const r = res.body?.results;
    // aggBasis = tdc - res = 59,440,398 - (5000*204=1,020,000) = 58,420,398
    // 25% = 14,605,100 ; 30% = 17,526,119
    const ok = res.status === 200 &&
      withinTolerance(r?.bondTest25Min, 14605100, 2) &&
      withinTolerance(r?.bondCap30Max, 17526119, 2);
    record(
      'DEVOS-DI23-ADV-006',
      'Bond 25% test ($14,605,100) and NV 2026 30% new-bond cap ($17,526,119) compute accurately',
      ok,
      ok ? '' : `status=${res.status}, b25=${r?.bondTest25Min}, b30=${r?.bondCap30Max}`
    );
  } catch (err) {
    record('DEVOS-DI23-ADV-006', 'Bond 25%/30% test check', false, err.message);
  }

  const passedCount = results.filter(r => r.passed).length;
  const redCount = results.filter(r => !r.passed).length;

  console.log('\n---------------------------------------------------------------');
  console.log(`DEVOS-DI-2/DI-3 ACCEPTANCE SUMMARY: ${passedCount} PASSED, ${redCount} RED (Total: ${results.length})`);
  console.log(`STATUS: ${redCount === 0 ? 'GREEN — FEASIBILITY STUDIO, GATES & OBLIGATIONS VERIFIED' : 'RED — PRE-IMPLEMENTATION TEST GATE'}`);
  console.log('---------------------------------------------------------------\n');

  return { passedCount, redCount, total: results.length, results };
}

module.exports = { runDI23AcceptanceSuite };
