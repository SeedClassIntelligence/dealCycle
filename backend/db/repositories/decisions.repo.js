// ══════════════════════════════════════════════════════════════
// db/repositories/decisions.repo.js
// Enforced Delegated Authority, Formal Decisions, Material Change Control,
// & Opportunity -> Project Promotion (with Blueprint/Document Carryover)
// ══════════════════════════════════════════════════════════════

const { v4: uuidv4 } = require('uuid');
const { query, transaction } = require('../pool');
const { recordAuditEvent } = require('./audit.repo');

const MATERIAL_CHANGE_TDC_THRESHOLD = 0.05; // 5% cost swing triggers mandatory reapproval

async function upsertAuthorityRule(organizationId, { roleId, maxCapitalAmount, allowedScopes = [], dualApprovalRequired = false, actor, correlationId }) {
  return transaction(async (client) => {
    const id = `auth-${uuidv4()}`;
    const { rows } = await client.query(`
      INSERT INTO authority_rules (
        id, organization_id, role_id, max_capital_amount, allowed_scopes, dual_approval_required, created_by
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7)
      ON CONFLICT (organization_id, role_id) DO UPDATE SET
        max_capital_amount = EXCLUDED.max_capital_amount,
        allowed_scopes = EXCLUDED.allowed_scopes,
        dual_approval_required = EXCLUDED.dual_approval_required,
        updated_at = NOW()
      RETURNING *
    `, [
      id,
      organizationId,
      roleId,
      Number(maxCapitalAmount || 0),
      JSON.stringify(allowedScopes),
      Boolean(dualApprovalRequired),
      actor.userId,
    ]);

    await recordAuditEvent({
      organizationId,
      actorUserId: actor.userId,
      actorMembershipId: actor.membershipId,
      actorRole: actor.roleId,
      eventType: 'AUTHORITY_RULE_CONFIGURED',
      entityType: 'authority_rule',
      entityId: rows[0].id,
      newState: { roleId, maxCapitalAmount: Number(maxCapitalAmount || 0), allowedScopes },
      correlationId,
    }, client);

    return rows[0];
  });
}

async function listAuthorityRules(organizationId) {
  const { rows } = await query(
    `SELECT * FROM authority_rules WHERE organization_id = $1 ORDER BY max_capital_amount ASC`,
    [organizationId]
  );
  return rows;
}

async function issueDecision(opportunityId, organizationId, data, actor, correlationId) {
  return transaction(async (client) => {
    const oppRes = await client.query(
      `SELECT * FROM opportunities WHERE id = $1 AND organization_id = $2 FOR UPDATE`,
      [opportunityId, organizationId]
    );
    const opp = oppRes.rows[0];
    if (!opp) return null;

    const requestedCapital = Number(data.authorizedCapitalLimit || 0);
    const scope = data.authorizationScope || 'Continue Screening';

    // Server-side Delegated Authority Enforcement (cannot approve beyond configured tenant cap!)
    const ruleRes = await client.query(
      `SELECT * FROM authority_rules WHERE organization_id = $1 AND role_id = $2`,
      [organizationId, actor.roleId]
    );
    const rule = ruleRes.rows[0];
    if (rule) {
      if (requestedCapital > Number(rule.max_capital_amount)) {
        const err = new Error(`Delegated authority exceeded: role "${actor.roleId}" is capped at $${Number(rule.max_capital_amount).toLocaleString()}, requested $${requestedCapital.toLocaleString()}`);
        err.status = 403;
        throw err;
      }
      const allowedScopes = Array.isArray(rule.allowed_scopes) ? rule.allowed_scopes : [];
      if (allowedScopes.length > 0 && !allowedScopes.includes(scope)) {
        const err = new Error(`Role "${actor.roleId}" is not authorized for scope "${scope}"`);
        err.status = 403;
        throw err;
      }
    }

    const decisionId = `dec-${uuidv4()}`;

    // Find any prior active (non-superseded) decision for this opportunity so we preserve supersession chain
    const priorRes = await client.query(`
      SELECT id FROM decisions
      WHERE opportunity_id = $1 AND organization_id = $2 AND superseded_by_decision_id IS NULL
      ORDER BY created_at DESC
    `, [opportunityId, organizationId]);

    const { rows } = await client.query(`
      INSERT INTO decisions (
        id, organization_id, opportunity_id, decision_type, authorization_scope,
        authorized_capital_limit, decision_maker_user_id, decision_maker_role,
        underwriting_model_id, policy_version_id, referenced_document_version_ids,
        conditions, comments, reapproval_required, expires_at
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, FALSE, $14)
      RETURNING *
    `, [
      decisionId,
      organizationId,
      opportunityId,
      data.decisionType,
      scope,
      requestedCapital,
      actor.userId,
      actor.roleId,
      data.underwritingModelId || null,
      data.policyVersionId || null,
      JSON.stringify(data.referencedDocumentVersionIds || []),
      JSON.stringify(data.conditions || []),
      data.comments || null,
      data.expiresAt || null,
    ]);

    // Link supersession on prior decisions without erasing them
    for (const prior of priorRes.rows) {
      await client.query(`
        UPDATE decisions
        SET superseded_by_decision_id = $1
        WHERE id = $2
      `, [decisionId, prior.id]);

      await recordAuditEvent({
        organizationId,
        actorUserId: actor.userId,
        actorMembershipId: actor.membershipId,
        actorRole: actor.roleId,
        eventType: 'DECISION_SUPERSEDED',
        entityType: 'decision',
        entityId: prior.id,
        previousState: { supersededBy: null },
        newState: { supersededBy: decisionId },
        correlationId,
        relatedDecisionId: decisionId,
      }, client);
    }

    // Update opportunity's current decision_status
    await client.query(`
      UPDATE opportunities SET decision_status = $1, updated_at = NOW() WHERE id = $2
    `, [data.decisionType, opportunityId]);

    await recordAuditEvent({
      organizationId,
      actorUserId: actor.userId,
      actorMembershipId: actor.membershipId,
      actorRole: actor.roleId,
      eventType: 'DECISION_ISSUED',
      entityType: 'decision',
      entityId: decisionId,
      newState: {
        opportunityId,
        decisionType: data.decisionType,
        authorizationScope: scope,
        authorizedCapitalLimit: requestedCapital,
        underwritingModelId: data.underwritingModelId || null,
      },
      correlationId,
      relatedDecisionId: decisionId,
    }, client);

    return rows[0];
  });
}

