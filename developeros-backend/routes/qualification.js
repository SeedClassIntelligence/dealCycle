// ══════════════════════════════════════════════════════════════
// routes/qualification.js — DEVOS-DI-2 Policy & Gate Engine (/api/di)
// Mounted behind protect + resolveOrganizationContext (EF-2), next to the
// DI-1 router. Order of checks per route: permission (403) → tenant-scoped
// existence (404) → request validation (400) → lifecycle rules (409).
// Server-owned fields (ids, organization, state, hash, outcome, authority,
// recorder and timestamps) are never read from the request body.
// ══════════════════════════════════════════════════════════════

const express = require('express');
const router = express.Router();
const policy = require('../db/repositories/policy.repo');
const di = require('../db/repositories/di.repo');
const Q = require('../intelligence/qualification');
const { requirePermission } = require('../middleware/auth');

const USER_SOURCE_TYPES = new Set(['USER_ENTRY', 'PUBLIC_RECORD', 'DOCUMENT', 'CONNECTED_SYSTEM']); // SYSTEM_DERIVED is system-only
const STATUSES = new Set(['KNOWN', 'UNKNOWN', 'NOT_APPLICABLE']);
const LOCATION_BODY_FIELDS = ['city', 'region', 'postalCode', 'country'];
// ISO-8601 instant with an explicit zone (Z or ±hh:mm).
const INSTANT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,9})?)?(Z|[+-]\d{2}:\d{2})$/;

const wrap = fn => (req, res, next) => Promise.resolve(fn(req, res)).catch(err => {
  if (err && err.conflict) return res.status(409).json({ error: err.message, ...(err.body || {}) });
  next(err);
});
const bad = (res, error) => res.status(400).json({ error });
const notFound = res => res.status(404).json({ error: 'Not found' });
const nonEmpty = v => typeof v === 'string' && v.trim().length > 0;
const isObject = v => !!v && typeof v === 'object' && !Array.isArray(v);

function provenanceError(p) {
  if (!isObject(p)) return 'provenance is required';
  if (p.sourceType === 'SYSTEM_DERIVED') return 'SYSTEM_DERIVED provenance is reserved for the system';
  if (!USER_SOURCE_TYPES.has(p.sourceType)) return 'provenance.sourceType must be USER_ENTRY, PUBLIC_RECORD, DOCUMENT or CONNECTED_SYSTEM';
  if (p.sourceReference !== undefined && p.sourceReference !== null && typeof p.sourceReference !== 'string') return 'provenance.sourceReference must be a string';
  return null;
}

function profileBodyError(b, creating) {
  if (creating ? !nonEmpty(b.name) : b.name !== undefined && !nonEmpty(b.name)) return 'name is required';
  if (b.name !== undefined && b.name.length > 255) return 'name is too long';
  if (b.description !== undefined && b.description !== null && typeof b.description !== 'string') return 'description must be a string';
  if (b.isDefault !== undefined && typeof b.isDefault !== 'boolean') return 'isDefault must be true or false';
  return null;
}

// ── policy profiles ─────────────────────────────────────────────────────────
router.get('/policies', requirePermission('policies:read'), wrap(async (req, res) => {
  res.json(await policy.listProfiles(req.organizationId));
}));
router.post('/policies', requirePermission('policies:manage'), wrap(async (req, res) => {
  const b = req.body || {};
  const e = profileBodyError(b, true); if (e) return bad(res, e);
  res.status(201).json(await policy.createProfile(req.organizationId, req.user.id, b));
}));
router.get('/policies/:id', requirePermission('policies:read'), wrap(async (req, res) => {
  const p = await policy.getProfile(req.organizationId, req.params.id);
  return p ? res.json(p) : notFound(res);
}));
router.patch('/policies/:id', requirePermission('policies:manage'), wrap(async (req, res) => {
  if (!(await policy.getProfile(req.organizationId, req.params.id))) return notFound(res);
  const b = req.body || {};
  const e = profileBodyError(b, false); if (e) return bad(res, e);
  res.json(await policy.updateProfile(req.organizationId, req.params.id, { name: b.name, description: b.description, isDefault: b.isDefault }));
}));

