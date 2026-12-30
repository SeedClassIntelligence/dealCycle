// ══════════════════════════════════════════════════════════════
// src/utils/cycleAudioGuide.ts
// Cycle Audio Guide — Per-Page / Per-Tab / Per-Section Spoken
// Walkthroughs & Flow Maps for all 20 DealCycle Views ($0 Web Speech)
// ══════════════════════════════════════════════════════════════
import type { ActiveView } from '../components/Navigation';

export interface PageAudioGuide {
  title: string;
  duration: string;
  flowFrom: string;
  flowTo: string;
  sections: Array<{ name: string; whatItDoes: string }>;
  script: string;
}

export const CYCLE_AUDIO_GUIDES: Record<ActiveView, PageAudioGuide> = {
  funnel: {
    title: 'DealCycle Funnel (Guided Lifecycle)',
    duration: '~30s',
    flowFrom: 'Front Page / Public Intake',
    flowTo: 'Deal Pipeline, Market & QAP Intel, or Lender Desk',
    sections: [
      { name: 'Developer Funnel (6 Steps)', whatItDoes: 'Walks borrowers from Pre-Dev Sourcing and Feasibility through Permits, ACR Budget, Draws, and Portfolio Reporting.' },
      { name: 'Lender / Syndicator / CPA Funnel (4 Steps)', whatItDoes: 'Capital-side view for reviewing draws, verifying lien waivers, tracking budgets, and monitoring portfolio risk.' },
    ],
    script:
      'Welcome to the DealCycle Funnel, your main command map. At the top, you can switch between the 6-step Developer Funnel and the 4-step Lender, Syndicator, and CPA Funnel. Start at Step 1, Plan and Pre-Development, to open your Deal Pipeline, Market and QAP Intelligence, or Feasibility Studio. Every card shows live counts from PostgreSQL and jumps you straight to the exact module you need.',
  },
  exec_portfolio: {
    title: 'Portfolio (Executive Home)',
    duration: '~25s',
    flowFrom: 'Deal Pipeline (Promoted Deals)',
    flowTo: 'Project Overview, Capital & Draws, AI Alerts',
    sections: [
      { name: 'Portfolio KPI Strip', whatItDoes: 'Rolls up total active projects, units, combined portfolio budget, and open risk alerts across your organization.' },
      { name: 'Active Projects Table & + New Project', whatItDoes: 'Click any project row to open its 6-phase execution dashboard, or create a brand-new active project.' },
    ],
    script:
      'You are on the Portfolio executive home screen. Across the top, you see live totals for all active development projects, total units, combined budget, and risk alerts. Below, each row is an active project in PostgreSQL. Click any project to drill into its 6-phase Project Overview, SOW tasks, permits, contracts, and construction draws.',
  },
  pipeline: {
    title: 'Deal Pipeline (Pre-Development)',
    duration: '~30s',
    flowFrom: 'Public Property Intake or + New Deal',
    flowTo: 'Deal Detail (9 Tabs) → Promote to Active Project',
    sections: [
      { name: 'Optional Unit Screening Filter & Public Intake Link', whatItDoes: 'Filter by minimum units if desired, or copy your public submission link for churches, brokers, and landowners.' },
      { name: '12-Stage Pipeline Grid', whatItDoes: 'Click any stage to filter deals, click any deal card to open its 9-tab underwriting room, and Promote to Project at closing.' },
    ],
    script:
      'This is your Pre-Development Deal Pipeline covering 12 gated stages before financial closing. At the top, you can optionally set a minimum unit filter or copy your Public Intake link to collect sites from landowners and brokers. Click any deal to open its 9-tab underwriting room, and once a deal is ready to close, click Promote to Project to move it straight into active execution.',
  },
  feasibility: {
    title: 'Feasibility Studio & Pencil Test',
    duration: '~40s',
    flowFrom: 'Deal Pipeline or Market & QAP Intel',
    flowTo: 'Market & QAP Intel or Capital & Draws',
    sections: [
      { name: 'Top Left: Deterministic LIHTC Inputs', whatItDoes: 'Adjust 1BR/2BR units, hard cost per SF, 4% or 9% credit rate, pricing, loan terms, and 130% basis boost.' },
      { name: 'Top Right: Pencil Test & Live HUD/FEMA/OZ GIS Map', whatItDoes: 'Instant Pencils or Gap readout, plus live federal QCT, DDA, FEMA Flood, and Opportunity Zone lookup by address.' },
      { name: 'Bottom 4-Tab Studio + Excel Toolbar', whatItDoes: 'Import/Export multi-sheet .xlsx, Save & Compare Versions, Low/Base/High sensitivity, 9%+4% Twin Splitter, 15–30 Yr Cash Flow & HTC, and Cycle Vision Schematic-to-Rendering.' },
    ],
    script:
      'Welcome to Feasibility Studio. At top left, adjust units, hard cost per square foot, credit pricing, and loan terms to run a live LIHTC pencil test on the right. Below that, enter any U.S. street address to check live federal HUD QCT, DDA, FEMA Flood, and Opportunity Zone status. In the bottom Executive Package, use the top toolbar to import or export Excel dot-xlsx workbooks and compare saved versions, or switch across four tabs: Low-Base-High Sensitivity, 9 percent plus 4 percent Twin Splitter, 15 to 30 Year Cash Flow with Income Averaging and Historic Tax Credits, and Site Plan with Cycle Vision Schematic-to-Rendering.',
  },
  market_qap: {
    title: 'Market & QAP Intelligence',
    duration: '~35s',
    flowFrom: 'Deal Pipeline or Feasibility Studio',
    flowTo: 'Feasibility Studio (Apply Caps & OpEx)',
    sections: [
      { name: 'Tab 1: Live Market, Demographics & Lease-Up', whatItDoes: 'Live US Census ACS tract population, income, rent, rent-burden, HUD AMI rent discounts, lease-up absorption, and Property Mgmt PUPM validation.' },
      { name: 'Tab 2: Upload-Any-State QAP Analyzer (Dual-Panel PDF)', whatItDoes: 'Upload any state QAP PDF to inspect the PDF on the left while correcting extracted caps, deadlines, and scoring rules on the right.' },
      { name: 'Tab 3: Funding Conflict Detector & Entitlement Log', whatItDoes: 'Toggle HOME, CDBG, HTC, PBV, and Bonds to catch Davis-Bacon, IRC 50(c), and bond-cap conflicts alongside your zoning hearing log.' },
    ],
    script:
      'You are in Market and QAP Intelligence, your pre-development research hub with three tabs. Tab 1 runs live US Census ACS tract demographics by street address, compares AMI rent caps to local median rent, estimates lease-up absorption, and tracks Property Management OpEx validation. Tab 2 lets you upload any state QAP PDF into a side-by-side PDF viewer and editable correction panel so you can verify caps and deadlines before saving to PostgreSQL. Tab 3 checks multi-funding regulatory conflicts like Davis-Bacon and bond caps, and tracks your city entitlement history.',
  },
  renderings: {
    title: 'Renderings & Site Plans Studio (Cycle Vision)',
    duration: '~25s',
    flowFrom: 'Pre-Development Architecture & Feasibility',
    flowTo: 'City Council Presentations, Syndicator Decks & Vault',
    sections: [
      { name: 'Step 1: Blueprint / Schematic Upload', whatItDoes: 'Upload 2D site plans, CAD exports, floor plans, or architectural elevations.' },
      { name: 'Step 2: Multi-Angle Cycle Vision Generator', whatItDoes: 'Pick any of 7 camera angles or generate a 4-angle presentation pack with custom exterior materials.' },
    ],
    script:
      'Welcome to the Renderings and Site Plans Studio. Upload your 2D site plan, blueprint, or elevation on the left, then pick any of the seven camera angles on the right — including Site Aerial, Street Frontage, Courtyard Daytime, Courtyard Dusk, Clubhouse, or Building Elevation — and generate renderings for your architectural board gallery below.',
  },
  relationships: {
    title: 'Partners & Relationship Intelligence',
    duration: '~25s',
    flowFrom: 'Public Intake or Deal Sourcing',
    flowTo: 'Deal Pipeline & Contracts',
    sections: [
      { name: 'Partner Directory & Decision Makers', whatItDoes: 'Tracks faith-based, municipal, broker, and landowner organizations, key contacts, meeting history, and controlled parcels.' },
    ],
    script:
      'This is Partners and Relationship Intelligence, your sourcing CRM. It tracks landowners, churches, municipalities, brokers, and syndicators along with their key decision makers, meeting history, and controlled parcels. Everything submitted through your Public Intake portal automatically links here so your team never loses institutional relationship context.',
  },
  institutional_memory: {
    title: 'Post-Mortem & Institutional Memory',
    duration: '~20s',
    flowFrom: 'Completed or Stalled Deals in Pipeline',
    flowTo: 'Future Underwriting Benchmarks',
    sections: [
      { name: 'Lessons Learned & Deal Archive', whatItDoes: 'Captures why deals closed, stalled, or passed so future underwriting avoids repeat mistakes.' },
    ],
    script:
      'You are in Post-Mortem and Institutional Memory. This workspace preserves lessons learned, stalled-deal root causes, and historical cost benchmarks across past deals so your team applies real experience to every new site you underwrite.',
  },
  exec_project: {
    title: 'Project Overview (6-Phase Execution)',
    duration: '~25s',
    flowFrom: 'Portfolio',
    flowTo: 'SOW Tasks, Permits, Contracts, Capital & Draws',
    sections: [
      { name: '6-Phase Progress Bar & KPIs', whatItDoes: 'Tracks the active project from Pre-Dev through Design, Permitting, Financing, Construction, and Lease-Up.' },
      { name: 'Quick Action Links', whatItDoes: 'Jumps directly to blocked tasks, open permit corrections, missing contracts, and live ACR budgets.' },
    ],
    script:
      'This is your active Project Overview. Use the project selector at the top to switch deals, track the 6-phase delivery bar, and see live counts for tasks, permits, contracts, and budget status. From here, step directly into SOW Tasks, Permits, Contracts, or Capital and Draws.',
  },
  exec_tasks: {
    title: 'SOW Task Board (Contract-Gated)',
    duration: '~25s',
    flowFrom: 'Project Overview & Contracts',
    flowTo: 'Permits & Capital Draws',
    sections: [
      { name: 'Discipline Kanban Board', whatItDoes: 'Organizes Civil, Architectural, Structural, and Landscape scopes with persistent PostgreSQL comments.' },
      { name: 'Contract-Gated Blocker Rule', whatItDoes: 'Tasks without an executed partner contract stay flagged as blocked until the contract is signed.' },
    ],
    script:
      'You are on the Scope of Work Task Board. Tasks are grouped by discipline across Civil, Architectural, Structural, and Landscape teams. Notice the contract-gate protection: if a partner contract is missing, linked SOW tasks stay flagged as blocked until that contract is executed on the Contracts page.',
  },
  exec_permits: {
    title: 'Permits & Plan-Check Corrections',
    duration: '~25s',
    flowFrom: 'SOW Tasks & Design Documents',
    flowTo: 'Building Permit Issuance & Construction Start',
    sections: [
      { name: 'Permit Tracker & Status', whatItDoes: 'Tracks Building, Civil/Grading, and Mechanical permits through municipal plan check.' },
      { name: 'Numbered City Correction Items', whatItDoes: 'Add city review comments with + Add Item and check them off as your design team resolves each cycle.' },
    ],
    script:
      'This is the Municipal Permit Tracker. Select any permit to inspect its plan-check status and numbered city correction items. You can log new city comments with Add Item, assign them to your architect or civil engineer, and check them off as each resubmittal clears.',
  },
  exec_contracts: {
    title: 'Contracts & 30-Party Legal Agreements',
    duration: '~25s',
    flowFrom: 'Project Overview & Partners',
    flowTo: 'Auto-Unblocks SOW Tasks & Links to ACR',
    sections: [
      { name: 'Partner Contracts Tab', whatItDoes: 'Track Executed, Pending, and Missing contracts; executing a missing contract automatically unblocks linked SOW tasks.' },
      { name: 'Multi-Party Legal Agreements Tab', whatItDoes: 'Manages MOUs, PSAs, Ground Leases, and closing deliverables across all deal parties.' },
    ],
    script:
      'You are in Contracts and Agreements. Use the top tabs to switch between active Partner Contracts and Multi-Party Legal Agreements. Executing a missing partner contract here automatically unblocks its linked Scope of Work tasks across the project.',
  },
  exec_capital: {
    title: 'Capital Stack, Live ACR & Construction Draws',
    duration: '~30s',
    flowFrom: 'Feasibility Studio & Contracts',
    flowTo: 'Lender & Syndicator Review Desk',
    sections: [
      { name: 'Capital Stack & Live ACR Budget Lines', whatItDoes: 'Exact-decimal PostgreSQL budget tracking Original Budget, Committed Contracts, Change Orders, and Paid to Date.' },
      { name: 'Construction Draw Builder', whatItDoes: 'Packages monthly draw requests with hard 422 Lien Waiver and budget-overrun gates before submission.' },
    ],
    script:
      'Welcome to Capital and Draws. Here you manage your project Capital Stack, exact-decimal ACR budget lines, Change Orders, and monthly Construction Draw packages. DealCycle enforces hard Lien Waiver and budget-overrun checks before a draw can be submitted to your Lender and Syndicator Desk.',
  },
  exec_documents: {
    title: 'Documents Vault & Side-by-Side Reviewer',
    duration: '~30s',
    flowFrom: 'Team Uploads & Public Intake',
    flowTo: 'Permits, Contracts, & Lender Draws',
    sections: [
      { name: '9-Bucket Real Estate Taxonomy', whatItDoes: 'Filters plans, contracts, permits, diligence, financing, draws, closing, and compliance files.' },
      { name: 'Side-by-Side Document Reviewer Modal', whatItDoes: 'Human-in-the-loop split screen to inspect uploaded files and correct metadata before committing to the vault.' },
    ],
    script:
      'This is your revision-controlled Documents Vault, organized into nine real estate development buckets from Blueprints and Permits to Draws and Closing Compliance. Pending uploads open in the Side-by-Side Document Reviewer so your team can verify sheet numbers and fix any typos before committing files to the permanent record.',
  },
  exec_messages: {
    title: 'Task-Linked Project Messages',
    duration: '~20s',
    flowFrom: 'Any Active Project Team',
    flowTo: 'Linked SOW Tasks & Audit Trail',
    sections: [
      { name: 'Project Channels & + New Channel', whatItDoes: 'Keep Architect, Civil, GC, and Lender conversations organized by topic.' },
      { name: 'Link SOW Task Selector', whatItDoes: 'Attach any message directly to an SOW task so decisions stay tied to deliverables.' },
    ],
    script:
      'You are in Project Messages. Switch channels on the left or create a new channel for any discipline. Use the Link SOW Task dropdown when posting so important field decisions stay permanently attached to the exact Scope of Work task.',
  },
  exec_alerts: {
    title: 'AI Risk Intelligence & Alerts',
    duration: '~20s',
    flowFrom: 'Live PostgreSQL Project Monitoring',
    flowTo: 'Contracts, Permits, or Capital Draws',
    sections: [
      { name: 'Automated Risk Feed', whatItDoes: 'Surfaces missing contracts, blocked SOW tasks, open permit corrections, and budget variances automatically.' },
    ],
    script:
      'This is AI Risk Intelligence. DealCycle continuously scans your live PostgreSQL project records and surfaces missing contracts, blocked SOW tasks, overdue permit corrections, and budget risks here so nothing slips through the cracks.',
  },
  exec_workforce: {
    title: 'Workforce & CDC Impact (3-Record Privacy Firewall)',
    duration: '~35s',
    flowFrom: 'Optional Development-Aligned Impact Toggle',
    flowTo: 'HUD Section 3 & Funder Outcome Reports',
    sections: [
      { name: '7-Gate Launch & 240h Classroom Record', whatItDoes: 'Tracks cohort readiness, 9 trade curriculum modules, and participant milestones.' },
      { name: 'GC Helper Model Hours & Isolated CHW Support', whatItDoes: 'Logs daily trade hours while PostgreSQL enforces a strict 3-Record Privacy Firewall blocking GCs and funders from confidential CHW support records.' },
    ],
    script:
      'Welcome to the optional Workforce and CDC Impact module. It tracks the 7-Gate launch sequence, the 240-hour classroom curriculum, GC Helper Model daily hours, and HUD Section 3 outcomes. Crucially, confidential Community Health Worker support records are locked behind a PostgreSQL-enforced 3-Record Privacy Firewall so general contractors and funders can never access private participant support data.',
  },
  lender_desk: {
    title: 'Lender, Syndicator & CPA Review Desk',
    duration: '~30s',
    flowFrom: 'Developer Capital & Draws Submission',
    flowTo: 'Draw Approval, Holdback, or Funding Disbursement',
    sections: [
      { name: 'Loan-in-Balance & Funding Waterfall', whatItDoes: 'Verifies total remaining costs against committed sources and compares Equity-First versus Pari Passu funding.' },
      { name: '4-Point Compliance Gate & CPA LIHTC Basis', whatItDoes: 'Inspects billed vs. inspector percent complete, retainage, lien waivers, and eligible basis before clicking Approve, Holdback, or Return.' },
    ],
    script:
      'You are on the Lender, Syndicator, and CPA Review Desk — included in DealCycle at zero extra seat cost so everyone stays in the same room. Here capital partners run the Loan-in-Balance test, check Equity-First versus Pari Passu waterfalls, verify inspector percent complete against billed amounts and lien waivers, review the CPA LIHTC eligible basis table, and approve, hold back, or return draws with one click.',
  },
  automations: {
    title: 'Automations, Invoices & Native E-Signatures',
    duration: '~35s',
    flowFrom: 'Vendor Bills, Contracts, & Workflow Events',
    flowTo: 'QuickBooks/Yardi CSV, Webhooks, & Signed PDFs',
    sections: [
      { name: 'Tab 1: Role Automations & Live Webhooks', whatItDoes: '1-click role workflows plus HMAC-SHA256 outbound webhooks (n8n, Make, Zapier) with a live delivery log.' },
      { name: 'Tab 2: Vendor Invoices & QBO/Yardi Export', whatItDoes: 'Circulate sub and consultant invoices with automatic PostgreSQL duplicate-bill blocking and 1-click CSV export.' },
      { name: 'Tab 3 & 4: Native SHA-256 E-Signatures & Starter Templates', whatItDoes: 'Type or draw legally sealed ESIGN/UETA signatures with printable certificates, plus 6 downloadable templates.' },
    ],
    script:
      'Welcome to Automations, Invoices, and E-Signatures — kept in its own dedicated hub so your core deal pages stay uncluttered. Tab 1 toggles 1-click role automations and live HMAC-signed webhooks with a delivery log. Tab 2 lets architects, plumbers, and GCs circulate invoices with automatic duplicate-invoice blocking and QuickBooks or Yardi CSV export. Tab 3 provides built-in SHA-256 e-signatures with printable certificates, and Tab 4 holds ready-to-download starter templates.',
  },
  admin_team: {
    title: 'Team Admin (Organization Management)',
    duration: '~20s',
    flowFrom: 'Company Setup & Onboarding',
    flowTo: '7-Day Account Invite Links & RBAC Roles',
    sections: [
      { name: 'Team Directory & + Invite Member', whatItDoes: 'Generate 7-day role-locked account invite links for developers, GCs, architects, lenders, and CPAs.' },
      { name: 'Workspace Onboarding & RACI', whatItDoes: 'Configure organization guardrails, approval chains, and RACI responsibilities.' },
    ],
    script:
      'You are in Team Admin for your organization. View active team members, click Invite Member to generate 7-day role-locked signup links for internal staff or external partners, and configure your workspace onboarding guardrails and approval chains below.',
  },
  admin_super: {
    title: 'Master Admin (God View)',
    duration: '~25s',
    flowFrom: 'Public Intake, Feedback Box, & Platform Governance',
    flowTo: '1-Click Approve & Invite Across Organizations',
    sections: [
      { name: 'Inbound Leads, Demo & Feedback Queue', whatItDoes: 'Reviews every public intake, demo request, workforce consulting request, and team bug/suggestion with 1-click Approve and Invite.' },
      { name: 'Organizations & Cycle AI Router', whatItDoes: 'Oversees all tenant organizations, system analytics, and the operator-managed Cycle AI configuration.' },
    ],
    script:
      'You are in Master Admin God View. At the top, review the live Inbound Queue containing public property submissions, passcode requests, workforce consulting inquiries, and team bug reports, with one-click Approve and Invite. Below that, monitor all tenant organizations, platform analytics, and your central Cycle AI configuration.',
  },
  help_guide: {
    title: 'Help Center & Platform Guide',
    duration: '~20s',
    flowFrom: 'Any Page (? Help Button or Sidebar)',
    flowTo: 'Any Platform Module via 1-Click Jump',
    sections: [
      { name: 'Search & Role Quick-Start Tabs', whatItDoes: 'Search plain-English how-tos or filter guides by Developer, Architect/Civil/GC, Lender/CPA, or Admin.' },
      { name: 'Module Cards & FAQs', whatItDoes: 'Step-by-step instructions with Listen audio buttons and direct Open Tool shortcuts.' },
    ],
    script:
      'Welcome to the Self-Service Help Center. Type any question into the search bar, or filter by your role to see step-by-step instructions for every module. You can listen to any guide aloud or click Open Tool to jump straight into that screen.',
  },
};

