// ═══════════════════════════════════════════════
// routes/admin.js
// Backed by durable PostgreSQL aggregations
// ═══════════════════════════════════════════════

const express = require('express');
const crypto = require('crypto');
const router = express.Router();
const adminRepo = require('../db/repositories/admin.repo');
const invitationsRepo = require('../db/repositories/invitations.repo');
const { adminOnly } = require('../middleware/auth');
const { query } = require('../db/pool');

const PLAN_PRESETS = {
  STARTER: {
    label: 'Starter (1–2 Builds)',
    monthlyRevenueUsd: 950,
    includedBuildsCap: 2,
    aiBudgetCapUsd: 20,
    storageCapGb: 100,
    supportHoursCap: 1.5,
    infraBaseUsd: 10,
  },
  GROWTH: {
    label: 'Growth (3–5 Builds)',
    monthlyRevenueUsd: 1650,
    includedBuildsCap: 5,
    aiBudgetCapUsd: 50,
    storageCapGb: 250,
    supportHoursCap: 3.0,
    infraBaseUsd: 18,
  },
  SCALE: {
    label: 'Scale (6–10 Builds)',
    monthlyRevenueUsd: 2750,
    includedBuildsCap: 10,
    aiBudgetCapUsd: 100,
    storageCapGb: 500,
    supportHoursCap: 5.0,
    infraBaseUsd: 35,
  },
  FOUNDING_PILOT: {
    label: 'Founding Pilot (Yr-1 Growth)',
    monthlyRevenueUsd: 990,
    includedBuildsCap: 5,
    aiBudgetCapUsd: 50,
    storageCapGb: 250,
    supportHoursCap: 3.0,
    infraBaseUsd: 18,
  },
  SINGLE_TENANT: {
    label: 'Managed Single-Tenant (≤10 Builds)',
    monthlyRevenueUsd: 2750,
    includedBuildsCap: 10,
    aiBudgetCapUsd: 100,
    storageCapGb: 500,
    supportHoursCap: 5.0,
    infraBaseUsd: 95,
  },
  ENTERPRISE: {
    label: 'Enterprise (11+ Builds)',
    monthlyRevenueUsd: 4000,
    includedBuildsCap: 25,
    aiBudgetCapUsd: 150,
    storageCapGb: 1000,
    supportHoursCap: 8.0,
    infraBaseUsd: 120,
  },
};
const R2_USD_PER_GB_MO = 0.015;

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
        roleId: roleId || 'org-admin',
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

