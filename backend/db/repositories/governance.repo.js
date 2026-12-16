// ══════════════════════════════════════════════════════════════
// db/repositories/governance.repo.js
// Governed State Machines, Immutable Versioning, & Policy Engine
// ══════════════════════════════════════════════════════════════

const crypto = require('crypto');
const { v4: uuidv4 } = require('uuid');
const { query, transaction } = require('../pool');
const { recordAuditEvent } = require('./audit.repo');

// ── GOVERNED STATE MACHINES ───────────────────────────────────
// Explicit allowed transitions per domain entity.
// Prevents arbitrary status strings and records every transition.
const STATE_MACHINES = {
  task: {
    states: ['not-started', 'in-progress', 'blocked', 'complete'],
    transitions: {
      'not-started': ['in-progress', 'blocked', 'complete'],
      'in-progress': ['blocked', 'complete', 'not-started'],
      'blocked': ['not-started', 'in-progress', 'complete'],
      'complete': ['in-progress'],
    },
  },
  permit: {
    states: ['not-submitted', 'submitted', 'corrections', 'approved', 'expired'],
    transitions: {
      'not-submitted': ['submitted'],
      'submitted': ['corrections', 'approved'],
      'corrections': ['submitted', 'approved'],
      'approved': ['expired'],
      'expired': ['submitted'],
    },
  },
  version: {
    states: ['DRAFT', 'SUBMITTED', 'LOCKED', 'SUPERSEDED'],
    transitions: {
      'DRAFT': ['SUBMITTED', 'LOCKED'],
      'SUBMITTED': ['LOCKED', 'SUPERSEDED'],
      'LOCKED': ['SUPERSEDED'],
      'SUPERSEDED': [],
    },
  },
  policy: {
    states: ['DRAFT', 'ACTIVE', 'SUPERSEDED'],
    transitions: {
      'DRAFT': ['ACTIVE'],
      'ACTIVE': ['SUPERSEDED'],
      'SUPERSEDED': [],
    },
  },
  opportunity: {
    states: [
      'lead', 'intake', 'initial_screen', 'site_qualification',
      'preliminary_underwriting', 'due_diligence', 'site_control',
      'full_underwriting', 'investment_committee', 'financing',
      'closing', 'development', 'declined', 'no_go', 'completed',
    ],
    transitions: {
      'lead': ['intake', 'declined', 'no_go'],
      'intake': ['initial_screen', 'declined', 'no_go'],
      'initial_screen': ['site_qualification', 'intake', 'declined', 'no_go'],
      'site_qualification': ['preliminary_underwriting', 'initial_screen', 'declined', 'no_go'],
      'preliminary_underwriting': ['due_diligence', 'site_qualification', 'declined', 'no_go'],
      'due_diligence': ['site_control', 'preliminary_underwriting', 'declined', 'no_go'],
      'site_control': ['full_underwriting', 'due_diligence', 'declined', 'no_go'],
      'full_underwriting': ['investment_committee', 'site_control', 'declined', 'no_go'],
      'investment_committee': ['financing', 'full_underwriting', 'declined', 'no_go'],
      'financing': ['closing', 'investment_committee', 'declined', 'no_go'],
      'closing': ['development', 'financing', 'declined', 'no_go'],
      'development': ['completed'],
      'declined': ['intake'],
      'no_go': ['intake'],
      'completed': [],
    },
  },
  agreement: {
    states: ['DRAFT', 'SENT', 'PARTIALLY_SIGNED', 'EXECUTED', 'VOIDED'],
    transitions: {
      'DRAFT': ['SENT', 'VOIDED'],
      'SENT': ['PARTIALLY_SIGNED', 'EXECUTED', 'VOIDED'],
      'PARTIALLY_SIGNED': ['PARTIALLY_SIGNED', 'EXECUTED', 'VOIDED'],
      'EXECUTED': [],
      'VOIDED': [],
    },
  },
};

