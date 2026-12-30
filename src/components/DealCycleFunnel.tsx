import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  Building2,
  Calculator,
  CheckCircle2,
  ClipboardList,
  DollarSign,
  FileCheck,
  FileSearch,
  FolderOpen,
  Inbox,
  Landmark,
  Layers,
  MessageSquare,
  PieChart,
  ShieldCheck,
  AlertTriangle,
  Users,
  TrendingUp,
} from 'lucide-react';
import { ActiveView } from './Navigation';
import { devosApi, getStoredToken } from '../utils/devosApi';
import { InfoTooltip } from './InfoTooltip';
import { BRAND } from '../config/brandConfig';

interface Props {
  dealsCount: number;
  onNavigate: (view: ActiveView) => void;
  onOpenNewDealModal: () => void;
}

interface FunnelStep {
  num: number;
  title: string;
  subtitle: string;
  summary: string;
  statusText: string;
  statusTone: 'emerald' | 'amber' | 'rose' | 'sky';
  primaryAction: { label: string; view: ActiveView };
  subModules: { label: string; view: ActiveView; icon: React.FC<{ className?: string }> }[];
}

export const DealCycleFunnel: React.FC<Props> = ({ dealsCount, onNavigate, onOpenNewDealModal }) => {
  const [perspective, setPerspective] = useState<'developer' | 'lender'>('developer');
  const [metrics, setMetrics] = useState({
    projects: 0,
    tasksTotal: 0,
    tasksBlocked: 0,
    permitsOpen: 0,
    contractsMissing: 0,
    alertsCount: 0,
    budgetLines: 0,
    tdcTotal: 0,
  });

  useEffect(() => {
    if (!getStoredToken()) return;
    (async () => {
      try {
        const projs = await devosApi.listProjects().catch(() => []);
        const pArr = Array.isArray(projs) ? projs : [];
        const activeId = pArr[0]?.id;
        const tdcTotal = pArr.reduce((s: number, p: any) => s + Number(p.budget || p.totalBudget || 0), 0);

        if (!activeId) {
          setMetrics((m) => ({ ...m, projects: pArr.length, tdcTotal }));
          return;
        }

        const [tasks, permits, contracts, alerts, acr] = await Promise.all([
          devosApi.listTasks(activeId).catch(() => []),
          devosApi.listPermits(activeId).catch(() => []),
          devosApi.listContracts(activeId).catch(() => []),
          devosApi.listAlerts(activeId).catch(() => []),
          devosApi.getProjectACR(activeId).catch(() => null),
        ]);

        const tArr = Array.isArray(tasks) ? tasks : [];
        const pmArr = Array.isArray(permits) ? permits : [];
        const cArr = Array.isArray(contracts) ? contracts : [];
        const alArr = Array.isArray(alerts) ? alerts : [];

        setMetrics({
          projects: pArr.length,
          tasksTotal: tArr.length,
          tasksBlocked: tArr.filter((t: any) => t.status === 'blocked').length,
          permitsOpen: pmArr.filter((p: any) => p.status !== 'approved').length,
          contractsMissing: cArr.filter((c: any) => c.status === 'missing').length,
          alertsCount: alArr.length,
          budgetLines: acr?.lines?.length || 0,
          tdcTotal,
        });
      } catch {
        // non-blocking
      }
    })();
  }, []);

  const developerSteps: FunnelStep[] = [
    {
      num: 1,
      title: 'Plan & Pre-Development',
      subtitle: 'Sourcing · Feasibility · Schedule',
      summary:
        'Screen incoming land opportunities, run live Market/Demographics & State QAP analysis, build 15–30 Yr LIHTC / HTC pro formas with Excel .xlsx import/export, and manage landowner relationships before committing capital.',
      statusText: `${dealsCount} deals in pipeline`,
      statusTone: 'emerald',
      primaryAction: { label: 'Open Deal Pipeline', view: 'pipeline' },
      subModules: [
        { label: '12-Stage Deal Pipeline', view: 'pipeline', icon: Layers },
        { label: 'Market & QAP Intel', view: 'market_qap', icon: FileSearch },
        { label: 'Feasibility Studio & .xlsx', view: 'feasibility', icon: Calculator },
        { label: 'Partners & CRM', view: 'relationships', icon: Users },
      ],
    },
    {
      num: 2,
      title: 'Design, Permits & Contracts',
      subtitle: 'SOW Tasks · Municipal Permits · Legal Execution',
      summary:
        'Execute architect, civil, structural, landscape, and GC contracts to automatically unlock SOW tasks, while clearing city plan-check correction cycles.',
      statusText:
        metrics.contractsMissing > 0 || metrics.tasksBlocked > 0
          ? `${metrics.contractsMissing} missing contract${metrics.contractsMissing === 1 ? '' : 's'} · ${metrics.tasksBlocked} blocked task${metrics.tasksBlocked === 1 ? '' : 's'}`
          : `${metrics.tasksTotal} SOW tasks · ${metrics.permitsOpen} active permits`,
      statusTone: metrics.contractsMissing > 0 || metrics.tasksBlocked > 0 ? 'rose' : 'emerald',
      primaryAction: { label: 'Open Project Overview', view: 'exec_project' },
      subModules: [
        { label: 'Project 6-Phase Overview', view: 'exec_project', icon: Building2 },
        { label: 'SOW Task Board', view: 'exec_tasks', icon: ClipboardList },
        { label: 'Permit Tracker & Corrections', view: 'exec_permits', icon: Landmark },
        { label: 'Contracts & 30-Party Legal', view: 'exec_contracts', icon: FileCheck },
      ],
    },
    {
      num: 3,
      title: 'Budget & Forecast',
      subtitle: 'Capital Stack · Anticipated Cost Report (ACR) · Change Orders',
      summary:
        'Lock Debt, LIHTC Equity, and Soft Funds in a balanced Sources & Uses stack, and forecast projected final costs in real time with live ACR budget lines and change orders.',
      statusText:
        metrics.tdcTotal > 0
          ? `$${(metrics.tdcTotal / 1e6).toFixed(1)}M TDC · ${metrics.budgetLines} ACR lines`
          : 'Live ACR & Capital Stack ready',
      statusTone: 'sky',
      primaryAction: { label: 'Open Capital & ACR', view: 'exec_capital' },
      subModules: [
        { label: 'Capital Stack & Sources', view: 'exec_capital', icon: DollarSign },
        { label: 'Live ACR & Change Orders', view: 'exec_capital', icon: TrendingUp },
      ],
    },
    {
      num: 4,
      title: 'Central Inbox, Vendors & Documents',
      subtitle: 'Smart Intake · Revision Vault · Team Comms',
      summary:
        'Drop blueprints, pay apps, lien waivers, and closing files into the Smart Intake Vault for automatic sheet/revision control, and coordinate partners in task-linked channels.',
      statusText: '9-category vault + Smart Intake active',
      statusTone: 'emerald',
      primaryAction: { label: 'Open Document Vault', view: 'exec_documents' },
      subModules: [
        { label: 'Central Document & Revision Vault', view: 'exec_documents', icon: FolderOpen },
        { label: 'Task-Linked Deal Messages', view: 'exec_messages', icon: MessageSquare },
        { label: 'Vendor & Team Access', view: 'admin_team', icon: Users },
      ],
    },
    {
      num: 5,
      title: 'Package & Submit Draws',
      subtitle: 'Lender Draw Builder · Lien Waiver Gate · Disbursements',
      summary:
        'Assemble monthly draw requests directly from approved ACR lines with hard Lien Waiver and budget-overrun compliance gates before submitting to your lender or syndicator.',
      statusText: 'Lien waiver compliance gate enforced',
      statusTone: 'amber',
      primaryAction: { label: 'Build Lender Draw', view: 'exec_capital' },
      subModules: [
        { label: 'Draw Packaging & Funding', view: 'exec_capital', icon: Inbox },
        { label: 'Closing Checklist & Waivers', view: 'exec_contracts', icon: ShieldCheck },
      ],
    },
    {
      num: 6,
      title: 'Report Across the Portfolio',
      subtitle: 'Executive Portfolio · AI Risk Intelligence · Post-Mortem',
      summary:
        'Monitor every active project’s progress, surface AI-detected contract/permit/capital risks automatically, and capture institutional lessons learned across completed deals.',
      statusText: `${metrics.projects} active projects · ${metrics.alertsCount} live alerts`,
      statusTone: metrics.alertsCount > 0 ? 'amber' : 'emerald',
      primaryAction: { label: 'Open Portfolio & Risks', view: 'exec_portfolio' },
      subModules: [
        { label: 'Executive Portfolio', view: 'exec_portfolio', icon: PieChart },
        { label: 'AI Risk Intelligence', view: 'exec_alerts', icon: AlertTriangle },
        { label: 'Post-Mortem Memory', view: 'institutional_memory', icon: CheckCircle2 },
      ],
    },
  ];

  const lenderSteps: FunnelStep[] = [
    {
      num: 1,
      title: 'Receive & Review Draws',
      subtitle: 'Borrower Submissions · Document Vault · Draw Approvals',
      summary:
        'Review standardized developer draw packages, verify uploaded pay apps and supporting invoices in the revision vault, and inspect task-linked project communications.',
      statusText: `${metrics.projects} active borrower projects`,
      statusTone: 'sky',
      primaryAction: { label: 'Open Lender Draw Desk', view: 'lender_desk' },
      subModules: [
        { label: 'Lender Draw Review Queue', view: 'lender_desk', icon: Inbox },
        { label: 'Draw Documents & Pay Apps', view: 'exec_documents', icon: FolderOpen },
        { label: 'Borrower Messages', view: 'exec_messages', icon: MessageSquare },
      ],
    },
    {
      num: 2,
      title: 'Verify & Control Funding',
      subtitle: 'Automated Compliance Checks · Lien Waivers · Covenants',
      summary:
        'Enforce hard pre-funding gates: verify executed consultant/GC contracts, conditional/unconditional lien waivers, municipal permit clearance, and 30-party closing obligations.',
      statusText:
        metrics.contractsMissing > 0
          ? `${metrics.contractsMissing} missing contract${metrics.contractsMissing === 1 ? '' : 's'} · compliance hold`
          : 'All contract & waiver gates verifiable',
      statusTone: metrics.contractsMissing > 0 ? 'rose' : 'emerald',
      primaryAction: { label: 'Inspect Compliance Gates', view: 'exec_contracts' },
      subModules: [
        { label: 'Contracts & Closing Obligations', view: 'exec_contracts', icon: ShieldCheck },
        { label: 'Permit Clearance Status', view: 'exec_permits', icon: Landmark },
      ],
    },
    {
      num: 3,
      title: 'Track Budgets & Forecast Costs',
      subtitle: 'Budget Monitoring · Loan-in-Balance · LIHTC Basis',
      summary:
        'Monitor line-by-line original budget vs. committed vs. paid-to-date, review pending change orders, and verify LIHTC 25% Bond / TDC feasibility assumptions.',
      statusText: `${metrics.budgetLines} monitored cost lines`,
      statusTone: 'emerald',
      primaryAction: { label: 'Monitor Budgets', view: 'exec_capital' },
      subModules: [
        { label: 'Live ACR & Change Orders', view: 'exec_capital', icon: DollarSign },
        { label: 'LIHTC Underwriting & Bond Check', view: 'feasibility', icon: Calculator },
      ],
    },
    {
      num: 4,
      title: 'See Risk Across the Portfolio',
      subtitle: 'Portfolio Reporting · AI Risk Alerts · Multi-Tenant Audit',
      summary:
        'Roll up real-time risk alerts, blocked milestones, and funding exposure across all financed projects in one portfolio view.',
      statusText: `${metrics.alertsCount} active portfolio risk alerts`,
      statusTone: metrics.alertsCount > 0 ? 'amber' : 'emerald',
      primaryAction: { label: 'Open Risk & Portfolio', view: 'exec_alerts' },
      subModules: [
        { label: 'Portfolio Overview', view: 'exec_portfolio', icon: PieChart },
        { label: 'AI Risk Intelligence', view: 'exec_alerts', icon: AlertTriangle },
      ],
    },
  ];

  const steps = perspective === 'developer' ? developerSteps : lenderSteps;

  const toneBadge = (tone: FunnelStep['statusTone']) => {
    if (tone === 'rose') return 'bg-rose-500/15 text-rose-300 border-rose-500/30';
    if (tone === 'amber') return 'bg-amber-500/15 text-amber-300 border-amber-500/30';
    if (tone === 'sky') return 'bg-sky-500/15 text-sky-300 border-sky-500/30';
    return 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30';
  };

  return (
    <div className="space-y-6">
      {/* Header + Developer / Lender Funnel Switcher */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1.5 max-w-2xl">
            <div className="flex items-center gap-2">
              <span className="text-[10px] font-mono uppercase tracking-widest px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                End-to-End Operating Funnel
              </span>
              <InfoTooltip
                title="How the DealCycle Funnel Works"
                content="Instead of jumping randomly between 15 disconnected pages, follow this linear funnel from Stage 1 to the finish line. Switch between the Developer Funnel (Borrower) and Lender / Syndicator Funnel to see both sides of the transaction."
                badge="Workflow Guide"
                position="bottom-right"
              />
            </div>
            <h2 className="text-2xl font-bold text-white tracking-tight">
              The {BRAND.funnelLabel} — {perspective === 'developer' ? 'For Developers' : 'For Construction Lenders & Syndicators'}
            </h2>
            <p className="text-xs text-slate-400 leading-relaxed">
              {perspective === 'developer'
                ? 'Follow every deal step-by-step from initial land intake and LIHTC underwriting through permits, contracts, live ACR budgets, monthly draw packaging, and portfolio reporting.'
                : 'Standardized lender, syndicator, and CPA (e.g., Baker Tilly) review flow: receive draw packages, verify compliance gates, monitor budgets in real time, and track portfolio risk.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-xl bg-slate-950 border border-slate-800 p-1 text-xs">
              <button
                onClick={() => setPerspective('developer')}
                className={`px-3.5 py-2 rounded-lg font-semibold cursor-pointer transition-colors ${
                  perspective === 'developer'
                    ? 'bg-emerald-400 text-slate-950'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                Developer Funnel (6 Steps)
              </button>
              <button
                onClick={() => setPerspective('lender')}
                className={`px-3.5 py-2 rounded-lg font-semibold cursor-pointer transition-colors ${
                  perspective === 'lender'
                    ? 'bg-sky-400 text-slate-950'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                Lender / CPA Funnel (4 Steps)
              </button>
            </div>

            <button
              onClick={onOpenNewDealModal}
              className="px-3.5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-white text-xs font-semibold cursor-pointer"
            >
              + Start New Deal
            </button>
          </div>
        </div>

        {/* Visual Connected Stepper Bar */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2 pt-1">
          {steps.map((s) => (
            <button
              key={s.num}
              onClick={() => onNavigate(s.primaryAction.view)}
              className="text-left bg-slate-950 hover:bg-slate-900 border border-slate-800 hover:border-emerald-500/40 rounded-xl p-3 transition-colors cursor-pointer group"
            >
              <div className="flex items-center justify-between text-[10px] font-mono text-emerald-400 mb-1">
                <span>STEP 0{s.num}</span>
                <ArrowRight className="w-3 h-3 opacity-50 group-hover:opacity-100 group-hover:translate-x-0.5 transition-all" />
              </div>
              <div className="text-xs font-bold text-white leading-snug">{s.title}</div>
            </button>
          ))}
        </div>
      </div>

      {/* Sequential Vertical Funnel Cards (Zero Page-Skipping) */}
      <div className="space-y-4">
        {steps.map((step, index) => (
          <div key={step.num} className="relative">
            <div className="bg-slate-900 border border-slate-800 hover:border-slate-700 rounded-2xl p-5 transition-colors">
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div className="flex items-start gap-4 flex-1">
                  <div
                    className={`w-10 h-10 rounded-xl flex items-center justify-center font-mono font-bold text-sm shrink-0 border ${
                      perspective === 'developer'
                        ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                        : 'bg-sky-500/15 text-sky-300 border-sky-500/30'
                    }`}
                  >
                    0{step.num}
                  </div>
                  <div className="space-y-1.5 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-base font-bold text-white">{step.title}</h3>
                      <span className="text-[11px] text-slate-400">· {step.subtitle}</span>
                      <span className={`text-[10px] font-mono px-2 py-0.5 rounded border ${toneBadge(step.statusTone)}`}>
                        {step.statusText}
                      </span>
                    </div>
                    <p className="text-xs text-slate-400 leading-relaxed max-w-3xl">{step.summary}</p>

                    {/* Direct 1-Click Sub-Modules inside this Funnel Stage */}
                    <div className="flex flex-wrap gap-2 pt-2">
                      {step.subModules.map(({ label, view, icon: Icon }) => (
                        <button
                          key={label}
                          onClick={() => onNavigate(view)}
                          className="px-3 py-1.5 rounded-lg bg-slate-950 hover:bg-slate-800 border border-slate-800 hover:border-emerald-500/40 text-slate-200 text-xs font-medium flex items-center gap-1.5 cursor-pointer transition-colors"
                        >
                          <Icon className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                          <span>{label}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="shrink-0">
                  <button
                    onClick={() => onNavigate(step.primaryAction.view)}
                    className={`px-4 py-2.5 rounded-xl font-bold text-xs flex items-center gap-1.5 cursor-pointer transition-colors ${
                      perspective === 'developer'
                        ? 'bg-emerald-400 hover:bg-emerald-300 text-slate-950'
                        : 'bg-sky-400 hover:bg-sky-300 text-slate-950'
                    }`}
                  >
                    <span>{step.primaryAction.label}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>

            {index < steps.length - 1 && (
              <div className="flex justify-center py-1">
                <div className="w-px h-4 bg-slate-700" />
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
};
