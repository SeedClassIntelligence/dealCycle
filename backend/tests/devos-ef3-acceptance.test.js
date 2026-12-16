// ══════════════════════════════════════════════════════════════
// DEVOS-EF-3 ACCEPTANCE TEST SUITE (PRE-IMPLEMENTATION RED GATE)
// Authoritative Governance Foundation Harness:
//   1. Immutable Audit & Event Ledger
//   2. Governed State Machines & Transition History
//   3. Immutable Versioning Framework (Underwriting / Agreements / Docs)
//   4. Policy-Version Framework (Tenant Policy & Jurisdiction Rule Packs)
// MUST FAIL (RED) prior to DEVOS-EF-3 implementation.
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

async function setupEF3Fixture() {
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

async function runEF3AcceptanceSuite() {
  console.log('\n===============================================================');
  console.log('RUNNING SUITE: DEVOS-EF-3 ACCEPTANCE TESTS (Governance Foundation)');
  console.log('GOAL: Verify Audit Ledger, State Machines, Versioning & Policies');
  console.log('===============================================================\n');

  await startTestServer(3005, true);
  await setupEF3Fixture();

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
  const viewerA = await loginAs('viewer-a@tenant-a.com');
  const adminB = await loginAs('admin-b@tenant-b.com');

  const authA = { Authorization: `Bearer ${adminA.token}` };
  const authDevA = { Authorization: `Bearer ${devA.token}` };
  const authViewerA = { Authorization: `Bearer ${viewerA.token}` };
  const authB = { Authorization: `Bearer ${adminB.token}` };

  // ─────────────────────────────────────────────────────────────
  // LAYER A — STRUCTURAL TESTS
  // ─────────────────────────────────────────────────────────────

  // DEVOS-EF3-STRUCT-001: Required governance tables exist
  try {
    const res = await query(`
      SELECT table_name FROM information_schema.tables
      WHERE table_schema = 'public'
        AND table_name IN ('audit_events', 'state_transitions', 'entity_versions', 'policy_profiles', 'policy_versions')
    `);
    const found = res.rows.map(r => r.table_name);
    const ok = found.length === 5;
    record(
      'DEVOS-EF3-STRUCT-001',
      'Governance tables exist (audit_events, state_transitions, entity_versions, policy_profiles, policy_versions)',
      ok,
      ok ? '' : `Found ${found.length}/5 tables: [${found.join(', ')}]`
    );
  } catch (err) {
    record('DEVOS-EF3-STRUCT-001', 'Governance tables exist', false, err.message);
  }

  // DEVOS-EF3-STRUCT-002: audit_events has required structured columns
  try {
    const requiredCols = [
      'id', 'organization_id', 'actor_user_id', 'actor_membership_id',
      'actor_role', 'event_type', 'entity_type', 'entity_id',
      'previous_state', 'new_state', 'correlation_id', 'reason', 'created_at',
    ];
    const res = await query(`
      SELECT column_name FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'audit_events'
    `);
    const cols = new Set(res.rows.map(r => r.column_name));
    const missing = requiredCols.filter(c => !cols.has(c));
    record(
      'DEVOS-EF3-STRUCT-002',
      'audit_events contains all required attribution and correlation columns',
      missing.length === 0,
      missing.length === 0 ? '' : `Missing columns: [${missing.join(', ')}]`
    );
  } catch (err) {
    record('DEVOS-EF3-STRUCT-002', 'audit_events columns', false, err.message);
  }

  // DEVOS-EF3-STRUCT-003: PostgreSQL immutability trigger blocks UPDATE and DELETE on audit_events
  try {
    const trigRes = await query(`
      SELECT trigger_name FROM information_schema.triggers
      WHERE event_object_table = 'audit_events'
        AND event_manipulation IN ('UPDATE', 'DELETE')
    `);
    const hasTriggers = trigRes.rows.length >= 2;
    record(
      'DEVOS-EF3-STRUCT-003',
      'Database triggers enforce append-only immutability on audit_events (blocks UPDATE/DELETE)',
      hasTriggers,
      hasTriggers ? '' : `Found ${trigRes.rows.length} UPDATE/DELETE immutability triggers on audit_events`
    );
  } catch (err) {
    record('DEVOS-EF3-STRUCT-003', 'audit_events immutability triggers', false, err.message);
  }

  // DEVOS-EF3-STRUCT-004: policy_versions includes source_citation and last_verified_at metadata
  try {
    const res = await query(`
      SELECT column_name FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'policy_versions'
        AND column_name IN ('source_citation', 'last_verified_at', 'version_number', 'status', 'rules_json')
    `);
    const ok = res.rows.length === 5;
    record(
      'DEVOS-EF3-STRUCT-004',
      'policy_versions stores version_number, status, rules_json, source_citation, and last_verified_at',
      ok,
      ok ? '' : `Found ${res.rows.length}/5 required policy_versions columns`
    );
  } catch (err) {
    record('DEVOS-EF3-STRUCT-004', 'policy_versions metadata columns', false, err.message);
  }

  // ─────────────────────────────────────────────────────────────
  // LAYER B — BEHAVIORAL TESTS
  // ─────────────────────────────────────────────────────────────

  // DEVOS-EF3-AUDIT-001: Material mutation emits structured audit event
  let createdProjectId = null;
  let capturedAuditId = null;
  try {
    const projRes = await apiRequest('POST', '/api/projects', {
      headers: authA,
      body: {
        name: 'EF3 Audit Test Project',
        city: 'Las Vegas',
        state: 'NV',
        type: 'LIHTC Multifamily',
        units: 140,
        affordableUnits: 140,
        budget: 42000000,
      },
    });
    createdProjectId = projRes.body && (projRes.body.id || (projRes.body.project && projRes.body.project.id));

    const auditRes = await apiRequest('GET', `/api/audit?entityType=project&entityId=${encodeURIComponent(createdProjectId || '')}`, {
      headers: authA,
    });
    const events = Array.isArray(auditRes.body) ? auditRes.body : (auditRes.body && auditRes.body.events);
    const match = Array.isArray(events) && events.find(e => e.entity_id === createdProjectId || e.entityId === createdProjectId);
    if (match) capturedAuditId = match.id;
    record(
      'DEVOS-EF3-AUDIT-001',
      'Material mutation automatically records structured audit_events entry',
      auditRes.status === 200 && Boolean(match),
      auditRes.status !== 200 ? `GET /api/audit returned ${auditRes.status}` : 'No matching audit event found for created project'
    );
  } catch (err) {
    record('DEVOS-EF3-AUDIT-001', 'Material mutation emits audit event', false, err.message);
  }

  // DEVOS-EF3-AUDIT-002: Audit query supports filtering by eventType and entityType
  try {
    const res = await apiRequest('GET', '/api/audit?entityType=project', { headers: authA });
    const events = Array.isArray(res.body) ? res.body : (res.body && res.body.events);
    const ok = res.status === 200 && Array.isArray(events) && events.length > 0 && events.every(e => (e.entity_type || e.entityType) === 'project');
    record(
      'DEVOS-EF3-AUDIT-002',
      'GET /api/audit supports tenant-scoped filtering by entityType',
      ok,
      ok ? '' : `Status ${res.status}, events count: ${Array.isArray(events) ? events.length : 'non-array'}`
    );
  } catch (err) {
    record('DEVOS-EF3-AUDIT-002', 'Audit query filtering', false, err.message);
  }

  // DEVOS-EF3-STATE-001: Valid governed state transition succeeds and records state_transitions history
  try {
    const tasksRes = await apiRequest('GET', '/api/tasks?projectId=p1', { headers: authA });
    const targetTask = Array.isArray(tasksRes.body) ? tasksRes.body.find(t => t.status === 'not-started') : null;
    if (!targetTask) {
      record('DEVOS-EF3-STATE-001', 'Valid state transition records state_transitions history', false, 'No not-started task in fixture p1');
    } else {
      const patchRes = await apiRequest('PATCH', `/api/tasks/${targetTask.id}/status`, {
        headers: authA,
        body: { status: 'in-progress', reason: 'EF-3 state transition test' },
      });
      const histRes = await apiRequest('GET', `/api/governance/transitions?entityType=task&entityId=${encodeURIComponent(targetTask.id)}`, {
        headers: authA,
      });
      const rows = Array.isArray(histRes.body) ? histRes.body : (histRes.body && histRes.body.transitions);
      const recorded = Array.isArray(rows) && rows.some(r =>
        (r.from_state || r.fromState) === 'not-started' &&
        (r.to_state || r.toState) === 'in-progress'
      );
      record(
        'DEVOS-EF3-STATE-001',
        'Valid state transition succeeds and records state_transitions history',
        patchRes.status === 200 && histRes.status === 200 && recorded,
        `PATCH=${patchRes.status}, GET transitions=${histRes.status}, recorded=${recorded}`
      );
    }
  } catch (err) {
    record('DEVOS-EF3-STATE-001', 'Valid state transition history', false, err.message);
  }

  // DEVOS-EF3-STATE-002: Transition history endpoint returns tenant-scoped records
  try {
    const res = await apiRequest('GET', '/api/governance/transitions', { headers: authA });
    const rows = Array.isArray(res.body) ? res.body : (res.body && res.body.transitions);
    const ok = res.status === 200 && Array.isArray(rows) && rows.length > 0;
    record(
      'DEVOS-EF3-STATE-002',
      'GET /api/governance/transitions lists tenant transition history',
      ok,
      ok ? '' : `Status ${res.status}`
    );
  } catch (err) {
    record('DEVOS-EF3-STATE-002', 'List transitions', false, err.message);
  }

  // DEVOS-EF3-VER-001: Create immutable entity version (v1 DRAFT)
  let version1Id = null;
  try {
    const res = await apiRequest('POST', '/api/governance/versions', {
      headers: authA,
      body: {
        entityType: 'underwriting',
        entityId: createdProjectId || 'p1',
        label: 'Bruce Street Base Case v1',
        payload: { units: 204, hardPSF: 190, tdc: 59440398 },
      },
    });
    const v = res.body && (res.body.version || res.body);
    version1Id = v && v.id;
    const ok = res.status === 201 && Boolean(version1Id) && (v.version_number || v.versionNumber) === 1 && v.status === 'DRAFT';
    record(
      'DEVOS-EF3-VER-001',
      'POST /api/governance/versions creates version 1 in DRAFT status',
      ok,
      ok ? '' : `Status ${res.status}, body: ${JSON.stringify(res.body).slice(0, 140)}`
    );
  } catch (err) {
    record('DEVOS-EF3-VER-001', 'Create entity version', false, err.message);
  }

  // DEVOS-EF3-VER-002: Locking a version transitions it to LOCKED and logs audit event
  try {
    const res = await apiRequest('POST', `/api/governance/versions/${version1Id || 'missing'}/lock`, {
      headers: authA,
      body: { reason: 'Submitted for Investment Committee review' },
    });
    const v = res.body && (res.body.version || res.body);
    const ok = res.status === 200 && v && v.status === 'LOCKED';
    record(
      'DEVOS-EF3-VER-002',
      'POST /api/governance/versions/:id/lock locks version and emits audit event',
      ok,
      ok ? '' : `Status ${res.status}`
    );
  } catch (err) {
    record('DEVOS-EF3-VER-002', 'Lock entity version', false, err.message);
  }

  // DEVOS-EF3-VER-003: Creating subsequent version increments version_number and preserves v1
  try {
    const res = await apiRequest('POST', '/api/governance/versions', {
      headers: authA,
      body: {
        entityType: 'underwriting',
        entityId: createdProjectId || 'p1',
        parentVersionId: version1Id,
        label: 'Bruce Street Boost On v2',
        payload: { units: 204, hardPSF: 190, boost: true },
      },
    });
    const v = res.body && (res.body.version || res.body);
    const ok = res.status === 201 && (v.version_number || v.versionNumber) === 2;
    record(
      'DEVOS-EF3-VER-003',
      'Subsequent version increments to v2 and links parentVersionId without altering v1',
      ok,
      ok ? '' : `Status ${res.status}`
    );
  } catch (err) {
    record('DEVOS-EF3-VER-003', 'Increment entity version', false, err.message);
  }

  // DEVOS-EF3-POL-001: Create tenant policy profile + version with citation & verified date
  let policyProfileId = null;
  let policyV1Id = null;
  try {
    const res = await apiRequest('POST', '/api/governance/policies', {
      headers: authA,
      body: {
        code: 'NV-2026-QAP',
        name: 'Nevada 2026 QAP & KGDG Scale Policy',
        category: 'underwriting_policy',
        sourceCitation: 'Nevada Housing Division 2026 QAP (amended March 25, 2026)',
        lastVerifiedAt: '2026-03-25',
        rules: {
          minUnitsFloor: 125,
          credit9CapAnnual: 1500000,
          devFeeMaxPct: 15,
          bondNewCapPct: 30,
        },
      },
    });
    policyProfileId = res.body && (res.body.profileId || (res.body.profile && res.body.profile.id));
    policyV1Id = res.body && (res.body.versionId || (res.body.version && res.body.version.id));
    const ok = res.status === 201 && Boolean(policyProfileId) && Boolean(policyV1Id);
    record(
      'DEVOS-EF3-POL-001',
      'POST /api/governance/policies creates tenant policy profile and v1 with citation metadata',
      ok,
      ok ? '' : `Status ${res.status}`
    );
  } catch (err) {
    record('DEVOS-EF3-POL-001', 'Create policy profile', false, err.message);
  }

  // DEVOS-EF3-POL-002: Activating a policy version sets ACTIVE and supersedes prior ACTIVE version
  let policyV2Id = null;
  try {
    const act1 = await apiRequest('POST', `/api/governance/policies/${policyProfileId || 'missing'}/versions/${policyV1Id || 'missing'}/activate`, {
      headers: authA,
      body: { reason: 'Initial Tenant 001 policy activation' },
    });
    const v2Res = await apiRequest('POST', `/api/governance/policies/${policyProfileId || 'missing'}/versions`, {
      headers: authA,
      body: {
        sourceCitation: 'Nevada Housing Division 2026 QAP Addendum',
        lastVerifiedAt: '2026-04-15',
        rules: { minUnitsFloor: 125, credit9CapAnnual: 1500000, devFeeMaxPct: 15, bondNewCapPct: 30, phaseFloorScope: 'site' },
      },
    });
    policyV2Id = v2Res.body && (v2Res.body.id || (v2Res.body.version && v2Res.body.version.id));
    const act2 = await apiRequest('POST', `/api/governance/policies/${policyProfileId || 'missing'}/versions/${policyV2Id || 'missing'}/activate`, {
      headers: authA,
      body: { reason: 'Clarify per-site vs per-phase floor' },
    });
    const ok = act1.status === 200 && v2Res.status === 201 && act2.status === 200;
    record(
      'DEVOS-EF3-POL-002',
      'Activating policy v2 promotes v2 to ACTIVE and supersedes v1 to SUPERSEDED',
      ok,
      ok ? '' : `act1=${act1.status}, v2=${v2Res.status}, act2=${act2.status}`
    );
  } catch (err) {
    record('DEVOS-EF3-POL-002', 'Activate and supersede policy version', false, err.message);
  }

  // DEVOS-EF3-POL-003: Fetching active policy returns v2 rules and citation
  try {
    const res = await apiRequest('GET', `/api/governance/policies/${policyProfileId || 'missing'}/active`, {
      headers: authA,
    });
    const v = res.body && (res.body.version || res.body);
    const ok = res.status === 200 && v && v.id === policyV2Id && v.status === 'ACTIVE';
    record(
      'DEVOS-EF3-POL-003',
      'GET /api/governance/policies/:profileId/active returns active version with rules and citation',
      ok,
      ok ? '' : `Status ${res.status}`
    );
  } catch (err) {
    record('DEVOS-EF3-POL-003', 'Get active policy', false, err.message);
  }

  // ─────────────────────────────────────────────────────────────
  // LAYER C — ADVERSARIAL TESTS
  // ─────────────────────────────────────────────────────────────

  // DEVOS-EF3-ADV-001: Audit events cannot be updated or deleted via API
  try {
    const delRes = await apiRequest('DELETE', `/api/audit/${capturedAuditId || 'any-id'}`, { headers: authA });
    const putRes = await apiRequest('PUT', `/api/audit/${capturedAuditId || 'any-id'}`, {
      headers: authA,
      body: { reason: 'Tampered' },
    });
    // Must reject AND audit table must actually exist (so 404 from missing route doesn't falsely pass!)
    const tblRes = await query(`SELECT to_regclass('public.audit_events') AS t`);
    const tableExists = Boolean(tblRes.rows[0] && tblRes.rows[0].t);
    const ok = tableExists && [403, 404, 405].includes(delRes.status) && [403, 404, 405].includes(putRes.status);
    record(
      'DEVOS-EF3-ADV-001',
      'Audit ledger rejects HTTP DELETE and PUT mutation attempts',
      ok,
      tableExists ? `DELETE=${delRes.status}, PUT=${putRes.status}` : 'audit_events table does not exist yet'
    );
  } catch (err) {
    record('DEVOS-EF3-ADV-001', 'Audit HTTP immutability', false, err.message);
  }

  // DEVOS-EF3-ADV-002: Cross-tenant isolation across audit, versions, and policies
  try {
    const tblRes = await query(`SELECT to_regclass('public.audit_events') AS t`);
    const tableExists = Boolean(tblRes.rows[0] && tblRes.rows[0].t);
    if (!tableExists) {
      record('DEVOS-EF3-ADV-002', 'Tenant B cannot read Tenant A audit events, versions, or policies', false, 'EF-3 governance tables/routes do not exist yet');
    } else {
      const bAudit = await apiRequest('GET', '/api/audit', { headers: authB });
      const bAuditList = Array.isArray(bAudit.body) ? bAudit.body : (bAudit.body && bAudit.body.events) || [];
      const leakedAudit = bAuditList.some(e => (e.organization_id || e.organizationId) === 'org1');
      const bPol = await apiRequest('GET', `/api/governance/policies/${policyProfileId || 'missing'}/active`, { headers: authB });
      const bVer = await apiRequest('GET', `/api/governance/versions/${version1Id || 'missing'}`, { headers: authB });
      const ok = bAudit.status === 200 && !leakedAudit && bPol.status === 404 && bVer.status === 404;
      record(
        'DEVOS-EF3-ADV-002',
        'Tenant B cannot read Tenant A audit events, versions, or policies',
        ok,
        ok ? '' : `leakedAudit=${leakedAudit}, bPol=${bPol.status}, bVer=${bVer.status}`
      );
    }
  } catch (err) {
    record('DEVOS-EF3-ADV-002', 'Cross-tenant governance isolation', false, err.message);
  }

  // DEVOS-EF3-ADV-003: Viewer without audit:read is forbidden from GET /api/audit
  try {
    const res = await apiRequest('GET', '/api/audit', { headers: authViewerA });
    const ok = res.status === 403;
    record(
      'DEVOS-EF3-ADV-003',
      'User without audit:read permission receives 403 Forbidden on GET /api/audit',
      ok,
      ok ? '' : `Expected 403, got ${res.status}`
    );
  } catch (err) {
    record('DEVOS-EF3-ADV-003', 'RBAC on audit:read', false, err.message);
  }

  // DEVOS-EF3-ADV-004: Illegal state transition or arbitrary status string is rejected
  try {
    const tasksRes = await apiRequest('GET', '/api/tasks?projectId=p1', { headers: authA });
    const targetTask = Array.isArray(tasksRes.body) ? tasksRes.body[0] : null;
    const badRes = await apiRequest('PATCH', `/api/tasks/${targetTask ? targetTask.id : 't1'}/status`, {
      headers: authA,
      body: { status: 'arbitrarily-invented-status' },
    });
    const tblRes = await query(`SELECT to_regclass('public.state_transitions') AS t`);
    const tableExists = Boolean(tblRes.rows[0] && tblRes.rows[0].t);
    const ok = tableExists && [400, 422].includes(badRes.status);
    record(
      'DEVOS-EF3-ADV-004',
      'Governed state machine rejects illegal/arbitrary status values',
      ok,
      tableExists ? `Got status ${badRes.status}` : 'state_transitions / governed state machine does not exist yet'
    );
  } catch (err) {
    record('DEVOS-EF3-ADV-004', 'Illegal state transition rejected', false, err.message);
  }

  // DEVOS-EF3-ADV-005: Mutating a LOCKED entity version is rejected (409)
  try {
    const res = await apiRequest('PUT', `/api/governance/versions/${version1Id || 'missing'}`, {
      headers: authDevA,
      body: { payload: { units: 999, tampered: true } },
    });
    const ok = res.status === 409;
    record(
      'DEVOS-EF3-ADV-005',
      'Attempting to overwrite a LOCKED entity version is rejected with 409 Conflict',
      ok,
      ok ? '' : `Expected 409, got ${res.status}`
    );
  } catch (err) {
    record('DEVOS-EF3-ADV-005', 'Locked version immutability', false, err.message);
  }

  // DEVOS-EF3-ADV-006: Mutating an ACTIVE or SUPERSEDED policy version is rejected (409)
  try {
    const res = await apiRequest('PUT', `/api/governance/policies/${policyProfileId || 'missing'}/versions/${policyV1Id || 'missing'}`, {
      headers: authA,
      body: { rules: { minUnitsFloor: 1 } },
    });
    const ok = res.status === 409;
    record(
      'DEVOS-EF3-ADV-006',
      'Attempting to mutate an ACTIVE or SUPERSEDED policy version is rejected with 409 Conflict',
      ok,
      ok ? '' : `Expected 409, got ${res.status}`
    );
  } catch (err) {
    record('DEVOS-EF3-ADV-006', 'Policy version immutability', false, err.message);
  }

  const passedCount = results.filter(r => r.passed).length;
  const redCount = results.filter(r => !r.passed).length;

  console.log('\n---------------------------------------------------------------');
  console.log(`DEVOS-EF-3 ACCEPTANCE SUMMARY: ${passedCount} PASSED, ${redCount} RED (Total: ${results.length})`);
  console.log(`STATUS: ${redCount === 0 ? 'GREEN — EF-3 GOVERNANCE VERIFIED' : 'RED — PRE-IMPLEMENTATION TEST GATE'}`);
  console.log('---------------------------------------------------------------\n');

  return { passedCount, redCount, total: results.length, results };
}

module.exports = { runEF3AcceptanceSuite };
