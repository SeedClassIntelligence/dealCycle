import { SourcesAndUsesData, KgdgEconomicsData } from '../types';

export function calculateTotalUses(uses: SourcesAndUsesData): number {
  const contingency = (uses.hardConstruction * uses.hardCostContingencyPercent) / 100;
  return (
    uses.landAcquisition +
    uses.demolitionAndSitePrep +
    uses.hardConstruction +
    contingency +
    uses.architectureAndEngineering +
    uses.permitsAndImpactFees +
    uses.financingCostsAndInterest +
    uses.operatingAndDebtReserves +
    uses.legalAndSyndication +
    uses.developerFee +
    uses.otherSoftCosts
  );
}

export function calculateTotalSources(sources: SourcesAndUsesData): number {
  return (
    sources.permanentDebt +
    sources.lihtcEquity +
    sources.taxExemptBonds +
    sources.homeFunds +
    sources.cdbgFunds +
    sources.housingTrustFund +
    sources.stateLocalHousingFunds +
    sources.tifOrAbatementNote +
    sources.grantsAndAHP +
    sources.sellerFinancing +
    sources.deferredDeveloperFee +
    sources.sponsorEquity
  );
}

export function calculateFundingGap(su: SourcesAndUsesData): number {
  const totalUses = calculateTotalUses(su);
  const totalSources = calculateTotalSources(su);
  return totalSources - totalUses; // Positive = Surplus, Negative = Gap
}

export function calculateSizedDebt(
  noi: number,
  dscr: number = 1.20,
  ratePercent: number = 6.25,
  amortYears: number = 35
): number {
  if (noi <= 0 || dscr <= 0) return 0;
  const maxAnnualDebtService = noi / dscr;
  const monthlyRate = ratePercent / 100 / 12;
  const numPayments = amortYears * 12;
  
  if (monthlyRate === 0) return maxAnnualDebtService * amortYears;
  
  // Present Value of annuity formula
  const maxLoan =
    (maxAnnualDebtService / 12) *
    ((1 - Math.pow(1 + monthlyRate, -numPayments)) / monthlyRate);
  
  return Math.round(maxLoan);
}

export function calculateLihtcEquity(
  eligibleBasis: number,
  basisBoost: boolean = true, // 130% QCT/DDA boost
  creditRatePercent: number = 4.0, // 4.0% or 9.0%
  pricingPerCredit: number = 0.90
): number {
  const boostFactor = basisBoost ? 1.3 : 1.0;
  const qualifiedBasis = eligibleBasis * boostFactor;
  const annualCredits = qualifiedBasis * (creditRatePercent / 100);
  const tenYearCredits = annualCredits * 10;
  return Math.round(tenYearCredits * pricingPerCredit);
}

export interface StressTestScenario {
  name: string;
  hardCostEscalationPct: number;
  rateHikeBps: number;
  creditPricingDelta: number;
  opexIncreasePct: number;
  resultTdc: number;
  resultDebt: number;
  resultEquity: number;
  resultGap: number;
  viable: boolean;
}

