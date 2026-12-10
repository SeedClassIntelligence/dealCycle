// ══════════════════════════════════════════════════════════════
// routes/automations.js
// Role-Based 1-Click Automations, Live Outbound Webhook Dispatcher,
// Vendor Invoice Circulation & Native In-Platform E-Signatures
// ══════════════════════════════════════════════════════════════
const express = require('express');
const crypto = require('crypto');
const router = express.Router();
const { query } = require('../db/pool');

const DEFAULT_TEMPLATES = [
  { key: 'auto_unblock_sow', role: 'Developer / PM', title: 'Auto-Unblock SOW Tasks on Contract Execution', desc: 'Automatically moves contract-blocked SOW tasks to active status the instant a partner contract is executed.', defaultEnabled: true },
  { key: 'dup_invoice_guard', role: 'Finance & Accounting', title: 'Duplicate Invoice & Budget Overrun Blocker', desc: 'Blocks duplicate (Vendor + Invoice #) submissions in PostgreSQL and flags invoices exceeding committed ACR lines.', defaultEnabled: true },
  { key: 'smart_doc_reviewer', role: 'GC & Consultants', title: 'Auto-Route Uploads to Side-by-Side Document Reviewer', desc: 'Classifies uploaded blueprints, pay apps, and permits into the 9-bucket taxonomy for human-in-the-loop sign-off.', defaultEnabled: true },
  { key: 'permit_correction_alert', role: 'Developer / PM', title: 'Permit Plan-Check Correction Escalation', desc: 'Pushes an AI Risk Alert and logs a task-linked message whenever a city plan-check correction item is added.', defaultEnabled: true },
  { key: 'draw_waiver_cycle', role: 'Lender / CPA', title: 'Lender Draw & Unconditional Waiver Cycle', desc: 'Enforces Conditional Lien Waivers before funding and triggers Unconditional Waiver collection after disbursement.', defaultEnabled: true },
  { key: 'qbo_yardi_digest', role: 'Finance & Accounting', title: 'Weekly QuickBooks / Yardi Accounting Export Ready', desc: 'Packages approved vendor invoices and ACR draw lines into accounting-ready CSV format with zero double-entry.', defaultEnabled: false },
  { key: 'workforce_continuity_60', role: 'Workforce & CDC', title: '60%-Complete Workforce Continuity Trigger', desc: 'Automatically opens next-site readiness review when an active workforce-enabled build passes 60% completion.', defaultEnabled: true },
  { key: 'n8n_webhook_bridge', role: 'Enterprise / Ops', title: 'Open-Source n8n / Webhook Event Bridge', desc: 'Streams real-time DealCycle events (Invoice Submitted, Document Signed, Draw Approved) to n8n, Make, Zapier, Slack, or your own server.', defaultEnabled: false },
];

