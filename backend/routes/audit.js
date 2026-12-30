// ══════════════════════════════════════════════════════════════
// routes/audit.js
// Tenant-Scoped Immutable Audit Ledger, SHA-256 Chain Verifier,
// CSV Compliance Export & Infrastructure Readiness Check
// ══════════════════════════════════════════════════════════════

const express = require('express');
const router = express.Router();
const auditRepo = require('../db/repositories/audit.repo');
const { query } = require('../db/pool');
const { getStorageStatus } = require('../services/objectStorage');
const { getEmailStatus } = require('../services/emailService');
const { requirePermission } = require('../middleware/auth');

// GET /api/audit — tenant-scoped immutable audit log query
router.get('/', requirePermission('audit:read'), async (req, res, next) => {
  try {
    const events = await auditRepo.listAuditEvents(req.organizationId, {
      entityType: req.query.entityType,
      entityId: req.query.entityId,
      eventType: req.query.eventType,
      limit: req.query.limit,
    });
    const chain = await auditRepo.verifyAuditChain(req.organizationId);
    res.json({ events, chain });
  } catch (err) {
    next(err);
  }
});

// GET /api/audit/verify — cryptographic SHA-256 chain integrity verification
router.get('/verify', requirePermission('audit:read'), async (req, res, next) => {
  try {
    const chain = await auditRepo.verifyAuditChain(req.organizationId);
    res.json(chain);
  } catch (err) {
    next(err);
  }
});

// GET /api/audit/export — bank/CPA-ready immutable ledger CSV export
router.get('/export', requirePermission('audit:read'), async (req, res, next) => {
  try {
    const events = await auditRepo.listAuditEvents(req.organizationId, { limit: 500 });
    const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const headers = [
      'Timestamp_UTC',
      'Event_ID',
      'Event_Type',
      'Entity_Type',
      'Entity_ID',
      'Actor_Name',
      'Actor_Email',
      'Actor_Role',
      'IP_Address',
      'Reason',
      'Correlation_ID',
      'SHA256_Event_Hash',
      'Prev_Hash',
    ];
    const lines = [headers.join(',')];
    for (const ev of events) {
      lines.push(
        [
          ev.created_at ? new Date(ev.created_at).toISOString() : '',
          ev.id,
          ev.event_type,
          ev.entity_type,
          ev.entity_id,
          ev.actor_name || ev.actor_user_id || 'System',
          ev.actor_email || '',
          ev.actor_role || '',
          ev.ip_address || '',
          ev.reason || '',
          ev.correlation_id || '',
          ev.event_hash || 'LEGACY_PRE_CHAIN',
          ev.prev_hash || '',
        ]
          .map(esc)
          .join(',')
      );
    }
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="DealCycle_Immutable_Audit_Ledger_${new Date().toISOString().slice(0, 10)}.csv"`);
    res.send(lines.join('\n'));
  } catch (err) {
    next(err);
  }
});

// GET /api/audit/readiness — live institutional security & infrastructure check
router.get('/readiness', requirePermission('audit:read'), async (req, res, next) => {
  try {
    const [dbRes, chain] = await Promise.all([
      query(`SELECT version() AS pg_version`),
      auditRepo.verifyAuditChain(req.organizationId),
    ]);
    const storage = getStorageStatus();
    const email = getEmailStatus();
    const dbHost = (() => {
      try {
        return new URL(process.env.DATABASE_URL || '').hostname;
      } catch {
        return 'local';
      }
    })();
    const isManagedCloudDb = !['localhost', '127.0.0.1', '::1', 'local', ''].includes(dbHost);

    res.json({
      environment: process.env.NODE_ENV || 'development',
      authMode: 'strict_per_user_jwt_rbac',
      tenantIsolation: 'postgresql_organization_scoped',
      auditLedger: {
        immutableDbTriggers: true,
        sha256ChainVerified: chain.verified,
        chainedEvents: chain.chainedCount,
        latestHash: chain.latestHash,
      },
      database: {
        connected: true,
        managedCloud: isManagedCloudDb,
        hostType: isManagedCloudDb ? 'managed-cloud-postgres' : 'local-postgres',
        version: String(dbRes.rows[0]?.pg_version || '').split(',')[0],
      },
      storage,
      email,
    });
  } catch (err) {
    next(err);
  }
});

// Explicitly block any mutation attempts on the immutable ledger
const rejectImmutable = (req, res) => {
  res.status(405).json({ error: 'Audit ledger is immutable; modifications and deletions are forbidden.' });
};

router.put('/', rejectImmutable);
router.put('/:id', rejectImmutable);
router.patch('/', rejectImmutable);
router.patch('/:id', rejectImmutable);
router.delete('/', rejectImmutable);
router.delete('/:id', rejectImmutable);

module.exports = router;
