import React, { useState } from 'react';
import { Deal } from '../types';
import { 
  calculateTotalUses, 
  formatCurrency, 
  formatCompactCurrency 
} from '../utils/underwritingCalculators';
import { 
  TrendingUp, 
  MapPin, 
  Calendar, 
  ShieldCheck, 
  AlertTriangle,
  Building,
  DollarSign,
  FileText,
  Download,
  Sparkles
} from 'lucide-react';
import { InfoTooltip } from './InfoTooltip';
import { CapitalAtRiskDistributionChart } from './CapitalAtRiskDistributionChart';
import { MarketCorrelationMatrix } from './MarketCorrelationMatrix';
import { RegionalRiskConcentration } from './RegionalRiskConcentration';
import { CapitalReallocationSimulator } from './CapitalReallocationSimulator';
import { DevelopmentMilestoneTimeline } from './DevelopmentMilestoneTimeline';
import { AtRiskExposureMitigationTactics } from './AtRiskExposureMitigationTactics';
import { GovernanceThresholdWarnings } from './GovernanceThresholdWarnings';
import { BoardReportModal } from './BoardReportModal';
import { generateBoardReportPdf } from '../utils/generateBoardReportPdf';

interface PortfolioAnalyticsViewProps {
  deals: Deal[];
  onSelectDeal: (deal: Deal) => void;
}

