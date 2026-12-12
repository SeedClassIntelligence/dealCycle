// ══════════════════════════════════════════════════════════════
// db/repositories/underwriting.repo.js
// Versioned Underwriting Models, Committed Sources & Gate Evals
// ══════════════════════════════════════════════════════════════

const crypto = require('crypto');
const { v4: uuidv4 } = require('uuid');
const { query, transaction } = require('../pool');
const { recordAuditEvent } = require('./audit.repo');
const { getActivePolicyVersion } = require('./governance.repo');
const { flagMaterialChangeIfNeeded } = require('./decisions.repo');
const {
  calculateFeasibility,
  runCompletenessAudit,
  evaluateGate,
} = require('../../services/feasibilityEngine');

function checksumOf(obj) {
  return crypto.createHash('sha256').update(JSON.stringify(obj || {})).digest('hex');
}

function sumCommittedSources(sources = []) {
  return (sources || []).reduce((acc, s) => {
    if (s.status === 'COMMITTED' || s.status === 'FUNDED') {
      return acc + Number(s.committedAmount ?? s.committed_amount ?? 0);
    }
    return acc;
  }, 0);
}

async function createUnderwritingModel(opportunityId, organizationId, { label, inputs, metadata = {}, sources = [], policyVersionId = null, actor, correlationId }) {
  return transaction(async (client) => {
    const oppRes = await client.query(
      `SELECT id FROM opportunities WHERE id = $1 AND organization_id = $2`,
      [opportunityId, organizationId]
    );
    if (!oppRes.rows[0]) return null;

    const committedSum = sumCommittedSources(sources);
    const results = calculateFeasibility(inputs, committedSum);
    const completeness = runCompletenessAudit(inputs, metadata, results, sources);

    const maxRes = await client.query(
      `SELECT COALESCE(MAX(version_number), 0) AS max_ver FROM underwriting_models WHERE opportunity_id = $1`,
      [opportunityId]
    );
    const nextVer = Number(maxRes.rows[0].max_ver) + 1;
    const modelId = `uwm-${uuidv4()}`;
    const checksum = checksumOf({ inputs, metadata, results });

    const { rows } = await client.query(`
      INSERT INTO underwriting_models (
        id, organization_id, opportunity_id, version_number, label, status,
        inputs_json, metadata_json, results_json, completeness_json,
        policy_version_id, checksum, created_by
      )
      VALUES ($1, $2, $3, $4, $5, 'DRAFT', $6, $7, $8, $9, $10, $11, $12)
      RETURNING *
    `, [
      modelId,
      organizationId,
      opportunityId,
      nextVer,
      label || `Underwriting v${nextVer}`,
      JSON.stringify(inputs),
      JSON.stringify(metadata),
      JSON.stringify(results),
      JSON.stringify(completeness),
      policyVersionId,
      checksum,
      actor.userId,
    ]);

    const savedSources = [];
    for (const src of sources) {
      const srcId = `uws-${uuidv4()}`;
      const sRes = await client.query(`
        INSERT INTO underwriting_sources (
          id, organization_id, underwriting_model_id, source_type, name,
          requested_amount, anticipated_amount, committed_amount, funded_amount,
          status, counterparty, expires_at
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
        RETURNING *
      `, [
        srcId,
        organizationId,
        modelId,
        src.sourceType || 'Other',
        src.name || 'Unnamed Source',
        Number(src.requestedAmount || 0),
        Number(src.anticipatedAmount || 0),
        Number(src.committedAmount || 0),
        Number(src.fundedAmount || 0),
        src.status || 'REQUESTED',
        src.counterparty || null,
        src.expiresAt || null,
      ]);
      savedSources.push(sRes.rows[0]);
    }

    await recordAuditEvent({
      organizationId,
      actorUserId: actor.userId,
      actorMembershipId: actor.membershipId,
      actorRole: actor.roleId,
      eventType: 'UNDERWRITING_VERSION_CREATED',
      entityType: 'underwriting_model',
      entityId: modelId,
      newState: { opportunityId, versionNumber: nextVer, tdc: results.tdc, gapAfter: results.gapAfter },
      correlationId,
    }, client);

    await flagMaterialChangeIfNeeded(client, opportunityId, organizationId, results, actor, correlationId);

    return { model: rows[0], sources: savedSources };
  });
}

async function getUnderwritingModelById(id, organizationId) {
  const { rows } = await query(
    `SELECT * FROM underwriting_models WHERE id = $1 AND organization_id = $2`,
    [id, organizationId]
  );
  if (!rows[0]) return null;
  const srcRes = await query(
    `SELECT * FROM underwriting_sources WHERE underwriting_model_id = $1 ORDER BY created_at ASC`,
    [id]
  );
  return { model: rows[0], sources: srcRes.rows };
}

