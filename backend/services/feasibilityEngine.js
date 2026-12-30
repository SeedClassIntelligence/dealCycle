// ══════════════════════════════════════════════════════════════
// services/feasibilityEngine.js
// Deterministic LIHTC Feasibility Studio Calculator,
// 20+ Point Completeness Audit, and Hard-Veto Gate Engine
// ══════════════════════════════════════════════════════════════

const DEFAULTS = {
  sf1: 598,
  sf2: 884,
  baseUnitsForLandProration: 204,
  hardPSF: 190,
  land: 0,
  sitePerUnit: 20000,
  grossFactor: 1.15,
  hardCont: 0.05,
  aePct: 0.05,
  feesPerUnit: 14000,
  feeReimb: 0.10,
  miscPct: 0.06,
  finPct: 0.12,
  reservePerUnit: 5000,
  devFeePct: 0.15,
  price: 0.82,
  creditRate: 0.04,
  nonElig: 0.04,
  boost: false,
  rate: 0.06,
  amort: 35,
  dscr: 1.15,
  defPct: 0.50,
  otherSources: 0,
  annualCreditCap: null,
  ami: 94900,
  ua1: 90,
  ua2: 120,
  marketRent1: 1325,
  marketRent2: 1640,
  vacancy: 0.07,
  otherIncome: 25,
  opexPerUnit: 4700,
  tax: 1100,
  taxEx: true,
  tiers: [{ amiPct: 60, share: 1.0, isMarket: false }],
};

function roundDollar(val) {
  return Math.round(Number(val));
}

function validateInputs(raw) {
  if (!raw || typeof raw !== 'object') {
    return ['inputs object is required'];
  }
  const errors = [];
  const n1 = Number(raw.n1 ?? 0);
  const n2 = Number(raw.n2 ?? 0);
  if (!Number.isFinite(n1) || n1 < 0) errors.push('n1 must be >= 0');
  if (!Number.isFinite(n2) || n2 < 0) errors.push('n2 must be >= 0');
  if (n1 + n2 <= 0) errors.push('total units (n1 + n2) must be > 0');

  const nonNegFields = ['hardPSF', 'land', 'sitePerUnit', 'feesPerUnit', 'reservePerUnit', 'opexPerUnit', 'tax', 'price', 'creditRate', 'rate', 'amort', 'dscr'];
  for (const f of nonNegFields) {
    if (raw[f] !== undefined && (!Number.isFinite(Number(raw[f])) || Number(raw[f]) < 0)) {
      errors.push(`${f} must be a non-negative number`);
    }
  }
  if (raw.dscr !== undefined && Number(raw.dscr) <= 0) errors.push('dscr must be > 0');
  if (raw.amort !== undefined && Number(raw.amort) <= 0) errors.push('amort must be > 0');
  return errors;
}

/**
 * Deterministic Feasibility Studio calculation matching Bruce Street golden spec.
 */
