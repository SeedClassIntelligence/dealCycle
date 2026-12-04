import React, { useState, useMemo } from 'react';
import { Deal } from '../types';
import { formatCurrency, formatCompactCurrency } from '../utils/underwritingCalculators';
import { InfoTooltip } from './InfoTooltip';
import {
  AlertTriangle,
  ShieldAlert,
  ShieldCheck,
  Scale,
  ArrowUpRight,
  TrendingUp,
  FileWarning,
  DollarSign,
  AlertCircle,
  Clock,
  Layers,
  ChevronRight,
  Zap,
  Building2,
} from 'lucide-react';

interface GovernanceThresholdWarningsProps {
  deals: Deal[];
  onSelectDeal: (deal: Deal) => void;
}

export type WarningSeverity = 'critical_breach' | 'approaching_limit' | 'compliant';

export interface DealGovernanceDiagnostic {
  deal: Deal;
  latestApprovalDate: string;
  approvedBy: string;
  authorizedCapitalLimit: number;
  currentPredevExposure: number;
  capitalUtilizationPct: number;
  capitalVariance: number; // positive = over limit, negative = cushion remaining
  capitalWarningStatus: WarningSeverity;

  // Guarantees
  completionGuarantee: number;
  authorizedGuaranteeLimit: number;
  guaranteeUtilizationPct: number;
  guaranteeWarningStatus: WarningSeverity;

  debtRepaymentGuarantee: number;
  authorizedDebtGuaranteeLimit: number;
  debtGuaranteeUtilizationPct: number;
  debtWarningStatus: WarningSeverity;

  // Overall deal warning status
  overallStatus: WarningSeverity;
  hasAnyWarning: boolean;
  performanceDrivers: string[];
  recommendedGovernanceAction: string;
}

