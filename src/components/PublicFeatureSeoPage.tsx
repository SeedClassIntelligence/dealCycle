import React, { useEffect } from 'react';
import { Building2, ArrowLeft, ArrowRight, CheckCircle2, Play, ShieldCheck, Sparkles } from 'lucide-react';

export interface PublicSeoPageData {
  slug: string;
  title: string;
  metaDescription: string;
  badge: string;
  headline: string;
  subhead: string;
  highlights: Array<{ title: string; desc: string }>;
  bullets: string[];
}

export const PUBLIC_SEO_PAGES: Record<string, PublicSeoPageData> = {
  'lihtc-underwriting': {
    slug: 'lihtc-underwriting',
    title: '4% & 9% LIHTC Underwriting Software, 9%+4% Twin & Excel Round-Trip | DealCycle',
    metaDescription:
      'Deterministic 4% and 9% LIHTC underwriting software with Post-2025 25% Bond Test, 9%+4% Twin Phase Splitter, 15–30 year cash flow, HTC IRC 50(c), and Excel (.xlsx) round-trip.',
    badge: 'Feasibility Studio · IRC §42 Engine',
    headline: 'Deterministic 4% & 9% LIHTC Underwriting, 9%+4% Twin & Excel (.xlsx) Round-Trip',
    subhead:
      'Stop rebuilding fragile 30-tab spreadsheets on every site. Run bank-grade LIHTC pencil tests, sensitivity analysis, and 15–30 year cash flows in 15 minutes.',
    highlights: [
      { title: '4% / 9% & Twin Splitter', desc: 'Auto-size Phase A under state 9% credit caps while financing Phase B on 4% tax-exempt bonds with the post-2025 25% Bond Test.' },
      { title: '15–30 Yr Cash Flow & HTC', desc: 'Model Income Averaging (≤60% AMI), Project-Based Vouchers, subordinated PM fees, Federal/State Historic Tax Credits (IRC §50(c)), and 15-year deferred developer fee payoff.' },
      { title: 'Excel (.xlsx) Round-Trip & Diff', desc: 'Import existing developer or syndicator Excel proformas, export 3-sheet .xlsx workbooks, and compare saved PostgreSQL versions side-by-side.' },
    ],
    bullets: [
      'Low / Base / High hard-cost sensitivity & Construction Schedule Delay Carry Simulator',
      '130% QCT / DDA Basis Boost verification & 15% Developer Fee cap enforcement',
      'Live Organization Historical Actuals benchmarked against your completed builds',
    ],
  },
  'qap-market-intel': {
    slug: 'qap-market-intel',
    title: 'Upload-Any-State QAP PDF Analyzer & Live US Census ACS Demographics | DealCycle',
    metaDescription:
      'Analyze any state LIHTC Qualified Allocation Plan (QAP) in a dual-panel PDF viewer, pull live US Census ACS demographics, HUD QCT/DDA, FEMA flood zones, and check multi-funding conflicts.',
    badge: 'Market & QAP Intelligence · All 50 States',
    headline: 'Live US Census ACS Demographics & Upload-Any-State QAP PDF Analyzer',
    subhead:
      'Evaluate affordable housing sites anywhere in the United States with live federal data, dual-panel QAP verification, and automated regulatory conflict detection.',
    highlights: [
      { title: 'Live US Census ACS & HUD GIS', desc: 'Enter any U.S. street address to pull Census tract population, median income, median rent, rent-burden, HUD QCT/DDA, FEMA Flood, and Opportunity Zones.' },
      { title: 'Dual-Panel State QAP Reviewer', desc: 'Upload any state QAP PDF — inspect the original PDF on the left while verifying and editing extracted credit caps, per-unit cost caps, bond limits, and scoring rules on the right.' },
      { title: 'Multi-Funding Conflict Detector', desc: 'Automatically catch Davis-Bacon prevailing wage triggers, IRC §50(c) basis reductions, bond caps, and Subsidy Layering Review clashes across HOME, CDBG, HTF, HTC, and PBVs.' },
    ],
    bullets: [
      'HUD AMI rent discount comparison vs. local market median rent',
      'Lease-up absorption estimator, comparable properties tracker & Property Mgmt PUPM sign-off',
      'Municipal zoning & entitlement hearing history log tied directly to each deal',
    ],
  },
  'partner-accountability': {
    slug: 'partner-accountability',
    title: 'Partner NDA, Architect/Civil MOU SLA & Direct ?sign= E-Signature Software | DealCycle',
    metaDescription:
      'Prevent architects and civil engineers from stalling real estate developments with built-in NDAs, CAD/Revit IP-protected MOUs, custom firm templates, and SHA-256 ?sign= e-signatures.',
    badge: 'Partner Onboarding & Native E-Sign',
    headline: 'Hold Architects, Civil Engineers & Subcontractors Accountable From Day One',
    subhead:
      'Eliminate the download-sign-reupload loop and DocuSign fees. Send binding NDAs, CAD/Revit IP-protected MOUs, and onboarding packets directly inside DealCycle.',
    highlights: [
      { title: '5 Built-In Legal Agreements', desc: 'Mutual NDA & Non-Circumvention, Architect/Civil MOU & Performance SLA (native CAD/Revit IP ownership + 10-day cure), Onboarding Packet (W-9/COI/E&O), 10-Day Notice to Cure & Subcontractor MSA.' },
      { title: 'Direct ?sign= Partner Portal', desc: 'Partners open a secure link with zero login required, type or draw their signature, and both sides immediately receive a cryptographically sealed SHA-256 PDF certificate.' },
      { title: 'Custom Firm Template Library', desc: 'Upload your own firm agreements (.txt/.md/.csv) into PostgreSQL and send them to partners with 1 click.' },
    ],
    bullets: [
      'Contract-gated SOW Kanban board — executing a missing contract automatically unblocks tasks',
      '30-Party Pre-Development Obligations & Financial Closing Checklist tracker',
      'ESIGN & UETA compliant with recorded IP address, UTC timestamp, and SHA-256 hash',
    ],
  },
  'permits-email': {
    slug: 'permits-email',
    title: 'Municipal Permit Tracker, 10-Day Notice to Cure & Deal Email Capture | DealCycle',
    metaDescription:
      'Track municipal building permits and city plan-check corrections, issue 1-click SHA-256 10-Day Notices to Cure, and capture Outlook/Gmail email threads directly inside your deal room.',
    badge: 'Permitting, SLA Enforcement & Messaging',
    headline: 'Municipal Permit Tracker, 10-Day Notice to Cure & Outlook/Gmail Email Capture',
    subhead:
      'Never let a missed plan-check comment or buried Outlook thread stall construction for months.',
    highlights: [
      { title: 'Plan-Check Correction Tracker', desc: 'Log every city plan-check correction item by permit, track discipline sign-off, and monitor municipal review status from Draft to Approved.' },
      { title: '1-Click 10-Day Notice to Cure', desc: 'If a civil engineer or architect misses deadlines, generate a formal SHA-256 Notice to Cure pre-filled with the exact open city corrections right from the Permit screen.' },
      { title: 'Internal + External Messaging', desc: 'Combine SOW-linked project channels with 1-click .eml/Outlook thread imports and a unique per-deal BCC email address (deal-@inbound.dealcycle.co).' },
    ],
    bullets: [
      'Automatic EMAIL badge and audit trail inside every project channel',
      'Zero lost architect, city planner, or lender email chains across 30-party deals',
      'Works seamlessly on both Multi-Tenant DealCycle and Private Single-Tenant deployments',
    ],
  },
  'renderings-studio': {
    slug: 'renderings-studio',
    title: 'Architectural Renderings & Site Plans Studio (Cycle Vision) | DealCycle',
    metaDescription:
      'Upload 2D architectural site plans, blueprints, or elevations and generate multi-angle renderings (aerial, street frontage, courtyard day/dusk, clubhouse) for city council & investor decks.',
    badge: 'Cycle Vision · Dedicated Architectural Studio',
    headline: 'Turn 2D Site Plans & Blueprints Into Multi-Angle Architectural Renderings',
    subhead:
      'Give city councils, housing authorities, syndicators, and lenders clear visual boards across 7 architectural camera angles.',
    highlights: [
      { title: '7 Architectural Camera Angles', desc: 'Generate Site Aerial, Street Frontage, Courtyard Daytime, Courtyard Dusk, Leasing Clubhouse, Playground, and Building Elevation views.' },
      { title: '1-Click 4-Angle Presentation Pack', desc: 'Produce a cohesive 4-angle presentation set in one workflow for neighborhood hearings, entitlements, and investor packages.' },
      { title: 'Architectural Board Gallery', desc: 'Organize Site Plans, Elevations, Floor Plans, and Renderings by project with full-screen lightbox inspection and PNG download.' },
    ],
    bullets: [
      'Built-in guidance on geometry-accurate blueprint rendering models (Gemini Image & OpenAI gpt-image-1)',
      'Custom exterior material palettes (Desert Modern, Urban Podium, Garden Craftsman, Midwest Brick)',
      'Geometry-locked architectural prompt generator included even before plugging in an image key',
    ],
  },
  'construction-draws': {
    slug: 'construction-draws',
    title: 'Construction ACR Budget, Duplicate-Invoice Guard & Lender Draw Software | DealCycle',
    metaDescription:
      'Bank-grade real estate construction finance: exact-decimal Anticipated Cost Reports (ACR), duplicate-invoice protection, QuickBooks/Yardi CSV export, hard Lien Waiver gates & Lender Desk.',
    badge: 'Construction Finance & Lender Desk',
    headline: 'Live ACR Budgets, Vendor Invoices, Lien Waiver Gates & Lender Draw Desk',
    subhead:
      'Replace Rabbet and Northspyre with exact-decimal construction finance connected directly to your pre-development underwriting and contracts.',
    highlights: [
      { title: 'Duplicate-Invoice Protection', desc: 'Architects, engineers, plumbers, and GCs submit invoices directly into the deal — PostgreSQL blocks duplicate vendor + invoice numbers automatically.' },
      { title: 'Hard 422 Lien Waiver Gates', desc: 'Enforce Conditional Lien Waivers before funding and Unconditional Waivers after disbursement so lender draws never stall.' },
      { title: 'Dedicated Lender & Syndicator Desk', desc: 'Give lenders, syndicators, and CPAs a clean institutional desk for waterfalls, loan-in-balance tests, ACR variance, and draw approvals.' },
    ],
    bullets: [
      '1-click QuickBooks Online & Yardi CSV accounting batch export',
      'Live HMAC-SHA256 outbound webhooks for n8n, Make, Zapier, and Slack',
      'Optional HUD Section 3 & Workforce/CDC Impact module with strict 3-Record CHW privacy firewall',
    ],
  },
  'single-tenant': {
    slug: 'single-tenant',
    title: 'Private Single-Tenant Real Estate Development OS (White-Label Edition) | DealCycle',
    metaDescription:
      'Deploy DealCycle as a private, single-tenant Real Estate Development Operating System branded exclusively to your firm on your own domain and isolated PostgreSQL 18 database across all 50 states.',
    badge: 'Private Single-Tenant Enterprise Edition',
    headline: 'Your Firm’s Own Proprietary Real Estate Development Operating System',
    subhead:
      'Want all the power of DealCycle branded exclusively to your development group with total database isolation across all 50 states? Deploy a Private Single-Tenant Edition.',
    highlights: [
      { title: '100% Isolated Infrastructure', desc: 'Your own branded domain (os.yourfirm.com), your own isolated PostgreSQL 18 database, and Zero-Data-Retention AI — your deals and historical actuals never touch another developer.' },
      { title: 'Multi-State & Unlimited Users', desc: 'Zero geographic lock-in across all 50 states and zero per-seat fees for your internal staff, architects, engineers, GCs, lenders, and CPAs.' },
      { title: 'Fast Deployment & Custom Templates', desc: 'Pre-loaded with your firm’s legal agreements, Excel proforma templates, and state QAP profiles — live in days, not 9 months of custom engineering.' },
    ],
    bullets: [
      'Internal-use private license with optional managed cloud hosting & updates',
      'Includes full LIHTC/QAP engine, direct ?sign= E-Sign, Permit 10-Day Cure, Renderings Studio & Cycle AI',
      'Also available as Multi-Tenant SaaS at dealcycle.co with Founding Partner Year-1 pricing',
    ],
  },
};