export const PortfolioAnalyticsView: React.FC<PortfolioAnalyticsViewProps> = ({
  deals,
  onSelectDeal,
}) => {
  const [isBoardReportModalOpen, setIsBoardReportModalOpen] = useState(false);
  const [isQuickDownloading, setIsQuickDownloading] = useState(false);

  const handleQuickDownload = () => {
    setIsQuickDownloading(true);
    try {
      const doc = generateBoardReportPdf(deals);
      const filenameDate = new Date().toISOString().split('T')[0];
      doc.save(`KGDG_Board_Executive_Report_${filenameDate}.pdf`);
    } catch (e) {
      console.error('Error in quick download:', e);
    } finally {
      setIsQuickDownloading(false);
    }
  };

  const activeDeals = deals.filter(
    (d) => !['declined', 'no_go', 'completed'].includes(d.stage)
  );

  const totalUnits = activeDeals.reduce(
    (acc, d) => acc + d.feasibility.underwrittenYield,
    0
  );

  const totalTdc = activeDeals.reduce(
    (acc, d) => acc + calculateTotalUses(d.sourcesAndUses),
    0
  );

  const totalDevFees = activeDeals.reduce(
    (acc, d) => acc + d.kgdgEconomics.totalDeveloperFee * (d.kgdgEconomics.kgdgSharePercent / 100),
    0
  );

  const totalCashFees = activeDeals.reduce(
    (acc, d) =>
      acc +
      (d.kgdgEconomics.cashDeveloperFeeAtClosing +
        d.kgdgEconomics.cashDeveloperFeeAt50Percent +
        d.kgdgEconomics.cashDeveloperFeeAtPIS) *
        (d.kgdgEconomics.kgdgSharePercent / 100),
    0
  );

  const totalDeferredFees = activeDeals.reduce(
    (acc, d) => acc + d.kgdgEconomics.deferredDeveloperFee * (d.kgdgEconomics.kgdgSharePercent / 100),
    0
  );

  const totalPredevExposure = activeDeals.reduce(
    (acc, d) => acc + d.kgdgEconomics.predevelopmentExposure,
    0
  );

  const totalAtRiskSunk = activeDeals.reduce(
    (acc, d) => acc + d.kgdgEconomics.atRiskExposure,
    0
  );

  const totalGuarantees = activeDeals.reduce(
    (acc, d) => acc + d.kgdgEconomics.completionGuaranteeExposure,
    0
  );

  // Group closings by Quarter
  const closingsByQuarter: { [quarter: string]: { deals: Deal[]; totalTdc: number; units: number; fees: number } } = {};
  activeDeals.forEach((d) => {
    const date = new Date(d.targetClosingDate);
    const q = `Q${Math.floor(date.getMonth() / 3) + 1} ${date.getFullYear()}`;
    if (!closingsByQuarter[q]) {
      closingsByQuarter[q] = { deals: [], totalTdc: 0, units: 0, fees: 0 };
    }
    closingsByQuarter[q].deals.push(d);
    closingsByQuarter[q].totalTdc += calculateTotalUses(d.sourcesAndUses);
    closingsByQuarter[q].units += d.feasibility.underwrittenYield;
    closingsByQuarter[q].fees += d.kgdgEconomics.totalDeveloperFee * (d.kgdgEconomics.kgdgSharePercent / 100);
  });

  // Geographic concentration
  const geoConcentration: { [state: string]: number } = {};
  activeDeals.forEach((d) => {
    geoConcentration[d.state] = (geoConcentration[d.state] || 0) + d.feasibility.underwrittenYield;
  });

  return (
    <div className="space-y-6">
      
      {/* Page Title & Board PDF Export Actions */}
      <div className="pb-4 border-b border-slate-800 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-1.5">
            <h2 className="text-xl font-bold text-white tracking-tight">
              Executive Portfolio Intelligence & Capital Exposure
            </h2>
            <InfoTooltip
              title="Portfolio Capital Governance"
              content="Aggregates all active transactions to monitor corporate liquidity, credit facility draws, quarterly fee realization, and off-balance-sheet completion guarantees across KGDG's enterprise balance sheet."
              badge="Executive Dashboard"
              position="bottom-left"
            />
          </div>
          <p className="text-xs text-slate-400 mt-0.5">
            Answers: &quot;How much capital could KGDG have exposed over the next 12 months if all pipeline projects advance?&quot;
          </p>
        </div>

        {/* Board Report PDF Action Buttons */}
        <div className="flex items-center gap-2 self-start md:self-auto">
          <button
            onClick={handleQuickDownload}
            disabled={isQuickDownloading}
            title="Instant 1-click download of the complete 3-page vector board report PDF"
            className="flex items-center gap-1.5 px-3 py-2 bg-slate-900 hover:bg-slate-800 text-slate-300 hover:text-white rounded-xl border border-slate-700/80 font-medium text-xs transition-all cursor-pointer shadow-sm active:scale-95"
          >
            {isQuickDownloading ? (
              <div className="w-3.5 h-3.5 border-2 border-emerald-400 border-t-transparent rounded-full animate-spin" />
            ) : (
              <Download className="w-3.5 h-3.5 text-emerald-400" />
            )}
            <span>Quick PDF</span>
          </button>

          <button
            onClick={() => setIsBoardReportModalOpen(true)}
            className="flex items-center gap-2 px-3.5 py-2 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs rounded-xl transition-all shadow-md hover:shadow-emerald-500/20 active:scale-95 cursor-pointer"
          >
            <FileText className="w-4 h-4 text-slate-950" />
            <span>Export Board Report (PDF)</span>
            <span className="hidden sm:inline-block px-1.5 py-0.2 rounded bg-slate-950/20 text-[10px] uppercase tracking-wider font-extrabold text-slate-950">
              Deck
            </span>
          </button>
        </div>
      </div>

      {/* Primary KPI Grid */}
      <div className="grid grid-cols-1 xs:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-3.5 sm:p-4">
          <div className="flex items-center justify-between text-[10px] sm:text-[11px] font-medium text-slate-400 uppercase tracking-wider">
            <span>Total Pipeline Units</span>
            <InfoTooltip
              title="Active Pipeline Capacity"
              content="Total underwritten homes across all 12 pipeline stages. Excludes declined, dead, or completed projects."
              badge="Portfolio Capacity"
              position="bottom-right"
            />
          </div>
          <div className="text-xl sm:text-2xl font-bold text-white font-mono tabular-nums mt-1">
            {totalUnits.toLocaleString()}
          </div>
          <div className="text-[11px] text-slate-400 mt-1">
            Across {activeDeals.length} active developments
          </div>
        </div>

        <div className="bg-slate-900 border border-slate-800 rounded-xl p-3.5 sm:p-4">
          <div className="flex items-center justify-between text-[10px] sm:text-[11px] font-medium text-slate-400 uppercase tracking-wider">
            <span>Total Development Cost</span>
            <InfoTooltip
              title="Combined Development Budget"
              content="Aggregate capital stack (hard costs, land, soft costs, reserves) across all pipeline projects currently in flight."
              badge="Capital Volume"
              position="bottom-right"
            />
          </div>
          <div className="text-xl sm:text-2xl font-bold text-slate-100 font-mono tabular-nums mt-1">
            {formatCompactCurrency(totalTdc)}
          </div>
          <div className="text-[11px] text-slate-400 mt-1">
            Average ${(totalTdc / totalUnits / 1000).toFixed(0)}k per unit
          </div>
        </div>

        <div className="bg-slate-900 border border-slate-800 rounded-xl p-3.5 sm:p-4">
          <div className="flex items-center justify-between text-[10px] sm:text-[11px] font-medium text-slate-400 uppercase tracking-wider">
            <span>Total Net Developer Fees</span>
            <InfoTooltip
              title="Net Developer Fee Revenue"
              content="Gross developer fees retained by KGDG after promoter splits. Split between milestone cash payments and deferred fee notes repaid from cash flow."
              badge="Fee Economics"
              position="bottom-right"
            />
          </div>
          <div className="text-xl sm:text-2xl font-bold text-emerald-400 font-mono tabular-nums mt-1">
            {formatCompactCurrency(totalDevFees)}
          </div>
          <div className="text-[11px] text-slate-400 mt-1">
            Cash: {formatCompactCurrency(totalCashFees)} · Def: {formatCompactCurrency(totalDeferredFees)}
          </div>
        </div>

        <div className="bg-slate-900 border border-slate-800 rounded-xl p-3.5 sm:p-4">
          <div className="flex items-center justify-between text-[10px] sm:text-[11px] font-medium text-slate-400 uppercase tracking-wider">
            <span>Predev Capital At Risk</span>
            <InfoTooltip
              title="Unmitigated Sunk Exposure"
              content="The maximum cash KGDG would permanently lose if every active project in due diligence or pre-site-control were abandoned today."
              badge="Risk Maximum"
              position="bottom-right"
            />
          </div>
          <div className="text-xl sm:text-2xl font-bold text-rose-400 font-mono tabular-nums mt-1">
            {formatCompactCurrency(totalAtRiskSunk)}
          </div>
          <div className="text-[11px] text-slate-400 mt-1">
            Total Outlay: {formatCompactCurrency(totalPredevExposure)}
          </div>
        </div>

      </div>

      {/* 12-Month Capital Exposure Forecast Scenario */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl p-5">
        <div className="flex items-center gap-2 mb-1">
          <h3 className="text-sm font-semibold text-white uppercase tracking-wider flex items-center gap-2">
            <TrendingUp className="w-4 h-4 text-emerald-400" />
            <span>KGDG 12-Month Predevelopment Capital Exposure Simulation</span>
          </h3>
          <InfoTooltip
            title="12-Month Liquidity Stress Test"
            content="Forecasts the corporate predevelopment line of credit required to fund third-party due diligence (environmental, geotech, boundary surveys), architectural design, and earnest money deposits prior to loan closing reimbursements."
            badge="Liquidity Stress"
            position="bottom-left"
          />
        </div>
        <p className="text-xs text-slate-400 mb-4">
          Models enterprise cash draw requirements to fund due diligence, architectural civil design, and earnest money deposits prior to closing reimbursement.
        </p>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
          <div className="bg-slate-950 p-4 rounded-lg border border-slate-800">
            <div className="flex items-center justify-between text-slate-400 text-[11px]">
              <span>Maximum Predev Working Capital</span>
              <InfoTooltip
                title="Working Capital Facility"
                content="Peak revolver draw needed to sustain operations prior to project loan closing distributions."
                badge="Predev Draw"
                position="top-right"
              />
            </div>
            <span className="text-xl font-bold font-mono text-amber-400 tabular-nums mt-1 block">
              {formatCurrency(totalPredevExposure)}
            </span>
            <p className="text-[11px] text-slate-400 mt-2">
              Peak cash required out of KGDG credit facility before Q2 2027 closing reimbursements.
            </p>
          </div>

          <div className="bg-slate-950 p-4 rounded-lg border border-slate-800">
            <div className="flex items-center justify-between text-slate-400 text-[11px]">
              <span>Non-Refundable Sunk Exposure</span>
              <InfoTooltip
                title="Sunk Risk Ceiling"
                content="Non-recoverable predevelopment capital permanently forfeited if projects terminate prior to closing."
                badge="Loss Ceiling"
                position="top-right"
              />
            </div>
            <span className="text-xl font-bold font-mono text-rose-400 tabular-nums mt-1 block">
              {formatCurrency(totalAtRiskSunk)}
            </span>
            <p className="text-[11px] text-slate-400 mt-2">
              Capital lost if all active pre-site-control deals were terminated today.
            </p>
          </div>

          <div className="bg-slate-950 p-4 rounded-lg border border-slate-800">
            <div className="flex items-center justify-between text-slate-400 text-[11px]">
              <span>Total Completion Guarantees</span>
              <InfoTooltip
                title="Off-Balance-Sheet Guarantees"
                content="Contingent liabilities pledged to construction lenders and tax credit syndicators to guarantee on-time completion within GMP contract terms."
                badge="Corporate Guarantees"
                position="top-right"
              />
            </div>
            <span className="text-xl font-bold font-mono text-slate-200 tabular-nums mt-1 block">
              {formatCompactCurrency(totalGuarantees)}
            </span>
            <p className="text-[11px] text-slate-400 mt-2">
              Off-balance-sheet construction completion guarantee obligations to lenders and tax credit syndicators.
            </p>
          </div>
        </div>
      </div>

      {/* Governance Threshold Warnings & Guarantee Limits Dashboard Widget */}
      <GovernanceThresholdWarnings
        deals={deals}
        onSelectDeal={onSelectDeal}
      />

      {/* Capital-at-Risk Distribution Across Deal Stages & Exposure Levels */}
      <CapitalAtRiskDistributionChart
        deals={deals}
        onSelectDeal={onSelectDeal}
      />

      {/* Market Correlation Matrix & Macro Stress Testing */}
      <MarketCorrelationMatrix
        deals={deals}
        onSelectDeal={onSelectDeal}
      />

      {/* Regional Risk Concentration Treemap & Exposure Thresholds */}
      <RegionalRiskConcentration
        deals={deals}
        onSelectDeal={onSelectDeal}
        defaultThreshold={35}
      />

      {/* Capital Reallocation Simulator & ROI Benchmarks */}
      <CapitalReallocationSimulator
        deals={deals}
        onSelectDeal={onSelectDeal}
      />

      {/* At-Risk Exposure Mitigation Tactics Ledger & Breakdown */}
      <AtRiskExposureMitigationTactics
        deals={deals}
        onSelectDeal={onSelectDeal}
      />

      {/* Development Milestones & Capital Deployment Timeline */}
      <DevelopmentMilestoneTimeline
        deals={deals}
        onSelectDeal={onSelectDeal}
      />

      {/* Expected Closings by Quarter & Geographic Distribution */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        
        {/* Pipeline Closings by Quarter */}
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-4">
          <div className="flex items-center gap-1.5">
            <h3 className="text-sm font-semibold text-white uppercase tracking-wider flex items-center gap-2">
              <Calendar className="w-4 h-4 text-emerald-400" />
              <span>Projected Financial Closings by Quarter</span>
            </h3>
            <InfoTooltip
              title="Closing Cadence Schedule"
              content="Chronological projection of when projects execute loan documents and syndicated equity admissions, triggering the first 30% developer fee cash payment and predevelopment capital reimbursement."
              badge="Closing Schedule"
              position="top-left"
            />
          </div>

          <div className="space-y-3">
            {Object.keys(closingsByQuarter).sort().map((qKey) => {
              const qData = closingsByQuarter[qKey];
              return (
                <div key={qKey} className="bg-slate-950 p-3.5 rounded-lg border border-slate-800 text-xs">
                  <div className="flex items-center justify-between font-semibold text-white mb-1.5">
                    <span className="font-mono text-emerald-400">{qKey}</span>
                    <span className="text-slate-300 font-mono tabular-nums">
                      {qData.units} Units · {formatCompactCurrency(qData.totalTdc)} TDC
                    </span>
                  </div>

                  <div className="text-slate-400 text-[11px] mb-2">
                    Projected Developer Fees: <span className="text-emerald-400 font-mono font-bold">{formatCurrency(qData.fees)}</span>
                  </div>

                  <div className="space-y-1">
                    {qData.deals.map((d) => (
                      <div
                        key={d.id}
                        onClick={() => onSelectDeal(d)}
                        className="flex items-center justify-between text-[11px] text-slate-300 hover:text-emerald-300 cursor-pointer py-0.5 border-t border-slate-900"
                      >
                        <span className="truncate">{d.name} ({d.city}, {d.state})</span>
                        <span className="font-mono text-slate-400 tabular-nums">{d.feasibility.underwrittenYield} u</span>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Geographic Concentration */}
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-4">
          <div className="flex items-center gap-1.5">
            <h3 className="text-sm font-semibold text-white uppercase tracking-wider flex items-center gap-2">
              <MapPin className="w-4 h-4 text-emerald-400" />
              <span>Geographic Density & Market Allocation</span>
            </h3>
            <InfoTooltip
              title="Geographic Subsidy Exposure"
              content="Tracks market concentration to prevent over-reliance on a single state Housing Finance Agency's (HFA) Qualified Allocation Plan (QAP) rules and local municipal funding rounds."
              badge="Geographic Risk"
              position="top-left"
            />
          </div>

          <div className="space-y-3">
            {Object.entries(geoConcentration).map(([state, units]) => {
              const pct = Math.round((units / totalUnits) * 100);
              return (
                <div key={state} className="bg-slate-950 p-3 rounded-lg border border-slate-800 text-xs">
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="font-semibold text-white">
                      {state === 'GA' ? 'Georgia (Atlanta Metro)' : state === 'VA' ? 'Virginia (Richmond Metro)' : 'North Carolina (Charlotte / Raleigh)'}
                    </span>
                    <span className="font-mono font-bold text-slate-200 tabular-nums">
                      {units} Units ({pct}%)
                    </span>
                  </div>

                  <div className="w-full bg-slate-900 rounded-full h-2 overflow-hidden">
                    <div
                      className="bg-emerald-500 h-2 rounded-full"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

      </div>

      {/* Board Executive PDF Report Modal */}
      <BoardReportModal
        isOpen={isBoardReportModalOpen}
        onClose={() => setIsBoardReportModalOpen(false)}
        deals={deals}
      />

    </div>
  );
};
