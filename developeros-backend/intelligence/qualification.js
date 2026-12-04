// ══════════════════════════════════════════════════════════════
// intelligence/qualification.js — DEVOS-DI-2 policy screening (pure)
//
// Applies a tenant's published policy to the inputs in force at an explicit
// asOf instant. No I/O, no clock: the same inputs give a deep-equal result.
// The platform contributes grammar and evaluation rules only — every
// criterion, threshold and operand comes from tenant policy data.
//
// Contract: docs/DEVOS-DI2-ACCEPTANCE-CONTRACT.md §2–§3, §6–§7, with the
// founder-accepted defaults:
//   A1  a NOT_APPLICABLE input satisfies a criterion only when that criterion
//       has allowNotApplicable; otherwise UNKNOWN / NOT_APPLICABLE_NOT_PERMITTED
//       (every criterion kind).
//   A2  stored values are never trusted for type: an operator that cannot
//       apply gives UNKNOWN / TYPE_MISMATCH.
//   A3  property.* reads the location-evidence snapshot effective at asOf; a
//       null field is UNKNOWN; no fallback to the current Property record.
//   A4  Gate 0 is computed from the site-fact versions in force at asOf; the
//       two opportunity-level requirements read the current Opportunity.
// ══════════════════════════════════════════════════════════════

const crypto = require('crypto');
const readiness = require('./readiness');

const OUTCOMES = ['GO', 'CONDITIONAL_GO', 'WATCH', 'HOLD', 'NO_GO', 'INFORMATION_REQUIRED'];
const KINDS = ['HARD_VETO', 'HOLD', 'WATCH', 'CONDITION'];
const OPERATORS = ['eq', 'neq', 'in', 'not_in', 'gt', 'gte', 'lt', 'lte', 'between'];
const NUMERIC_OPERATORS = new Set(['gt', 'gte', 'lt', 'lte']);
// DI-1 site-fact vocabulary (migration 006).
const SITE_FACT_KEYS = ['apn', 'ownership', 'lot_area_sqft', 'acquisition_basis', 'acquisition_structure', 'current_use',
  'zoning', 'future_land_use', 'overlays', 'density_du_per_acre', 'far', 'height_limit_ft', 'setbacks', 'parking', 'utilities',
  'access', 'easements', 'flood_zone', 'environmental', 'demolition', 'entitlement_path', 'known_constraints'];
// Candidate attribute vocabulary (contract §2.1).
const CANDIDATE_ATTRIBUTES = {
  proposed_units: 'integer', affordable_units: 'integer', proposed_stories: 'integer',
  product_type: 'string', development_type: 'string', target_population: 'string',
};
const LOCATION_FIELDS = { city: 'city', region: 'region', postal_code: 'postalCode', country: 'country' };
const SUBJECTS = [
  ...SITE_FACT_KEYS.map(k => `site.${k}`),
  ...Object.keys(CANDIDATE_ATTRIBUTES).map(k => `candidate.${k}`),
  ...Object.keys(LOCATION_FIELDS).map(k => `property.${k}`),
];
const SUBJECT_SET = new Set(SUBJECTS);
const KEY_PATTERN = /^[a-z0-9_.-]{1,64}$/;
const MAX_CRITERIA = 100;

const isNumber = v => typeof v === 'number' && Number.isFinite(v);
const isScalar = v => typeof v === 'string' || isNumber(v);

