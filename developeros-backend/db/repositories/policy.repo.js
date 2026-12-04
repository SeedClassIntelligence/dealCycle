// ══════════════════════════════════════════════════════════════
// db/repositories/policy.repo.js — DEVOS-DI-2 data access
// Policy profiles and versions, candidate attributes, location evidence and
// qualifications. Every statement is scoped by organization_id; another
// tenant's record is indistinguishable from a missing one.
// ══════════════════════════════════════════════════════════════

const crypto = require('crypto');
const { query, transaction } = require('../pool');
const Q = require('../../intelligence/qualification');

const iso = v => (v ? new Date(v).toISOString() : null);
const lock = (client, key) => client.query('SELECT pg_advisory_xact_lock(hashtext($1))', [key]);
class Conflict extends Error { constructor(message, body) { super(message); this.conflict = true; this.body = body; } }

// ── shapes ───────────────────────────────────────────────────────────────────
const toProfile = r => r && ({
  id: r.id, organizationId: r.organization_id, name: r.name, description: r.description, isDefault: r.is_default,
  createdBy: r.created_by, createdAt: iso(r.created_at), updatedAt: iso(r.updated_at),
});
const toCriterion = r => ({
  key: r.criterion_key, label: r.label, kind: r.kind, subject: r.subject, operator: r.operator, operand: r.operand,
  rationale: r.rationale, allowNotApplicable: r.allow_not_applicable,
});
const toVersion = (r, criteria) => r && ({
  id: r.id, profileId: r.profile_id, organizationId: r.organization_id, version: r.version, state: r.state,
  contentHash: r.content_hash, ...(criteria ? { criteria: criteria.map(toCriterion) } : { criteriaCount: r.criteria_count ?? null }),
  createdBy: r.created_by, createdAt: iso(r.created_at), publishedAt: iso(r.published_at), publishedBy: r.published_by, retiredAt: iso(r.retired_at),
});
const provenance = r => ({ sourceType: r.source_type, sourceReference: r.source_reference, recordedBy: r.recorded_by, recordedAt: iso(r.recorded_at) });
const toAttribute = r => ({ value: r.value, status: r.value_status, version: r.version, provenance: provenance(r) });
const toEvidence = r => r && ({
  id: r.id, version: r.version, city: r.city, region: r.region, postalCode: r.postal_code, country: r.country, provenance: provenance(r),
});

// JSONB does not keep key order; persisted results are rebuilt in the
// contract's order so a stored qualification reads back byte-identical.
const shapeObserved = o => (o ? { value: o.value, status: o.status, version: o.version } : null);
const shapeCriterionResult = c => ({
  key: c.key, kind: c.kind, subject: c.subject, operator: c.operator, operand: c.operand, allowNotApplicable: c.allowNotApplicable,
  observed: shapeObserved(c.observed), result: c.result, ...(c.reason ? { reason: c.reason } : {}),
});
const sortKeys = o => Object.fromEntries(Object.keys(o || {}).sort().map(k => [k, o[k]]));
const shapeInputs = i => ({
  locationEvidence: i.locationEvidence ? { id: i.locationEvidence.id, version: i.locationEvidence.version, recordedAt: i.locationEvidence.recordedAt } : null,
  siteFacts: sortKeys(i.siteFacts), candidateAttributes: sortKeys(i.candidateAttributes),
});
function shapeQualification(q) {
  const persisted = q.id !== undefined;
  return {
    ...(persisted ? { id: q.id } : {}),
    organizationId: q.organizationId, opportunityId: q.opportunityId, policyProfileId: q.policyProfileId,
    policyVersionId: q.policyVersionId, policyVersion: q.policyVersion, policyContentHash: q.policyContentHash, asOf: q.asOf,
    outcome: q.outcome, authority: 'POLICY_SCREEN',
    runPrecondition: { lifecycleStatus: q.runPrecondition.lifecycleStatus, satisfied: q.runPrecondition.satisfied },
    gate0: { basis: q.gate0.basis, asOf: q.gate0.asOf, status: q.gate0.status, missing: q.gate0.missing },
    criteria: q.criteria.map(shapeCriterionResult),
    conditions: q.conditions,
    inputs: shapeInputs(q.inputs),
    ...(persisted ? { evaluatedBy: q.evaluatedBy, evaluatedAt: q.evaluatedAt, supersedes: q.supersedes } : {}),
  };
}
const toQualification = r => r && shapeQualification({
  id: r.id, organizationId: r.organization_id, opportunityId: r.opportunity_id, policyProfileId: r.policy_profile_id,
  policyVersionId: r.policy_version_id, policyVersion: r.policy_version, policyContentHash: r.policy_content_hash, asOf: iso(r.as_of),
  outcome: r.outcome, runPrecondition: r.run_precondition, gate0: r.gate0, criteria: r.criteria_results, conditions: r.conditions,
  inputs: r.inputs, evaluatedBy: r.evaluated_by, evaluatedAt: iso(r.evaluated_at), supersedes: r.supersedes,
});

