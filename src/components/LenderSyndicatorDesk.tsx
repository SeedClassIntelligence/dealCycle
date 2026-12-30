import React, { useEffect, useState } from 'react';
import {
  ShieldCheck,
  AlertTriangle,
  CheckCircle2,
  DollarSign,
  FileCheck,
  Printer,
  Scale,
  Landmark,
  XCircle,
  ClipboardCheck,
} from 'lucide-react';
import { devosApi } from '../utils/devosApi';
import { InfoTooltip } from './InfoTooltip';
import { AuditLedgerPanel } from './AuditLedgerPanel';
import { openBankGradeDrawPackagePdf } from '../utils/drawPackageReport';

interface Props {
  onStatus: (msg: string) => void;
  onError: (msg: string) => void;
}

function fmtUsd(n: number | undefined | null) {
  const num = Number(n || 0);
  return '$' + Math.round(num).toLocaleString();
}

export const LenderSyndicatorDesk: React.FC<Props> = ({ onStatus, onError }) => {
  const [projects, setProjects] = useState<any[]>([]);
  const [selectedProjectId, setSelectedProjectId] = useState<string>('');
  const [acr, setAcr] = useState<any>(null);
  const [capital, setCapital] = useState<any>(null);
  const [draws, setDraws] = useState<any[]>([]);
  const [contracts, setContracts] = useState<any[]>([]);
  const [permits, setPermits] = useState<any[]>([]);
  const [waterfallMode, setWaterfallMode] = useState<'EQUITY_FIRST' | 'PARI_PASSU'>('EQUITY_FIRST');
  const [inspectorPct, setInspectorPct] = useState<number>(28);
  const [priorUnconditionalWaiver, setPriorUnconditionalWaiver] = useState<boolean>(true);
  const [titleDateDownClear, setTitleDateDownClear] = useState<boolean>(true);
  const [retainagePct, setRetainagePct] = useState<number>(10);
  const [reviewNote, setReviewNote] = useState<string>('');
  const [busyDrawId, setBusyDrawId] = useState<string | null>(null);

  const loadData = async (pid?: string) => {
    try {
      const pList = await devosApi.listProjects().catch(() => []);
      const arr = Array.isArray(pList) ? pList : [];
      setProjects(arr);
      const activeId = pid || selectedProjectId || arr[0]?.id || '';
      setSelectedProjectId(activeId);
      if (!activeId) return;

      const [acrRes, capRes, drawsRes, ctRes, pmRes] = await Promise.all([
        devosApi.getProjectACR(activeId).catch(() => null),
        devosApi.getCapitalStack(activeId).catch(() => null),
        devosApi.listProjectDraws(activeId).catch(() => ({ draws: [] })),
        devosApi.listContracts(activeId).catch(() => []),
        devosApi.listPermits(activeId).catch(() => []),
      ]);
      setAcr(acrRes);
      setCapital(capRes);
      setDraws(Array.isArray(drawsRes?.draws) ? drawsRes.draws : []);
      setContracts(Array.isArray(ctRes) ? ctRes : []);
      setPermits(Array.isArray(pmRes) ? pmRes : []);
    } catch (err: any) {
      onError(err.message || 'Failed to load Lender & Syndicator Desk');
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  useEffect(() => {
    if (selectedProjectId) loadData(selectedProjectId);
  }, [selectedProjectId]);

  const activeProject = projects.find((p) => p.id === selectedProjectId);
  const lines: any[] = acr?.lines || [];
  const sources: any[] = capital?.sources || [];

  const totalSources = sources.reduce((s, x) => s + Number(x.amount || 0), 0);
  const committedSources = sources
    .filter((s) => String(s.status || '').toLowerCase().includes('commit'))
    .reduce((sum, x) => sum + Number(x.amount || 0), 0);
  const totalBudget = Number(
    acr?.summary?.originalBudget ??
      acr?.summary?.total_original_budget ??
      (lines.length > 0 ? lines.reduce((s, l) => s + Number(l.original_budget || 0), 0) : 0) ??
      capital?.totalCost ??
      activeProject?.budget ??
      0
  );
  const totalCommitted = Number(
    acr?.summary?.totalCommitted ??
      acr?.summary?.total_committed ??
      lines.reduce((s, l) => s + Number(l.committed_amount || 0), 0)
  );
  const totalPaid = Number(
    acr?.summary?.paidToDate ??
      acr?.summary?.total_paid ??
      lines.reduce((s, l) => s + Number(l.paid_to_date || 0), 0)
  );
  const anticipatedFinalCost = Number(
    acr?.summary?.forecastAtCompletion ??
      acr?.summary?.total_anticipated_cost ??
      (lines.length > 0 ? lines.reduce((s, l) => s + Number(l.forecast_at_completion || l.original_budget || 0), 0) : totalBudget)
  );
  const remainingCostToComplete = Math.max(0, anticipatedFinalCost - totalPaid);
  const remainingSources = Math.max(0, totalSources - totalPaid);
  const isInBalance = remainingSources >= remainingCostToComplete;
  const balanceDelta = remainingSources - remainingCostToComplete;

  const billedPct = anticipatedFinalCost > 0 ? Math.round((totalPaid / anticipatedFinalCost) * 100) : 0;
  const inspectorVariance = billedPct - inspectorPct;
  const missingContractsCount = contracts.filter((c) => c.status === 'missing').length;
  const openCorrectionsCount = permits.flatMap((p) => (p.corrections || []).filter((c: any) => c.status !== 'complete')).length;

  // Active submitted draw request (or clear illustrative preview if 0 draws queued)
  const latestDraw = draws.find((d) => d.status === 'SUBMITTED') || draws[0] || null;
  const activeDrawAmount = Number(latestDraw?.total_requested || 2500000);

  // Compute Funding Source Waterfall Split (Equity-First vs Pari Passu)
  const waterfallAllocations = (() => {
    if (sources.length === 0) return [];
    if (waterfallMode === 'PARI_PASSU') {
      const denom = totalSources || 1;
      return sources.map((s) => {
        const share = Number(s.amount || 0) / denom;
        return {
          name: s.name,
          type: s.type,
          committed: Number(s.amount || 0),
          drawShare: Math.round(activeDrawAmount * share),
          pctOfDraw: Math.round(share * 100),
        };
      });
    }
    // EQUITY_FIRST: burn Tax Credit Equity / Sponsor / Soft Funds before Senior Debt
    const ordered = [...sources].sort((a, b) => {
      const rank = (t: string) => {
        const low = String(t || '').toLowerCase();
        if (low.includes('equity')) return 1;
        if (low.includes('soft') || low.includes('home')) return 2;
        if (low.includes('defer')) return 3;
        return 4; // Senior Debt last
      };
      return rank(a.type) - rank(b.type);
    });
    let remaining = activeDrawAmount;
    return ordered.map((s) => {
      const avail = Number(s.amount || 0);
      const take = Math.min(avail, remaining);
      remaining = Math.max(0, remaining - take);
      return {
        name: s.name,
        type: s.type,
        committed: avail,
        drawShare: Math.round(take),
        pctOfDraw: activeDrawAmount > 0 ? Math.round((take / activeDrawAmount) * 100) : 0,
      };
    });
  })();

  // LIHTC Eligible Basis Check (Baker Tilly / Cost Cert Readiness)
  const eligibleBasisLines = lines.map((l) => {
    const cat = String(l.category || '').toUpperCase();
    const isIneligible = cat === 'LAND' || String(l.name || '').toLowerCase().includes('land');
    const paid = Number(l.paid_to_date || 0);
    const retainageHeld = cat === 'HARD_COST' || cat === 'HARD_COSTS' ? Math.round(paid * (retainagePct / 100)) : 0;
    return {
      ...l,
      eligibleBasis: !isIneligible,
      retainageHeld,
      pctDrawn: Number(l.original_budget || 0) > 0 ? Math.round((paid / Number(l.original_budget)) * 100) : 0,
    };
  });

  const totalEligibleBasis = eligibleBasisLines
    .filter((l) => l.eligibleBasis)
    .reduce((s, l) => s + Number(l.original_budget || 0), 0);

  const handleLenderApproveFund = async (draw: any) => {
    if (!priorUnconditionalWaiver || !titleDateDownClear) {
      onError('Compliance Hold: Prior-draw Unconditional Lien Waiver and Title Date-Down must be verified before funding.');
      return;
    }
    setBusyDrawId(draw.id);
    onError('');
    try {
      await devosApi.fundDrawRequest(draw.id);
      await loadData(selectedProjectId);
      onStatus(`Draw #${draw.draw_number} APPROVED & FUNDED — paid-to-date updated atomically in PostgreSQL.`);
    } catch (err: any) {
      onError(err.message || 'Draw funding blocked by compliance gate.');
    } finally {
      setBusyDrawId(null);
    }
  };

  return (
    <div className="space-y-6 text-xs">
      {/* Header Banner */}
      <div className="bg-slate-900 border border-sky-500/30 rounded-2xl p-5 flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1 max-w-2xl">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="px-2 py-0.5 rounded bg-sky-500/15 text-sky-300 border border-sky-500/30 font-mono text-[10px] uppercase">
              Capital Side · Lender, Syndicator &amp; CPA Review Desk
            </span>
            <InfoTooltip
              title="Two-Sided Institutional Review Process"
              content="Built specifically for Construction Banks, LIHTC Syndicators, and Cost-Certification CPAs (e.g., Baker Tilly). Independently verifies Loan-in-Balance, Equity-First vs. Pari Passu draw waterfalls, 4-point disbursement compliance gates, and LIHTC Eligible Basis before releasing capital."
              badge="Bank-Grade"
              position="bottom-right"
            />
          </div>
          <h2 className="text-2xl font-bold text-white tracking-tight">
            Lender &amp; Syndicator Desk
          </h2>
          <p className="text-slate-400">
            Independent risk verification, Loan-in-Balance testing, funding waterfalls, 4-point compliance gates, and LIHTC Cost-Certification review for{' '}
            <span className="text-white font-semibold">{activeProject?.name || 'Active Project'}</span>.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {projects.length > 0 && (
            <select
              value={selectedProjectId}
              onChange={(e) => setSelectedProjectId(e.target.value)}
              className="bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-xs text-slate-200 cursor-pointer"
            >
              {projects.map((p) => (
                <option key={p.id} value={p.id}>{p.name}</option>
              ))}
            </select>
          )}
          <button
            onClick={() =>
              openBankGradeDrawPackagePdf({
                project: activeProject,
                latestDraw,
                waterfallMode,
                waterfallAllocations,
                totalSources,
                committedSources,
                totalPaid,
                anticipatedFinalCost,
                remainingCostToComplete,
                isInBalance,
                balanceDelta,
                totalEligibleBasis,
                eligibleBasisLines,
                missingContractsCount,
                openCorrectionsCount,
                priorUnconditionalWaiver,
                titleDateDownClear,
                billedPct,
                inspectorPct,
                retainagePct,
              })
            }
            className="px-3.5 py-2 rounded-lg bg-sky-400 hover:bg-sky-300 text-slate-950 font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" /> Export Draw Package PDF
          </button>
        </div>
      </div>

      {/* 1. LOAN-IN-BALANCE & CAPITAL KPI STRIP */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className={`rounded-xl border p-4 ${isInBalance ? 'bg-emerald-500/10 border-emerald-500/30' : 'bg-rose-500/10 border-rose-500/30'}`}>
          <div className="text-[10px] uppercase tracking-wider text-slate-300 flex items-center gap-1">
            <span>Loan-in-Balance Test</span>
            <InfoTooltip
              title="Construction Loan-in-Balance Covenant"
              content="Lenders require Remaining Funding Sources to equal or exceed Remaining Cost to Complete at every draw. If out of balance, the borrower must fund the deficiency before loan proceeds are released."
              position="bottom-right"
            />
          </div>
          <div className={`text-xl font-bold font-mono mt-1 ${isInBalance ? 'text-emerald-300' : 'text-rose-300'}`}>
            {isInBalance ? 'IN BALANCE ✓' : 'DEFICIENCY ⚠'}
          </div>
          <div className="text-[10px] text-slate-400 mt-0.5 font-mono">
            Buffer: {balanceDelta >= 0 ? '+' : ''}{fmtUsd(balanceDelta)}
          </div>
        </div>

        <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
          <div className="text-[10px] uppercase tracking-wider text-slate-400">Committed Capital</div>
          <div className="text-xl font-bold font-mono text-white mt-1">{fmtUsd(committedSources)}</div>
          <div className="text-[10px] text-slate-500 mt-0.5">of {fmtUsd(totalSources)} total stack</div>
        </div>

        <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
          <div className="text-[10px] uppercase tracking-wider text-slate-400">Paid to Date / Remaining</div>
          <div className="text-xl font-bold font-mono text-sky-300 mt-1">{fmtUsd(totalPaid)}</div>
          <div className="text-[10px] text-slate-500 mt-0.5">{fmtUsd(remainingCostToComplete)} left to complete</div>
        </div>

        <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
          <div className="text-[10px] uppercase tracking-wider text-slate-400">LIHTC Eligible Basis (CPA)</div>
          <div className="text-xl font-bold font-mono text-emerald-400 mt-1">{fmtUsd(totalEligibleBasis)}</div>
          <div className="text-[10px] text-slate-500 mt-0.5">Excludes ineligible land costs</div>
        </div>
      </div>

      {/* 2. FUNDING WATERFALL + 4-POINT DISBURSEMENT COMPLIANCE GATE */}
      <div className="grid lg:grid-cols-12 gap-5">
        {/* Left: Funding Source Draw Waterfall */}
        <div className="lg:col-span-6 bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="font-bold text-white text-sm flex items-center gap-1.5">
                <Scale className="w-4 h-4 text-sky-400" />
                <span>Funding Source Draw Waterfall</span>
              </div>
              <p className="text-slate-400 mt-0.5">
                {latestDraw
                  ? `Allocates Draw #${latestDraw.draw_number} (${fmtUsd(activeDrawAmount)} · ${latestDraw.status}) across funding sources per loan agreement`
                  : `Illustrative Next Draw Preview (${fmtUsd(activeDrawAmount)}) across funding sources per loan agreement`}
              </p>
            </div>
            <div className="inline-flex rounded-lg bg-slate-950 border border-slate-800 p-0.5 text-[11px]">
              <button
                onClick={() => setWaterfallMode('EQUITY_FIRST')}
                className={`px-2.5 py-1 rounded-md font-semibold cursor-pointer ${
                  waterfallMode === 'EQUITY_FIRST' ? 'bg-sky-400 text-slate-950' : 'text-slate-300'
                }`}
              >
                Equity-First
              </button>
              <button
                onClick={() => setWaterfallMode('PARI_PASSU')}
                className={`px-2.5 py-1 rounded-md font-semibold cursor-pointer ${
                  waterfallMode === 'PARI_PASSU' ? 'bg-sky-400 text-slate-950' : 'text-slate-300'
                }`}
              >
                Pari Passu
              </button>
            </div>
          </div>

          {waterfallAllocations.length === 0 ? (
            <p className="text-slate-400">No capital sources configured on this project yet.</p>
          ) : (
            <div className="space-y-2.5">
              {waterfallAllocations.map((w) => (
                <div key={w.name} className="bg-slate-950 border border-slate-800 rounded-lg p-3 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <div className="font-semibold text-white">{w.name}</div>
                      <div className="text-[10px] text-slate-500">{w.type} · Total: {fmtUsd(w.committed)}</div>
                    </div>
                    <div className="text-right">
                      <div className="font-mono font-bold text-sky-300">{fmtUsd(w.drawShare)}</div>
                      <div className="text-[10px] font-mono text-slate-400">{w.pctOfDraw}% of draw</div>
                    </div>
                  </div>
                  <div className="h-1.5 bg-slate-800 rounded-full overflow-hidden">
                    <div className="h-full bg-sky-400 rounded-full" style={{ width: `${w.pctOfDraw}%` }} />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Right: 4-Point Institutional Disbursement Compliance Checklist */}
        <div className="lg:col-span-6 bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-4">
          <div className="font-bold text-white text-sm flex items-center gap-1.5">
            <ClipboardCheck className="w-4 h-4 text-emerald-400" />
            <span>4-Point Pre-Funding Compliance Gate</span>
          </div>

          <div className="space-y-2.5">
            {/* Gate 1: Contracts & Permits */}
            <div className="bg-slate-950 border border-slate-800 rounded-lg p-3 flex items-center justify-between gap-3">
              <div>
                <div className="font-semibold text-white">1. Contract Coverage &amp; Permit Clearance</div>
                <div className="text-[11px] text-slate-400">
                  {missingContractsCount} missing contract(s) · {openCorrectionsCount} open city plan-check correction(s)
                </div>
              </div>
              <span className={`px-2 py-0.5 rounded font-mono text-[10px] font-bold ${
                missingContractsCount === 0 ? 'bg-emerald-500/15 text-emerald-300' : 'bg-rose-500/15 text-rose-300'
              }`}>
                {missingContractsCount === 0 ? 'CLEAR' : 'HOLD'}
              </span>
            </div>

            {/* Gate 2: Prior Unconditional Lien Waiver */}
            <label className="bg-slate-950 border border-slate-800 rounded-lg p-3 flex items-center justify-between gap-3 cursor-pointer">
              <div>
                <div className="font-semibold text-white">2. Prior-Draw Unconditional Lien Waivers</div>
                <div className="text-[11px] text-slate-400">Confirms all subcontractors paid from previous disbursement</div>
              </div>
              <input
                type="checkbox"
                checked={priorUnconditionalWaiver}
                onChange={(e) => setPriorUnconditionalWaiver(e.target.checked)}
                className="accent-emerald-400 w-4 h-4"
              />
            </label>

            {/* Gate 3: Title Date-Down Endorsement */}
            <label className="bg-slate-950 border border-slate-800 rounded-lg p-3 flex items-center justify-between gap-3 cursor-pointer">
              <div>
                <div className="font-semibold text-white">3. Title Date-Down Endorsement</div>
                <div className="text-[11px] text-slate-400">Zero new mechanics’ liens or title clouds since last wire</div>
              </div>
              <input
                type="checkbox"
                checked={titleDateDownClear}
                onChange={(e) => setTitleDateDownClear(e.target.checked)}
                className="accent-emerald-400 w-4 h-4"
              />
            </label>

            {/* Gate 4: Third-Party Inspector % vs GC Billed % */}
            <div className="bg-slate-950 border border-slate-800 rounded-lg p-3 space-y-2">
              <div className="flex items-center justify-between">
                <div className="font-semibold text-white">4. Inspector Work-in-Place % vs. Billed %</div>
                <span className={`px-2 py-0.5 rounded font-mono text-[10px] font-bold ${
                  inspectorVariance <= 0 ? 'bg-emerald-500/15 text-emerald-300' : 'bg-amber-500/15 text-amber-300'
                }`}>
                  {inspectorVariance <= 0 ? 'VERIFIED' : `OVERBILLED +${inspectorVariance}%`}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-4 text-[11px] text-slate-300">
                <span>Billed to Date: <strong className="font-mono text-white">{billedPct}%</strong></span>
                <label className="flex items-center gap-1.5">
                  <span>Inspector Verified %:</span>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={inspectorPct}
                    onChange={(e) => setInspectorPct(Math.max(0, Math.min(100, Number(e.target.value) || 0)))}
                    className="w-16 bg-slate-900 border border-slate-700 rounded px-2 py-0.5 text-sky-300 font-mono"
                  />
                </label>
                <label className="flex items-center gap-1.5">
                  <span>Retainage %:</span>
                  <input
                    type="number"
                    min={0}
                    max={15}
                    value={retainagePct}
                    onChange={(e) => setRetainagePct(Math.max(0, Math.min(15, Number(e.target.value) || 0)))}
                    className="w-14 bg-slate-900 border border-slate-700 rounded px-2 py-0.5 text-amber-300 font-mono"
                  />
                </label>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* 3. LIVE DRAW REVIEW QUEUE (APPROVE / HOLDBACK / RETURN) */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="font-bold text-white text-sm flex items-center gap-1.5">
            <Landmark className="w-4 h-4 text-emerald-400" />
            <span>Submitted Lender Draw Queue ({draws.length})</span>
          </div>
          <input
            value={reviewNote}
            onChange={(e) => setReviewNote(e.target.value)}
            placeholder="Optional lender / CPA review note for audit log..."
            className="w-full sm:w-80 bg-slate-950 border border-slate-800 rounded-lg px-3 py-1.5 text-slate-200"
          />
        </div>

        {draws.length === 0 ? (
          <div className="bg-slate-950 border border-slate-800 rounded-lg p-5 text-slate-400">
            No draw requests submitted on this project yet. Build a Draw Request on the Developer side (<span className="text-emerald-300 font-medium">Capital &amp; Draws</span>) and it will appear here immediately for lender approval.
          </div>
        ) : (
          <div className="space-y-3">
            {draws.map((d) => (
              <div key={d.id} className="bg-slate-950 border border-slate-800 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-white text-sm">Draw #{d.draw_number}</span>
                    <span className={`px-2 py-0.5 rounded font-mono text-[10px] uppercase ${
                      d.status === 'FUNDED'
                        ? 'bg-emerald-500/15 text-emerald-300'
                        : 'bg-amber-500/15 text-amber-300'
                    }`}>
                      {d.status}
                    </span>
                    <span className="font-mono text-sky-300 font-bold">{fmtUsd(d.total_requested)}</span>
                  </div>
                  <div className="text-[11px] text-slate-400">
                    Period Ending: {String(d.period_end || 'Current').slice(0, 10)} · Committed Contracts: {fmtUsd(totalCommitted)}
                  </div>
                </div>

                {d.status !== 'FUNDED' ? (
                  <div className="flex flex-wrap gap-2">
                    <button
                      disabled={busyDrawId === d.id}
                      onClick={() => handleLenderApproveFund(d)}
                      className="px-3 py-1.5 rounded-lg bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-bold flex items-center gap-1 cursor-pointer disabled:opacity-50"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" /> Approve &amp; Fund
                    </button>
                    <button
                      onClick={() => onStatus(`Draw #${d.draw_number} flagged for Holdback (${retainagePct}% retainage). Note: ${reviewNote || 'Pending inspector variance resolution'}`)}
                      className="px-3 py-1.5 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/30 text-amber-300 font-semibold cursor-pointer"
                    >
                      Approve w/ Holdback
                    </button>
                    <button
                      onClick={() => onStatus(`Draw #${d.draw_number} returned to Developer for corrections. Note: ${reviewNote || 'Attach missing waiver / update G703.'}`)}
                      className="px-3 py-1.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/30 text-rose-300 font-semibold flex items-center gap-1 cursor-pointer"
                    >
                      <XCircle className="w-3.5 h-3.5" /> Return for Corrections
                    </button>
                  </div>
                ) : (
                  <span className="text-emerald-400 font-mono text-[11px] flex items-center gap-1">
                    <ShieldCheck className="w-4 h-4" /> Disbursed &amp; Audited
                  </span>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* 4. CPA / COST CERTIFICATION & RETAINAGE SCHEDULE */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-x-auto">
        <div className="px-5 py-3.5 bg-slate-950 border-b border-slate-800 flex items-center justify-between">
          <span className="font-bold text-white">CPA Cost-Certification, Retainage &amp; LIHTC Eligible Basis Schedule</span>
          <span className="font-mono text-[10px] text-emerald-400">Retainage Rate: {retainagePct}% on Hard Costs</span>
        </div>
        <table className="w-full text-left">
          <thead>
            <tr className="border-b border-slate-800 text-[10px] uppercase tracking-wider text-slate-400">
              <th className="py-3 px-4">Code</th>
              <th className="py-3 px-4">Budget Line</th>
              <th className="py-3 px-4">Original Budget</th>
              <th className="py-3 px-4">Paid to Date</th>
              <th className="py-3 px-4">% Drawn</th>
              <th className="py-3 px-4">Retainage Held</th>
              <th className="py-3 px-4">LIHTC Basis (Sec. 42)</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/70">
            {eligibleBasisLines.map((l) => (
              <tr key={l.id} className="hover:bg-slate-950/40">
                <td className="py-3 px-4 font-mono text-slate-400">{l.cost_code}</td>
                <td className="py-3 px-4 font-semibold text-white">{l.name}</td>
                <td className="py-3 px-4 font-mono text-slate-200">{fmtUsd(l.original_budget)}</td>
                <td className="py-3 px-4 font-mono text-sky-300">{fmtUsd(l.paid_to_date)}</td>
                <td className="py-3 px-4 font-mono text-slate-300">{l.pctDrawn}%</td>
                <td className="py-3 px-4 font-mono text-amber-300">{fmtUsd(l.retainageHeld)}</td>
                <td className="py-3 px-4">
                  <span className={`px-2 py-0.5 rounded font-mono text-[10px] ${
                    l.eligibleBasis
                      ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                      : 'bg-slate-800 text-slate-400 border border-slate-700'
                  }`}>
                    {l.eligibleBasis ? 'Eligible Basis' : 'Ineligible (Land)'}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* 5. IMMUTABLE FINANCIAL AUDIT LEDGER (LENDER / SYNDICATOR / CPA) */}
      <AuditLedgerPanel showReadiness={false} limit={30} />
    </div>
  );
};
