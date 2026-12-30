import React, { useState } from 'react';
import { 
  Deal, 
  DealStage, 
  OpportunitySourceType 
} from '../types';
import { 
  calculateTotalUses, 
  calculateFundingGap, 
  formatCompactCurrency 
} from '../utils/underwritingCalculators';
import { 
  Search, 
  ChevronRight, 
  AlertTriangle, 
  CheckCircle2, 
  MapPin, 
  ShieldAlert,
  SlidersHorizontal,
  MoveRight
} from 'lucide-react';
import { InfoTooltip } from './InfoTooltip';
import { BRAND } from '../config/brandConfig';

interface DealListPipelineProps {
  deals: Deal[];
  onSelectDeal: (deal: Deal) => void;
  onUpdateDealStage: (dealId: string, newStage: DealStage) => void;
  minUnits?: number | null;
}

const STAGES: { id: DealStage; label: string; short: string; description: string }[] = [
  { id: 'lead', label: 'Lead', short: 'Lead', description: 'Raw lead or inbound broker inquiry' },
  { id: 'intake', label: 'Intake', short: 'Intake', description: 'Structured intake record with APN & sponsor' },
  { id: 'initial_screen', label: 'Initial Screen', short: 'Screen', description: 'Density, 125-unit floor & initial location fit' },
  { id: 'site_qualification', label: 'Site Qualification', short: 'Qual', description: 'Physical, zoning & abnormal cost screening' },
  { id: 'preliminary_underwriting', label: 'Prelim Underwriting', short: 'Prelim U/W', description: 'Draft S&U, tax credit sizing & developer fee model' },
  { id: 'due_diligence', label: 'Due Diligence', short: 'Diligence', description: 'Phase I, Geotech, Survey & ZVL verification' },
  { id: 'site_control', label: 'Site Control', short: 'Control', description: 'Executed Ground Lease / Purchase Option' },
  { id: 'full_underwriting', label: 'Full Underwriting', short: 'Full U/W', description: 'Detailed GMP cost, debt sizing & syndicator terms' },
  { id: 'investment_committee', label: 'Investment Committee', short: 'IC Review', description: 'Formal delegated authority & predev spending cap' },
  { id: 'financing', label: 'Financing', short: 'Financing', description: 'State bond allocation, LIHTC reservation & loan docs' },
  { id: 'closing', label: 'Closing', short: 'Closing', description: 'Financial closing & predevelopment reimbursement' },
  { id: 'development', label: 'Development', short: 'Active Constr.', description: 'Notice to Proceed & vertical construction' },
];