function validateStateTransition(entityType, fromState, toState) {
  const machine = STATE_MACHINES[entityType];
  if (!machine) {
    return { valid: false, error: `Unknown governed state machine: ${entityType}` };
  }
  if (!machine.states.includes(toState)) {
    return { valid: false, error: `Invalid target state "${toState}" for ${entityType}` };
  }
  if (fromState === toState) {
    return { valid: true };
  }
  if (fromState && machine.transitions[fromState] && !machine.transitions[fromState].includes(toState)) {
    return { valid: false, error: `Illegal ${entityType} state transition: ${fromState} -> ${toState}` };
  }
  return { valid: true };
}

async function recordStateTransition({
  organizationId,
  entityType,
  entityId,
  fromState = null,
  toState,
  actorUserId = null,
  actorMembershipId = null,
  actorRole = null,
  reason = null,
  correlationId = null,
}, client = null) {
  const id = `trn-${uuidv4()}`;
  const corrId = correlationId || `corr-${uuidv4()}`;
  const exec = client ? client.query.bind(client) : query;

  const { rows } = await exec(`
    INSERT INTO state_transitions (
      id, organization_id, entity_type, entity_id, from_state, to_state,
      actor_user_id, actor_membership_id, actor_role, reason, correlation_id
    )
    VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
    RETURNING *
  `, [
    id,
    organizationId,
    entityType,
    String(entityId),
    fromState,
    toState,
    actorUserId,
    actorMembershipId,
    actorRole,
    reason,
    corrId,
  ]);

  return rows[0];
}

async function listStateTransitions(organizationId, filters = {}) {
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

  const { rows } = await query(`
    SELECT *
    FROM state_transitions
    WHERE ${conditions.join(' AND ')}
    ORDER BY created_at DESC
    LIMIT 200
  `, params);

  return rows;
}

// ── IMMUTABLE ENTITY VERSIONING ───────────────────────────────
function computePayloadChecksum(payload) {
  return crypto.createHash('sha256').update(JSON.stringify(payload || {})).digest('hex');
}

async function createEntityVersion({
  organizationId,
  entityType,
  entityId,
  parentVersionId = null,
  label = null,
  payload,
  actor,
  correlationId,
}) {
  return transaction(async (client) => {
    if (parentVersionId) {
      const parentCheck = await client.query(
        `SELECT id FROM entity_versions WHERE id = $1 AND organization_id = $2`,
        [parentVersionId, organizationId]
      );
      if (!parentCheck.rows[0]) {
        const err = new Error('Parent version not found in organization');
        err.status = 404;
        throw err;
      }
    }

    const maxRes = await client.query(`
      SELECT COALESCE(MAX(version_number), 0) AS max_ver
      FROM entity_versions
      WHERE organization_id = $1 AND entity_type = $2 AND entity_id = $3
    `, [organizationId, entityType, String(entityId)]);

    const nextVersion = Number(maxRes.rows[0].max_ver) + 1;
    const id = `ver-${uuidv4()}`;
    const checksum = computePayloadChecksum(payload);

    const { rows } = await client.query(`
      INSERT INTO entity_versions (
        id, organization_id, entity_type, entity_id, version_number,
        parent_version_id, label, status, payload_json, checksum, created_by
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, 'DRAFT', $8, $9, $10)
      RETURNING *
    `, [
      id,
      organizationId,
      entityType,
      String(entityId),
      nextVersion,
      parentVersionId,
      label,
      JSON.stringify(payload || {}),
      checksum,
      actor.userId,
    ]);

    await recordAuditEvent({
      organizationId,
      actorUserId: actor.userId,
      actorMembershipId: actor.membershipId,
      actorRole: actor.roleId,
      eventType: 'ENTITY_VERSION_CREATED',
      entityType,
      entityId: String(entityId),
      previousState: null,
      newState: { versionId: id, versionNumber: nextVersion, status: 'DRAFT', checksum },
      correlationId,
      reason: label || `Created version v${nextVersion}`,
    }, client);

    return rows[0];
  });
}

async function getEntityVersionById(versionId, organizationId) {
  const { rows } = await query(
    `SELECT * FROM entity_versions WHERE id = $1 AND organization_id = $2`,
    [versionId, organizationId]
  );
  return rows[0] || null;
}