export function runStressScenarios(
  su: SourcesAndUsesData,
  economics: KgdgEconomicsData
): StressTestScenario[] {
  const baseUses = calculateTotalUses(su);
  const baseSources = calculateTotalSources(su);
  const baseGap = baseSources - baseUses;

  const scenarios = [
    {
      name: 'Base Case (Underwritten)',
      hardCostEscalationPct: 0,
      rateHikeBps: 0,
      creditPricingDelta: 0,
      opexIncreasePct: 0,
    },
    {
      name: 'Downside Case (Modest Shocks)',
      hardCostEscalationPct: 5,
      rateHikeBps: 75,
      creditPricingDelta: -0.02,
      opexIncreasePct: 10,
    },
    {
      name: 'Severe Downside Case',
      hardCostEscalationPct: 12,
      rateHikeBps: 150,
      creditPricingDelta: -0.05,
      opexIncreasePct: 20,
    },
    {
      name: 'Upside Case (Market Softening Costs)',
      hardCostEscalationPct: -3,
      rateHikeBps: -50,
      creditPricingDelta: 0.03,
      opexIncreasePct: -5,
    },
  ];

  return scenarios.map((s) => {
    // 1. Escalate hard costs
    const hardDelta = su.hardConstruction * (s.hardCostEscalationPct / 100);
    const hardContingencyDelta = hardDelta * (su.hardCostContingencyPercent / 100);
    const newTdc = baseUses + hardDelta + hardContingencyDelta;

    // 2. Adjust NOI by OpEx increase (assuming ~40% of NOI affected)
    const adjNoi = su.noiProjected * (1 - (s.opexIncreasePct / 100) * 0.35);
    const newRate = su.interestRatePerm + s.rateHikeBps / 100;
    const newDebt = calculateSizedDebt(adjNoi, su.dscrTarget, newRate, su.amortizationYears);
    const debtDelta = newDebt - su.permanentDebt;

    // 3. Adjust LIHTC equity pricing
    const newPricing = Math.max(0.75, su.lihtcPricing + s.creditPricingDelta);
    const pricingRatio = newPricing / su.lihtcPricing;
    const newEquity = Math.round(su.lihtcEquity * pricingRatio);
    const equityDelta = newEquity - su.lihtcEquity;

    // 4. Sources delta
    const newSources = baseSources + debtDelta + equityDelta;
    const gap = newSources - newTdc;

    // A deal is viable if gap can be absorbed by deferring up to 75% of developer fee
    const maxFeeAbsorption = economics.totalDeveloperFee * 0.75;
    const viable = gap >= -maxFeeAbsorption;

    return {
      name: s.name,
      hardCostEscalationPct: s.hardCostEscalationPct,
      rateHikeBps: s.rateHikeBps,
      creditPricingDelta: s.creditPricingDelta,
      opexIncreasePct: s.opexIncreasePct,
      resultTdc: Math.round(newTdc),
      resultDebt: Math.round(newDebt),
      resultEquity: Math.round(newEquity),
      resultGap: Math.round(gap),
      viable,
    };
  });
}

export function calculateDealResilience(
  su: SourcesAndUsesData,
  economics: KgdgEconomicsData
): {
  score: number;
  label: 'Resilient' | 'Moderate' | 'Fragile' | 'Vulnerable';
  explanation: string;
} {
  const scenarios = runStressScenarios(su, economics);
  const base = scenarios[0];
  const downside = scenarios[1];
  const severe = scenarios[2];

  let score = 50;

  // Base surplus bonus
  if (base.resultGap >= 0) score += 20;
  else if (base.resultGap < -100000) score -= 25;

  // Downside survival
  if (downside.viable) score += 15;
  else score -= 20;

  // Severe downside survival
  if (severe.viable) score += 15;
  else score -= 10;

  // Contingency cushion check
  if (su.hardCostContingencyPercent >= 7.5) score += 5;
  if (su.dscrTarget >= 1.25) score += 5;

  score = Math.max(10, Math.min(98, score));

  let label: 'Resilient' | 'Moderate' | 'Fragile' | 'Vulnerable';
  let explanation: string;

  if (score >= 80) {
    label = 'Resilient';
    explanation = 'Project withstands simultaneous 5% cost inflation and 75bps rate hike through standard fee deferral.';
  } else if (score >= 60) {
    label = 'Moderate';
    explanation = 'Viable under base underwriting, but requires additional subordinate gap funding if costs escalate > 5%.';
  } else if (score >= 40) {
    label = 'Fragile';
    explanation = 'Tight capital structure; sensitive to interest rate fluctuations or slight credit pricing discount.';
  } else {
    label = 'Vulnerable';
    explanation = 'Significant structural deficit under moderate stress; requires immediate restructuring of land basis or soft subsidies.';
  }

  return { score, label, explanation };
}

export function formatCurrency(amount: number): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 0,
  }).format(amount);
}

export function formatCompactCurrency(amount: number): string {
  if (Math.abs(amount) >= 1_000_000) {
    return `$${(amount / 1_000_000).toFixed(2)}M`;
  }
  if (Math.abs(amount) >= 1_000) {
    return `$${(amount / 1_000).toFixed(0)}K`;
  }
  return `$${amount}`;
}