// ── policy profiles ─────────────────────────────────────────────────────────
async function listProfiles(org) {
  const { rows } = await query('SELECT * FROM di_policy_profiles WHERE organization_id = $1 ORDER BY created_at, id', [org]);
  return rows.map(toProfile);
}
async function getProfile(org, id) {
  const { rows } = await query('SELECT * FROM di_policy_profiles WHERE organization_id = $1 AND id = $2', [org, id]);
  return toProfile(rows[0]);
}
async function clearDefault(client, org, exceptId) {
  await client.query('UPDATE di_policy_profiles SET is_default = FALSE, updated_at = now() WHERE organization_id = $1 AND is_default AND id <> $2', [org, exceptId]);
}
async function createProfile(org, actor, b) {
  return transaction(async client => {
    await lock(client, `devos-di-policy-default:${org}`);
    const id = crypto.randomUUID();
    if (b.isDefault) await clearDefault(client, org, id);
    const { rows } = await client.query(`INSERT INTO di_policy_profiles (id, organization_id, name, description, is_default, created_by)
      VALUES ($1, $2, $3, $4, $5, $6) RETURNING *`, [id, org, b.name.trim(), b.description ?? null, b.isDefault === true, actor]);
    return toProfile(rows[0]);
  });
}
async function updateProfile(org, id, b) {
  return transaction(async client => {
    await lock(client, `devos-di-policy-default:${org}`);
    if (b.isDefault === true) await clearDefault(client, org, id);
    const { rows } = await client.query(`UPDATE di_policy_profiles SET
        name = COALESCE($3, name),
        description = CASE WHEN $4::boolean THEN $5 ELSE description END,
        is_default = COALESCE($6, is_default), updated_at = now()
      WHERE organization_id = $1 AND id = $2 RETURNING *`,
    [org, id, b.name === undefined ? null : b.name.trim(), b.description !== undefined, b.description ?? null, b.isDefault ?? null]);
    return toProfile(rows[0]);
  });
}

