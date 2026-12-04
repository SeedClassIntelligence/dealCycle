// ══════════════════════════════════════════════════════════════
// routes/public.js
// Unauthenticated Public Intake, Demo Access & Consulting Requests
// ══════════════════════════════════════════════════════════════
const express = require('express');
const router = express.Router();
const { query } = require('../db/pool');

const ALLOWED_TYPES = ['DEMO_ACCESS', 'PROPERTY_INTAKE', 'WORKFORCE_CONSULTING', 'ENTERPRISE_QUOTE'];

router.post('/requests', async (req, res, next) => {
  try {
    const {
      requestType,
      organizationName,
      contactName,
      contactEmail,
      contactPhone,
      roleOrSegment,
      propertyAddress,
      projectUnits,
      notes,
      metadata,
    } = req.body || {};

    if (!contactEmail || !String(contactEmail).includes('@')) {
      return res.status(400).json({ error: 'A valid contact email is required.' });
    }
    const orgName = String(organizationName || contactName || 'Prospective Organization').trim();
    const type = ALLOWED_TYPES.includes(String(requestType || '').toUpperCase())
      ? String(requestType).toUpperCase()
      : 'DEMO_ACCESS';
    const id = `req_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;

    const { rows } = await query(`
      INSERT INTO public_intake_requests (
        id, request_type, organization_name, contact_name, contact_email,
        contact_phone, role_or_segment, property_address, project_units,
        notes, metadata_json, status
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,'NEW')
      RETURNING id, request_type, organization_name, contact_email, status, created_at
    `, [
      id,
      type,
      orgName,
      contactName ? String(contactName).trim() : null,
      String(contactEmail).trim().toLowerCase(),
      contactPhone ? String(contactPhone).trim() : null,
      roleOrSegment ? String(roleOrSegment).trim() : null,
      propertyAddress ? String(propertyAddress).trim() : null,
      projectUnits ? Number(projectUnits) : null,
      notes ? String(notes).trim() : null,
      metadata && typeof metadata === 'object' ? metadata : {},
    ]);

    res.status(201).json({
      request: rows[0],
      message: `Request received (${rows[0].id}) and queued for onboarding review.`,
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
