// ══════════════════════════════════════════════════════════════
// routes/visibility.js
// Developer-controlled Role & Partner Visibility Matrix API
// Mounted at /api/visibility
// ══════════════════════════════════════════════════════════════
const express = require('express');
const router = express.Router();
const { query } = require('../db/pool');
const {
  ROLE_DEFINITIONS,
  ROLE_MAP,
  sanitizeViews,
  sanitizeFieldLocks,
  resolveEffectiveVisibility,
} = require('../middleware/visibility');

function canManageVisibility(req, res, next) {
  const perms = req.authorization?.permissions || [];
  if (perms.includes('org:admin:manage') || perms.includes('platform:admin:stats')) {
    return next();
  }
  return res.status(403).json({ error: 'Forbidden — only Developer / Organization Admins can edit role visibility.' });
}

// Effective visibility policy for the currently logged-in user
router.get('/me', async (req, res, next) => {
  try {
    const policy = await resolveEffectiveVisibility(
      req.organizationId,
      req.authorization?.roleId,
      req.user?.email
    );
    res.json({ policy });
  } catch (err) {
    next(err);
  }
});

// Full org role matrix + per-partner overrides
router.get('/matrix', canManageVisibility, async (req, res, next) => {
  try {
    const [polRes, ovRes] = await Promise.all([
      query(
        `SELECT role_id, visible_views, field_locks, updated_by, updated_at
         FROM org_role_visibility_policies
         WHERE organization_id = $1`,
        [req.organizationId]
      ),
      query(
        `SELECT member_email, display_role_id, visible_views, field_locks, project_scope, notes, updated_by, updated_at
         FROM member_visibility_overrides
         WHERE organization_id = $1
         ORDER BY updated_at DESC`,
        [req.organizationId]
      ),
    ]);

    const savedMap = Object.fromEntries(polRes.rows.map((r) => [r.role_id, r]));
    const roles = ROLE_DEFINITIONS.map((def) => {
      const saved = savedMap[def.id];
      return {
        ...def,
        isCustomized: Boolean(saved) && !def.lockedAdmin,
        visibleViews: def.lockedAdmin
          ? [...def.defaultViews]
          : saved
          ? sanitizeViews(saved.visible_views, def.defaultViews)
          : [...def.defaultViews],
        fieldLocks: def.lockedAdmin
          ? { ...def.defaultFieldLocks }
          : saved
          ? sanitizeFieldLocks(saved.field_locks, def.defaultFieldLocks)
          : { ...def.defaultFieldLocks },
        updatedAt: saved?.updated_at || null,
        updatedBy: saved?.updated_by || null,
      };
    });

    res.json({ roles, overrides: ovRes.rows });
  } catch (err) {
    next(err);
  }
});

// Update module visibility + sensitive financial/privacy field locks for a role
router.put('/role/:roleId', canManageVisibility, async (req, res, next) => {
  try {
    const roleId = String(req.params.roleId || '').trim();
    const def = ROLE_MAP[roleId];
    if (!def) return res.status(400).json({ error: `Unknown role: ${roleId}` });
    if (def.lockedAdmin) {
      return res.status(400).json({ error: 'Developer / Principal Admin always keeps full visibility to prevent account lockout.' });
    }

    const visibleViews = sanitizeViews(req.body?.visibleViews, def.defaultViews);
    const fieldLocks = sanitizeFieldLocks(req.body?.fieldLocks, def.defaultFieldLocks);
    const actor = req.user?.email || req.user?.name || 'admin';

    const { rows } = await query(
      `INSERT INTO org_role_visibility_policies (organization_id, role_id, visible_views, field_locks, updated_by, updated_at)
       VALUES ($1, $2, $3::jsonb, $4::jsonb, $5, NOW())
       ON CONFLICT (organization_id, role_id) DO UPDATE SET
         visible_views = EXCLUDED.visible_views,
         field_locks = EXCLUDED.field_locks,
         updated_by = EXCLUDED.updated_by,
         updated_at = NOW()
       RETURNING *`,
      [req.organizationId, roleId, JSON.stringify(visibleViews), JSON.stringify(fieldLocks), actor]
    );

    res.json({
      role: {
        ...def,
        isCustomized: true,
        visibleViews,
        fieldLocks,
        updatedAt: rows[0]?.updated_at,
        updatedBy: actor,
      },
    });
  } catch (err) {
    next(err);
  }
});

