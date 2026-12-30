// ══════════════════════════════════════════════════════════════
// routes/decisions.js
// Tenant Delegated Authority Rules & Immutable Decision Protection
// ══════════════════════════════════════════════════════════════

const express = require('express');
const router = express.Router();
const decRepo = require('../db/repositories/decisions.repo');
const { requirePermission } = require('../middleware/auth');

function actorFromReq(req) {
  return {
    userId: req.user?.id || null,
    membershipId: req.authorization?.id || null,
    roleId: req.authorization?.roleId || null,
  };
}

router.get('/authority-rules', requirePermission('decisions:read'), async (req, res, next) => {
  try {
    const rules = await decRepo.listAuthorityRules(req.organizationId);
    res.json({ rules });
  } catch (err) {
    next(err);
  }
});

router.post('/authority-rules', requirePermission('decisions:authority:manage'), async (req, res, next) => {
  try {
    const { roleId, maxCapitalAmount, allowedScopes, dualApprovalRequired } = req.body || {};
    if (!roleId || maxCapitalAmount === undefined) {
      return res.status(400).json({ error: 'roleId and maxCapitalAmount are required' });
    }
    const rule = await decRepo.upsertAuthorityRule(req.organizationId, {
      roleId,
      maxCapitalAmount,
      allowedScopes: allowedScopes || [],
      dualApprovalRequired: Boolean(dualApprovalRequired),
      actor: actorFromReq(req),
      correlationId: req.correlationId,
    });
    res.status(201).json({ rule });
  } catch (err) {
    next(err);
  }
});

// Decisions are immutable historical records — supersede rather than delete/edit
const rejectImmutableDecision = (req, res) => {
  res.status(405).json({ error: 'Decision records are immutable; issue a superseding decision instead.' });
};

router.put('/:id', rejectImmutableDecision);
router.patch('/:id', rejectImmutableDecision);
router.delete('/:id', rejectImmutableDecision);

module.exports = router;
