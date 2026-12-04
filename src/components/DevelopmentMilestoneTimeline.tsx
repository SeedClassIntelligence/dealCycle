import React, { useState, useMemo } from 'react';
import { Deal, MilestoneItem } from '../types';
import { calculateTotalUses, formatCurrency, formatCompactCurrency } from '../utils/underwritingCalculators';
import { InfoTooltip } from './InfoTooltip';
import {
  Calendar,
  DollarSign,
  TrendingUp,
  AlertCircle,
  CheckCircle2,
  Clock,
  ArrowRight,
  ExternalLink,
  ChevronRight,
  Filter,
  Flag,
  HardHat,
  Landmark,
  Layers,
  Sparkles
} from 'lucide-react';

interface DevelopmentMilestoneTimelineProps {
  deals: Deal[];
  onSelectDeal: (deal: Deal) => void;
}

type TimelineCategoryFilter = 'all' | 'closings' | 'construction' | 'pis' | 'diligence';
type HorizonFilter = '12m' | 'all';
type ViewMode = 'swimlanes' | 'capital_flow';

interface EnrichedMilestone {
  deal: Deal;
  milestone: MilestoneItem;
  date: Date;
  dateString: string;
  quarterKey: string;
  category: 'closing' | 'construction_start' | 'construction_mid' | 'pis' | 'diligence' | 'other';
  capitalEvent: {
    type: 'sponsor_equity' | 'fee_receipt' | 'reimbursement' | 'predev_draw' | 'milestone_inspection';
    outlay: number; // Cash needed from KGDG
    inflow: number; // Cash received by KGDG (fees, reimbursements)
    netImpact: number; // Inflow - Outlay
    description: string;
  };
}

// Helper to categorize milestones
function categorizeMilestone(name: string): EnrichedMilestone['category'] {
  const n = name.toLowerCase();
  if (n.includes('closing') || n.includes('equity admission') || n.includes('loan document') || n.includes('syndication')) {
    return 'closing';
  }
  if (n.includes('construction start') || n.includes('groundbreaking') || n.includes('clearing') || n.includes('excavation') || n.includes('foundation pour')) {
    return 'construction_start';
  }
  if (n.includes('50%') || n.includes('framing') || n.includes('superstructure') || n.includes('rough-in')) {
    return 'construction_mid';
  }
  if (n.includes('placed-in-service') || n.includes('placed in service') || n.includes('pis') || n.includes('completion') || n.includes('certificate of occupancy')) {
    return 'pis';
  }
  if (n.includes('diligence') || n.includes('rezoning') || n.includes('grant') || n.includes('bond') || n.includes('vote') || n.includes('loi') || n.includes('site control')) {
    return 'diligence';
  }
  return 'other';
}

// Helper to determine specific capital deployment impact of a milestone
function deriveMilestoneCapitalImpact(deal: Deal, category: EnrichedMilestone['category'], milestoneName: string) {
  const n = milestoneName.toLowerCase();
  const share = deal.kgdgEconomics.kgdgSharePercent / 100;

  if (category === 'closing') {
    const cashFeeClosing = deal.kgdgEconomics.cashDeveloperFeeAtClosing * share;
    const sponsorEquity = deal.kgdgEconomics.sponsorEquityRequirement;
    const predevReimbursement = deal.kgdgEconomics.recoverableExposure;
    return {
      type: 'sponsor_equity' as const,
      outlay: sponsorEquity,
      inflow: cashFeeClosing + predevReimbursement,
      netImpact: (cashFeeClosing + predevReimbursement) - sponsorEquity,
      description: `Closing distribution: +${formatCompactCurrency(cashFeeClosing)} 30% cash fee & +${formatCompactCurrency(predevReimbursement)} predev reimbursement against -${formatCompactCurrency(sponsorEquity)} sponsor equity injection.`,
    };
  }

  if (category === 'construction_start') {
    return {
      type: 'milestone_inspection' as const,
      outlay: 0,
      inflow: 0,
      netImpact: 0,
      description: `GMP construction contract mobilization. Initial loan draw activates construction lender escrow.`,
    };
  }

  if (category === 'construction_mid') {
    const cashFee50 = deal.kgdgEconomics.cashDeveloperFeeAt50Percent * share;
    return {
      type: 'fee_receipt' as const,
      outlay: 0,
      inflow: cashFee50,
      netImpact: cashFee50,
      description: `50% Construction milestone: +${formatCompactCurrency(cashFee50)} (25% developer fee installment released from loan escrow).`,
    };
  }

  if (category === 'pis') {
    const cashFeePIS = deal.kgdgEconomics.cashDeveloperFeeAtPIS * share;
    return {
      type: 'fee_receipt' as const,
      outlay: 0,
      inflow: cashFeePIS,
      netImpact: cashFeePIS,
      description: `Placed-in-Service milestone: +${formatCompactCurrency(cashFeePIS)} final developer fee cash installment & conversion to permanent financing.`,
    };
  }

  if (n.includes('diligence') || n.includes('loi') || n.includes('rezoning')) {
    const predevDraw = Math.round(deal.kgdgEconomics.predevelopmentExposure * 0.25);
    return {
      type: 'predev_draw' as const,
      outlay: predevDraw,
      inflow: 0,
      netImpact: -predevDraw,
      description: `Due diligence & entitlement gate: ~${formatCompactCurrency(predevDraw)} predevelopment soft costs draw.`,
    };
  }

  return {
    type: 'milestone_inspection' as const,
    outlay: 0,
    inflow: 0,
    netImpact: 0,
    description: `Statutory compliance & entitlement approval gate.`,
  };
}

