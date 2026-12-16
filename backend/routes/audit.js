// ══════════════════════════════════════════════════════════════
// routes/audit.js
// Tenant-Scoped Read-Only Audit & Event Ledger API
// ══════════════════════════════════════════════════════════════

const express = require('express');
const router = express.Router();
const auditRepo = require('../db/repositories/audit.repo');
const { requirePermission } = require('../middleware/auth');

// GET /api/audit — tenant-scoped audit log query
router.get('/', requirePermission('audit:read'), async (req, res, next) => {
  try {
    const events = await auditRepo.listAuditEvents(req.organizationId, {
      entityType: req.query.entityType,
      entityId: req.query.entityId,
      eventType: req.query.eventType,
      limit: req.query.limit,
    });
    res.json({ events });
  } catch (err) {
    next(err);
  }
});

// Explicitly block any mutation attempts on the immutable ledger
const rejectImmutable = (req, res) => {
  res.status(405).json({ error: 'Audit ledger is immutable; modifications and deletions are forbidden.' });
};

router.put('/', rejectImmutable);
router.put('/:id', rejectImmutable);
router.patch('/', rejectImmutable);
router.patch('/:id', rejectImmutable);
router.delete('/', rejectImmutable);
router.delete('/:id', rejectImmutable);

module.exports = router;