export const DealListPipeline: React.FC<DealListPipelineProps> = ({
  deals,
  onSelectDeal,
  onUpdateDealStage,
  minUnits = null,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedSourceType, setSelectedSourceType] = useState<string>('All');
  const [selectedStageFilter, setSelectedStageFilter] = useState<string>('all_active');
  const [viewMode, setViewMode] = useState<'cards' | 'funnel'>('cards');
  const [mobileFilterExpanded, setMobileFilterExpanded] = useState(false);

  // Filter deals
  const filteredDeals = deals.filter((deal) => {
    // Search query
    const matchesSearch =
      deal.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      deal.code.toLowerCase().includes(searchQuery.toLowerCase()) ||
      deal.city.toLowerCase().includes(searchQuery.toLowerCase()) ||
      deal.organizationName.toLowerCase().includes(searchQuery.toLowerCase());

    // Source filter
    const matchesSource =
      selectedSourceType === 'All' || deal.sourceType === selectedSourceType;

    // Stage filter
    let matchesStage = true;
    if (selectedStageFilter === 'all_active') {
      matchesStage = !['declined', 'no_go', 'completed'].includes(deal.stage);
    } else if (selectedStageFilter === 'archived') {
      matchesStage = ['declined', 'no_go', 'completed'].includes(deal.stage);
    } else if (selectedStageFilter !== 'all') {
      matchesStage = deal.stage === selectedStageFilter;
    }

    return matchesSearch && matchesSource && matchesStage;
  });

  const getDecisionBadge = (status: string) => {
    switch (status) {
      case 'INVESTMENT_COMMITTEE_APPROVED':
        return <span className="text-emerald-400 font-semibold text-xs">IC Approved</span>;
      case 'GO':
        return <span className="text-emerald-400 font-medium text-xs">GO</span>;
      case 'CONDITIONAL_GO':
        return <span className="text-teal-400 font-medium text-xs">Conditional GO</span>;
      case 'WATCH':
        return <span className="text-amber-400 font-medium text-xs">WATCH</span>;
      case 'HOLD':
        return <span className="text-slate-400 font-medium text-xs">HOLD</span>;
      case 'NO_GO':
        return <span className="text-rose-400 font-medium text-xs">NO-GO</span>;
      case 'DECLINE':
        return <span className="text-rose-500 font-medium text-xs">Declined</span>;
      default:
        return <span className="text-slate-400 text-xs">{status}</span>;
    }
  };

  return (
    <div className="space-y-4 sm:space-y-6">
      
      {/* Top Filter and Controls Bar - Optimized for Mobile, Tablet, and Desktop */}
      <div className="bg-slate-900 border border-slate-800 p-3 sm:p-3.5 rounded-xl space-y-3">
        <div className="flex items-center gap-2">
          <div className="relative flex-1">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder="Search opportunity, city, APN, or partner..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full bg-slate-950 border border-slate-800 rounded-lg pl-9 pr-8 py-2 text-xs text-slate-200 placeholder:text-slate-500 focus:outline-none focus:border-emerald-500/50 min-h-[42px]"
            />
            <div className="absolute right-2.5 top-1/2 -translate-y-1/2">
              <InfoTooltip
                title="Search Development Records"
                content="Filter opportunities by project name, project tracking code (e.g., KGDG-ATL-2026-01), parcel APN, municipality, or sponsoring institution (e.g., church, housing authority)."
                badge="Search Filter"
                position="bottom-left"
              />
            </div>
          </div>

          <button
            onClick={() => setMobileFilterExpanded(!mobileFilterExpanded)}
            className="sm:hidden p-2.5 rounded-lg bg-slate-950 border border-slate-800 text-slate-300 hover:text-white min-h-[42px] min-w-[42px] flex items-center justify-center cursor-pointer"
            aria-label="Toggle filters"
          >
            <SlidersHorizontal className="w-4 h-4" />
          </button>
        </div>

        {/* Filter controls row */}
        <div className={`flex flex-col sm:flex-row flex-wrap sm:items-center justify-between gap-2.5 ${mobileFilterExpanded ? 'block' : 'hidden sm:flex'}`}>
          <div className="flex flex-col xs:flex-row flex-wrap items-stretch sm:items-center gap-2">
            
            {/* Source Type Filter */}
            <div className="flex items-center gap-1.5 text-xs bg-slate-950 sm:bg-transparent p-1.5 sm:p-0 rounded-lg border sm:border-0 border-slate-800">
              <div className="flex items-center gap-1">
                <span className="text-slate-400 shrink-0 text-[11px]">Source:</span>
                <InfoTooltip
                  title="Sourcing Channel Classification"
                  content="Filter by origin: Faith-Based (church ground leases), Municipal RFPs (city land write-downs), Housing Authorities (public housing redevelopment), School Districts (workforce housing), or Broker Referrals."
                  badge="Origin Filter"
                  position="bottom"
                />
              </div>
              <select
                aria-label="Filter by Source Type"
                value={selectedSourceType}
                onChange={(e) => setSelectedSourceType(e.target.value)}
                className="w-full sm:w-auto bg-slate-950 border border-slate-800 rounded-md px-2.5 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-emerald-500/50 min-h-[38px] sm:min-h-0 cursor-pointer"
              >
                <option value="All">All Sourcing Origins</option>
                <option value="Faith-Based / Church">Faith-Based / Church</option>
                <option value="Municipality / City RFP">Municipality / City RFP</option>
                <option value="Housing Authority">Housing Authority</option>
                <option value="School District">School District</option>
                <option value="Nonprofit Partner">Nonprofit Partner</option>
                <option value="Broker Referral">Broker Referral</option>
              </select>
            </div>

            {/* Stage Filter */}
            <div className="flex items-center gap-1.5 text-xs bg-slate-950 sm:bg-transparent p-1.5 sm:p-0 rounded-lg border sm:border-0 border-slate-800">
              <div className="flex items-center gap-1">
                <span className="text-slate-400 shrink-0 text-[11px]">Gate:</span>
                <InfoTooltip
                  title="Stage Gate Filter"
                  content="Filter opportunities currently resting at a specific gate in the progressive underwriting lifecycle, from raw Intake to Closing."
                  badge="Lifecycle Gate"
                  position="bottom"
                />
              </div>
              <select
                aria-label="Filter by Stage Gate"
                value={selectedStageFilter}
                onChange={(e) => setSelectedStageFilter(e.target.value)}
                className="w-full sm:w-auto bg-slate-950 border border-slate-800 rounded-md px-2.5 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-emerald-500/50 min-h-[38px] sm:min-h-0 cursor-pointer"
              >
                <option value="all_active">Active Pipeline (12 Gates)</option>
                <option value="all">All Records (Inc. Archived)</option>
                <option value="archived">Archived / Post-Mortem</option>
                {STAGES.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* View Toggle (Cards vs Funnel) */}
          <div className="flex items-center self-end sm:self-auto p-1 bg-slate-950 border border-slate-800 rounded-lg">
            <button
              onClick={() => setViewMode('cards')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors min-h-[36px] flex items-center justify-center cursor-pointer ${
                viewMode === 'cards'
                  ? 'bg-slate-800 text-white font-semibold'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Cards View
            </button>
            <button
              onClick={() => setViewMode('funnel')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors min-h-[36px] flex items-center justify-center cursor-pointer ${
                viewMode === 'funnel'
                  ? 'bg-slate-800 text-white font-semibold'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Funnel Matrix
            </button>
            <div className="ml-1">
              <InfoTooltip
                title="View Layout Modes"
                content="Toggle between rich comprehensive Deal Cards (showing yield staircase, TDC, developer fees, and capital at risk) and the 12-Gate Kanban Funnel Matrix."
                badge="Layout Switcher"
                position="bottom-left"
              />
            </div>
          </div>
        </div>
      </div>

      {/* Stage Progression Bar - Horizontal swipe scroller on Mobile / Tablet */}
      <div className="bg-slate-900/60 border border-slate-800/80 rounded-xl p-3">
        <div className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider mb-2 flex items-center justify-between">
          <div className="flex items-center gap-1.5">
            <span>Enterprise Progressive Underwriting Stages</span>
            <InfoTooltip 
              title="Progressive Stage-Gate Discipline"
              content="Opportunities travel through 12 progressive gates. Effort and capital expenditure escalate strictly as a property survives each hurdle: Lead → Intake → Initial Screen → Site Qualification → Preliminary U/W → Due Diligence → Site Control → Full U/W → Investment Committee → Financing → Closing → Construction."
            />
          </div>
          <span className="text-slate-500 text-[10px] sm:text-xs hidden xs:inline">
            12-Stage Gate Menu (click any stage to filter)
          </span>
        </div>
        
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-2 pt-0.5">
          {STAGES.map((s, idx) => {
            const countInStage = deals.filter((d) => d.stage === s.id).length;
            const isSelected = selectedStageFilter === s.id;
            return (
              <button
                key={s.id}
                onClick={() =>
                  setSelectedStageFilter(isSelected ? 'all_active' : s.id)
                }
                className={`flex items-center justify-between gap-1.5 px-3 py-2 rounded-lg text-xs font-medium transition-colors border min-h-[38px] cursor-pointer ${
                  isSelected
                    ? 'bg-emerald-500/20 border-emerald-500/50 text-emerald-300'
                    : countInStage > 0
                    ? 'bg-slate-900 border-slate-800 text-slate-200 hover:border-slate-700'
                    : 'bg-slate-950/60 border-slate-800/70 text-slate-400 hover:text-slate-200'
                }`}
                title={s.description}
              >
                <span className="truncate">
                  <span className="text-[10px] text-slate-500 mr-1">{idx + 1}.</span>
                  {s.short}
                </span>
                {countInStage > 0 && (
                  <span className="px-1.5 py-0.5 bg-slate-800 text-emerald-300 rounded text-[10px] font-mono tabular-nums shrink-0">
                    {countInStage}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* View Mode 1: Responsive Cards Grid */}
      {viewMode === 'cards' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 sm:gap-4">
          {filteredDeals.length === 0 ? (
            <div className="col-span-1 md:col-span-2 text-center py-12 sm:py-16 bg-slate-900/40 border border-slate-800/80 rounded-xl px-4">
              <p className="text-slate-400 text-sm">No development opportunities found matching your filters.</p>
              <button
                onClick={() => {
                  setSearchQuery('');
                  setSelectedSourceType('All');
                  setSelectedStageFilter('all_active');
                }}
                className="mt-3 text-xs text-emerald-400 hover:underline min-h-[44px] inline-flex items-center"
              >
                Reset filters
              </button>
            </div>
          ) : (
            filteredDeals.map((deal) => {
              const totalUses = calculateTotalUses(deal.sourcesAndUses);
              const blockers = deal.risks.filter((r) => r.isStageGateBlocker && r.status !== 'Resolved').length;
              const underwrittenYield = deal.feasibility.underwrittenYield;
              const isBelowFloor = minUnits !== null && underwrittenYield < minUnits;
              const currentStageObj = STAGES.find((s) => s.id === deal.stage);

              return (
                <div
                  key={deal.id}
                  onClick={() => onSelectDeal(deal)}
                  className="bg-slate-900 border border-slate-800 hover:border-slate-700 active:border-emerald-500/40 rounded-xl p-4 sm:p-5 cursor-pointer transition-all hover:shadow-lg hover:shadow-black/20 group relative flex flex-col justify-between"
                >
                  <div>
                    {/* Header line: Code & Stage */}
                    <div className="flex items-center justify-between text-xs mb-2 gap-2">
                      <div className="flex items-center gap-1.5 sm:gap-2 truncate">
                        <span className="font-mono text-slate-400 shrink-0 text-[11px] sm:text-xs">
                          {BRAND.singleTenant ? deal.code : deal.code.replace(/^KGDG-/i, 'DC-')}
                        </span>
                        <span className="text-slate-600">·</span>
                        <span className="text-emerald-400 font-medium truncate text-[11px] sm:text-xs">{deal.sourceType}</span>
                      </div>
                      <div className="shrink-0">
                        {getDecisionBadge(deal.decisionStatus)}
                      </div>
                    </div>

                    {/* Title */}
                    <h3 className="text-base sm:text-lg font-semibold text-white group-hover:text-emerald-300 transition-colors leading-snug">
                      {deal.name}
                    </h3>

                    {/* Partner & Location */}
                    <div className="flex items-center gap-2 text-xs text-slate-400 mt-1 mb-3 truncate">
                      <span className="text-slate-300 truncate">{deal.organizationName}</span>
                      <span>·</span>
                      <span className="flex items-center gap-1 shrink-0">
                        <MapPin className="w-3 h-3 text-slate-400" />
                        {deal.city}, {deal.state}
                      </span>
                    </div>

                    {/* The Yield Staircase: Theoretical -> Planning -> Underwritten */}
                    <div className="bg-slate-950/80 border border-slate-800/80 rounded-lg p-2.5 sm:p-3 my-2.5 sm:my-3">
                      <div className="flex items-center justify-between mb-2 gap-2">
                        <div className="flex items-center gap-1 text-[10px] sm:text-[11px] font-medium text-slate-400 uppercase tracking-wider">
                          <span>Yield Staircase</span>
                          <InfoTooltip 
                            title="The 3-Stage Yield Staircase"
                            content="Prevents false-positive site assumptions. 1) Theoretical: pure zoning max FAR calculation. 2) Planning: physical reality after parking, stormwater, fire lanes, and setbacks. 3) Underwritten: calibrated unit count optimized for wood-frame structural economy."
                          />
                        </div>
                        {isBelowFloor ? (
                          <div className="flex items-center gap-1 text-[10px] sm:text-[11px] text-amber-400 font-medium shrink-0">
                            <AlertTriangle className="w-3 h-3" />
                            <span>&lt; {minUnits}u Min</span>
                            <InfoTooltip 
                              title="Optional Unit Minimum"
                              content={`Site yield (${underwrittenYield} units) is below your optional ${minUnits}-unit minimum. Clear the minimum anytime to remove this flag.`}
                            />
                          </div>
                        ) : (
                          <div className="flex items-center gap-1 text-[10px] sm:text-[11px] text-emerald-400 font-medium shrink-0">
                            <CheckCircle2 className="w-3 h-3" />
                            <span>{minUnits !== null ? `${minUnits}u+ Pass` : 'Active Yield'}</span>
                          </div>
                        )}
                      </div>

                      <div className="grid grid-cols-3 gap-1.5 sm:gap-2 text-center">
                        <div className="bg-slate-900/60 p-1.5 rounded border border-slate-800">
                          <div className="text-[9px] sm:text-[10px] text-slate-400 truncate">Zoning Max</div>
                          <div className="text-xs sm:text-sm font-bold text-slate-300 font-mono tabular-nums">
                            {deal.feasibility.theoreticalYield}
                          </div>
                        </div>

                        <div className="bg-slate-900/60 p-1.5 rounded border border-slate-800">
                          <div className="text-[9px] sm:text-[10px] text-slate-400 truncate">Site Fit</div>
                          <div className="text-xs sm:text-sm font-bold text-slate-300 font-mono tabular-nums">
                            {deal.feasibility.planningYield}
                          </div>
                        </div>

                        <div className={`p-1.5 rounded border ${
                          isBelowFloor
                            ? 'bg-amber-950/30 border-amber-800/60 text-amber-300'
                            : 'bg-emerald-950/30 border-emerald-800/60 text-emerald-300'
                        }`}>
                          <div className="text-[9px] sm:text-[10px] truncate">Underwritten</div>
                          <div className="text-xs sm:text-sm font-bold font-mono tabular-nums">
                            {deal.feasibility.underwrittenYield} u
                          </div>
                        </div>
                      </div>
                    </div>

                    {deal.isPublicSubmission && (
                      <div className="mb-2.5 px-2.5 py-1 rounded-md bg-teal-500/10 border border-teal-500/30 text-teal-300 text-[11px] flex items-center justify-between">
                        <span className="font-semibold uppercase tracking-wider">Inbound Public Submission</span>
                        <span className="text-slate-400 font-mono text-[10px]">Pending Acquisitions Review</span>
                      </div>
                    )}

                    {/* Financial Snapshot: TDC, KGDG Fee, Capital At Risk */}
                    <div className="grid grid-cols-3 gap-2 sm:gap-3 text-xs py-2 border-t border-b border-slate-800/80 mb-3">
                      <div>
                        <div className="flex items-center gap-0.5 text-[9px] sm:text-[10px] text-slate-400">
                          <span>Total TDC</span>
                          <InfoTooltip
                            title="Total Development Cost (TDC)"
                            content="Complete project budget: acquisition, hard construction, soft costs, financing fees, and reserves."
                            badge="Cost Basis"
                            position="top-left"
                          />
                        </div>
                        <div className="font-semibold text-slate-200 font-mono tabular-nums text-xs sm:text-sm">
                          {deal.isPublicSubmission ? `~${formatCompactCurrency(totalUses)} (Est)` : formatCompactCurrency(totalUses)}
                        </div>
                      </div>

                      <div>
                        <div className="flex items-center gap-0.5 text-[9px] sm:text-[10px] text-slate-400">
                          <span>{BRAND.singleTenant ? `${BRAND.name} Fee` : 'Developer Fee'}</span>
                          <InfoTooltip
                            title={BRAND.singleTenant ? `Net ${BRAND.name} Developer Fee` : 'Net Sponsor Developer Fee'}
                            content="Total developer fee portion retained by the sponsor after partner/co-developer promote splits."
                            badge="Fee Revenue"
                            position="top"
                          />
                        </div>
                        <div className="font-semibold text-emerald-400 font-mono tabular-nums text-xs sm:text-sm">
                          {deal.isPublicSubmission ? (
                            <span className="text-slate-400 text-[11px] font-sans">Pending U/W</span>
                          ) : (
                            formatCompactCurrency(deal.kgdgEconomics.totalDeveloperFee * (deal.kgdgEconomics.kgdgSharePercent / 100))
                          )}
                        </div>
                      </div>

                      <div>
                        <div className="flex items-center gap-0.5 text-[9px] sm:text-[10px] text-slate-400">
                          <span>At Risk Sunk</span>
                          <InfoTooltip
                            title="Predevelopment Capital At Risk"
                            content="Non-refundable cash spent before loan closing that would be permanently forfeited if the deal died today."
                            badge="Risk Exposure"
                            position="top-right"
                          />
                        </div>
                        <div className="font-semibold text-rose-400 font-mono tabular-nums text-xs sm:text-sm">
                          {deal.isPublicSubmission ? (
                            <span className="text-emerald-400 text-[11px] font-sans">$0 (Uncommitted)</span>
                          ) : (
                            formatCompactCurrency(deal.kgdgEconomics.atRiskExposure)
                          )}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Footer: Current Stage Gate & Risk Blockers */}
                  <div className="flex items-center justify-between text-xs pt-1 sm:pt-2">
                    <div className="flex items-center gap-1.5 sm:gap-2 truncate">
                      <span className="text-slate-400 text-[11px] sm:text-xs">Stage:</span>
                      <span className="font-medium text-slate-200 text-[11px] sm:text-xs truncate">
                        {currentStageObj?.label || deal.stage}
                      </span>
                      <InfoTooltip
                        title={`Stage: ${currentStageObj?.label || deal.stage}`}
                        content={currentStageObj?.description || 'Active gate in progressive underwriting.'}
                        badge="Current Gate"
                        position="top"
                      />
                    </div>

                    <div className="flex items-center gap-2 sm:gap-3 shrink-0">
                      {blockers > 0 && (
                        <div className="flex items-center gap-1 text-rose-400 font-medium text-[11px] sm:text-xs">
                          <ShieldAlert className="w-3.5 h-3.5" />
                          <span>{blockers} Blocker{blockers > 1 ? 's' : ''}</span>
                        </div>
                      )}
                      <div className="flex items-center gap-1 text-slate-400 group-hover:text-emerald-400 transition-colors font-medium min-h-[36px]">
                        <span className="text-xs">Open</span>
                        <ChevronRight className="w-3.5 h-3.5" />
                      </div>
                    </div>
                  </div>

                </div>
              );
            })
          )}
        </div>
      )}

      {/* View Mode 2: Funnel Matrix with responsive horizontal scroll affordance */}
      {viewMode === 'funnel' && (
        <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden p-3 sm:p-4">
          <div className="text-[11px] text-slate-400 mb-2 flex items-center justify-between lg:hidden">
            <span>Swipe horizontally to view all 12 stages</span>
            <MoveRight className="w-3.5 h-3.5 text-slate-400" />
          </div>

          <div className="overflow-x-auto pb-2">
            <div className="min-w-[1100px] grid grid-cols-12 gap-2 text-xs">
              {STAGES.map((stage) => {
                const stageDeals = deals.filter((d) => d.stage === stage.id);
                return (
                  <div key={stage.id} className="bg-slate-950/70 border border-slate-800/80 rounded-lg p-2.5 flex flex-col min-h-[380px]">
                    <div className="border-b border-slate-800 pb-2 mb-2">
                      <div className="flex items-center justify-between gap-1">
                        <span className="font-semibold text-slate-200 truncate">{stage.short}</span>
                        <InfoTooltip
                          title={`Gate: ${stage.label}`}
                          content={stage.description}
                          badge="Stage Gate"
                          position="bottom"
                        />
                      </div>
                      <div className="text-[10px] text-slate-400 font-mono tabular-nums">
                        {stageDeals.length} deal{stageDeals.length !== 1 ? 's' : ''}
                      </div>
                    </div>

                    <div className="space-y-2 flex-1">
                      {stageDeals.map((d) => (
                        <div
                          key={d.id}
                          onClick={() => onSelectDeal(d)}
                          className="bg-slate-900 border border-slate-800 hover:border-emerald-500/50 p-2 rounded cursor-pointer transition-colors active:scale-98"
                        >
                          <div className="font-medium text-slate-100 truncate text-[11px]">
                            {d.name}
                          </div>
                          <div className="text-[10px] text-slate-400 truncate">
                            {d.organizationName}
                          </div>
                          <div className="flex items-center justify-between text-[10px] mt-1 pt-1 border-t border-slate-800 font-mono">
                            <span className={d.feasibility.underwrittenYield < 125 ? 'text-amber-400' : 'text-slate-300'}>
                              {d.feasibility.underwrittenYield} u
                            </span>
                            <span className="text-emerald-400">
                              {formatCompactCurrency(d.kgdgEconomics.totalDeveloperFee)}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

    </div>
  );
};
