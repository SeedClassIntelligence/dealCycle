import React, { useState } from 'react';
import {
  Building2,
  Layers,
  Users,
  PieChart,
  PlusCircle,
  LogOut,
  Menu,
  X,
  Calculator,
  ClipboardList,
  Landmark,
  FileCheck,
  DollarSign,
  MessageSquare,
  FolderOpen,
  AlertTriangle,
  Shield,
  LayoutDashboard,
  ArrowLeft,
  Archive,
  Handshake,
  GitBranch,
  HardHat,
  Scale,
  Zap,
  Globe,
  HelpCircle,
  Camera,
  Eye,
  Sparkles,
} from 'lucide-react';
import { DevosUser } from '../utils/devosApi';
import { InfoTooltip } from './InfoTooltip';
import { CycleAudioBar } from './CycleAudioBar';
import { BRAND } from '../config/brandConfig';
import type { EffectiveVisibilityPolicy } from '../config/roleVisibility';

export type ActiveView =
  | 'funnel'
  | 'exec_portfolio'
  | 'pipeline'
  | 'feasibility'
  | 'market_qap'
  | 'renderings'
  | 'relationships'
  | 'institutional_memory'
  | 'exec_project'
  | 'exec_tasks'
  | 'exec_permits'
  | 'exec_contracts'
  | 'exec_capital'
  | 'exec_documents'
  | 'exec_messages'
  | 'exec_alerts'
  | 'exec_workforce'
  | 'lender_desk'
  | 'automations'
  | 'admin_team'
  | 'admin_super'
  | 'help_guide';

interface NavigationProps {
  activeView: ActiveView;
  setActiveView: (view: ActiveView) => void;
  previousView?: ActiveView | null;
  onGoBack?: () => void;
  onOpenNewDealModal: () => void;
  user: DevosUser | null;
  onSignOut: () => void;
  visibilityPolicy?: EffectiveVisibilityPolicy | null;
  isPreviewingRole?: boolean;
  onExitPreviewRole?: () => void;
}

