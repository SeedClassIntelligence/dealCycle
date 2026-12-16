// ══════════════════════════════════════════════════════════════
// db/repositories/obligations.repo.js
// 30-Party Obligation Library, 2-Step Receipt->Accept, Expiry & Waivers
// ══════════════════════════════════════════════════════════════

const { v4: uuidv4 } = require('uuid');
const { query, transaction } = require('../pool');
const { recordAuditEvent } = require('./audit.repo');

const VALID_STATUSES = [
  'REQUESTED', 'ACKNOWLEDGED', 'IN_PROGRESS', 'RECEIVED',
  'UNDER_REVIEW', 'ACCEPTED', 'REJECTED', 'WAIVED', 'OVERDUE', 'EXPIRED',
];

const GLOBAL_SEED_TEMPLATES = [
  ['otpl-01', 'Landowner / seller', 'Parcel number, authority to sell/lease, encumbrances, signed purchase option or ground lease', 'site_control', 'site_control', 30, null, null],
  ['otpl-02', 'Sponsor / nonprofit partner', 'Entity documents, good-standing certificate, board approval, set-aside qualification, partnership terms', 'full_underwriting', 'investment_committee', 30, null, null],
  ['otpl-03', 'Developer', 'Sources and uses, developer fee & deferral schedule, guarantees, pre-dev budget & financials', 'full_underwriting', 'investment_committee', 21, null, null],
  ['otpl-04', 'Real estate and land-use attorney', 'Title review memo, entitlement path memo, option/ground-lease review, legal opinions, closing docs', 'due_diligence', 'site_control', 21, null, null],
  ['otpl-05', 'Title company', 'Title commitment, exception documents, ALTA survey review, title policy', 'due_diligence', 'site_control', 21, 180, null],
  ['otpl-06', 'Surveyor', 'ALTA/NSPS survey, boundary and easement drawing, topographic survey', 'due_diligence', 'due_diligence', 30, null, null],
  ['otpl-07', 'Civil engineer', 'Site layout, grading and drainage, utility plan, stormwater & traffic study, civil schematics', 'due_diligence', 'full_underwriting', 30, null, null],
  ['otpl-08', 'Architect', 'Concept & schematic design, unit mix & area tabulation, code/zoning analysis, construction drawings', 'full_underwriting', 'financing', 45, null, null],
  ['otpl-09', 'Geotechnical engineer', 'Soils report with foundation recommendations', 'due_diligence', 'due_diligence', 21, null, null],
  ['otpl-10', 'Environmental consultant', 'Phase I Environmental Site Assessment (180-day viability); Phase II if triggered', 'due_diligence', 'due_diligence', 21, 180, null],
  ['otpl-11', 'Appraiser', 'As-is land value and as-complete / as-stabilized market value appraisal', 'full_underwriting', 'financing', 30, 180, null],
  ['otpl-12', 'Market study analyst', 'Market study from state-approved analyst', 'full_underwriting', 'financing', 30, 180, 'NV'],
  ['otpl-13', 'Cost estimator / general contractor', 'Preliminary cost estimate, GMP/fixed price with schedule of values, bonds, insurance, licenses', 'full_underwriting', 'financing', 30, null, null],
  ['otpl-14', 'Equity investor / syndicator', 'LOI with credit pricing & terms, investment commitment, underwriting Q&A, closing docs', 'full_underwriting', 'closing', 30, 90, null],
  ['otpl-15', 'Lender / bond purchaser', 'Term sheet, commitment letter, rate lock, underwriting requests, loan documents', 'full_underwriting', 'closing', 30, 90, null],
  ['otpl-16', 'Bond counsel / issuer', 'Bond documents, tax-exempt bond opinion, regulatory agreement, reimbursement resolution', 'financing', 'closing', 30, null, null],
  ['otpl-17', 'Tax-credit counsel', 'Credit-structure legal opinion and partnership documents', 'financing', 'closing', 30, null, null],
  ['otpl-18', 'State housing agency (NHD)', 'Credit reservation or bond allocation, carryover & PIS allocations, required construction signage', 'financing', 'financing', 60, 1095, 'NV'],
  ['otpl-19', 'City planning and zoning', 'Zoning verification letter (ZVL), entitlement approvals, conditions of approval, site plan approval', 'due_diligence', 'financing', 30, null, null],
  ['otpl-20', 'City council / local government', 'Local bond authority approval (>=50% local bond authority in NV) and soft-funding resolutions', 'financing', 'financing', 45, null, 'NV'],
  ['otpl-21', 'City building, fire, and public works', 'Permit review comments, fire access approval, utility availability & will-serve', 'due_diligence', 'development', 30, null, null],
  ['otpl-22', 'County / city housing funds', 'HOME/CDBG/trust-fund application, binding award commitment (uncommitted gap not counted in NV)', 'full_underwriting', 'investment_committee', 45, 365, 'NV'],
  ['otpl-23', 'Housing authority', 'Voucher or rental-assistance commitment and HAP contract terms', 'full_underwriting', 'financing', 45, null, null],
  ['otpl-24', 'Utility providers', 'Will-serve letters, capacity confirmation, service points', 'due_diligence', 'due_diligence', 21, null, null],
  ['otpl-25', 'Energy and green rater', 'Energy plan and compliance certification (NV bond energy & weatherization requirements)', 'financing', 'financing', 30, null, 'NV'],
  ['otpl-26', 'Accessibility consultant', 'Fair Housing and Section 504 design review', 'full_underwriting', 'financing', 30, null, null],
  ['otpl-27', 'Property manager', 'Operating budget review, management agreement, lease-up & tenant selection plan, resident services', 'full_underwriting', 'financing', 30, null, null],
  ['otpl-28', 'Insurance broker', 'Builder risk, general liability, and property insurance quotes and lender-compliant certificates', 'financing', 'closing', 21, 365, null],
  ['otpl-29', 'Accountant / cost certifier', 'Basis and credit calculations, developer fee analysis, final cost certification', 'full_underwriting', 'development', 30, null, null],
  ['otpl-30', 'Community and neighbor representatives', 'Outreach meeting records and letters of support or concern', 'due_diligence', 'due_diligence', 21, null, null],
];

