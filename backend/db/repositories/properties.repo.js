// ══════════════════════════════════════════════════════════════
// db/repositories/properties.repo.js
// Multi-Parcel Property Intelligence, 3-Tier Yields & Completeness
// ══════════════════════════════════════════════════════════════

const { v4: uuidv4 } = require('uuid');
const { query, transaction } = require('../pool');
const { recordAuditEvent } = require('./audit.repo');

function computeCompletenessPct(prop, parcelCount = 0) {
  const fields = [
    prop.address,
    prop.city,
    prop.state,
    prop.jurisdiction,
    prop.acquisition_structure ?? prop.acquisitionStructure,
    prop.zoning,
    prop.theoretical_yield ?? prop.theoreticalYield,
    prop.planning_yield ?? prop.planningYield,
    prop.underwritten_yield ?? prop.underwrittenYield,
    parcelCount > 0 ? true : null,
  ];
  const filled = fields.filter(v => v !== null && v !== undefined && v !== '').length;
  return Math.round((filled / fields.length) * 100);
}

async function createProperty(organizationId, data, actor, correlationId) {
  return transaction(async (client) => {
    const id = `prop-${uuidv4()}`;
    const completeness = computeCompletenessPct(data, 0);

    const { rows } = await client.query(`
      INSERT INTO properties (
        id, organization_id, name, address, city, state, jurisdiction, ownership,
        asking_price, acquisition_structure, zoning, future_land_use, overlay_districts,
        max_far, max_height_feet, parking_ratio, utilities_status, flood_risk,
        environmental_condition, geotech_condition, entitlement_pathway,
        theoretical_yield, planning_yield, underwritten_yield, completeness_pct, created_by
      )
      VALUES (
        $1, $2, $3, $4, $5, $6, $7, $8,
        $9, $10, $11, $12, $13,
        $14, $15, $16, $17, $18,
        $19, $20, $21,
        $22, $23, $24, $25, $26
      )
      RETURNING *
    `, [
      id,
      organizationId,
      data.name,
      data.address || null,
      data.city || null,
      data.state || null,
      data.jurisdiction || null,
      data.ownership || null,
      data.askingPrice ?? null,
      data.acquisitionStructure || null,
      data.zoning || null,
      data.futureLandUse || null,
      data.overlayDistricts || null,
      data.maxFar ?? null,
      data.maxHeightFeet ?? null,
      data.parkingRatio ?? null,
      data.utilitiesStatus || null,
      data.floodRisk || null,
      data.environmentalCondition || null,
      data.geotechCondition || null,
      data.entitlementPathway || null,
      data.theoreticalYield ?? null,
      data.planningYield ?? null,
      data.underwrittenYield ?? null,
      completeness,
      actor.userId,
    ]);

    await recordAuditEvent({
      organizationId,
      actorUserId: actor.userId,
      actorMembershipId: actor.membershipId,
      actorRole: actor.roleId,
      eventType: 'PROPERTY_CREATED',
      entityType: 'property',
      entityId: id,
      newState: rows[0],
      correlationId,
    }, client);

    return { ...rows[0], parcels: [] };
  });
}

async function addParcel(propertyId, organizationId, data, actor, correlationId) {
  return transaction(async (client) => {
    const propRes = await client.query(
      `SELECT * FROM properties WHERE id = $1 AND organization_id = $2`,
      [propertyId, organizationId]
    );
    const prop = propRes.rows[0];
    if (!prop) return null;

    const id = `pcl-${uuidv4()}`;
    const { rows } = await client.query(`
      INSERT INTO parcels (id, organization_id, property_id, apn, acreage, existing_use, easements, notes)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
      RETURNING *
    `, [
      id,
      organizationId,
      propertyId,
      data.apn,
      data.acreage ?? null,
      data.existingUse || null,
      data.easements || null,
      data.notes || null,
    ]);

    const countRes = await client.query(
      `SELECT COUNT(*)::int AS cnt FROM parcels WHERE property_id = $1`,
      [propertyId]
    );
    const completeness = computeCompletenessPct(prop, countRes.rows[0].cnt);
    await client.query(
      `UPDATE properties SET completeness_pct = $1, updated_at = NOW() WHERE id = $2`,
      [completeness, propertyId]
    );

    await recordAuditEvent({
      organizationId,
      actorUserId: actor.userId,
      actorMembershipId: actor.membershipId,
      actorRole: actor.roleId,
      eventType: 'PARCEL_ADDED',
      entityType: 'property',
      entityId: propertyId,
      newState: { parcelId: id, apn: data.apn, completenessPct: completeness },
      correlationId,
    }, client);

    return rows[0];
  });
}

async function getPropertyById(id, organizationId) {
  const { rows } = await query(
    `SELECT * FROM properties WHERE id = $1 AND organization_id = $2`,
    [id, organizationId]
  );
  if (!rows[0]) return null;

  const parcelsRes = await query(
    `SELECT * FROM parcels WHERE property_id = $1 AND organization_id = $2 ORDER BY created_at ASC`,
    [id, organizationId]
  );

  return { ...rows[0], parcels: parcelsRes.rows };
}

async function listProperties(organizationId) {
  const { rows } = await query(
    `SELECT * FROM properties WHERE organization_id = $1 ORDER BY created_at DESC`,
    [organizationId]
  );
  return rows;
}

module.exports = {
  createProperty,
  addParcel,
  getPropertyById,
  listProperties,
};
