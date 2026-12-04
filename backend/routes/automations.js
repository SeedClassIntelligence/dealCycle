// ══════════════════════════════════════════════════════════════
// routes/automations.js
// Role-Based 1-Click Automation Templates + Vendor Invoice Circulation
// ══════════════════════════════════════════════════════════════
const express = require('express');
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
  { key: 'n8n_webhook_bridge', role: 'Enterprise / Ops', title: 'Open-Source n8n / Webhook Event Bridge', desc: 'Streams real-time DealCycle events (Draw Approved, Invoice Submitted, Permit Cleared) to n8n, Slack, Teams, or Gmail.', defaultEnabled: false },
];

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
    res.json({ invoice: rows[0] });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