// ── TENANT COST & MARGIN METER (Master Admin God View) ─────────
router.get('/margin-meter', blockMultiTenantInSingleTenant, adminOrOrgAdmin, async (req, res, next) => {
  try {
    const safeRows = async (sql, params = []) => {
      try {
        const r = await query(sql, params);
        return r.rows || [];
      } catch {
        return [];
      }
    };

    const [orgs, profiles, projCounts, aiRows, storageRows, supportSums, recentLogs] = await Promise.all([
      safeRows(`SELECT id, name, type, plan, created_at FROM organizations ORDER BY created_at ASC LIMIT 100`),
      safeRows(`SELECT * FROM org_billing_profiles`),
      safeRows(`SELECT organization_id, COUNT(*)::int AS active_builds FROM projects GROUP BY organization_id`),
      safeRows(
        `SELECT organization_id,
                COALESCE(SUM(estimated_cost_usd), 0)::numeric AS ai_burn_usd,
                COALESCE(SUM(total_turns), 0)::int AS total_turns,
                COALESCE(SUM(premium_turns), 0)::int AS premium_turns
         FROM ai_usage_daily
         WHERE usage_date >= date_trunc('month', CURRENT_DATE)::date
         GROUP BY organization_id`
      ),
      safeRows(
        `SELECT organization_id,
                COALESCE(SUM(byte_size), 0)::bigint AS total_bytes,
                COUNT(*)::int AS capture_count
         FROM site_pin_captures
         GROUP BY organization_id`
      ),
      safeRows(
        `SELECT organization_id,
                COALESCE(SUM(hours), 0)::numeric AS support_hours_mtd,
                COUNT(*)::int AS support_entries
         FROM org_support_logs
         WHERE logged_date >= date_trunc('month', CURRENT_DATE)::date
         GROUP BY organization_id`
      ),
      safeRows(
        `SELECT l.*, o.name AS organization_name
         FROM org_support_logs l
         JOIN organizations o ON o.id = l.organization_id
         ORDER BY l.logged_date DESC, l.created_at DESC
         LIMIT 40`
      ),
    ]);

    const profMap = Object.fromEntries(profiles.map((p) => [p.organization_id, p]));
    const projMap = Object.fromEntries(projCounts.map((p) => [p.organization_id, Number(p.active_builds || 0)]));
    const aiMap = Object.fromEntries(aiRows.map((r) => [r.organization_id, r]));
    const stMap = Object.fromEntries(storageRows.map((r) => [r.organization_id, r]));
    const supMap = Object.fromEntries(supportSums.map((r) => [r.organization_id, r]));

    let totalMrrUsd = 0;
    let totalHardCostUsd = 0;
    let totalSupportCostUsd = 0;
    let alertCount = 0;
    let upsellCandidates = 0;

    const tenants = orgs.map((o) => {
      const prof = profMap[o.id];
      const tierKey = prof?.plan_tier && PLAN_PRESETS[prof.plan_tier] ? prof.plan_tier : 'GROWTH';
      const preset = PLAN_PRESETS[tierKey];
      const isNonprofit = Boolean(prof?.is_verified_nonprofit);
      const revUsd = prof
        ? Number(prof.monthly_revenue_usd)
        : Number((preset.monthlyRevenueUsd * (isNonprofit ? 0.7 : 1)).toFixed(2));
      const buildsCap = prof ? Number(prof.included_builds_cap) : preset.includedBuildsCap;
      const aiCapUsd = prof ? Number(prof.ai_budget_cap_usd) : preset.aiBudgetCapUsd;
      const storageCapGb = prof ? Number(prof.storage_cap_gb) : preset.storageCapGb;
      const supportCapHours = prof ? Number(prof.support_hours_cap) : preset.supportHoursCap;
      const infraBaseUsd = prof ? Number(prof.infra_base_usd) : preset.infraBaseUsd;
      const supportRateUsd = prof ? Number(prof.support_rate_usd) : 100;

      const activeBuilds = projMap[o.id] || 0;
      const aiBurnUsd = Number(Number(aiMap[o.id]?.ai_burn_usd || 0).toFixed(4));
      const aiTurnsMtd = Number(aiMap[o.id]?.total_turns || 0);
      const aiPremiumTurnsMtd = Number(aiMap[o.id]?.premium_turns || 0);
      const aiBurnPct = aiCapUsd > 0 ? Number(((aiBurnUsd / aiCapUsd) * 100).toFixed(1)) : 0;

      const storageBytes = Number(stMap[o.id]?.total_bytes || 0);
      const storageGb = Number((storageBytes / (1024 * 1024 * 1024)).toFixed(3));
      const storagePct = storageCapGb > 0 ? Number(((storageGb / storageCapGb) * 100).toFixed(1)) : 0;
      const storageCostUsd = Number((storageGb * R2_USD_PER_GB_MO).toFixed(2));

      const supportHoursMtd = Number(Number(supMap[o.id]?.support_hours_mtd || 0).toFixed(2));
      const supportCostUsd = Number((supportHoursMtd * supportRateUsd).toFixed(2));

      const hardInfraCostUsd = Number((infraBaseUsd + aiBurnUsd + storageCostUsd).toFixed(2));
      const rawGrossMarginUsd = Number((revUsd - hardInfraCostUsd).toFixed(2));
      const rawGrossMarginPct = revUsd > 0 ? Number(((rawGrossMarginUsd / revUsd) * 100).toFixed(1)) : 0;
      const netMarginUsd = Number((revUsd - hardInfraCostUsd - supportCostUsd).toFixed(2));
      const netMarginPct = revUsd > 0 ? Number(((netMarginUsd / revUsd) * 100).toFixed(1)) : 0;

      const alerts = [];
      if (activeBuilds > buildsCap) {
        upsellCandidates += 1;
        const nextTier =
          tierKey === 'STARTER' ? 'Growth ($1,650/mo)' : tierKey === 'GROWTH' || tierKey === 'FOUNDING_PILOT' ? 'Scale ($2,750/mo)' : 'Enterprise';
        alerts.push({
          code: 'UPSELL_BUILD_CAP',
          severity: 'HIGH',
          message: `${activeBuilds} active builds exceeds ${preset.label} cap (${buildsCap}) — upsell trigger to ${nextTier}`,
        });
      }
      if (aiBurnPct >= 100) {
        alerts.push({
          code: 'AI_CAP_HIT',
          severity: 'HIGH',
          message: `Cycle AI spend ($${aiBurnUsd.toFixed(2)}) hit 100% of $${aiCapUsd} cap — enforce GLM-5.3 Flash step-down or BYOK`,
        });
      } else if (aiBurnPct >= 80) {
        alerts.push({
          code: 'AI_80_PCT',
          severity: 'WARN',
          message: `Cycle AI spend at ${aiBurnPct}% of $${aiCapUsd}/mo cap — check soft step-down or offer BYOK`,
        });
      }
      if (storagePct >= 80) {
        alerts.push({
          code: 'STORAGE_80_PCT',
          severity: 'WARN',
          message: `Storage at ${storageGb} GB (${storagePct}% of ${storageCapGb} GB cap)`,
        });
      }
      if (supportHoursMtd > supportCapHours || (revUsd > 0 && netMarginPct < 75)) {
        alerts.push({
          code: 'SUPPORT_DRAG',
          severity: supportHoursMtd > supportCapHours * 1.5 ? 'HIGH' : 'WARN',
          message: `Support ${supportHoursMtd}h vs ${supportCapHours}h cap (${netMarginPct}% net margin) — bill overage at $${supportRateUsd}/hr`,
        });
      }

      alertCount += alerts.length;
      totalMrrUsd += revUsd;
      totalHardCostUsd += hardInfraCostUsd;
      totalSupportCostUsd += supportCostUsd;

      return {
        organizationId: o.id,
        organizationName: o.name,
        planTier: tierKey,
        planLabel: preset.label,
        isVerifiedNonprofit: isNonprofit,
        hasSavedProfile: Boolean(prof),
        monthlyRevenueUsd: revUsd,
        activeBuilds,
        buildsCap,
        aiBurnUsd,
        aiCapUsd,
        aiBurnPct,
        aiTurnsMtd,
        aiPremiumTurnsMtd,
        storageGb,
        storageCapGb,
        storagePct,
        storageCostUsd,
        captureCount: Number(stMap[o.id]?.capture_count || 0),
        infraBaseUsd,
        hardInfraCostUsd,
        supportHoursMtd,
        supportCapHours,
        supportRateUsd,
        supportCostUsd,
        rawGrossMarginUsd,
        rawGrossMarginPct,
        netMarginUsd,
        netMarginPct,
        notes: prof?.notes || '',
        alerts,
      };
    });

    const portfolioGrossMarginPct =
      totalMrrUsd > 0 ? Number((((totalMrrUsd - totalHardCostUsd) / totalMrrUsd) * 100).toFixed(1)) : 0;
    const portfolioNetMarginPct =
      totalMrrUsd > 0 ? Number((((totalMrrUsd - totalHardCostUsd - totalSupportCostUsd) / totalMrrUsd) * 100).toFixed(1)) : 0;

    res.json({
      month: new Date().toISOString().slice(0, 7),
      summary: {
        tenantCount: tenants.length,
        totalMrrUsd: Number(totalMrrUsd.toFixed(2)),
        totalHardCostUsd: Number(totalHardCostUsd.toFixed(2)),
        totalSupportCostUsd: Number(totalSupportCostUsd.toFixed(2)),
        portfolioGrossMarginPct,
        portfolioNetMarginPct,
        alertCount,
        upsellCandidates,
      },
      planPresets: PLAN_PRESETS,
      tenants,
      recentSupportLogs: recentLogs,
    });
  } catch (err) {
    next(err);
  }
});

