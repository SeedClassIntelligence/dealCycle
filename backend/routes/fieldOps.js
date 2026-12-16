// ══════════════════════════════════════════════════════════════
// routes/fieldOps.js
// Construction Field Controls (RFIs, Submittals, Daily Logs,
// Punch Lists, Milestone Schedule) + Legacy CSV Bulk Importer.
// Mounted at /api/field-ops
// ══════════════════════════════════════════════════════════════
const express = require('express');
const crypto = require('crypto');
const router = express.Router();
const { query, transaction } = require('../db/pool');
const { requirePermission, authorizeProjectParent } = require('../middleware/auth');

const TYPE_PREFIX = {
  RFI: 'RFI',
  SUBMITTAL: 'SUB',
  DAILY_LOG: 'LOG',
  PUNCH_LIST: 'PL',
  MILESTONE: 'MS',
};

const VALID_TYPES = Object.keys(TYPE_PREFIX);

function cleanDate(val) {
  if (!val) return null;
  const s = String(val).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const parsed = new Date(s);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toISOString().slice(0, 10);
}

router.get('/project/:projectId', requirePermission('tasks:read'), authorizeProjectParent, async (req, res, next) => {
  try {
    const typeFilter = String(req.query.type || '').trim().toUpperCase();
    const params = [req.organizationId, req.params.projectId];
    let sql = `SELECT * FROM project_field_items WHERE organization_id = $1 AND project_id = $2`;
    if (VALID_TYPES.includes(typeFilter)) {
      params.push(typeFilter);
      sql += ` AND item_type = $3`;
    }
    sql += ` ORDER BY CASE WHEN due_date IS NULL THEN 1 ELSE 0 END, due_date ASC, created_at DESC LIMIT 300`;
    const { rows } = await query(sql, params);
    res.json({ items: rows });
  } catch (err) {
    next(err);
  }
});

