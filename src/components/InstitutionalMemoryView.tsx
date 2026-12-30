import React from 'react';
import { Deal } from '../types';
import { 
  Archive, 
  TrendingUp, 
  AlertOctagon, 
  CheckCircle2, 
  HelpCircle,
  BarChart3,
  Scale
} from 'lucide-react';
import { formatCompactCurrency } from '../utils/underwritingCalculators';
import { InfoTooltip } from './InfoTooltip';

interface InstitutionalMemoryViewProps {
  deals: Deal[];
  onSelectDeal: (deal: Deal) => void;
}

export const InstitutionalMemoryView: React.FC<InstitutionalMemoryViewProps> = ({
  deals,
  onSelectDeal,
}) => {
  const archivedDeals = deals.filter((d) => ['declined', 'no_go', 'completed'].includes(d.stage));

  // Enterprise Historical Benchmark Statistics (Simulated aggregate learning data)
  const historicalStats = {
    totalScreenedOpportunities: 487,
    enteredUnderwriting: 96,
    reachedSiteControl: 31,
    successfullyFinanced: 17,
    conversionRatesBySource: [
      { source: 'Municipal / City RFP', screened: 42, financed: 14, rate: 33.3, note: 'High conversion due to land write-downs and local subsidy backing' },
      { source: 'Faith-Based / Church', screened: 168, financed: 26, rate: 15.5, note: 'High volume; ground lease structures preserve church legacy but require board patience' },
      { source: 'Housing Authority', screened: 35, financed: 8, rate: 22.8, note: 'Strong political priority; RFP timelines average 14 months' },
      { source: 'Broker Referral', screened: 184, financed: 9, rate: 4.9, note: 'Lowest conversion; excessive land asking prices and unentitled sites' },
      { source: 'School District', screened: 24, financed: 4, rate: 16.6, note: 'Growing pipeline for educator workforce housing' },
      { source: 'Nonprofit Partner', screened: 34, financed: 6, rate: 17.6, note: 'Mission aligned; typically requires KGDG balance sheet support' },
    ],
    topDealKillers: [
      { reason: 'Excessive Land Asking Basis', pct: 36, occurrences: 175, desc: 'Broker price expectations exceed allowable LIHTC tax basis ceiling' },
      { reason: 'Unfillable Subsidy / Gap Deficit', pct: 24, occurrences: 117, desc: 'Jurisdiction lacks local trust fund or HOME allocations to balance capital stack' },
      { reason: 'Sub-Scale Unit Yield (< 125 Units)', pct: 18, occurrences: 88, desc: 'Site constraints (setbacks, parking, topography) reduce yield below operating efficiency floor' },
      { reason: 'Fatal Environmental / Geotechnical', pct: 12, occurrences: 58, desc: 'Phase II chlorinated solvents or severe karst bedrock sinkhole risks' },
      { reason: 'Zoning & Political Denial', pct: 10, occurrences: 49, desc: 'Neighborhood opposition or city council denial of multi-family density variance' },
    ],
    underwritingCalibration: {
      prelimVsFinalCostVariance: '+6.4%',
      varianceExplanation: 'Preliminary conceptual estimates historically understated final civil offsite utility extensions by an average of $240k per project.',
      actionTaken: 'Platform now automatically enforces a minimum $350k offsite civil line item allowance during initial site screens.',
    }
  };

  return (
    <div className="space-y-6">
      
      {/* Title */}
      <div className="pb-4 border-b border-slate-800">
        <div className="flex items-center gap-1.5">
          <h2 className="text-xl font-bold text-white tracking-tight">
            Institutional Memory & Proprietary Development Calibration
          </h2>
          <InfoTooltip
            title="Institutional Learning Engine"
            content="Enterprise development firms study failed transactions as proprietary market data. Analyzing 480+ historical submissions reveals exact deal-killer distributions, calibrated civil cost factors, and true conversion ratios by source origin."
            badge="Institutional Memory"
            position="bottom-left"
          />
        </div>
        <p className="text-xs text-slate-400 mt-0.5">
          &quot;A NO-GO is data.&quot; Turning every past screening, stalled deal, and rejected site into KGDG&apos;s proprietary predictive advantage.
        </p>
      </div>

      {/* Conversion Funnel Grid */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl p-5">
        <div className="flex items-center gap-1.5 mb-1">
          <h3 className="text-sm font-semibold text-white uppercase tracking-wider">
            5-Year Macro Pipeline Conversion Funnel
          </h3>
          <InfoTooltip
            title="Progressive Conversion Metrics"
            content="Of 487 screened opportunities, only 96 warranted underwriting, 31 achieved site control, and 17 closed financing. Strict stage gating saved an estimated $4.2M in avoided dead-deal predevelopment burn."
            badge="Funnel Discipline"
            position="bottom-left"
          />
        </div>
        <p className="text-xs text-slate-400 mb-5">
          Progressive underwriting ensures capital is deployed with surgical discipline as deals survive each gate.
        </p>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 text-center">
          <div className="bg-slate-950 p-3.5 sm:p-4 rounded-xl border border-slate-800">
            <span className="text-[10px] sm:text-[11px] text-slate-400 uppercase tracking-wider font-medium">1. Screened Deals</span>
            <div className="text-2xl sm:text-3xl font-bold text-white font-mono tabular-nums mt-1">
              {historicalStats.totalScreenedOpportunities}
            </div>
            <span className="text-[9px] sm:text-[10px] text-slate-400 mt-1 block">100% of raw pipeline</span>
          </div>

          <div className="bg-slate-950 p-3.5 sm:p-4 rounded-xl border border-slate-800">
            <span className="text-[10px] sm:text-[11px] text-slate-400 uppercase tracking-wider font-medium">2. Underwritten</span>
            <div className="text-2xl sm:text-3xl font-bold text-slate-200 font-mono tabular-nums mt-1">
              {historicalStats.enteredUnderwriting}
            </div>
            <span className="text-[9px] sm:text-[10px] text-emerald-400 mt-1 block">
              {Math.round((historicalStats.enteredUnderwriting / historicalStats.totalScreenedOpportunities) * 100)}% Pass Rate
            </span>
          </div>

          <div className="bg-slate-950 p-3.5 sm:p-4 rounded-xl border border-slate-800">
            <span className="text-[10px] sm:text-[11px] text-slate-400 uppercase tracking-wider font-medium">3. Site Control</span>
            <div className="text-2xl sm:text-3xl font-bold text-amber-400 font-mono tabular-nums mt-1">
              {historicalStats.reachedSiteControl}
            </div>
            <span className="text-[9px] sm:text-[10px] text-amber-400 mt-1 block">
              {Math.round((historicalStats.reachedSiteControl / historicalStats.enteredUnderwriting) * 100)}% of U/W
            </span>
          </div>

          <div className="bg-slate-950 p-3.5 sm:p-4 rounded-xl border border-slate-800">
            <span className="text-[10px] sm:text-[11px] text-slate-400 uppercase tracking-wider font-medium">4. Financed & Built</span>
            <div className="text-2xl sm:text-3xl font-bold text-emerald-400 font-mono tabular-nums mt-1">
              {historicalStats.successfullyFinanced}
            </div>
            <span className="text-[9px] sm:text-[10px] text-emerald-400 mt-1 block">
              {Math.round((historicalStats.successfullyFinanced / historicalStats.reachedSiteControl) * 100)}% Conversion
            </span>
          </div>
        </div>
      </div>

      {/* Conversion Rates by Sourcing Channel & Top Deal Killers */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        
        {/* Sourcing Channel Performance */}
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-4">
          <div className="flex items-center gap-1.5">
            <h3 className="text-sm font-semibold text-white uppercase tracking-wider flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-emerald-400" />
              <span>Conversion Performance by Sourcing Origin</span>
            </h3>
            <InfoTooltip
              title="Origin Channel Yields"
              content="Municipal RFPs demonstrate the highest conversion (33.3%) due to subsidized land basis, while unsolicited broker submissions yield the lowest (4.9%) due to unrealistic market pricing."
              badge="Channel Efficacy"
              position="top-left"
            />
          </div>

          <div className="space-y-3 text-xs">
            {historicalStats.conversionRatesBySource.map((s, idx) => (
              <div key={idx} className="bg-slate-950 p-3 rounded-lg border border-slate-800 space-y-1">
                <div className="flex items-center justify-between font-medium">
                  <span className="text-slate-200">{s.source}</span>
                  <span className="font-mono text-emerald-400 font-bold tabular-nums">
                    {s.rate}% ({s.financed} of {s.screened})
                  </span>
                </div>
                <div className="w-full bg-slate-900 rounded-full h-1.5 overflow-hidden">
                  <div
                    className="bg-emerald-500 h-1.5 rounded-full"
                    style={{ width: `${Math.min(100, s.rate * 2.5)}%` }}
                  />
                </div>
                <div className="text-[11px] text-slate-400 pt-0.5">
                  {s.note}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Top Deal Killers Analysis */}
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-4">
          <div className="flex items-center gap-1.5">
            <h3 className="text-sm font-semibold text-white uppercase tracking-wider flex items-center gap-2">
              <AlertOctagon className="w-4 h-4 text-rose-400" />
              <span>Empirical Deal-Killer Root Cause Distribution</span>
            </h3>
            <InfoTooltip
              title="Deal-Killer Root Causes"
              content="Excessive Land Asking Price (36%) and Unfillable Subsidy Gaps (24%) represent 60% of all rejected deals. The 125-unit scale floor eliminates an additional 18% of sub-scale parcels."
              badge="Deal Killers"
              position="top-left"
            />
          </div>

          <div className="space-y-3 text-xs">
            {historicalStats.topDealKillers.map((dk, idx) => (
              <div key={idx} className="bg-slate-950 p-3 rounded-lg border border-slate-800 space-y-1">
                <div className="flex items-center justify-between font-medium">
                  <span className="text-slate-200">{dk.reason}</span>
                  <span className="font-mono text-rose-400 font-bold tabular-nums">
                    {dk.pct}% ({dk.occurrences} Deals)
                  </span>
                </div>
                <div className="w-full bg-slate-900 rounded-full h-1.5 overflow-hidden">
                  <div
                    className="bg-rose-500 h-1.5 rounded-full"
                    style={{ width: `${dk.pct}%` }}
                  />
                </div>
                <div className="text-[11px] text-slate-400 pt-0.5">
                  {dk.desc}
                </div>
              </div>
            ))}
          </div>
        </div>

      </div>

      {/* Underwriting Calibration Benchmark */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl p-5">
        <div className="flex items-center gap-1.5 mb-1">
          <h3 className="text-sm font-semibold text-white uppercase tracking-wider flex items-center gap-2">
            <Scale className="w-4 h-4 text-emerald-400" />
            <span>KGDG Cost Calibration: Preliminary vs Actual Variance</span>
          </h3>
          <InfoTooltip
            title="Model Cost Calibration"
            content="Historical delta analysis prevents underwriter optimism. The platform automatically calibrates future preliminary models based on empirical variance logged from placed-in-service assets."
            badge="Calibration Rule"
            position="top-left"
          />
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs mt-3">
          <div className="bg-slate-950 p-4 rounded-lg border border-slate-800">
            <span className="text-slate-400 block text-[11px]">Historical Budget Drift</span>
            <span className="text-2xl font-bold font-mono text-amber-400 tabular-nums mt-1 block">
              {historicalStats.underwritingCalibration.prelimVsFinalCostVariance}
            </span>
            <span className="text-[11px] text-slate-400 mt-1 block">Average delta from Intake model to Final GMP</span>
          </div>

          <div className="md:col-span-2 bg-slate-950 p-4 rounded-lg border border-slate-800 space-y-2">
            <div className="text-slate-200 font-medium">
              Empirical Learning:
            </div>
            <p className="text-slate-300 text-xs">
              {historicalStats.underwritingCalibration.varianceExplanation}
            </p>
            <div className="pt-2 border-t border-slate-900 text-emerald-400 text-xs font-semibold">
              Platform Rule: {historicalStats.underwritingCalibration.actionTaken}
            </div>
          </div>
        </div>
      </div>

      {/* Archived Stalled / Rejected Deals Table */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-4">
        <div className="flex items-center gap-1.5">
          <h3 className="text-sm font-semibold text-white uppercase tracking-wider flex items-center gap-2">
            <Archive className="w-4 h-4 text-slate-400" />
            <span>Active Post-Mortem Records (Archived NO-GO & Declined Opportunities)</span>
          </h3>
          <InfoTooltip
            title="Post-Mortem Library"
            content="Complete historical records of deals tagged NO-GO, Declined, or Archived, recording terminal stage, financial loss, root cause, and lessons learned."
            badge="Post-Mortem"
            position="top-left"
          />
        </div>

        <div className="space-y-3">
          {archivedDeals.map((deal) => (
            <div
              key={deal.id}
              onClick={() => onSelectDeal(deal)}
              className="bg-slate-950 p-4 rounded-xl border border-slate-800 hover:border-slate-700 cursor-pointer transition-colors text-xs space-y-2"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-white text-sm">{deal.name}</span>
                  <span className="font-mono text-slate-400">({deal.code})</span>
                  <span className="text-slate-400">·</span>
                  <span className="text-emerald-400">{deal.sourceType}</span>
                </div>
                <span className={`px-2 py-0.5 rounded font-semibold text-xs ${
                  deal.stage === 'no_go' ? 'bg-rose-950/40 text-rose-400 border border-rose-800/80' : 'bg-slate-800 text-slate-300'
                }`}>
                  {deal.stage.toUpperCase()}
                </span>
              </div>

              {deal.postMortem && (
                <div className="bg-slate-900/60 p-3 rounded-lg border border-slate-800/80 space-y-1">
                  <div className="text-rose-300 font-semibold">
                    Fatal Root Cause: {deal.postMortem.reasonCategory} (Terminated at {deal.postMortem.terminalStage})
                  </div>
                  <p className="text-slate-300">
                    {deal.postMortem.notes}
                  </p>
                  <div className="text-[11px] text-emerald-400 pt-1 border-t border-slate-900 font-medium">
                    Institutional Lesson Learned: {deal.postMortem.lessonsLearned}
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      </div>

    </div>
  );
};
