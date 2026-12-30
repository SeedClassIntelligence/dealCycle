// ══════════════════════════════════════════════════════════════
// routes/obligations.js
// 30-Party Obligation Templates, 2-Step Receipt->Accept, Waivers & Portfolio View
// ══════════════════════════════════════════════════════════════

const express = require('express');
const router = express.Router();
const oblRepo = require('../db/repositories/obligations.repo');
const { requirePermission } = require('../middleware/auth');

function actorFromReq(req) {
  return {
    userId: req.user?.id || null,
    membershipId: req.authorization?.id || null,
    roleId: req.authorization?.roleId || null,
  };
}

router.get('/templates', requirePermission('obligations:read'), async (req, res, next) => {
  try {
    const templates = await oblRepo.listTemplates(req.organizationId);
    res.json({ templates });
  } catch (err) {
    next(err);
  }
});

router.get('/portfolio', requirePermission('obligations:read'), async (req, res, next) => {
  try {
    const obligations = await oblRepo.listPortfolioObligations(req.organizationId);
    res.json({ obligations });
  } catch (err) {
    next(err);
  }
});

router.patch('/:id/status', requirePermission('obligations:write'), async (req, res, next) => {
  try {
    const { status, documentRef, reviewNotes } = req.body || {};
    if (!status) return res.status(400).json({ error: 'status is required' });
    if (status === 'ACCEPTED' && !req.authorization?.permissions?.includes('obligations:accept')) {
      return res.status(403).json({ error: 'Forbidden — obligations:accept required for step-2 acceptance' });
    }
    const obligation = await oblRepo.updateObligationStatus(req.params.id, req.organizationId, {
      status,
      documentRef,
      reviewNotes,
      actor: actorFromReq(req),
      correlationId: req.correlationId,
    });
    if (!obligation) return res.status(404).json({ error: 'Not found' });
    res.json({ obligation });
  } catch (err) {
    if (err.status === 400) return res.status(400).json({ error: err.message });
    next(err);
  }
});

router.post('/:id/waive', requirePermission('obligations:waive'), async (req, res, next) => {
  try {
    const obligation = await oblRepo.waiveObligation(req.params.id, req.organizationId, {
      reason: req.body?.reason,
      actor: actorFromReq(req),
      correlationId: req.correlationId,
    });
    if (!obligation) return res.status(404).json({ error: 'Not found' });
    res.json({ obligation });
  } catch (err) {
    if (err.status === 400) return res.status(400).json({ error: err.message });
    next(err);
  }
});

module.exports = router;