async function listOpportunityDecisions(opportunityId, organizationId) {
  const oppRes = await query(
    `SELECT id FROM opportunities WHERE id = $1 AND organization_id = $2`,
    [opportunityId, organizationId]
  );
  if (!oppRes.rows[0]) return null;

  const { rows } = await query(`
    SELECT * FROM decisions
    WHERE opportunity_id = $1 AND organization_id = $2
    ORDER BY created_at DESC
  `, [opportunityId, organizationId]);
  return rows;
}

/**
 * Material Change Control:
 * Checks whether a newly created underwriting version shifts TDC beyond threshold (>5%)
 * relative to the active approval decision. Flags reapproval_required=true without erasing prior approval.
 */
async function flagMaterialChangeIfNeeded(client, opportunityId, organizationId, newResults, actor, correlationId) {
  const decTbl = await client.query(`SELECT to_regclass('public.decisions') AS t`);
  if (!decTbl.rows[0] || !decTbl.rows[0].t) return;

  const activeDecRes = await client.query(`
    SELECT d.*, um.results_json AS approved_results
    FROM decisions d
    LEFT JOIN underwriting_models um ON um.id = d.underwriting_model_id
    WHERE d.opportunity_id = $1
      AND d.organization_id = $2
      AND d.superseded_by_decision_id IS NULL
      AND d.decision_type IN ('GO', 'CONDITIONAL_GO', 'INVESTMENT_COMMITTEE_APPROVED')
    ORDER BY d.created_at DESC
    LIMIT 1
  `, [opportunityId, organizationId]);

  const activeDec = activeDecRes.rows[0];
  if (!activeDec || !activeDec.approved_results || !newResults) return;

  const oldTdc = Number(activeDec.approved_results.tdc || 0);
  const newTdc = Number(newResults.tdc || 0);
  if (oldTdc <= 0) return;

  const deltaPct = Math.abs(newTdc - oldTdc) / oldTdc;
  if (deltaPct > MATERIAL_CHANGE_TDC_THRESHOLD) {
    const reason = `Material TDC change detected: ${(deltaPct * 100).toFixed(1)}% shift ($${oldTdc.toLocaleString()} -> $${newTdc.toLocaleString()})`;
    await client.query(`
      UPDATE decisions
      SET reapproval_required = TRUE, reapproval_reason = $1
      WHERE id = $2
    `, [reason, activeDec.id]);

    await recordAuditEvent({
      organizationId,
      actorUserId: actor.userId,
      actorMembershipId: actor.membershipId,
      actorRole: actor.roleId,
      eventType: 'MATERIAL_CHANGE_DETECTED',
      entityType: 'decision',
      entityId: activeDec.id,
      previousState: { tdc: oldTdc, reapprovalRequired: false },
      newState: { tdc: newTdc, deltaPct: Number((deltaPct * 100).toFixed(2)), reapprovalRequired: true },
      correlationId,
      reason,
      relatedDecisionId: activeDec.id,
    }, client);
  }
}

/**
 * Controlled Opportunity -> Project Promotion (DI-6).
 * Validates formal approval, blocks stale/reapproval-required deals, blocks duplicate promotions,
 * creates Project + Capital Stack, and carries all uploaded Blueprints/Schematics into the Project.
 */
