// ══════════════════════════════════════════════════════════════
// routes/intake.js
// DEVOS-DI-7: Smart Intake Queue Review Actions (Confirm / Reject)
// ══════════════════════════════════════════════════════════════

const express = require('express');
const router = express.Router();
const intakeRepo = require('../db/repositories/intakeQueue.repo');
const { requirePermission } = require('../middleware/auth');

function actorFromReq(req) {
  return {
    userId: req.user?.id || null,
    membershipId: req.authorization?.id || null,
    roleId: req.authorization?.roleId || null,
  };
}

router.post('/:itemId/confirm', requirePermission('documents_vault:write'), async (req, res, next) => {
  try {
    const result = await intakeRepo.confirmIntakeItem(
      req.params.itemId,
      req.organizationId,
      req.body || {},
      actorFromReq(req),
      req.correlationId
    );
    if (!result) return res.status(404).json({ error: 'Not found' });
    res.json(result);
  } catch (err) {
    if ([400, 404, 409].includes(err.status)) return res.status(err.status).json({ error: err.message });
    next(err);
  }
});

router.post('/:itemId/reject', requirePermission('documents_vault:write'), async (req, res, next) => {
  try {
    const item = await intakeRepo.rejectIntakeItem(
      req.params.itemId,
      req.organizationId,
      req.body?.reason,
      actorFromReq(req),
      req.correlationId
    );
    if (!item) return res.status(404).json({ error: 'Not found' });
    res.json({ item });
  } catch (err) {
    if ([400, 409].includes(err.status)) return res.status(err.status).json({ error: err.message });
    next(err);
  }
});

module.exports = router;
