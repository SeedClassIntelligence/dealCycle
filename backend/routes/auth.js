// ═══════════════════════════════════════════════
// routes/auth.js
// Login, register, token refresh
// Backed by durable PostgreSQL users table
// ═══════════════════════════════════════════════

const express = require('express');
const bcrypt = require('bcryptjs');
const router = express.Router();
const { signToken, protect } = require('../middleware/auth');
const authRepo = require('../db/repositories/auth.repo');
const securityRepo = require('../db/repositories/security.repo');
const { recordAuditEvent } = require('../db/repositories/audit.repo');
const { query, transaction } = require('../db/pool');

// ── POST /api/auth/login ───────────────────────
router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password required' });
    }

    const user = await authRepo.findByEmail(email);

    // Constant-time compare to mitigate timing enumeration attacks
    const passwordToCheck = user ? user.passwordHash : '$2a$12$invalid.hash.to.prevent.timing';
    const isValid = await bcrypt.compare(password, passwordToCheck);

    if (!user || !isValid || !user.active) {
      if (user?.orgId) {
        recordAuditEvent({
          organizationId: user.orgId,
          actorUserId: user.id,
          eventType: 'USER_LOGIN_FAILED',
          entityType: 'user',
          entityId: user.id,
          newState: { email },
          correlationId: req.correlationId,
          ipAddress: req.ip || req.headers['x-forwarded-for'] || null,
        }).catch(() => {});
      }
      return res.status(401).json({ error: 'Invalid email or password' });
    }

    const memberships = await securityRepo.listActiveMemberships(user.id);
    const selected = memberships.find(m => m.organizationId === user.orgId) || memberships[0] || null;
    const token = signToken({ ...user, orgId: selected?.organizationId || null });

    if (selected?.organizationId) {
      recordAuditEvent({
        organizationId: selected.organizationId,
        actorUserId: user.id,
        actorMembershipId: selected.id || null,
        actorRole: selected.roleId || user.role || null,
        eventType: 'USER_LOGIN',
        entityType: 'user',
        entityId: user.id,
        newState: { email: user.email },
        correlationId: req.correlationId,
        ipAddress: req.ip || req.headers['x-forwarded-for'] || null,
      }).catch(() => {});
    }

    res.json({
      token,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: selected?.roleId || user.role || 'member',
        orgId: selected?.organizationId || null,
      },
    });

  } catch (err) {
    console.error('Login error:', err);
    res.status(500).json({ error: 'Login failed' });
  }
});

// ── POST /api/auth/register (Legacy invite-only guard preserved for EF-2) ──
router.post('/register', async (req, res) => {
  return res.status(403).json({
    error: 'Public registration is disabled; an authorized invitation is required',
  });
});