// ── policy versions ─────────────────────────────────────────────────────────
router.get('/policies/:id/versions', requirePermission('policies:read'), wrap(async (req, res) => {
  if (!(await policy.getProfile(req.organizationId, req.params.id))) return notFound(res);
  res.json(await policy.listVersions(req.organizationId, req.params.id));
}));
router.post('/policies/:id/versions', requirePermission('policies:manage'), wrap(async (req, res) => {
  if (!(await policy.getProfile(req.organizationId, req.params.id))) return notFound(res);
  const criteria = (req.body || {}).criteria;
  const e = Q.criteriaError(criteria); if (e) return bad(res, e);
  res.status(201).json(await policy.createVersion(req.organizationId, req.params.id, req.user.id, criteria));
}));
router.get('/policy-versions/:vid', requirePermission('policies:read'), wrap(async (req, res) => {
  const v = await policy.getVersion(req.organizationId, req.params.vid);
  return v ? res.json(v) : notFound(res);
}));
router.put('/policy-versions/:vid', requirePermission('policies:manage'), wrap(async (req, res) => {
  if (!(await policy.getVersionRow(req.organizationId, req.params.vid))) return notFound(res);
  const criteria = (req.body || {}).criteria;
  const e = Q.criteriaError(criteria); if (e) return bad(res, e);
  res.json(await policy.replaceCriteria(req.organizationId, req.params.vid, criteria));
}));
router.post('/policy-versions/:vid/publish', requirePermission('policies:manage'), wrap(async (req, res) => {
  if (!(await policy.getVersionRow(req.organizationId, req.params.vid))) return notFound(res);
  res.json(await policy.publishVersion(req.organizationId, req.params.vid, req.user.id));
}));
router.post('/policy-versions/:vid/retire', requirePermission('policies:manage'), wrap(async (req, res) => {
  if (!(await policy.getVersionRow(req.organizationId, req.params.vid))) return notFound(res);
  res.json(await policy.retireVersion(req.organizationId, req.params.vid));
}));

// ── candidate attributes (contract §2.1, A2 write validation) ──────────────
function attributeError(key, a) {
  const type = Q.CANDIDATE_ATTRIBUTES[key];
  if (!type) return `unknown candidate attribute "${key}"`;
  if (!isObject(a)) return `${key} must be an object`;
  if (!STATUSES.has(a.status)) return `${key}.status must be KNOWN, UNKNOWN or NOT_APPLICABLE`;
  if (a.status === 'KNOWN') {
    if (a.value === null || a.value === undefined) return `${key}: a KNOWN attribute needs a value`;
    if (type === 'integer' && !(Number.isInteger(a.value) && a.value >= 0)) return `${key} must be a whole number ≥ 0`;
    if (type === 'string' && !nonEmpty(a.value)) return `${key} must be text`;
  } else if (a.value !== null && a.value !== undefined) {
    return `${key}: an ${a.status} attribute must not carry a value`;
  }
  const pe = provenanceError(a.provenance);
  return pe ? `${key}: ${pe}` : null;
}

router.get('/opportunities/:id/candidate-attributes', requirePermission('opportunities:read'), wrap(async (req, res) => {
  if (!(await di.getOpportunityRow(req.organizationId, req.params.id))) return notFound(res);
  res.json(await policy.getAttributes(req.organizationId, req.params.id));
}));
router.get('/opportunities/:id/candidate-attributes/history', requirePermission('opportunities:read'), wrap(async (req, res) => {
  if (!(await di.getOpportunityRow(req.organizationId, req.params.id))) return notFound(res);
  res.json(await policy.attributeHistory(req.organizationId, req.params.id));
}));
router.put('/opportunities/:id/candidate-attributes', requirePermission('opportunities:update'), wrap(async (req, res) => {
  if (!(await di.getOpportunityRow(req.organizationId, req.params.id))) return notFound(res);
  const attrs = (req.body || {}).attributes;
  if (!isObject(attrs) || !Object.keys(attrs).length) return bad(res, 'attributes must be a non-empty object');
  for (const [k, a] of Object.entries(attrs)) { const e = attributeError(k, a); if (e) return bad(res, e); }
  const clean = Object.fromEntries(Object.entries(attrs).map(([k, a]) => [k, {
    value: a.status === 'KNOWN' ? (typeof a.value === 'string' ? a.value.trim() : a.value) : null, status: a.status, provenance: a.provenance,
  }]));
  res.json(await policy.putAttributes(req.organizationId, req.params.id, req.user.id, clean));
}));

