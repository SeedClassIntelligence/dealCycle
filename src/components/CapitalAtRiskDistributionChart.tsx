import React, { useState, useMemo } from 'react';
import { Deal, DealStage } from '../types';
import { calculateTotalUses, formatCurrency, formatCompactCurrency } from '../utils/underwritingCalculators';
import { InfoTooltip } from './InfoTooltip';
import { 
  Grid3X3, 
  CircleDot, 
  AlertTriangle, 
  ShieldAlert, 
  TrendingUp, 
  Layers, 
  ExternalLink,
  ChevronRight,
  Filter
} from 'lucide-react';

interface CapitalAtRiskDistributionChartProps {
  deals: Deal[];
  onSelectDeal: (deal: Deal) => void;
}

type ExposureMetric = 'atRiskExposure' | 'predevelopmentExposure' | 'completionGuaranteeExposure';
type ChartViewMode = 'heatmap' | 'bubble';

interface StageDefinition {
  stage: DealStage;
  label: string;
  shortLabel: string;
  phase: 'Origination' | 'Underwriting' | 'Capital Markets' | 'Execution';
}

const STAGES: StageDefinition[] = [
  { stage: 'lead', label: 'Lead & Sourcing', shortLabel: 'Lead', phase: 'Origination' },
  { stage: 'intake', label: 'Intake & Qualification', shortLabel: 'Intake', phase: 'Origination' },
  { stage: 'initial_screen', label: 'Initial Screen', shortLabel: 'Screen', phase: 'Origination' },
  { stage: 'site_qualification', label: 'Site Qualification', shortLabel: 'Site Qual', phase: 'Origination' },
  { stage: 'preliminary_underwriting', label: 'Preliminary Underwriting', shortLabel: 'Prelim UW', phase: 'Underwriting' },
  { stage: 'due_diligence', label: 'Due Diligence', shortLabel: 'Diligence', phase: 'Underwriting' },
  { stage: 'site_control', label: 'Site Control LOI', shortLabel: 'Site Ctrl', phase: 'Underwriting' },
  { stage: 'full_underwriting', label: 'Full Underwriting', shortLabel: 'Full UW', phase: 'Underwriting' },
  { stage: 'investment_committee', label: 'Investment Committee', shortLabel: 'IC Review', phase: 'Capital Markets' },
  { stage: 'financing', label: 'Debt & Bond Financing', shortLabel: 'Financing', phase: 'Capital Markets' },
  { stage: 'closing', label: 'Financial Closing', shortLabel: 'Closing', phase: 'Capital Markets' },
  { stage: 'development', label: 'GMP / Construction', shortLabel: 'Dev/GMP', phase: 'Execution' },
];

interface ExposureBand {
  id: string;
  label: string;
  sublabel: string;
  min: number;
  max: number;
  colorClass: string;
  bgLightClass: string;
  borderClass: string;
  dotColor: string;
}

