import React, { useState, useMemo } from 'react';
import { Deal, DealStage } from '../types';
import {
  calculateTotalUses,
  formatCurrency,
  formatCompactCurrency,
} from '../utils/underwritingCalculators';
import { InfoTooltip } from './InfoTooltip';
import {
  Sliders,
  TrendingUp,
  TrendingDown,
  AlertTriangle,
  ShieldCheck,
  ShieldAlert,
  RotateCcw,
  Sparkles,
  ChevronRight,
  ExternalLink,
  Lock,
  Unlock,
  CheckCircle2,
  XCircle,
  Copy,
  Check,
  Layers,
  Building2,
  DollarSign,
  Percent,
  Gauge,
  BarChart3,
  Scale,
  ArrowUpRight,
  ArrowDownRight,
  Zap,
} from 'lucide-react';

interface CapitalReallocationSimulatorProps {
  deals: Deal[];
  onSelectDeal: (deal: Deal) => void;
}

// Preset Scenario Strategies
export type StrategyPreset =
  | 'baseline'
  | 'derisk_consolidate'
  | 'yield_maximizer'
  | 'balanced_risk_adjusted'
  | 'liquidity_defense';

interface PresetConfig {
  id: StrategyPreset;
  title: string;
  badge: string;
  badgeColor: string;
  description: string;
  rationale: string;
}

const STRATEGY_PRESETS: PresetConfig[] = [
  {
    id: 'baseline',
    title: 'Baseline Underwriting (100%)',
    badge: 'Base Case',
    badgeColor: 'bg-slate-800 text-slate-300 border-slate-700',
    description: 'Resets all active projects to their currently underwritten predevelopment capital commitments.',
    rationale: 'Neutral control baseline established by project managers during initial underwriting.',
  },
  {
    id: 'derisk_consolidate',
    title: 'De-Risk & Consolidate (Flight to Quality)',
    badge: 'Risk Minimizer',
    badgeColor: 'bg-emerald-950 text-emerald-300 border-emerald-800',
    description: 'Reallocates capital away from speculative early-stage deals towards shovel-ready closing projects.',
    rationale: 'Funds Riverfront East and Oakwood Heights (+25%) while dialing back pre-entitlement pipelines (-30%).',
  },
  {
    id: 'yield_maximizer',
    title: 'Yield & MOIC Maximizer',
    badge: 'Return Booster',
    badgeColor: 'bg-indigo-950 text-indigo-300 border-indigo-800',
    description: 'Concentrates capital into projects with highest gross developer fee yields and scale economies.',
    rationale: 'Overweights high-fee deals like Riverfront East and Grace Temple to maximize enterprise developer fee realization.',
  },
  {
    id: 'balanced_risk_adjusted',
    title: 'Balanced Risk-Adjusted Allocation',
    badge: 'IC Recommended',
    badgeColor: 'bg-cyan-950 text-cyan-300 border-cyan-800',
    description: 'Calibrates commitments to simultaneously clear the 3.50x MOIC hurdle and keep portfolio risk < 42.0 pts.',
    rationale: 'Maintains healthy diligence cadence across tier-1 opportunities while preventing governance threshold breaches.',
  },
  {
    id: 'liquidity_defense',
    title: 'Capital Preservation / Liquidity Buffer',
    badge: 'Capital Defense',
    badgeColor: 'bg-amber-950 text-amber-300 border-amber-800',
    description: 'Tightly rations predevelopment outlays across the pipeline by 20% to fortify firm liquidity reserves.',
    rationale: 'Conserves sponsor cash during macro market uncertainty while advancing minimal statutory milestones.',
  },
];

// Stage Gate Risk Score Baselines (0-100 risk scale)
const STAGE_RISK_FACTORS: Record<DealStage, number> = {
  lead: 85,
  intake: 80,
  initial_screen: 75,
  site_qualification: 68,
  preliminary_underwriting: 60,
  due_diligence: 52,
  site_control: 45,
  full_underwriting: 38,
  investment_committee: 28,
  financing: 22,
  closing: 14,
  development: 8,
  declined: 100,
  no_go: 100,
  completed: 0,
};

// Institutional Hurdle Benchmarks
const BENCHMARKS = {
  moicHurdle: 3.5, // 3.50x MOIC
  roiHurdle: 250.0, // 250.0% Net Return on Sponsor Predev Exposure
  riskCeiling: 45.0, // Max 45.0 Risk Points
  capitalEfficiencyTarget: 3.25, // $3.25 Dev Fee per $1.00 Predevelopment Capital Deployed
  weightedYieldBenchmark: 6.0, // 6.00% Return on Cost (ROC)
  sponsorCapitalCeiling: 2_500_000, // $2.5M Total Predev Credit Facility Capacity
};

