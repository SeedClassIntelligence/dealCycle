// ══════════════════════════════════════════════════════════════
// DEVOS-DG-1 / DI-6 ACCEPTANCE TEST SUITE (PRE-IMPLEMENTATION RED GATE)
// Authoritative Decision Governance, Blueprint/Document Ingestion & Promotion:
//   1. Configurable Delegated Authority Limits (Enforced Server-Side)
//   2. Versioned Document & Blueprint/Schematic Ingestion (Auto-Aligned to Tenant & Deal)
//   3. Formal Decision Records & Material Change Control (Reapproval Lock)
//   4. Opportunity -> Project Promotion (Single Promotion + Blueprint Carryover)
// MUST FAIL (RED) prior to DEVOS-DG-1 / DI-6 implementation.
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

async function setupDG1Fixture() {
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

const SAMPLE_UW_INPUTS = {
  n1: 110,
  n2: 94,
  hardPSF: 190,
  devFeePct: 0.15,
  price: 0.82,
  creditRate: 0.04,
  rate: 0.06,
  amort: 35,
  dscr: 1.15,
  tiers: [{ amiPct: 60, share: 1.0, isMarket: false }],
};

async function runDG1DI6AcceptanceSuite() {
  console.log('\n===============================================================');
  console.log('RUNNING SUITE: DEVOS-DG-1 / DI-6 ACCEPTANCE TESTS');
  console.log('GOAL: Decisions, Authority Caps, Material Change, Blueprints & Promotion');
  console.log('===============================================================\n');

  await startTestServer(3005, true);
  await setupDG1Fixture();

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

  // Seed an opportunity + underwriting draft for testing
  const oppRes = await apiRequest('POST', '/api/opportunities', {
    headers: authDevA,
    body: { name: 'Bruce Street Flagship Deal', code: 'DEVOS-NV-2026-DG1', sourceType: 'Landowner Direct', stage: 'investment_committee' },
  });
  const opportunityId = oppRes.body?.opportunity?.id;

  const oppUnapprovedRes = await apiRequest('POST', '/api/opportunities', {
    headers: authDevA,
    body: { name: 'Unapproved Raw Lead', sourceType: 'Broker Referral', stage: 'intake' },
  });
  const unapprovedOppId = oppUnapprovedRes.body?.opportunity?.id;

  const uw1Res = await apiRequest('POST', `/api/opportunities/${opportunityId}/underwriting`, {
    headers: authDevA,
    body: { label: 'IC Baseline v1', inputs: SAMPLE_UW_INPUTS },
  });
  const uw1Id = uw1Res.body?.model?.id;

  // ─────────────────────────────────────────────────────────────
  // LAYER A — STRUCTURAL TESTS
  // ─────────────────────────────────────────────────────────────

  // DEVOS-DG1-STRUCT-001
  try {
    const required = ['authority_rules', 'decisions', 'document_assets', 'document_versions'];
    const res = await query(`
      SELECT table_name FROM information_schema.tables
      WHERE table_schema = 'public' AND table_name = ANY($1::text[])
    `, [required]);
    const found = res.rows.map(r => r.table_name);
    const ok = found.length === required.length;
    record('DEVOS-DG1-STRUCT-001', 'All 4 DG-1/DI-6 tables exist (authority_rules, decisions, document_assets, document_versions)', ok, ok ? '' : `Found ${found.length}/4: [${found.join(', ')}]`);
  } catch (err) {
    record('DEVOS-DG1-STRUCT-001', 'DG-1/DI-6 tables exist', false, err.message);
  }

  // DEVOS-DG1-STRUCT-002
  try {
    const cols = ['decision_type', 'authorization_scope', 'authorized_capital_limit', 'underwriting_model_id', 'reapproval_required', 'superseded_by_decision_id'];
    const res = await query(`
      SELECT column_name FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'decisions' AND column_name = ANY($1::text[])
    `, [cols]);
    const ok = res.rows.length === cols.length;
    record('DEVOS-DG1-STRUCT-002', 'decisions table stores scope, capital limit, underwriting ref, reapproval_required, and supersession', ok, ok ? '' : `Found ${res.rows.length}/${cols.length} columns`);
  } catch (err) {
    record('DEVOS-DG1-STRUCT-002', 'decisions columns', false, err.message);
  }

  // DEVOS-DG1-STRUCT-003
  try {
    const res = await query(`
      SELECT table_name, column_name FROM information_schema.columns
      WHERE table_schema = 'public' AND (
        (table_name = 'document_assets' AND column_name IN ('organization_id', 'opportunity_id', 'project_id', 'category'))
        OR (table_name = 'document_versions' AND column_name IN ('filename', 'mime_type', 'size_bytes', 'storage_key', 'checksum_sha256', 'version_number'))
      )
    `);
    const ok = res.rows.length === 10;
    record('DEVOS-DG1-STRUCT-003', 'document_assets and document_versions support tenant/deal/project alignment and SHA-256 file storage', ok, ok ? '' : `Found ${res.rows.length}/10 columns`);
  } catch (err) {
    record('DEVOS-DG1-STRUCT-003', 'document vault columns', false, err.message);
  }

  // ─────────────────────────────────────────────────────────────
  // LAYER B — BEHAVIORAL TESTS
  // ─────────────────────────────────────────────────────────────

  // DEVOS-DG1-AUTH-001: Configure tenant-specific Delegated Authority limits
  try {
    const r1 = await apiRequest('POST', '/api/decisions/authority-rules', {
      headers: authA,
      body: { roleId: 'developer', maxCapitalAmount: 100000, allowedScopes: ['Continue Screening', 'Order Diligence', 'Spend Predevelopment Capital'] },
    });
    const r2 = await apiRequest('POST', '/api/decisions/authority-rules', {
      headers: authA,
      body: { roleId: 'org-admin', maxCapitalAmount: 1500000, allowedScopes: ['Continue Screening', 'Order Diligence', 'Execute Site Control', 'Spend Predevelopment Capital', 'Create Project', 'Close Transaction'] },
    });
    const ok = r1.status === 201 && r2.status === 201;
    record('DEVOS-DG1-AUTH-001', 'Configure tenant-specific Delegated Authority rules per role without hard-coded limits', ok, ok ? '' : `r1=${r1.status}, r2=${r2.status}`);
  } catch (err) {
    record('DEVOS-DG1-AUTH-001', 'Configure authority rules', false, err.message);
  }

  // DEVOS-DG1-DOC-001: Upload blueprint / schematic file aligned automatically to tenant & opportunity
  let docAssetId = null;
  let docVersion1Id = null;
  try {
    const samplePdfBase64 = Buffer.from('%PDF-1.4 Bruce Street Architectural Site Plan Rev 1').toString('base64');
    const upRes = await apiRequest('POST', `/api/opportunities/${opportunityId}/documents`, {
      headers: authDevA,
      body: {
        category: 'BLUEPRINT',
        title: 'Bruce Street Site Plan & Elevations',
        filename: 'bruce-street-site-plan-v1.pdf',
        mimeType: 'application/pdf',
        contentBase64: samplePdfBase64,
      },
    });
    docAssetId = upRes.body?.asset?.id;
    docVersion1Id = upRes.body?.version?.id;
    const ok = upRes.status === 201 && Boolean(docAssetId) && Boolean(docVersion1Id) &&
      upRes.body?.asset?.organization_id === 'org1' &&
      upRes.body?.version?.version_number === 1 &&
      Boolean(upRes.body?.version?.checksum_sha256);
    record('DEVOS-DG1-DOC-001', 'Upload blueprint/schematic auto-aligns to tenant account & opportunity with SHA-256 checksum', ok, ok ? '' : `status=${upRes.status}, org=${upRes.body?.asset?.organization_id}`);
  } catch (err) {
    record('DEVOS-DG1-DOC-001', 'Upload blueprint file', false, err.message);
  }

  // DEVOS-DG1-DOC-002: Upload v2 revision of same blueprint without overwriting v1
  try {
    const rev2Base64 = Buffer.from('%PDF-1.4 Bruce Street Architectural Site Plan Rev 2 — Added Podium').toString('base64');
    const v2Res = await apiRequest('POST', `/api/documents-vault/${docAssetId || 'missing'}/versions`, {
      headers: authDevA,
      body: {
        filename: 'bruce-street-site-plan-v2.pdf',
        mimeType: 'application/pdf',
        contentBase64: rev2Base64,
      },
    });
    const getRes = await apiRequest('GET', `/api/documents-vault/${docAssetId || 'missing'}`, { headers: authA });
    const versions = getRes.body?.versions || [];
    const ok = v2Res.status === 201 && v2Res.body?.version?.version_number === 2 && versions.length === 2;
    record('DEVOS-DG1-DOC-002', 'Uploading revised blueprint creates v2 while preserving v1 intact', ok, ok ? '' : `v2=${v2Res.status}, count=${versions.length}`);
  } catch (err) {
    record('DEVOS-DG1-DOC-002', 'Blueprint versioning', false, err.message);
  }

  // DEVOS-DG1-DEC-001: Issue formal IC approval decision referencing exact underwriting & blueprint version
  let decision1Id = null;
  try {
    const decRes = await apiRequest('POST', `/api/opportunities/${opportunityId}/decisions`, {
      headers: authA,
      body: {
        decisionType: 'INVESTMENT_COMMITTEE_APPROVED',
        authorizationScope: 'Create Project',
        authorizedCapitalLimit: 500000,
        underwritingModelId: uw1Id,
        referencedDocumentVersionIds: docVersion1Id ? [docVersion1Id] : [],
        conditions: ['Lock GMP within 2% of baseline'],
        comments: 'Approved for promotion to active project.',
      },
    });
    decision1Id = decRes.body?.decision?.id;
    const ok = decRes.status === 201 && Boolean(decision1Id) && decRes.body?.decision?.reapproval_required === false;
    record('DEVOS-DG1-DEC-001', 'Formal IC approval records scope, capital limit, underwriting version, and blueprint version ref', ok, ok ? '' : `status=${decRes.status}`);
  } catch (err) {
    record('DEVOS-DG1-DEC-001', 'Issue formal decision', false, err.message);
  }

  // DEVOS-DG1-MCC-001: Material change (>5% TDC increase) flags prior approval reapproval_required = true
  let uw2Id = null;
  try {
    // Hard cost jumps from 190 -> 230 (>15% TDC increase!)
    const uw2Res = await apiRequest('POST', `/api/opportunities/${opportunityId}/underwriting`, {
      headers: authDevA,
      body: { label: 'Material Cost Spike v2', inputs: { ...SAMPLE_UW_INPUTS, hardPSF: 230 } },
    });
    uw2Id = uw2Res.body?.model?.id;
    const decCheck = await apiRequest('GET', `/api/opportunities/${opportunityId}/decisions`, { headers: authA });
    const d1 = (decCheck.body?.decisions || []).find(d => d.id === decision1Id);
    const ok = uw2Res.status === 201 && d1 && d1.reapproval_required === true;
    record('DEVOS-DG1-MCC-001', 'Material cost change (>5% TDC) flags prior approval reapproval_required=true without erasing it', ok, ok ? '' : `uw2=${uw2Res.status}, reapproval=${d1?.reapproval_required}`);
  } catch (err) {
    record('DEVOS-DG1-MCC-001', 'Material change detection', false, err.message);
  }

  // DEVOS-DG1-MCC-002: Promotion blocked (409) while reapproval_required = true
  try {
    const promoBlocked = await apiRequest('POST', `/api/opportunities/${opportunityId}/promote`, {
      headers: authA,
      body: { reason: 'Attempting promotion with stale approval' },
    });
    const ok = promoBlocked.status === 409;
    record('DEVOS-DG1-MCC-002', 'Promotion is blocked (409 Conflict) while reapproval_required is true', ok, ok ? '' : `Expected 409, got ${promoBlocked.status}`);
  } catch (err) {
    record('DEVOS-DG1-MCC-002', 'Promotion blocked on material change', false, err.message);
  }

  // DEVOS-DG1-MCC-003: Superseding decision clears reapproval and links superseded_by_decision_id
  let decision2Id = null;
  try {
    const dec2Res = await apiRequest('POST', `/api/opportunities/${opportunityId}/decisions`, {
      headers: authA,
      body: {
        decisionType: 'INVESTMENT_COMMITTEE_APPROVED',
        authorizationScope: 'Create Project',
        authorizedCapitalLimit: 600000,
        underwritingModelId: uw2Id,
        referencedDocumentVersionIds: docVersion1Id ? [docVersion1Id] : [],
        comments: 'Re-approved after revised cost review.',
      },
    });
    decision2Id = dec2Res.body?.decision?.id;
    const decList = await apiRequest('GET', `/api/opportunities/${opportunityId}/decisions`, { headers: authA });
    const oldDec = (decList.body?.decisions || []).find(d => d.id === decision1Id);
    const ok = dec2Res.status === 201 && oldDec && oldDec.superseded_by_decision_id === decision2Id;
    record('DEVOS-DG1-MCC-003', 'Superseding approval preserves old decision with superseded_by_decision_id link', ok, ok ? '' : `dec2=${dec2Res.status}, supersededBy=${oldDec?.superseded_by_decision_id}`);
  } catch (err) {
    record('DEVOS-DG1-MCC-003', 'Superseding decision', false, err.message);
  }

  // DEVOS-DI6-PROMO-001: Promote approved opportunity -> creates Project, capital stack, & carries blueprints over
  let promotedProjectId = null;
  try {
    const promoRes = await apiRequest('POST', `/api/opportunities/${opportunityId}/promote`, {
      headers: authA,
      body: { reason: 'IC re-approved; promote to active execution' },
    });
    promotedProjectId = promoRes.body?.project?.id;
    const projDocs = await apiRequest('GET', `/api/documents?projectId=${encodeURIComponent(promotedProjectId || '')}`, { headers: authA });
    const carriedBlueprint = Array.isArray(projDocs.body) && projDocs.body.some(d => (d.name || '').includes('Bruce Street'));
    const ok = promoRes.status === 201 && Boolean(promotedProjectId) && carriedBlueprint;
    record('DEVOS-DI6-PROMO-001', 'Promotion creates Project, links provenance, and carries uploaded blueprints into Project Documents', ok, ok ? '' : `promo=${promoRes.status}, projId=${promotedProjectId}, carriedBlueprint=${carriedBlueprint}`);
  } catch (err) {
    record('DEVOS-DI6-PROMO-001', 'Opportunity to Project promotion', false, err.message);
  }

  // DEVOS-DI6-PROMO-002: Source Opportunity remains historical with promoted_project_id & audit event exists
  try {
    const oppCheck = await apiRequest('GET', `/api/opportunities/${opportunityId}`, { headers: authA });
    const audCheck = await apiRequest('GET', `/api/audit?eventType=PROJECT_CREATED_FROM_OPPORTUNITY`, { headers: authA });
    const hasEvent = (audCheck.body?.events || []).some(e => e.entity_id === opportunityId);
    const ok = oppCheck.status === 200 && oppCheck.body?.opportunity?.promoted_project_id === promotedProjectId && hasEvent;
    record('DEVOS-DI6-PROMO-002', 'Promoted Opportunity retains historical record, promoted_project_id, and audit event', ok, ok ? '' : `oppProj=${oppCheck.body?.opportunity?.promoted_project_id}, hasEvent=${hasEvent}`);
  } catch (err) {
    record('DEVOS-DI6-PROMO-002', 'Promotion provenance', false, err.message);
  }

  // DEVOS-DI6-PROMO-003: Second promotion attempt on same opportunity is rejected (409)
  try {
    const dupPromo = await apiRequest('POST', `/api/opportunities/${opportunityId}/promote`, {
      headers: authA,
      body: { reason: 'Duplicate promotion attempt' },
    });
    const ok = dupPromo.status === 409;
    record('DEVOS-DI6-PROMO-003', 'Duplicate promotion of an already-promoted Opportunity is rejected (409 Conflict)', ok, ok ? '' : `Expected 409, got ${dupPromo.status}`);
  } catch (err) {
    record('DEVOS-DI6-PROMO-003', 'Single promotion enforcement', false, err.message);
  }

  // ─────────────────────────────────────────────────────────────
  // LAYER C — ADVERSARIAL TESTS
  // ─────────────────────────────────────────────────────────────

  // DEVOS-DG1-ADV-001: Developer exceeding configured $100k spending cap is rejected (403)
  try {
    const overRes = await apiRequest('POST', `/api/opportunities/${unapprovedOppId}/decisions`, {
      headers: authDevA,
      body: {
        decisionType: 'GO',
        authorizationScope: 'Spend Predevelopment Capital',
        authorizedCapitalLimit: 500000, // Exceeds developer's $100k rule!
      },
    });
    const ok = overRes.status === 403;
    record('DEVOS-DG1-ADV-001', 'Developer attempting to authorize $500k (> configured $100k cap) is rejected with 403 Forbidden', ok, ok ? '' : `Expected 403, got ${overRes.status}`);
  } catch (err) {
    record('DEVOS-DG1-ADV-001', 'Enforced delegated spending cap', false, err.message);
  }

  // DEVOS-DG1-ADV-002: Promoting an unapproved opportunity is rejected (409)
  try {
    const res = await apiRequest('POST', `/api/opportunities/${unapprovedOppId}/promote`, {
      headers: authA,
      body: { reason: 'Bypassing IC approval' },
    });
    const ok = res.status === 409;
    record('DEVOS-DG1-ADV-002', 'Promoting an Opportunity without formal approval is rejected (409 Conflict)', ok, ok ? '' : `Expected 409, got ${res.status}`);
  } catch (err) {
    record('DEVOS-DG1-ADV-002', 'Unapproved promotion blocked', false, err.message);
  }

  // DEVOS-DG1-ADV-003: Disallowed executable file upload is rejected (400)
  try {
    const res = await apiRequest('POST', `/api/opportunities/${opportunityId}/documents`, {
      headers: authDevA,
      body: {
        category: 'BLUEPRINT',
        title: 'Malicious Payload',
        filename: 'trojan.exe',
        mimeType: 'application/x-msdownload',
        contentBase64: Buffer.from('MZfakeexe').toString('base64'),
      },
    });
    const ok = res.status === 400;
    record('DEVOS-DG1-ADV-003', 'Uploading disallowed executable MIME/extension (.exe) is rejected with 400 Bad Request', ok, ok ? '' : `Expected 400, got ${res.status}`);
  } catch (err) {
    record('DEVOS-DG1-ADV-003', 'Unsafe upload rejected', false, err.message);
  }

  // DEVOS-DG1-ADV-004: Cross-tenant isolation on decisions and uploaded blueprints
  try {
    const tblRes = await query(`SELECT to_regclass('public.decisions') AS t`);
    const exists = Boolean(tblRes.rows[0] && tblRes.rows[0].t);
    if (!exists) {
      record('DEVOS-DG1-ADV-004', 'Tenant B cannot access Tenant A decisions or uploaded blueprints', false, 'DG-1 tables do not exist yet');
    } else {
      const bDec = await apiRequest('GET', `/api/opportunities/${opportunityId}/decisions`, { headers: authB });
      const bDoc = await apiRequest('GET', `/api/documents-vault/${docAssetId}`, { headers: authB });
      const ok = bDec.status === 404 && bDoc.status === 404;
      record('DEVOS-DG1-ADV-004', 'Tenant B cannot access Tenant A decisions or uploaded blueprints', ok, ok ? '' : `bDec=${bDec.status}, bDoc=${bDoc.status}`);
    }
  } catch (err) {
    record('DEVOS-DG1-ADV-004', 'Cross-tenant isolation DG-1/DI-6', false, err.message);
  }

  // DEVOS-DG1-ADV-005: Decisions are immutable (DELETE rejected with 405)
  try {
    const tblRes = await query(`SELECT to_regclass('public.decisions') AS t`);
    const exists = Boolean(tblRes.rows[0] && tblRes.rows[0].t);
    const delRes = await apiRequest('DELETE', `/api/decisions/${decision1Id || 'missing'}`, { headers: authA });
    const ok = exists && delRes.status === 405;
    record('DEVOS-DG1-ADV-005', 'Decision records are immutable (DELETE rejected with 405 Method Not Allowed)', ok, exists ? `Expected 405, got ${delRes.status}` : 'decisions table does not exist yet');
  } catch (err) {
    record('DEVOS-DG1-ADV-005', 'Decision immutability', false, err.message);
  }

  const passedCount = results.filter(r => r.passed).length;
  const redCount = results.filter(r => !r.passed).length;

  console.log('\n---------------------------------------------------------------');
  console.log(`DEVOS-DG-1 / DI-6 ACCEPTANCE SUMMARY: ${passedCount} PASSED, ${redCount} RED (Total: ${results.length})`);
  console.log(`STATUS: ${redCount === 0 ? 'GREEN — DECISIONS, BLUEPRINT VAULT & PROMOTION VERIFIED' : 'RED — PRE-IMPLEMENTATION TEST GATE'}`);
  console.log('---------------------------------------------------------------\n');

  return { passedCount, redCount, total: results.length, results };
}

module.exports = { runDG1DI6AcceptanceSuite };