export interface TabAudioInfo {
  tabId: string;
  title: string;
  script: string;
}

export const TAB_AUDIO_GUIDES: Record<string, TabAudioInfo> = {
  // Feasibility Studio sub-tabs
  'feasibility:sensitivity': {
    tabId: 'feasibility:sensitivity',
    title: 'Low / Base / High & Gap Movers',
    script:
      'You are in Tab 1 of Feasibility Studio: Low, Base, and High Sensitivity. The top table compares hard construction costs twenty dollars per square foot lower and higher than your base assumption. Below left is the 6-Check Pencil Test verifying your funding gap, 15 percent developer fee cap, and the post-2025 25 percent Federal Bond Test. Below right, What Moves the Gap shows the exact dollar swing from adding a 130 percent basis boost, higher credit pricing, lower hard cost, or a lower loan rate.',
  },
  'feasibility:twin': {
    tabId: 'feasibility:twin',
    title: '9% + 4% Twin Phase Splitter',
    script:
      'You are in Tab 2: the 9 percent plus 4 percent Twin Phase Splitter. Enter your state 9 percent annual credit cap, rate, and pricing at the top. Leave Phase A units at zero to auto-size the largest 9 percent phase that fits under your state cap, while Phase B runs the remaining units on 4 percent tax-exempt bonds. Compare Combined Twin side-by-side against running all units on 4 percent, or check the Two-Phase 9 percent strategy card at the bottom.',
  },
  'feasibility:cashflow': {
    tabId: 'feasibility:cashflow',
    title: '15–30 Yr Cash Flow, Income Avg & HTC',
    script:
      'You are in Tab 3: 15 to 30 Year Cash Flow, Income Averaging, and Historic Tax Credits. Toggle between 15 and 30 years, adjust rent and operating expense escalators, PUPM costs, and subordinated property management fees. The top-left badge automatically runs the 15-Year Deferred Developer Fee payoff test required by syndicators. In the middle, balance 30 to 80 percent AMI units to verify Income Averaging stays at or below 60 percent, layer Project-Based Vouchers, or toggle Twin HTC to calculate 20 percent Federal and State Historic Credits with automatic IRC Section 50(c) basis reduction.',
  },
  'feasibility:visuals': {
    tabId: 'feasibility:visuals',
    title: 'Site Plan, Parking & Cycle Vision',
    script:
      'You are in Tab 4: Site Plan, Parking, and Cycle Vision. At the top, enter site acreage, parking stalls on the plan, and code ratio to detect parking shortfalls and building coverage percentages, alongside your building-by-building unit take-off. Below, upload a 2D schematic or site plan and use Cycle Vision to generate photorealistic architectural renderings for Planning Commission or syndicator presentations.',
  },
  // Market & QAP Intel sub-tabs
  'market_qap:market': {
    tabId: 'market_qap:market',
    title: 'Live Market, Demographics & Lease-Up',
    script:
      'You are in Tab 1 of Market and QAP Intelligence. Enter any U.S. street address and click Run Live Market and Demographics to pull official US Census ACS tract population, median household income, median gross rent, renter share, rent burden, and unemployment rate, plus an AMI rent discount table. Below, model your projected lease-up absorption timeline and have Property Management validate your PUPM operating expenses.',
  },
  'market_qap:qap': {
    tabId: 'market_qap:qap',
    title: 'Upload-Any-State QAP PDF Reviewer',
    script:
      'You are in Tab 2: the Upload-Any-State QAP Analyzer. Upload any state Qualified Allocation Plan PDF or paste QAP text, then click Extract and Open Side-by-Side Reviewer. The left panel displays the actual scrollable PDF while the right panel shows editable extracted fields for credit caps, cost caps, developer fee limits, bond caps, deadlines, and scoring rules so you can fix any mistake before saving to PostgreSQL.',
  },
  'market_qap:conflicts': {
    tabId: 'market_qap:conflicts',
    title: 'Funding Conflict Detector & Entitlements',
    script:
      'You are in Tab 3: Multi-Funding Conflict Detector and Entitlement Log. Toggle every funding source you plan to layer — such as 4 percent LIHTC, HOME, CDBG, Historic Tax Credits, or Project-Based Vouchers — and DealCycle immediately flags Davis-Bacon wage triggers, IRC 50(c) basis cuts, bond caps, and Subsidy Layering Reviews. Below, track dated Planning Commission and City Council hearing outcomes.',
  },
  // Automations & Invoices sub-tabs
  'automations:automations': {
    tabId: 'automations:automations',
    title: 'Role Automations & Live Webhooks',
    script:
      'You are in Tab 1 of Automations and Invoices: Role Automations. Filter by role and toggle 1-click workflows on or off. On the Open-Source n8n Webhook Bridge card, paste any n8n, Make, or Zapier URL and click Send Test Event to verify live HMAC-SHA256 webhook delivery in the log below.',
  },
  'automations:invoices': {
    tabId: 'automations:invoices',
    title: 'Vendor Invoice Circulation & QBO/Yardi Export',
    script:
      'You are in Tab 2: In-Platform Vendor Invoices. Architects, plumbers, civil engineers, and GCs submit invoices directly into the deal while PostgreSQL blocks duplicate vendor invoice numbers automatically. Approve bills, attach them to draws, mark them paid, or export them to QuickBooks and Yardi CSV in one click.',
  },
  'automations:esign': {
    tabId: 'automations:esign',
    title: 'Native SHA-256 E-Signatures',
    script:
      'You are in Tab 3: Native In-Platform E-Signatures. Create a Conditional or Unconditional Lien Waiver, AIA Draw Certification, or Subcontractor SOW envelope, then sign by typing or drawing on the signature pad. DealCycle seals the document with a cryptographic SHA-256 hash, IP address, and UTC timestamp, and generates a printable PDF certificate.',
  },
  'automations:templates': {
    tabId: 'automations:templates',
    title: '1-Click Starter Templates',
    script:
      'You are in Tab 4: 1-Click Starter Templates. Download ready-to-use CSV templates for AIA G702/G703 Schedules of Values, QuickBooks and Yardi vendor bill batches, 30-party LIHTC closing checklists, lien waiver logs, plan-check correction matrices, and HUD Section 3 workforce hours.',
  },
};

