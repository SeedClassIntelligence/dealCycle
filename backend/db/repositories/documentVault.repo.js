// ══════════════════════════════════════════════════════════════
// db/repositories/documentVault.repo.js
// Versioned Blueprint / Schematic / Deal Document Ingestion Vault
// Auto-aligns every uploaded file to organization_id + opportunity_id
// ══════════════════════════════════════════════════════════════

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { v4: uuidv4 } = require('uuid');
const { query, transaction } = require('../pool');
const { recordAuditEvent } = require('./audit.repo');

const STORAGE_ROOT = path.join(__dirname, '..', '..', 'storage');
const MAX_UPLOAD_BYTES = 10 * 1024 * 1024; // 10 MB per file

const ALLOWED_EXTENSIONS = new Set([
  '.pdf', '.png', '.jpg', '.jpeg', '.webp', '.svg',
  '.dwg', '.dxf', '.rvt', '.cad',
  '.xlsx', '.xls', '.csv', '.docx', '.doc', '.txt', '.md', '.zip',
]);

const ALLOWED_MIME_PREFIXES = [
  'application/pdf',
  'image/',
  'text/',
  'application/vnd.openxmlformats-officedocument',
  'application/vnd.ms-excel',
  'application/msword',
  'application/zip',
  'application/acad',
  'application/x-autocad',
  'application/octet-stream',
];

const BLOCKED_MIME_TYPES = new Set([
  'application/x-msdownload',
  'application/x-executable',
  'application/x-sh',
  'application/x-bat',
  'application/javascript',
  'text/javascript',
]);

function validateFile({ filename, mimeType, contentBase64 }) {
  if (!filename || !mimeType || !contentBase64) {
    const err = new Error('filename, mimeType, and contentBase64 are required');
    err.status = 400;
    throw err;
  }

  const ext = path.extname(String(filename)).toLowerCase();
  const mime = String(mimeType).toLowerCase();

  if (BLOCKED_MIME_TYPES.has(mime) || !ALLOWED_EXTENSIONS.has(ext)) {
    const err = new Error(`Disallowed file type: "${filename}" (${mimeType})`);
    err.status = 400;
    throw err;
  }

  const mimeOk = ALLOWED_MIME_PREFIXES.some(p => mime.startsWith(p));
  if (!mimeOk) {
    const err = new Error(`Unsupported MIME type: ${mimeType}`);
    err.status = 400;
    throw err;
  }

  const buffer = Buffer.from(String(contentBase64), 'base64');
  if (buffer.length === 0 || buffer.length > MAX_UPLOAD_BYTES) {
    const err = new Error(`File size must be between 1 byte and ${MAX_UPLOAD_BYTES} bytes`);
    err.status = 400;
    throw err;
  }

  const safeFilename = path.basename(String(filename)).replace(/[^a-zA-Z0-9._-]/g, '_');
  const checksum = crypto.createHash('sha256').update(buffer).digest('hex');

  return { buffer, safeFilename, checksum, sizeBytes: buffer.length };
}

function writeFileToStorage(organizationId, assetId, versionNumber, safeFilename, buffer) {
  const relKey = path.join(organizationId, assetId, `v${versionNumber}_${safeFilename}`);
  const fullPath = path.join(STORAGE_ROOT, relKey);
  fs.mkdirSync(path.dirname(fullPath), { recursive: true });
  fs.writeFileSync(fullPath, buffer);
  return relKey.replace(/\\/g, '/');
}

async function uploadOpportunityDocument(opportunityId, organizationId, data, actor, correlationId) {
  const validated = validateFile(data);

  return transaction(async (client) => {
    const oppRes = await client.query(
      `SELECT id, promoted_project_id FROM opportunities WHERE id = $1 AND organization_id = $2`,
      [opportunityId, organizationId]
    );
    const opp = oppRes.rows[0];
    if (!opp) return null;

    const assetId = `dast-${uuidv4()}`;
    const versionId = `dver-${uuidv4()}`;
    const storageKey = writeFileToStorage(organizationId, assetId, 1, validated.safeFilename, validated.buffer);

    const assetRes = await client.query(`
      INSERT INTO document_assets (
        id, organization_id, opportunity_id, project_id, category, title, access_classification, created_by
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
      RETURNING *
    `, [
      assetId,
      organizationId,
      opportunityId,
      opp.promoted_project_id || null,
      data.category || 'GENERAL',
      data.title || validated.safeFilename,
      data.accessClassification || 'INTERNAL',
      actor.userId,
    ]);

    const verRes = await client.query(`
      INSERT INTO document_versions (
        id, organization_id, document_asset_id, version_number, filename, mime_type,
        size_bytes, storage_key, checksum_sha256, uploaded_by
      )
      VALUES ($1, $2, $3, 1, $4, $5, $6, $7, $8, $9)
      RETURNING *
    `, [
      versionId,
      organizationId,
      assetId,
      validated.safeFilename,
      data.mimeType,
      validated.sizeBytes,
      storageKey,
      validated.checksum,
      actor.userId,
    ]);

    await recordAuditEvent({
      organizationId,
      actorUserId: actor.userId,
      actorMembershipId: actor.membershipId,
      actorRole: actor.roleId,
      eventType: 'DOCUMENT_UPLOADED',
      entityType: 'document_asset',
      entityId: assetId,
      newState: { opportunityId, category: assetRes.rows[0].category, versionId, versionNumber: 1, checksum: validated.checksum },
      correlationId,
    }, client);

    return { asset: assetRes.rows[0], version: verRes.rows[0] };
  });
}

