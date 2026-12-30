// ══════════════════════════════════════════════════════════════
// db/repositories/audit.repo.js
// Immutable Append-Only Audit & Event Ledger with Canonical SHA-256 Chain
// ══════════════════════════════════════════════════════════════

const crypto = require('crypto');
const { v4: uuidv4 } = require('uuid');
const { query } = require('../pool');

function runQuery(clientOrNull, sql, params) {
  return clientOrNull ? clientOrNull.query(sql, params) : query(sql, params);
}

/**
 * Deterministic canonical JSON serialization (recursively sorts keys)
 * so SHA-256 hashes match identically before and after PostgreSQL JSONB round-trip.
 */
function canonicalize(value) {
  if (value === null || value === undefined) return null;
  if (typeof value === 'string') {
    try {
      const parsed = JSON.parse(value);
      return canonicalize(parsed);
    } catch {
      return value;
    }
  }
  if (Array.isArray(value)) return value.map(canonicalize);
  if (typeof value === 'object') {
    const sorted = {};
    for (const key of Object.keys(value).sort()) {
      sorted[key] = canonicalize(value[key]);
    }
    return sorted;
  }
  return value;
}

function computeEventHash(prevHash, fields) {
  const canonical = JSON.stringify({
    prevHash: prevHash || 'GENESIS_V2',
    id: fields.id,
    organizationId: fields.organizationId,
    actorUserId: fields.actorUserId || null,
    actorRole: fields.actorRole || null,
    eventType: fields.eventType,
    entityType: fields.entityType,
    entityId: String(fields.entityId),
    previousState: canonicalize(fields.previousState),
    newState: canonicalize(fields.newState),
    reason: fields.reason || null,
    correlationId: fields.correlationId || null,
  });
  return 'v2:' + crypto.createHash('sha256').update(canonical).digest('hex').slice(0, 61);
}

/**
 * Append a structured, immutable, canonical SHA-256 hash-chained audit event.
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
  ipAddress = null,
}, client = null) {
  const id = `aud-${uuidv4()}`;
  const corrId = correlationId || `corr-${uuidv4()}`;

  let prevHash = 'GENESIS_V2';
  try {
    const prevRes = await runQuery(
      client,
      `SELECT event_hash FROM audit_events WHERE organization_id = $1 AND event_hash LIKE 'v2:%' ORDER BY created_at DESC, id DESC LIMIT 1`,
      [organizationId]
    );
    if (prevRes.rows[0]?.event_hash) {
      prevHash = prevRes.rows[0].event_hash;
    }
  } catch {
    prevHash = 'GENESIS_V2';
  }

  const prevJson = previousState === null ? null : JSON.stringify(canonicalize(previousState));
  const newJson = newState === null ? null : JSON.stringify(canonicalize(newState));

  const eventHash = computeEventHash(prevHash, {
    id,
    organizationId,
    actorUserId,
    actorRole,
    eventType,
    entityType,
    entityId,
    previousState,
    newState,
    reason,
    correlationId: corrId,
  });

  const { rows } = await runQuery(client, `
    INSERT INTO audit_events (
      id, organization_id, actor_user_id, actor_membership_id, actor_role,
      event_type, entity_type, entity_id, previous_state, new_state,
      correlation_id, reason, related_decision_id, prev_hash, event_hash, ip_address
    )
    VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16)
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
    prevJson,
    newJson,
    corrId,
    reason,
    relatedDecisionId,
    prevHash,
    eventHash,
    ipAddress || null,
  ]);

  return rows[0];
}

/**
 * List tenant-scoped audit events with optional filtering + actor email lookup.
 */
async function listAuditEvents(organizationId, filters = {}) {
  const conditions = ['a.organization_id = $1'];
  const params = [organizationId];
  let idx = 2;

  if (filters.entityType) {
    conditions.push(`a.entity_type = $${idx++}`);
    params.push(filters.entityType);
  }
  if (filters.entityId) {
    conditions.push(`a.entity_id = $${idx++}`);
    params.push(String(filters.entityId));
  }
  if (filters.eventType) {
    conditions.push(`a.event_type = $${idx++}`);
    params.push(filters.eventType);
  }

  const limit = Math.min(Math.max(Number(filters.limit) || 100, 1), 500);
  params.push(limit);

  const { rows } = await query(`
    SELECT a.*,
           u.name  AS actor_name,
           u.email AS actor_email
    FROM audit_events a
    LEFT JOIN users u ON u.id = a.actor_user_id
    WHERE ${conditions.join(' AND ')}
    ORDER BY a.created_at DESC, a.id DESC
    LIMIT $${idx}
  `, params);

  return rows;
}

/**
 * Verify canonical SHA-256 chain integrity across all v2 hash-chained events for a tenant.
 */
async function verifyAuditChain(organizationId) {
  const { rows } = await query(`
    SELECT id, organization_id, actor_user_id, actor_role, event_type, entity_type, entity_id,
           previous_state, new_state, reason, correlation_id, prev_hash, event_hash, created_at
    FROM audit_events
    WHERE organization_id = $1 AND event_hash LIKE 'v2:%'
    ORDER BY created_at ASC, id ASC
  `, [organizationId]);

  let brokenAt = null;
  let expectedPrev = 'GENESIS_V2';

  for (const row of rows) {
    if (row.prev_hash !== expectedPrev) {
      brokenAt = row.id;
      break;
    }
    const recomputed = computeEventHash(row.prev_hash, {
      id: row.id,
      organizationId: row.organization_id,
      actorUserId: row.actor_user_id,
      actorRole: row.actor_role,
      eventType: row.event_type,
      entityType: row.entity_type,
      entityId: row.entity_id,
      previousState: row.previous_state,
      newState: row.new_state,
      reason: row.reason,
      correlationId: row.correlation_id,
    });
    if (recomputed !== row.event_hash) {
      brokenAt = row.id;
      break;
    }
    expectedPrev = row.event_hash;
  }

  return {
    verified: brokenAt === null,
    chainedCount: rows.length,
    brokenAt,
    latestHash: rows.length > 0 ? rows[rows.length - 1].event_hash : null,
  };
}

module.exports = {
  recordAuditEvent,
  listAuditEvents,
  verifyAuditChain,
};
