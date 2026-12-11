import React, { useState } from 'react';
import {
  Building2,
  ArrowRight,
  ArrowLeft,
  CheckCircle2,
  Minus,
  Sparkles,
  MapPin,
  FileSearch,
  HardHat,
  Landmark,
  DollarSign,
  ShieldCheck,
  GitBranch,
  Scale,
  Users,
  Calculator,
  Layers,
  Play,
  Volume2,
  Square,
  Video,
} from 'lucide-react';
import { PublicIntakePortal } from './PublicIntakePortal';
import { devosApi } from '../utils/devosApi';
import { speakCycleText, stopCycleSpeech } from '../utils/cycleAudioGuide';

interface LandingPageProps {
  initialView?: 'home' | 'competitors';
  onEnterPlatform: () => void;
  onOpenIntakePortal: () => void;
  onOpenWebinarRoom?: () => void;
  onSubmitOpportunity?: (submissionData: any) => void;
  minUnits?: number | null;
}

type ComparisonCell = 'full' | 'partial' | 'none';

const COMPETITOR_ROWS: {
  capability: string;
  dealcycle: ComparisonCell;
  jetbuild: ComparisonCell;
  rabbet: ComparisonCell;
  northspyre: ComparisonCell;
  dealpath: ComparisonCell;
  procore: ComparisonCell;
}[] = [
  { capability: '12-Stage Pre-Development Pipeline & Public Intake', dealcycle: 'full', jetbuild: 'partial', rabbet: 'none', northspyre: 'partial', dealpath: 'full', procore: 'none' },
  { capability: '4%/9% LIHTC Pencil Test, 9%+4% Twin, 25% Bond & HTC §50(c)', dealcycle: 'full', jetbuild: 'none', rabbet: 'none', northspyre: 'none', dealpath: 'none', procore: 'none' },
  { capability: '15–30 Yr Cash Flow, Income Avg (≤60%), PBVs & Delay Carry Sim', dealcycle: 'full', jetbuild: 'none', rabbet: 'none', northspyre: 'none', dealpath: 'none', procore: 'none' },
  { capability: 'Excel (.xlsx) Pro Forma Round-Trip & Side-by-Side Version Diff', dealcycle: 'full', jetbuild: 'partial', rabbet: 'none', northspyre: 'partial', dealpath: 'partial', procore: 'none' },
  { capability: 'Live US Census ACS, HUD QCT/DDA, FEMA Flood & Lease-Up Model', dealcycle: 'full', jetbuild: 'none', rabbet: 'none', northspyre: 'none', dealpath: 'partial', procore: 'none' },
  { capability: 'Upload-Any-State QAP PDF Reviewer & Multi-Funding Conflict Engine', dealcycle: 'full', jetbuild: 'none', rabbet: 'none', northspyre: 'none', dealpath: 'none', procore: 'none' },
  { capability: 'Partner Onboarding Pack (NDA, Architect/Civil MOU & CAD-IP SLA)', dealcycle: 'full', jetbuild: 'none', rabbet: 'none', northspyre: 'none', dealpath: 'none', procore: 'partial' },
  { capability: 'Direct In-Platform Partner E-Sign (?sign= Link, SHA-256 Sealed)', dealcycle: 'full', jetbuild: 'partial', rabbet: 'none', northspyre: 'none', dealpath: 'none', procore: 'partial' },
  { capability: 'Contract-Gated SOW Board & Municipal Permit 10-Day Notice to Cure', dealcycle: 'full', jetbuild: 'partial', rabbet: 'none', northspyre: 'none', dealpath: 'none', procore: 'partial' },
  { capability: 'Field Controls (RFIs, Submittals, Daily Logs, Punch & Schedule)', dealcycle: 'full', jetbuild: 'full', rabbet: 'none', northspyre: 'none', dealpath: 'none', procore: 'full' },
  { capability: 'Developer-Controlled Role Visibility & Financial Hiding (UI + API)', dealcycle: 'full', jetbuild: 'full', rabbet: 'partial', northspyre: 'partial', dealpath: 'full', procore: 'full' },
  { capability: 'Internal SOW Channels + External Email Capture (.eml / BCC-to-Deal)', dealcycle: 'full', jetbuild: 'full', rabbet: 'partial', northspyre: 'none', dealpath: 'partial', procore: 'partial' },
  { capability: 'Live ACR Budget, Duplicate-Invoice Guard & QuickBooks/Yardi Export', dealcycle: 'full', jetbuild: 'full', rabbet: 'full', northspyre: 'full', dealpath: 'none', procore: 'full' },
  { capability: 'Dedicated Lender / Syndicator Draw Desk & Hard Lien Waiver Gates', dealcycle: 'full', jetbuild: 'partial', rabbet: 'full', northspyre: 'full', dealpath: 'none', procore: 'partial' },
  { capability: 'Side-by-Side Document Reviewer & 9-Bucket Revision Vault', dealcycle: 'full', jetbuild: 'full', rabbet: 'full', northspyre: 'full', dealpath: 'partial', procore: 'full' },
  { capability: 'Built-In AI Assistant (Strict ZDR + Vision) & Per-Tab Audio Guide', dealcycle: 'full', jetbuild: 'full', rabbet: 'partial', northspyre: 'partial', dealpath: 'partial', procore: 'partial' },
  { capability: 'Nonprofit CDC, HUD Section 3 Workforce & CHW Privacy Firewall', dealcycle: 'full', jetbuild: 'none', rabbet: 'none', northspyre: 'none', dealpath: 'none', procore: 'none' },
  { capability: 'Multi-Tenant SaaS OR Private Single-Tenant Branded Ownership', dealcycle: 'full', jetbuild: 'full', rabbet: 'none', northspyre: 'none', dealpath: 'none', procore: 'none' },
];

