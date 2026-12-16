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
  const toEmail = (process.env.FEEDBACK_TO_EMAIL || 'development@dealcycle.co').trim();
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

// Private Partner Preview & Single-Tenant Passcode Verification
router.post('/verify-passcode', (req, res) => {
  const normalize = (s) => String(s || '').trim().toUpperCase().replace(/[\s-]+/g, '');
  const submitted = normalize(req.body?.passcode);
  const reqBrand = String(req.body?.brand || '').trim().toLowerCase();
  const isKgdg = reqBrand === 'kgdg' || String(process.env.SINGLE_TENANT_MODE || '').toLowerCase() === 'true';
  const expectedRaw = isKgdg
    ? (process.env.KGDG_ACCESS_PASSCODE || 'KGDG-5710')
    : (process.env.SITE_ACCESS_PASSCODE || 'DEALCYCLE-849');
  const expected = normalize(expectedRaw);
  if (!submitted) {
    return res.status(400).json({ valid: false, error: 'Please enter an access passcode.' });
  }
  const a = crypto.createHash('sha256').update(submitted).digest();
  const b = crypto.createHash('sha256').update(expected).digest();
  const valid = crypto.timingSafeEqual(a, b);
  if (!valid) {
    return res.status(401).json({
      valid: false,
      error: isKgdg
        ? 'Invalid KG Development Group passcode. Contact Darnell at development@dealcycle.co for your team code.'
        : 'Invalid passcode. Contact Darnell at development@dealcycle.co to request access.',
    });
  }
  res.json({ valid: true, brand: isKgdg ? 'kgdg' : 'dealcycle', unlockedAt: new Date().toISOString() });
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
      ownerEmail: process.env.FEEDBACK_TO_EMAIL || 'development@dealcycle.co',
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

// ── Automated Inbound Email Capture (Cloudflare Email Worker -> deal-<projectId>@inbound.*) ──
router.post('/inbound-email', async (req, res, next) => {
  try {
    const configuredSecret = (process.env.INBOUND_EMAIL_SECRET || '').trim();
    if (configuredSecret) {
      const provided = String(req.headers['x-inbound-email-secret'] || '').trim();
      if (provided !== configuredSecret) {
        return res.status(401).json({ error: 'Invalid inbound email secret.' });
      }
    }
    const { to, from, subject, text, projectId: explicitProjectId } = req.body || {};
    let projectId = explicitProjectId ? String(explicitProjectId).trim() : '';
    if (!projectId && to) {
      const m = String(to).match(/deal-([a-zA-Z0-9_-]+)@/i);
      if (m) projectId = m[1];
    }
    if (!projectId) {
      return res.status(400).json({ error: 'Could not extract projectId from recipient address (expected deal-<projectId>@inbound.*).' });
    }

    const projCheck = await query('SELECT id, organization_id FROM projects WHERE id = $1', [projectId]);
    if (projCheck.rows.length === 0) {
      return res.status(404).json({ error: `Project ${projectId} not found.` });
    }
    const orgId = projCheck.rows[0].organization_id;
    const messagesRepo = require('../db/repositories/messages.repo');
    const existing = await messagesRepo.getChannels(projectId, orgId);
    let ch = existing.find((c) => String(c.name || '').toLowerCase() === 'email-inbox') || existing[0];
    if (!ch) {
      ch = await messagesRepo.createChannel({
        projectId,
        name: 'email-inbox',
        desc: 'Automated BCC / Forwarded deal emails',
      });
    }

    const sender = String(from || 'External Email').trim();
    const subj = String(subject || '(No Subject)').trim();
    const body = String(text || '').trim().slice(0, 12000);
    const saved = await messagesRepo.sendMessage(ch.id, {
      senderName: sender,
      role: 'EMAIL',
      text: `[EMAIL] Subject: ${subj}\nFrom: ${sender}\n\n${body}`,
    });
    res.status(201).json({ ok: true, projectId, channelId: ch.id, messageId: saved.id });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