// Reset a role back to its recommended least-privilege default preset
router.post('/role/:roleId/reset', canManageVisibility, async (req, res, next) => {
  try {
    const roleId = String(req.params.roleId || '').trim();
    const def = ROLE_MAP[roleId];
    if (!def) return res.status(400).json({ error: `Unknown role: ${roleId}` });
    await query(
      `DELETE FROM org_role_visibility_policies WHERE organization_id = $1 AND role_id = $2`,
      [req.organizationId, roleId]
    );
    res.json({
      role: {
        ...def,
        isCustomized: false,
        visibleViews: [...def.defaultViews],
        fieldLocks: { ...def.defaultFieldLocks },
        updatedAt: null,
        updatedBy: null,
      },
    });
  } catch (err) {
    next(err);
  }
});

// Save an individual partner override (and optionally reassign their role in memberships)
router.put('/member', canManageVisibility, async (req, res, next) => {
  try {
    const rawEmail = String(req.body?.memberEmail || '').trim().toLowerCase();
    if (!rawEmail || !rawEmail.includes('@')) {
      return res.status(400).json({ error: 'A valid memberEmail is required.' });
    }
    const displayRoleId = req.body?.displayRoleId ? String(req.body.displayRoleId).trim() : null;
    if (displayRoleId && !ROLE_MAP[displayRoleId]) {
      return res.status(400).json({ error: `Unknown role: ${displayRoleId}` });
    }
    const def = ROLE_MAP[displayRoleId || 'viewer'] || ROLE_MAP.viewer;
    const visibleViews = Array.isArray(req.body?.visibleViews)
      ? sanitizeViews(req.body.visibleViews, def.defaultViews)
      : null;
    const fieldLocks = req.body?.fieldLocks && typeof req.body.fieldLocks === 'object'
      ? sanitizeFieldLocks(req.body.fieldLocks, def.defaultFieldLocks)
      : null;
    const projectScope = Array.isArray(req.body?.projectScope) && req.body.projectScope.length > 0
      ? req.body.projectScope.map((p) => String(p).trim()).filter(Boolean)
      : null;
    const notes = req.body?.notes ? String(req.body.notes).trim().slice(0, 500) : null;
    const actor = req.user?.email || req.user?.name || 'admin';

    const { rows } = await query(
      `INSERT INTO member_visibility_overrides (
         organization_id, member_email, display_role_id, visible_views, field_locks, project_scope, notes, updated_by, updated_at
       ) VALUES ($1, $2, $3, $4::jsonb, $5::jsonb, $6::jsonb, $7, $8, NOW())
       ON CONFLICT (organization_id, member_email) DO UPDATE SET
         display_role_id = EXCLUDED.display_role_id,
         visible_views = EXCLUDED.visible_views,
         field_locks = EXCLUDED.field_locks,
         project_scope = EXCLUDED.project_scope,
         notes = EXCLUDED.notes,
         updated_by = EXCLUDED.updated_by,
         updated_at = NOW()
       RETURNING *`,
      [
        req.organizationId,
        rawEmail,
        displayRoleId,
        visibleViews ? JSON.stringify(visibleViews) : null,
        fieldLocks ? JSON.stringify(fieldLocks) : null,
        projectScope ? JSON.stringify(projectScope) : null,
        notes,
        actor,
      ]
    );

    // Sync membership role_id + team_members display role when present (never demote self from admin)
    if (displayRoleId && rawEmail !== String(req.user?.email || '').toLowerCase()) {
      await query(
        `UPDATE memberships m
         SET role_id = $1, updated_at = NOW()
         FROM users u
         WHERE m.user_id = u.id
           AND m.organization_id = $2
           AND LOWER(u.email) = $3
           AND m.role_id <> 'platform-admin'`,
        [displayRoleId, req.organizationId, rawEmail]
      ).catch(() => {});

      await query(
        `UPDATE team_members SET role = $1 WHERE organization_id = $2 AND LOWER(email) = $3`,
        [displayRoleId, req.organizationId, rawEmail]
      ).catch(() => {});
    }

    res.json({ override: rows[0] });
  } catch (err) {
    next(err);
  }
});

// Remove custom individual override (partner reverts to their role defaults)
router.delete('/member/:email', canManageVisibility, async (req, res, next) => {
  try {
    const email = decodeURIComponent(String(req.params.email || '')).trim().toLowerCase();
    await query(
      `DELETE FROM member_visibility_overrides WHERE organization_id = $1 AND LOWER(member_email) = $2`,
      [req.organizationId, email]
    );
    res.json({ deleted: true, memberEmail: email });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