function calculateFeasibility(rawInputs, committedOtherSourcesOverride = null) {
  const errors = validateInputs(rawInputs);
  if (errors.length > 0) {
    const err = new Error(`Invalid underwriting inputs: ${errors.join('; ')}`);
    err.status = 400;
    throw err;
  }

  const inp = { ...DEFAULTS, ...rawInputs };
  const n1 = Number(inp.n1);
  const n2 = Number(inp.n2);
  const N = n1 + n2;

  // 1. Uses of Funds
  const nsf = n1 * Number(inp.sf1) + n2 * Number(inp.sf2);
  const gsf = nsf * Number(inp.grossFactor);
  const vertical = gsf * Number(inp.hardPSF);
  const site = Number(inp.sitePerUnit) * N;
  const hardSub = vertical + site;
  const hard = hardSub * (1 + Number(inp.hardCont));
  const ae = hard * Number(inp.aePct);
  const feesGross = Number(inp.feesPerUnit) * N;
  const fees = feesGross * (1 - Number(inp.feeReimb));
  const misc = hard * Number(inp.miscPct);
  const preFin = hard + ae + fees + misc;
  const fin = preFin * Number(inp.finPct);
  const res = Number(inp.reservePerUnit) * N;
  const land = Number(inp.land) * (N / Number(inp.baseUnitsForLandProration || N));
  const preFee = land + hard + ae + fees + misc + fin + res;
  const devFee = preFee * Number(inp.devFeePct);
  const tdc = preFee + devFee;
  const devFeeWithin15Cap = devFee <= 0.15 * preFee + 0.01;

  // 2. Credits & Equity
  const tiers = Array.isArray(inp.tiers) && inp.tiers.length > 0 ? inp.tiers : DEFAULTS.tiers;
  const appFrac = tiers.reduce((acc, t) => acc + (t.isMarket ? 0 : Number(t.share || 0)), 0);
  const eligibleBasis = tdc - land - res - tdc * Number(inp.nonElig);
  const boostFactor = inp.boost ? 1.3 : 1.0;
  const creditsBeforeCap = eligibleBasis * boostFactor * appFrac * Number(inp.creditRate);
  const annualCap = inp.annualCreditCap !== null && inp.annualCreditCap !== undefined ? Number(inp.annualCreditCap) : null;
  const credits = annualCap !== null ? Math.min(creditsBeforeCap, annualCap) : creditsBeforeCap;
  const equity = credits * 10 * Number(inp.price);

  // 3. Income, OpEx & Debt Sizing
  let gpr = 0;
  for (const t of tiers) {
    const share = Number(t.share || 0);
    let r1;
    let r2;
    if (t.isMarket) {
      r1 = Number(inp.marketRent1);
      r2 = Number(inp.marketRent2);
    } else {
      const amiPct = Number(t.amiPct) / 100;
      r1 = (Number(inp.ami) * 0.75 * amiPct * 0.30) / 12 - Number(inp.ua1);
      r2 = (Number(inp.ami) * 0.90 * amiPct * 0.30) / 12 - Number(inp.ua2);
    }
    gpr += (n1 * share * r1 + n2 * share * r2) * 12;
  }

  const egi = gpr * (1 - Number(inp.vacancy)) + N * Number(inp.otherIncome) * 12;
  const taxPer = Number(inp.tax) * (1 - (inp.taxEx ? appFrac : 0));
  const opex = N * (Number(inp.opexPerUnit) + taxPer);
  const noi = egi - opex;

  const monthlyRate = Number(inp.rate) / 12;
  const numPayments = Number(inp.amort) * 12;
  const k = monthlyRate === 0
    ? 1 / Number(inp.amort)
    : (12 * monthlyRate) / (1 - Math.pow(1 + monthlyRate, -numPayments));
  const debt = Math.max(0, noi / Number(inp.dscr) / k);

  // 4. Gap & Bond Tests
  const otherSources = Number(inp.otherSources || 0);
  const gap = tdc - equity - debt - otherSources;
  const defCap = devFee * Number(inp.defPct);
  const gapAfter = gap - defCap;

  const committedOther = committedOtherSourcesOverride !== null
    ? Number(committedOtherSourcesOverride)
    : otherSources;
  const gapCommittedOnly = tdc - equity - debt - committedOther;
  const gapAfterCommittedOnly = gapCommittedOnly - defCap;

  const aggBasis = tdc - res;
  const bondTest25Min = 0.25 * aggBasis;
  const bondCap30Max = 0.30 * aggBasis;

  return {
    units: N,
    nsf: roundDollar(nsf),
    gsf: roundDollar(gsf),
    vertical: roundDollar(vertical),
    site: roundDollar(site),
    hard: roundDollar(hard),
    ae: roundDollar(ae),
    fees: roundDollar(fees),
    misc: roundDollar(misc),
    fin: roundDollar(fin),
    res: roundDollar(res),
    land: roundDollar(land),
    preFee: roundDollar(preFee),
    devFee: roundDollar(devFee),
    devFeeWithin15Cap,
    tdc: roundDollar(tdc),
    tdcPerUnit: roundDollar(tdc / N),
    appFrac,
    eligibleBasis: roundDollar(eligibleBasis),
    creditsBeforeCap: roundDollar(creditsBeforeCap),
    credits: roundDollar(credits),
    equity: roundDollar(equity),
    gpr: roundDollar(gpr),
    egi: roundDollar(egi),
    opex: roundDollar(opex),
    noi: roundDollar(noi),
    debt: roundDollar(debt),
    defCap: roundDollar(defCap),
    gap: roundDollar(gap),
    gapAfter: roundDollar(gapAfter),
    gapAfterCommittedOnly: roundDollar(gapAfterCommittedOnly),
    aggBasis: roundDollar(aggBasis),
    bondTest25Min: roundDollar(bondTest25Min),
    bondCap30Max: roundDollar(bondCap30Max),
  };
}

/**
 * Mandatory 20+ Point Completeness Audit (Section 7 — the "AI misses things" fix).
 * Blocks submission if any required item is missing or out of range.
 */
