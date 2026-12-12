// ══════════════════════════════════════════════════════════════
// routes/opportunities.js
// Opportunity Aggregate, Governed Lifecycle, Party Onboarding & Deal Agreements
// ══════════════════════════════════════════════════════════════

const express = require('express');
const router = express.Router();
const oppRepo = require('../db/repositories/opportunities.repo');
const agrRepo = require('../db/repositories/agreements.repo');
const uwRepo = require('../db/repositories/underwriting.repo');
const oblRepo = require('../db/repositories/obligations.repo');
const decRepo = require('../db/repositories/decisions.repo');
const vaultRepo = require('../db/repositories/documentVault.repo');
const intakeRepo = require('../db/repositories/intakeQueue.repo');
const { requirePermission } = require('../middleware/auth');

function actorFromReq(req) {
  return {
    userId: req.user?.id || null,
    membershipId: req.authorization?.id || null,
    roleId: req.authorization?.roleId || null,
  };
}

router.get('/', requirePermission('opportunities:read'), async (req, res, next) => {
  try {
    const opportunities = await oppRepo.listOpportunities(req.organizationId, req.query.stage || null);
    res.json({ opportunities });
  } catch (err) {
    next(err);
  }
});

router.get('/:id', requirePermission('opportunities:read'), async (req, res, next) => {
  try {
    const opportunity = await oppRepo.getOpportunityById(req.params.id, req.organizationId);
    if (!opportunity) return res.status(404).json({ error: 'Not found' });
    res.json({ opportunity });
  } catch (err) {
    next(err);
  }
});

router.post('/', requirePermission('opportunities:write'), async (req, res, next) => {
  try {
    if (!req.body?.name) return res.status(400).json({ error: 'name is required' });
    const opportunity = await oppRepo.createOpportunity(
      req.organizationId,
      req.body,
      actorFromReq(req),
      req.correlationId
    );
    res.status(201).json({ opportunity });
  } catch (err) {
    if (err.status === 400 || err.status === 404) return res.status(err.status).json({ error: err.message });
    next(err);
  }
});

router.patch('/:id/stage', requirePermission('opportunities:write'), async (req, res, next) => {
  try {
    if (!req.body?.stage) return res.status(400).json({ error: 'stage is required' });
    const opportunity = await oppRepo.transitionOpportunityStage(req.params.id, req.organizationId, {
      stage: req.body.stage,
      reason: req.body.reason || null,
      actor: actorFromReq(req),
      correlationId: req.correlationId,
    });
    if (!opportunity) return res.status(404).json({ error: 'Not found' });
    res.json({ opportunity });
  } catch (err) {
    if (err.status === 400) return res.status(400).json({ error: err.message });
    if (err.status === 409) return res.status(409).json({ error: err.message, blockers: err.blockers || [] });
    next(err);
  }
});

router.get('/:id/parties', requirePermission('opportunities:read'), async (req, res, next) => {
  try {
    const parties = await oppRepo.listOpportunityParties(req.params.id, req.organizationId);
    if (!parties) return res.status(404).json({ error: 'Not found' });
    res.json({ parties });
  } catch (err) {
    next(err);
  }
});

router.post('/:id/parties', requirePermission('opportunities:write'), async (req, res, next) => {
  try {
    const { partyRole, signerName, signerEmail } = req.body || {};
    if (!partyRole || !signerName || !signerEmail) {
      return res.status(400).json({ error: 'partyRole, signerName, and signerEmail are required' });
    }
    const party = await oppRepo.addOpportunityParty(
      req.params.id,
      req.organizationId,
      req.body,
      actorFromReq(req),
      req.correlationId
    );
    if (!party) return res.status(404).json({ error: 'Not found' });
    res.status(201).json({ party });
  } catch (err) {
    next(err);
  }
});

router.post('/:id/agreements', requirePermission('agreements:write'), async (req, res, next) => {
  try {
    if (!req.body?.title) return res.status(400).json({ error: 'title is required' });
    const created = await agrRepo.createDealAgreement(
      req.params.id,
      req.organizationId,
      req.body,
      actorFromReq(req),
      req.correlationId
    );
    if (!created) return res.status(404).json({ error: 'Not found' });
    res.status(201).json(created);
  } catch (err) {
    if (err.status === 404 || err.status === 400) return res.status(err.status).json({ error: err.message });
    next(err);
  }
});

router.post('/:id/underwriting', requirePermission('underwriting:write'), async (req, res, next) => {
  try {
    const created = await uwRepo.createUnderwritingModel(req.params.id, req.organizationId, {
      label: req.body?.label,
      inputs: req.body?.inputs,
      metadata: req.body?.metadata || {},
      sources: req.body?.sources || [],
      policyVersionId: req.body?.policyVersionId || null,
      actor: actorFromReq(req),
      correlationId: req.correlationId,
    });
    if (!created) return res.status(404).json({ error: 'Not found' });
    res.status(201).json(created);
  } catch (err) {
    if (err.status === 400) return res.status(400).json({ error: err.message });
    next(err);
  }
});

