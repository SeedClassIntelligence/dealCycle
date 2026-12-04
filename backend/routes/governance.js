// ══════════════════════════════════════════════════════════════
// routes/governance.js
// State Transitions, Immutable Entity Versions, & Tenant Policies
// ══════════════════════════════════════════════════════════════

const express = require('express');
const router = express.Router();
const govRepo = require('../db/repositories/governance.repo');
const { requirePermission } = require('../middleware/auth');

function actorFromReq(req) {
  return {
    userId: req.user?.id || null,
    membershipId: req.authorization?.id || null,
    roleId: req.authorization?.roleId || null,
  };
}

// ── STATE TRANSITIONS ─────────────────────────────────────────
router.get('/transitions', requirePermission('governance:read'), async (req, res, next) => {
  try {
    const transitions = await govRepo.listStateTransitions(req.organizationId, {
      entityType: req.query.entityType,
      entityId: req.query.entityId,
    });
    res.json({ transitions });
  } catch (err) {
    next(err);
  }
});

// ── IMMUTABLE ENTITY VERSIONS ─────────────────────────────────
router.get('/versions', requirePermission('governance:read'), async (req, res, next) => {
  try {
    const versions = await govRepo.listEntityVersions(req.organizationId, {
      entityType: req.query.entityType,
      entityId: req.query.entityId,
    });
    res.json({ versions });
  } catch (err) {
    next(err);
  }
});

router.get('/versions/:id', requirePermission('governance:read'), async (req, res, next) => {
  try {
    const version = await govRepo.getEntityVersionById(req.params.id, req.organizationId);
    if (!version) return res.status(404).json({ error: 'Not found' });
    res.json({ version });
  } catch (err) {
    next(err);
  }
});

router.post('/versions', requirePermission('governance:write'), async (req, res, next) => {
  try {
    const { entityType, entityId, parentVersionId, label, payload } = req.body || {};
    if (!entityType || !entityId || payload === undefined) {
      return res.status(400).json({ error: 'entityType, entityId, and payload are required' });
    }
    const version = await govRepo.createEntityVersion({
      organizationId: req.organizationId,
      entityType,
      entityId,
      parentVersionId: parentVersionId || null,
      label: label || null,
      payload,
      actor: actorFromReq(req),
      correlationId: req.correlationId,
    });
    res.status(201).json({ version });
  } catch (err) {
    next(err);
  }
});

router.put('/versions/:id', requirePermission('governance:write'), async (req, res, next) => {
  try {
    const { label, payload } = req.body || {};
    const version = await govRepo.updateEntityVersion(req.params.id, req.organizationId, {
      label,
      payload,
      actor: actorFromReq(req),
      correlationId: req.correlationId,
    });
    if (!version) return res.status(404).json({ error: 'Not found' });
    res.json({ version });
  } catch (err) {
    if (err.status === 409) return res.status(409).json({ error: err.message });
    next(err);
  }
});

router.post('/versions/:id/lock', requirePermission('governance:write'), async (req, res, next) => {
  try {
    const version = await govRepo.lockEntityVersion(req.params.id, req.organizationId, {
      reason: req.body?.reason || null,
      actor: actorFromReq(req),
      correlationId: req.correlationId,
    });
    if (!version) return res.status(404).json({ error: 'Not found' });
    res.json({ version });
  } catch (err) {
    if (err.status === 409) return res.status(409).json({ error: err.message });
    next(err);
  }
});

// ── TENANT POLICY-VERSION FRAMEWORK ───────────────────────────
router.get('/policies', requirePermission('governance:read'), async (req, res, next) => {
  try {
    const profiles = await govRepo.listPolicyProfiles(req.organizationId);
    res.json({ profiles });
  } catch (err) {
    next(err);
  }
});

router.post('/policies', requirePermission('policies:manage'), async (req, res, next) => {
  try {
    const { code, name, category, rules, sourceCitation, lastVerifiedAt } = req.body || {};
    if (!code || !name || !rules) {
      return res.status(400).json({ error: 'code, name, and rules are required' });
    }
    const created = await govRepo.createPolicyProfile({
      organizationId: req.organizationId,
      code,
      name,
      category: category || 'underwriting_policy',
      rules,
      sourceCitation: sourceCitation || null,
      lastVerifiedAt: lastVerifiedAt || null,
      actor: actorFromReq(req),
      correlationId: req.correlationId,
    });
    res.status(201).json({
      profile: created.profile,
      version: created.version,
      profileId: created.profile.id,
      versionId: created.version.id,
    });
  } catch (err) {
    if (err.code === '23505') return res.status(409).json({ error: 'Policy profile code already exists in organization' });
    next(err);
  }
});

router.post('/policies/:profileId/versions', requirePermission('policies:manage'), async (req, res, next) => {
  try {
    const { rules, sourceCitation, lastVerifiedAt } = req.body || {};
    if (!rules) return res.status(400).json({ error: 'rules is required' });
    const version = await govRepo.createPolicyVersion(req.params.profileId, req.organizationId, {
      rules,
      sourceCitation: sourceCitation || null,
      lastVerifiedAt: lastVerifiedAt || null,
      actor: actorFromReq(req),
      correlationId: req.correlationId,
    });
    if (!version) return res.status(404).json({ error: 'Not found' });
    res.status(201).json({ version, id: version.id });
  } catch (err) {
    next(err);
  }
});

router.put('/policies/:profileId/versions/:versionId', requirePermission('policies:manage'), async (req, res, next) => {
  try {
    const { rules, sourceCitation, lastVerifiedAt } = req.body || {};
    const version = await govRepo.updatePolicyVersion(req.params.profileId, req.params.versionId, req.organizationId, {
      rules,
      sourceCitation,
      lastVerifiedAt,
      actor: actorFromReq(req),
      correlationId: req.correlationId,
    });
    if (!version) return res.status(404).json({ error: 'Not found' });
    res.json({ version });
  } catch (err) {
    if (err.status === 409) return res.status(409).json({ error: err.message });
    next(err);
  }
});

router.post('/policies/:profileId/versions/:versionId/activate', requirePermission('policies:manage'), async (req, res, next) => {
  try {
    const version = await govRepo.activatePolicyVersion(req.params.profileId, req.params.versionId, req.organizationId, {
      reason: req.body?.reason || null,
      actor: actorFromReq(req),
      correlationId: req.correlationId,
    });
    if (!version) return res.status(404).json({ error: 'Not found' });
    res.json({ version });
  } catch (err) {
    if (err.status === 409) return res.status(409).json({ error: err.message });
    next(err);
  }
});

router.get('/policies/:profileId/active', requirePermission('governance:read'), async (req, res, next) => {
  try {
    const version = await govRepo.getActivePolicyVersion(req.params.profileId, req.organizationId);
    if (!version) return res.status(404).json({ error: 'Not found' });
    res.json({ version });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
