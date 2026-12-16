// ══════════════════════════════════════════════════════════════
// db/repositories/agreements.repo.js
// Reusable Agreement Templates, Per-Deal Tailoring, & Multi-Party Signing
// ══════════════════════════════════════════════════════════════

const crypto = require('crypto');
const { v4: uuidv4 } = require('uuid');
const { query, transaction } = require('../pool');
const { recordAuditEvent } = require('./audit.repo');
const { validateStateTransition, recordStateTransition } = require('./governance.repo');

function renderTemplate(templateBody, variables = {}) {
  return String(templateBody || '').replace(/\{\{\s*([a-zA-Z0-9_.-]+)\s*\}\}/g, (_, key) => {
    return variables[key] !== undefined && variables[key] !== null ? String(variables[key]) : `{{${key}}}`;
  });
}

function sha256(text) {
  return crypto.createHash('sha256').update(String(text)).digest('hex');
}

async function createTemplate(organizationId, data, actor, correlationId) {
  return transaction(async (client) => {
    const id = `atpl-${uuidv4()}`;
    const { rows } = await client.query(`
      INSERT INTO agreement_templates (
        id, organization_id, code, name, agreement_type, unlocks_deal_room, body_template, created_by
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
      RETURNING *
    `, [
      id,
      organizationId,
      data.code,
      data.name,
      data.agreementType || 'GENERAL',
      Boolean(data.unlocksDealRoom),
      data.bodyTemplate,
      actor.userId,
    ]);

    await recordAuditEvent({
      organizationId,
      actorUserId: actor.userId,
      actorMembershipId: actor.membershipId,
      actorRole: actor.roleId,
      eventType: 'AGREEMENT_TEMPLATE_CREATED',
      entityType: 'agreement_template',
      entityId: id,
      newState: { code: data.code, name: data.name, agreementType: rows[0].agreement_type },
      correlationId,
    }, client);

    return rows[0];
  });
}

async function listTemplates(organizationId) {
  const { rows } = await query(
    `SELECT * FROM agreement_templates WHERE organization_id = $1 ORDER BY created_at DESC`,
    [organizationId]
  );
  return rows;
}

async function createDealAgreement(opportunityId, organizationId, data, actor, correlationId) {
  return transaction(async (client) => {
    const oppRes = await client.query(
      `SELECT * FROM opportunities WHERE id = $1 AND organization_id = $2`,
      [opportunityId, organizationId]
    );
    if (!oppRes.rows[0]) return null;

    let bodyTemplate = data.bodyTemplate || '';
    let agreementType = data.agreementType || 'GENERAL';
    let unlocksDealRoom = Boolean(data.unlocksDealRoom);
    let templateId = null;

    if (data.templateId) {
      const tplRes = await client.query(
        `SELECT * FROM agreement_templates WHERE id = $1 AND organization_id = $2`,
        [data.templateId, organizationId]
      );
      if (!tplRes.rows[0]) {
        const err = new Error('Agreement template not found');
        err.status = 404;
        throw err;
      }
      templateId = tplRes.rows[0].id;
      bodyTemplate = data.bodyTemplate || tplRes.rows[0].body_template;
      agreementType = data.agreementType || tplRes.rows[0].agreement_type;
      unlocksDealRoom = data.unlocksDealRoom !== undefined ? Boolean(data.unlocksDealRoom) : tplRes.rows[0].unlocks_deal_room;
    }

    const variables = data.variables || {};
    const renderedBody = renderTemplate(bodyTemplate, variables);
    const checksum = sha256(renderedBody);
    const id = `dagr-${uuidv4()}`;

    const agrRes = await client.query(`
      INSERT INTO deal_agreements (
        id, organization_id, opportunity_id, template_id, title, agreement_type,
        unlocks_deal_room, variables_json, rendered_body, checksum, status, created_by
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, 'DRAFT', $11)
      RETURNING *
    `, [
      id,
      organizationId,
      opportunityId,
      templateId,
      data.title,
      agreementType,
      unlocksDealRoom,
      JSON.stringify(variables),
      renderedBody,
      checksum,
      actor.userId,
    ]);

    const partyIds = Array.isArray(data.partyIds) ? data.partyIds : [];
    const signatures = [];
    for (const partyId of partyIds) {
      const pRes = await client.query(
        `SELECT * FROM opportunity_parties WHERE id = $1 AND opportunity_id = $2 AND organization_id = $3`,
        [partyId, opportunityId, organizationId]
      );
      if (!pRes.rows[0]) {
        const err = new Error(`Opportunity party ${partyId} not found on this deal`);
        err.status = 404;
        throw err;
      }
      const sigId = `sig-${uuidv4()}`;
      const sRes = await client.query(`
        INSERT INTO agreement_signatures (
          id, organization_id, deal_agreement_id, opportunity_party_id, signer_name, signer_email, status
        )
        VALUES ($1, $2, $3, $4, $5, $6, 'PENDING')
        RETURNING *
      `, [sigId, organizationId, id, partyId, pRes.rows[0].signer_name, pRes.rows[0].signer_email]);
      signatures.push(sRes.rows[0]);
    }

    await recordAuditEvent({
      organizationId,
      actorUserId: actor.userId,
      actorMembershipId: actor.membershipId,
      actorRole: actor.roleId,
      eventType: 'DEAL_AGREEMENT_CREATED',
      entityType: 'deal_agreement',
      entityId: id,
      newState: { opportunityId, title: data.title, checksum, signerCount: signatures.length },
      correlationId,
    }, client);

    return { agreement: agrRes.rows[0], signatures };
  });
}