// ── grammar (contract §2.2) ─────────────────────────────────────────────────
// Returns an error string, or null when the criteria set is valid.
function criteriaError(criteria) {
  if (!Array.isArray(criteria)) return 'criteria must be an array';
  if (criteria.length < 1 || criteria.length > MAX_CRITERIA) return `a policy version holds 1–${MAX_CRITERIA} criteria`;
  const keys = new Set();
  for (let i = 0; i < criteria.length; i++) {
    const c = criteria[i];
    const at = `criteria[${i}]`;
    if (!c || typeof c !== 'object' || Array.isArray(c)) return `${at} must be an object`;
    if (typeof c.key !== 'string' || !KEY_PATTERN.test(c.key)) return `${at}.key must match ${KEY_PATTERN}`;
    if (keys.has(c.key)) return `${at}.key "${c.key}" is duplicated`;
    keys.add(c.key);
    if (typeof c.label !== 'string' || !c.label.trim()) return `${at}.label is required`;
    if (!KINDS.includes(c.kind)) return `${at}.kind must be one of ${KINDS.join(', ')}`;
    if (!SUBJECT_SET.has(c.subject)) return `${at}.subject "${c.subject}" is not a known site fact, candidate attribute or location field`;
    if (!OPERATORS.includes(c.operator)) return `${at}.operator must be one of ${OPERATORS.join(', ')}`;
    const e = operandError(c.operator, c.operand);
    if (e) return `${at}.operand ${e}`;
    if (c.rationale !== undefined && c.rationale !== null && typeof c.rationale !== 'string') return `${at}.rationale must be a string`;
    if (c.allowNotApplicable !== undefined && typeof c.allowNotApplicable !== 'boolean') return `${at}.allowNotApplicable must be true or false`;
  }
  return null;
}

function operandError(operator, operand) {
  if (operator === 'in' || operator === 'not_in') {
    if (!Array.isArray(operand) || !operand.length) return 'must be a non-empty array';
    if (!operand.every(isScalar)) return 'must contain only strings or numbers';
    return null;
  }
  if (operator === 'between') {
    if (!Array.isArray(operand) || operand.length !== 2 || !operand.every(isNumber)) return 'must be [min, max] numbers';
    if (operand[0] > operand[1]) return 'must have min ≤ max';
    return null;
  }
  if (NUMERIC_OPERATORS.has(operator)) return isNumber(operand) ? null : 'must be a number';
  return isScalar(operand) ? null : 'must be a string or a number';
}

// Canonical stored/returned criterion shape (key order is part of the hash).
function normalizeCriterion(c) {
  return {
    key: c.key, label: c.label.trim(), kind: c.kind, subject: c.subject, operator: c.operator, operand: c.operand,
    rationale: typeof c.rationale === 'string' && c.rationale.trim() ? c.rationale.trim() : null,
    allowNotApplicable: c.allowNotApplicable === true,
  };
}

// Contract §6: SHA-256 over the canonical criteria, in position order.
function contentHash(criteria) {
  const canonical = criteria.map(c => ({
    allowNotApplicable: c.allowNotApplicable === true, key: c.key, kind: c.kind, label: c.label,
    operand: c.operand, operator: c.operator, rationale: c.rationale ?? null, subject: c.subject,
  }));
  return crypto.createHash('sha256').update(JSON.stringify(canonical), 'utf8').digest('hex');
}

// ── evaluation (contract §3) ────────────────────────────────────────────────
// Applies an operator to a KNOWN value. Returns true/false, or null when the
// operator cannot apply to the value's type (TYPE_MISMATCH).
function apply(operator, operand, value) {
  switch (operator) {
    case 'eq':
    case 'neq': {
      if (!isScalar(value) || typeof value !== typeof operand) return null;
      return operator === 'eq' ? value === operand : value !== operand;
    }
    case 'in':
    case 'not_in': {
      if (!isScalar(value) || !operand.some(o => typeof o === typeof value)) return null;
      const found = operand.includes(value);
      return operator === 'in' ? found : !found;
    }
    case 'gt': return isNumber(value) ? value > operand : null;
    case 'gte': return isNumber(value) ? value >= operand : null;
    case 'lt': return isNumber(value) ? value < operand : null;
    case 'lte': return isNumber(value) ? value <= operand : null;
    case 'between': return isNumber(value) ? value >= operand[0] && value <= operand[1] : null;
    default: return null;
  }
}

