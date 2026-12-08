// ══════════════════════════════════════════════════════════════
// routes/public.js
// Unauthenticated Public Intake, Demo Access & Consulting Requests
// ══════════════════════════════════════════════════════════════
const express = require('express');
const crypto = require('crypto');
const router = express.Router();
const { query } = require('../db/pool');

const ALLOWED_TYPES = ['DEMO_ACCESS', 'PROPERTY_INTAKE', 'WORKFORCE_CONSULTING', 'ENTERPRISE_QUOTE', 'TEAM_FEEDBACK', 'BUG_REPORT'];

async function notifyOwnerByEmail(record) {
  const resendKey = (process.env.RESEND_API_KEY || '').trim();
  const toEmail = (process.env.FEEDBACK_TO_EMAIL || 'dealcycle702@gmail.com').trim();
  if (!resendKey || !toEmail) return false;
  try {
    const resp = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${resendKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: process.env.FEEDBACK_FROM_EMAIL || 'DealCycle Alerts <onboarding@resend.dev>',
        to: [toEmail],
        subject: `[DealCycle ${record.request_type}] ${record.organization_name}`,
        text: [
          `Type: ${record.request_type}`,
          `From: ${record.contact_name || 'Team Member'} (${record.contact_email})`,
          `Page / Segment: ${record.role_or_segment || 'General'}`,
          `Notes:\n${record.notes || '(none)'}`,
          `\nLogged in PostgreSQL ID: ${record.id}`,
        ].join('\n'),
      }),
    });
    return resp.ok;
  } catch {
    return false;
  }
}

// Private Partner Preview Passcode Verification
router.post('/verify-passcode', (req, res) => {
  const normalize = (s) => String(s || '').trim().toUpperCase().replace(/[\s-]+/g, '');
  const submitted = normalize(req.body?.passcode);
  const expected = normalize(process.env.SITE_ACCESS_PASSCODE || 'DEALCYCLE-702');
  if (!submitted) {
    return res.status(400).json({ valid: false, error: 'Please enter an access passcode.' });
  }
  const a = crypto.createHash('sha256').update(submitted).digest();
  const b = crypto.createHash('sha256').update(expected).digest();
  const valid = crypto.timingSafeEqual(a, b);
  if (!valid) {
    return res.status(401).json({ valid: false, error: 'Invalid passcode. Contact Darnell at dealcycle702@gmail.com to request access.' });
  }
  res.json({ valid: true, unlockedAt: new Date().toISOString() });
});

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

    const emailed = await notifyOwnerByEmail({
      ...rows[0],
      contact_name: contactName || null,
      role_or_segment: roleOrSegment || null,
      notes: notes || null,
    });

    res.status(201).json({
      request: rows[0],
      emailed,
      ownerEmail: process.env.FEEDBACK_TO_EMAIL || 'dealcycle702@gmail.com',
      message: `Request received (${rows[0].id}) and queued for review.`,
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