// ── Live Outbound Webhook Dispatcher ───────────────────────────
async function sendSingleWebhook(organizationId, templateKey, targetUrl, eventType, payload) {
  const envelope = {
    source: 'dealcycle.co',
    event: eventType,
    organizationId,
    timestamp: new Date().toISOString(),
    data: payload,
  };
  const bodyStr = JSON.stringify(envelope);
  const sig = crypto
    .createHmac('sha256', process.env.JWT_SECRET || 'dealcycle-webhook-secret')
    .update(bodyStr)
    .digest('hex');

  let httpStatus = null;
  let success = false;
  let responseExcerpt = '';

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 6000);
    const resp = await fetch(targetUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-DealCycle-Event': eventType,
        'X-DealCycle-Signature': `sha256=${sig}`,
      },
      body: bodyStr,
      signal: controller.signal,
    });
    clearTimeout(timer);
    httpStatus = resp.status;
    success = resp.ok;
    const txt = await resp.text().catch(() => '');
    responseExcerpt = txt.slice(0, 300) || `HTTP ${resp.status}`;
  } catch (err) {
    responseExcerpt = err?.name === 'AbortError' ? 'Timeout after 6s' : (err?.message || 'Network error').slice(0, 300);
  }

  const logId = `whk_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const { rows } = await query(
    `INSERT INTO automation_webhook_logs (
       id, organization_id, template_key, event_type, target_url,
       payload_json, http_status, success, response_excerpt
     ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *`,
    [logId, organizationId, templateKey, eventType, targetUrl, envelope, httpStatus, success, responseExcerpt]
  );
  return rows[0];
}

async function dispatchAutomationWebhooks(organizationId, eventType, payload) {
  try {
    const { rows } = await query(
      `SELECT template_key, webhook_url FROM organization_automations
       WHERE organization_id = $1 AND enabled = TRUE
         AND webhook_url IS NOT NULL AND webhook_url ~ '^https?://'`,
      [organizationId]
    );
    if (!rows.length) return [];
    const results = [];
    for (const r of rows) {
      results.push(await sendSingleWebhook(organizationId, r.template_key, r.webhook_url, eventType, payload));
    }
    return results;
  } catch {
    return [];
  }
}

// ── Automation Templates & Webhooks ────────────────────────────
router.get('/templates', async (req, res, next) => {
  try {
    const { rows } = await query(
      'SELECT template_key, enabled, webhook_url FROM organization_automations WHERE organization_id = $1',
      [req.organizationId]
    );
    const map = {};
    for (const r of rows) map[r.template_key] = r;

    const templates = DEFAULT_TEMPLATES.map((t) => ({
      ...t,
      enabled: map[t.key] ? Boolean(map[t.key].enabled) : t.defaultEnabled,
      webhookUrl: map[t.key]?.webhook_url || '',
    }));
    res.json({ templates });
  } catch (err) {
    next(err);
  }
});

router.put('/templates/:key', async (req, res, next) => {
  try {
    const key = String(req.params.key || '').trim();
    const enabled = Boolean(req.body?.enabled);
    const webhookUrl = req.body?.webhookUrl !== undefined ? String(req.body.webhookUrl).trim() : null;
    const id = `aut_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;

    const { rows } = await query(`
      INSERT INTO organization_automations (id, organization_id, template_key, enabled, webhook_url, updated_at)
      VALUES ($1, $2, $3, $4, $5, NOW())
      ON CONFLICT (organization_id, template_key)
      DO UPDATE SET enabled = EXCLUDED.enabled, webhook_url = COALESCE(EXCLUDED.webhook_url, organization_automations.webhook_url), updated_at = NOW()
      RETURNING *
    `, [id, req.organizationId, key, enabled, webhookUrl]);

    res.json({ automation: rows[0] });
  } catch (err) {
    next(err);
  }
});

router.get('/webhooks/logs', async (req, res, next) => {
  try {
    const { rows } = await query(
      `SELECT id, template_key, event_type, target_url, http_status, success, response_excerpt, dispatched_at
       FROM automation_webhook_logs
       WHERE organization_id = $1
       ORDER BY dispatched_at DESC
       LIMIT 30`,
      [req.organizationId]
    );
    res.json({ logs: rows });
  } catch (err) {
    next(err);
  }
});

router.post('/webhooks/test', async (req, res, next) => {
  try {
    const targetUrl = String(req.body?.webhookUrl || '').trim();
    if (!/^https?:\/\//i.test(targetUrl)) {
      return res.status(400).json({ error: 'Please enter a valid http:// or https:// webhook URL first.' });
    }
    const log = await sendSingleWebhook(
      req.organizationId,
      'n8n_webhook_bridge',
      targetUrl,
      'dealcycle.webhook.test',
      {
        message: 'Live test event dispatched from DealCycle Automations & Invoices.',
        triggeredBy: req.user?.email || 'workspace-user',
      }
    );
    res.json({ log });
  } catch (err) {
    next(err);
  }
});

// ── Vendor Invoice Circulation ─────────────────────────────────
router.get('/invoices', async (req, res, next) => {
  try {
    const params = [req.organizationId];
    let sql = 'SELECT * FROM project_invoices WHERE organization_id = $1';
    if (req.query.projectId) {
      sql += ' AND project_id = $2';
      params.push(req.query.projectId);
    }
    sql += ' ORDER BY submitted_at DESC';
    const { rows } = await query(sql, params);
    res.json({ invoices: rows });
  } catch (err) {
    next(err);
  }
});

