import React, { useState, useMemo } from 'react';
import { Deal, DealStage } from '../types';
import {
  calculateTotalUses,
  formatCurrency,
  formatCompactCurrency,
} from '../utils/underwritingCalculators';
import { InfoTooltip } from './InfoTooltip';
import {
  MapPin,
  Sliders,
  AlertTriangle,
  ShieldCheck,
  ShieldAlert,
  Layers,
  ArrowUpRight,
  TrendingUp,
  BarChart3,
  Building2,
  CheckCircle2,
  ChevronRight,
  Sparkles,
  Maximize2,
  FileText,
  Activity,
  Percent,
  Compass,
} from 'lucide-react';

interface RegionalRiskConcentrationProps {
  deals: Deal[];
  onSelectDeal: (deal: Deal) => void;
  defaultThreshold?: number; // percentage, e.g. 35
}

type CapitalMetricType = 'tdc' | 'predev' | 'guarantees' | 'units' | 'fees';

interface StateData {
  state: string;
  name: string;
  metroArea: string;
  deals: Deal[];
  metricValue: number;
  percentage: number;
  totalTdc: number;
  totalPredev: number;
  totalGuarantees: number;
  totalUnits: number;
  totalFees: number;
  exceedsThreshold: boolean;
  overagePct: number;
  excessCapital: number;
  regulatoryProfile: {
    agency: string;
    programFocus: string;
    keyRisks: string[];
    mitigationActions: string[];
  };
}

interface TreemapRect {
  x: number; // percentage (0-100)
  y: number; // percentage (0-100)
  w: number; // percentage (0-100)
  h: number; // percentage (0-100)
}

interface TreemapNode extends StateData {
  rect: TreemapRect;
}

const STATE_NAMES: Record<string, { name: string; metroArea: string; agency: string; programFocus: string; keyRisks: string[]; mitigationActions: string[] }> = {
  GA: {
    name: 'Georgia',
    metroArea: 'Atlanta Metro / Fulton & DeKalb',
    agency: 'Georgia Department of Community Affairs (DCA)',
    programFocus: '4% Tax-Exempt Bond Volume Cap & 9% Competitive LIHTC',
    keyRisks: [
      'Tightening statewide Private Activity Bond (PAB) volume cap allocation',
      'City of Atlanta Watershed sewer offsite infrastructure upgrade requirements',
      'Construction labor cost escalation in core Atlanta MSA',
    ],
    mitigationActions: [
      'Require early bond inducement resolutions prior to closing milestones',
      'Prioritize out-of-state acquisitions in NC/VA to dilute single-state exposure below 35%',
      'Cap uncommitted predevelopment outlays at $250k per transaction prior to bond reservation',
    ],
  },
  VA: {
    name: 'Virginia',
    metroArea: 'Richmond Metro & Central Virginia',
    agency: 'Virginia Housing (VHDA)',
    programFocus: 'REACH Virginia Subsidies & Mixed-Income P3 Initiatives',
    keyRisks: [
      'Complex municipal P3 long-term ground lease review timelines',
      'Brownfield environmental review and Phase II vapor mitigation hurdles',
      'Davis-Bacon prevailing wage requirements on municipal fleet redevelopments',
    ],
    mitigationActions: [
      'Execute Phase II ESA screening covenants before option period lapse',
      'Secure formal PILOT tax abatement municipal ordinances in advance',
      'Structure local housing trust fund gap grants with non-recourse forfeiture clauses',
    ],
  },
  NC: {
    name: 'North Carolina',
    metroArea: 'Charlotte & Research Triangle (Raleigh/Durham)',
    agency: 'North Carolina Housing Finance Agency (NCHFA)',
    programFocus: 'Competitive 9% LIHTC & State Housing Trust Fund Allocations',
    keyRisks: [
      'Tie-breaker scoring point competition under NCHFA Qualified Allocation Plan',
      'School district surplus property surplus disposal public bidding procedures',
      'Rapid site basis escalation in Charlotte high-growth corridors',
    ],
    mitigationActions: [
      'Target faith-based partnerships with off-market non-speculative land basis',
      'Utilize City of Charlotte local housing trust fund matches to elevate QAP score',
      'Negotiate extended 180-day due diligence periods for school board approvals',
    ],
  },
  SC: {
    name: 'South Carolina',
    metroArea: 'Greenville-Spartanburg & Charleston',
    agency: 'SC State Housing Finance and Development Authority (SC Housing)',
    programFocus: 'State LIHTC Credit Match & Small Project Set-Asides',
    keyRisks: ['Legislative volatility in state tax credit pairing programs'],
    mitigationActions: ['Underwrite standalone federal 4% credit economics without state subsidy reliance'],
  },
  FL: {
    name: 'Florida',
    metroArea: 'Central Florida & Tampa Bay',
    agency: 'Florida Housing Finance Corporation (FHFC)',
    programFocus: 'SAIL Gap Financing & Local Government Housing Trust Funds',
    keyRisks: ['Severe property & casualty hazard insurance premium escalation', 'Coastal resilience zoning codes'],
    mitigationActions: ['Stress-test operating pro-forma with $1,800/unit insurance expense floor'],
  },
  TN: {
    name: 'Tennessee',
    metroArea: 'Nashville & Memphis Metros',
    agency: 'Tennessee Housing Development Agency (THDA)',
    programFocus: 'Multifamily Tax-Exempt Bond Authority',
    keyRisks: ['Rapidly escalating construction subcontractor pricing in Nashville MSA'],
    mitigationActions: ['Require fixed-price GMP contracts with 10% hard cost contingency reserves'],
  },
  AL: {
    name: 'Alabama',
    metroArea: 'Birmingham / Huntsville',
    agency: 'Alabama Housing Finance Authority (AHFA)',
    programFocus: 'Competitive Housing Credits & Rural Housing Set-Asides',
    keyRisks: ['Lower median rent caps limiting permanent debt sizing capability'],
    mitigationActions: ['Target high-subsidy federal HOME and Housing Trust Fund soft financing stacks'],
  },
};

