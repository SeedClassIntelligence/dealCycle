import React, { useState, useMemo } from 'react';
import { Deal } from '../types';
import { 
  calculateTotalUses, 
  calculateTotalSources,
  calculateSizedDebt,
  formatCurrency, 
  formatCompactCurrency 
} from '../utils/underwritingCalculators';
import { InfoTooltip } from './InfoTooltip';
import { 
  Activity, 
  TrendingUp, 
  TrendingDown, 
  Percent, 
  Building2, 
  AlertTriangle, 
  ShieldCheck, 
  Sliders, 
  RefreshCw, 
  ArrowUpRight, 
  ArrowDownRight, 
  ExternalLink,
  Layers,
  BarChart3,
  Scale,
  Compass,
  CheckCircle2,
  XCircle
} from 'lucide-react';

interface MarketCorrelationMatrixProps {
  deals: Deal[];
  onSelectDeal: (deal: Deal) => void;
}

// Market Cycle Phase Definitions
export type MarketCyclePhase = 'expansion' | 'mid_cycle' | 'late_cycle' | 'contraction';

interface MarketCycleConfig {
  id: MarketCyclePhase;
  name: string;
  shortLabel: string;
  description: string;
  rentNoiDeltaPct: number;       // Change in NOI from rent growth / occupancy
  lihtcPricingDelta: number;     // $/credit adjustment (+0.04 to -0.06)
  hardCostInflationPct: number;  // Additional cost inflation
  capRateShiftBps: number;       // Cap rate change
  tagline: string;
}

const MARKET_CYCLES: MarketCycleConfig[] = [
  {
    id: 'expansion',
    name: 'Early Expansion (Bull Market)',
    shortLabel: 'Expansion',
    description: 'Rapid employment and household formation, robust LIHTC syndication demand, cap rates compress 25bps.',
    rentNoiDeltaPct: 4.5,
    lihtcPricingDelta: 0.04,
    hardCostInflationPct: 1.5,
    capRateShiftBps: -25,
    tagline: 'High demand · High tax credit pricing · Tight cap rates'
  },
  {
    id: 'mid_cycle',
    name: 'Mid-Cycle Equilibrium (Base Case)',
    shortLabel: 'Base Equilibrium',
    description: 'Underwritten trendline conditions with stable inflation, baseline SOFR, and standard 1.20x DSCR sizing.',
    rentNoiDeltaPct: 0.0,
    lihtcPricingDelta: 0.0,
    hardCostInflationPct: 0.0,
    capRateShiftBps: 0,
    tagline: 'Base underwriting · Neutral spreads · Balanced syndication'
  },
  {
    id: 'late_cycle',
    name: 'Late-Cycle Tightening',
    shortLabel: 'Late-Cycle',
    description: 'Subcontractor capacity constraints, moderating rent ceilings, lender debt yield tightening.',
    rentNoiDeltaPct: -1.5,
    lihtcPricingDelta: -0.02,
    hardCostInflationPct: 4.5,
    capRateShiftBps: 25,
    tagline: 'Cost friction · Softening yields · Lender conservatism'
  },
  {
    id: 'contraction',
    name: 'Down-Cycle Contraction (Recession)',
    shortLabel: 'Contraction',
    description: 'Tenant affordability stress, wider tax credit equity yields, municipal subsidy allocation delays.',
    rentNoiDeltaPct: -4.5,
    lihtcPricingDelta: -0.06,
    hardCostInflationPct: 8.0,
    capRateShiftBps: 75,
    tagline: 'Severe liquidity freeze · Widened yield requirements · Subsidies delayed'
  }
];

// Preset Scenarios
interface PresetScenario {
  id: string;
  name: string;
  rateShiftBps: number;
  cycle: MarketCyclePhase;
  description: string;
  badgeLabel: string;
}

const PRESET_SCENARIOS: PresetScenario[] = [
  {
    id: 'base',
    name: 'Base Underwritten',
    rateShiftBps: 0,
    cycle: 'mid_cycle',
    description: 'Baseline financial model as underwritten in active Investment Committee memos.',
    badgeLabel: 'Status Quo'
  },
  {
    id: 'rate_cut',
    name: 'Accommodative Soft Landing',
    rateShiftBps: -75,
    cycle: 'expansion',
    description: 'SOFR benchmarks ease by 75bps, tax credit syndication equity pricing strengthens +$0.04.',
    badgeLabel: 'Tailwind'
  },
  {
    id: 'moderate_hike',
    name: 'Persistent Higher-For-Longer',
    rateShiftBps: 100,
    cycle: 'late_cycle',
    description: 'Permanent debt interest rates rise 100bps with 4.5% contractor cost inflation.',
    badgeLabel: 'Moderate Stress'
  },
  {
    id: 'stagflation',
    name: 'Stagflation Shock',
    rateShiftBps: 175,
    cycle: 'contraction',
    description: '175bps benchmark spike coinciding with +8% hard construction inflation and stalled rent growth.',
    badgeLabel: 'Severe Shock'
  },
  {
    id: 'liquidity_freeze',
    name: 'Capital Markets Disruption',
    rateShiftBps: 275,
    cycle: 'contraction',
    description: 'Aggressive 275bps rate squeeze with -$0.06/credit discount on syndicated tax credit equity.',
    badgeLabel: 'Critical Distress'
  }
];

// Regional Beta Multipliers
const REGIONAL_PROFILES: { [state: string]: { name: string; rateBeta: number; cycleBeta: number; keyRisk: string } } = {
  GA: {
    name: 'Georgia (Atlanta Metro)',
    rateBeta: 0.95,
    cycleBeta: 0.90,
    keyRisk: 'City HOME funds & Invest Atlanta gap timing; high competitive bond volume cap.'
  },
  VA: {
    name: 'Virginia (Richmond Metro)',
    rateBeta: 1.25,
    cycleBeta: 1.15,
    keyRisk: 'Podium construction scale & high permanent debt leverage; sensitive to interest rate surges.'
  },
  NC: {
    name: 'North Carolina (Charlotte / Triangle)',
    rateBeta: 0.90,
    cycleBeta: 1.10,
    keyRisk: 'State QAP tax credit equity pricing sensitivity; tight municipal rent-to-income caps.'
  }
};

