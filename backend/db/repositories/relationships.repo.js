// ══════════════════════════════════════════════════════════════
// db/repositories/relationships.repo.js
// First-class External Organizations & Contacts
// ══════════════════════════════════════════════════════════════

const { v4: uuidv4 } = require('uuid');
const { query, transaction } = require('../pool');
const { recordAuditEvent } = require('./audit.repo');

async function createExternalOrganization(organizationId, data, actor, correlationId) {
  return transaction(async (client) => {
    const id = `eorg-${uuidv4()}`;
    const { rows } = await client.query(`
      INSERT INTO external_organizations (
        id, organization_id, name, entity_type, city, state,
        relationship_lead, relationship_status, notes, tags, created_by
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
      RETURNING *
    `, [
      id,
      organizationId,
      data.name,
      data.entityType || 'Partner',
      data.city || null,
      data.state || null,
      data.relationshipLead || null,
      data.relationshipStatus || 'Prospective',
      data.notes || null,
      JSON.stringify(data.tags || []),
      actor.userId,
    ]);

    await recordAuditEvent({
      organizationId,
      actorUserId: actor.userId,
      actorMembershipId: actor.membershipId,
      actorRole: actor.roleId,
      eventType: 'EXTERNAL_ORGANIZATION_CREATED',
      entityType: 'external_organization',
      entityId: id,
      newState: rows[0],
      correlationId,
    }, client);

    return rows[0];
  });
}

async function listExternalOrganizations(organizationId) {
  const { rows } = await query(`
    SELECT * FROM external_organizations
    WHERE organization_id = $1
    ORDER BY created_at DESC
  `, [organizationId]);
  return rows;
}

async function getExternalOrganizationById(id, organizationId) {
  const { rows } = await query(`
    SELECT * FROM external_organizations
    WHERE id = $1 AND organization_id = $2
  `, [id, organizationId]);
  if (!rows[0]) return null;

  const contactsRes = await query(`
    SELECT * FROM contacts
    WHERE external_organization_id = $1 AND organization_id = $2
    ORDER BY created_at ASC
  `, [id, organizationId]);

  return { ...rows[0], contacts: contactsRes.rows };
}

async function createContact(organizationId, data, actor, correlationId) {
  return transaction(async (client) => {
    if (data.externalOrganizationId) {
      const check = await client.query(
        `SELECT id FROM external_organizations WHERE id = $1 AND organization_id = $2`,
        [data.externalOrganizationId, organizationId]
      );
      if (!check.rows[0]) {
        const err = new Error('External organization not found');
        err.status = 404;
        throw err;
      }
    }

    const id = `con-${uuidv4()}`;
    const { rows } = await client.query(`
      INSERT INTO contacts (
        id, organization_id, external_organization_id, name, title, email, phone, notes, created_by
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
      RETURNING *
    `, [
      id,
      organizationId,
      data.externalOrganizationId || null,
      data.name,
      data.title || null,
      data.email || null,
      data.phone || null,
      data.notes || null,
      actor.userId,
    ]);

    await recordAuditEvent({
      organizationId,
      actorUserId: actor.userId,
      actorMembershipId: actor.membershipId,
      actorRole: actor.roleId,
      eventType: 'CONTACT_CREATED',
      entityType: 'contact',
      entityId: id,
      newState: rows[0],
      correlationId,
    }, client);

    return rows[0];
  });
}

async function listContacts(organizationId, externalOrganizationId = null) {
  if (externalOrganizationId) {
    const { rows } = await query(`
      SELECT * FROM contacts
      WHERE organization_id = $1 AND external_organization_id = $2
      ORDER BY created_at DESC
    `, [organizationId, externalOrganizationId]);
    return rows;
  }
  const { rows } = await query(`
    SELECT * FROM contacts
    WHERE organization_id = $1
    ORDER BY created_at DESC
  `, [organizationId]);
  return rows;
}

module.exports = {
  createExternalOrganization,
  listExternalOrganizations,
  getExternalOrganizationById,
  createContact,
  listContacts,
};
