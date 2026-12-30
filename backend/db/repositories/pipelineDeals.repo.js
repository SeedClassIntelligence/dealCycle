// ══════════════════════════════════════════════════════════════
// db/repositories/pipelineDeals.repo.js
// Durable PostgreSQL Persistence for Pre-Dev Deal Pipeline
// & Partners / Relationship Intelligence CRM (Tenant-Scoped)
// ══════════════════════════════════════════════════════════════

const { query } = require('../pool');
const { recordAuditEvent } = require('./audit.repo');

function calcTotalUses(su) {
  if (!su) return 0;
  const hard = Number(su.hardConstruction || 0);
  const cont = hard * (Number(su.hardCostContingencyPercent || 0) / 100);
  return Math.round(
    Number(su.landAcquisition || 0) +
      Number(su.demolitionAndSitePrep || 0) +
      hard +
      cont +
      Number(su.architectureAndEngineering || 0) +
      Number(su.permitsAndImpactFees || 0) +
      Number(su.financingCostsAndInterest || 0) +
      Number(su.operatingAndDebtReserves || 0) +
      Number(su.legalAndSyndication || 0) +
      Number(su.developerFee || 0) +
      Number(su.otherSoftCosts || 0)
  );
}

async function listDeals(organizationId) {
  const { rows } = await query(
    `SELECT payload, updated_at FROM pipeline_deals WHERE organization_id = $1 ORDER BY updated_at DESC, created_at DESC`,
    [organizationId]
  );
  return rows.map((r) => r.payload);
}

async function getDealById(id, organizationId) {
  const { rows } = await query(
    `SELECT payload FROM pipeline_deals WHERE id = $1 AND organization_id = $2`,
    [id, organizationId]
  );
  return rows[0]?.payload || null;
}

