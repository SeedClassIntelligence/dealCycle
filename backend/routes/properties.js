// ══════════════════════════════════════════════════════════════
// routes/properties.js
// Multi-Parcel Property Intelligence & 3-Tier Yield Tracking
// ══════════════════════════════════════════════════════════════

const express = require('express');
const router = express.Router();
const propRepo = require('../db/repositories/properties.repo');
const { requirePermission } = require('../middleware/auth');

function actorFromReq(req) {
  return {
    userId: req.user?.id || null,
    membershipId: req.authorization?.id || null,
    roleId: req.authorization?.roleId || null,
  };
}

router.get('/', requirePermission('properties:read'), async (req, res, next) => {
  try {
    const properties = await propRepo.listProperties(req.organizationId);
    res.json({ properties });
  } catch (err) {
    next(err);
  }
});

router.get('/:id', requirePermission('properties:read'), async (req, res, next) => {
  try {
    const property = await propRepo.getPropertyById(req.params.id, req.organizationId);
    if (!property) return res.status(404).json({ error: 'Not found' });
    res.json({ property });
  } catch (err) {
    next(err);
  }
});

router.post('/', requirePermission('properties:write'), async (req, res, next) => {
  try {
    if (!req.body?.name) return res.status(400).json({ error: 'name is required' });
    const property = await propRepo.createProperty(
      req.organizationId,
      req.body,
      actorFromReq(req),
      req.correlationId
    );
    res.status(201).json({ property });
  } catch (err) {
    next(err);
  }
});

router.post('/:id/parcels', requirePermission('properties:write'), async (req, res, next) => {
  try {
    if (!req.body?.apn) return res.status(400).json({ error: 'apn is required' });
    const parcel = await propRepo.addParcel(
      req.params.id,
      req.organizationId,
      req.body,
      actorFromReq(req),
      req.correlationId
    );
    if (!parcel) return res.status(404).json({ error: 'Not found' });
    res.status(201).json({ parcel });
  } catch (err) {
    if (err.code === '23505') return res.status(409).json({ error: 'Parcel APN already exists on this property' });
    next(err);
  }
});

module.exports = router;
