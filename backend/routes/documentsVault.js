// ══════════════════════════════════════════════════════════════
// routes/documentsVault.js
// Versioned Blueprint / Schematic / Deal Document Vault API
// ══════════════════════════════════════════════════════════════

const express = require('express');
const router = express.Router();
const vaultRepo = require('../db/repositories/documentVault.repo');
const { requirePermission } = require('../middleware/auth');

function actorFromReq(req) {
  return {
    userId: req.user?.id || null,
    membershipId: req.authorization?.id || null,
    roleId: req.authorization?.roleId || null,
  };
}

router.get('/:assetId', requirePermission('documents_vault:read'), async (req, res, next) => {
  try {
    const data = await vaultRepo.getDocumentAsset(req.params.assetId, req.organizationId);
    if (!data) return res.status(404).json({ error: 'Not found' });
    res.json(data);
  } catch (err) {
    next(err);
  }
});

router.post('/:assetId/versions', requirePermission('documents_vault:write'), async (req, res, next) => {
  try {
    const data = await vaultRepo.addDocumentVersion(
      req.params.assetId,
      req.organizationId,
      req.body || {},
      actorFromReq(req),
      req.correlationId
    );
    if (!data) return res.status(404).json({ error: 'Not found' });
    res.status(201).json(data);
  } catch (err) {
    if (err.status === 400) return res.status(400).json({ error: err.message });
    next(err);
  }
});

module.exports = router;
