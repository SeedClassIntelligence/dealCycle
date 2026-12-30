import React, { useMemo, useState } from 'react';
import {
  Search,
  BookOpen,
  Volume2,
  Square,
  ArrowRight,
  ChevronDown,
  ChevronUp,
  HelpCircle,
  Mail,
  Sparkles,
  Users,
  Calculator,
  Globe,
  FileCheck,
  Landmark,
  DollarSign,
  MessageSquare,
  Zap,
  HardHat,
  Scale,
  Layers,
  GitBranch,
  Camera,
} from 'lucide-react';
import type { ActiveView } from './Navigation';
import { BRAND } from '../config/brandConfig';
import { CYCLE_AUDIO_GUIDES, speakCycleText, stopCycleSpeech } from '../utils/cycleAudioGuide';

interface Props {
  onNavigate: (view: ActiveView) => void;
}

type RoleFilter = 'ALL' | 'DEVELOPER' | 'PARTNER' | 'LENDER' | 'ADMIN';

interface GuideCard {
  id: string;
  view: ActiveView;
  title: string;
  stage: string;
  roles: RoleFilter[];
  icon: React.FC<{ className?: string }>;
  summary: string;
  steps: string[];
  keywords: string;
}

const GUIDE_CARDS: GuideCard[] = [
  {
    id: 'funnel',
    view: 'funnel',
    title: 'Guided Lifecycle Funnel (Start Here)',
    stage: 'Command Map',
    roles: ['DEVELOPER', 'LENDER', 'ADMIN'],
    icon: GitBranch,
    summary: 'Your visual GPS across the entire development lifecycle — toggle between the 6-Step Developer Funnel and the 4-Step Lender / Syndicator / CPA Funnel.',
    steps: [
      'Pick Developer Funnel (borrower side) or Lender / Syndicator Funnel (capital side) at the top.',
      'Follow Steps 01–06 in order; each card shows live counts from PostgreSQL.',
      'Click any button on a step card to jump straight into that working module.',
    ],
    keywords: 'start overview guide map funnel workflow developer lender',
  },
  {
    id: 'pipeline',
    view: 'pipeline',
    title: 'Deal Pipeline, Public Intake & Deleting Deals',
    stage: 'Pre-Development',
    roles: ['DEVELOPER', 'ADMIN'],
    icon: Layers,
    summary: 'Track land leads through 12 gated pre-dev stages, share a public intake link with brokers/churches, promote winning deals into active projects, or delete dead/test deals.',
    steps: [
      'Click "+ New Deal" (top right) or copy your Public Intake Link to collect land submissions externally.',
      'Use the optional Min Units filter if you want to screen by unit size (leave blank for any size, 10–5,000+ units).',
      'Click "Promote to Project →" when a deal is ready to close and move into execution.',
      'Click the trash icon on any deal card (or Portfolio project card) to cleanly delete test or dead deals.',
    ],
    keywords: 'pipeline intake delete remove deal promote project stage',
  },
  {
    id: 'feasibility',
    view: 'feasibility',
    title: 'Feasibility Studio, Excel (.xlsx) Round-Trip & 9%+4% Twin',
    stage: 'Underwriting',
    roles: ['DEVELOPER', 'LENDER'],
    icon: Calculator,
    summary: 'Deterministic 4%/9% LIHTC underwriting engine with Low/Base/High sensitivity, 9%+4% Twin Phase Splitter, 15–30 Yr Cash Flow + HTC, Excel import/export, and Cycle Vision renderings.',
    steps: [
      'Enter unit mix, hard $/SF, credit rate (4% or 9%), equity pricing, and loan terms at top left for an instant Pencil Test.',
      'Enter any US address in the GIS lookup below to check live HUD QCT/DDA (130% Boost), FEMA Flood, and Opportunity Zones.',
      'Use the Executive Package toolbar to Import .xlsx, Export a 3-sheet .xlsx workbook, or Save & Compare Versions side-by-side.',
      'Switch tabs for 9%+4% Twin splitting, 15–30 Yr Cash Flow / Income Averaging / HTC §50(c), and Schematic-to-Rendering.',
    ],
    keywords: 'lihtc underwriting excel xlsx import export version compare twin 9% 4% htc cash flow rendering',
  },
  {
    id: 'market_qap',
    view: 'market_qap',
    title: 'Market Demographics, Upload-Any-State QAP & Conflicts',
    stage: 'Research & QAP',
    roles: ['DEVELOPER', 'LENDER'],
    icon: Globe,
    summary: 'Pull live US Census ACS demographics by address, upload any state QAP PDF into a dual-panel verification screen, and catch multi-funding regulatory conflicts.',
    steps: [
      'Tab 1: Enter any US street address to pull live US Census ACS tract population, income, rent, rent-burden, AMI discounts, and lease-up absorption.',
      'Tab 2: Upload any state QAP PDF — inspect the PDF on the left while correcting extracted caps, deadlines, and scoring highlights on the right.',
      'Tab 3: Toggle funding sources (HOME, CDBG, HTC, PBV, Bonds) to flag Davis-Bacon, IRC §50(c), and bond-cap conflicts automatically.',
    ],
    keywords: 'census demographics market lease up pupm qap pdf upload state conflict davis bacon',
  },
  {
    id: 'renderings',
    view: 'renderings',
    title: 'Renderings & Site Plans Studio (Cycle Vision)',
    stage: 'Architecture & Design',
    roles: ['DEVELOPER', 'PARTNER', 'LENDER'],
    icon: Camera,
    summary: 'Dedicated architectural studio to upload 2D site plans, blueprints, or elevations and generate multi-angle renderings (aerial, street frontage, courtyard day/dusk, clubhouse).',
    steps: [
      'Upload your 2D site plan, CAD export, or architectural elevation in Step 1.',
      'Select any of the 7 camera angles and your exterior material palette in Step 2.',
      'Click "Generate" for a single angle or "Generate 4-Angle Presentation Pack" for city council and investor decks.',
    ],
    keywords: 'renderings blueprint schematic site plan elevation camera angle aerial courtyard architecture vision',
  },
  {
    id: 'automations_esign',
    view: 'automations',
    title: 'Partner NDAs, Performance SLAs, Direct ?sign= E-Sign & Invoices',
    stage: 'Accountability & Ops',
    roles: ['DEVELOPER', 'PARTNER', 'ADMIN'],
    icon: Zap,
    summary: 'Hold architects, civil engineers, and subs accountable from Day 1 with built-in NDAs, CAD/Revit IP MOUs, custom firm templates, direct in-platform E-Sign, and duplicate-invoice blocking.',
    steps: [
      'Open Tab 4 (Legal & Starter Templates) to pick a Mutual NDA, Architect/Civil MOU & Performance SLA, Onboarding Packet, or upload your own firm template.',
      'Click "Send to Partner" to generate a direct ?sign= link — partners sign inside the platform with zero login and download their SHA-256 sealed PDF.',
      'Use Tab 2 (Vendor Invoices) to collect partner bills (PostgreSQL blocks duplicate invoice numbers) and export QuickBooks/Yardi CSVs.',
      'Use Tab 1 (Role Automations) to toggle 1-click automations or connect live n8n / Make / Zapier webhooks.',
    ],
    keywords: 'nda mou sla template upload esign signature partner link invoice duplicate quickbooks yardi webhook',
  },
  {
    id: 'permits',
    view: 'exec_permits',
    title: 'Municipal Permit Tracker & 10-Day Notice to Cure',
    stage: 'Permitting & SLA',
    roles: ['DEVELOPER', 'PARTNER'],
    icon: Landmark,
    summary: 'Track every permit from Draft through Plan Check to Approval, log city correction items, and issue a formal SHA-256 10-Day Notice to Cure if an engineer or architect stalls.',
    steps: [
      'Click any permit row to view its numbered municipal plan-check correction items below the table.',
      'Add new city comments or click a correction badge to toggle status through complete.',
      'If a civil engineer or architect misses deadlines, click "Issue 10-Day Notice to Cure" in the Correction Items header to generate & email a sealed notice link.',
    ],
    keywords: 'permit plan check correction notice cure civil engineer architect delay stall',
  },
  {
    id: 'contracts_tasks',
    view: 'exec_contracts',
    title: 'Contract-Gated SOW Tasks & 30-Party Legal',
    stage: 'Execution Controls',
    roles: ['DEVELOPER', 'PARTNER'],
    icon: FileCheck,
    summary: 'Prevent work from proceeding uncovered — executing a missing partner contract automatically unblocks linked SOW tasks on the Kanban board.',
    steps: [
      'Upload or review partner contracts in Contracts & Agreements.',
      'Click "Execute" on a pending/missing contract — linked blocked SOW tasks unblock automatically.',
      'Switch to the Pre-Dev Agreements & 30-Party Obligations sub-tab to track Title, ALTA Survey, LURA, and closing deliverables.',
    ],
    keywords: 'contract sow task blocked unblock 30 party obligations closing checklist',
  },
  {
    id: 'messages',
    view: 'exec_messages',
    title: 'Internal SOW Channels + External Email Capture (.eml / BCC)',
    stage: 'Communications',
    roles: ['DEVELOPER', 'PARTNER', 'LENDER'],
    icon: MessageSquare,
    summary: 'Keep internal team chat and external Outlook/Gmail threads together inside each deal — zero lost emails.',
    steps: [
      'Use project channels (#general, #permitting, etc.) and tag an SOW Task on any internal message.',
      'Click "Import Email" in the top bar to upload a .eml/.txt file or paste any Outlook/Gmail thread — logged with a blue EMAIL badge.',
      'Click the copyable deal-<id>@inbound address to BCC or forward external partner, city, or lender emails straight into the deal.',
    ],
    keywords: 'email outlook gmail eml import bcc forward messages chat channel conversation',
  },
  {
    id: 'capital_lender',
    view: 'exec_capital',
    title: 'Capital Stack, Live ACR, Draws & Lender Desk',
    stage: 'Construction Finance',
    roles: ['DEVELOPER', 'LENDER'],
    icon: DollarSign,
    summary: 'Manage exact-decimal Anticipated Cost Reports (ACR), change orders, hard 422 Lien Waiver gates, and institutional lender/syndicator draw reviews.',
    steps: [
      'Review Sources & Uses at the top of Capital & Draws, then manage ACR lines, Change Orders, and Lien Waivers below.',
      'Before a draw can fund, Conditional & Prior Unconditional Lien Waivers must clear the compliance gate.',
      'Lenders, Syndicators, and CPAs use the dedicated Lender & Syndicator Desk to review waterfalls, loan-in-balance tests, and draw packages.',
    ],
    keywords: 'capital stack acr budget change order draw lien waiver lender syndicator cpa waterfall',
  },
  {
    id: 'workforce',
    view: 'exec_workforce',
    title: 'Optional Workforce & CDC Impact (3-Record Privacy)',
    stage: 'Community Impact',
    roles: ['DEVELOPER', 'PARTNER', 'ADMIN'],
    icon: HardHat,
    summary: 'Track 240-hour trade readiness, HUD Section 3 hours, and 7-Gate Workforce placements while keeping confidential CHW support records strictly firewalled from GCs and funders.',
    steps: [
      'Toggle Workforce & CDC on for mission-driven or HUD Section 3 builds.',
      'GCs and supervisors log daily trade hours and competency sign-offs without ever seeing confidential CHW notes.',
      'Use the 60%-complete continuity trigger to prepare workforce transition to the next site.',
    ],
    keywords: 'workforce cdc chw section 3 privacy firewall hours helpers impact',
  },
  {
    id: 'admin',
    view: 'admin_team',
    title: 'Team Admin, Roles & Invitations',
    stage: 'Administration',
    roles: ['ADMIN'],
    icon: Users,
    summary: 'Invite internal staff, architects, civil engineers, GCs, lenders, and CPAs with role-based permissions — unlimited users with zero per-seat fees.',
    steps: [
      'Open Team Admin to see active team members and pending invitations.',
      'Click Invite Member, pick their role (Developer, Architect/Engineer, GC, Lender/CPA, Org Admin), and copy their direct invite link.',
      'Manage inbound demo/intake requests directly from the Inbound Queue.',
    ],
    keywords: 'admin team invite users roles permissions onboarding account',
  },
];

