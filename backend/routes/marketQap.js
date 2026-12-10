// ══════════════════════════════════════════════════════════════
// backend/routes/marketQap.js
// Live US Census ACS Market & Demographics, Upload-Any-State QAP
// Analyzer (OpenRouter ZDR Reasoning Lane), & Funding Conflict Engine
// ══════════════════════════════════════════════════════════════
const express = require('express');
const router = express.Router();
const { query } = require('../db/pool');
const { callOpenRouterWithFailover, LANES } = require('../services/cycleOpenRouter');

async function fetchJsonWithTimeout(url, timeoutMs = 10000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const resp = await fetch(url, {
      headers: { 'User-Agent': 'DealCycle-MarketIntel/1.0' },
      signal: controller.signal,
    });
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    return await resp.json();
  } finally {
    clearTimeout(timer);
  }
}

// ── 1. Live US Census Geocoder + ACS 5-Year Tract Demographics ──
router.post('/demographics', async (req, res, next) => {
  try {
    const address = String(req.body?.address || '').trim();
    if (!address) return res.status(400).json({ error: 'Property street address is required.' });

    const geoUrl =
      'https://geocoding.geo.census.gov/geocoder/geographies/onelineaddress' +
      `?address=${encodeURIComponent(address)}&benchmark=Public_AR_Current&vintage=Current_Current&format=json`;
    const geo = await fetchJsonWithTimeout(geoUrl, 12000);
    const match = geo?.result?.addressMatches?.[0];
    if (!match) {
      return res.status(404).json({ error: 'Address could not be geocoded by the US Census Bureau. Include street, city, and state.' });
    }

    const tractObj = match.geographies?.['Census Tracts']?.[0] || {};
    const countyObj = match.geographies?.['Counties']?.[0] || {};
    const stateFips = tractObj.STATE || '';
    const countyFips = tractObj.COUNTY || '';
    const tractCode = tractObj.TRACT || '';
    const geoid = tractObj.GEOID || `${stateFips}${countyFips}${tractCode}`;

    // Query free official US Census ACS 5-Year API (2023 vintage) for tract demographics
    let acs = null;
    let acsNotice = null;
    const censusKey = (process.env.CENSUS_API_KEY || '').trim();
    if (stateFips && countyFips && tractCode) {
      if (!censusKey) {
        acsNotice =
          'US Census ACS API now requires a free CENSUS_API_KEY in backend/.env (instant free signup at api.census.gov/data/key_signup.html). Live Census Geocoder, Tract GEOID, and HUD AMI Rent Schedule are active below.';
      } else {
        const vars = [
          'B01003_001E', // Population
          'B19013_001E', // Median Household Income
          'B25064_001E', // Median Gross Rent
          'B25003_001E', // Total Occupied Units
          'B25003_003E', // Renter-Occupied Units
          'B25070_001E', // Total Renters Reporting Burden
          'B25070_007E', // 30-34.9%
          'B25070_008E', // 35-39.9%
          'B25070_009E', // 40-49.9%
          'B25070_010E', // 50%+
          'B23025_003E', // Civilian Labor Force
          'B23025_005E', // Unemployed
        ].join(',');

        const acsUrl =
          `https://api.census.gov/data/2023/acs/acs5?get=NAME,${vars}` +
          `&for=tract:${tractCode}&in=state:${stateFips}%20county:${countyFips}&key=${encodeURIComponent(censusKey)}`;
        try {
          const rows = await fetchJsonWithTimeout(acsUrl, 10000);
          if (Array.isArray(rows) && rows.length >= 2) {
            const hdr = rows[0];
            const vals = rows[1];
            const map = {};
            hdr.forEach((k, i) => {
              const num = Number(vals[i]);
              map[k] = Number.isFinite(num) && num >= 0 ? num : null;
            });
            const totOcc = map.B25003_001E || 0;
            const renterOcc = map.B25003_003E || 0;
            const rentBase = map.B25070_001E || 0;
            const burdened =
              (map.B25070_007E || 0) +
              (map.B25070_008E || 0) +
              (map.B25070_009E || 0) +
              (map.B25070_010E || 0);
            const labor = map.B23025_003E || 0;
            const unemp = map.B23025_005E || 0;

            acs = {
              tractName: vals[0],
              population: map.B01003_001E,
              medianHouseholdIncome: map.B19013_001E,
              medianGrossRent: map.B25064_001E,
              renterOccupiedUnits: renterOcc,
              renterSharePct: totOcc > 0 ? +((renterOcc / totOcc) * 100).toFixed(1) : null,
              rentBurdenedPct: rentBase > 0 ? +((burdened / rentBase) * 100).toFixed(1) : null,
              unemploymentRatePct: labor > 0 ? +((unemp / labor) * 100).toFixed(1) : null,
            };
          }
        } catch {
          acs = null;
          acsNotice = 'Could not reach US Census ACS endpoint with configured CENSUS_API_KEY.';
        }
      }
    }

    // Compute AMI Rent Schedule based on metro/tract median income (fallback $94,900 if suppressed)
    const mfi = acs?.medianHouseholdIncome && acs.medianHouseholdIncome > 40000 ? acs.medianHouseholdIncome : 94900;
    const amiTable = [30, 50, 60, 70, 80].map((ami) => {
      const factor = ami / 100;
      const rent1 = Math.round(((mfi * 0.75 * factor) * 0.3) / 12);
      const rent2 = Math.round(((mfi * 0.9 * factor) * 0.3) / 12);
      const rent3 = Math.round(((mfi * 1.04 * factor) * 0.3) / 12);
      const discountVsTract =
        acs?.medianGrossRent && acs.medianGrossRent > 0
          ? Math.round(((rent1 - acs.medianGrossRent) / acs.medianGrossRent) * 100)
          : null;
      return { ami, rent1, rent2, rent3, discountVsTract };
    });

    res.json({
      matchedAddress: match.matchedAddress,
      coordinates: { lat: match.coordinates.y, lon: match.coordinates.x },
      geography: {
        stateFips,
        countyFips,
        countyName: countyObj.NAME || '',
        tractCode,
        geoid,
      },
      acs,
      acsNotice,
      estimatedAreaMfi: mfi,
      amiTable,
      source: 'US Census Bureau Geocoder + ACS 5-Year (2023) Live API',
    });
  } catch (err) {
    next(err);
  }
});

