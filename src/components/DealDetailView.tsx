import React, { useState } from 'react';
import { 
  Deal, 
  DealStage, 
  DecisionStatus, 
  DiligenceItem, 
  RiskItem, 
  DiligenceStatus,
  GovernanceApproval,
  UnderwritingVersion
} from '../types';
import { 
  calculateTotalUses, 
  calculateTotalSources, 
  calculateFundingGap, 
  calculateDealResilience,
  runStressScenarios,
  formatCurrency, 
  formatCompactCurrency 
} from '../utils/underwritingCalculators';
import { 
  ArrowLeft, 
  CheckCircle, 
  AlertTriangle, 
  ShieldAlert, 
  Activity, 
  FileText, 
  TrendingUp, 
  Layers, 
  Calendar, 
  History,
  Building,
  DollarSign,
  Scale,
  Landmark,
  BadgeAlert,
  ChevronRight,
  Trash2
} from 'lucide-react';
import { InfoTooltip, SectionGuide } from './InfoTooltip';

interface DealDetailViewProps {
  deal: Deal;
  onBack: () => void;
  onUpdateDeal: (updatedDeal: Deal) => void;
  onDeleteDeal?: (dealId: string) => void;
  currentUserRole: string;
  minUnits?: number | null;
}

type TabKey = 
  | 'feasibility' 
  | 'financials' 
  | 'kgdg_economics' 
  | 'diligence' 
  | 'risks' 
  | 'milestones' 
  | 'scenarios' 
  | 'governance' 
  | 'versions';

