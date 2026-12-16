// ══════════════════════════════════════════════════════════════
// db/repositories/workspace.repo.js
// DEVOS-EF-4: Self-Serve Tenant Onboarding Wizard, RACI Matrix
//             & Multi-Step Sequential Approval Chains
// ══════════════════════════════════════════════════════════════

const { v4: uuidv4 } = require('uuid');
const { query, transaction } = require('../pool');
const { recordAuditEvent } = require('./audit.repo');

const DEFAULT_RACI = [
  { stageKey: 'intake', stageLabel: 'Deal Intake & Site Qualification', responsibleRole: 'developer', accountableRole: 'org-admin', consultedRoles: ['viewer'], informedRoles: ['org-admin'] },
  { stageKey: 'feasibility', stageLabel: 'Feasibility & LIHTC Underwriting', responsibleRole: 'developer', accountableRole: 'org-admin', consultedRoles: ['viewer'], informedRoles: ['org-admin'] },
  { stageKey: 'obligations', stageLabel: 'Due Diligence & 30-Party Obligations', responsibleRole: 'developer', accountableRole: 'org-admin', consultedRoles: [], informedRoles: ['viewer'] },
  { stageKey: 'draws', stageLabel: 'Change Orders & Lender Draws', responsibleRole: 'developer', accountableRole: 'org-admin', consultedRoles: [], informedRoles: ['viewer'] },
];

async function getOnboardingState(organizationId) {
  const orgRes = await query(`SELECT id, name FROM organizations WHERE id = $1`, [organizationId]);
  const org = orgRes.rows[0];
  if (!org) return null;

  let cfgRes = await query(
    `SELECT * FROM tenant_onboarding_configs WHERE organization_id = $1`,
    [organizationId]
  );
  if (!cfgRes.rows[0]) {
    cfgRes = await query(`
      INSERT INTO tenant_onboarding_configs (organization_id, company_display_name)
      VALUES ($1, $2)
      ON CONFLICT (organization_id) DO NOTHING
      RETURNING *
    `, [organizationId, org.name]);
    if (!cfgRes.rows[0]) {
      cfgRes = await query(`SELECT * FROM tenant_onboarding_configs WHERE organization_id = $1`, [organizationId]);
    }
  }

  let raciRes = await query(
    `SELECT * FROM raci_assignments WHERE organization_id = $1 ORDER BY stage_key ASC`,
    [organizationId]
  );
  if (raciRes.rows.length === 0) {
    for (const r of DEFAULT_RACI) {
      await query(`
        INSERT INTO raci_assignments (
          id, organization_id, stage_key, stage_label, responsible_role, accountable_role, consulted_roles, informed_roles
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, $8::jsonb)
        ON CONFLICT (organization_id, stage_key) DO NOTHING
      `, [
        `raci-${uuidv4()}`,
        organizationId,
        r.stageKey,
        r.stageLabel,
        r.responsibleRole,
        r.accountableRole,
        JSON.stringify(r.consultedRoles),
        JSON.stringify(r.informedRoles),
      ]);
    }
    raciRes = await query(
      `SELECT * FROM raci_assignments WHERE organization_id = $1 ORDER BY stage_key ASC`,
      [organizationId]
    );
  }

  const chainsRes = await query(
    `SELECT * FROM approval_chains WHERE organization_id = $1 ORDER BY created_at DESC`,
    [organizationId]
  );

  return {
    config: cfgRes.rows[0],
    raci: raciRes.rows,
    chains: chainsRes.rows,
  };
}

