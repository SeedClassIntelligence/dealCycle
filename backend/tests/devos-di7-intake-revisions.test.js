// ══════════════════════════════════════════════════════════════
// DEVOS-DI-7 ACCEPTANCE TEST SUITE (PRE-IMPLEMENTATION RED GATE)
// Smart Intake Queue & Revision-Controlled Blueprint Vault:
//   1. Drop-anywhere Smart Intake Queue with deterministic classification
//   2. Drawing Discipline & Sheet Number extraction (A-101, C-201, etc.)
//   3. Automatic Revision Detection & Non-Destructive Supersession
//   4. Open Obligation Auto-Matching & Auto-Receipt on Confirm
//   5. Cross-Tenant Isolation, Security Allowlist & Idempotency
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

async function setupDI7Fixture() {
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

async function runDI7AcceptanceSuite() {
  console.log('\n===============================================================');
  console.log('RUNNING SUITE: DEVOS-DI-7 ACCEPTANCE TESTS');
  console.log('GOAL: Smart Intake Queue & Revision-Controlled Blueprint Vault');
  console.log('===============================================================\n');

  await startTestServer(3005, true);
  await setupDI7Fixture();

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

  const devA = await loginAs('dev-a@tenant-a.com');
  const adminB = await loginAs('admin-b@tenant-b.com');
  const authDevA = { Authorization: `Bearer ${devA.token}` };
  const authB = { Authorization: `Bearer ${adminB.token}` };

  // Seed an opportunity + open ALTA Survey obligation for matching
  const oppRes = await apiRequest('POST', '/api/opportunities', {
    headers: authDevA,
    body: { name: 'Bruce Street Smart Intake Deal', code: 'DEVOS-NV-2026-DI7', sourceType: 'Landowner Direct', stage: 'preliminary_underwriting' },
  });
  const opportunityId = oppRes.body?.opportunity?.id;

  const oblRes = await apiRequest('POST', `/api/opportunities/${opportunityId}/obligations`, {
    headers: authDevA,
    body: {
      partyType: 'Surveyor',
      partyName: 'Nevada Precision Surveying LLC',
      deliverable: 'ALTA/NSPS Land Title Survey',
      neededByStage: 'due_diligence',
      blocksStage: 'due_diligence',
    },
  });
  const altaObligationId = oblRes.body?.obligation?.id;

  const sampleB64 = Buffer.from('%PDF-1.4 Smart Intake Blueprint Sample').toString('base64');
  const sampleRev2B64 = Buffer.from('%PDF-1.4 Smart Intake Blueprint Sample Rev 2 Updated').toString('base64');

  // ── 1. STRUCTURAL ───────────────────────────────────────────
  try {
    const tbl = await query(`
      SELECT table_name FROM information_schema.tables
      WHERE table_schema = 'public' AND table_name = 'intake_queue_items'
    `);
    const cols = await query(`
      SELECT table_name, column_name FROM information_schema.columns
      WHERE table_schema = 'public'
        AND ((table_name = 'document_assets' AND column_name IN ('discipline', 'sheet_number', 'current_revision_label', 'linked_obligation_id'))
          OR (table_name = 'document_versions' AND column_name IN ('revision_label', 'is_superseded')))
    `);
    const ok = tbl.rows.length === 1 && cols.rows.length === 6;
    record('DEVOS-DI7-STRUCT-001', 'intake_queue_items table & revision metadata columns exist', ok,
      ok ? '' : `table=${tbl.rows.length}, cols=${cols.rows.length}/6`);
  } catch (e) {
    record('DEVOS-DI7-STRUCT-001', 'intake_queue_items table & revision metadata columns exist', false, e.message);
  }

  // ── 2. AUTO-CLASSIFICATION: ARCHITECTURAL SHEET A-101 ───────
  let a101QueueId = null;
  {
    const res = await apiRequest('POST', `/api/opportunities/${opportunityId}/intake/drop`, {
      headers: authDevA,
      body: {
        filename: 'A-101_Floor_Plan_Rev1.pdf',
        mimeType: 'application/pdf',
        contentBase64: sampleB64,
        sourceChannel: 'DROPZONE',
      },
    });
    const item = res.body?.item;
    a101QueueId = item?.id;
    const ok = res.status === 201
      && item?.status === 'PENDING_REVIEW'
      && item?.suggested_category === 'BLUEPRINT'
      && item?.suggested_discipline === 'ARCHITECTURAL'
      && item?.suggested_sheet_number === 'A-101'
      && item?.suggested_revision_label === 'Rev 1';
    record('DEVOS-DI7-INTAKE-001', 'Auto-classifies A-101_Floor_Plan_Rev1.pdf as ARCHITECTURAL BLUEPRINT sheet A-101 Rev 1', ok,
      ok ? '' : `status=${res.status}, item=${JSON.stringify(item)}`);
  }

  // ── 3. AUTO-CLASSIFICATION: CIVIL CAD FILE C-201 ────────────
  {
    const res = await apiRequest('POST', `/api/opportunities/${opportunityId}/intake/drop`, {
      headers: authDevA,
      body: {
        filename: 'C-201_Grading_Site_Plan.dwg',
        mimeType: 'application/acad',
        contentBase64: sampleB64,
      },
    });
    const item = res.body?.item;
    const ok = res.status === 201
      && item?.suggested_discipline === 'CIVIL'
      && item?.suggested_sheet_number === 'C-201'
      && ['SITE_PLAN', 'BLUEPRINT'].includes(item?.suggested_category);
    record('DEVOS-DI7-INTAKE-002', 'Auto-classifies C-201_Grading_Site_Plan.dwg as CIVIL sheet C-201', ok,
      ok ? '' : `status=${res.status}, item=${JSON.stringify(item)}`);
  }

  // ── 4. AUTO-CLASSIFICATION + OBLIGATION MATCH: ALTA SURVEY ──
  let altaQueueId = null;
  {
    const res = await apiRequest('POST', `/api/opportunities/${opportunityId}/intake/drop`, {
      headers: authDevA,
      body: {
        filename: 'ALTA_Survey_Bruce_St.pdf',
        mimeType: 'application/pdf',
        contentBase64: sampleB64,
      },
    });
    const item = res.body?.item;
    altaQueueId = item?.id;
    const ok = res.status === 201
      && item?.suggested_category === 'SURVEY'
      && item?.suggested_obligation_id === altaObligationId;
    record('DEVOS-DI7-INTAKE-003', 'Auto-classifies ALTA_Survey_Bruce_St.pdf as SURVEY & matches open ALTA obligation', ok,
      ok ? '' : `status=${res.status}, expectedObl=${altaObligationId}, got=${item?.suggested_obligation_id}, cat=${item?.suggested_category}`);
  }

  // ── 5. AUTO-CLASSIFICATION: PAY APP / LIEN WAIVER ───────────
  let rejectQueueId = null;
  {
    const res = await apiRequest('POST', `/api/opportunities/${opportunityId}/intake/drop`, {
      headers: authDevA,
      body: {
        filename: 'GC_PayApp_G702_Draw01.pdf',
        mimeType: 'application/pdf',
        contentBase64: sampleB64,
      },
    });
    const item = res.body?.item;
    rejectQueueId = item?.id;
    const ok = res.status === 201 && item?.suggested_category === 'PAY_APP';
    record('DEVOS-DI7-INTAKE-004', 'Auto-classifies GC_PayApp_G702_Draw01.pdf as PAY_APP', ok,
      ok ? '' : `status=${res.status}, cat=${item?.suggested_category}`);
  }

  // ── 6. SECURITY: BLOCK EXECUTABLES IN INTAKE DROP ───────────
  {
    const res = await apiRequest('POST', `/api/opportunities/${opportunityId}/intake/drop`, {
      headers: authDevA,
      body: {
        filename: 'payload.exe',
        mimeType: 'application/x-msdownload',
        contentBase64: sampleB64,
      },
    });
    const ok = res.status === 400;
    record('DEVOS-DI7-INTAKE-005', 'Rejects disallowed executable file (.exe) in smart intake drop (400)', ok,
      ok ? '' : `status=${res.status}`);
  }

  // ── 7. CONFIRM A-101 REV 1 -> CREATES REVISION-CONTROLLED ASSET ─
  let a101AssetId = null;
  {
    const res = await apiRequest('POST', `/api/intake/${a101QueueId}/confirm`, {
      headers: authDevA,
      body: { revisionNotes: 'Initial schematic issue' },
    });
    a101AssetId = res.body?.asset?.id;
    const ok = res.status === 200
      && Boolean(a101AssetId)
      && res.body?.asset?.discipline === 'ARCHITECTURAL'
      && res.body?.asset?.sheet_number === 'A-101'
      && res.body?.asset?.current_revision_label === 'Rev 1'
      && res.body?.item?.status === 'CONFIRMED';
    record('DEVOS-DI7-CONFIRM-001', '1-click confirm creates ARCHITECTURAL sheet A-101 (Rev 1) in vault', ok,
      ok ? '' : `status=${res.status}, body=${JSON.stringify(res.body)}`);
  }

  // ── 8. AUTOMATIC REVISION DETECTION FOR A-101 REV 2 ─────────
  let a101Rev2QueueId = null;
  {
    const res = await apiRequest('POST', `/api/opportunities/${opportunityId}/intake/drop`, {
      headers: authDevA,
      body: {
        filename: 'A-101_Floor_Plan_Rev2.pdf',
        mimeType: 'application/pdf',
        contentBase64: sampleRev2B64,
      },
    });
    const item = res.body?.item;
    a101Rev2QueueId = item?.id;
    const ok = res.status === 201
      && item?.suggested_target_asset_id === a101AssetId
      && item?.suggested_revision_label === 'Rev 2';
    record('DEVOS-DI7-REV-001', 'Auto-detects existing A-101 asset and suggests appending as Rev 2', ok,
      ok ? '' : `status=${res.status}, target=${item?.suggested_target_asset_id}, expected=${a101AssetId}, rev=${item?.suggested_revision_label}`);
  }

  // ── 9. CONFIRM REV 2 -> NON-DESTRUCTIVE SUPERSESSION OF REV 1 ─
  {
    const confirmRes = await apiRequest('POST', `/api/intake/${a101Rev2QueueId}/confirm`, {
      headers: authDevA,
      body: { revisionNotes: 'Updated corridor width per fire marshal' },
    });
    const assetRes = await apiRequest('GET', `/api/documents-vault/${a101AssetId}`, { headers: authDevA });
    const versions = assetRes.body?.versions || [];
    const v2 = versions.find(v => v.version_number === 2);
    const v1 = versions.find(v => v.version_number === 1);
    const ok = confirmRes.status === 200
      && assetRes.body?.asset?.current_revision_label === 'Rev 2'
      && versions.length === 2
      && v2?.is_superseded === false
      && v2?.revision_label === 'Rev 2'
      && v1?.is_superseded === true;
    record('DEVOS-DI7-REV-002', 'Confirming Rev 2 supersedes Rev 1 non-destructively (v1 archived, v2 active)', ok,
      ok ? '' : `confirm=${confirmRes.status}, curRev=${assetRes.body?.asset?.current_revision_label}, v1Sup=${v1?.is_superseded}, v2Sup=${v2?.is_superseded}`);
  }

  // ── 10. CONFIRM ALTA SURVEY -> AUTO-RECEIVES MATCHED OBLIGATION ─
  {
    const res = await apiRequest('POST', `/api/intake/${altaQueueId}/confirm`, {
      headers: authDevA,
      body: { markObligationReceived: true },
    });
    const oblCheck = await query(`SELECT status FROM deal_obligations WHERE id = $1`, [altaObligationId]);
    const ok = res.status === 200
      && res.body?.asset?.linked_obligation_id === altaObligationId
      && oblCheck.rows[0]?.status === 'RECEIVED';
    record('DEVOS-DI7-OBL-001', 'Confirming ALTA Survey links asset and transitions matched obligation to RECEIVED', ok,
      ok ? '' : `status=${res.status}, linked=${res.body?.asset?.linked_obligation_id}, oblStatus=${oblCheck.rows[0]?.status}`);
  }

  // ── 11. REJECT INTAKE ITEM ──────────────────────────────────
  {
    const res = await apiRequest('POST', `/api/intake/${rejectQueueId}/reject`, {
      headers: authDevA,
      body: { reason: 'Wrong project pay application' },
    });
    const ok = res.status === 200 && res.body?.item?.status === 'REJECTED';
    record('DEVOS-DI7-REJECT-001', 'Rejecting a misrouted intake item archives it as REJECTED with audit trail', ok,
      ok ? '' : `status=${res.status}, itemStatus=${res.body?.item?.status}`);
  }

  // ── 12. LIST QUEUE & VAULT METADATA ─────────────────────────
  {
    const qRes = await apiRequest('GET', `/api/opportunities/${opportunityId}/intake`, { headers: authDevA });
    const dRes = await apiRequest('GET', `/api/opportunities/${opportunityId}/documents`, { headers: authDevA });
    const a101Doc = (dRes.body?.documents || []).find(d => d.id === a101AssetId);
    const ok = qRes.status === 200
      && Array.isArray(qRes.body?.items)
      && qRes.body.items.length >= 4
      && dRes.status === 200
      && a101Doc?.sheet_number === 'A-101'
      && a101Doc?.current_revision_label === 'Rev 2'
      && a101Doc?.version_count === 2;
    record('DEVOS-DI7-LIST-001', 'Queue & vault endpoints return revision metadata and version counts', ok,
      ok ? '' : `qStatus=${qRes.status}, qLen=${qRes.body?.items?.length}, a101=${JSON.stringify(a101Doc)}`);
  }

  // ── 13. CROSS-TENANT ISOLATION ──────────────────────────────
  {
    const listB = await apiRequest('GET', `/api/opportunities/${opportunityId}/intake`, { headers: authB });
    const confirmB = await apiRequest('POST', `/api/intake/${a101QueueId}/confirm`, { headers: authB, body: {} });
    const ok = listB.status === 404 && confirmB.status === 404;
    record('DEVOS-DI7-SEC-001', 'Cross-tenant isolation blocks Org B from Org A intake queue (404)', ok,
      ok ? '' : `listB=${listB.status}, confirmB=${confirmB.status}`);
  }

  // ── 14. IDEMPOTENCY: RE-CONFIRMING CONFIRMED ITEM -> 409 ────
  {
    const res = await apiRequest('POST', `/api/intake/${a101QueueId}/confirm`, { headers: authDevA, body: {} });
    const ok = res.status === 409;
    record('DEVOS-DI7-SEC-002', 'Re-confirming an already-confirmed intake item returns 409 Conflict', ok,
      ok ? '' : `status=${res.status}`);
  }

  const passedCount = results.filter(r => r.passed).length;
  const redCount = results.filter(r => !r.passed).length;
  console.log(`\nDEVOS-DI-7 SUMMARY: ${passedCount}/${results.length} PASSED (${redCount} RED)\n`);
  return { results, passedCount, redCount, total: results.length };
}

module.exports = { runDI7AcceptanceSuite };