async function listEntityVersions(organizationId, filters = {}) {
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

  const { rows } = await query(`
    SELECT * FROM entity_versions
    WHERE ${conditions.join(' AND ')}
    ORDER BY version_number DESC, created_at DESC
  `, params);

  return rows;
}

async function updateEntityVersion(versionId, organizationId, { label, payload, actor, correlationId }) {
  return transaction(async (client) => {
    const { rows } = await client.query(
      `SELECT * FROM entity_versions WHERE id = $1 AND organization_id = $2 FOR UPDATE`,
      [versionId, organizationId]
    );
    const existing = rows[0];
    if (!existing) return null;

    if (existing.status !== 'DRAFT') {
      const err = new Error(`Version ${versionId} is ${existing.status} and immutable. Create a new version instead.`);
      err.status = 409;
      throw err;
    }

    const nextPayload = payload !== undefined ? payload : existing.payload_json;
    const nextChecksum = computePayloadChecksum(nextPayload);
    const updated = await client.query(`
      UPDATE entity_versions
      SET label = COALESCE($1, label),
          payload_json = $2,
          checksum = $3,
          updated_at = NOW()
      WHERE id = $4 AND organization_id = $5
      RETURNING *
    `, [label || null, JSON.stringify(nextPayload), nextChecksum, versionId, organizationId]);

    await recordAuditEvent({
      organizationId,
      actorUserId: actor.userId,
      actorMembershipId: actor.membershipId,
      actorRole: actor.roleId,
      eventType: 'ENTITY_VERSION_UPDATED',
      entityType: existing.entity_type,
      entityId: existing.entity_id,
      previousState: { versionId, checksum: existing.checksum },
      newState: { versionId, checksum: nextChecksum },
      correlationId,
    }, client);

    return updated.rows[0];
  });
}

async function lockEntityVersion(versionId, organizationId, { reason, actor, correlationId }) {
  return transaction(async (client) => {
    const { rows } = await client.query(
      `SELECT * FROM entity_versions WHERE id = $1 AND organization_id = $2 FOR UPDATE`,
      [versionId, organizationId]
    );
    const existing = rows[0];
    if (!existing) return null;

    const check = validateStateTransition('version', existing.status, 'LOCKED');
    if (!check.valid) {
      const err = new Error(check.error);
      err.status = 409;
      throw err;
    }

    const updated = await client.query(`
      UPDATE entity_versions
      SET status = 'LOCKED',
          locked_by = $1,
          locked_at = NOW(),
          updated_at = NOW()
      WHERE id = $2 AND organization_id = $3
      RETURNING *
    `, [actor.userId, versionId, organizationId]);

    await recordStateTransition({
      organizationId,
      entityType: 'version',
      entityId: versionId,
      fromState: existing.status,
      toState: 'LOCKED',
      actorUserId: actor.userId,
      actorMembershipId: actor.membershipId,
      actorRole: actor.roleId,
      reason: reason || 'Version locked for governance',
      correlationId,
    }, client);

    await recordAuditEvent({
      organizationId,
      actorUserId: actor.userId,
      actorMembershipId: actor.membershipId,
      actorRole: actor.roleId,
      eventType: 'ENTITY_VERSION_LOCKED',
      entityType: existing.entity_type,
      entityId: existing.entity_id,
      previousState: { versionId, status: existing.status },
      newState: { versionId, status: 'LOCKED', checksum: existing.checksum },
      correlationId,
      reason: reason || 'Version locked',
    }, client);

    return updated.rows[0];
  });
}

