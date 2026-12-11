import React, { useEffect, useState } from 'react';
import {
  Building2,
  ArrowLeft,
  ArrowRight,
  Play,
  Pause,
  Volume2,
  Square,
  CheckCircle2,
  ShieldCheck,
  Sparkles,
  Send,
  Clock,
  Users,
  Lock,
} from 'lucide-react';
import { devosApi } from '../utils/devosApi';
import { speakCycleText, stopCycleSpeech } from '../utils/cycleAudioGuide';

// Optional: Drop in a recorded full-length Loom/MP4 URL here anytime to replace the 10-slide narrated player
const WEBINAR_RECORDED_MP4_URL = '';

interface Slide {
  id: number;
  tag: string;
  headline: string;
  subhead: string;
  metric?: { value: string; label: string; tone?: 'emerald' | 'rose' | 'sky' };
  bullets: string[];
  narration: string;
}

const WEBINAR_SLIDES: Slide[] = [
  {
    id: 1,
    tag: '01 · THE REAL BOTTLENECK',
    headline: 'Why Getting to 10,000 Units Breaks Down Before Groundbreaking',
    subhead: 'The hardest part of multifamily & affordable housing development isn’t finding land — it’s surviving the friction between finding a site and closing.',
    metric: { value: '$150k–$400k', label: 'Average pre-dev capital burned per stalled or un-financeable site', tone: 'rose' },
    bullets: [
      'Teams spend 4–9 months before catching a QAP cap, 25% bond test, Davis-Bacon conflict, or missing basis boost.',
      'One unaccountable architect or civil engineer stalling plan-check corrections costs $100k–$300k/month in carry.',
      'Every affordable deal involves 20–30 stakeholders working across disconnected inboxes and broken spreadsheets.',
    ],
    narration:
      'Welcome to the DealCycle Executive Briefing. If you develop multifamily or affordable housing, you already know the hardest part of scaling to 1,000 or 10,000 units is the friction between identifying a site and actually breaking ground. Teams routinely burn 150 to 400 thousand dollars in pre-development capital before catching a state QAP cap, a 25 percent bond test, or a missing basis boost — and one stalled architect or civil engineer can freeze a permit for a year.',
  },
  {
    id: 2,
    tag: '02 · THE 5-TOOL FRAGMENTATION TAX',
    headline: 'You’re Paying $40k–$120k/yr Across Five Disconnected Tools',
    subhead: 'Dealpath, Excel, DocuSign, Procore, and Rabbet each solve one slice — and drop data at every handoff.',
    metric: { value: '5 Silos', label: 'Dealpath · Excel · DocuSign · Procore · Rabbet/Northspyre', tone: 'rose' },
    bullets: [
      'Dealpath stops cold at financial closing — zero LIHTC math, zero permits, zero construction draws.',
      'Procore is built GC-first, not Developer-first — no capital stacks, no syndicators, no bond tests.',
      'Per-seat pricing punishes you for inviting architects, engineers, lenders, and CPAs into the same room.',
    ],
    narration:
      'Look at the fragmentation tax developers pay today: Dealpath for sourcing, fragile 30-tab Excel sheets for underwriting, DocuSign for agreements, Procore for field tasks, and Rabbet or Northspyre for draws. That stack costs 40 to 120 thousand dollars a year, often per seat — which punishes collaboration and forces everyone back into buried email attachments.',
  },
  {
    id: 3,
    tag: '03 · SHIFT #1 — 15-MINUTE LIHTC UNDERWRITING',
    headline: 'Deterministic 4%/9% LIHTC, 9%+4% Twin & Excel (.xlsx) Round-Trip',
    subhead: 'Run bank-grade underwriting in 15 minutes without rebuilding spreadsheets from scratch.',
    metric: { value: '15 Min', label: 'Raw address to deterministic Pencil Test, Twin Split & 30-Yr Cash Flow', tone: 'emerald' },
    bullets: [
      'IRC §42 engine: Eligible/Qualified Basis, 130% QCT/DDA Boost, Post-2025 25% Bond Test & 15% Dev Fee Cap.',
      '9% + 4% Twin Phase Splitter, 15–30 Yr Cash Flow, Income Averaging (≤60% AMI), PBVs, Subordinated PM Fees & HTC §50(c).',
      'Import existing Excel (.xlsx) proformas, export 3-sheet .xlsx workbooks, and diff saved versions side-by-side.',
    ],
    narration:
      'Shift number one is 15-minute deterministic underwriting. In DealCycle Feasibility Studio, you adjust unit mix, hard costs, credit pricing, and debt terms for an instant pencil test. You can split a 9 percent and 4 percent Twin deal, model 15 to 30 year cash flow with Historic Tax Credits and subordinated management fees, and import or export multi-sheet Excel dot-xlsx workbooks with side-by-side version comparison.',
  },
  {
    id: 4,
    tag: '04 · LIVE FEDERAL DATA & ANY-STATE QAP',
    headline: 'Enter Any U.S. Address. Upload Any State’s QAP PDF.',
    subhead: 'Zero geographic lock-in — works across all 50 states with live Census, HUD, FEMA & conflict checks.',
    metric: { value: '50 States', label: 'Live US Census ACS · HUD QCT/DDA · FEMA Flood · Dual-Panel QAP', tone: 'sky' },
    bullets: [
      'Live US Census ACS tract demographics (income, rent, rent-burden, unemployment), AMI rent discounts & lease-up absorption.',
      'Dual-Panel QAP Analyzer: inspect the original state QAP PDF on the left while verifying/editing extracted caps & deadlines on the right.',
      'Automated Multi-Funding Conflict Engine catches Davis-Bacon, IRC §50(c), bond caps, and SLR clashes across HOME, CDBG, HTC & Bonds.',
    ],
    narration:
      'Enter any US street address to pull live federal US Census ACS demographics, HUD QCT and DDA boost status, FEMA flood zones, and lease-up absorption. Developing in multiple states? Upload any state QAP PDF into our side-by-side viewer to inspect the original PDF on the left while verifying caps and scoring rules on the right — plus automatic Davis-Bacon and bond-cap conflict detection.',
  },
  {
    id: 5,
    tag: '05 · SHIFT #2 — DAY-1 PARTNER ACCOUNTABILITY',
    headline: 'Stop Architects & Civil Engineers From Holding Your Project Hostage',
    subhead: 'Built-in NDAs, CAD/Revit IP-protected MOUs, and direct ?sign= e-signatures with zero login.',
    metric: { value: '60 Sec', label: 'Send NDA or Performance SLA → Partner signs via ?sign= link (SHA-256 Sealed)', tone: 'emerald' },
    bullets: [
      '5 built-in Legal Agreements: Mutual NDA, Architect/Civil MOU & Performance SLA (native CAD/Revit IP ownership), Onboarding Packet (W-9/COI/E&O), 10-Day Cure Notice & Subcontractor MSA.',
      'Upload your own firm templates into PostgreSQL and send directly for in-platform SHA-256 E-Sign — zero DocuSign fees, zero download-sign-reupload loop.',
      'Contract-Gated SOW Board: executing a missing contract automatically unblocks linked SOW tasks.',
    ],
    narration:
      'Shift number two is day-one partner accountability. Never start design without a signed NDA, an Architect or Civil Engineer MOU with native CAD and Revit IP ownership, and a binding cure period. In DealCycle, you click Send to Partner to generate a direct signing link. Partners sign in 60 seconds with zero login, and both parties immediately receive the cryptographically sealed SHA-256 PDF certificate.',
  },
  {
    id: 6,
    tag: '06 · PERMIT CURE CLOCK & EMAIL CAPTURE',
    headline: '1-Click 10-Day Permit Notice to Cure + Outlook/Gmail Thread Capture',
    subhead: 'Keep municipal plan-check deadlines and external partner emails locked inside the deal record.',
    metric: { value: '10-Day Clock', label: '1-click SHA-256 Notice to Cure straight from stalled permit corrections', tone: 'rose' },
    bullets: [
      'Municipal Permit Tracker logs every city plan-check correction item and lets you issue a Formal 10-Day Notice to Cure in 1 click.',
      'Internal SOW-linked channels + 1-click Outlook/Gmail .eml & thread import right inside Messages.',
      'Unique per-deal BCC email address (deal-@inbound.dealcycle.co) automatically files partner, city, and lender emails.',
    ],
    narration:
      'When a civil engineer or architect stalls city plan-check corrections, one click inside the Permit Tracker generates a formal SHA-256 sealed 10-Day Notice to Cure listing every open city comment. And inside Messages, your team can import Outlook or Gmail threads in one click or BCC your deal-specific inbound address so no critical email is ever lost.',
  },
  {
    id: 7,
    tag: '07 · SHIFT #3 — LAND-TO-DRAW CONTINUITY & VISION',
    headline: 'One Click From Stage 12 Closing Into Active Draws & Renderings',
    subhead: 'Exact-decimal ACR, duplicate-invoice blocking, Lender Desk, Renderings Studio & Cycle AI.',
    metric: { value: '100% Unified', label: 'Pre-Dev → Renderings → Permits → ACR → Lender Draws → Workforce', tone: 'emerald' },
    bullets: [
      'Dedicated Renderings & Site Plans Studio: upload a 2D schematic and generate 7 architectural camera angles for city council & syndicator decks.',
      'Bank-grade ACR budgets, PostgreSQL duplicate-invoice blocker, QuickBooks/Yardi CSV export & hard 422 Lien Waiver draw gates.',
      'Built-in 4-lane Zero-Data-Retention Cycle AI, Per-Tab Audio Walkthrough Guides, and a Self-Service Help Center.',
    ],
    narration:
      'When a deal closes, one click promotes it into active execution. You get a dedicated Renderings and Site Plans Studio to turn 2D schematics into multi-angle city council visuals, exact-decimal ACR budgets with duplicate-invoice blocking and hard lien waiver draw gates, a dedicated Lender and Syndicator Desk, plus built-in Zero-Data-Retention Cycle AI and per-tab audio guides so your whole team adopts it on day one.',
  },
  {
    id: 8,
    tag: '08 · HONEST MARKET COMPARISON',
    headline: '15 Enterprise Capabilities. One Platform. Unlimited Users.',
    subhead: 'Why DealCycle replaces Rabbet, Northspyre, Dealpath, Procore & DocuSign at a fraction of the cost.',
    metric: { value: '15 / 15', label: 'Full lifecycle coverage vs. fragmented $40k–$120k/yr legacy stacks', tone: 'emerald' },
    bullets: [
      'Rabbet & Northspyre ($10k–$40k/yr): Zero pre-dev pipeline, zero LIHTC/QAP underwriting, zero partner SLA/permit cure clocks.',
      'Dealpath ($15k–$50k/yr) & Procore ($10k–$80k/yr): Stop at closing or built GC-first with steep per-seat/volume fees.',
      'DealCycle includes unlimited users — invite every architect, civil engineer, GC, lender, syndicator & CPA at $0 extra seat cost.',
    ],
    narration:
      'Compare DealCycle side-by-side against the legacy stack. Rabbet and Northspyre start too late. Dealpath stops at closing. Procore is built for general contractors, not LIHTC developers. DealCycle gives you all 15 capabilities in one PostgreSQL 18 operating system with unlimited users — billable directly to each project’s soft-cost budget.',
  },
  {
    id: 9,
    tag: '09 · TWO WAYS TO DEPLOY — FOUNDING OFFER',
    headline: 'Multi-Tenant SaaS or Your Own Private Single-Tenant Edition',
    subhead: 'Choose the exact ownership & privacy model that fits your development firm.',
    metric: { value: '$500 / mo', label: 'Founding Partner Year-1 Rate (5 Slots) · Or Private Branded Single-Tenant', tone: 'emerald' },
    bullets: [
      'Multi-Tenant SaaS (dealcycle.co): Pre-Dev Studio ($495–$750/mo) or Active Dev OS ($1,250/mo + per-build, soft-cost eligible). Founding Partner special: $500/mo flat for Year 1.',
      'Private Single-Tenant Edition: Branded exclusively to your firm (os.yourfirm.com), isolated PostgreSQL 18 DB, multi-state unlocked, internal-use license ($25k–$50k setup + $1,500–$2,500/mo).',
      'Zero Data Retention AI: Your historical costs, proformas, and deals are never shared or used to train outside models.',
    ],
    narration:
      'You can deploy DealCycle two ways. Option one is Multi-Tenant SaaS on dealcycle.co with unlimited users — and for the next five Founding Partners from this briefing, we are locking in 500 dollars a month flat for Year One. Option two is our Private Single-Tenant Edition, branded exclusively to your firm on your own domain and isolated PostgreSQL 18 database across all 50 states.',
  },
  {
    id: 10,
    tag: '10 · NEXT STEP — LIVE 20-MINUTE DEAL TEST DRIVE',
    headline: 'Bring One Real Property Address or Excel Proforma. Test It Live.',
    subhead: 'Don’t take our word for it — let’s underwrite one of your actual deals live in 20 minutes.',
    metric: { value: '20 Min', label: 'Live Deal Walkthrough · Multi-Tenant or Private Single-Tenant Quote', tone: 'emerald' },
    bullets: [
      'We’ll pull live Census ACS + HUD QCT/DDA on your real site address and run a 4%/9% Twin pencil test together.',
      'We’ll walk through a live ?sign= Partner SLA, Permit 10-Day Notice to Cure, and Private Branded preview.',
      'Use the Founding Partner booking card on the right to lock your slot or ask a question below.',
    ],
    narration:
      'Your next step is simple: book a 20-minute live deal walkthrough using the card on your screen. Bring one real street address or one Excel proforma you are working on right now, and we will underwrite it live together inside DealCycle. Thank you for watching — let’s go build.',
  },
];

