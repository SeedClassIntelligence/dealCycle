// ══════════════════════════════════════════════════════════════
// db/repositories/opportunities.repo.js
// Opportunity Aggregate, Governed Lifecycle, & Party Onboarding
// ══════════════════════════════════════════════════════════════

const { v4: uuidv4 } = require('uuid');
const { query, transaction } = require('../pool');
const { recordAuditEvent } = require('./audit.repo');
const { validateStateTransition, recordStateTransition } = require('./governance.repo');

async function createOpportunity(organizationId, data, actor, correlationId) {
  return transaction(async (client) => {
    const initialStage = data.stage || 'intake';
    const check = validateStateTransition('opportunity', null, initialStage);
    if (!check.valid) {
      const err = new Error(check.error);
      err.status = 400;
      throw err;
    }

    if (data.externalOrganizationId) {
      const orgCheck = await client.query(
        `SELECT id FROM external_organizations WHERE id = $1 AND organization_id = $2`,
        [data.externalOrganizationId, organizationId]
      );
      if (!orgCheck.rows[0]) {
        const err = new Error('External organization not found');
        err.status = 404;
        throw err;
      }
    }

    if (data.propertyId) {
      const propCheck = await client.query(
        `SELECT id FROM properties WHERE id = $1 AND organization_id = $2`,
        [data.propertyId, organizationId]
      );
      if (!propCheck.rows[0]) {
        const err = new Error('Property not found');
        err.status = 404;
        throw err;
      }
    }

    const id = `opp-${uuidv4()}`;
    const { rows } = await client.query(`
      INSERT INTO opportunities (
        id, organization_id, code, name, source_type, external_organization_id,
        primary_contact_id, property_id, housing_concept, affordability_target,
        target_closing_date, description, stage, decision_status, created_by
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)
      RETURNING *
    `, [
      id,
      organizationId,
      data.code || null,
      data.name,
      data.sourceType || 'Internal Sourcing',
      data.externalOrganizationId || null,
      data.primaryContactId || null,
      data.propertyId || null,
      data.housingConcept || null,
      data.affordabilityTarget || null,
      data.targetClosingDate || null,
      data.description || null,
      initialStage,
      data.decisionStatus || 'HOLD',
      actor.userId,
    ]);

    await recordStateTransition({
      organizationId,
      entityType: 'opportunity',
      entityId: id,
      fromState: null,
      toState: initialStage,
      actorUserId: actor.userId,
      actorMembershipId: actor.membershipId,
      actorRole: actor.roleId,
      reason: 'Opportunity created',
      correlationId,
    }, client);

    await recordAuditEvent({
      organizationId,
      actorUserId: actor.userId,
      actorMembershipId: actor.membershipId,
      actorRole: actor.roleId,
      eventType: 'OPPORTUNITY_CREATED',
      entityType: 'opportunity',
      entityId: id,
      newState: rows[0],
      correlationId,
    }, client);

    return rows[0];
  });
}

async function listOpportunities(organizationId, stage = null) {
  if (stage) {
    const { rows } = await query(
      `SELECT * FROM opportunities WHERE organization_id = $1 AND stage = $2 ORDER BY created_at DESC`,
      [organizationId, stage]
    );
    return rows;
  }
  const { rows } = await query(
    `SELECT * FROM opportunities WHERE organization_id = $1 ORDER BY created_at DESC`,
    [organizationId]
  );
  return rows;
}

async function getOpportunityById(id, organizationId) {
  const { rows } = await query(
    `SELECT * FROM opportunities WHERE id = $1 AND organization_id = $2`,
    [id, organizationId]
  );
  return rows[0] || null;
}