router.post('/invoices', async (req, res, next) => {
  try {
    const { projectId, vendorName, vendorRole, invoiceNumber, costCode, amount, waiverAttached, notes } = req.body || {};
    if (!projectId || !vendorName || !invoiceNumber || !amount) {
      return res.status(400).json({ error: 'Project, vendor name, invoice number, and positive amount are required.' });
    }
    const id = `inv_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const { rows } = await query(`
      INSERT INTO project_invoices (
        id, organization_id, project_id, vendor_name, vendor_role,
        invoice_number, cost_code, amount, waiver_attached, status, notes
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,'SUBMITTED',$10)
      RETURNING *
    `, [
      id,
      req.organizationId,
      projectId,
      String(vendorName).trim(),
      String(vendorRole || 'Subcontractor').trim(),
      String(invoiceNumber).trim(),
      String(costCode || '02-100').trim(),
      Number(amount),
      Boolean(waiverAttached),
      notes ? String(notes).trim() : null,
    ]);
    // Fire outbound webhooks asynchronously (non-blocking)
    dispatchAutomationWebhooks(req.organizationId, 'invoice.submitted', rows[0]);
    res.status(201).json({ invoice: rows[0] });
  } catch (err) {
    if (err.code === '23505') {
      return res.status(409).json({
        error: 'Duplicate Invoice Blocked: This vendor + invoice number was already submitted on this project.',
      });
    }
    next(err);
  }
});

router.patch('/invoices/:id/status', async (req, res, next) => {
  try {
    const status = String(req.body?.status || '').toUpperCase();
    if (!['SUBMITTED', 'APPROVED', 'IN_DRAW', 'PAID', 'REJECTED'].includes(status)) {
      return res.status(400).json({ error: 'Invalid invoice status.' });
    }
    const { rows } = await query(`
      UPDATE project_invoices
      SET status = $1, approved_at = CASE WHEN $1 = 'APPROVED' THEN NOW() ELSE approved_at END
      WHERE id = $2 AND organization_id = $3
      RETURNING *
    `, [status, req.params.id, req.organizationId]);
    if (rows.length === 0) return res.status(404).json({ error: 'Invoice not found' });
    dispatchAutomationWebhooks(req.organizationId, 'invoice.status_changed', rows[0]);
    res.json({ invoice: rows[0] });
  } catch (err) {
    next(err);
  }
});

// ── Native In-Platform E-Signatures (SHA-256 Audit Trail) ──────
router.get('/signatures', async (req, res, next) => {
  try {
    const params = [req.organizationId];
    let sql = 'SELECT * FROM document_signatures WHERE organization_id = $1';
    if (req.query.projectId) {
      sql += ' AND project_id = $2';
      params.push(req.query.projectId);
    }
    sql += ' ORDER BY created_at DESC';
    const { rows } = await query(sql, params);
    res.json({ signatures: rows });
  } catch (err) {
    next(err);
  }
});

router.post('/signatures', async (req, res, next) => {
  try {
    const { projectId, documentTitle, documentType, documentBody, signerName, signerEmail, signerRole } = req.body || {};
    if (!documentTitle || !documentBody || !signerName || !signerEmail) {
      return res.status(400).json({ error: 'Document title, body, signer name, and signer email are required.' });
    }
    const id = `sig_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const { rows } = await query(`
      INSERT INTO document_signatures (
        id, organization_id, project_id, document_title, document_type,
        document_body, signer_name, signer_email, signer_role, status
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,'PENDING')
      RETURNING *
    `, [
      id,
      req.organizationId,
      projectId || null,
      String(documentTitle).trim(),
      String(documentType || 'Conditional Lien Waiver').trim(),
      String(documentBody).trim(),
      String(signerName).trim(),
      String(signerEmail).trim().toLowerCase(),
      String(signerRole || 'Subcontractor').trim(),
    ]);
    dispatchAutomationWebhooks(req.organizationId, 'document.signature_requested', rows[0]);
    res.status(201).json({ signature: rows[0] });
  } catch (err) {
    next(err);
  }
});