function runCompletenessAudit(inputs = {}, metadata = {}, results = null, sources = []) {
  const missingItems = [];
  const warnings = [];

  const requiredMetadata = [
    ['hardCostSource', 'Hard cost basis and source'],
    ['landBasisSource', 'Land cost / acquisition basis source'],
    ['siteWorkBasis', 'Site work estimate basis'],
    ['softCostScheduleSource', 'Soft costs and fee schedule source'],
    ['replacementReservePerUnit', 'Replacement reserve per unit'],
    ['taxExemptionBasis', 'Real estate taxes and exemption basis'],
    ['insuranceQuoteSource', 'Insurance quote source'],
    ['utilityAllowanceSource', 'Utility allowance schedule source'],
    ['managementFeePct', 'Property management fee percentage'],
    ['rentLimitYear', 'HUD rent limits year'],
    ['creditPriceSource', 'Syndicator credit price source'],
    ['loanTermsSource', 'Permanent loan terms source'],
    ['siteControlStatus', 'Site control status'],
    ['qctDdaSource', 'QCT/DDA basis boost verification source'],
  ];

  for (const [key, label] of requiredMetadata) {
    const val = metadata[key];
    if (val === undefined || val === null || val === '') {
      missingItems.push({ field: key, label });
    }
  }

  const requiredInputs = [
    ['hardPSF', 'Hard cost per gross SF'],
    ['reservePerUnit', 'Operating / debt reserves per unit'],
    ['vacancy', 'Vacancy assumption'],
    ['opexPerUnit', 'Operating expense per unit'],
    ['devFeePct', 'Developer fee percentage'],
    ['dscr', 'Debt Service Coverage Ratio (DSCR)'],
  ];

  for (const [key, label] of requiredInputs) {
    if (inputs[key] === undefined || inputs[key] === null) {
      missingItems.push({ field: key, label });
    }
  }

  if (results && !results.devFeeWithin15Cap) {
    missingItems.push({ field: 'devFeePct', label: 'Developer fee exceeds 15% cap' });
  }

  const uncommittedSources = (sources || []).filter(s => s.status !== 'COMMITTED' && s.status !== 'FUNDED');
  if (uncommittedSources.length > 0) {
    warnings.push(`${uncommittedSources.length} uncommitted gap source(s) excluded from committed-only gap calculation (NV Sec 6.6).`);
  }

  return {
    complete: missingItems.length === 0,
    checkedCount: requiredMetadata.length + requiredInputs.length + 2,
    missingItems,
    warnings,
  };
}

/**
 * Policy & Gate Engine (DI-2).
 * Evaluates an opportunity against an active versioned tenant policy.
 * Hard vetoes ALWAYS force FAIL — a weighted score can NEVER override a hard veto.
 */
function evaluateGate({ gateCode, policyVersion, inputs, metadata = {}, results }) {
  const rules = (policyVersion && policyVersion.rules_json) || {};
  const rulesPassed = [];
  const rulesFailed = [];
  const warnings = [];
  const hardVetoes = [];
  const missingInformation = [];

  // 1. Tenant scale floor check (configurable — never hard-coded to KG!)
  if (rules.minUnitsFloor !== undefined) {
    if (results.units >= Number(rules.minUnitsFloor)) {
      rulesPassed.push(`Unit count (${results.units}) meets tenant floor (${rules.minUnitsFloor})`);
    } else {
      rulesFailed.push(`Unit count (${results.units}) is below tenant floor (${rules.minUnitsFloor})`);
      warnings.push(`Sub-scale warning: ${results.units} < ${rules.minUnitsFloor} units.`);
    }
  }

  // 2. Developer fee cap — HARD VETO
  if (rules.devFeeMaxPct !== undefined) {
    const maxPct = Number(rules.devFeeMaxPct) > 1 ? Number(rules.devFeeMaxPct) / 100 : Number(rules.devFeeMaxPct);
    if (Number(inputs.devFeePct) <= maxPct + 0.0001) {
      rulesPassed.push(`Developer fee (${(Number(inputs.devFeePct) * 100).toFixed(1)}%) within cap (${(maxPct * 100).toFixed(1)}%)`);
    } else {
      const msg = `HARD VETO: Developer fee (${(Number(inputs.devFeePct) * 100).toFixed(1)}%) exceeds policy cap (${(maxPct * 100).toFixed(1)}%)`;
      rulesFailed.push(msg);
      hardVetoes.push(msg);
    }
  }

  // 3. Annual 9% credit cap check
  if (rules.credit9CapAnnual !== undefined && Number(inputs.creditRate) >= 0.08) {
    if (results.credits <= Number(rules.credit9CapAnnual)) {
      rulesPassed.push(`Annual 9% credits within cap ($${Number(rules.credit9CapAnnual).toLocaleString()})`);
    } else {
      const msg = `HARD VETO: Annual 9% credits exceed cap ($${Number(rules.credit9CapAnnual).toLocaleString()})`;
      rulesFailed.push(msg);
      hardVetoes.push(msg);
    }
  }

  // Determine final status: hard vetoes ALWAYS force FAIL regardless of any score!
  let status = 'PASS';
  if (hardVetoes.length > 0) {
    status = 'FAIL';
  } else if (missingInformation.length > 0) {
    status = 'INFORMATION_REQUIRED';
  } else if (rulesFailed.length > 0) {
    status = 'CONDITIONAL';
  }

  return {
    gateCode,
    policyVersionId: policyVersion ? policyVersion.id : null,
    status,
    rulesPassed,
    rulesFailed,
    warnings,
    missingInformation,
    hardVetoes,
  };
}

module.exports = {
  DEFAULTS,
  calculateFeasibility,
  runCompletenessAudit,
  evaluateGate,
};