async function promoteOpportunityToProject(opportunityId, organizationId, { reason, actor, correlationId }) {
  return transaction(async (client) => {
    const oppRes = await client.query(
      `SELECT * FROM opportunities WHERE id = $1 AND organization_id = $2 FOR UPDATE`,
      [opportunityId, organizationId]
    );
    const opp = oppRes.rows[0];
    if (!opp) return null;

    if (opp.promoted_project_id) {
      const err = new Error(`Opportunity ${opportunityId} was already promoted to project ${opp.promoted_project_id}`);
      err.status = 409;
      throw err;
    }

    // Require an active, non-superseded formal approval with reapproval_required = FALSE
    const decRes = await client.query(`
      SELECT * FROM decisions
      WHERE opportunity_id = $1
        AND organization_id = $2
        AND superseded_by_decision_id IS NULL
      ORDER BY created_at DESC
      LIMIT 1
    `, [opportunityId, organizationId]);
    const latestDec = decRes.rows[0];

    if (!latestDec || !['GO', 'INVESTMENT_COMMITTEE_APPROVED'].includes(latestDec.decision_type)) {
      const err = new Error('Opportunity cannot be promoted without an active GO or INVESTMENT_COMMITTEE_APPROVED decision');
      err.status = 409;
      throw err;
    }

    if (latestDec.reapproval_required) {
      const err = new Error(`Promotion blocked: ${latestDec.reapproval_reason || 'Material change requires reapproval'}`);
      err.status = 409;
      throw err;
    }

    // Pull approved underwriting metrics if available
    let units = 0;
    let budget = 0;
    if (latestDec.underwriting_model_id) {
      const uwRes = await client.query(
        `SELECT results_json FROM underwriting_models WHERE id = $1`,
        [latestDec.underwriting_model_id]
      );
      if (uwRes.rows[0] && uwRes.rows[0].results_json) {
        units = Number(uwRes.rows[0].results_json.units || 0);
        budget = Number(uwRes.rows[0].results_json.tdc || 0);
      }
    }

    // Pull city/state from linked property if available
    let city = 'Las Vegas';
    if (opp.property_id) {
      const propRes = await client.query(`SELECT city FROM properties WHERE id = $1`, [opp.property_id]);
      if (propRes.rows[0] && propRes.rows[0].city) city = propRes.rows[0].city;
    }

    const projectId = `proj-${uuidv4()}`;
    const projRes = await client.query(`
      INSERT INTO projects (
        id, organization_id, name, type, units, affordable_units, budget,
        progress, phase, phase_label, status, city, program
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, 0, 1, 'Pre-Development & Financing', 'on-track', $8, $9)
      RETURNING *
    `, [
      projectId,
      organizationId,
      opp.name,
      opp.housing_concept || 'LIHTC Multifamily',
      units,
      units,
      budget,
      city,
      opp.housing_concept || 'LIHTC',
    ]);

    // Initialize linked Capital Stack for Project Execution
    const stackId = `cs-${uuidv4()}`;
    await client.query(`
      INSERT INTO capital_stacks (id, project_id, total_cost)
      VALUES ($1, $2, $3)
    `, [stackId, projectId, budget]);

    // Link source Opportunity to the new Project
    await client.query(`
      UPDATE opportunities
      SET promoted_project_id = $1, updated_at = NOW()
      WHERE id = $2
    `, [projectId, opportunityId]);

    // Carry all uploaded Blueprints / Schematics / Deal Documents into the Promoted Project!
    const assetsRes = await client.query(`
      UPDATE document_assets
      SET project_id = $1, updated_at = NOW()
      WHERE opportunity_id = $2 AND organization_id = $3
      RETURNING *
    `, [projectId, opportunityId, organizationId]);

    for (const asset of assetsRes.rows) {
      const docId = `doc-${uuidv4()}`;
      await client.query(`
        INSERT INTO documents (id, project_id, name, category, uploaded_by, date, type, icon)
        VALUES ($1, $2, $3, $4, $5, CURRENT_DATE, $6, '📐')
      `, [docId, projectId, asset.title, asset.category, actor.userId || 'System', asset.category]);
    }

    await recordAuditEvent({
      organizationId,
      actorUserId: actor.userId,
      actorMembershipId: actor.membershipId,
      actorRole: actor.roleId,
      eventType: 'PROJECT_CREATED_FROM_OPPORTUNITY',
      entityType: 'opportunity',
      entityId: opportunityId,
      previousState: { promotedProjectId: null },
      newState: {
        promotedProjectId: projectId,
        decisionId: latestDec.id,
        carriedDocumentCount: assetsRes.rows.length,
      },
      correlationId,
      reason: reason || 'Promoted from approved opportunity',
      relatedDecisionId: latestDec.id,
    }, client);

    return {
      project: projRes.rows[0],
      carriedDocumentsCount: assetsRes.rows.length,
      decisionId: latestDec.id,
    };
  });
}

module.exports = {
  upsertAuthorityRule,
  listAuthorityRules,
  issueDecision,
  listOpportunityDecisions,
  flagMaterialChangeIfNeeded,
  promoteOpportunityToProject,
};
