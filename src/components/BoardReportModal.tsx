import React, { useState } from 'react';
import { Deal } from '../types';
import { generateBoardReportPdf, BoardReportOptions } from '../utils/generateBoardReportPdf';
import {
  calculateTotalUses,
  formatCurrency,
  formatCompactCurrency,
} from '../utils/underwritingCalculators';
import {
  FileText,
  Download,
  Printer,
  X,
  CheckCircle2,
  AlertTriangle,
  ShieldCheck,
  ShieldAlert,
  BarChart3,
  MapPin,
  Building2,
  Calendar,
  Layers,
  Sparkles,
  ChevronRight,
  Sliders,
  Scale,
  Activity,
  FileCheck,
} from 'lucide-react';

interface BoardReportModalProps {
  isOpen: boolean;
  onClose: () => void;
  deals: Deal[];
}

export const BoardReportModal: React.FC<BoardReportModalProps> = ({
  isOpen,
  onClose,
  deals,
}) => {
  const [activeTab, setActiveTab] = useState<'preview' | 'config'>('preview');
  const [isGenerating, setIsGenerating] = useState(false);
  const [downloadSuccess, setDownloadSuccess] = useState(false);

  // Configuration options state
  const [reportTitle, setReportTitle] = useState('Executive Portfolio Intelligence & Capital Risk Audit');
  const [meetingDate, setMeetingDate] = useState(() =>
    new Date().toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })
  );
  const [preparedFor, setPreparedFor] = useState('Board of Directors & Investment Committee');
  const [preparedBy, setPreparedBy] = useState('KGDG Capital Markets & Risk Governance Team');
  const [governanceThreshold, setGovernanceThreshold] = useState(35);
  const [includeGovernanceWarnings, setIncludeGovernanceWarnings] = useState(true);
  const [includeTreemap, setIncludeTreemap] = useState(true);
  const [includeHeatmap, setIncludeHeatmap] = useState(true);
  const [includeIcMemo, setIncludeIcMemo] = useState(true);
  const [customNotes, setCustomNotes] = useState(
    'Underwriting figures reflected are subject to definitive state bond allocation and construction lender credit committee approval.'
  );

  if (!isOpen) return null;

  const activeDeals = deals.filter(
    (d) => !['declined', 'no_go', 'completed'].includes(d.stage)
  );

  // Portfolio Totals
  const totalUnits = activeDeals.reduce((acc, d) => acc + d.feasibility.underwrittenYield, 0);
  const totalTdc = activeDeals.reduce((acc, d) => acc + calculateTotalUses(d.sourcesAndUses), 0);
  const totalDevFees = activeDeals.reduce(
    (acc, d) => acc + d.kgdgEconomics.totalDeveloperFee * (d.kgdgEconomics.kgdgSharePercent / 100),
    0
  );
  const totalPredevExposure = activeDeals.reduce((acc, d) => acc + d.kgdgEconomics.predevelopmentExposure, 0);
  const totalAtRiskSunk = activeDeals.reduce((acc, d) => acc + d.kgdgEconomics.atRiskExposure, 0);
  const totalGuarantees = activeDeals.reduce((acc, d) => acc + d.kgdgEconomics.completionGuaranteeExposure, 0);

  // Governance Diagnostics
  const governanceDiagnostics = activeDeals.map((deal) => {
    const approvals = deal.governanceApprovals || [];
    const latestApproval = approvals.length > 0 ? approvals[approvals.length - 1] : null;
    const authorizedCap = latestApproval?.authorizedCapitalLimit || 0;
    const predev = deal.kgdgEconomics.predevelopmentExposure;
    const capUtilPct = authorizedCap > 0 ? Math.round((predev / authorizedCap) * 100) : predev > 0 ? 999 : 0;
    const completionGuarantee = deal.kgdgEconomics.completionGuaranteeExposure;
    const authorizedGuarantee = latestApproval?.authorizedGuaranteeLimit || 5000000;
    const guarUtilPct = Math.round((completionGuarantee / authorizedGuarantee) * 100);

    const isBreach = capUtilPct > 100 || guarUtilPct > 100;
    const isApproaching = !isBreach && (capUtilPct >= 80 || guarUtilPct >= 80);

    return {
      deal,
      authorizedCap,
      predev,
      capUtilPct,
      completionGuarantee,
      authorizedGuarantee,
      guarUtilPct,
      isBreach,
      isApproaching,
      status: isBreach ? 'CRITICAL BREACH' : isApproaching ? 'APPROACHING LIMIT' : 'COMPLIANT',
    };
  });

  const breachCount = governanceDiagnostics.filter((d) => d.isBreach).length;
  const warningCount = governanceDiagnostics.filter((d) => d.isApproaching).length;
  const compliantCount = governanceDiagnostics.filter((d) => !d.isBreach && !d.isApproaching).length;

  // Regional Aggregates
  const stateAggregates: Record<string, { units: number; tdc: number; predev: number; deals: Deal[] }> = {};
  activeDeals.forEach((deal) => {
    const st = deal.state;
    if (!stateAggregates[st]) {
      stateAggregates[st] = { units: 0, tdc: 0, predev: 0, deals: [] };
    }
    stateAggregates[st].units += deal.feasibility.underwrittenYield;
    stateAggregates[st].tdc += calculateTotalUses(deal.sourcesAndUses);
    stateAggregates[st].predev += deal.kgdgEconomics.predevelopmentExposure;
    stateAggregates[st].deals.push(deal);
  });

  const stateDataList = Object.entries(stateAggregates).map(([state, data]) => {
    const pct = totalTdc > 0 ? (data.tdc / totalTdc) * 100 : 0;
    const exceeds = pct > governanceThreshold;
    return {
      state,
      pct,
      exceeds,
      ...data,
    };
  }).sort((a, b) => b.tdc - a.tdc);

  // Handle Download PDF
  const handleDownloadPdf = () => {
    setIsGenerating(true);
    try {
      const options: BoardReportOptions = {
        reportTitle,
        meetingDate,
        preparedFor,
        preparedBy,
        governanceThreshold,
        includeGovernanceWarnings,
        includeTreemap,
        includeHeatmap,
        includeIcMemo,
        customNotes,
      };

      const doc = generateBoardReportPdf(deals, options);
      const filenameDate = new Date().toISOString().split('T')[0];
      doc.save(`KGDG_Board_Executive_Report_${filenameDate}.pdf`);

      setDownloadSuccess(true);
      setTimeout(() => setDownloadSuccess(false), 4000);
    } catch (err) {
      console.error('Error generating PDF:', err);
    } finally {
      setIsGenerating(false);
    }
  };

  // Handle Browser Print
  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-slate-950/80 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="relative w-full max-w-5xl bg-slate-900 border border-slate-800 rounded-2xl shadow-2xl flex flex-col max-h-[92vh] overflow-hidden">
        
        {/* Modal Header */}
        <div className="p-4 sm:p-5 border-b border-slate-800 flex items-center justify-between bg-slate-950/70">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
              <FileText className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-base sm:text-lg font-bold text-white tracking-tight">
                  Board of Directors Executive PDF Report
                </h3>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 uppercase tracking-wider">
                  Board Deck Ready
                </span>
              </div>
              <p className="text-xs text-slate-400 mt-0.5">
                Generates formal, 3-page vector PDF briefing incorporating Governance Warnings, Regional Treemap, and Market Correlation Heatmap.
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Navigation & Controls Bar */}
        <div className="px-4 sm:px-5 py-2.5 bg-slate-950 border-b border-slate-850 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-1.5 p-1 bg-slate-900 rounded-lg border border-slate-800">
            <button
              onClick={() => setActiveTab('preview')}
              className={`px-3 py-1.5 font-medium rounded-md transition-colors flex items-center gap-1.5 ${
                activeTab === 'preview'
                  ? 'bg-slate-800 text-emerald-400 shadow-sm'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <BarChart3 className="w-3.5 h-3.5" />
              <span>Interactive Executive Preview</span>
            </button>
            <button
              onClick={() => setActiveTab('config')}
              className={`px-3 py-1.5 font-medium rounded-md transition-colors flex items-center gap-1.5 ${
                activeTab === 'config'
                  ? 'bg-slate-800 text-emerald-400 shadow-sm'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Sliders className="w-3.5 h-3.5" />
              <span>Report Options & Parameters</span>
            </button>
          </div>

          {/* Quick Actions */}
          <div className="flex items-center gap-2">
            <button
              onClick={handlePrint}
              className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg border border-slate-700 font-medium transition-colors flex items-center gap-1.5"
            >
              <Printer className="w-3.5 h-3.5 text-slate-400" />
              <span>Print View</span>
            </button>

            <button
              onClick={handleDownloadPdf}
              disabled={isGenerating}
              className={`px-4 py-1.5 rounded-lg font-semibold transition-all flex items-center gap-2 shadow-sm ${
                downloadSuccess
                  ? 'bg-emerald-600 text-white'
                  : 'bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold'
              }`}
            >
              {downloadSuccess ? (
                <>
                  <CheckCircle2 className="w-4 h-4 text-white" />
                  <span>PDF Downloaded!</span>
                </>
              ) : isGenerating ? (
                <>
                  <div className="w-3.5 h-3.5 border-2 border-slate-950 border-t-transparent rounded-full animate-spin" />
                  <span>Compiling PDF...</span>
                </>
              ) : (
                <>
                  <Download className="w-4 h-4 text-slate-950" />
                  <span>Download Official PDF</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Modal Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-6">
          {activeTab === 'config' ? (
            /* CONFIGURATION TAB */
            <div className="max-w-3xl mx-auto space-y-5">
              <div className="bg-slate-950 p-5 rounded-xl border border-slate-800 space-y-4">
                <h4 className="text-xs font-semibold text-white uppercase tracking-wider flex items-center gap-2">
                  <FileText className="w-4 h-4 text-emerald-400" />
                  <span>Report Document Metadata</span>
                </h4>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                  <div>
                    <label className="block text-slate-400 mb-1 font-medium">Report Title</label>
                    <input
                      type="text"
                      value={reportTitle}
                      onChange={(e) => setReportTitle(e.target.value)}
                      className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-white focus:outline-none focus:border-emerald-500"
                    />
                  </div>

                  <div>
                    <label className="block text-slate-400 mb-1 font-medium">Board Meeting / Review Date</label>
                    <input
                      type="text"
                      value={meetingDate}
                      onChange={(e) => setMeetingDate(e.target.value)}
                      className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-white focus:outline-none focus:border-emerald-500"
                    />
                  </div>

                  <div>
                    <label className="block text-slate-400 mb-1 font-medium">Target Audience / Recipient</label>
                    <input
                      type="text"
                      value={preparedFor}
                      onChange={(e) => setPreparedFor(e.target.value)}
                      className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-white focus:outline-none focus:border-emerald-500"
                    />
                  </div>

                  <div>
                    <label className="block text-slate-400 mb-1 font-medium">Lead Underwriter / Author</label>
                    <input
                      type="text"
                      value={preparedBy}
                      onChange={(e) => setPreparedBy(e.target.value)}
                      className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-white focus:outline-none focus:border-emerald-500"
                    />
                  </div>
                </div>
              </div>

              {/* Threshold & Scope */}
              <div className="bg-slate-950 p-5 rounded-xl border border-slate-800 space-y-4">
                <h4 className="text-xs font-semibold text-white uppercase tracking-wider flex items-center gap-2">
                  <Scale className="w-4 h-4 text-emerald-400" />
                  <span>Governance Threshold & Sections</span>
                </h4>

                <div className="space-y-4 text-xs">
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="text-slate-300 font-medium">
                        Regional Single-State Exposure Ceiling
                      </label>
                      <span className="font-mono text-emerald-400 font-bold">
                        {governanceThreshold}% of Portfolio
                      </span>
                    </div>
                    <input
                      type="range"
                      min={20}
                      max={50}
                      step={1}
                      value={governanceThreshold}
                      onChange={(e) => setGovernanceThreshold(Number(e.target.value))}
                      className="w-full h-1.5 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-emerald-500"
                    />
                    <div className="flex justify-between text-[10px] text-slate-500 mt-1">
                      <span>20% (Strict)</span>
                      <span>35% (Institutional Standard)</span>
                      <span>50% (High Tolerance)</span>
                    </div>
                  </div>

                  <div className="pt-2 border-t border-slate-850 grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <label className="flex items-center gap-2.5 p-2.5 rounded-lg bg-slate-900 border border-slate-800 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={includeGovernanceWarnings}
                        onChange={(e) => setIncludeGovernanceWarnings(e.target.checked)}
                        className="rounded accent-emerald-500"
                      />
                      <div>
                        <span className="text-slate-200 font-medium block">Governance Warnings</span>
                        <span className="text-[11px] text-slate-400 block">Surfaces capital limit & guarantee breaches</span>
                      </div>
                    </label>

                    <label className="flex items-center gap-2.5 p-2.5 rounded-lg bg-slate-900 border border-slate-800 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={includeTreemap}
                        onChange={(e) => setIncludeTreemap(e.target.checked)}
                        className="rounded accent-emerald-500"
                      />
                      <div>
                        <span className="text-slate-200 font-medium block">Regional Risk Treemap</span>
                        <span className="text-[11px] text-slate-400 block">Visual state capital allocation & overages</span>
                      </div>
                    </label>

                    <label className="flex items-center gap-2.5 p-2.5 rounded-lg bg-slate-900 border border-slate-800 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={includeHeatmap}
                        onChange={(e) => setIncludeHeatmap(e.target.checked)}
                        className="rounded accent-emerald-500"
                      />
                      <div>
                        <span className="text-slate-200 font-medium block">Market Correlation Heatmap</span>
                        <span className="text-[11px] text-slate-400 block">Interest rate shifts vs cycle sensitivity</span>
                      </div>
                    </label>

                    <label className="flex items-center gap-2.5 p-2.5 rounded-lg bg-slate-900 border border-slate-800 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={includeIcMemo}
                        onChange={(e) => setIncludeIcMemo(e.target.checked)}
                        className="rounded accent-emerald-500"
                      />
                      <div>
                        <span className="text-slate-200 font-medium block">Board Sign-Off Block</span>
                        <span className="text-[11px] text-slate-400 block">Formal signature lines for IC & CFO</span>
                      </div>
                    </label>
                  </div>

                  <div>
                    <label className="block text-slate-400 mb-1 font-medium">Custom Board Executive Note</label>
                    <textarea
                      rows={2}
                      value={customNotes}
                      onChange={(e) => setCustomNotes(e.target.value)}
                      className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-white focus:outline-none focus:border-emerald-500 text-xs"
                    />
                  </div>
                </div>
              </div>
            </div>
          ) : (
            /* PREVIEW TAB */
            <div className="space-y-6">
              
              {/* Document Banner Mockup */}
              <div className="bg-slate-950 p-6 rounded-xl border border-slate-800 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-4 border-b border-slate-800 gap-2">
                  <div>
                    <span className="text-[10px] font-bold tracking-widest text-emerald-400 uppercase">
                      CONFIDENTIAL BOARD DOSSIER
                    </span>
                    <h2 className="text-lg font-bold text-white tracking-tight mt-0.5">
                      {reportTitle}
                    </h2>
                    <p className="text-xs text-slate-400 mt-0.5">
                      {preparedFor} · {meetingDate}
                    </p>
                  </div>
                  <div className="text-left sm:text-right">
                    <span className="px-2.5 py-1 rounded-md text-[11px] font-medium bg-slate-800 text-slate-300 border border-slate-700 inline-block">
                      {preparedBy}
                    </span>
                  </div>
                </div>

                {/* 4 KPI Banner Cards */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="bg-slate-900 p-3 rounded-lg border border-slate-800">
                    <div className="text-[10px] font-medium text-slate-400 uppercase">Pipeline Capacity</div>
                    <div className="text-lg font-bold text-white font-mono mt-0.5">{totalUnits.toLocaleString()} Units</div>
                    <div className="text-[10px] text-slate-400">{activeDeals.length} active projects</div>
                  </div>

                  <div className="bg-slate-900 p-3 rounded-lg border border-slate-800">
                    <div className="text-[10px] font-medium text-slate-400 uppercase">Total Dev Cost</div>
                    <div className="text-lg font-bold text-slate-200 font-mono mt-0.5">{formatCompactCurrency(totalTdc)}</div>
                    <div className="text-[10px] text-slate-400">${(totalTdc / (totalUnits || 1) / 1000).toFixed(0)}k/unit avg</div>
                  </div>

                  <div className="bg-slate-900 p-3 rounded-lg border border-slate-800">
                    <div className="text-[10px] font-medium text-slate-400 uppercase">Net Developer Fees</div>
                    <div className="text-lg font-bold text-emerald-400 font-mono mt-0.5">{formatCompactCurrency(totalDevFees)}</div>
                    <div className="text-[10px] text-slate-400">Retained KGDG share</div>
                  </div>

                  <div className="bg-slate-900 p-3 rounded-lg border border-slate-800">
                    <div className="text-[10px] font-medium text-slate-400 uppercase">Sunk Predev At Risk</div>
                    <div className="text-lg font-bold text-rose-400 font-mono mt-0.5">{formatCompactCurrency(totalAtRiskSunk)}</div>
                    <div className="text-[10px] text-slate-400">Outlay: {formatCompactCurrency(totalPredevExposure)}</div>
                  </div>
                </div>
              </div>

              {/* 1. Governance Warnings Section */}
              <div className="bg-slate-950 p-5 rounded-xl border border-slate-800 space-y-4">
                <div className="flex items-center justify-between pb-3 border-b border-slate-850">
                  <div className="flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 text-amber-400" />
                    <h4 className="text-xs font-semibold text-white uppercase tracking-wider">
                      Section 1: Governance Threshold Warnings & Guarantee Audits
                    </h4>
                  </div>
                  <div className="flex items-center gap-3 text-xs">
                    <span className="text-rose-400 font-medium font-mono">{breachCount} Critical Breaches</span>
                    <span className="text-slate-600">·</span>
                    <span className="text-amber-400 font-medium font-mono">{warningCount} Approaching Limit</span>
                    <span className="text-slate-600">·</span>
                    <span className="text-emerald-400 font-medium font-mono">{compliantCount} Compliant</span>
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-800 text-[11px] text-slate-400">
                        <th className="py-2 px-3 font-medium">Deal Name</th>
                        <th className="py-2 px-3 font-medium">Stage</th>
                        <th className="py-2 px-3 font-medium">Authorized Limit</th>
                        <th className="py-2 px-3 font-medium">Current Predev</th>
                        <th className="py-2 px-3 font-medium text-center">Utilization %</th>
                        <th className="py-2 px-3 font-medium">Guarantees</th>
                        <th className="py-2 px-3 font-medium text-right">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-850">
                      {governanceDiagnostics.slice(0, 6).map((diag) => (
                        <tr key={diag.deal.id} className="hover:bg-slate-900/40">
                          <td className="py-2.5 px-3">
                            <div className="font-semibold text-white">{diag.deal.name}</div>
                            <div className="text-[10px] text-slate-400">{diag.deal.city}, {diag.deal.state}</div>
                          </td>
                          <td className="py-2.5 px-3 text-slate-300 capitalize">
                            {diag.deal.stage.replace(/_/g, ' ')}
                          </td>
                          <td className="py-2.5 px-3 font-mono text-slate-300">
                            {formatCompactCurrency(diag.authorizedCap)}
                          </td>
                          <td className="py-2.5 px-3 font-mono font-bold text-slate-100">
                            {formatCompactCurrency(diag.predev)}
                          </td>
                          <td className="py-2.5 px-3 font-mono text-center font-bold">
                            <span className={diag.isBreach ? 'text-rose-400' : diag.isApproaching ? 'text-amber-400' : 'text-emerald-400'}>
                              {diag.capUtilPct}%
                            </span>
                          </td>
                          <td className="py-2.5 px-3 font-mono text-slate-400">
                            {formatCompactCurrency(diag.completionGuarantee)}
                          </td>
                          <td className="py-2.5 px-3 text-right">
                            <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                              diag.isBreach
                                ? 'bg-rose-500/20 text-rose-300 border border-rose-500/30'
                                : diag.isApproaching
                                ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                                : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                            }`}>
                              {diag.status}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* 2. Regional Treemap Section */}
              <div className="bg-slate-950 p-5 rounded-xl border border-slate-800 space-y-4">
                <div className="flex items-center justify-between pb-3 border-b border-slate-850">
                  <div className="flex items-center gap-2">
                    <MapPin className="w-4 h-4 text-emerald-400" />
                    <h4 className="text-xs font-semibold text-white uppercase tracking-wider">
                      Section 2: Regional Risk Concentration Treemap & Exposure Ceiling
                    </h4>
                  </div>
                  <span className="text-xs font-mono text-amber-400">
                    Governance Threshold: {governanceThreshold}% per State
                  </span>
                </div>

                {/* Visual Treemap Preview */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {stateDataList.map((st) => (
                    <div
                      key={st.state}
                      className={`p-4 rounded-xl border relative ${
                        st.exceeds
                          ? 'bg-rose-950/20 border-rose-600/40'
                          : 'bg-emerald-950/20 border-emerald-600/40'
                      }`}
                    >
                      <div className="flex items-center justify-between mb-2">
                        <span className="text-lg font-bold text-white">{st.state}</span>
                        <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                          st.exceeds
                            ? 'bg-rose-500 text-slate-950'
                            : 'bg-emerald-500 text-slate-950'
                        }`}>
                          {st.exceeds ? `EXCEEDS ${governanceThreshold}%` : 'COMPLIANT'}
                        </span>
                      </div>

                      <div className="text-2xl font-bold font-mono tabular-nums text-white">
                        {st.pct.toFixed(1)}%
                      </div>
                      <div className="text-xs text-slate-300 mt-1">
                        {formatCompactCurrency(st.tdc)} Total Dev Cost
                      </div>
                      <div className="text-[11px] text-slate-400 mt-0.5">
                        {st.units} Homes · {st.deals.length} Projects
                      </div>

                      {st.exceeds && (
                        <div className="mt-3 pt-2 border-t border-rose-800/40 text-[11px] text-rose-300 font-medium">
                          Excess Exposure: +{formatCompactCurrency(st.tdc - (totalTdc * (governanceThreshold / 100)))}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              {/* 3. Market Correlation Heat Map Section */}
              <div className="bg-slate-950 p-5 rounded-xl border border-slate-800 space-y-4">
                <div className="flex items-center justify-between pb-3 border-b border-slate-850">
                  <div className="flex items-center gap-2">
                    <Activity className="w-4 h-4 text-emerald-400" />
                    <h4 className="text-xs font-semibold text-white uppercase tracking-wider">
                      Section 3: Market Correlation Matrix Heatmap
                    </h4>
                  </div>
                  <span className="text-xs text-slate-400">
                    Multivariate Interest Rate vs Housing Cycle Sensitivity
                  </span>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-center text-xs border-collapse">
                    <thead>
                      <tr className="border-b border-slate-800 text-[11px] text-slate-400">
                        <th className="py-2 px-3 text-left">Cycle Regime</th>
                        <th className="py-2 px-3">-100 bps</th>
                        <th className="py-2 px-3">-50 bps</th>
                        <th className="py-2 px-3 bg-slate-900/60 font-bold text-white">Baseline (0)</th>
                        <th className="py-2 px-3">+50 bps</th>
                        <th className="py-2 px-3">+100 bps</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-850">
                      {[
                        { name: 'Early Expansion (Bull)', rates: [92, 88, 84, 78, 71] },
                        { name: 'Mid-Cycle Equilibrium (Base)', rates: [86, 82, 77, 70, 62], isBaseRow: true },
                        { name: 'Late-Cycle Tightening', rates: [75, 70, 64, 56, 47] },
                        { name: 'Down-Cycle Contraction', rates: [58, 52, 45, 36, 26] },
                      ].map((row, rIdx) => (
                        <tr key={rIdx}>
                          <td className="py-2.5 px-3 text-left font-semibold text-slate-200">
                            {row.name}
                          </td>
                          {row.rates.map((rate, cIdx) => {
                            const isBase = row.isBaseRow && cIdx === 2;
                            return (
                              <td key={cIdx} className="py-2 px-2">
                                <div className={`py-1.5 px-2 rounded-lg font-mono font-bold text-xs ${
                                  rate >= 75
                                    ? 'bg-emerald-950/60 text-emerald-400 border border-emerald-800/60'
                                    : rate >= 55
                                    ? 'bg-amber-950/60 text-amber-400 border border-amber-800/60'
                                    : 'bg-rose-950/60 text-rose-400 border border-rose-800/60'
                                } ${isBase ? 'ring-2 ring-emerald-400' : ''}`}>
                                  {rate}%
                                  {isBase && <span className="block text-[8px] font-sans text-emerald-300">Base</span>}
                                </div>
                              </td>
                            );
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Board Sign-Off Section */}
              <div className="bg-slate-950 p-5 rounded-xl border border-slate-800 space-y-4">
                <div className="flex items-center gap-2 pb-2 border-b border-slate-850">
                  <FileCheck className="w-4 h-4 text-emerald-400" />
                  <h4 className="text-xs font-semibold text-white uppercase tracking-wider">
                    Section 4: Investment Committee & Board Sign-Off Signatures
                  </h4>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2 text-xs">
                  <div className="p-3 rounded-lg bg-slate-900 border border-slate-800">
                    <div className="text-slate-400 text-[11px]">Investment Committee Chair</div>
                    <div className="font-semibold text-white mt-1">Capital Risk & Sizing Approval</div>
                    <div className="mt-4 pt-2 border-t border-slate-800 text-[10px] text-slate-500">
                      Signature / Approval Stamp
                    </div>
                  </div>

                  <div className="p-3 rounded-lg bg-slate-900 border border-slate-800">
                    <div className="text-slate-400 text-[11px]">Chief Financial Officer</div>
                    <div className="font-semibold text-white mt-1">Liquidity & Guarantees Validation</div>
                    <div className="mt-4 pt-2 border-t border-slate-800 text-[10px] text-slate-500">
                      Signature / Approval Stamp
                    </div>
                  </div>

                  <div className="p-3 rounded-lg bg-slate-900 border border-slate-800">
                    <div className="text-slate-400 text-[11px]">Managing Principal</div>
                    <div className="font-semibold text-white mt-1">Final Board Execution Clearance</div>
                    <div className="mt-4 pt-2 border-t border-slate-800 text-[10px] text-slate-500">
                      Signature / Approval Stamp
                    </div>
                  </div>
                </div>
              </div>

            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="p-4 sm:p-5 border-t border-slate-800 bg-slate-950/80 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2 text-slate-400">
            <Sparkles className="w-4 h-4 text-emerald-400" />
            <span>Official Letter-Format Vector PDF · Includes Governance Warnings, Treemap, & Heatmap</span>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={onClose}
              className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 font-medium rounded-lg transition-colors"
            >
              Close
            </button>

            <button
              onClick={handleDownloadPdf}
              disabled={isGenerating}
              className="px-5 py-2 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold rounded-lg transition-all shadow-md flex items-center gap-2 cursor-pointer"
            >
              <Download className="w-4 h-4 text-slate-950" />
              <span>Download Board PDF Report</span>
            </button>
          </div>
        </div>

      </div>
    </div>
  );
};