// ── location evidence (A3) ──────────────────────────────────────────────────
router.get('/properties/:id/location-evidence', requirePermission('properties:read'), wrap(async (req, res) => {
  if (!(await di.getPropertyRow(req.organizationId, req.params.id))) return notFound(res);
  res.json(await policy.getLocationEvidence(req.organizationId, req.params.id));
}));
router.get('/properties/:id/location-evidence/history', requirePermission('properties:read'), wrap(async (req, res) => {
  if (!(await di.getPropertyRow(req.organizationId, req.params.id))) return notFound(res);
  res.json(await policy.locationHistory(req.organizationId, req.params.id));
}));
router.put('/properties/:id/location-evidence', requirePermission('properties:update'), wrap(async (req, res) => {
  if (!(await di.getPropertyRow(req.organizationId, req.params.id))) return notFound(res);
  const b = req.body || {};
  const given = LOCATION_BODY_FIELDS.filter(f => b[f] !== undefined);
  if (!given.length) return bad(res, 'at least one of city, region, postalCode or country is required');
  const limits = { city: 120, region: 120, postalCode: 32, country: 64 };
  const fields = {};
  for (const f of LOCATION_BODY_FIELDS) {
    const v = b[f];
    if (v !== undefined && v !== null && typeof v !== 'string') return bad(res, `${f} must be text or null`);
    const s = typeof v === 'string' && v.trim() ? v.trim() : null;
    if (s && s.length > limits[f]) return bad(res, `${f} is too long`);
    fields[f] = s;
  }
  const pe = provenanceError(b.provenance); if (pe) return bad(res, pe);
  res.json(await policy.putLocationEvidence(req.organizationId, req.params.id, req.user.id, { ...fields, provenance: b.provenance }));
}));

// ── qualification (contract §7) ─────────────────────────────────────────────
function asOfError(v) {
  if (typeof v !== 'string' || !INSTANT.test(v) || Number.isNaN(Date.parse(v))) return 'asOf is required as an ISO-8601 instant, e.g. 2025-06-01T00:00:00Z';
  // A screen can only be reproduced for instants that have already passed.
  if (Date.parse(v) > Date.now()) return 'asOf cannot be in the future';
  return null;
}

router.post('/opportunities/:id/qualify', requirePermission('qualifications:run'), wrap(async (req, res) => {
  const org = req.organizationId;
  const opportunity = await di.getOpportunityRow(org, req.params.id);
  if (!opportunity) return notFound(res);
  const b = req.body || {};
  const ae = asOfError(b.asOf); if (ae) return bad(res, ae);
  if (b.policyVersionId !== undefined && b.policyVersionId !== null && typeof b.policyVersionId !== 'string') return bad(res, 'policyVersionId must be a string');
  if (b.dryRun !== undefined && typeof b.dryRun !== 'boolean') return bad(res, 'dryRun must be true or false');
  const asOf = new Date(b.asOf).toISOString();

  let versionRow;
  if (b.policyVersionId) {
    versionRow = await policy.getVersionRow(org, b.policyVersionId);
    if (!versionRow) return notFound(res);
    if (versionRow.state !== 'PUBLISHED') return res.status(409).json({ error: `Policy version is ${versionRow.state}; only a PUBLISHED version can be used` });
  } else {
    versionRow = await policy.defaultPublishedVersionRow(org);
    if (!versionRow) return res.status(409).json({ error: 'No published policy: publish a version of the organization\'s default policy first' });
  }
  // A4 run precondition: the opportunity must be READY_FOR_QUALIFICATION now.
  if (opportunity.status !== 'READY_FOR_QUALIFICATION') {
    return res.status(409).json({ error: 'Only an opportunity that is READY_FOR_QUALIFICATION can be qualified', status: opportunity.status });
  }
  if (b.dryRun === true) return res.json(await policy.dryRun(org, opportunity, versionRow, asOf));
  res.status(201).json(await policy.recordQualification(org, opportunity.id, versionRow, asOf, req.user.id));
}));
router.get('/opportunities/:id/qualifications', requirePermission('qualifications:read'), wrap(async (req, res) => {
  if (!(await di.getOpportunityRow(req.organizationId, req.params.id))) return notFound(res);
  res.json(await policy.listQualifications(req.organizationId, req.params.id));
}));
router.get('/qualifications/:qid', requirePermission('qualifications:read'), wrap(async (req, res) => {
  const q = await policy.getQualification(req.organizationId, req.params.qid);
  return q ? res.json(q) : notFound(res);
}));

module.exports = router;
