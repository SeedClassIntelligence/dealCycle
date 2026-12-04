// ══════════════════════════════════════════════════════════════
// routes/finance.js
// DEVOS-CF-1: Construction Finance, Live ACR, Change Orders,
//             Lien Waivers & 1-Click Lender Draw Packages
// ══════════════════════════════════════════════════════════════

const express = require('express');
const router = express.Router();
const finRepo = require('../db/repositories/finance.repo');
const { requirePermission } = require('../middleware/auth');

function actorFromReq(req) {
  return {
    userId: req.user?.id || null,
    membershipId: req.authorization?.id || null,
    roleId: req.authorization?.roleId || null,
  };
}

router.get('/projects/:projectId/acr', requirePermission('finance:read'), async (req, res, next) => {
  try {
    const acr = await finRepo.computeProjectACR(req.params.projectId, req.organizationId);
    if (!acr) return res.status(404).json({ error: 'Not found' });
    res.json(acr);
  } catch (err) {
    next(err);
  }
});

router.post('/projects/:projectId/budget-lines', requirePermission('finance:write'), async (req, res, next) => {
  try {
    const budgetLine = await finRepo.createBudgetLine(
      req.params.projectId,
      req.organizationId,
      req.body || {},
      actorFromReq(req),
      req.correlationId
    );
    if (!budgetLine) return res.status(404).json({ error: 'Not found' });
    res.status(201).json({ budgetLine });
  } catch (err) {
    if ([400, 404].includes(err.status)) return res.status(err.status).json({ error: err.message });
    next(err);
  }
});

router.post('/projects/:projectId/change-orders', requirePermission('finance:write'), async (req, res, next) => {
  try {
    const changeOrder = await finRepo.createChangeOrder(
      req.params.projectId,
      req.organizationId,
      req.body || {},
      actorFromReq(req),
      req.correlationId
    );
    if (!changeOrder) return res.status(404).json({ error: 'Not found' });
    res.status(201).json({ changeOrder });
  } catch (err) {
    if ([400, 404].includes(err.status)) return res.status(err.status).json({ error: err.message });
    next(err);
  }
});

router.patch('/change-orders/:coId/status', requirePermission('finance:approve'), async (req, res, next) => {
  try {
    const changeOrder = await finRepo.updateChangeOrderStatus(
      req.params.coId,
      req.organizationId,
      req.body?.status,
      actorFromReq(req),
      req.correlationId
    );
    if (!changeOrder) return res.status(404).json({ error: 'Not found' });
    res.json({ changeOrder });
  } catch (err) {
    if ([400, 409].includes(err.status)) return res.status(err.status).json({ error: err.message });
    next(err);
  }
});

router.get('/projects/:projectId/draws', requirePermission('finance:read'), async (req, res, next) => {
  try {
    const draws = await finRepo.listProjectDraws(req.params.projectId, req.organizationId);
    if (!draws) return res.status(404).json({ error: 'Not found' });
    res.json({ draws });
  } catch (err) {
    next(err);
  }
});

router.post('/projects/:projectId/draws', requirePermission('finance:write'), async (req, res, next) => {
  try {
    const draw = await finRepo.createDrawRequest(
      req.params.projectId,
      req.organizationId,
      req.body || {},
      actorFromReq(req),
      req.correlationId
    );
    if (!draw) return res.status(404).json({ error: 'Not found' });
    res.status(201).json({ draw });
  } catch (err) {
    next(err);
  }
});

router.post('/draws/:drawId/items', requirePermission('finance:write'), async (req, res, next) => {
  try {
    const result = await finRepo.addDrawLineItem(
      req.params.drawId,
      req.organizationId,
      req.body || {},
      actorFromReq(req),
      req.correlationId
    );
    if (!result) return res.status(404).json({ error: 'Not found' });
    res.status(201).json(result);
  } catch (err) {
    if ([400, 404, 409].includes(err.status)) return res.status(err.status).json({ error: err.message });
    next(err);
  }
});

router.patch('/draw-items/:itemId/lien-waiver', requirePermission('finance:write'), async (req, res, next) => {
  try {
    const item = await finRepo.updateLienWaiverStatus(
      req.params.itemId,
      req.organizationId,
      req.body?.lienWaiverStatus,
      req.body?.documentId,
      actorFromReq(req),
      req.correlationId
    );
    if (!item) return res.status(404).json({ error: 'Not found' });
    res.json({ item });
  } catch (err) {
    if (err.status === 400) return res.status(400).json({ error: err.message });
    next(err);
  }
});

router.post('/draws/:drawId/submit', requirePermission('finance:write'), async (req, res, next) => {
  try {
    const draw = await finRepo.submitDrawPackage(
      req.params.drawId,
      req.organizationId,
      actorFromReq(req),
      req.correlationId
    );
    if (!draw) return res.status(404).json({ error: 'Not found' });
    res.json({ draw });
  } catch (err) {
    if ([400, 409, 422].includes(err.status)) return res.status(err.status).json({ error: err.message });
    next(err);
  }
});

router.post('/draws/:drawId/fund', requirePermission('finance:approve'), async (req, res, next) => {
  try {
    const draw = await finRepo.fundDrawRequest(
      req.params.drawId,
      req.organizationId,
      actorFromReq(req),
      req.correlationId
    );
    if (!draw) return res.status(404).json({ error: 'Not found' });
    res.json({ draw });
  } catch (err) {
    if ([400, 409].includes(err.status)) return res.status(err.status).json({ error: err.message });
    next(err);
  }
});

module.exports = router;