const TAB_EVENT_NAME = 'dealcycle:active-tab-guide';

export function announceTabGuide(tabKey: string | null): void {
  if (typeof window === 'undefined') return;
  const info = tabKey ? TAB_AUDIO_GUIDES[tabKey] || null : null;
  window.dispatchEvent(new CustomEvent(TAB_EVENT_NAME, { detail: info }));
}

export function subscribeTabGuide(cb: (info: TabAudioInfo | null) => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const handler = (e: Event) => {
    cb((e as CustomEvent<TabAudioInfo | null>).detail || null);
  };
  window.addEventListener(TAB_EVENT_NAME, handler);
  return () => window.removeEventListener(TAB_EVENT_NAME, handler);
}

let activeAudioEl: HTMLAudioElement | null = null;
let cachedVoices: SpeechSynthesisVoice[] = [];

if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
  const loadVoices = () => {
    cachedVoices = window.speechSynthesis.getVoices() || [];
  };
  loadVoices();
  window.speechSynthesis.onvoiceschanged = loadVoices;
}

export function isSpeechSupported(): boolean {
  return typeof window !== 'undefined' && ('speechSynthesis' in window || typeof Audio !== 'undefined');
}

export function stopCycleSpeech(): void {
  if (activeAudioEl) {
    try {
      activeAudioEl.pause();
      activeAudioEl.currentTime = 0;
    } catch {
      // ignore
    }
    activeAudioEl = null;
  }
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // ignore
    }
  }
}