router.put('/margin-meter/:orgId/plan', blockMultiTenantInSingleTenant, adminOrOrgAdmin, async (req, res, next) => {
  try {
    const orgId = String(req.params.orgId || '').trim();
    const b = req.body || {};
    const tierKey = String(b.planTier || 'GROWTH').trim().toUpperCase();
    const preset = PLAN_PRESETS[tierKey];
    if (!preset) return res.status(400).json({ error: `Invalid planTier: ${tierKey}` });

    const isNonprofit = Boolean(b.isVerifiedNonprofit);
    const defaultRev = Number((preset.monthlyRevenueUsd * (isNonprofit && tierKey !== 'FOUNDING_PILOT' && tierKey !== 'SINGLE_TENANT' ? 0.7 : 1)).toFixed(2));
    const monthlyRevenueUsd = b.monthlyRevenueUsd !== undefined && b.monthlyRevenueUsd !== '' ? Number(b.monthlyRevenueUsd) : defaultRev;
    const includedBuildsCap = b.includedBuildsCap !== undefined && b.includedBuildsCap !== '' ? Math.max(1, Math.round(Number(b.includedBuildsCap))) : preset.includedBuildsCap;
    const aiBudgetCapUsd = b.aiBudgetCapUsd !== undefined && b.aiBudgetCapUsd !== '' ? Math.max(0, Number(b.aiBudgetCapUsd)) : preset.aiBudgetCapUsd;
    const storageCapGb = b.storageCapGb !== undefined && b.storageCapGb !== '' ? Math.max(1, Number(b.storageCapGb)) : preset.storageCapGb;
    const supportHoursCap = b.supportHoursCap !== undefined && b.supportHoursCap !== '' ? Math.max(0, Number(b.supportHoursCap)) : preset.supportHoursCap;
    const infraBaseUsd = b.infraBaseUsd !== undefined && b.infraBaseUsd !== '' ? Math.max(0, Number(b.infraBaseUsd)) : preset.infraBaseUsd;
    const supportRateUsd = b.supportRateUsd !== undefined && b.supportRateUsd !== '' ? Math.max(0, Number(b.supportRateUsd)) : 100;
    const notes = b.notes ? String(b.notes).trim().slice(0, 500) : null;
    const actor = req.user?.email || req.user?.name || 'master_admin';

    const { rows } = await query(
      `INSERT INTO org_billing_profiles (
         organization_id, plan_tier, is_verified_nonprofit, monthly_revenue_usd,
         included_builds_cap, ai_budget_cap_usd, storage_cap_gb, support_hours_cap,
         infra_base_usd, support_rate_usd, notes, updated_by, updated_at
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,NOW())
       ON CONFLICT (organization_id) DO UPDATE SET
         plan_tier = EXCLUDED.plan_tier,
         is_verified_nonprofit = EXCLUDED.is_verified_nonprofit,
         monthly_revenue_usd = EXCLUDED.monthly_revenue_usd,
         included_builds_cap = EXCLUDED.included_builds_cap,
         ai_budget_cap_usd = EXCLUDED.ai_budget_cap_usd,
         storage_cap_gb = EXCLUDED.storage_cap_gb,
         support_hours_cap = EXCLUDED.support_hours_cap,
         infra_base_usd = EXCLUDED.infra_base_usd,
         support_rate_usd = EXCLUDED.support_rate_usd,
         notes = EXCLUDED.notes,
         updated_by = EXCLUDED.updated_by,
         updated_at = NOW()
       RETURNING *`,
      [orgId, tierKey, isNonprofit, monthlyRevenueUsd, includedBuildsCap, aiBudgetCapUsd, storageCapGb, supportHoursCap, infraBaseUsd, supportRateUsd, notes, actor]
    );
    await query(`UPDATE organizations SET plan = $1 WHERE id = $2`, [preset.label, orgId]).catch(() => {});
    res.json({ profile: rows[0] });
  } catch (err) {
    next(err);
  }
});