interface Props {
  onBackHome: () => void;
  onEnterPlatform: () => void;
}

export const EvergreenWebinarRoom: React.FC<Props> = ({ onBackHome, onEnterPlatform }) => {
  const [registered, setRegistered] = useState(false);
  const [regName, setRegName] = useState('');
  const [regOrg, setRegOrg] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regInterest, setRegInterest] = useState('Multi-Tenant SaaS (Founding Rate $500/mo)');
  const [submitting, setSubmitting] = useState(false);

  // Webinar Room Player State
  const [slideIdx, setSlideIdx] = useState(0);
  const [autoPlay, setAutoPlay] = useState(false);
  const [speaking, setSpeaking] = useState(false);

  // Live Q&A / Walkthrough Booking inside Webinar Room
  const [qaText, setQaText] = useState('');
  const [qaSent, setQaSent] = useState(false);
  const [bookingSent, setBookingSent] = useState(false);

  useEffect(() => {
    return () => stopCycleSpeech();
  }, []);

  const playSlideNarration = (idx: number, chainAuto: boolean) => {
    const s = WEBINAR_SLIDES[idx];
    if (!s) return;
    setSpeaking(true);
    speakCycleText(s.narration, {
      onEnd: () => {
        setSpeaking(false);
        if (chainAuto && idx < WEBINAR_SLIDES.length - 1) {
          const next = idx + 1;
          setSlideIdx(next);
          setTimeout(() => playSlideNarration(next, true), 450);
        } else {
          setAutoPlay(false);
        }
      },
    });
  };

  const handleToggleAutoPlay = () => {
    if (autoPlay || speaking) {
      stopCycleSpeech();
      setAutoPlay(false);
      setSpeaking(false);
    } else {
      setAutoPlay(true);
      playSlideNarration(slideIdx, true);
    }
  };

  const handleJumpSlide = (idx: number) => {
    stopCycleSpeech();
    setSpeaking(false);
    setSlideIdx(idx);
    if (autoPlay) {
      playSlideNarration(idx, true);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!regEmail.trim()) return;
    setSubmitting(true);
    try {
      await devosApi.submitPublicRequest({
        requestType: 'DEMO_ACCESS',
        organizationName: regOrg.trim() || regName.trim() || 'Evergreen Webinar Attendee',
        contactName: regName.trim() || undefined,
        contactEmail: regEmail.trim(),
        roleOrSegment: `Evergreen Webinar · ${regInterest}`,
        notes: `Registered for DealCycle Evergreen Sales Webinar Room (${regInterest}).`,
      });
    } catch {
      // Allow entry even if offline
    } finally {
      setSubmitting(false);
      setRegistered(true);
    }
  };

  const handleSubmitQuestion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!qaText.trim()) return;
    try {
      await devosApi.submitPublicRequest({
        requestType: 'DEMO_ACCESS',
        organizationName: regOrg || 'Webinar Room Q&A',
        contactName: regName || 'Webinar Attendee',
        contactEmail: regEmail || 'webinar-guest@dealcycle.co',
        roleOrSegment: `Webinar Slide ${slideIdx + 1} Q&A`,
        notes: qaText.trim(),
      });
    } catch {
      // ignore
    }
    setQaText('');
    setQaSent(true);
    setTimeout(() => setQaSent(false), 4000);
  };

  const handleClaimOffer = async () => {
    try {
      await devosApi.submitPublicRequest({
        requestType: 'ENTERPRISE_QUOTE',
        organizationName: regOrg || regName || 'Webinar Offer Claim',
        contactName: regName || 'Webinar Attendee',
        contactEmail: regEmail || 'webinar-guest@dealcycle.co',
        roleOrSegment: `CLAIMED WEBINAR OFFER · ${regInterest}`,
        notes: `Clicked "Book 20-Min Live Deal Walkthrough / Claim Founding Offer" inside Evergreen Webinar Room on Slide ${slideIdx + 1}.`,
      });
    } catch {
      // ignore
    }
    setBookingSent(true);
  };

  const currentSlide = WEBINAR_SLIDES[slideIdx];
  const progressPct = Math.round(((slideIdx + 1) / WEBINAR_SLIDES.length) * 100);
  const showOfferHighlight = slideIdx >= 7; // Timed offer highlight activates on Slide 8-10

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col">
      {/* Top Bar */}
      <header className="border-b border-slate-800 bg-slate-950/95 sticky top-0 z-30 backdrop-blur-md">
        <div className="max-w-6xl mx-auto h-14 px-4 sm:px-6 flex items-center justify-between gap-3">
          <button onClick={onBackHome} className="flex items-center gap-2 text-xs text-slate-300 hover:text-white cursor-pointer">
            <ArrowLeft className="w-3.5 h-3.5" />
            <div className="w-7 h-7 rounded-lg bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
              <Building2 className="w-3.5 h-3.5" />
            </div>
            <span className="font-bold text-white">DealCycle</span>
            <span className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-400 border border-emerald-500/25">
              EVERGREEN WEBINAR
            </span>
          </button>

          <div className="flex items-center gap-2">
            <span className="hidden sm:inline-flex items-center gap-1.5 text-[11px] font-mono text-emerald-300 bg-emerald-500/10 border border-emerald-500/25 px-2.5 py-1 rounded-full">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" /> On-Demand Briefing Live
            </span>
            <button
              onClick={onEnterPlatform}
              className="px-3.5 py-1.5 rounded-lg bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-bold text-xs cursor-pointer"
            >
              Launch Platform →
            </button>
          </div>
        </div>
      </header>

      {!registered ? (
        /* ═══════════════════════════════════════════════════════════════ */
        /* STEP 1: HIGH-CONVERTING EVERGREEN REGISTRATION + 42s TRAILER    */
        /* ═══════════════════════════════════════════════════════════════ */
        <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-10 space-y-10">
          <div className="grid lg:grid-cols-12 gap-8 items-start">
            {/* Left: Pitch Hook + 42s Rendered HyperFrames Trailer */}
            <div className="lg:col-span-7 space-y-5">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs font-mono">
                <Clock className="w-3.5 h-3.5" /> Free On-Demand Executive Briefing · Instant Access
              </div>
              <h1 className="text-3xl sm:text-4xl font-bold text-white tracking-tight leading-tight">
                How Modern Developers Underwrite LIHTC Deals in 15 Minutes &amp; Eliminate Partner Stalls
              </h1>
              <p className="text-sm text-slate-300 leading-relaxed">
                Watch our complete 10-part executive webinar built for affordable housing &amp; multifamily principals, VPs of Development, CDCs, and Housing Authorities. Preview the 42-second trailer below, then enter the full narrated briefing room.
              </p>

              {/* Embedded 42-Second HyperFrames HD Pitch Trailer */}
              <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shadow-2xl">
                <video
                  src="/dealcycle-pitch.mp4"
                  controls
                  playsInline
                  preload="metadata"
                  className="w-full aspect-video bg-slate-950"
                />
                <div className="px-4 py-2.5 bg-slate-950/90 border-t border-slate-800 flex items-center justify-between text-[11px] text-slate-400">
                  <span className="font-semibold text-slate-200">42-Second Executive Trailer · “The 10,000-Unit Clock”</span>
                  <span className="font-mono text-emerald-400">1080p HD · Sound On</span>
                </div>
              </div>
            </div>

            {/* Right: Registration Card */}
            <div className="lg:col-span-5 bg-slate-900 border border-emerald-500/40 rounded-2xl p-6 space-y-5 shadow-2xl">
              <div className="space-y-1">
                <span className="text-[10px] font-mono uppercase tracking-wider text-emerald-400 font-bold">
                  Enter the Full Webinar Room
                </span>
                <h2 className="text-xl font-bold text-white">Watch the Full Narrated Briefing Now</h2>
                <p className="text-xs text-slate-400">
                  Includes all 10 narrated slides, competitive cost breakdown, Founding Partner `$500/mo` rate, and Private Single-Tenant Edition details.
                </p>
              </div>

              <form onSubmit={handleRegister} className="space-y-3 text-xs">
                <input
                  required
                  value={regName}
                  onChange={(e) => setRegName(e.target.value)}
                  placeholder="Your Full Name"
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3.5 py-2.5 text-slate-100"
                />
                <input
                  required
                  value={regOrg}
                  onChange={(e) => setRegOrg(e.target.value)}
                  placeholder="Development Firm / Organization"
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3.5 py-2.5 text-slate-100"
                />
                <input
                  required
                  type="email"
                  value={regEmail}
                  onChange={(e) => setRegEmail(e.target.value)}
                  placeholder="Work Email Address"
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3.5 py-2.5 text-slate-100"
                />
                <select
                  value={regInterest}
                  onChange={(e) => setRegInterest(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3.5 py-2.5 text-slate-100"
                >
                  <option>Multi-Tenant SaaS (Founding Rate $500/mo)</option>
                  <option>Private Single-Tenant Branded Edition</option>
                  <option>Enterprise Portfolio + Workforce / CDC</option>
                  <option>Evaluating Both Options</option>
                </select>
                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-3 rounded-xl bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-bold text-sm flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  <Play className="w-4 h-4" />
                  {submitting ? 'Entering Webinar Room…' : 'Enter Full Webinar Room Now'}
                </button>
              </form>

              <div className="pt-3 border-t border-slate-800 flex items-center justify-between text-[11px] text-slate-400">
                <span className="flex items-center gap-1.5">
                  <Lock className="w-3.5 h-3.5 text-emerald-400" /> Zero spam · Instant access
                </span>
                <button
                  type="button"
                  onClick={() => setRegistered(true)}
                  className="text-emerald-400 hover:text-emerald-300 font-semibold underline cursor-pointer"
                >
                  Skip to Room →
                </button>
              </div>
            </div>
          </div>
        </main>
      ) : (
        /* ═══════════════════════════════════════════════════════════════ */
        /* STEP 2: FULL-SCREEN EVERGREEN WEBINAR ROOM (10 NARRATED SLIDES) */
        /* ═══════════════════════════════════════════════════════════════ */
        <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-8 space-y-6">
          <div className="grid lg:grid-cols-12 gap-6 items-start">
            {/* Left 8 Cols: Main Presentation Stage */}
            <div className="lg:col-span-8 space-y-4">
              {WEBINAR_RECORDED_MP4_URL ? (
                <video
                  src={WEBINAR_RECORDED_MP4_URL}
                  controls
                  autoPlay
                  playsInline
                  className="w-full aspect-video rounded-2xl border border-slate-800 bg-slate-900"
                />
              ) : (
                <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shadow-2xl">
                  {/* Top Progress Bar */}
                  <div className="h-1.5 bg-slate-800">
                    <div className="h-full bg-emerald-400 transition-all duration-300" style={{ width: `${progressPct}%` }} />
                  </div>

                  {/* Slide Canvas */}
                  <div className="p-6 sm:p-10 space-y-6 min-h-[420px] flex flex-col justify-between bg-gradient-to-br from-slate-900 via-slate-950 to-slate-900">
                    <div className="space-y-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="px-2.5 py-1 rounded bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 font-mono text-[11px] font-bold">
                          {currentSlide.tag}
                        </span>
                        <span className="font-mono text-[11px] text-slate-500">
                          Slide {slideIdx + 1} / {WEBINAR_SLIDES.length}
                        </span>
                      </div>

                      <h2 className="text-2xl sm:text-3xl font-bold text-white tracking-tight leading-snug">
                        {currentSlide.headline}
                      </h2>
                      <p className="text-sm text-slate-300 leading-relaxed">{currentSlide.subhead}</p>

                      {currentSlide.metric && (
                        <div
                          className={`rounded-xl p-4 border flex flex-wrap items-center gap-4 ${
                            currentSlide.metric.tone === 'rose'
                              ? 'bg-rose-500/10 border-rose-500/30'
                              : currentSlide.metric.tone === 'sky'
                              ? 'bg-sky-500/10 border-sky-500/30'
                              : 'bg-emerald-500/10 border-emerald-500/30'
                          }`}
                        >
                          <div
                            className={`text-2xl sm:text-3xl font-bold font-mono ${
                              currentSlide.metric.tone === 'rose'
                                ? 'text-rose-300'
                                : currentSlide.metric.tone === 'sky'
                                ? 'text-sky-300'
                                : 'text-emerald-300'
                            }`}
                          >
                            {currentSlide.metric.value}
                          </div>
                          <div className="text-xs text-slate-200 font-medium">{currentSlide.metric.label}</div>
                        </div>
                      )}

                      <ul className="space-y-2.5 pt-1 text-xs sm:text-sm text-slate-200">
                        {currentSlide.bullets.map((b) => (
                          <li key={b} className="flex items-start gap-2.5">
                            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                            <span className="leading-relaxed">{b}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>

                  {/* Player Controls */}
                  <div className="px-5 py-3.5 bg-slate-950 border-t border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={handleToggleAutoPlay}
                        className={`px-4 py-2 rounded-lg font-bold inline-flex items-center gap-1.5 cursor-pointer ${
                          autoPlay || speaking
                            ? 'bg-rose-500/20 border border-rose-500/40 text-rose-300'
                            : 'bg-emerald-400 hover:bg-emerald-300 text-slate-950'
                        }`}
                      >
                        {autoPlay || speaking ? (
                          <>
                            <Pause className="w-3.5 h-3.5" /> Pause Webinar
                          </>
                        ) : (
                          <>
                            <Play className="w-3.5 h-3.5" /> Auto-Play Full Webinar
                          </>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (speaking) {
                            stopCycleSpeech();
                            setSpeaking(false);
                          } else {
                            playSlideNarration(slideIdx, false);
                          }
                        }}
                        className="px-3 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        {speaking ? <Square className="w-3 h-3 text-rose-400" /> : <Volume2 className="w-3.5 h-3.5 text-emerald-400" />}
                        {speaking ? 'Stop' : 'Narrate Slide'}
                      </button>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={slideIdx === 0}
                        onClick={() => handleJumpSlide(Math.max(0, slideIdx - 1))}
                        className="px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-slate-300 disabled:opacity-40 cursor-pointer"
                      >
                        ← Prev
                      </button>
                      <button
                        type="button"
                        disabled={slideIdx === WEBINAR_SLIDES.length - 1}
                        onClick={() => handleJumpSlide(Math.min(WEBINAR_SLIDES.length - 1, slideIdx + 1))}
                        className="px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-slate-200 disabled:opacity-40 cursor-pointer"
                      >
                        Next →
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* Quick Slide Jump Strip */}
              <div className="grid grid-cols-5 sm:grid-cols-10 gap-1.5">
                {WEBINAR_SLIDES.map((s, idx) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => handleJumpSlide(idx)}
                    className={`py-1.5 rounded-lg font-mono text-[11px] font-bold cursor-pointer border transition-colors ${
                      slideIdx === idx
                        ? 'bg-emerald-400 text-slate-950 border-emerald-400'
                        : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white'
                    }`}
                    title={s.headline}
                  >
                    {String(idx + 1).padStart(2, '0')}
                  </button>
                ))}
              </div>
            </div>

            {/* Right 4 Cols: Timed Offer Stack + Live Q&A Box */}
            <div className="lg:col-span-4 space-y-4 text-xs">
              {/* Founding Partner Offer Card */}
              <div
                className={`rounded-2xl p-5 space-y-4 border transition-all ${
                  showOfferHighlight
                    ? 'bg-slate-900 border-emerald-400 shadow-lg shadow-emerald-950/50'
                    : 'bg-slate-900 border-slate-800'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 font-mono text-[10px] uppercase font-bold">
                    Webinar Special · 5 Founding Slots
                  </span>
                  <Sparkles className="w-4 h-4 text-emerald-400" />
                </div>

                <div>
                  <div className="text-base font-bold text-white">Bring 1 Real Deal — Test It Live</div>
                  <p className="text-slate-400 mt-1 leading-relaxed">
                    Lock in the <strong className="text-emerald-300">$500/mo Year-1 Founding Rate</strong> (Multi-Tenant, unlimited users) or request a <strong className="text-white">Private Single-Tenant Branded Edition</strong> for your firm.
                  </p>
                </div>

                {bookingSent ? (
                  <div className="bg-emerald-500/15 border border-emerald-500/40 rounded-xl p-3.5 text-emerald-200 space-y-1">
                    <div className="font-bold flex items-center gap-1.5">
                      <CheckCircle2 className="w-4 h-4 text-emerald-400" /> Slot Requested!
                    </div>
                    <p className="text-[11px]">Darnell (dealcycle702@gmail.com) received your request and will send your 20-min live deal walkthrough link.</p>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={handleClaimOffer}
                    className="w-full py-2.5 rounded-xl bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <ShieldCheck className="w-4 h-4" /> Claim Founding Slot / Book Walkthrough
                  </button>
                )}

                <button
                  type="button"
                  onClick={onEnterPlatform}
                  className="w-full py-2 rounded-lg bg-slate-950 hover:bg-slate-800 border border-slate-700 text-slate-200 font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  Open Live Platform Preview <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>

              {/* Live Q&A Box */}
              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-3">
                <div className="font-bold text-white flex items-center gap-1.5">
                  <Users className="w-4 h-4 text-emerald-400" /> Ask a Question About Your Deals
                </div>
                <form onSubmit={handleSubmitQuestion} className="space-y-2.5">
                  <textarea
                    rows={3}
                    value={qaText}
                    onChange={(e) => setQaText(e.target.value)}
                    placeholder="Ask about your state QAP, Excel proforma, single-tenant branding, or pricing..."
                    className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-200"
                  />
                  <button
                    type="submit"
                    className="w-full py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-white font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Send className="w-3.5 h-3.5 text-emerald-400" /> Send Question to Host
                  </button>
                </form>
                {qaSent && (
                  <div className="text-emerald-300 text-[11px] font-semibold">
                    ✓ Question logged — we’ll reply directly to your email.
                  </div>
                )}
              </div>
            </div>
          </div>
        </main>
      )}
    </div>
  );
};