async function saveOnboardingConfig(organizationId, data, actor, correlationId) {
  return transaction(async (client) => {
    const orgRes = await client.query(`SELECT id, name FROM organizations WHERE id = $1`, [organizationId]);
    if (!orgRes.rows[0]) return null;

    const displayName = String(data.companyDisplayName || orgRes.rows[0].name).trim();
    const primaryState = String(data.primaryState || 'NV').trim().toUpperCase().slice(0, 16);
    const minUnitFloor = Number.isFinite(Number(data.minUnitFloor)) ? Number(data.minUnitFloor) : 50;
    const defaultDevFeeCapPct = Number.isFinite(Number(data.defaultDevFeeCapPct)) ? Number(data.defaultDevFeeCapPct) : 15;
    const materialChangeThresholdPct = Number.isFinite(Number(data.materialChangeThresholdPct))
      ? Number(data.materialChangeThresholdPct)
      : 5;
    const enabledModules = Array.isArray(data.enabledModules)
      ? data.enabledModules
      : ['feasibility', 'vault', 'agreements', 'obligations', 'finance'];
    const onboardingCompleted = Boolean(data.onboardingCompleted);

    const { rows } = await client.query(`
      INSERT INTO tenant_onboarding_configs (
        organization_id, company_display_name, primary_state, min_unit_floor,
        default_dev_fee_cap_pct, material_change_threshold_pct, enabled_modules,
        onboarding_completed, completed_at, updated_by, updated_at
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, $8, CASE WHEN $8 THEN NOW() ELSE NULL END, $9, NOW())
      ON CONFLICT (organization_id) DO UPDATE SET
        company_display_name = EXCLUDED.company_display_name,
        primary_state = EXCLUDED.primary_state,
        min_unit_floor = EXCLUDED.min_unit_floor,
        default_dev_fee_cap_pct = EXCLUDED.default_dev_fee_cap_pct,
        material_change_threshold_pct = EXCLUDED.material_change_threshold_pct,
        enabled_modules = EXCLUDED.enabled_modules,
        onboarding_completed = EXCLUDED.onboarding_completed,
        completed_at = COALESCE(tenant_onboarding_configs.completed_at, EXCLUDED.completed_at),
        updated_by = EXCLUDED.updated_by,
        updated_at = NOW()
      RETURNING *
    `, [
      organizationId,
      displayName,
      primaryState,
      minUnitFloor,
      defaultDevFeeCapPct,
      materialChangeThresholdPct,
      JSON.stringify(enabledModules),
      onboardingCompleted,
      actor.userId,
    ]);

    await recordAuditEvent({
      organizationId,
      actorUserId: actor.userId,
      actorMembershipId: actor.membershipId,
      actorRole: actor.roleId,
      eventType: 'TENANT_ONBOARDING_UPDATED',
      entityType: 'tenant_onboarding_config',
      entityId: organizationId,
      newState: { primaryState, minUnitFloor, defaultDevFeeCapPct, enabledModules, onboardingCompleted },
      correlationId,
    }, client);

    return rows[0];
  });
}

async function saveRaciMatrix(organizationId, assignments, actor, correlationId) {
  if (!Array.isArray(assignments) || assignments.length === 0) {
    const err = new Error('assignments array is required');
    err.status = 400;
    throw err;
  }

  return transaction(async (client) => {
    for (const a of assignments) {
      await client.query(`
        INSERT INTO raci_assignments (
          id, organization_id, stage_key, stage_label, responsible_role, accountable_role,
          consulted_roles, informed_roles, updated_by, updated_at
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, $8::jsonb, $9, NOW())
        ON CONFLICT (organization_id, stage_key) DO UPDATE SET
          stage_label = EXCLUDED.stage_label,
          responsible_role = EXCLUDED.responsible_role,
          accountable_role = EXCLUDED.accountable_role,
          consulted_roles = EXCLUDED.consulted_roles,
          informed_roles = EXCLUDED.informed_roles,
          updated_by = EXCLUDED.updated_by,
          updated_at = NOW()
      `, [
        `raci-${uuidv4()}`,
        organizationId,
        String(a.stageKey).trim(),
        String(a.stageLabel || a.stageKey).trim(),
        String(a.responsibleRole || 'developer').trim(),
        String(a.accountableRole || 'org-admin').trim(),
        JSON.stringify(Array.isArray(a.consultedRoles) ? a.consultedRoles : []),
        JSON.stringify(Array.isArray(a.informedRoles) ? a.informedRoles : []),
        actor.userId,
      ]);
    }

    const { rows } = await client.query(
      `SELECT * FROM raci_assignments WHERE organization_id = $1 ORDER BY stage_key ASC`,
      [organizationId]
    );

    await recordAuditEvent({
      organizationId,
      actorUserId: actor.userId,
      actorMembershipId: actor.membershipId,
      actorRole: actor.roleId,
      eventType: 'RACI_MATRIX_UPDATED',
      entityType: 'raci_matrix',
      entityId: organizationId,
      newState: { count: rows.length },
      correlationId,
    }, client);

    return rows;
  });
}

