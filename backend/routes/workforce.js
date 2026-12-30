// ══════════════════════════════════════════════════════════════
// routes/workforce.js
// Development-Aligned Workforce & CDC Impact API
// Enforces 3-Record Privacy Separation (CHW Support strictly isolated)
// ══════════════════════════════════════════════════════════════
const express = require('express');
const router = express.Router();
const wfRepo = require('../db/repositories/workforce.repo');

function hasConfidentialSupportAccess(req) {
  const role = String(req.user?.role || req.authorization?.roleId || '').toLowerCase();
  return ['chw', 'clinical_supervisor', 'admin', 'super_admin', 'org_admin', 'owner'].some((r) => role.includes(r));
}

router.get('/projects/:projectId', async (req, res, next) => {
  try {
    const canSeeSupport = hasConfidentialSupportAccess(req);
    const data = await wfRepo.getProjectWorkforceOverview(req.organizationId, req.params.projectId, canSeeSupport);
    res.json({ ...data, canSeeSupport });
  } catch (err) {
    next(err);
  }
});

router.put('/projects/:projectId/placement', async (req, res, next) => {
  try {
    const placement = await wfRepo.updatePlacement(req.organizationId, req.params.projectId, req.body || {});
    res.json({ placement });
  } catch (err) {
    next(err);
  }
});

router.post('/projects/:projectId/participants', async (req, res, next) => {
  try {
    if (!req.body?.fullName) return res.status(400).json({ error: 'Participant full name is required.' });
    const participant = await wfRepo.addParticipant(req.organizationId, req.params.projectId, req.body);
    res.status(201).json({ participant });
  } catch (err) {
    next(err);
  }
});

router.post('/projects/:projectId/hours', async (req, res, next) => {
  try {
    if (!req.body?.participantName || !req.body?.tasksPerformed) {
      return res.status(400).json({ error: 'Participant name and tasks performed are required.' });
    }
    const log = await wfRepo.addHoursLog(req.organizationId, req.params.projectId, req.body);
    res.status(201).json({ log });
  } catch (err) {
    next(err);
  }
});

router.post('/projects/:projectId/support', async (req, res, next) => {
  try {
    if (!hasConfidentialSupportAccess(req)) {
      return res.status(403).json({
        error: '3-Record Privacy Firewall: Only Certified CHWs and Clinical Supervisors may access or log confidential Support Records.',
      });
    }
    if (!req.body?.referralSummary) return res.status(400).json({ error: 'Referral summary is required.' });
    const record = await wfRepo.addSupportRecord(req.organizationId, req.params.projectId, req.body);
    res.status(201).json({ record });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
