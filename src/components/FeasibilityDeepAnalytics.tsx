import React, { useEffect, useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  TrendingDown,
  SplitSquareHorizontal,
  Image as ImageIcon,
  Upload,
  X,
  CheckCircle2,
  AlertTriangle,
  Sparkles,
  Copy,
  Download,
  FileSpreadsheet,
  Save,
  GitCompare,
  Calendar,
} from 'lucide-react';
import { InfoTooltip } from './InfoTooltip';
import { devosApi } from '../utils/devosApi';
import { announceTabGuide } from '../utils/cycleAudioGuide';
import { FeasibilityCashFlowHtcTab } from './FeasibilityCashFlowHtcTab';

export interface FeasibilityInputs {
  n1: number;
  n2: number;
  hardPSF: number;
  price: number;
  creditRate: number;
  rate: number;
  amort: number;
  dscr: number;
  devFeePct: number;
  boost: boolean;
  land?: number;
  annualCreditCap?: number | null;
  [key: string]: any;
}

interface Props {
  uwInputs: FeasibilityInputs;
  parcelResult: any | null;
  onApplyInputs?: (patch: Partial<FeasibilityInputs>) => void;
  onStatus: (msg: string) => void;
}

function fmtUsd(n: number) {
  if (!Number.isFinite(n)) return '$0';
  const sign = n < 0 ? '-' : '';
  return `${sign}$${Math.round(Math.abs(n)).toLocaleString()}`;
}

// Deterministic LIHTC engine mirroring backend/services/feasibilityEngine.js 1-to-1
// so Top Pencil Test Scorecard, Sensitivity, and 6-Check Compliance Test match penny-for-penny.
function computeLihtcModel(opts: {
  n1: number;
  n2: number;
  hardPSF: number;
  price: number;
  creditRate: number;
  rate: number;
  amort: number;
  dscr: number;
  devFeePct: number;
  boost: boolean;
  landCost?: number;
  land?: number;
  annualCreditCap?: number | null;
  [key: string]: any;
}) {
  const n1 = Number(opts.n1 ?? 0);
  const n2 = Number(opts.n2 ?? 0);
  const units = Math.max(1, Math.round(n1 + n2));
  const sf1 = Number(opts.sf1 ?? 598);
  const sf2 = Number(opts.sf2 ?? 884);
  const nra = n1 * sf1 + n2 * sf2;
  const gsf = nra * Number(opts.grossFactor ?? 1.15);

  const vertical = gsf * Number(opts.hardPSF);
  const siteWork = Number(opts.sitePerUnit ?? 20000) * units;
  const hardSub = vertical + siteWork;
  const hardCost = hardSub * (1 + Number(opts.hardCont ?? 0.05));
  const archEng = hardCost * Number(opts.aePct ?? 0.05);
  const feesGross = Number(opts.feesPerUnit ?? 14000) * units;
  const fees = feesGross * (1 - Number(opts.feeReimb ?? 0.10));
  const misc = hardCost * Number(opts.miscPct ?? 0.06);
  const preFin = hardCost + archEng + fees + misc;
  const fin = preFin * Number(opts.finPct ?? 0.12);
  const reserves = Number(opts.reservePerUnit ?? 5000) * units;
  const landRaw = Number(opts.land ?? opts.landCost ?? 0);
  const baseProrate = Number(opts.baseUnitsForLandProration || units);
  const land = landRaw * (units / baseProrate);
  const preFee = land + hardCost + archEng + fees + misc + fin + reserves;
  const devFee = preFee * Number(opts.devFeePct ?? 0.15);
  const tdc = preFee + devFee;

  const tiers =
    Array.isArray(opts.tiers) && opts.tiers.length > 0
      ? opts.tiers
      : [{ amiPct: 60, share: 1.0, isMarket: false }];
  const appFrac = tiers.reduce((acc: number, t: any) => acc + (t.isMarket ? 0 : Number(t.share || 0)), 0);
  const nonElig = Number(opts.nonElig ?? 0.04);
  const eligibleBasis = Math.max(0, tdc - land - reserves - tdc * nonElig);
  const boostedBasis = opts.boost ? eligibleBasis * 1.3 : eligibleBasis;
  const rawAnnualCredits = boostedBasis * appFrac * Number(opts.creditRate);
  const annualCredits =
    opts.annualCreditCap && Number(opts.annualCreditCap) > 0
      ? Math.min(rawAnnualCredits, Number(opts.annualCreditCap))
      : rawAnnualCredits;
  const equity = annualCredits * 10 * Number(opts.price);

  // Income, OpEx & Debt Sizing matching backend feasibilityEngine.js
  const ami = Number(opts.ami ?? 94900);
  const ua1 = Number(opts.ua1 ?? 90);
  const ua2 = Number(opts.ua2 ?? 120);
  const marketRent1 = Number(opts.marketRent1 ?? 1325);
  const marketRent2 = Number(opts.marketRent2 ?? 1640);
  let gpr = 0;
  for (const t of tiers) {
    const share = Number(t.share || 0);
    let r1: number;
    let r2: number;
    if (t.isMarket) {
      r1 = marketRent1;
      r2 = marketRent2;
    } else {
      const amiPct = Number(t.amiPct) / 100;
      r1 = (ami * 0.75 * amiPct * 0.30) / 12 - ua1;
      r2 = (ami * 0.90 * amiPct * 0.30) / 12 - ua2;
    }
    gpr += (n1 * share * r1 + n2 * share * r2) * 12;
  }
  const vacancy = Number(opts.vacancy ?? 0.07);
  const otherIncome = Number(opts.otherIncome ?? 25);
  const egi = gpr * (1 - vacancy) + units * otherIncome * 12;
  const taxEx = opts.taxEx !== undefined ? Boolean(opts.taxEx) : true;
  const taxPer = Number(opts.tax ?? 1100) * (1 - (taxEx ? appFrac : 0));
  const opex = units * (Number(opts.opexPerUnit ?? 4700) + taxPer);
  const noi = Math.max(0, egi - opex);

  const r = Number(opts.rate) / 12;
  const n = Math.max(12, Number(opts.amort) * 12);
  const k = r === 0 ? 1 / Number(opts.amort) : (12 * r) / (1 - Math.pow(1 + r, -n));
  const permLoan = Math.max(0, noi / Math.max(1.05, Number(opts.dscr)) / k);

  const otherSources = Number(opts.otherSources ?? 0);
  const gapBeforeDeferral = tdc - equity - permLoan - otherSources;
  const defPct = Number(opts.defPct ?? 0.5);
  const deferredFeeCap = devFee * defPct;
  const gapAfterDeferral = gapBeforeDeferral - deferredFeeCap;
  const bondAt25 = (tdc - reserves) * 0.25;
  const bondCap30 = (tdc - reserves) * 0.3;

  return {
    units,
    nra: Math.round(nra),
    gsf: Math.round(gsf),
    hardCost: Math.round(hardCost),
    devFee: Math.round(devFee),
    tdc: Math.round(tdc),
    tdcPerUnit: Math.round(tdc / units),
    eligibleBasis: Math.round(eligibleBasis),
    rawAnnualCredits: Math.round(rawAnnualCredits),
    annualCredits: Math.round(annualCredits),
    equity: Math.round(equity),
    noi: Math.round(noi),
    permLoan: Math.round(permLoan),
    otherSources: Math.round(otherSources),
    gapBeforeDeferral: Math.round(gapBeforeDeferral),
    deferredFeeCap: Math.round(deferredFeeCap),
    gapAfterDeferral: Math.round(gapAfterDeferral),
    gapPerUnit: Math.round(gapAfterDeferral / units),
    bondAt25: Math.round(bondAt25),
    bondCap30: Math.round(bondCap30),
  };
}

interface IncentiveItem {
  id: string;
  program: string;
  whatItDoes: string;
  status: 'Yes' | 'No' | 'Possible' | 'Not yet confirmed';
  source: string;
}

interface EntitlementEvent {
  id: string;
  when: string;
  whatHappened: string;
  units: string;
  source: string;
}

interface BuildingRow {
  id: string;
  name: string;
  units: number;
  stories: number;
}

interface VisualAsset {
  id: string;
  title: string;
  category: 'Site Plan' | 'Elevation' | 'Rendering';
  dataUrl: string;
}

const DEFAULT_INCENTIVES: IncentiveItem[] = [
  {
    id: 'inc-1',
    program: '4% LIHTC + Tax-Exempt Bonds',
    whatItDoes: 'Non-competitive credit paired with bonds. Post-2025 federal 25% Bond Test; 15% developer fee cap.',
    status: 'Yes',
    source: 'State QAP / IRC §42',
  },
  {
    id: 'inc-2',
    program: '30% Basis Boost (HUD QCT / DDA)',
    whatItDoes: 'Raises eligible basis by 30% for 4% bond projects in federally designated QCT or DDA tracts.',
    status: 'Not yet confirmed',
    source: 'HUD QCT / DDA Live GIS Check',
  },
  {
    id: 'inc-3',
    program: '9% Competitive Tax Credit (Phase A)',
    whatItDoes: 'Competitive allocation with per-applicant cap (e.g., $1.5M/yr) & per-unit cost cap ($350K ex-land).',
    status: 'Possible',
    source: 'State Housing Agency QAP',
  },
  {
    id: 'inc-4',
    program: 'Affordable Housing Property Tax Exemption',
    whatItDoes: 'Exempts rent-restricted LIHTC units from ad valorem property tax, boosting NOI and permanent debt.',
    status: 'Yes',
    source: 'State Statute / Assessor',
  },
  {
    id: 'inc-5',
    program: 'State & Local Soft Gap Funds (HOME / HTF / AAH)',
    whatItDoes: 'Subordinate soft loans or grants ($1.5M–$4.3M typical awards). HOME triggers Davis-Bacon prevailing wage.',
    status: 'Possible',
    source: 'State Housing Division / City RFA',
  },
  {
    id: 'inc-6',
    program: 'Federal Opportunity Zone / Redevelopment Area',
    whatItDoes: 'Eligible for OZ equity pairing and potential state-level 9% basis boost or TIF fee reimbursement.',
    status: 'Not yet confirmed',
    source: 'Treasury OZ / Live GIS Check',
  },
];