const FAQS: Array<{ q: string; a: string; tags: string }> = [
  {
    q: 'How does an external architect, engineer, or subcontractor sign an NDA/SLA without a login?',
    a: 'Go to Automations & Invoices → Tab 4 (Legal & Starter Templates), pick any agreement (or your custom uploaded template), and click "Send to Partner". The system creates a direct ?sign=<id> link and copies it automatically. Your partner opens that link directly (no account or passcode needed), types or draws their signature, and both sides immediately get the SHA-256 sealed PDF certificate.',
    tags: 'esign sign partner nda sla link login external',
  },
  {
    q: 'How do we pull back-and-forth Outlook or Gmail emails into a deal?',
    a: 'Open Messages for that project. You have two options: (1) Click "Import Email" to upload a .eml/.txt file or paste the email thread right into the channel, or (2) Copy the project\'s unique deal-<id>@inbound email address in the header and BCC/forward emails to it so they file automatically.',
    tags: 'email outlook gmail eml bcc forward messages conversation',
  },
  {
    q: 'Why is an SOW task marked Blocked, and how do I unblock it?',
    a: 'DealCycle enforces contract coverage so work never proceeds without a signed agreement. Open Contracts & Agreements, locate the partner\'s pending/missing contract, and click Execute — linked blocked SOW tasks unblock automatically.',
    tags: 'blocked sow task contract execute unblock',
  },
  {
    q: 'How do I delete a test deal or dead project?',
    a: 'In Deal Pipeline, click the trash icon on any pre-dev deal card and confirm. For active execution projects, open Portfolio and click the trash icon on the top right of the project card. Deletions cleanly cascade child records and log an audit entry in PostgreSQL.',
    tags: 'delete remove deal project pipeline portfolio',
  },
  {
    q: 'How do we analyze a QAP from a different state (outside Wisconsin or Nevada)?',
    a: 'Open Market & QAP Intel → Tab 2 (Upload-Any-State QAP Analyzer). Upload any state\'s QAP PDF — the left panel displays the original PDF while the right panel lets you verify and edit extracted per-applicant caps, per-unit cost caps, bond caps, deadlines, and scoring highlights before saving to PostgreSQL.',
    tags: 'qap state pdf upload viewer edit correction multi-state',
  },
  {
    q: 'Can we import our existing Excel (.xlsx) LIHTC pro forma and compare versions?',
    a: 'Yes. In Feasibility Studio, use the top toolbar of the Executive Package: click "Import .xlsx" to load assumptions from an existing Excel pro forma, "Export .xlsx" to download a 3-sheet workbook, and "Save Version" / "Compare Versions" to diff two snapshots side-by-side and see exactly what moved the funding gap.',
    tags: 'excel xlsx import export version compare diff proforma',
  },
  {
    q: 'What is the difference between the Audio Guide and Cycle AI?',
    a: 'The Cycle Audio Guide (top bar) gives you a quick spoken walkthrough of what is on your current page and tab. Cycle AI (bottom-right button) is your interactive 4-lane Zero-Data-Retention AI assistant that answers specific questions about your live deals, underwriting math, QAP rules, and next steps.',
    tags: 'audio voice cycle ai help guide drawer',
  },
];

