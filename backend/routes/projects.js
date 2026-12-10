// ═══════════════════════════════════════════════
// routes/projects.js
// Backed by durable PostgreSQL projects table
// ═══════════════════════════════════════════════

const express = require('express');
const router = express.Router();
const projectsRepo = require('../db/repositories/projects.repo');
const { recordAuditEvent } = require('../db/repositories/audit.repo');
const { requirePermission, authorizeResource } = require('../middleware/auth');

// GET all projects
router.get('/', requirePermission('projects:read'), async (req, res, next) => {
  try {
    const projects = await projectsRepo.getAll(req.organizationId);
    res.json(projects);
  } catch (err) {
    next(err);
  }
});

// GET single project
router.get('/:id', requirePermission('projects:read'), authorizeResource('project'), async (req, res, next) => {
  try {
    const p = await projectsRepo.getById(req.params.id, req.organizationId);
    if (!p) return res.status(404).json({ error: 'Project not found' });
    res.json(p);
  } catch (err) {
    next(err);
  }
});

// CREATE project
router.post('/', requirePermission('projects:create'), async (req, res, next) => {
  try {
    const p = await projectsRepo.create(req.body, req.organizationId);
    await recordAuditEvent({
      organizationId: req.organizationId,
      actorUserId: req.user?.id,
      actorMembershipId: req.authorization?.id,
      actorRole: req.authorization?.roleId,
      eventType: 'PROJECT_CREATED',
      entityType: 'project',
      entityId: p.id,
      previousState: null,
      newState: p,
      correlationId: req.correlationId,
    });
    res.status(201).json(p);
  } catch (err) {
    next(err);
  }
});

// UPDATE project
router.put('/:id', requirePermission('projects:update'), authorizeResource('project'), async (req, res, next) => {
  try {
    const before = await projectsRepo.getById(req.params.id, req.organizationId);
    const p = await projectsRepo.update(req.params.id, req.body, req.organizationId);
    if (!p) return res.status(404).json({ error: 'Project not found' });
    await recordAuditEvent({
      organizationId: req.organizationId,
      actorUserId: req.user?.id,
      actorMembershipId: req.authorization?.id,
      actorRole: req.authorization?.roleId,
      eventType: 'PROJECT_UPDATED',
      entityType: 'project',
      entityId: p.id,
      previousState: before,
      newState: p,
      correlationId: req.correlationId,
    });
    res.json(p);
  } catch (err) {
    next(err);
  }
});

// DELETE project (supports ?force=true to cleanly remove dependent project records)
router.delete('/:id', requirePermission('projects:delete'), authorizeResource('project'), async (req, res, next) => {
  try {
    const force = ['1', 'true', 'yes'].includes(String(req.query.force || '').toLowerCase());
    const before = await projectsRepo.getById(req.params.id, req.organizationId);
    const success = await projectsRepo.deleteProject(req.params.id, req.organizationId, force);
    if (!success) return res.status(404).json({ error: 'Project not found' });
    await recordAuditEvent({
      organizationId: req.organizationId,
      actorUserId: req.user?.id,
      actorMembershipId: req.authorization?.id,
      actorRole: req.authorization?.roleId,
      eventType: 'PROJECT_DELETED',
      entityType: 'project',
      entityId: req.params.id,
      previousState: before,
      newState: null,
      correlationId: req.correlationId,
    });
    res.json({ success: true });
  } catch (err) {
    if (err.code === '23503') { // foreign_key_violation — dependents exist (ON DELETE RESTRICT)
      return res.status(409).json({
        error: 'Project has dependent records (tasks, contracts, permits, capital, channels or documents). Remove or archive them first.',
      });
    }
    next(err);
  }
});

module.exports = router;
