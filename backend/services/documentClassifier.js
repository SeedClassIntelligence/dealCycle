// ══════════════════════════════════════════════════════════════
// services/documentClassifier.js
// Deterministic Smart Intake Classifier (Rabbet + Jet.Build Pattern)
// Extracts discipline, drawing sheet number, revision label, category,
// existing-sheet revision match, and open obligation match.
// ══════════════════════════════════════════════════════════════

const path = require('path');

const DISCIPLINE_PREFIX_MAP = {
  A: 'ARCHITECTURAL',
  C: 'CIVIL',
  S: 'STRUCTURAL',
  M: 'MEP',
  E: 'MEP',
  P: 'MEP',
  FP: 'MEP',
  L: 'LANDSCAPE',
  G: 'GENERAL',
};

function extractSheetInfo(filename) {
  const base = path.basename(filename, path.extname(filename));
  // Match standard AIA/CAD sheet codes like A-101, C-201, FP-102, S100, A1.01
  const match = base.match(/(?:^|[^A-Z0-9])(FP|[ACSMELPG])[-_.]?(\d{2,3}(?:\.\d{1,2})?)(?:[^0-9]|$)/i);
  if (!match) return { sheetNumber: null, discipline: null };

  const prefix = match[1].toUpperCase();
  const num = match[2];
  const sheetNumber = `${prefix}-${num}`;
  const discipline = DISCIPLINE_PREFIX_MAP[prefix] || 'GENERAL';
  return { sheetNumber, discipline };
}

function extractRevisionLabel(filename) {
  const base = path.basename(filename, path.extname(filename));
  const revMatch = base.match(/(?:^|[^A-Z0-9])(?:rev|r|v)[-_.\s]?(\d{1,2})(?:[^0-9]|$)/i);
  if (revMatch) {
    return `Rev ${Number(revMatch[1])}`;
  }
  return null;
}

