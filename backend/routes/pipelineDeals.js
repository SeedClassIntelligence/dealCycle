// ══════════════════════════════════════════════════════════════
// routes/pipelineDeals.js
// Durable PostgreSQL Pre-Dev Deal Pipeline & Partners CRM API
// ══════════════════════════════════════════════════════════════

const express = require('express');
const router = express.Router();
const repo = require('../db/repositories/pipelineDeals.repo');
const { requirePermission } = require('../middleware/auth');

function actorFromReq(req) {
  return {
    userId: req.user?.id || null,
    membershipId: req.authorization?.id || null,
    roleId: req.authorization?.roleId || null,
    ipAddress: req.ip || req.headers['x-forwarded-for'] || null,
  };
}

// ── Pre-Dev Pipeline Deals ─────────────────────────────────────
router.get('/', requirePermission('opportunities:read'), async (req, res, next) => {
  try {
    const deals = await repo.listDeals(req.organizationId);
    res.json({ deals });
  } catch (err) {
    next(err);
  }
});

router.post('/', requirePermission('opportunities:write'), async (req, res, next) => {
  try {
    if (!req.body?.name) return res.status(400).json({ error: 'Deal name is required' });
    const deal = await repo.createDeal(req.organizationId, req.body, actorFromReq(req), req.correlationId);
    res.status(201).json({ deal });
  } catch (err) {
    next(err);
  }
});

router.put('/:id', requirePermission('opportunities:write'), async (req, res, next) => {
  try {
    const deal = await repo.updateDeal(req.params.id, req.organizationId, req.body || {}, actorFromReq(req), req.correlationId);
    if (!deal) return res.status(404).json({ error: 'Deal not found' });
    res.json({ deal });
  } catch (err) {
    next(err);
  }
});

router.delete('/:id', requirePermission('opportunities:write'), async (req, res, next) => {
  try {
    const deleted = await repo.deleteDeal(req.params.id, req.organizationId, actorFromReq(req), req.correlationId);
    if (!deleted) return res.status(404).json({ error: 'Deal not found' });
    res.json({ deleted: true, id: req.params.id });
  } catch (err) {
    next(err);
  }
});

// ── Partners & Relationship Intelligence CRM ───────────────────
router.get('/crm/organizations', requirePermission('relationships:read'), async (req, res, next) => {
  try {
    const organizations = await repo.listCrmOrgs(req.organizationId);
    res.json({ organizations });
  } catch (err) {
    next(err);
  }
});

router.post('/crm/organizations', requirePermission('relationships:write'), async (req, res, next) => {
  try {
    if (!req.body?.name) return res.status(400).json({ error: 'Organization name is required' });
    const organization = await repo.createCrmOrg(req.organizationId, req.body, actorFromReq(req), req.correlationId);
    res.status(201).json({ organization });
  } catch (err) {
    next(err);
  }
});

router.delete('/crm/organizations/:id', requirePermission('relationships:write'), async (req, res, next) => {
  try {
    const deleted = await repo.deleteCrmOrg(req.params.id, req.organizationId, actorFromReq(req), req.correlationId);
    if (!deleted) return res.status(404).json({ error: 'Organization not found' });
    res.json({ deleted: true, id: req.params.id });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
