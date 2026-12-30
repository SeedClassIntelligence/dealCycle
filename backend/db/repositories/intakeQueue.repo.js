// ══════════════════════════════════════════════════════════════
// db/repositories/intakeQueue.repo.js
// DEVOS-DI-7: Smart Intake Queue & Revision-Controlled Vault
// ══════════════════════════════════════════════════════════════

const fs = require('fs');
const path = require('path');
const { v4: uuidv4 } = require('uuid');
const { query, transaction } = require('../pool');
const { recordAuditEvent } = require('./audit.repo');
const { validateFile, writeFileToStorage, STORAGE_ROOT } = require('./documentVault.repo');
const { classifyDocument } = require('../../services/documentClassifier');

function writeIntakeStagingFile(organizationId, itemId, safeFilename, buffer) {
  const relKey = path.join(organizationId, 'intake_staging', `${itemId}_${safeFilename}`);
  const fullPath = path.join(STORAGE_ROOT, relKey);
  fs.mkdirSync(path.dirname(fullPath), { recursive: true });
  fs.writeFileSync(fullPath, buffer);
  return relKey.replace(/\\/g, '/');
}

async function dropIntakeFile(opportunityId, organizationId, data, actor, correlationId) {
  const validated = validateFile(data);

  return transaction(async (client) => {
    const oppRes = await client.query(
      `SELECT id, promoted_project_id FROM opportunities WHERE id = $1 AND organization_id = $2`,
      [opportunityId, organizationId]
    );
    if (!oppRes.rows[0]) return null;

    // Fetch existing assets & open obligations on this opportunity for smart matching
    const assetsRes = await client.query(`
      SELECT a.id, a.title, a.category, a.discipline, a.sheet_number, a.current_revision_label,
             (SELECT COUNT(*)::int FROM document_versions v WHERE v.document_asset_id = a.id) AS version_count
      FROM document_assets a
      WHERE a.opportunity_id = $1 AND a.organization_id = $2
    `, [opportunityId, organizationId]);

    const oblRes = await client.query(`
      SELECT id, party_type, party_name, deliverable, status
      FROM deal_obligations
      WHERE opportunity_id = $1 AND organization_id = $2
        AND status IN ('REQUESTED', 'OVERDUE')
    `, [opportunityId, organizationId]);

    const cls = classifyDocument(data.filename, assetsRes.rows, oblRes.rows);

    const itemId = `intk-${uuidv4()}`;
    const storageKey = writeIntakeStagingFile(organizationId, itemId, validated.safeFilename, validated.buffer);

    const { rows } = await client.query(`
      INSERT INTO intake_queue_items (
        id, organization_id, opportunity_id, source_channel, sender_email,
        filename, mime_type, size_bytes, storage_key, checksum_sha256,
        suggested_category, suggested_discipline, suggested_sheet_number,
        suggested_revision_label, suggested_title, suggested_target_asset_id,
        suggested_obligation_id, classification_confidence, classification_reason,
        status, uploaded_by
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, 'PENDING_REVIEW', $20)
      RETURNING *
    `, [
      itemId,
      organizationId,
      opportunityId,
      data.sourceChannel || 'DROPZONE',
      data.senderEmail || null,
      validated.safeFilename,
      data.mimeType,
      validated.sizeBytes,
      storageKey,
      validated.checksum,
      cls.suggestedCategory,
      cls.suggestedDiscipline,
      cls.suggestedSheetNumber,
      cls.suggestedRevisionLabel,
      cls.suggestedTitle,
      cls.suggestedTargetAssetId,
      cls.suggestedObligationId,
      cls.confidence,
      cls.reason,
      actor.userId,
    ]);

    await recordAuditEvent({
      organizationId,
      actorUserId: actor.userId,
      actorMembershipId: actor.membershipId,
      actorRole: actor.roleId,
      eventType: 'INTAKE_FILE_QUEUED',
      entityType: 'intake_queue_item',
      entityId: itemId,
      newState: {
        opportunityId,
        filename: validated.safeFilename,
        suggestedCategory: cls.suggestedCategory,
        suggestedSheetNumber: cls.suggestedSheetNumber,
        suggestedTargetAssetId: cls.suggestedTargetAssetId,
        suggestedObligationId: cls.suggestedObligationId,
      },
      correlationId,
    }, client);

    return rows[0];
  });
}