// ── POST /api/auth/signup-organization (Self-Serve New Isolated Tenant Signup) ──
router.post('/signup-organization', async (req, res) => {
  try {
    const orgName = String(req.body?.organizationName || '').trim();
    const fullName = String(req.body?.name || '').trim();
    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');
    const orgType = String(req.body?.organizationType || 'Real Estate Developer').trim();

    if (!orgName || !fullName || !email || password.length < 8) {
      return res.status(400).json({
        error: 'Organization name, full name, valid email, and password (min 8 characters) are required.',
      });
    }

    const existing = await authRepo.findByEmail(email);
    if (existing) {
      return res.status(409).json({ error: 'An account with this email already exists. Please sign in instead.' });
    }

    const hash = await bcrypt.hash(password, 12);
    const suffix = `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
    const orgId = `org_${suffix}`;
    const userId = `u_${suffix}`;
    const memId = `mem_${suffix}`;
    const teamId = `tm_${suffix}`;

    await transaction(async (client) => {
      await client.query(
        `INSERT INTO organizations (id, name, type, projects_count, users_count, plan)
         VALUES ($1, $2, $3, 0, 1, 'Starter')`,
        [orgId, orgName, orgType]
      );
      await client.query(
        `INSERT INTO users (id, org_id, name, email, password_hash, role, active)
         VALUES ($1, $2, $3, $4, $5, 'admin', true)`,
        [userId, orgId, fullName, email, hash]
      );
      await client.query(
        `INSERT INTO memberships (id, user_id, organization_id, role_id, status)
         VALUES ($1, $2, $3, 'org_admin', 'active')`,
        [memId, userId, orgId]
      );
      await client.query(
        `INSERT INTO team_members (id, organization_id, name, role, projects, status)
         VALUES ($1, $2, $3, 'Organization Admin', 'All Projects', 'Active')`,
        [teamId, orgId, fullName]
      );
    });

    const token = signToken({ id: userId, email, role: 'admin', orgId });
    res.status(201).json({
      token,
      user: {
        id: userId,
        name: fullName,
        email,
        role: 'org_admin',
        orgId,
        organizationName: orgName,
      },
    });
  } catch (err) {
    console.error('Signup organization error:', err);
    res.status(500).json({ error: 'Could not create organization account.' });
  }
});

router.get('/context', protect, async (req, res, next) => {
  try {
    const memberships = await securityRepo.listActiveMemberships(req.user.id);
    const requested = req.get('X-Organization-Id') || req.authToken?.organizationId;
    const membership = memberships.find(m => m.organizationId === requested) ||
      (!requested && memberships.length === 1 ? memberships[0] : null);
    if (!membership) return res.status(403).json({ error: 'No authorized organization context' });
    res.json(membership);
  } catch (err) {
    next(err);
  }
});

router.post('/switch-context', protect, async (req, res, next) => {
  try {
    const organizationId = req.body?.organizationId;
    if (typeof organizationId !== 'string' || !organizationId) {
      return res.status(400).json({ error: 'organizationId is required' });
    }
    const membership = await securityRepo.resolveActiveMembership(req.user.id, organizationId);
    if (!membership) return res.status(403).json({ error: 'No authorized organization context' });
    const token = signToken({ id: req.user.id, orgId: membership.organizationId });
    res.json({ token, ...membership });
  } catch (err) {
    next(err);
  }
});

// ── GET /api/auth/me ───────────────────────────
router.get('/me', protect, async (req, res) => {
  try {
    const user = await authRepo.findById(req.user.id);
    if (!user) return res.status(404).json({ error: 'User not found' });
    const { passwordHash, ...safeUser } = user;
    res.json(safeUser);
  } catch (err) {
    res.status(500).json({ error: 'Failed to retrieve user profile' });
  }
});

// ── POST /api/auth/change-password ────────────
router.post('/change-password', protect, async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body;

    if (!currentPassword || !newPassword) {
      return res.status(400).json({ error: 'Current and new password required' });
    }
    if (newPassword.length < 8) {
      return res.status(400).json({ error: 'New password must be at least 8 characters' });
    }

    const user = await authRepo.findById(req.user.id);
    if (!user) return res.status(404).json({ error: 'User not found' });

    const isValid = await bcrypt.compare(currentPassword, user.passwordHash);
    if (!isValid) return res.status(401).json({ error: 'Current password incorrect' });

    const newHash = await bcrypt.hash(newPassword, 12);
    await authRepo.updatePassword(user.id, newHash);

    if (user.orgId) {
      recordAuditEvent({
        organizationId: user.orgId,
        actorUserId: user.id,
        actorRole: user.role || null,
        eventType: 'PASSWORD_CHANGED',
        entityType: 'user',
        entityId: user.id,
        correlationId: req.correlationId,
        ipAddress: req.ip || req.headers['x-forwarded-for'] || null,
      }).catch(() => {});
    }

    res.json({ success: true, message: 'Password updated' });

  } catch (err) {
    res.status(500).json({ error: 'Password change failed' });
  }
});

module.exports = router;