router.post('/project/:projectId', requirePermission('tasks:create'), authorizeProjectParent, async (req, res, next) => {
  try {
    const body = req.body || {};
    const itemType = String(body.itemType || 'RFI').trim().toUpperCase();
    if (!VALID_TYPES.includes(itemType)) {
      return res.status(400).json({ error: `Invalid itemType. Expected one of: ${VALID_TYPES.join(', ')}` });
    }
    const title = String(body.title || '').trim().slice(0, 240);
    if (!title) return res.status(400).json({ error: 'Title is required.' });

    const countRes = await query(
      `SELECT COUNT(*)::int AS cnt FROM project_field_items WHERE project_id = $1 AND item_type = $2`,
      [req.params.projectId, itemType]
    );
    const nextNum = (countRes.rows[0]?.cnt || 0) + 1;
    const code = `${TYPE_PREFIX[itemType]}-${String(nextNum).padStart(3, '0')}`;
    const id = `fi_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;
    const pct = Math.max(0, Math.min(100, Math.round(Number(body.percentComplete || 0))));
    const crew = body.crewCount !== undefined && body.crewCount !== '' && body.crewCount !== null
      ? Math.max(0, Math.round(Number(body.crewCount)))
      : null;

    const { rows } = await query(
      `INSERT INTO project_field_items (
         id, organization_id, project_id, item_type, code, title, discipline,
         spec_section, ball_in_court, status, priority, start_date, due_date,
         percent_complete, weather, crew_count, description, response_text, created_by
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19)
       RETURNING *`,
      [
        id,
        req.organizationId,
        req.params.projectId,
        itemType,
        code,
        title,
        String(body.discipline || 'General').trim().slice(0, 64),
        body.specSection ? String(body.specSection).trim().slice(0, 64) : null,
        body.ballInCourt ? String(body.ballInCourt).trim().slice(0, 120) : null,
        String(body.status || (itemType === 'DAILY_LOG' ? 'COMPLETE' : 'OPEN')).trim().toUpperCase().slice(0, 32),
        String(body.priority || 'Normal').trim().slice(0, 16),
        cleanDate(body.startDate),
        cleanDate(body.dueDate),
        pct,
        body.weather ? String(body.weather).trim().slice(0, 80) : null,
        crew,
        body.description ? String(body.description).trim().slice(0, 2000) : null,
        body.responseText ? String(body.responseText).trim().slice(0, 2000) : null,
        req.user?.name || req.user?.email || 'Team Member',
      ]
    );
    res.status(201).json({ item: rows[0] });
  } catch (err) {
    next(err);
  }
});

router.patch('/:id', requirePermission('tasks:status:update'), async (req, res, next) => {
  try {
    const existing = await query(
      `SELECT * FROM project_field_items WHERE id = $1 AND organization_id = $2`,
      [req.params.id, req.organizationId]
    );
    if (!existing.rows[0]) return res.status(404).json({ error: 'Field item not found.' });
    const cur = existing.rows[0];
    const b = req.body || {};

    const nextStatus = b.status !== undefined ? String(b.status).trim().toUpperCase().slice(0, 32) : cur.status;
    const nextPct = b.percentComplete !== undefined
      ? Math.max(0, Math.min(100, Math.round(Number(b.percentComplete))))
      : nextStatus === 'COMPLETE' || nextStatus === 'CLOSED' || nextStatus === 'APPROVED'
      ? 100
      : cur.percent_complete;

    const { rows } = await query(
      `UPDATE project_field_items
       SET status = $1,
           ball_in_court = $2,
           response_text = $3,
           priority = $4,
           percent_complete = $5,
           start_date = $6,
           due_date = $7,
           updated_at = NOW()
       WHERE id = $8 AND organization_id = $9
       RETURNING *`,
      [
        nextStatus,
        b.ballInCourt !== undefined ? String(b.ballInCourt || '').trim().slice(0, 120) || null : cur.ball_in_court,
        b.responseText !== undefined ? String(b.responseText || '').trim().slice(0, 2000) || null : cur.response_text,
        b.priority !== undefined ? String(b.priority).trim().slice(0, 16) : cur.priority,
        nextPct,
        b.startDate !== undefined ? cleanDate(b.startDate) : cur.start_date,
        b.dueDate !== undefined ? cleanDate(b.dueDate) : cur.due_date,
        req.params.id,
        req.organizationId,
      ]
    );
    res.json({ item: rows[0] });
  } catch (err) {
    next(err);
  }
});

router.delete('/:id', requirePermission('tasks:delete'), async (req, res, next) => {
  try {
    const r = await query(
      `DELETE FROM project_field_items WHERE id = $1 AND organization_id = $2 RETURNING id`,
      [req.params.id, req.organizationId]
    );
    if (!r.rows[0]) return res.status(404).json({ error: 'Field item not found.' });
    res.json({ deleted: true, id: req.params.id });
  } catch (err) {
    next(err);
  }
});

// Bulk Legacy CSV Importer (Excel / Procore / Smartsheet rows -> Field Controls or SOW Tasks)
router.post('/project/:projectId/import-csv', requirePermission('tasks:create'), authorizeProjectParent, async (req, res, next) => {
  try {
    const target = req.body?.target === 'tasks' ? 'tasks' : 'field_items';
    const rawRows = Array.isArray(req.body?.rows) ? req.body.rows.slice(0, 200) : [];
    if (rawRows.length === 0) {
      return res.status(400).json({ error: 'Provide at least one parsed CSV row to import.' });
    }
    const actor = req.user?.name || req.user?.email || 'CSV Importer';
    const projectId = req.params.projectId;
    const orgId = req.organizationId;

    const imported = await transaction(async (client) => {
      let count = 0;
      if (target === 'tasks') {
        for (const r of rawRows) {
          const title = String(r.title || '').trim().slice(0, 220);
          if (!title) continue;
          const id = `t_imp_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;
          const disc = String(r.discipline || 'arch').trim().toLowerCase().slice(0, 32);
          const rawStat = String(r.status || 'not-started').trim().toLowerCase();
          const status = ['not-started', 'in-progress', 'blocked', 'complete'].includes(rawStat)
            ? rawStat
            : rawStat.includes('done') || rawStat.includes('clos') || rawStat.includes('comp')
            ? 'complete'
            : rawStat.includes('prog') || rawStat.includes('open')
            ? 'in-progress'
            : rawStat.includes('block') || rawStat.includes('hold')
            ? 'blocked'
            : 'not-started';
          const due = cleanDate(r.dueDate) || new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10);
          const note = [r.ballInCourt ? `Owner: ${r.ballInCourt}` : '', r.description || ''].filter(Boolean).join(' · ').slice(0, 500);
          await client.query(
            `INSERT INTO tasks (id, project_id, title, discipline, status, due_date, note)
             VALUES ($1, $2, $3, $4, $5, $6, $7)`,
            [id, projectId, title, disc, status, due, note || 'Imported from legacy CSV']
          );
          count += 1;
        }
      } else {
        const cntRows = await client.query(
          `SELECT item_type, COUNT(*)::int AS cnt FROM project_field_items WHERE project_id = $1 GROUP BY item_type`,
          [projectId]
        );
        const counters = Object.fromEntries(cntRows.rows.map((x) => [x.item_type, x.cnt]));
        for (const r of rawRows) {
          const title = String(r.title || '').trim().slice(0, 240);
          if (!title) continue;
          const rawType = String(r.itemType || 'RFI').trim().toUpperCase().replace(/[\s-]+/g, '_');
          const itemType = VALID_TYPES.includes(rawType)
            ? rawType
            : rawType.includes('SUB')
            ? 'SUBMITTAL'
            : rawType.includes('LOG') || rawType.includes('DAILY')
            ? 'DAILY_LOG'
            : rawType.includes('PUNCH')
            ? 'PUNCH_LIST'
            : rawType.includes('MILE') || rawType.includes('SCHED')
            ? 'MILESTONE'
            : 'RFI';
          counters[itemType] = (counters[itemType] || 0) + 1;
          const code = `${TYPE_PREFIX[itemType]}-${String(counters[itemType]).padStart(3, '0')}`;
          const id = `fi_imp_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;
          await client.query(
            `INSERT INTO project_field_items (
               id, organization_id, project_id, item_type, code, title, discipline,
               spec_section, ball_in_court, status, priority, start_date, due_date,
               percent_complete, description, created_by
             ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16)`,
            [
              id,
              orgId,
              projectId,
              itemType,
              code,
              title,
              String(r.discipline || 'General').trim().slice(0, 64),
              r.specSection ? String(r.specSection).trim().slice(0, 64) : null,
              r.ballInCourt ? String(r.ballInCourt).trim().slice(0, 120) : null,
              String(r.status || 'OPEN').trim().toUpperCase().slice(0, 32),
              String(r.priority || 'Normal').trim().slice(0, 16),
              cleanDate(r.startDate),
              cleanDate(r.dueDate),
              Math.max(0, Math.min(100, Math.round(Number(r.percentComplete || 0)))),
              r.description ? String(r.description).trim().slice(0, 2000) : null,
              actor,
            ]
          );
          count += 1;
        }
      }
      return count;
    });

    res.status(201).json({ imported, target });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