function renderCell(val: ComparisonCell, isDealCycle = false) {
  if (val === 'full') {
    return (
      <span
        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold ${
          isDealCycle
            ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
            : 'bg-slate-800 text-slate-200 border border-slate-700'
        }`}
      >
        <CheckCircle2 className="w-3 h-3" /> Full
      </span>
    );
  }
  if (val === 'partial') {
    return (
      <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-medium bg-amber-500/10 text-amber-300 border border-amber-500/30">
        Partial
      </span>
    );
  }
  return (
    <span className="inline-flex items-center text-slate-600">
      <Minus className="w-3.5 h-3.5" />
    </span>
  );
}

const WEBINAR_CHAPTERS = [
  {
    num: '01',
    title: 'The 5-Tool Fragmentation Tax ($40k–$120k/yr)',
    duration: '5 min',
    bullets: [
      'Why stitching Dealpath + Excel + DocuSign + Procore + Rabbet breaks 30-party LIHTC closings.',
      'Pre-dev burn: $150k–$400k spent before catching QAP caps, 25% bond tests, or missing basis boosts.',
      'Per-seat pricing kills collaboration when every deal involves 20–30 outside stakeholders.',
    ],
    script:
      'Chapter 1: The 5-Tool Fragmentation Tax. Today, affordable and multifamily developers pay forty to one hundred twenty thousand dollars a year across Dealpath, Excel, DocuSign, Procore, and Rabbet, yet none of them share data. DealCycle replaces all five in one PostgreSQL 18 operating system with unlimited users.',
  },
  {
    num: '02',
    title: '15-Minute LIHTC, 9%+4% Twin & Multi-State QAP Engine',
    duration: '10 min',
    bullets: [
      'Enter any U.S. address for live US Census ACS demographics, HUD QCT/DDA (130% Boost) & FEMA Flood.',
      'Import/Export multi-sheet Excel (.xlsx) proformas and compare saved versions side-by-side.',
      'Upload any state QAP PDF into a split-screen verification panel + auto-check Davis-Bacon & bond conflicts.',
    ],
    script:
      'Chapter 2: Fifteen-minute deterministic underwriting. Drop in any US address for live Census demographics, HUD QCT and DDA basis boosts, and FEMA flood zones. Import your existing Excel workbook, split a 9 percent and 4 percent Twin deal, model 15 to 30 year cash flow with Historic Tax Credits, and verify any state QAP PDF side-by-side.',
  },
  {
    num: '03',
    title: 'Day-1 Partner Accountability, Direct ?sign= & 10-Day Cure',
    duration: '10 min',
    bullets: [
      'Send Mutual NDAs, Architect/Civil MOUs (CAD/Revit IP protection) & Onboarding Packets via ?sign= links.',
      'Partners sign in 60 seconds with zero login — SHA-256 sealed PDF certificate for both sides.',
      'Issue 1-click 10-Day Notice to Cure straight from stalled permits + pull Outlook/Gmail threads into Messages.',
    ],
    script:
      'Chapter 3: Day-one partner accountability. Stop architects and civil engineers from stalling projects for a year. Send built-in NDAs, CAD and Revit IP-protected MOUs, and onboarding packets via direct signing links with zero login required. If a permit stalls, issue a SHA-256 sealed 10-day Notice to Cure right from the Permit Tracker.',
  },
  {
    num: '04',
    title: 'Multi-Tenant SaaS vs. Private Single-Tenant Edition',
    duration: '10 min',
    bullets: [
      'Multi-Tenant DealCycle (dealcycle.co): Unlimited users, soft-cost eligible per-build pricing + Founding Partner rate.',
      'Private Single-Tenant Edition: Your own branded domain (os.yourfirm.com) and isolated PostgreSQL 18 DB.',
      'Built-in 4-lane Zero-Data-Retention Cycle AI, Renderings Studio, Per-Tab Audio Guide & Self-Service Help.',
    ],
    script:
      'Chapter 4: Two ways to deploy. Choose Multi-Tenant DealCycle with unlimited users and soft-cost-eligible pricing, or deploy a Private Single-Tenant Edition branded to your firm on your own isolated database. Book a 20-minute live deal walkthrough and bring one real address or Excel proforma to test live.',
  },
];

export const LandingPage: React.FC<LandingPageProps> = ({
  initialView = 'home',
  onEnterPlatform,
  onOpenIntakePortal,
  onOpenWebinarRoom,
  onSubmitOpportunity,
  minUnits = null,
}) => {
  const [pageView, setPageView] = useState<'home' | 'competitors'>(initialView);
  const [webName, setWebName] = useState('');
  const [webOrg, setWebOrg] = useState('');
  const [webEmail, setWebEmail] = useState('');
  const [webRole, setWebRole] = useState('Developer / Principal');
  const [webInterest, setWebInterest] = useState('Multi-Tenant SaaS (Founding Rate)');
  const [webSubmitting, setWebSubmitting] = useState(false);
  const [webUnlocked, setWebUnlocked] = useState(false);
  const [activeChapter, setActiveChapter] = useState(0);
  const [playingChapter, setPlayingChapter] = useState<number | null>(null);

  const scrollToWebinar = () => {
    if (pageView !== 'home') {
      setPageView('home');
      setTimeout(() => {
        document.getElementById('evergreen-webinar')?.scrollIntoView({ behavior: 'smooth' });
      }, 60);
      return;
    }
    document.getElementById('evergreen-webinar')?.scrollIntoView({ behavior: 'smooth' });
  };

  const handleRegisterWebinar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!webEmail.trim()) return;
    setWebSubmitting(true);
    try {
      await devosApi.submitPublicRequest({
        requestType: 'DEMO_ACCESS',
        organizationName: webOrg.trim() || webName.trim() || 'Webinar Attendee',
        contactName: webName.trim() || undefined,
        contactEmail: webEmail.trim(),
        roleOrSegment: `${webRole} · ${webInterest}`,
        notes: `Registered for DealCycle Evergreen Executive Briefing Webinar (${webInterest}).`,
      });
    } catch {
      // Unlock briefing even if offline
    } finally {
      setWebSubmitting(false);
      setWebUnlocked(true);
    }
  };

  const scrollToIntake = () => {
    if (pageView !== 'home') {
      setPageView('home');
      setTimeout(() => {
        document.getElementById('public-intake')?.scrollIntoView({ behavior: 'smooth' });
      }, 60);
      return;
    }
    const el = document.getElementById('public-intake');
    if (el) {
      el.scrollIntoView({ behavior: 'smooth' });
    } else {
      onOpenIntakePortal();
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col">
      {/* Top Public Header */}
      <header className="border-b border-slate-800 bg-slate-950/95 sticky top-0 z-30 backdrop-blur-md">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <button
            onClick={() => setPageView('home')}
            className="flex items-center gap-2.5 text-left cursor-pointer shrink-0"
          >
            <div className="w-9 h-9 rounded-lg bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
              <Building2 className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <span className="text-sm sm:text-base font-bold tracking-tight text-white">DealCycle</span>
                <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-400 border border-emerald-500/25">
                  .co
                </span>
              </div>
              <span className="text-[10px] text-slate-400 uppercase tracking-wider hidden sm:block">
                Real Estate Development Operating System
              </span>
            </div>
          </button>

          <nav className="hidden md:flex items-center gap-1 text-xs">
            <button
              onClick={() => setPageView('home')}
              className={`px-3 py-1.5 rounded-lg font-medium cursor-pointer transition-colors ${
                pageView === 'home' ? 'bg-slate-900 text-emerald-300' : 'text-slate-300 hover:text-white'
              }`}
            >
              Platform
            </button>
            <button
              onClick={() => setPageView('competitors')}
              className={`px-3 py-1.5 rounded-lg font-medium cursor-pointer transition-colors ${
                pageView === 'competitors' ? 'bg-slate-900 text-emerald-300' : 'text-slate-300 hover:text-white'
              }`}
            >
              Why DealCycle (vs. Competitors)
            </button>
            <button
              onClick={scrollToWebinar}
              className="px-3 py-1.5 rounded-lg font-medium text-emerald-300 hover:text-emerald-200 cursor-pointer transition-colors"
            >
              Executive Briefing
            </button>
            <button
              onClick={scrollToIntake}
              className="px-3 py-1.5 rounded-lg font-medium text-slate-300 hover:text-white cursor-pointer transition-colors"
            >
              Submit a Property
            </button>
          </nav>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setPageView(pageView === 'competitors' ? 'home' : 'competitors')}
              className="md:hidden px-2.5 py-1.5 rounded-lg border border-slate-700 text-xs text-slate-200 cursor-pointer"
            >
              {pageView === 'competitors' ? 'Home' : 'Compare'}
            </button>
            <button
              onClick={onEnterPlatform}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-bold text-xs cursor-pointer transition-colors"
            >
              <span>Launch DealCycle</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </header>

      {/* ═══════════════════════════════════════════════════════════════ */}
      {/* DEDICATED COMPETITORS COMPARISON PAGE                           */}
      {/* ═══════════════════════════════════════════════════════════════ */}
      {pageView === 'competitors' ? (
        <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-12 space-y-10">
          <div className="space-y-4">
            <button
              onClick={() => setPageView('home')}
              className="inline-flex items-center gap-1.5 text-xs text-slate-400 hover:text-emerald-300 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" /> Back to Front Page
            </button>
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs font-mono">
              <Scale className="w-3.5 h-3.5" /> Market Comparison · Honest Lifecycle Audit
            </div>
            <h1 className="text-3xl sm:text-4xl font-bold text-white tracking-tight max-w-3xl">
              Why DealCycle Replaces Five Disconnected Point Tools
            </h1>
            <p className="text-sm text-slate-300 max-w-3xl leading-relaxed">
              Most real estate software only solves <span className="text-white font-semibold">one slice</span> of the development lifecycle.
              Teams end up stitching together Dealpath for sourcing, Excel for LIHTC underwriting, DocuSign for partner NDAs/SLAs, Procore for field tasks, and Rabbet or Northspyre for draws — losing accountability and data at every handoff.
              <span className="text-emerald-300 font-semibold"> DealCycle runs the entire cycle in one multi-tenant PostgreSQL 18 operating system — with built-in SHA-256 partner e-signatures, QAP/Census intelligence, and Cycle AI included.</span>
            </p>
          </div>

          {/* Side-by-Side Comparison Matrix */}
          <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-800 bg-slate-950/80 text-[11px] uppercase tracking-wider text-slate-400">
                  <th className="py-4 px-5 min-w-[260px]">Enterprise Development Capability</th>
                  <th className="py-4 px-4 text-center text-emerald-400 font-bold bg-emerald-500/5">DealCycle</th>
                  <th className="py-4 px-4 text-center">JET.Build</th>
                  <th className="py-4 px-4 text-center">Rabbet</th>
                  <th className="py-4 px-4 text-center">Northspyre</th>
                  <th className="py-4 px-4 text-center">Dealpath</th>
                  <th className="py-4 px-4 text-center">Procore</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {COMPETITOR_ROWS.map((row) => (
                  <tr key={row.capability} className="hover:bg-slate-950/40">
                    <td className="py-3.5 px-5 font-medium text-slate-200">{row.capability}</td>
                    <td className="py-3.5 px-4 text-center bg-emerald-500/5">{renderCell(row.dealcycle, true)}</td>
                    <td className="py-3.5 px-4 text-center">{renderCell(row.jetbuild)}</td>
                    <td className="py-3.5 px-4 text-center">{renderCell(row.rabbet)}</td>
                    <td className="py-3.5 px-4 text-center">{renderCell(row.northspyre)}</td>
                    <td className="py-3.5 px-4 text-center">{renderCell(row.dealpath)}</td>
                    <td className="py-3.5 px-4 text-center">{renderCell(row.procore)}</td>
                  </tr>
                ))}
                <tr className="bg-slate-950/90 border-t-2 border-slate-700">
                  <td className="py-4 px-5 font-bold text-white">
                    Published / Typical Market Pricing
                    <div className="text-[10px] font-normal text-slate-400 mt-0.5">
                      Based on public pricing &amp; industry benchmarks
                    </div>
                  </td>
                  <td className="py-4 px-4 text-center bg-emerald-500/10 align-top">
                    <div className="font-mono font-bold text-emerald-300">$950–$2,750/mo</div>
                    <div className="text-[10px] text-slate-300 mt-0.5">Unlimited users (1–10 builds) · Yr-1 Founding $990/mo (Growth) · 30% off 501(c)(3) · Single-Tenant $35k + $2.5k–$3k/mo</div>
                  </td>
                  <td className="py-4 px-4 text-center align-top">
                    <div className="font-mono font-semibold text-slate-200">Custom Quote</div>
                    <div className="text-[10px] text-slate-400 mt-0.5">flat annual / active projects; unlimited users (Runway sep.)</div>
                  </td>
                  <td className="py-4 px-4 text-center align-top">
                    <div className="font-mono font-semibold text-slate-200">$375–$840/mo</div>
                    <div className="text-[10px] text-slate-400 mt-0.5">per project ($15k/yr min; Lender quote-only)</div>
                  </td>
                  <td className="py-4 px-4 text-center align-top">
                    <div className="font-mono font-semibold text-slate-200">$10k–$15k+/yr</div>
                    <div className="text-[10px] text-slate-400 mt-0.5">quote-only starting; integrations extra</div>
                  </td>
                  <td className="py-4 px-4 text-center align-top">
                    <div className="font-mono font-semibold text-slate-200">$15k–$50k+/yr</div>
                    <div className="text-[10px] text-slate-400 mt-0.5">seat-based quote (5-seat min)</div>
                  </td>
                  <td className="py-4 px-4 text-center align-top">
                    <div className="font-mono font-semibold text-slate-200">$10k–$80k+/yr</div>
                    <div className="text-[10px] text-slate-400 mt-0.5">ACV volume + $5k–$50k onboarding</div>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          {/* Where Each Competitor Stops */}
          <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-4 text-xs">
            {[
              {
                name: 'vs. JET.Build',
                stops: 'Strong general-purpose construction OS (unlimited users, flat project pricing, Jenny AI, AI takeoff, 360° Orbit & Runway ownership), but uses custom-scoped DocuSign/accounting integrations and has no LIHTC/QAP underwriting, no dedicated lender draw desk, and no Nonprofit CDC / Section 3 workforce suite.',
                win: 'DealCycle adds full upstream LIHTC, QAP, Census/QCT, zero-login ?sign= legal SLAs, 10-day permit cure, AND the CDC/Section 3 workforce firewall.',
              },
              {
                name: 'vs. Rabbet',
                stops: 'Strong on construction draws & lender compliance, but has zero pre-dev pipeline, zero LIHTC/QAP underwriting, zero partner NDA/SLA onboarding, and zero permit correction workflows.',
                win: 'DealCycle connects pre-dev underwriting, partner accountability SLAs, permits, AND lender draws in one funnel.',
              },
              {
                name: 'vs. Northspyre',
                stops: 'Strong owner-side ACR and budget forecasting, but lacks deterministic 4%/9% LIHTC & HTC underwriting, Upload-Any-State QAP analysis, direct ?sign= e-signatures, and municipal permit cure clocks.',
                win: 'DealCycle gives developers ACR forecasting PLUS full LIHTC underwriting, QAP intelligence & partner accountability.',
              },
              {
                name: 'vs. Dealpath',
                stops: 'Built for institutional acquisitions and deal pipelines, then stops cold at closing — forcing teams onto separate tools for e-signatures, permits, and construction.',
                win: 'DealCycle graduates a deal from Stage 12 straight into Active Execution, Partner SLAs & Draws in 1 click.',
              },
              {
                name: 'vs. Procore',
                stops: 'Built for general contractors in the field, not for developers managing LIHTC capital stacks, tax-exempt bond tests, syndicators, partner onboarding SLAs, or CDC workforce impact.',
                win: 'DealCycle is built developer-first — holding architects, engineers & subs accountable from Day 1.',
              },
            ].map((c) => (
              <div key={c.name} className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-2.5">
                <div className="font-bold text-white text-sm">{c.name}</div>
                <p className="text-slate-400 leading-relaxed">{c.stops}</p>
                <div className="pt-2 border-t border-slate-800 text-emerald-300 font-medium leading-relaxed">
                  {c.win}
                </div>
              </div>
            ))}
          </div>

          {/* Bottom CTA */}
          <div className="bg-slate-900 border border-emerald-500/30 rounded-2xl p-6 flex flex-wrap items-center justify-between gap-4">
            <div>
              <div className="text-lg font-bold text-white">See the Full DealCycle Funnel Live</div>
              <p className="text-xs text-slate-400 mt-1">
                Walk through both the 6-Step Developer Funnel and the 4-Step Lender / Syndicator Funnel right now.
              </p>
            </div>
            <div className="flex flex-wrap gap-2.5">
              <button
                onClick={onEnterPlatform}
                className="px-5 py-2.5 rounded-lg bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-bold text-xs flex items-center gap-1.5 cursor-pointer"
              >
                <span>Open DealCycle Platform</span>
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                onClick={onOpenWebinarRoom || scrollToWebinar}
                className="inline-flex items-center gap-2 px-6 py-3.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-emerald-500/40 text-emerald-300 hover:text-emerald-200 font-semibold text-sm cursor-pointer transition-colors"
              >
                <Play className="w-4 h-4" />
                <span>Watch Executive Webinar</span>
              </button>
              <button
                onClick={scrollToIntake}
                className="px-5 py-2.5 rounded-lg border border-slate-700 hover:bg-slate-800 text-white font-semibold text-xs cursor-pointer"
              >
                Submit a Property Opportunity
              </button>
            </div>
          </div>
        </main>
      ) : (
        /* ═══════════════════════════════════════════════════════════════ */
        /* MAIN FRONT LANDING PAGE                                         */
        /* ═══════════════════════════════════════════════════════════════ */
        <main className="flex-1">
          {/* HERO */}
          <section className="max-w-6xl mx-auto px-4 sm:px-6 pt-14 pb-16 space-y-8">
            <div className="space-y-4 max-w-4xl">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs font-mono">
                <Sparkles className="w-3.5 h-3.5" /> Multi-Tenant Development OS · Powered by Cycle AI · PostgreSQL 18
              </div>
              <h1 className="text-4xl sm:text-5xl font-bold text-white tracking-tight leading-[1.12]">
                One Operating System From Raw Land to Stabilized Building.
              </h1>
              <p className="text-base sm:text-lg text-slate-300 leading-relaxed max-w-3xl">
                Eliminate spreadsheet blind spots from raw land to stabilized building —{' '}
                <strong className="text-emerald-300 font-semibold">without disrupting QuickBooks, Yardi, or your field tools.</strong>{' '}
                DealCycle unifies <span className="text-white font-medium">12-stage deal sourcing</span>,{' '}
                <span className="text-white font-medium">4%/9% LIHTC, Twin &amp; HTC underwriting with Excel (.xlsx) round-trip</span>,{' '}
                <span className="text-white font-medium">live Census ACS &amp; State QAP PDF analysis</span>,{' '}
                <span className="text-white font-medium">direct ?sign= partner NDAs/SLAs &amp; 10-day permit cure notices</span>, and{' '}
                <span className="text-white font-medium">bank-grade ACR &amp; lender draws</span> (10 to 5,000+ units).
              </p>
            </div>

            <div className="space-y-3">
              <div className="flex flex-wrap gap-3">
                <button
                  onClick={onOpenWebinarRoom || scrollToWebinar}
                  className="inline-flex items-center gap-2 px-6 py-3.5 rounded-xl bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-bold text-sm cursor-pointer transition-colors"
                >
                  <Play className="w-4 h-4" />
                  <span>Watch Executive Briefing</span>
                </button>
                <button
                  onClick={onEnterPlatform}
                  className="inline-flex items-center gap-2 px-6 py-3.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-white font-semibold text-sm cursor-pointer transition-colors"
                >
                  <span>Launch DealCycle</span>
                  <ArrowRight className="w-4 h-4 text-emerald-400" />
                </button>
              </div>
              <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs text-slate-400">
                <button
                  onClick={() => setPageView('competitors')}
                  className="inline-flex items-center gap-1.5 hover:text-emerald-300 cursor-pointer"
                >
                  <Scale className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Compare vs. Rabbet, Northspyre &amp; Dealpath</span>
                </button>
                <button
                  onClick={scrollToIntake}
                  className="hover:text-emerald-300 cursor-pointer underline underline-offset-4"
                >
                  Submit a Property Opportunity →
                </button>
                <a
                  href="/DealCycle_Tech_Stack_Audit_Checklist.pdf"
                  download="DealCycle_Tech_Stack_Audit_Checklist.pdf"
                  className="hover:text-emerald-300 underline underline-offset-4"
                >
                  Download 1-Page Audit Checklist (PDF)
                </a>
              </div>
            </div>

            {/* Proof Strip */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-4">
              {[
                ['6-Step + 4-Step', 'Developer & Lender Funnels'],
                ['Direct E-Sign', 'Partner NDAs, SLAs & 10-Day Cure'],
                ['Cycle AI + Audio', '4-Lane ZDR AI & Per-Tab Voice Guide'],
                ['Zero Unit Cap', '10 to 5,000+ Units · PostgreSQL 18'],
              ].map(([val, lbl]) => (
                <div key={lbl} className="bg-slate-900/80 border border-slate-800 rounded-xl p-4">
                  <div className="text-lg font-bold font-mono text-emerald-400">{val}</div>
                  <div className="text-xs text-slate-400 mt-0.5">{lbl}</div>
                </div>
              ))}
            </div>
          </section>

          {/* TWO-SIDED FUNNEL OVERVIEW */}
          <section className="border-t border-slate-800 bg-slate-900/30 py-14">
            <div className="max-w-6xl mx-auto px-4 sm:px-6 space-y-8">
              <div className="flex flex-wrap items-end justify-between gap-4">
                <div>
                  <div className="text-xs font-mono uppercase tracking-widest text-emerald-400">
                    Two Sides of Every Transaction
                  </div>
                  <h2 className="text-2xl sm:text-3xl font-bold text-white mt-1">
                    One Cohesive Funnel for Developers &amp; Lenders
                  </h2>
                </div>
                <button
                  onClick={() => setPageView('competitors')}
                  className="text-xs font-semibold text-emerald-400 hover:text-emerald-300 flex items-center gap-1 cursor-pointer"
                >
                  See full competitor comparison <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="grid lg:grid-cols-2 gap-6 text-xs">
                <div className="bg-slate-900 border border-emerald-500/30 rounded-2xl p-6 space-y-4">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-white text-base flex items-center gap-2">
                      <GitBranch className="w-4 h-4 text-emerald-400" /> Developer Funnel (6 Steps)
                    </span>
                    <span className="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 font-mono text-[10px]">BORROWER SIDE</span>
                  </div>
                  <ol className="space-y-2.5 text-slate-300">
                    <li><span className="font-mono text-emerald-400 mr-2">01.</span> <strong className="text-white">Plan, Market &amp; LIHTC Underwriting</strong> — 12-stage Deal Pipeline, 15–30 Yr Cash Flow / HTC, 9%+4% Twin, Excel `.xlsx` Round-Trip, live HUD/FEMA/Census ACS &amp; State QAP Analyzer.</li>
                    <li><span className="font-mono text-emerald-400 mr-2">02.</span> <strong className="text-white">Partner Accountability, Permits &amp; Contracts</strong> — Upfront NDAs, Architect/Civil Performance SLAs (CAD/Revit IP protection), Direct `?sign=` E-Sign, Contract-Gated SOW Kanban &amp; Permit 10-Day Cure Notices.</li>
                    <li><span className="font-mono text-emerald-400 mr-2">03.</span> <strong className="text-white">Budget &amp; Forecast</strong> — Balanced Capital Stack, Live ACR Budget Lines &amp; Change Orders.</li>
                    <li><span className="font-mono text-emerald-400 mr-2">04.</span> <strong className="text-white">Internal &amp; External Messaging, Vendors &amp; Vault</strong> — SOW-linked team channels, Outlook/Gmail `.eml` &amp; thread import, unique BCC-to-Deal email capture (`deal-@inbound.*`), 9-bucket Vault &amp; Side-by-Side Document Reviewer.</li>
                    <li><span className="font-mono text-emerald-400 mr-2">05.</span> <strong className="text-white">Package &amp; Submit Draws</strong> — Lender-ready draw builder with hard Lien Waiver &amp; budget compliance gates.</li>
                    <li><span className="font-mono text-emerald-400 mr-2">06.</span> <strong className="text-white">Report Across Portfolio &amp; Impact</strong> — Executive Portfolio, AI Risk Intelligence &amp; optional Workforce/CDC Impact.</li>
                  </ol>
                </div>

                <div className="bg-slate-900 border border-sky-500/30 rounded-2xl p-6 space-y-4">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-white text-base flex items-center gap-2">
                      <ShieldCheck className="w-4 h-4 text-sky-400" /> Lender, Syndicator &amp; CPA Funnel (4 Steps)
                    </span>
                    <span className="px-2 py-0.5 rounded bg-sky-500/15 text-sky-300 font-mono text-[10px]">CAPITAL SIDE</span>
                  </div>
                  <ol className="space-y-2.5 text-slate-300">
                    <li><span className="font-mono text-sky-400 mr-2">01.</span> <strong className="text-white">Receive &amp; Review Draws</strong> — Standardized borrower draw packages, pay apps, and supporting documentation.</li>
                    <li><span className="font-mono text-sky-400 mr-2">02.</span> <strong className="text-white">Verify &amp; Control Funding</strong> — Automated compliance checks, lien waiver gates, contract coverage &amp; permit clearance.</li>
                    <li><span className="font-mono text-sky-400 mr-2">03.</span> <strong className="text-white">Track Budgets &amp; Forecast Costs</strong> — Line-by-line ACR monitoring, change order impact &amp; 25% Bond / LIHTC basis readiness.</li>
                    <li><span className="font-mono text-sky-400 mr-2">04.</span> <strong className="text-white">See Risk Across the Portfolio</strong> — Cross-project risk alerts, blocked milestones, and multi-tenant audit logs.</li>
                  </ol>
                </div>
              </div>
            </div>
          </section>

          {/* 6 CORE CAPABILITY PILLARS */}
          <section className="max-w-6xl mx-auto px-4 sm:px-6 py-14 space-y-8">
            <div>
              <div className="text-xs font-mono uppercase tracking-widest text-emerald-400">
                Built-In Proprietary Capabilities
              </div>
              <h2 className="text-2xl sm:text-3xl font-bold text-white mt-1">
                Everything Modern Development Teams Actually Use
              </h2>
            </div>

            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4 text-xs">
              {[
                {
                  icon: Sparkles,
                  title: 'Cycle AI (4-Lane ZDR), Vision & Audio Guide',
                  desc: 'Built-in Zero-Data-Retention AI router (Fast, Balanced, Coding, Reasoning + Ollama local support), Schematic-to-Rendering conversion from 2D site plans, and per-page/per-tab Audio Walkthrough Guides.',
                },
                {
                  icon: Calculator,
                  title: '15–30 Yr LIHTC Cash Flow, Twin & HTC',
                  desc: 'Low/Base/High sensitivity, 9% + 4% Twin Phase Splitter, Post-2025 25% Bond Test, Income Averaging (≤60% AMI), PBVs, Subordinated PM Fees, HTC §50(c) basis cuts & 15-Yr Deferred Fee payoff test.',
                },
                {
                  icon: Layers,
                  title: 'Excel (.xlsx) Round-Trip & Version Diff',
                  desc: 'Import existing developer or syndicator Excel pro formas directly into DealCycle, export multi-sheet .xlsx workbooks, and save/compare PostgreSQL versions side-by-side to see what moved the gap.',
                },
                {
                  icon: MapPin,
                  title: 'Live Census ACS, HUD QCT/DDA & Lease-Up',
                  desc: 'Enter any US address for live HUD QCT/DDA 130% Basis Boost, FEMA Flood, Opportunity Zone, US Census ACS tract demographics, AMI rent discounts, lease-up absorption, and Property Mgmt PUPM sign-off.',
                },
                {
                  icon: ShieldCheck,
                  title: 'Upload-Any-State QAP & Conflict Detector',
                  desc: 'Upload any state QAP into a split-screen PDF viewer + editable extraction panel to store credit caps, cost caps, bond limits & scoring rules — paired with an automated multi-funding conflict engine.',
                },
                {
                  icon: FileSearch,
                  title: 'Internal Channels, External Email Capture & Vault',
                  desc: 'Unify internal SOW-linked project channels with external Outlook/Gmail conversations — import .eml threads in 1 click or BCC your unique deal-@inbound address, paired with our 9-bucket Vault & split-screen Document Reviewer.',
                },
                {
                  icon: Landmark,
                  title: 'Partner SLAs, Permit Tracker & 10-Day Cure Clock',
                  desc: 'Stop architects and civil engineers from stalling deals. Send Mutual NDAs, CAD/Revit IP-protected MOUs, and Onboarding Packets for direct ?sign= e-sign — and issue 1-click 10-Day Cure Notices straight from stalled permits.',
                },
                {
                  icon: DollarSign,
                  title: 'Live ACR, Draws, Invoices & Custom Templates',
                  desc: 'Exact-decimal construction finance with hard 422 Lien Waiver gates, duplicate-invoice blocking, QuickBooks/Yardi CSV export, live HMAC webhooks, custom org template library, and native SHA-256 ESIGN/UETA execution.',
                },
                {
                  icon: HardHat,
                  title: 'Optional Workforce & CDC Impact + Consulting',
                  desc: 'Purposeful developers can toggle on the 7-Gate Workforce & CHW Support Program with a strict 3-Record Privacy Firewall (GC/Funders never see CHW support records), HUD Section 3 tracking, and implementation consulting.',
                },
              ].map(({ icon: Icon, title, desc }) => (
                <div key={title} className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-2.5">
                  <div className="w-9 h-9 rounded-lg bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
                    <Icon className="w-4 h-4" />
                  </div>
                  <div className="font-bold text-white text-sm">{title}</div>
                  <p className="text-slate-400 leading-relaxed">{desc}</p>
                </div>
              ))}
            </div>
          </section>

          {/* FULL 12-STAGE PROGRESSIVE UNDERWRITING ARCHITECTURE */}
          <section className="border-t border-slate-800 bg-slate-900/20 py-14">
            <div className="max-w-6xl mx-auto px-4 sm:px-6 space-y-6">
              <div>
                <div className="text-xs font-mono uppercase tracking-widest text-emerald-400">
                  Progressive Stage-Gate Discipline
                </div>
                <h2 className="text-2xl sm:text-3xl font-bold text-white mt-1">
                  12 Gated Stages — Capital Escalates Only When a Deal Earns It
                </h2>
                <p className="text-sm text-slate-400 mt-1.5 max-w-3xl">
                  Every opportunity advances through twelve structured hurdles before breaking ground — preventing teams from burning non-recoverable civil, legal, and predevelopment dollars on un-financeable sites.
                </p>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 text-xs">
                {[
                  ['01. Lead', 'Raw land lead, broker package, or faith-based / municipal inquiry'],
                  ['02. Intake', 'Structured property record with APN, sponsor contact, and parcel docs'],
                  ['03. Initial Screen', 'Density, parcel geometry, and optional tenant unit screening'],
                  ['04. Site Qualification', 'Zoning, setbacks, flood zone (FEMA), QCT/DDA, and abnormal site costs'],
                  ['05. Prelim Underwriting', 'Draft Sources & Uses, 4%/9% LIHTC sizing, and 25% Bond Rule test'],
                  ['06. Due Diligence', 'Phase I/II ESA, Geotech, ALTA Survey, Market Study, and Title'],
                  ['07. Site Control', 'Executed PSA, Purchase Option, or Institutional Ground Lease'],
                  ['08. Full Underwriting', 'GMP hard costs, syndicator pricing, debt sizing, and 4-case stress tests'],
                  ['09. Investment Committee', 'Delegated authority sign-off ($25k–$1M+) and predev spending cap'],
                  ['10. Financing', 'State bond allocation, LIHTC reservation, soft funds, and loan docs'],
                  ['11. Financial Closing', 'Balanced capital stack, 30-party closing checklist, and predev reimbursement'],
                  ['12. Active Construction', '1-click graduation into SOW Tasks, Permits, Contracts, ACR & Lender Draws'],
                ].map(([stage, desc]) => (
                  <div key={stage} className="bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-1">
                    <div className="font-mono font-bold text-emerald-400">{stage}</div>
                    <div className="text-slate-400 leading-relaxed">{desc}</div>
                  </div>
                ))}
              </div>
            </div>
          </section>

          {/* UNDERWRITING, STRESS TESTS & GOVERNANCE DEEP DIVE */}
          <section className="border-t border-slate-800 py-14">
            <div className="max-w-6xl mx-auto px-4 sm:px-6 grid md:grid-cols-3 gap-6 text-xs">
              <div className="bg-slate-900 border border-slate-800 rounded-xl p-6 space-y-2.5">
                <div className="font-mono text-[11px] uppercase tracking-wider text-emerald-400 font-bold">
                  Yield Staircase &amp; Deterministic Math
                </div>
                <p className="text-slate-300 leading-relaxed">
                  Reconciles <strong className="text-white">Zoning Max → Planning Yield → Underwritten Yield</strong> after setbacks, parking, and stormwater. Underwriting runs in deterministic server code (TDC, Eligible Basis, 25% Bond Test, DSCR-sized permanent mortgage, and 15% Developer Fee cap) — never fragile spreadsheets or AI guesswork.
                </p>
              </div>
              <div className="bg-slate-900 border border-slate-800 rounded-xl p-6 space-y-2.5">
                <div className="font-mono text-[11px] uppercase tracking-wider text-emerald-400 font-bold">
                  4-Case Stress Testing &amp; Resilience
                </div>
                <p className="text-slate-300 leading-relaxed">
                  Every deal is stress-tested against construction inflation (+10%–12%), operating expense hikes (+20%), interest rate shocks (+100–200 bps), and equity pricing drops — showing immediately whether deferred developer fee absorbs the gap and rating each deal <strong className="text-white">Resilient, Moderate, Fragile, or Vulnerable</strong>.
                </p>
              </div>
              <div className="bg-slate-900 border border-slate-800 rounded-xl p-6 space-y-2.5">
                <div className="font-mono text-[11px] uppercase tracking-wider text-emerald-400 font-bold">
                  Multi-Tenant Governance &amp; Audit Ledger
                </div>
                <p className="text-slate-300 leading-relaxed">
                  Strict <strong className="text-white">PostgreSQL 18 tenant isolation</strong>, role-based access control (RBAC), immutable audit events, state-machine transition logs, Two-Tier Admin (<strong className="text-white">Team Admin</strong> + <strong className="text-white">Master Admin God View</strong>), and a dedicated <strong className="text-sky-300">Lender &amp; Syndicator Desk</strong>.
                </p>
              </div>
            </div>
          </section>

          {/* PRICING MODEL & PLANS (Value-First, Unlimited Users, Quote-Based Enterprise) */}
          <section id="pricing" className="border-t border-slate-800 bg-slate-900/20 py-14">
            <div className="max-w-6xl mx-auto px-4 sm:px-6 space-y-8">
              <div className="flex flex-wrap items-end justify-between gap-4">
                <div>
                  <div className="text-xs font-mono uppercase tracking-widest text-emerald-400">
                    Simple, Aligned Pricing Architecture
                  </div>
                  <h2 className="text-2xl sm:text-3xl font-bold text-white mt-1">
                    Unlimited Users. No Per-Seat Fees. Built-In Cycle AI Included.
                  </h2>
                  <p className="text-sm text-slate-400 mt-1.5 max-w-3xl">
                    Invite your architects, civil engineers, GCs, syndicators, lenders, and CPAs at zero extra seat cost. Scale cleanly from a single 50-unit community build to a multi-billion-dollar institutional portfolio.
                  </p>
                </div>
              </div>

              <div className="grid md:grid-cols-3 gap-5 text-xs">
                {[
                  {
                    tier: '1. Pre-Development Studio',
                    badge: 'Before Breaking Ground',
                    priceLabel: 'Flat Monthly · Unlimited Team Seats',
                    desc: 'For developers and acquisitions teams sourcing land, running deterministic LIHTC underwriting, and clearing feasibility before committing hard capital.',
                    bullets: [
                      '12-Stage Deal Pipeline & Public Intake Form',
                      '4%/9% LIHTC Pencil Test, 9%+4% Twin, 15–30 Yr Cash Flow & HTC',
                      'Live Census ACS, HUD QCT/DDA, FEMA Flood & Upload-Any-State QAP',
                      'Built-In Cycle AI + Audio Guide & Excel (.xlsx) Round-Trip / Version Diff',
                    ],
                    highlight: false,
                  },
                  {
                    tier: '2. Active Development OS',
                    badge: 'Full Deal Room · Everybody in the Room',
                    priceLabel: 'Per Active Build · Soft-Cost Eligible',
                    desc: 'One shared room for the entire development team — invite your Architects, Engineers, GC, Lender, Syndicator & CPA at zero extra seat cost.',
                    bullets: [
                      'Everything in Pre-Development Studio',
                      'Partner Onboarding NDAs/SLAs, Custom Templates & Direct ?sign= E-Sign',
                      'Internal SOW Channels + External Email Capture (.eml Import & BCC-to-Deal)',
                      'Contract-Gated SOW Tasks, Permits (10-Day Notice to Cure), ACR, Draws & Lender Desk',
                    ],
                    highlight: true,
                  },
                  {
                    tier: '3. Enterprise, Impact & Consulting',
                    badge: 'Multi-Project + Workforce / CDC Add-On',
                    priceLabel: 'Custom Portfolio & Advisory Engagement',
                    desc: 'For multi-project portfolios, housing authorities, and purposeful developers adding Workforce & CDC Impact programs with hands-on implementation support.',
                    bullets: [
                      'Multi-Project Portfolio & Master Admin Controls',
                      'Optional Workforce & CDC Impact Module (7 Gates, 240h Curriculum, Section 3)',
                      'Strict 3-Record Privacy Firewall for Confidential CHW Support',
                      'Hands-On Implementation & Program Consulting Services',
                    ],
                    highlight: false,
                  },
                ].map((p) => (
                  <div
                    key={p.tier}
                    className={`rounded-2xl p-5 flex flex-col justify-between space-y-5 border ${
                      p.highlight
                        ? 'bg-slate-900 border-emerald-500/50 shadow-lg shadow-emerald-950/40'
                        : 'bg-slate-900/80 border-slate-800'
                    }`}
                  >
                    <div className="space-y-3">
                      <span
                        className={`inline-block px-2 py-0.5 rounded font-mono text-[10px] uppercase ${
                          p.highlight
                            ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                            : 'bg-slate-800 text-slate-300 border border-slate-700'
                        }`}
                      >
                        {p.badge}
                      </span>
                      <div>
                        <div className="text-base font-bold text-white">{p.tier}</div>
                        <div className="text-[11px] font-mono text-emerald-400 mt-1">{p.priceLabel}</div>
                      </div>
                      <p className="text-slate-400 leading-relaxed">{p.desc}</p>
                      <ul className="space-y-1.5 pt-2 border-t border-slate-800/80 text-slate-300">
                        {p.bullets.map((b) => (
                          <li key={b} className="flex items-start gap-1.5">
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                            <span>{b}</span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    <button
                      onClick={scrollToIntake}
                      className={`w-full py-2.5 rounded-lg font-bold text-xs cursor-pointer transition-colors ${
                        p.highlight
                          ? 'bg-emerald-400 hover:bg-emerald-300 text-slate-950'
                          : 'bg-slate-950 hover:bg-slate-800 border border-slate-700 text-white'
                      }`}
                    >
                      Request Custom Quote
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </section>

          {/* EVERGREEN EXECUTIVE BRIEFING WEBINAR REGISTRATION & INTERACTIVE PLAYER */}
          <section id="evergreen-webinar" className="border-t border-slate-800 bg-slate-900/50 py-14 px-4 sm:px-6">
            <div className="max-w-6xl mx-auto space-y-8">
              <div className="grid lg:grid-cols-12 gap-6 items-start">
                <div className="lg:col-span-6 space-y-4">
                  <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs font-mono">
                    <Video className="w-3.5 h-3.5" /> On-Demand Executive Briefing · 35 Minutes
                  </div>
                  <h2 className="text-2xl sm:text-3xl font-bold text-white tracking-tight leading-snug">
                    How to Underwrite LIHTC Deals in 15 Minutes &amp; Stop Partner Stalls With One OS
                  </h2>
                  <p className="text-sm text-slate-300 leading-relaxed">
                    Watch our on-demand executive briefing built for real estate principals, VPs of Development, CDCs, and Housing Authorities. See how teams replace Dealpath, fragile Excel models, DocuSign, Procore, and Rabbet — and choose between <strong className="text-white">Multi-Tenant SaaS</strong> or a <strong className="text-emerald-300">Private Single-Tenant Edition</strong> branded to your firm.
                  </p>

                  <div className="bg-slate-950 border border-slate-800 rounded-xl overflow-hidden">
                    <video
                      src="/dealcycle-preview-60s.mp4?v=02b18ae"
                      controls
                      playsInline
                      preload="metadata"
                      className="w-full aspect-video bg-slate-950"
                    />
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {onOpenWebinarRoom && (
                      <button
                        type="button"
                        onClick={onOpenWebinarRoom}
                        className="flex-1 py-2.5 px-3 rounded-xl bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <Play className="w-3.5 h-3.5" /> Enter Full Executive Briefing Room →
                      </button>
                    )}
                    <a
                      href="/DealCycle_Tech_Stack_Audit_Checklist.pdf"
                      download="DealCycle_Tech_Stack_Audit_Checklist.pdf"
                      className="py-2.5 px-3 rounded-xl bg-slate-950 hover:bg-slate-800 border border-slate-700 text-slate-200 font-semibold text-xs inline-flex items-center justify-center"
                    >
                      1-Page Audit PDF
                    </a>
                  </div>

                  <div className="space-y-2.5 text-xs pt-1">
                    {WEBINAR_CHAPTERS.map((ch, idx) => (
                      <button
                        key={ch.num}
                        type="button"
                        onClick={() => setActiveChapter(idx)}
                        className={`w-full text-left p-3 rounded-xl border transition-colors cursor-pointer flex items-center justify-between gap-3 ${
                          activeChapter === idx
                            ? 'bg-slate-900 border-emerald-500/50 text-white'
                            : 'bg-slate-950/70 border-slate-800 text-slate-300 hover:border-slate-700'
                        }`}
                      >
                        <div className="flex items-center gap-2.5">
                          <span className="font-mono text-emerald-400 font-bold">{ch.num}</span>
                          <span className="font-semibold">{ch.title}</span>
                        </div>
                        <span className="font-mono text-[10px] text-slate-500 shrink-0">{ch.duration}</span>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="lg:col-span-6 bg-slate-900 border border-emerald-500/35 rounded-2xl p-6 space-y-5 shadow-xl">
                  {!webUnlocked ? (
                    <>
                      <div className="space-y-1">
                        <span className="text-[10px] font-mono uppercase tracking-wider text-emerald-400 font-bold">
                          Instant Access + Founding Partner Briefing
                        </span>
                        <h3 className="text-lg font-bold text-white">Register to Watch the Interactive Briefing Now</h3>
                        <p className="text-xs text-slate-400">
                          Unlock all 4 narrated briefing chapters immediately and reserve a 20-minute live deal walkthrough (bring 1 real site address or Excel proforma).
                        </p>
                      </div>

                      <form onSubmit={handleRegisterWebinar} className="space-y-3 text-xs">
                        <div className="grid sm:grid-cols-2 gap-3">
                          <input
                            required
                            value={webName}
                            onChange={(e) => setWebName(e.target.value)}
                            placeholder="Your Full Name"
                            className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-2.5 text-slate-200"
                          />
                          <input
                            required
                            value={webOrg}
                            onChange={(e) => setWebOrg(e.target.value)}
                            placeholder="Company / Development Firm"
                            className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-2.5 text-slate-200"
                          />
                        </div>
                        <input
                          required
                          type="email"
                          value={webEmail}
                          onChange={(e) => setWebEmail(e.target.value)}
                          placeholder="Work Email Address"
                          className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2.5 text-slate-200"
                        />
                        <div className="grid sm:grid-cols-2 gap-3">
                          <select
                            value={webRole}
                            onChange={(e) => setWebRole(e.target.value)}
                            className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-2.5 text-slate-200"
                          >
                            <option>Developer / Principal</option>
                            <option>VP of Development / Acquisitions</option>
                            <option>Housing Authority / CDC</option>
                            <option>Lender / Syndicator / CPA</option>
                            <option>Architect / Civil / GC Partner</option>
                          </select>
                          <select
                            value={webInterest}
                            onChange={(e) => setWebInterest(e.target.value)}
                            className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-2.5 text-slate-200"
                          >
                            <option>Multi-Tenant SaaS (Founding Rate)</option>
                            <option>Private Single-Tenant Branded Edition</option>
                            <option>Enterprise Portfolio + Workforce/CDC</option>
                            <option>Evaluating Both Options</option>
                          </select>
                        </div>
                        <button
                          type="submit"
                          disabled={webSubmitting}
                          className="w-full py-3 rounded-xl bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-bold text-sm flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                        >
                          <Play className="w-4 h-4" />
                          {webSubmitting ? 'Unlocking Briefing…' : 'Unlock & Watch Briefing Now'}
                        </button>
                      </form>

                      <div className="bg-slate-950/80 border border-slate-800 rounded-xl p-3 text-[11px] text-slate-400 flex items-center justify-between gap-2">
                        <span>Prefer to skip straight to the interactive chapters?</span>
                        <button
                          type="button"
                          onClick={() => setWebUnlocked(true)}
                          className="text-emerald-400 hover:text-emerald-300 font-semibold underline cursor-pointer shrink-0"
                        >
                          Preview Now →
                        </button>
                      </div>
                    </>
                  ) : (
                    <div className="space-y-4 text-xs">
                      <div className="flex items-center justify-between gap-2 border-b border-slate-800 pb-3">
                        <div>
                          <span className="text-[10px] font-mono uppercase text-emerald-400 font-bold">
                            Chapter {WEBINAR_CHAPTERS[activeChapter].num} of {WEBINAR_CHAPTERS.length} · Interactive Briefing
                          </span>
                          <h3 className="text-base font-bold text-white mt-0.5">
                            {WEBINAR_CHAPTERS[activeChapter].title}
                          </h3>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            if (playingChapter === activeChapter) {
                              stopCycleSpeech();
                              setPlayingChapter(null);
                            } else {
                              setPlayingChapter(activeChapter);
                              speakCycleText(WEBINAR_CHAPTERS[activeChapter].script, {
                                onEnd: () => setPlayingChapter(null),
                              });
                            }
                          }}
                          className={`px-3 py-1.5 rounded-lg font-bold inline-flex items-center gap-1.5 cursor-pointer shrink-0 ${
                            playingChapter === activeChapter
                              ? 'bg-rose-500/20 border border-rose-500/40 text-rose-300'
                              : 'bg-emerald-400 hover:bg-emerald-300 text-slate-950'
                          }`}
                        >
                          {playingChapter === activeChapter ? (
                            <>
                              <Square className="w-3 h-3" /> Stop Narration
                            </>
                          ) : (
                            <>
                              <Volume2 className="w-3.5 h-3.5" /> Play Chapter Audio
                            </>
                          )}
                        </button>
                      </div>

                      <ul className="space-y-2.5 bg-slate-950 border border-slate-800 rounded-xl p-4 text-slate-200">
                        {WEBINAR_CHAPTERS[activeChapter].bullets.map((b) => (
                          <li key={b} className="flex items-start gap-2">
                            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                            <span className="leading-relaxed">{b}</span>
                          </li>
                        ))}
                      </ul>

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                        <div className="flex gap-2">
                          <button
                            type="button"
                            disabled={activeChapter === 0}
                            onClick={() => {
                              stopCycleSpeech();
                              setPlayingChapter(null);
                              setActiveChapter((c) => Math.max(0, c - 1));
                            }}
                            className="px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-slate-300 disabled:opacity-40 cursor-pointer"
                          >
                            ← Previous
                          </button>
                          <button
                            type="button"
                            disabled={activeChapter === WEBINAR_CHAPTERS.length - 1}
                            onClick={() => {
                              stopCycleSpeech();
                              setPlayingChapter(null);
                              setActiveChapter((c) => Math.min(WEBINAR_CHAPTERS.length - 1, c + 1));
                            }}
                            className="px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-slate-300 disabled:opacity-40 cursor-pointer"
                          >
                            Next Chapter →
                          </button>
                        </div>
                        <button
                          type="button"
                          onClick={onEnterPlatform}
                          className="px-4 py-2 rounded-lg bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-bold inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          Launch Live Platform <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </section>

          {/* FRONT-AND-CENTER PUBLIC PROPERTY & PARTNERSHIP INTAKE FORM */}
          <section id="public-intake" className="border-t border-slate-800 bg-slate-900/30 py-14 px-4 sm:px-6">
            <PublicIntakePortal
              onSubmitOpportunity={onSubmitOpportunity || (() => {})}
              minUnits={minUnits}
            />
          </section>
        </main>
      )}

      <footer className="border-t border-slate-900 py-8 px-4 text-xs text-slate-500">
        <div className="max-w-6xl mx-auto space-y-5">
          <div className="flex flex-wrap items-center justify-center sm:justify-start gap-x-4 gap-y-2 text-[11px] text-slate-400">
            <span className="font-mono uppercase text-[10px] text-slate-500">Platform Modules:</span>
            <a href="/?page=lihtc-underwriting" className="hover:text-emerald-400">4%/9% LIHTC &amp; Twin</a>
            <a href="/?page=qap-market-intel" className="hover:text-emerald-400">State QAP &amp; Census ACS</a>
            <a href="/?page=partner-accountability" className="hover:text-emerald-400">Partner NDAs, SLAs &amp; E-Sign</a>
            <a href="/?page=permits-email" className="hover:text-emerald-400">Permits &amp; 10-Day Cure</a>
            <a href="/?page=renderings-studio" className="hover:text-emerald-400">Renderings Studio</a>
            <a href="/?page=construction-draws" className="hover:text-emerald-400">ACR &amp; Lender Draws</a>
            <a href="/?page=single-tenant" className="hover:text-emerald-400">Private Single-Tenant Edition</a>
            <a href="/?webinar=live" className="hover:text-emerald-400 text-emerald-300">Executive Webinar</a>
          </div>
          <div className="flex flex-col sm:flex-row items-center justify-between gap-2 pt-3 border-t border-slate-900">
            <span>DealCycle (dealcycle.co) · Multi-Tenant &amp; Private Single-Tenant Real Estate Development Operating System</span>
            <div className="flex items-center gap-4">
              <button onClick={() => setPageView('home')} className="hover:text-emerald-400 cursor-pointer">Platform</button>
              <a href="/?page=compare" onClick={(e) => { e.preventDefault(); setPageView('competitors'); }} className="hover:text-emerald-400 cursor-pointer">Compare</a>
              <button onClick={scrollToIntake} className="hover:text-emerald-400 cursor-pointer">Submit Property</button>
              <button onClick={onEnterPlatform} className="text-emerald-400 hover:text-emerald-300 font-semibold cursor-pointer">Sign In</button>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
};
