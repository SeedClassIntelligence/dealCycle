export type DealStage =
  | 'lead'
  | 'intake'
  | 'initial_screen'
  | 'site_qualification'
  | 'preliminary_underwriting'
  | 'due_diligence'
  | 'site_control'
  | 'full_underwriting'
  | 'investment_committee'
  | 'financing'
  | 'closing'
  | 'development'
  | 'declined'
  | 'no_go'
  | 'completed';

export type DecisionStatus =
  | 'DECLINE'
  | 'NO_GO'
  | 'HOLD'
  | 'WATCH'
  | 'CONDITIONAL_GO'
  | 'GO'
  | 'INVESTMENT_COMMITTEE_APPROVED';

export type OpportunitySourceType =
  | 'Faith-Based / Church'
  | 'Municipality / City RFP'
  | 'Housing Authority'
  | 'School District'
  | 'Healthcare System'
  | 'Landowner Direct'
  | 'Broker Referral'
  | 'Nonprofit Partner'
  | 'Internal Sourcing';

export type HousingConcept =
  | 'Family Affordable (LIHTC)'
  | 'Senior Affordable (55+)'
  | 'Supportive / Veteran Housing'
  | 'Workforce Housing (80-120% AMI)'
  | 'Mixed-Income Multifamily'
  | 'Transit-Oriented Infill';

export type DiligenceStatus =
  | 'Not Started'
  | 'Requested'
  | 'Received'
  | 'Reviewed'
  | 'Issue Identified'
  | 'Cleared';

export type DiligenceCategory =
  | 'Title & Survey'
  | 'Phase I ESA'
  | 'Geotechnical Report'
  | 'Zoning Verification'
  | 'Utility Availability'
  | 'Appraisal'
  | 'Market Study'
  | 'NEPA Environmental'
  | 'Architectural & Civil'
  | 'GC Cost Estimate'
  | 'Property Condition (PCA)'
  | 'Tax Abatement / PILOT'
  | 'Insurance Review'
  | 'Entitlement Review'
  | 'LIHTC / PAB Readiness'
  | 'Permits & Approvals';

export interface DiligenceItem {
  id: string;
  category: DiligenceCategory;
  name: string;
  status: DiligenceStatus;
  assignee: string;
  targetDate: string;
  completedDate?: string;
  criticalIssue?: string;
  notes?: string;
  documentCount: number;
}

export type RiskCategory =
  | 'Market'
  | 'Construction'
  | 'Environmental'
  | 'Entitlement'
  | 'Financing'
  | 'LIHTC'
  | 'Political/Community'
  | 'Schedule'
  | 'Acquisition'
  | 'Legal'
  | 'Partner'
  | 'Operating'
  | 'Insurance';

export type RiskSeverity = 'Minor' | 'Moderate' | 'Critical';
export type RiskProbability = 'Low' | 'Medium' | 'High';

export interface RiskItem {
  id: string;
  category: RiskCategory;
  title: string;
  probability: RiskProbability;
  severity: RiskSeverity;
  impactDescription: string;
  mitigationStrategy: string;
  responsiblePerson: string;
  deadline: string;
  status: 'Open' | 'Mitigating' | 'Resolved';
  isStageGateBlocker: boolean;
}

export interface MilestoneItem {
  id: string;
  name: string;
  targetDate: string;
  completedDate?: string;
  status: 'Pending' | 'In Progress' | 'Completed' | 'At Risk' | 'Overdue';
  criticalDependency?: string;
  delayImpactWarning?: string;
}

export interface GovernanceApproval {
  id: string;
  decision: DecisionStatus;
  approvedBy: string;
  role: string;
  approvedDate: string;
  authorizedCapitalLimit: number; // in USD
  authorizedGuaranteeLimit?: number; // corporate completion guarantee limit for this deal (e.g. $5,000,000)
  authorizedDebtGuaranteeLimit?: number; // corporate debt repayment guarantee limit (e.g. $1,000,000)
  conditions: string[];
  diligenceReviewed: string[];
  notes: string;
}

export interface FeasibilityData {
  acreage: number;
  parcelGeometry: 'Regular Rectangular' | 'Irregular / Angled' | 'Flag Lot / Restricted Access';
  topography: 'Flat (< 2% grade)' | 'Moderate Slope (2-6%)' | 'Severe Grade (> 6%, retaining needed)';
  access: 'Dual Arterial Road Access' | 'Single Curb Cut' | 'Cross-Access Easement Required';
  utilitiesStatus: 'All Utilities at Property Line' | 'Offsite Extension Required' | 'Capacity Study Needed';
  existingStructures: 'Vacant Land' | 'Structures to Demolish' | 'Adaptive Reuse Potential';
  floodRisk: 'Zone X (Minimal Risk)' | 'Zone AE (100-Year Floodplain)' | 'Zone A (High Risk / Unstudied)';
  environmentalCondition: 'Clean / Low Historical Risk' | 'Historical Dry Cleaner / UST Identified' | 'Brownfield / Remediation';
  geotechCondition: 'Standard Soil Bearing' | 'Soft Clay / Deep Pilings Required' | 'High Water Table / Rock Outcrop';
  abnormalSiteWorkCost: number; // $
  
  // Land Use & Yield Staircase
  zoningDesignation: string;
  allowableUse: boolean;
  maxFAR: number;
  maxHeightFeet: number;
  setbackFront: number;
  setbackRear: number;
  setbackSide: number;
  openSpacePercent: number;
  parkingRatioPerUnit: number;
  parkingType: 'Surface Parking' | 'Structured Podium' | 'Tuck-Under';
  
