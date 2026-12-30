import React from 'react';
import { Deal } from '../types';
import { calculateTotalUses, formatCompactCurrency } from '../utils/underwritingCalculators';
import { InfoTooltip } from './InfoTooltip';
import { BRAND } from '../config/brandConfig';

interface ExecutiveSummaryBannerProps {
  deals: Deal[];
  minUnits?: number | null;
}

export const ExecutiveSummaryBanner: React.FC<ExecutiveSummaryBannerProps> = ({
  deals,
  minUnits = null,
}) => {
  // Filter active development pipeline deals (excluding declined/no_go/completed)
  const activeDeals = deals.filter(
    (d) => !['declined', 'no_go', 'completed'].includes(d.stage)
  );

  const totalPipelineUnits = activeDeals.reduce(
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

  const totalPredevExposure = activeDeals.reduce(
    (acc, d) => acc + d.kgdgEconomics.predevelopmentExposure,
    0
  );

  const totalAtRiskSunk = activeDeals.reduce(
    (acc, d) => acc + d.kgdgEconomics.atRiskExposure,
    0
  );

  const dealsAboveFloor =
    minUnits !== null
      ? activeDeals.filter((d) => d.feasibility.underwrittenYield >= minUnits).length
      : activeDeals.length;

  return (
    <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-3.5 sm:p-5 mb-5 sm:mb-6 backdrop-blur-sm">
      {/* Header with Sample Data Badge */}
      <div className="flex items-center justify-between pb-3 mb-3 border-b border-slate-800/80">
        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold text-white uppercase tracking-wider">
            Executive Portfolio Summary
          </span>
          <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
            Interactive Demo
          </span>
        </div>
        <div className="text-[11px] text-slate-400 hidden sm:block">
          Illustrative benchmark data · Progressive gating active
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 sm:gap-4">
        
        {/* Metric 1: Pipeline Units */}
        <div className="bg-slate-950/60 p-3 sm:p-0 rounded-lg sm:bg-transparent border border-slate-850 sm:border-0">
          <div className="flex items-center gap-1 text-[10px] sm:text-[11px] font-medium text-slate-400 uppercase tracking-wider mb-1">
            <span>Pipeline Units</span>
            <InfoTooltip 
              title="Active Pipeline Units"
              content={
                minUnits !== null
                  ? `Total underwritten residential units across all active stage gates. Screening against your optional ${minUnits}+ unit minimum.`
                  : 'Total underwritten residential units across all active stage gates. No artificial unit minimum or maximum cap is enforced.'
              } 
            />
          </div>
          <div className="flex items-baseline gap-1.5 sm:gap-2">
            <span className="text-xl sm:text-2xl font-bold text-white font-mono tabular-nums">
              {totalPipelineUnits.toLocaleString()}
            </span>
            <span className="text-[11px] sm:text-xs text-emerald-400 font-medium">
              {activeDeals.length} deals
            </span>
          </div>
          <div className="text-[10px] sm:text-[11px] text-slate-400 mt-0.5 sm:mt-1 truncate">
            {minUnits !== null ? (
              <>
                <span className="text-slate-300 font-mono tabular-nums">{dealsAboveFloor}/{activeDeals.length}</span> meet {minUnits}u+ min
              </>
            ) : (
              <span>All deal sizes active (no cap)</span>
            )}
          </div>
        </div>

        {/* Metric 2: Total Development Cost */}
        <div className="bg-slate-950/60 p-3 sm:p-0 rounded-lg sm:bg-transparent border border-slate-850 sm:border-0 sm:border-l sm:border-slate-800 sm:pl-3 lg:pl-4">
          <div className="flex items-center gap-1 text-[10px] sm:text-[11px] font-medium text-slate-400 uppercase tracking-wider mb-1">
            <span>Capital Stack (TDC)</span>
            <InfoTooltip 
              title="Total Development Cost (TDC)"
              content="The aggregate capital stack needed to deliver all pipeline assets. Includes land acquisition, hard construction, contingency buffers, soft costs, financing fees, and developer fees." 
            />
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-xl sm:text-2xl font-bold text-slate-100 font-mono tabular-nums">
              {formatCompactCurrency(totalTdc)}
            </span>
          </div>
          <div className="text-[10px] sm:text-[11px] text-slate-400 mt-0.5 sm:mt-1 truncate">
            Total project budgets combined
          </div>
        </div>

        {/* Metric 3: Projected Sponsor Developer Fees */}
        <div className="bg-slate-950/60 p-3 sm:p-0 rounded-lg sm:bg-transparent border border-slate-850 sm:border-0 sm:border-l sm:border-slate-800 sm:pl-3 lg:pl-4">
          <div className="flex items-center gap-1 text-[10px] sm:text-[11px] font-medium text-slate-400 uppercase tracking-wider mb-1">
            <span>{BRAND.singleTenant ? `Net ${BRAND.name} Fees` : 'Net Developer Fees'}</span>
            <InfoTooltip 
              title="Net Developer Fee Economics"
              content="The net developer fee retained by the sponsor after partner/co-developer promote splits. Realized in cash milestones (Closing, 50% Construction, Placed-In-Service) plus deferred fee notes." 
            />
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-xl sm:text-2xl font-bold text-emerald-400 font-mono tabular-nums">
              {formatCompactCurrency(totalDevFees)}
            </span>
          </div>
          <div className="text-[10px] sm:text-[11px] text-slate-400 mt-0.5 sm:mt-1 truncate">
            Projected retained fees
          </div>
        </div>

        {/* Metric 4: Predevelopment Exposure */}
        <div className="bg-slate-950/60 p-3 sm:p-0 rounded-lg sm:bg-transparent border border-slate-850 sm:border-0 sm:border-l sm:border-slate-800 sm:pl-3 lg:pl-4">
          <div className="flex items-center gap-1 text-[10px] sm:text-[11px] font-medium text-slate-400 uppercase tracking-wider mb-1">
            <span>Predev Outlay</span>
            <InfoTooltip 
              title="Predevelopment Working Capital"
              content="Cash required from the sponsor prior to financial loan closing to fund third-party diligence (Phase I ESA, Geotech, Boundary Surveys), architectural schematics, legal retainers, and earnest money deposits. Fully reimbursed at closing out of construction loan proceeds." 
            />
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-xl sm:text-2xl font-bold text-amber-400 font-mono tabular-nums">
              {formatCompactCurrency(totalPredevExposure)}
            </span>
          </div>
          <div className="text-[10px] sm:text-[11px] text-slate-400 mt-0.5 sm:mt-1 truncate">
            Working capital; repaid at closing
          </div>
        </div>

        {/* Metric 5: Capital At Risk (Sunk Exposure) */}
        <div className="col-span-2 sm:col-span-1 bg-slate-950/60 p-3 sm:p-0 rounded-lg sm:bg-transparent border border-slate-850 sm:border-0 sm:border-l sm:border-slate-800 sm:pl-3 lg:pl-4">
          <div className="flex items-center gap-1 text-[10px] sm:text-[11px] font-medium text-slate-400 uppercase tracking-wider mb-1">
            <span>Sunk Capital At Risk</span>
            <InfoTooltip 
              title="Unmitigated Sunk Risk"
              content="The maximum cash KGDG would permanently forfeit if all active deals were terminated today prior to site control or loan closing. Used by executive management to calculate the Capital Efficiency Ratio (Dev Fee / Sunk Exposure)." 
            />
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-xl sm:text-2xl font-bold text-rose-400 font-mono tabular-nums">
              {formatCompactCurrency(totalAtRiskSunk)}
            </span>
          </div>
          <div className="text-[10px] sm:text-[11px] text-slate-400 mt-0.5 sm:mt-1 truncate">
            Strict max unrecoverable risk
          </div>
        </div>

      </div>
    </div>
  );
};
