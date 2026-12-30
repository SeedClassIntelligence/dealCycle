// Optional per-organization underwriting criteria (no forced minimum or maximum cap)
export interface TenantCriteria {
  minUnits: number | null; // null = no minimum enforced (any deal size welcome)
  targetDscr: number;
  maxDevFeePct: number;
}

const STORAGE_KEY = 'dealcycle_tenant_criteria_v2';

export const DEFAULT_TENANT_CRITERIA: TenantCriteria = {
  minUnits: null,
  targetDscr: 1.2,
  maxDevFeePct: 15,
};

export function loadTenantCriteria(): TenantCriteria {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_TENANT_CRITERIA };
    const parsed = JSON.parse(raw);
    const minRaw = parsed.minUnits;
    const minUnits =
      minRaw === null || minRaw === '' || Number(minRaw) <= 0
        ? null
        : Number(minRaw);
    return {
      minUnits: minUnits !== null && Number.isFinite(minUnits) ? minUnits : null,
      targetDscr:
        Number.isFinite(Number(parsed.targetDscr)) && Number(parsed.targetDscr) > 0
          ? Number(parsed.targetDscr)
          : DEFAULT_TENANT_CRITERIA.targetDscr,
      maxDevFeePct:
        Number.isFinite(Number(parsed.maxDevFeePct)) && Number(parsed.maxDevFeePct) > 0
          ? Number(parsed.maxDevFeePct)
          : DEFAULT_TENANT_CRITERIA.maxDevFeePct,
    };
  } catch {
    return { ...DEFAULT_TENANT_CRITERIA };
  }
}

export function saveTenantCriteria(criteria: TenantCriteria): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(criteria));
  } catch {
    // ignore storage errors
  }
}
