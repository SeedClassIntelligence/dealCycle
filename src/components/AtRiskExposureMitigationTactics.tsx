import React, { useState, useMemo } from 'react';
import { Deal, RiskItem, RiskCategory, RiskSeverity, RiskProbability } from '../types';
import { formatCurrency, formatCompactCurrency } from '../utils/underwritingCalculators';
import { InfoTooltip } from './InfoTooltip';
import { 
  ShieldCheck, 
  ShieldAlert, 
  AlertTriangle, 
  CheckCircle2, 
  Clock, 
  Search, 
  Filter, 
  ArrowUpRight, 
  Layers, 
  Scale, 
  FileText,
  Activity,
  User,
  Calendar,
  AlertCircle
} from 'lucide-react';

interface AtRiskExposureMitigationTacticsProps {
  deals: Deal[];
  onSelectDeal: (deal: Deal) => void;
}

interface AggregatedRiskWithDeal {
  risk: RiskItem;
  deal: Deal;
  atRiskCapital: number;
}

export const AtRiskExposureMitigationTactics: React.FC<AtRiskExposureMitigationTacticsProps> = ({
  deals,
  onSelectDeal,
}) => {
  const activeDeals = useMemo(
    () => deals.filter((d) => !['declined', 'no_go', 'completed'].includes(d.stage)),
    [deals]
  );

  // Flatten all risks across active deals with deal context
  const allRisksWithDeals = useMemo<AggregatedRiskWithDeal[]>(() => {
    const list: AggregatedRiskWithDeal[] = [];
    activeDeals.forEach((deal) => {
      (deal.risks || []).forEach((risk) => {
        list.push({
          risk,
          deal,
          atRiskCapital: deal.kgdgEconomics.atRiskExposure,
        });
      });
    });
    return list;
  }, [activeDeals]);

  // Filters & State
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'resolved' | 'blockers'>('all');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [selectedDealId, setSelectedDealId] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [sortBy, setSortBy] = useState<'severity' | 'deadline' | 'capital' | 'deal'>('severity');

  // Aggregated Metrics
  const metrics = useMemo(() => {
    const totalCount = allRisksWithDeals.length;
    const resolvedItems = allRisksWithDeals.filter((item) => item.risk.status === 'Resolved');
    const mitigatingItems = allRisksWithDeals.filter((item) => item.risk.status === 'Mitigating');
    const openItems = allRisksWithDeals.filter((item) => item.risk.status === 'Open');
    const activeItems = [...mitigatingItems, ...openItems];
    const blockerItems = allRisksWithDeals.filter((item) => item.risk.isStageGateBlocker);

    // Total at risk exposure across active deals
    const totalPortfolioAtRisk = activeDeals.reduce((sum, d) => sum + d.kgdgEconomics.atRiskExposure, 0);

    // Dollar-weighted protected capital via resolved tactics:
    // When a deal has resolved risks, proportion of its risk capital retired
    const resolvedCount = resolvedItems.length;
    const activeCount = activeItems.length;
    const resolutionRate = totalCount > 0 ? Math.round((resolvedCount / totalCount) * 100) : 0;

    // Estimate de-risked capital: deals with resolved tactics that protected predevelopment investments
    const protectedCapitalEstimate = resolvedItems.reduce((acc, item) => {
      // allocate an estimated fractional protection weight based on severity
      const weight = item.risk.severity === 'Critical' ? 0.35 : item.risk.severity === 'Moderate' ? 0.15 : 0.05;
      return acc + (item.deal.kgdgEconomics.predevelopmentExposure * weight);
    }, 0);

    return {
      totalCount,
      resolvedCount,
      activeCount,
      openCount: openItems.length,
      mitigatingCount: mitigatingItems.length,
      blockerCount: blockerItems.length,
      resolutionRate,
      totalPortfolioAtRisk,
      protectedCapitalEstimate: Math.round(protectedCapitalEstimate),
    };
  }, [allRisksWithDeals, activeDeals]);

  // Category breakdown
  const categoryStats = useMemo(() => {
    const stats: Record<string, { total: number; active: number; resolved: number; categories: RiskCategory }> = {};
    allRisksWithDeals.forEach((item) => {
      const cat = item.risk.category;
      if (!stats[cat]) {
        stats[cat] = { total: 0, active: 0, resolved: 0, categories: cat };
      }
      stats[cat].total += 1;
      if (item.risk.status === 'Resolved') {
        stats[cat].resolved += 1;
      } else {
        stats[cat].active += 1;
      }
    });
    return Object.entries(stats).sort((a, b) => b[1].total - a[1].total);
  }, [allRisksWithDeals]);

  // Filtered & Sorted items
  const filteredRisks = useMemo(() => {
    let result = [...allRisksWithDeals];

    // Status filter
    if (statusFilter === 'active') {
      result = result.filter((item) => item.risk.status === 'Open' || item.risk.status === 'Mitigating');
    } else if (statusFilter === 'resolved') {
      result = result.filter((item) => item.risk.status === 'Resolved');
    } else if (statusFilter === 'blockers') {
      result = result.filter((item) => item.risk.isStageGateBlocker);
    }

    // Category filter
    if (selectedCategory !== 'all') {
      result = result.filter((item) => item.risk.category === selectedCategory);
    }

    // Deal filter
    if (selectedDealId !== 'all') {
      result = result.filter((item) => item.deal.id === selectedDealId);
    }

    // Search query
    if (searchQuery.trim()) {
      const query = searchQuery.toLowerCase();
      result = result.filter(
        (item) =>
          item.risk.title.toLowerCase().includes(query) ||
          item.risk.mitigationStrategy.toLowerCase().includes(query) ||
          item.risk.impactDescription.toLowerCase().includes(query) ||
          item.risk.responsiblePerson.toLowerCase().includes(query) ||
          item.deal.name.toLowerCase().includes(query) ||
          item.risk.category.toLowerCase().includes(query)
      );
    }

    // Sorting
    result.sort((a, b) => {
      if (sortBy === 'severity') {
        const severityOrder = { Critical: 3, Moderate: 2, Minor: 1 };
        const diff = severityOrder[b.risk.severity] - severityOrder[a.risk.severity];
        if (diff !== 0) return diff;
        // then blockers first
        if (b.risk.isStageGateBlocker && !a.risk.isStageGateBlocker) return 1;
        if (!b.risk.isStageGateBlocker && a.risk.isStageGateBlocker) return -1;
        return a.risk.title.localeCompare(b.risk.title);
      }
      if (sortBy === 'deadline') {
        return a.risk.deadline.localeCompare(b.risk.deadline);
      }
      if (sortBy === 'capital') {
        return b.atRiskCapital - a.atRiskCapital;
      }
      if (sortBy === 'deal') {
        return a.deal.name.localeCompare(b.deal.name);
      }
      return 0;
    });

    return result;
  }, [allRisksWithDeals, statusFilter, selectedCategory, selectedDealId, searchQuery, sortBy]);

  const getSeverityBadge = (severity: RiskSeverity) => {
    switch (severity) {
      case 'Critical':
        return (
          <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-rose-300 bg-rose-950/70 border border-rose-800/80 px-2 py-0.5 rounded">
            <AlertTriangle className="w-2.5 h-2.5" />
            Critical
          </span>
        );
      case 'Moderate':
        return (
          <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-amber-300 bg-amber-950/70 border border-amber-800/80 px-2 py-0.5 rounded">
            <AlertCircle className="w-2.5 h-2.5" />
            Moderate
          </span>
        );
      case 'Minor':
        return (
          <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-slate-300 bg-slate-800/80 border border-slate-700 px-2 py-0.5 rounded">
            Minor
          </span>
        );
    }
  };

  const getStatusBadge = (status: 'Open' | 'Mitigating' | 'Resolved') => {
    switch (status) {
      case 'Resolved':
        return (
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-300 bg-emerald-950/80 border border-emerald-700/80 px-2.5 py-1 rounded-md shadow-sm">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
            Resolved Tactic
          </span>
        );
      case 'Mitigating':
        return (
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-300 bg-amber-950/80 border border-amber-700/80 px-2.5 py-1 rounded-md shadow-sm">
            <Activity className="w-3.5 h-3.5 text-amber-400 animate-pulse" />
            Mitigating (In Progress)
          </span>
        );
      case 'Open':
        return (
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-sky-300 bg-sky-950/80 border border-sky-700/80 px-2.5 py-1 rounded-md shadow-sm">
            <Clock className="w-3.5 h-3.5 text-sky-400" />
            Open (Action Queued)
          </span>
        );
    }
  };

  return (
    <div className="bg-slate-900 border border-slate-800 rounded-xl p-6 space-y-6 shadow-xl">
      {/* Header & Tooltip */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-800 pb-5">
        <div>
          <div className="flex items-center gap-2">
            <div className="p-2 bg-emerald-950/80 border border-emerald-800/80 rounded-lg text-emerald-400">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-base font-bold text-white tracking-tight">
                  Portfolio At-Risk Exposure & Mitigation Tactics
                </h3>
                <InfoTooltip
                  title="At-Risk Exposure Mitigation Engine"
                  content="Aggregates and tracks specific mitigation strategies across all active transactions to protect unrecoverable predevelopment capital. Contrasts active ongoing risk mitigations against successfully retired risk covenants."
                  badge="Risk Mitigation"
                  position="top-left"
                />
              </div>
              <p className="text-xs text-slate-400 mt-0.5">
                Multi-deal risk retirement ledger: tracking operational, entitlement, environmental, and financial countermeasures.
              </p>
            </div>
          </div>
        </div>

        {/* Top Summary Badges */}
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <div className="bg-slate-950 px-3 py-1.5 rounded-lg border border-slate-800 flex items-center gap-2">
            <span className="text-slate-400">Portfolio At-Risk Sunk:</span>
            <span className="font-mono font-bold text-rose-400 tabular-nums">
              {formatCurrency(metrics.totalPortfolioAtRisk)}
            </span>
          </div>
          <div className="bg-slate-950 px-3 py-1.5 rounded-lg border border-slate-800 flex items-center gap-2">
            <span className="text-slate-400">Est. Capital De-Risked:</span>
            <span className="font-mono font-bold text-emerald-400 tabular-nums">
              {formatCurrency(metrics.protectedCapitalEstimate)}
            </span>
          </div>
        </div>
      </div>

      {/* KPI Overview Tiles */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        <div className="bg-slate-950 p-3.5 rounded-lg border border-slate-800">
          <span className="text-[11px] font-medium text-slate-400 uppercase tracking-wider block">
            Total Identified Risks
          </span>
          <div className="flex items-baseline justify-between mt-1">
            <span className="text-xl font-bold font-mono text-white tabular-nums">
              {metrics.totalCount}
            </span>
            <span className="text-[10px] text-slate-500">Across {activeDeals.length} Deals</span>
          </div>
        </div>

        <div className="bg-slate-950 p-3.5 rounded-lg border border-emerald-900/40 bg-emerald-950/10">
          <div className="flex items-center justify-between text-[11px] font-medium text-emerald-400 uppercase tracking-wider">
            <span>Resolved Tactics</span>
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
          </div>
          <div className="flex items-baseline justify-between mt-1">
            <span className="text-xl font-bold font-mono text-emerald-300 tabular-nums">
              {metrics.resolvedCount}
            </span>
            <span className="text-[11px] font-mono text-emerald-400/80 font-bold tabular-nums">
              {metrics.resolutionRate}% Done
            </span>
          </div>
        </div>

        <div className="bg-slate-950 p-3.5 rounded-lg border border-amber-900/40 bg-amber-950/10">
          <div className="flex items-center justify-between text-[11px] font-medium text-amber-400 uppercase tracking-wider">
            <span>Active Mitigations</span>
            <Activity className="w-3.5 h-3.5 text-amber-400" />
          </div>
          <div className="flex items-baseline justify-between mt-1">
            <span className="text-xl font-bold font-mono text-amber-300 tabular-nums">
              {metrics.activeCount}
            </span>
            <span className="text-[10px] text-slate-400">
              {metrics.mitigatingCount} In Progress · {metrics.openCount} Open
            </span>
          </div>
        </div>

        <div className="bg-slate-950 p-3.5 rounded-lg border border-rose-900/40 bg-rose-950/10">
          <div className="flex items-center justify-between text-[11px] font-medium text-rose-400 uppercase tracking-wider">
            <span>Stage-Gate Blockers</span>
            <ShieldAlert className="w-3.5 h-3.5 text-rose-400" />
          </div>
          <div className="flex items-baseline justify-between mt-1">
            <span className="text-xl font-bold font-mono text-rose-300 tabular-nums">
              {metrics.blockerCount}
            </span>
            <span className="text-[10px] text-rose-400/80">Capital Gates</span>
          </div>
        </div>

        <div className="bg-slate-950 p-3.5 rounded-lg border border-slate-800">
          <span className="text-[11px] font-medium text-slate-400 uppercase tracking-wider block">
            Resolution Velocity
          </span>
          <div className="flex items-baseline justify-between mt-1">
            <span className="text-xl font-bold font-mono text-cyan-300 tabular-nums">
              {metrics.resolutionRate}%
            </span>
            <span className="text-[10px] text-slate-500">Retired Risks</span>
          </div>
        </div>

        <div className="bg-slate-950 p-3.5 rounded-lg border border-slate-800">
          <span className="text-[11px] font-medium text-slate-400 uppercase tracking-wider block">
            At-Risk Density
          </span>
          <div className="flex items-baseline justify-between mt-1">
            <span className="text-xl font-bold font-mono text-indigo-300 tabular-nums">
              {(metrics.totalCount / (activeDeals.length || 1)).toFixed(1)}
            </span>
            <span className="text-[10px] text-slate-500">Risks / Deal</span>
          </div>
        </div>
      </div>

      {/* Visual Breakdown: Active vs. Resolved Progress Meter & Category Matrix */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 bg-slate-950 p-4 rounded-xl border border-slate-800">
        {/* Progress Bar & Split Ratio */}
        <div className="lg:col-span-1 space-y-3">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-white">Strategy Breakdown: Active vs. Resolved</span>
            <span className="text-slate-400 font-mono text-[11px]">
              {metrics.resolvedCount} Resolved / {metrics.activeCount} Active
            </span>
          </div>

          {/* Segmented Bar */}
          <div className="w-full bg-slate-800 h-4 rounded-md overflow-hidden flex shadow-inner">
            <div
              className="bg-emerald-500 hover:bg-emerald-400 transition-all duration-300 flex items-center justify-center text-[10px] font-bold text-slate-950"
              style={{ width: `${metrics.resolutionRate}%` }}
              title={`Resolved: ${metrics.resolvedCount} (${metrics.resolutionRate}%)`}
            >
              {metrics.resolutionRate >= 15 ? `${metrics.resolutionRate}%` : ''}
            </div>
            <div
              className="bg-amber-500 hover:bg-amber-400 transition-all duration-300 flex items-center justify-center text-[10px] font-bold text-slate-950"
              style={{ width: `${100 - metrics.resolutionRate}%` }}
              title={`Active: ${metrics.activeCount} (${100 - metrics.resolutionRate}%)`}
            >
              {100 - metrics.resolutionRate >= 15 ? `${100 - metrics.resolutionRate}%` : ''}
            </div>
          </div>

          {/* Legend and description */}
          <div className="flex items-center justify-between text-[11px] text-slate-400 pt-1">
            <div className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm bg-emerald-500" />
              <span>Resolved Countermeasures ({metrics.resolvedCount})</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm bg-amber-500" />
              <span>Active Pipeline ({metrics.activeCount})</span>
            </div>
          </div>

          <div className="p-3 bg-slate-900 rounded-lg border border-slate-800 text-xs text-slate-300 leading-relaxed space-y-1">
            <div className="font-medium text-slate-200 flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
              <span>Institutional Risk Governance Protocol</span>
            </div>
            <p className="text-[11px] text-slate-400">
              Deals cannot proceed past stage gates until critical blocker tactics transition to <strong className="text-emerald-400">Resolved</strong>, preventing forfeiture of soft cost capital.
            </p>
          </div>
        </div>

        {/* Category Distribution Pills / Bars */}
        <div className="lg:col-span-2 space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-white">Mitigation Breakdown by Risk Category</span>
            <span className="text-[11px] text-slate-400">Click a category to filter</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
            {categoryStats.map(([category, stat]) => {
              const resPct = Math.round((stat.resolved / stat.total) * 100);
              const isSelected = selectedCategory === category;
              return (
                <button
                  key={category}
                  onClick={() => setSelectedCategory(isSelected ? 'all' : category)}
                  className={`text-left p-2.5 rounded-lg border transition-all ${
                    isSelected
                      ? 'bg-slate-800 border-emerald-500 ring-1 ring-emerald-500/50'
                      : 'bg-slate-900 border-slate-800 hover:border-slate-700'
                  }`}
                >
                  <div className="flex items-center justify-between mb-1">
                    <span className="font-medium text-slate-200 truncate">{category}</span>
                    <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                      {stat.resolved}/{stat.total} resolved ({resPct}%)
                    </span>
                  </div>
                  <div className="w-full bg-slate-800 h-1.5 rounded-full overflow-hidden flex">
                    <div
                      className="bg-emerald-500 h-full"
                      style={{ width: `${resPct}%` }}
                    />
                    <div
                      className="bg-amber-500 h-full"
                      style={{ width: `${100 - resPct}%` }}
                    />
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Interactive Controls & Filters */}
      <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3 pt-1">
        {/* Status Filter Buttons */}
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            onClick={() => setStatusFilter('all')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
              statusFilter === 'all'
                ? 'bg-slate-100 text-slate-950 font-bold shadow'
                : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
            }`}
          >
            All Tactics ({metrics.totalCount})
          </button>
          <button
            onClick={() => setStatusFilter('active')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all ${
              statusFilter === 'active'
                ? 'bg-amber-500 text-slate-950 font-bold shadow'
                : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
            }`}
          >
            <Activity className="w-3.5 h-3.5" />
            Active ({metrics.activeCount})
          </button>
          <button
            onClick={() => setStatusFilter('resolved')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all ${
              statusFilter === 'resolved'
                ? 'bg-emerald-500 text-slate-950 font-bold shadow'
                : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
            }`}
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            Resolved ({metrics.resolvedCount})
          </button>
          <button
            onClick={() => setStatusFilter('blockers')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all ${
              statusFilter === 'blockers'
                ? 'bg-rose-500 text-white font-bold shadow'
                : 'bg-slate-800 text-rose-300 hover:bg-slate-700'
            }`}
          >
            <AlertTriangle className="w-3.5 h-3.5" />
            Stage-Gate Blockers ({metrics.blockerCount})
          </button>
        </div>

        {/* Search, Deal Filter & Sort Controls */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Deal Selector */}
          <select
            value={selectedDealId}
            onChange={(e) => setSelectedDealId(e.target.value)}
            className="bg-slate-950 border border-slate-800 text-slate-200 text-xs rounded-lg px-2.5 py-1.5 focus:outline-none focus:border-slate-700"
          >
            <option value="all">All Deals ({activeDeals.length})</option>
            {activeDeals.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>

          {/* Sort Selector */}
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as any)}
            className="bg-slate-950 border border-slate-800 text-slate-200 text-xs rounded-lg px-2.5 py-1.5 focus:outline-none focus:border-slate-700"
          >
            <option value="severity">Sort: Severity & Blockers</option>
            <option value="deadline">Sort: Target Deadline</option>
            <option value="capital">Sort: Deal Capital-at-Risk</option>
            <option value="deal">Sort: Deal Name</option>
          </select>

          {/* Search Box */}
          <div className="relative min-w-[200px]">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search tactics or lead..."
              className="w-full bg-slate-950 border border-slate-800 text-slate-200 text-xs rounded-lg pl-8 pr-3 py-1.5 focus:outline-none focus:border-slate-700 placeholder:text-slate-500"
            />
          </div>
        </div>
      </div>

      {/* Showing Count Indicator */}
      <div className="flex items-center justify-between text-xs text-slate-400 border-t border-slate-800/80 pt-3">
        <span>
          Showing <strong className="text-slate-200">{filteredRisks.length}</strong> of{' '}
          <strong className="text-slate-200">{allRisksWithDeals.length}</strong> mitigation tactics
          {selectedCategory !== 'all' && (
            <span> in <span className="text-emerald-400 font-medium">{selectedCategory}</span></span>
          )}
          {selectedDealId !== 'all' && (
            <span> for <span className="text-emerald-400 font-medium">{activeDeals.find((d) => d.id === selectedDealId)?.name}</span></span>
          )}
        </span>
        {(selectedCategory !== 'all' || selectedDealId !== 'all' || statusFilter !== 'all' || searchQuery) && (
          <button
            onClick={() => {
              setSelectedCategory('all');
              setSelectedDealId('all');
              setStatusFilter('all');
              setSearchQuery('');
            }}
            className="text-xs text-emerald-400 hover:text-emerald-300 underline underline-offset-2"
          >
            Reset all filters
          </button>
        )}
      </div>

      {/* Tactics Cards Grid */}
      <div className="space-y-3">
        {filteredRisks.length === 0 ? (
          <div className="bg-slate-950 p-8 rounded-xl border border-slate-800 text-center space-y-2">
            <ShieldCheck className="w-8 h-8 text-slate-500 mx-auto" />
            <div className="text-sm font-semibold text-slate-300">No mitigation tactics found</div>
            <p className="text-xs text-slate-500">
              No risks match the current filter criteria. Adjust your filters or search terms.
            </p>
          </div>
        ) : (
          filteredRisks.map(({ risk, deal, atRiskCapital }) => {
            const isResolved = risk.status === 'Resolved';
            const isBlocker = risk.isStageGateBlocker;

            return (
              <div
                key={`${deal.id}-${risk.id}`}
                className={`p-4 rounded-xl border transition-all ${
                  isResolved
                    ? 'bg-slate-950/70 border-slate-800/90 hover:border-emerald-800/60'
                    : isBlocker
                    ? 'bg-slate-950 border-rose-900/50 hover:border-rose-700/70'
                    : 'bg-slate-950 border-slate-800 hover:border-slate-700'
                }`}
              >
                <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-3">
                  {/* Left Column: Deal Badge, Title, Category */}
                  <div className="space-y-2 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      {/* Deal Origin Link */}
                      <button
                        onClick={() => onSelectDeal(deal)}
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-300 hover:text-emerald-300 bg-slate-900 px-2 py-0.5 rounded border border-slate-800 transition-colors"
                      >
                        <span className="truncate max-w-[200px]">{deal.name}</span>
                        <ArrowUpRight className="w-3 h-3 text-slate-400" />
                      </button>

                      {/* Category */}
                      <span className="text-[11px] text-slate-400 bg-slate-900/80 px-2 py-0.5 rounded border border-slate-800">
                        {risk.category}
                      </span>

                      {/* Severity */}
                      {getSeverityBadge(risk.severity)}

                      {/* Probability */}
                      <span className="text-[10px] text-slate-400 font-mono">
                        Prob: {risk.probability}
                      </span>

                      {/* Stage-Gate Blocker Tag */}
                      {isBlocker && (
                        <span className="inline-flex items-center gap-1 text-[10px] font-bold text-rose-300 bg-rose-950 border border-rose-800 px-2 py-0.5 rounded">
                          <AlertTriangle className="w-2.5 h-2.5" />
                          Stage-Gate Blocker
                        </span>
                      )}
                    </div>

                    {/* Risk Title */}
                    <h4 className="text-sm font-semibold text-white leading-snug">
                      {risk.title}
                    </h4>

                    {/* Impact Narrative */}
                    <p className="text-xs text-slate-400 leading-relaxed">
                      <strong className="text-slate-300 font-medium">Impact: </strong>
                      {risk.impactDescription}
                    </p>

                    {/* Mitigation Tactic Highlight Box */}
                    <div className={`p-3 rounded-lg border text-xs leading-relaxed space-y-1 ${
                      isResolved
                        ? 'bg-emerald-950/20 border-emerald-900/50 text-emerald-200'
                        : 'bg-slate-900 border-slate-800 text-slate-200'
                    }`}>
                      <div className="flex items-center gap-1.5 font-semibold text-[11px] uppercase tracking-wider">
                        {isResolved ? (
                          <>
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                            <span className="text-emerald-400">Executed Mitigation Tactic (Resolved)</span>
                          </>
                        ) : (
                          <>
                            <Activity className="w-3.5 h-3.5 text-amber-400" />
                            <span className="text-amber-400">Active Mitigation Countermeasure</span>
                          </>
                        )}
                      </div>
                      <p className="text-slate-300 text-xs pl-5">
                        {risk.mitigationStrategy}
                      </p>
                    </div>
                  </div>

                  {/* Right Column: Status & Operational Metadata */}
                  <div className="flex flex-row lg:flex-col items-end justify-between lg:justify-start gap-3 lg:min-w-[200px] border-t lg:border-t-0 border-slate-900 pt-3 lg:pt-0">
                    <div className="space-y-1 text-right">
                      {getStatusBadge(risk.status)}
                    </div>

                    <div className="space-y-1.5 text-xs text-slate-400 lg:text-right">
                      {/* Responsible Lead */}
                      <div className="flex items-center lg:justify-end gap-1.5 text-[11px]">
                        <User className="w-3 h-3 text-slate-500" />
                        <span className="text-slate-300 font-medium">{risk.responsiblePerson}</span>
                      </div>

                      {/* Deadline */}
                      <div className="flex items-center lg:justify-end gap-1.5 text-[11px]">
                        <Calendar className="w-3 h-3 text-slate-500" />
                        <span>Deadline: <strong className="font-mono text-slate-200">{risk.deadline}</strong></span>
                      </div>

                      {/* Associated Deal Exposure */}
                      <div className="text-[11px] pt-1 border-t border-slate-900">
                        <span className="text-slate-500">Deal At-Risk Cap: </span>
                        <span className="font-mono font-bold text-slate-300 tabular-nums">
                          {formatCurrency(atRiskCapital)}
                        </span>
                      </div>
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
