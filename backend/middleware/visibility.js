// ══════════════════════════════════════════════════════════════
// middleware/visibility.js
// Canonical 8-role visibility presets, effective policy resolver,
// and server-side Express 403 enforcement per module view.
// ══════════════════════════════════════════════════════════════
const { query } = require('../db/pool');

const ALL_TOGGLEABLE_VIEWS = [
  'funnel',
  'exec_portfolio',
  'pipeline',
  'feasibility',
  'market_qap',
  'renderings',
  'relationships',
  'institutional_memory',
  'exec_project',
  'exec_tasks',
  'exec_permits',
  'exec_contracts',
  'exec_capital',
  'exec_documents',
  'exec_messages',
  'exec_alerts',
  'exec_workforce',
  'lender_desk',
  'automations',
  'admin_team',
  'help_guide',
];

const FIELD_LOCK_KEYS = [
  'canViewAcquisitionPrice',
  'canViewDeveloperFee',
  'canViewProFormaGap',
  'canViewBudgetsAndCOs',
  'canViewOtherContracts',
  'canViewWorkforceCaseNotes',
];

const FULL_FIELD_LOCKS = {
  canViewAcquisitionPrice: true,
  canViewDeveloperFee: true,
  canViewProFormaGap: true,
  canViewBudgetsAndCOs: true,
  canViewOtherContracts: true,
  canViewWorkforceCaseNotes: true,
};