async function createDeal(organizationId, deal, actor, correlationId) {
  const id = deal.id || `deal-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const normalized = { ...deal, id };
  const tdc = calcTotalUses(normalized.sourcesAndUses);
  const underwrittenYield = Number(normalized.feasibility?.underwrittenYield || 0);

  const { rows } = await query(
    `INSERT INTO pipeline_deals (
      id, organization_id, code, name, city, state, stage, decision_status,
      source_type, organization_name, underwritten_yield, tdc, payload, created_by
    ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)
    ON CONFLICT (id) DO UPDATE SET
      code = EXCLUDED.code,
      name = EXCLUDED.name,
      city = EXCLUDED.city,
      state = EXCLUDED.state,
      stage = EXCLUDED.stage,
      decision_status = EXCLUDED.decision_status,
      source_type = EXCLUDED.source_type,
      organization_name = EXCLUDED.organization_name,
      underwritten_yield = EXCLUDED.underwritten_yield,
      tdc = EXCLUDED.tdc,
      payload = EXCLUDED.payload,
      updated_at = NOW()
    RETURNING payload`,
    [
      id,
      organizationId,
      normalized.code || `DC-${(normalized.state || 'US').toUpperCase()}-2026`,
      normalized.name || 'Untitled Development Deal',
      normalized.city || '',
      normalized.state || '',
      normalized.stage || 'intake',
      normalized.decisionStatus || 'HOLD',
      normalized.sourceType || 'Direct Owner',
      normalized.organizationName || '',
      underwrittenYield,
      tdc,
      JSON.stringify(normalized),
      actor?.userId || null,
    ]
  );

  await recordAuditEvent({
    organizationId,
    actorUserId: actor?.userId || null,
    actorMembershipId: actor?.membershipId || null,
    actorRole: actor?.roleId || null,
    eventType: 'PIPELINE_DEAL_CREATED',
    entityType: 'pipeline_deal',
    entityId: id,
    newState: { code: normalized.code, name: normalized.name, stage: normalized.stage, tdc },
    correlationId,
    ipAddress: actor?.ipAddress || null,
  });

  return rows[0].payload;
}

async function updateDeal(id, organizationId, deal, actor, correlationId) {
  const existing = await getDealById(id, organizationId);
  if (!existing) return null;

  const merged = { ...existing, ...deal, id };
  const tdc = calcTotalUses(merged.sourcesAndUses);
  const underwrittenYield = Number(merged.feasibility?.underwrittenYield || 0);

  const { rows } = await query(
    `UPDATE pipeline_deals SET
      code = $3,
      name = $4,
      city = $5,
      state = $6,
      stage = $7,
      decision_status = $8,
      source_type = $9,
      organization_name = $10,
      underwritten_yield = $11,
      tdc = $12,
      payload = $13,
      updated_at = NOW()
     WHERE id = $1 AND organization_id = $2
     RETURNING payload`,
    [
      id,
      organizationId,
      merged.code || existing.code || '',
      merged.name || existing.name || '',
      merged.city || '',
      merged.state || '',
      merged.stage || 'intake',
      merged.decisionStatus || 'HOLD',
      merged.sourceType || 'Direct Owner',
      merged.organizationName || '',
      underwrittenYield,
      tdc,
      JSON.stringify(merged),
    ]
  );

  await recordAuditEvent({
    organizationId,
    actorUserId: actor?.userId || null,
    actorMembershipId: actor?.membershipId || null,
    actorRole: actor?.roleId || null,
    eventType: existing.stage !== merged.stage ? 'PIPELINE_DEAL_STAGE_CHANGED' : 'PIPELINE_DEAL_UPDATED',
    entityType: 'pipeline_deal',
    entityId: id,
    previousState: { stage: existing.stage, decisionStatus: existing.decisionStatus },
    newState: { stage: merged.stage, decisionStatus: merged.decisionStatus, name: merged.name, tdc },
    correlationId,
    ipAddress: actor?.ipAddress || null,
  });

  return rows[0]?.payload || null;
}

async function deleteDeal(id, organizationId, actor, correlationId) {
  const existing = await getDealById(id, organizationId);
  if (!existing) return false;

  const { rowCount } = await query(
    `DELETE FROM pipeline_deals WHERE id = $1 AND organization_id = $2`,
    [id, organizationId]
  );
  if (rowCount === 0) return false;

  await recordAuditEvent({
    organizationId,
    actorUserId: actor?.userId || null,
    actorMembershipId: actor?.membershipId || null,
    actorRole: actor?.roleId || null,
    eventType: 'PIPELINE_DEAL_DELETED',
    entityType: 'pipeline_deal',
    entityId: id,
    previousState: { code: existing.code, name: existing.name, stage: existing.stage },
    correlationId,
    ipAddress: actor?.ipAddress || null,
  });

  return true;
}

// ── CRM Organizations (Partners & Relationship Intelligence) ──────────
async function listCrmOrgs(organizationId) {
  const { rows } = await query(
    `SELECT payload FROM crm_organizations WHERE organization_id = $1 ORDER BY updated_at DESC, created_at DESC`,
    [organizationId]
  );
  return rows.map((r) => r.payload);
}

async function createCrmOrg(organizationId, org, actor, correlationId) {
  const id = org.id || `crm-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const normalized = {
    keyDecisionMakers: [],
    meetingHistory: [],
    stalledDealsHistory: [],
    knownPropertiesControlled: [],
    tags: [],
    relationshipStatus: 'Active Partner',
    ...org,
    id,
  };

  const { rows } = await query(
    `INSERT INTO crm_organizations (
      id, organization_id, name, type, city, state, relationship_lead, relationship_status, payload, created_by
    ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
    ON CONFLICT (id) DO UPDATE SET
      name = EXCLUDED.name,
      type = EXCLUDED.type,
      city = EXCLUDED.city,
      state = EXCLUDED.state,
      relationship_lead = EXCLUDED.relationship_lead,
      relationship_status = EXCLUDED.relationship_status,
      payload = EXCLUDED.payload,
      updated_at = NOW()
    RETURNING payload`,
    [
      id,
      organizationId,
      normalized.name || 'Untitled Partner',
      normalized.type || 'Faith-Based / Church',
      normalized.city || '',
      normalized.state || '',
      normalized.relationshipLead || '',
      normalized.relationshipStatus || 'Active Partner',
      JSON.stringify(normalized),
      actor?.userId || null,
    ]
  );

  await recordAuditEvent({
    organizationId,
    actorUserId: actor?.userId || null,
    actorMembershipId: actor?.membershipId || null,
    actorRole: actor?.roleId || null,
    eventType: 'CRM_ORGANIZATION_SAVED',
    entityType: 'crm_organization',
    entityId: id,
    newState: { name: normalized.name, type: normalized.type, city: normalized.city, state: normalized.state },
    correlationId,
    ipAddress: actor?.ipAddress || null,
  });

  return rows[0].payload;
}

async function deleteCrmOrg(id, organizationId, actor, correlationId) {
  const { rowCount } = await query(
    `DELETE FROM crm_organizations WHERE id = $1 AND organization_id = $2`,
    [id, organizationId]
  );
  if (rowCount === 0) return false;
  await recordAuditEvent({
    organizationId,
    actorUserId: actor?.userId || null,
    actorMembershipId: actor?.membershipId || null,
    actorRole: actor?.roleId || null,
    eventType: 'CRM_ORGANIZATION_DELETED',
    entityType: 'crm_organization',
    entityId: id,
    correlationId,
    ipAddress: actor?.ipAddress || null,
  });
  return true;
}

module.exports = {
  listDeals,
  getDealById,
  createDeal,
  updateDeal,
  deleteDeal,
  listCrmOrgs,
  createCrmOrg,
  deleteCrmOrg,
};