export const HelpGuidePage: React.FC<Props> = ({ onNavigate }) => {
  const [query, setQuery] = useState('');
  const [role, setRole] = useState<RoleFilter>('ALL');
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [playingId, setPlayingId] = useState<string | null>(null);

  const filteredCards = useMemo(() => {
    const q = query.trim().toLowerCase();
    return GUIDE_CARDS.filter((c) => {
      if (role !== 'ALL' && !c.roles.includes(role)) return false;
      if (!q) return true;
      const hay = `${c.title} ${c.stage} ${c.summary} ${c.steps.join(' ')} ${c.keywords}`.toLowerCase();
      return hay.includes(q);
    });
  }, [query, role]);

  const filteredFaqs = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return FAQS;
    return FAQS.filter((f) => `${f.q} ${f.a} ${f.tags}`.toLowerCase().includes(q));
  }, [query]);

  const handleToggleAudio = (card: GuideCard) => {
    if (playingId === card.id) {
      stopCycleSpeech();
      setPlayingId(null);
      return;
    }
    const script =
      CYCLE_AUDIO_GUIDES[card.view]?.script ||
      `${card.title}. ${card.summary} Steps: ${card.steps.join(' ')}`;
    setPlayingId(card.id);
    speakCycleText(script, {
      onEnd: () => setPlayingId((curr) => (curr === card.id ? null : curr)),
    });
  };

  return (
    <div className="space-y-6 text-xs">
      {/* Header + Search */}
      <div className="bg-slate-900 border border-emerald-500/30 rounded-2xl p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1.5 max-w-2xl">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 font-mono text-[10px] uppercase">
              <BookOpen className="w-3 h-3" /> Self-Service Platform Guide · {BRAND.fullName}
            </span>
            <h2 className="text-2xl font-bold text-white tracking-tight">
              Help Center &amp; Interactive Walkthroughs
            </h2>
            <p className="text-slate-400 leading-relaxed">
              Find step-by-step instructions, listen to Cycle Audio explanations, or jump straight into any tool — no support ticket needed.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('funnel')}
            className="px-3.5 py-2 rounded-lg bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-bold flex items-center gap-1.5 cursor-pointer shrink-0"
          >
            <GitBranch className="w-3.5 h-3.5" /> Open Guided Funnel
          </button>
        </div>

        {/* Search Input */}
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search how to send an NDA, import Outlook emails, run 9%+4% Twin, upload a QAP, issue a 10-day cure notice, delete a deal..."
            className="w-full bg-slate-950 border border-slate-700 focus:border-emerald-400 rounded-xl pl-10 pr-4 py-3 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none"
          />
        </div>

        {/* Role-Based Quick-Start Filter */}
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[10px] font-mono uppercase text-slate-500 mr-1">Filter by Role:</span>
          {[
            ['ALL', 'All Guides'],
            ['DEVELOPER', 'Developer / PM'],
            ['PARTNER', 'Architect / Civil / GC'],
            ['LENDER', 'Lender / Syndicator / CPA'],
            ['ADMIN', 'Team Admin'],
          ].map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setRole(id as RoleFilter)}
              className={`px-3 py-1.5 rounded-lg font-semibold cursor-pointer transition-colors ${
                role === id
                  ? 'bg-emerald-400 text-slate-950'
                  : 'bg-slate-950 border border-slate-800 text-slate-300 hover:text-white'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Section-by-Section Walkthrough Cards */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-white uppercase tracking-wider font-mono text-emerald-400">
            Module Walkthroughs ({filteredCards.length})
          </h3>
          {query && (
            <button onClick={() => setQuery('')} className="text-slate-400 hover:text-white underline cursor-pointer">
              Clear search
            </button>
          )}
        </div>

        {filteredCards.length === 0 ? (
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-8 text-center text-slate-400">
            No guides matched "{query}". Try another keyword or ask Cycle AI in the bottom-right corner.
          </div>
        ) : (
          <div className="grid md:grid-cols-2 gap-4">
            {filteredCards.map((card) => {
              const Icon = card.icon;
              const isPlaying = playingId === card.id;
              return (
                <div
                  key={card.id}
                  className="bg-slate-900 border border-slate-800 hover:border-emerald-500/40 rounded-xl p-5 flex flex-col justify-between space-y-4 transition-colors"
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-lg bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center text-emerald-400 shrink-0">
                          <Icon className="w-4 h-4" />
                        </div>
                        <div>
                          <div className="text-[10px] font-mono uppercase text-emerald-400">{card.stage}</div>
                          <div className="font-bold text-white text-sm leading-snug">{card.title}</div>
                        </div>
                      </div>
                    </div>

                    <p className="text-slate-400 leading-relaxed">{card.summary}</p>

                    <ol className="space-y-1.5 text-slate-300 bg-slate-950/70 border border-slate-800/80 rounded-lg p-3">
                      {card.steps.map((st, i) => (
                        <li key={i} className="flex items-start gap-2">
                          <span className="font-mono text-[10px] text-emerald-400 font-bold mt-0.5">0{i + 1}.</span>
                          <span className="leading-relaxed">{st}</span>
                        </li>
                      ))}
                    </ol>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-800/80">
                    <button
                      type="button"
                      onClick={() => handleToggleAudio(card)}
                      className={`px-3 py-1.5 rounded-lg font-semibold inline-flex items-center gap-1.5 cursor-pointer border ${
                        isPlaying
                          ? 'bg-rose-500/20 border-rose-500/40 text-rose-300'
                          : 'bg-slate-950 hover:bg-slate-800 border-slate-700 text-slate-200'
                      }`}
                    >
                      {isPlaying ? <Square className="w-3 h-3" /> : <Volume2 className="w-3.5 h-3.5 text-emerald-400" />}
                      {isPlaying ? 'Stop Audio' : 'Listen Guide'}
                    </button>

                    <button
                      type="button"
                      onClick={() => onNavigate(card.view)}
                      className="px-3.5 py-1.5 rounded-lg bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-bold inline-flex items-center gap-1 cursor-pointer"
                    >
                      Open Tool <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Troubleshooting & Common Questions Accordion */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-4">
        <div className="flex items-center gap-2">
          <HelpCircle className="w-4 h-4 text-emerald-400" />
          <h3 className="text-sm font-bold text-white">Frequently Asked Questions &amp; Quick Fixes</h3>
        </div>
        <div className="divide-y divide-slate-800">
          {filteredFaqs.map((faq, idx) => {
            const isOpen = openFaq === idx;
            return (
              <div key={faq.q} className="py-3">
                <button
                  type="button"
                  onClick={() => setOpenFaq(isOpen ? null : idx)}
                  className="w-full flex items-center justify-between gap-3 text-left font-semibold text-slate-100 hover:text-emerald-300 cursor-pointer"
                >
                  <span>{faq.q}</span>
                  {isOpen ? (
                    <ChevronUp className="w-4 h-4 text-emerald-400 shrink-0" />
                  ) : (
                    <ChevronDown className="w-4 h-4 text-slate-500 shrink-0" />
                  )}
                </button>
                {isOpen && (
                  <p className="mt-2 text-slate-400 leading-relaxed pr-6">{faq.a}</p>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Last-Resort Escalation Strip */}
      <div className="bg-slate-900/70 border border-slate-800 rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="font-bold text-white flex items-center gap-2 text-sm">
            <Sparkles className="w-4 h-4 text-emerald-400" /> Still Need Hands-On Help?
          </div>
          <p className="text-slate-400">
            Ask <strong className="text-emerald-300">Cycle AI</strong> (bottom-right) for instant deal-specific answers, use the <strong className="text-slate-200">Feedback / Bug</strong> button, or reach support directly.
          </p>
        </div>
        <a
          href={`mailto:${encodeURIComponent(BRAND.supportEmail)}?subject=${encodeURIComponent(`[${BRAND.fullName} Support] Help Request`)}`}
          className="px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-white font-semibold inline-flex items-center gap-1.5"
        >
          <Mail className="w-3.5 h-3.5 text-emerald-400" /> Email Support ({BRAND.supportEmail})
        </a>
      </div>
    </div>
  );
};