router.post('/:id/gates/evaluate', requirePermission('gates:evaluate'), async (req, res, next) => {
  try {
    const evaluation = await uwRepo.runOpportunityGateEvaluation(req.params.id, req.organizationId, {
      gateCode: req.body?.gateCode || 'GATE_3_PRELIMINARY_ECONOMICS',
      policyProfileId: req.body?.policyProfileId || null,
      underwritingInputs: req.body?.underwritingInputs,
      metadata: req.body?.metadata || {},
      actor: actorFromReq(req),
      correlationId: req.correlationId,
    });
    if (!evaluation) return res.status(404).json({ error: 'Not found' });
    res.json({ evaluation });
  } catch (err) {
    if (err.status === 400) return res.status(400).json({ error: err.message });
    next(err);
  }
});

router.post('/:id/obligations', requirePermission('obligations:write'), async (req, res, next) => {
  try {
    const { partyType, partyName, deliverable } = req.body || {};
    if (!partyType || !partyName || !deliverable) {
      return res.status(400).json({ error: 'partyType, partyName, and deliverable are required' });
    }
    const obligation = await oblRepo.createDealObligation(
      req.params.id,
      req.organizationId,
      req.body,
      actorFromReq(req),
      req.correlationId
    );
    if (!obligation) return res.status(404).json({ error: 'Not found' });
    res.status(201).json({ obligation });
  } catch (err) {
    next(err);
  }
});

router.get('/:id/documents', requirePermission('documents_vault:read'), async (req, res, next) => {
  try {
    const documents = await vaultRepo.listOpportunityDocuments(req.params.id, req.organizationId);
    if (!documents) return res.status(404).json({ error: 'Not found' });
    res.json({ documents });
  } catch (err) {
    next(err);
  }
});

router.post('/:id/documents', requirePermission('documents_vault:write'), async (req, res, next) => {
  try {
    const uploaded = await vaultRepo.uploadOpportunityDocument(
      req.params.id,
      req.organizationId,
      req.body || {},
      actorFromReq(req),
      req.correlationId
    );
    if (!uploaded) return res.status(404).json({ error: 'Not found' });
    res.status(201).json(uploaded);
  } catch (err) {
    if (err.status === 400) return res.status(400).json({ error: err.message });
    next(err);
  }
});

router.get('/:id/intake', requirePermission('documents_vault:read'), async (req, res, next) => {
  try {
    const items = await intakeRepo.listOpportunityIntake(req.params.id, req.organizationId);
    if (!items) return res.status(404).json({ error: 'Not found' });
    res.json({ items });
  } catch (err) {
    next(err);
  }
});

router.post('/:id/intake/drop', requirePermission('documents_vault:write'), async (req, res, next) => {
  try {
    const item = await intakeRepo.dropIntakeFile(
      req.params.id,
      req.organizationId,
      req.body || {},
      actorFromReq(req),
      req.correlationId
    );
    if (!item) return res.status(404).json({ error: 'Not found' });
    res.status(201).json({ item });
  } catch (err) {
    if (err.status === 400) return res.status(400).json({ error: err.message });
    next(err);
  }
});

router.get('/:id/decisions', requirePermission('decisions:read'), async (req, res, next) => {
  try {
    const decisions = await decRepo.listOpportunityDecisions(req.params.id, req.organizationId);
    if (!decisions) return res.status(404).json({ error: 'Not found' });
    res.json({ decisions });
  } catch (err) {
    next(err);
  }
});

router.post('/:id/decisions', requirePermission('decisions:issue'), async (req, res, next) => {
  try {
    if (!req.body?.decisionType) return res.status(400).json({ error: 'decisionType is required' });
    const decision = await decRepo.issueDecision(
      req.params.id,
      req.organizationId,
      req.body,
      actorFromReq(req),
      req.correlationId
    );
    if (!decision) return res.status(404).json({ error: 'Not found' });
    res.status(201).json({ decision });
  } catch (err) {
    if ([400, 403, 409].includes(err.status)) return res.status(err.status).json({ error: err.message });
    next(err);
  }
});

router.post('/:id/promote', requirePermission('opportunities:promote'), async (req, res, next) => {
  try {
    const promoted = await decRepo.promoteOpportunityToProject(req.params.id, req.organizationId, {
      reason: req.body?.reason || null,
      actor: actorFromReq(req),
      correlationId: req.correlationId,
    });
    if (!promoted) return res.status(404).json({ error: 'Not found' });
    res.status(201).json(promoted);
  } catch (err) {
    if ([400, 403, 409].includes(err.status)) return res.status(err.status).json({ error: err.message });
    next(err);
  }
});

router.delete('/:id', requirePermission('opportunities:write'), async (req, res, next) => {
  try {
    const { query } = require('../db/pool');
    const existing = await oppRepo.getOpportunityById(req.params.id, req.organizationId);
    if (!existing) return res.status(404).json({ error: 'Deal / Opportunity not found' });

    // Cleanly remove child records referencing this opportunity before deleting
    const childTables = [
      'opportunity_parties',
      'deal_agreements',
      'underwriting_runs',
      'predev_obligations',
      'decision_records',
      'opportunity_documents',
      'opportunity_intake_items',
      'feasibility_versions',
    ];
    for (const tbl of childTables) {
      await query(`DELETE FROM ${tbl} WHERE opportunity_id = $1`, [req.params.id]).catch(() => {});
    }
    await query('DELETE FROM opportunities WHERE id = $1 AND organization_id = $2', [
      req.params.id,
      req.organizationId,
    ]);
    res.json({ deleted: true, id: req.params.id });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
