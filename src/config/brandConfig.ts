// ══════════════════════════════════════════════════════════════
// White-Label & Single-Tenant Brand Configuration
//
// Default (dealcycle.co): Multi-tenant SaaS platform.
// KGDG Private Single-Tenant Edition:
//   - Production build: `npm run build:kgdg` (loads .env.kgdg)
//   - Instant live preview on dealcycle.co: append `?brand=kgdg`
//   - Geographic freedom: works across all 50 US states (zero regional lock-in)
//   - Single-tenant enforcement: hides Master Admin / multi-org resale controls
// ══════════════════════════════════════════════════════════════

export interface BrandConfig {
  id: 'dealcycle' | 'kgdg' | 'custom';
  name: string;
  fullName: string;
  badge: string;
  tagline: string;
  domain: string;
  supportEmail: string;
  singleTenant: boolean;
  funnelLabel: string;
  licenseNotice: string;
  documentTitle: string;
}

const PRESETS: Record<'dealcycle' | 'kgdg', BrandConfig> = {
  dealcycle: {
    id: 'dealcycle',
    name: 'DealCycle',
    fullName: 'DealCycle',
    badge: '.co',
    tagline: 'Development OS',
    domain: 'dealcycle.co',
    supportEmail: 'development@dealcycle.co',
    singleTenant: false,
    funnelLabel: 'DealCycle Funnel',
    licenseNotice: 'DealCycle Multi-Tenant Real Estate Development OS',
    documentTitle: 'DealCycle (dealcycle.co) · Real Estate Development Operating System',
  },
  kgdg: {
    id: 'kgdg',
    name: 'KG Development',
    fullName: 'KG Development Group',
    badge: 'PRIVATE OS',
    tagline: 'Multi-State Dev OS',
    domain: 'os.kgdevgroup.com',
    supportEmail: 'development@dealcycle.co',
    singleTenant: true,
    funnelLabel: 'KGDG Deal Funnel',
    licenseNotice: 'Licensed Exclusively for KG Development Group Internal Use Only · Non-Transferable / No Resale',
    documentTitle: 'KG Development Group · Private Real Estate Development OS',
  },
};

function resolveBrandConfig(): BrandConfig {
  const env = (import.meta as any).env || {};
  let urlPreset = '';
  if (typeof window !== 'undefined') {
    try {
      urlPreset = (new URLSearchParams(window.location.search).get('brand') || '').trim().toLowerCase();
    } catch {
      urlPreset = '';
    }
  }

  const presetKey = (urlPreset || String(env.VITE_BRAND_PRESET || '')).trim().toLowerCase();
  const base: BrandConfig = presetKey === 'kgdg' ? { ...PRESETS.kgdg } : { ...PRESETS.dealcycle };

  const singleTenantEnv = String(env.VITE_SINGLE_TENANT || '').trim().toLowerCase();
  const singleTenant =
    urlPreset === 'kgdg'
      ? true
      : singleTenantEnv === 'true' || singleTenantEnv === '1'
      ? true
      : base.singleTenant;

  const customName = String(env.VITE_BRAND_NAME || '').trim();
  const customFullName = String(env.VITE_BRAND_FULL_NAME || '').trim();
  const customBadge = String(env.VITE_BRAND_BADGE || '').trim();
  const customTagline = String(env.VITE_BRAND_TAGLINE || '').trim();
  const customDomain = String(env.VITE_BRAND_DOMAIN || '').trim();
  const customSupport = String(env.VITE_SUPPORT_EMAIL || '').trim();

  const resolved: BrandConfig = {
    ...base,
    name: customName || base.name,
    fullName: customFullName || customName || base.fullName,
    badge: customBadge || base.badge,
    tagline: customTagline || base.tagline,
    domain: customDomain || base.domain,
    supportEmail: customSupport || base.supportEmail,
    singleTenant,
  };

  if (typeof document !== 'undefined' && resolved.documentTitle) {
    document.title = resolved.documentTitle;
  }

  return resolved;
}

export const BRAND: BrandConfig = resolveBrandConfig();