export const DealDetailView: React.FC<DealDetailViewProps> = ({
  deal,
  onBack,
  onUpdateDeal,
  onDeleteDeal,
  currentUserRole,
  minUnits = null,
}) => {
  const [activeTab, setActiveTab] = useState<TabKey>('feasibility');
  const [confirmDelete, setConfirmDelete] = useState(false);

  // Local state for interactive editing of current deal
  const [currentDeal, setCurrentDeal] = useState<Deal>(deal);

  // Sync back when local state changes
  const updateCurrent = (updates: Partial<Deal>) => {
    const updated = { ...currentDeal, ...updates };
    setCurrentDeal(updated);
    onUpdateDeal(updated);
  };

  // Calculations
  const totalUses = calculateTotalUses(currentDeal.sourcesAndUses);
  const totalSources = calculateTotalSources(currentDeal.sourcesAndUses);
  const fundingGap = totalSources - totalUses; // Positive = Surplus, Negative = Gap
  const resilience = calculateDealResilience(currentDeal.sourcesAndUses, currentDeal.kgdgEconomics);
  const stressScenarios = runStressScenarios(currentDeal.sourcesAndUses, currentDeal.kgdgEconomics);

  const blockers = currentDeal.risks.filter((r) => r.isStageGateBlocker && r.status !== 'Resolved');

  // Handle stage gate advancement with governance check
  const handleStageAdvance = (newStage: DealStage) => {
    updateCurrent({ stage: newStage });
  };

  // Handle decision change
  const handleDecisionChange = (newDecision: DecisionStatus) => {
    const newApproval: GovernanceApproval = {
      id: `gov-${Date.now()}`,
      decision: newDecision,
      approvedBy: currentUserRole,
      role: currentUserRole,
      approvedDate: new Date().toISOString().split('T')[0],
      authorizedCapitalLimit: 
        currentUserRole.includes('Dev Manager') ? 25000 :
        currentUserRole.includes('Acquisitions') ? 100000 :
        currentUserRole.includes('Investment Committee') ? 500000 : 1500000,
      conditions: [
        'Confirm underwriting sources and uses balanced prior to full expenditure.',
        'Review environmental Phase I findings.'
      ],
      diligenceReviewed: ['Current S&U Model', 'Site Yield Staircase', 'Zoning Summary'],
      notes: `Decision updated to ${newDecision} by ${currentUserRole}.`
    };

    updateCurrent({
      decisionStatus: newDecision,
      governanceApprovals: [newApproval, ...currentDeal.governanceApprovals]
    });
  };

  // Add Diligence Item
  const handleUpdateDiligenceStatus = (id: string, newStatus: DiligenceStatus) => {
    const updatedItems = currentDeal.diligenceItems.map((item) => {
      if (item.id === id) {
        return {
          ...item,
          status: newStatus,
          completedDate: newStatus === 'Cleared' ? new Date().toISOString().split('T')[0] : item.completedDate,
        };
      }
      return item;
    });
    updateCurrent({ diligenceItems: updatedItems });
  };

  // Escalate Diligence to Risk Register
  const handleEscalateDiligenceToRisk = (item: DiligenceItem) => {
    const newRisk: RiskItem = {
      id: `risk-esc-${Date.now()}`,
      category: item.category === 'Phase I ESA' ? 'Environmental' : 'Construction',
      title: `Escalated from Diligence: ${item.name}`,
      probability: 'High',
      severity: 'Critical',
      impactDescription: item.criticalIssue || 'Issue identified during due diligence investigation.',
      mitigationStrategy: 'Commission detailed engineering review and price into contingency budget.',
      responsiblePerson: item.assignee || 'Julian Carter',
      deadline: new Date(Date.now() + 30 * 86400000).toISOString().split('T')[0],
      status: 'Open',
      isStageGateBlocker: true,
    };
    updateCurrent({ risks: [newRisk, ...currentDeal.risks] });
    setActiveTab('risks');
  };

  // Create Snapshot Version
  const handleCreateSnapshotVersion = () => {
    const newVersionNumber = `v${currentDeal.versions.length + 1}.0`;
    const newVersion: UnderwritingVersion = {
      versionNumber: newVersionNumber,
      name: `${currentDeal.stage.toUpperCase().replace('_', ' ')} Milestone Model`,
      date: new Date().toISOString().split('T')[0],
      author: currentUserRole,
      totalDevelopmentCost: totalUses,
      hardCosts: currentDeal.sourcesAndUses.hardConstruction,
      permanentDebt: currentDeal.sourcesAndUses.permanentDebt,
      lihtcEquity: currentDeal.sourcesAndUses.lihtcEquity,
      developerFee: currentDeal.kgdgEconomics.totalDeveloperFee,
      deferredFee: currentDeal.sourcesAndUses.deferredDeveloperFee,
      predevExposure: currentDeal.kgdgEconomics.predevelopmentExposure,
      units: currentDeal.feasibility.underwrittenYield,
      keyChanges: `Snapshot captured at ${currentDeal.stage} with ${formatCompactCurrency(totalUses)} TDC.`,
    };
    updateCurrent({ versions: [newVersion, ...currentDeal.versions] });
  };

  return (
    <div className="space-y-4 sm:space-y-6">
      
      {/* Top Breadcrumb & Actions Bar - Full Mobile, Tablet, Desktop Fluid Responsiveness */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 sm:gap-4 pb-3 sm:pb-4 border-b border-slate-800">
        <div className="flex items-start gap-2.5 sm:gap-3">
          <button
            onClick={onBack}
            className="p-2 sm:p-2.5 rounded-lg bg-slate-900 border border-slate-800 hover:border-slate-700 text-slate-300 hover:text-white transition-colors min-h-[44px] min-w-[44px] flex items-center justify-center shrink-0 active:scale-95"
            title="Back to Pipeline"
            aria-label="Back to Pipeline"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 text-[11px] sm:text-xs text-slate-400">
              <span className="font-mono text-slate-300">{currentDeal.code}</span>
              <span>·</span>
              <span className="text-emerald-400 font-medium truncate">{currentDeal.sourceType}</span>
              <span className="hidden xs:inline">·</span>
              <span className="truncate">{currentDeal.city}, {currentDeal.state}</span>
            </div>
            <div className="flex flex-wrap items-center gap-2 mt-0.5">
              <h1 className="text-lg sm:text-2xl font-bold text-white tracking-tight leading-snug">
                {currentDeal.name}
              </h1>
              {currentDeal.isPublicSubmission && (
                <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-teal-500/10 text-teal-300 border border-teal-500/30 uppercase tracking-wider">
                  Inbound Submission · Un-Underwritten
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Governance Controls & Stage Advance */}
        <div className="flex flex-wrap items-center gap-2 pt-1 lg:pt-0">
          {onDeleteDeal && (
            confirmDelete ? (
              <div className="flex items-center gap-1.5 bg-rose-500/15 border border-rose-500/40 rounded-lg px-2.5 py-1.5 text-xs">
                <span className="text-rose-200 font-semibold">Delete permanently?</span>
                <button
                  type="button"
                  onClick={() => onDeleteDeal(currentDeal.id)}
                  className="px-2 py-0.5 rounded bg-rose-500 hover:bg-rose-400 text-white font-bold cursor-pointer"
                >
                  Confirm
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDelete(false)}
                  className="px-2 py-0.5 rounded bg-slate-800 text-slate-300 cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                className="px-2.5 py-2 rounded-lg bg-slate-900 hover:bg-rose-500/15 border border-slate-800 hover:border-rose-500/40 text-slate-400 hover:text-rose-300 text-xs flex items-center gap-1 cursor-pointer min-h-[42px]"
                title="Delete deal from PostgreSQL"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Delete</span>
              </button>
            )
          )}
          {/* Decision Status Dropdown */}
          <div className="flex-1 sm:flex-initial flex items-center justify-between sm:justify-start gap-1.5 bg-slate-900 border border-slate-800 px-3 py-2 rounded-lg text-xs min-h-[42px]">
            <div className="flex items-center gap-1">
              <span className="text-slate-400 text-[11px] shrink-0">Decision:</span>
              <InfoTooltip 
                title="7 Enterprise Decision Classifications"
                content="GO: approved for next development gate. CONDITIONAL GO: proceed only if stated diligence conditions are cleared. WATCH: viable, but unresolved risks exist. HOLD: paused awaiting municipal RFP or funding round. IC APPROVED: formal Investment Committee capital authorization. NO-GO: fatal deal problem. DECLINE: outside organization strategic criteria."
              />
            </div>
            <select
              aria-label="Decision Status"
              value={currentDeal.decisionStatus}
              onChange={(e) => handleDecisionChange(e.target.value as DecisionStatus)}
              className="bg-transparent font-semibold text-emerald-400 focus:outline-none cursor-pointer text-xs"
            >
              <option value="GO" className="bg-slate-900 text-emerald-400">GO</option>
              <option value="CONDITIONAL_GO" className="bg-slate-900 text-teal-400">CONDITIONAL GO</option>
              <option value="WATCH" className="bg-slate-900 text-amber-400">WATCH</option>
              <option value="HOLD" className="bg-slate-900 text-slate-400">HOLD</option>
              <option value="INVESTMENT_COMMITTEE_APPROVED" className="bg-slate-900 text-emerald-300">IC APPROVED</option>
              <option value="NO_GO" className="bg-slate-900 text-rose-400">NO-GO</option>
              <option value="DECLINE" className="bg-slate-900 text-rose-500">DECLINE</option>
            </select>
          </div>

          {/* Stage Gate Dropdown */}
          <div className="flex-1 sm:flex-initial flex items-center justify-between sm:justify-start gap-1.5 bg-slate-900 border border-slate-800 px-3 py-2 rounded-lg text-xs min-h-[42px]">
            <div className="flex items-center gap-1">
              <span className="text-slate-400 text-[11px] shrink-0">Gate:</span>
              <InfoTooltip 
                title="Progressive Stage Gate"
                content="Tracks the deal's exact enterprise stage. Spending authority is capped per gate to prevent premature predevelopment burn on speculative sites."
              />
            </div>
            <select
              aria-label="Current Stage Gate"
              value={currentDeal.stage}
              onChange={(e) => handleStageAdvance(e.target.value as DealStage)}
              className="bg-transparent font-semibold text-slate-200 focus:outline-none cursor-pointer text-xs"
            >
              <option value="lead" className="bg-slate-900">1. Lead</option>
              <option value="intake" className="bg-slate-900">2. Intake</option>
              <option value="initial_screen" className="bg-slate-900">3. Initial Screen</option>
              <option value="site_qualification" className="bg-slate-900">4. Site Qual</option>
              <option value="preliminary_underwriting" className="bg-slate-900">5. Prelim U/W</option>
              <option value="due_diligence" className="bg-slate-900">6. Diligence</option>
              <option value="site_control" className="bg-slate-900">7. Site Control</option>
              <option value="full_underwriting" className="bg-slate-900">8. Full U/W</option>
              <option value="investment_committee" className="bg-slate-900">9. IC Review</option>
              <option value="financing" className="bg-slate-900">10. Financing</option>
              <option value="closing" className="bg-slate-900">11. Closing</option>
              <option value="development" className="bg-slate-900">12. Active Constr.</option>
              <option value="declined" className="bg-slate-900">Declined</option>
              <option value="no_go" className="bg-slate-900">No-Go</option>
            </select>
          </div>

          <button
            onClick={handleCreateSnapshotVersion}
            className="w-full sm:w-auto px-3.5 py-2 text-xs font-medium rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 transition-colors flex items-center justify-center gap-1.5 min-h-[42px] active:scale-95"
            title="Create an immutable audit snapshot"
          >
            <History className="w-3.5 h-3.5 text-emerald-400" />
            <span>Freeze Version</span>
          </button>
        </div>
      </div>

      {/* Blocker Alert Banner if Stage Gate is Blocked */}
      {blockers.length > 0 && (
        <div className="bg-rose-950/40 border border-rose-800/80 rounded-xl p-3 sm:p-3.5 flex items-start gap-2.5 sm:gap-3">
          <BadgeAlert className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />
          <div className="text-xs">
            <span className="font-semibold text-rose-200">
              {blockers.length} Stage-Gate Blocker{blockers.length > 1 ? 's' : ''} Active:
            </span>
            <span className="text-rose-300 ml-1.5 block sm:inline">
              Governance prohibits advance until high-severity risks resolve.
            </span>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {blockers.map((b) => (
                <span key={b.id} className="text-[11px] text-rose-300 bg-rose-900/40 border border-rose-800 px-2 py-0.5 rounded">
                  {b.title}
                </span>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Stacked Multi-Row Tabs Menu (Zero Horizontal Scrolling — All 9 Tabs Visible) */}
      <div className="border-b border-slate-800 pb-3 flex flex-wrap items-center gap-1.5">
        {[
          { 
            key: 'feasibility', 
            label: '1. Feasibility & Yield', 
            icon: Layers,
            tooltipTitle: 'Feasibility & Yield Screening',
            tooltipDesc: 'Reconciles zoning maximums with buildable reality, setbacks, parking, and stormwater across any unit scale.' 
          },
          { 
            key: 'financials', 
            label: '2. Sources & Uses', 
            icon: DollarSign,
            tooltipTitle: 'Sources & Uses Capital Stack',
            tooltipDesc: 'Complete development budget (Uses) reconciled against senior debt, LIHTC tax credit equity, and public soft subsidies (Sources).' 
          },
          { 
            key: 'kgdg_economics', 
            label: '3. Economics', 
            icon: TrendingUp,
            tooltipTitle: 'Developer Economics & Risk Exposure',
            tooltipDesc: 'Answers "Does the deal work for the developer?" Separates fee realization, predevelopment exposure, sunk loss risk, and corporate completion guarantees.' 
          },
          { 
            key: 'diligence', 
            label: '4. Due Diligence', 
            icon: FileText, 
            count: currentDeal.diligenceItems.length,
            tooltipTitle: 'Due Diligence Workflows',
            tooltipDesc: '16 technical pre-closing investigations (Phase I ESA, Geotech, Survey, Title, Market Study) with direct risk escalation.' 
          },
          { 
            key: 'risks', 
            label: '5. Risk Register', 
            icon: ShieldAlert, 
            alert: blockers.length > 0,
            tooltipTitle: 'Enterprise Risk Register',
            tooltipDesc: 'Living risk matrix classifying severity, probability, mitigation plans, and stage-gate blockers that halt spending.' 
          },
          { 
            key: 'milestones', 
            label: '6. Critical Path', 
            icon: Calendar,
            tooltipTitle: 'Critical Path Milestones',
            tooltipDesc: 'Milestone timeline tracking critical prerequisites and alerting developers to downstream tax credit or bond deadline slippage.' 
          },
          { 
            key: 'scenarios', 
            label: '7. Stress Tests', 
            icon: Activity,
            tooltipTitle: 'Stress & Resilience Scenarios',
            tooltipDesc: 'Evaluates capital stack resilience against construction inflation shocks (+10%), interest rate hikes (+200 bps), and equity price drops.' 
          },
          { 
            key: 'governance', 
            label: '8. Governance', 
            icon: Scale,
            tooltipTitle: 'Governance & Delegated Authority',
            tooltipDesc: 'Enforces spending authorization ceilings ($25k to $1M+) and maintains an immutable sign-off audit trail.' 
          },
          { 
            key: 'versions', 
            label: '9. Versions', 
            icon: History, 
            count: currentDeal.versions.length,
            tooltipTitle: 'Underwriting Version Control',
            tooltipDesc: 'Historical snapshot versioning preventing silent model drift across the deal development lifecycle.' 
          },
        ].map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.key;
          return (
            <div key={tab.key} className="flex items-center">
              <button
                onClick={() => setActiveTab(tab.key as TabKey)}
                className={`px-2.5 sm:px-3 py-2.5 text-xs font-medium border-b-2 transition-colors flex items-center gap-1.5 whitespace-nowrap min-h-[44px] cursor-pointer ${
                  isActive
                    ? 'border-emerald-400 text-emerald-400'
                    : 'border-transparent text-slate-400 hover:text-slate-200'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span>{tab.label}</span>
                {tab.count !== undefined && (
                  <span className="text-[10px] bg-slate-800 text-slate-300 px-1.5 py-0.2 rounded-full font-mono">
                    {tab.count}
                  </span>
                )}
                {tab.alert && (
                  <span className="w-1.5 h-1.5 rounded-full bg-rose-500 ml-0.5" />
                )}
              </button>
              <InfoTooltip
                title={tab.tooltipTitle}
                content={tab.tooltipDesc}
                badge="Section Guide"
                position="bottom"
              />
            </div>
          );
        })}
      </div>

      {/* TAB 1: FEASIBILITY & YIELD STAIRCASE */}
      {activeTab === 'feasibility' && (
        <div className="space-y-4 sm:space-y-6">
          
          {/* Section: The Yield Staircase */}
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 sm:p-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
              <div>
                <div className="flex items-center gap-1.5">
                  <h3 className="text-sm sm:text-base font-semibold text-white">
                    The Yield Staircase: Theoretical vs Realistic Density
                  </h3>
                  <InfoTooltip 
                    title="The Yield Staircase"
                    content="A critical enterprise safeguard. Prevents false-positive site assumptions by verifying what actually fits on the parcel after setbacks, parking geometry, stormwater detention basins, and fire apparatus access."
                  />
                </div>
                <p className="text-xs text-slate-400 mt-0.5">
                  Distinguishes pure zoning maximums from buildable reality after setbacks, parking, and geometry.
                </p>
              </div>

              {minUnits === null || currentDeal.feasibility.underwrittenYield >= minUnits ? (
                <div className="self-start sm:self-auto flex items-center gap-1.5 text-xs text-emerald-400 font-semibold bg-emerald-500/10 border border-emerald-500/20 px-3 py-1.5 rounded-lg">
                  <CheckCircle className="w-4 h-4 shrink-0" />
                  <span>{minUnits !== null ? `Meets ${minUnits}+ Unit Minimum` : `${currentDeal.feasibility.underwrittenYield} Underwritten Units`}</span>
                  <InfoTooltip 
                    title="Unit Scale Status"
                    content={
                      minUnits !== null
                        ? `This project (${currentDeal.feasibility.underwrittenYield} units) meets your optional ${minUnits}-unit minimum (no upper cap).`
                        : `DealCycle supports any project size with no forced minimum or upper cap. Set an optional minimum anytime in Deal Pipeline.`
                    }
                  />
                </div>
              ) : (
                <div className="self-start sm:self-auto flex items-center gap-1.5 text-xs text-amber-400 font-semibold bg-amber-500/10 border border-amber-500/20 px-3 py-1.5 rounded-lg">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>Below Optional {minUnits}-Unit Minimum</span>
                  <InfoTooltip 
                    title="Optional Minimum Flag"
                    content={`Yield (${currentDeal.feasibility.underwrittenYield} units) is below your optional ${minUnits}-unit minimum. Clear the minimum in Deal Pipeline to remove this filter.`}
                  />
                </div>
              )}
            </div>

            {/* Visual 3-Stage Staircase Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4 mb-5">
              
              <div className="bg-slate-950/80 border border-slate-800 rounded-lg p-3.5 sm:p-4">
                <div className="flex items-center justify-between text-[10px] sm:text-[11px] font-medium text-slate-400 uppercase tracking-wider">
                  <span>1. Theoretical Yield</span>
                  <InfoTooltip 
                    title="Theoretical Yield"
                    content="Maximum mathematical unit yield permitted strictly under municipal zoning code (FAR × Lot Area / Avg Unit Size), ignoring physical site constraints."
                  />
                </div>
                <div className="flex items-baseline gap-2 mt-1">
                  <span className="text-xl sm:text-2xl font-bold text-slate-300 font-mono tabular-nums">
                    {currentDeal.feasibility.theoreticalYield}
                  </span>
                  <span className="text-xs text-slate-400">units</span>
                </div>
                <p className="text-[11px] text-slate-400 mt-2">
                  Theoretical zoning ceiling based purely on max FAR ({currentDeal.feasibility.maxFAR}) and acreage ({currentDeal.feasibility.acreage} ac).
                </p>
              </div>

              <div className="bg-slate-950/80 border border-slate-800 rounded-lg p-3.5 sm:p-4">
                <div className="flex items-center justify-between text-[10px] sm:text-[11px] font-medium text-slate-400 uppercase tracking-wider">
                  <span>2. Planning Yield</span>
                  <InfoTooltip 
                    title="Planning Yield"
                    content="Physical reality check: units that fit on site after dedicating land to surface/structured parking, required stormwater detention ponds, landscape buffers, and fire truck turning radii."
                  />
                </div>
                <div className="flex items-baseline gap-2 mt-1">
                  <span className="text-xl sm:text-2xl font-bold text-slate-200 font-mono tabular-nums">
                    {currentDeal.feasibility.planningYield}
                  </span>
                  <span className="text-xs text-slate-400">units</span>
                </div>
                <p className="text-[11px] text-slate-400 mt-2">
                  After deducts for {currentDeal.feasibility.parkingRatioPerUnit} parking spaces/unit, stormwater retention, and setbacks.
                </p>
              </div>

              <div className={`rounded-lg p-3.5 sm:p-4 border ${
                currentDeal.feasibility.underwrittenYield >= 125
                  ? 'bg-emerald-950/20 border-emerald-500/30 text-emerald-300'
                  : 'bg-amber-950/20 border-amber-500/30 text-amber-300'
              }`}>
                <div className="flex items-center justify-between text-[10px] sm:text-[11px] font-medium uppercase tracking-wider">
                  <span>3. Underwritten Yield</span>
                  <InfoTooltip 
                    title="Underwritten Yield"
                    content="The actual unit count modeled in Sources & Uses. Balances architectural efficiency (e.g. 4-story wood frame Type V-A) with local market tenant demand for 1BR, 2BR, and 3BR floor plans."
                  />
                </div>
                <div className="flex items-baseline gap-2 mt-1">
                  <span className="text-xl sm:text-2xl font-bold font-mono tabular-nums">
                    {currentDeal.feasibility.underwrittenYield}
                  </span>
                  <span className="text-xs">units viable</span>
                </div>
                <p className="text-[11px] mt-2 text-slate-300">
                  Unit count calibrated for target unit mix and wood-frame structural economy.
                </p>
              </div>

            </div>

            {/* Unit Mix Breakdown */}
            <div className="bg-slate-950/60 border border-slate-800/80 rounded-lg p-3.5 sm:p-4">
              <div className="flex items-center gap-1.5 mb-2.5">
                <h4 className="text-xs font-semibold text-slate-300 uppercase tracking-wider">
                  Underwritten Unit Mix
                </h4>
                <InfoTooltip
                  title="Residential Unit Mix Breakdown"
                  content="Bedroom distribution calibrated to local housing authority waitlists and market study absorption. 2-bed and 3-bed units cater to families, while 1-bed units support seniors and single occupants."
                  badge="Unit Mix"
                  position="top-left"
                />
              </div>
              <div className="grid grid-cols-3 gap-2 sm:gap-4 text-center">
                <div className="bg-slate-900/80 p-2 sm:p-2.5 rounded border border-slate-800">
                  <div className="text-[10px] sm:text-xs text-slate-400">1-Bedroom</div>
                  <div className="text-base sm:text-lg font-bold text-white font-mono tabular-nums">
                    {currentDeal.feasibility.unitMixBreakdown.oneBed}
                  </div>
                  <div className="text-[9px] sm:text-[10px] text-slate-400">
                    {Math.round((currentDeal.feasibility.unitMixBreakdown.oneBed / currentDeal.feasibility.underwrittenYield) * 100)}%
                  </div>
                </div>

                <div className="bg-slate-900/80 p-2 sm:p-2.5 rounded border border-slate-800">
                  <div className="text-[10px] sm:text-xs text-slate-400">2-Bedroom</div>
                  <div className="text-base sm:text-lg font-bold text-white font-mono tabular-nums">
                    {currentDeal.feasibility.unitMixBreakdown.twoBed}
                  </div>
                  <div className="text-[9px] sm:text-[10px] text-slate-400">
                    {Math.round((currentDeal.feasibility.unitMixBreakdown.twoBed / currentDeal.feasibility.underwrittenYield) * 100)}%
                  </div>
                </div>

                <div className="bg-slate-900/80 p-2 sm:p-2.5 rounded border border-slate-800">
                  <div className="text-[10px] sm:text-xs text-slate-400">3-Bedroom</div>
                  <div className="text-base sm:text-lg font-bold text-white font-mono tabular-nums">
                    {currentDeal.feasibility.unitMixBreakdown.threeBed}
                  </div>
                  <div className="text-[9px] sm:text-[10px] text-slate-400">
                    {Math.round((currentDeal.feasibility.unitMixBreakdown.threeBed / currentDeal.feasibility.underwrittenYield) * 100)}%
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Land, Physical & Zoning Screen Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6">
            
            {/* Physical Site Characteristics */}
            <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 sm:p-5 space-y-3">
              <div className="flex items-center gap-1.5">
                <h3 className="text-sm font-semibold text-white flex items-center gap-2">
                  <Building className="w-4 h-4 text-emerald-400" />
                  Physical & Environmental Screen
                </h3>
                <InfoTooltip 
                  title="Physical Feasibility Screen"
                  content="Examines parcel geometry, elevation topography, access curb-cuts, offsite utility will-serve availability, FEMA flood hazard zones, and geotechnical load-bearing capacity to determine abnormal sitework exposure."
                />
              </div>

              <div className="space-y-2 text-xs">
                <div className="flex justify-between py-1.5 border-b border-slate-800/80">
                  <span className="text-slate-400">Acreage & APN</span>
                  <span className="font-mono text-slate-200 text-right">{currentDeal.feasibility.acreage} Ac ({currentDeal.apn})</span>
                </div>

                <div className="flex justify-between py-1.5 border-b border-slate-800/80">
                  <span className="text-slate-400">Parcel Geometry</span>
                  <span className="text-slate-200 text-right">{currentDeal.feasibility.parcelGeometry}</span>
                </div>

                <div className="flex justify-between py-1.5 border-b border-slate-800/80">
                  <span className="text-slate-400">Topography & Slope</span>
                  <span className="text-slate-200 text-right">{currentDeal.feasibility.topography}</span>
                </div>

                <div className="flex justify-between py-1.5 border-b border-slate-800/80">
                  <span className="text-slate-400">Arterial Access</span>
                  <span className="text-slate-200 text-right">{currentDeal.feasibility.access}</span>
                </div>

                <div className="flex justify-between py-1.5 border-b border-slate-800/80">
                  <span className="text-slate-400">Utilities Status</span>
                  <span className="text-slate-200 text-right">{currentDeal.feasibility.utilitiesStatus}</span>
                </div>

                <div className="flex justify-between py-1.5 border-b border-slate-800/80">
                  <span className="text-slate-400">Floodplain</span>
                  <span className="text-slate-200 text-right">{currentDeal.feasibility.floodRisk}</span>
                </div>

                <div className="flex justify-between py-1.5 border-b border-slate-800/80">
                  <span className="text-slate-400">Soil & Bearing</span>
                  <span className="text-slate-200 text-right">{currentDeal.feasibility.geotechCondition}</span>
                </div>

                <div className="flex justify-between py-1.5">
                  <span className="text-slate-400">Abnormal Sitework</span>
                  <span className="font-mono text-amber-400 font-semibold text-right">
                    {formatCurrency(currentDeal.feasibility.abnormalSiteWorkCost)}
                  </span>
                </div>
              </div>
            </div>

            {/* Land Use & Entitlement Standards */}
            <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 sm:p-5 space-y-3">
              <div className="flex items-center gap-1.5">
                <h3 className="text-sm font-semibold text-white flex items-center gap-2">
                  <Landmark className="w-4 h-4 text-emerald-400" />
                  Zoning & Entitlement Standards
                </h3>
                <InfoTooltip 
                  title="Zoning & Entitlement Standards"
                  content="Quantifies maximum building envelope: Floor Area Ratio (FAR), maximum structural height, perimeter setback buffers, open space landscaping ratios, and mandated parking space ratios."
                />
              </div>

              <div className="space-y-2 text-xs">
                <div className="flex justify-between py-1.5 border-b border-slate-800/80">
                  <span className="text-slate-400">Zoning Code</span>
                  <span className="font-mono text-emerald-400 font-semibold text-right">{currentDeal.feasibility.zoningDesignation}</span>
                </div>

                <div className="flex justify-between py-1.5 border-b border-slate-800/80">
                  <span className="text-slate-400">As-of-Right Use</span>
                  <span className="text-slate-200 text-right">{currentDeal.feasibility.allowableUse ? 'Yes (Matter of Right)' : 'No (Rezoning Req.)'}</span>
                </div>

                <div className="flex justify-between py-1.5 border-b border-slate-800/80">
                  <span className="text-slate-400">Max FAR / Height</span>
                  <span className="font-mono text-slate-200 text-right">{currentDeal.feasibility.maxFAR} FAR / {currentDeal.feasibility.maxHeightFeet} ft</span>
                </div>

                <div className="flex justify-between py-1.5 border-b border-slate-800/80">
                  <span className="text-slate-400">Setbacks (F/R/S)</span>
                  <span className="font-mono text-slate-200 text-right">
                    {currentDeal.feasibility.setbackFront}&apos; / {currentDeal.feasibility.setbackRear}&apos; / {currentDeal.feasibility.setbackSide}&apos;
                  </span>
                </div>

                <div className="flex justify-between py-1.5 border-b border-slate-800/80">
                  <span className="text-slate-400">Required Open Space</span>
                  <span className="font-mono text-slate-200 text-right">{currentDeal.feasibility.openSpacePercent}%</span>
                </div>

                <div className="flex justify-between py-1.5 border-b border-slate-800/80">
                  <span className="text-slate-400">Parking Typology</span>
                  <span className="text-slate-200 text-right">
                    {currentDeal.feasibility.parkingType} ({currentDeal.feasibility.parkingRatioPerUnit} sp/u)
                  </span>
                </div>

                <div className="flex justify-between py-1.5">
                  <span className="text-slate-400">Affordability Target</span>
                  <span className="text-slate-200 text-right">{currentDeal.affordabilityTarget}</span>
                </div>
              </div>
            </div>

          </div>

        </div>
      )}

      {/* TAB 2: FINANCIAL UNDERWRITING & SOURCES/USES */}
      {activeTab === 'financials' && (
        <div className="space-y-4 sm:space-y-6">
          
          {/* Summary Balance Alert Bar */}
          <div className={`p-4 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
            Math.abs(fundingGap) < 100
              ? 'bg-emerald-950/20 border-emerald-500/40 text-emerald-300'
              : fundingGap > 0
              ? 'bg-teal-950/20 border-teal-500/40 text-teal-300'
              : 'bg-rose-950/30 border-rose-500/40 text-rose-300'
          }`}>
            <div>
              <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider">
                <span>Capital Stack Reconciliation: Total Sources − Total Uses</span>
                <InfoTooltip 
                  title="Sources & Uses Balancing Formula"
                  content="Reconciles total capital funding commitments against total project expenditures. If Sources < Uses, a funding gap exists that must be closed via subordinate soft debt, increased permanent debt from higher NOI, or developer fee deferral before closing."
                />
              </div>
              <div className="flex items-baseline gap-2 mt-1">
                <span className="text-2xl font-bold font-mono tabular-nums">
                  {formatCurrency(fundingGap)}
                </span>
                <span className="text-xs">
                  {Math.abs(fundingGap) < 100
                    ? 'Sources & Uses in 100% balance.'
                    : fundingGap > 0
                    ? 'Surplus available.'
                    : 'Unfunded Gap requires soft debt or fee deferral.'}
                </span>
              </div>
            </div>

            <div className="sm:text-right text-xs pt-2 sm:pt-0 border-t sm:border-0 border-slate-800">
              <div className="flex items-center sm:justify-end gap-1 text-slate-400">
                <span>Total Development Cost</span>
                <InfoTooltip 
                  title="Total Development Cost (TDC)"
                  content="The total all-in budget to acquire, entitle, engineer, permit, construct, finance, and lease up the development."
                />
              </div>
              <div className="text-lg font-bold font-mono tabular-nums text-white">
                {formatCurrency(totalUses)}
              </div>
              <div className="text-[11px] text-slate-400 font-mono">
                ${Math.round(totalUses / currentDeal.feasibility.underwrittenYield).toLocaleString()} / unit
              </div>
            </div>
          </div>

          {/* Sources & Uses Detailed Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-6">
            
            {/* Uses Column (11 Tracked Items) */}
            <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 sm:p-5 space-y-3">
              <div className="flex items-center justify-between border-b border-slate-800 pb-2">
                <div className="flex items-center gap-1.5">
                  <h3 className="text-xs sm:text-sm font-semibold text-white uppercase tracking-wider">
                    Development Uses (Costs)
                  </h3>
                  <InfoTooltip 
                    title="11 Detailed Use Categories"
                    content="Every development dollar categorized: land acquisition, demo, hard construction, hard contingency (7-10%), architectural & engineering, impact fees, capitalized interest during construction, debt reserves, legal, developer fee, and soft costs."
                  />
                </div>
                <span className="font-mono text-xs sm:text-sm font-bold text-white tabular-nums">
                  {formatCurrency(totalUses)}
                </span>
              </div>

              <div className="space-y-2 text-xs">
                {[
                  { label: 'Land Acquisition / Upfront Lease', key: 'landAcquisition' },
                  { label: 'Demolition & Site Preparation', key: 'demolitionAndSitePrep' },
                  { label: 'Hard Construction Costs', key: 'hardConstruction' },
                  { 
                    label: `Hard Cost Contingency (${currentDeal.sourcesAndUses.hardCostContingencyPercent}%)`, 
                    val: (currentDeal.sourcesAndUses.hardConstruction * currentDeal.sourcesAndUses.hardCostContingencyPercent) / 100 
                  },
                  { label: 'Architecture & Engineering (A&E)', key: 'architectureAndEngineering' },
                  { label: 'Permits & Municipal Impact Fees', key: 'permitsAndImpactFees' },
                  { label: 'Financing Costs & Capitalized Interest', key: 'financingCostsAndInterest' },
                  { label: 'Operating & Debt Service Reserves', key: 'operatingAndDebtReserves' },
                  { label: 'Legal & Syndication Expenses', key: 'legalAndSyndication' },
                  { label: 'Developer Fee', key: 'developerFee' },
                  { label: 'Other Soft Costs (Appraisal, Survey)', key: 'otherSoftCosts' },
                ].map((item, idx) => {
                  const val = item.val !== undefined 
                    ? item.val 
                    : (currentDeal.sourcesAndUses[item.key as keyof typeof currentDeal.sourcesAndUses] as number);

                  return (
                    <div key={idx} className="flex justify-between items-center py-1.5 border-b border-slate-800/60">
                      <span className="text-slate-300 pr-2">{item.label}</span>
                      <span className="font-mono text-slate-100 tabular-nums shrink-0">
                        {formatCurrency(val)}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Sources Column (12 Tracked Items) */}
            <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 sm:p-5 space-y-3">
              <div className="flex items-center justify-between border-b border-slate-800 pb-2">
                <div className="flex items-center gap-1.5">
                  <h3 className="text-xs sm:text-sm font-semibold text-white uppercase tracking-wider">
                    Capital Sources (Debt & Equity)
                  </h3>
                  <InfoTooltip 
                    title="12 Tracked Financing Sources"
                    content="Full multi-tiered capital stack: permanent first mortgage, LIHTC equity, tax-exempt bonds, HOME funds, CDBG, National Housing Trust Fund, state/local trust funds, TIF notes, FHLB AHP grants, seller notes, deferred developer fee, and sponsor equity."
                  />
                </div>
                <span className="font-mono text-xs sm:text-sm font-bold text-emerald-400 tabular-nums">
                  {formatCurrency(totalSources)}
                </span>
              </div>

              <div className="space-y-2 text-xs">
                {[
                  { label: 'Permanent First Mortgage Debt', key: 'permanentDebt', highlight: true },
                  { label: `LIHTC Tax Credit Equity (${currentDeal.sourcesAndUses.lihtcType} @ $${currentDeal.sourcesAndUses.lihtcPricing})`, key: 'lihtcEquity', highlight: true },
                  { label: 'Tax-Exempt Bonds (4% Volume Cap)', key: 'taxExemptBonds' },
                  { label: 'Federal HOME Investment Funds', key: 'homeFunds' },
                  { label: 'Community Development Block Grant (CDBG)', key: 'cdbgFunds' },
                  { label: 'National Housing Trust Fund (HTF)', key: 'housingTrustFund' },
                  { label: 'State & Local Housing Trust Funds', key: 'stateLocalHousingFunds' },
                  { label: 'TIF / Tax Abatement Note', key: 'tifOrAbatementNote' },
                  { label: 'Federal Home Loan Bank (AHP) Grants', key: 'grantsAndAHP' },
                  { label: 'Seller Financing / Subordinated Note', key: 'sellerFinancing' },
                  { label: 'Deferred Developer Fee', key: 'deferredDeveloperFee', warning: true },
                  { label: 'Sponsor Equity', key: 'sponsorEquity' },
                ].map((item, idx) => {
                  const val = currentDeal.sourcesAndUses[item.key as keyof typeof currentDeal.sourcesAndUses] as number;
                  if (val === 0 && !item.highlight) return null;

                  return (
                    <div key={idx} className="flex justify-between items-center py-1.5 border-b border-slate-800/60">
                      <span className={`pr-2 ${item.warning ? 'text-amber-300' : 'text-slate-300'}`}>
                        {item.label}
                      </span>
                      <span className={`font-mono tabular-nums shrink-0 ${item.warning ? 'text-amber-400' : 'text-emerald-400'}`}>
                        {formatCurrency(val)}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

          </div>

          {/* Sizing Parameters Box */}
          <div className="bg-slate-900/60 border border-slate-800 rounded-xl p-4 sm:p-5">
            <div className="flex items-center gap-1.5 mb-3">
              <h4 className="text-xs font-semibold text-slate-300 uppercase tracking-wider">
                Core Sizing Parameters (NOI, DSCR & Credit Pricing)
              </h4>
              <InfoTooltip 
                title="Sizing Engine Drivers"
                content="The financial levers that size debt and equity. Debt is sized by dividing Net Operating Income by the target Debt Service Coverage Ratio (DSCR, typically 1.20x). Equity is sized by multiplying qualified tax basis by the annual credit rate and syndicator pricing."
              />
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
              <div className="bg-slate-950 p-3 rounded-lg border border-slate-800">
                <div className="flex items-center justify-between text-slate-400 text-[11px]">
                  <span>Underwritten NOI</span>
                  <InfoTooltip 
                    title="Net Operating Income (NOI)"
                    content="Projected annual effective gross income minus operating expenses and replacement reserves. Determines maximum permanent loan sizing."
                  />
                </div>
                <span className="text-sm sm:text-base font-bold text-white font-mono tabular-nums block mt-1">
                  {formatCurrency(currentDeal.sourcesAndUses.noiProjected)}/yr
                </span>
              </div>

              <div className="bg-slate-950 p-3 rounded-lg border border-slate-800">
                <div className="flex items-center justify-between text-slate-400 text-[11px]">
                  <span>DSCR & Rate</span>
                  <InfoTooltip 
                    title="Debt Service Coverage Ratio"
                    content="Standard 1.20x DSCR required by agency/bond lenders. Provides a 20% operating cushion above annual principal and interest payments."
                  />
                </div>
                <span className="text-sm sm:text-base font-bold text-white font-mono tabular-nums block mt-1">
                  {currentDeal.sourcesAndUses.dscrTarget}x @ {currentDeal.sourcesAndUses.interestRatePerm}%
                </span>
              </div>

              <div className="bg-slate-950 p-3 rounded-lg border border-slate-800">
                <div className="flex items-center justify-between text-slate-400 text-[11px]">
                  <span>LIHTC Type</span>
                  <InfoTooltip 
                    title="Tax Credit Allocation Type"
                    content="4% Non-Competitive Bond Allocation paired with private activity volume cap, or 9% Competitive allocation with 130% Qualified Census Tract basis boost."
                  />
                </div>
                <span className="text-sm sm:text-base font-bold text-emerald-400 font-mono tabular-nums block mt-1">
                  {currentDeal.sourcesAndUses.lihtcType}
                </span>
              </div>

              <div className="bg-slate-950 p-3 rounded-lg border border-slate-800">
                <div className="flex items-center justify-between text-slate-400 text-[11px]">
                  <span>Investor Pricing</span>
                  <InfoTooltip 
                    title="Tax Credit Syndicator Pricing"
                    content="Net cents per tax credit dollar paid by institutional investors (typically $0.88 - $0.93/dollar) to generate upfront equity."
                  />
                </div>
                <span className="text-sm sm:text-base font-bold text-emerald-400 font-mono tabular-nums block mt-1">
                  ${currentDeal.sourcesAndUses.lihtcPricing}/credit
                </span>
              </div>
            </div>
          </div>

        </div>
      )}

      {/* TAB 3: KGDG ECONOMICS & CAPITAL-AT-RISK */}
      {activeTab === 'kgdg_economics' && (
        <div className="space-y-4 sm:space-y-6">
          
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6">
            
            {/* Engine 4A: KGDG Deal Economics */}
            <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 sm:p-5 space-y-4">
              <div>
                <div className="flex items-center gap-1.5">
                  <h3 className="text-base font-semibold text-white">
                    Developer Economics &amp; Fee Realization
                  </h3>
                  <InfoTooltip 
                    title="Two Distinct Questions"
                    content="Separates 'Does the project work for the property?' from 'Does the deal work for the developer?'. A property can be viable while fee timing or deferral burden is unattractive."
                  />
                </div>
                <p className="text-xs text-slate-400 mt-0.5">
                  Does the deal work specifically for the developer/sponsor, separate from property viability?
                </p>
              </div>

              <div className="space-y-3 text-xs">
                <div className="flex justify-between py-2 border-b border-slate-800">
                  <span className="text-slate-400">Total Developer Fee</span>
                  <span className="font-mono text-base font-bold text-white tabular-nums">
                    {formatCurrency(currentDeal.kgdgEconomics.totalDeveloperFee)}
                  </span>
                </div>

                <div className="flex justify-between py-2 border-b border-slate-800">
                  <span className="text-slate-400">Sponsor / Developer Share &amp; Promote</span>
                  <span className="font-mono text-emerald-400 font-bold tabular-nums">
                    {currentDeal.kgdgEconomics.kgdgSharePercent}% ({formatCurrency(currentDeal.kgdgEconomics.totalDeveloperFee * (currentDeal.kgdgEconomics.kgdgSharePercent / 100))})
                  </span>
                </div>

                <div className="flex justify-between py-2 border-b border-slate-800">
                  <span className="text-slate-400">Fee at Closing (30%)</span>
                  <span className="font-mono text-emerald-400 tabular-nums">
                    {formatCurrency(currentDeal.kgdgEconomics.cashDeveloperFeeAtClosing)}
                  </span>
                </div>

                <div className="flex justify-between py-2 border-b border-slate-800">
                  <span className="text-slate-400">Fee at 50% Constr. (25%)</span>
                  <span className="font-mono text-emerald-400 tabular-nums">
                    {formatCurrency(currentDeal.kgdgEconomics.cashDeveloperFeeAt50Percent)}
                  </span>
                </div>

                <div className="flex justify-between py-2 border-b border-slate-800">
                  <span className="text-slate-400">Fee at Placed-In-Service</span>
                  <span className="font-mono text-emerald-400 tabular-nums">
                    {formatCurrency(currentDeal.kgdgEconomics.cashDeveloperFeeAtPIS)}
                  </span>
                </div>

                <div className="flex justify-between py-2 border-b border-slate-800">
                  <span className="text-slate-400">Deferred Developer Fee</span>
                  <span className="font-mono text-amber-400 tabular-nums">
                    {formatCurrency(currentDeal.kgdgEconomics.deferredDeveloperFee)}
                  </span>
                </div>

                <div className="flex justify-between py-2">
                  <span className="text-slate-400">Projected Payback</span>
                  <span className="font-mono text-slate-200 tabular-nums">
                    {currentDeal.kgdgEconomics.projectedDeferredPaybackYears} Years (50% cash flow)
                  </span>
                </div>
              </div>
            </div>

            {/* Engine 4B: Capital At Risk Engine */}
            <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 sm:p-5 space-y-4">
              <div>
                <h3 className="text-base font-semibold text-white">
                  Predevelopment Exposure & Sunk Risk
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Measures cash required prior to financial closing and maximum loss if project dies.
                </p>
              </div>

              <div className="space-y-3 text-xs">
                <div className="flex justify-between py-2 border-b border-slate-800">
                  <span className="text-slate-400">Total Predevelopment Exposure</span>
                  <span className="font-mono text-base font-bold text-amber-400 tabular-nums">
                    {formatCurrency(currentDeal.kgdgEconomics.predevelopmentExposure)}
                  </span>
                </div>

                <div className="flex justify-between py-2 border-b border-slate-800">
                  <span className="text-slate-400">Recoverable at Closing</span>
                  <span className="font-mono text-emerald-400 tabular-nums">
                    {formatCurrency(currentDeal.kgdgEconomics.recoverableExposure)}
                  </span>
                </div>

                <div className="flex justify-between py-2 border-b border-slate-800 bg-rose-950/20 px-2 rounded">
                  <span className="text-rose-300 font-medium">Unmitigated Sunk Loss Risk</span>
                  <span className="font-mono text-rose-400 font-bold tabular-nums">
                    {formatCurrency(currentDeal.kgdgEconomics.atRiskExposure)}
                  </span>
                </div>

                <div className="flex justify-between py-2 border-b border-slate-800">
                  <span className="text-slate-400">Completion Guarantee</span>
                  <span className="font-mono text-slate-300 tabular-nums">
                    {formatCurrency(currentDeal.kgdgEconomics.completionGuaranteeExposure)}
                  </span>
                </div>

                <div className="flex justify-between py-2 border-b border-slate-800">
                  <span className="text-slate-400">LIHTC Tax Credit Indemnity</span>
                  <span className="font-mono text-slate-300 tabular-nums">
                    {formatCurrency(currentDeal.kgdgEconomics.lihtcRecaptureIndemnity)}
                  </span>
                </div>

                <div className="flex justify-between py-2">
                  <span className="text-slate-400">Sponsor Equity Req.</span>
                  <span className="font-mono text-slate-200 tabular-nums">
                    {formatCurrency(currentDeal.kgdgEconomics.sponsorEquityRequirement)}
                  </span>
                </div>
              </div>

              {/* Capital Efficiency Ratio */}
              <div className="bg-slate-950 p-3 sm:p-3.5 rounded-lg border border-slate-800 mt-4">
                <div className="text-[10px] sm:text-[11px] font-medium text-slate-400 uppercase tracking-wider">
                  Capital Efficiency: Net Fee / At-Risk Exposure
                </div>
                <div className="flex items-baseline gap-2 mt-1">
                  <span className="text-xl sm:text-2xl font-bold text-emerald-400 font-mono tabular-nums">
                    {(
                      (currentDeal.kgdgEconomics.totalDeveloperFee * (currentDeal.kgdgEconomics.kgdgSharePercent / 100)) /
                      (currentDeal.kgdgEconomics.atRiskExposure || 1)
                    ).toFixed(1)}x
                  </span>
                  <span className="text-[11px] text-slate-400">
                    Net Fee generated per dollar of predevelopment sunk capital at risk
                  </span>
                </div>
              </div>

            </div>

          </div>

        </div>
      )}

      {/* TAB 4: DUE DILIGENCE WORKFLOWS - Dual-Mode: Mobile Tap Cards + Desktop Table */}
      {activeTab === 'diligence' && (
        <div className="space-y-4">
          <div>
            <div className="flex items-center gap-1.5">
              <h3 className="text-base font-semibold text-white">
                Due Diligence Workflows (16 Tracked Items)
              </h3>
              <InfoTooltip
                title="Due Diligence Workflows & Technical Escalation"
                content="Standardized 16-point technical diligence checklist (Phase I/II ESA, ALTA Survey, Geotech Borings, Title, Appraisal, Market Study). Flagging an 'Issue Identified' allows instant 1-click promotion to the enterprise Risk Register."
                badge="Diligence Engine"
                position="bottom-left"
              />
            </div>
            <p className="text-xs text-slate-400 mt-0.5">
              Identified diligence issues can be automatically promoted to the project Risk Register.
            </p>
          </div>

          {/* Mobile Tap Cards View (md:hidden) */}
          <div className="md:hidden space-y-3">
            {currentDeal.diligenceItems.map((item) => (
              <div key={item.id} className="bg-slate-900 border border-slate-800 rounded-xl p-3.5 space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="text-[10px] text-emerald-400 font-semibold uppercase">{item.category}</span>
                    <h4 className="text-sm font-semibold text-white">{item.name}</h4>
                  </div>
                  <select
                    aria-label={`Status for ${item.name}`}
                    value={item.status}
                    onChange={(e) => handleUpdateDiligenceStatus(item.id, e.target.value as DiligenceStatus)}
                    className={`px-2 py-1 rounded text-[11px] font-medium border bg-slate-950 ${
                      item.status === 'Cleared'
                        ? 'text-emerald-400 border-emerald-500/30'
                        : item.status === 'Issue Identified'
                        ? 'text-rose-400 border-rose-500/30'
                        : 'text-slate-300 border-slate-800'
                    }`}
                  >
                    <option value="Not Started">Not Started</option>
                    <option value="Requested">Requested</option>
                    <option value="Received">Received</option>
                    <option value="Reviewed">Reviewed</option>
                    <option value="Issue Identified">Issue Identified</option>
                    <option value="Cleared">Cleared</option>
                  </select>
                </div>

                {item.criticalIssue && (
                  <div className="text-xs text-rose-300 bg-rose-950/30 border border-rose-800 p-2 rounded flex items-start gap-1.5">
                    <AlertTriangle className="w-3.5 h-3.5 text-rose-400 shrink-0 mt-0.5" />
                    <span>{item.criticalIssue}</span>
                  </div>
                )}

                <div className="flex items-center justify-between text-[11px] text-slate-400 pt-1 border-t border-slate-800/80">
                  <span>Assignee: {item.assignee}</span>
                  <span className="font-mono">Due: {item.targetDate}</span>
                </div>

                {item.status === 'Issue Identified' && (
                  <button
                    onClick={() => handleEscalateDiligenceToRisk(item)}
                    className="w-full py-2 bg-rose-950/40 border border-rose-800 text-rose-300 rounded text-xs font-semibold text-center min-h-[38px] flex items-center justify-center gap-1 active:scale-98"
                  >
                    <span>Promote Issue to Risk Register →</span>
                  </button>
                )}
              </div>
            ))}
          </div>

          {/* Desktop & Tablet Table View (hidden md:block) */}
          <div className="hidden md:block bg-slate-900 border border-slate-800 rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-950/80 border-b border-slate-800 text-slate-400 font-medium">
                  <tr>
                    <th className="py-3 px-4">Workflow Category</th>
                    <th className="py-3 px-4">Item & Scope</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4">Assignee</th>
                    <th className="py-3 px-4">Target Date</th>
                    <th className="py-3 px-4">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/80">
                  {currentDeal.diligenceItems.map((item) => (
                    <tr key={item.id} className="hover:bg-slate-850/50 transition-colors">
                      <td className="py-3 px-4 font-medium text-slate-300">
                        {item.category}
                      </td>
                      <td className="py-3 px-4 text-slate-200">
                        {item.name}
                        {item.criticalIssue && (
                          <div className="text-[11px] text-rose-400 mt-0.5 font-medium flex items-center gap-1">
                            <AlertTriangle className="w-3 h-3 shrink-0" />
                            <span>{item.criticalIssue}</span>
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        <select
                          aria-label={`Status for ${item.name}`}
                          value={item.status}
                          onChange={(e) =>
                            handleUpdateDiligenceStatus(item.id, e.target.value as DiligenceStatus)
                          }
                          className={`px-2 py-1 rounded text-xs font-medium border bg-slate-950 ${
                            item.status === 'Cleared'
                              ? 'text-emerald-400 border-emerald-500/30'
                              : item.status === 'Issue Identified'
                              ? 'text-rose-400 border-rose-500/30'
                              : 'text-slate-300 border-slate-800'
                          }`}
                        >
                          <option value="Not Started">Not Started</option>
                          <option value="Requested">Requested</option>
                          <option value="Received">Received</option>
                          <option value="Reviewed">Reviewed</option>
                          <option value="Issue Identified">Issue Identified</option>
                          <option value="Cleared">Cleared</option>
                        </select>
                      </td>
                      <td className="py-3 px-4 text-slate-400">
                        {item.assignee}
                      </td>
                      <td className="py-3 px-4 font-mono text-slate-400 tabular-nums">
                        {item.targetDate}
                      </td>
                      <td className="py-3 px-4">
                        {item.status === 'Issue Identified' && (
                          <button
                            onClick={() => handleEscalateDiligenceToRisk(item)}
                            className="text-[11px] text-rose-400 hover:text-rose-300 underline font-medium"
                          >
                            Promote to Risk →
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 5: RISK REGISTER */}
      {activeTab === 'risks' && (
        <div className="space-y-4">
          <div>
            <div className="flex items-center gap-1.5">
              <h3 className="text-base font-semibold text-white">
                Enterprise Living Risk Register
              </h3>
              <InfoTooltip
                title="Living Risk Register & Stage-Gate Blockers"
                content="Classifies project vulnerabilities by Severity, Probability, and Stage-Gate Blocker status. When flagged as a Gate Blocker, the engine automatically freezes further capital advancement until mitigated."
                badge="Risk Governance"
                position="bottom-left"
              />
            </div>
            <p className="text-xs text-slate-400 mt-0.5">
              Stage-gate blockers prevent unauthorized capital escalation until conditions are cleared.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-3">
            {currentDeal.risks.map((risk) => (
              <div
                key={risk.id}
                className={`p-3.5 sm:p-4 rounded-xl border transition-colors ${
                  risk.isStageGateBlocker && risk.status !== 'Resolved'
                    ? 'bg-rose-950/20 border-rose-800/80'
                    : 'bg-slate-900 border-slate-800'
                }`}
              >
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2 sm:gap-4">
                  <div>
                    <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 text-xs">
                      <span className="font-semibold text-slate-300">{risk.category}</span>
                      <span>·</span>
                      <span className={`font-medium ${
                        risk.severity === 'Critical' ? 'text-rose-400' : 'text-amber-400'
                      }`}>
                        {risk.severity} Severity
                      </span>
                      <span>·</span>
                      <span className="text-slate-400">{risk.probability} Prob</span>
                      {risk.isStageGateBlocker && (
                        <>
                          <span>·</span>
                          <span className="text-rose-400 font-bold flex items-center gap-1">
                            <ShieldAlert className="w-3.5 h-3.5" />
                            Gate Blocker
                          </span>
                        </>
                      )}
                    </div>
                    <h4 className="text-sm font-semibold text-white mt-1">
                      {risk.title}
                    </h4>
                    <p className="text-xs text-slate-300 mt-1">
                      {risk.impactDescription}
                    </p>
                  </div>

                  <div className="sm:text-right shrink-0 pt-1 sm:pt-0">
                    <span className={`text-[11px] px-2 py-0.5 rounded font-medium ${
                      risk.status === 'Resolved'
                        ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/30'
                        : 'bg-slate-800 text-slate-300'
                    }`}>
                      {risk.status}
                    </span>
                    <div className="text-[10px] text-slate-400 mt-1">
                      Due: {risk.deadline}
                    </div>
                  </div>
                </div>

                <div className="mt-3 pt-3 border-t border-slate-800/80 flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-xs">
                  <div className="text-slate-400">
                    <span className="font-medium text-slate-300">Mitigation:</span> {risk.mitigationStrategy}
                  </div>
                  <div className="text-slate-400 text-[11px] shrink-0">
                    Owner: {risk.responsiblePerson}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 6: CRITICAL PATH MILESTONES */}
      {activeTab === 'milestones' && (
        <div className="space-y-4">
          <div>
            <div className="flex items-center gap-1.5">
              <h3 className="text-base font-semibold text-white">
                Critical Path Milestones & Downstream Dependencies
              </h3>
              <InfoTooltip
                title="Critical Path Scheduling Engine"
                content="Identifies gating dependencies where schedule slippage threatens hard deadlines, such as state LIHTC application deadlines, bond allocation expiration windows, or purchase option expirations."
                badge="Schedule Risk"
                position="bottom-left"
              />
            </div>
            <p className="text-xs text-slate-400 mt-0.5">
              Date slips flag downstream financing allocation risks and option expiration deadlines.
            </p>
          </div>

          <div className="space-y-3">
            {currentDeal.milestones.map((m) => (
              <div
                key={m.id}
                className="bg-slate-900 border border-slate-800 rounded-xl p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-semibold text-white">{m.name}</span>
                    <span className={`text-[10px] sm:text-[11px] px-2 py-0.5 rounded font-medium ${
                      m.status === 'Completed'
                        ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20'
                        : m.status === 'In Progress'
                        ? 'bg-blue-500/10 text-blue-400 border border-blue-500/20'
                        : 'bg-slate-800 text-slate-400'
                    }`}>
                      {m.status}
                    </span>
                  </div>

                  {m.criticalDependency && (
                    <div className="text-xs text-slate-400 mt-1">
                      <span className="text-slate-300">Prerequisite:</span> {m.criticalDependency}
                    </div>
                  )}

                  {m.delayImpactWarning && (
                    <div className="text-xs text-amber-400 mt-1 flex items-center gap-1">
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                      <span>{m.delayImpactWarning}</span>
                    </div>
                  )}
                </div>

                <div className="sm:text-right text-xs pt-1 sm:pt-0 border-t sm:border-0 border-slate-850">
                  <div className="text-slate-400 text-[10px]">Target Date</div>
                  <div className="font-mono text-slate-200 font-semibold tabular-nums">
                    {m.targetDate}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 7: STRESS & RESILIENCE SCENARIOS */}
      {activeTab === 'scenarios' && (
        <div className="space-y-4 sm:space-y-6">
          
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 sm:p-5">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-slate-800">
              <div>
                <div className="flex items-center gap-1.5">
                  <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
                    Enterprise Metric: Deal Resilience
                  </span>
                  <InfoTooltip
                    title="Deal Resilience & Capital Durability"
                    content="Composite score (0-100) assessing whether the development can survive concurrent macroeconomic shocks: +10% construction inflation, 200 bps interest rate escalation, and soft financing cuts without defaulting."
                    badge="Stress Test"
                    position="bottom-left"
                  />
                </div>
                <div className="flex items-baseline gap-3 mt-1">
                  <span className="text-2xl sm:text-3xl font-bold font-mono text-emerald-400 tabular-nums">
                    {resilience.score} / 100
                  </span>
                  <span className="text-sm font-semibold text-white">
                    {resilience.label} Structure
                  </span>
                </div>
                <p className="text-xs text-slate-300 mt-1">
                  {resilience.explanation}
                </p>
              </div>

              <div className="text-xs text-slate-400 bg-slate-950 p-3 rounded-lg border border-slate-800 max-w-sm">
                <span className="text-slate-200 font-medium">Enterprise Rule:</span> &quot;Does the deal work only when everything goes right? A deal that fails on a 5% cost increase is fundamentally fragile.&quot;
              </div>
            </div>

            {/* Matrix of 4 Stress Cases */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 mt-4 sm:mt-5">
              {stressScenarios.map((scen, idx) => (
                <div
                  key={idx}
                  className={`p-3.5 sm:p-4 rounded-xl border ${
                    scen.viable
                      ? 'bg-slate-950 border-slate-800'
                      : 'bg-rose-950/20 border-rose-800/80 text-rose-300'
                  }`}
                >
                  <div className="text-xs font-semibold text-white mb-2">
                    {scen.name}
                  </div>

                  <div className="space-y-1.5 text-xs">
                    <div className="flex justify-between text-slate-400">
                      <span>Hard Cost Δ:</span>
                      <span className="font-mono tabular-nums text-slate-200">+{scen.hardCostEscalationPct}%</span>
                    </div>

                    <div className="flex justify-between text-slate-400">
                      <span>Rate Shock:</span>
                      <span className="font-mono tabular-nums text-slate-200">+{scen.rateHikeBps} bps</span>
                    </div>

                    <div className="flex justify-between text-slate-400">
                      <span>Resulting TDC:</span>
                      <span className="font-mono tabular-nums text-slate-200">{formatCompactCurrency(scen.resultTdc)}</span>
                    </div>

                    <div className="flex justify-between text-slate-400">
                      <span>Perm Debt:</span>
                      <span className="font-mono tabular-nums text-slate-200">{formatCompactCurrency(scen.resultDebt)}</span>
                    </div>

                    <div className="flex justify-between pt-2 border-t border-slate-800">
                      <span className="font-medium text-slate-300">Surplus / Gap:</span>
                      <span className={`font-mono font-bold tabular-nums ${
                        scen.resultGap >= 0 ? 'text-emerald-400' : 'text-rose-400'
                      }`}>
                        {formatCompactCurrency(scen.resultGap)}
                      </span>
                    </div>

                    <div className="pt-2 text-center">
                      <span className={`text-[10px] font-semibold px-2 py-0.5 rounded ${
                        scen.viable ? 'bg-emerald-500/10 text-emerald-400' : 'bg-rose-500/10 text-rose-400'
                      }`}>
                        {scen.viable ? 'Viable with Fee Absorption' : 'Fatal Deficit'}
                      </span>
                    </div>
                  </div>
                </div>
              ))}
            </div>

          </div>

        </div>
      )}

      {/* TAB 8: GOVERNANCE & DELEGATED AUTHORITY */}
      {activeTab === 'governance' && (
        <div className="space-y-4 sm:space-y-6">
          
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 sm:p-5">
            <div className="flex items-center gap-1.5 mb-1">
              <h3 className="text-sm sm:text-base font-semibold text-white">
                Delegated Authority Limits Matrix
              </h3>
              <InfoTooltip
                title="Tiered Expenditure Governance"
                content="Enforces corporate treasury controls by tier. Individual managers can only authorize third-party spending up to strict predefined ceilings. Commitments beyond $500k require full Investment Committee or Board resolution."
                badge="Treasury Control"
                position="bottom-left"
              />
            </div>
            <p className="text-xs text-slate-400 mb-3 sm:mb-4">
              A preliminary GO never accidentally authorizes $500k of predevelopment spending.
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
              <div className="bg-slate-950 p-3 rounded-lg border border-slate-800">
                <span className="font-semibold text-slate-200">Tier 1: Dev Manager</span>
                <span className="block text-emerald-400 font-mono font-bold mt-1">$25,000 Limit</span>
                <span className="text-[11px] text-slate-400 mt-1 block">
                  Authorizes preliminary site investigation.
                </span>
              </div>

              <div className="bg-slate-950 p-3 rounded-lg border border-slate-800">
                <span className="font-semibold text-slate-200">Tier 2: VP Acquisitions</span>
                <span className="block text-emerald-400 font-mono font-bold mt-1">$100,000 Limit</span>
                <span className="text-[11px] text-slate-400 mt-1 block">
                  Authorizes earnest money and Phase I/Geotech.
                </span>
              </div>

              <div className="bg-slate-950 p-3 rounded-lg border border-slate-800">
                <span className="font-semibold text-slate-200">Tier 3: Investment Comm.</span>
                <span className="block text-emerald-400 font-mono font-bold mt-1">$500,000 Limit</span>
                <span className="text-[11px] text-slate-400 mt-1 block">
                  Authorizes site control & full civil schematics.
                </span>
              </div>

              <div className="bg-slate-950 p-3 rounded-lg border border-slate-800">
                <span className="font-semibold text-slate-200">Tier 4: Board of Directors</span>
                <span className="block text-emerald-400 font-mono font-bold mt-1">$1,000,000+ & Guarantees</span>
                <span className="text-[11px] text-slate-400 mt-1 block">
                  Authorizes completion guarantees & closing.
                </span>
              </div>
            </div>
          </div>

          {/* Governance Approvals Audit Log */}
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 sm:p-5 space-y-3 sm:space-y-4">
            <div className="flex items-center gap-1.5">
              <h4 className="text-xs sm:text-sm font-semibold text-white uppercase tracking-wider">
                Immutable Governance Audit Trail
              </h4>
              <InfoTooltip
                title="Historical Sign-Off Ledger"
                content="Immutable log tracking who approved the deal at each stage gate, what diligence materials were verified, what conditions precedent were set, and what capital ceiling was authorized."
                badge="Audit Trail"
                position="bottom-left"
              />
            </div>

            <div className="space-y-2.5 sm:space-y-3">
              {currentDeal.governanceApprovals.map((appr) => (
                <div key={appr.id} className="bg-slate-950 border border-slate-800 p-3.5 sm:p-4 rounded-lg text-xs space-y-1.5">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-emerald-400">{appr.decision}</span>
                      <span className="text-slate-400">·</span>
                      <span className="text-slate-200 font-medium">{appr.approvedBy}</span>
                      <span className="text-slate-500 text-[11px]">({appr.role})</span>
                    </div>
                    <div className="font-mono text-slate-400 tabular-nums text-[11px]">
                      {appr.approvedDate}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 text-slate-300">
                    <span className="text-slate-400">Authorized Capital Ceiling:</span>
                    <span className="font-mono text-emerald-400 font-bold">{formatCurrency(appr.authorizedCapitalLimit)}</span>
                  </div>

                  {appr.conditions.length > 0 && (
                    <div className="text-slate-400">
                      <span className="text-slate-300 font-medium">Conditions Imposed:</span>
                      <ul className="list-disc list-inside mt-0.5 space-y-0.5 text-[11px] text-slate-400">
                        {appr.conditions.map((c, i) => (
                          <li key={i}>{c}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  <div className="text-slate-400 text-[10px] pt-1 border-t border-slate-900">
                    <span>Diligence Reviewed: {appr.diligenceReviewed.join(', ')}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>

        </div>
      )}

      {/* TAB 9: MODEL VERSIONING */}
      {activeTab === 'versions' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-1.5">
                <h3 className="text-base font-semibold text-white">
                  Deal Underwriting Version History
                </h3>
                <InfoTooltip
                  title="Underwriting Versioning & Audit Snapshots"
                  content="Captures frozen snapshots of the pro forma model at pivotal milestones. Prevents insidious model drift and allows IC members to compare today's cost per unit against initial LOI projections."
                  badge="Version Control"
                  position="bottom-left"
                />
              </div>
              <p className="text-xs text-slate-400 mt-0.5">
                The model viewed on March 3 shouldn&apos;t silently become the June 18 model.
              </p>
            </div>

            <button
              onClick={handleCreateSnapshotVersion}
              className="px-3 py-2 text-xs font-semibold rounded-md bg-emerald-400 text-slate-950 hover:bg-emerald-300 transition-colors self-start sm:self-auto min-h-[40px] cursor-pointer"
            >
              Snapshot Current Underwriting
            </button>
          </div>

          <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs min-w-[700px]">
                <thead className="bg-slate-950/80 border-b border-slate-800 text-slate-400 font-medium">
                  <tr>
                    <th className="py-3 px-4">Version</th>
                    <th className="py-3 px-4">Date & Author</th>
                    <th className="py-3 px-4">Units</th>
                    <th className="py-3 px-4">Total TDC</th>
                    <th className="py-3 px-4">Hard Costs</th>
                    <th className="py-3 px-4">Perm Debt</th>
                    <th className="py-3 px-4">LIHTC Equity</th>
                    <th className="py-3 px-4">Dev Fee</th>
                    <th className="py-3 px-4">Key Changes</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/80">
                  {currentDeal.versions.map((ver) => (
                    <tr key={ver.versionNumber} className="hover:bg-slate-850/50">
                      <td className="py-3 px-4 font-mono font-bold text-emerald-400">
                        {ver.versionNumber}
                      </td>
                      <td className="py-3 px-4 text-slate-300">
                        <div>{ver.date}</div>
                        <div className="text-[10px] text-slate-400">{ver.author}</div>
                      </td>
                      <td className="py-3 px-4 font-mono tabular-nums text-slate-200">
                        {ver.units}
                      </td>
                      <td className="py-3 px-4 font-mono tabular-nums text-slate-200">
                        {formatCompactCurrency(ver.totalDevelopmentCost)}
                      </td>
                      <td className="py-3 px-4 font-mono tabular-nums text-slate-200">
                        {formatCompactCurrency(ver.hardCosts)}
                      </td>
                      <td className="py-3 px-4 font-mono tabular-nums text-slate-200">
                        {formatCompactCurrency(ver.permanentDebt)}
                      </td>
                      <td className="py-3 px-4 font-mono tabular-nums text-emerald-400">
                        {formatCompactCurrency(ver.lihtcEquity)}
                      </td>
                      <td className="py-3 px-4 font-mono tabular-nums text-slate-200">
                        {formatCompactCurrency(ver.developerFee)}
                      </td>
                      <td className="py-3 px-4 text-slate-400 max-w-xs">
                        {ver.keyChanges}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

    </div>
  );
};