async function listOpportunityIntake(opportunityId, organizationId) {
  const oppRes = await query(
    `SELECT id FROM opportunities WHERE id = $1 AND organization_id = $2`,
    [opportunityId, organizationId]
  );
  if (!oppRes.rows[0]) return null;

  const { rows } = await query(`
    SELECT q.*,
           a.title AS target_asset_title,
           a.current_revision_label AS target_asset_current_rev,
           o.deliverable AS suggested_obligation_deliverable
    FROM intake_queue_items q
    LEFT JOIN document_assets a ON a.id = q.suggested_target_asset_id
    LEFT JOIN deal_obligations o ON o.id = q.suggested_obligation_id
    WHERE q.opportunity_id = $1 AND q.organization_id = $2
    ORDER BY
      CASE WHEN q.status = 'PENDING_REVIEW' THEN 0 ELSE 1 END,
      q.created_at DESC
  `, [opportunityId, organizationId]);
  return rows;
}

async function confirmIntakeItem(itemId, organizationId, overrides = {}, actor, correlationId) {
  return transaction(async (client) => {
    const itemRes = await client.query(
      `SELECT * FROM intake_queue_items WHERE id = $1 AND organization_id = $2 FOR UPDATE`,
      [itemId, organizationId]
    );
    const item = itemRes.rows[0];
    if (!item) return null;

    if (item.status !== 'PENDING_REVIEW') {
      const err = new Error(`Intake item is already ${item.status}`);
      err.status = 409;
      throw err;
    }

    const oppRes = await client.query(
      `SELECT id, promoted_project_id FROM opportunities WHERE id = $1 AND organization_id = $2`,
      [item.opportunity_id, organizationId]
    );
    const opp = oppRes.rows[0];

    const category = overrides.category || item.suggested_category || 'GENERAL';
    const discipline = overrides.discipline || item.suggested_discipline || 'GENERAL';
    const sheetNumber = overrides.sheetNumber !== undefined ? overrides.sheetNumber : item.suggested_sheet_number;
    const title = overrides.title || item.suggested_title || item.filename;
    const revisionLabel = overrides.revisionLabel || item.suggested_revision_label || 'Rev 1';
    const revisionNotes = overrides.revisionNotes || null;
    const targetAssetId = overrides.targetAssetId !== undefined ? overrides.targetAssetId : item.suggested_target_asset_id;
    const obligationId = overrides.obligationId !== undefined ? overrides.obligationId : item.suggested_obligation_id;
    const markObligationReceived = Boolean(overrides.markObligationReceived);

    // Read staged file bytes
    const stagedFullPath = path.join(STORAGE_ROOT, item.storage_key);
    const fileBuffer = fs.existsSync(stagedFullPath)
      ? fs.readFileSync(stagedFullPath)
      : Buffer.from(item.filename);

    let asset;
    let version;

    if (targetAssetId) {
      // Append as new revision to existing asset, superseding prior versions non-destructively
      const targetRes = await client.query(
        `SELECT * FROM document_assets WHERE id = $1 AND organization_id = $2 FOR UPDATE`,
        [targetAssetId, organizationId]
      );
      if (!targetRes.rows[0]) {
        const err = new Error('Target document asset not found');
        err.status = 404;
        throw err;
      }

      const maxRes = await client.query(
        `SELECT COALESCE(MAX(version_number), 0) AS max_ver FROM document_versions WHERE document_asset_id = $1`,
        [targetAssetId]
      );
      const nextVer = Number(maxRes.rows[0].max_ver) + 1;
      const versionId = `dver-${uuidv4()}`;
      const vaultStorageKey = await writeFileToStorage(organizationId, targetAssetId, nextVer, item.filename, fileBuffer, item.mime_type);

      await client.query(
        `UPDATE document_versions SET is_superseded = TRUE WHERE document_asset_id = $1`,
        [targetAssetId]
      );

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
        targetAssetId,
        nextVer,
        item.filename,
        item.mime_type,
        item.size_bytes,
        vaultStorageKey,
        item.checksum_sha256,
        actor.userId,
        revisionLabel,
        revisionNotes,
      ]);
      version = verRes.rows[0];

      const updAssetRes = await client.query(`
        UPDATE document_assets
        SET current_revision_label = $1,
            linked_obligation_id = COALESCE($2, linked_obligation_id),
            updated_at = NOW()
        WHERE id = $3
        RETURNING *
      `, [revisionLabel, obligationId || null, targetAssetId]);
      asset = updAssetRes.rows[0];
    } else {
      // Create new document asset + v1
      const assetId = `dast-${uuidv4()}`;
      const versionId = `dver-${uuidv4()}`;
      const vaultStorageKey = await writeFileToStorage(organizationId, assetId, 1, item.filename, fileBuffer, item.mime_type);

      const assetRes = await client.query(`
        INSERT INTO document_assets (
          id, organization_id, opportunity_id, project_id, category, title,
          access_classification, discipline, sheet_number, current_revision_label,
          linked_obligation_id, created_by
        )
        VALUES ($1, $2, $3, $4, $5, $6, 'INTERNAL', $7, $8, $9, $10, $11)
        RETURNING *
      `, [
        assetId,
        organizationId,
        item.opportunity_id,
        opp?.promoted_project_id || null,
        category,
        title,
        discipline,
        sheetNumber || null,
        revisionLabel,
        obligationId || null,
        actor.userId,
      ]);
      asset = assetRes.rows[0];

      const verRes = await client.query(`
        INSERT INTO document_versions (
          id, organization_id, document_asset_id, version_number, filename, mime_type,
          size_bytes, storage_key, checksum_sha256, uploaded_by, revision_label, revision_notes, is_superseded
        )
        VALUES ($1, $2, $3, 1, $4, $5, $6, $7, $8, $9, $10, $11, FALSE)
        RETURNING *
      `, [
        versionId,
        organizationId,
        assetId,
        item.filename,
        item.mime_type,
        item.size_bytes,
        vaultStorageKey,
        item.checksum_sha256,
        actor.userId,
        revisionLabel,
        revisionNotes,
      ]);
      version = verRes.rows[0];
    }

    // Optionally mark matched open obligation as RECEIVED
    let updatedObligation = null;
    if (obligationId && markObligationReceived) {
      const oblUpd = await client.query(`
        UPDATE deal_obligations
        SET status = 'RECEIVED',
            received_at = NOW(),
            updated_at = NOW()
        WHERE id = $1 AND organization_id = $2 AND status IN ('REQUESTED', 'OVERDUE')
        RETURNING *
      `, [obligationId, organizationId]);
      updatedObligation = oblUpd.rows[0] || null;
    }

    const updItemRes = await client.query(`
      UPDATE intake_queue_items
      SET status = 'CONFIRMED',
          confirmed_asset_id = $1,
          confirmed_version_id = $2,
          reviewed_by = $3,
          reviewed_at = NOW()
      WHERE id = $4
      RETURNING *
    `, [asset.id, version.id, actor.userId, itemId]);

    await recordAuditEvent({
      organizationId,
      actorUserId: actor.userId,
      actorMembershipId: actor.membershipId,
      actorRole: actor.roleId,
      eventType: targetAssetId ? 'INTAKE_CONFIRMED_NEW_REVISION' : 'INTAKE_CONFIRMED_NEW_ASSET',
      entityType: 'intake_queue_item',
      entityId: itemId,
      newState: {
        assetId: asset.id,
        versionId: version.id,
        revisionLabel,
        sheetNumber: asset.sheet_number,
        obligationId: obligationId || null,
        obligationMarkedReceived: Boolean(updatedObligation),
      },
      correlationId,
    }, client);

    return { item: updItemRes.rows[0], asset, version, updatedObligation };
  });
}

