// ═══════════════════════════════════════════════
// routes/admin.js
// Backed by durable PostgreSQL aggregations
// ═══════════════════════════════════════════════

const express = require('express');
const router = express.Router();
const adminRepo = require('../db/repositories/admin.repo');
const invitationsRepo = require('../db/repositories/invitations.repo');
const { adminOnly } = require('../middleware/auth');
const { query } = require('../db/pool');

const isSingleTenantMode = () =>
  ['1', 'true', 'yes'].includes(String(process.env.SINGLE_TENANT_MODE || '').trim().toLowerCase());

function blockMultiTenantInSingleTenant(req, res, next) {
  if (isSingleTenantMode()) {
    return res.status(403).json({
      error: 'Single-Tenant Private License: Multi-tenant organization management and resale are disabled on this instance.',
    });
  }
  return next();
}

function adminOrOrgAdmin(req, res, next) {
  const perms = req.authorization?.permissions || [];
  if (perms.includes('platform:admin:stats') || perms.includes('org:admin:manage')) {
    return next();
  }
  return res.status(403).json({ error: 'Forbidden — admin access required' });
}

// Platform overview stats
router.get('/stats', blockMultiTenantInSingleTenant, adminOnly, async (req, res, next) => {
  try {
    const stats = await adminRepo.getStats();
    res.json(stats);
  } catch (err) {
    next(err);
  }
});

// All organizations
router.get('/orgs', blockMultiTenantInSingleTenant, adminOnly, async (req, res, next) => {
  try {
    const orgs = await adminRepo.getOrganizations();
    res.json(orgs);
  } catch (err) {
    next(err);
  }
});

router.get('/orgs/:id', blockMultiTenantInSingleTenant, adminOnly, async (req, res, next) => {
  try {
    const org = await adminRepo.getOrgById(req.params.id);
    if (!org) return res.status(404).json({ error: 'Not found' });
    res.json(org);
  } catch (err) {
    next(err);
  }
});

// Inbound public intake, demo & consulting requests queue
router.get('/inbound-requests', adminOrOrgAdmin, async (req, res, next) => {
  try {
    const { rows } = await query(
      `SELECT * FROM public_intake_requests
       ORDER BY CASE WHEN status = 'NEW' THEN 0 WHEN status = 'REVIEWED' THEN 1 ELSE 2 END, created_at DESC
       LIMIT 100`
    );
    res.json({ requests: rows });
  } catch (err) {
    next(err);
  }
});

router.patch('/inbound-requests/:id', adminOrOrgAdmin, async (req, res, next) => {
  try {
    const { status, generateInvite, roleId } = req.body || {};
    const existing = await query('SELECT * FROM public_intake_requests WHERE id = $1', [req.params.id]);
    if (existing.rows.length === 0) return res.status(404).json({ error: 'Inbound request not found' });
    const item = existing.rows[0];

    let nextStatus = String(status || item.status).toUpperCase();
    let inviteLink = item.invite_link || null;

    if (generateInvite) {
      const inv = await invitationsRepo.create({
        organizationId: req.organizationId,
        email: item.contact_email,
        roleId: roleId || 'org_admin',
        createdBy: req.user.id,
      });
      if (inv && inv.token) {
        inviteLink = `?invite=${inv.token}`;
        nextStatus = 'INVITED';
      }
    }

    if (!['NEW', 'REVIEWED', 'INVITED', 'ARCHIVED'].includes(nextStatus)) {
      return res.status(400).json({ error: 'Invalid status' });
    }

    const { rows } = await query(`
      UPDATE public_intake_requests
      SET status = $1,
          invite_link = COALESCE($2, invite_link),
          reviewed_by = $3,
          updated_at = NOW()
      WHERE id = $4
      RETURNING *
    `, [nextStatus, inviteLink, req.user?.email || req.user?.id || 'master_admin', item.id]);

    res.json({ request: rows[0] });
  } catch (err) {
    next(err);
  }
});

// Health check (detailed)
router.get('/health', adminOnly, async (req, res) => {
  res.json({
    status: 'ok',
    services: {
      api: 'running',
      database: 'postgresql (active)',
      auth: 'jwt (active)',
    },
    memory: process.memoryUsage(),
    uptime: process.uptime(),
    timestamp: new Date().toISOString(),
  });
});

module.exports = router;
