import React, { useEffect, useState } from 'react';
import {
  MapPin,
  FileSearch,
  ShieldAlert,
  TrendingUp,
  Upload,
  CheckCircle2,
  AlertTriangle,
  Sparkles,
  Plus,
} from 'lucide-react';
import { devosApi } from '../utils/devosApi';
import { announceTabGuide } from '../utils/cycleAudioGuide';
import { InfoTooltip } from './InfoTooltip';

interface Props {
  onStatus: (msg: string) => void;
  onError: (msg: string) => void;
}

const FUNDING_OPTIONS = [
  { id: 'LIHTC_4', label: '4% LIHTC + Tax-Exempt Bonds' },
  { id: 'LIHTC_9', label: '9% Competitive LIHTC' },
  { id: 'HOME', label: 'Federal HOME Funds' },
  { id: 'HOME_ARP', label: 'HOME-ARP' },
  { id: 'HTF', label: 'National Housing Trust Fund (HTF)' },
  { id: 'CDBG', label: 'CDBG' },
  { id: 'AHP', label: 'FHLB AHP Grant' },
  { id: 'TIF', label: 'Local TIF / Property Tax Abatement' },
  { id: 'FEDERAL_HTC', label: '20% Federal Historic Tax Credit (HTC)' },
  { id: 'PBV', label: 'Project-Based Vouchers (PBV)' },
];

const DEFAULT_PUPM_LINES = [
  { id: 'admin', label: 'Administrative & Payroll', pupm: 105 },
  { id: 'maint', label: 'Repairs, Maintenance & Turnover', pupm: 85 },
  { id: 'util', label: 'Owner-Paid Utilities & Trash', pupm: 65 },
  { id: 'ins', label: 'Property & Liability Insurance', pupm: 55 },
  { id: 'pm', label: 'Property Management Fee', pupm: 45 },
  { id: 'res', label: 'Replacement Reserves', pupm: 29 },
];

function fmtUsd(n: number) {
  return `$${Math.round(Number(n) || 0).toLocaleString()}`;
}