interface Props {
  slug: string;
  onBackHome: () => void;
  onOpenCompare: () => void;
  onOpenWebinar: () => void;
  onEnterPlatform: () => void;
}

export const PublicFeatureSeoPage: React.FC<Props> = ({
  slug,
  onBackHome,
  onOpenCompare,
  onOpenWebinar,
  onEnterPlatform,
}) => {
  const data = PUBLIC_SEO_PAGES[slug] || PUBLIC_SEO_PAGES['lihtc-underwriting'];

  useEffect(() => {
    document.title = data.title;
    const descMeta = document.querySelector('meta[name="description"]');
    if (descMeta) descMeta.setAttribute('content', data.metaDescription);
  }, [data]);

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col">
      <header className="border-b border-slate-800 bg-slate-950/95 sticky top-0 z-30 backdrop-blur-md">
        <div className="max-w-6xl mx-auto h-16 px-4 sm:px-6 flex items-center justify-between gap-3">
          <button onClick={onBackHome} className="flex items-center gap-2 text-xs text-slate-300 hover:text-white cursor-pointer">
            <ArrowLeft className="w-3.5 h-3.5" />
            <div className="w-8 h-8 rounded-lg bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
              <Building2 className="w-4 h-4" />
            </div>
            <span className="font-bold text-white text-sm">DealCycle</span>
            <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-400 border border-emerald-500/25">.co</span>
          </button>

          <div className="flex items-center gap-2 text-xs">
            <button onClick={onOpenCompare} className="hidden sm:inline-flex px-3 py-1.5 rounded-lg text-slate-300 hover:text-white cursor-pointer">
              Compare vs. Competitors
            </button>
            <button onClick={onOpenWebinar} className="px-3 py-1.5 rounded-lg bg-slate-900 border border-emerald-500/40 text-emerald-300 font-semibold cursor-pointer">
              Watch Webinar
            </button>
            <button onClick={onEnterPlatform} className="px-4 py-2 rounded-lg bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-bold cursor-pointer">
              Launch DealCycle →
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-5xl w-full mx-auto px-4 sm:px-6 py-12 space-y-10">
        <div className="space-y-4">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 font-mono text-xs">
            <Sparkles className="w-3.5 h-3.5" /> {data.badge}
          </span>
          <h1 className="text-3xl sm:text-4xl font-bold text-white tracking-tight leading-tight">
            {data.headline}
          </h1>
          <p className="text-base text-slate-300 leading-relaxed max-w-3xl">{data.subhead}</p>
          <div className="flex flex-wrap gap-3 pt-2">
            <button
              onClick={onOpenWebinar}
              className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-bold text-sm cursor-pointer"
            >
              <Play className="w-4 h-4" /> Watch Executive Webinar
            </button>
            <button
              onClick={onEnterPlatform}
              className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-white font-semibold text-sm cursor-pointer"
            >
              Open Live Platform <ArrowRight className="w-4 h-4 text-emerald-400" />
            </button>
          </div>
        </div>

        <div className="grid md:grid-cols-3 gap-5 text-xs">
          {data.highlights.map((h) => (
            <div key={h.title} className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-2">
              <div className="font-bold text-white text-sm flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
                {h.title}
              </div>
              <p className="text-slate-400 leading-relaxed">{h.desc}</p>
            </div>
          ))}
        </div>

        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-3 text-sm">
          <div className="font-bold text-white">Included in Every DealCycle Deployment</div>
          <ul className="space-y-2.5 text-slate-300 text-xs sm:text-sm">
            {data.bullets.map((b) => (
              <li key={b} className="flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                <span>{b}</span>
              </li>
            ))}
          </ul>
        </div>

        {/* Internal SEO Cross-Links Across All Platform Capabilities */}
        <div className="border-t border-slate-800 pt-8 space-y-3">
          <div className="text-[11px] font-mono uppercase tracking-wider text-slate-500">
            Explore All DealCycle Platform Modules
          </div>
          <div className="flex flex-wrap gap-2 text-xs">
            {Object.values(PUBLIC_SEO_PAGES).map((p) => (
              <a
                key={p.slug}
                href={`/?page=${p.slug}`}
                className={`px-3 py-1.5 rounded-lg border transition-colors ${
                  p.slug === data.slug
                    ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300 font-bold'
                    : 'bg-slate-900 border-slate-800 text-slate-300 hover:border-slate-600'
                }`}
              >
                {p.badge.split(' · ')[0]}
              </a>
            ))}
            <a href="/?page=compare" className="px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-slate-300 hover:border-slate-600">
              Compare vs. Competitors
            </a>
            <a href="/?webinar=live" className="px-3 py-1.5 rounded-lg bg-slate-900 border border-emerald-500/30 text-emerald-300">
              Executive Webinar
            </a>
          </div>
        </div>
      </main>
    </div>
  );
};