async function transitionOpportunityStage(id, organizationId, { stage, reason, actor, correlationId }) {
  return transaction(async (client) => {
    const { rows } = await client.query(
      `SELECT * FROM opportunities WHERE id = $1 AND organization_id = $2 FOR UPDATE`,
      [id, organizationId]
    );
    const existing = rows[0];
    if (!existing) return null;

    const check = validateStateTransition('opportunity', existing.stage, stage);
    if (!check.valid) {
      const err = new Error(check.error);
      err.status = 400;
      throw err;
    }

    // Enforce gate-blocking party obligations (open OR expired deliverables block advancement)
    const oblTbl = await client.query(`SELECT to_regclass('public.deal_obligations') AS t`);
    if (oblTbl.rows[0] && oblTbl.rows[0].t) {
      const blockers = await client.query(`
        SELECT id, party_type, deliverable, status, expires_at
        FROM deal_obligations
        WHERE opportunity_id = $1
          AND organization_id = $2
          AND blocks_stage = $3
          AND (
            status NOT IN ('ACCEPTED', 'WAIVED')
            OR (status = 'ACCEPTED' AND expires_at IS NOT NULL AND expires_at < CURRENT_DATE)
          )
      `, [id, organizationId, stage]);

      if (blockers.rows.length > 0) {
        const err = new Error(`Gate advancement to "${stage}" blocked by ${blockers.rows.length} open or expired obligation(s)`);
        err.status = 409;
        err.blockers = blockers.rows;
        throw err;
      }
    }

    const updated = await client.query(`
      UPDATE opportunities
      SET stage = $1, updated_at = NOW()
      WHERE id = $2 AND organization_id = $3
      RETURNING *
    `, [stage, id, organizationId]);

    await recordStateTransition({
      organizationId,
      entityType: 'opportunity',
      entityId: id,
      fromState: existing.stage,
      toState: stage,
      actorUserId: actor.userId,
      actorMembershipId: actor.membershipId,
      actorRole: actor.roleId,
      reason: reason || null,
      correlationId,
    }, client);

    await recordAuditEvent({
      organizationId,
      actorUserId: actor.userId,
      actorMembershipId: actor.membershipId,
      actorRole: actor.roleId,
      eventType: 'OPPORTUNITY_STAGE_CHANGED',
      entityType: 'opportunity',
      entityId: id,
      previousState: { stage: existing.stage },
      newState: { stage },
      correlationId,
      reason: reason || null,
    }, client);

    return updated.rows[0];
  });
}

async function addOpportunityParty(opportunityId, organizationId, data, actor, correlationId) {
  return transaction(async (client) => {
    const oppCheck = await client.query(
      `SELECT id FROM opportunities WHERE id = $1 AND organization_id = $2`,
      [opportunityId, organizationId]
    );
    if (!oppCheck.rows[0]) return null;

    const id = `opty-${uuidv4()}`;
    const { rows } = await client.query(`
      INSERT INTO opportunity_parties (
        id, organization_id, opportunity_id, party_role, external_organization_id,
        contact_id, user_id, signer_name, signer_email, access_level, created_by
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, LOWER($9), $10, $11)
      RETURNING *
    `, [
      id,
      organizationId,
      opportunityId,
      data.partyRole,
      data.externalOrganizationId || null,
      data.contactId || null,
      data.userId || null,
      data.signerName,
      data.signerEmail,
      data.accessLevel || 'EXTERNAL_PENDING_NDA',
      actor.userId,
    ]);

    await recordAuditEvent({
      organizationId,
      actorUserId: actor.userId,
      actorMembershipId: actor.membershipId,
      actorRole: actor.roleId,
      eventType: 'OPPORTUNITY_PARTY_ONBOARDED',
      entityType: 'opportunity',
      entityId: opportunityId,
      newState: { partyId: id, partyRole: data.partyRole, accessLevel: rows[0].access_level },
      correlationId,
    }, client);

    return rows[0];
  });
}

async function listOpportunityParties(opportunityId, organizationId) {
  const oppCheck = await query(
    `SELECT id FROM opportunities WHERE id = $1 AND organization_id = $2`,
    [opportunityId, organizationId]
  );
  if (!oppCheck.rows[0]) return null;

  const { rows } = await query(`
    SELECT * FROM opportunity_parties
    WHERE opportunity_id = $1 AND organization_id = $2
    ORDER BY created_at ASC
  `, [opportunityId, organizationId]);
  return rows;
}

module.exports = {
  createOpportunity,
  listOpportunities,
  getOpportunityById,
  transitionOpportunityStage,
  addOpportunityParty,
  listOpportunityParties,
};