async function getDealAgreementById(id, organizationId) {
  const { rows } = await query(
    `SELECT * FROM deal_agreements WHERE id = $1 AND organization_id = $2`,
    [id, organizationId]
  );
  if (!rows[0]) return null;

  const sigRes = await query(
    `SELECT * FROM agreement_signatures WHERE deal_agreement_id = $1 AND organization_id = $2 ORDER BY created_at ASC`,
    [id, organizationId]
  );
  return { agreement: rows[0], signatures: sigRes.rows };
}

async function updateDealAgreement(id, organizationId, data, actor, correlationId) {
  return transaction(async (client) => {
    const { rows } = await client.query(
      `SELECT * FROM deal_agreements WHERE id = $1 AND organization_id = $2 FOR UPDATE`,
      [id, organizationId]
    );
    const existing = rows[0];
    if (!existing) return null;

    if (existing.status !== 'DRAFT') {
      const err = new Error(`Agreement ${id} is ${existing.status} and cannot be modified.`);
      err.status = 409;
      throw err;
    }

    const nextBody = data.renderedBody !== undefined ? data.renderedBody : existing.rendered_body;
    const nextChecksum = sha256(nextBody);
    const updated = await client.query(`
      UPDATE deal_agreements
      SET title = COALESCE($1, title),
          rendered_body = $2,
          checksum = $3,
          updated_at = NOW()
      WHERE id = $4 AND organization_id = $5
      RETURNING *
    `, [data.title || null, nextBody, nextChecksum, id, organizationId]);

    await recordAuditEvent({
      organizationId,
      actorUserId: actor.userId,
      actorMembershipId: actor.membershipId,
      actorRole: actor.roleId,
      eventType: 'DEAL_AGREEMENT_UPDATED',
      entityType: 'deal_agreement',
      entityId: id,
      previousState: { checksum: existing.checksum },
      newState: { checksum: nextChecksum },
      correlationId,
    }, client);

    return updated.rows[0];
  });
}

async function sendDealAgreement(id, organizationId, { reason, actor, correlationId }) {
  return transaction(async (client) => {
    const { rows } = await client.query(
      `SELECT * FROM deal_agreements WHERE id = $1 AND organization_id = $2 FOR UPDATE`,
      [id, organizationId]
    );
    const existing = rows[0];
    if (!existing) return null;

    const check = validateStateTransition('agreement', existing.status, 'SENT');
    if (!check.valid) {
      const err = new Error(check.error);
      err.status = 409;
      throw err;
    }

    const updated = await client.query(`
      UPDATE deal_agreements
      SET status = 'SENT', sent_at = NOW(), updated_at = NOW()
      WHERE id = $1 AND organization_id = $2
      RETURNING *
    `, [id, organizationId]);

    await recordStateTransition({
      organizationId,
      entityType: 'agreement',
      entityId: id,
      fromState: existing.status,
      toState: 'SENT',
      actorUserId: actor.userId,
      actorMembershipId: actor.membershipId,
      actorRole: actor.roleId,
      reason: reason || 'Sent for multi-party signature',
      correlationId,
    }, client);

    await recordAuditEvent({
      organizationId,
      actorUserId: actor.userId,
      actorMembershipId: actor.membershipId,
      actorRole: actor.roleId,
      eventType: 'DEAL_AGREEMENT_SENT',
      entityType: 'deal_agreement',
      entityId: id,
      previousState: { status: existing.status },
      newState: { status: 'SENT', checksum: existing.checksum },
      correlationId,
      reason: reason || null,
    }, client);

    return updated.rows[0];
  });
}