export const DevelopmentMilestoneTimeline: React.FC<DevelopmentMilestoneTimelineProps> = ({
  deals,
  onSelectDeal,
}) => {
  const [categoryFilter, setCategoryFilter] = useState<TimelineCategoryFilter>('all');
  const [horizonFilter, setHorizonFilter] = useState<HorizonFilter>('all');
  const [viewMode, setViewMode] = useState<ViewMode>('swimlanes');
  const [selectedMilestone, setSelectedMilestone] = useState<EnrichedMilestone | null>(null);

  // Active deals only
  const activeDeals = useMemo(() => {
    return deals.filter((d) => !['declined', 'no_go', 'completed'].includes(d.stage));
  }, [deals]);

  // Current baseline date (October 2026)
  const currentDate = useMemo(() => new Date('2026-10-08T00:00:00'), []);

  // Collect and enrich all milestones across active deals
  const allMilestones: EnrichedMilestone[] = useMemo(() => {
    const list: EnrichedMilestone[] = [];

    activeDeals.forEach((deal) => {
      // Use existing deal milestones
      let dealMilestones = [...deal.milestones];

      // If deal doesn't have a formal closing milestone, ensure targetClosingDate is represented
      const hasClosing = dealMilestones.some((m) => m.name.toLowerCase().includes('closing'));
      if (!hasClosing && deal.targetClosingDate) {
        dealMilestones.push({
          id: `derived-closing-${deal.id}`,
          name: 'Target Financial Closing & Loan Execution',
          targetDate: deal.targetClosingDate,
          status: 'Pending',
        });
      }

      dealMilestones.forEach((m) => {
        const date = new Date(m.targetDate);
        if (isNaN(date.getTime())) return;

        const q = `Q${Math.floor(date.getMonth() / 3) + 1} ${date.getFullYear()}`;
        const cat = categorizeMilestone(m.name);
        const capitalEvent = deriveMilestoneCapitalImpact(deal, cat, m.name);

        list.push({
          deal,
          milestone: m,
          date,
          dateString: m.targetDate,
          quarterKey: q,
          category: cat,
          capitalEvent,
        });
      });
    });

    // Sort chronologically
    return list.sort((a, b) => a.date.getTime() - b.date.getTime());
  }, [activeDeals]);

  // Filtered milestones based on category & horizon
  const filteredMilestones = useMemo(() => {
    const horizonCutoff = horizonFilter === '12m' 
      ? new Date('2027-10-31T23:59:59')
      : new Date('2029-12-31T23:59:59');

    return allMilestones.filter((item) => {
      // Horizon filter
      if (item.date > horizonCutoff) return false;

      // Category filter
      if (categoryFilter === 'all') return true;
      if (categoryFilter === 'closings') return item.category === 'closing';
      if (categoryFilter === 'construction') return item.category === 'construction_start' || item.category === 'construction_mid';
      if (categoryFilter === 'pis') return item.category === 'pis';
      if (categoryFilter === 'diligence') return item.category === 'diligence';
      return true;
    });
  }, [allMilestones, categoryFilter, horizonFilter]);

  // Define timeline quarters
  const timelineQuarters = useMemo(() => {
    if (horizonFilter === '12m') {
      return ['Q3 2026', 'Q4 2026', 'Q1 2027', 'Q2 2027', 'Q3 2027', 'Q4 2027'];
    }
    return [
      'Q3 2026', 'Q4 2026', 
      'Q1 2027', 'Q2 2027', 'Q3 2027', 'Q4 2027', 
      'Q1 2028', 'Q2 2028', 'Q3 2028', 'Q4 2028',
      'Q1 2029', 'Q2 2029'
    ];
  }, [horizonFilter]);

  // Aggregate quarterly capital deployment metrics
  const quarterlyCapitalSummary = useMemo(() => {
    const summary: {
      [qKey: string]: {
        outlay: number;
        inflow: number;
        net: number;
        closingsCount: number;
        dealsActive: Set<string>;
      };
    } = {};

    timelineQuarters.forEach((q) => {
      summary[q] = { outlay: 0, inflow: 0, net: 0, closingsCount: 0, dealsActive: new Set() };
    });

    allMilestones.forEach((item) => {
      if (summary[item.quarterKey]) {
        summary[item.quarterKey].outlay += item.capitalEvent.outlay;
        summary[item.quarterKey].inflow += item.capitalEvent.inflow;
        summary[item.quarterKey].net += item.capitalEvent.netImpact;
        summary[item.quarterKey].dealsActive.add(item.deal.name);
        if (item.category === 'closing') {
          summary[item.quarterKey].closingsCount += 1;
        }
      }
    });

    return summary;
  }, [allMilestones, timelineQuarters]);

  // Overall KPI aggregates
  const totalNext12mOutlay = useMemo(() => {
    const cut = new Date('2027-10-31T23:59:59');
    return allMilestones
      .filter((m) => m.date <= cut)
      .reduce((sum, m) => sum + m.capitalEvent.outlay, 0);
  }, [allMilestones]);

  const totalNext12mInflow = useMemo(() => {
    const cut = new Date('2027-10-31T23:59:59');
    return allMilestones
      .filter((m) => m.date <= cut)
      .reduce((sum, m) => sum + m.capitalEvent.inflow, 0);
  }, [allMilestones]);

  const upcomingClosingsCount = useMemo(() => {
    const cut = new Date('2027-10-31T23:59:59');
    return allMilestones.filter((m) => m.category === 'closing' && m.date <= cut).length;
  }, [allMilestones]);

  // Helper for timeline position calculation (0% to 100%)
  const startDateMs = new Date('2026-07-01').getTime();
  const endDateMs = horizonFilter === '12m' 
    ? new Date('2027-12-31').getTime() 
    : new Date('2029-06-30').getTime();
  const totalTimespan = endDateMs - startDateMs;

  const getPositionPercent = (date: Date): number => {
    const pos = ((date.getTime() - startDateMs) / totalTimespan) * 100;
    return Math.max(1, Math.min(99, pos));
  };

  const currentDatePos = getPositionPercent(currentDate);

  // Milestone styling mapping
  const getMilestoneVisuals = (cat: EnrichedMilestone['category'], status: MilestoneItem['status']) => {
    switch (cat) {
      case 'closing':
        return {
          icon: Landmark,
          bgClass: 'bg-amber-500 text-slate-950 shadow-md ring-2 ring-amber-400/50',
          borderClass: 'border-amber-400',
          tagClass: 'text-amber-300 font-bold',
          badge: 'Financial Closing',
          dotColor: '#f59e0b',
        };
      case 'construction_start':
        return {
          icon: HardHat,
          bgClass: 'bg-emerald-500 text-slate-950 ring-2 ring-emerald-400/40',
          borderClass: 'border-emerald-400',
          tagClass: 'text-emerald-300',
          badge: 'Construction Start',
          dotColor: '#10b981',
        };
      case 'construction_mid':
        return {
          icon: TrendingUp,
          bgClass: 'bg-sky-500 text-slate-950 ring-2 ring-sky-400/40',
          borderClass: 'border-sky-400',
          tagClass: 'text-sky-300',
          badge: '50% Construction Draw',
          dotColor: '#0ea5e9',
        };
      case 'pis':
        return {
          icon: Flag,
          bgClass: 'bg-purple-500 text-slate-950 ring-2 ring-purple-400/50',
          borderClass: 'border-purple-400',
          tagClass: 'text-purple-300 font-bold',
          badge: 'Placed-in-Service (PIS)',
          dotColor: '#a855f7',
        };
      case 'diligence':
      default:
        return {
          icon: CheckCircle2,
          bgClass: 'bg-slate-700 text-slate-200 border border-slate-600',
          borderClass: 'border-slate-600',
          tagClass: 'text-slate-300',
          badge: 'Diligence Gate',
          dotColor: '#94a3b8',
        };
    }
  };

  return (
    <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 sm:p-6 space-y-5">
      {/* Header and Controls */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-slate-800">
        <div>
          <div className="flex items-center gap-2">
            <h3 className="text-sm sm:text-base font-semibold text-white tracking-tight flex items-center gap-2">
              <Calendar className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>Enterprise Milestone Timeline & Capital Deployment Horizon</span>
            </h3>
            <InfoTooltip
              title="Milestone Capital Deployment Schedule"
              content="Tracks critical development milestones (financial closing, construction groundbreaking, 50% construction draw, placed-in-service) to forecast liquidity calls, sponsor equity deployment, and quarterly developer fee cash realization."
              badge="Milestone Liquidity"
              position="bottom-left"
            />
          </div>
          <p className="text-xs text-slate-400 mt-1 max-w-3xl">
            Forecasts when corporate equity must be deployed to loan closings, and when milestone cash developer fees and predevelopment reimbursements flow back into KGDG accounts.
          </p>
        </div>

        {/* View Mode & Filter Controls */}
        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {/* Horizon Selector */}
          <div className="flex items-center bg-slate-950 p-1 rounded-lg border border-slate-800 text-xs">
            <button
              type="button"
              onClick={() => setHorizonFilter('12m')}
              className={`px-2.5 py-1.5 rounded-md font-medium transition-colors whitespace-nowrap ${
                horizonFilter === '12m'
                  ? 'bg-emerald-500/20 text-emerald-300 font-semibold border border-emerald-500/40'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Next 12 Mos (2026–27)
            </button>
            <button
              type="button"
              onClick={() => setHorizonFilter('all')}
              className={`px-2.5 py-1.5 rounded-md font-medium transition-colors whitespace-nowrap ${
                horizonFilter === 'all'
                  ? 'bg-emerald-500/20 text-emerald-300 font-semibold border border-emerald-500/40'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Full Cycle (2026–29)
            </button>
          </div>

          {/* View Mode Toggle */}
          <div className="flex items-center bg-slate-950 p-1 rounded-lg border border-slate-800 text-xs">
            <button
              type="button"
              onClick={() => setViewMode('swimlanes')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md font-medium transition-colors whitespace-nowrap ${
                viewMode === 'swimlanes'
                  ? 'bg-slate-800 text-white shadow-sm'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              <span>Deal Swimlanes</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('capital_flow')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md font-medium transition-colors whitespace-nowrap ${
                viewMode === 'capital_flow'
                  ? 'bg-slate-800 text-white shadow-sm'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <TrendingUp className="w-3.5 h-3.5" />
              <span>Quarterly Cash Flow</span>
            </button>
          </div>
        </div>
      </div>

      {/* High-Level Milestone & Capital Overview Banner */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-slate-950/80 p-3.5 rounded-lg border border-slate-800 text-xs">
        <div>
          <span className="text-[11px] text-slate-400 block">Upcoming Closings (12M)</span>
          <span className="text-base sm:text-lg font-bold font-mono tabular-nums text-amber-400 mt-0.5 block">
            {upcomingClosingsCount} Transactions
          </span>
          <span className="text-[10px] text-slate-400 block mt-0.5">Q1 2027 through Q4 2027</span>
        </div>

        <div>
          <span className="text-[11px] text-slate-400 block">Required Sponsor Equity</span>
          <span className="text-base sm:text-lg font-bold font-mono tabular-nums text-rose-400 mt-0.5 block">
            {formatCurrency(totalNext12mOutlay)}
          </span>
          <span className="text-[10px] text-slate-400 block mt-0.5">Corporate cash deployment</span>
        </div>

        <div>
          <span className="text-[11px] text-slate-400 block">Closing Cash Fees & Payoffs</span>
          <span className="text-base sm:text-lg font-bold font-mono tabular-nums text-emerald-400 mt-0.5 block">
            {formatCurrency(totalNext12mInflow)}
          </span>
          <span className="text-[10px] text-slate-400 block mt-0.5">30% fee + predev reimbursements</span>
        </div>

        <div>
          <span className="text-[11px] text-slate-400 block">Net Liquidity Surplus (12M)</span>
          <span className="text-base sm:text-lg font-bold font-mono tabular-nums text-sky-400 mt-0.5 block">
            +{formatCurrency(totalNext12mInflow - totalNext12mOutlay)}
          </span>
          <span className="text-[10px] text-slate-400 block mt-0.5">Revolving surplus to fund next pipeline</span>
        </div>
      </div>

      {/* Category Filter Bar */}
      <div className="flex items-center justify-between flex-wrap gap-2 text-xs">
        <div className="flex items-center gap-1.5 text-slate-400">
          <Filter className="w-3.5 h-3.5 text-slate-400" />
          <span>Milestone Focus:</span>
          <div className="flex items-center gap-1 flex-wrap">
            {[
              { id: 'all', label: 'All Milestones' },
              { id: 'closings', label: 'Financial Closings' },
              { id: 'construction', label: 'Construction Starts & 50%' },
              { id: 'pis', label: 'Placed-in-Service (PIS)' },
              { id: 'diligence', label: 'Diligence & Entitlement' },
            ].map((btn) => (
              <button
                key={btn.id}
                type="button"
                onClick={() => setCategoryFilter(btn.id as TimelineCategoryFilter)}
                className={`px-2.5 py-1 rounded text-xs transition-colors ${
                  categoryFilter === btn.id
                    ? 'bg-emerald-500/20 text-emerald-300 font-semibold border border-emerald-500/30'
                    : 'bg-slate-950 text-slate-400 hover:text-white border border-slate-800'
                }`}
              >
                {btn.label}
              </button>
            ))}
          </div>
        </div>

        {/* Legend */}
        <div className="flex items-center gap-3 text-[11px] text-slate-400">
          <span className="flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-full bg-amber-400" /> Closing
          </span>
          <span className="flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-400" /> Start
          </span>
          <span className="flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-full bg-purple-400" /> PIS
          </span>
        </div>
      </div>

      {/* VIEW 1: HORIZONTAL DEAL SWIMLANES */}
      {viewMode === 'swimlanes' && (
        <div className="space-y-4">
          <div className="border border-slate-800 rounded-lg bg-slate-950 overflow-x-auto">
            <div className="min-w-[840px] p-4">
              
              {/* Timeline Header Quarters Axis */}
              <div className="relative mb-6 pb-2 border-b border-slate-800">
                <div className="grid" style={{ gridTemplateColumns: `repeat(${timelineQuarters.length}, minmax(0, 1fr))` }}>
                  {timelineQuarters.map((qKey) => (
                    <div key={qKey} className="text-center font-mono text-[11px] font-semibold text-slate-300 border-r border-slate-800/60 last:border-r-0 py-1">
                      <span>{qKey}</span>
                    </div>
                  ))}
                </div>

                {/* Vertical "Today" Marker Line */}
                <div
                  className="absolute top-0 bottom-[-320px] w-0.5 bg-rose-500/80 z-20 pointer-events-none"
                  style={{ left: `${currentDatePos}%` }}
                >
                  <span className="absolute -top-3 -translate-x-1/2 bg-rose-500 text-slate-950 text-[9px] font-bold px-1.5 py-0.2 rounded-full uppercase tracking-wider">
                    Today
                  </span>
                </div>
              </div>

              {/* Deal Swimlanes */}
              <div className="space-y-5">
                {activeDeals.map((deal) => {
                  const dealMilestones = filteredMilestones.filter((m) => m.deal.id === deal.id);
                  const tdc = calculateTotalUses(deal.sourcesAndUses);
                  const closingDate = deal.targetClosingDate;

                  // Find earliest and latest milestone to draw connector bar
                  const allDealDates = allMilestones.filter((m) => m.deal.id === deal.id).map((m) => m.date.getTime());
                  const minDateMs = allDealDates.length > 0 ? Math.min(...allDealDates) : startDateMs;
                  const maxDateMs = allDealDates.length > 0 ? Math.max(...allDealDates) : endDateMs;
                  const startPct = getPositionPercent(new Date(minDateMs));
                  const endPct = getPositionPercent(new Date(maxDateMs));
                  const barWidth = Math.max(2, endPct - startPct);

                  return (
                    <div key={deal.id} className="group relative pt-1 pb-2">
                      {/* Deal Header Row */}
                      <div className="flex items-center justify-between mb-2">
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => onSelectDeal(deal)}
                            className="font-semibold text-xs text-white hover:text-emerald-400 flex items-center gap-1 transition-colors group-hover:underline text-left"
                          >
                            <span>{deal.name}</span>
                            <ExternalLink className="w-3 h-3 text-emerald-400 opacity-0 group-hover:opacity-100 transition-opacity" />
                          </button>
                          <span className="text-[11px] text-slate-400">· {deal.city}, {deal.state}</span>
                          <span className="text-[11px] text-slate-400 font-mono">· {deal.feasibility.underwrittenYield} Units</span>
                        </div>

                        <div className="flex items-center gap-3 text-[11px] font-mono">
                          <span className="text-slate-400">TDC: <strong className="text-slate-200">{formatCompactCurrency(tdc)}</strong></span>
                          <span className="text-slate-400">Sponsor Eq: <strong className="text-rose-300">{formatCompactCurrency(deal.kgdgEconomics.sponsorEquityRequirement)}</strong></span>
                          <span className="text-slate-400">Net Fee: <strong className="text-emerald-300">{formatCompactCurrency(deal.kgdgEconomics.totalDeveloperFee * (deal.kgdgEconomics.kgdgSharePercent / 100))}</strong></span>
                        </div>
                      </div>

                      {/* Track Container */}
                      <div className="relative h-10 bg-slate-900/60 rounded-lg border border-slate-800/80 overflow-hidden flex items-center">
                        {/* Quarter grid lines */}
                        <div className="absolute inset-0 grid pointer-events-none" style={{ gridTemplateColumns: `repeat(${timelineQuarters.length}, minmax(0, 1fr))` }}>
                          {timelineQuarters.map((qKey) => (
                            <div key={qKey} className="border-r border-slate-800/40 last:border-r-0 h-full" />
                          ))}
                        </div>

                        {/* Connector Progress Line spanning deal active lifecycle */}
                        <div
                          className="absolute h-1.5 rounded-full bg-slate-700/80 group-hover:bg-emerald-500/30 transition-colors"
                          style={{
                            left: `${startPct}%`,
                            width: `${barWidth}%`,
                          }}
                        />

                        {/* Render Milestone Nodes */}
                        {dealMilestones.map((item) => {
                          const leftPct = getPositionPercent(item.date);
                          const visuals = getMilestoneVisuals(item.category, item.milestone.status);
                          const Icon = visuals.icon;
                          const isSelected = selectedMilestone?.milestone.id === item.milestone.id;

                          return (
                            <button
                              key={item.milestone.id}
                              type="button"
                              onClick={() => setSelectedMilestone(isSelected ? null : item)}
                              style={{ left: `${leftPct}%` }}
                              title={`${item.milestone.name} (${item.dateString})`}
                              className={`absolute -translate-x-1/2 flex items-center justify-center p-1.5 rounded-full cursor-pointer transition-all hover:scale-125 z-10 ${visuals.bgClass} ${
                                isSelected ? 'scale-125 ring-4 ring-white' : ''
                              }`}
                            >
                              <Icon className="w-3 h-3" />
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Milestone Details Drawer / Card when a node is clicked */}
          {selectedMilestone && (
            <div className="bg-slate-950 border border-emerald-500/40 rounded-xl p-4 sm:p-5 animate-in fade-in space-y-3">
              <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-800">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: getMilestoneVisuals(selectedMilestone.category, selectedMilestone.milestone.status).dotColor }} />
                    <h4 className="text-sm font-semibold text-white">
                      {selectedMilestone.milestone.name}
                    </h4>
                    <span className="text-xs font-mono font-medium text-emerald-400">
                      ({selectedMilestone.dateString})
                    </span>
                  </div>
                  <p className="text-xs text-slate-400 mt-1">
                    Project: <strong className="text-slate-200">{selectedMilestone.deal.name}</strong> · {selectedMilestone.deal.city}, {selectedMilestone.deal.state} · Stage: {selectedMilestone.deal.stage}
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onSelectDeal(selectedMilestone.deal)}
                    className="px-3 py-1.5 bg-emerald-500 hover:bg-emerald-600 text-slate-950 font-semibold rounded text-xs flex items-center gap-1 transition-colors"
                  >
                    <span>View Underwriting</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedMilestone(null)}
                    className="text-xs text-slate-400 hover:text-white px-2 py-1"
                  >
                    Close
                  </button>
                </div>
              </div>

              {/* Capital Event Narrative */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                <div className="p-3 bg-slate-900 rounded-lg border border-slate-800">
                  <span className="text-[11px] text-slate-400 block">Capital Outlay Required</span>
                  <span className="text-base font-bold font-mono text-rose-400 mt-0.5 block">
                    {selectedMilestone.capitalEvent.outlay > 0 
                      ? formatCurrency(selectedMilestone.capitalEvent.outlay) 
                      : 'None ($0)'}
                  </span>
                  <span className="text-[10px] text-slate-400 mt-1 block">
                    Corporate cash equity call
                  </span>
                </div>

                <div className="p-3 bg-slate-900 rounded-lg border border-slate-800">
                  <span className="text-[11px] text-slate-400 block">Milestone Inflow Realized</span>
                  <span className="text-base font-bold font-mono text-emerald-400 mt-0.5 block">
                    {selectedMilestone.capitalEvent.inflow > 0 
                      ? formatCurrency(selectedMilestone.capitalEvent.inflow) 
                      : 'None ($0)'}
                  </span>
                  <span className="text-[10px] text-slate-400 mt-1 block">
                    Developer fee or loan reimbursement
                  </span>
                </div>

                <div className="p-3 bg-slate-900 rounded-lg border border-slate-800">
                  <span className="text-[11px] text-slate-400 block">Milestone Status</span>
                  <span className={`text-base font-bold font-mono mt-0.5 block ${
                    selectedMilestone.milestone.status === 'Completed' ? 'text-emerald-400' :
                    selectedMilestone.milestone.status === 'In Progress' ? 'text-amber-400' :
                    'text-slate-300'
                  }`}>
                    {selectedMilestone.milestone.status}
                  </span>
                  <span className="text-[10px] text-slate-400 mt-1 block">
                    {selectedMilestone.quarterKey} Execution target
                  </span>
                </div>
              </div>

              {/* Capital deployment mechanics text */}
              <div className="p-3 bg-slate-900/60 rounded-lg border border-slate-800/80 text-xs text-slate-300 leading-relaxed">
                <strong>Financial Mechanics:</strong> {selectedMilestone.capitalEvent.description}
                {selectedMilestone.milestone.criticalDependency && (
                  <div className="mt-1 text-amber-300">
                    <strong>Critical Dependency:</strong> {selectedMilestone.milestone.criticalDependency}
                  </div>
                )}
                {selectedMilestone.milestone.delayImpactWarning && (
                  <div className="mt-1 text-rose-300">
                    <strong>Delay Risk:</strong> {selectedMilestone.milestone.delayImpactWarning}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* VIEW 2: QUARTERLY CAPITAL CASH FLOW SCHEDULE */}
      {viewMode === 'capital_flow' && (
        <div className="space-y-4">
          <div className="border border-slate-800 rounded-lg bg-slate-950 p-4 sm:p-5">
            <h4 className="text-xs font-semibold text-slate-300 uppercase tracking-wider mb-4 flex items-center justify-between">
              <span>Quarter-by-Quarter Capital Deployment & Fee Inflows</span>
              <span className="text-[11px] font-mono text-emerald-400 lowercase">outlays vs receipts</span>
            </h4>

            <div className="space-y-3">
              {timelineQuarters.map((qKey) => {
                const qData = quarterlyCapitalSummary[qKey];
                const quarterMilestones = allMilestones.filter((m) => m.quarterKey === qKey);
                const isPositive = qData.net >= 0;

                return (
                  <div key={qKey} className="p-3.5 bg-slate-900/90 rounded-lg border border-slate-800 text-xs">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-slate-800">
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-bold text-white text-sm">{qKey}</span>
                        {qData.closingsCount > 0 && (
                          <span className="text-[10px] bg-amber-500/20 text-amber-300 font-semibold px-2 py-0.5 rounded border border-amber-500/40">
                            {qData.closingsCount} Loan Closing{qData.closingsCount > 1 ? 's' : ''}
                          </span>
                        )}
                        <span className="text-slate-400 text-[11px]">
                          {quarterMilestones.length} milestone{quarterMilestones.length === 1 ? '' : 's'} scheduled
                        </span>
                      </div>

                      <div className="flex items-center gap-4 font-mono text-xs">
                        <div>
                          <span className="text-[10px] text-slate-400 mr-1.5">Outlay:</span>
                          <span className="text-rose-400 font-bold tabular-nums">
                            {formatCurrency(qData.outlay)}
                          </span>
                        </div>
                        <div>
                          <span className="text-[10px] text-slate-400 mr-1.5">Inflow:</span>
                          <span className="text-emerald-400 font-bold tabular-nums">
                            {formatCurrency(qData.inflow)}
                          </span>
                        </div>
                        <div className="border-l border-slate-800 pl-3">
                          <span className="text-[10px] text-slate-400 mr-1.5">Net:</span>
                          <span className={`font-bold tabular-nums ${isPositive ? 'text-emerald-400' : 'text-rose-400'}`}>
                            {isPositive ? '+' : ''}{formatCurrency(qData.net)}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Milestones inside this quarter */}
                    {quarterMilestones.length > 0 ? (
                      <div className="mt-2.5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                        {quarterMilestones.map((m) => (
                          <div
                            key={m.milestone.id}
                            onClick={() => onSelectDeal(m.deal)}
                            className="p-2 rounded bg-slate-950 border border-slate-800/80 hover:border-emerald-500/50 cursor-pointer transition-colors"
                          >
                            <div className="flex items-center justify-between text-[11px]">
                              <span className="font-semibold text-white truncate pr-1">{m.deal.name}</span>
                              <span className="text-slate-400 font-mono shrink-0">{m.dateString.slice(5)}</span>
                            </div>
                            <div className="text-[10px] text-slate-400 truncate mt-0.5">
                              {m.milestone.name}
                            </div>
                            {m.capitalEvent.netImpact !== 0 && (
                              <div className="mt-1 font-mono text-[10px] flex items-center justify-between">
                                <span className="text-slate-400">Impact:</span>
                                <span className={m.capitalEvent.netImpact > 0 ? 'text-emerald-400 font-bold' : 'text-rose-400 font-bold'}>
                                  {m.capitalEvent.netImpact > 0 ? '+' : ''}{formatCompactCurrency(m.capitalEvent.netImpact)}
                                </span>
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="mt-2 text-[11px] text-slate-500 italic">
                        No critical development milestones scheduled in this quarter.
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Corporate Liquidity & Capital Call Rules */}
      <div className="bg-slate-950 p-4 rounded-lg border border-slate-800 text-xs space-y-2">
        <div className="flex items-center gap-1.5 text-slate-300 font-semibold uppercase tracking-wider text-[11px]">
          <TrendingUp className="w-3.5 h-3.5 text-emerald-400" />
          <span>Capital Deployment & Developer Fee Realization Policy</span>
        </div>
        <p className="text-slate-400 leading-relaxed text-xs">
          KGDG treasury policy requires sponsor equity commitments to be reserved 90 days prior to projected financial closing. 
          First-tranche developer fees (30% cash) and predevelopment cost reimbursements received at closing replenish corporate revolving credit facilities to incubate subsequent pipeline intake.
        </p>
      </div>
    </div>
  );
};