async function createApprovalChain(organizationId, data, actor, correlationId) {
  const steps = Array.isArray(data.steps) ? data.steps : [];
  if (steps.length === 0) {
    const err = new Error('At least one approval step is required');
    err.status = 400;
    throw err;
  }

  const normalizedSteps = steps.map((s, idx) => ({
    stepOrder: Number(s.stepOrder || idx + 1),
    label: String(s.label || `Step ${idx + 1}`).trim(),
    requiredRole: String(s.requiredRole || 'org-admin').trim(),
  })).sort((a, b) => a.stepOrder - b.stepOrder);

  return transaction(async (client) => {
    const id = `achn-${uuidv4()}`;
    const { rows } = await client.query(`
      INSERT INTO approval_chains (
        id, organization_id, name, entity_type, min_amount, steps, is_active, created_by
      )
      VALUES ($1, $2, $3, $4, $5, $6::jsonb, TRUE, $7)
      RETURNING *
    `, [
      id,
      organizationId,
      String(data.name || 'Approval Chain').trim(),
      data.entityType || 'CHANGE_ORDER',
      Number(data.minAmount || 0),
      JSON.stringify(normalizedSteps),
      actor.userId,
    ]);

    await recordAuditEvent({
      organizationId,
      actorUserId: actor.userId,
      actorMembershipId: actor.membershipId,
      actorRole: actor.roleId,
      eventType: 'APPROVAL_CHAIN_CREATED',
      entityType: 'approval_chain',
      entityId: id,
      newState: { name: rows[0].name, entityType: rows[0].entity_type, steps: normalizedSteps },
      correlationId,
    }, client);

    return rows[0];
  });
}

async function listApprovalRequests(organizationId) {
  const { rows } = await query(`
    SELECT r.*, c.name AS chain_name, c.steps AS chain_steps
    FROM approval_requests r
    JOIN approval_chains c ON c.id = r.chain_id
    WHERE r.organization_id = $1
    ORDER BY
      CASE WHEN r.status = 'IN_PROGRESS' THEN 0 ELSE 1 END,
      r.created_at DESC
  `, [organizationId]);
  return rows;
}

async function createApprovalRequest(organizationId, data, actor, correlationId) {
  return transaction(async (client) => {
    const chainRes = await client.query(
      `SELECT * FROM approval_chains WHERE id = $1 AND organization_id = $2`,
      [data.chainId, organizationId]
    );
    const chain = chainRes.rows[0];
    if (!chain) {
      const err = new Error('Approval chain not found');
      err.status = 404;
      throw err;
    }

    const id = `areq-${uuidv4()}`;
    const { rows } = await client.query(`
      INSERT INTO approval_requests (
        id, organization_id, chain_id, entity_type, entity_id, title, amount,
        current_step, status, step_history, requested_by
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, 1, 'IN_PROGRESS', '[]'::jsonb, $8)
      RETURNING *
    `, [
      id,
      organizationId,
      chain.id,
      data.entityType || chain.entity_type,
      String(data.entityId || id).trim(),
      String(data.title || 'Approval Request').trim(),
      Number(data.amount || 0),
      actor.userId,
    ]);

    await recordAuditEvent({
      organizationId,
      actorUserId: actor.userId,
      actorMembershipId: actor.membershipId,
      actorRole: actor.roleId,
      eventType: 'APPROVAL_REQUEST_CREATED',
      entityType: 'approval_request',
      entityId: id,
      newState: { chainId: chain.id, title: rows[0].title, amount: Number(rows[0].amount), currentStep: 1 },
      correlationId,
    }, client);

    return { ...rows[0], chain_name: chain.name, chain_steps: chain.steps };
  });
}