export const RegionalRiskConcentration: React.FC<RegionalRiskConcentrationProps> = ({
  deals,
  onSelectDeal,
  defaultThreshold = 35,
}) => {
  // Governance threshold slider state (percentage: 15% to 60%)
  const [governanceThreshold, setGovernanceThreshold] = useState<number>(defaultThreshold);
  // Selected capital metric
  const [capitalMetric, setCapitalMetric] = useState<CapitalMetricType>('tdc');
  // Selected stage filter
  const [stageFilter, setStageFilter] = useState<'all' | 'underwriting' | 'approved'>('all');
  // Selected state for deep dive
  const [selectedStateCode, setSelectedStateCode] = useState<string | null>(null);

  // Filter deals based on active stage filter
  const filteredDeals = useMemo(() => {
    return deals.filter((d) => {
      // Exclude terminal / inactive
      if (['declined', 'no_go', 'completed'].includes(d.stage)) return false;
      
      if (stageFilter === 'underwriting') {
        return ['lead', 'intake', 'initial_screen', 'site_qualification', 'preliminary_underwriting', 'due_diligence', 'site_control', 'full_underwriting'].includes(d.stage);
      }
      if (stageFilter === 'approved') {
        return ['investment_committee', 'financing', 'closing', 'development'].includes(d.stage);
      }
      return true;
    });
  }, [deals, stageFilter]);

  // Metric value extractor
  const getDealMetricValue = (deal: Deal, metric: CapitalMetricType): number => {
    switch (metric) {
      case 'tdc':
        return calculateTotalUses(deal.sourcesAndUses);
      case 'predev':
        return deal.kgdgEconomics.predevelopmentExposure;
      case 'guarantees':
        return deal.kgdgEconomics.completionGuaranteeExposure + deal.kgdgEconomics.debtRepaymentGuarantee;
      case 'units':
        return deal.feasibility.underwrittenYield;
      case 'fees':
        return deal.kgdgEconomics.totalDeveloperFee * (deal.kgdgEconomics.kgdgSharePercent / 100);
      default:
        return calculateTotalUses(deal.sourcesAndUses);
    }
  };

  // Group deals by state and calculate exposure
  const { stateDataList, totalMetricValue, breachedStatesCount, totalExcessCapital, hhiIndex, peakConcentration } = useMemo(() => {
    const stateMap: Record<string, Deal[]> = {};

    filteredDeals.forEach((d) => {
      const st = d.state || 'Other';
      if (!stateMap[st]) stateMap[st] = [];
      stateMap[st].push(d);
    });

    let totalVal = 0;
    const rawList = Object.entries(stateMap).map(([state, dealList]) => {
      const metricVal = dealList.reduce((acc, d) => acc + getDealMetricValue(d, capitalMetric), 0);
      const totalTdc = dealList.reduce((acc, d) => acc + calculateTotalUses(d.sourcesAndUses), 0);
      const totalPredev = dealList.reduce((acc, d) => acc + d.kgdgEconomics.predevelopmentExposure, 0);
      const totalGuarantees = dealList.reduce((acc, d) => acc + d.kgdgEconomics.completionGuaranteeExposure + d.kgdgEconomics.debtRepaymentGuarantee, 0);
      const totalUnits = dealList.reduce((acc, d) => acc + d.feasibility.underwrittenYield, 0);
      const totalFees = dealList.reduce((acc, d) => acc + d.kgdgEconomics.totalDeveloperFee * (d.kgdgEconomics.kgdgSharePercent / 100), 0);

      totalVal += metricVal;

      const profile = STATE_NAMES[state] || {
        name: `State of ${state}`,
        metroArea: 'Regional Markets',
        agency: `${state} Housing Finance Agency`,
        programFocus: 'State Qualified Allocation Plan & Bond Subsidies',
        keyRisks: ['Regional construction supply and regulatory timelines'],
        mitigationActions: ['Maintain diversified pipeline allocation across metropolitan areas'],
      };

      return {
        state,
        name: profile.name,
        metroArea: profile.metroArea,
        deals: dealList,
        metricValue: metricVal,
        percentage: 0, // will compute after totalVal is known
        totalTdc,
        totalPredev,
        totalGuarantees,
        totalUnits,
        totalFees,
        exceedsThreshold: false,
        overagePct: 0,
        excessCapital: 0,
        regulatoryProfile: profile,
      };
    });

    const safeTotal = totalVal > 0 ? totalVal : 1;

    let breachedCount = 0;
    let excessCapTotal = 0;
    let sumHHI = 0;
    let maxPct = 0;
    let maxState = '';

    const computedList: StateData[] = rawList.map((st) => {
      const pct = (st.metricValue / safeTotal) * 100;
      const exceeds = pct > governanceThreshold;
      const overagePct = exceeds ? pct - governanceThreshold : 0;
      // Calculate dollar excess beyond the governance threshold ceiling
      const thresholdCapValue = (governanceThreshold / 100) * safeTotal;
      const excessCapital = exceeds ? Math.max(0, st.metricValue - thresholdCapValue) : 0;

      if (exceeds) {
        breachedCount++;
        excessCapTotal += excessCapital;
      }

      sumHHI += Math.pow(pct, 2);

      if (pct > maxPct) {
        maxPct = pct;
        maxState = st.state;
      }

      return {
        ...st,
        percentage: pct,
        exceedsThreshold: exceeds,
        overagePct,
        excessCapital,
      };
    });

    // Sort descending by metric value
    computedList.sort((a, b) => b.metricValue - a.metricValue);

    return {
      stateDataList: computedList,
      totalMetricValue: totalVal,
      breachedStatesCount: breachedCount,
      totalExcessCapital: excessCapTotal,
      hhiIndex: Math.round(sumHHI),
      peakConcentration: {
        state: maxState,
        percentage: maxPct,
      },
    };
  }, [filteredDeals, capitalMetric, governanceThreshold]);

  // Automatically select the highest-risk state if none selected
  const activeSelectedState = useMemo(() => {
    if (selectedStateCode) {
      const found = stateDataList.find((s) => s.state === selectedStateCode);
      if (found) return found;
    }
    // Default to the first breached state or the largest state
    const firstBreached = stateDataList.find((s) => s.exceedsThreshold);
    return firstBreached || stateDataList[0] || null;
  }, [selectedStateCode, stateDataList]);

  // Squarified treemap recursive partition layout
  const treemapNodes = useMemo<TreemapNode[]>(() => {
    if (stateDataList.length === 0) return [];

    const total = stateDataList.reduce((acc, item) => acc + (item.metricValue > 0 ? item.metricValue : 0), 0) || 1;

    function layout(
      nodes: StateData[],
      x: number,
      y: number,
      w: number,
      h: number,
      subTotal: number
    ): TreemapNode[] {
      if (nodes.length === 0) return [];
      if (nodes.length === 1) {
        return [
          {
            ...nodes[0],
            rect: { x, y, w, h },
          },
        ];
      }
      if (nodes.length === 2) {
        const v1 = nodes[0].metricValue;
        const v2 = nodes[1].metricValue;
        const sum = v1 + v2 || 1;
        const ratio = v1 / sum;

        if (w >= h) {
          const w1 = w * ratio;
          const w2 = w - w1;
          return [
            { ...nodes[0], rect: { x, y, w: w1, h } },
            { ...nodes[1], rect: { x: x + w1, y, w: w2, h } },
          ];
        } else {
          const h1 = h * ratio;
          const h2 = h - h1;
          return [
            { ...nodes[0], rect: { x, y, w, h: h1 } },
            { ...nodes[1], rect: { x, y: y + h1, w, h: h2 } },
          ];
        }
      }

      // 3 or more nodes: find optimal balanced split
      const targetHalf = subTotal / 2;
      let acc = 0;
      let splitIdx = 1;
      let bestDiff = Infinity;

      for (let i = 0; i < nodes.length - 1; i++) {
        acc += nodes[i].metricValue;
        const diff = Math.abs(acc - targetHalf);
        if (diff < bestDiff) {
          bestDiff = diff;
          splitIdx = i + 1;
        }
      }

      const group1 = nodes.slice(0, splitIdx);
      const group2 = nodes.slice(splitIdx);
      const sum1 = group1.reduce((s, n) => s + n.metricValue, 0);
      const sum2 = group2.reduce((s, n) => s + n.metricValue, 0);
      const splitRatio = subTotal > 0 ? sum1 / subTotal : 0.5;

      if (w >= h) {
        const w1 = w * splitRatio;
        const w2 = w - w1;
        return [
          ...layout(group1, x, y, w1, h, sum1),
          ...layout(group2, x + w1, y, w2, h, sum2),
        ];
      } else {
        const h1 = h * splitRatio;
        const h2 = h - h1;
        return [
          ...layout(group1, x, y, w, h1, sum1),
          ...layout(group2, x, y + h1, w, h2, sum2),
        ];
      }
    }

    return layout(stateDataList, 0, 0, 100, 100, total);
  }, [stateDataList]);

  // Format metric value helper
  const formatMetricDisplay = (val: number, metric: CapitalMetricType): string => {
    if (metric === 'units') {
      return `${val.toLocaleString()} units`;
    }
    return formatCompactCurrency(val);
  };

  const metricLabel = useMemo(() => {
    switch (capitalMetric) {
      case 'tdc':
        return 'Total Development Cost (TDC)';
      case 'predev':
        return 'Predevelopment Capital-at-Risk';
      case 'guarantees':
        return 'Completion Guarantees';
      case 'units':
        return 'Affordable Housing Units';
      case 'fees':
        return 'Developer Fee Pipeline';
    }
  }, [capitalMetric]);

  // HHI Rating
  const hhiRating = useMemo(() => {
    if (hhiIndex < 1500) {
      return {
        label: 'Diversified Portfolio',
        color: 'text-emerald-400',
        badgeBg: 'bg-emerald-950/60 border-emerald-800 text-emerald-300',
        desc: 'Unconcentrated regional distribution. Low regulatory systemic risk.',
      };
    }
    if (hhiIndex <= 2500) {
      return {
        label: 'Moderate Concentration',
        color: 'text-amber-400',
        badgeBg: 'bg-amber-950/60 border-amber-800 text-amber-300',
        desc: 'Moderate exposure. State QAP policy shifts may impact multiple deals.',
      };
    }
    return {
      label: 'High Regional Concentration',
      color: 'text-rose-400',
      badgeBg: 'bg-rose-950/60 border-rose-800 text-rose-300',
      desc: 'Significant single-state exposure. Exceeds standard institutional diversification bands.',
    };
  }, [hhiIndex]);

  return (
    <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-5">
      {/* Widget Header & Institutional Context */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-slate-800">
        <div>
          <div className="flex items-center gap-2">
            <div className="p-1.5 rounded-lg bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
              <Compass className="w-5 h-5" />
            </div>
            <h3 className="text-base font-bold text-white tracking-wide uppercase flex items-center gap-2">
              <span>Regional Risk Concentration</span>
              <span className="text-xs font-normal normal-case px-2.5 py-0.5 rounded-full bg-slate-800 text-slate-300 border border-slate-700">
                Treemap & Governance Exposure Caps
              </span>
            </h3>
            <InfoTooltip
              title="State Capital Allocation Treemap"
              content="Visualizes portfolio capital distribution across states using a proportional treemap. Identifies single-state concentration risks that exceed Investment Committee governance policy thresholds (e.g., maximum allowable pipeline allocation per Housing Finance Agency jurisdiction)."
              badge="Governance Mandate"
              position="bottom-left"
            />
          </div>
          <p className="text-xs text-slate-400 mt-1">
            Answers: &quot;Are we over-concentrated in a single state&apos;s Qualified Allocation Plan (QAP) or bond cap authority?&quot;
          </p>
        </div>

        {/* Governance Threshold Presets & Slider Controls */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center bg-slate-950 px-3 py-1.5 rounded-lg border border-slate-800 text-xs gap-3">
            <span className="text-slate-400 flex items-center gap-1 font-medium">
              <Sliders className="w-3.5 h-3.5 text-emerald-400" />
              <span>Governance Cap:</span>
            </span>
            <div className="flex items-center gap-2">
              <input
                type="range"
                min="15"
                max="60"
                step="1"
                value={governanceThreshold}
                onChange={(e) => setGovernanceThreshold(Number(e.target.value))}
                className="w-24 sm:w-32 h-1.5 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-emerald-500"
              />
              <span className="font-mono font-bold text-white bg-slate-900 px-2 py-0.5 rounded border border-slate-700 tabular-nums">
                {governanceThreshold}%
              </span>
            </div>
          </div>

          {/* Quick preset buttons */}
          <div className="hidden sm:flex items-center bg-slate-950 p-1 rounded-lg border border-slate-800 text-[11px]">
            <button
              onClick={() => setGovernanceThreshold(25)}
              className={`px-2 py-1 rounded transition-colors ${
                governanceThreshold === 25 ? 'bg-slate-800 text-emerald-300 font-semibold shadow-sm' : 'text-slate-400 hover:text-white'
              }`}
            >
              25% Cons.
            </button>
            <button
              onClick={() => setGovernanceThreshold(35)}
              className={`px-2 py-1 rounded transition-colors ${
                governanceThreshold === 35 ? 'bg-slate-800 text-emerald-300 font-semibold shadow-sm' : 'text-slate-400 hover:text-white'
              }`}
            >
              35% Policy
            </button>
            <button
              onClick={() => setGovernanceThreshold(45)}
              className={`px-2 py-1 rounded transition-colors ${
                governanceThreshold === 45 ? 'bg-slate-800 text-emerald-300 font-semibold shadow-sm' : 'text-slate-400 hover:text-white'
              }`}
            >
              45% Growth
            </button>
            <button
              onClick={() => setGovernanceThreshold(50)}
              className={`px-2 py-1 rounded transition-colors ${
                governanceThreshold === 50 ? 'bg-slate-800 text-emerald-300 font-semibold shadow-sm' : 'text-slate-400 hover:text-white'
              }`}
            >
              50% Single-Mkt
            </button>
          </div>
        </div>
      </div>

      {/* Control Bar: Metric Selector & Stage Filters */}
      <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-3 bg-slate-950/70 p-3 rounded-lg border border-slate-800/80 text-xs">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-slate-400 text-[11px] font-medium uppercase tracking-wider mr-1">
            Allocation Metric:
          </span>
          <button
            onClick={() => setCapitalMetric('tdc')}
            className={`px-2.5 py-1 rounded-md transition-colors ${
              capitalMetric === 'tdc'
                ? 'bg-emerald-500/20 text-emerald-300 font-semibold border border-emerald-500/40'
                : 'text-slate-400 hover:text-white hover:bg-slate-900 border border-transparent'
            }`}
          >
            Total Development Cost (TDC)
          </button>
          <button
            onClick={() => setCapitalMetric('predev')}
            className={`px-2.5 py-1 rounded-md transition-colors ${
              capitalMetric === 'predev'
                ? 'bg-amber-500/20 text-amber-300 font-semibold border border-amber-500/40'
                : 'text-slate-400 hover:text-white hover:bg-slate-900 border border-transparent'
            }`}
          >
            Predev Capital-at-Risk
          </button>
          <button
            onClick={() => setCapitalMetric('guarantees')}
            className={`px-2.5 py-1 rounded-md transition-colors ${
              capitalMetric === 'guarantees'
                ? 'bg-indigo-500/20 text-indigo-300 font-semibold border border-indigo-500/40'
                : 'text-slate-400 hover:text-white hover:bg-slate-900 border border-transparent'
            }`}
          >
            Completion Guarantees
          </button>
          <button
            onClick={() => setCapitalMetric('units')}
            className={`px-2.5 py-1 rounded-md transition-colors ${
              capitalMetric === 'units'
                ? 'bg-cyan-500/20 text-cyan-300 font-semibold border border-cyan-500/40'
                : 'text-slate-400 hover:text-white hover:bg-slate-900 border border-transparent'
            }`}
          >
            Pipeline Units
          </button>
          <button
            onClick={() => setCapitalMetric('fees')}
            className={`px-2.5 py-1 rounded-md transition-colors ${
              capitalMetric === 'fees'
                ? 'bg-purple-500/20 text-purple-300 font-semibold border border-purple-500/40'
                : 'text-slate-400 hover:text-white hover:bg-slate-900 border border-transparent'
            }`}
          >
            Developer Fee Share
          </button>
        </div>

        <div className="flex items-center gap-1.5 self-end md:self-auto">
          <span className="text-slate-400 text-[11px] font-medium mr-1">Stage Scope:</span>
          <select
            value={stageFilter}
            onChange={(e) => setStageFilter(e.target.value as any)}
            className="bg-slate-900 text-slate-200 border border-slate-700 rounded-md px-2.5 py-1 text-xs focus:outline-none focus:border-emerald-500"
          >
            <option value="all">All Active Deals ({deals.filter(d => !['declined','no_go','completed'].includes(d.stage)).length})</option>
            <option value="underwriting">Underwriting & Diligence Only</option>
            <option value="approved">IC Approved & Financing Only</option>
          </select>
        </div>
      </div>

      {/* Governance Summary KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {/* Policy Threshold Status */}
        <div className={`p-3.5 rounded-xl border ${
          breachedStatesCount > 0
            ? 'bg-amber-950/20 border-amber-700/50 text-amber-200'
            : 'bg-emerald-950/20 border-emerald-800/40 text-emerald-200'
        }`}>
          <div className="flex items-center justify-between text-[11px] text-slate-400">
            <span className="font-medium uppercase tracking-wider">Governance Compliance</span>
            {breachedStatesCount > 0 ? (
              <ShieldAlert className="w-4 h-4 text-amber-400" />
            ) : (
              <ShieldCheck className="w-4 h-4 text-emerald-400" />
            )}
          </div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="text-xl sm:text-2xl font-bold font-mono text-white tabular-nums">
              {breachedStatesCount === 0 ? 'Fully Compliant' : `${breachedStatesCount} State${breachedStatesCount > 1 ? 's' : ''} in Breach`}
            </span>
          </div>
          <div className="mt-1 text-[11px] text-slate-300 flex items-center justify-between">
            <span>Policy Exposure Cap:</span>
            <span className="font-mono font-bold text-white">{governanceThreshold}% Max / State</span>
          </div>
        </div>

        {/* Peak Concentration State */}
        <div className="p-3.5 rounded-xl border border-slate-800 bg-slate-950">
          <div className="flex items-center justify-between text-[11px] text-slate-400">
            <span className="font-medium uppercase tracking-wider">Peak Regional Share</span>
            <MapPin className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="text-xl sm:text-2xl font-bold font-mono text-white tabular-nums">
              {peakConcentration.state || 'N/A'} ({peakConcentration.percentage.toFixed(1)}%)
            </span>
          </div>
          <div className="mt-1 text-[11px] text-slate-400 flex items-center justify-between">
            <span>Threshold Delta:</span>
            <span className={`font-mono font-semibold ${
              peakConcentration.percentage > governanceThreshold ? 'text-amber-400' : 'text-emerald-400'
            }`}>
              {peakConcentration.percentage > governanceThreshold
                ? `+${(peakConcentration.percentage - governanceThreshold).toFixed(1)}% Exceeded`
                : `${(governanceThreshold - peakConcentration.percentage).toFixed(1)}% Cushion`}
            </span>
          </div>
        </div>

        {/* Excess Capital Exposure */}
        <div className="p-3.5 rounded-xl border border-slate-800 bg-slate-950">
          <div className="flex items-center justify-between text-[11px] text-slate-400">
            <span className="font-medium uppercase tracking-wider">Excess Over-Cap Capital</span>
            <AlertTriangle className={`w-4 h-4 ${breachedStatesCount > 0 ? 'text-amber-400' : 'text-slate-500'}`} />
          </div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className={`text-xl sm:text-2xl font-bold font-mono tabular-nums ${
              breachedStatesCount > 0 ? 'text-amber-400' : 'text-white'
            }`}>
              {capitalMetric === 'units'
                ? `${Math.round(totalExcessCapital).toLocaleString()} Units`
                : formatCompactCurrency(totalExcessCapital)}
            </span>
          </div>
          <div className="mt-1 text-[11px] text-slate-400 flex items-center justify-between">
            <span>Portfolio {metricLabel.split(' ')[0]}:</span>
            <span className="font-mono text-slate-300">{formatMetricDisplay(totalMetricValue, capitalMetric)}</span>
          </div>
        </div>

        {/* Herfindahl-Hirschman Index (HHI) */}
        <div className="p-3.5 rounded-xl border border-slate-800 bg-slate-950">
          <div className="flex items-center justify-between text-[11px] text-slate-400">
            <div className="flex items-center gap-1">
              <span className="font-medium uppercase tracking-wider">HHI Concentration</span>
              <InfoTooltip
                title="Herfindahl-Hirschman Index (HHI)"
                content="Standard economic measure of market concentration calculated as the sum of squared regional percentage shares. Below 1,500 = Diversified; 1,500 to 2,500 = Moderate Concentration; Above 2,500 = High Concentration / Regulatory Vulnerability."
                badge="HHI Risk Metric"
                position="top-right"
              />
            </div>
            <BarChart3 className="w-4 h-4 text-indigo-400" />
          </div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className={`text-xl sm:text-2xl font-bold font-mono tabular-nums ${hhiRating.color}`}>
              {hhiIndex.toLocaleString()}
            </span>
            <span className="text-[10px] text-slate-400 font-mono">/ 10,000</span>
          </div>
          <div className="mt-1 text-[11px] flex items-center justify-between">
            <span className="text-slate-400">Rating:</span>
            <span className={`font-semibold ${hhiRating.color}`}>
              {hhiRating.label}
            </span>
          </div>
        </div>
      </div>

      {/* Threshold Breach Alert Banner (if any state exceeds threshold) */}
      {breachedStatesCount > 0 && (
        <div className="bg-amber-950/30 border border-amber-600/50 rounded-xl p-3.5 flex items-start sm:items-center justify-between gap-3 text-xs text-amber-200">
          <div className="flex items-start sm:items-center gap-2.5">
            <div className="p-2 rounded-lg bg-amber-500/20 text-amber-400 shrink-0">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div>
              <span className="font-bold uppercase tracking-wider text-amber-300 block sm:inline">
                Governance Threshold Warning:
              </span>{' '}
              <span>
                {stateDataList.filter((s) => s.exceedsThreshold).map((s) => `${s.name} (${s.percentage.toFixed(1)}%)`).join(', ')}{' '}
                exceeds the authorized single-state concentration ceiling of {governanceThreshold}%.{' '}
                {capitalMetric === 'units'
                  ? `${Math.round(totalExcessCapital).toLocaleString()} units are in excess of policy guidelines.`
                  : `${formatCurrency(totalExcessCapital)} in capital allocation exceeds policy limits.`}
              </span>
            </div>
          </div>
          <button
            onClick={() => {
              const firstBreached = stateDataList.find((s) => s.exceedsThreshold);
              if (firstBreached) setSelectedStateCode(firstBreached.state);
            }}
            className="px-3 py-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 font-semibold border border-amber-500/40 shrink-0 transition-colors flex items-center gap-1"
          >
            <span>Review Breach</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Main Treemap Visualization Area */}
      <div className="space-y-2">
        <div className="flex items-center justify-between text-xs text-slate-400 px-1">
          <div className="flex items-center gap-2">
            <span className="font-semibold text-white uppercase tracking-wider text-[11px] flex items-center gap-1.5">
              <Layers className="w-3.5 h-3.5 text-emerald-400" />
              <span>Capital Allocation Treemap</span>
            </span>
            <span className="text-[11px] text-slate-400">
              (Tile area proportional to {metricLabel})
            </span>
          </div>
          <div className="flex items-center gap-3 text-[11px]">
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm bg-emerald-500/80 border border-emerald-400"></span>
              <span>Compliant (&le; {governanceThreshold}%)</span>
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm bg-amber-500/80 border border-amber-300 animate-pulse"></span>
              <span className="text-amber-300 font-semibold">Exceeds Cap (&gt; {governanceThreshold}%)</span>
            </span>
          </div>
        </div>

        {/* Treemap Container */}
        <div className="min-h-[440px] sm:min-h-[480px] w-full relative bg-slate-950 rounded-xl overflow-hidden border border-slate-800 p-2 shadow-inner">
          {treemapNodes.length === 0 ? (
            <div className="absolute inset-0 flex items-center justify-center text-slate-500 text-sm">
              No active transactions meet current filters.
            </div>
          ) : (
            treemapNodes.map((node) => {
              const isSelected = activeSelectedState?.state === node.state;
              const isExceeded = node.exceedsThreshold;

              // Nested deals in this state (to render inside the tile if space permits)
              const dealsCount = node.deals.length;

              return (
                <div
                  key={node.state}
                  onClick={() => setSelectedStateCode(node.state)}
                  style={{
                    left: `${node.rect.x}%`,
                    top: `${node.rect.y}%`,
                    width: `${node.rect.w}%`,
                    height: `${node.rect.h}%`,
                    padding: '4px',
                  }}
                  className={`absolute transition-all duration-300 cursor-pointer group`}
                >
                  <div
                    className={`h-full w-full rounded-lg p-3 sm:p-4 flex flex-col justify-between overflow-hidden relative transition-all duration-200 border ${
                      isExceeded
                        ? isSelected
                          ? 'bg-amber-950/60 border-amber-400 ring-2 ring-amber-500/50 shadow-lg shadow-amber-950/50'
                          : 'bg-amber-950/40 border-amber-500/80 hover:border-amber-400 hover:bg-amber-950/50 shadow-md shadow-amber-950/40'
                        : isSelected
                        ? 'bg-slate-900 border-emerald-400 ring-2 ring-emerald-500/40 shadow-lg'
                        : 'bg-slate-900/90 border-slate-700/80 hover:border-emerald-500/60 hover:bg-slate-850'
                    }`}
                  >
                    {/* Subtle hatched overlay for over-threshold states */}
                    {isExceeded && (
                      <div
                        className="absolute inset-0 opacity-10 pointer-events-none"
                        style={{
                          backgroundImage:
                            'repeating-linear-gradient(45deg, #f59e0b 0, #f59e0b 2px, transparent 0, transparent 8px)',
                        }}
                      />
                    )}

                    {/* Top Tile Row: State Code, Name, Badges */}
                    <div className="relative z-10 space-y-1">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span
                            className={`px-2 py-0.5 rounded font-mono font-bold text-xs uppercase ${
                              isExceeded
                                ? 'bg-amber-500 text-slate-950 font-black'
                                : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                            }`}
                          >
                            {node.state}
                          </span>
                          <div>
                            <span className="font-bold text-white text-sm sm:text-base leading-tight block truncate">
                              {node.name}
                            </span>
                            <span className="text-[10px] text-slate-400 block truncate hidden xs:block">
                              {node.metroArea}
                            </span>
                          </div>
                        </div>

                        {/* Status Warning Pill */}
                        {isExceeded ? (
                          <div className="px-2 py-0.5 rounded-full bg-amber-500/20 border border-amber-500/60 text-amber-300 text-[10px] font-bold flex items-center gap-1 shrink-0 animate-pulse">
                            <AlertTriangle className="w-3 h-3 text-amber-400" />
                            <span>+{node.overagePct.toFixed(1)}% OVER CAP</span>
                          </div>
                        ) : (
                          <div className="px-2 py-0.5 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-[10px] font-medium flex items-center gap-1 shrink-0">
                            <CheckCircle2 className="w-3 h-3 text-emerald-400" />
                            <span>COMPLIANT</span>
                          </div>
                        )}
                      </div>

                      {/* Main Metric Figure */}
                      <div className="pt-1 flex items-baseline justify-between gap-2">
                        <span className="text-base sm:text-xl font-mono font-bold text-white tabular-nums">
                          {formatMetricDisplay(node.metricValue, capitalMetric)}
                        </span>
                        <div className="text-right">
                          <span
                            className={`font-mono text-sm sm:text-base font-extrabold tabular-nums ${
                              isExceeded ? 'text-amber-400' : 'text-emerald-400'
                            }`}
                          >
                            {node.percentage.toFixed(1)}%
                          </span>
                          <span className="text-[10px] text-slate-400 block">of portfolio</span>
                        </div>
                      </div>

                      {/* Governance Cap Comparison Indicator */}
                      <div className="space-y-1 pt-1">
                        <div className="flex items-center justify-between text-[10px] text-slate-400 font-mono">
                          <span>Governance Limit: {governanceThreshold}%</span>
                          <span className={isExceeded ? 'text-amber-400 font-semibold' : 'text-slate-400'}>
                            {isExceeded
                              ? `${formatCompactCurrency(node.excessCapital)} excess`
                              : `${(governanceThreshold - node.percentage).toFixed(1)}% buffer`}
                          </span>
                        </div>
                        {/* Progress Bar with Threshold Marker */}
                        <div className="relative w-full bg-slate-950 rounded-full h-1.5 overflow-visible border border-slate-800">
                          <div
                            className={`h-1.5 rounded-full transition-all duration-300 ${
                              isExceeded ? 'bg-amber-500' : 'bg-emerald-500'
                            }`}
                            style={{ width: `${Math.min(100, (node.percentage / Math.max(100, governanceThreshold * 1.5)) * 100)}%` }}
                          />
                          {/* Marker line for governance threshold */}
                          <div
                            className="absolute top-[-3px] bottom-[-3px] w-0.5 bg-rose-400 z-10 shadow"
                            style={{
                              left: `${(governanceThreshold / Math.max(100, governanceThreshold * 1.5)) * 100}%`,
                            }}
                            title={`Governance Policy Limit: ${governanceThreshold}%`}
                          />
                        </div>
                      </div>
                    </div>

                    {/* Bottom Area: Deal Chips / Micro-Details if Tile has room */}
                    <div className="relative z-10 pt-2 border-t border-slate-800/80 mt-auto text-[11px] space-y-1.5">
                      <div className="flex items-center justify-between text-slate-400 text-[10px]">
                        <span>{dealsCount} Active Transaction{dealsCount > 1 ? 's' : ''} ({node.totalUnits} units)</span>
                        <span className="text-emerald-400 font-medium group-hover:underline flex items-center gap-0.5">
                          <span>Inspect</span>
                          <ArrowUpRight className="w-3 h-3" />
                        </span>
                      </div>

                      {/* Mini deal chips if height allows */}
                      {node.rect.h > 35 && (
                        <div className="flex flex-wrap gap-1 max-h-16 overflow-hidden">
                          {node.deals.slice(0, 3).map((d) => (
                            <span
                              key={d.id}
                              onClick={(e) => {
                                e.stopPropagation();
                                onSelectDeal(d);
                              }}
                              className="px-1.5 py-0.5 rounded bg-slate-950/80 hover:bg-emerald-950 hover:text-emerald-300 border border-slate-800 hover:border-emerald-700 text-[10px] text-slate-300 truncate max-w-[150px] transition-colors"
                              title={`${d.name} (${d.city}, ${d.state}) · Click to open`}
                            >
                              {d.name}
                            </span>
                          ))}
                          {node.deals.length > 3 && (
                            <span className="px-1 py-0.5 text-[10px] text-slate-500 font-mono">
                              +{node.deals.length - 3} more
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Selected State Drill-Down & Institutional Governance Panel */}
      {activeSelectedState && (
        <div className="bg-slate-950 rounded-xl p-4 sm:p-5 border border-slate-800 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-800">
            <div className="flex items-center gap-3">
              <span className="w-10 h-10 rounded-xl bg-slate-900 border border-slate-700 flex items-center justify-center font-mono font-bold text-white text-base">
                {activeSelectedState.state}
              </span>
              <div>
                <div className="flex items-center gap-2">
                  <h4 className="text-base font-bold text-white">
                    {activeSelectedState.name} Regional Exposure Profile
                  </h4>
                  {activeSelectedState.exceedsThreshold ? (
                    <span className="px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-500/40 text-[10px] font-bold flex items-center gap-1">
                      <AlertTriangle className="w-3 h-3" />
                      <span>EXCEEDS POLICY LIMIT (+{activeSelectedState.overagePct.toFixed(1)}%)</span>
                    </span>
                  ) : (
                    <span className="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 text-[10px] font-medium flex items-center gap-1">
                      <CheckCircle2 className="w-3 h-3" />
                      <span>WITHIN GOVERNANCE CAP</span>
                    </span>
                  )}
                </div>
                <span className="text-xs text-slate-400">
                  Overseeing Agency: <strong className="text-slate-200">{activeSelectedState.regulatoryProfile.agency}</strong> · {activeSelectedState.regulatoryProfile.programFocus}
                </span>
              </div>
            </div>

            {/* Quick Metrics Breakdown */}
            <div className="flex items-center gap-4 bg-slate-900 px-3 py-2 rounded-lg border border-slate-800 text-xs font-mono">
              <div>
                <span className="text-[10px] text-slate-400 block">State Allocation</span>
                <span className="font-bold text-white">{activeSelectedState.percentage.toFixed(1)}%</span>
              </div>
              <div className="h-6 w-px bg-slate-800" />
              <div>
                <span className="text-[10px] text-slate-400 block">Total TDC</span>
                <span className="font-bold text-emerald-400">{formatCompactCurrency(activeSelectedState.totalTdc)}</span>
              </div>
              <div className="h-6 w-px bg-slate-800" />
              <div>
                <span className="text-[10px] text-slate-400 block">Predev At Risk</span>
                <span className="font-bold text-amber-400">{formatCompactCurrency(activeSelectedState.totalPredev)}</span>
              </div>
              <div className="h-6 w-px bg-slate-800" />
              <div>
                <span className="text-[10px] text-slate-400 block">Homes Underwritten</span>
                <span className="font-bold text-white">{activeSelectedState.totalUnits} u</span>
              </div>
            </div>
          </div>

          {/* Deals Table in this State */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span className="font-semibold text-slate-300 uppercase tracking-wider text-[11px]">
                Active Transactions in {activeSelectedState.name} ({activeSelectedState.deals.length})
              </span>
              <span className="text-[11px] text-slate-400">
                Click any deal to open underwritten model & diligence ledger
              </span>
            </div>

            <div className="overflow-x-auto rounded-lg border border-slate-800">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-900 text-slate-400 border-b border-slate-800 text-[11px]">
                    <th className="p-2.5 font-semibold">Deal Name</th>
                    <th className="p-2.5 font-semibold">City / Location</th>
                    <th className="p-2.5 font-semibold">Stage</th>
                    <th className="p-2.5 font-semibold text-right">Units</th>
                    <th className="p-2.5 font-semibold text-right">Total Dev Cost (TDC)</th>
                    <th className="p-2.5 font-semibold text-right">Predev at Risk</th>
                    <th className="p-2.5 font-semibold text-right">KGDG Dev Fee</th>
                    <th className="p-2.5 font-semibold text-center">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/80 bg-slate-950/60">
                  {activeSelectedState.deals.map((deal) => {
                    const tdc = calculateTotalUses(deal.sourcesAndUses);
                    const fee = deal.kgdgEconomics.totalDeveloperFee * (deal.kgdgEconomics.kgdgSharePercent / 100);
                    return (
                      <tr
                        key={deal.id}
                        onClick={() => onSelectDeal(deal)}
                        className="hover:bg-slate-900/80 cursor-pointer transition-colors group"
                      >
                        <td className="p-2.5 font-medium text-white group-hover:text-emerald-300 flex items-center gap-1.5">
                          <Building2 className="w-3.5 h-3.5 text-slate-400 group-hover:text-emerald-400 shrink-0" />
                          <span className="truncate max-w-[200px]">{deal.name}</span>
                        </td>
                        <td className="p-2.5 text-slate-300">
                          {deal.city}, {deal.state}
                        </td>
                        <td className="p-2.5">
                          <span className="px-2 py-0.5 rounded text-[10px] font-mono uppercase bg-slate-900 border border-slate-700 text-slate-300">
                            {deal.stage.replace('_', ' ')}
                          </span>
                        </td>
                        <td className="p-2.5 text-right font-mono text-slate-300 tabular-nums">
                          {deal.feasibility.underwrittenYield} u
                        </td>
                        <td className="p-2.5 text-right font-mono text-white font-medium tabular-nums">
                          {formatCurrency(tdc)}
                        </td>
                        <td className="p-2.5 text-right font-mono text-amber-400 tabular-nums">
                          {formatCurrency(deal.kgdgEconomics.predevelopmentExposure)}
                        </td>
                        <td className="p-2.5 text-right font-mono text-emerald-400 font-semibold tabular-nums">
                          {formatCurrency(fee)}
                        </td>
                        <td className="p-2.5 text-center">
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              onSelectDeal(deal);
                            }}
                            className="p-1 rounded bg-slate-900 hover:bg-emerald-600 text-slate-300 hover:text-white transition-colors"
                            title="Inspect Deal"
                          >
                            <ArrowUpRight className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Regional Risk & Governance Policy Mitigation Directives */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2">
            <div className="bg-slate-900/80 p-3.5 rounded-lg border border-slate-800 space-y-2">
              <span className="text-[11px] font-semibold text-rose-300 uppercase tracking-wider flex items-center gap-1.5">
                <AlertTriangle className="w-3.5 h-3.5 text-rose-400" />
                <span>Regional Risk Drivers ({activeSelectedState.name})</span>
              </span>
              <ul className="space-y-1.5 text-xs text-slate-300">
                {activeSelectedState.regulatoryProfile.keyRisks.map((risk, idx) => (
                  <li key={idx} className="flex items-start gap-1.5">
                    <span className="text-rose-400 font-mono font-bold text-[10px] mt-0.5">&bull;</span>
                    <span>{risk}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="bg-slate-900/80 p-3.5 rounded-lg border border-slate-800 space-y-2">
              <span className="text-[11px] font-semibold text-emerald-300 uppercase tracking-wider flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                <span>Institutional Governance Mitigation Directives</span>
              </span>
              <ul className="space-y-1.5 text-xs text-slate-300">
                {activeSelectedState.regulatoryProfile.mitigationActions.map((action, idx) => (
                  <li key={idx} className="flex items-start gap-1.5">
                    <span className="text-emerald-400 font-mono font-bold text-[10px] mt-0.5">&bull;</span>
                    <span>{action}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      )}

      {/* Comparative State Exposure Ledger */}
      <div className="space-y-2 pt-2 border-t border-slate-800">
        <div className="flex items-center justify-between text-xs text-slate-400">
          <span className="font-semibold text-white uppercase tracking-wider text-[11px]">
            Portfolio Geographic Allocation Ledger
          </span>
          <span className="text-[11px] text-slate-400">
            Current Policy Ceiling: <strong className="text-white font-mono">{governanceThreshold}.0%</strong>
          </span>
        </div>

        <div className="overflow-x-auto rounded-lg border border-slate-800">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-slate-950 text-slate-400 border-b border-slate-800 text-[11px]">
                <th className="p-2.5 font-semibold">State / Region</th>
                <th className="p-2.5 font-semibold text-right">Active Deals</th>
                <th className="p-2.5 font-semibold text-right">Pipeline Units</th>
                <th className="p-2.5 font-semibold text-right">{metricLabel}</th>
                <th className="p-2.5 font-semibold text-right">Portfolio Share</th>
                <th className="p-2.5 font-semibold text-left pl-6">Policy Limit vs Actual</th>
                <th className="p-2.5 font-semibold text-center">Status</th>
                <th className="p-2.5 font-semibold text-right">Overage / Buffer</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/80 bg-slate-900/40">
              {stateDataList.map((st) => (
                <tr
                  key={st.state}
                  onClick={() => setSelectedStateCode(st.state)}
                  className={`hover:bg-slate-850 cursor-pointer transition-colors ${
                    activeSelectedState?.state === st.state ? 'bg-slate-850/80' : ''
                  }`}
                >
                  <td className="p-2.5 font-semibold text-white flex items-center gap-2">
                    <span className="px-1.5 py-0.5 rounded font-mono text-[10px] font-bold bg-slate-800 text-slate-200">
                      {st.state}
                    </span>
                    <span>{st.name}</span>
                  </td>
                  <td className="p-2.5 text-right font-mono text-slate-300 tabular-nums">
                    {st.deals.length}
                  </td>
                  <td className="p-2.5 text-right font-mono text-slate-300 tabular-nums">
                    {st.totalUnits} u
                  </td>
                  <td className="p-2.5 text-right font-mono font-bold text-white tabular-nums">
                    {formatMetricDisplay(st.metricValue, capitalMetric)}
                  </td>
                  <td className="p-2.5 text-right font-mono font-bold tabular-nums">
                    <span className={st.exceedsThreshold ? 'text-amber-400' : 'text-emerald-400'}>
                      {st.percentage.toFixed(1)}%
                    </span>
                  </td>
                  <td className="p-2.5 pl-6 min-w-[140px]">
                    <div className="relative w-full bg-slate-950 rounded-full h-2 overflow-visible border border-slate-800">
                      <div
                        className={`h-2 rounded-full ${
                          st.exceedsThreshold ? 'bg-amber-500' : 'bg-emerald-500'
                        }`}
                        style={{ width: `${Math.min(100, (st.percentage / Math.max(100, governanceThreshold * 1.5)) * 100)}%` }}
                      />
                      <div
                        className="absolute top-[-3px] bottom-[-3px] w-0.5 bg-rose-400 z-10"
                        style={{
                          left: `${(governanceThreshold / Math.max(100, governanceThreshold * 1.5)) * 100}%`,
                        }}
                      />
                    </div>
                  </td>
                  <td className="p-2.5 text-center">
                    {st.exceedsThreshold ? (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/20 text-amber-300 border border-amber-500/40">
                        EXCEEDS CAP
                      </span>
                    ) : (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-emerald-500/20 text-emerald-300 border border-emerald-500/40">
                        COMPLIANT
                      </span>
                    )}
                  </td>
                  <td className="p-2.5 text-right font-mono text-xs tabular-nums">
                    {st.exceedsThreshold ? (
                      <span className="text-amber-400 font-semibold">
                        +{st.overagePct.toFixed(1)}% ({formatCompactCurrency(st.excessCapital)})
                      </span>
                    ) : (
                      <span className="text-slate-400">
                        -{(governanceThreshold - st.percentage).toFixed(1)}% buffer
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