// ── TENANT POLICY-VERSION FRAMEWORK ───────────────────────────
async function createPolicyProfile({
  organizationId,
  code,
  name,
  category = 'underwriting_policy',
  rules,
  sourceCitation = null,
  lastVerifiedAt = null,
  actor,
  correlationId,
}) {
  return transaction(async (client) => {
    const profileId = `pol-${uuidv4()}`;
    const versionId = `polv-${uuidv4()}`;

    const profRes = await client.query(`
      INSERT INTO policy_profiles (id, organization_id, code, name, category, created_by)
      VALUES ($1, $2, $3, $4, $5, $6)
      RETURNING *
    `, [profileId, organizationId, code, name, category, actor.userId]);

    const verRes = await client.query(`
      INSERT INTO policy_versions (
        id, policy_profile_id, organization_id, version_number, status,
        rules_json, source_citation, last_verified_at, created_by
      )
      VALUES ($1, $2, $3, 1, 'DRAFT', $4, $5, $6, $7)
      RETURNING *
    `, [
      versionId,
      profileId,
      organizationId,
      JSON.stringify(rules || {}),
      sourceCitation,
      lastVerifiedAt,
      actor.userId,
    ]);

    await recordAuditEvent({
      organizationId,
      actorUserId: actor.userId,
      actorMembershipId: actor.membershipId,
      actorRole: actor.roleId,
      eventType: 'POLICY_PROFILE_CREATED',
      entityType: 'policy_profile',
      entityId: profileId,
      previousState: null,
      newState: { profileId, code, versionId, versionNumber: 1, sourceCitation },
      correlationId,
    }, client);

    return { profile: profRes.rows[0], version: verRes.rows[0] };
  });
}

async function createPolicyVersion(profileId, organizationId, {
  rules,
  sourceCitation = null,
  lastVerifiedAt = null,
  actor,
  correlationId,
}) {
  return transaction(async (client) => {
    const profRes = await client.query(
      `SELECT * FROM policy_profiles WHERE id = $1 AND organization_id = $2`,
      [profileId, organizationId]
    );
    if (!profRes.rows[0]) return null;

    const maxRes = await client.query(
      `SELECT COALESCE(MAX(version_number), 0) AS max_ver FROM policy_versions WHERE policy_profile_id = $1`,
      [profileId]
    );
    const nextVersion = Number(maxRes.rows[0].max_ver) + 1;
    const versionId = `polv-${uuidv4()}`;

    const { rows } = await client.query(`
      INSERT INTO policy_versions (
        id, policy_profile_id, organization_id, version_number, status,
        rules_json, source_citation, last_verified_at, created_by
      )
      VALUES ($1, $2, $3, $4, 'DRAFT', $5, $6, $7, $8)
      RETURNING *
    `, [
      versionId,
      profileId,
      organizationId,
      nextVersion,
      JSON.stringify(rules || {}),
      sourceCitation,
      lastVerifiedAt,
      actor.userId,
    ]);

    await recordAuditEvent({
      organizationId,
      actorUserId: actor.userId,
      actorMembershipId: actor.membershipId,
      actorRole: actor.roleId,
      eventType: 'POLICY_VERSION_CREATED',
      entityType: 'policy_version',
      entityId: versionId,
      previousState: null,
      newState: { profileId, versionId, versionNumber: nextVersion, status: 'DRAFT' },
      correlationId,
    }, client);

    return rows[0];
  });
}

async function updatePolicyVersion(profileId, versionId, organizationId, {
  rules,
  sourceCitation,
  lastVerifiedAt,
  actor,
  correlationId,
}) {
  return transaction(async (client) => {
    const { rows } = await client.query(`
      SELECT * FROM policy_versions
      WHERE id = $1 AND policy_profile_id = $2 AND organization_id = $3
      FOR UPDATE
    `, [versionId, profileId, organizationId]);
    const existing = rows[0];
    if (!existing) return null;

    if (existing.status !== 'DRAFT') {
      const err = new Error(`Policy version ${versionId} is ${existing.status} and immutable. Create a new version instead.`);
      err.status = 409;
      throw err;
    }

    const updated = await client.query(`
      UPDATE policy_versions
      SET rules_json = COALESCE($1, rules_json),
          source_citation = COALESCE($2, source_citation),
          last_verified_at = COALESCE($3, last_verified_at),
          updated_at = NOW()
      WHERE id = $4 AND organization_id = $5
      RETURNING *
    `, [
      rules !== undefined ? JSON.stringify(rules) : null,
      sourceCitation !== undefined ? sourceCitation : null,
      lastVerifiedAt !== undefined ? lastVerifiedAt : null,
      versionId,
      organizationId,
    ]);

    await recordAuditEvent({
      organizationId,
      actorUserId: actor.userId,
      actorMembershipId: actor.membershipId,
      actorRole: actor.roleId,
      eventType: 'POLICY_VERSION_UPDATED',
      entityType: 'policy_version',
      entityId: versionId,
      previousState: { rules: existing.rules_json },
      newState: { rules: updated.rows[0].rules_json },
      correlationId,
    }, client);

    return updated.rows[0];
  });
}