export const CapitalAtRiskDistributionChart: React.FC<CapitalAtRiskDistributionChartProps> = ({
  deals,
  onSelectDeal,
}) => {
  const [viewMode, setViewMode] = useState<ChartViewMode>('heatmap');
  const [selectedMetric, setSelectedMetric] = useState<ExposureMetric>('atRiskExposure');
  const [selectedPhase, setSelectedPhase] = useState<string>('all');
  const [hoveredDeal, setHoveredDeal] = useState<Deal | null>(null);
  const [selectedCellKey, setSelectedCellKey] = useState<string | null>(null);

  // Filter out terminal deals
  const activeDeals = useMemo(() => {
    return deals.filter((d) => !['declined', 'no_go', 'completed'].includes(d.stage));
  }, [deals]);

  // Determine which stages are currently represented or relevant
  const relevantStages = useMemo(() => {
    if (selectedPhase === 'all') {
      return STAGES.filter((s) => activeDeals.some((d) => d.stage === s.stage));
    }
    return STAGES.filter((s) => s.phase === selectedPhase && activeDeals.some((d) => d.stage === s.stage));
  }, [activeDeals, selectedPhase]);

  // Fallback to all active stages if filter yields none
  const displayedStages = relevantStages.length > 0 ? relevantStages : STAGES.filter((s) => activeDeals.some((d) => d.stage === s.stage));

  // Exposure bands configured per metric
  const exposureBands: ExposureBand[] = useMemo(() => {
    if (selectedMetric === 'atRiskExposure') {
      return [
        {
          id: 'critical',
          label: 'Critical Exposure',
          sublabel: '>$200k unmitigated at-risk',
          min: 200000,
          max: Infinity,
          colorClass: 'text-rose-400',
          bgLightClass: 'bg-rose-950/40 border-rose-800/60 text-rose-300',
          borderClass: 'border-rose-700/50',
          dotColor: '#f43f5e',
        },
        {
          id: 'high',
          label: 'High Exposure',
          sublabel: '$150k – $200k at-risk',
          min: 150000,
          max: 200000,
          colorClass: 'text-amber-400',
          bgLightClass: 'bg-amber-950/40 border-amber-800/60 text-amber-300',
          borderClass: 'border-amber-700/50',
          dotColor: '#fbbf24',
        },
        {
          id: 'moderate',
          label: 'Moderate Exposure',
          sublabel: '$100k – $150k at-risk',
          min: 100000,
          max: 150000,
          colorClass: 'text-sky-400',
          bgLightClass: 'bg-sky-950/40 border-sky-800/60 text-sky-300',
          borderClass: 'border-sky-700/50',
          dotColor: '#38bdf8',
        },
        {
          id: 'low',
          label: 'Low / Qualified Exposure',
          sublabel: '<$100k at-risk',
          min: 0,
          max: 100000,
          colorClass: 'text-emerald-400',
          bgLightClass: 'bg-emerald-950/40 border-emerald-800/60 text-emerald-300',
          borderClass: 'border-emerald-700/50',
          dotColor: '#34d399',
        },
      ];
    } else if (selectedMetric === 'predevelopmentExposure') {
      return [
        {
          id: 'critical',
          label: 'Peak Outlay Tier',
          sublabel: '>$600k corporate credit draw',
          min: 600000,
          max: Infinity,
          colorClass: 'text-rose-400',
          bgLightClass: 'bg-rose-950/40 border-rose-800/60 text-rose-300',
          borderClass: 'border-rose-700/50',
          dotColor: '#f43f5e',
        },
        {
          id: 'high',
          label: 'Substantial Outlay Tier',
          sublabel: '$450k – $600k credit draw',
          min: 450000,
          max: 600000,
          colorClass: 'text-amber-400',
          bgLightClass: 'bg-amber-950/40 border-amber-800/60 text-amber-300',
          borderClass: 'border-amber-700/50',
          dotColor: '#fbbf24',
        },
        {
          id: 'moderate',
          label: 'Standard Outlay Tier',
          sublabel: '$300k – $450k credit draw',
          min: 300000,
          max: 450000,
          colorClass: 'text-sky-400',
          bgLightClass: 'bg-sky-950/40 border-sky-800/60 text-sky-300',
          borderClass: 'border-sky-700/50',
          dotColor: '#38bdf8',
        },
        {
          id: 'low',
          label: 'Incubation Outlay Tier',
          sublabel: '<$300k credit draw',
          min: 0,
          max: 300000,
          colorClass: 'text-emerald-400',
          bgLightClass: 'bg-emerald-950/40 border-emerald-800/60 text-emerald-300',
          borderClass: 'border-emerald-700/50',
          dotColor: '#34d399',
        },
      ];
    } else {
      return [
        {
          id: 'critical',
          label: 'Enterprise Guarantee Tier',
          sublabel: '>$4.0M completion guarantee',
          min: 4000000,
          max: Infinity,
          colorClass: 'text-rose-400',
          bgLightClass: 'bg-rose-950/40 border-rose-800/60 text-rose-300',
          borderClass: 'border-rose-700/50',
          dotColor: '#f43f5e',
        },
        {
          id: 'high',
          label: 'Major Guarantee Tier',
          sublabel: '$3.0M – $4.0M guarantee',
          min: 3000000,
          max: 4000000,
          colorClass: 'text-amber-400',
          bgLightClass: 'bg-amber-950/40 border-amber-800/60 text-amber-300',
          borderClass: 'border-amber-700/50',
          dotColor: '#fbbf24',
        },
        {
          id: 'moderate',
          label: 'Moderate Guarantee Tier',
          sublabel: '$2.0M – $3.0M guarantee',
          min: 2000000,
          max: 3000000,
          colorClass: 'text-sky-400',
          bgLightClass: 'bg-sky-950/40 border-sky-800/60 text-sky-300',
          borderClass: 'border-sky-700/50',
          dotColor: '#38bdf8',
        },
        {
          id: 'low',
          label: 'Baseline Guarantee Tier',
          sublabel: '<$2.0M guarantee',
          min: 0,
          max: 2000000,
          colorClass: 'text-emerald-400',
          bgLightClass: 'bg-emerald-950/40 border-emerald-800/60 text-emerald-300',
          borderClass: 'border-emerald-700/50',
          dotColor: '#34d399',
        },
      ];
    }
  }, [selectedMetric]);

  // Helper to extract value based on selected metric
  const getExposureValue = (deal: Deal): number => {
    return deal.kgdgEconomics[selectedMetric] || 0;
  };

  // Helper to assign deal to an exposure band
  const getBandForDeal = (deal: Deal): ExposureBand => {
    const val = getExposureValue(deal);
    for (const band of exposureBands) {
      if (val >= band.min && (band.max === Infinity || val < band.max)) {
        return band;
      }
    }
    return exposureBands[exposureBands.length - 1];
  };

  // Metric title & explanation
  const metricConfig = useMemo(() => {
    switch (selectedMetric) {
      case 'atRiskExposure':
        return {
          title: 'Sunk Predevelopment Capital at Risk',
          shortTitle: 'At-Risk Sunk Exposure',
          description: 'Non-recoverable out-of-pocket capital (earnest money deposits, third-party due diligence fees) permanently forfeited if the deal is terminated prior to loan closing.',
          badge: 'Sunk Loss Risk',
          summaryFormula: 'Total Unrecoverable Sunk Exposure',
        };
      case 'predevelopmentExposure':
        return {
          title: 'Total Predevelopment Revolver Outlay',
          shortTitle: 'Total Predev Outlay',
          description: 'Peak corporate line of credit drawing required to advance architectural planning, civil engineering, and environmental work before closing reimbursement.',
          badge: 'Cash Facility Draw',
          summaryFormula: 'Peak Revolver Working Capital Draw',
        };
      case 'completionGuaranteeExposure':
        return {
          title: 'Contingent Completion Guarantees',
          shortTitle: 'Completion Guarantees',
          description: 'Off-balance-sheet corporate guarantees pledged to construction lenders and syndicators guaranteeing construction completion within guaranteed maximum price (GMP) contracts.',
          badge: 'Contingent Liability',
          summaryFormula: 'Total Construction Guarantee Pledges',
        };
    }
  }, [selectedMetric]);

  // Aggregated calculations
  const totalMetricAmount = useMemo(() => {
    return activeDeals.reduce((sum, d) => sum + getExposureValue(d), 0);
  }, [activeDeals, selectedMetric]);

  const maxExposureVal = useMemo(() => {
    return Math.max(...activeDeals.map(getExposureValue), 1);
  }, [activeDeals, selectedMetric]);

  // Heatmap matrix data structure: cells mapped by `${stage}_${bandId}`
  const matrixData = useMemo(() => {
    const map = new Map<string, { deals: Deal[]; totalExposure: number; totalUnits: number }>();

    displayedStages.forEach((stage) => {
      exposureBands.forEach((band) => {
        const key = `${stage.stage}_${band.id}`;
        map.set(key, { deals: [], totalExposure: 0, totalUnits: 0 });
      });
    });

    activeDeals.forEach((deal) => {
      const band = getBandForDeal(deal);
      const key = `${deal.stage}_${band.id}`;
      const cell = map.get(key);
      if (cell) {
        cell.deals.push(deal);
        cell.totalExposure += getExposureValue(deal);
        cell.totalUnits += deal.feasibility.underwrittenYield;
      }
    });

    return map;
  }, [activeDeals, displayedStages, exposureBands, selectedMetric]);

  // Selected cell deals (if user clicked a heatmap cell)
  const selectedCellDeals = useMemo(() => {
    if (!selectedCellKey) return null;
    return matrixData.get(selectedCellKey)?.deals || [];
  }, [selectedCellKey, matrixData]);

  return (
    <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 sm:p-6 space-y-5">
      {/* Header & Controls Bar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-slate-800">
        <div>
          <div className="flex items-center gap-2">
            <h3 className="text-sm sm:text-base font-semibold text-white tracking-tight flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-rose-400 shrink-0" />
              <span>Capital-at-Risk Distribution Matrix & Scatter Analysis</span>
            </h3>
            <InfoTooltip
              title="Capital-at-Risk Distribution Model"
              content="Visualizes corporate liquidity and contingent balance-sheet exposure across deal pipeline stages. Highlights clustering where high financial commitments coincide with early, uncommitted feasibility gates."
              badge={metricConfig.badge}
              position="bottom-left"
            />
          </div>
          <p className="text-xs text-slate-400 mt-1 max-w-3xl">
            {metricConfig.description}
          </p>
        </div>

        {/* Action Controls: View Mode & Metric Selector */}
        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {/* Metric Selector Dropdown / Buttons */}
          <div className="flex items-center bg-slate-950 p-1 rounded-lg border border-slate-800 text-xs">
            <button
              type="button"
              onClick={() => { setSelectedMetric('atRiskExposure'); setSelectedCellKey(null); }}
              className={`px-2.5 py-1.5 rounded-md font-medium transition-colors whitespace-nowrap ${
                selectedMetric === 'atRiskExposure'
                  ? 'bg-rose-500/20 text-rose-300 font-semibold border border-rose-500/40'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Sunk at Risk
            </button>
            <button
              type="button"
              onClick={() => { setSelectedMetric('predevelopmentExposure'); setSelectedCellKey(null); }}
              className={`px-2.5 py-1.5 rounded-md font-medium transition-colors whitespace-nowrap ${
                selectedMetric === 'predevelopmentExposure'
                  ? 'bg-amber-500/20 text-amber-300 font-semibold border border-amber-500/40'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Predev Outlay
            </button>
            <button
              type="button"
              onClick={() => { setSelectedMetric('completionGuaranteeExposure'); setSelectedCellKey(null); }}
              className={`px-2.5 py-1.5 rounded-md font-medium transition-colors whitespace-nowrap ${
                selectedMetric === 'completionGuaranteeExposure'
                  ? 'bg-sky-500/20 text-sky-300 font-semibold border border-sky-500/40'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Guarantees
            </button>
          </div>

          {/* View Mode Toggle: Heat Map vs Bubble Scatter */}
          <div className="flex items-center bg-slate-950 p-1 rounded-lg border border-slate-800 text-xs">
            <button
              type="button"
              onClick={() => setViewMode('heatmap')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md font-medium transition-colors whitespace-nowrap ${
                viewMode === 'heatmap'
                  ? 'bg-slate-800 text-white shadow-sm'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Grid3X3 className="w-3.5 h-3.5" />
              <span>Heat Map</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('bubble')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md font-medium transition-colors whitespace-nowrap ${
                viewMode === 'bubble'
                  ? 'bg-slate-800 text-white shadow-sm'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <CircleDot className="w-3.5 h-3.5" />
              <span>Bubble Chart</span>
            </button>
          </div>
        </div>
      </div>

      {/* Aggregate Overview Bar */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-slate-950/80 p-3.5 rounded-lg border border-slate-800 text-xs">
        <div>
          <span className="text-[11px] text-slate-400 block">Total Active Exposure</span>
          <span className="text-base sm:text-lg font-bold font-mono tabular-nums text-white mt-0.5 block">
            {formatCurrency(totalMetricAmount)}
          </span>
          <span className="text-[10px] text-slate-400 block mt-0.5">Across {activeDeals.length} active transactions</span>
        </div>

        <div>
          <span className="text-[11px] text-slate-400 block">Average Per Deal</span>
          <span className="text-base sm:text-lg font-bold font-mono tabular-nums text-slate-200 mt-0.5 block">
            {formatCurrency(totalMetricAmount / (activeDeals.length || 1))}
          </span>
          <span className="text-[10px] text-slate-400 block mt-0.5">Mean financial footprint</span>
        </div>

        <div>
          <span className="text-[11px] text-slate-400 block">Highest Single Deal</span>
          <span className="text-base sm:text-lg font-bold font-mono tabular-nums text-rose-400 mt-0.5 block">
            {formatCurrency(maxExposureVal)}
          </span>
          <span className="text-[10px] text-slate-400 block mt-0.5 truncate">
            {activeDeals.reduce((prev, curr) => (getExposureValue(curr) > getExposureValue(prev) ? curr : prev), activeDeals[0])?.name || '—'}
          </span>
        </div>

        <div>
          <span className="text-[11px] text-slate-400 block">Critical Concentration</span>
          <span className="text-base sm:text-lg font-bold font-mono tabular-nums text-amber-400 mt-0.5 block">
            {activeDeals.filter((d) => getBandForDeal(d).id === 'critical' || getBandForDeal(d).id === 'high').length} Deals
          </span>
          <span className="text-[10px] text-slate-400 block mt-0.5">In High or Critical risk bands</span>
        </div>
      </div>

      {/* Phase Filter Bar */}
      <div className="flex items-center justify-between flex-wrap gap-2 text-xs">
        <div className="flex items-center gap-1.5 text-slate-400">
          <Filter className="w-3.5 h-3.5 text-slate-400" />
          <span>Stage Phase:</span>
          <div className="flex items-center gap-1">
            {['all', 'Origination', 'Underwriting', 'Capital Markets'].map((phaseKey) => (
              <button
                key={phaseKey}
                type="button"
                onClick={() => { setSelectedPhase(phaseKey); setSelectedCellKey(null); }}
                className={`px-2.5 py-1 rounded text-xs transition-colors ${
                  selectedPhase === phaseKey
                    ? 'bg-emerald-500/20 text-emerald-300 font-semibold border border-emerald-500/30'
                    : 'bg-slate-950 text-slate-400 hover:text-white border border-slate-800'
                }`}
              >
                {phaseKey === 'all' ? 'All Pipeline' : phaseKey}
              </button>
            ))}
          </div>
        </div>

        <div className="text-[11px] text-slate-400 hidden sm:block">
          Click any deal token or bubble to inspect underwriting model
        </div>
      </div>

      {/* VIEW 1: HEAT MAP MATRIX */}
      {viewMode === 'heatmap' && (
        <div className="space-y-4">
          <div className="overflow-x-auto border border-slate-800 rounded-lg bg-slate-950">
            <table className="w-full border-collapse text-xs min-w-[720px]">
              <thead>
                <tr className="border-b border-slate-800 bg-slate-900/90 text-left">
                  <th className="p-3 font-semibold text-slate-300 w-44 sticky left-0 bg-slate-900 z-10 border-r border-slate-800">
                    <span className="block text-[11px] uppercase tracking-wider text-slate-400">Exposure Level</span>
                    <span className="text-[10px] font-normal text-slate-400">Financial Range</span>
                  </th>
                  {displayedStages.map((stage) => {
                    const stageDeals = activeDeals.filter((d) => d.stage === stage.stage);
                    const stageExposure = stageDeals.reduce((sum, d) => sum + getExposureValue(d), 0);
                    return (
                      <th key={stage.stage} className="p-2.5 font-semibold text-slate-200 border-r border-slate-800/80 min-w-[130px]">
                        <div className="flex flex-col">
                          <span className="text-[11px] text-slate-400">{stage.phase}</span>
                          <span className="font-semibold text-white truncate">{stage.shortLabel}</span>
                          <div className="flex items-center gap-1.5 mt-1 text-[10px] font-mono text-emerald-400">
                            <span>{stageDeals.length} {stageDeals.length === 1 ? 'deal' : 'deals'}</span>
                            {stageExposure > 0 && (
                              <>
                                <span className="text-slate-400" aria-hidden="true">·</span>
                                <span className="text-slate-300 font-mono tabular-nums">{formatCompactCurrency(stageExposure)}</span>
                              </>
                            )}
                          </div>
                        </div>
                      </th>
                    );
                  })}
                </tr>
              </thead>

              <tbody>
                {exposureBands.map((band) => (
                  <tr key={band.id} className="border-b border-slate-800/80 hover:bg-slate-900/30 transition-colors">
                    {/* Y-Axis Row Header */}
                    <td className={`p-3 sticky left-0 bg-slate-950 z-10 border-r border-slate-800 ${band.colorClass}`}>
                      <div className="font-semibold text-xs flex items-center gap-1.5">
                        <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: band.dotColor }} />
                        <span className="truncate">{band.label}</span>
                      </div>
                      <div className="text-[10px] text-slate-400 mt-0.5">
                        {band.sublabel}
                      </div>
                    </td>

                    {/* Cells for each stage */}
                    {displayedStages.map((stage) => {
                      const cellKey = `${stage.stage}_${band.id}`;
                      const cell = matrixData.get(cellKey);
                      const dealsInCell = cell?.deals || [];
                      const isSelected = selectedCellKey === cellKey;
                      const hasDeals = dealsInCell.length > 0;

                      return (
                        <td
                          key={cellKey}
                          onClick={() => {
                            if (hasDeals) {
                              setSelectedCellKey(isSelected ? null : cellKey);
                            }
                          }}
                          className={`p-2 border-r border-slate-800/80 align-top transition-all ${
                            hasDeals ? 'cursor-pointer' : 'cursor-default'
                          } ${
                            isSelected
                              ? 'bg-slate-800 ring-2 ring-emerald-500'
                              : hasDeals
                              ? band.id === 'critical'
                                ? 'bg-rose-950/25 hover:bg-rose-950/45'
                                : band.id === 'high'
                                ? 'bg-amber-950/20 hover:bg-amber-950/40'
                                : band.id === 'moderate'
                                ? 'bg-sky-950/15 hover:bg-sky-950/35'
                                : 'bg-emerald-950/15 hover:bg-emerald-950/35'
                              : 'bg-slate-950/40 text-slate-400'
                          }`}
                        >
                          {hasDeals ? (
                            <div className="space-y-1.5">
                              <div className="flex items-center justify-between text-[11px] font-mono">
                                <span className={`font-semibold ${band.colorClass}`}>
                                  {formatCompactCurrency(cell?.totalExposure || 0)}
                                </span>
                                <span className="text-[10px] text-slate-400">
                                  {dealsInCell.length} {dealsInCell.length === 1 ? 'deal' : 'deals'}
                                </span>
                              </div>

                              {/* Deal Chips inside Cell */}
                              <div className="space-y-1">
                                {dealsInCell.map((deal) => (
                                  <button
                                    key={deal.id}
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      onSelectDeal(deal);
                                    }}
                                    onMouseEnter={() => setHoveredDeal(deal)}
                                    onMouseLeave={() => setHoveredDeal(null)}
                                    className="w-full text-left p-1.5 rounded bg-slate-900 hover:bg-slate-850 border border-slate-800 hover:border-emerald-500/60 transition-colors group block"
                                  >
                                    <div className="flex items-center justify-between text-[11px] text-white group-hover:text-emerald-300 font-medium">
                                      <span className="truncate pr-1">{deal.name}</span>
                                      <ExternalLink className="w-2.5 h-2.5 opacity-0 group-hover:opacity-100 transition-opacity shrink-0 text-emerald-400" />
                                    </div>
                                    <div className="flex items-center gap-1 text-[10px] text-slate-400 font-mono mt-0.5">
                                      <span>{deal.city}, {deal.state}</span>
                                      <span aria-hidden="true">·</span>
                                      <span className="text-slate-300">{formatCurrency(getExposureValue(deal))}</span>
                                    </div>
                                  </button>
                                ))}
                              </div>
                            </div>
                          ) : (
                            <div className="h-10 flex items-center justify-center text-[11px] text-slate-700">
                              —
                            </div>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Drill-down panel when a cell is clicked */}
          {selectedCellDeals && selectedCellDeals.length > 0 && (
            <div className="bg-slate-950 border border-emerald-500/40 rounded-xl p-4 animate-in fade-in">
              <div className="flex items-center justify-between mb-3 pb-2 border-b border-slate-800">
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-400" />
                  <h4 className="text-xs font-semibold text-white">
                    Selected Cell Detail: {selectedCellDeals.length} Deal{selectedCellDeals.length > 1 ? 's' : ''} in Focus
                  </h4>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedCellKey(null)}
                  className="text-xs text-slate-400 hover:text-white"
                >
                  Close Detail
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {selectedCellDeals.map((deal) => {
                  const tdc = calculateTotalUses(deal.sourcesAndUses);
                  const exposure = getExposureValue(deal);
                  return (
                    <div
                      key={deal.id}
                      onClick={() => onSelectDeal(deal)}
                      className="p-3 rounded-lg bg-slate-900 border border-slate-800 hover:border-emerald-500 cursor-pointer transition-all flex flex-col justify-between"
                    >
                      <div>
                        <div className="flex items-center justify-between">
                          <span className="font-semibold text-white text-xs">{deal.name}</span>
                          <span className="text-[11px] font-mono text-emerald-400 font-bold">
                            {formatCurrency(exposure)}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-400 mt-0.5">
                          {deal.code} · {deal.city}, {deal.state} · {deal.housingConcept}
                        </p>
                      </div>

                      <div className="grid grid-cols-3 gap-2 mt-3 pt-2 border-t border-slate-800 text-[11px]">
                        <div>
                          <span className="text-slate-400 block text-[10px]">Underwritten</span>
                          <span className="font-mono text-slate-200">{deal.feasibility.underwrittenYield} Units</span>
                        </div>
                        <div>
                          <span className="text-slate-400 block text-[10px]">Total TDC</span>
                          <span className="font-mono text-slate-200">{formatCompactCurrency(tdc)}</span>
                        </div>
                        <div>
                          <span className="text-slate-400 block text-[10px]">Decision Gate</span>
                          <span className="font-mono text-amber-300 font-semibold">{deal.decisionStatus}</span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* VIEW 2: INTERACTIVE BUBBLE SCATTER PLOT */}
      {viewMode === 'bubble' && (
        <div className="space-y-4">
          <div className="bg-slate-950 border border-slate-800 rounded-lg p-4 sm:p-5 relative overflow-x-auto">
            <div className="text-xs text-slate-400 mb-3 flex items-center justify-between flex-wrap gap-2">
              <div className="flex items-center gap-2">
                <span>Bubble Size = <strong>Total Development Cost (TDC)</strong></span>
                <span aria-hidden="true">·</span>
                <span>Y-Axis = <strong>{metricConfig.shortTitle} ($USD)</strong></span>
                <span aria-hidden="true">·</span>
                <span>X-Axis = <strong>Deal Stage</strong></span>
              </div>
              <div className="flex items-center gap-3 text-[11px]">
                <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-rose-500" /> Critical</span>
                <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-amber-400" /> High</span>
                <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-sky-400" /> Moderate</span>
                <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-emerald-400" /> Low</span>
              </div>
            </div>

            {/* Bubble Chart Canvas with SVG Coordinate Layout */}
            <div className="min-w-[680px]">
              <svg viewBox="0 0 900 420" className="w-full h-[380px] sm:h-[420px] select-none">
                <defs>
                  <linearGradient id="grid-grad" x1="0%" y1="0%" x2="0%" y2="100%">
                    <stop offset="0%" stopColor="#0f172a" stopOpacity="0.8" />
                    <stop offset="100%" stopColor="#020617" stopOpacity="0.8" />
                  </linearGradient>
                </defs>

                {/* Background & Grid Lines */}
                <rect x="70" y="20" width="810" height="340" fill="url(#grid-grad)" rx="6" />

                {/* Y-Axis Grid Lines & Labels */}
                {[0, 0.25, 0.5, 0.75, 1].map((pct, idx) => {
                  const y = 360 - pct * 320;
                  const val = maxExposureVal * pct;
                  return (
                    <g key={idx}>
                      <line x1="70" y1={y} x2="880" y2={y} stroke="#1e293b" strokeDasharray={idx === 0 ? 'none' : '3 3'} />
                      <text x="62" y={y + 4} textAnchor="end" fill="#64748b" fontSize="10" fontFamily="monospace">
                        {formatCompactCurrency(val)}
                      </text>
                    </g>
                  );
                })}

                {/* X-Axis Stage Columns */}
                {displayedStages.map((stage, idx) => {
                  const totalStages = displayedStages.length;
                  const columnWidth = 800 / totalStages;
                  const x = 70 + idx * columnWidth + columnWidth / 2;

                  return (
                    <g key={stage.stage}>
                      {/* Vertical separator */}
                      <line x1={70 + idx * columnWidth} y1="20" x2={70 + idx * columnWidth} y2="360" stroke="#1e293b" strokeWidth="0.5" />
                      {/* X label */}
                      <text
                        x={x}
                        y="380"
                        textAnchor="middle"
                        fill="#cbd5e1"
                        fontSize="10"
                        fontWeight="600"
                      >
                        {stage.shortLabel}
                      </text>
                      <text
                        x={x}
                        y="395"
                        textAnchor="middle"
                        fill="#64748b"
                        fontSize="8.5"
                      >
                        {stage.phase}
                      </text>
                    </g>
                  );
                })}

                {/* Render Bubbles for Active Deals */}
                {activeDeals.map((deal) => {
                  const stageIndex = displayedStages.findIndex((s) => s.stage === deal.stage);
                  if (stageIndex === -1) return null;

                  const columnWidth = 800 / displayedStages.length;
                  // Add jitter inside column based on deal id hash to prevent overlapping bubbles
                  const hash = deal.id.split('').reduce((acc, char) => acc + char.charCodeAt(0), 0);
                  const jitterOffset = ((hash % 7) - 3) * (columnWidth * 0.08);
                  const cx = 70 + stageIndex * columnWidth + columnWidth / 2 + jitterOffset;

                  const exposureVal = getExposureValue(deal);
                  const yNormalized = Math.min(Math.max(exposureVal / (maxExposureVal || 1), 0.05), 0.95);
                  const cy = 360 - yNormalized * 320;

                  // Radius based on TDC: scale from 14 to 34px
                  const tdc = calculateTotalUses(deal.sourcesAndUses);
                  const r = Math.max(14, Math.min(34, 14 + (tdc / 55000000) * 18));
                  const band = getBandForDeal(deal);
                  const isHovered = hoveredDeal?.id === deal.id;

                  return (
                    <g
                      key={deal.id}
                      onClick={() => onSelectDeal(deal)}
                      onMouseEnter={() => setHoveredDeal(deal)}
                      onMouseLeave={() => setHoveredDeal(null)}
                      className="cursor-pointer"
                    >
                      {/* Pulse halo if hovered */}
                      {isHovered && (
                        <circle
                          cx={cx}
                          cy={cy}
                          r={r + 6}
                          fill="none"
                          stroke={band.dotColor}
                          strokeWidth="2"
                          strokeDasharray="4 4"
                          opacity="0.8"
                        />
                      )}

                      {/* Bubble circle */}
                      <circle
                        cx={cx}
                        cy={cy}
                        r={r}
                        fill={band.dotColor}
                        fillOpacity={isHovered ? '0.85' : '0.45'}
                        stroke={band.dotColor}
                        strokeWidth={isHovered ? '2.5' : '1.5'}
                        className="transition-all duration-200"
                      />

                      {/* Deal Code or Label inside bubble */}
                      <text
                        x={cx}
                        y={cy - 2}
                        textAnchor="middle"
                        fill="#ffffff"
                        fontSize={r > 20 ? '9.5' : '8'}
                        fontWeight="bold"
                        pointerEvents="none"
                      >
                        {deal.code.replace('KGDG-', '')}
                      </text>
                      <text
                        x={cx}
                        y={cy + 10}
                        textAnchor="middle"
                        fill="#e2e8f0"
                        fontSize={r > 20 ? '8.5' : '7.5'}
                        fontFamily="monospace"
                        pointerEvents="none"
                      >
                        {formatCompactCurrency(exposureVal)}
                      </text>
                    </g>
                  );
                })}
              </svg>
            </div>

            {/* Floating Detail Card for Hovered Deal */}
            {hoveredDeal && (
              <div className="mt-3 p-3.5 bg-slate-900 border border-emerald-500/40 rounded-lg flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs animate-in fade-in">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-white text-sm">{hoveredDeal.name}</span>
                    <span className="text-slate-400">({hoveredDeal.code})</span>
                    <span className="text-emerald-400 font-mono font-bold">
                      {formatCurrency(getExposureValue(hoveredDeal))} {metricConfig.shortTitle}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 text-slate-400 mt-1">
                    <span>{hoveredDeal.city}, {hoveredDeal.state}</span>
                    <span aria-hidden="true">·</span>
                    <span>{hoveredDeal.feasibility.underwrittenYield} Units</span>
                    <span aria-hidden="true">·</span>
                    <span>TDC: {formatCompactCurrency(calculateTotalUses(hoveredDeal.sourcesAndUses))}</span>
                    <span aria-hidden="true">·</span>
                    <span>Decision: <strong className="text-white">{hoveredDeal.decisionStatus}</strong></span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => onSelectDeal(hoveredDeal)}
                  className="px-3 py-1.5 bg-emerald-500 hover:bg-emerald-600 text-slate-950 font-semibold rounded text-xs flex items-center gap-1 shrink-0 transition-colors"
                >
                  <span>Open Underwriting</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Strategic Capital Exposure Takeaways */}
      <div className="bg-slate-950 p-4 rounded-lg border border-slate-800 text-xs space-y-2">
        <div className="flex items-center gap-1.5 text-slate-300 font-semibold uppercase tracking-wider text-[11px]">
          <TrendingUp className="w-3.5 h-3.5 text-emerald-400" />
          <span>Executive Portfolio Risk Governance Policy</span>
        </div>
        <p className="text-slate-400 leading-relaxed text-xs">
          KGDG policies cap total at-risk predevelopment loss exposure at $250,000 per single deal prior to Investment Committee approval. 
          Deals entering <span className="text-white font-medium">Due Diligence</span> and <span className="text-white font-medium">Preliminary Underwriting</span> are monitored against their 125-unit minimum scale floor to protect against non-recoverable civil and legal expenditure.
        </p>
      </div>
    </div>
  );
};
