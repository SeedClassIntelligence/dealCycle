// ══════════════════════════════════════════════════════════════
// routes/relationships.js
// External Organizations & Contacts (Relationship Intelligence)
// ══════════════════════════════════════════════════════════════

const express = require('express');
const router = express.Router();
const relRepo = require('../db/repositories/relationships.repo');
const { requirePermission } = require('../middleware/auth');

function actorFromReq(req) {
  return {
    userId: req.user?.id || null,
    membershipId: req.authorization?.id || null,
    roleId: req.authorization?.roleId || null,
  };
}

router.get('/organizations', requirePermission('relationships:read'), async (req, res, next) => {
  try {
    const organizations = await relRepo.listExternalOrganizations(req.organizationId);
    res.json({ organizations });
  } catch (err) {
    next(err);
  }
});

router.get('/organizations/:id', requirePermission('relationships:read'), async (req, res, next) => {
  try {
    const organization = await relRepo.getExternalOrganizationById(req.params.id, req.organizationId);
    if (!organization) return res.status(404).json({ error: 'Not found' });
    res.json({ organization });
  } catch (err) {
    next(err);
  }
});

router.post('/organizations', requirePermission('relationships:write'), async (req, res, next) => {
  try {
    if (!req.body?.name) return res.status(400).json({ error: 'name is required' });
    const organization = await relRepo.createExternalOrganization(
      req.organizationId,
      req.body,
      actorFromReq(req),
      req.correlationId
    );
    res.status(201).json({ organization });
  } catch (err) {
    next(err);
  }
});

router.get('/contacts', requirePermission('relationships:read'), async (req, res, next) => {
  try {
    const contacts = await relRepo.listContacts(req.organizationId, req.query.externalOrganizationId || null);
    res.json({ contacts });
  } catch (err) {
    next(err);
  }
});

router.post('/contacts', requirePermission('relationships:write'), async (req, res, next) => {
  try {
    if (!req.body?.name) return res.status(400).json({ error: 'name is required' });
    const contact = await relRepo.createContact(
      req.organizationId,
      req.body,
      actorFromReq(req),
      req.correlationId
    );
    res.status(201).json({ contact });
  } catch (err) {
    if (err.status === 404) return res.status(404).json({ error: err.message });
    next(err);
  }
});

module.exports = router;