export const MarketQapIntelligencePage: React.FC<Props> = ({ onStatus, onError }) => {
  const [subTab, setSubTab] = useState<'market' | 'qap' | 'conflicts'>('market');

  // TAB 1: Live Census ACS Demographics + Lease-Up + PM PUPM Validation
  const [address, setAddress] = useState('800 N Bruce St, Las Vegas, NV 89101');
  const [marketLoading, setMarketLoading] = useState(false);
  const [marketData, setMarketData] = useState<any | null>(null);

  const [leaseUnits, setLeaseUnits] = useState(204);
  const [monthlyAbsorption, setMonthlyAbsorption] = useState(18);
  const [preLeaseMonths, setPreLeaseMonths] = useState(2);
  const [pupmLines, setPupmLines] = useState(DEFAULT_PUPM_LINES);
  const [pmValidated, setPmValidated] = useState(false);
  const [pmSigner, setPmSigner] = useState('');
  const [comps, setComps] = useState([
    { id: 'c1', name: 'Downtown Workforce Lofts (Comp A)', units: 160, occPct: 96, rent1: 1120, rent2: 1340, tier: '60% AMI LIHTC' },
    { id: 'c2', name: 'Maryland Corridor Commons (Comp B)', units: 120, occPct: 94, rent1: 1460, rent2: 1725, tier: 'Market Rate' },
    { id: 'c3', name: 'Eastside Senior & Family (Comp C)', units: 180, occPct: 98, rent1: 1050, rent2: 1260, tier: '50%–60% AMI' },
  ]);
  const [compName, setCompName] = useState('');
  const [compOcc, setCompOcc] = useState(95);
  const [compRent1, setCompRent1] = useState(1150);
  const [compRent2, setCompRent2] = useState(1380);

  // TAB 2: Upload-Any-State QAP Analyzer + Side-by-Side PDF Reviewer
  const [qapProfiles, setQapProfiles] = useState<any[]>([]);
  const [qapState, setQapState] = useState('Nevada');
  const [qapYear, setQapYear] = useState(2026);
  const [qapFilename, setQapFilename] = useState('');
  const [qapText, setQapText] = useState('');
  const [qapPdfUrl, setQapPdfUrl] = useState<string | null>(null);
  const [qapBusy, setQapBusy] = useState(false);

  // Side-by-Side Human-in-the-Loop Editable QAP Review State
  const [reviewingProfile, setReviewingProfile] = useState<any | null>(null);
  const [editStateName, setEditStateName] = useState('');
  const [editYear, setEditYear] = useState(2026);
  const [editAppCap, setEditAppCap] = useState(1500000);
  const [editUnitCap, setEditUnitCap] = useState(350000);
  const [editDevFee, setEditDevFee] = useState(15);
  const [editBondCap, setEditBondCap] = useState(30);
  const [editBoostRules, setEditBoostRules] = useState('');
  const [editDeadlines, setEditDeadlines] = useState('');
  const [editHighlightsText, setEditHighlightsText] = useState('');
  const [savingReview, setSavingReview] = useState(false);

  const openProfileForReview = (p: any) => {
    setReviewingProfile(p);
    setEditStateName(p.state_name || '');
    setEditYear(Number(p.qap_year) || 2026);
    setEditAppCap(Number(p.per_applicant_cap) || 1500000);
    setEditUnitCap(Number(p.per_unit_cost_cap) || 350000);
    setEditDevFee(Number(p.dev_fee_cap_pct) || 15);
    setEditBondCap(Number(p.bond_cap_pct) || 30);
    setEditBoostRules(p.basis_boost_rules || '');
    setEditDeadlines(p.deadlines_summary || '');
    const hl = Array.isArray(p.scoring_highlights) ? p.scoring_highlights : [];
    setEditHighlightsText(hl.join('\n'));
  };

  const handleSaveVerifiedQap = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewingProfile) return;
    setSavingReview(true);
    onError('');
    try {
      const res = await devosApi.updateStateQapProfile(reviewingProfile.id, {
        stateName: editStateName.trim(),
        qapYear: editYear,
        perApplicantCap: editAppCap,
        perUnitCostCap: editUnitCap,
        devFeeCapPct: editDevFee,
        bondCapPct: editBondCap,
        basisBoostRules: editBoostRules.trim(),
        deadlinesSummary: editDeadlines.trim(),
        scoringHighlights: editHighlightsText
          .split('\n')
          .map((s) => s.trim())
          .filter(Boolean),
      });
      setQapProfiles((prev) => prev.map((x) => (x.id === res.profile.id ? res.profile : x)));
      setReviewingProfile(res.profile);
      onStatus(`Verified & saved corrected ${res.profile.state_name} ${res.profile.qap_year} QAP rules to PostgreSQL.`);
    } catch (err: any) {
      onError(err.message || 'Failed to save QAP corrections');
    } finally {
      setSavingReview(false);
    }
  };

  // TAB 3: Multi-Funding Conflict Detector + Entitlement Log
  const [selectedSources, setSelectedSources] = useState<string[]>(['LIHTC_4', 'HOME', 'PBV']);
  const [conflictUnits, setConflictUnits] = useState(204);
  const [conflictBondPct, setConflictBondPct] = useState(28);
  const [conflictDevFeePct, setConflictDevFeePct] = useState(15);
  const [conflictResult, setConflictResult] = useState<any | null>(null);
  const [entitlements, setEntitlements] = useState([
    { id: 'e1', when: 'June 2025', what: 'Planning Commission hearing — 204 units, parking waiver (28%) & setback waiver requested; staff recommended denial.', units: '204 units', source: 'Planning Staff Report' },
    { id: 'e2', when: 'Sept 2025', what: 'City Council held 1 month; applicant proposed reduction to 190 units (15% parking shortfall).', units: '190 units', source: 'Council Portal' },
    { id: 'e3', when: 'Nov 2026', what: 'Current LIHTC site plan shows 204 units — verify final entitlement vote before bond pricing.', units: 'Confirm 190 vs 204', source: 'Site Plan Package' },
  ]);
  const [newEntWhen, setNewEntWhen] = useState('');
  const [newEntWhat, setNewEntWhat] = useState('');
  const [newEntUnits, setNewEntUnits] = useState('');

  useEffect(() => {
    devosApi.listStateQapProfiles().then((r) => setQapProfiles(r?.profiles || [])).catch(() => {});
  }, []);

  useEffect(() => {
    devosApi
      .checkFundingConflicts({
        sources: selectedSources,
        totalUnits: conflictUnits,
        bondPct: conflictBondPct,
        devFeePct: conflictDevFeePct,
      })
      .then((r) => setConflictResult(r))
      .catch(() => {});
  }, [selectedSources, conflictUnits, conflictBondPct, conflictDevFeePct]);

  const handleAnalyzeMarket = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!address.trim()) return;
    setMarketLoading(true);
    onError('');
    try {
      const res = await devosApi.analyzeMarketDemographics(address.trim());
      setMarketData(res);
      onStatus(`Live US Census ACS tract demographics loaded for ${res.matchedAddress}.`);
    } catch (err: any) {
      onError(err.message || 'Could not fetch US Census ACS data for this address.');
    } finally {
      setMarketLoading(false);
    }
  };

  const handleQapFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setQapFilename(file.name);
    if (qapPdfUrl) URL.revokeObjectURL(qapPdfUrl);
    if (file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')) {
      setQapPdfUrl(URL.createObjectURL(file));
    } else {
      setQapPdfUrl(null);
    }
    const reader = new FileReader();
    reader.onload = () => {
      const raw = String(reader.result || '');
      const readable = raw.replace(/[^\x20-\x7E\r\n\t]+/g, ' ').replace(/\s{2,}/g, ' ').slice(0, 30000);
      setQapText(readable);
      onStatus(`Loaded "${file.name}" into Side-by-Side PDF Viewer. Click Extract & Review Side-by-Side to verify every field.`);
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleAnalyzeQap = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!qapState.trim() || !qapText.trim()) return;
    setQapBusy(true);
    onError('');
    try {
      const res = await devosApi.analyzeStateQap({
        stateName: qapState.trim(),
        qapYear,
        sourceFilename: qapFilename || `${qapState} ${qapYear} QAP`,
        qapText: qapText.trim(),
      });
      setQapProfiles((prev) => [res.profile, ...prev]);
      openProfileForReview(res.profile);
      onStatus(
        `Extracted ${res.profile.state_name} ${res.profile.qap_year} QAP — review and correct any field in the side-by-side panel below.`
      );
    } catch (err: any) {
      onError(err.message || 'Failed to analyze QAP');
    } finally {
      setQapBusy(false);
    }
  };

  const toggleSource = (id: string) => {
    setSelectedSources((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const totalPupm = pupmLines.reduce((s, l) => s + Number(l.pupm || 0), 0);
  const annualOpexPerUnit = totalPupm * 12;
  const stabilizedUnits = Math.ceil(leaseUnits * 0.93);
  const monthsToStabilize = Math.max(1, Math.ceil(stabilizedUnits / Math.max(1, monthlyAbsorption)) - preLeaseMonths);
  const estLeaseUpCarry = Math.round((leaseUnits * 0.45) * (annualOpexPerUnit / 12) * monthsToStabilize);

  return (
    <div className="space-y-6 text-xs">
      {/* Header */}
      <div className="bg-slate-900 border border-emerald-500/30 rounded-2xl p-5 flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1 max-w-3xl">
          <div className="flex items-center gap-2">
            <span className="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 font-mono text-[10px] uppercase">
              Pre-Development Intelligence · Zero Stacking
            </span>
            <InfoTooltip
              title="Market, Demographics & State QAP Intelligence"
              content="Dedicated pre-development research hub: live US Census ACS tract demographics & lease-up modeling, upload-any-state QAP PDF analysis (OpenRouter ZDR Reasoning Lane), and deterministic multi-funding regulatory conflict checks."
              badge="Live Federal APIs"
              position="bottom-right"
            />
          </div>
          <h2 className="text-2xl font-bold text-white tracking-tight">
            Market &amp; QAP Intelligence
          </h2>
          <p className="text-slate-400">
            Evaluate any U.S. property address with live Census ACS demographics, HUD AMI rent discounts, lease-up absorption, Property Management PUPM sign-off, upload-any-state QAP rules, and regulatory conflict detection.
          </p>
        </div>
      </div>

      {/* 3-Tab Switcher */}
      <div className="flex flex-wrap gap-2 border-b border-slate-800 pb-3">
        {[
          { id: 'market', label: '1. Live Market, Demographics & Lease-Up', icon: TrendingUp },
          { id: 'qap', label: `2. Upload-Any-State QAP Analyzer (${qapProfiles.length})`, icon: FileSearch },
          { id: 'conflicts', label: `3. Funding Conflict Detector (${conflictResult?.conflictCount || 0}) & Entitlements`, icon: ShieldAlert },
        ].map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => {
              setSubTab(id as any);
              announceTabGuide(`market_qap:${id}`);
            }}
            className={`px-3.5 py-2 rounded-lg font-semibold flex items-center gap-1.5 cursor-pointer transition-colors ${
              subTab === id
                ? 'bg-emerald-400 text-slate-950'
                : 'bg-slate-900 border border-slate-800 text-slate-300 hover:text-white'
            }`}
          >
            <Icon className="w-3.5 h-3.5" />
            <span>{label}</span>
          </button>
        ))}
      </div>

      {/* TAB 1: LIVE MARKET, CENSUS ACS DEMOGRAPHICS, LEASE-UP & PM VALIDATION */}
      {subTab === 'market' && (
        <div className="space-y-5">
          {/* Address Lookup Bar */}
          <form onSubmit={handleAnalyzeMarket} className="bg-slate-900 border border-slate-800 rounded-xl p-4 flex flex-wrap gap-2.5">
            <div className="flex-1 min-w-[260px] flex items-center gap-2 bg-slate-950 border border-slate-800 rounded-lg px-3">
              <MapPin className="w-4 h-4 text-emerald-400 shrink-0" />
              <input
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="Enter property address (e.g., 800 N Bruce St, Las Vegas, NV 89101)"
                className="w-full py-2.5 bg-transparent text-slate-200 focus:outline-none"
              />
            </div>
            <button
              type="submit"
              disabled={marketLoading}
              className="px-4 py-2.5 rounded-lg bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-bold cursor-pointer disabled:opacity-50"
            >
              {marketLoading ? 'Querying US Census ACS…' : 'Run Live Market & Demographics'}
            </button>
          </form>

          {marketData && (
            <div className="space-y-4">
              <div className="bg-slate-900 border border-emerald-500/30 rounded-xl p-4 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="font-bold text-white text-sm">{marketData.matchedAddress}</div>
                  <div className="text-[11px] font-mono text-slate-400">
                    {marketData.geography?.countyName} · Tract GEOID: {marketData.geography?.geoid} · {marketData.source}
                  </div>
                </div>
                <span className="px-2.5 py-1 rounded bg-emerald-500/15 text-emerald-300 font-mono text-[10px]">
                  Live Federal ACS Data
                </span>
              </div>

              {marketData.acsNotice && (
                <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-200 text-xs">
                  {marketData.acsNotice}
                </div>
              )}

              {marketData.acs && (
                <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3 font-mono">
                  {[
                    ['Tract Population', marketData.acs.population?.toLocaleString() || 'N/A', 'text-white'],
                    ['Median HH Income', marketData.acs.medianHouseholdIncome ? fmtUsd(marketData.acs.medianHouseholdIncome) : 'N/A', 'text-emerald-300'],
                    ['Median Gross Rent', marketData.acs.medianGrossRent ? `${fmtUsd(marketData.acs.medianGrossRent)}/mo` : 'N/A', 'text-sky-300'],
                    ['Renter Share', marketData.acs.renterSharePct != null ? `${marketData.acs.renterSharePct}%` : 'N/A', 'text-white'],
                    ['Rent-Burdened ≥30%', marketData.acs.rentBurdenedPct != null ? `${marketData.acs.rentBurdenedPct}%` : 'N/A', 'text-amber-300'],
                    ['Unemployment', marketData.acs.unemploymentRatePct != null ? `${marketData.acs.unemploymentRatePct}%` : 'N/A', 'text-slate-200'],
                  ].map(([lbl, val, cls]) => (
                    <div key={lbl} className="bg-slate-900 border border-slate-800 rounded-xl p-3.5">
                      <div className="text-[10px] uppercase font-sans text-slate-400">{lbl}</div>
                      <div className={`text-lg font-bold mt-1 ${cls}`}>{val}</div>
                    </div>
                  ))}
                </div>
              )}

              {/* AMI Rent Schedule vs Tract Median Gross Rent */}
              <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-x-auto">
                <table className="w-full text-left">
                  <thead>
                    <tr className="border-b border-slate-800 text-[10px] uppercase text-slate-400 bg-slate-950/60">
                      <th className="py-2.5 px-4">Income Level</th>
                      <th className="py-2.5 px-4 text-right">1-Bed Gross Cap</th>
                      <th className="py-2.5 px-4 text-right">2-Bed Gross Cap</th>
                      <th className="py-2.5 px-4 text-right">3-Bed Gross Cap</th>
                      <th className="py-2.5 px-4 text-right">1BR vs. Tract Median Rent</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70 font-mono">
                    {(marketData.amiTable || []).map((row: any) => (
                      <tr key={row.ami} className={row.ami === 60 ? 'bg-emerald-500/10 font-bold text-white' : 'text-slate-300'}>
                        <td className="py-2 px-4 font-sans">{row.ami}% AMI</td>
                        <td className="py-2 px-4 text-right">{fmtUsd(row.rent1)}</td>
                        <td className="py-2 px-4 text-right">{fmtUsd(row.rent2)}</td>
                        <td className="py-2 px-4 text-right">{fmtUsd(row.rent3)}</td>
                        <td className={`py-2 px-4 text-right ${row.discountVsTract != null && row.discountVsTract < 0 ? 'text-emerald-400' : 'text-amber-300'}`}>
                          {row.discountVsTract != null ? `${row.discountVsTract > 0 ? '+' : ''}${row.discountVsTract}%` : '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Lease-Up Absorption + Property Management PUPM Validation */}
          <div className="grid lg:grid-cols-2 gap-4">
            <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-3">
              <div className="font-bold text-white text-sm">Projected Lease-Up Timeline &amp; Absorption</div>
              <div className="grid grid-cols-3 gap-2.5">
                <div>
                  <label className="block text-slate-400 mb-1">Total Units</label>
                  <input type="number" value={leaseUnits} onChange={(e) => setLeaseUnits(Number(e.target.value) || 1)} className="w-full bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1.5 text-slate-200 font-mono" />
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">Absorption (u/mo)</label>
                  <input type="number" value={monthlyAbsorption} onChange={(e) => setMonthlyAbsorption(Number(e.target.value) || 1)} className="w-full bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1.5 text-slate-200 font-mono" />
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">Pre-Leasing (mos)</label>
                  <input type="number" value={preLeaseMonths} onChange={(e) => setPreLeaseMonths(Number(e.target.value) || 0)} className="w-full bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1.5 text-slate-200 font-mono" />
                </div>
              </div>
              <div className="grid grid-cols-3 gap-2.5 pt-1 font-mono">
                <div className="bg-slate-950 border border-slate-800 rounded-lg p-3">
                  <div className="text-[10px] text-slate-400 font-sans">93% Stabilized</div>
                  <div className="text-base font-bold text-white mt-0.5">{stabilizedUnits} units</div>
                </div>
                <div className="bg-slate-950 border border-slate-800 rounded-lg p-3">
                  <div className="text-[10px] text-slate-400 font-sans">Post-CO Lease-Up</div>
                  <div className="text-base font-bold text-emerald-300 mt-0.5">{monthsToStabilize} months</div>
                </div>
                <div className="bg-slate-950 border border-slate-800 rounded-lg p-3">
                  <div className="text-[10px] text-slate-400 font-sans">Est. Lease-Up Carry</div>
                  <div className="text-base font-bold text-amber-300 mt-0.5">{fmtUsd(estLeaseUpCarry)}</div>
                </div>
              </div>
            </div>

            {/* Property Management PUPM OpEx Validation */}
            <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="font-bold text-white text-sm">Operating Expenses (PUPM) — Property Mgmt Validation</div>
                <span className={`px-2 py-0.5 rounded font-mono text-[10px] font-bold ${pmValidated ? 'bg-emerald-500/15 text-emerald-300' : 'bg-amber-500/15 text-amber-300'}`}>
                  {pmValidated ? 'PM VALIDATED ✓' : 'PENDING PM SIGN-OFF'}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2">
                {pupmLines.map((line) => (
                  <div key={line.id} className="flex items-center justify-between gap-2 bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1.5">
                    <span className="text-slate-300 truncate">{line.label}</span>
                    <input
                      type="number"
                      value={line.pupm}
                      onChange={(e) => {
                        const val = Number(e.target.value) || 0;
                        setPupmLines((prev) => prev.map((x) => (x.id === line.id ? { ...x, pupm: val } : x)));
                        setPmValidated(false);
                      }}
                      className="w-16 bg-slate-900 border border-slate-800 rounded px-1.5 py-0.5 text-right text-emerald-300 font-mono"
                    />
                  </div>
                ))}
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-800">
                <div className="font-mono text-white">
                  Total: <strong className="text-emerald-300">${totalPupm} PUPM</strong> ({fmtUsd(annualOpexPerUnit)}/u/yr)
                </div>
                <div className="flex items-center gap-2">
                  <input
                    value={pmSigner}
                    onChange={(e) => setPmSigner(e.target.value)}
                    placeholder="Property Mgmt Reviewer"
                    className="bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1 text-slate-200 w-44"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      setPmValidated(true);
                      onStatus(`Operating expenses ($${totalPupm} PUPM) marked PM Validated${pmSigner ? ` by ${pmSigner}` : ''}.`);
                    }}
                    className="px-3 py-1 rounded-lg bg-emerald-400 text-slate-950 font-bold cursor-pointer"
                  >
                    Validate OpEx
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Comparable Properties & Competitor Occupancy Table */}
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="font-bold text-white text-sm">Comparable Properties &amp; Competitor Occupancy</div>
                <div className="text-[11px] text-slate-400">
                  Avg Comp Occupancy:{' '}
                  <strong className="text-emerald-300 font-mono">
                    {Math.round(comps.reduce((s, c) => s + c.occPct, 0) / Math.max(1, comps.length))}%
                  </strong>{' '}
                  · Avg 1BR:{' '}
                  <strong className="text-white font-mono">
                    {fmtUsd(comps.reduce((s, c) => s + c.rent1, 0) / Math.max(1, comps.length))}
                  </strong>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <input value={compName} onChange={(e) => setCompName(e.target.value)} placeholder="Comp property name" className="bg-slate-950 border border-slate-800 rounded px-2.5 py-1 text-slate-200 w-44" />
                <input type="number" value={compOcc} onChange={(e) => setCompOcc(Number(e.target.value) || 95)} placeholder="Occ%" className="bg-slate-950 border border-slate-800 rounded px-2 py-1 text-slate-200 font-mono w-16" />
                <input type="number" value={compRent1} onChange={(e) => setCompRent1(Number(e.target.value) || 0)} placeholder="1BR$" className="bg-slate-950 border border-slate-800 rounded px-2 py-1 text-slate-200 font-mono w-20" />
                <input type="number" value={compRent2} onChange={(e) => setCompRent2(Number(e.target.value) || 0)} placeholder="2BR$" className="bg-slate-950 border border-slate-800 rounded px-2 py-1 text-slate-200 font-mono w-20" />
                <button
                  type="button"
                  onClick={() => {
                    if (!compName.trim()) return;
                    setComps((prev) => [
                      ...prev,
                      { id: `c_${Date.now()}`, name: compName.trim(), units: 120, occPct: compOcc, rent1: compRent1, rent2: compRent2, tier: 'Market / LIHTC' },
                    ]);
                    setCompName('');
                    onStatus('Added comparable property to Market Analysis.');
                  }}
                  className="px-3 py-1 rounded bg-emerald-400 text-slate-950 font-bold cursor-pointer"
                >
                  + Add Comp
                </button>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <thead>
                  <tr className="border-b border-slate-800 text-[10px] uppercase text-slate-400">
                    <th className="py-2 pr-3">Comparable Property</th>
                    <th className="py-2 pr-3">Segment</th>
                    <th className="py-2 pr-3 text-right">Occupancy</th>
                    <th className="py-2 pr-3 text-right">1BR Rent</th>
                    <th className="py-2 text-right">2BR Rent</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60 font-mono">
                  {comps.map((c) => (
                    <tr key={c.id}>
                      <td className="py-2 pr-3 font-sans font-semibold text-white">{c.name}</td>
                      <td className="py-2 pr-3 font-sans text-slate-400">{c.tier}</td>
                      <td className="py-2 pr-3 text-right text-emerald-300">{c.occPct}%</td>
                      <td className="py-2 pr-3 text-right text-slate-200">{fmtUsd(c.rent1)}</td>
                      <td className="py-2 text-right text-slate-200">{fmtUsd(c.rent2)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: UPLOAD-ANY-STATE QAP ANALYZER */}
      {subTab === 'qap' && (
        <div className="space-y-5">
          <form onSubmit={handleAnalyzeQap} className="bg-slate-900 border border-emerald-500/35 rounded-xl p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-[10px] font-mono uppercase text-emerald-400 flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5" /> OpenRouter ZDR Reasoning Lane (1M Context) + Deterministic Extractor
                </div>
                <div className="font-bold text-white text-sm mt-0.5">Upload &amp; Analyze Any State&apos;s Qualified Allocation Plan (QAP)</div>
              </div>
              <label className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-emerald-300 font-semibold flex items-center gap-1.5 cursor-pointer">
                <Upload className="w-3.5 h-3.5" /> Upload QAP File (.txt/.md/.pdf)
                <input type="file" accept=".txt,.md,.pdf,.csv" onChange={handleQapFileSelect} className="hidden" />
              </label>
            </div>

            <div className="grid sm:grid-cols-3 gap-3">
              <input required value={qapState} onChange={(e) => setQapState(e.target.value)} placeholder="State (e.g., Wisconsin, Nevada, Georgia)" className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-200" />
              <input type="number" value={qapYear} onChange={(e) => setQapYear(Number(e.target.value) || 2026)} placeholder="QAP Year" className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-200 font-mono" />
              <input value={qapFilename} onChange={(e) => setQapFilename(e.target.value)} placeholder="Document label (optional)" className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-200" />
            </div>
            <textarea
              required
              rows={5}
              value={qapText}
              onChange={(e) => setQapText(e.target.value)}
              placeholder="Paste state QAP text/excerpts (caps, scoring criteria, deadlines, bond limits, basis boost rules) or upload a QAP file above..."
              className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-200 font-mono text-[11px]"
            />
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={qapBusy}
                className="px-4 py-2 rounded-lg bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-bold cursor-pointer disabled:opacity-50"
              >
                {qapBusy ? 'Extracting QAP…' : 'Extract & Open Side-by-Side Reviewer'}
              </button>
            </div>
          </form>

          {/* 2-COLUMN SIDE-BY-SIDE QAP PDF VIEWER + HUMAN-IN-THE-LOOP CORRECTION PANEL */}
          {(qapPdfUrl || reviewingProfile) && (
            <div className="bg-slate-900 border border-emerald-500/40 rounded-2xl overflow-hidden shadow-2xl">
              <div className="px-5 py-3 bg-slate-950 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-[10px] font-mono uppercase text-emerald-400">
                    Dual-Panel Human-in-the-Loop QAP Verification
                  </div>
                  <div className="font-bold text-white text-sm">
                    Side-by-Side PDF Viewer &amp; Editable Extracted QAP Rules
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setReviewingProfile(null)}
                  className="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 text-[11px] cursor-pointer"
                >
                  Close Reviewer
                </button>
              </div>

              <div className="grid lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-slate-800">
                {/* LEFT PANEL: Live Source PDF Viewer */}
                <div className="lg:col-span-6 bg-slate-950 p-4 space-y-2">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-semibold text-white">Source Document: {qapFilename || reviewingProfile?.source_filename || 'Uploaded QAP'}</span>
                    <label className="text-emerald-400 hover:text-emerald-300 font-semibold cursor-pointer">
                      Load / Swap PDF
                      <input type="file" accept=".pdf,.txt,.md" onChange={handleQapFileSelect} className="hidden" />
                    </label>
                  </div>
                  {qapPdfUrl ? (
                    <iframe
                      title="QAP Source PDF Viewer"
                      src={qapPdfUrl}
                      className="w-full h-[520px] rounded-xl border border-slate-800 bg-slate-900"
                    />
                  ) : (
                    <div className="h-[520px] rounded-xl border border-dashed border-slate-800 bg-slate-900/50 p-4 overflow-y-auto text-[11px] font-mono text-slate-300 whitespace-pre-wrap">
                      {qapText || reviewingProfile?.raw_analysis_md || 'Upload a State QAP PDF above to inspect pages side-by-side while correcting extracted caps and scoring rules on the right.'}
                    </div>
                  )}
                </div>

                {/* RIGHT PANEL: Editable Extracted Fields (Correct Any Misinformation) */}
                <form onSubmit={handleSaveVerifiedQap} className="lg:col-span-6 p-5 space-y-3">
                  <div className="text-[11px] text-slate-400">
                    Compare the source PDF on the left against the extracted values below. Edit any misread cap, rule, or deadline before saving to PostgreSQL.
                  </div>

                  {reviewingProfile ? (
                    <>
                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label className="block text-slate-400 mb-1">State</label>
                          <input value={editStateName} onChange={(e) => setEditStateName(e.target.value)} className="w-full bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1.5 text-slate-200" />
                        </div>
                        <div>
                          <label className="block text-slate-400 mb-1">QAP Year</label>
                          <input type="number" value={editYear} onChange={(e) => setEditYear(Number(e.target.value) || 2026)} className="w-full bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1.5 text-slate-200 font-mono" />
                        </div>
                        <div>
                          <label className="block text-slate-400 mb-1">9% Per-Applicant Cap ($)</label>
                          <input type="number" step={50000} value={editAppCap} onChange={(e) => setEditAppCap(Number(e.target.value) || 0)} className="w-full bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1.5 text-emerald-300 font-mono" />
                        </div>
                        <div>
                          <label className="block text-slate-400 mb-1">Per-Unit Cost Cap ($)</label>
                          <input type="number" step={5000} value={editUnitCap} onChange={(e) => setEditUnitCap(Number(e.target.value) || 0)} className="w-full bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1.5 text-slate-200 font-mono" />
                        </div>
                        <div>
                          <label className="block text-slate-400 mb-1">Developer Fee Cap (%)</label>
                          <input type="number" step={0.5} value={editDevFee} onChange={(e) => setEditDevFee(Number(e.target.value) || 0)} className="w-full bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1.5 text-slate-200 font-mono" />
                        </div>
                        <div>
                          <label className="block text-slate-400 mb-1">State Bond Cap (% Basis)</label>
                          <input type="number" step={1} value={editBondCap} onChange={(e) => setEditBondCap(Number(e.target.value) || 0)} className="w-full bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1.5 text-sky-300 font-mono" />
                        </div>
                      </div>

                      <div>
                        <label className="block text-slate-400 mb-1">130% Basis Boost Rules</label>
                        <textarea rows={2} value={editBoostRules} onChange={(e) => setEditBoostRules(e.target.value)} className="w-full bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1.5 text-slate-200" />
                      </div>
                      <div>
                        <label className="block text-slate-400 mb-1">Application Deadlines &amp; Windows</label>
                        <textarea rows={2} value={editDeadlines} onChange={(e) => setEditDeadlines(e.target.value)} className="w-full bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1.5 text-slate-200" />
                      </div>
                      <div>
                        <label className="block text-slate-400 mb-1">Scoring Highlights (One per line)</label>
                        <textarea rows={4} value={editHighlightsText} onChange={(e) => setEditHighlightsText(e.target.value)} className="w-full bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1.5 text-slate-200 font-mono text-[11px]" />
                      </div>

                      <div className="flex justify-end pt-1">
                        <button
                          type="submit"
                          disabled={savingReview}
                          className="px-4 py-2 rounded-lg bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                        >
                          <CheckCircle2 className="w-4 h-4" />
                          {savingReview ? 'Saving Corrections…' : 'Confirm & Save Verified QAP'}
                        </button>
                      </div>
                    </>
                  ) : (
                    <div className="p-6 rounded-xl bg-slate-950 border border-slate-800 text-slate-400 text-center">
                      PDF loaded on the left! Click <strong className="text-emerald-300">Extract &amp; Open Side-by-Side Reviewer</strong> above (or click <strong className="text-white">Review / Edit</strong> on any saved QAP below) to populate editable fields here.
                    </div>
                  )}
                </form>
              </div>
            </div>
          )}

          {qapProfiles.length === 0 ? (
            <div className="bg-slate-900 border border-slate-800 rounded-xl p-8 text-center text-slate-400">
              No state QAP profiles saved yet. Paste or upload any state&apos;s QAP (Wisconsin, Nevada, Georgia, etc.) above to extract credit caps, cost caps, bond limits, and scoring criteria into PostgreSQL.
            </div>
          ) : (
            <div className="grid md:grid-cols-2 gap-4">
              {qapProfiles.map((p) => {
                const highlights = Array.isArray(p.scoring_highlights) ? p.scoring_highlights : [];
                return (
                  <div key={p.id} className="bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 font-mono text-[10px]">
                          {p.state_name} · {p.qap_year} QAP
                        </span>
                        <div className="font-bold text-white text-sm mt-1">{p.source_filename}</div>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => openProfileForReview(p)}
                          className="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-emerald-300 font-semibold text-[10px] cursor-pointer"
                        >
                          Review / Edit
                        </button>
                        <span className="text-[10px] font-mono text-slate-500">{String(p.created_at).slice(0, 10)}</span>
                      </div>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 font-mono text-[11px]">
                      <div className="bg-slate-950 border border-slate-800 rounded-lg p-2">
                        <div className="text-[9px] text-slate-500 font-sans">9% Cap</div>
                        <div className="text-emerald-300 font-bold">{fmtUsd(p.per_applicant_cap)}</div>
                      </div>
                      <div className="bg-slate-950 border border-slate-800 rounded-lg p-2">
                        <div className="text-[9px] text-slate-500 font-sans">Cost/Unit Cap</div>
                        <div className="text-white font-bold">{fmtUsd(p.per_unit_cost_cap)}</div>
                      </div>
                      <div className="bg-slate-950 border border-slate-800 rounded-lg p-2">
                        <div className="text-[9px] text-slate-500 font-sans">Dev Fee Cap</div>
                        <div className="text-white font-bold">{p.dev_fee_cap_pct}%</div>
                      </div>
                      <div className="bg-slate-950 border border-slate-800 rounded-lg p-2">
                        <div className="text-[9px] text-slate-500 font-sans">Bond Cap</div>
                        <div className="text-sky-300 font-bold">{p.bond_cap_pct}%</div>
                      </div>
                    </div>
                    <div className="text-slate-300 space-y-1">
                      <div><strong className="text-white">Basis Boost:</strong> {p.basis_boost_rules}</div>
                      <div><strong className="text-white">Deadlines:</strong> {p.deadlines_summary}</div>
                    </div>
                    {highlights.length > 0 && (
                      <ul className="list-disc pl-4 text-slate-400 space-y-0.5">
                        {highlights.map((h: string, i: number) => (
                          <li key={i}>{h}</li>
                        ))}
                      </ul>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: MULTI-FUNDING CONFLICT DETECTOR & ENTITLEMENT LOG */}
      {subTab === 'conflicts' && (
        <div className="space-y-5">
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-4">
            <div>
              <div className="font-bold text-white text-sm">Multi-Funding Stack Regulatory Conflict Detector</div>
              <p className="text-slate-400 mt-0.5">
                Toggle the funding sources you plan to layer on this deal — DealCycle automatically flags Davis-Bacon triggers, IRC §50(c) HTC basis cuts, 25%/30% bond caps, and Subsidy Layering Reviews.
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              {FUNDING_OPTIONS.map((opt) => {
                const active = selectedSources.includes(opt.id);
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => toggleSource(opt.id)}
                    className={`px-3 py-1.5 rounded-lg font-semibold cursor-pointer border transition-colors ${
                      active
                        ? 'bg-emerald-400 text-slate-950 border-emerald-400'
                        : 'bg-slate-950 text-slate-300 border-slate-800 hover:border-slate-600'
                    }`}
                  >
                    {active ? '✓ ' : '+ '}{opt.label}
                  </button>
                );
              })}
            </div>

            <div className="grid sm:grid-cols-3 gap-3 max-w-xl">
              <div>
                <label className="block text-slate-400 mb-1">Project Units</label>
                <input type="number" value={conflictUnits} onChange={(e) => setConflictUnits(Number(e.target.value) || 0)} className="w-full bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1.5 text-slate-200 font-mono" />
              </div>
              <div>
                <label className="block text-slate-400 mb-1">Tax-Exempt Bond % Basis</label>
                <input type="number" value={conflictBondPct} onChange={(e) => setConflictBondPct(Number(e.target.value) || 0)} className="w-full bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1.5 text-slate-200 font-mono" />
              </div>
              <div>
                <label className="block text-slate-400 mb-1">Developer Fee %</label>
                <input type="number" value={conflictDevFeePct} onChange={(e) => setConflictDevFeePct(Number(e.target.value) || 0)} className="w-full bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1.5 text-slate-200 font-mono" />
              </div>
            </div>

            <div className="space-y-2.5 pt-2">
              {(conflictResult?.conflicts || []).length === 0 ? (
                <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4" /> Zero regulatory conflicts detected for the selected funding stack.
                </div>
              ) : (
                (conflictResult?.conflicts || []).map((c: any, idx: number) => (
                  <div
                    key={idx}
                    className={`rounded-xl border p-4 space-y-1 ${
                      c.severity === 'HIGH'
                        ? 'bg-rose-500/10 border-rose-500/35'
                        : c.severity === 'MEDIUM'
                        ? 'bg-amber-500/10 border-amber-500/35'
                        : 'bg-sky-500/10 border-sky-500/35'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-white flex items-center gap-1.5">
                        <AlertTriangle className="w-4 h-4 text-amber-300" /> {c.rule}
                      </span>
                      <span className="px-2 py-0.5 rounded bg-slate-950 font-mono text-[10px] uppercase text-slate-200">
                        {c.severity}
                      </span>
                    </div>
                    <p className="text-slate-200">{c.impact}</p>
                    <p className="text-slate-400 text-[11px]"><strong className="text-emerald-300">Mitigation:</strong> {c.mitigation}</p>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Entitlement & Zoning History Log */}
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-3">
            <div className="font-bold text-white text-sm">Entitlement &amp; Zoning History Log</div>
            <div className="grid sm:grid-cols-4 gap-2">
              <input value={newEntWhen} onChange={(e) => setNewEntWhen(e.target.value)} placeholder="Date (e.g., Jan 2027)" className="bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1.5 text-slate-200" />
              <input value={newEntWhat} onChange={(e) => setNewEntWhat(e.target.value)} placeholder="Hearing outcome / waivers" className="sm:col-span-2 bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1.5 text-slate-200" />
              <div className="flex gap-1.5">
                <input value={newEntUnits} onChange={(e) => setNewEntUnits(e.target.value)} placeholder="Entitled units" className="flex-1 bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1.5 text-slate-200" />
                <button
                  type="button"
                  onClick={() => {
                    if (!newEntWhen.trim() || !newEntWhat.trim()) return;
                    setEntitlements((prev) => [
                      ...prev,
                      { id: `e_${Date.now()}`, when: newEntWhen.trim(), what: newEntWhat.trim(), units: newEntUnits.trim() || 'TBD', source: 'Team Log' },
                    ]);
                    setNewEntWhen('');
                    setNewEntWhat('');
                    setNewEntUnits('');
                    onStatus('Added entitlement milestone.');
                  }}
                  className="px-3 py-1.5 rounded-lg bg-emerald-400 text-slate-950 font-bold flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" /> Add
                </button>
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <thead>
                  <tr className="border-b border-slate-800 text-[10px] uppercase text-slate-400">
                    <th className="py-2 pr-3">When</th>
                    <th className="py-2 pr-3">What Happened</th>
                    <th className="py-2 pr-3">Entitled Units</th>
                    <th className="py-2">Source</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  {entitlements.map((ev) => (
                    <tr key={ev.id}>
                      <td className="py-2.5 pr-3 font-mono text-emerald-300 whitespace-nowrap">{ev.when}</td>
                      <td className="py-2.5 pr-3 text-slate-300">{ev.what}</td>
                      <td className="py-2.5 pr-3 font-mono text-white whitespace-nowrap">{ev.units}</td>
                      <td className="py-2.5 text-slate-400">{ev.source}</td>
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
