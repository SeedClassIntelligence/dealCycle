// ══════════════════════════════════════════════════════════════
// routes/agreements.js
// Agreement Templates, Tailored Deal Agreements, & Multi-Party Signing
// ══════════════════════════════════════════════════════════════

const express = require('express');
const router = express.Router();
const agrRepo = require('../db/repositories/agreements.repo');
const { requirePermission } = require('../middleware/auth');

function actorFromReq(req) {
  return {
    userId: req.user?.id || null,
    membershipId: req.authorization?.id || null,
    roleId: req.authorization?.roleId || null,
  };
}

router.get('/templates', requirePermission('agreements:read'), async (req, res, next) => {
  try {
    const templates = await agrRepo.listTemplates(req.organizationId);
    res.json({ templates });
  } catch (err) {
    next(err);
  }
});

router.post('/templates', requirePermission('agreements:write'), async (req, res, next) => {
  try {
    const { code, name, bodyTemplate } = req.body || {};
    if (!code || !name || !bodyTemplate) {
      return res.status(400).json({ error: 'code, name, and bodyTemplate are required' });
    }
    const template = await agrRepo.createTemplate(
      req.organizationId,
      req.body,
      actorFromReq(req),
      req.correlationId
    );
    res.status(201).json({ template });
  } catch (err) {
    if (err.code === '23505') return res.status(409).json({ error: 'Template code already exists in organization' });
    next(err);
  }
});

router.get('/:id', requirePermission('agreements:read'), async (req, res, next) => {
  try {
    const data = await agrRepo.getDealAgreementById(req.params.id, req.organizationId);
    if (!data) return res.status(404).json({ error: 'Not found' });
    res.json(data);
  } catch (err) {
    next(err);
  }
});

router.put('/:id', requirePermission('agreements:write'), async (req, res, next) => {
  try {
    const agreement = await agrRepo.updateDealAgreement(
      req.params.id,
      req.organizationId,
      req.body || {},
      actorFromReq(req),
      req.correlationId
    );
    if (!agreement) return res.status(404).json({ error: 'Not found' });
    res.json({ agreement });
  } catch (err) {
    if (err.status === 409) return res.status(409).json({ error: err.message });
    next(err);
  }
});

router.post('/:id/send', requirePermission('agreements:write'), async (req, res, next) => {
  try {
    const agreement = await agrRepo.sendDealAgreement(req.params.id, req.organizationId, {
      reason: req.body?.reason || null,
      actor: actorFromReq(req),
      correlationId: req.correlationId,
    });
    if (!agreement) return res.status(404).json({ error: 'Not found' });
    res.json({ agreement });
  } catch (err) {
    if (err.status === 409) return res.status(409).json({ error: err.message });
    next(err);
  }
});

router.post('/:id/sign', requirePermission('agreements:sign'), async (req, res, next) => {
  try {
    const { signatureId, typedName, consentAccepted } = req.body || {};
    const result = await agrRepo.signDealAgreement(req.params.id, req.organizationId, {
      signatureId,
      typedName,
      consentAccepted: Boolean(consentAccepted),
      signerIp: req.ip || req.socket?.remoteAddress || '127.0.0.1',
      actor: actorFromReq(req),
      correlationId: req.correlationId,
    });
    if (!result) return res.status(404).json({ error: 'Not found' });
    res.json(result);
  } catch (err) {
    if ([400, 404, 409].includes(err.status)) return res.status(err.status).json({ error: err.message });
    next(err);
  }
});

module.exports = router;
