// ══════════════════════════════════════════════════════════════
// db/repositories/audit.repo.js
// Immutable Append-Only Audit & Event Ledger
// ══════════════════════════════════════════════════════════════

const { v4: uuidv4 } = require('uuid');
const { query } = require('../pool');

function runQuery(clientOrNull, sql, params) {
  return clientOrNull ? clientOrNull.query(sql, params) : query(sql, params);
}

/**
 * Append a structured, immutable audit event.
 * Never updates or deletes existing rows (enforced by PostgreSQL triggers).
 */
async function recordAuditEvent({
  organizationId,
  actorUserId = null,
  actorMembershipId = null,
  actorRole = null,
  eventType,
  entityType,
  entityId,
  previousState = null,
  newState = null,
  correlationId = null,
  reason = null,
  relatedDecisionId = null,
}, client = null) {
  const id = `aud-${uuidv4()}`;
  const corrId = correlationId || `corr-${uuidv4()}`;

  const { rows } = await runQuery(client, `
    INSERT INTO audit_events (
      id, organization_id, actor_user_id, actor_membership_id, actor_role,
      event_type, entity_type, entity_id, previous_state, new_state,
      correlation_id, reason, related_decision_id
    )
    VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
    RETURNING *
  `, [
    id,
    organizationId,
    actorUserId,
    actorMembershipId,
    actorRole,
    eventType,
    entityType,
    String(entityId),
    previousState === null ? null : JSON.stringify(previousState),
    newState === null ? null : JSON.stringify(newState),
    corrId,
    reason,
    relatedDecisionId,
  ]);

  return rows[0];
}

/**
 * List tenant-scoped audit events with optional filtering.
 */
async function listAuditEvents(organizationId, filters = {}) {
  const conditions = ['organization_id = $1'];
  const params = [organizationId];
  let idx = 2;

  if (filters.entityType) {
    conditions.push(`entity_type = $${idx++}`);
    params.push(filters.entityType);
  }
  if (filters.entityId) {
    conditions.push(`entity_id = $${idx++}`);
    params.push(String(filters.entityId));
  }
  if (filters.eventType) {
    conditions.push(`event_type = $${idx++}`);
    params.push(filters.eventType);
  }

  const limit = Math.min(Math.max(Number(filters.limit) || 100, 1), 500);
  params.push(limit);

  const { rows } = await query(`
    SELECT *
    FROM audit_events
    WHERE ${conditions.join(' AND ')}
    ORDER BY created_at DESC
    LIMIT $${idx}
  `, params);

  return rows;
}

module.exports = {
  recordAuditEvent,
  listAuditEvents,
};