function pickBestNaturalVoice(): SpeechSynthesisVoice | null {
  const voices = cachedVoices.length > 0 ? cachedVoices : (window.speechSynthesis.getVoices() || []);
  if (!voices.length) return null;

  // Rank natural neural voices highest; avoid robotic Desktop SAPI voices when better ones exist
  const rank = (v: SpeechSynthesisVoice): number => {
    const n = v.name || '';
    const lang = v.lang || '';
    if (!/^en/i.test(lang)) return -100;
    let score = /en(-|_)US/i.test(lang) ? 20 : 10;
    if (/Natural|Online|Neural/i.test(n)) score += 100;
    if (/(Ava|Andrew|Brian|Emma|Aria|Jenny|Guy|Steffan)/i.test(n)) score += 50;
    if (/Google US English/i.test(n)) score += 45;
    if (/Samantha|Alex|Daniel|Karen/i.test(n)) score += 30;
    if (/Enhanced|Premium/i.test(n)) score += 25;
    if (/Desktop|David|Zira|Mark/i.test(n)) score -= 40;
    return score;
  };

  return [...voices].sort((a, b) => rank(b) - rank(a))[0] || null;
}

function resolveTtsUrl(): string {
  const base = (import.meta.env.VITE_API_URL || '').trim().replace(/\/$/, '');
  if (!base) return '/api/cycle/tts';
  if (typeof window !== 'undefined') {
    const h = window.location.hostname;
    if (h === 'localhost' || h === '127.0.0.1' || h.endsWith('.trycloudflare.com')) {
      return '/api/cycle/tts';
    }
  }
  return `${base}/api/cycle/tts`;
}