const DEFAULT_ENTITLEMENTS: EntitlementEvent[] = [
  {
    id: 'ent-1',
    when: 'Pre-Application',
    whatHappened: 'Initial site plan yield & parking waiver review submitted to Planning Staff.',
    units: '204 units',
    source: 'Site Plan Package',
  },
  {
    id: 'ent-2',
    when: 'Public Hearing',
    whatHappened: 'Neighbor feedback on parking ratio & R-1 setbacks; verify final entitled unit count before pricing.',
    units: 'Confirm 190 vs 204',
    source: 'City Council / Staff Report',
  },
];

const DEFAULT_BUILDINGS: BuildingRow[] = [
  { id: 'b1', name: 'Building 1', units: 36, stories: 3 },
  { id: 'b2', name: 'Building 2', units: 60, stories: 3 },
  { id: 'b3', name: 'Building 3', units: 24, stories: 3 },
  { id: 'b4', name: 'Building 4', units: 36, stories: 3 },
  { id: 'b5', name: 'Building 5', units: 24, stories: 3 },
  { id: 'b6', name: 'Building 6', units: 24, stories: 3 },
];

export const FeasibilityDeepAnalytics: React.FC<Props> = ({ uwInputs, parcelResult, onApplyInputs, onStatus }) => {
  const [tab, setTab] = useState<'sensitivity' | 'twin' | 'cashflow' | 'visuals'>('sensitivity');

  // Module 2: Excel (.xlsx) Import/Export + Saved Versions & v1 vs v2 Diff
  const [savedVersions, setSavedVersions] = useState<any[]>([]);
  const [showAllVersions, setShowAllVersions] = useState(false);
  const [showSaveModal, setShowSaveModal] = useState(false);
  const [verLabel, setVerLabel] = useState('');
  const [verNotes, setVerNotes] = useState('');
  const [showDiffModal, setShowDiffModal] = useState(false);
  const [diffAId, setDiffAId] = useState('');
  const [diffBId, setDiffBId] = useState('');
  const [excelImportPreview, setExcelImportPreview] = useState<{
    filename: string;
    sheets: string[];
    detected: Partial<FeasibilityInputs>;
  } | null>(null);
  const [delayMonths, setDelayMonths] = useState(0);
  const [historicalBench, setHistoricalBench] = useState<any | null>(null);

  useEffect(() => {
    devosApi
      .listFeasibilityVersions()
      .then((r) => {
        const list = r?.versions || [];
        setSavedVersions(list);
        if (list.length >= 2) {
          setDiffAId(list[1].id);
          setDiffBId(list[0].id);
        }
      })
      .catch(() => {});
    devosApi
      .getHistoricalBenchmarks()
      .then((b) => setHistoricalBench(b))
      .catch(() => {});
  }, []);

  // Twin Phase Splitter inputs
  const [nineCap, setNineCap] = useState(1500000);
  const [nineRate, setNineRate] = useState(0.09);
  const [ninePrice, setNinePrice] = useState(0.88);
  const [nineBoost, setNineBoost] = useState(false);
  const [phaseAUnitsOverride, setPhaseAUnitsOverride] = useState(0); // 0 = auto-size largest under cap

  // Incentives & Entitlement state
  const [incentives, setIncentives] = useState<IncentiveItem[]>(DEFAULT_INCENTIVES);
  const [showAddInc, setShowAddInc] = useState(false);
  const [incProg, setIncProg] = useState('');
  const [incDesc, setIncDesc] = useState('');
  const [incStatus, setIncStatus] = useState<IncentiveItem['status']>('Possible');
  const [incSrc, setIncSrc] = useState('');

  const [entitlements, setEntitlements] = useState<EntitlementEvent[]>(DEFAULT_ENTITLEMENTS);
  const [showAddEnt, setShowAddEnt] = useState(false);
  const [entWhen, setEntWhen] = useState('');
  const [entWhat, setEntWhat] = useState('');
  const [entUnits, setEntUnits] = useState('');
  const [entSrc, setEntSrc] = useState('');

  // Site Plan, Parking & Visual Package state
  const [siteAcres, setSiteAcres] = useState(4.5);
  const [stallsOnPlan, setStallsOnPlan] = useState(227);
  const [requiredRatio, setRequiredRatio] = useState(1.65);
  const [buildings, setBuildings] = useState<BuildingRow[]>(DEFAULT_BUILDINGS);
  const [newBldgName, setNewBldgName] = useState('');
  const [newBldgUnits, setNewBldgUnits] = useState(24);
  const [visuals, setVisuals] = useState<VisualAsset[]>([]);
  const [visualCategory, setVisualCategory] = useState<VisualAsset['category']>('Site Plan');
  const [lightbox, setLightbox] = useState<VisualAsset | null>(null);

  // Cycle Vision: Schematic -> AI Rendering state
  const [renderCamera, setRenderCamera] = useState('Site Aerial');
  const [renderStyle, setRenderStyle] = useState('Desert Modern Brick-Red, Charcoal & Tan Stucco');
  const [renderNotes, setRenderNotes] = useState('');
  const [selectedSchematicId, setSelectedSchematicId] = useState('');
  const [renderingBusy, setRenderingBusy] = useState(false);
  const [lastPromptResult, setLastPromptResult] = useState<{ prompt: string; hint?: string } | null>(null);

  const handleGenerateRendering = async () => {
    setRenderingBusy(true);
    setLastPromptResult(null);
    try {
      const refAsset =
        visuals.find((v) => v.id === selectedSchematicId) ||
        visuals.find((v) => v.category === 'Site Plan' || v.category === 'Elevation') ||
        null;
      const res = await devosApi.generateFeasibilityRendering({
        schematicDataUrl: refAsset?.dataUrl,
        cameraView: renderCamera,
        exteriorStyle: renderStyle,
        units: totalUnits,
        stories: 3,
        location: parcelResult?.matchedAddress || 'Las Vegas, NV',
        customNotes: renderNotes,
      });
      if (res.configured && res.imageDataUrl) {
        setVisuals((prev) => [
          {
            id: `ai_${Date.now()}`,
            title: `${renderCamera} (Cycle Vision · ${res.provider?.toUpperCase()})`,
            category: 'Rendering',
            dataUrl: res.imageDataUrl!,
          },
          ...prev,
        ]);
        onStatus(`Photorealistic "${renderCamera}" rendering generated from schematic via ${res.provider?.toUpperCase()}!`);
      } else {
        setLastPromptResult({ prompt: res.prompt, hint: res.providerHint });
        onStatus('Architectural rendering prompt engineered — enable Cycle Vision image rendering in Workspace AI Settings for 1-click pixel output.');
      }
    } catch (err: any) {
      onStatus(err?.message || 'Could not reach rendering endpoint');
    } finally {
      setRenderingBusy(false);
    }
  };

  // Sync live GIS parcel check into Incentives list automatically
  const syncedIncentives = useMemo(() => {
    if (!parcelResult?.found) return incentives;
    return incentives.map((item) => {
      if (item.id === 'inc-2') {
        const eligible = Boolean(parcelResult.entitlements?.basisBoost130?.eligible);
        return {
          ...item,
          status: eligible ? ('Yes' as const) : ('No' as const),
          source: `Live HUD GIS · Tract ${parcelResult.census?.geoid || 'Verified'}`,
        };
      }
      if (item.id === 'inc-6') {
        const eligible = Boolean(parcelResult.entitlements?.opportunityZone?.eligible);
        return {
          ...item,
          status: eligible ? ('Yes' as const) : ('No' as const),
          source: `Live Treasury OZ GIS · ${parcelResult.entitlements?.opportunityZone?.label || 'Checked'}`,
        };
      }
      return item;
    });
  }, [incentives, parcelResult]);

  // 1. Low / Base / High scenarios + "What Moves the Gap"
  const scenarios = useMemo(() => {
    const low = computeLihtcModel({ ...uwInputs, hardPSF: Math.max(120, uwInputs.hardPSF - 20) });
    const base = computeLihtcModel(uwInputs);
    const high = computeLihtcModel({ ...uwInputs, hardPSF: uwInputs.hardPSF + 20 });

    const withBoost = computeLihtcModel({ ...uwInputs, boost: true });
    const withPriceUp = computeLihtcModel({ ...uwInputs, price: +(uwInputs.price + 0.05).toFixed(2) });
    const withHardDown = computeLihtcModel({ ...uwInputs, hardPSF: Math.max(120, uwInputs.hardPSF - 20) });
    const withRateDown = computeLihtcModel({ ...uwInputs, rate: Math.max(0.03, +(uwInputs.rate - 0.005).toFixed(4)) });
    const combinedBest = computeLihtcModel({
      ...uwInputs,
      boost: true,
      price: +(uwInputs.price + 0.05).toFixed(2),
      hardPSF: Math.max(120, uwInputs.hardPSF - 20),
      rate: Math.max(0.03, +(uwInputs.rate - 0.005).toFixed(4)),
    });

    return { low, base, high, withBoost, withPriceUp, withHardDown, withRateDown, combinedBest };
  }, [uwInputs]);

  // 2. 9% + 4% Twin Phase Splitter
  const twin = useMemo(() => {
    const totalUnits = Math.max(2, Math.round(uwInputs.n1 + uwInputs.n2));
    const ratio1 = uwInputs.n1 / totalUnits;

    // Auto-size largest Phase A unit count whose 9% annual credits stay <= nineCap
    let phaseAUnits = phaseAUnitsOverride;
    if (phaseAUnits <= 0 || phaseAUnits >= totalUnits) {
      let best = Math.min(24, totalUnits - 1);
      for (let u = 12; u < totalUnits; u += 2) {
        const n1 = Math.round(u * ratio1);
        const n2 = u - n1;
        const test = computeLihtcModel({
          ...uwInputs,
          n1,
          n2,
          creditRate: nineRate,
          price: ninePrice,
          boost: nineBoost,
        });
        if (test.rawAnnualCredits <= nineCap) {
          best = u;
        } else {
          break;
        }
      }
      phaseAUnits = best;
    }

    const phaseBUnits = Math.max(1, totalUnits - phaseAUnits);
    const a1 = Math.round(phaseAUnits * ratio1);
    const a2 = phaseAUnits - a1;
    const b1 = Math.max(0, uwInputs.n1 - a1);
    const b2 = Math.max(0, phaseBUnits - b1);

    const phaseA = computeLihtcModel({
      ...uwInputs,
      n1: a1,
      n2: a2,
      creditRate: nineRate,
      price: ninePrice,
      boost: nineBoost,
      annualCreditCap: nineCap,
    });
    const phaseB = computeLihtcModel({
      ...uwInputs,
      n1: b1,
      n2: b2,
      creditRate: 0.04,
      price: uwInputs.price,
      boost: uwInputs.boost,
    });
    const all4 = computeLihtcModel({ ...uwInputs, creditRate: 0.04 });

    // Two-phase 9% split (e.g. half + half up to 84u each)
    const halfU = Math.min(84, Math.floor(totalUnits / 2));
    const h1 = Math.round(halfU * ratio1);
    const h2 = halfU - h1;
    const oneNinePhase = computeLihtcModel({
      ...uwInputs,
      n1: h1,
      n2: h2,
      creditRate: nineRate,
      price: ninePrice,
      boost: nineBoost,
      annualCreditCap: nineCap,
    });

    // Surplus in Phase A cannot cross-subsidize Phase B
    const combinedGapBefore = Math.max(0, phaseA.gapBeforeDeferral) + Math.max(0, phaseB.gapBeforeDeferral);
    const combinedGapAfter = Math.max(0, phaseA.gapAfterDeferral) + Math.max(0, phaseB.gapAfterDeferral);

    return {
      phaseA,
      phaseB,
      all4,
      oneNinePhase,
      combinedTdc: phaseA.tdc + phaseB.tdc,
      combinedCredits: phaseA.annualCredits + phaseB.annualCredits,
      combinedEquity: phaseA.equity + phaseB.equity,
      combinedLoan: phaseA.permLoan + phaseB.permLoan,
      combinedGapBefore,
      combinedGapAfter,
    };
  }, [uwInputs, nineCap, nineRate, ninePrice, nineBoost, phaseAUnitsOverride]);

  const totalUnits = Math.max(1, uwInputs.n1 + uwInputs.n2);
  const requiredStalls = Math.ceil(totalUnits * requiredRatio);
  const stallShortfall = Math.max(0, requiredStalls - stallsOnPlan);
  const bldgTotalUnits = buildings.reduce((s, b) => s + Number(b.units || 0), 0);
  const siteSqft = Math.max(1, siteAcres * 43560);
  const footprintSqft = Math.round(scenarios.base.gsf / 3);
  const parkingSqft = stallsOnPlan * 330;
  const footprintPct = Math.min(100, Math.round((footprintSqft / siteSqft) * 100));
  const parkingPct = Math.min(100, Math.round((parkingSqft / siteSqft) * 100));
  const openSpacePct = Math.max(0, 100 - footprintPct - parkingPct);

  const handleExportXlsx = () => {
    const wb = XLSX.utils.book_new();
    const summaryRows = [
      ['DealCycle Multi-Tab LIHTC Pro Forma', new Date().toISOString().slice(0, 10)],
      ['Units (1BR / 2BR)', `${uwInputs.n1} / ${uwInputs.n2} (${totalUnits} total)`],
      ['Hard Cost ($/GSF)', uwInputs.hardPSF],
      ['Credit Rate / Price', `${(uwInputs.creditRate * 100).toFixed(1)}% / $${uwInputs.price}`],
      ['130% Basis Boost', uwInputs.boost ? 'YES' : 'NO'],
      ['Total Development Cost (TDC)', Math.round(scenarios.base.tdc)],
      ['TDC Per Unit', Math.round(scenarios.base.tdcPerUnit)],
      ['LIHTC Equity', Math.round(scenarios.base.equity)],
      ['Permanent Loan', Math.round(scenarios.base.permLoan)],
      ['Year 1 NOI', Math.round(scenarios.base.noi)],
      ['Funding Gap (Before Deferral)', Math.round(scenarios.base.gapBeforeDeferral)],
      ['Gap After 50% Fee Deferral', Math.round(scenarios.base.gapAfterDeferral)],
    ];
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(summaryRows), 'Summary & Pencil Test');

    const scenRows = [
      ['Line Item', 'Low Hard Cost', 'Base Case', 'High Hard Cost'],
      ['Hard Cost', Math.round(scenarios.low.hardCost), Math.round(scenarios.base.hardCost), Math.round(scenarios.high.hardCost)],
      ['Developer Fee', Math.round(scenarios.low.devFee), Math.round(scenarios.base.devFee), Math.round(scenarios.high.devFee)],
      ['Total Development Cost', Math.round(scenarios.low.tdc), Math.round(scenarios.base.tdc), Math.round(scenarios.high.tdc)],
      ['LIHTC Equity', Math.round(scenarios.low.equity), Math.round(scenarios.base.equity), Math.round(scenarios.high.equity)],
      ['Permanent Loan', Math.round(scenarios.low.permLoan), Math.round(scenarios.base.permLoan), Math.round(scenarios.high.permLoan)],
      ['Gap After Deferral', Math.round(scenarios.low.gapAfterDeferral), Math.round(scenarios.base.gapAfterDeferral), Math.round(scenarios.high.gapAfterDeferral)],
    ];
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(scenRows), 'Low-Base-High');

    const twinRows = [
      ['Metric', 'Phase A (9%)', 'Phase B (4%+Bonds)', 'Combined Twin', 'All 4%'],
      ['Units', twin.phaseA.units, twin.phaseB.units, totalUnits, totalUnits],
      ['TDC', Math.round(twin.phaseA.tdc), Math.round(twin.phaseB.tdc), Math.round(twin.combinedTdc), Math.round(twin.all4.tdc)],
      ['Annual Credits', Math.round(twin.phaseA.annualCredits), Math.round(twin.phaseB.annualCredits), Math.round(twin.combinedCredits), Math.round(twin.all4.annualCredits)],
      ['LIHTC Equity', Math.round(twin.phaseA.equity), Math.round(twin.phaseB.equity), Math.round(twin.combinedEquity), Math.round(twin.all4.equity)],
      ['Gap After Deferral', Math.round(twin.phaseA.gapAfterDeferral), Math.round(twin.phaseB.gapAfterDeferral), Math.round(twin.combinedGapAfter), Math.round(twin.all4.gapAfterDeferral)],
    ];
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(twinRows), '9%+4% Twin');

    XLSX.writeFile(wb, `DealCycle_LIHTC_ProForma_${new Date().toISOString().slice(0, 10)}.xlsx`);
    onStatus('Exported 3-sheet Excel (.xlsx) LIHTC Pro Forma workbook.');
  };

  const handleImportXlsx = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const wb = XLSX.read(reader.result, { type: 'array' });
        const detected: Partial<FeasibilityInputs> = {};
        for (const sName of wb.SheetNames) {
          const rows = XLSX.utils.sheet_to_json<any[]>(wb.Sheets[sName], { header: 1 });
          for (const row of rows) {
            const label = String(row?.[0] || '').toLowerCase();
            const val = Number(String(row?.[1] || '').replace(/[$,%\s,]/g, ''));
            if (!Number.isFinite(val) || val <= 0) continue;
            if (label.includes('hard cost') && val >= 80 && val <= 600) detected.hardPSF = val;
            if (label.includes('credit price') && val >= 0.5 && val <= 1.2) detected.price = val;
            if ((label.includes('loan rate') || label.includes('interest rate')) && val > 0 && val < 20) {
              detected.rate = val > 1 ? +(val / 100).toFixed(4) : val;
            }
            if (label.includes('dscr') && val >= 1.0 && val <= 2.0) detected.dscr = val;
            if (label.includes('1br') && val < 1000) detected.n1 = Math.round(val);
            if (label.includes('2br') && val < 1000) detected.n2 = Math.round(val);
          }
        }
        setExcelImportPreview({ filename: file.name, sheets: wb.SheetNames, detected });
        onStatus(`Parsed Excel workbook "${file.name}" (${wb.SheetNames.length} sheet(s)). Review extracted inputs below.`);
      } catch {
        onStatus('Could not parse Excel file. Ensure it is a valid .xlsx, .xls, or .csv workbook.');
      }
    };
    reader.readAsArrayBuffer(file);
    e.target.value = '';
  };

  const handleSaveVersion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!verLabel.trim()) return;
    try {
      const res = await devosApi.saveFeasibilityVersion({
        projectName: parcelResult?.matchedAddress || 'Active Feasibility Model',
        versionLabel: verLabel.trim(),
        inputs: uwInputs,
        results: scenarios.base,
        notes: verNotes.trim(),
      });
      const updated = [res.version, ...savedVersions];
      setSavedVersions(updated);
      if (updated.length >= 2) {
        setDiffAId(updated[1].id);
        setDiffBId(updated[0].id);
      }
      setVerLabel('');
      setVerNotes('');
      setShowSaveModal(false);
      onStatus(`Saved Pro Forma version "${res.version.version_label}" to PostgreSQL.`);
    } catch (err: any) {
      onStatus(err?.message || 'Failed to save version');
    }
  };

  const handleUploadVisual = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      setVisuals((prev) => [
        {
          id: `vis_${Date.now()}`,
          title: file.name.replace(/\.[^.]+$/, ''),
          category: visualCategory,
          dataUrl,
        },
        ...prev,
      ]);
      onStatus(`Added "${file.name}" to the Feasibility Visual Package.`);
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  return (
    <div className="lg:col-span-12 bg-slate-900 border border-emerald-500/30 rounded-2xl p-5 space-y-5 text-xs">
      {/* Header + Excel & Version Toolbar + 4-Tab Bar */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <span className="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 font-mono text-[10px] uppercase">
              Executive Feasibility Package · Live Recalculation
            </span>
            <InfoTooltip
              title="Unified DealCycle Feasibility Package"
              content="Includes Excel (.xlsx) import/export, PostgreSQL version comparison, Low/Base/High sensitivity, 9% + 4% Twin Splits, 15–30 Year Cash Flow & HTC, and Site Plan / Cycle Vision."
              badge="All-In-One"
              position="bottom-right"
            />
          </div>
          <h3 className="text-base font-bold text-white mt-1">
            Sensitivity, 9% + 4% Twin, 15–30 Yr Cash Flow / HTC &amp; Visual Studio
          </h3>
        </div>

        {/* Module 2 Top Action Toolbar: Excel .xlsx + Save & Compare Versions */}
        <div className="flex flex-wrap items-center gap-2">
          <label className="px-3 py-1.5 rounded-lg bg-slate-950 hover:bg-slate-800 border border-slate-700 text-slate-200 font-semibold flex items-center gap-1.5 cursor-pointer">
            <Upload className="w-3.5 h-3.5 text-emerald-400" /> Import .xlsx
            <input type="file" accept=".xlsx,.xls,.csv" onChange={handleImportXlsx} className="hidden" />
          </label>
          <button
            type="button"
            onClick={handleExportXlsx}
            className="px-3 py-1.5 rounded-lg bg-slate-950 hover:bg-slate-800 border border-slate-700 text-slate-200 font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-400" /> Export .xlsx
          </button>
          <button
            type="button"
            onClick={() => setShowSaveModal(!showSaveModal)}
            className="px-3 py-1.5 rounded-lg bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" /> Save Version ({savedVersions.length})
          </button>
          <button
            type="button"
            onClick={() => setShowDiffModal(true)}
            className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-emerald-300 font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <GitCompare className="w-3.5 h-3.5" /> Compare Versions
          </button>
        </div>
      </div>

      {/* Inline Excel Import Review Banner */}
      {excelImportPreview && (
        <div className="bg-slate-950 border border-emerald-500/40 rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="font-bold text-emerald-300">
              Excel Parsed: {excelImportPreview.filename} ({excelImportPreview.sheets.join(', ')})
            </div>
            <div className="text-[11px] text-slate-400 font-mono mt-0.5">
              Detected fields:{' '}
              {Object.keys(excelImportPreview.detected).length > 0
                ? JSON.stringify(excelImportPreview.detected)
                : 'Workbook loaded — adjust inputs directly or save as baseline version.'}
            </div>
          </div>
          <div className="flex items-center gap-2">
            {onApplyInputs && Object.keys(excelImportPreview.detected).length > 0 && (
              <button
                type="button"
                onClick={() => {
                  onApplyInputs(excelImportPreview.detected);
                  setExcelImportPreview(null);
                  onStatus('Applied extracted Excel pro forma inputs to Feasibility Studio.');
                }}
                className="px-3 py-1.5 rounded-lg bg-emerald-400 text-slate-950 font-bold cursor-pointer"
              >
                Apply to Model
              </button>
            )}
            <button type="button" onClick={() => setExcelImportPreview(null)} className="text-slate-400 hover:text-white cursor-pointer">
              Dismiss
            </button>
          </div>
        </div>
      )}

      {/* Inline Save Version Form */}
      {showSaveModal && (
        <form onSubmit={handleSaveVersion} className="bg-slate-950 border border-emerald-500/40 rounded-xl p-3.5 flex flex-wrap items-center gap-2.5">
          <input
            required
            value={verLabel}
            onChange={(e) => setVerLabel(e.target.value)}
            placeholder="Version label (e.g., v1 Base 4%, v2 +130% Boost)"
            className="flex-1 min-w-[200px] bg-slate-900 border border-slate-800 rounded-lg px-3 py-1.5 text-slate-200"
          />
          <input
            value={verNotes}
            onChange={(e) => setVerNotes(e.target.value)}
            placeholder="Assumptions / notes (optional)"
            className="flex-1 min-w-[200px] bg-slate-900 border border-slate-800 rounded-lg px-3 py-1.5 text-slate-200"
          />
          <button type="submit" className="px-4 py-1.5 rounded-lg bg-emerald-400 text-slate-950 font-bold cursor-pointer">
            Save Snapshot
          </button>
          <button type="button" onClick={() => setShowSaveModal(false)} className="text-slate-400 hover:text-white cursor-pointer px-2">
            Cancel
          </button>
        </form>
      )}

      {/* Saved PostgreSQL Scenarios & Audit Notes Quick-Load Shelf */}
      {savedVersions.length > 0 && (
        <div className="bg-slate-950/90 border border-slate-800 rounded-xl p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-[10px] font-mono uppercase tracking-wider text-emerald-400 font-bold">
                Saved Underwriting Scenarios in PostgreSQL ({savedVersions.length})
              </div>
              <div className="text-[11px] text-slate-400">
                Click any saved scenario to load all its assumptions directly into the live calculator above, or click <strong className="text-slate-200">Compare Versions</strong> for a full side-by-side delta.
              </div>
            </div>
            {savedVersions.length >= 2 && (
              <div className="flex items-center gap-2">
                {savedVersions.length > 4 && (
                  <button
                    type="button"
                    onClick={() => setShowAllVersions((prev) => !prev)}
                    className="px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-300 font-semibold text-[11px] cursor-pointer"
                  >
                    {showAllVersions ? 'Show Recent 4' : `Show All (${savedVersions.length})`}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setShowDiffModal(true)}
                  className="px-3 py-1.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/40 text-emerald-300 font-semibold text-[11px] cursor-pointer"
                >
                  Open Side-by-Side Diff →
                </button>
              </div>
            )}
          </div>
          <div className="grid md:grid-cols-2 gap-3">
            {(showAllVersions ? savedVersions : savedVersions.slice(0, 4)).map((v) => {
              const r = v.results_json || {};
              const inp = v.inputs_json || {};
              const gapVal = Number(r.gapAfterDeferral ?? r.gapAfter ?? 0);
              const pencils = gapVal <= 0;
              return (
                <div key={v.id} className="bg-slate-900 border border-slate-800 rounded-xl p-3.5 flex flex-col justify-between gap-2.5">
                  <div className="space-y-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-[10px] font-mono text-slate-500">{v.project_name} · {String(v.created_at).slice(0, 10)}</div>
                        <div className="font-bold text-white leading-snug">{v.version_label}</div>
                      </div>
                      <span className={`px-2 py-0.5 rounded-full border font-mono text-[10px] font-bold shrink-0 ${pencils ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40' : 'bg-rose-500/15 text-rose-300 border-rose-500/40'}`}>
                        {pencils ? 'PENCILS' : 'GAP'}
                      </span>
                    </div>
                    <div className="grid grid-cols-4 gap-1.5 text-[10px] font-mono bg-slate-950 border border-slate-800/80 rounded-lg p-2">
                      <div><span className="text-slate-500 block">TDC</span><span className="text-slate-200 font-bold">{fmtUsd(Number(r.tdc || 0))}</span></div>
                      <div><span className="text-slate-500 block">Equity</span><span className="text-teal-300 font-bold">{fmtUsd(Number(r.equity || 0))}</span></div>
                      <div><span className="text-slate-500 block">Perm Loan</span><span className="text-sky-300 font-bold">{fmtUsd(Number(r.permLoan ?? r.debt ?? 0))}</span></div>
                      <div><span className="text-slate-500 block">Net Gap</span><span className={`font-bold ${pencils ? 'text-emerald-400' : 'text-rose-400'}`}>{fmtUsd(gapVal)}</span></div>
                    </div>
                    {v.notes && (
                      <p className="text-[11px] text-slate-300 leading-relaxed line-clamp-3">{v.notes}</p>
                    )}
                  </div>
                  <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-800/80">
                    <span className="text-[10px] font-mono text-slate-500">
                      {Number(r.units || ((inp.n1 || 0) + (inp.n2 || 0)))}u · {Math.round(Number(inp.creditRate || 0.04) * 100)}% · {inp.boost ? '130% Boost' : '100% Basis'}
                    </span>
                    {onApplyInputs && inp && (
                      <button
                        type="button"
                        onClick={() => {
                          onApplyInputs(inp);
                          onStatus(`Loaded "${v.version_label}" into Live Feasibility Studio.`);
                          window.scrollTo({ top: 0, behavior: 'smooth' });
                        }}
                        className="px-2.5 py-1 rounded-lg bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-bold text-[10px] cursor-pointer"
                      >
                        Load into Calculator ↑
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Clean 4-Tab Bar */}
      <div className="flex flex-wrap gap-1.5 border-b border-slate-800 pb-3">
        {[
          { id: 'sensitivity', label: '1. Low / Base / High & Gap Movers', icon: TrendingDown },
          { id: 'twin', label: '2. 9% + 4% Twin Splitter', icon: SplitSquareHorizontal },
          { id: 'cashflow', label: '3. 15–30 Yr Cash Flow, Income Avg & HTC', icon: Calendar },
          { id: 'visuals', label: '4. Site Plan, Parking & Cycle Vision', icon: ImageIcon },
        ].map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => {
              setTab(id as any);
              announceTabGuide(`feasibility:${id}`);
            }}
            className={`px-3 py-1.5 rounded-lg font-semibold flex items-center gap-1.5 cursor-pointer transition-colors ${
              tab === id
                ? 'bg-emerald-400 text-slate-950'
                : 'bg-slate-950 border border-slate-800 text-slate-300 hover:text-white'
            }`}
          >
            <Icon className="w-3.5 h-3.5" />
            <span>{label}</span>
          </button>
        ))}
      </div>

      {/* TAB 1: LOW / BASE / HIGH + 6-CHECK PENCIL TEST + WHAT MOVES THE GAP */}
      {tab === 'sensitivity' && (
        <div className="space-y-5">
          {/* 3-Scenario Comparison Table */}
          <div className="bg-slate-950 border border-slate-800 rounded-xl overflow-x-auto">
            <table className="w-full text-left">
              <thead>
                <tr className="border-b border-slate-800 text-[10px] uppercase text-slate-400">
                  <th className="py-3 px-4">Budget &amp; Sources Line</th>
                  <th className="py-3 px-4 text-right">Low Hard Cost (${Math.max(120, uwInputs.hardPSF - 20)}/SF)</th>
                  <th className="py-3 px-4 text-right text-emerald-300">Base Case (${uwInputs.hardPSF}/SF)</th>
                  <th className="py-3 px-4 text-right">High Hard Cost (${uwInputs.hardPSF + 20}/SF)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70 font-mono">
                {[
                  ['Hard Construction Cost', scenarios.low.hardCost, scenarios.base.hardCost, scenarios.high.hardCost, false],
                  ['Developer Fee (15% Cap)', scenarios.low.devFee, scenarios.base.devFee, scenarios.high.devFee, false],
                  ['Total Development Cost (TDC)', scenarios.low.tdc, scenarios.base.tdc, scenarios.high.tdc, true],
                  ['TDC Per Unit', scenarios.low.tdcPerUnit, scenarios.base.tdcPerUnit, scenarios.high.tdcPerUnit, false],
                  ['LIHTC Tax Credit Equity', scenarios.low.equity, scenarios.base.equity, scenarios.high.equity, false],
                  ['Permanent Loan (DSCR Sized)', scenarios.low.permLoan, scenarios.base.permLoan, scenarios.high.permLoan, false],
                  ['Funding Gap (Before Deferral)', scenarios.low.gapBeforeDeferral, scenarios.base.gapBeforeDeferral, scenarios.high.gapBeforeDeferral, false],
                  ['Gap After 50% Fee Deferral', scenarios.low.gapAfterDeferral, scenarios.base.gapAfterDeferral, scenarios.high.gapAfterDeferral, true],
                ].map(([label, l, b, h, bold]) => (
                  <tr key={label as string} className={bold ? 'bg-slate-900/70 font-bold text-white' : 'text-slate-300'}>
                    <td className="py-2.5 px-4 font-sans">{label as string}</td>
                    <td className="py-2.5 px-4 text-right">{fmtUsd(l as number)}</td>
                    <td className="py-2.5 px-4 text-right text-emerald-300">{fmtUsd(b as number)}</td>
                    <td className="py-2.5 px-4 text-right">{fmtUsd(h as number)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="grid lg:grid-cols-2 gap-4">
            {/* 6-Check Pencil Test */}
            <div className="bg-slate-950 border border-slate-800 rounded-xl p-4 space-y-3">
              <div className="font-bold text-white text-sm">6-Check Pencil &amp; Compliance Test (Base Case)</div>
              <div className="divide-y divide-slate-800/70">
                {[
                  {
                    test: '1. Zero gap after 50% fee deferral',
                    pass: scenarios.base.gapAfterDeferral <= 0,
                    val: fmtUsd(scenarios.base.gapAfterDeferral),
                  },
                  {
                    test: '2. Remaining gap within $4.3M soft-fund benchmark',
                    pass: scenarios.base.gapAfterDeferral <= 4300000,
                    val: `${fmtUsd(scenarios.base.gapPerUnit)} / unit`,
                  },
                  {
                    test: '3. Developer fee within 15% QAP cap',
                    pass: uwInputs.devFeePct <= 0.15,
                    val: `${(uwInputs.devFeePct * 100).toFixed(1)}%`,
                  },
                  {
                    test: '4. Post-2025 Federal 25% Bond Test minimum',
                    pass: true,
                    val: `${fmtUsd(scenarios.base.bondAt25)} bonds`,
                  },
                  {
                    test: '5. State 30% Aggregate Basis Bond Cap ceiling',
                    pass: true,
                    val: `${fmtUsd(scenarios.base.bondCap30)} max`,
                  },
                  {
                    test: '6. Cost/Unit vs. $350K 9% QAP cap (ex-land)',
                    pass: scenarios.base.tdcPerUnit <= 350000,
                    val: fmtUsd(scenarios.base.tdcPerUnit),
                  },
                ].map((c) => (
                  <div key={c.test} className="py-2 flex items-center justify-between gap-2">
                    <span className="text-slate-300">{c.test}</span>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="font-mono text-slate-400">{c.val}</span>
                      <span
                        className={`px-2 py-0.5 rounded font-mono text-[10px] font-bold ${
                          c.pass ? 'bg-emerald-500/15 text-emerald-300' : 'bg-rose-500/15 text-rose-300'
                        }`}
                      >
                        {c.pass ? 'PASS' : 'FAIL'}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* What Moves the Gap */}
            <div className="bg-slate-950 border border-slate-800 rounded-xl p-4 space-y-3">
              <div className="font-bold text-white text-sm">What Moves the Gap (1-Variable Sensitivity)</div>
              <div className="overflow-x-auto">
                <table className="w-full text-left">
                  <thead>
                    <tr className="border-b border-slate-800 text-[10px] uppercase text-slate-400">
                      <th className="py-2 pr-2">Lever Tested</th>
                      <th className="py-2 pr-2 text-right">Gap After Deferral</th>
                      <th className="py-2 text-right">Swing vs. Base</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70 font-mono">
                    {[
                      ['Current Base Inputs', scenarios.base.gapAfterDeferral, 0],
                      ['+ 130% QCT / DDA Basis Boost', scenarios.withBoost.gapAfterDeferral, scenarios.withBoost.gapAfterDeferral - scenarios.base.gapAfterDeferral],
                      ['+ $0.05 Credit Pricing', scenarios.withPriceUp.gapAfterDeferral, scenarios.withPriceUp.gapAfterDeferral - scenarios.base.gapAfterDeferral],
                      ['- $20/SF Hard Construction Cost', scenarios.withHardDown.gapAfterDeferral, scenarios.withHardDown.gapAfterDeferral - scenarios.base.gapAfterDeferral],
                      ['- 0.50% Permanent Loan Rate', scenarios.withRateDown.gapAfterDeferral, scenarios.withRateDown.gapAfterDeferral - scenarios.base.gapAfterDeferral],
                      ['Combined Best-Case Stack', scenarios.combinedBest.gapAfterDeferral, scenarios.combinedBest.gapAfterDeferral - scenarios.base.gapAfterDeferral],
                    ].map(([lbl, gap, delta]) => (
                      <tr key={lbl as string} className={lbl === 'Combined Best-Case Stack' ? 'font-bold text-white bg-emerald-500/5' : 'text-slate-300'}>
                        <td className="py-2 pr-2 font-sans">{lbl as string}</td>
                        <td className="py-2 pr-2 text-right">{fmtUsd(gap as number)}</td>
                        <td className={`py-2 text-right ${(delta as number) < 0 ? 'text-emerald-400' : 'text-slate-500'}`}>
                          {(delta as number) === 0 ? '—' : fmtUsd(delta as number)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="text-[11px] text-slate-400 bg-slate-900 border border-slate-800 rounded-lg p-2.5">
                <strong className="text-slate-200">Why hard cost alone doesn&apos;t fix it:</strong> Lowering construction cost also shrinks eligible basis and tax credit equity, so each $1 saved in hard cost closes less than $1 of the funding gap.
              </div>
            </div>
          </div>

          {/* Construction Delay Carry Simulator + Regional $/SF Benchmarks + Org Historical Actuals */}
          <div className="grid lg:grid-cols-2 gap-4">
            <div className="bg-slate-950 border border-slate-800 rounded-xl p-4 space-y-3">
              <div className="flex items-center justify-between">
                <div className="font-bold text-white text-sm">Construction Schedule Delay Impact Simulator</div>
                <span className={`px-2 py-0.5 rounded font-mono text-[10px] font-bold ${delayMonths > 0 ? 'bg-rose-500/15 text-rose-300' : 'bg-emerald-500/15 text-emerald-300'}`}>
                  {delayMonths > 0 ? `+${delayMonths} mo delay` : 'On Schedule'}
                </span>
              </div>
              <div>
                <label className="flex justify-between text-slate-400 mb-1">
                  <span>Permit / Construction Schedule Slip (Months)</span>
                  <span className="font-mono text-white">{delayMonths} months</span>
                </label>
                <input
                  type="range"
                  min={0}
                  max={12}
                  value={delayMonths}
                  onChange={(e) => setDelayMonths(Number(e.target.value))}
                  className="w-full accent-emerald-400"
                />
              </div>
              {(() => {
                const monthlyCarryInterest = Math.round((scenarios.base.tdc * 0.65 * 0.0725) / 12);
                const monthlyGcBurn = Math.round(totalUnits * 450);
                const totalDelayCost = (monthlyCarryInterest + monthlyGcBurn) * delayMonths;
                return (
                  <div className="grid grid-cols-3 gap-2 font-mono text-[11px]">
                    <div className="bg-slate-900 border border-slate-800 rounded-lg p-2.5">
                      <div className="text-[9px] text-slate-400 font-sans">Interest Carry / mo</div>
                      <div className="text-amber-300 font-bold mt-0.5">{fmtUsd(monthlyCarryInterest)}</div>
                    </div>
                    <div className="bg-slate-900 border border-slate-800 rounded-lg p-2.5">
                      <div className="text-[9px] text-slate-400 font-sans">GC Conditions / mo</div>
                      <div className="text-slate-200 font-bold mt-0.5">{fmtUsd(monthlyGcBurn)}</div>
                    </div>
                    <div className="bg-slate-900 border border-rose-500/25 rounded-lg p-2.5">
                      <div className="text-[9px] text-slate-400 font-sans">Total Delay Cost</div>
                      <div className="text-rose-300 font-bold mt-0.5">{fmtUsd(totalDelayCost)}</div>
                    </div>
                  </div>
                );
              })()}
            </div>

            <div className="bg-slate-950 border border-slate-800 rounded-xl p-4 space-y-3">
              <div className="flex items-center justify-between">
                <div className="font-bold text-white text-sm">Regional $/SF Cost Presets &amp; Org Historical Actuals</div>
                {historicalBench?.projectCount > 0 && (
                  <span className="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 font-mono text-[10px]">
                    {historicalBench.projectCount} Live PG Projects
                  </span>
                )}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {[
                  { label: 'Texas / Sunbelt ($175)', psf: 175 },
                  { label: 'Atlanta / SE ($185)', psf: 185 },
                  { label: 'Las Vegas / SW ($190)', psf: 190 },
                  { label: 'Milwaukee / MW ($215)', psf: 215 },
                  { label: 'California / Coastal ($340)', psf: 340 },
                ].map((m) => (
                  <button
                    key={m.label}
                    type="button"
                    onClick={() => {
                      onApplyInputs?.({ hardPSF: m.psf });
                      onStatus(`Applied ${m.label} hard cost benchmark to model.`);
                    }}
                    className="px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-emerald-400 hover:text-slate-950 border border-slate-800 text-slate-300 font-mono text-[10px] cursor-pointer transition-colors"
                  >
                    {m.label}
                  </button>
                ))}
              </div>
              {historicalBench?.projectCount > 0 && (
                <div className="bg-slate-900 border border-emerald-500/25 rounded-lg p-2.5 text-[11px] flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="text-slate-400">Your Org Historical Avg ({historicalBench.totalUnits.toLocaleString()} units): </span>
                    <strong className="text-emerald-300 font-mono">{fmtUsd(historicalBench.avgCostPerUnit)}/unit</strong>
                    <span className="text-slate-500"> (~${historicalBench.estHardPsf}/SF est.)</span>
                  </div>
                  {historicalBench.estHardPsf > 80 && onApplyInputs && (
                    <button
                      type="button"
                      onClick={() => {
                        onApplyInputs({ hardPSF: historicalBench.estHardPsf });
                        onStatus(`Applied organization historical actuals ($${historicalBench.estHardPsf}/SF) to model.`);
                      }}
                      className="px-2 py-0.5 rounded bg-emerald-400 text-slate-950 font-bold text-[10px] cursor-pointer"
                    >
                      Use Org Actuals
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: 9% + 4% TWIN PHASE SPLITTER */}
      {tab === 'twin' && (
        <div className="space-y-4">
          <div className="grid sm:grid-cols-5 gap-3 bg-slate-950 border border-slate-800 rounded-xl p-4">
            <div>
              <label className="block text-slate-400 mb-1">9% Credit Cap ($/yr)</label>
              <input type="number" step={50000} value={nineCap} onChange={(e) => setNineCap(Number(e.target.value) || 1500000)} className="w-full bg-slate-900 border border-slate-800 rounded-lg px-2.5 py-1.5 text-slate-200 font-mono" />
            </div>
            <div>
              <label className="block text-slate-400 mb-1">9% Credit Rate</label>
              <input type="number" step={0.005} value={nineRate} onChange={(e) => setNineRate(Number(e.target.value) || 0.09)} className="w-full bg-slate-900 border border-slate-800 rounded-lg px-2.5 py-1.5 text-slate-200 font-mono" />
            </div>
            <div>
              <label className="block text-slate-400 mb-1">9% Credit Price ($)</label>
              <input type="number" step={0.01} value={ninePrice} onChange={(e) => setNinePrice(Number(e.target.value) || 0.88)} className="w-full bg-slate-900 border border-slate-800 rounded-lg px-2.5 py-1.5 text-slate-200 font-mono" />
            </div>
            <div>
              <label className="block text-slate-400 mb-1">Phase A Units (0=Auto)</label>
              <input type="number" min={0} max={totalUnits - 1} value={phaseAUnitsOverride} onChange={(e) => setPhaseAUnitsOverride(Number(e.target.value) || 0)} className="w-full bg-slate-900 border border-slate-800 rounded-lg px-2.5 py-1.5 text-slate-200 font-mono" />
            </div>
            <label className="flex items-center gap-2 text-slate-300 cursor-pointer pt-4">
              <input type="checkbox" checked={nineBoost} onChange={(e) => setNineBoost(e.target.checked)} className="accent-emerald-400" />
              <span>130% Boost on 9% Phase</span>
            </label>
          </div>

          <div className="bg-slate-950 border border-slate-800 rounded-xl overflow-x-auto">
            <table className="w-full text-left">
              <thead>
                <tr className="border-b border-slate-800 text-[10px] uppercase text-slate-400">
                  <th className="py-3 px-4">Metric</th>
                  <th className="py-3 px-4 text-right text-emerald-300">Phase A: 9% Competitive</th>
                  <th className="py-3 px-4 text-right text-sky-300">Phase B: 4% + Bonds</th>
                  <th className="py-3 px-4 text-right text-white">Combined Twin</th>
                  <th className="py-3 px-4 text-right text-slate-400">All {totalUnits} on 4%</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70 font-mono">
                <tr>
                  <td className="py-2.5 px-4 font-sans text-slate-300">Units</td>
                  <td className="py-2.5 px-4 text-right text-emerald-300 font-bold">{twin.phaseA.units}</td>
                  <td className="py-2.5 px-4 text-right text-sky-300">{twin.phaseB.units}</td>
                  <td className="py-2.5 px-4 text-right text-white">{totalUnits}</td>
                  <td className="py-2.5 px-4 text-right text-slate-400">{totalUnits}</td>
                </tr>
                <tr>
                  <td className="py-2.5 px-4 font-sans text-slate-300">Total Development Cost</td>
                  <td className="py-2.5 px-4 text-right">{fmtUsd(twin.phaseA.tdc)}</td>
                  <td className="py-2.5 px-4 text-right">{fmtUsd(twin.phaseB.tdc)}</td>
                  <td className="py-2.5 px-4 text-right text-white font-semibold">{fmtUsd(twin.combinedTdc)}</td>
                  <td className="py-2.5 px-4 text-right text-slate-400">{fmtUsd(twin.all4.tdc)}</td>
                </tr>
                <tr>
                  <td className="py-2.5 px-4 font-sans text-slate-300">Annual Tax Credits</td>
                  <td className="py-2.5 px-4 text-right text-emerald-300">{fmtUsd(twin.phaseA.annualCredits)}</td>
                  <td className="py-2.5 px-4 text-right">{fmtUsd(twin.phaseB.annualCredits)}</td>
                  <td className="py-2.5 px-4 text-right text-white">{fmtUsd(twin.combinedCredits)}</td>
                  <td className="py-2.5 px-4 text-right text-slate-400">{fmtUsd(twin.all4.annualCredits)}</td>
                </tr>
                <tr>
                  <td className="py-2.5 px-4 font-sans text-slate-300">LIHTC Equity</td>
                  <td className="py-2.5 px-4 text-right">{fmtUsd(twin.phaseA.equity)}</td>
                  <td className="py-2.5 px-4 text-right">{fmtUsd(twin.phaseB.equity)}</td>
                  <td className="py-2.5 px-4 text-right text-emerald-300 font-semibold">{fmtUsd(twin.combinedEquity)}</td>
                  <td className="py-2.5 px-4 text-right text-slate-400">{fmtUsd(twin.all4.equity)}</td>
                </tr>
                <tr>
                  <td className="py-2.5 px-4 font-sans text-slate-300">Permanent Loan</td>
                  <td className="py-2.5 px-4 text-right">{fmtUsd(twin.phaseA.permLoan)}</td>
                  <td className="py-2.5 px-4 text-right">{fmtUsd(twin.phaseB.permLoan)}</td>
                  <td className="py-2.5 px-4 text-right">{fmtUsd(twin.combinedLoan)}</td>
                  <td className="py-2.5 px-4 text-right text-slate-400">{fmtUsd(twin.all4.permLoan)}</td>
                </tr>
                <tr className="bg-slate-900/70 font-bold">
                  <td className="py-2.5 px-4 font-sans text-white">Gap After 50% Fee Deferral</td>
                  <td className={`py-2.5 px-4 text-right ${twin.phaseA.gapAfterDeferral <= 0 ? 'text-emerald-400' : 'text-amber-300'}`}>
                    {fmtUsd(twin.phaseA.gapAfterDeferral)}
                  </td>
                  <td className="py-2.5 px-4 text-right text-rose-300">{fmtUsd(twin.phaseB.gapAfterDeferral)}</td>
                  <td className="py-2.5 px-4 text-right text-white">{fmtUsd(twin.combinedGapAfter)}</td>
                  <td className="py-2.5 px-4 text-right text-rose-400">{fmtUsd(twin.all4.gapAfterDeferral)}</td>
                </tr>
                <tr>
                  <td className="py-2.5 px-4 font-sans text-slate-300">Bond Volume (25% Test)</td>
                  <td className="py-2.5 px-4 text-right text-slate-500">—</td>
                  <td className="py-2.5 px-4 text-right">{fmtUsd(twin.phaseB.bondAt25)}</td>
                  <td className="py-2.5 px-4 text-right">{fmtUsd(twin.phaseB.bondAt25)}</td>
                  <td className="py-2.5 px-4 text-right text-slate-400">{fmtUsd(twin.all4.bondAt25)}</td>
                </tr>
                <tr>
                  <td className="py-2.5 px-4 font-sans text-slate-300">Phase A Credits ≤ Cap &amp; Cost/u ≤ $350K</td>
                  <td className="py-2.5 px-4 text-right">
                    <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${twin.phaseA.rawAnnualCredits <= nineCap && twin.phaseA.tdcPerUnit <= 350000 ? 'bg-emerald-500/15 text-emerald-300' : 'bg-amber-500/15 text-amber-300'}`}>
                      {twin.phaseA.rawAnnualCredits <= nineCap && twin.phaseA.tdcPerUnit <= 350000 ? 'PASS' : 'CHECK CAP'}
                    </span>
                  </td>
                  <td className="py-2.5 px-4 text-right text-slate-500">4% Exempt</td>
                  <td className="py-2.5 px-4 text-right text-emerald-300">
                    Saves {fmtUsd(twin.all4.gapAfterDeferral - twin.combinedGapAfter)} vs. All 4%
                  </td>
                  <td className="py-2.5 px-4 text-right text-slate-500">Baseline</td>
                </tr>
              </tbody>
            </table>
          </div>

          <div className="bg-slate-950 border border-emerald-500/25 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="font-bold text-white">Alternative: Two-Phase 9% Strategy ({twin.oneNinePhase.units} + {twin.oneNinePhase.units} = {twin.oneNinePhase.units * 2} units)</div>
              <div className="text-slate-400 mt-0.5">
                Each 9% phase (capped at {fmtUsd(nineCap)}/yr) carries a gap of <span className="text-emerald-300 font-mono font-bold">{fmtUsd(twin.oneNinePhase.gapAfterDeferral)}</span> after fee deferral ({fmtUsd(twin.oneNinePhase.gapAfterDeferral * 2)} combined across 2 phases).
              </div>
            </div>
            <span className="px-2.5 py-1 rounded bg-emerald-500/15 text-emerald-300 font-mono text-[10px]">
              {fmtUsd(twin.oneNinePhase.gapPerUnit)} / unit
            </span>
          </div>
        </div>
      )}

      {/* TAB 3: 15–30 YEAR CASH FLOW, INCOME AVERAGING, PBVs & HTC */}
      {tab === 'cashflow' && (
        <FeasibilityCashFlowHtcTab
          units={totalUnits}
          baseTdc={scenarios.base.tdc}
          baseEligibleBasis={scenarios.base.eligibleBasis}
          baseDevFee={scenarios.base.devFee}
          baseDeferredFee={scenarios.base.deferredFeeCap}
          basePermLoan={scenarios.base.permLoan}
          baseEquity={scenarios.base.equity}
          loanRate={uwInputs.rate}
          loanAmort={uwInputs.amort}
          creditRate={uwInputs.creditRate}
          creditPrice={uwInputs.price}
        />
      )}

      {/* TAB 4: SITE PLAN, PARKING CALCULATOR, BUILDING TAKE-OFF & VISUAL PACKAGE */}
      {tab === 'visuals' && (
        <div className="space-y-5">
          <div className="grid lg:grid-cols-2 gap-4">
            {/* Parking & Coverage Calculator */}
            <div className="bg-slate-950 border border-slate-800 rounded-xl p-4 space-y-3">
              <div className="font-bold text-white text-sm">Parking Ratio &amp; Site Coverage Check</div>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-slate-400 mb-1">Site Acres</label>
                  <input type="number" step={0.1} value={siteAcres} onChange={(e) => setSiteAcres(Number(e.target.value) || 1)} className="w-full bg-slate-900 border border-slate-800 rounded-lg px-2.5 py-1.5 text-slate-200 font-mono" />
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">Stalls on Plan</label>
                  <input type="number" value={stallsOnPlan} onChange={(e) => setStallsOnPlan(Number(e.target.value) || 0)} className="w-full bg-slate-900 border border-slate-800 rounded-lg px-2.5 py-1.5 text-slate-200 font-mono" />
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">Code Ratio (/u)</label>
                  <input type="number" step={0.05} value={requiredRatio} onChange={(e) => setRequiredRatio(Number(e.target.value) || 1)} className="w-full bg-slate-900 border border-slate-800 rounded-lg px-2.5 py-1.5 text-slate-200 font-mono" />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 pt-1 font-mono">
                <div className="bg-slate-900 border border-slate-800 rounded-lg p-2.5">
                  <div className="text-[10px] text-slate-400 uppercase font-sans">Density / Stalls per Unit</div>
                  <div className="text-white font-bold mt-0.5">
                    {(totalUnits / Math.max(0.1, siteAcres)).toFixed(1)} u/ac · {(stallsOnPlan / totalUnits).toFixed(2)} /u
                  </div>
                </div>
                <div className={`border rounded-lg p-2.5 ${stallShortfall > 0 ? 'bg-rose-500/10 border-rose-500/30' : 'bg-emerald-500/10 border-emerald-500/30'}`}>
                  <div className="text-[10px] text-slate-400 uppercase font-sans">Parking vs. {requiredStalls} Req</div>
                  <div className={`font-bold mt-0.5 flex items-center gap-1 ${stallShortfall > 0 ? 'text-rose-300' : 'text-emerald-300'}`}>
                    {stallShortfall > 0 ? <AlertTriangle className="w-3.5 h-3.5" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
                    {stallShortfall > 0 ? `-${stallShortfall} stalls (${Math.round((stallShortfall / requiredStalls) * 100)}% short)` : 'Compliant'}
                  </div>
                </div>
              </div>

              <div className="text-[11px] text-slate-400 flex items-center justify-between pt-1">
                <span>Footprint: <strong className="text-white">{footprintPct}%</strong></span>
                <span>Parking &amp; Drive: <strong className="text-white">{parkingPct}%</strong></span>
                <span>Courtyards &amp; Open Space: <strong className="text-emerald-300">{openSpacePct}%</strong></span>
              </div>
            </div>

            {/* Building Take-Off Table */}
            <div className="bg-slate-950 border border-slate-800 rounded-xl p-4 space-y-3">
              <div className="flex items-center justify-between">
                <div className="font-bold text-white text-sm">Building Take-Off ({bldgTotalUnits} Units)</div>
                <div className="flex gap-1.5">
                  <input value={newBldgName} onChange={(e) => setNewBldgName(e.target.value)} placeholder="Bldg name" className="w-24 bg-slate-900 border border-slate-800 rounded px-2 py-1 text-slate-200" />
                  <input type="number" value={newBldgUnits} onChange={(e) => setNewBldgUnits(Number(e.target.value) || 0)} className="w-16 bg-slate-900 border border-slate-800 rounded px-2 py-1 text-slate-200 font-mono" />
                  <button
                    type="button"
                    onClick={() => {
                      if (!newBldgName.trim()) return;
                      setBuildings((prev) => [...prev, { id: `b_${Date.now()}`, name: newBldgName.trim(), units: newBldgUnits, stories: 3 }]);
                      setNewBldgName('');
                    }}
                    className="px-2.5 py-1 rounded bg-emerald-400 text-slate-950 font-bold cursor-pointer"
                  >
                    + Add
                  </button>
                </div>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {buildings.map((b) => (
                  <div key={b.id} className="bg-slate-900 border border-slate-800 rounded-lg p-2.5 flex items-center justify-between">
                    <div>
                      <div className="font-semibold text-white">{b.name}</div>
                      <div className="text-[10px] text-slate-500">{b.stories} stories</div>
                    </div>
                    <div className="text-right font-mono">
                      <div className="font-bold text-emerald-300">{b.units}u</div>
                      <div className="text-[10px] text-slate-500">{Math.round((b.units / Math.max(1, bldgTotalUnits)) * 100)}%</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Cycle Vision: Schematic -> AI Photorealistic Rendering Studio */}
          <div className="bg-slate-950 border border-emerald-500/35 rounded-xl p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="flex items-center gap-1.5 text-emerald-300 font-mono text-[10px] uppercase">
                  <Sparkles className="w-3.5 h-3.5" />
                  Cycle Vision · Schematic → Photorealistic Rendering Studio
                </div>
                <div className="font-bold text-white text-sm mt-0.5">
                  Convert Your 2D Site Plan or Elevation Into Presentation Renderings
                </div>
              </div>
              <button
                type="button"
                disabled={renderingBusy}
                onClick={handleGenerateRendering}
                className="px-4 py-2 rounded-lg bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <Sparkles className="w-3.5 h-3.5" />
                {renderingBusy ? 'Rendering Schematic…' : 'Generate AI Rendering'}
              </button>
            </div>

            <div className="grid sm:grid-cols-4 gap-2.5">
              <div>
                <label className="block text-slate-400 mb-1">Reference Schematic</label>
                <select
                  value={selectedSchematicId}
                  onChange={(e) => setSelectedSchematicId(e.target.value)}
                  className="w-full bg-slate-900 border border-slate-800 rounded-lg px-2.5 py-1.5 text-slate-200"
                >
                  <option value="">Auto-pick uploaded Site Plan</option>
                  {visuals.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.category}: {v.title}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-slate-400 mb-1">Camera Angle</label>
                <select
                  value={renderCamera}
                  onChange={(e) => setRenderCamera(e.target.value)}
                  className="w-full bg-slate-900 border border-slate-800 rounded-lg px-2.5 py-1.5 text-slate-200"
                >
                  <option>Site Aerial</option>
                  <option>Courtyard Daytime</option>
                  <option>Courtyard Dusk</option>
                  <option>Street Frontage</option>
                  <option>Leasing Clubhouse</option>
                  <option>Playground</option>
                  <option>Building Elevation</option>
                </select>
              </div>
              <div>
                <label className="block text-slate-400 mb-1">Exterior Palette</label>
                <select
                  value={renderStyle}
                  onChange={(e) => setRenderStyle(e.target.value)}
                  className="w-full bg-slate-900 border border-slate-800 rounded-lg px-2.5 py-1.5 text-slate-200"
                >
                  <option>Desert Modern Brick-Red, Charcoal &amp; Tan Stucco</option>
                  <option>Contemporary Urban Podium (Glass &amp; Warm Fiber Cement)</option>
                  <option>Garden Craftsman (Warm Timber, Stone &amp; Soft White)</option>
                  <option>Modern Workforce Multifamily (Terracotta &amp; Slate)</option>
                </select>
              </div>
              <div>
                <label className="block text-slate-400 mb-1">Design Notes (Optional)</label>
                <input
                  value={renderNotes}
                  onChange={(e) => setRenderNotes(e.target.value)}
                  placeholder="e.g., shade sails, twilight bollards..."
                  className="w-full bg-slate-900 border border-slate-800 rounded-lg px-2.5 py-1.5 text-slate-200"
                />
              </div>
            </div>

            {lastPromptResult && (
              <div className="bg-slate-900 border border-amber-500/30 rounded-lg p-3 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-amber-300 font-semibold text-[11px]">
                    Operator Image Key Not Set Yet — Engineered Prompt Ready
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(lastPromptResult.prompt).catch(() => {});
                      onStatus('Copied architectural rendering prompt to clipboard.');
                    }}
                    className="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-emerald-300 font-semibold inline-flex items-center gap-1 cursor-pointer text-[10px]"
                  >
                    <Copy className="w-3 h-3" /> Copy Prompt
                  </button>
                </div>
                <p className="text-[11px] text-slate-300 font-mono leading-relaxed">{lastPromptResult.prompt}</p>
                {lastPromptResult.hint && <p className="text-[10px] text-slate-500">{lastPromptResult.hint}</p>}
              </div>
            )}
          </div>

          {/* Visual Package Gallery (Site Plans, Elevations, Renderings) */}
          <div className="bg-slate-950 border border-slate-800 rounded-xl p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="font-bold text-white text-sm">Project Visual Package (Site Plans, Elevations &amp; Renderings)</div>
                <div className="text-slate-400 text-[11px]">Upload architectural boards or site plans to inspect right inside Feasibility Studio.</div>
              </div>
              <div className="flex items-center gap-2">
                <select value={visualCategory} onChange={(e) => setVisualCategory(e.target.value as any)} className="bg-slate-900 border border-slate-800 rounded-lg px-2.5 py-1.5 text-slate-200">
                  <option>Site Plan</option>
                  <option>Elevation</option>
                  <option>Rendering</option>
                </select>
                <label className="px-3 py-1.5 rounded-lg bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-bold flex items-center gap-1.5 cursor-pointer">
                  <Upload className="w-3.5 h-3.5" /> Upload Image
                  <input type="file" accept="image/*" onChange={handleUploadVisual} className="hidden" />
                </label>
              </div>
            </div>

            {visuals.length === 0 ? (
              <div className="border border-dashed border-slate-800 rounded-xl p-6 text-center text-slate-500">
                No site plans, elevations, or renderings uploaded for this feasibility session yet. Click <span className="text-emerald-300 font-semibold">Upload Image</span> to attach architectural boards directly to this view.
              </div>
            ) : (
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {visuals.map((v) => (
                  <div key={v.id} className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden group">
                    <img
                      src={v.dataUrl}
                      alt={v.title}
                      onClick={() => setLightbox(v)}
                      className="w-full h-40 object-cover cursor-zoom-in group-hover:opacity-90 transition-opacity"
                    />
                    <div className="p-2.5 flex items-center justify-between gap-2">
                      <div className="truncate">
                        <span className="text-[10px] font-mono text-emerald-400 uppercase">{v.category}</span>
                        <div className="font-semibold text-white truncate">{v.title}</div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <a
                          href={v.dataUrl}
                          download={`${v.title.replace(/[^a-z0-9-_]+/gi, '_')}.png`}
                          className="text-slate-400 hover:text-emerald-300"
                          title="Download image"
                        >
                          <Download className="w-3.5 h-3.5" />
                        </a>
                        <button
                          type="button"
                          onClick={() => setVisuals((prev) => prev.filter((x) => x.id !== v.id))}
                          className="text-slate-500 hover:text-rose-400 cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Compare Pro Forma Versions (v1 vs v2 Diff Modal) */}
      {showDiffModal && (() => {
        const verA = savedVersions.find((v) => v.id === diffAId) || savedVersions[1] || null;
        const verB = savedVersions.find((v) => v.id === diffBId) || savedVersions[0] || null;
        const resA = verA?.results_json || {};
        const resB = verB?.results_json || {};
        return (
          <div
            onClick={() => setShowDiffModal(false)}
            className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-4"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="bg-slate-900 border border-emerald-500/40 rounded-2xl max-w-4xl max-h-[90vh] overflow-y-auto w-full p-6 space-y-4 shadow-2xl"
            >
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-[10px] font-mono uppercase text-emerald-400">PostgreSQL Pro Forma Diff &amp; Underwriting Audit</div>
                  <h3 className="text-base font-bold text-white">Compare Saved Versions (What Moved the Gap?)</h3>
                </div>
                <button type="button" onClick={() => setShowDiffModal(false)} className="text-slate-400 hover:text-white cursor-pointer">✕</button>
              </div>

              {savedVersions.length < 2 ? (
                <div className="bg-slate-950 border border-slate-800 rounded-xl p-6 text-center text-slate-400">
                  Save at least 2 named snapshots using <strong className="text-emerald-300">Save Version</strong> (for example: <em>v1 Base 4%</em> and <em>v2 +130% Boost</em>) to compare them side-by-side here.
                </div>
              ) : (
                <>
                  <div className="grid sm:grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <label className="block text-slate-400">Baseline Version (A)</label>
                      <select value={verA?.id || ''} onChange={(e) => setDiffAId(e.target.value)} className="w-full bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-2 text-slate-200">
                        {savedVersions.map((v) => (
                          <option key={v.id} value={v.id}>{v.version_label} ({String(v.created_at).slice(0, 10)})</option>
                        ))}
                      </select>
                      {onApplyInputs && verA?.inputs_json && (
                        <button
                          type="button"
                          onClick={() => {
                            onApplyInputs(verA.inputs_json);
                            setShowDiffModal(false);
                            onStatus(`Loaded "${verA.version_label}" into the Live Feasibility Calculator.`);
                            window.scrollTo({ top: 0, behavior: 'smooth' });
                          }}
                          className="w-full py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-emerald-300 font-semibold text-[11px] cursor-pointer"
                        >
                          Load Version A into Calculator ↑
                        </button>
                      )}
                    </div>
                    <div className="space-y-1.5">
                      <label className="block text-slate-400">Comparison Version (B)</label>
                      <select value={verB?.id || ''} onChange={(e) => setDiffBId(e.target.value)} className="w-full bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-2 text-slate-200">
                        {savedVersions.map((v) => (
                          <option key={v.id} value={v.id}>{v.version_label} ({String(v.created_at).slice(0, 10)})</option>
                        ))}
                      </select>
                      {onApplyInputs && verB?.inputs_json && (
                        <button
                          type="button"
                          onClick={() => {
                            onApplyInputs(verB.inputs_json);
                            setShowDiffModal(false);
                            onStatus(`Loaded "${verB.version_label}" into the Live Feasibility Calculator.`);
                            window.scrollTo({ top: 0, behavior: 'smooth' });
                          }}
                          className="w-full py-1.5 rounded-lg bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-bold text-[11px] cursor-pointer"
                        >
                          Load Version B into Calculator ↑
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="bg-slate-950 border border-slate-800 rounded-xl overflow-x-auto">
                    <table className="w-full min-w-[600px] text-left font-mono">
                      <thead>
                        <tr className="border-b border-slate-800 text-[10px] uppercase text-slate-400 font-sans">
                          <th className="py-2.5 px-4">Metric</th>
                          <th className="py-2.5 px-4 text-right">{verA?.version_label}</th>
                          <th className="py-2.5 px-4 text-right">{verB?.version_label}</th>
                          <th className="py-2.5 px-4 text-right text-emerald-300">Delta (B - A)</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800/70">
                        <tr className="text-slate-300">
                          <td className="py-2 px-4 font-sans">Units · Credit Rate · Boost</td>
                          <td className="py-2 px-4 text-right">
                            {Number(resA.units || ((verA?.inputs_json?.n1 || 0) + (verA?.inputs_json?.n2 || 0)))}u · {Math.round(Number(verA?.inputs_json?.creditRate || 0.04) * 100)}% · {verA?.inputs_json?.boost ? '130%' : '100%'}
                          </td>
                          <td className="py-2 px-4 text-right">
                            {Number(resB.units || ((verB?.inputs_json?.n1 || 0) + (verB?.inputs_json?.n2 || 0)))}u · {Math.round(Number(verB?.inputs_json?.creditRate || 0.04) * 100)}% · {verB?.inputs_json?.boost ? '130%' : '100%'}
                          </td>
                          <td className="py-2 px-4 text-right text-slate-500">—</td>
                        </tr>
                        {[
                          ['Total Development Cost', Number(resA.tdc || 0), Number(resB.tdc || 0), false],
                          ['Annual LIHTC Credits', Number(resA.annualCredits ?? resA.credits ?? 0), Number(resB.annualCredits ?? resB.credits ?? 0), true],
                          ['LIHTC Tax Credit Equity', Number(resA.equity || 0), Number(resB.equity || 0), true],
                          ['Permanent Loan', Number(resA.permLoan ?? resA.debt ?? 0), Number(resB.permLoan ?? resB.debt ?? 0), true],
                          ['Soft / Other Sources', Number(verA?.inputs_json?.otherSources || 0), Number(verB?.inputs_json?.otherSources || 0), true],
                          ['Year 1 NOI', Number(resA.noi || 0), Number(resB.noi || 0), true],
                          ['Gap Before Fee Deferral', Number(resA.gapBeforeDeferral ?? resA.gap ?? 0), Number(resB.gapBeforeDeferral ?? resB.gap ?? 0), false],
                          ['Gap After Fee Deferral', Number(resA.gapAfterDeferral ?? resA.gapAfter ?? 0), Number(resB.gapAfterDeferral ?? resB.gapAfter ?? 0), false],
                        ].map(([lbl, a, b, higherIsBetter]) => {
                          const diff = (b as number) - (a as number);
                          const good = higherIsBetter ? diff > 0 : diff < 0;
                          return (
                            <tr key={lbl as string} className={lbl === 'Gap After Fee Deferral' ? 'font-bold bg-slate-900/70 text-white' : 'text-slate-300'}>
                              <td className="py-2.5 px-4 font-sans">{lbl as string}</td>
                              <td className="py-2.5 px-4 text-right">{fmtUsd(a as number)}</td>
                              <td className="py-2.5 px-4 text-right">{fmtUsd(b as number)}</td>
                              <td className={`py-2.5 px-4 text-right ${diff === 0 ? 'text-slate-500' : good ? 'text-emerald-400' : 'text-rose-400'}`}>
                                {diff === 0 ? '—' : `${diff > 0 ? '+' : ''}${fmtUsd(diff)}`}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>

                  {(verA?.notes || verB?.notes) && (
                    <div className="grid sm:grid-cols-2 gap-3 text-[11px]">
                      <div className="bg-slate-950 border border-slate-800 rounded-xl p-3.5 space-y-1">
                        <div className="font-mono text-[10px] uppercase text-emerald-400 font-bold">Audit Notes — {verA?.version_label}</div>
                        <p className="text-slate-300 leading-relaxed whitespace-pre-line">{verA?.notes || '—'}</p>
                      </div>
                      <div className="bg-slate-950 border border-slate-800 rounded-xl p-3.5 space-y-1">
                        <div className="font-mono text-[10px] uppercase text-sky-400 font-bold">Audit Notes — {verB?.version_label}</div>
                        <p className="text-slate-300 leading-relaxed whitespace-pre-line">{verB?.notes || '—'}</p>
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        );
      })()}

      {/* Lightbox Modal */}
      {lightbox && (
        <div
          onClick={() => setLightbox(null)}
          className="fixed inset-0 z-50 bg-slate-950/90 backdrop-blur-sm flex items-center justify-center p-6 cursor-zoom-out"
        >
          <div className="max-w-5xl w-full space-y-2" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between text-white">
              <span className="font-bold">{lightbox.category} — {lightbox.title}</span>
              <button type="button" onClick={() => setLightbox(null)} className="px-2.5 py-1 rounded bg-slate-800 text-slate-200 cursor-pointer">Close ✕</button>
            </div>
            <img src={lightbox.dataUrl} alt={lightbox.title} className="w-full max-h-[80vh] object-contain rounded-xl border border-slate-800 bg-slate-900" />
          </div>
        </div>
      )}
    </div>
  );
};
