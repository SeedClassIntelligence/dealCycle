// ══════════════════════════════════════════════════════════════
// routes/siteVisuals.js
// - Verified Architect Design Parameters (+ unit mismatch check)
// - Interactive 360° Site-Pin Tour Hotspots
// - Immutable SHA-256 GC/Sub Daily Photo & 360° Captures
// - Advisory Draw-vs-Photo Progress Check (Cycle Vision / Checklist)
// - Clickable Blueprint Sheet Callout Hyperlink Pins
// Mounted at /api/site-visuals
// ══════════════════════════════════════════════════════════════
const express = require('express');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const router = express.Router();
const { query } = require('../db/pool');
const { authorizeProjectParent } = require('../middleware/auth');
const { resolveEffectiveVisibility } = require('../middleware/visibility');
const {
  discoverLocalOllamaModels,
  callLocalOllama,
  resolveRouteAndCallPlan,
  callOpenRouterWithFailover,
} = require('../services/cycleOpenRouter');

const STORAGE_ROOT = path.resolve(__dirname, '..', 'storage', 'site-captures');
fs.mkdirSync(STORAGE_ROOT, { recursive: true });

const ALLOWED_MIMES = {
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

const VALID_ZONES = ['EXTERIOR', 'INTERIOR', 'COURTYARD', 'PARKING', 'ELEVATION', 'ROOF_MEP'];
const VALID_KINDS = ['RAW_PHOTO', 'RAW_360', 'AI_CONCEPT', 'AI_360_CONCEPT'];

function safeSegment(raw) {
  return String(raw || 'default').replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 64) || 'default';
}

function toIntOrNull(v) {
  if (v === '' || v === null || v === undefined) return null;
  const n = Math.round(Number(v));
  return Number.isFinite(n) && n >= 0 ? n : null;
}