// ── policy versions ─────────────────────────────────────────────────────────
async function criteriaOf(db, org, versionId) {
  const { rows } = await db.query('SELECT * FROM di_policy_criteria WHERE organization_id = $1 AND policy_version_id = $2 ORDER BY position', [org, versionId]);
  return rows;
}
async function listVersions(org, profileId) {
  const { rows } = await query(`SELECT v.*, (SELECT count(*)::int FROM di_policy_criteria c WHERE c.policy_version_id = v.id) AS criteria_count
    FROM di_policy_versions v WHERE v.organization_id = $1 AND v.profile_id = $2 ORDER BY v.version`, [org, profileId]);
  return rows.map(r => toVersion(r));
}
async function getVersionRow(org, id, db = { query }) {
  const { rows } = await db.query('SELECT * FROM di_policy_versions WHERE organization_id = $1 AND id = $2', [org, id]);
  return rows[0] || null;
}
async function getVersion(org, id, db = { query }) {
  const row = await getVersionRow(org, id, db);
  return row ? toVersion(row, await criteriaOf(db, org, id)) : null;
}
async function writeCriteria(client, org, versionId, criteria) {
  await client.query('DELETE FROM di_policy_criteria WHERE organization_id = $1 AND policy_version_id = $2', [org, versionId]);
  for (let i = 0; i < criteria.length; i++) {
    const c = Q.normalizeCriterion(criteria[i]);
    await client.query(`INSERT INTO di_policy_criteria (id, organization_id, policy_version_id, position, criterion_key, label, kind, subject, operator, operand, rationale, allow_not_applicable)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10::jsonb, $11, $12)`,
    [crypto.randomUUID(), org, versionId, i + 1, c.key, c.label, c.kind, c.subject, c.operator, JSON.stringify(c.operand), c.rationale, c.allowNotApplicable]);
  }
}
async function createVersion(org, profileId, actor, criteria) {
  return transaction(async client => {
    await lock(client, `devos-di-policy-versions:${profileId}`);
    const { rows: [s] } = await client.query(`SELECT coalesce(max(version), 0) AS max, bool_or(state = 'DRAFT') AS has_draft
      FROM di_policy_versions WHERE organization_id = $1 AND profile_id = $2`, [org, profileId]);
    if (s.has_draft) throw new Conflict('This policy already has a draft version; edit or publish it first');
    const id = crypto.randomUUID();
    await client.query(`INSERT INTO di_policy_versions (id, organization_id, profile_id, version, state, created_by)
      VALUES ($1, $2, $3, $4, 'DRAFT', $5)`, [id, org, profileId, s.max + 1, actor]);
    await writeCriteria(client, org, id, criteria);
    return getVersion(org, id, client);
  });
}
async function replaceCriteria(org, versionId, criteria) {
  return transaction(async client => {
    const { rows: [v] } = await client.query('SELECT state FROM di_policy_versions WHERE organization_id = $1 AND id = $2 FOR UPDATE', [org, versionId]);
    if (v.state !== 'DRAFT') throw new Conflict(`A ${v.state} policy version cannot be edited`);
    await writeCriteria(client, org, versionId, criteria);
    return getVersion(org, versionId, client);
  });
}
async function publishVersion(org, versionId, actor) {
  return transaction(async client => {
    const { rows: [v] } = await client.query('SELECT state FROM di_policy_versions WHERE organization_id = $1 AND id = $2 FOR UPDATE', [org, versionId]);
    if (v.state !== 'DRAFT') throw new Conflict(`Only a DRAFT version can be published (this one is ${v.state})`);
    const criteria = (await criteriaOf(client, org, versionId)).map(toCriterion);
    if (!criteria.length) throw new Conflict('A policy version needs at least one criterion before it is published');
    await client.query(`UPDATE di_policy_versions SET state = 'PUBLISHED', content_hash = $3, published_by = $4, published_at = clock_timestamp()
      WHERE organization_id = $1 AND id = $2`, [org, versionId, Q.contentHash(criteria), actor]);
    return getVersion(org, versionId, client);
  });
}
async function retireVersion(org, versionId) {
  return transaction(async client => {
    const { rows: [v] } = await client.query('SELECT state FROM di_policy_versions WHERE organization_id = $1 AND id = $2 FOR UPDATE', [org, versionId]);
    if (v.state !== 'PUBLISHED') throw new Conflict(`Only a PUBLISHED version can be retired (this one is ${v.state})`);
    await client.query(`UPDATE di_policy_versions SET state = 'RETIRED', retired_at = clock_timestamp() WHERE organization_id = $1 AND id = $2`, [org, versionId]);
    return getVersion(org, versionId, client);
  });
}
// The highest PUBLISHED version of the organization's default profile.
async function defaultPublishedVersionRow(org, db = { query }) {
  const { rows } = await db.query(`SELECT v.* FROM di_policy_versions v
    JOIN di_policy_profiles p ON p.organization_id = v.organization_id AND p.id = v.profile_id
    WHERE v.organization_id = $1 AND p.is_default AND v.state = 'PUBLISHED' ORDER BY v.version DESC LIMIT 1`, [org]);
  return rows[0] || null;
}