async function ensureGlobalTemplates() {
  const { rows } = await query(`SELECT COUNT(*)::int AS cnt FROM obligation_templates WHERE organization_id IS NULL`);
  if (rows[0].cnt >= 25) return;
  for (const t of GLOBAL_SEED_TEMPLATES) {
    await query(`
      INSERT INTO obligation_templates (
        id, organization_id, party_type, deliverable, needed_by_stage, blocks_stage,
        default_lead_days, validity_days, jurisdiction_tag
      )
      VALUES ($1, NULL, $2, $3, $4, $5, $6, $7, $8)
      ON CONFLICT (id) DO NOTHING
    `, t);
  }
}

async function listTemplates(organizationId) {
  await ensureGlobalTemplates();
  const { rows } = await query(`
    SELECT * FROM obligation_templates
    WHERE organization_id IS NULL OR organization_id = $1
    ORDER BY id ASC
  `, [organizationId]);
  return rows;
}

async function createDealObligation(opportunityId, organizationId, data, actor, correlationId) {
  return transaction(async (client) => {
    const oppRes = await client.query(
      `SELECT id FROM opportunities WHERE id = $1 AND organization_id = $2`,
      [opportunityId, organizationId]
    );
    if (!oppRes.rows[0]) return null;

    const id = `obl-${uuidv4()}`;
    const { rows } = await client.query(`
      INSERT INTO deal_obligations (
        id, organization_id, opportunity_id, template_id, party_type, party_name,
        contact_email, deliverable, needed_by_stage, blocks_stage, status,
        due_date, validity_days, expires_at, created_by
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, 'REQUESTED', $11, $12, $13, $14)
      RETURNING *
    `, [
      id,
      organizationId,
      opportunityId,
      data.templateId || null,
      data.partyType,
      data.partyName,
      data.contactEmail || null,
      data.deliverable,
      data.neededByStage || 'due_diligence',
      data.blocksStage || null,
      data.dueDate || null,
      data.validityDays ?? null,
      data.expiresAt || null,
      actor.userId,
    ]);

    await recordAuditEvent({
      organizationId,
      actorUserId: actor.userId,
      actorMembershipId: actor.membershipId,
      actorRole: actor.roleId,
      eventType: 'OBLIGATION_CREATED',
      entityType: 'deal_obligation',
      entityId: id,
      newState: { opportunityId, partyType: data.partyType, blocksStage: data.blocksStage, status: 'REQUESTED' },
      correlationId,
    }, client);

    return rows[0];
  });
}