function classifyDocument(filename, existingAssets = [], openObligations = []) {
  const ext = path.extname(String(filename || '')).toLowerCase();
  const lower = String(filename || '').toLowerCase();
  const baseName = path.basename(String(filename || ''), ext);
  const { sheetNumber, discipline: sheetDiscipline } = extractSheetInfo(filename);
  let revisionLabel = extractRevisionLabel(filename);

  let category = 'GENERAL';
  let discipline = sheetDiscipline || 'GENERAL';
  let confidence = 0.70;
  const reasons = [];

  // 1. Category detection (ordered from most specific to general)
  if (/lien[\s_-]*waiver/i.test(lower)) {
    category = 'LIEN_WAIVER';
    confidence = 0.96;
    reasons.push('Matched lien waiver naming');
  } else if (/pay[\s_-]*app|g702|g703|draw[\s_-]*\d|invoice/i.test(lower)) {
    category = 'PAY_APP';
    confidence = 0.95;
    reasons.push('Matched pay application / draw package naming');
  } else if (/alta|survey|topo|boundary/i.test(lower)) {
    category = 'SURVEY';
    discipline = discipline === 'GENERAL' ? 'CIVIL' : discipline;
    confidence = 0.95;
    reasons.push('Matched land / ALTA survey naming');
  } else if (/phase[\s_-]*(i|1|ii|2)|environ|esa|geotech|soil/i.test(lower)) {
    category = 'ENVIRONMENTAL';
    confidence = 0.93;
    reasons.push('Matched environmental / geotech report naming');
  } else if (/title|commitment|deed|vesting/i.test(lower)) {
    category = 'TITLE_COMMITMENT';
    confidence = 0.92;
    reasons.push('Matched title / deed naming');
  } else if (/pro[\s_-]*forma|underwrit|budget|rent[\s_-]*roll|sources[\s_-]*uses/i.test(lower) || ['.xlsx', '.xls', '.csv'].includes(ext)) {
    category = 'PRO_FORMA';
    confidence = 0.90;
    reasons.push('Matched financial / pro forma model');
  } else if (/permit|zoning|entitlement|approval|variance/i.test(lower)) {
    category = 'PERMIT';
    confidence = 0.90;
    reasons.push('Matched permit / zoning naming');
  } else if (/site[\s_-]*plan|grading|plat/i.test(lower)) {
    category = 'SITE_PLAN';
    discipline = discipline === 'GENERAL' ? 'CIVIL' : discipline;
    confidence = 0.93;
    reasons.push('Matched site plan / grading naming');
  } else if (/schematic|concept|massing|elevation/i.test(lower)) {
    category = 'SCHEMATIC';
    discipline = discipline === 'GENERAL' ? 'ARCHITECTURAL' : discipline;
    confidence = 0.91;
    reasons.push('Matched schematic / architectural concept');
  } else if (sheetNumber || ['.dwg', '.dxf', '.rvt', '.cad'].includes(ext) || /floor[\s_-]*plan|blueprint|drawing|arch/i.test(lower)) {
    category = 'BLUEPRINT';
    discipline = discipline === 'GENERAL' ? 'ARCHITECTURAL' : discipline;
    confidence = 0.95;
    reasons.push(sheetNumber ? `Detected drawing sheet ${sheetNumber}` : 'Matched CAD / blueprint drawing');
  }

  if (sheetNumber && !reasons.some(r => r.includes(sheetNumber))) {
    reasons.push(`Detected ${discipline} sheet ${sheetNumber}`);
  }

  // 2. Existing asset revision match (by sheet_number first, then normalized title)
  let targetAsset = null;
  if (sheetNumber) {
    targetAsset = existingAssets.find(
      a => a.sheet_number && a.sheet_number.toUpperCase() === sheetNumber.toUpperCase()
    ) || null;
  }
  if (!targetAsset) {
    const cleanBase = baseName
      .replace(/(?:^|[^A-Z0-9])(?:rev|r|v)[-_.\s]?\d{1,2}/ig, '')
      .replace(/[^a-z0-9]+/ig, ' ')
      .trim()
      .toLowerCase();
    if (cleanBase.length >= 4) {
      targetAsset = existingAssets.find(a => {
        const assetClean = String(a.title || '')
          .replace(/(?:^|[^A-Z0-9])(?:rev|r|v)[-_.\s]?\d{1,2}/ig, '')
          .replace(/[^a-z0-9]+/ig, ' ')
          .trim()
          .toLowerCase();
        return assetClean && assetClean === cleanBase;
      }) || null;
    }
  }

  if (targetAsset) {
    const nextNum = Number(targetAsset.version_count || 1) + 1;
    if (!revisionLabel) {
      revisionLabel = `Rev ${nextNum}`;
    }
    reasons.push(`Matches existing "${targetAsset.title}" → suggested as ${revisionLabel}`);
    confidence = Math.max(confidence, 0.95);
  } else if (!revisionLabel) {
    revisionLabel = 'Rev 1';
  }

  // 3. Open obligation match (keyword overlap against deliverable + party_type)
  let matchedObligation = null;
  let bestScore = 0;
  const fileTokens = new Set(
    lower.replace(/[^a-z0-9]+/g, ' ').split(' ').filter(t => t.length >= 3)
  );
  // Add semantic category aliases
  if (category === 'SURVEY') { fileTokens.add('survey'); fileTokens.add('alta'); }
  if (category === 'ENVIRONMENTAL') { fileTokens.add('environmental'); fileTokens.add('phase'); }
  if (category === 'TITLE_COMMITMENT') { fileTokens.add('title'); fileTokens.add('commitment'); }
  if (category === 'PERMIT') { fileTokens.add('permit'); fileTokens.add('zoning'); }
  if (category === 'SCHEMATIC' || category === 'BLUEPRINT') { fileTokens.add('schematic'); fileTokens.add('architect'); fileTokens.add('drawings'); }

  for (const obl of openObligations) {
    const text = `${obl.deliverable || ''} ${obl.party_type || ''}`.toLowerCase();
    const oblTokens = text.replace(/[^a-z0-9]+/g, ' ').split(' ').filter(t => t.length >= 4);
    let score = 0;
    for (const tok of oblTokens) {
      if (fileTokens.has(tok)) score += 1;
    }
    if (score > bestScore) {
      bestScore = score;
      matchedObligation = obl;
    }
  }

  if (matchedObligation && bestScore >= 1) {
    reasons.push(`Matches open obligation: "${matchedObligation.deliverable}"`);
  } else {
    matchedObligation = null;
  }

  const cleanTitle = baseName
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  return {
    suggestedCategory: category,
    suggestedDiscipline: discipline,
    suggestedSheetNumber: sheetNumber,
    suggestedRevisionLabel: revisionLabel,
    suggestedTitle: targetAsset ? targetAsset.title : (cleanTitle || filename),
    suggestedTargetAssetId: targetAsset ? targetAsset.id : null,
    suggestedObligationId: matchedObligation ? matchedObligation.id : null,
    confidence: Number(confidence.toFixed(2)),
    reason: reasons.join(' · ') || 'General project document',
  };
}

module.exports = {
  classifyDocument,
  extractSheetInfo,
  extractRevisionLabel,
};