router.post('/margin-meter/:orgId/support-hours', blockMultiTenantInSingleTenant, adminOrOrgAdmin, async (req, res, next) => {
  try {
    const orgId = String(req.params.orgId || '').trim();
    const b = req.body || {};
    const hours = Number(b.hours);
    if (!Number.isFinite(hours) || hours <= 0 || hours > 100) {
      return res.status(400).json({ error: 'Hours must be between 0.1 and 100.' });
    }
    const validCats = ['ONBOARDING', 'TRAINING', 'SUPPORT', 'UNDERWRITING', 'CUSTOM_DEV'];
    const category = validCats.includes(String(b.category || '').toUpperCase())
      ? String(b.category).toUpperCase()
      : 'SUPPORT';
    const loggedDate = /^\d{4}-\d{2}-\d{2}$/.test(String(b.loggedDate || ''))
      ? String(b.loggedDate)
      : new Date().toISOString().slice(0, 10);
    const id = `sup_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;
    const actor = req.user?.name || req.user?.email || 'master_admin';

    const { rows } = await query(
      `INSERT INTO org_support_logs (id, organization_id, logged_date, hours, category, summary, logged_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7)
       RETURNING *`,
      [id, orgId, loggedDate, hours, category, b.summary ? String(b.summary).trim().slice(0, 500) : null, actor]
    );
    res.status(201).json({ log: rows[0] });
  } catch (err) {
    next(err);
  }
});

router.delete('/margin-meter/support-hours/:id', blockMultiTenantInSingleTenant, adminOrOrgAdmin, async (req, res, next) => {
  try {
    const r = await query(`DELETE FROM org_support_logs WHERE id = $1 RETURNING id`, [req.params.id]);
    if (!r.rows[0]) return res.status(404).json({ error: 'Support log entry not found.' });
    res.json({ deleted: true, id: req.params.id });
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