export function speakCycleText(
  text: string,
  opts: { rate?: number; onStart?: () => void; onEnd?: () => void } = {}
): boolean {
  if (!isSpeechSupported()) return false;
  stopCycleSpeech();

  const playBrowserNeural = () => {
    if (!('speechSynthesis' in window)) {
      opts.onEnd?.();
      return;
    }
    try {
      const utter = new SpeechSynthesisUtterance(text);
      utter.rate = opts.rate ? Math.min(1.3, opts.rate * 0.98) : 0.98;
      utter.pitch = 1.0;
      const best = pickBestNaturalVoice();
      if (best) utter.voice = best;
      utter.onstart = () => opts.onStart?.();
      utter.onend = () => opts.onEnd?.();
      utter.onerror = () => opts.onEnd?.();
      window.speechSynthesis.speak(utter);
    } catch {
      opts.onEnd?.();
    }
  };

  // Try Studio Cloud Neural TTS (ElevenLabs / OpenAI) first if authenticated & configured; fall back seamlessly to best Natural Browser Voice
  try {
    const token = typeof sessionStorage !== 'undefined' ? sessionStorage.getItem('devos_jwt_token') : null;
    if (!token) {
      playBrowserNeural();
      return true;
    }
    fetch(resolveTtsUrl(), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ text, voice: 'nova' }),
    })
      .then(async (resp) => {
        if (resp.status === 200 && resp.headers.get('content-type')?.includes('audio')) {
          const blob = await resp.blob();
          const url = URL.createObjectURL(blob);
          const audio = new Audio(url);
          audio.playbackRate = opts.rate || 1.0;
          activeAudioEl = audio;
          audio.onplay = () => opts.onStart?.();
          audio.onended = () => {
            URL.revokeObjectURL(url);
            activeAudioEl = null;
            opts.onEnd?.();
          };
          audio.onerror = () => {
            URL.revokeObjectURL(url);
            activeAudioEl = null;
            playBrowserNeural();
          };
          await audio.play();
        } else {
          playBrowserNeural();
        }
      })
      .catch(() => playBrowserNeural());
    return true;
  } catch {
    playBrowserNeural();
    return true;
  }
}
