// ══════════════════════════════════════════════════════════════
// DEVOS-EF-4 ACCEPTANCE TEST SUITE (PRE-IMPLEMENTATION RED GATE)
// Self-Serve Tenant Onboarding Wizard, RACI Ownership &
// Multi-Step Sequential Approval Chains (Jet.Build + developerOS.pro Pattern)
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

async function setupEF4Fixture() {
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

async function runEF4AcceptanceSuite() {
  console.log('\n===============================================================');
  console.log('RUNNING SUITE: DEVOS-EF-4 ACCEPTANCE TESTS');
  console.log('GOAL: Tenant Onboarding Wizard, RACI Matrix & Multi-Step Approvals');
  console.log('===============================================================\n');

  await startTestServer(3005, true);
  await setupEF4Fixture();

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

  // ── 1. STRUCTURAL ───────────────────────────────────────────
  try {
    const tbls = await query(`
      SELECT table_name FROM information_schema.tables
      WHERE table_schema = 'public'
        AND table_name IN ('tenant_onboarding_configs', 'raci_assignments', 'approval_chains', 'approval_requests')
    `);
    const ok = tbls.rows.length === 4;
    record('DEVOS-EF4-STRUCT-001', 'All 4 onboarding, RACI, and approval chain tables exist', ok,
      ok ? '' : `found ${tbls.rows.length}/4`);
  } catch (e) {
    record('DEVOS-EF4-STRUCT-001', 'All 4 onboarding, RACI, and approval chain tables exist', false, e.message);
  }

  // ── 2. SAVE TENANT ONBOARDING GUARDRAILS (TENANT-ISOLATED) ──
  {
    const putA = await apiRequest('PUT', '/api/workspace/onboarding', {
      headers: authA,
      body: {
        companyDisplayName: 'Tenant A Development Partners',
        primaryState: 'NV',
        minUnitFloor: 125,
        defaultDevFeeCapPct: 15,
        materialChangeThresholdPct: 5,
        enabledModules: ['feasibility', 'vault', 'agreements', 'obligations', 'finance'],
        onboardingCompleted: true,
      },
    });
    const putB = await apiRequest('PUT', '/api/workspace/onboarding', {
      headers: authB,
      body: {
        companyDisplayName: 'Tenant B Boutique Housing',
        primaryState: 'TX',
        minUnitFloor: 60,
        defaultDevFeeCapPct: 12,
        materialChangeThresholdPct: 3,
        enabledModules: ['feasibility', 'vault'],
        onboardingCompleted: true,
      },
    });
    const getA = await apiRequest('GET', '/api/workspace/onboarding', { headers: authA });
    const getB = await apiRequest('GET', '/api/workspace/onboarding', { headers: authB });
    const ok = putA.status === 200 && putB.status === 200
      && getA.body?.config?.min_unit_floor === 125
      && getB.body?.config?.min_unit_floor === 60
      && getA.body?.config?.primary_state === 'NV'
      && getB.body?.config?.primary_state === 'TX';
    record('DEVOS-EF4-ONBOARD-001', 'Each tenant configures independent unit floors, states & modules without code forks', ok,
      ok ? '' : `putA=${putA.status}, putB=${putB.status}, A=${getA.body?.config?.min_unit_floor}, B=${getB.body?.config?.min_unit_floor}`);
  }

  // ── 3. RBAC: DEVELOPER CANNOT MODIFY TENANT ONBOARDING CONFIG ─
  {
    const res = await apiRequest('PUT', '/api/workspace/onboarding', {
      headers: authDevA,
      body: { minUnitFloor: 10 },
    });
    const ok = res.status === 403;
    record('DEVOS-EF4-RBAC-001', 'Non-admin developer is blocked from altering tenant guardrails (403)', ok,
      ok ? '' : `status=${res.status}`);
  }

  // ── 4. CONFIGURE RACI OWNERSHIP MATRIX ──────────────────────
  {
    const res = await apiRequest('PUT', '/api/workspace/raci', {
      headers: authA,
      body: {
        assignments: [
          {
            stageKey: 'feasibility',
            stageLabel: 'Feasibility & Underwriting',
            responsibleRole: 'developer',
            accountableRole: 'org-admin',
            consultedRoles: ['viewer'],
            informedRoles: ['org-admin'],
          },
          {
            stageKey: 'draws',
            stageLabel: 'Change Orders & Lender Draws',
            responsibleRole: 'developer',
            accountableRole: 'org-admin',
            consultedRoles: [],
            informedRoles: ['viewer'],
          },
        ],
      },
    });
    const ok = res.status === 200 && Array.isArray(res.body?.raci) && res.body.raci.length >= 2;
    record('DEVOS-EF4-RACI-001', 'Saves explicit RACI ownership matrix per lifecycle stage', ok,
      ok ? '' : `status=${res.status}, count=${res.body?.raci?.length}`);
  }

  // ── 5. CREATE 2-STEP SEQUENTIAL APPROVAL CHAIN (PM -> PRINCIPAL) ─
  let chainId = null;
  {
    const res = await apiRequest('POST', '/api/workspace/approval-chains', {
      headers: authA,
      body: {
        name: 'Major Change Order Approval (> $50k)',
        entityType: 'CHANGE_ORDER',
        minAmount: 50000,
        steps: [
          { stepOrder: 1, label: 'Project Manager Review', requiredRole: 'developer' },
          { stepOrder: 2, label: 'Principal / CFO Sign-Off', requiredRole: 'org-admin' },
        ],
      },
    });
    chainId = res.body?.chain?.id;
    const ok = res.status === 201 && Boolean(chainId) && res.body?.chain?.steps?.length === 2;
    record('DEVOS-EF4-CHAIN-001', 'Creates 2-step sequential approval chain (developer -> org-admin)', ok,
      ok ? '' : `status=${res.status}, chain=${JSON.stringify(res.body?.chain)}`);
  }

  // ── 6. SUBMIT APPROVAL REQUEST (STARTS AT STEP 1) ───────────
  let reqId = null;
  {
    const res = await apiRequest('POST', '/api/workspace/approvals', {
      headers: authDevA,
      body: {
        chainId,
        entityType: 'CHANGE_ORDER',
        entityId: 'co-sample-001',
        title: 'CO-001 Caliche Rock Excavation ($250,000)',
        amount: 250000,
      },
    });
    reqId = res.body?.request?.id;
    const ok = res.status === 201
      && res.body?.request?.status === 'IN_PROGRESS'
      && res.body?.request?.current_step === 1;
    record('DEVOS-EF4-FLOW-001', 'Initiates multi-step approval request starting at Step 1 (IN_PROGRESS)', ok,
      ok ? '' : `status=${res.status}, req=${JSON.stringify(res.body?.request)}`);
  }

  // ── 7. ENFORCEMENT: STEP 2 ROLE CANNOT SKIP STEP 1 ──────────
  {
    // Step 1 requires 'developer'; org-admin attempting to approve Step 1 should get 403 unless role matches
    const res = await apiRequest('POST', `/api/workspace/approvals/${reqId}/decide`, {
      headers: authA,
      body: { decision: 'APPROVE', comment: 'Trying to skip Step 1' },
    });
    const ok = res.status === 403;
    record('DEVOS-EF4-FLOW-002', 'Enforces step role order: org-admin cannot approve developer-only Step 1 (403)', ok,
      ok ? '' : `status=${res.status}, err=${res.body?.error}`);
  }

  // ── 8. STEP 1 APPROVED BY DEVELOPER -> ADVANCES TO STEP 2 ───
  {
    const res = await apiRequest('POST', `/api/workspace/approvals/${reqId}/decide`, {
      headers: authDevA,
      body: { decision: 'APPROVE', comment: 'Verified scope & unit pricing' },
    });
    const ok = res.status === 200
      && res.body?.request?.status === 'IN_PROGRESS'
      && res.body?.request?.current_step === 2
      && res.body?.request?.step_history?.length === 1;
    record('DEVOS-EF4-FLOW-003', 'Developer approves Step 1 -> advances cleanly to Step 2', ok,
      ok ? '' : `status=${res.status}, step=${res.body?.request?.current_step}, st=${res.body?.request?.status}`);
  }

  // ── 9. STEP 2 APPROVED BY ORG-ADMIN -> FINAL APPROVED ───────
  {
    const res = await apiRequest('POST', `/api/workspace/approvals/${reqId}/decide`, {
      headers: authA,
      body: { decision: 'APPROVE', comment: 'Principal sign-off granted' },
    });
    const ok = res.status === 200
      && res.body?.request?.status === 'APPROVED'
      && res.body?.request?.step_history?.length === 2;
    record('DEVOS-EF4-FLOW-004', 'Principal approves Step 2 -> marks request APPROVED with 2-step audit history', ok,
      ok ? '' : `status=${res.status}, st=${res.body?.request?.status}`);
  }

  // ── 10. IDEMPOTENCY: RE-DECIDING COMPLETED REQUEST -> 409 ───
  {
    const res = await apiRequest('POST', `/api/workspace/approvals/${reqId}/decide`, {
      headers: authA,
      body: { decision: 'REJECT', comment: 'Too late' },
    });
    const ok = res.status === 409;
    record('DEVOS-EF4-FLOW-005', 'Re-deciding an already-APPROVED request returns 409 Conflict', ok,
      ok ? '' : `status=${res.status}`);
  }

  // ── 11. REJECTION AT STEP 1 TERMINATES REQUEST IMMEDIATELY ──
  {
    const r2 = await apiRequest('POST', '/api/workspace/approvals', {
      headers: authDevA,
      body: {
        chainId,
        entityType: 'CHANGE_ORDER',
        entityId: 'co-sample-002',
        title: 'CO-002 Unverified Overtime ($75,000)',
        amount: 75000,
      },
    });
    const rej = await apiRequest('POST', `/api/workspace/approvals/${r2.body?.request?.id}/decide`, {
      headers: authDevA,
      body: { decision: 'REJECT', comment: 'Missing backup timesheets' },
    });
    const ok = rej.status === 200 && rej.body?.request?.status === 'REJECTED';
    record('DEVOS-EF4-FLOW-006', 'Rejecting at Step 1 immediately marks request REJECTED', ok,
      ok ? '' : `status=${rej.status}, st=${rej.body?.request?.status}`);
  }

  // ── 12. CROSS-TENANT ISOLATION ──────────────────────────────
  {
    const listB = await apiRequest('GET', '/api/workspace/approvals', { headers: authB });
    const decideB = await apiRequest('POST', `/api/workspace/approvals/${reqId}/decide`, {
      headers: authB,
      body: { decision: 'APPROVE' },
    });
    const ok = listB.status === 200
      && (listB.body?.requests || []).every(r => r.id !== reqId)
      && decideB.status === 404;
    record('DEVOS-EF4-SEC-001', 'Cross-tenant isolation blocks Org B from viewing or deciding Org A approvals', ok,
      ok ? '' : `listB=${listB.status}, decideB=${decideB.status}`);
  }

  const passedCount = results.filter(r => r.passed).length;
  const redCount = results.filter(r => !r.passed).length;
  console.log(`\nDEVOS-EF-4 SUMMARY: ${passedCount}/${results.length} PASSED (${redCount} RED)\n`);
  return { results, passedCount, redCount, total: results.length };
}

module.exports = { runEF4AcceptanceSuite };