// ── candidate attributes ────────────────────────────────────────────────────
async function getAttributes(org, oppId) {
  const { rows } = await query(`SELECT DISTINCT ON (attribute_key) * FROM di_candidate_attributes
    WHERE organization_id = $1 AND opportunity_id = $2 ORDER BY attribute_key, version DESC`, [org, oppId]);
  return { opportunityId: oppId, attributes: Object.fromEntries(rows.map(r => [r.attribute_key, toAttribute(r)])) };
}
async function attributeHistory(org, oppId) {
  const { rows } = await query(`SELECT * FROM di_candidate_attributes WHERE organization_id = $1 AND opportunity_id = $2
    ORDER BY attribute_key, version`, [org, oppId]);
  return rows.map(r => ({ key: r.attribute_key, ...toAttribute(r) }));
}
async function putAttributes(org, oppId, actor, attributes) {
  await transaction(async client => {
    await lock(client, `devos-di-candidate:${oppId}`);
    const { rows } = await client.query(`SELECT DISTINCT ON (attribute_key) attribute_key, value, value_status, version FROM di_candidate_attributes
      WHERE organization_id = $1 AND opportunity_id = $2 ORDER BY attribute_key, version DESC`, [org, oppId]);
    const current = new Map(rows.map(r => [r.attribute_key, r]));
    for (const [key, a] of Object.entries(attributes)) {
      const prev = current.get(key);
      const value = a.value === undefined ? null : a.value;
      if (prev && prev.value_status === a.status && JSON.stringify(prev.value) === JSON.stringify(value)) continue;
      await client.query(`INSERT INTO di_candidate_attributes (id, organization_id, opportunity_id, attribute_key, value, value_status, version, source_type, source_reference, recorded_by)
        VALUES ($1, $2, $3, $4, $5::jsonb, $6, $7, $8, $9, $10)`,
      [crypto.randomUUID(), org, oppId, key, value === null ? null : JSON.stringify(value), a.status, prev ? prev.version + 1 : 1,
        a.provenance.sourceType, a.provenance.sourceReference || null, actor]);
    }
  });
  return getAttributes(org, oppId);
}

// ── location evidence (A3) ──────────────────────────────────────────────────
async function getLocationEvidence(org, propertyId) {
  const { rows } = await query(`SELECT * FROM di_location_evidence WHERE organization_id = $1 AND property_id = $2 ORDER BY version DESC LIMIT 1`, [org, propertyId]);
  return { propertyId, evidence: toEvidence(rows[0]) || null };
}
async function locationHistory(org, propertyId) {
  const { rows } = await query('SELECT * FROM di_location_evidence WHERE organization_id = $1 AND property_id = $2 ORDER BY version', [org, propertyId]);
  return rows.map(toEvidence);
}
// Each call records a whole-address snapshot: a field not supplied is recorded as unknown (null).
async function putLocationEvidence(org, propertyId, actor, b) {
  return transaction(async client => {
    await lock(client, `devos-di-location:${propertyId}`);
    const { rows: [m] } = await client.query('SELECT coalesce(max(version), 0) AS max FROM di_location_evidence WHERE organization_id = $1 AND property_id = $2', [org, propertyId]);
    const { rows } = await client.query(`INSERT INTO di_location_evidence (id, organization_id, property_id, version, city, region, postal_code, country, source_type, source_reference, recorded_by)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11) RETURNING *`,
    [crypto.randomUUID(), org, propertyId, m.max + 1, b.city ?? null, b.region ?? null, b.postalCode ?? null, b.country ?? null,
      b.provenance.sourceType, b.provenance.sourceReference || null, actor]);
    return { propertyId, evidence: toEvidence(rows[0]) };
  });
}

// ── qualification ───────────────────────────────────────────────────────────
// Inputs in force at asOf: the greatest version recorded at or before it.
async function inputsAsOf(db, org, opportunity, asOf) {
  const siteFacts = new Map();
  let location = null;
  if (opportunity.property_id) {
    const { rows } = await db.query(`SELECT DISTINCT ON (fact_key) fact_key, value, value_status, version FROM di_site_facts
      WHERE organization_id = $1 AND property_id = $2 AND recorded_at <= $3 ORDER BY fact_key, version DESC`, [org, opportunity.property_id, asOf]);
    for (const r of rows) siteFacts.set(r.fact_key, r);
    const { rows: [l] } = await db.query(`SELECT * FROM di_location_evidence WHERE organization_id = $1 AND property_id = $2 AND recorded_at <= $3
      ORDER BY version DESC LIMIT 1`, [org, opportunity.property_id, asOf]);
    location = l || null;
  }
  const { rows } = await db.query(`SELECT DISTINCT ON (attribute_key) attribute_key, value, value_status, version FROM di_candidate_attributes
    WHERE organization_id = $1 AND opportunity_id = $2 AND recorded_at <= $3 ORDER BY attribute_key, version DESC`, [org, opportunity.id, asOf]);
  const attributes = new Map(rows.map(r => [r.attribute_key, r]));
  return { siteFacts, attributes, location };
}