// inputs: { siteFacts: Map<key,row>, attributes: Map<key,row>, location: row|null }
// Rows carry { value, value_status, version } (location: { city, region, postal_code, country, version }).
function observe(subject, inputs) {
  const [root, key] = subject.split(/\.(.+)/);
  if (root === 'property') {
    const loc = inputs.location;
    if (!loc) return null;
    const value = loc[key];
    return value === null || value === undefined
      ? { value: null, status: 'UNKNOWN', version: loc.version }
      : { value, status: 'KNOWN', version: loc.version };
  }
  const row = (root === 'site' ? inputs.siteFacts : inputs.attributes).get(key);
  return row ? { value: row.value, status: row.value_status, version: row.version } : null;
}

function evaluateCriterion(c, inputs) {
  const observed = observe(c.subject, inputs);
  const out = {
    key: c.key, kind: c.kind, subject: c.subject, operator: c.operator, operand: c.operand,
    allowNotApplicable: c.allowNotApplicable === true, observed,
  };
  const unknown = reason => Object.assign(out, { result: 'UNKNOWN', reason });
  if (!observed) return unknown('MISSING');
  if (observed.status === 'UNKNOWN') return unknown('UNKNOWN');
  if (observed.status === 'NOT_APPLICABLE') {
    return out.allowNotApplicable ? Object.assign(out, { result: 'NOT_APPLICABLE' }) : unknown('NOT_APPLICABLE_NOT_PERMITTED');
  }
  const passed = apply(c.operator, c.operand, observed.value);
  if (passed === null) return unknown('TYPE_MISMATCH');
  return Object.assign(out, { result: passed ? 'PASS' : 'FAIL' });
}

function decide(gate0Status, results) {
  const failed = kind => results.some(r => r.kind === kind && r.result === 'FAIL');
  if (gate0Status !== 'READY_FOR_QUALIFICATION') return 'INFORMATION_REQUIRED';
  if (failed('HARD_VETO')) return 'NO_GO';
  if (results.some(r => r.result === 'UNKNOWN')) return 'INFORMATION_REQUIRED';
  if (failed('HOLD')) return 'HOLD';
  if (failed('WATCH')) return 'WATCH';
  if (failed('CONDITION')) return 'CONDITIONAL_GO';
  return 'GO';
}

// opportunity: current DI-1 row; policy: { profileId, versionId, version, contentHash, criteria }
// inputs: values in force at asOf (see observe). asOf: ISO string.
function evaluate({ organizationId, opportunity, policy, asOf, inputs }) {
  const g = readiness.assess(opportunity, inputs.siteFacts);
  const criteria = policy.criteria.map(c => evaluateCriterion(c, inputs));
  const sortedVersions = m => Object.fromEntries([...m.entries()].sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, r]) => [k, r.version]));
  return {
    organizationId,
    opportunityId: opportunity.id,
    policyProfileId: policy.profileId,
    policyVersionId: policy.versionId,
    policyVersion: policy.version,
    policyContentHash: policy.contentHash,
    asOf,
    outcome: decide(g.status, criteria),
    authority: 'POLICY_SCREEN',
    runPrecondition: { lifecycleStatus: opportunity.status, satisfied: opportunity.status === 'READY_FOR_QUALIFICATION' },
    gate0: { basis: 'SITE_FACTS_AS_OF', asOf, status: g.status, missing: g.missing },
    criteria,
    conditions: criteria.filter(c => c.kind === 'CONDITION' && c.result === 'FAIL').map(c => c.key),
    inputs: {
      locationEvidence: inputs.location
        ? { id: inputs.location.id, version: inputs.location.version, recordedAt: new Date(inputs.location.recorded_at).toISOString() }
        : null,
      siteFacts: sortedVersions(inputs.siteFacts),
      candidateAttributes: sortedVersions(inputs.attributes),
    },
  };
}

module.exports = {
  OUTCOMES, KINDS, OPERATORS, SUBJECTS, SITE_FACT_KEYS, CANDIDATE_ATTRIBUTES, LOCATION_FIELDS, MAX_CRITERIA,
  criteriaError, normalizeCriterion, contentHash, apply, evaluateCriterion, decide, evaluate,
};