  // The Yield Staircase
  theoreticalYield: number; // pure zoning calculation
  planningYield: number;    // after setbacks, stormwater, parking footprint, fire access
  underwrittenYield: number;// realistic target unit count
  unitMixBreakdown: {
    oneBed: number;
    twoBed: number;
    threeBed: number;
  };
  targetUnitFloor: number; // 125 unit qualification threshold
}

export interface SourcesAndUsesData {
  // Uses
  landAcquisition: number;
  demolitionAndSitePrep: number;
  hardConstruction: number;
  hardCostContingencyPercent: number; // e.g. 5% or 10%
  architectureAndEngineering: number;
  permitsAndImpactFees: number;
  financingCostsAndInterest: number;
  operatingAndDebtReserves: number;
  legalAndSyndication: number;
  developerFee: number;
  otherSoftCosts: number;

  // Sources
  constructionDebt: number;
  permanentDebt: number;
  lihtcEquity: number;
  taxExemptBonds: number;
  homeFunds: number;
  cdbgFunds: number;
  housingTrustFund: number;
  stateLocalHousingFunds: number;
  tifOrAbatementNote: number;
  grantsAndAHP: number;
  sellerFinancing: number;
  deferredDeveloperFee: number;
  sponsorEquity: number;

  // Underwriting parameters
  noiProjected: number;
  dscrTarget: number; // e.g. 1.20
  interestRatePerm: number; // e.g. 6.25%
  amortizationYears: number; // e.g. 35 or 40
  lihtcPricing: number; // e.g. $0.90 per credit dollar
  lihtcType: '4% Bond' | '9% Competitive';
}

export interface KgdgEconomicsData {
  totalDeveloperFee: number;
  kgdgSharePercent: number; // e.g. 100% or 75%
  cashDeveloperFeeAtClosing: number;
  cashDeveloperFeeAt50Percent: number;
  cashDeveloperFeeAtPIS: number;
  deferredDeveloperFee: number;
  projectedDeferredPaybackYears: number;
  
  // Capital at Risk
  predevelopmentExposure: number; // total capital required before loan closing
  recoverableExposure: number;    // repaid at closing from construction loan proceeds
  atRiskExposure: number;         // unrecoverable if project stalls/dies (zoning, legal, diligence)
  completionGuaranteeExposure: number;
  debtRepaymentGuarantee: number;
  lihtcRecaptureIndemnity: number;
  sponsorEquityRequirement: number;
}

export interface UnderwritingVersion {
  versionNumber: string;
  name: string;
  date: string;
  author: string;
  totalDevelopmentCost: number;
  hardCosts: number;
  permanentDebt: number;
  lihtcEquity: number;
  developerFee: number;
  deferredFee: number;
  predevExposure: number;
  units: number;
  keyChanges: string;
}

export interface Deal {
  id: string;
  name: string;
  code: string;
  address: string;
  city: string;
  state: string;
  apn: string;
  sourceType: OpportunitySourceType;
  organizationId?: string;
  organizationName: string;
  primaryContact: {
    name: string;
    role: string;
    email: string;
    phone: string;
  };
  askingPrice: number;
  acquisitionStructure: 'Fee Simple' | 'Ground Lease' | 'Donation / Bargain Sale' | 'Joint Venture' | 'P3 Lease';
  stage: DealStage;
  decisionStatus: DecisionStatus;
  housingConcept: HousingConcept;
  affordabilityTarget: string; // e.g. "60% AMI average (30-80% AMI)"
  targetClosingDate: string;
  description: string;
  isPublicSubmission?: boolean;
  
  // Core Engines Data
  feasibility: FeasibilityData;
  sourcesAndUses: SourcesAndUsesData;
  kgdgEconomics: KgdgEconomicsData;
  diligenceItems: DiligenceItem[];
  risks: RiskItem[];
  milestones: MilestoneItem[];
  governanceApprovals: GovernanceApproval[];
  versions: UnderwritingVersion[];

  // Post-Mortem / Institutional Learning (if rejected or completed)
  postMortem?: {
    terminalStage: string;
    reasonCategory: 'Land Basis Too High' | 'Zoning / Political Denied' | 'Subsidy Gap Unfillable' | 'Environmental / Geotech Fatal' | 'Partner Friction' | 'Unit Count Sub-Scale';
    notes: string;
    lessonsLearned: string;
    dateArchived: string;
  };
}

export interface OrganizationRecord {
  id: string;
  name: string;
  type: OpportunitySourceType;
  city: string;
  state: string;
  keyDecisionMakers: {
    name: string;
    title: string;
    email: string;
    phone: string;
    notes: string;
  }[];
  relationshipLead: string; // KGDG lead
  relationshipStatus: 'Active Partner' | 'Cultivating' | 'Past Deal Stalled' | 'Prospective';
  meetingHistory: {
    date: string;
    attendees: string;
    summary: string;
    nextSteps: string;
  }[];
  stalledDealsHistory: {
    dealName: string;
    year: number;
    stalledReason: string;
    followUpDate: string;
  }[];
  knownPropertiesControlled: {
    address: string;
    acreage: number;
    currentUse: string;
    zoning: string;
    notes: string;
  }[];
  tags: string[];
}