async function rejectIntakeItem(itemId, organizationId, reason, actor, correlationId) {
  return transaction(async (client) => {
    const itemRes = await client.query(
      `SELECT * FROM intake_queue_items WHERE id = $1 AND organization_id = $2 FOR UPDATE`,
      [itemId, organizationId]
    );
    const item = itemRes.rows[0];
    if (!item) return null;

    if (item.status !== 'PENDING_REVIEW') {
      const err = new Error(`Intake item is already ${item.status}`);
      err.status = 409;
      throw err;
    }

    const { rows } = await client.query(`
      UPDATE intake_queue_items
      SET status = 'REJECTED',
          rejection_reason = $1,
          reviewed_by = $2,
          reviewed_at = NOW()
      WHERE id = $3
      RETURNING *
    `, [reason || 'Rejected by reviewer', actor.userId, itemId]);

    await recordAuditEvent({
      organizationId,
      actorUserId: actor.userId,
      actorMembershipId: actor.membershipId,
      actorRole: actor.roleId,
      eventType: 'INTAKE_ITEM_REJECTED',
      entityType: 'intake_queue_item',
      entityId: itemId,
      newState: { status: 'REJECTED', reason: reason || 'Rejected by reviewer' },
      correlationId,
    }, client);

    return rows[0];
  });
}

module.exports = {
  dropIntakeFile,
  listOpportunityIntake,
  confirmIntakeItem,
  rejectIntakeItem,
};