const ROLE_DEFINITIONS = [
  {
    id: 'org-admin',
    name: 'Developer / Principal (Admin)',
    shortLabel: 'Principal Admin',
    category: 'Internal',
    lockedAdmin: true,
    description: 'Full access to every deal, financial model, developer fee, contract, and role visibility control.',
    defaultViews: [...ALL_TOGGLEABLE_VIEWS],
    defaultFieldLocks: { ...FULL_FIELD_LOCKS },
  },
  {
    id: 'developer',
    name: 'Internal Project Manager',
    shortLabel: 'Project Mgr',
    category: 'Internal',
    lockedAdmin: false,
    description: 'Day-to-day internal developer lead across pre-dev, underwriting, execution, and draws (Team Admin off by default).',
    defaultViews: ALL_TOGGLEABLE_VIEWS.filter((v) => v !== 'admin_team'),
    defaultFieldLocks: {
      ...FULL_FIELD_LOCKS,
      canViewWorkforceCaseNotes: false,
    },
  },
  {
    id: 'gc',
    name: 'General Contractor (GC)',
    shortLabel: 'General Contractor',
    category: 'Delivery Partner',
    lockedAdmin: false,
    description: 'Active build workspace (tasks, RFIs, submittals, daily logs, permits, docs, Section 3 hours). Pre-dev pipeline, LIHTC model & developer fee hidden.',
    defaultViews: [
      'exec_project',
      'exec_tasks',
      'exec_permits',
      'exec_contracts',
      'exec_documents',
      'exec_messages',
      'exec_alerts',
      'exec_workforce',
      'automations',
      'help_guide',
    ],
    defaultFieldLocks: {
      canViewAcquisitionPrice: false,
      canViewDeveloperFee: false,
      canViewProFormaGap: false,
      canViewBudgetsAndCOs: true,
      canViewOtherContracts: false,
      canViewWorkforceCaseNotes: false,
    },
  },
  {
    id: 'architect_engineer',
    name: 'Architect / Civil / MEP Engineer',
    shortLabel: 'Architect / Eng',
    category: 'Design Partner',
    lockedAdmin: false,
    description: 'Drawings, renderings, SOW tasks, RFIs, submittals, and permit plan-check corrections. All financial stacks, draws & invoices hidden.',
    defaultViews: [
      'renderings',
      'exec_project',
      'exec_tasks',
      'exec_permits',
      'exec_documents',
      'exec_messages',
      'exec_alerts',
      'help_guide',
    ],
    defaultFieldLocks: {
      canViewAcquisitionPrice: false,
      canViewDeveloperFee: false,
      canViewProFormaGap: false,
      canViewBudgetsAndCOs: false,
      canViewOtherContracts: false,
      canViewWorkforceCaseNotes: false,
    },
  },
  {
    id: 'subcontractor',
    name: 'Subcontractor / Trade Partner',
    shortLabel: 'Subcontractor',
    category: 'Field Trade',
    lockedAdmin: false,
    description: 'Zero-fee field access to trade tasks, RFIs/punch items, blueprints, messages, invoices & workforce logs. Budgets & pre-dev hidden.',
    defaultViews: [
      'exec_tasks',
      'exec_contracts',
      'exec_documents',
      'exec_messages',
      'exec_workforce',
      'automations',
      'help_guide',
    ],
    defaultFieldLocks: {
      canViewAcquisitionPrice: false,
      canViewDeveloperFee: false,
      canViewProFormaGap: false,
      canViewBudgetsAndCOs: false,
      canViewOtherContracts: false,
      canViewWorkforceCaseNotes: false,
    },
  },
  {
    id: 'lender_syndicator',
    name: 'Lender / Syndicator / CPA',
    shortLabel: 'Lender / Syndicator',
    category: 'Capital Partner',
    lockedAdmin: false,
    description: 'Institutional capital view: Portfolio, Lender Desk, Capital & Draws, Feasibility, Market/QAP, Contracts & Vault. Internal sourcing CRM hidden.',
    defaultViews: [
      'funnel',
      'exec_portfolio',
      'feasibility',
      'market_qap',
      'exec_project',
      'exec_contracts',
      'exec_capital',
      'exec_documents',
      'exec_messages',
      'exec_alerts',
      'lender_desk',
      'help_guide',
    ],
    defaultFieldLocks: {
      canViewAcquisitionPrice: true,
      canViewDeveloperFee: true,
      canViewProFormaGap: true,
      canViewBudgetsAndCOs: true,
      canViewOtherContracts: true,
      canViewWorkforceCaseNotes: false,
    },
  },
  {
    id: 'cdc_workforce',
    name: 'Nonprofit CDC / Workforce & Services',
    shortLabel: 'CDC / Workforce',
    category: 'Community Partner',
    lockedAdmin: false,
    description: 'Dedicated seat for CDC co-partners running Section 3 workforce & CHW supportive services (privacy-firewalled). Flip financials ON if acting as Co-GP.',
    defaultViews: [
      'funnel',
      'renderings',
      'exec_project',
      'exec_tasks',
      'exec_permits',
      'exec_documents',
      'exec_messages',
      'exec_workforce',
      'help_guide',
    ],
    defaultFieldLocks: {
      canViewAcquisitionPrice: false,
      canViewDeveloperFee: false,
      canViewProFormaGap: false,
      canViewBudgetsAndCOs: false,
      canViewOtherContracts: false,
      canViewWorkforceCaseNotes: true,
    },
  },
  {
    id: 'viewer',
    name: 'Read-Only Stakeholder / Inspector',
    shortLabel: 'Read-Only / Inspector',
    category: 'External Oversight',
    lockedAdmin: false,
    description: 'Municipal inspector, board advisor, or observer: Project Overview, Field Logs, Permits & Vault only. Budgets, COs & pro formas hidden.',
    defaultViews: [
      'exec_project',
      'exec_tasks',
      'exec_permits',
      'exec_documents',
      'help_guide',
    ],
    defaultFieldLocks: {
      canViewAcquisitionPrice: false,
      canViewDeveloperFee: false,
      canViewProFormaGap: false,
      canViewBudgetsAndCOs: false,
      canViewOtherContracts: false,
      canViewWorkforceCaseNotes: false,
    },
  },
];

const ROLE_MAP = Object.fromEntries(ROLE_DEFINITIONS.map((r) => [r.id, r]));

function sanitizeViews(views, fallback) {
  if (!Array.isArray(views)) return [...fallback];
  const allowed = new Set(ALL_TOGGLEABLE_VIEWS);
  const cleaned = Array.from(new Set(views.map((v) => String(v || '')).filter((v) => allowed.has(v))));
  if (!cleaned.includes('help_guide')) cleaned.push('help_guide');
  return cleaned;
}

function sanitizeFieldLocks(locks, fallback) {
  const base = { ...fallback };
  if (!locks || typeof locks !== 'object') return base;
  for (const k of FIELD_LOCK_KEYS) {
    if (typeof locks[k] === 'boolean') base[k] = locks[k];
  }
  return base;
}