export const CapitalReallocationSimulator: React.FC<CapitalReallocationSimulatorProps> = ({
  deals,
  onSelectDeal,
}) => {
  // Filter active deals in pipeline
  const activeDeals = useMemo(
    () => deals.filter((d) => !['declined', 'no_go', 'completed'].includes(d.stage)),
    [deals]
  );

  // Funding multiplier map: { [dealId]: percentage } (e.g., 100 = 100%, 125 = 125%)
  const [fundingAllocations, setFundingAllocations] = useState<Record<string, number>>(() => {
    const initial: Record<string, number> = {};
    activeDeals.forEach((d) => {
      initial[d.id] = 100;
    });
    return initial;
  });

  // Locked deals that shouldn't change during preset applications
  const [lockedDealIds, setLockedDealIds] = useState<Set<string>>(new Set());

  // Active strategy preset
  const [activePreset, setActivePreset] = useState<StrategyPreset>('baseline');

  // Filter & sort in deal table
  const [dealSortBy, setDealSortBy] = useState<'exposure' | 'delta' | 'risk' | 'moic'>('exposure');

  // Copied state for IC memo
  const [copiedMemo, setCopiedMemo] = useState(false);

  // Update funding allocation for a specific deal
  const handleUpdateDealFunding = (dealId: string, value: number) => {
    setActivePreset('baseline'); // Custom edit switches off canned preset badge
    setFundingAllocations((prev) => ({
      ...prev,
      [dealId]: Math.max(20, Math.min(180, Math.round(value))),
    }));
  };

  // Toggle lock state
  const handleToggleLock = (dealId: string) => {
    setLockedDealIds((prev) => {
      const next = new Set(prev);
      if (next.has(dealId)) {
        next.delete(dealId);
      } else {
        next.add(dealId);
      }
      return next;
    });
  };

  // Apply a Strategy Preset
  const handleApplyPreset = (presetId: StrategyPreset) => {
    setActivePreset(presetId);
    setFundingAllocations((prev) => {
      const next = { ...prev };
      activeDeals.forEach((d) => {
        if (lockedDealIds.has(d.id)) return; // Keep locked deals unchanged

        switch (presetId) {
          case 'baseline':
            next[d.id] = 100;
            break;

          case 'derisk_consolidate':
            if (['closing', 'financing', 'investment_committee'].includes(d.stage)) {
              next[d.id] = 125;
            } else if (['full_underwriting', 'site_control'].includes(d.stage)) {
              next[d.id] = 105;
            } else if (['due_diligence'].includes(d.stage)) {
              next[d.id] = 90;
            } else {
              // Early speculative deals
              next[d.id] = 65;
            }
            break;

          case 'yield_maximizer':
            // High fee deals get maximum boost
            const netFee = d.kgdgEconomics.totalDeveloperFee * (d.kgdgEconomics.kgdgSharePercent / 100);
            if (netFee >= 1_200_000) {
              next[d.id] = 135;
            } else if (netFee >= 700_000) {
              next[d.id] = 110;
            } else {
              next[d.id] = 75;
            }
            break;

          case 'balanced_risk_adjusted':
            if (['closing', 'investment_committee'].includes(d.stage)) {
              next[d.id] = 115;
            } else if (['full_underwriting', 'site_control', 'due_diligence'].includes(d.stage)) {
              next[d.id] = 100;
            } else {
              next[d.id] = 80;
            }
            break;

          case 'liquidity_defense':
            if (['closing'].includes(d.stage)) {
              next[d.id] = 100; // Protect closing
            } else if (['investment_committee', 'financing'].includes(d.stage)) {
              next[d.id] = 85;
            } else {
              next[d.id] = 75; // Rations early pipeline
            }
            break;
        }
      });
      return next;
    });
  };

  // Reset all deals to 100%
  const handleResetAll = () => {
    setActivePreset('baseline');
    setFundingAllocations((prev) => {
      const next = { ...prev };
      activeDeals.forEach((d) => {
        next[d.id] = 100;
      });
      return next;
    });
  };

  // Detailed Deal Simulations & Computations
  const dealSimulations = useMemo(() => {
    return activeDeals.map((d) => {
      const allocationPct = fundingAllocations[d.id] ?? 100;
      const isLocked = lockedDealIds.has(d.id);

      // Base Financials
      const basePredev = d.kgdgEconomics.predevelopmentExposure;
      const baseAtRisk = d.kgdgEconomics.atRiskExposure;
      const baseNetFee = d.kgdgEconomics.totalDeveloperFee * (d.kgdgEconomics.kgdgSharePercent / 100);
      const baseTdc = calculateTotalUses(d.sourcesAndUses);
      const baseNoi = d.sourcesAndUses.noiProjected;
      const authorizedLimit =
        d.governanceApprovals?.[0]?.authorizedCapitalLimit || basePredev * 1.25;

      // Simulated Financials
      const multiplier = allocationPct / 100;
      const simulatedPredev = Math.round(basePredev * multiplier);
      const simulatedAtRisk = Math.round(baseAtRisk * multiplier);
      const predevDelta = simulatedPredev - basePredev;

      // Fee Realization Model:
      // If severely underfunded (< 75%), delay risk causes fee discount (slippage/renegotiation penalty)
      // If adequately or well funded, fee is preserved or slightly accelerated
      let feeRealizationFactor = 1.0;
      if (allocationPct < 60) {
        feeRealizationFactor = 0.85; // Severe underfunding discount
      } else if (allocationPct < 80) {
        feeRealizationFactor = 0.94; // Modest delay discount
      } else if (allocationPct >= 120 && ['closing', 'investment_committee'].includes(d.stage)) {
        feeRealizationFactor = 1.02; // Expedited delivery bonus
      }
      const simulatedNetFee = Math.round(baseNetFee * feeRealizationFactor);

      // Deal MOIC
      const baseMoic = basePredev > 0 ? baseNetFee / basePredev : 0;
      const simulatedMoic = simulatedPredev > 0 ? simulatedNetFee / simulatedPredev : 0;
      const moicDelta = simulatedMoic - baseMoic;

      // Deal ROI %
      const baseRoi = basePredev > 0 ? ((baseNetFee - baseAtRisk) / basePredev) * 100 : 0;
      const simulatedRoi =
        simulatedPredev > 0 ? ((simulatedNetFee - simulatedAtRisk) / simulatedPredev) * 100 : 0;
      const roiDelta = simulatedRoi - baseRoi;

      // Deal Risk Calculation
      // 1. Base stage gate risk
      const baseStageRisk = STAGE_RISK_FACTORS[d.stage] ?? 50;

      // 2. Risk from open critical items
      const criticalRisksCount = d.risks.filter(
        (r) => r.status !== 'Resolved' && (r.severity === 'Critical' || r.isStageGateBlocker)
      ).length;
      const riskItemPenalty = criticalRisksCount * 4.5;

      // 3. Funding adequacy dynamics:
      // - Underfunded (< 80%): diligence stalls, third-party retainers unpaid => execution risk surges
      // - Overfunded (> 125%): governance overage, capital bloat
      let fundingRiskShift = 0;
      if (allocationPct < 60) {
        fundingRiskShift = +28; // Severe stall risk
      } else if (allocationPct < 80) {
        fundingRiskShift = +14; // Diligence friction
      } else if (allocationPct > 130) {
        fundingRiskShift = +6; // Capital bloat / excess exposure
      } else if (allocationPct >= 100 && allocationPct <= 120) {
        fundingRiskShift = -3; // Well-capitalized execution buffer
      }

      // 4. Governance Limit Check
      const exceedsAuthorizedLimit = simulatedPredev > authorizedLimit;
      const limitBreachAmount = Math.max(0, simulatedPredev - authorizedLimit);
      const governancePenalty = exceedsAuthorizedLimit ? 15 : 0;

      // Composite Deal Risk Score (0-100)
      const baseDealRisk = Math.max(5, Math.min(95, baseStageRisk + riskItemPenalty));
      const simulatedDealRisk = Math.max(
        5,
        Math.min(98, baseStageRisk + riskItemPenalty + fundingRiskShift + governancePenalty)
      );
      const riskDelta = simulatedDealRisk - baseDealRisk;

      // Project Yield (Return on Cost ROC)
      const projectRoc = baseTdc > 0 ? (baseNoi / baseTdc) * 100 : 0;

      return {
        deal: d,
        isLocked,
        allocationPct,
        basePredev,
        simulatedPredev,
        predevDelta,
        baseNetFee,
        simulatedNetFee,
        feeDelta: simulatedNetFee - baseNetFee,
        baseMoic,
        simulatedMoic,
        moicDelta,
        baseRoi,
        simulatedRoi,
        roiDelta,
        baseDealRisk,
        simulatedDealRisk,
        riskDelta,
        authorizedLimit,
        exceedsAuthorizedLimit,
        limitBreachAmount,
        projectRoc,
        baseTdc,
        baseNoi,
      };
    });
  }, [activeDeals, fundingAllocations, lockedDealIds]);

  // Aggregate Portfolio Metrics
  const portfolioMetrics = useMemo(() => {
    const totalBasePredev = dealSimulations.reduce((acc, d) => acc + d.basePredev, 0);
    const totalSimulatedPredev = dealSimulations.reduce((acc, d) => acc + d.simulatedPredev, 0);
    const totalPredevDelta = totalSimulatedPredev - totalBasePredev;

    const totalBaseNetFee = dealSimulations.reduce((acc, d) => acc + d.baseNetFee, 0);
    const totalSimulatedNetFee = dealSimulations.reduce((acc, d) => acc + d.simulatedNetFee, 0);
    const totalNetFeeDelta = totalSimulatedNetFee - totalBaseNetFee;

    const totalBaseAtRisk = dealSimulations.reduce((acc, d) => acc + d.deal.kgdgEconomics.atRiskExposure, 0);
    const totalSimulatedAtRisk = dealSimulations.reduce(
      (acc, d) => acc + Math.round(d.deal.kgdgEconomics.atRiskExposure * (d.allocationPct / 100)),
      0
    );

    // Portfolio MOIC
    const baseMoic = totalBasePredev > 0 ? totalBaseNetFee / totalBasePredev : 0;
    const simulatedMoic = totalSimulatedPredev > 0 ? totalSimulatedNetFee / totalSimulatedPredev : 0;
    const moicDelta = simulatedMoic - baseMoic;

    // Portfolio ROI %
    const baseRoi = totalBasePredev > 0 ? ((totalBaseNetFee - totalBaseAtRisk) / totalBasePredev) * 100 : 0;
    const simulatedRoi =
      totalSimulatedPredev > 0 ? ((totalSimulatedNetFee - totalSimulatedAtRisk) / totalSimulatedPredev) * 100 : 0;
    const roiDelta = simulatedRoi - baseRoi;

    // Capital-Weighted Risk Score (0-100)
    const baseWeightedRisk =
      totalBasePredev > 0
        ? dealSimulations.reduce((acc, d) => acc + d.baseDealRisk * d.basePredev, 0) / totalBasePredev
        : 50;

    const simulatedWeightedRisk =
      totalSimulatedPredev > 0
        ? dealSimulations.reduce((acc, d) => acc + d.simulatedDealRisk * d.simulatedPredev, 0) /
          totalSimulatedPredev
        : 50;

    const riskDelta = simulatedWeightedRisk - baseWeightedRisk;

    // Capital Efficiency: Fee per $1.00 Deployed
    const baseCapitalEfficiency = totalBasePredev > 0 ? totalBaseNetFee / totalBasePredev : 0;
    const simulatedCapitalEfficiency =
      totalSimulatedPredev > 0 ? totalSimulatedNetFee / totalSimulatedPredev : 0;

    // Weighted Return on Cost (ROC)
    const totalTdc = dealSimulations.reduce((acc, d) => acc + d.baseTdc, 0);
    const totalNoi = dealSimulations.reduce((acc, d) => acc + d.baseNoi, 0);
    const portfolioRoc = totalTdc > 0 ? (totalNoi / totalTdc) * 100 : 0;

    // Governance Breaches Count
    const breachingDeals = dealSimulations.filter((d) => d.exceedsAuthorizedLimit);
    const totalExcessCommitted = breachingDeals.reduce((acc, d) => acc + d.limitBreachAmount, 0);

    // Remaining Facility Capacity
    const remainingFacilityBuffer = BENCHMARKS.sponsorCapitalCeiling - totalSimulatedPredev;

    // Hurdle Clearance Checks
    const clearsMoicHurdle = simulatedMoic >= BENCHMARKS.moicHurdle;
    const clearsRoiHurdle = simulatedRoi >= BENCHMARKS.roiHurdle;
    const clearsRiskCeiling = simulatedWeightedRisk <= BENCHMARKS.riskCeiling;
    const clearsCapitalEfficiency = simulatedCapitalEfficiency >= BENCHMARKS.capitalEfficiencyTarget;
    const clearsGovernance = breachingDeals.length === 0;

    const hurdlesClearedCount = [
      clearsMoicHurdle,
      clearsRoiHurdle,
      clearsRiskCeiling,
      clearsCapitalEfficiency,
      clearsGovernance,
    ].filter(Boolean).length;

    return {
      totalBasePredev,
      totalSimulatedPredev,
      totalPredevDelta,
      totalBaseNetFee,
      totalSimulatedNetFee,
      totalNetFeeDelta,
      totalBaseAtRisk,
      totalSimulatedAtRisk,
      baseMoic,
      simulatedMoic,
      moicDelta,
      baseRoi,
      simulatedRoi,
      roiDelta,
      baseWeightedRisk,
      simulatedWeightedRisk,
      riskDelta,
      baseCapitalEfficiency,
      simulatedCapitalEfficiency,
      portfolioRoc,
      breachingDeals,
      totalExcessCommitted,
      remainingFacilityBuffer,
      clearsMoicHurdle,
      clearsRoiHurdle,
      clearsRiskCeiling,
      clearsCapitalEfficiency,
      clearsGovernance,
      hurdlesClearedCount,
    };
  }, [dealSimulations]);

  // Sorted deal list based on user selection
  const sortedSimulations = useMemo(() => {
    return [...dealSimulations].sort((a, b) => {
      switch (dealSortBy) {
        case 'exposure':
          return b.simulatedPredev - a.simulatedPredev;
        case 'delta':
          return Math.abs(b.predevDelta) - Math.abs(a.predevDelta);
        case 'risk':
          return b.simulatedDealRisk - a.simulatedDealRisk;
        case 'moic':
          return b.simulatedMoic - a.simulatedMoic;
        default:
          return 0;
      }
    });
  }, [dealSimulations, dealSortBy]);

  // Copy Investment Committee Memo summary
  const handleCopyMemo = () => {
    const memoText = `--- INVESTMENT COMMITTEE PORTFOLIO REALLOCATION SCENARIO ---
Strategy Scenario: ${STRATEGY_PRESETS.find((p) => p.id === activePreset)?.title || 'Custom Calibration'}
Total Predevelopment Capital Deployed: ${formatCurrency(portfolioMetrics.totalSimulatedPredev)} (Variance: ${
      portfolioMetrics.totalPredevDelta >= 0 ? '+' : ''
    }${formatCurrency(portfolioMetrics.totalPredevDelta)})
Projected Net Developer Fee Revenue: ${formatCurrency(portfolioMetrics.totalSimulatedNetFee)}
Portfolio Predevelopment MOIC: ${portfolioMetrics.simulatedMoic.toFixed(2)}x (Baseline: ${portfolioMetrics.baseMoic.toFixed(
      2
    )}x | Hurdle: ${BENCHMARKS.moicHurdle.toFixed(2)}x)
Portfolio Sponsor ROI: ${portfolioMetrics.simulatedRoi.toFixed(1)}% (Baseline: ${portfolioMetrics.baseRoi.toFixed(
      1
    )}% | Hurdle: ${BENCHMARKS.roiHurdle.toFixed(1)}%)
Capital-Weighted Risk Index: ${portfolioMetrics.simulatedWeightedRisk.toFixed(
      1
    )} / 100 (Variance: ${portfolioMetrics.riskDelta >= 0 ? '+' : ''}${portfolioMetrics.riskDelta.toFixed(
      1
    )} pts | Ceiling: ${BENCHMARKS.riskCeiling.toFixed(1)} pts)
Governance Threshold Breaches: ${portfolioMetrics.breachingDeals.length} active deals requiring IC re-authorization.
Remaining Predevelopment Facility Cushion: ${formatCurrency(portfolioMetrics.remainingFacilityBuffer)} of $2.5M cap.
-----------------------------------------------------------------`;

    navigator.clipboard.writeText(memoText);
    setCopiedMemo(true);
    setTimeout(() => setCopiedMemo(false), 2500);
  };

  return (
    <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 md:p-6 space-y-6">
      {/* Header and Framing */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-800/80 pb-5">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="p-1.5 rounded-lg bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
              <Sliders className="w-5 h-5" />
            </span>
            <h2 className="text-lg font-bold text-white tracking-wide flex items-center gap-2">
              Capital Reallocation Simulator
            </h2>
            <InfoTooltip
              title="Capital Reallocation & ROI Benchmarks"
              content="Simulates the reallocation of sponsor predevelopment capital commitments across active pipeline deals. Dynamically recalculates the portfolio capital-weighted risk score, predevelopment MOIC multiple, net ROI percentage, and flags any deals exceeding IC authorized capital limits."
              badge="Portfolio Strategy"
              position="bottom-left"
            />
            <span className="text-xs px-2 py-0.5 rounded-full font-mono font-medium bg-indigo-500/10 text-indigo-300 border border-indigo-500/20">
              Interactive Scenario Modeling
            </span>
          </div>
          <p className="text-xs text-slate-400">
            Adjust project funding levels to optimize risk-adjusted returns, de-risk early stage exposures, or stress-test liquidity constraints against Investment Committee benchmarks.
          </p>
        </div>

        {/* Global Action Bar */}
        <div className="flex items-center gap-2 flex-wrap">
          <button
            onClick={handleCopyMemo}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 transition"
            title="Copy structured scenario brief to clipboard"
          >
            {copiedMemo ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-400" />
                <span className="text-emerald-300 font-semibold">Memo Copied</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5 text-slate-400" />
                <span>Export IC Memo</span>
              </>
            )}
          </button>

          <button
            onClick={handleResetAll}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-slate-800/80 hover:bg-slate-800 text-slate-300 border border-slate-700/80 transition"
            title="Reset all deals to baseline underwritten commitments"
          >
            <RotateCcw className="w-3.5 h-3.5 text-slate-400" />
            <span>Reset All (100%)</span>
          </button>
        </div>
      </div>

      {/* Preset Strategy Buttons */}
      <div className="space-y-2">
        <div className="flex items-center justify-between text-xs text-slate-400 font-medium">
          <span className="flex items-center gap-1.5 text-slate-300 font-semibold uppercase tracking-wider text-[11px]">
            <Sparkles className="w-3.5 h-3.5 text-amber-400" />
            Institutional Reallocation Presets
          </span>
          <span className="text-[11px] text-slate-500">
            {lockedDealIds.size > 0 && `${lockedDealIds.size} deal(s) locked · `}
            Select to run instantaneous portfolio-wide stress allocations
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
          {STRATEGY_PRESETS.map((preset) => {
            const isSelected = activePreset === preset.id;
            return (
              <button
                key={preset.id}
                onClick={() => handleApplyPreset(preset.id)}
                className={`text-left p-3 rounded-lg border transition-all relative ${
                  isSelected
                    ? 'bg-slate-800/95 border-emerald-500/60 shadow-lg shadow-emerald-500/5 ring-1 ring-emerald-500/40'
                    : 'bg-slate-950/70 border-slate-800/90 hover:bg-slate-900 hover:border-slate-700 text-slate-300'
                }`}
              >
                <div className="flex items-center justify-between mb-1.5">
                  <span
                    className={`text-[10px] font-mono font-semibold px-1.5 py-0.5 rounded border ${preset.badgeColor}`}
                  >
                    {preset.badge}
                  </span>
                  {isSelected && (
                    <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                  )}
                </div>
                <div className="font-semibold text-xs text-white mb-1 line-clamp-1">{preset.title}</div>
                <div className="text-[11px] text-slate-400 leading-snug line-clamp-2">
                  {preset.description}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Top Benchmark KPI Scorecard */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* KPI 1: Portfolio MOIC */}
        <div className="bg-slate-950 p-4 rounded-xl border border-slate-800 relative overflow-hidden">
          <div className="flex items-center justify-between text-xs text-slate-400 mb-1">
            <span className="font-medium flex items-center gap-1.5">
              <TrendingUp className="w-3.5 h-3.5 text-emerald-400" />
              Predevelopment MOIC
            </span>
            <span className="font-mono text-[11px] text-slate-500">
              Hurdle: {BENCHMARKS.moicHurdle.toFixed(2)}x
            </span>
          </div>

          <div className="flex items-baseline gap-2 mb-1.5">
            <span className="text-2xl font-bold font-mono tracking-tight text-white tabular-nums">
              {portfolioMetrics.simulatedMoic.toFixed(2)}x
            </span>
            <span
              className={`text-xs font-mono font-bold flex items-center gap-0.5 ${
                portfolioMetrics.moicDelta > 0
                  ? 'text-emerald-400'
                  : portfolioMetrics.moicDelta < 0
                  ? 'text-rose-400'
                  : 'text-slate-400'
              }`}
            >
              {portfolioMetrics.moicDelta > 0 ? (
                <ArrowUpRight className="w-3 h-3" />
              ) : portfolioMetrics.moicDelta < 0 ? (
                <ArrowDownRight className="w-3 h-3" />
              ) : null}
              {portfolioMetrics.moicDelta >= 0 ? '+' : ''}
              {portfolioMetrics.moicDelta.toFixed(2)}x vs Base
            </span>
          </div>

          {/* Hurdle progress bar */}
          <div className="space-y-1">
            <div className="w-full bg-slate-800 h-1.5 rounded-full overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-500 ${
                  portfolioMetrics.clearsMoicHurdle ? 'bg-emerald-500' : 'bg-amber-500'
                }`}
                style={{
                  width: `${Math.min(100, (portfolioMetrics.simulatedMoic / 4.5) * 100)}%`,
                }}
              />
            </div>
            <div className="flex items-center justify-between text-[10px] text-slate-400 font-mono">
              <span>Baseline: {portfolioMetrics.baseMoic.toFixed(2)}x</span>
              <span
                className={
                  portfolioMetrics.clearsMoicHurdle
                    ? 'text-emerald-400 font-semibold'
                    : 'text-amber-400 font-semibold'
                }
              >
                {portfolioMetrics.clearsMoicHurdle ? '✓ Clears Hurdle' : 'Below 3.50x Hurdle'}
              </span>
            </div>
          </div>
        </div>

        {/* KPI 2: Portfolio Sponsor ROI */}
        <div className="bg-slate-950 p-4 rounded-xl border border-slate-800 relative overflow-hidden">
          <div className="flex items-center justify-between text-xs text-slate-400 mb-1">
            <span className="font-medium flex items-center gap-1.5">
              <Percent className="w-3.5 h-3.5 text-cyan-400" />
              Sponsor Predev ROI
            </span>
            <span className="font-mono text-[11px] text-slate-500">
              Target: {BENCHMARKS.roiHurdle.toFixed(0)}%
            </span>
          </div>

          <div className="flex items-baseline gap-2 mb-1.5">
            <span className="text-2xl font-bold font-mono tracking-tight text-white tabular-nums">
              {portfolioMetrics.simulatedRoi.toFixed(1)}%
            </span>
            <span
              className={`text-xs font-mono font-bold flex items-center gap-0.5 ${
                portfolioMetrics.roiDelta > 0
                  ? 'text-emerald-400'
                  : portfolioMetrics.roiDelta < 0
                  ? 'text-rose-400'
                  : 'text-slate-400'
              }`}
            >
              {portfolioMetrics.roiDelta > 0 ? (
                <ArrowUpRight className="w-3 h-3" />
              ) : portfolioMetrics.roiDelta < 0 ? (
                <ArrowDownRight className="w-3 h-3" />
              ) : null}
              {portfolioMetrics.roiDelta >= 0 ? '+' : ''}
              {portfolioMetrics.roiDelta.toFixed(1)}% vs Base
            </span>
          </div>

          {/* Progress bar */}
          <div className="space-y-1">
            <div className="w-full bg-slate-800 h-1.5 rounded-full overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-500 ${
                  portfolioMetrics.clearsRoiHurdle ? 'bg-cyan-500' : 'bg-amber-500'
                }`}
                style={{
                  width: `${Math.min(100, (portfolioMetrics.simulatedRoi / 350) * 100)}%`,
                }}
              />
            </div>
            <div className="flex items-center justify-between text-[10px] text-slate-400 font-mono">
              <span>Baseline: {portfolioMetrics.baseRoi.toFixed(1)}%</span>
              <span
                className={
                  portfolioMetrics.clearsRoiHurdle
                    ? 'text-cyan-400 font-semibold'
                    : 'text-amber-400 font-semibold'
                }
              >
                {portfolioMetrics.clearsRoiHurdle ? '✓ Exceeds Target' : 'Sub-Target'}
              </span>
            </div>
          </div>
        </div>

        {/* KPI 3: Portfolio Capital-Weighted Risk Score */}
        <div className="bg-slate-950 p-4 rounded-xl border border-slate-800 relative overflow-hidden">
          <div className="flex items-center justify-between text-xs text-slate-400 mb-1">
            <span className="font-medium flex items-center gap-1.5">
              <Gauge className="w-3.5 h-3.5 text-amber-400" />
              Weighted Risk Index
            </span>
            <span className="font-mono text-[11px] text-slate-500">
              Ceiling: {BENCHMARKS.riskCeiling.toFixed(1)}
            </span>
          </div>

          <div className="flex items-baseline gap-2 mb-1.5">
            <span
              className={`text-2xl font-bold font-mono tracking-tight tabular-nums ${
                portfolioMetrics.simulatedWeightedRisk <= 40
                  ? 'text-emerald-400'
                  : portfolioMetrics.simulatedWeightedRisk <= 50
                  ? 'text-amber-400'
                  : 'text-rose-400'
              }`}
            >
              {portfolioMetrics.simulatedWeightedRisk.toFixed(1)}
              <span className="text-xs text-slate-500 font-normal"> / 100</span>
            </span>
            <span
              className={`text-xs font-mono font-bold flex items-center gap-0.5 ${
                portfolioMetrics.riskDelta < 0
                  ? 'text-emerald-400'
                  : portfolioMetrics.riskDelta > 0
                  ? 'text-rose-400'
                  : 'text-slate-400'
              }`}
            >
              {portfolioMetrics.riskDelta < 0 ? (
                <ArrowDownRight className="w-3 h-3" />
              ) : portfolioMetrics.riskDelta > 0 ? (
                <ArrowUpRight className="w-3 h-3" />
              ) : null}
              {portfolioMetrics.riskDelta >= 0 ? '+' : ''}
              {portfolioMetrics.riskDelta.toFixed(1)} pts
            </span>
          </div>

          {/* Risk gauge bar */}
          <div className="space-y-1">
            <div className="w-full bg-slate-800 h-1.5 rounded-full overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-500 ${
                  portfolioMetrics.simulatedWeightedRisk <= 40
                    ? 'bg-emerald-500'
                    : portfolioMetrics.simulatedWeightedRisk <= 50
                    ? 'bg-amber-500'
                    : 'bg-rose-500'
                }`}
                style={{
                  width: `${Math.min(100, portfolioMetrics.simulatedWeightedRisk)}%`,
                }}
              />
            </div>
            <div className="flex items-center justify-between text-[10px] text-slate-400 font-mono">
              <span>Baseline: {portfolioMetrics.baseWeightedRisk.toFixed(1)}</span>
              <span
                className={
                  portfolioMetrics.clearsRiskCeiling
                    ? 'text-emerald-400 font-semibold'
                    : 'text-rose-400 font-semibold'
                }
              >
                {portfolioMetrics.clearsRiskCeiling ? '✓ Controlled Risk' : '⚠ Elevated Risk'}
              </span>
            </div>
          </div>
        </div>

        {/* KPI 4: Total Predev Exposure Deployed */}
        <div className="bg-slate-950 p-4 rounded-xl border border-slate-800 relative overflow-hidden">
          <div className="flex items-center justify-between text-xs text-slate-400 mb-1">
            <span className="font-medium flex items-center gap-1.5">
              <DollarSign className="w-3.5 h-3.5 text-indigo-400" />
              Predevelopment Deployed
            </span>
            <span className="font-mono text-[11px] text-slate-500">
              Cap: {formatCompactCurrency(BENCHMARKS.sponsorCapitalCeiling)}
            </span>
          </div>

          <div className="flex items-baseline gap-2 mb-1.5">
            <span className="text-2xl font-bold font-mono tracking-tight text-white tabular-nums">
              {formatCompactCurrency(portfolioMetrics.totalSimulatedPredev)}
            </span>
            <span
              className={`text-xs font-mono font-bold ${
                portfolioMetrics.totalPredevDelta > 0
                  ? 'text-amber-400'
                  : portfolioMetrics.totalPredevDelta < 0
                  ? 'text-emerald-400'
                  : 'text-slate-400'
              }`}
            >
              {portfolioMetrics.totalPredevDelta >= 0 ? '+' : ''}
              {formatCompactCurrency(portfolioMetrics.totalPredevDelta)} vs Base
            </span>
          </div>

          {/* Liquidity headroom */}
          <div className="space-y-1">
            <div className="w-full bg-slate-800 h-1.5 rounded-full overflow-hidden">
              <div
                className="h-full rounded-full bg-indigo-500 transition-all duration-500"
                style={{
                  width: `${Math.min(
                    100,
                    (portfolioMetrics.totalSimulatedPredev / BENCHMARKS.sponsorCapitalCeiling) * 100
                  )}%`,
                }}
              />
            </div>
            <div className="flex items-center justify-between text-[10px] text-slate-400 font-mono">
              <span>Fee: {formatCompactCurrency(portfolioMetrics.totalSimulatedNetFee)}</span>
              <span className="text-indigo-300 font-semibold">
                {formatCompactCurrency(portfolioMetrics.remainingFacilityBuffer)} Headroom
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Institutional Hurdle Clearance Matrix & Synthesis Banner */}
      <div className="bg-slate-950 p-4 rounded-xl border border-slate-800/90 space-y-3">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-2 border-b border-slate-800/80 pb-2.5">
          <div className="flex items-center gap-2">
            <Scale className="w-4 h-4 text-emerald-400" />
            <span className="text-xs font-semibold text-white uppercase tracking-wider">
              Investment Committee Governance Benchmark Scorecard
            </span>
            <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-slate-800 text-slate-300 border border-slate-700">
              {portfolioMetrics.hurdlesClearedCount} of 5 Hurdles Cleared
            </span>
          </div>
          <div className="text-xs text-slate-400 font-mono">
            Capital Velocity:{' '}
            <span className="text-emerald-400 font-bold">
              ${portfolioMetrics.simulatedCapitalEfficiency.toFixed(2)} Fee
            </span>{' '}
            / $1.00 Deployed
          </div>
        </div>

        {/* 5-part checklist */}
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-5 gap-2.5 text-xs">
          {/* Benchmark 1 */}
          <div
            className={`p-2.5 rounded-lg border flex items-center justify-between ${
              portfolioMetrics.clearsMoicHurdle
                ? 'bg-emerald-950/30 border-emerald-800/60 text-emerald-300'
                : 'bg-rose-950/30 border-rose-800/60 text-rose-300'
            }`}
          >
            <div>
              <div className="text-[10px] text-slate-400 font-mono">MOIC Hurdle (≥ 3.50x)</div>
              <div className="font-bold font-mono text-white">
                {portfolioMetrics.simulatedMoic.toFixed(2)}x
              </div>
            </div>
            {portfolioMetrics.clearsMoicHurdle ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            ) : (
              <XCircle className="w-4 h-4 text-rose-400 shrink-0" />
            )}
          </div>

          {/* Benchmark 2 */}
          <div
            className={`p-2.5 rounded-lg border flex items-center justify-between ${
              portfolioMetrics.clearsRoiHurdle
                ? 'bg-emerald-950/30 border-emerald-800/60 text-emerald-300'
                : 'bg-rose-950/30 border-rose-800/60 text-rose-300'
            }`}
          >
            <div>
              <div className="text-[10px] text-slate-400 font-mono">Sponsor ROI (≥ 250%)</div>
              <div className="font-bold font-mono text-white">
                {portfolioMetrics.simulatedRoi.toFixed(1)}%
              </div>
            </div>
            {portfolioMetrics.clearsRoiHurdle ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            ) : (
              <XCircle className="w-4 h-4 text-rose-400 shrink-0" />
            )}
          </div>

          {/* Benchmark 3 */}
          <div
            className={`p-2.5 rounded-lg border flex items-center justify-between ${
              portfolioMetrics.clearsRiskCeiling
                ? 'bg-emerald-950/30 border-emerald-800/60 text-emerald-300'
                : 'bg-amber-950/30 border-amber-800/60 text-amber-300'
            }`}
          >
            <div>
              <div className="text-[10px] text-slate-400 font-mono">Risk Index (≤ 45.0)</div>
              <div className="font-bold font-mono text-white">
                {portfolioMetrics.simulatedWeightedRisk.toFixed(1)} pts
              </div>
            </div>
            {portfolioMetrics.clearsRiskCeiling ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
            )}
          </div>

          {/* Benchmark 4 */}
          <div
            className={`p-2.5 rounded-lg border flex items-center justify-between ${
              portfolioMetrics.clearsCapitalEfficiency
                ? 'bg-emerald-950/30 border-emerald-800/60 text-emerald-300'
                : 'bg-rose-950/30 border-rose-800/60 text-rose-300'
            }`}
          >
            <div>
              <div className="text-[10px] text-slate-400 font-mono">Efficiency (≥ $3.25/$1)</div>
              <div className="font-bold font-mono text-white">
                ${portfolioMetrics.simulatedCapitalEfficiency.toFixed(2)}
              </div>
            </div>
            {portfolioMetrics.clearsCapitalEfficiency ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            ) : (
              <XCircle className="w-4 h-4 text-rose-400 shrink-0" />
            )}
          </div>

          {/* Benchmark 5 */}
          <div
            className={`p-2.5 rounded-lg border flex items-center justify-between ${
              portfolioMetrics.clearsGovernance
                ? 'bg-emerald-950/30 border-emerald-800/60 text-emerald-300'
                : 'bg-rose-950/30 border-rose-800/60 text-rose-300'
            }`}
          >
            <div>
              <div className="text-[10px] text-slate-400 font-mono">Governance Limits</div>
              <div className="font-bold font-mono text-white">
                {portfolioMetrics.breachingDeals.length === 0
                  ? 'All Compliant'
                  : `${portfolioMetrics.breachingDeals.length} Breaches`}
              </div>
            </div>
            {portfolioMetrics.clearsGovernance ? (
              <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
            ) : (
              <ShieldAlert className="w-4 h-4 text-rose-400 shrink-0" />
            )}
          </div>
        </div>

        {/* Narrative IC Recommendation Callout */}
        <div className="bg-slate-900/90 rounded-lg p-3 border border-slate-800 text-xs text-slate-300 flex items-start gap-3">
          <div className="p-1 rounded bg-indigo-500/10 text-indigo-400 shrink-0 mt-0.5">
            <Zap className="w-3.5 h-3.5" />
          </div>
          <div className="space-y-1">
            <div className="font-semibold text-white flex items-center gap-2">
              <span>Executive Synthesis & Allocation Trade-Off Analysis</span>
              {portfolioMetrics.breachingDeals.length > 0 && (
                <span className="text-[10px] px-1.5 py-0.2 bg-rose-500/20 text-rose-300 rounded border border-rose-500/30">
                  Requires IC Re-authorization
                </span>
              )}
            </div>
            <p className="text-slate-400 leading-relaxed text-[11px]">
              {portfolioMetrics.totalPredevDelta !== 0 ? (
                <>
                  Simulated shift adjusts total deployed capital by{' '}
                  <strong className="text-white">
                    {portfolioMetrics.totalPredevDelta >= 0 ? '+' : ''}
                    {formatCurrency(portfolioMetrics.totalPredevDelta)}
                  </strong>
                  . Portfolio MOIC shifts from{' '}
                  <span className="font-mono text-slate-300">
                    {portfolioMetrics.baseMoic.toFixed(2)}x
                  </span>{' '}
                  to{' '}
                  <span className="font-mono text-emerald-400 font-bold">
                    {portfolioMetrics.simulatedMoic.toFixed(2)}x
                  </span>{' '}
                  ({portfolioMetrics.moicDelta >= 0 ? '+' : ''}
                  {portfolioMetrics.moicDelta.toFixed(2)}x), while capital-weighted portfolio risk
                  changes by{' '}
                  <strong
                    className={
                      portfolioMetrics.riskDelta <= 0 ? 'text-emerald-400' : 'text-rose-400'
                    }
                  >
                    {portfolioMetrics.riskDelta >= 0 ? '+' : ''}
                    {portfolioMetrics.riskDelta.toFixed(1)} pts
                  </strong>
                  .
                  {portfolioMetrics.breachingDeals.length > 0 && (
                    <span className="text-rose-300 ml-1">
                      Warning: {portfolioMetrics.breachingDeals.map((b) => b.deal.name).join(', ')}{' '}
                      exceeds authorized corporate capital caps by{' '}
                      {formatCurrency(portfolioMetrics.totalExcessCommitted)}.
                    </span>
                  )}
                </>
              ) : (
                'Currently mirroring the baseline underwritten capital distribution. Adjust deal sliders below or select a strategy preset above to stress-test returns and risk reduction.'
              )}
            </p>
          </div>
        </div>
      </div>

      {/* Visual Comparison: Baseline vs Simulated Capital Allocation Chart */}
      <div className="bg-slate-950 p-4 rounded-xl border border-slate-800 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <BarChart3 className="w-4 h-4 text-emerald-400" />
            <h3 className="text-xs font-semibold text-white uppercase tracking-wider">
              Project Capital Allocation Waterfall & Return Contribution
            </h3>
          </div>
          <div className="flex items-center gap-4 text-[11px] text-slate-400">
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded bg-slate-700 inline-block" />
              Baseline Commitment
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded bg-emerald-500 inline-block" />
              Simulated Reallocation
            </span>
          </div>
        </div>

        {/* Visual Comparison Bars */}
        <div className="space-y-3">
          {dealSimulations.map((item) => {
            const maxRef = Math.max(
              ...dealSimulations.map((d) => Math.max(d.basePredev, d.simulatedPredev, d.authorizedLimit))
            );
            const basePct = (item.basePredev / maxRef) * 100;
            const simPct = (item.simulatedPredev / maxRef) * 100;
            const limitPct = (item.authorizedLimit / maxRef) * 100;

            return (
              <div
                key={item.deal.id}
                className="bg-slate-900/60 hover:bg-slate-900 p-2.5 rounded-lg border border-slate-800/80 transition"
              >
                <div className="flex items-center justify-between text-xs mb-1.5">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="font-mono text-[11px] text-emerald-400 font-bold">
                      {item.deal.code}
                    </span>
                    <span
                      onClick={() => onSelectDeal(item.deal)}
                      className="text-white font-medium truncate cursor-pointer hover:text-emerald-300 transition"
                    >
                      {item.deal.name}
                    </span>
                    <span className="text-[10px] text-slate-400 hidden sm:inline">
                      ({item.deal.city}, {item.deal.state})
                    </span>
                    {item.isLocked && (
                      <span className="text-[10px] px-1.5 py-0.2 bg-amber-500/10 text-amber-300 rounded border border-amber-500/20 flex items-center gap-1">
                        <Lock className="w-2.5 h-2.5" />
                        Locked
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-3 font-mono text-xs tabular-nums shrink-0">
                    <span className="text-slate-400 hidden sm:inline">
                      Base: {formatCompactCurrency(item.basePredev)}
                    </span>
                    <span className="text-white font-bold">
                      Sim: {formatCompactCurrency(item.simulatedPredev)}
                    </span>
                    <span
                      className={`text-[11px] font-bold px-1.5 py-0.5 rounded ${
                        item.predevDelta > 0
                          ? 'bg-amber-500/10 text-amber-400'
                          : item.predevDelta < 0
                          ? 'bg-emerald-500/10 text-emerald-400'
                          : 'bg-slate-800 text-slate-400'
                      }`}
                    >
                      {item.predevDelta >= 0 ? '+' : ''}
                      {formatCompactCurrency(item.predevDelta)} ({item.allocationPct}%)
                    </span>
                  </div>
                </div>

                {/* Comparative bar with limit marker */}
                <div className="relative w-full h-3 bg-slate-950 rounded-full overflow-hidden mb-1.5 border border-slate-800/80">
                  {/* Baseline bar (dimmed) */}
                  <div
                    className="absolute top-0 bottom-0 left-0 bg-slate-700/60 rounded-full"
                    style={{ width: `${basePct}%` }}
                  />
                  {/* Simulated bar */}
                  <div
                    className={`absolute top-0 bottom-0 left-0 rounded-full transition-all duration-300 ${
                      item.exceedsAuthorizedLimit
                        ? 'bg-rose-500'
                        : item.predevDelta > 0
                        ? 'bg-amber-500'
                        : item.predevDelta < 0
                        ? 'bg-cyan-500'
                        : 'bg-emerald-500'
                    }`}
                    style={{ width: `${simPct}%` }}
                  />
                  {/* Authorized limit vertical indicator */}
                  <div
                    className="absolute top-0 bottom-0 w-0.5 bg-rose-400/80 z-10"
                    style={{ left: `${limitPct}%` }}
                    title={`IC Limit: ${formatCurrency(item.authorizedLimit)}`}
                  />
                </div>

                {/* Deal impact summary row */}
                <div className="flex items-center justify-between text-[11px] text-slate-400 font-mono">
                  <div className="flex items-center gap-3">
                    <span>
                      Fee Realization:{' '}
                      <strong className="text-slate-200">
                        {formatCompactCurrency(item.simulatedNetFee)}
                      </strong>
                    </span>
                    <span>
                      Deal MOIC:{' '}
                      <strong
                        className={
                          item.simulatedMoic >= BENCHMARKS.moicHurdle
                            ? 'text-emerald-400'
                            : 'text-amber-400'
                        }
                      >
                        {item.simulatedMoic.toFixed(2)}x
                      </strong>
                    </span>
                    <span className="hidden md:inline">
                      Risk:{' '}
                      <strong
                        className={
                          item.simulatedDealRisk <= 40
                            ? 'text-emerald-400'
                            : item.simulatedDealRisk <= 60
                            ? 'text-amber-400'
                            : 'text-rose-400'
                        }
                      >
                        {item.simulatedDealRisk.toFixed(0)} pts
                      </strong>
                    </span>
                  </div>

                  {item.exceedsAuthorizedLimit ? (
                    <span className="text-rose-400 font-bold flex items-center gap-1 text-[10px]">
                      <AlertTriangle className="w-3 h-3" />
                      Exceeds IC Limit by {formatCompactCurrency(item.limitBreachAmount)}
                    </span>
                  ) : (
                    <span className="text-slate-500 text-[10px]">
                      Limit: {formatCompactCurrency(item.authorizedLimit)}
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Interactive Deal Reallocation Sliders Table */}
      <div className="space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Layers className="w-4 h-4 text-emerald-400" />
            <h3 className="text-xs font-semibold text-white uppercase tracking-wider">
              Deal-by-Deal Funding Adjustment Sliders & Risk Calibration
            </h3>
          </div>

          {/* Sort controls */}
          <div className="flex items-center gap-2 text-xs">
            <span className="text-slate-400">Sort by:</span>
            <div className="flex items-center rounded-lg bg-slate-950 p-0.5 border border-slate-800">
              {(
                [
                  { id: 'exposure', label: 'Exposure' },
                  { id: 'delta', label: 'Reallocation Delta' },
                  { id: 'risk', label: 'Risk Score' },
                  { id: 'moic', label: 'MOIC' },
                ] as const
              ).map((s) => (
                <button
                  key={s.id}
                  onClick={() => setDealSortBy(s.id)}
                  className={`px-2.5 py-1 rounded text-[11px] font-medium transition ${
                    dealSortBy === s.id
                      ? 'bg-slate-800 text-white font-semibold'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {s.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* List of deals with full interactive controls */}
        <div className="grid grid-cols-1 gap-3">
          {sortedSimulations.map((sim) => {
            const { deal, allocationPct, isLocked } = sim;

            return (
              <div
                key={deal.id}
                className={`p-4 rounded-xl border transition-all ${
                  sim.exceedsAuthorizedLimit
                    ? 'bg-slate-950/90 border-rose-500/50 ring-1 ring-rose-500/20'
                    : allocationPct !== 100
                    ? 'bg-slate-950/80 border-slate-700/80'
                    : 'bg-slate-950/50 border-slate-800'
                }`}
              >
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  {/* Deal Identity & Badges */}
                  <div className="space-y-1 lg:max-w-md">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-mono text-xs font-bold text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded border border-emerald-500/20">
                        {deal.code}
                      </span>
                      <h4
                        onClick={() => onSelectDeal(deal)}
                        className="text-sm font-bold text-white hover:text-emerald-300 cursor-pointer transition flex items-center gap-1.5"
                      >
                        <span>{deal.name}</span>
                        <ExternalLink className="w-3 h-3 text-slate-500 inline" />
                      </h4>
                      <span className="text-xs text-slate-400">
                        {deal.city}, {deal.state}
                      </span>
                    </div>

                    <div className="flex items-center gap-2 text-[11px] text-slate-400 flex-wrap">
                      <span className="capitalize px-1.5 py-0.5 rounded bg-slate-800/80 border border-slate-700 text-slate-300">
                        Stage: {deal.stage.replace(/_/g, ' ')}
                      </span>
                      <span>·</span>
                      <span>TDC: {formatCompactCurrency(sim.baseTdc)}</span>
                      <span>·</span>
                      <span>
                        Net Fee: {formatCompactCurrency(sim.simulatedNetFee)} (
                        {deal.kgdgEconomics.kgdgSharePercent}% share)
                      </span>
                    </div>
                  </div>

                  {/* Financial Stats at a Glance */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-slate-900/80 p-2.5 rounded-lg border border-slate-800/80 text-xs font-mono">
                    <div>
                      <div className="text-[10px] text-slate-400">Underwritten</div>
                      <div className="font-bold text-slate-300">
                        {formatCompactCurrency(sim.basePredev)}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] text-slate-400">Simulated</div>
                      <div
                        className={`font-bold ${
                          sim.predevDelta > 0
                            ? 'text-amber-400'
                            : sim.predevDelta < 0
                            ? 'text-cyan-400'
                            : 'text-white'
                        }`}
                      >
                        {formatCompactCurrency(sim.simulatedPredev)}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] text-slate-400">Deal MOIC</div>
                      <div
                        className={`font-bold ${
                          sim.simulatedMoic >= BENCHMARKS.moicHurdle
                            ? 'text-emerald-400'
                            : 'text-amber-400'
                        }`}
                      >
                        {sim.simulatedMoic.toFixed(2)}x
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] text-slate-400">Risk Score</div>
                      <div
                        className={`font-bold ${
                          sim.simulatedDealRisk <= 40
                            ? 'text-emerald-400'
                            : sim.simulatedDealRisk <= 60
                            ? 'text-amber-400'
                            : 'text-rose-400'
                        }`}
                      >
                        {sim.simulatedDealRisk.toFixed(0)} / 100
                      </div>
                    </div>
                  </div>
                </div>

                {/* Slider Controls & Fine-Tuning */}
                <div className="mt-4 pt-3 border-t border-slate-800/80 flex flex-col md:flex-row md:items-center justify-between gap-4">
                  {/* Interactive Slider Bar */}
                  <div className="flex-1 space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-slate-400 flex items-center gap-1.5">
                        <Sliders className="w-3.5 h-3.5 text-slate-500" />
                        Funding Level:
                        <strong className="text-white font-mono text-sm ml-1">
                          {allocationPct}%
                        </strong>
                        <span className="text-slate-500 font-mono text-[11px]">
                          ({sim.predevDelta >= 0 ? '+' : ''}
                          {formatCurrency(sim.predevDelta)})
                        </span>
                      </span>

                      <div className="flex items-center gap-1 text-[11px] font-mono">
                        <span className="text-slate-500">IC Cap:</span>
                        <span
                          className={
                            sim.exceedsAuthorizedLimit
                              ? 'text-rose-400 font-bold'
                              : 'text-slate-300'
                          }
                        >
                          {formatCompactCurrency(sim.authorizedLimit)}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-3">
                      <span className="text-[10px] text-slate-500 font-mono">30%</span>
                      <input
                        type="range"
                        min="30"
                        max="170"
                        step="5"
                        value={allocationPct}
                        onChange={(e) => handleUpdateDealFunding(deal.id, Number(e.target.value))}
                        disabled={isLocked}
                        className={`flex-1 h-2 rounded-lg appearance-none cursor-pointer bg-slate-800 accent-emerald-500 ${
                          isLocked ? 'opacity-40 cursor-not-allowed' : ''
                        }`}
                      />
                      <span className="text-[10px] text-slate-500 font-mono">170%</span>
                    </div>
                  </div>

                  {/* Micro Stepper & Lock Buttons */}
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      onClick={() => handleUpdateDealFunding(deal.id, allocationPct - 10)}
                      disabled={isLocked || allocationPct <= 30}
                      className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 disabled:opacity-30 disabled:cursor-not-allowed text-slate-200 text-xs font-mono font-bold border border-slate-700"
                      title="Decrease by 10%"
                    >
                      -10%
                    </button>
                    <button
                      onClick={() => handleUpdateDealFunding(deal.id, 100)}
                      disabled={isLocked || allocationPct === 100}
                      className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 disabled:opacity-30 disabled:cursor-not-allowed text-slate-300 text-xs font-mono border border-slate-700"
                      title="Reset to 100%"
                    >
                      100%
                    </button>
                    <button
                      onClick={() => handleUpdateDealFunding(deal.id, allocationPct + 10)}
                      disabled={isLocked || allocationPct >= 170}
                      className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 disabled:opacity-30 disabled:cursor-not-allowed text-slate-200 text-xs font-mono font-bold border border-slate-700"
                      title="Increase by 10%"
                    >
                      +10%
                    </button>

                    <button
                      onClick={() => handleToggleLock(deal.id)}
                      className={`p-1.5 rounded border transition ml-1 ${
                        isLocked
                          ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                          : 'bg-slate-800 text-slate-400 border-slate-700 hover:text-slate-200'
                      }`}
                      title={isLocked ? 'Unlock deal' : 'Lock deal against preset changes'}
                    >
                      {isLocked ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                </div>

                {/* Governance Alert Footer if breaching limit */}
                {sim.exceedsAuthorizedLimit && (
                  <div className="mt-3 pt-2.5 border-t border-rose-500/30 flex items-center justify-between text-xs text-rose-300">
                    <span className="flex items-center gap-1.5 font-semibold">
                      <AlertTriangle className="w-3.5 h-3.5 text-rose-400" />
                      Governance Warning: Projected commitment of{' '}
                      {formatCurrency(sim.simulatedPredev)} exceeds authorized capital ceiling (
                      {formatCurrency(sim.authorizedLimit)}) by{' '}
                      {formatCurrency(sim.limitBreachAmount)}.
                    </span>
                    <button
                      onClick={() => onSelectDeal(deal)}
                      className="text-[11px] underline hover:text-white flex items-center gap-1 font-mono"
                    >
                      Inspect Governance Log
                      <ChevronRight className="w-3 h-3" />
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