// ── 2. State QAP Profiles & Upload-Any-State QAP Analyzer ───────
router.get('/qap-profiles', async (req, res, next) => {
  try {
    const { rows } = await query(
      'SELECT * FROM state_qap_profiles WHERE organization_id = $1 ORDER BY created_at DESC LIMIT 30',
      [req.organizationId]
    );
    res.json({ profiles: rows });
  } catch (err) {
    next(err);
  }
});

router.post('/qap-analyze', async (req, res, next) => {
  try {
    const { stateName, qapYear = 2026, sourceFilename = 'Uploaded QAP', qapText = '' } = req.body || {};
    if (!stateName || !String(qapText).trim()) {
      return res.status(400).json({ error: 'State name and QAP text/excerpt are required.' });
    }
    const text = String(qapText);

    // Deterministic regex extraction (instant baseline even without LLM key)
    const appCapMatch = text.match(/\$?([\d,.]+)\s*(?:million|M)\s*(?:per[- ]applicant|annual|9%|credit)?\s*(?:cap|limit)/i);
    const unitCapMatch = text.match(/\$?([\d,]{5,7})\s*(?:per[- ]unit|\/unit)\s*(?:cost)?\s*(?:cap|limit)/i);
    const devFeeMatch = text.match(/(\d{1,2}(?:\.\d+)?)\s*%\s*(?:developer\s*fee|dev\s*fee)/i);
    const bondCapMatch = text.match(/(\d{1,2})\s*%\s*(?:of\s*aggregate\s*basis|bond\s*cap)/i);

    let perApplicantCap = appCapMatch ? parseFloat(appCapMatch[1].replace(/,/g, '')) * 1_000_000 : 1_500_000;
    let perUnitCostCap = unitCapMatch ? parseFloat(unitCapMatch[1].replace(/,/g, '')) : 350_000;
    let devFeeCapPct = devFeeMatch ? parseFloat(devFeeMatch[1]) : 15.0;
    let bondCapPct = bondCapMatch ? parseFloat(bondCapMatch[1]) : 30.0;
    let basisBoostRules = /130%|basis\s*boost/i.test(text)
      ? '130% Basis Boost referenced in QAP (verify QCT/DDA, Opportunity Zone, or 30% developer-fee deferral criteria).'
      : 'Confirm state-specific 9% and 4% basis-boost rules with Housing Agency.';
    let deadlinesSummary = /june|july|august|september|october|november|december|january|february|march|april|may/i.test(text)
      ? 'Application round dates detected in QAP text — verify exact 9% competitive vs. rolling 4% bond submission windows.'
      : 'Verify annual 9% competitive deadline and rolling 4% tax-exempt bond schedule.';
    let scoringHighlights = [
      'Nonprofit / CDC Set-Aside & Development Experience threshold',
      'Deep Income Targeting (30%–50% AMI units) & Income Averaging points',
      'Cost Containment / Per-Unit Cost Cap compliance',
      'Transit Proximity, Opportunity Zone, & Local Soft-Money Commitment points',
    ];
    let rawAnalysisMd = `Deterministic QAP extraction completed for ${stateName} (${qapYear}).`;

    // Enhance with OpenRouter ZDR Reasoning Lane if OPENROUTER_API_KEY is configured
    const openRouterKey = (process.env.OPENROUTER_API_KEY || '').trim();
    if (openRouterKey) {
      const modelsChain = [LANES.reasoning.primary, LANES.reasoning.fallback, LANES.fast.primary];
      const llm = await callOpenRouterWithFailover({
        apiKey: openRouterKey,
        modelsChain,
        messages: [
          {
            role: 'system',
            content:
              'You are a senior LIHTC syndication & QAP analyst. Return ONLY valid JSON with keys: perApplicantCap (number), perUnitCostCap (number), devFeeCapPct (number), bondCapPct (number), basisBoostRules (string), deadlinesSummary (string), scoringHighlights (array of 4-6 short strings), summary (string).',
          },
          {
            role: 'user',
            content: `Analyze this ${stateName} ${qapYear} QAP excerpt:\n\n${text.slice(0, 24000)}`,
          },
        ],
      });
      if (llm.ok && llm.content) {
        try {
          const jsonStr = llm.content.replace(/^```json\s*/i, '').replace(/```$/i, '').trim();
          const parsed = JSON.parse(jsonStr);
          if (parsed.perApplicantCap) perApplicantCap = Number(parsed.perApplicantCap);
          if (parsed.perUnitCostCap) perUnitCostCap = Number(parsed.perUnitCostCap);
          if (parsed.devFeeCapPct) devFeeCapPct = Number(parsed.devFeeCapPct);
          if (parsed.bondCapPct) bondCapPct = Number(parsed.bondCapPct);
          if (parsed.basisBoostRules) basisBoostRules = String(parsed.basisBoostRules);
          if (parsed.deadlinesSummary) deadlinesSummary = String(parsed.deadlinesSummary);
          if (Array.isArray(parsed.scoringHighlights) && parsed.scoringHighlights.length) {
            scoringHighlights = parsed.scoringHighlights.map(String);
          }
          if (parsed.summary) rawAnalysisMd = String(parsed.summary);
        } catch {
          rawAnalysisMd = llm.content.slice(0, 1500);
        }
      }
    }

    const id = `qap_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const { rows } = await query(
      `INSERT INTO state_qap_profiles (
         id, organization_id, state_name, qap_year, source_filename,
         per_applicant_cap, per_unit_cost_cap, dev_fee_cap_pct, bond_cap_pct,
         basis_boost_rules, deadlines_summary, scoring_highlights, raw_analysis_md
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)
       RETURNING *`,
      [
        id,
        req.organizationId,
        String(stateName).trim(),
        Number(qapYear) || 2026,
        String(sourceFilename).trim(),
        perApplicantCap,
        perUnitCostCap,
        devFeeCapPct,
        bondCapPct,
        basisBoostRules,
        deadlinesSummary,
        JSON.stringify(scoringHighlights),
        rawAnalysisMd,
      ]
    );
    res.status(201).json({ profile: rows[0], usedOpenRouter: Boolean(openRouterKey) });
  } catch (err) {
    next(err);
  }
});

router.patch('/qap-profiles/:id', async (req, res, next) => {
  try {
    const {
      stateName,
      qapYear,
      perApplicantCap,
      perUnitCostCap,
      devFeeCapPct,
      bondCapPct,
      basisBoostRules,
      deadlinesSummary,
      scoringHighlights,
    } = req.body || {};

    const { rows } = await query(
      `UPDATE state_qap_profiles
       SET state_name = COALESCE($1, state_name),
           qap_year = COALESCE($2, qap_year),
           per_applicant_cap = COALESCE($3, per_applicant_cap),
           per_unit_cost_cap = COALESCE($4, per_unit_cost_cap),
           dev_fee_cap_pct = COALESCE($5, dev_fee_cap_pct),
           bond_cap_pct = COALESCE($6, bond_cap_pct),
           basis_boost_rules = COALESCE($7, basis_boost_rules),
           deadlines_summary = COALESCE($8, deadlines_summary),
           scoring_highlights = COALESCE($9, scoring_highlights)
       WHERE id = $10 AND organization_id = $11
       RETURNING *`,
      [
        stateName ? String(stateName).trim() : null,
        qapYear ? Number(qapYear) : null,
        perApplicantCap !== undefined ? Number(perApplicantCap) : null,
        perUnitCostCap !== undefined ? Number(perUnitCostCap) : null,
        devFeeCapPct !== undefined ? Number(devFeeCapPct) : null,
        bondCapPct !== undefined ? Number(bondCapPct) : null,
        basisBoostRules !== undefined ? String(basisBoostRules).trim() : null,
        deadlinesSummary !== undefined ? String(deadlinesSummary).trim() : null,
        Array.isArray(scoringHighlights) ? JSON.stringify(scoringHighlights) : null,
        req.params.id,
        req.organizationId,
      ]
    );
    if (rows.length === 0) return res.status(404).json({ error: 'QAP profile not found' });
    res.json({ profile: rows[0] });
  } catch (err) {
    next(err);
  }
});

// ── 3. Deterministic Multi-Funding Regulatory Conflict Detector ─
router.post('/conflicts', (req, res) => {
  const sources = Array.isArray(req.body?.sources) ? req.body.sources.map((s) => String(s).toUpperCase()) : [];
  const totalUnits = Number(req.body?.totalUnits || 204);
  const bondPct = Number(req.body?.bondPct || 28);
  const devFeePct = Number(req.body?.devFeePct || 15);

  const has = (k) => sources.includes(k);
  const conflicts = [];

  if ((has('HOME') || has('CDBG')) && totalUnits >= 12) {
    conflicts.push({
      severity: 'HIGH',
      rule: 'Federal Davis-Bacon Prevailing Wage Trigger',
      sources: [has('HOME') ? 'HOME' : null, has('CDBG') ? 'CDBG' : null].filter(Boolean),
      impact: `Layering HOME/CDBG on a ${totalUnits}-unit build (≥12 HOME-assisted or ≥8 CDBG units) triggers federal Davis-Bacon wages, typically increasing hard construction costs by 10%–18%.`,
      mitigation: 'Compare net soft-money award against hard-cost wage escalation, or use non-federal state Housing Trust Fund dollars instead.',
    });
  }

  if (has('FEDERAL_HTC') && (has('LIHTC_4') || has('LIHTC_9'))) {
    conflicts.push({
      severity: 'HIGH',
      rule: 'IRC §50(c) Historic Tax Credit Basis Reduction',
      sources: ['FEDERAL_HTC', has('LIHTC_4') ? 'LIHTC_4' : 'LIHTC_9'],
      impact: '100% of the 20% Federal Historic Tax Credit must be deducted from LIHTC Eligible Basis, reducing LIHTC equity unless modeled accurately.',
      mitigation: 'Enable the HTC pairing calculator in Feasibility Studio Tab 3 so LIHTC basis is auto-adjusted.',
    });
  }

  if (has('LIHTC_4') && bondPct < 25) {
    conflicts.push({
      severity: 'HIGH',
      rule: 'Post-2025 Federal 25% Tax-Exempt Bond Test Failure',
      sources: ['LIHTC_4'],
      impact: `Current bond ratio (${bondPct}%) is below the 25% aggregate-basis threshold required to unlock automatic 4% LIHTC credits.`,
      mitigation: 'Increase tax-exempt bond volume to at least 26%–28% of aggregate basis to leave a cost-overrun cushion.',
    });
  }

  if (has('LIHTC_4') && bondPct > 30) {
    conflicts.push({
      severity: 'MEDIUM',
      rule: 'State Private-Activity Bond Volume Cap (30% Ceiling)',
      sources: ['LIHTC_4'],
      impact: `Bond ratio (${bondPct}%) exceeds common 2026 state QAP bond caps (e.g., 30% of aggregate basis in Nevada).`,
      mitigation: 'Keep tax-exempt bonds between 26% and 30% and pair with taxable tail debt if additional construction loan proceeds are needed.',
    });
  }

  if (has('HOME_ARP') || has('HTF')) {
    conflicts.push({
      severity: 'MEDIUM',
      rule: '30-Year Deep Targeting & Qualifying Population Mandate',
      sources: [has('HOME_ARP') ? 'HOME_ARP' : null, has('HTF') ? 'HTF' : null].filter(Boolean),
      impact: 'HOME-ARP and National HTF require 30-year minimum affordability and deep ELI (≤30% AMI) / qualifying population set-asides.',
      mitigation: 'Pair ELI units with Project-Based Vouchers (PBVs) or an Operating Reserve so Year 1–15 DSCR stays ≥ 1.15x.',
    });
  }

  if (has('PBV') && (has('LIHTC_4') || has('LIHTC_9'))) {
    conflicts.push({
      severity: 'INFO',
      rule: 'HUD Subsidy Layering Review (SLR) Required',
      sources: ['PBV', has('LIHTC_4') ? 'LIHTC_4' : 'LIHTC_9'],
      impact: 'Combining Project-Based Vouchers with LIHTC triggers mandatory HUD/HCA Subsidy Layering Review prior to HAP contract execution.',
      mitigation: 'Submit SLR package early alongside QAP / bond application and cap developer fee at state SLR guidelines.',
    });
  }

  if (devFeePct > 15) {
    conflicts.push({
      severity: 'HIGH',
      rule: 'QAP Developer Fee Cap Exceeded (>15%)',
      sources: ['LIHTC'],
      impact: `Modeled developer fee (${devFeePct}%) exceeds the standard 15% QAP ceiling.`,
      mitigation: 'Cap developer fee at ≤15% of eligible basis excluding fee and land.',
    });
  }

  res.json({
    totalChecked: sources.length,
    conflictCount: conflicts.length,
    conflicts,
  });
});

// ── 4. Historical Actuals Benchmark Feedback Loop (Live PostgreSQL) ──
router.get('/historical-benchmarks', async (req, res, next) => {
  try {
    const { rows } = await query(
      `SELECT id, name, location, units, budget, status
       FROM projects
       WHERE organization_id = $1 AND units > 0 AND budget > 0
       ORDER BY created_at DESC
       LIMIT 25`,
      [req.organizationId]
    );
    const count = rows.length;
    const totalUnits = rows.reduce((s, r) => s + Number(r.units || 0), 0);
    const totalBudget = rows.reduce((s, r) => s + Number(r.budget || 0), 0);
    const avgCostPerUnit = totalUnits > 0 ? Math.round(totalBudget / totalUnits) : 0;
    const estHardPsf = avgCostPerUnit > 0 ? Math.round((avgCostPerUnit * 0.62) / 840) : 0;
    res.json({
      projectCount: count,
      totalUnits,
      totalBudget,
      avgCostPerUnit,
      estHardPsf,
      projects: rows.map((r) => ({
        id: r.id,
        name: r.name,
        location: r.location,
        units: Number(r.units),
        budget: Number(r.budget),
        costPerUnit: Math.round(Number(r.budget) / Math.max(1, Number(r.units))),
        status: r.status,
      })),
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