const VIEW_META: Record<ActiveView, { label: string; help: string; badge: string }> = {
  funnel: {
    label: 'DealCycle Funnel',
    badge: 'Command Map',
    help: 'Step-by-step guided funnel connecting every stage of real estate development — switch between the 6-Step Developer Funnel and the 4-Step Lender / Syndicator / CPA Funnel.',
  },
  exec_portfolio: {
    label: 'Portfolio',
    badge: 'Executive Home',
    help: 'High-level command view of every active real estate development project in your organization, including total units, budget, phase progress, and active risk alerts.',
  },
  pipeline: {
    label: 'Deal Pipeline',
    badge: 'Pre-Closing',
    help: 'Track incoming land deals and acquisitions before closing. Underwrite each opportunity in Feasibility, collect documents, and click "Promote to Project" when a deal closes.',
  },
  feasibility: {
    label: 'Feasibility Studio',
    badge: 'Underwriting',
    help: 'Deterministic LIHTC and development underwriting calculator. Adjust unit mix, hard costs, tax credit pricing, and debt terms to see instantly whether a deal PENCILS or needs gap funding.',
  },
  market_qap: {
    label: 'Market & QAP Intelligence',
    badge: 'Demographics & QAP',
    help: 'Live US Census ACS tract demographics, HUD AMI rent discounts, lease-up absorption, Property Management PUPM sign-off, upload-any-state QAP analyzer, and multi-funding regulatory conflict checks.',
  },
  renderings: {
    label: 'Renderings Studio',
    badge: 'Cycle Vision',
    help: 'Upload 2D site plans, blueprints, or elevations and generate multi-angle architectural renderings (aerial, street frontage, courtyard day/dusk, clubhouse, elevations) for city council & investor decks.',
  },
  relationships: {
    label: 'Partners & CRM',
    badge: 'Sourcing CRM',
    help: 'Track landowner, faith-based, municipal, broker, and syndicator relationships, key decision makers, meeting history, and controlled parcels.',
  },
  institutional_memory: {
    label: 'Institutional Memory',
    badge: 'Historical Calibration',
    help: 'Review historical underwriting accuracy, stalled/declined deal lessons, and cost calibration benchmarks so your team never repeats past mistakes.',
  },
  exec_project: {
    label: 'Project Overview',
    badge: 'Active Execution',
    help: 'Single-project command center showing the 6-phase development timeline (Predevelopment through Stabilization), open AI risk alerts, recent contract/permit activity, and SOW task completion.',
  },
  exec_tasks: {
    label: 'SOW Task Board',
    badge: 'Contract-Gated',
    help: 'Scope-of-Work Kanban board organized by discipline (Architecture, Civil, MEP, Permitting). Tasks missing an executed consultant contract are flagged as blocked so work never proceeds uncovered.',
  },
  exec_permits: {
    label: 'Permit Tracker',
    badge: 'Municipal Approvals',
    help: 'Track every municipal permit from Draft through Plan Check, Corrections, and Approved. Log and resolve city plan-check correction items directly in PostgreSQL.',
  },
  exec_contracts: {
    label: 'Contracts & Agreements',
    badge: 'Legal Hub',
    help: 'Unified legal workspace combining Active Project Contracts (executing a contract automatically unblocks linked SOW tasks) with Pre-Dev Agreements, e-signatures, and the 30-Party Obligations tracker.',
  },
  exec_capital: {
    label: 'Capital & Draws',
    badge: 'Construction Finance',
    help: 'Manage Sources & Uses, live Anticipated Cost Report (ACR) budget lines, Change Orders, and Lender Draw requests with hard Lien Waiver and budget overrun compliance gates.',
  },
  exec_messages: {
    label: 'Messages',
    badge: 'Project Comms',
    help: 'Project-scoped channels for developers, architects, engineers, and lenders. Comments posted inside SOW Task modals are automatically logged here for a unified audit trail.',
  },
  exec_documents: {
    label: 'Documents Vault',
    badge: 'Revision Control',
    help: 'Revision-controlled blueprint and document vault with Smart Intake auto-classification (sheet numbers like A-101/C-201, discipline tags, and version history).',
  },
  exec_alerts: {
    label: 'AI Risk Intelligence',
    badge: 'Automated Rules',
    help: 'Real-time deterministic risk monitor scanning your active project for blocked SOW tasks, missing contracts, open city permit corrections, and approaching capital deadlines.',
  },
  exec_workforce: {
    label: 'Workforce & CDC Impact',
    badge: 'Optional Module',
    help: 'Optional development-aligned workforce & CHW support module: 7-gate launch, 240-hour classroom curriculum, GC Helper Model daily hours & competencies, strict 3-record privacy firewall, HUD Section 3 tracking, and multi-site continuity.',
  },
  lender_desk: {
    label: 'Lender & Syndicator Desk',
    badge: 'Capital Side',
    help: 'Dedicated institutional review workspace for Construction Banks, LIHTC Syndicators, and Cost-Cert CPAs: Loan-in-Balance testing, Equity-First vs. Pari Passu draw waterfalls, 4-point compliance gates, Inspector % variance, LIHTC Eligible Basis, and Draw Approve/Holdback/Return.',
  },
  automations: {
    label: 'Automations & E-Sign',
    badge: 'Role Toolbox',
    help: 'Dedicated hub for 1-click role-based workflow automations (plus n8n/webhook bridge), in-platform vendor invoice circulation with duplicate-bill protection, QuickBooks/Yardi CSV export, and ready-to-use development templates.',
  },
  admin_team: {
    label: 'Team & Role Admin',
    badge: 'Tenant Admin',
    help: 'Scoped strictly to YOUR organization. Invite internal PMs, architects, engineers, and lenders, manage roles, and control who can access your organization’s projects.',
  },
  admin_super: {
    label: 'Master Admin (God View)',
    badge: 'Platform Operator',
    help: 'Platform-wide God View above all tenants. Provision and monitor every client organization on DealCycle, configure tenant onboarding, RACI matrices, approval chains, and inspect cross-platform analytics.',
  },
  help_guide: {
    label: 'Help Center',
    badge: 'Self-Service Docs',
    help: 'Searchable step-by-step guides, role-based quick-start paths, Cycle Audio walkthroughs, and FAQs for every module.',
  },
};

function userInitials(user: DevosUser | null): string {
  const raw = (user?.name || user?.email || 'DC').replace(/\([^)]*\)/g, '').trim();
  const words = raw.split(/[\s@.]+/).filter((w) => /[A-Za-z0-9]/.test(w));
  if (words.length >= 2) return (words[0][0] + words[1][0]).toUpperCase();
  if (words.length === 1 && words[0].length >= 2) return words[0].slice(0, 2).toUpperCase();
  return (words[0]?.[0] || 'D').toUpperCase();
}

