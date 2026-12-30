// ══════════════════════════════════════════════════════════════
// DEVOS-DI-1 ACCEPTANCE TEST SUITE (PRE-IMPLEMENTATION RED GATE)
// Authoritative Development Intelligence & Onboarding Harness:
//   1. Relationships & Contacts (External Orgs + Contacts)
//   2. Property & Multi-Parcel Intelligence (3-Tier Yield + Completeness)
//   3. Opportunity Aggregate & Governed 12-Stage Lifecycle
//   4. Deal-Scoped Party Onboarding & Multi-Party Portal Agreements
// MUST FAIL (RED) prior to DEVOS-DI-1 implementation.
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

async function setupDI1Fixture() {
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

async function runDI1AcceptanceSuite() {
  console.log('\n===============================================================');
  console.log('RUNNING SUITE: DEVOS-DI-1 ACCEPTANCE TESTS (Intelligence & Onboarding)');
  console.log('GOAL: Verify Relationships, Properties, Opportunities & Agreements');
  console.log('===============================================================\n');

  await startTestServer(3005, true);
  await setupDI1Fixture();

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

  // DEVOS-DI1-STRUCT-001: Required DI-1 tables exist
  try {
    const requiredTables = [
      'external_organizations',
      'contacts',
      'properties',
      'parcels',
      'opportunities',
      'opportunity_parties',
      'agreement_templates',
      'deal_agreements',
      'agreement_signatures',
    ];
    const res = await query(`
      SELECT table_name FROM information_schema.tables
      WHERE table_schema = 'public' AND table_name = ANY($1::text[])
    `, [requiredTables]);
    const found = res.rows.map(r => r.table_name);
    const ok = found.length === requiredTables.length;
    record(
      'DEVOS-DI1-STRUCT-001',
      'All 9 DI-1 tables exist (relationships, properties/parcels, opportunities, onboarding agreements)',
      ok,
      ok ? '' : `Found ${found.length}/${requiredTables.length} tables: [${found.join(', ')}]`
    );
  } catch (err) {
    record('DEVOS-DI1-STRUCT-001', 'DI-1 tables exist', false, err.message);
  }

  // DEVOS-DI1-STRUCT-002: properties separates theoretical, planning, and underwritten yields + completeness
  try {
    const res = await query(`
      SELECT column_name FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'properties'
        AND column_name IN ('theoretical_yield', 'planning_yield', 'underwritten_yield', 'completeness_pct')
    `);
    const ok = res.rows.length === 4;
    record(
      'DEVOS-DI1-STRUCT-002',
      'properties separates theoretical_yield, planning_yield, underwritten_yield, and completeness_pct',
      ok,
      ok ? '' : `Found ${res.rows.length}/4 required yield/completeness columns`
    );
  } catch (err) {
    record('DEVOS-DI1-STRUCT-002', 'properties yield columns', false, err.message);
  }

  // DEVOS-DI1-STRUCT-003: opportunities is separate from projects with governed stage check constraint
  try {
    const res = await query(`
      SELECT constraint_name FROM information_schema.table_constraints
      WHERE table_schema = 'public' AND table_name = 'opportunities' AND constraint_type = 'CHECK'
    `);
    const ok = res.rows.length > 0;
    record(
      'DEVOS-DI1-STRUCT-003',
      'opportunities table enforces governed stage CHECK constraint separate from projects',
      ok,
      ok ? '' : 'No CHECK constraint found on opportunities table'
    );
  } catch (err) {
    record('DEVOS-DI1-STRUCT-003', 'opportunities stage constraint', false, err.message);
  }

  // DEVOS-DI1-STRUCT-004: deal_agreements and agreement_signatures carry checksum & signature audit fields
  try {
    const res = await query(`
      SELECT table_name, column_name FROM information_schema.columns
      WHERE table_schema = 'public'
        AND (
          (table_name = 'deal_agreements' AND column_name IN ('checksum', 'status', 'rendered_body'))
          OR (table_name = 'agreement_signatures' AND column_name IN ('signed_at', 'signer_ip', 'signature_hash'))
        )
    `);
    const ok = res.rows.length === 6;
    record(
      'DEVOS-DI1-STRUCT-004',
      'deal_agreements and agreement_signatures store rendered_body, checksum, signed_at, signer_ip, signature_hash',
      ok,
      ok ? '' : `Found ${res.rows.length}/6 required agreement/signature audit columns`
    );
  } catch (err) {
    record('DEVOS-DI1-STRUCT-004', 'agreement audit columns', false, err.message);
  }

  // ─────────────────────────────────────────────────────────────
  // LAYER B — BEHAVIORAL TESTS
  // ─────────────────────────────────────────────────────────────

  // DEVOS-DI1-REL-001: Create external organization and separate contact
  let extOrgId = null;
  let contactId = null;
  try {
    const orgRes = await apiRequest('POST', '/api/relationships/organizations', {
      headers: authA,
      body: {
        name: 'A Solution Group CDC',
        entityType: 'Nonprofit Partner',
        city: 'Las Vegas',
        state: 'NV',
        relationshipStatus: 'Active',
      },
    });
    const org = orgRes.body && (orgRes.body.organization || orgRes.body);
    extOrgId = org && org.id;

    const conRes = await apiRequest('POST', '/api/relationships/contacts', {
      headers: authA,
      body: {
        externalOrganizationId: extOrgId,
        name: 'Elena Morales',
        title: 'Executive Director',
        email: 'elena@asolutiongroup.org',
        phone: '(702) 555-0192',
      },
    });
    const con = conRes.body && (conRes.body.contact || conRes.body);
    contactId = con && con.id;

    const ok = orgRes.status === 201 && Boolean(extOrgId) && conRes.status === 201 && Boolean(contactId);
    record(
      'DEVOS-DI1-REL-001',
      'Create first-class External Organization and separate Contact record',
      ok,
      ok ? '' : `org=${orgRes.status}, contact=${conRes.status}`
    );
  } catch (err) {
    record('DEVOS-DI1-REL-001', 'Create relationship entities', false, err.message);
  }

  // DEVOS-DI1-PROP-001: Create Property with multiple Parcels and 3-tier yield + completeness
  let propertyId = null;
  try {
    const propRes = await apiRequest('POST', '/api/properties', {
      headers: authA,
      body: {
        name: '800 N Bruce Street Site',
        address: '800 N Bruce St',
        city: 'Las Vegas',
        state: 'NV',
        jurisdiction: 'City of Las Vegas',
        zoning: 'R-4 High Density',
        acquisitionStructure: 'Ground Lease',
        theoreticalYield: 240,
        planningYield: 204,
        underwrittenYield: 204,
      },
    });
    const prop = propRes.body && (propRes.body.property || propRes.body);
    propertyId = prop && prop.id;

    const p1 = await apiRequest('POST', `/api/properties/${propertyId || 'missing'}/parcels`, {
      headers: authA,
      body: { apn: '139-26-701-001', acreage: 2.8, existingUse: 'Vacant lot' },
    });
    const p2 = await apiRequest('POST', `/api/properties/${propertyId || 'missing'}/parcels`, {
      headers: authA,
      body: { apn: '139-26-701-002', acreage: 1.4, existingUse: 'Surface parking' },
    });
    const getRes = await apiRequest('GET', `/api/properties/${propertyId || 'missing'}`, { headers: authA });
    const fullProp = getRes.body && (getRes.body.property || getRes.body);
    const parcels = fullProp && fullProp.parcels;
    const ok = propRes.status === 201 && p1.status === 201 && p2.status === 201 && Array.isArray(parcels) && parcels.length === 2 && Number(fullProp.completeness_pct ?? fullProp.completenessPct) > 0;
    record(
      'DEVOS-DI1-PROP-001',
      'Property supports multiple Parcels, 3-tier yields, and computed completeness_pct',
      ok,
      ok ? '' : `prop=${propRes.status}, p1=${p1.status}, p2=${p2.status}, get=${getRes.status}`
    );
  } catch (err) {
    record('DEVOS-DI1-PROP-001', 'Multi-parcel property', false, err.message);
  }

  // DEVOS-DI1-OPP-001: Create Opportunity linked to relationship & property (does NOT create Project)
  let opportunityId = null;
  try {
    const beforeProj = await apiRequest('GET', '/api/projects', { headers: authA });
    const beforeCount = Array.isArray(beforeProj.body) ? beforeProj.body.length : 0;

    const oppRes = await apiRequest('POST', '/api/opportunities', {
      headers: authDevA,
      body: {
        name: 'Bruce Street Affordable Village',
        code: 'DEVOS-NV-2026-01',
        sourceType: 'Nonprofit Partner',
        externalOrganizationId: extOrgId,
        primaryContactId: contactId,
        propertyId,
        housingConcept: 'Family Affordable (LIHTC)',
        stage: 'intake',
      },
    });
    const opp = oppRes.body && (oppRes.body.opportunity || oppRes.body);
    opportunityId = opp && opp.id;

    const afterProj = await apiRequest('GET', '/api/projects', { headers: authA });
    const afterCount = Array.isArray(afterProj.body) ? afterProj.body.length : 0;

    const ok = oppRes.status === 201 && Boolean(opportunityId) && opp.stage === 'intake' && afterCount === beforeCount;
    record(
      'DEVOS-DI1-OPP-001',
      'Opportunity is created in intake stage without automatically creating a Project',
      ok,
      ok ? '' : `opp=${oppRes.status}, projCount ${beforeCount}->${afterCount}`
    );
  } catch (err) {
    record('DEVOS-DI1-OPP-001', 'Create Opportunity', false, err.message);
  }

  // DEVOS-DI1-OPP-002: Governed stage transition advances opportunity and logs transition + audit
  try {
    const patchRes = await apiRequest('PATCH', `/api/opportunities/${opportunityId || 'missing'}/stage`, {
      headers: authDevA,
      body: { stage: 'initial_screen', reason: 'APN and sponsor verified' },
    });
    const histRes = await apiRequest('GET', `/api/governance/transitions?entityType=opportunity&entityId=${encodeURIComponent(opportunityId || '')}`, {
      headers: authA,
    });
    const rows = (histRes.body && histRes.body.transitions) || [];
    const recorded = rows.some(r => r.from_state === 'intake' && r.to_state === 'initial_screen');
    const ok = patchRes.status === 200 && recorded;
    record(
      'DEVOS-DI1-OPP-002',
      'Opportunity stage transition updates stage and records state_transitions + audit_events',
      ok,
      ok ? '' : `patch=${patchRes.status}, recorded=${recorded}`
    );
  } catch (err) {
    record('DEVOS-DI1-OPP-002', 'Opportunity stage transition', false, err.message);
  }

  // DEVOS-DI1-REL-002: Declining a second opportunity preserves external organization & contact history
  try {
    const opp2Res = await apiRequest('POST', '/api/opportunities', {
      headers: authDevA,
      body: {
        name: 'Declined Test Parcel',
        code: 'DEVOS-NV-2026-99',
        sourceType: 'Nonprofit Partner',
        externalOrganizationId: extOrgId,
        primaryContactId: contactId,
        stage: 'intake',
      },
    });
    const opp2Id = opp2Res.body && (opp2Res.body.opportunity ? opp2Res.body.opportunity.id : opp2Res.body.id);
    const decRes = await apiRequest('PATCH', `/api/opportunities/${opp2Id || 'missing'}/stage`, {
      headers: authDevA,
      body: { stage: 'declined', reason: 'Sub-scale parcel' },
    });
    const orgCheck = await apiRequest('GET', `/api/relationships/organizations/${extOrgId || 'missing'}`, { headers: authA });
    const ok = opp2Res.status === 201 && decRes.status === 200 && orgCheck.status === 200;
    record(
      'DEVOS-DI1-REL-002',
      'Declining an opportunity preserves the External Organization and Contact history intact',
      ok,
      ok ? '' : `opp2=${opp2Res.status}, dec=${decRes.status}, orgCheck=${orgCheck.status}`
    );
  } catch (err) {
    record('DEVOS-DI1-REL-002', 'Declined deal preserves relationship', false, err.message);
  }

  // DEVOS-DI1-PARTY-001: Onboard external partner & internal lead onto the deal
  let partnerPartyId = null;
  let internalPartyId = null;
  try {
    const p1 = await apiRequest('POST', `/api/opportunities/${opportunityId || 'missing'}/parties`, {
      headers: authA,
      body: {
        partyRole: 'Sponsor / Nonprofit Partner',
        externalOrganizationId: extOrgId,
        contactId,
        signerName: 'Elena Morales',
        signerEmail: 'elena@asolutiongroup.org',
        accessLevel: 'EXTERNAL_PENDING_NDA',
      },
    });
    const p2 = await apiRequest('POST', `/api/opportunities/${opportunityId || 'missing'}/parties`, {
      headers: authA,
      body: {
        partyRole: 'Lead Developer',
        userId: adminA.user.id,
        signerName: adminA.user.name,
        signerEmail: adminA.user.email,
        accessLevel: 'INTERNAL_TEAM',
      },
    });
    partnerPartyId = p1.body && (p1.body.party ? p1.body.party.id : p1.body.id);
    internalPartyId = p2.body && (p2.body.party ? p2.body.party.id : p2.body.id);
    const ok = p1.status === 201 && Boolean(partnerPartyId) && p2.status === 201 && Boolean(internalPartyId);
    record(
      'DEVOS-DI1-PARTY-001',
      'Onboard external partner (EXTERNAL_PENDING_NDA) and internal lead onto Opportunity',
      ok,
      ok ? '' : `p1=${p1.status}, p2=${p2.status}`
    );
  } catch (err) {
    record('DEVOS-DI1-PARTY-001', 'Onboard deal parties', false, err.message);
  }

  // DEVOS-DI1-AGR-001: Create reusable agreement template with variable placeholders
  let templateId = null;
  try {
    const tplRes = await apiRequest('POST', '/api/agreements/templates', {
      headers: authA,
      body: {
        code: 'CO-DEV-NDA-V1',
        name: 'Development Onboarding & Mutual NDA',
        agreementType: 'NDA_ONBOARDING',
        unlocksDealRoom: true,
        bodyTemplate: 'Agreement for {{dealName}} between {{developerName}} and {{partnerName}} with fee split {{feeSplitPct}}%.',
      },
    });
    const tpl = tplRes.body && (tplRes.body.template || tplRes.body);
    templateId = tpl && tpl.id;
    const ok = tplRes.status === 201 && Boolean(templateId);
    record(
      'DEVOS-DI1-AGR-001',
      'POST /api/agreements/templates creates reusable tenant agreement template',
      ok,
      ok ? '' : `Status ${tplRes.status}`
    );
  } catch (err) {
    record('DEVOS-DI1-AGR-001', 'Create agreement template', false, err.message);
  }

  // DEVOS-DI1-AGR-002: Generate tailored multi-party agreement per deal from template
  let agreementId = null;
  let partnerSigId = null;
  let internalSigId = null;
  try {
    const agrRes = await apiRequest('POST', `/api/opportunities/${opportunityId || 'missing'}/agreements`, {
      headers: authA,
      body: {
        templateId,
        title: 'Bruce Street Mutual NDA & Co-Development Onboarding',
        variables: {
          dealName: 'Bruce Street Affordable Village',
          developerName: 'KG Development Group',
          partnerName: 'A Solution Group CDC',
          feeSplitPct: '80/20',
        },
        partyIds: [partnerPartyId, internalPartyId],
      },
    });
    const agr = agrRes.body && (agrRes.body.agreement || agrRes.body);
    const sigs = (agrRes.body && agrRes.body.signatures) || [];
    agreementId = agr && agr.id;
    const pSig = sigs.find(s => s.opportunity_party_id === partnerPartyId);
    const iSig = sigs.find(s => s.opportunity_party_id === internalPartyId);
    partnerSigId = pSig && pSig.id;
    internalSigId = iSig && iSig.id;

    const mergedCorrectly = Boolean(agr && agr.rendered_body && agr.rendered_body.includes('Bruce Street Affordable Village') && agr.rendered_body.includes('80/20'));
    const ok = agrRes.status === 201 && mergedCorrectly && sigs.length === 2 && Boolean(agr.checksum);
    record(
      'DEVOS-DI1-AGR-002',
      'Generate tailored per-deal multi-party agreement with merged variables and SHA-256 checksum',
      ok,
      ok ? '' : `status=${agrRes.status}, merged=${mergedCorrectly}, sigs=${sigs.length}`
    );
  } catch (err) {
    record('DEVOS-DI1-AGR-002', 'Generate deal agreement', false, err.message);
  }

  // DEVOS-DI1-AGR-003: Send agreement for signature (DRAFT -> SENT)
  try {
    const sendRes = await apiRequest('POST', `/api/agreements/${agreementId || 'missing'}/send`, {
      headers: authA,
      body: { reason: 'Ready for multi-party onboarding signature' },
    });
    const agr = sendRes.body && (sendRes.body.agreement || sendRes.body);
    const ok = sendRes.status === 200 && agr && agr.status === 'SENT';
    record(
      'DEVOS-DI1-AGR-003',
      'POST /api/agreements/:id/send transitions agreement DRAFT -> SENT',
      ok,
      ok ? '' : `Status ${sendRes.status}`
    );
  } catch (err) {
    record('DEVOS-DI1-AGR-003', 'Send agreement', false, err.message);
  }

  // DEVOS-DI1-AGR-004: Multi-party signing transitions SENT -> PARTIALLY_SIGNED -> EXECUTED & unlocks deal room
  try {
    const s1 = await apiRequest('POST', `/api/agreements/${agreementId || 'missing'}/sign`, {
      headers: authA,
      body: {
        signatureId: internalSigId,
        typedName: 'Admin Tenant A',
        consentAccepted: true,
      },
    });
    const agr1 = s1.body && (s1.body.agreement || s1.body);

    const s2 = await apiRequest('POST', `/api/agreements/${agreementId || 'missing'}/sign`, {
      headers: authA,
      body: {
        signatureId: partnerSigId,
        typedName: 'Elena Morales',
        consentAccepted: true,
      },
    });
    const agr2 = s2.body && (s2.body.agreement || s2.body);

    const partiesRes = await apiRequest('GET', `/api/opportunities/${opportunityId || 'missing'}/parties`, { headers: authA });
    const parties = (partiesRes.body && partiesRes.body.parties) || [];
    const unlockedPartner = parties.find(p => p.id === partnerPartyId);

    const ok = s1.status === 200 && agr1 && agr1.status === 'PARTIALLY_SIGNED' &&
      s2.status === 200 && agr2 && agr2.status === 'EXECUTED' &&
      unlockedPartner && unlockedPartner.access_level === 'EXTERNAL_ACTIVE';
    record(
      'DEVOS-DI1-AGR-004',
      'Multi-party signing moves SENT -> PARTIALLY_SIGNED -> EXECUTED and unlocks partner deal-room access',
      ok,
      ok ? '' : `s1=${s1.status}/${agr1?.status}, s2=${s2.status}/${agr2?.status}, access=${unlockedPartner?.access_level}`
    );
  } catch (err) {
    record('DEVOS-DI1-AGR-004', 'Multi-party signing and unlock', false, err.message);
  }

  // DEVOS-DI1-AGR-005: Executed agreement returns full signature certificate with hashes
  try {
    const getRes = await apiRequest('GET', `/api/agreements/${agreementId || 'missing'}`, { headers: authA });
    const sigs = (getRes.body && getRes.body.signatures) || [];
    const allSignedWithHash = sigs.length === 2 && sigs.every(s => s.status === 'SIGNED' && Boolean(s.signature_hash) && Boolean(s.signed_at));
    const ok = getRes.status === 200 && allSignedWithHash;
    record(
      'DEVOS-DI1-AGR-005',
      'GET /api/agreements/:id returns executed agreement and cryptographic signature hashes for all parties',
      ok,
      ok ? '' : `status=${getRes.status}, sigs=${sigs.length}`
    );
  } catch (err) {
    record('DEVOS-DI1-AGR-005', 'Get executed agreement certificate', false, err.message);
  }

  // ─────────────────────────────────────────────────────────────
  // LAYER C — ADVERSARIAL TESTS
  // ─────────────────────────────────────────────────────────────

  // DEVOS-DI1-ADV-001: Cross-tenant isolation across relationships, properties, opportunities, and agreements
  try {
    const tblRes = await query(`SELECT to_regclass('public.opportunities') AS t`);
    const exists = Boolean(tblRes.rows[0] && tblRes.rows[0].t);
    if (!exists) {
      record('DEVOS-DI1-ADV-001', 'Tenant B cannot access Tenant A relationships, properties, opportunities, or agreements', false, 'DI-1 tables do not exist yet');
    } else {
      const bOrg = await apiRequest('GET', `/api/relationships/organizations/${extOrgId}`, { headers: authB });
      const bProp = await apiRequest('GET', `/api/properties/${propertyId}`, { headers: authB });
      const bOpp = await apiRequest('GET', `/api/opportunities/${opportunityId}`, { headers: authB });
      const bAgr = await apiRequest('GET', `/api/agreements/${agreementId}`, { headers: authB });
      const ok = bOrg.status === 404 && bProp.status === 404 && bOpp.status === 404 && bAgr.status === 404;
      record(
        'DEVOS-DI1-ADV-001',
        'Tenant B cannot access Tenant A relationships, properties, opportunities, or agreements',
        ok,
        ok ? '' : `bOrg=${bOrg.status}, bProp=${bProp.status}, bOpp=${bOpp.status}, bAgr=${bAgr.status}`
      );
    }
  } catch (err) {
    record('DEVOS-DI1-ADV-001', 'Cross-tenant DI-1 isolation', false, err.message);
  }

  // DEVOS-DI1-ADV-002: Illegal/arbitrary opportunity stage is rejected
  try {
    const tblRes = await query(`SELECT to_regclass('public.opportunities') AS t`);
    const exists = Boolean(tblRes.rows[0] && tblRes.rows[0].t);
    const badRes = await apiRequest('PATCH', `/api/opportunities/${opportunityId || 'missing'}/stage`, {
      headers: authDevA,
      body: { stage: 'magic_approved_stage' },
    });
    const ok = exists && [400, 422].includes(badRes.status);
    record(
      'DEVOS-DI1-ADV-002',
      'Illegal/arbitrary opportunity stage string is rejected (400/422)',
      ok,
      exists ? `Got ${badRes.status}` : 'opportunities table does not exist yet'
    );
  } catch (err) {
    record('DEVOS-DI1-ADV-002', 'Reject illegal opportunity stage', false, err.message);
  }

  // DEVOS-DI1-ADV-003: Mutating an EXECUTED agreement is rejected with 409 Conflict
  try {
    const res = await apiRequest('PUT', `/api/agreements/${agreementId || 'missing'}`, {
      headers: authA,
      body: { renderedBody: 'Tampered fee split 100/0' },
    });
    const ok = res.status === 409;
    record(
      'DEVOS-DI1-ADV-003',
      'Attempting to modify a SENT or EXECUTED agreement is rejected with 409 Conflict',
      ok,
      ok ? '' : `Expected 409, got ${res.status}`
    );
  } catch (err) {
    record('DEVOS-DI1-ADV-003', 'Immutable executed agreement', false, err.message);
  }

  // DEVOS-DI1-ADV-004: Replaying an already-signed signature is rejected (409)
  try {
    const res = await apiRequest('POST', `/api/agreements/${agreementId || 'missing'}/sign`, {
      headers: authA,
      body: {
        signatureId: partnerSigId,
        typedName: 'Replayed Signer',
        consentAccepted: true,
      },
    });
    const ok = res.status === 409;
    record(
      'DEVOS-DI1-ADV-004',
      'Replaying or forging a signature on an executed agreement is rejected with 409 Conflict',
      ok,
      ok ? '' : `Expected 409, got ${res.status}`
    );
  } catch (err) {
    record('DEVOS-DI1-ADV-004', 'Signature replay blocked', false, err.message);
  }

  // DEVOS-DI1-ADV-005: Read-only viewer cannot create opportunities or agreement templates (403)
  try {
    const r1 = await apiRequest('POST', '/api/opportunities', {
      headers: authViewerA,
      body: { name: 'Unauthorized Opp', sourceType: 'Internal Sourcing' },
    });
    const r2 = await apiRequest('POST', '/api/agreements/templates', {
      headers: authViewerA,
      body: { code: 'BAD-TPL', name: 'Bad', agreementType: 'NDA', bodyTemplate: 'x' },
    });
    const ok = r1.status === 403 && r2.status === 403;
    record(
      'DEVOS-DI1-ADV-005',
      'Read-only viewer receives 403 Forbidden on creating opportunities or agreement templates',
      ok,
      ok ? '' : `r1=${r1.status}, r2=${r2.status}`
    );
  } catch (err) {
    record('DEVOS-DI1-ADV-005', 'Viewer RBAC on DI-1', false, err.message);
  }

  const passedCount = results.filter(r => r.passed).length;
  const redCount = results.filter(r => !r.passed).length;

  console.log('\n---------------------------------------------------------------');
  console.log(`DEVOS-DI-1 ACCEPTANCE SUMMARY: ${passedCount} PASSED, ${redCount} RED (Total: ${results.length})`);
  console.log(`STATUS: ${redCount === 0 ? 'GREEN — DI-1 INTELLIGENCE & ONBOARDING VERIFIED' : 'RED — PRE-IMPLEMENTATION TEST GATE'}`);
  console.log('---------------------------------------------------------------\n');

  return { passedCount, redCount, total: results.length, results };
}

module.exports = { runDI1AcceptanceSuite };