async function decideApprovalStep(requestId, organizationId, data, actor, correlationId) {
  const decision = String(data.decision || '').toUpperCase();
  if (!['APPROVE', 'REJECT'].includes(decision)) {
    const err = new Error('decision must be APPROVE or REJECT');
    err.status = 400;
    throw err;
  }

  return transaction(async (client) => {
    const reqRes = await client.query(`
      SELECT r.*, c.name AS chain_name, c.steps AS chain_steps
      FROM approval_requests r
      JOIN approval_chains c ON c.id = r.chain_id
      WHERE r.id = $1 AND r.organization_id = $2
      FOR UPDATE OF r
    `, [requestId, organizationId]);
    const req = reqRes.rows[0];
    if (!req) return null;

    if (req.status !== 'IN_PROGRESS') {
      const err = new Error(`Approval request is already ${req.status}`);
      err.status = 409;
      throw err;
    }

    const steps = Array.isArray(req.chain_steps) ? req.chain_steps : [];
    const activeStep = steps.find(s => Number(s.stepOrder) === Number(req.current_step));
    if (!activeStep) {
      const err = new Error('Active approval step configuration not found');
      err.status = 500;
      throw err;
    }

    // Strict step-role enforcement: cannot skip or act out of turn
    if (actor.roleId !== activeStep.requiredRole) {
      const err = new Error(
        `Step ${activeStep.stepOrder} (${activeStep.label}) requires role "${activeStep.requiredRole}" (your role: "${actor.roleId}")`
      );
      err.status = 403;
      throw err;
    }

    const historyEntry = {
      stepOrder: activeStep.stepOrder,
      label: activeStep.label,
      requiredRole: activeStep.requiredRole,
      decision,
      actorUserId: actor.userId,
      actorRole: actor.roleId,
      comment: data.comment || null,
      decidedAt: new Date().toISOString(),
    };
    const nextHistory = [...(Array.isArray(req.step_history) ? req.step_history : []), historyEntry];

    let nextStatus = 'IN_PROGRESS';
    let nextStep = Number(req.current_step);

    if (decision === 'REJECT') {
      nextStatus = 'REJECTED';
    } else if (nextStep >= steps.length) {
      nextStatus = 'APPROVED';
    } else {
      nextStep += 1;
    }

    const { rows } = await client.query(`
      UPDATE approval_requests
      SET current_step = $1,
          status = $2,
          step_history = $3::jsonb,
          updated_at = NOW()
      WHERE id = $4
      RETURNING *
    `, [nextStep, nextStatus, JSON.stringify(nextHistory), requestId]);

    await recordAuditEvent({
      organizationId,
      actorUserId: actor.userId,
      actorMembershipId: actor.membershipId,
      actorRole: actor.roleId,
      eventType: `APPROVAL_STEP_${decision}D`,
      entityType: 'approval_request',
      entityId: requestId,
      previousState: { currentStep: req.current_step, status: req.status },
      newState: { currentStep: nextStep, status: nextStatus, stepLabel: activeStep.label },
      correlationId,
    }, client);

    return { ...rows[0], chain_name: req.chain_name, chain_steps: req.chain_steps };
  });
}

module.exports = {
  getOnboardingState,
  saveOnboardingConfig,
  saveRaciMatrix,
  createApprovalChain,
  listApprovalRequests,
  createApprovalRequest,
  decideApprovalStep,
};