export const Navigation: React.FC<NavigationProps> = ({
  activeView,
  setActiveView,
  previousView,
  onGoBack,
  onOpenNewDealModal,
  user,
  onSignOut,
  visibilityPolicy = null,
  isPreviewingRole = false,
  onExitPreviewRole,
}) => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const handleNavClick = (view: ActiveView) => {
    setActiveView(view);
    setMobileMenuOpen(false);
  };

  const isRestrictedRole = Boolean(visibilityPolicy && !visibilityPolicy.isAdmin);
  const canSeeView = (id: ActiveView) => {
    if (!isRestrictedRole) return true;
    return Boolean(visibilityPolicy?.visibleViews.includes(id));
  };

  // Master Admin (God View) is disabled in Single-Tenant private client editions and restricted roles
  const canViewMasterAdmin = !BRAND.singleTenant && !isRestrictedRole;

  const navGroups: {
    heading: string;
    help: string;
    items: { id: ActiveView; label: string; icon: React.FC<{ className?: string }>; accent?: string }[];
  }[] = [
    {
      heading: 'Command & Portfolio',
      help: `Start in the ${BRAND.funnelLabel} to walk step-by-step through the full lifecycle (Developer or Lender view), or open Portfolio for an executive rollup of active projects.`,
      items: [
        { id: 'funnel', label: BRAND.funnelLabel, icon: GitBranch, accent: 'text-emerald-400' },
        { id: 'exec_portfolio', label: 'Portfolio', icon: PieChart, accent: 'text-emerald-400' },
      ],
    },
    {
      heading: 'Pre-Development',
      help: 'Full 12-stage deal pipeline, 9-tab underwriting workspace, LIHTC Pencil Test, partner CRM, and institutional memory before closing.',
      items: [
        { id: 'pipeline', label: 'Deal Pipeline', icon: Layers },
        { id: 'feasibility', label: 'Feasibility Studio', icon: Calculator, accent: 'text-emerald-400' },
        { id: 'market_qap', label: 'Market & QAP Intel', icon: Globe, accent: 'text-emerald-400' },
        { id: 'renderings', label: 'Renderings & Site Plans', icon: Camera, accent: 'text-emerald-400' },
        { id: 'relationships', label: 'Partners & CRM', icon: Handshake },
        { id: 'institutional_memory', label: 'Post-Mortem Memory', icon: Archive },
      ],
    },
    {
      heading: 'Project Execution',
      help: 'Day-to-day delivery tools once a deal is active: SOW tasks, permits, contracts, draws, documents, comms, and risk alerts.',
      items: [
        { id: 'exec_project', label: 'Project Overview', icon: LayoutDashboard },
        { id: 'exec_tasks', label: 'SOW Tasks', icon: ClipboardList },
        { id: 'exec_permits', label: 'Permits', icon: Landmark },
        { id: 'exec_contracts', label: 'Contracts & Agreements', icon: FileCheck },
        { id: 'exec_capital', label: 'Capital & Draws', icon: DollarSign },
        { id: 'exec_documents', label: 'Documents', icon: FolderOpen },
        { id: 'exec_messages', label: 'Messages', icon: MessageSquare },
        { id: 'exec_alerts', label: 'AI Alerts', icon: AlertTriangle, accent: 'text-amber-400' },
        { id: 'exec_workforce', label: 'Workforce & CDC', icon: HardHat, accent: 'text-emerald-400' },
      ],
    },
    {
      heading: 'Lender & Capital Side',
      help: 'Distinct institutional review desk for construction lenders, tax credit syndicators, and CPA cost-certification reviewers.',
      items: [
        { id: 'lender_desk', label: 'Lender & Syndicator Desk', icon: Scale, accent: 'text-sky-400' },
        { id: 'automations', label: 'Automations & Invoices', icon: Zap, accent: 'text-emerald-400' },
      ],
    },
    {
      heading: 'Admin',
      help: 'Two-tier multi-tenant administration: Team Admin manages one company; Master Admin (God View) oversees all client organizations on the platform.',
      items: [
        { id: 'admin_team', label: 'Team Admin', icon: Users, accent: 'text-amber-300' },
        ...(canViewMasterAdmin
          ? [{ id: 'admin_super' as ActiveView, label: 'Master Admin (God View)', icon: Shield, accent: 'text-rose-400' }]
          : []),
        { id: 'help_guide', label: 'Help & Guide', icon: HelpCircle, accent: 'text-sky-400' },
      ],
    },
  ];

  const activeMeta = VIEW_META[activeView];

  const renderSidebarContent = () => (
    <div className="flex flex-col h-full">
      {/* Brand Header */}
      <div className="h-14 px-4 border-b border-slate-800/80 flex items-center justify-between shrink-0">
        <button
          onClick={() => handleNavClick('exec_portfolio')}
          className="flex items-center gap-2.5 text-left group cursor-pointer"
        >
          <div className="w-8 h-8 rounded-lg bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center text-emerald-400 group-hover:border-emerald-400 transition-colors shrink-0">
            <Building2 className="w-4 h-4" />
          </div>
          <div>
            <div className="flex items-center gap-1.5">
              <span className="text-sm font-bold tracking-tight text-white leading-tight">
                {BRAND.name}
              </span>
              <span className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-400 border border-emerald-500/25">
                {BRAND.badge}
              </span>
            </div>
            <span className="text-[9px] text-slate-400 tracking-wider uppercase font-medium block">
              {BRAND.tagline}
            </span>
          </div>
        </button>
        <button
          onClick={() => setMobileMenuOpen(false)}
          className="lg:hidden p-1.5 rounded-md text-slate-400 hover:text-white"
          aria-label="Close menu"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Unified Single-Lifecycle Navigation (filtered by Developer role visibility policy) */}
      <nav className="flex-1 overflow-y-auto px-3 py-3 space-y-4">
        {navGroups
          .map((group) => ({ ...group, items: group.items.filter((i) => canSeeView(i.id)) }))
          .filter((group) => group.items.length > 0)
          .map((group) => (
          <div key={group.heading} className="space-y-0.5">
            <div className="px-2.5 pb-1 flex items-center justify-between">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                {group.heading}
              </span>
              <InfoTooltip
                title={group.heading}
                content={group.help}
                badge="Lifecycle Stage"
                position="right"
              />
            </div>
            {group.items.map(({ id, label, icon: Icon, accent }) => {
              const isActive = activeView === id;
              return (
                <button
                  key={id}
                  onClick={() => handleNavClick(id)}
                  title={VIEW_META[id].help}
                  className={`w-full px-2.5 py-1.5 rounded-lg text-xs font-medium flex items-center gap-2.5 transition-colors cursor-pointer ${
                    isActive
                      ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                      : 'text-slate-300 hover:text-white hover:bg-slate-900 border border-transparent'
                  }`}
                >
                  <Icon className={`w-3.5 h-3.5 shrink-0 ${isActive ? 'text-emerald-400' : accent || 'text-slate-400'}`} />
                  <span className="truncate">{label}</span>
                </button>
              );
            })}
          </div>
        ))}
      </nav>

      {/* Real Authenticated User Profile (Bottom of Sidebar) */}
      <div className="p-3 border-t border-slate-800/80 bg-slate-950/60 shrink-0">
        {user ? (
          <div className="space-y-2">
            <div className="flex items-center gap-2.5 px-1">
              <div className="w-8 h-8 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 flex items-center justify-center text-[11px] font-bold shrink-0">
                {userInitials(user)}
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-xs font-semibold text-white truncate">{user.name || user.email}</div>
                <div className="flex items-center gap-1.5 mt-0.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 shrink-0" />
                  <span className="text-[10px] text-emerald-400 font-mono uppercase truncate">{user.role}</span>
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => window.dispatchEvent(new CustomEvent('dealcycle:open-cycle'))}
              className="w-full px-2.5 py-1.5 rounded-lg bg-emerald-400 hover:bg-emerald-300 text-slate-950 text-[11px] font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
              title="Open Cycle — Built-in DealCycle AI Agent"
            >
              <Sparkles className="w-3.5 h-3.5" /> Ask Cycle AI
            </button>
            <button
              type="button"
              onClick={() => window.dispatchEvent(new CustomEvent('dealcycle:open-feedback'))}
              className="w-full px-2.5 py-1.5 rounded-lg bg-slate-900/80 hover:bg-slate-800 border border-slate-800 text-slate-400 hover:text-amber-300 text-[11px] font-medium flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
              title="Submit a Suggestion or Bug Fix to Darnell"
            >
              <MessageSquare className="w-3 h-3 text-amber-400/80" /> Send Feedback / Bug
            </button>
            <button
              onClick={onSignOut}
              className="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-300 hover:text-white text-[11px] font-medium flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
            >
              <LogOut className="w-3 h-3" /> Sign Out
            </button>
          </div>
        ) : (
          <div className="flex items-center gap-2 px-1 text-xs text-slate-400">
            <span className="w-2 h-2 rounded-full bg-amber-400 shrink-0" />
            <span>Not signed in</span>
          </div>
        )}
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Fixed Left Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-60 lg:fixed lg:inset-y-0 lg:left-0 z-40 bg-slate-950 border-r border-slate-800">
        {renderSidebarContent()}
      </aside>

      {/* Mobile Slide-Over Sidebar */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="w-64 max-w-[80vw] bg-slate-950 border-r border-slate-800 h-full shadow-2xl">
            {renderSidebarContent()}
          </div>
          <div
            className="flex-1 bg-slate-950/70 backdrop-blur-xs"
            onClick={() => setMobileMenuOpen(false)}
          />
        </div>
      )}

      {/* Ultra-Clean Top Bar with Contextual Help Tooltip */}
      <header className="sticky top-0 z-30 lg:pl-60 bg-slate-950/90 backdrop-blur-md border-b border-slate-800">
        <div className="h-14 px-4 sm:px-6 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <button
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 rounded-lg bg-slate-900 border border-slate-800 text-slate-300 hover:text-white shrink-0"
              aria-label="Open navigation menu"
            >
              <Menu className="w-4 h-4" />
            </button>

            {previousView && onGoBack && (
              <button
                onClick={onGoBack}
                className="px-2 py-1 rounded-md bg-slate-900 hover:bg-slate-800 border border-slate-800 hover:border-emerald-500/40 text-slate-300 hover:text-emerald-300 text-xs font-medium flex items-center gap-1 cursor-pointer transition-colors shrink-0"
                title={`Back to ${VIEW_META[previousView].label}`}
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Back</span>
              </button>
            )}

            <h1 className="text-xs sm:text-sm font-semibold text-white truncate">
              {activeView === 'funnel' ? BRAND.funnelLabel : activeMeta.label}
            </h1>
            <InfoTooltip
              title={activeMeta.label}
              content={activeMeta.help}
              badge={activeMeta.badge}
              position="bottom-right"
            />
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <CycleAudioBar activeView={activeView} />
            <button
              onClick={() => handleNavClick('help_guide')}
              className={`inline-flex items-center justify-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-md border transition-colors cursor-pointer shrink-0 ${
                activeView === 'help_guide'
                  ? 'bg-sky-500/20 border-sky-400 text-sky-200'
                  : 'bg-slate-900 hover:bg-slate-800 border-slate-700 text-slate-300 hover:text-white'
              }`}
              title="Open Self-Service Help Center & Platform Guide"
            >
              <HelpCircle className="w-3.5 h-3.5 text-sky-400 shrink-0" />
              <span className="hidden sm:inline">Help</span>
            </button>
            {canSeeView('pipeline') && (
              <button
                onClick={onOpenNewDealModal}
                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-slate-950 bg-emerald-400 hover:bg-emerald-300 rounded-md shadow-sm transition-colors whitespace-nowrap active:scale-95 cursor-pointer shrink-0"
              >
                <PlusCircle className="w-3.5 h-3.5 shrink-0" />
                <span>New Deal</span>
              </button>
            )}
          </div>
        </div>
        {isPreviewingRole && visibilityPolicy && (
          <div className="bg-amber-400/15 border-t border-amber-400/40 px-4 sm:px-6 py-1.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-amber-200">
            <span className="flex items-center gap-1.5 font-medium">
              <Eye className="w-3.5 h-3.5 text-amber-400 shrink-0" />
              Previewing as <strong className="text-white">{visibilityPolicy.roleName}</strong> — restricted tabs &amp; locked financials are hidden.
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => handleNavClick('admin_team')}
                className="px-2 py-0.5 rounded bg-slate-900 border border-amber-400/40 text-amber-200 hover:text-white font-semibold cursor-pointer"
              >
                Role Matrix
              </button>
              <button
                type="button"
                onClick={() => onExitPreviewRole?.()}
                className="px-2.5 py-0.5 rounded bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold cursor-pointer"
              >
                Exit Preview
              </button>
            </div>
          </div>
        )}
      </header>
    </>
  );
};
