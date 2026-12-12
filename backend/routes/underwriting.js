// ══════════════════════════════════════════════════════════════
// routes/underwriting.js
// Feasibility Studio Calculator & Immutable Underwriting Models
// ══════════════════════════════════════════════════════════════

const express = require('express');
const router = express.Router();
const uwRepo = require('../db/repositories/underwriting.repo');
const { query } = require('../db/pool');
const { calculateFeasibility } = require('../services/feasibilityEngine');
const { lookupParcelEntitlements } = require('../services/parcelIntelligence');
const { requirePermission } = require('../middleware/auth');

function actorFromReq(req) {
  return {
    userId: req.user?.id || null,
    membershipId: req.authorization?.id || null,
    roleId: req.authorization?.roleId || null,
  };
}

// Stateless deterministic Feasibility Studio calculation
router.post('/calculate', requirePermission('underwriting:read'), (req, res, next) => {
  try {
    const inputs = req.body?.inputs || req.body;
    const results = calculateFeasibility(inputs);
    res.json({ results });
  } catch (err) {
    if (err.status === 400) return res.status(400).json({ error: err.message });
    next(err);
  }
});

// Live Public Government GIS Entitlement Lookup (HUD QCT/DDA, FEMA Flood, Opportunity Zone)
router.post('/parcel-lookup', requirePermission('underwriting:read'), async (req, res, next) => {
  try {
    const address = req.body?.address;
    if (!address || !String(address).trim()) {
      return res.status(400).json({ error: 'Parcel address is required.' });
    }
    const result = await lookupParcelEntitlements(address);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

// Pro Forma Version History (Save & Compare v1 vs v2) — mounted BEFORE /:id
router.get('/versions', async (req, res, next) => {
  try {
    const { rows } = await query(
      `SELECT id, project_name, version_label, inputs_json, results_json, provenance_json, notes, created_by, created_at
       FROM feasibility_versions
       WHERE organization_id = $1
       ORDER BY created_at DESC
       LIMIT 40`,
      [req.organizationId]
    );
    res.json({ versions: rows });
  } catch (err) {
    next(err);
  }
});

router.post('/versions', async (req, res, next) => {
  try {
    const { projectName, versionLabel, inputs, results, provenance, notes } = req.body || {};
    if (!versionLabel || !inputs || !results) {
      return res.status(400).json({ error: 'versionLabel, inputs, and results are required.' });
    }
    const id = `ver_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const { rows } = await query(
      `INSERT INTO feasibility_versions (
         id, organization_id, project_name, version_label, inputs_json, results_json, provenance_json, notes, created_by
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
       RETURNING *`,
      [
        id,
        req.organizationId,
        String(projectName || 'Active Feasibility Model').trim(),
        String(versionLabel).trim(),
        inputs,
        results,
        provenance || {},
        notes ? String(notes).trim() : null,
        req.user?.email || 'workspace-user',
      ]
    );
    res.status(201).json({ version: rows[0] });
  } catch (err) {
    next(err);
  }
});

router.get('/:id', requirePermission('underwriting:read'), async (req, res, next) => {
  try {
    const data = await uwRepo.getUnderwritingModelById(req.params.id, req.organizationId);
    if (!data) return res.status(404).json({ error: 'Not found' });
    res.json(data);
  } catch (err) {
    next(err);
  }
});

router.put('/:id', requirePermission('underwriting:write'), async (req, res, next) => {
  try {
    const model = await uwRepo.updateUnderwritingModel(req.params.id, req.organizationId, {
      label: req.body?.label,
      inputs: req.body?.inputs,
      metadata: req.body?.metadata,
      actor: actorFromReq(req),
      correlationId: req.correlationId,
    });
    if (!model) return res.status(404).json({ error: 'Not found' });
    res.json({ model });
  } catch (err) {
    if ([400, 409].includes(err.status)) return res.status(err.status).json({ error: err.message });
    next(err);
  }
});

router.post('/:id/submit', requirePermission('underwriting:submit'), async (req, res, next) => {
  try {
    const model = await uwRepo.submitUnderwritingModel(req.params.id, req.organizationId, {
      actor: actorFromReq(req),
      correlationId: req.correlationId,
    });
    if (!model) return res.status(404).json({ error: 'Not found' });
    res.json({ model });
  } catch (err) {
    if (err.status === 422) {
      return res.status(422).json({ error: err.message, missingItems: err.missingItems || [] });
    }
    if (err.status === 409) return res.status(409).json({ error: err.message });
    next(err);
  }
});

// Cycle Vision: Schematic / Site Plan -> Photorealistic Architectural Rendering
router.post('/generate-rendering', async (req, res, next) => {
  try {
    const {
      schematicDataUrl,
      cameraView = 'Site Aerial',
      exteriorStyle = 'Desert Modern Brick & Tan Stucco',
      units = 204,
      stories = 3,
      location = 'Las Vegas, NV',
      customNotes = '',
    } = req.body || {};

    const viewDescriptions = {
      'Site Aerial': 'high-angle architectural drone aerial photography matching the exact building footprints, courtyards, parking layout, and road frontage shown in the schematic',
      'Courtyard Daytime': 'eye-level sunny daytime architectural photography of the central landscaped courtyard plaza with curved seating, shade trees, drought-tolerant planting, and surrounding residential facades',
      'Courtyard Dusk': 'golden-hour twilight architectural photography of the central courtyard with warm illuminated stair towers, glowing apartment windows, and pedestrian bollard lighting',
      'Street Frontage': 'street-level architectural photography looking along the primary avenue frontage showing landscaped setbacks, sidewalks, and building massing',
      'Leasing Clubhouse': 'eye-level architectural photography of the single-story leasing office and clubhouse glazed entry bay under a projecting metal-fascia canopy',
      'Playground': 'eye-level architectural photography of the community playground with shade sails adjacent to the clubhouse and residential buildings',
      'Building Elevation': 'crisp three-quarter architectural elevation perspective showing parapet rooflines, open breezeway stairs, balconies, and facade material transitions',
    };

    const viewDesc = viewDescriptions[cameraView] || viewDescriptions['Site Aerial'];
    const prompt = [
      `Photorealistic architectural rendering (${cameraView}): ${viewDesc}.`,
      `Project: ${units}-unit, ${stories}-story multifamily residential development in ${location}.`,
      `Exterior architectural palette: ${exteriorStyle}.`,
      schematicDataUrl
        ? 'Strictly preserve the building placement, massing, proportions, courtyard geometry, and circulation layout from the provided schematic reference image.'
        : 'Clean, realistic modern affordable/workforce multifamily community massing.',
      customNotes ? `Additional design directives: ${String(customNotes).trim()}.` : '',
      'Shot on tilt-shift architectural lens, natural lighting, crisp realism, zero text overlays, zero watermarks.',
    ]
      .filter(Boolean)
      .join(' ');

    const geminiKey = process.env.GEMINI_API_KEY || process.env.GOOGLE_AI_API_KEY || '';
    const openaiKey = process.env.OPENAI_API_KEY || '';

    // 1. Google Gemini Image Generation (supports schematic inline_data reference)
    if (geminiKey) {
      const parts = [{ text: prompt }];
      if (schematicDataUrl && String(schematicDataUrl).startsWith('data:image/')) {
        const match = String(schematicDataUrl).match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
        if (match) {
          parts.unshift({ inline_data: { mime_type: match[1], data: match[2] } });
        }
      }
      const gResp = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash-exp-image-generation:generateContent?key=${encodeURIComponent(geminiKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts }],
            generationConfig: { responseModalities: ['TEXT', 'IMAGE'] },
          }),
        }
      );
      if (gResp.ok) {
        const gData = await gResp.json();
        const candParts = gData?.candidates?.[0]?.content?.parts || [];
        const imgPart = candParts.find((p) => p.inlineData?.data || p.inline_data?.data);
        const inline = imgPart?.inlineData || imgPart?.inline_data;
        if (inline?.data) {
          return res.json({
            configured: true,
            provider: 'gemini',
            imageDataUrl: `data:${inline.mimeType || inline.mime_type || 'image/png'};base64,${inline.data}`,
            prompt,
          });
        }
      }
    }

    // 2. OpenAI gpt-image-1 fallback
    if (openaiKey) {
      const oResp = await fetch('https://api.openai.com/v1/images/generations', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${openaiKey}`,
        },
        body: JSON.stringify({
          model: 'gpt-image-1',
          prompt,
          size: '1536x1024',
        }),
      });
      if (oResp.ok) {
        const oData = await oResp.json();
        const b64 = oData?.data?.[0]?.b64_json;
        if (b64) {
          return res.json({
            configured: true,
            provider: 'openai',
            imageDataUrl: `data:image/png;base64,${b64}`,
            prompt,
          });
        }
      }
    }

    // 3. No operator image-gen key configured yet — return engineered prompt cleanly
    res.json({
      configured: false,
      provider: null,
      imageDataUrl: null,
      prompt,
      providerHint:
        'Live image generation is ready — add GEMINI_API_KEY or OPENAI_API_KEY to backend/.env (managed centrally by Master Admin) to render directly in-app. Until then, copy the engineered architectural prompt below.',
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