async function addDocumentVersion(assetId, organizationId, data, actor, correlationId) {
  const validated = validateFile(data);

  return transaction(async (client) => {
    const assetRes = await client.query(
      `SELECT * FROM document_assets WHERE id = $1 AND organization_id = $2 FOR UPDATE`,
      [assetId, organizationId]
    );
    const asset = assetRes.rows[0];
    if (!asset) return null;

    const maxRes = await client.query(
      `SELECT COALESCE(MAX(version_number), 0) AS max_ver FROM document_versions WHERE document_asset_id = $1`,
      [assetId]
    );
    const nextVer = Number(maxRes.rows[0].max_ver) + 1;
    const versionId = `dver-${uuidv4()}`;
    const storageKey = writeFileToStorage(organizationId, assetId, nextVer, validated.safeFilename, validated.buffer);

    await client.query(
      `UPDATE document_versions SET is_superseded = TRUE WHERE document_asset_id = $1`,
      [assetId]
    );

    const revLabel = data.revisionLabel || `Rev ${nextVer}`;
    const verRes = await client.query(`
      INSERT INTO document_versions (
        id, organization_id, document_asset_id, version_number, filename, mime_type,
        size_bytes, storage_key, checksum_sha256, uploaded_by, revision_label, revision_notes, is_superseded
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, FALSE)
      RETURNING *
    `, [
      versionId,
      organizationId,
      assetId,
      nextVer,
      validated.safeFilename,
      data.mimeType,
      validated.sizeBytes,
      storageKey,
      validated.checksum,
      actor.userId,
      revLabel,
      data.revisionNotes || null,
    ]);

    await client.query(
      `UPDATE document_assets SET current_revision_label = $1, updated_at = NOW() WHERE id = $2`,
      [revLabel, assetId]
    );

    await recordAuditEvent({
      organizationId,
      actorUserId: actor.userId,
      actorMembershipId: actor.membershipId,
      actorRole: actor.roleId,
      eventType: 'DOCUMENT_VERSION_ADDED',
      entityType: 'document_asset',
      entityId: assetId,
      newState: { versionId, versionNumber: nextVer, checksum: validated.checksum },
      correlationId,
    }, client);

    return { asset, version: verRes.rows[0] };
  });
}

async function getDocumentAsset(assetId, organizationId) {
  const { rows } = await query(
    `SELECT * FROM document_assets WHERE id = $1 AND organization_id = $2`,
    [assetId, organizationId]
  );
  if (!rows[0]) return null;

  const vers = await query(
    `SELECT * FROM document_versions WHERE document_asset_id = $1 ORDER BY version_number DESC`,
    [assetId]
  );
  return { asset: rows[0], versions: vers.rows };
}

async function listOpportunityDocuments(opportunityId, organizationId) {
  const oppRes = await query(
    `SELECT id FROM opportunities WHERE id = $1 AND organization_id = $2`,
    [opportunityId, organizationId]
  );
  if (!oppRes.rows[0]) return null;

  const { rows } = await query(`
    SELECT a.*,
           (SELECT COUNT(*)::int FROM document_versions v WHERE v.document_asset_id = a.id) AS version_count
    FROM document_assets a
    WHERE a.opportunity_id = $1 AND a.organization_id = $2
    ORDER BY a.created_at DESC
  `, [opportunityId, organizationId]);
  return rows;
}

module.exports = {
  uploadOpportunityDocument,
  addDocumentVersion,
  getDocumentAsset,
  listOpportunityDocuments,
  validateFile,
  writeFileToStorage,
  STORAGE_ROOT,
};