async function activatePolicyVersion(profileId, versionId, organizationId, { reason, actor, correlationId }) {
  return transaction(async (client) => {
    const { rows } = await client.query(`
      SELECT * FROM policy_versions
      WHERE id = $1 AND policy_profile_id = $2 AND organization_id = $3
      FOR UPDATE
    `, [versionId, profileId, organizationId]);
    const target = rows[0];
    if (!target) return null;

    const check = validateStateTransition('policy', target.status, 'ACTIVE');
    if (!check.valid) {
      const err = new Error(check.error);
      err.status = 409;
      throw err;
    }

    // Supersede any currently active version for this profile
    const priorActive = await client.query(`
      UPDATE policy_versions
      SET status = 'SUPERSEDED', updated_at = NOW()
      WHERE policy_profile_id = $1 AND organization_id = $2 AND status = 'ACTIVE'
      RETURNING id
    `, [profileId, organizationId]);

    for (const prior of priorActive.rows) {
      await recordStateTransition({
        organizationId,
        entityType: 'policy',
        entityId: prior.id,
        fromState: 'ACTIVE',
        toState: 'SUPERSEDED',
        actorUserId: actor.userId,
        actorMembershipId: actor.membershipId,
        actorRole: actor.roleId,
        reason: `Superseded by ${versionId}`,
        correlationId,
      }, client);
    }

    const activated = await client.query(`
      UPDATE policy_versions
      SET status = 'ACTIVE',
          activated_by = $1,
          activated_at = NOW(),
          updated_at = NOW()
      WHERE id = $2 AND organization_id = $3
      RETURNING *
    `, [actor.userId, versionId, organizationId]);

    await recordStateTransition({
      organizationId,
      entityType: 'policy',
      entityId: versionId,
      fromState: target.status,
      toState: 'ACTIVE',
      actorUserId: actor.userId,
      actorMembershipId: actor.membershipId,
      actorRole: actor.roleId,
      reason: reason || 'Policy activated',
      correlationId,
    }, client);

    await recordAuditEvent({
      organizationId,
      actorUserId: actor.userId,
      actorMembershipId: actor.membershipId,
      actorRole: actor.roleId,
      eventType: 'POLICY_VERSION_ACTIVATED',
      entityType: 'policy_version',
      entityId: versionId,
      previousState: { status: target.status, supersededIds: priorActive.rows.map(r => r.id) },
      newState: { status: 'ACTIVE', profileId, versionNumber: target.version_number },
      correlationId,
      reason: reason || 'Policy activated',
    }, client);

    return activated.rows[0];
  });
}

async function getActivePolicyVersion(profileId, organizationId) {
  const { rows } = await query(`
    SELECT pv.*, pp.code AS profile_code, pp.name AS profile_name, pp.category AS profile_category
    FROM policy_versions pv
    JOIN policy_profiles pp ON pp.id = pv.policy_profile_id
    WHERE pv.policy_profile_id = $1
      AND pv.organization_id = $2
      AND pv.status = 'ACTIVE'
    LIMIT 1
  `, [profileId, organizationId]);
  return rows[0] || null;
}

async function listPolicyProfiles(organizationId) {
  const { rows } = await query(`
    SELECT * FROM policy_profiles
    WHERE organization_id = $1
    ORDER BY created_at DESC
  `, [organizationId]);
  return rows;
}

module.exports = {
  STATE_MACHINES,
  validateStateTransition,
  recordStateTransition,
  listStateTransitions,
  createEntityVersion,
  getEntityVersionById,
  listEntityVersions,
  updateEntityVersion,
  lockEntityVersion,
  createPolicyProfile,
  createPolicyVersion,
  updatePolicyVersion,
  activatePolicyVersion,
  getActivePolicyVersion,
  listPolicyProfiles,
};