export const GovernanceThresholdWarnings: React.FC<GovernanceThresholdWarningsProps> = ({
  deals,
  onSelectDeal,
}) => {
  const [filterMode, setFilterMode] = useState<'warnings_only' | 'capital_only' | 'guarantees_only' | 'all'>('warnings_only');

  const activeDeals = useMemo(
    () => deals.filter((d) => !['declined', 'no_go', 'completed'].includes(d.stage)),
    [deals]
  );

  // Compute diagnostics for each active deal
  const diagnostics = useMemo<DealGovernanceDiagnostic[]>(() => {
    return activeDeals.map((deal) => {
      // Find latest or highest governance approval
      const approvals = deal.governanceApprovals || [];
      const latestApproval = approvals.length > 0 ? approvals[approvals.length - 1] : null;

      const authorizedCapitalLimit = latestApproval?.authorizedCapitalLimit || 0;
      const authorizedGuaranteeLimit = latestApproval?.authorizedGuaranteeLimit || 5000000; // default corporate $5.0M cap
      const authorizedDebtGuaranteeLimit = latestApproval?.authorizedDebtGuaranteeLimit || 1000000; // default corporate $1.0M cap

      const currentPredevExposure = deal.kgdgEconomics.predevelopmentExposure;
      const capitalUtilizationPct =
        authorizedCapitalLimit > 0
          ? Math.round((currentPredevExposure / authorizedCapitalLimit) * 100)
          : currentPredevExposure > 0
          ? 999
          : 0;

      const capitalVariance = currentPredevExposure - authorizedCapitalLimit;

      let capitalWarningStatus: WarningSeverity = 'compliant';
      if (capitalUtilizationPct > 100) {
        capitalWarningStatus = 'critical_breach';
      } else if (capitalUtilizationPct >= 80) {
        capitalWarningStatus = 'approaching_limit';
      }

      // Completion guarantee
      const completionGuarantee = deal.kgdgEconomics.completionGuaranteeExposure;
      const guaranteeUtilizationPct =
        authorizedGuaranteeLimit > 0
          ? Math.round((completionGuarantee / authorizedGuaranteeLimit) * 100)
          : 0;

      let guaranteeWarningStatus: WarningSeverity = 'compliant';
      if (guaranteeUtilizationPct > 100) {
        guaranteeWarningStatus = 'critical_breach';
      } else if (guaranteeUtilizationPct >= 85) {
        guaranteeWarningStatus = 'approaching_limit';
      }

      // Debt repayment guarantee
      const debtRepaymentGuarantee = deal.kgdgEconomics.debtRepaymentGuarantee;
      const debtGuaranteeUtilizationPct =
        authorizedDebtGuaranteeLimit > 0
          ? Math.round((debtRepaymentGuarantee / authorizedDebtGuaranteeLimit) * 100)
          : 0;

      let debtWarningStatus: WarningSeverity = 'compliant';
      if (debtGuaranteeUtilizationPct > 100) {
        debtWarningStatus = 'critical_breach';
      } else if (debtGuaranteeUtilizationPct >= 80) {
        debtWarningStatus = 'approaching_limit';
      }

      // Overall status
      let overallStatus: WarningSeverity = 'compliant';
      if (
        capitalWarningStatus === 'critical_breach' ||
        guaranteeWarningStatus === 'critical_breach' ||
        debtWarningStatus === 'critical_breach'
      ) {
        overallStatus = 'critical_breach';
      } else if (
        capitalWarningStatus === 'approaching_limit' ||
        guaranteeWarningStatus === 'approaching_limit' ||
        debtWarningStatus === 'approaching_limit'
      ) {
        overallStatus = 'approaching_limit';
      }

      const hasAnyWarning = overallStatus !== 'compliant';

      // Project Performance Drivers & Recommendations
      const performanceDrivers: string[] = [];
      let recommendedGovernanceAction = '';

      if (capitalWarningStatus === 'critical_breach') {
        if (deal.id === 'deal-grace-temple') {
          performanceDrivers.push('Predevelopment engineering & site testing expanded +$345k beyond stage-gate authorized cap ($175k).');
          performanceDrivers.push('Expedited town hall outreach and offsite sewer studies prior to Georgia DCA bond deadline.');
          recommendedGovernanceAction = 'Submit Stage-Gate Capital Expansion Memo ($345k request) to Investment Committee for formal ratification before closing vendor contracts.';
        } else if (deal.id === 'deal-riverfront-east') {
          performanceDrivers.push('Predevelopment soft costs of $780k exceed $500k Investment Committee initial spend authorization.');
          performanceDrivers.push('Expanded architectural drawings for 5-story podium configuration.');
          recommendedGovernanceAction = 'Submit Final Pre-Closing Expenditure Reconciliation to Investment Committee; verify all excess soft costs reimburse at closing.';
        } else if (deal.id === 'deal-oakwood-senior') {
          performanceDrivers.push('Predevelopment capital ($420k) is 105% of $400k board approval ceiling due to senior transit traffic study.');
          recommendedGovernanceAction = 'Administrative threshold variance of $20k within 5% contingency buffer; notify VP Development.';
        } else if (deal.id === 'deal-highland-ridge') {
          performanceDrivers.push('Deal placed on WATCH with strict $5,000 expenditure cap; projected model exposure is $450k.');
          recommendedGovernanceAction = 'Enforce hard freeze on third-party diligence contracts until broker executes 40% seller price reduction.';
        } else {
          performanceDrivers.push(`Committed capital exceeds authorized threshold by ${formatCurrency(capitalVariance)}.`);
          recommendedGovernanceAction = 'Request formal Investment Committee re-authorization.';
        }
      } else if (capitalWarningStatus === 'approaching_limit') {
        if (deal.id === 'deal-lincoln-school') {
          performanceDrivers.push('Projected predevelopment capital is approaching authorized initial exploratory cap ($50k).');
          recommendedGovernanceAction = 'Present School Board surplus resolution outcome at next Stage Gate before signing Phase II civil contracts.';
        } else {
          performanceDrivers.push(`Capital utilization has reached ${capitalUtilizationPct}% of the approved limit.`);
          recommendedGovernanceAction = 'Monitor monthly vendor draws; prepare capital expansion package if entitlement delays occur.';
        }
      }

      if (guaranteeWarningStatus === 'approaching_limit') {
        performanceDrivers.push(
          `Completion guarantee of ${formatCompactCurrency(completionGuarantee)} utilizes ${guaranteeUtilizationPct}% of single-asset corporate limit (${formatCompactCurrency(authorizedGuaranteeLimit)}).`
        );
        if (!recommendedGovernanceAction) {
          recommendedGovernanceAction = 'Require contractor GMP with 100% Payment & Performance Bond to insulate corporate balance sheet.';
        }
      }

      if (debtWarningStatus === 'approaching_limit') {
        performanceDrivers.push(
          `Debt repayment guarantee of ${formatCurrency(debtRepaymentGuarantee)} utilizes ${debtGuaranteeUtilizationPct}% of authorized debt guarantee cap (${formatCurrency(authorizedDebtGuaranteeLimit)}).`
        );
        if (!recommendedGovernanceAction) {
          recommendedGovernanceAction = 'Negotiate lender burn-down clause triggered at 90% physical occupancy stabilization.';
        }
      }

      if (!hasAnyWarning) {
        performanceDrivers.push('Capital commitments and guarantee covenants remain within approved governance parameters.');
        recommendedGovernanceAction = 'Maintain scheduled stage-gate tracking; no governance action required.';
      }

      return {
        deal,
        latestApprovalDate: latestApproval?.approvedDate || 'Pending Review',
        approvedBy: latestApproval?.approvedBy || 'Unassigned',
        authorizedCapitalLimit,
        currentPredevExposure,
        capitalUtilizationPct,
        capitalVariance,
        capitalWarningStatus,
        completionGuarantee,
        authorizedGuaranteeLimit,
        guaranteeUtilizationPct,
        guaranteeWarningStatus,
        debtRepaymentGuarantee,
        authorizedDebtGuaranteeLimit,
        debtGuaranteeUtilizationPct,
        debtWarningStatus,
        overallStatus,
        hasAnyWarning,
        performanceDrivers,
        recommendedGovernanceAction,
      };
    });
  }, [activeDeals]);

  // Aggregate stats
  const stats = useMemo(() => {
    const totalWarnings = diagnostics.filter((d) => d.hasAnyWarning).length;
    const criticalBreaches = diagnostics.filter((d) => d.overallStatus === 'critical_breach').length;
    const approachingWarnings = diagnostics.filter((d) => d.overallStatus === 'approaching_limit').length;
    const capitalWarningsCount = diagnostics.filter((d) => d.capitalWarningStatus !== 'compliant').length;
    const guaranteeWarningsCount = diagnostics.filter((d) => d.guaranteeWarningStatus !== 'compliant' || d.debtWarningStatus !== 'compliant').length;

    const totalOverAuthorizedSpend = diagnostics.reduce((acc, d) => {
      return d.capitalVariance > 0 ? acc + d.capitalVariance : acc;
    }, 0);

    const maxUtilization = Math.max(...diagnostics.map((d) => (d.capitalUtilizationPct < 999 ? d.capitalUtilizationPct : 0)));

    return {
      totalWarnings,
      criticalBreaches,
      approachingWarnings,
      capitalWarningsCount,
      guaranteeWarningsCount,
      totalOverAuthorizedSpend,
      maxUtilization,
    };
  }, [diagnostics]);

  // Filtered list
  const filteredDiagnostics = useMemo(() => {
    if (filterMode === 'warnings_only') {
      return diagnostics.filter((d) => d.hasAnyWarning);
    }
    if (filterMode === 'capital_only') {
      return diagnostics.filter((d) => d.capitalWarningStatus !== 'compliant');
    }
    if (filterMode === 'guarantees_only') {
      return diagnostics.filter((d) => d.guaranteeWarningStatus !== 'compliant' || d.debtWarningStatus !== 'compliant');
    }
    return diagnostics;
  }, [diagnostics, filterMode]);

  return (
    <div className="bg-slate-900 border border-slate-800 rounded-xl p-6 space-y-6 shadow-xl">
      {/* Header & Tooltip */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-800 pb-5">
        <div className="flex items-center gap-3">
          <div className="p-2.5 bg-rose-950/80 border border-rose-800/80 rounded-lg text-rose-400">
            <Scale className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-base font-bold text-white tracking-tight">
                Governance Threshold Warnings & Guarantee Ceilings
              </h3>
              <InfoTooltip
                title="Governance Threshold Early Warning System"
                content="Identifies pipeline transactions approaching or exceeding their authorized predevelopment capital budgets or corporate guarantee exposure caps (completion and debt repayment guarantees) based on current project performance."
                badge="Governance Control"
                position="top-left"
              />
            </div>
            <p className="text-xs text-slate-400 mt-0.5">
              Tracks compliance against Investment Committee stage-gate authorization caps and corporate credit facility ceilings.
            </p>
          </div>
        </div>

        {/* Global Warning Status Pill */}
        <div className="flex items-center gap-2">
          {stats.criticalBreaches > 0 ? (
            <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-rose-950/80 border border-rose-700/80 text-rose-300 text-xs font-semibold shadow-sm">
              <ShieldAlert className="w-4 h-4 text-rose-400 animate-pulse" />
              <span>{stats.criticalBreaches} Committee Re-authorizations Required</span>
            </div>
          ) : stats.approachingWarnings > 0 ? (
            <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-amber-950/80 border border-amber-700/80 text-amber-300 text-xs font-semibold shadow-sm">
              <AlertTriangle className="w-4 h-4 text-amber-400" />
              <span>{stats.approachingWarnings} Deals Approaching Threshold</span>
            </div>
          ) : (
            <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-emerald-950/80 border border-emerald-700/80 text-emerald-300 text-xs font-semibold shadow-sm">
              <ShieldCheck className="w-4 h-4 text-emerald-400" />
              <span>All Active Deals Fully Compliant</span>
            </div>
          )}
        </div>
      </div>

      {/* KPI Highlight Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="bg-slate-950 p-3.5 rounded-lg border border-slate-800">
          <span className="text-[11px] font-medium text-slate-400 uppercase tracking-wider block">
            Deals with Warnings
          </span>
          <div className="flex items-baseline justify-between mt-1">
            <span className="text-xl font-bold font-mono text-rose-300 tabular-nums">
              {stats.totalWarnings}
            </span>
            <span className="text-[11px] text-slate-500">of {activeDeals.length} active</span>
          </div>
        </div>

        <div className="bg-slate-950 p-3.5 rounded-lg border border-slate-800">
          <span className="text-[11px] font-medium text-slate-400 uppercase tracking-wider block">
            Capital Limit Breaches
          </span>
          <div className="flex items-baseline justify-between mt-1">
            <span className="text-xl font-bold font-mono text-amber-300 tabular-nums">
              {stats.capitalWarningsCount}
            </span>
            <span className="text-[10px] text-slate-500">&gt; 100% Authorized</span>
          </div>
        </div>

        <div className="bg-slate-950 p-3.5 rounded-lg border border-slate-800">
          <span className="text-[11px] font-medium text-slate-400 uppercase tracking-wider block">
            Guarantee Ceilings Alert
          </span>
          <div className="flex items-baseline justify-between mt-1">
            <span className="text-xl font-bold font-mono text-cyan-300 tabular-nums">
              {stats.guaranteeWarningsCount}
            </span>
            <span className="text-[10px] text-slate-500">Near Corporate Cap</span>
          </div>
        </div>

        <div className="bg-slate-950 p-3.5 rounded-lg border border-slate-800">
          <span className="text-[11px] font-medium text-slate-400 uppercase tracking-wider block">
            Aggregate Spend Over Cap
          </span>
          <div className="flex items-baseline justify-between mt-1">
            <span className="text-xl font-bold font-mono text-rose-400 tabular-nums">
              {formatCompactCurrency(stats.totalOverAuthorizedSpend)}
            </span>
            <span className="text-[10px] text-rose-400/80">Pending Ratification</span>
          </div>
        </div>
      </div>

      {/* Filter Mode Selector */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800/80 pb-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            onClick={() => setFilterMode('warnings_only')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all ${
              filterMode === 'warnings_only'
                ? 'bg-rose-500 text-white font-bold shadow'
                : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
            }`}
          >
            <ShieldAlert className="w-3.5 h-3.5" />
            Flagged Warnings Only ({stats.totalWarnings})
          </button>
          <button
            onClick={() => setFilterMode('capital_only')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all ${
              filterMode === 'capital_only'
                ? 'bg-amber-500 text-slate-950 font-bold shadow'
                : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
            }`}
          >
            <DollarSign className="w-3.5 h-3.5" />
            Capital Spend Limits ({stats.capitalWarningsCount})
          </button>
          <button
            onClick={() => setFilterMode('guarantees_only')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all ${
              filterMode === 'guarantees_only'
                ? 'bg-cyan-500 text-slate-950 font-bold shadow'
                : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
            }`}
          >
            <Scale className="w-3.5 h-3.5" />
            Guarantee Obligations ({stats.guaranteeWarningsCount})
          </button>
          <button
            onClick={() => setFilterMode('all')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
              filterMode === 'all'
                ? 'bg-slate-100 text-slate-950 font-bold shadow'
                : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
            }`}
          >
            All Active Deals ({activeDeals.length})
          </button>
        </div>

        <div className="text-xs text-slate-400">
          Showing <strong className="text-slate-200">{filteredDiagnostics.length}</strong> of {activeDeals.length} active deals
        </div>
      </div>

      {/* Warning Cards List */}
      <div className="space-y-4">
        {filteredDiagnostics.length === 0 ? (
          <div className="bg-slate-950 p-8 rounded-xl border border-slate-800 text-center space-y-2">
            <ShieldCheck className="w-8 h-8 text-emerald-500 mx-auto" />
            <div className="text-sm font-semibold text-slate-200">No Governance Warnings</div>
            <p className="text-xs text-slate-500">
              All transactions in this view are currently operating within their authorized limits.
            </p>
          </div>
        ) : (
          filteredDiagnostics.map((item) => {
            const { deal } = item;
            const isBreach = item.overallStatus === 'critical_breach';
            const isApproaching = item.overallStatus === 'approaching_limit';

            return (
              <div
                key={deal.id}
                className={`p-5 rounded-xl border transition-all space-y-4 ${
                  isBreach
                    ? 'bg-slate-950 border-rose-900/60 shadow-lg shadow-rose-950/20'
                    : isApproaching
                    ? 'bg-slate-950 border-amber-900/60 shadow-lg shadow-amber-950/20'
                    : 'bg-slate-950 border-slate-800'
                }`}
              >
                {/* Deal Header Row */}
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h4 className="text-sm font-bold text-white flex items-center gap-1.5">
                        <Building2 className="w-4 h-4 text-slate-400" />
                        <span>{deal.name}</span>
                      </h4>
                      <span className="text-[11px] font-mono text-slate-400 bg-slate-900 px-2 py-0.5 rounded border border-slate-800">
                        {deal.code}
                      </span>
                      <span className="text-[11px] text-slate-400">
                        {deal.city}, {deal.state}
                      </span>
                      <span className="text-[11px] text-emerald-400/90 font-mono font-medium">
                        {deal.feasibility.underwrittenYield} Units
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
                      <span>Stage: <strong className="text-slate-300 capitalize">{deal.stage.replace('_', ' ')}</strong></span>
                      <span>·</span>
                      <span>Approval: <strong className="text-slate-300">{item.latestApprovalDate}</strong></span>
                      <span>·</span>
                      <span>Auth By: <strong className="text-slate-300">{item.approvedBy}</strong></span>
                    </div>
                  </div>

                  {/* Warning Severity Badge & Action Button */}
                  <div className="flex items-center gap-2">
                    {isBreach ? (
                      <span className="inline-flex items-center gap-1.5 text-xs font-bold text-rose-300 bg-rose-950 border border-rose-700 px-2.5 py-1 rounded-md">
                        <ShieldAlert className="w-3.5 h-3.5 text-rose-400 animate-pulse" />
                        LIMIT EXCEEDED ({item.capitalUtilizationPct}%)
                      </span>
                    ) : isApproaching ? (
                      <span className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-300 bg-amber-950 border border-amber-700 px-2.5 py-1 rounded-md">
                        <AlertTriangle className="w-3.5 h-3.5 text-amber-400" />
                        APPROACHING LIMIT ({item.capitalUtilizationPct}%)
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-300 bg-emerald-950 border border-emerald-800 px-2.5 py-1 rounded-md">
                        <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                        COMPLIANT
                      </span>
                    )}

                    <button
                      onClick={() => onSelectDeal(deal)}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-slate-200 hover:text-white bg-slate-800 hover:bg-slate-700 px-3 py-1 rounded-md border border-slate-700 transition-colors"
                    >
                      <span>Inspect Model</span>
                      <ArrowUpRight className="w-3.5 h-3.5 text-slate-400" />
                    </button>
                  </div>
                </div>

                {/* Progress Gauges Grid */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1">
                  {/* Gauge 1: Authorized Predevelopment Capital Limit */}
                  <div className="bg-slate-900/90 p-3.5 rounded-lg border border-slate-800 space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-slate-200 flex items-center gap-1.5">
                        <DollarSign className="w-3.5 h-3.5 text-emerald-400" />
                        <span>Authorized Predevelopment Capital Spend</span>
                      </span>
                      <span className={`font-mono text-xs font-bold ${
                        item.capitalWarningStatus === 'critical_breach'
                          ? 'text-rose-400'
                          : item.capitalWarningStatus === 'approaching_limit'
                          ? 'text-amber-400'
                          : 'text-emerald-400'
                      }`}>
                        {item.capitalUtilizationPct}% Used
                      </span>
                    </div>

                    {/* Progress Bar */}
                    <div className="w-full bg-slate-800 h-2.5 rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${
                          item.capitalWarningStatus === 'critical_breach'
                            ? 'bg-rose-500'
                            : item.capitalWarningStatus === 'approaching_limit'
                            ? 'bg-amber-500'
                            : 'bg-emerald-500'
                        }`}
                        style={{ width: `${Math.min(item.capitalUtilizationPct, 100)}%` }}
                      />
                    </div>

                    <div className="flex items-center justify-between text-[11px] text-slate-400 pt-0.5">
                      <span>
                        Current Exposure:{' '}
                        <strong className="text-white font-mono">{formatCurrency(item.currentPredevExposure)}</strong>
                      </span>
                      <span>
                        Approved Cap:{' '}
                        <strong className="text-slate-300 font-mono">{formatCurrency(item.authorizedCapitalLimit)}</strong>
                      </span>
                    </div>

                    {item.capitalVariance > 0 ? (
                      <div className="text-[11px] text-rose-400 font-semibold flex items-center justify-between pt-1 border-t border-slate-800">
                        <span>Excess Incurred Over Approved Cap:</span>
                        <span className="font-mono tabular-nums">+{formatCurrency(item.capitalVariance)}</span>
                      </div>
                    ) : (
                      <div className="text-[11px] text-emerald-400 font-semibold flex items-center justify-between pt-1 border-t border-slate-800">
                        <span>Remaining Capital Authority:</span>
                        <span className="font-mono tabular-nums">{formatCurrency(Math.abs(item.capitalVariance))}</span>
                      </div>
                    )}
                  </div>

                  {/* Gauge 2: Credit Support & Guarantee Ceilings */}
                  <div className="bg-slate-900/90 p-3.5 rounded-lg border border-slate-800 space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-slate-200 flex items-center gap-1.5">
                        <Scale className="w-3.5 h-3.5 text-cyan-400" />
                        <span>Corporate Guarantee Ceilings</span>
                      </span>
                      <span className="text-[11px] text-slate-400">
                        Completion &amp; Debt Repayment
                      </span>
                    </div>

                    <div className="space-y-1.5 pt-1">
                      {/* Completion Guarantee Row */}
                      <div>
                        <div className="flex items-center justify-between text-[11px] mb-1">
                          <span className="text-slate-300">Completion Guarantee:</span>
                          <span className={`font-mono font-bold ${
                            item.guaranteeWarningStatus === 'critical_breach'
                              ? 'text-rose-400'
                              : item.guaranteeWarningStatus === 'approaching_limit'
                              ? 'text-amber-400'
                              : 'text-slate-300'
                          }`}>
                            {formatCompactCurrency(item.completionGuarantee)} / {formatCompactCurrency(item.authorizedGuaranteeLimit)} ({item.guaranteeUtilizationPct}%)
                          </span>
                        </div>
                        <div className="w-full bg-slate-800 h-1.5 rounded-full overflow-hidden">
                          <div
                            className={`h-full rounded-full ${
                              item.guaranteeWarningStatus === 'critical_breach'
                                ? 'bg-rose-500'
                                : item.guaranteeWarningStatus === 'approaching_limit'
                                ? 'bg-amber-500'
                                : 'bg-cyan-500'
                            }`}
                            style={{ width: `${Math.min(item.guaranteeUtilizationPct, 100)}%` }}
                          />
                        </div>
                      </div>

                      {/* Debt Repayment Guarantee Row */}
                      <div>
                        <div className="flex items-center justify-between text-[11px] mb-1">
                          <span className="text-slate-300">Debt Repayment Guarantee:</span>
                          <span className={`font-mono font-bold ${
                            item.debtWarningStatus === 'critical_breach'
                              ? 'text-rose-400'
                              : item.debtWarningStatus === 'approaching_limit'
                              ? 'text-amber-400'
                              : item.debtRepaymentGuarantee > 0
                              ? 'text-slate-300'
                              : 'text-slate-500'
                          }`}>
                            {formatCurrency(item.debtRepaymentGuarantee)} / {formatCurrency(item.authorizedDebtGuaranteeLimit)} ({item.debtGuaranteeUtilizationPct}%)
                          </span>
                        </div>
                        <div className="w-full bg-slate-800 h-1.5 rounded-full overflow-hidden">
                          <div
                            className={`h-full rounded-full ${
                              item.debtWarningStatus === 'critical_breach'
                                ? 'bg-rose-500'
                                : item.debtWarningStatus === 'approaching_limit'
                                ? 'bg-amber-500'
                                : 'bg-indigo-500'
                            }`}
                            style={{ width: `${Math.min(item.debtGuaranteeUtilizationPct, 100)}%` }}
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Project Diagnostic & Action Trigger Box */}
                <div className={`p-3.5 rounded-lg border text-xs space-y-2 ${
                  isBreach
                    ? 'bg-rose-950/20 border-rose-900/60 text-rose-200'
                    : isApproaching
                    ? 'bg-amber-950/20 border-amber-900/60 text-amber-200'
                    : 'bg-slate-900 border-slate-800 text-slate-300'
                }`}>
                  <div className="space-y-1">
                    <span className="text-[11px] font-bold uppercase tracking-wider block text-slate-400">
                      Performance Diagnostic:
                    </span>
                    <ul className="list-disc list-inside space-y-0.5 text-slate-300 text-[11px]">
                      {item.performanceDrivers.map((driver, idx) => (
                        <li key={idx}>{driver}</li>
                      ))}
                    </ul>
                  </div>

                  <div className="pt-2 border-t border-slate-800/80 flex items-start gap-2">
                    <Zap className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
                    <div>
                      <span className="font-semibold text-slate-200 text-[11px] uppercase tracking-wider block">
                        Required Governance Remedy:
                      </span>
                      <p className="text-slate-300 text-xs mt-0.5">
                        {item.recommendedGovernanceAction}
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