router.post('/signatures/:id/sign', async (req, res, next) => {
  try {
    const { signatureMode, signatureData } = req.body || {};
    if (!signatureData || !String(signatureData).trim()) {
      return res.status(400).json({ error: 'A typed or drawn signature is required to execute this document.' });
    }

    const existing = await query(
      'SELECT * FROM document_signatures WHERE id = $1 AND organization_id = $2',
      [req.params.id, req.organizationId]
    );
    if (existing.rows.length === 0) return res.status(404).json({ error: 'Signature envelope not found.' });
    const doc = existing.rows[0];
    if (doc.status === 'SIGNED') return res.status(409).json({ error: 'Document is already executed and sealed.' });

    const signedAt = new Date().toISOString();
    const signerIp = String(req.headers['cf-connecting-ip'] || req.headers['x-forwarded-for'] || req.socket?.remoteAddress || 'unknown').split(',')[0].trim();
    const mode = signatureMode === 'DRAWN' ? 'DRAWN' : 'TYPED';

    // Cryptographic SHA-256 seal binding document content + signer identity + timestamp
    const documentHash = crypto
      .createHash('sha256')
      .update(`${doc.id}|${doc.document_title}|${doc.document_body}|${doc.signer_name}|${doc.signer_email}|${signedAt}|${mode}`)
      .digest('hex');

    const { rows } = await query(`
      UPDATE document_signatures
      SET signature_mode = $1,
          signature_data = $2,
          status = 'SIGNED',
          document_hash = $3,
          signer_ip = $4,
          signed_at = $5
      WHERE id = $6 AND organization_id = $7
      RETURNING *
    `, [mode, String(signatureData), documentHash, signerIp, signedAt, doc.id, req.organizationId]);

    dispatchAutomationWebhooks(req.organizationId, 'document.signed', {
      id: rows[0].id,
      documentTitle: rows[0].document_title,
      documentType: rows[0].document_type,
      signerName: rows[0].signer_name,
      signerEmail: rows[0].signer_email,
      documentHash: rows[0].document_hash,
      signedAt: rows[0].signed_at,
    });
    res.json({ signature: rows[0] });
  } catch (err) {
    next(err);
  }
});

// ── Custom Organization Agreement & Onboarding Templates ───────
router.get('/custom-templates', async (req, res, next) => {
  try {
    const { rows } = await query(
      `SELECT id, organization_id, name, role, category, description, filename, content, created_by, created_at
       FROM organization_templates
       WHERE organization_id = $1
       ORDER BY created_at DESC`,
      [req.organizationId]
    );
    res.json({ templates: rows });
  } catch (err) {
    next(err);
  }
});

router.post('/custom-templates', async (req, res, next) => {
  try {
    const { name, role, category, description, filename, content } = req.body || {};
    if (!name || !String(name).trim() || !content || !String(content).trim()) {
      return res.status(400).json({ error: 'Template name and document content are required.' });
    }
    const id = `tpl_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const safeName = String(name).trim();
    const safeFile = String(filename || `${safeName.toLowerCase().replace(/[^a-z0-9]+/g, '_')}.txt`).trim();
    const { rows } = await query(
      `INSERT INTO organization_templates (
         id, organization_id, name, role, category, description, filename, content, created_by
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
       RETURNING *`,
      [
        id,
        req.organizationId,
        safeName,
        String(role || 'All Partners').trim(),
        String(category || 'LEGAL_AGREEMENT').trim().toUpperCase(),
        description ? String(description).trim() : null,
        safeFile,
        String(content).trim(),
        req.user?.email || 'workspace-user',
      ]
    );
    res.status(201).json({ template: rows[0] });
  } catch (err) {
    next(err);
  }
});

router.delete('/custom-templates/:id', async (req, res, next) => {
  try {
    const { rowCount } = await query(
      'DELETE FROM organization_templates WHERE id = $1 AND organization_id = $2',
      [req.params.id, req.organizationId]
    );
    if (rowCount === 0) return res.status(404).json({ error: 'Template not found.' });
    res.json({ deleted: true, id: req.params.id });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
