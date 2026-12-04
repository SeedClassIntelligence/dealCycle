// ══════════════════════════════════════════════════════════════
// routes/underwriting.js
// Feasibility Studio Calculator & Immutable Underwriting Models
// ══════════════════════════════════════════════════════════════

const express = require('express');
const router = express.Router();
const uwRepo = require('../db/repositories/underwriting.repo');
const { calculateFeasibility } = require('../services/feasibilityEngine');
const { lookupParcelEntitlements } = require('../services/parcelIntelligence');
const { requirePermission } = require('../middleware/auth');

function actorFromReq(req) {
  return {
    userId: req.user?.id || null,
    membershipId: req.authorization?.id || null,
    roleId: req.authorization?.roleId || null,
  };
}

// Stateless deterministic Feasibility Studio calculation
router.post('/calculate', requirePermission('underwriting:read'), (req, res, next) => {
  try {
    const inputs = req.body?.inputs || req.body;
    const results = calculateFeasibility(inputs);
    res.json({ results });
  } catch (err) {
    if (err.status === 400) return res.status(400).json({ error: err.message });
    next(err);
  }
});

// Live Public Government GIS Entitlement Lookup (HUD QCT/DDA, FEMA Flood, Opportunity Zone)
router.post('/parcel-lookup', requirePermission('underwriting:read'), async (req, res, next) => {
  try {
    const address = req.body?.address;
    if (!address || !String(address).trim()) {
      return res.status(400).json({ error: 'Parcel address is required.' });
    }
    const result = await lookupParcelEntitlements(address);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

router.get('/:id', requirePermission('underwriting:read'), async (req, res, next) => {
  try {
    const data = await uwRepo.getUnderwritingModelById(req.params.id, req.organizationId);
    if (!data) return res.status(404).json({ error: 'Not found' });
    res.json(data);
  } catch (err) {
    next(err);
  }
});

router.put('/:id', requirePermission('underwriting:write'), async (req, res, next) => {
  try {
    const model = await uwRepo.updateUnderwritingModel(req.params.id, req.organizationId, {
      label: req.body?.label,
      inputs: req.body?.inputs,
      metadata: req.body?.metadata,
      actor: actorFromReq(req),
      correlationId: req.correlationId,
    });
    if (!model) return res.status(404).json({ error: 'Not found' });
    res.json({ model });
  } catch (err) {
    if ([400, 409].includes(err.status)) return res.status(err.status).json({ error: err.message });
    next(err);
  }
});

router.post('/:id/submit', requirePermission('underwriting:submit'), async (req, res, next) => {
  try {
    const model = await uwRepo.submitUnderwritingModel(req.params.id, req.organizationId, {
      actor: actorFromReq(req),
      correlationId: req.correlationId,
    });
    if (!model) return res.status(404).json({ error: 'Not found' });
    res.json({ model });
  } catch (err) {
    if (err.status === 422) {
      return res.status(422).json({ error: err.message, missingItems: err.missingItems || [] });
    }
    if (err.status === 409) return res.status(409).json({ error: err.message });
    next(err);
  }
});

module.exports = router;