async function updateObligationStatus(id, organizationId, { status, documentRef, reviewNotes, actor, correlationId }) {
  if (!VALID_STATUSES.includes(status)) {
    const err = new Error(`Invalid obligation status: ${status}`);
    err.status = 400;
    throw err;
  }

  return transaction(async (client) => {
    const { rows } = await client.query(
      `SELECT * FROM deal_obligations WHERE id = $1 AND organization_id = $2 FOR UPDATE`,
      [id, organizationId]
    );
    const existing = rows[0];
    if (!existing) return null;

    const updated = await client.query(`
      UPDATE deal_obligations
      SET status = $1::varchar,
          document_ref = COALESCE($2, document_ref),
          review_notes = COALESCE($3, review_notes),
          received_at = CASE WHEN $1::varchar = 'RECEIVED' THEN NOW() ELSE received_at END,
          accepted_at = CASE WHEN $1::varchar = 'ACCEPTED' THEN NOW() ELSE accepted_at END,
          accepted_by = CASE WHEN $1::varchar = 'ACCEPTED' THEN $4::varchar ELSE accepted_by END,
          updated_at = NOW()
      WHERE id = $5 AND organization_id = $6
      RETURNING *
    `, [status, documentRef || null, reviewNotes || null, actor.userId, id, organizationId]);

    await recordAuditEvent({
      organizationId,
      actorUserId: actor.userId,
      actorMembershipId: actor.membershipId,
      actorRole: actor.roleId,
      eventType: 'OBLIGATION_STATUS_CHANGED',
      entityType: 'deal_obligation',
      entityId: id,
      previousState: { status: existing.status },
      newState: { status, documentRef: updated.rows[0].document_ref },
      correlationId,
      reason: reviewNotes || null,
    }, client);

    return updated.rows[0];
  });
}

async function waiveObligation(id, organizationId, { reason, actor, correlationId }) {
  if (!reason || !String(reason).trim()) {
    const err = new Error('An explicit audit reason is required to waive a blocking obligation');
    err.status = 400;
    throw err;
  }

  return transaction(async (client) => {
    const { rows } = await client.query(
      `SELECT * FROM deal_obligations WHERE id = $1 AND organization_id = $2 FOR UPDATE`,
      [id, organizationId]
    );
    const existing = rows[0];
    if (!existing) return null;

    const updated = await client.query(`
      UPDATE deal_obligations
      SET status = 'WAIVED',
          waived_at = NOW(),
          waived_by = $1,
          waiver_reason = $2,
          updated_at = NOW()
      WHERE id = $3 AND organization_id = $4
      RETURNING *
    `, [actor.userId, reason.trim(), id, organizationId]);

    await recordAuditEvent({
      organizationId,
      actorUserId: actor.userId,
      actorMembershipId: actor.membershipId,
      actorRole: actor.roleId,
      eventType: 'OBLIGATION_WAIVED',
      entityType: 'deal_obligation',
      entityId: id,
      previousState: { status: existing.status },
      newState: { status: 'WAIVED', waiverReason: reason.trim() },
      correlationId,
      reason: reason.trim(),
    }, client);

    return updated.rows[0];
  });
}

async function listPortfolioObligations(organizationId) {
  const { rows } = await query(`
    SELECT o.*, opp.name AS opportunity_name, opp.stage AS opportunity_stage
    FROM deal_obligations o
    JOIN opportunities opp ON opp.id = o.opportunity_id
    WHERE o.organization_id = $1
    ORDER BY
      CASE WHEN o.due_date IS NOT NULL AND o.due_date < CURRENT_DATE AND o.status NOT IN ('ACCEPTED', 'WAIVED') THEN 0 ELSE 1 END,
      o.due_date ASC NULLS LAST,
      o.created_at DESC
  `, [organizationId]);
  return rows;
}

module.exports = {
  listTemplates,
  createDealObligation,
  updateObligationStatus,
  waiveObligation,
  listPortfolioObligations,
};