async function updateUnderwritingModel(id, organizationId, { label, inputs, metadata, actor, correlationId }) {
  return transaction(async (client) => {
    const { rows } = await client.query(
      `SELECT * FROM underwriting_models WHERE id = $1 AND organization_id = $2 FOR UPDATE`,
      [id, organizationId]
    );
    const existing = rows[0];
    if (!existing) return null;

    if (existing.status !== 'DRAFT') {
      const err = new Error(`Underwriting model ${id} is ${existing.status} and immutable. Create a new version instead.`);
      err.status = 409;
      throw err;
    }

    const srcRes = await client.query(
      `SELECT * FROM underwriting_sources WHERE underwriting_model_id = $1`,
      [id]
    );
    const nextInputs = inputs !== undefined ? inputs : existing.inputs_json;
    const nextMetadata = metadata !== undefined ? metadata : existing.metadata_json;
    const results = calculateFeasibility(nextInputs, sumCommittedSources(srcRes.rows));
    const completeness = runCompletenessAudit(nextInputs, nextMetadata, results, srcRes.rows);
    const checksum = checksumOf({ inputs: nextInputs, metadata: nextMetadata, results });

    const updated = await client.query(`
      UPDATE underwriting_models
      SET label = COALESCE($1, label),
          inputs_json = $2,
          metadata_json = $3,
          results_json = $4,
          completeness_json = $5,
          checksum = $6,
          updated_at = NOW()
      WHERE id = $7 AND organization_id = $8
      RETURNING *
    `, [
      label || null,
      JSON.stringify(nextInputs),
      JSON.stringify(nextMetadata),
      JSON.stringify(results),
      JSON.stringify(completeness),
      checksum,
      id,
      organizationId,
    ]);

    await recordAuditEvent({
      organizationId,
      actorUserId: actor.userId,
      actorMembershipId: actor.membershipId,
      actorRole: actor.roleId,
      eventType: 'UNDERWRITING_DRAFT_UPDATED',
      entityType: 'underwriting_model',
      entityId: id,
      previousState: { checksum: existing.checksum },
      newState: { checksum },
      correlationId,
    }, client);

    return updated.rows[0];
  });
}

async function submitUnderwritingModel(id, organizationId, { actor, correlationId }) {
  return transaction(async (client) => {
    const { rows } = await client.query(
      `SELECT * FROM underwriting_models WHERE id = $1 AND organization_id = $2 FOR UPDATE`,
      [id, organizationId]
    );
    const existing = rows[0];
    if (!existing) return null;

    if (existing.status !== 'DRAFT') {
      const err = new Error(`Underwriting model ${id} is already ${existing.status}`);
      err.status = 409;
      throw err;
    }

    const srcRes = await client.query(
      `SELECT * FROM underwriting_sources WHERE underwriting_model_id = $1`,
      [id]
    );
    const results = calculateFeasibility(existing.inputs_json, sumCommittedSources(srcRes.rows));
    const completeness = runCompletenessAudit(existing.inputs_json, existing.metadata_json, results, srcRes.rows);

    if (!completeness.complete) {
      const err = new Error('Underwriting submission blocked by completeness audit');
      err.status = 422;
      err.missingItems = completeness.missingItems;
      throw err;
    }

    const updated = await client.query(`
      UPDATE underwriting_models
      SET status = 'SUBMITTED',
          results_json = $1,
          completeness_json = $2,
          submitted_by = $3,
          submitted_at = NOW(),
          updated_at = NOW()
      WHERE id = $4 AND organization_id = $5
      RETURNING *
    `, [JSON.stringify(results), JSON.stringify(completeness), actor.userId, id, organizationId]);

    await recordAuditEvent({
      organizationId,
      actorUserId: actor.userId,
      actorMembershipId: actor.membershipId,
      actorRole: actor.roleId,
      eventType: 'UNDERWRITING_SUBMITTED',
      entityType: 'underwriting_model',
      entityId: id,
      previousState: { status: 'DRAFT' },
      newState: { status: 'SUBMITTED', checksum: existing.checksum, gapAfterCommittedOnly: results.gapAfterCommittedOnly },
      correlationId,
    }, client);

    return updated.rows[0];
  });
}

async function runOpportunityGateEvaluation(opportunityId, organizationId, { gateCode, policyProfileId, underwritingInputs, metadata = {}, actor, correlationId }) {
  return transaction(async (client) => {
    const oppRes = await client.query(
      `SELECT id FROM opportunities WHERE id = $1 AND organization_id = $2`,
      [opportunityId, organizationId]
    );
    if (!oppRes.rows[0]) return null;

    const policyVersion = policyProfileId
      ? await getActivePolicyVersion(policyProfileId, organizationId)
      : null;

    const results = calculateFeasibility(underwritingInputs);
    const evalOut = evaluateGate({
      gateCode,
      policyVersion,
      inputs: underwritingInputs,
      metadata,
      results,
    });

    const id = `gev-${uuidv4()}`;
    const { rows } = await client.query(`
      INSERT INTO gate_evaluations (
        id, organization_id, opportunity_id, gate_code, policy_version_id,
        status, rules_passed, rules_failed, warnings, missing_information, hard_vetoes, evaluated_by
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
      RETURNING *
    `, [
      id,
      organizationId,
      opportunityId,
      gateCode,
      evalOut.policyVersionId,
      evalOut.status,
      JSON.stringify(evalOut.rulesPassed),
      JSON.stringify(evalOut.rulesFailed),
      JSON.stringify(evalOut.warnings),
      JSON.stringify(evalOut.missingInformation),
      JSON.stringify(evalOut.hardVetoes),
      actor.userId,
    ]);

    await recordAuditEvent({
      organizationId,
      actorUserId: actor.userId,
      actorMembershipId: actor.membershipId,
      actorRole: actor.roleId,
      eventType: 'GATE_EVALUATED',
      entityType: 'opportunity',
      entityId: opportunityId,
      newState: { evaluationId: id, gateCode, status: evalOut.status, hardVetoes: evalOut.hardVetoes },
      correlationId,
    }, client);

    return rows[0];
  });
}

module.exports = {
  createUnderwritingModel,
  getUnderwritingModelById,
  updateUnderwritingModel,
  submitUnderwritingModel,
  runOpportunityGateEvaluation,
};