// Base Success Probability by Deal Stage
function getBaseStageSuccessRate(stage: string): number {
  switch (stage) {
    case 'closing':
      return 96;
    case 'financing':
      return 88;
    case 'investment_committee':
      return 82;
    case 'full_underwriting':
      return 76;
    case 'site_control':
      return 72;
    case 'due_diligence':
      return 68;
    case 'preliminary_underwriting':
      return 64;
    case 'site_qualification':
    case 'initial_screen':
      return 56;
    default:
      return 50;
  }
}

// Matrix Rate Columns
const MATRIX_RATE_STEPS = [-100, 0, 100, 200, 300];

export const MarketCorrelationMatrix: React.FC<MarketCorrelationMatrixProps> = ({
  deals,
  onSelectDeal,
}) => {
  // Active Filter / Scenario State
  const [selectedRateShiftBps, setSelectedRateShiftBps] = useState<number>(0);
  const [selectedCycle, setSelectedCycle] = useState<MarketCyclePhase>('mid_cycle');
  const [selectedRegionFilter, setSelectedRegionFilter] = useState<string>('ALL');
  const [activePreset, setActivePreset] = useState<string>('base');
  const [detailSortBy, setDetailSortBy] = useState<'sensitivity' | 'gap' | 'successRate' | 'name'>('sensitivity');

  // Filter active deals
  const activeDeals = useMemo(() => {
    return deals.filter((d) => !['declined', 'no_go', 'completed'].includes(d.stage));
  }, [deals]);

  // Filtered by Region if applicable
  const displayDeals = useMemo(() => {
    if (selectedRegionFilter === 'ALL') return activeDeals;
    return activeDeals.filter((d) => d.state === selectedRegionFilter);
  }, [activeDeals, selectedRegionFilter]);

  // Active Market Cycle config
  const currentCycleConfig = useMemo(() => {
    return MARKET_CYCLES.find((c) => c.id === selectedCycle) || MARKET_CYCLES[1];
  }, [selectedCycle]);

  // Compute Stressed Metrics for a given deal under specific rate shift & cycle
  const calculateDealStress = (deal: Deal, rateShift: number, cycle: MarketCycleConfig) => {
    const su = deal.sourcesAndUses;
    const econ = deal.kgdgEconomics;
    const regProfile = REGIONAL_PROFILES[deal.state] || {
      name: deal.state,
      rateBeta: 1.0,
      cycleBeta: 1.0,
      keyRisk: 'Standard regional macroeconomic exposure.'
    };

    const baseTdc = calculateTotalUses(su);
    const baseSources = calculateTotalSources(su);
    const baseDebt = su.permanentDebt;
    const baseEquity = su.lihtcEquity;
    const baseNoi = su.noiProjected;
    const baseRate = su.interestRatePerm || 6.25;
    const amort = su.amortizationYears || 35;
    const targetDscr = su.dscrTarget || 1.20;
    const baseSuccessRate = getBaseStageSuccessRate(deal.stage);

    // Apply Regional Betas to rate shift & cycle shock
    const effectiveRateShift = (rateShift / 100) * regProfile.rateBeta;
    const stressedRate = Math.max(3.5, baseRate + effectiveRateShift);

    const effectiveNoiDeltaPct = cycle.rentNoiDeltaPct * regProfile.cycleBeta;
    const stressedNoi = Math.max(50000, baseNoi * (1 + effectiveNoiDeltaPct / 100));

    // Stressed Debt Sizing at Target DSCR
    const stressedDebt = calculateSizedDebt(stressedNoi, targetDscr, stressedRate, amort);
    const debtDelta = stressedDebt - baseDebt;

    // Stressed LIHTC Equity
    const effectivePricingDelta = cycle.lihtcPricingDelta * regProfile.cycleBeta;
    const basePricing = su.lihtcPricing || 0.90;
    const stressedPricing = Math.max(0.70, basePricing + effectivePricingDelta);
    const stressedEquity = Math.round(baseEquity * (stressedPricing / basePricing));
    const equityDelta = stressedEquity - baseEquity;

    // Stressed Cost Escalation
    const effectiveCostInflation = cycle.hardCostInflationPct * regProfile.cycleBeta;
    const hardCostDelta = Math.round(su.hardConstruction * (effectiveCostInflation / 100));
    const stressedTdc = baseTdc + hardCostDelta;

    // Net Stressed Sources and Gap
    const stressedSources = baseSources + debtDelta + equityDelta;
    const stressedGap = stressedSources - stressedTdc; // negative = deficit
    const baseGap = baseSources - baseTdc;

    // Actual DSCR if keeping base debt size under stressed rate & NOI
    const monthlyRate = stressedRate / 100 / 12;
    const numPayments = amort * 12;
    const stressedMortgagePayment = baseDebt > 0
      ? (baseDebt * (monthlyRate * Math.pow(1 + monthlyRate, numPayments))) /
        (Math.pow(1 + monthlyRate, numPayments) - 1)
      : 0;
    const annualDebtService = stressedMortgagePayment * 12;
    const actualDscrUnderStress = annualDebtService > 0 ? stressedNoi / annualDebtService : targetDscr;

    // Fee Absorption Capacity: Can deferred developer fee cover the deficit?
    const maxFeeAbsorption = econ.totalDeveloperFee * 0.80;
    const canAbsorbWithFee = stressedGap < 0 && Math.abs(stressedGap) <= maxFeeAbsorption;
    const feeAbsorptionRatio = stressedGap < 0 && econ.totalDeveloperFee > 0
      ? Math.min(1.0, Math.abs(stressedGap) / econ.totalDeveloperFee)
      : 0;

    // Compute Stressed Success Rate
    let successDelta = 0;

    // 1. Rate sensitivity penalty
    successDelta -= (rateShift / 100) * 8.5 * regProfile.rateBeta;

    // 2. Cycle penalty/bonus
    if (cycle.id === 'expansion') successDelta += 7.0;
    else if (cycle.id === 'late_cycle') successDelta -= 9.0;
    else if (cycle.id === 'contraction') successDelta -= 22.0;

    // 3. Gap severity
    if (stressedGap < 0) {
      const gapPctOfTdc = Math.abs(stressedGap) / baseTdc;
      if (canAbsorbWithFee) {
        successDelta -= gapPctOfTdc * 40; // softened penalty because dev fee covers it
      } else {
        successDelta -= gapPctOfTdc * 110; // critical capital gap
      }
    } else {
      successDelta += 4.0; // surplus headroom
    }

    // 4. DSCR covenant violation penalty
    if (actualDscrUnderStress < 1.05) {
      successDelta -= 18.0;
    } else if (actualDscrUnderStress < 1.15) {
      successDelta -= 8.0;
    }

    const stressedSuccessRate = Math.max(12, Math.min(98, Math.round(baseSuccessRate + successDelta)));
    const successDeltaPct = stressedSuccessRate - baseSuccessRate;

    // Sensitivity classification
    let sensitivityTier: 'High' | 'Moderate' | 'Resilient';
    if (Math.abs(successDeltaPct) >= 25 || actualDscrUnderStress < 1.08) {
      sensitivityTier = 'High';
    } else if (Math.abs(successDeltaPct) >= 12 || actualDscrUnderStress < 1.16) {
      sensitivityTier = 'Moderate';
    } else {
      sensitivityTier = 'Resilient';
    }

    // Key Vulnerability & Mitigation
    let vulnerability = 'Balanced risk profile with stable debt sizing.';
    let mitigation = 'Maintain standard underwriting reserves.';

    if (debtDelta < -600000) {
      vulnerability = `Perm debt contracts by ${formatCompactCurrency(Math.abs(debtDelta))} due to rate surge.`;
      mitigation = 'Execute interest rate collar hedge or swap; negotiate subordinate debt.';
    } else if (equityDelta < -400000) {
      vulnerability = `LIHTC syndication proceeds drop ${formatCompactCurrency(Math.abs(equityDelta))} on credit price softening.`;
      mitigation = 'Secure state Housing Trust Fund / local AHP gap grant commitment.';
    } else if (hardCostDelta > 500000) {
      vulnerability = `Hard construction costs escalate by ${formatCompactCurrency(hardCostDelta)}.`;
      mitigation = 'Lock in GMP contract early with owner-direct equipment procurement.';
    } else if (actualDscrUnderStress < 1.15) {
      vulnerability = `Stressed DSCR falls to ${actualDscrUnderStress.toFixed(2)}x, breaching lender covenant.`;
      mitigation = 'Right-size unit mix to increase average AMI or pledge operating reserve cushion.';
    }

    return {
      deal,
      regProfile,
      baseSuccessRate,
      stressedSuccessRate,
      successDeltaPct,
      sensitivityTier,
      baseTdc,
      stressedTdc,
      baseDebt,
      stressedDebt,
      debtDelta,
      baseEquity,
      stressedEquity,
      equityDelta,
      baseGap,
      stressedGap,
      actualDscrUnderStress,
      targetDscr,
      feeAbsorptionRatio,
      canAbsorbWithFee,
      vulnerability,
      mitigation
    };
  };

  // Portfolio-wide evaluation under CURRENT active scenario
  const currentScenarioDeals = useMemo(() => {
    return displayDeals.map((deal) => 
      calculateDealStress(deal, selectedRateShiftBps, currentCycleConfig)
    );
  }, [displayDeals, selectedRateShiftBps, currentCycleConfig]);

  // Aggregate Portfolio KPIs
  const portfolioSummary = useMemo(() => {
    if (currentScenarioDeals.length === 0) {
      return {
        avgBaseSuccess: 0,
        avgStressedSuccess: 0,
        successDelta: 0,
        totalTdc: 0,
        viableTdc: 0,
        totalStressedGap: 0,
        totalDebtReduction: 0,
        highRiskCount: 0,
        moderateRiskCount: 0,
        resilientCount: 0,
      };
    }

    const totalDeals = currentScenarioDeals.length;
    const avgBaseSuccess = Math.round(
      currentScenarioDeals.reduce((sum, d) => sum + d.baseSuccessRate, 0) / totalDeals
    );
    const avgStressedSuccess = Math.round(
      currentScenarioDeals.reduce((sum, d) => sum + d.stressedSuccessRate, 0) / totalDeals
    );
    const successDelta = avgStressedSuccess - avgBaseSuccess;

    const totalTdc = currentScenarioDeals.reduce((sum, d) => sum + d.stressedTdc, 0);
    const viableTdc = currentScenarioDeals
      .filter((d) => d.stressedSuccessRate >= 60)
      .reduce((sum, d) => sum + d.stressedTdc, 0);

    const totalStressedGap = currentScenarioDeals.reduce((sum, d) => sum + d.stressedGap, 0);
    const totalDebtReduction = currentScenarioDeals.reduce(
      (sum, d) => sum + (d.debtDelta < 0 ? Math.abs(d.debtDelta) : 0), 
      0
    );

    const highRiskCount = currentScenarioDeals.filter((d) => d.sensitivityTier === 'High').length;
    const moderateRiskCount = currentScenarioDeals.filter((d) => d.sensitivityTier === 'Moderate').length;
    const resilientCount = currentScenarioDeals.filter((d) => d.sensitivityTier === 'Resilient').length;

    return {
      avgBaseSuccess,
      avgStressedSuccess,
      successDelta,
      totalTdc,
      viableTdc,
      totalStressedGap,
      totalDebtReduction,
      highRiskCount,
      moderateRiskCount,
      resilientCount,
    };
  }, [currentScenarioDeals]);

  // 2D Matrix Calculations (Rate Steps vs Cycle Phases)
  const correlationMatrixGrid = useMemo(() => {
    return MARKET_CYCLES.map((cycle) => {
      const rateCells = MATRIX_RATE_STEPS.map((rateBps) => {
        // Compute average success rate and total gap across all active deals for this cell
        const cellResults = activeDeals.map((deal) => calculateDealStress(deal, rateBps, cycle));
        const avgSuccess = Math.round(
          cellResults.reduce((sum, r) => sum + r.stressedSuccessRate, 0) / cellResults.length
        );
        const totalNetGap = cellResults.reduce((sum, r) => sum + r.stressedGap, 0);
        const highRiskFraction = cellResults.filter((r) => r.sensitivityTier === 'High').length / cellResults.length;

        // Color coding logic
        let bgStyle = 'bg-emerald-950/60 text-emerald-300 border-emerald-800/60 hover:bg-emerald-900/60';
        let badgeColor = 'text-emerald-400';
        let statusLabel = 'Robust';

        if (avgSuccess >= 80) {
          bgStyle = 'bg-emerald-950/60 text-emerald-200 border-emerald-800/70 hover:bg-emerald-900/70';
          badgeColor = 'text-emerald-400';
          statusLabel = 'Robust';
        } else if (avgSuccess >= 68) {
          bgStyle = 'bg-teal-950/50 text-teal-200 border-teal-800/60 hover:bg-teal-900/60';
          badgeColor = 'text-teal-400';
          statusLabel = 'Stable';
        } else if (avgSuccess >= 54) {
          bgStyle = 'bg-amber-950/50 text-amber-200 border-amber-800/60 hover:bg-amber-900/60';
          badgeColor = 'text-amber-400';
          statusLabel = 'Caution';
        } else if (avgSuccess >= 40) {
          bgStyle = 'bg-orange-950/50 text-orange-200 border-orange-800/60 hover:bg-orange-900/60';
          badgeColor = 'text-orange-400';
          statusLabel = 'At-Risk';
        } else {
          bgStyle = 'bg-rose-950/60 text-rose-200 border-rose-800/70 hover:bg-rose-900/70';
          badgeColor = 'text-rose-400';
          statusLabel = 'Distressed';
        }

        const isCurrentlyActive = selectedRateShiftBps === rateBps && selectedCycle === cycle.id;

        return {
          rateBps,
          cycleId: cycle.id,
          avgSuccess,
          totalNetGap,
          highRiskFraction,
          bgStyle,
          badgeColor,
          statusLabel,
          isCurrentlyActive,
        };
      });

      return {
        cycle,
        cells: rateCells,
      };
    });
  }, [activeDeals, selectedRateShiftBps, selectedCycle]);

  // Handle Preset Selection
  const handleSelectPreset = (preset: PresetScenario) => {
    setActivePreset(preset.id);
    setSelectedRateShiftBps(preset.rateShiftBps);
    setSelectedCycle(preset.cycle);
  };

  // Handle Matrix Cell Click
  const handleMatrixCellClick = (rateBps: number, cycleId: MarketCyclePhase) => {
    setSelectedRateShiftBps(rateBps);
    setSelectedCycle(cycleId);
    setActivePreset('custom');
  };

  // Sorted Deal Breakdown
  const sortedScenarioDeals = useMemo(() => {
    const list = [...currentScenarioDeals];
    switch (detailSortBy) {
      case 'sensitivity':
        // High -> Moderate -> Resilient
        const tierOrder = { High: 0, Moderate: 1, Resilient: 2 };
        return list.sort((a, b) => tierOrder[a.sensitivityTier] - tierOrder[b.sensitivityTier]);
      case 'gap':
        // Most negative gap first
        return list.sort((a, b) => a.stressedGap - b.stressedGap);
      case 'successRate':
        // Lowest success rate first
        return list.sort((a, b) => a.stressedSuccessRate - b.stressedSuccessRate);
      case 'name':
        return list.sort((a, b) => a.deal.name.localeCompare(b.deal.name));
      default:
        return list;
    }
  }, [currentScenarioDeals, detailSortBy]);

  return (
    <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-6">
      
      {/* Header & Section Title */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-slate-800">
        <div>
          <div className="flex items-center gap-2">
            <h3 className="text-sm font-semibold text-white uppercase tracking-wider flex items-center gap-2">
              <Activity className="w-4 h-4 text-emerald-400" />
              <span>Market Correlation Matrix & Portfolio Stress Test</span>
            </h3>
            <InfoTooltip
              title="Macroeconomic Sensitivity & Capital Sizing"
              content="Simulates portfolio viability and debt service coverage ratios (DSCR) against benchmark interest rate shifts and housing cycle stages. Evaluates how permanent loan sizing, LIHTC equity pricing, and construction cost inflation compound across active pipeline deals."
              badge="Portfolio Sensitivity"
              position="top-left"
            />
          </div>
          <p className="text-xs text-slate-400 mt-1">
            Multivariate stress testing: benchmark interest rates, rent growth velocity, and tax credit equity yields.
          </p>
        </div>

        {/* Region Filter Segmented Control */}
        <div className="flex items-center gap-1.5 p-1 bg-slate-950 rounded-lg border border-slate-800 self-start lg:self-auto">
          <span className="text-[11px] text-slate-400 px-2 font-medium">Region:</span>
          {[
            { id: 'ALL', label: 'All Regions' },
            { id: 'GA', label: 'Georgia' },
            { id: 'VA', label: 'Virginia' },
            { id: 'NC', label: 'North Carolina' }
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setSelectedRegionFilter(tab.id)}
              className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors ${
                selectedRegionFilter === tab.id
                  ? 'bg-slate-800 text-emerald-400 shadow-sm'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Preset Scenario Selector Buttons */}
      <div className="space-y-2">
        <div className="flex items-center justify-between text-xs">
          <span className="text-slate-300 font-medium flex items-center gap-1.5">
            <Compass className="w-3.5 h-3.5 text-emerald-400" />
            <span>Preset Macro Stress Scenarios</span>
          </span>
          <span className="text-[11px] text-slate-400">
            Click to simulate instant portfolio shock
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
          {PRESET_SCENARIOS.map((preset) => {
            const isSelected = activePreset === preset.id;
            return (
              <button
                key={preset.id}
                onClick={() => handleSelectPreset(preset)}
                className={`p-2.5 rounded-lg border text-left transition-all relative flex flex-col justify-between ${
                  isSelected
                    ? 'bg-emerald-950/40 border-emerald-500 shadow-sm shadow-emerald-950'
                    : 'bg-slate-950 border-slate-800 hover:border-slate-700'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-1 mb-1">
                    <span className={`text-xs font-semibold ${isSelected ? 'text-emerald-300' : 'text-slate-200'}`}>
                      {preset.name}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-400 line-clamp-2 leading-relaxed">
                    {preset.description}
                  </p>
                </div>
                <div className="flex items-center gap-1.5 text-[10px] mt-2 pt-1.5 border-t border-slate-800/80 font-mono text-slate-400">
                  <span>{preset.rateShiftBps > 0 ? `+${preset.rateShiftBps}` : preset.rateShiftBps} bps</span>
                  <span>·</span>
                  <span className="capitalize">{preset.cycle.replace('_', ' ')}</span>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Interactive Controls & Simulator Knobs */}
      <div className="bg-slate-950 p-4 rounded-xl border border-slate-800 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-850 pb-3">
          <div className="flex items-center gap-2">
            <Sliders className="w-4 h-4 text-emerald-400" />
            <span className="text-xs font-semibold text-white uppercase tracking-wider">
              Dynamic Sensitivity Parameters
            </span>
            <span className="text-[11px] text-slate-400">
              (Live Scenario Calibration)
            </span>
          </div>

          {(selectedRateShiftBps !== 0 || selectedCycle !== 'mid_cycle') && (
            <button
              onClick={() => {
                setSelectedRateShiftBps(0);
                setSelectedCycle('mid_cycle');
                setActivePreset('base');
              }}
              className="flex items-center gap-1 text-[11px] text-slate-400 hover:text-emerald-400 self-start sm:self-auto transition-colors"
            >
              <RefreshCw className="w-3 h-3" />
              <span>Reset to Base Underwriting</span>
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          
          {/* Slider: Interest Rate Fluctuation */}
          <div className="lg:col-span-6 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-300 font-medium flex items-center gap-1.5">
                <Percent className="w-3.5 h-3.5 text-emerald-400" />
                <span>Permanent Interest Rate Shift (SOFR / Spread)</span>
              </span>
              <span className={`font-mono font-bold text-xs tabular-nums px-2 py-0.5 rounded bg-slate-900 border border-slate-800 ${
                selectedRateShiftBps > 0 ? 'text-amber-400' : selectedRateShiftBps < 0 ? 'text-emerald-400' : 'text-slate-300'
              }`}>
                {selectedRateShiftBps > 0 ? `+${selectedRateShiftBps}` : selectedRateShiftBps} bps ({((selectedRateShiftBps)/100).toFixed(2)}%)
              </span>
            </div>

            <input
              type="range"
              min="-150"
              max="300"
              step="25"
              value={selectedRateShiftBps}
              onChange={(e) => {
                setSelectedRateShiftBps(Number(e.target.value));
                setActivePreset('custom');
              }}
              className="w-full h-1.5 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-emerald-500"
            />

            <div className="flex justify-between text-[10px] text-slate-400 font-mono">
              <span>-150 bps (Rate Cut)</span>
              <span>Baseline (0)</span>
              <span>+150 bps (Stagflation)</span>
              <span>+300 bps (Shock)</span>
            </div>
          </div>

          {/* Selector: Housing Market Cycle Phase */}
          <div className="lg:col-span-6 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-300 font-medium flex items-center gap-1.5">
                <Building2 className="w-3.5 h-3.5 text-emerald-400" />
                <span>Housing Market Cycle Regime</span>
              </span>
              <span className="text-[11px] text-slate-400">
                {currentCycleConfig.tagline}
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
              {MARKET_CYCLES.map((cycle) => {
                const isSelected = selectedCycle === cycle.id;
                return (
                  <button
                    key={cycle.id}
                    onClick={() => {
                      setSelectedCycle(cycle.id);
                      setActivePreset('custom');
                    }}
                    className={`py-1.5 px-2 rounded text-xs font-medium transition-all text-center border ${
                      isSelected
                        ? 'bg-slate-800 text-emerald-300 border-emerald-500 shadow-sm'
                        : 'bg-slate-900/60 text-slate-400 border-slate-800 hover:text-slate-200'
                    }`}
                  >
                    <span className="block truncate">{cycle.shortLabel}</span>
                  </button>
                );
              })}
            </div>

            <div className="text-[11px] text-slate-400 flex items-center gap-3 pt-0.5">
              <span>NOI Impact: <span className="font-mono text-slate-300">{currentCycleConfig.rentNoiDeltaPct > 0 ? `+${currentCycleConfig.rentNoiDeltaPct}` : currentCycleConfig.rentNoiDeltaPct}%</span></span>
              <span>·</span>
              <span>LIHTC Price: <span className="font-mono text-slate-300">{currentCycleConfig.lihtcPricingDelta > 0 ? `+$${currentCycleConfig.lihtcPricingDelta}` : `$${currentCycleConfig.lihtcPricingDelta}`}</span></span>
              <span>·</span>
              <span>Hard Cost Inflation: <span className="font-mono text-slate-300">+{currentCycleConfig.hardCostInflationPct}%</span></span>
            </div>
          </div>

        </div>
      </div>

      {/* Portfolio Stress-Test Impact KPI Dashboard */}
      <div className="grid grid-cols-2 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        
        {/* Deal Success Rate */}
        <div className="bg-slate-950 p-4 rounded-xl border border-slate-800 space-y-1">
          <div className="flex items-center justify-between text-slate-400 text-xs">
            <span>Portfolio Success Rate</span>
            <InfoTooltip
              title="Underwriting Success Probability"
              content="The probability-weighted percentage of active pipeline deals that achieve full financial closing and viable construction commencement under this scenario."
              badge="Success Metric"
              position="top-right"
            />
          </div>
          <div className="flex items-baseline gap-2 pt-1">
            <span className={`text-2xl font-bold font-mono tabular-nums ${
              portfolioSummary.avgStressedSuccess >= 75
                ? 'text-emerald-400'
                : portfolioSummary.avgStressedSuccess >= 55
                ? 'text-amber-400'
                : 'text-rose-400'
            }`}>
              {portfolioSummary.avgStressedSuccess}%
            </span>
            <span className={`text-xs font-mono font-medium flex items-center ${
              portfolioSummary.successDelta >= 0 ? 'text-emerald-400' : 'text-rose-400'
            }`}>
              {portfolioSummary.successDelta >= 0 ? (
                <ArrowUpRight className="w-3.5 h-3.5" />
              ) : (
                <ArrowDownRight className="w-3.5 h-3.5" />
              )}
              {Math.abs(portfolioSummary.successDelta)}% vs Base ({portfolioSummary.avgBaseSuccess}%)
            </span>
          </div>
          <p className="text-[11px] text-slate-400">
            Average across {displayDeals.length} active deals in scope.
          </p>
        </div>

        {/* Viable Capital vs Total TDC */}
        <div className="bg-slate-950 p-4 rounded-xl border border-slate-800 space-y-1">
          <div className="flex items-center justify-between text-slate-400 text-xs">
            <span>Financeable Pipeline TDC</span>
            <InfoTooltip
              title="Viable Total Development Cost"
              content="Capital volume of deals retaining at least 60% closing viability without requiring unsupportable equity injections."
              badge="Capital Viability"
              position="top-right"
            />
          </div>
          <div className="flex items-baseline gap-2 pt-1">
            <span className="text-2xl font-bold font-mono text-slate-200 tabular-nums">
              {formatCompactCurrency(portfolioSummary.viableTdc)}
            </span>
            <span className="text-xs font-mono text-slate-400">
              of {formatCompactCurrency(portfolioSummary.totalTdc)}
            </span>
          </div>
          <div className="w-full bg-slate-900 rounded-full h-1.5 overflow-hidden mt-1.5">
            <div
              className={`h-1.5 rounded-full ${
                portfolioSummary.viableTdc / (portfolioSummary.totalTdc || 1) >= 0.75
                  ? 'bg-emerald-500'
                  : 'bg-amber-500'
              }`}
              style={{
                width: `${Math.min(100, Math.round((portfolioSummary.viableTdc / (portfolioSummary.totalTdc || 1)) * 100))}%`
              }}
            />
          </div>
        </div>

        {/* Aggregate Financing Gap */}
        <div className="bg-slate-950 p-4 rounded-xl border border-slate-800 space-y-1">
          <div className="flex items-center justify-between text-slate-400 text-xs">
            <span>Net Portfolio Financing Deficit</span>
            <InfoTooltip
              title="Portfolio Capital Gap"
              content="Cumulative funding shortfall created by permanent loan downsizing, lower LIHTC syndication pricing, and hard cost escalation under the active scenario."
              badge="Capital Gap"
              position="top-right"
            />
          </div>
          <div className="flex items-baseline gap-2 pt-1">
            <span className={`text-2xl font-bold font-mono tabular-nums ${
              portfolioSummary.totalStressedGap < -500000
                ? 'text-rose-400'
                : portfolioSummary.totalStressedGap < 0
                ? 'text-amber-400'
                : 'text-emerald-400'
            }`}>
              {portfolioSummary.totalStressedGap >= 0
                ? `+${formatCompactCurrency(portfolioSummary.totalStressedGap)} Surplus`
                : formatCompactCurrency(portfolioSummary.totalStressedGap)}
            </span>
          </div>
          <p className="text-[11px] text-slate-400">
            {portfolioSummary.totalStressedGap < 0
              ? `Requires fee deferral or subordinate gap funding.`
              : 'Pipeline fully funded with surplus reserves.'}
          </p>
        </div>

        {/* Debt Sizing Contraction */}
        <div className="bg-slate-950 p-4 rounded-xl border border-slate-800 space-y-1">
          <div className="flex items-center justify-between text-slate-400 text-xs">
            <span>Permanent Loan Contraction</span>
            <InfoTooltip
              title="DSCR Debt Sizing Shrinkage"
              content="Total borrowing capacity lost across all active deals because higher borrowing rates increase annual debt service."
              badge="Debt Capacity"
              position="top-right"
            />
          </div>
          <div className="flex items-baseline gap-2 pt-1">
            <span className="text-2xl font-bold font-mono text-slate-200 tabular-nums">
              {portfolioSummary.totalDebtReduction > 0
                ? `-${formatCompactCurrency(portfolioSummary.totalDebtReduction)}`
                : '$0'}
            </span>
          </div>
          <div className="flex items-center gap-2 text-[11px] text-slate-400 pt-0.5">
            <span className="text-rose-400 font-mono font-medium">{portfolioSummary.highRiskCount} critical</span>
            <span>·</span>
            <span className="text-amber-400 font-mono font-medium">{portfolioSummary.moderateRiskCount} moderate</span>
            <span>·</span>
            <span className="text-emerald-400 font-mono font-medium">{portfolioSummary.resilientCount} resilient</span>
          </div>
        </div>

      </div>

      {/* 2D Market Correlation Matrix Heatmap */}
      <div className="bg-slate-950 p-5 rounded-xl border border-slate-800 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h4 className="text-xs font-semibold text-white uppercase tracking-wider flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-emerald-400" />
              <span>Sensitivity Correlation Heatmap: Interest Rates vs Housing Market Cycle</span>
            </h4>
            <p className="text-[11px] text-slate-400 mt-0.5">
              Click any cell in the 20-cell matrix to test that macro regime.
            </p>
          </div>

          <div className="flex items-center gap-3 text-[11px] text-slate-400">
            <div className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm bg-emerald-700/80 inline-block" />
              <span>Robust (&ge;75%)</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm bg-amber-600/80 inline-block" />
              <span>Caution (55-74%)</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm bg-rose-700/80 inline-block" />
              <span>Distressed (&lt;55%)</span>
            </div>
          </div>
        </div>

        {/* The Matrix Table Grid */}
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-800 text-[11px] text-slate-400">
                <th className="py-2.5 px-3 font-medium bg-slate-900/60 rounded-tl-lg w-56">
                  Housing Cycle Regime
                </th>
                {MATRIX_RATE_STEPS.map((rateBps) => (
                  <th key={rateBps} className="py-2.5 px-3 font-medium text-center bg-slate-900/60 font-mono">
                    {rateBps === 0 ? 'Baseline (0)' : rateBps > 0 ? `+${rateBps} bps` : `${rateBps} bps`}
                    <span className="block text-[10px] text-slate-400 font-sans font-normal">
                      {rateBps === 0 ? '6.25% Perm' : rateBps === -100 ? '5.25% Perm' : `${(6.25 + rateBps / 100).toFixed(2)}% Perm`}
                    </span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-850 text-xs">
              {correlationMatrixGrid.map((row) => (
                <tr key={row.cycle.id} className="hover:bg-slate-900/40 transition-colors">
                  
                  {/* Row Header (Cycle Phase) */}
                  <td className="py-3 px-3 bg-slate-900/30">
                    <div className="font-semibold text-slate-200">
                      {row.cycle.shortLabel}
                    </div>
                    <div className="text-[10px] text-slate-400 leading-tight mt-0.5">
                      NOI {row.cycle.rentNoiDeltaPct > 0 ? `+${row.cycle.rentNoiDeltaPct}` : row.cycle.rentNoiDeltaPct}% · Credits {row.cycle.lihtcPricingDelta > 0 ? `+$${row.cycle.lihtcPricingDelta}` : `$${row.cycle.lihtcPricingDelta}`}
                    </div>
                  </td>

                  {/* Heatmap Cells */}
                  {row.cells.map((cell) => (
                    <td key={cell.rateBps} className="p-1.5 text-center">
                      <button
                        onClick={() => handleMatrixCellClick(cell.rateBps, cell.cycleId)}
                        className={`w-full py-2.5 px-2 rounded-lg border text-center transition-all cursor-pointer relative group ${cell.bgStyle} ${
                          cell.isCurrentlyActive ? 'ring-2 ring-emerald-400 shadow-md scale-[1.02]' : ''
                        }`}
                      >
                        {cell.isCurrentlyActive && (
                          <div className="absolute -top-1.5 -right-1.5 bg-emerald-500 text-slate-950 text-[9px] font-bold px-1.5 py-0.2 rounded-full uppercase tracking-wider">
                            Active
                          </div>
                        )}

                        <div className="font-mono font-bold text-sm tabular-nums">
                          {cell.avgSuccess}%
                        </div>
                        
                        <div className="text-[10px] opacity-80 mt-0.5 font-mono">
                          {cell.totalNetGap >= 0
                            ? `+${formatCompactCurrency(cell.totalNetGap)}`
                            : formatCompactCurrency(cell.totalNetGap)}
                        </div>

                        <div className={`text-[9px] font-medium uppercase tracking-wider mt-1 opacity-90 ${cell.badgeColor}`}>
                          {cell.statusLabel}
                        </div>
                      </button>
                    </td>
                  ))}

                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="text-[11px] text-slate-400 italic text-center">
          * Heatmap calculates average success rate across all {activeDeals.length} active pipeline deals. Click any cell to synchronize sliders and examine individual deal impacts below.
        </div>
      </div>

      {/* Regional Stress Correlation Breakdown Cards */}
      <div className="space-y-3">
        <div className="flex items-center justify-between text-xs">
          <h4 className="font-semibold text-white uppercase tracking-wider flex items-center gap-2">
            <Scale className="w-4 h-4 text-emerald-400" />
            <span>Regional Beta Coefficients & Resilience Rankings</span>
          </h4>
          <span className="text-[11px] text-slate-400">
            Divergent sensitivity profiles across operating submarkets
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
          {Object.entries(REGIONAL_PROFILES).map(([stKey, reg]) => {
            const regionalDeals = activeDeals.filter((d) => d.state === stKey);
            const regionalStressedDeals = currentScenarioDeals.filter((d) => d.deal.state === stKey);
            const regAvgSuccess = regionalStressedDeals.length > 0
              ? Math.round(regionalStressedDeals.reduce((s, d) => s + d.stressedSuccessRate, 0) / regionalStressedDeals.length)
              : 0;
            const regTotalTdc = regionalDeals.reduce((s, d) => s + calculateTotalUses(d.sourcesAndUses), 0);

            return (
              <div key={stKey} className="bg-slate-950 p-4 rounded-xl border border-slate-800 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-white text-xs">
                    {reg.name}
                  </span>
                  <span className="text-[11px] font-mono text-slate-400">
                    {regionalDeals.length} Deal{regionalDeals.length !== 1 ? 's' : ''} · {formatCompactCurrency(regTotalTdc)}
                  </span>
                </div>

                <div className="flex items-center justify-between text-xs pt-1 border-t border-slate-850">
                  <span className="text-slate-400">Stressed Success Rate:</span>
                  <span className={`font-mono font-bold tabular-nums ${
                    regAvgSuccess >= 75 ? 'text-emerald-400' : regAvgSuccess >= 55 ? 'text-amber-400' : 'text-rose-400'
                  }`}>
                    {regAvgSuccess}%
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2 text-[11px] font-mono bg-slate-900/60 p-2 rounded border border-slate-800/80">
                  <div>
                    <span className="text-slate-400 block text-[10px]">Rate Beta (&beta;):</span>
                    <span className="text-slate-200 font-bold">{reg.rateBeta.toFixed(2)}x</span>
                  </div>
                  <div>
                    <span className="text-slate-400 block text-[10px]">Cycle Beta (&beta;):</span>
                    <span className="text-slate-200 font-bold">{reg.cycleBeta.toFixed(2)}x</span>
                  </div>
                </div>

                <p className="text-[11px] text-slate-400 leading-relaxed">
                  <span className="text-slate-300 font-medium">Regional Risk Driver:</span> {reg.keyRisk}
                </p>
              </div>
            );
          })}
        </div>
      </div>

      {/* Deal-by-Deal Sensitivity Breakdown Table */}
      <div className="space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <h4 className="text-xs font-semibold text-white uppercase tracking-wider flex items-center gap-2">
              <Layers className="w-4 h-4 text-emerald-400" />
              <span>Deal-by-Deal Sensitivity Under Active Scenario</span>
            </h4>
            <InfoTooltip
              title="Individual Deal Viability Analysis"
              content="Detailed impact of the selected interest rate fluctuation and housing cycle on each deal's permanent loan sizing, DSCR headroom, and funding gap."
              badge="Underwriting Detail"
              position="top-left"
            />
          </div>

          <div className="flex items-center gap-1.5 self-start sm:self-auto text-xs">
            <span className="text-slate-400 text-[11px]">Sort By:</span>
            {[
              { id: 'sensitivity', label: 'Sensitivity Tier' },
              { id: 'gap', label: 'Financing Gap' },
              { id: 'successRate', label: 'Success Rate' },
              { id: 'name', label: 'Deal Name' }
            ].map((sortTab) => (
              <button
                key={sortTab.id}
                onClick={() => setDetailSortBy(sortTab.id as any)}
                className={`px-2 py-0.5 rounded text-[11px] transition-colors ${
                  detailSortBy === sortTab.id
                    ? 'bg-slate-800 text-emerald-400 font-medium'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {sortTab.label}
              </button>
            ))}
          </div>
        </div>

        {/* Deal Cards Table */}
        <div className="space-y-2.5">
          {sortedScenarioDeals.map((item) => {
            const isCritical = item.sensitivityTier === 'High';
            const isModerate = item.sensitivityTier === 'Moderate';

            return (
              <div
                key={item.deal.id}
                className="bg-slate-950 p-4 rounded-xl border border-slate-800 hover:border-slate-700 transition-all space-y-3"
              >
                {/* Deal Header */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <button
                      onClick={() => onSelectDeal(item.deal)}
                      className="text-sm font-semibold text-white hover:text-emerald-400 transition-colors text-left flex items-center gap-1.5 group"
                    >
                      <span>{item.deal.name}</span>
                      <ExternalLink className="w-3.5 h-3.5 text-slate-400 group-hover:text-emerald-400" />
                    </button>
                    <span className="text-slate-400 text-xs">·</span>
                    <span className="text-xs text-slate-400">
                      {item.deal.city}, {item.deal.state}
                    </span>
                    <span className="text-slate-400 text-xs">·</span>
                    <span className="text-xs font-mono text-slate-300">
                      {item.deal.feasibility.underwrittenYield} Units
                    </span>
                  </div>

                  <div className="flex items-center gap-2 self-start sm:self-auto">
                    {/* Sensitivity Tier Badge */}
                    <span className={`text-[11px] font-medium font-mono px-2 py-0.5 rounded border ${
                      isCritical
                        ? 'bg-rose-950/70 text-rose-300 border-rose-800'
                        : isModerate
                        ? 'bg-amber-950/70 text-amber-300 border-amber-800'
                        : 'bg-emerald-950/70 text-emerald-300 border-emerald-800'
                    }`}>
                      {item.sensitivityTier} Sensitivity
                    </span>
                  </div>
                </div>

                {/* Quantitative Impact Metrics Row */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-slate-900/50 p-3 rounded-lg border border-slate-850 text-xs font-mono">
                  
                  {/* Success Rate Delta */}
                  <div>
                    <span className="text-slate-400 block text-[10px] font-sans">Viability Success Rate:</span>
                    <div className="flex items-baseline gap-1 mt-0.5">
                      <span className={`font-bold text-sm ${
                        item.stressedSuccessRate >= 75 ? 'text-emerald-400' : item.stressedSuccessRate >= 50 ? 'text-amber-400' : 'text-rose-400'
                      }`}>
                        {item.stressedSuccessRate}%
                      </span>
                      <span className="text-[10px] text-slate-400">
                        ({item.successDeltaPct >= 0 ? `+${item.successDeltaPct}` : item.successDeltaPct}% vs {item.baseSuccessRate}%)
                      </span>
                    </div>
                  </div>

                  {/* Perm Debt Sizing Impact */}
                  <div>
                    <span className="text-slate-400 block text-[10px] font-sans">Stressed Perm Debt:</span>
                    <div className="flex items-baseline gap-1 mt-0.5">
                      <span className="text-slate-200 font-bold text-sm">
                        {formatCompactCurrency(item.stressedDebt)}
                      </span>
                      <span className={`text-[10px] ${item.debtDelta < 0 ? 'text-rose-400' : 'text-slate-400'}`}>
                        ({item.debtDelta < 0 ? formatCompactCurrency(item.debtDelta) : `+$0`})
                      </span>
                    </div>
                  </div>

                  {/* Stressed DSCR Headroom */}
                  <div>
                    <span className="text-slate-400 block text-[10px] font-sans">Debt Service Coverage (DSCR):</span>
                    <div className="flex items-baseline gap-1 mt-0.5">
                      <span className={`font-bold text-sm ${
                        item.actualDscrUnderStress >= 1.20 ? 'text-emerald-400' : item.actualDscrUnderStress >= 1.10 ? 'text-amber-400' : 'text-rose-400'
                      }`}>
                        {item.actualDscrUnderStress.toFixed(2)}x
                      </span>
                      <span className="text-[10px] text-slate-400">
                        (target {item.targetDscr.toFixed(2)}x)
                      </span>
                    </div>
                  </div>

                  {/* Stressed Capital Gap */}
                  <div>
                    <span className="text-slate-400 block text-[10px] font-sans">Scenario Capital Deficit:</span>
                    <div className="flex items-baseline gap-1 mt-0.5">
                      <span className={`font-bold text-sm ${
                        item.stressedGap < -250000 ? 'text-rose-400' : item.stressedGap < 0 ? 'text-amber-400' : 'text-emerald-400'
                      }`}>
                        {item.stressedGap >= 0
                          ? `+${formatCompactCurrency(item.stressedGap)}`
                          : formatCompactCurrency(item.stressedGap)}
                      </span>
                      <span className="text-[10px] text-slate-400">
                        {item.canAbsorbWithFee ? '(Fee Covers)' : item.stressedGap < 0 ? '(Needs Gap $)' : ''}
                      </span>
                    </div>
                  </div>

                </div>

                {/* Underwriting Stress Diagnostic & Mitigation Advice */}
                <div className="text-[11px] text-slate-400 space-y-1">
                  <div className="flex items-start gap-1.5">
                    <span className="text-rose-400 font-semibold shrink-0">Vulnerability:</span>
                    <span className="text-slate-300">{item.vulnerability}</span>
                  </div>
                  <div className="flex items-start gap-1.5">
                    <span className="text-emerald-400 font-semibold shrink-0">Mitigation Lever:</span>
                    <span className="text-slate-300">{item.mitigation}</span>
                  </div>
                </div>

              </div>
            );
          })}
        </div>
      </div>

    </div>
  );
};