async function evaluateWith(db, org, opportunity, versionRow, asOf) {
  const criteria = (await criteriaOf(db, org, versionRow.id)).map(toCriterion);
  const inputs = await inputsAsOf(db, org, opportunity, asOf);
  return Q.evaluate({
    organizationId: org, opportunity, asOf, inputs,
    policy: { profileId: versionRow.profile_id, versionId: versionRow.id, version: versionRow.version, contentHash: versionRow.content_hash, criteria },
  });
}

async function dryRun(org, opportunity, versionRow, asOf) {
  return shapeQualification(await evaluateWith({ query }, org, opportunity, versionRow, asOf));
}

async function recordQualification(org, opportunityId, versionRow, asOf, actor) {
  return transaction(async client => {
    await lock(client, `devos-di-qualify:${opportunityId}`);
    // Re-read under a share lock: a concurrent lifecycle transition cannot slip
    // between the run precondition and the record that reports it (A4).
    const { rows: [opportunity] } = await client.query('SELECT * FROM di_opportunities WHERE organization_id = $1 AND id = $2 FOR SHARE', [org, opportunityId]);
    if (opportunity.status !== 'READY_FOR_QUALIFICATION') {
      throw new Conflict('Only an opportunity that is READY_FOR_QUALIFICATION can be qualified', { status: opportunity.status });
    }
    // The pinned version must still be PUBLISHED when the record is written.
    const { rows: [v] } = await client.query('SELECT state FROM di_policy_versions WHERE organization_id = $1 AND id = $2 FOR SHARE', [org, versionRow.id]);
    if (v.state !== 'PUBLISHED') throw new Conflict(`Policy version is ${v.state}; only a PUBLISHED version can be used`);
    const q = await evaluateWith(client, org, opportunity, versionRow, asOf);
    const { rows: [prev] } = await client.query(`SELECT id FROM di_qualifications WHERE organization_id = $1 AND opportunity_id = $2
      ORDER BY evaluated_at DESC, id DESC LIMIT 1`, [org, opportunity.id]);
    const { rows } = await client.query(`INSERT INTO di_qualifications (id, organization_id, opportunity_id, policy_version_id, policy_content_hash, as_of, outcome,
        criteria_results, inputs, evaluated_by, supersedes, policy_profile_id, policy_version, run_precondition, gate0, conditions)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb, $9::jsonb, $10, $11, $12, $13, $14::jsonb, $15::jsonb, $16::jsonb) RETURNING *`,
    [crypto.randomUUID(), org, opportunity.id, q.policyVersionId, q.policyContentHash, asOf, q.outcome, JSON.stringify(q.criteria),
      JSON.stringify(q.inputs), actor, prev ? prev.id : null, q.policyProfileId, q.policyVersion,
      JSON.stringify(q.runPrecondition), JSON.stringify(q.gate0), JSON.stringify(q.conditions)]);
    return toQualification(rows[0]);
  });
}

async function listQualifications(org, oppId) {
  const { rows } = await query(`SELECT * FROM di_qualifications WHERE organization_id = $1 AND opportunity_id = $2 ORDER BY evaluated_at, id`, [org, oppId]);
  return rows.map(toQualification);
}
async function getQualification(org, id) {
  const { rows } = await query('SELECT * FROM di_qualifications WHERE organization_id = $1 AND id = $2', [org, id]);
  return toQualification(rows[0]);
}

module.exports = {
  Conflict,
  listProfiles, getProfile, createProfile, updateProfile,
  listVersions, getVersionRow, getVersion, createVersion, replaceCriteria, publishVersion, retireVersion, defaultPublishedVersionRow,
  getAttributes, attributeHistory, putAttributes,
  getLocationEvidence, locationHistory, putLocationEvidence,
  dryRun, recordQualification, listQualifications, getQualification,
};