async function resolveEffectiveVisibility(organizationId, baseRoleId, email) {
  const isPlatformAdmin = baseRoleId === 'platform-admin';
  const isOrgAdmin = baseRoleId === 'org-admin';
  if (isPlatformAdmin || isOrgAdmin) {
    return {
      roleId: baseRoleId,
      roleName: isPlatformAdmin ? 'Platform Administrator' : ROLE_MAP['org-admin'].name,
      isAdmin: true,
      hasCustomOverride: false,
      visibleViews: [...ALL_TOGGLEABLE_VIEWS, ...(isPlatformAdmin ? ['admin_super'] : [])],
      fieldLocks: { ...FULL_FIELD_LOCKS },
      projectScope: null,
    };
  }

  let effectiveRoleId = ROLE_MAP[baseRoleId] ? baseRoleId : 'viewer';
  let overrideRow = null;
  if (organizationId && email) {
    try {
      const ov = await query(
        `SELECT * FROM member_visibility_overrides WHERE organization_id = $1 AND LOWER(member_email) = LOWER($2) LIMIT 1`,
        [organizationId, email]
      );
      overrideRow = ov.rows[0] || null;
      if (overrideRow?.display_role_id && ROLE_MAP[overrideRow.display_role_id]) {
        effectiveRoleId = overrideRow.display_role_id;
      }
    } catch {
      // Table may not exist mid-boot
    }
  }

  if (effectiveRoleId === 'org-admin') {
    return {
      roleId: 'org-admin',
      roleName: ROLE_MAP['org-admin'].name,
      isAdmin: true,
      hasCustomOverride: Boolean(overrideRow),
      visibleViews: [...ALL_TOGGLEABLE_VIEWS],
      fieldLocks: { ...FULL_FIELD_LOCKS },
      projectScope: null,
    };
  }

  const def = ROLE_MAP[effectiveRoleId] || ROLE_MAP.viewer;
  let visibleViews = [...def.defaultViews];
  let fieldLocks = { ...def.defaultFieldLocks };

  if (organizationId) {
    try {
      const pol = await query(
        `SELECT visible_views, field_locks FROM org_role_visibility_policies WHERE organization_id = $1 AND role_id = $2 LIMIT 1`,
        [organizationId, effectiveRoleId]
      );
      if (pol.rows[0]) {
        visibleViews = sanitizeViews(pol.rows[0].visible_views, def.defaultViews);
        fieldLocks = sanitizeFieldLocks(pol.rows[0].field_locks, def.defaultFieldLocks);
      }
    } catch {
      // Ignore if mid-migration
    }
  }

  if (overrideRow) {
    if (Array.isArray(overrideRow.visible_views)) {
      visibleViews = sanitizeViews(overrideRow.visible_views, visibleViews);
    }
    if (overrideRow.field_locks && typeof overrideRow.field_locks === 'object') {
      fieldLocks = sanitizeFieldLocks(overrideRow.field_locks, fieldLocks);
    }
  }

  return {
    roleId: effectiveRoleId,
    roleName: def.name,
    isAdmin: false,
    hasCustomOverride: Boolean(overrideRow && (overrideRow.visible_views || overrideRow.field_locks || overrideRow.project_scope)),
    visibleViews,
    fieldLocks,
    projectScope: Array.isArray(overrideRow?.project_scope) && overrideRow.project_scope.length > 0
      ? overrideRow.project_scope
      : null,
  };
}

function requireModuleVisible(viewKeyOrKeys) {
  const keys = Array.isArray(viewKeyOrKeys) ? viewKeyOrKeys : [viewKeyOrKeys];
  return async (req, res, next) => {
    try {
      const roleId = req.authorization?.roleId || 'viewer';
      const perms = req.authorization?.permissions || [];
      if (perms.includes('platform:admin:stats') || perms.includes('org:admin:manage')) {
        return next();
      }
      const policy = req.visibilityPolicy || (await resolveEffectiveVisibility(req.organizationId, roleId, req.user?.email));
      req.visibilityPolicy = policy;
      if (policy.isAdmin) return next();
      const allowed = keys.some((k) => policy.visibleViews.includes(k));
      if (!allowed) {
        return res.status(403).json({
          error: `Restricted by organization role visibility policy (${policy.roleName}). Ask your Developer Admin for access.`,
          code: 'MODULE_HIDDEN_BY_ROLE_POLICY',
          roleId: policy.roleId,
          requiredViews: keys,
        });
      }
      return next();
    } catch (err) {
      return next(err);
    }
  };
}

module.exports = {
  ALL_TOGGLEABLE_VIEWS,
  FIELD_LOCK_KEYS,
  ROLE_DEFINITIONS,
  ROLE_MAP,
  sanitizeViews,
  sanitizeFieldLocks,
  resolveEffectiveVisibility,
  requireModuleVisible,
};