async function signDealAgreement(id, organizationId, { signatureId, typedName, consentAccepted, signerIp, actor, correlationId }) {
  return transaction(async (client) => {
    const agrRes = await client.query(
      `SELECT * FROM deal_agreements WHERE id = $1 AND organization_id = $2 FOR UPDATE`,
      [id, organizationId]
    );
    const agreement = agrRes.rows[0];
    if (!agreement) return null;

    if (!['SENT', 'PARTIALLY_SIGNED'].includes(agreement.status)) {
      const err = new Error(`Agreement ${id} is ${agreement.status} and cannot accept signatures.`);
      err.status = 409;
      throw err;
    }

    if (!consentAccepted || !typedName) {
      const err = new Error('typedName and consentAccepted=true are required to execute a signature');
      err.status = 400;
      throw err;
    }

    const sigRes = await client.query(
      `SELECT * FROM agreement_signatures WHERE id = $1 AND deal_agreement_id = $2 AND organization_id = $3 FOR UPDATE`,
      [signatureId, id, organizationId]
    );
    const sig = sigRes.rows[0];
    if (!sig) {
      const err = new Error('Required signer record not found on this agreement');
      err.status = 404;
      throw err;
    }

    if (sig.status !== 'PENDING') {
      const err = new Error(`Signature ${signatureId} is already ${sig.status}`);
      err.status = 409;
      throw err;
    }

    const signedAtIso = new Date().toISOString();
    const signatureHash = sha256(`${agreement.checksum}|${sig.id}|${typedName}|${signedAtIso}|${signerIp || ''}`);

    const updatedSig = await client.query(`
      UPDATE agreement_signatures
      SET status = 'SIGNED',
          typed_name = $1,
          consent_accepted = TRUE,
          signed_at = $2,
          signer_ip = $3,
          signature_hash = $4
      WHERE id = $5
      RETURNING *
    `, [typedName, signedAtIso, signerIp || '127.0.0.1', signatureHash, signatureId]);

    const allSigsRes = await client.query(
      `SELECT * FROM agreement_signatures WHERE deal_agreement_id = $1`,
      [id]
    );
    const allSigned = allSigsRes.rows.length > 0 && allSigsRes.rows.every(s => s.status === 'SIGNED');
    const nextStatus = allSigned ? 'EXECUTED' : 'PARTIALLY_SIGNED';

    const updatedAgr = await client.query(`
      UPDATE deal_agreements
      SET status = $1::varchar,
          executed_at = CASE WHEN $1::varchar = 'EXECUTED' THEN NOW() ELSE executed_at END,
          updated_at = NOW()
      WHERE id = $2
      RETURNING *
    `, [nextStatus, id]);

    await recordStateTransition({
      organizationId,
      entityType: 'agreement',
      entityId: id,
      fromState: agreement.status,
      toState: nextStatus,
      actorUserId: actor.userId,
      actorMembershipId: actor.membershipId,
      actorRole: actor.roleId,
      reason: `Signed by ${typedName}`,
      correlationId,
    }, client);

    // If this agreement unlocks the deal room and is now EXECUTED, upgrade EXTERNAL_PENDING_NDA -> EXTERNAL_ACTIVE
    if (nextStatus === 'EXECUTED' && agreement.unlocks_deal_room) {
      const partyIds = allSigsRes.rows.map(s => s.opportunity_party_id);
      await client.query(`
        UPDATE opportunity_parties
        SET access_level = 'EXTERNAL_ACTIVE', updated_at = NOW()
        WHERE id = ANY($1::varchar[])
          AND organization_id = $2
          AND access_level = 'EXTERNAL_PENDING_NDA'
      `, [partyIds, organizationId]);
    }

    await recordAuditEvent({
      organizationId,
      actorUserId: actor.userId,
      actorMembershipId: actor.membershipId,
      actorRole: actor.roleId,
      eventType: nextStatus === 'EXECUTED' ? 'DEAL_AGREEMENT_EXECUTED' : 'DEAL_AGREEMENT_SIGNED',
      entityType: 'deal_agreement',
      entityId: id,
      previousState: { status: agreement.status },
      newState: { status: nextStatus, signatureId, signatureHash },
      correlationId,
    }, client);

    return { agreement: updatedAgr.rows[0], signature: updatedSig.rows[0], signatures: allSigsRes.rows };
  });
}

module.exports = {
  createTemplate,
  listTemplates,
  createDealAgreement,
  getDealAgreementById,
  updateDealAgreement,
  sendDealAgreement,
  signDealAgreement,
};