function toNumOrNull(v) {
  if (v === '' || v === null || v === undefined) return null;
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

function cleanStr(v, max = 240) {
  if (v === null || v === undefined) return null;
  const s = String(v).trim();
  return s ? s.slice(0, max) : null;
}

function cleanDate(v) {
  if (!v) return new Date().toISOString().slice(0, 10);
  const s = String(v).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? new Date().toISOString().slice(0, 10) : d.toISOString().slice(0, 10);
}

function buildArchitectPromptBlock(spec, project) {
  if (!spec) return '';
  const lines = [];
  if (spec.verification_status === 'ARCHITECT_VERIFIED') {
    lines.push('LOCKED ARCHITECT-VERIFIED DESIGN PARAMETERS (maintain strict consistency across every angle):');
  } else {
    lines.push('DRAFT ARCHITECTURAL DESIGN PARAMETERS:');
  }
  const mass = [
    spec.building_count != null ? `${spec.building_count} building(s)` : null,
    spec.stories != null ? `${spec.stories} stories` : null,
    spec.parapet_height ? `parapet/ridge height ${spec.parapet_height}` : null,
    spec.construction_type || null,
  ].filter(Boolean);
  if (mass.length) lines.push(`• Massing: ${mass.join(', ')}`);
  const units = [
    spec.total_units != null ? `${spec.total_units} total units` : null,
    spec.avg_unit_sf != null ? `~${spec.avg_unit_sf} avg SF` : null,
    spec.unit_mix_summary || null,
  ].filter(Boolean);
  if (units.length) lines.push(`• Program: ${units.join(' · ')}`);
  const site = [
    spec.lot_acres != null ? `${spec.lot_acres} acres` : null,
    spec.parking_provided != null
      ? `${spec.parking_provided} parking spaces${spec.parking_required != null ? ` (code req: ${spec.parking_required})` : ''}`
      : null,
    spec.setback_summary ? `setbacks: ${spec.setback_summary}` : null,
  ].filter(Boolean);
  if (site.length) lines.push(`• Site & Parking: ${site.join(' · ')}`);
  if (spec.exterior_materials) lines.push(`• Exterior Materials: ${spec.exterior_materials}`);
  if (spec.color_palette) lines.push(`• Color Palette: ${spec.color_palette}`);
  if (spec.roof_canopy_style) lines.push(`• Roof & Canopy: ${spec.roof_canopy_style}`);
  if (spec.window_style) lines.push(`• Windows & Facade Rhythm: ${spec.window_style}`);
  if (spec.climate_landscaping) lines.push(`• Climate & Landscaping: ${spec.climate_landscaping}`);
  if (spec.amenities) lines.push(`• Key Amenities: ${spec.amenities}`);
  if (project?.city) {
    lines.push(`• Location Context: ${project.city}`);
  }
  return lines.length > 1 ? lines.join('\n') : '';
}

async function detectSpecMismatches(organizationId, projectId, spec) {
  const warnings = [];
  if (!spec) return warnings;
  try {
    const pRes = await query(
      `SELECT name, units, city FROM projects WHERE id = $1 AND organization_id = $2`,
      [projectId, organizationId]
    );
    const proj = pRes.rows[0];
    if (proj && spec.total_units != null && proj.units != null && Number(proj.units) > 0 && Number(spec.total_units) !== Number(proj.units)) {
      warnings.push(
        `Unit count mismatch: Architect Specs list ${spec.total_units} units while Project record "${proj.name}" lists ${proj.units} units.`
      );
    }
    if (spec.parking_provided != null && spec.parking_required != null && Number(spec.parking_provided) < Number(spec.parking_required)) {
      const short = Number(spec.parking_required) - Number(spec.parking_provided);
      const pct = Math.round((short / Number(spec.parking_required)) * 100);
      warnings.push(
        `Parking shortfall: ${spec.parking_provided} provided vs. ${spec.parking_required} required (${short} stalls / ${pct}% variance needed).`
      );
    }
    const fvRes = await query(
      `SELECT version_label, inputs_json FROM feasibility_versions
       WHERE organization_id = $1
       ORDER BY created_at DESC LIMIT 1`,
      [organizationId]
    ).catch(() => ({ rows: [] }));
    const fv = fvRes.rows[0];
    if (fv && spec.total_units != null && fv.inputs_json) {
      const inp = fv.inputs_json;
      const modeledUnits = Number(inp.n1 || 0) + Number(inp.n2 || 0) + Number(inp.n3 || 0) + Number(inp.n0 || 0);
      if (modeledUnits > 0 && modeledUnits !== Number(spec.total_units)) {
        warnings.push(
          `Underwriting drift: Latest Feasibility snapshot (${fv.version_label || 'latest'}) models ${modeledUnits} units vs. Architect Specs ${spec.total_units} units.`
        );
      }
    }
  } catch {
    // Non-blocking mismatch check
  }
  return warnings;
}

// ── 1. ARCHITECT DESIGN PARAMETERS ─────────────────────────────
router.get('/specs/:projectId', authorizeProjectParent, async (req, res, next) => {
  try {
    const [specRes, projRes] = await Promise.all([
      query(
        `SELECT * FROM project_architect_specs WHERE organization_id = $1 AND project_id = $2 LIMIT 1`,
        [req.organizationId, req.params.projectId]
      ),
      query(
        `SELECT id, name, units, city FROM projects WHERE id = $1 AND organization_id = $2 LIMIT 1`,
        [req.params.projectId, req.organizationId]
      ),
    ]);
    const spec = specRes.rows[0] || null;
    const project = projRes.rows[0] || null;
    const mismatches = await detectSpecMismatches(req.organizationId, req.params.projectId, spec);
    res.json({
      spec,
      promptBlock: buildArchitectPromptBlock(spec, project),
      mismatches,
    });
  } catch (err) {
    next(err);
  }
});

router.put('/specs/:projectId', authorizeProjectParent, async (req, res, next) => {
  try {
    const roleId = req.authorization?.roleId || 'viewer';
    const perms = req.authorization?.permissions || [];
    const allowedRoles = ['platform-admin', 'org-admin', 'developer', 'architect_engineer'];
    if (!allowedRoles.includes(roleId) && !perms.includes('org:admin:manage') && !perms.includes('platform:admin:stats')) {
      return res.status(403).json({
        error: 'Only the Architect / Engineer, Project Manager, or Developer Admin can update Verified Design Parameters.',
      });
    }
    const b = req.body || {};
    const status = b.verificationStatus === 'ARCHITECT_VERIFIED' ? 'ARCHITECT_VERIFIED' : 'DRAFT';
    const actor = `${req.user?.name || req.user?.email || 'Team Member'} (${roleId})`;

    const { rows } = await query(
      `INSERT INTO project_architect_specs (
         organization_id, project_id, building_count, stories, parapet_height, construction_type,
         total_units, unit_mix_summary, avg_unit_sf, lot_acres, parking_provided, parking_required,
         setback_summary, exterior_materials, color_palette, roof_canopy_style, window_style,
         climate_landscaping, amenities, architect_notes, verification_status, verified_by, verified_at,
         updated_by, updated_at
       ) VALUES (
         $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21::varchar,
         CASE WHEN $21::varchar = 'ARCHITECT_VERIFIED' THEN $22::varchar ELSE NULL END,
         CASE WHEN $21::varchar = 'ARCHITECT_VERIFIED' THEN NOW() ELSE NULL END,
         $22::varchar, NOW()
       )
       ON CONFLICT (organization_id, project_id) DO UPDATE SET
         building_count = EXCLUDED.building_count,
         stories = EXCLUDED.stories,
         parapet_height = EXCLUDED.parapet_height,
         construction_type = EXCLUDED.construction_type,
         total_units = EXCLUDED.total_units,
         unit_mix_summary = EXCLUDED.unit_mix_summary,
         avg_unit_sf = EXCLUDED.avg_unit_sf,
         lot_acres = EXCLUDED.lot_acres,
         parking_provided = EXCLUDED.parking_provided,
         parking_required = EXCLUDED.parking_required,
         setback_summary = EXCLUDED.setback_summary,
         exterior_materials = EXCLUDED.exterior_materials,
         color_palette = EXCLUDED.color_palette,
         roof_canopy_style = EXCLUDED.roof_canopy_style,
         window_style = EXCLUDED.window_style,
         climate_landscaping = EXCLUDED.climate_landscaping,
         amenities = EXCLUDED.amenities,
         architect_notes = EXCLUDED.architect_notes,
         verification_status = EXCLUDED.verification_status,
         verified_by = CASE WHEN EXCLUDED.verification_status = 'ARCHITECT_VERIFIED' THEN COALESCE(project_architect_specs.verified_by, $22::varchar) ELSE NULL END,
         verified_at = CASE WHEN EXCLUDED.verification_status = 'ARCHITECT_VERIFIED' THEN COALESCE(project_architect_specs.verified_at, NOW()) ELSE NULL END,
         updated_by = $22::varchar,
         updated_at = NOW()
       RETURNING *`,
      [
        req.organizationId,
        req.params.projectId,
        toIntOrNull(b.buildingCount),
        toIntOrNull(b.stories),
        cleanStr(b.parapetHeight, 48),
        cleanStr(b.constructionType, 80),
        toIntOrNull(b.totalUnits),
        cleanStr(b.unitMixSummary, 240),
        toIntOrNull(b.avgUnitSf),
        toNumOrNull(b.lotAcres),
        toIntOrNull(b.parkingProvided),
        toIntOrNull(b.parkingRequired),
        cleanStr(b.setbackSummary, 220),
        cleanStr(b.exteriorMaterials, 1500),
        cleanStr(b.colorPalette, 240),
        cleanStr(b.roofCanopyStyle, 180),
        cleanStr(b.windowStyle, 180),
        cleanStr(b.climateLandscaping, 180),
        cleanStr(b.amenities, 1500),
        cleanStr(b.architectNotes, 2000),
        status,
        actor,
      ]
    );

    const projRes = await query(`SELECT id, name, units, city FROM projects WHERE id = $1`, [req.params.projectId]);
    const spec = rows[0];
    const mismatches = await detectSpecMismatches(req.organizationId, req.params.projectId, spec);
    res.json({
      spec,
      promptBlock: buildArchitectPromptBlock(spec, projRes.rows[0]),
      mismatches,
    });
  } catch (err) {
    next(err);
  }
});

// ── 2. INTERACTIVE 360° SITE-PIN TOUR & IMMUTABLE CAPTURES ─────
router.get('/pins/:projectId', authorizeProjectParent, async (req, res, next) => {
  try {
    const [pinsRes, capRes] = await Promise.all([
      query(
        `SELECT * FROM site_tour_pins WHERE organization_id = $1 AND project_id = $2 ORDER BY created_at ASC`,
        [req.organizationId, req.params.projectId]
      ),
      query(
        `SELECT id, organization_id, pin_id, project_id, capture_kind, is_raw_evidence, title,
                captured_date, trade_phase, claimed_pct_complete, sha256_hash, mime_type, byte_size,
                prompt_used, notes, ai_check_summary, ai_checked_at, uploaded_by, uploader_role, created_at
         FROM site_pin_captures
         WHERE organization_id = $1 AND project_id = $2
         ORDER BY captured_date DESC, created_at DESC`,
        [req.organizationId, req.params.projectId]
      ),
    ]);
    const byPin = {};
    for (const c of capRes.rows) {
      if (!byPin[c.pin_id]) byPin[c.pin_id] = [];
      byPin[c.pin_id].push(c);
    }
    const pins = pinsRes.rows.map((p) => ({
      ...p,
      captures: byPin[p.id] || [],
    }));
    res.json({ pins });
  } catch (err) {
    next(err);
  }
});

router.post('/pins/:projectId', authorizeProjectParent, async (req, res, next) => {
  try {
    const b = req.body || {};
    const label = cleanStr(b.label, 120);
    if (!label) return res.status(400).json({ error: 'Pin label is required.' });
    const zoneType = VALID_ZONES.includes(String(b.zoneType || '').toUpperCase())
      ? String(b.zoneType).toUpperCase()
      : 'EXTERIOR';
    const xPct = Math.max(0, Math.min(100, Number(b.xPct ?? 50)));
    const yPct = Math.max(0, Math.min(100, Number(b.yPct ?? 50)));
    const id = `pin_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;
    const actor = req.user?.name || req.user?.email || 'Team Member';

    const { rows } = await query(
      `INSERT INTO site_tour_pins (id, organization_id, project_id, label, zone_type, x_pct, y_pct, floor_level, notes, created_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
       RETURNING *`,
      [id, req.organizationId, req.params.projectId, label, zoneType, xPct.toFixed(2), yPct.toFixed(2), cleanStr(b.floorLevel, 48) || 'Site Plan', cleanStr(b.notes, 800), actor]
    );
    res.status(201).json({ pin: { ...rows[0], captures: [] } });
  } catch (err) {
    next(err);
  }
});

router.delete('/pins/:pinId', async (req, res, next) => {
  try {
    const caps = await query(
      `SELECT id, is_raw_evidence, file_rel_path FROM site_pin_captures WHERE pin_id = $1 AND organization_id = $2`,
      [req.params.pinId, req.organizationId]
    );
    const perms = req.authorization?.permissions || [];
    const isAdmin = perms.includes('org:admin:manage') || perms.includes('platform:admin:stats');
    if (caps.rows.some((c) => c.is_raw_evidence) && !isAdmin) {
      return res.status(403).json({ error: 'Only a Developer Admin can delete a pin containing raw evidentiary jobsite photos.' });
    }
    const del = await query(
      `DELETE FROM site_tour_pins WHERE id = $1 AND organization_id = $2 RETURNING id`,
      [req.params.pinId, req.organizationId]
    );
    if (!del.rows[0]) return res.status(404).json({ error: 'Pin not found.' });
    for (const c of caps.rows) {
      const abs = path.resolve(STORAGE_ROOT, c.file_rel_path);
      if (abs.startsWith(STORAGE_ROOT) && fs.existsSync(abs)) {
        fs.unlink(abs, () => {});
      }
    }
    res.json({ deleted: true, id: req.params.pinId });
  } catch (err) {
    next(err);
  }
});

router.post('/pins/:pinId/captures', async (req, res, next) => {
  try {
    const pinRes = await query(
      `SELECT * FROM site_tour_pins WHERE id = $1 AND organization_id = $2 LIMIT 1`,
      [req.params.pinId, req.organizationId]
    );
    const pin = pinRes.rows[0];
    if (!pin) return res.status(404).json({ error: 'Site tour pin not found.' });

    const b = req.body || {};
    const captureKind = VALID_KINDS.includes(String(b.captureKind || '').toUpperCase())
      ? String(b.captureKind).toUpperCase()
      : 'RAW_PHOTO';
    const isRawEvidence = captureKind === 'RAW_PHOTO' || captureKind === 'RAW_360';

    const dataUrl = String(b.dataUrl || '').trim();
    const match = dataUrl.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,([A-Za-z0-9+/=\s]+)$/);
    if (!match) {
      return res.status(400).json({ error: 'Valid base64 image dataUrl (JPEG, PNG, or WebP) is required.' });
    }
    const mime = match[1].toLowerCase();
    const ext = ALLOWED_MIMES[mime];
    if (!ext) {
      return res.status(400).json({ error: `Unsupported image type "${mime}". Upload JPEG, PNG, or WebP.` });
    }
    const buf = Buffer.from(match[2].replace(/\s+/g, ''), 'base64');
    if (buf.length === 0 || buf.length > 7.5 * 1024 * 1024) {
      return res.status(400).json({ error: 'Image must be between 1 byte and 7.5 MB.' });
    }

    const sha256Hash = crypto.createHash('sha256').update(buf).digest('hex');
    const id = `cap_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;
    const orgDir = safeSegment(req.organizationId);
    const relPath = path.join(orgDir, `${id}.${ext}`);
    const absPath = path.resolve(STORAGE_ROOT, relPath);
    if (!absPath.startsWith(STORAGE_ROOT)) {
      return res.status(400).json({ error: 'Invalid storage path.' });
    }
    fs.mkdirSync(path.dirname(absPath), { recursive: true });
    fs.writeFileSync(absPath, buf);

    const claimed = b.claimedPctComplete !== '' && b.claimedPctComplete !== null && b.claimedPctComplete !== undefined
      ? Math.max(0, Math.min(100, Math.round(Number(b.claimedPctComplete))))
      : null;

    const { rows } = await query(
      `INSERT INTO site_pin_captures (
         id, organization_id, pin_id, project_id, capture_kind, is_raw_evidence, title,
         captured_date, trade_phase, claimed_pct_complete, file_rel_path, sha256_hash,
         mime_type, byte_size, prompt_used, notes, uploaded_by, uploader_role
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18)
       RETURNING id, organization_id, pin_id, project_id, capture_kind, is_raw_evidence, title,
                 captured_date, trade_phase, claimed_pct_complete, sha256_hash, mime_type, byte_size,
                 prompt_used, notes, ai_check_summary, ai_checked_at, uploaded_by, uploader_role, created_at`,
      [
        id,
        req.organizationId,
        pin.id,
        pin.project_id,
        captureKind,
        isRawEvidence,
        cleanStr(b.title, 180) || `${pin.label} (${captureKind.replace(/_/g, ' ')})`,
        cleanDate(b.capturedDate),
        cleanStr(b.tradePhase, 80),
        claimed,
        relPath,
        sha256Hash,
        mime === 'image/jpg' ? 'image/jpeg' : mime,
        buf.length,
        cleanStr(b.promptUsed, 3000),
        cleanStr(b.notes, 1200),
        req.user?.name || req.user?.email || 'Team Member',
        req.authorization?.roleId || 'member',
      ]
    );
    res.status(201).json({ capture: rows[0] });
  } catch (err) {
    next(err);
  }
});

router.get('/capture-file/:captureId', async (req, res, next) => {
  try {
    const { rows } = await query(
      `SELECT file_rel_path, mime_type, sha256_hash FROM site_pin_captures WHERE id = $1 AND organization_id = $2 LIMIT 1`,
      [req.params.captureId, req.organizationId]
    );
    const cap = rows[0];
    if (!cap) return res.status(404).json({ error: 'Capture not found.' });
    const absPath = path.resolve(STORAGE_ROOT, cap.file_rel_path);
    if (!absPath.startsWith(STORAGE_ROOT) || !fs.existsSync(absPath)) {
      return res.status(404).json({ error: 'Capture file missing on disk.' });
    }
    res.setHeader('Content-Type', cap.mime_type || 'image/jpeg');
    res.setHeader('X-Content-SHA256', cap.sha256_hash);
    res.setHeader('Cache-Control', 'private, max-age=3600');
    fs.createReadStream(absPath).pipe(res);
  } catch (err) {
    next(err);
  }
});

// Advisory Draw-vs-Photo Visual Progress Check (never modifies raw photo bytes or SHA-256)
router.post('/captures/:captureId/verify-progress', async (req, res, next) => {
  try {
    const { rows } = await query(
      `SELECT c.*, p.label AS pin_label, p.zone_type
       FROM site_pin_captures c
       JOIN site_tour_pins p ON p.id = c.pin_id
       WHERE c.id = $1 AND c.organization_id = $2
       LIMIT 1`,
      [req.params.captureId, req.organizationId]
    );
    const cap = rows[0];
    if (!cap) return res.status(404).json({ error: 'Capture not found.' });
    const absPath = path.resolve(STORAGE_ROOT, cap.file_rel_path);
    if (!absPath.startsWith(STORAGE_ROOT) || !fs.existsSync(absPath)) {
      return res.status(404).json({ error: 'Capture file missing on disk.' });
    }
    const buf = fs.readFileSync(absPath);
    const recomputedHash = crypto.createHash('sha256').update(buf).digest('hex');
    const hashMatches = recomputedHash === cap.sha256_hash;

    const visPolicy = await resolveEffectiveVisibility(req.organizationId, req.authorization?.roleId, req.user?.email);
    const specRes = await query(
      `SELECT * FROM project_architect_specs WHERE organization_id = $1 AND project_id = $2 LIMIT 1`,
      [req.organizationId, cap.project_id]
    );
    const specBlock = buildArchitectPromptBlock(specRes.rows[0], null);

    let drawNote = '';
    if (visPolicy.isAdmin || visPolicy.fieldLocks?.canViewBudgetsAndCOs) {
      const drRes = await query(
        `SELECT draw_number, status, total_requested FROM draw_requests WHERE project_id = $1 ORDER BY created_at DESC LIMIT 1`,
        [cap.project_id]
      ).catch(() => ({ rows: [] }));
      if (drRes.rows[0]) {
        const d = drRes.rows[0];
        drawNote = `Latest Draw #${d.draw_number || '1'} (${d.status || 'DRAFT'}, requested $${Number(d.total_requested || 0).toLocaleString()}).`;
      }
    }

    const claimedText = cap.claimed_pct_complete != null ? `${cap.claimed_pct_complete}% claimed` : 'no % claimed';
    const hasOpenRouter = Boolean((process.env.OPENROUTER_API_KEY || '').trim());
    const ollamaModels = await discoverLocalOllamaModels().catch(() => []);
    let summary = '';

    if (hasOpenRouter) {
      const dataUrl = `data:${cap.mime_type || 'image/jpeg'};base64,${buf.toString('base64')}`;
      const plan = resolveRouteAndCallPlan({
        prompt: `Inspect jobsite photo at ${cap.pin_label} for trade phase ${cap.trade_phase || 'general'} (${claimedText}).`,
        modelOverride: 'auto',
        hasImages: true,
        attachedChars: 400,
        sourceCount: 1,
        planTier: 'pro',
        byokKey: '',
        dailyUsage: { total_turns: 0, premium_turns: 0 },
      });
      const visionMessages = [
        {
          role: 'system',
          content:
            'You are Cycle Vision, an advisory construction progress reviewer. Describe objectively what work appears complete, in progress, or visibly incomplete in the uploaded site photo compared to the claimed phase/%. Keep it to 3 concise bullets and end with "Advisory only — human inspector & lender sign-off required." Never claim hidden work behind closed walls is verified.',
        },
        {
          role: 'user',
          content: [
            {
              type: 'text',
              text: `Pin: ${cap.pin_label} (${cap.zone_type}) · Captured: ${String(cap.captured_date).slice(0, 10)} · Phase: ${cap.trade_phase || 'General'} · Claimed: ${claimedText}\n${drawNote}\n${specBlock}\nUploader note: ${cap.notes || 'none'}`,
            },
            { type: 'image_url', image_url: { url: dataUrl } },
          ],
        },
      ];
      const llm = await callOpenRouterWithFailover({
        apiKey: (process.env.OPENROUTER_API_KEY || '').trim(),
        modelsChain: plan.modelsChain,
        messages: visionMessages,
      });
      if (llm?.ok && llm.content) {
        summary = `[SHA-256 ${hashMatches ? 'VERIFIED INTACT' : 'MISMATCH ALERT'} · Vision: ${llm.usedModel}]\n${llm.content}`;
      }
    }

    if (!summary) {
      summary = [
        `Integrity Check: SHA-256 ${hashMatches ? 'VERIFIED INTACT' : 'MISMATCH ALERT'} (${recomputedHash.slice(0, 16)}…).`,
        `Record: ${cap.is_raw_evidence ? 'Immutable Raw Site Evidence' : 'Conceptual AI Visualization'} logged by ${cap.uploaded_by} (${cap.uploader_role}) on ${String(cap.captured_date).slice(0, 10)} · Phase: ${cap.trade_phase || 'Unassigned'} (${claimedText}).`,
        drawNote || 'No draw request linked yet.',
        ollamaModels.length > 0
          ? 'Vision review checklist ready — add OPENROUTER_API_KEY in backend/.env to run automated photo-to-draw object inspection.'
          : 'Manual inspector sign-off required (add OPENROUTER_API_KEY in backend/.env to activate live Cycle Vision photo-vs-draw inspection).',
      ].join(' ');
    }

    const upd = await query(
      `UPDATE site_pin_captures SET ai_check_summary = $1, ai_checked_at = NOW() WHERE id = $2 RETURNING ai_check_summary, ai_checked_at`,
      [summary, cap.id]
    );
    res.json({
      captureId: cap.id,
      hashMatches,
      sha256: recomputedHash,
      aiCheckSummary: upd.rows[0].ai_check_summary,
      aiCheckedAt: upd.rows[0].ai_checked_at,
    });
  } catch (err) {
    next(err);
  }
});

router.delete('/captures/:captureId', async (req, res, next) => {
  try {
    const existing = await query(
      `SELECT id, is_raw_evidence, file_rel_path FROM site_pin_captures WHERE id = $1 AND organization_id = $2`,
      [req.params.captureId, req.organizationId]
    );
    const cap = existing.rows[0];
    if (!cap) return res.status(404).json({ error: 'Capture not found.' });
    const perms = req.authorization?.permissions || [];
    const isAdmin = perms.includes('org:admin:manage') || perms.includes('platform:admin:stats');
    if (cap.is_raw_evidence && !isAdmin) {
      return res.status(403).json({ error: 'Raw evidentiary jobsite photos are tamper-locked — only a Developer Admin may remove them.' });
    }
    await query(`DELETE FROM site_pin_captures WHERE id = $1 AND organization_id = $2`, [cap.id, req.organizationId]);
    const abs = path.resolve(STORAGE_ROOT, cap.file_rel_path);
    if (abs.startsWith(STORAGE_ROOT) && fs.existsSync(abs)) {
      fs.unlink(abs, () => {});
    }
    res.json({ deleted: true, id: cap.id });
  } catch (err) {
    next(err);
  }
});

// ── 3. CLICKABLE BLUEPRINT SHEET CALLOUT HYPERLINKS ────────────
router.get('/blueprint-pins/:projectId', authorizeProjectParent, async (req, res, next) => {
  try {
    const { rows } = await query(
      `SELECT * FROM blueprint_sheet_pins WHERE organization_id = $1 AND project_id = $2 ORDER BY created_at ASC`,
      [req.organizationId, req.params.projectId]
    );
    res.json({ pins: rows });
  } catch (err) {
    next(err);
  }
});

router.post('/blueprint-pins/:projectId', authorizeProjectParent, async (req, res, next) => {
  try {
    const b = req.body || {};
    const sourceSheet = cleanStr(b.sourceSheet, 120) || 'Sheet A';
    const calloutLabel = cleanStr(b.calloutLabel, 80);
    const targetSheet = cleanStr(b.targetSheet, 120);
    if (!calloutLabel || !targetSheet) {
      return res.status(400).json({ error: 'calloutLabel and targetSheet are required.' });
    }
    const xPct = Math.max(0, Math.min(100, Number(b.xPct ?? 50)));
    const yPct = Math.max(0, Math.min(100, Number(b.yPct ?? 50)));
    const id = `bp_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;
    const actor = req.user?.name || req.user?.email || 'Team Member';
    const { rows } = await query(
      `INSERT INTO blueprint_sheet_pins (id, organization_id, project_id, source_sheet, callout_label, target_sheet, x_pct, y_pct, note, created_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
       RETURNING *`,
      [id, req.organizationId, req.params.projectId, sourceSheet, calloutLabel, targetSheet, xPct.toFixed(2), yPct.toFixed(2), cleanStr(b.note, 240), actor]
    );
    res.status(201).json({ pin: rows[0] });
  } catch (err) {
    next(err);
  }
});

router.delete('/blueprint-pins/:id', async (req, res, next) => {
  try {
    const r = await query(
      `DELETE FROM blueprint_sheet_pins WHERE id = $1 AND organization_id = $2 RETURNING id`,
      [req.params.id, req.organizationId]
    );
    if (!r.rows[0]) return res.status(404).json({ error: 'Blueprint pin not found.' });
    res.json({ deleted: true, id: req.params.id });
  } catch (err) {
    next(err);
  }
});

Object.assign(router, { buildArchitectPromptBlock, detectSpecMismatches });
module.exports = router;
