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

// ── Direct Partner E-Signature Portal (Unauthenticated Link ?sign=<id>) ──
router.get('/sign/:id', async (req, res, next) => {
  try {
    const { rows } = await query(
      `SELECT id, document_title, document_type, document_body,
              signer_name, signer_email, signer_role, status,
              signature_mode, signature_data, document_hash, signed_at, created_at
       FROM document_signatures
       WHERE id = $1`,
      [req.params.id]
    );
    if (rows.length === 0) {
      return res.status(404).json({ error: 'Signature envelope not found or link has expired.' });
    }
    res.json({ signature: rows[0] });
  } catch (err) {
    next(err);
  }
});

router.post('/sign/:id', async (req, res, next) => {
  try {
    const { signatureMode, signatureData, signerName } = req.body || {};
    if (!signatureData || !String(signatureData).trim()) {
      return res.status(400).json({ error: 'A typed or drawn signature is required to execute this agreement.' });
    }

    const existing = await query(
      'SELECT * FROM document_signatures WHERE id = $1',
      [req.params.id]
    );
    if (existing.rows.length === 0) {
      return res.status(404).json({ error: 'Signature envelope not found.' });
    }
    const doc = existing.rows[0];
    if (doc.status === 'SIGNED') {
      return res.status(409).json({ error: 'This agreement has already been executed and sealed.' });
    }

    const finalSignerName = signerName && String(signerName).trim()
      ? String(signerName).trim()
      : doc.signer_name;
    const signedAt = new Date().toISOString();
    const signerIp = String(
      req.headers['cf-connecting-ip'] ||
      req.headers['x-forwarded-for'] ||
      req.socket?.remoteAddress ||
      'unknown'
    ).split(',')[0].trim();
    const mode = signatureMode === 'DRAWN' ? 'DRAWN' : 'TYPED';

    const documentHash = crypto
      .createHash('sha256')
      .update(`${doc.id}|${doc.document_title}|${doc.document_body}|${finalSignerName}|${doc.signer_email}|${signedAt}|${mode}`)
      .digest('hex');

    const { rows } = await query(
      `UPDATE document_signatures
       SET signer_name = $1,
           signature_mode = $2,
           signature_data = $3,
           status = 'SIGNED',
           document_hash = $4,
           signer_ip = $5,
           signed_at = $6
       WHERE id = $7
       RETURNING id, document_title, document_type, document_body,
                 signer_name, signer_email, signer_role, status,
                 signature_mode, signature_data, document_hash, signed_at, created_at`,
      [finalSignerName, mode, String(signatureData), documentHash, signerIp, signedAt, doc.id]
    );

    await notifyOwnerByEmail({
      id: rows[0].id,
      request_type: 'AGREEMENT_SIGNED',
      organization_name: rows[0].document_title,
      contact_name: rows[0].signer_name,
      contact_email: rows[0].signer_email,
      role_or_segment: rows[0].signer_role,
      notes: `Executed in-platform via DealCycle Partner Signing Link.\nSHA-256 Seal: ${rows[0].document_hash}\nSigned At: ${rows[0].signed_at}`,
    });

    res.json({ signature: rows[0] });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
