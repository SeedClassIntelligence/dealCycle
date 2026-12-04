// ══════════════════════════════════════════════════════════════
// routes/workspace.js
// DEVOS-EF-4: Self-Serve Tenant Onboarding, RACI & Approval Chains
// ══════════════════════════════════════════════════════════════

const express = require('express');
const router = express.Router();
const wsRepo = require('../db/repositories/workspace.repo');
const { requirePermission } = require('../middleware/auth');

function actorFromReq(req) {
  return {
    userId: req.user?.id || null,
    membershipId: req.authorization?.id || null,
    roleId: req.authorization?.roleId || null,
  };
}

router.get('/onboarding', requirePermission('workspace:read'), async (req, res, next) => {
  try {
    const state = await wsRepo.getOnboardingState(req.organizationId);
    if (!state) return res.status(404).json({ error: 'Not found' });
    res.json(state);
  } catch (err) {
    next(err);
  }
});

router.put('/onboarding', requirePermission('workspace:configure'), async (req, res, next) => {
  try {
    const config = await wsRepo.saveOnboardingConfig(
      req.organizationId,
      req.body || {},
      actorFromReq(req),
      req.correlationId
    );
    if (!config) return res.status(404).json({ error: 'Not found' });
    res.json({ config });
  } catch (err) {
    if (err.status === 400) return res.status(400).json({ error: err.message });
    next(err);
  }
});

router.put('/raci', requirePermission('workspace:configure'), async (req, res, next) => {
  try {
    const raci = await wsRepo.saveRaciMatrix(
      req.organizationId,
      req.body?.assignments,
      actorFromReq(req),
      req.correlationId
    );
    res.json({ raci });
  } catch (err) {
    if (err.status === 400) return res.status(400).json({ error: err.message });
    next(err);
  }
});

router.post('/approval-chains', requirePermission('workspace:configure'), async (req, res, next) => {
  try {
    const chain = await wsRepo.createApprovalChain(
      req.organizationId,
      req.body || {},
      actorFromReq(req),
      req.correlationId
    );
    res.status(201).json({ chain });
  } catch (err) {
    if (err.status === 400) return res.status(400).json({ error: err.message });
    next(err);
  }
});

router.get('/approvals', requirePermission('workspace:read'), async (req, res, next) => {
  try {
    const requests = await wsRepo.listApprovalRequests(req.organizationId);
    res.json({ requests });
  } catch (err) {
    next(err);
  }
});

router.post('/approvals', requirePermission('approvals:participate'), async (req, res, next) => {
  try {
    const request = await wsRepo.createApprovalRequest(
      req.organizationId,
      req.body || {},
      actorFromReq(req),
      req.correlationId
    );
    res.status(201).json({ request });
  } catch (err) {
    if ([400, 404].includes(err.status)) return res.status(err.status).json({ error: err.message });
    next(err);
  }
});

router.post('/approvals/:requestId/decide', requirePermission('approvals:participate'), async (req, res, next) => {
  try {
    const request = await wsRepo.decideApprovalStep(
      req.params.requestId,
      req.organizationId,
      req.body || {},
      actorFromReq(req),
      req.correlationId
    );
    if (!request) return res.status(404).json({ error: 'Not found' });
    res.json({ request });
  } catch (err) {
    if ([400, 403, 409].includes(err.status)) return res.status(err.status).json({ error: err.message });
    next(err);
  }
});

module.exports = router;
