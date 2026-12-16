import React, { useMemo, useState } from 'react';
import { CheckCircle2, AlertTriangle, Landmark, Layers, Calendar } from 'lucide-react';

export interface CashFlowTabProps {
  units: number;
  baseTdc: number;
  baseEligibleBasis: number;
  baseDevFee: number;
  baseDeferredFee: number;
  basePermLoan: number;
  baseEquity: number;
  loanRate: number;
  loanAmort: number;
  creditRate: number;
  creditPrice: number;
  onCashFlowSummary?: (rows: any[]) => void;
}

function fmtUsd(n: number) {
  if (!Number.isFinite(n)) return '$0';
  const sign = n < 0 ? '-' : '';
  return `${sign}$${Math.round(Math.abs(n)).toLocaleString()}`;
}

export const FeasibilityCashFlowHtcTab: React.FC<CashFlowTabProps> = ({
  units,
  baseTdc,
  baseEligibleBasis,
  baseDevFee,
  baseDeferredFee,
  basePermLoan,
  baseEquity,
  loanRate,
  loanAmort,
  creditRate,
  creditPrice,
}) => {
  const [horizonYears, setHorizonYears] = useState<15 | 30>(15);
  const [rentEsc, setRentEsc] = useState(2.0);
  const [opexEsc, setOpexEsc] = useState(3.0);
  const [pupmOpex, setPupmOpex] = useState(375); // $375 PUPM = $4,500/u/yr
  const [reservePerUnit, setReservePerUnit] = useState(350);
  const [subordinatePmFee, setSubordinatePmFee] = useState(false);

  // Income Averaging & PBV
  const [ami30Units, setAmi30Units] = useState(Math.round(units * 0.1));
  const [ami50Units, setAmi50Units] = useState(Math.round(units * 0.2));
  const [ami60Units, setAmi60Units] = useState(Math.round(units * 0.5));
  const [ami80Units, setAmi80Units] = useState(Math.max(0, units - Math.round(units * 0.1) - Math.round(units * 0.2) - Math.round(units * 0.5)));
  const [pbvUnits, setPbvUnits] = useState(0);
  const [pbvRentBoost, setPbvRentBoost] = useState(350); // $/mo incremental subsidy over 60% AMI

  // Historic Tax Credits (HTC) + Equity Installments + LTV / Equity Adjusters
  const [enableHtc, setEnableHtc] = useState(false);
  const [qreSharePct, setQreSharePct] = useState(75); // % of eligible basis qualifying as QRE
  const [stateHtcPct, setStateHtcPct] = useState(20);
  const [htcPricing, setHtcPricing] = useState(0.88);
  const [bridgeRate, setBridgeRate] = useState(7.25);
  const [maxLtvPct, setMaxLtvPct] = useState(80);
  const [exitCapRate, setExitCapRate] = useState(5.75);
  const [deliveryDelayMonths, setDeliveryDelayMonths] = useState(0);

  const amiSummary = useMemo(() => {
    const total = Math.max(1, ami30Units + ami50Units + ami60Units + ami80Units);
    const weightedAmi =
      (ami30Units * 30 + ami50Units * 50 + ami60Units * 60 + ami80Units * 80) / total;
    // Avg monthly rent per unit based on weighted AMI (base 60% = $1,165 blended 1BR/2BR)
    const blendedMonthlyRent = Math.round(1165 * (weightedAmi / 60));
    return {
      total,
      weightedAmi: +weightedAmi.toFixed(1),
      passesIncomeAvg: weightedAmi <= 60.0,
      blendedMonthlyRent,
    };
  }, [ami30Units, ami50Units, ami60Units, ami80Units]);

  // Federal + State HTC calculation with IRC §50(c) LIHTC basis reduction
  const htcMetrics = useMemo(() => {
    if (!enableHtc) {
      return {
        qre: 0,
        fedHtc: 0,
        stateHtc: 0,
        htcEquity: 0,
        lihtcBasisReduction: 0,
        adjustedLihtcEquity: baseEquity,
        netEquityGain: 0,
      };
    }
    const qre = baseEligibleBasis * (qreSharePct / 100);
    const fedHtc = qre * 0.2;
    const stateHtc = qre * (stateHtcPct / 100);
    const htcEquity = (fedHtc + stateHtc) * htcPricing;
    // IRC §50(c): 100% of Federal HTC reduces LIHTC eligible basis
    const lihtcBasisReduction = fedHtc;
    const reducedLihtcBasis = Math.max(0, baseEligibleBasis - lihtcBasisReduction);
    const adjustedLihtcEquity = reducedLihtcBasis * creditRate * 10 * creditPrice;
    const netEquityGain = htcEquity + adjustedLihtcEquity - baseEquity;
    return { qre, fedHtc, stateHtc, htcEquity, lihtcBasisReduction, adjustedLihtcEquity, netEquityGain };
  }, [enableHtc, baseEligibleBasis, qreSharePct, stateHtcPct, htcPricing, creditRate, creditPrice, baseEquity]);

  // Multi-year cash flow & 15-Year Deferred Developer Fee payoff test
  const cashFlow = useMemo(() => {
    const r = loanRate / 12;
    const n = Math.max(12, loanAmort * 12);
    const monthlyDebt =
      r > 0
        ? (basePermLoan * r) / (1 - Math.pow(1 + r, -n))
        : basePermLoan / n;
    const annualDebtService = monthlyDebt * 12;

    const yr1Gpr = units * amiSummary.blendedMonthlyRent * 12;
    const yr1Pbv = pbvUnits * pbvRentBoost * 12;
    const yr1OpexBase = units * pupmOpex * 12;
    const pmSubSavings = subordinatePmFee ? (yr1Gpr + yr1Pbv) * 0.02 : 0; // 2% EGI subordinated PM fee

    let remainingDeferred = Math.max(0, baseDeferredFee);
    let payoffYear: number | null = remainingDeferred <= 0 ? 0 : null;
    const rows: Array<{
      year: number;
      egi: number;
      opex: number;
      reserves: number;
      noi: number;
      debtService: number;
      dscr: number;
      cashFlow: number;
      defFeePaid: number;
      defFeeRemaining: number;
    }> = [];

    for (let yr = 1; yr <= horizonYears; yr++) {
      const rMult = Math.pow(1 + rentEsc / 100, yr - 1);
      const oMult = Math.pow(1 + opexEsc / 100, yr - 1);
      const egi = (yr1Gpr + yr1Pbv) * 0.95 * rMult;
      const opex = Math.max(0, yr1OpexBase * oMult - pmSubSavings * rMult);
      const reserves = units * reservePerUnit * oMult;
      const noi = egi - opex - reserves;
      const dscr = annualDebtService > 0 ? noi / annualDebtService : 0;
      const cf = noi - annualDebtService;
      const availForFee = Math.max(0, cf * 0.75); // 75% cash flow waterfall to deferred fee
      const defFeePaid = Math.min(remainingDeferred, availForFee);
      remainingDeferred = Math.max(0, remainingDeferred - defFeePaid);
      if (payoffYear === null && remainingDeferred <= 1) {
        payoffYear = yr;
      }
      rows.push({
        year: yr,
        egi,
        opex,
        reserves,
        noi,
        debtService: annualDebtService,
        dscr,
        cashFlow: cf,
        defFeePaid,
        defFeeRemaining: remainingDeferred,
      });
    }

    const yr15 = rows[Math.min(14, rows.length - 1)];
    const passesDeferredTest = !yr15 || yr15.defFeeRemaining <= 1;
    const minDscr = rows.reduce((m, row) => Math.min(m, row.dscr), 99);

    return { rows, payoffYear, passesDeferredTest, yr15Remaining: yr15?.defFeeRemaining || 0, minDscr };
  }, [
    units,
    amiSummary.blendedMonthlyRent,
    pbvUnits,
    pbvRentBoost,
    pupmOpex,
    subordinatePmFee,
    reservePerUnit,
    rentEsc,
    opexEsc,
    basePermLoan,
    loanRate,
    loanAmort,
    baseDeferredFee,
    horizonYears,
  ]);

  // 4-Milestone Equity Pay-In Schedule, Bridge Interest, Max LTV & Equity Delivery Adjuster
  const totalEquity = enableHtc ? htcMetrics.adjustedLihtcEquity + htcMetrics.htcEquity : baseEquity;
  const yr1Noi = cashFlow.rows[0]?.noi || 0;
  const stabilizedValue = exitCapRate > 0 ? yr1Noi / (exitCapRate / 100) : 0;
  const maxLoanByLtv = stabilizedValue * (maxLtvPct / 100);
  const ltvConstrained = basePermLoan > maxLoanByLtv && maxLoanByLtv > 0;
  const annualCreditsEst = baseEligibleBasis * creditRate;
  // Standard syndicator downward delivery adjuster (~$0.015 per $1 of 10-yr credits per month delayed)
  const equityAdjusterPenalty = Math.round(annualCreditsEst * 10 * 0.015 * deliveryDelayMonths);
  const netEquityAfterAdjuster = Math.max(0, totalEquity - equityAdjusterPenalty);

  const installments = [
    { milestone: '1. Financial Closing', pct: 15, month: 0, amount: totalEquity * 0.15 },
    { milestone: '2. 50% Construction Completion', pct: 25, month: 10, amount: totalEquity * 0.25 },
    { milestone: '3. Placed-in-Service (PIS / C of O)', pct: 50, month: 20, amount: totalEquity * 0.5 },
    { milestone: '4. Stabilization & Form 8609', pct: 10, month: 26, amount: totalEquity * 0.1 },
  ];
  const avgBridgeBalance = totalEquity * 0.55;
  const estBridgeInterest = avgBridgeBalance * (bridgeRate / 100) * (18 / 12);

  return (
    <div className="space-y-5">
      {/* Top KPI Row: Deferred Fee Payoff Test, Min DSCR, Income Averaging, HTC Net Lift */}
      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className={`rounded-xl border p-3.5 ${cashFlow.passesDeferredTest ? 'bg-emerald-500/10 border-emerald-500/30' : 'bg-rose-500/10 border-rose-500/30'}`}>
          <div className="text-[10px] uppercase tracking-wider text-slate-400">15-Yr Deferred Fee Test</div>
          <div className={`text-sm font-bold mt-1 flex items-center gap-1.5 ${cashFlow.passesDeferredTest ? 'text-emerald-300' : 'text-rose-300'}`}>
            {cashFlow.passesDeferredTest ? <CheckCircle2 className="w-4 h-4" /> : <AlertTriangle className="w-4 h-4" />}
            {cashFlow.passesDeferredTest
              ? `PASS · Paid Yr ${cashFlow.payoffYear || 1}`
              : `FAIL · ${fmtUsd(cashFlow.yr15Remaining)} Unpaid`}
          </div>
          <div className="text-[10px] text-slate-400 mt-0.5 font-mono">
            Deferred Fee: {fmtUsd(baseDeferredFee)} of {fmtUsd(baseDevFee)}
          </div>
        </div>

        <div className="bg-slate-950 border border-slate-800 rounded-xl p-3.5">
          <div className="text-[10px] uppercase tracking-wider text-slate-400">Min {horizonYears}-Yr DSCR</div>
          <div className={`text-lg font-bold font-mono mt-0.5 ${cashFlow.minDscr >= 1.15 ? 'text-emerald-300' : 'text-amber-300'}`}>
            {cashFlow.minDscr.toFixed(2)}x
          </div>
          <div className="text-[10px] text-slate-500">Target ≥ 1.15x across full compliance period</div>
        </div>

        <div className={`rounded-xl border p-3.5 ${amiSummary.passesIncomeAvg ? 'bg-slate-950 border-slate-800' : 'bg-rose-500/10 border-rose-500/30'}`}>
          <div className="text-[10px] uppercase tracking-wider text-slate-400">Income Averaging (IRC §42)</div>
          <div className={`text-lg font-bold font-mono mt-0.5 ${amiSummary.passesIncomeAvg ? 'text-emerald-300' : 'text-rose-300'}`}>
            {amiSummary.weightedAmi}% AMI {amiSummary.passesIncomeAvg ? '✓' : 'FAIL'}
          </div>
          <div className="text-[10px] text-slate-500">Must stay ≤ 60.0% weighted average</div>
        </div>

        <div className="bg-slate-950 border border-slate-800 rounded-xl p-3.5">
          <div className="text-[10px] uppercase tracking-wider text-slate-400">Est. Equity Bridge Interest</div>
          <div className="text-lg font-bold font-mono text-sky-300 mt-0.5">{fmtUsd(estBridgeInterest)}</div>
          <div className="text-[10px] text-slate-500">18-mo draw at {bridgeRate}% on {fmtUsd(totalEquity)} equity</div>
        </div>
      </div>

      {/* Controls Grid: Operating Escalators + Income Averaging / PBVs + HTC */}
      <div className="grid lg:grid-cols-3 gap-4">
        {/* 1. Operating Escalators & PUPM */}
        <div className="bg-slate-950 border border-slate-800 rounded-xl p-4 space-y-3">
          <div className="flex items-center justify-between">
            <span className="font-bold text-white flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5 text-emerald-400" /> Operating &amp; PUPM Inputs
            </span>
            <div className="flex gap-1">
              {([15, 30] as const).map((yr) => (
                <button
                  key={yr}
                  type="button"
                  onClick={() => setHorizonYears(yr)}
                  className={`px-2 py-0.5 rounded font-mono text-[10px] font-bold cursor-pointer ${
                    horizonYears === yr ? 'bg-emerald-400 text-slate-950' : 'bg-slate-900 text-slate-400'
                  }`}
                >
                  {yr} Yr
                </button>
              ))}
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-slate-400 mb-1">Rent Esc. (%/yr)</label>
              <input type="number" step={0.25} value={rentEsc} onChange={(e) => setRentEsc(Number(e.target.value) || 0)} className="w-full bg-slate-900 border border-slate-800 rounded-lg px-2.5 py-1.5 text-slate-200 font-mono" />
            </div>
            <div>
              <label className="block text-slate-400 mb-1">OpEx Esc. (%/yr)</label>
              <input type="number" step={0.25} value={opexEsc} onChange={(e) => setOpexEsc(Number(e.target.value) || 0)} className="w-full bg-slate-900 border border-slate-800 rounded-lg px-2.5 py-1.5 text-slate-200 font-mono" />
            </div>
            <div>
              <label className="block text-slate-400 mb-1">OpEx ($/PUPM)</label>
              <input type="number" step={10} value={pupmOpex} onChange={(e) => setPupmOpex(Number(e.target.value) || 0)} className="w-full bg-slate-900 border border-slate-800 rounded-lg px-2.5 py-1.5 text-slate-200 font-mono" />
            </div>
            <div>
              <label className="block text-slate-400 mb-1">Reserves ($/u/yr)</label>
              <input type="number" step={25} value={reservePerUnit} onChange={(e) => setReservePerUnit(Number(e.target.value) || 0)} className="w-full bg-slate-900 border border-slate-800 rounded-lg px-2.5 py-1.5 text-slate-200 font-mono" />
            </div>
          </div>
          <label className="flex items-center gap-2 text-slate-300 cursor-pointer pt-1">
            <input type="checkbox" checked={subordinatePmFee} onChange={(e) => setSubordinatePmFee(e.target.checked)} className="accent-emerald-400" />
            <span>Subordinate 2% Property Mgmt Fee (Boosts DSCR)</span>
          </label>
        </div>

        {/* 2. Income Averaging & PBVs */}
        <div className="bg-slate-950 border border-slate-800 rounded-xl p-4 space-y-3">
          <div className="font-bold text-white flex items-center gap-1.5">
            <Layers className="w-3.5 h-3.5 text-emerald-400" /> Income Averaging &amp; PBV Subsidies
          </div>
          <div className="grid grid-cols-4 gap-2">
            <div>
              <label className="block text-slate-400 mb-1">30% AMI</label>
              <input type="number" min={0} value={ami30Units} onChange={(e) => setAmi30Units(Number(e.target.value) || 0)} className="w-full bg-slate-900 border border-slate-800 rounded-lg px-2 py-1.5 text-slate-200 font-mono" />
            </div>
            <div>
              <label className="block text-slate-400 mb-1">50% AMI</label>
              <input type="number" min={0} value={ami50Units} onChange={(e) => setAmi50Units(Number(e.target.value) || 0)} className="w-full bg-slate-900 border border-slate-800 rounded-lg px-2 py-1.5 text-slate-200 font-mono" />
            </div>
            <div>
              <label className="block text-slate-400 mb-1">60% AMI</label>
              <input type="number" min={0} value={ami60Units} onChange={(e) => setAmi60Units(Number(e.target.value) || 0)} className="w-full bg-slate-900 border border-slate-800 rounded-lg px-2 py-1.5 text-slate-200 font-mono" />
            </div>
            <div>
              <label className="block text-slate-400 mb-1">80% AMI</label>
              <input type="number" min={0} value={ami80Units} onChange={(e) => setAmi80Units(Number(e.target.value) || 0)} className="w-full bg-slate-900 border border-slate-800 rounded-lg px-2 py-1.5 text-slate-200 font-mono" />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-slate-400 mb-1">PBV Units (Vouchers)</label>
              <input type="number" min={0} max={units} value={pbvUnits} onChange={(e) => setPbvUnits(Number(e.target.value) || 0)} className="w-full bg-slate-900 border border-slate-800 rounded-lg px-2.5 py-1.5 text-slate-200 font-mono" />
            </div>
            <div>
              <label className="block text-slate-400 mb-1">PBV Rent Lift ($/mo)</label>
              <input type="number" step={25} value={pbvRentBoost} onChange={(e) => setPbvRentBoost(Number(e.target.value) || 0)} className="w-full bg-slate-900 border border-slate-800 rounded-lg px-2.5 py-1.5 text-slate-200 font-mono" />
            </div>
          </div>
          <div className="text-[11px] text-slate-400">
            Blended Avg Rent: <strong className="text-white font-mono">${amiSummary.blendedMonthlyRent}/mo</strong> · PBV Annual Lift: <strong className="text-emerald-300 font-mono">{fmtUsd(pbvUnits * pbvRentBoost * 12)}/yr</strong>
          </div>
        </div>

        {/* 3. Federal + State Historic Tax Credits (HTC) */}
        <div className="bg-slate-950 border border-slate-800 rounded-xl p-4 space-y-3">
          <div className="flex items-center justify-between">
            <span className="font-bold text-white flex items-center gap-1.5">
              <Landmark className="w-3.5 h-3.5 text-amber-400" /> Historic Tax Credits (HTC)
            </span>
            <label className="flex items-center gap-1.5 text-amber-300 font-semibold cursor-pointer">
              <input type="checkbox" checked={enableHtc} onChange={(e) => setEnableHtc(e.target.checked)} className="accent-amber-400" />
              <span>Twin HTC</span>
            </label>
          </div>
          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="block text-slate-400 mb-1">QRE % Basis</label>
              <input type="number" disabled={!enableHtc} value={qreSharePct} onChange={(e) => setQreSharePct(Number(e.target.value) || 0)} className="w-full bg-slate-900 border border-slate-800 rounded-lg px-2 py-1.5 text-slate-200 font-mono disabled:opacity-40" />
            </div>
            <div>
              <label className="block text-slate-400 mb-1">State HTC %</label>
              <input type="number" disabled={!enableHtc} value={stateHtcPct} onChange={(e) => setStateHtcPct(Number(e.target.value) || 0)} className="w-full bg-slate-900 border border-slate-800 rounded-lg px-2 py-1.5 text-slate-200 font-mono disabled:opacity-40" />
            </div>
            <div>
              <label className="block text-slate-400 mb-1">Bridge Rate %</label>
              <input type="number" step={0.25} value={bridgeRate} onChange={(e) => setBridgeRate(Number(e.target.value) || 0)} className="w-full bg-slate-900 border border-slate-800 rounded-lg px-2 py-1.5 text-slate-200 font-mono" />
            </div>
          </div>
          {enableHtc ? (
            <div className="text-[11px] space-y-1 bg-slate-900 border border-amber-500/25 rounded-lg p-2.5 font-mono">
              <div className="flex justify-between"><span className="text-slate-400">Fed (20%) + State HTC Equity:</span><span className="text-amber-300 font-bold">{fmtUsd(htcMetrics.htcEquity)}</span></div>
              <div className="flex justify-between"><span className="text-slate-400">IRC §50(c) LIHTC Basis Cut:</span><span className="text-rose-300">-{fmtUsd(htcMetrics.lihtcBasisReduction)}</span></div>
              <div className="flex justify-between border-t border-slate-800 pt-1"><span className="text-white">Net Combined Equity Gain:</span><span className="text-emerald-300 font-bold">{fmtUsd(htcMetrics.netEquityGain)}</span></div>
            </div>
          ) : (
            <div className="text-[11px] text-slate-500">
              Enable <strong className="text-slate-300">Twin HTC</strong> on adaptive-reuse / historic deals to compute 20% Federal + State HTC equity with automatic IRC §50(c) LIHTC basis reduction.
            </div>
          )}
        </div>
      </div>

      {/* Multi-Year Operating Cash Flow Table */}
      <div className="bg-slate-950 border border-slate-800 rounded-xl overflow-x-auto max-h-[360px]">
        <table className="w-full text-left">
          <thead className="sticky top-0 bg-slate-950 border-b border-slate-800 text-[10px] uppercase text-slate-400">
            <tr>
              <th className="py-2.5 px-3">Yr</th>
              <th className="py-2.5 px-3 text-right">EGI</th>
              <th className="py-2.5 px-3 text-right">OpEx</th>
              <th className="py-2.5 px-3 text-right">Reserves</th>
              <th className="py-2.5 px-3 text-right text-emerald-300">NOI</th>
              <th className="py-2.5 px-3 text-right">Debt Svc</th>
              <th className="py-2.5 px-3 text-right">DSCR</th>
              <th className="py-2.5 px-3 text-right">Cash Flow</th>
              <th className="py-2.5 px-3 text-right text-sky-300">Def. Fee Paid</th>
              <th className="py-2.5 px-3 text-right">Def. Balance</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/60 font-mono text-[11px]">
            {cashFlow.rows.map((r) => (
              <tr key={r.year} className={r.year === 15 ? 'bg-emerald-500/10 font-bold' : 'hover:bg-slate-900/50'}>
                <td className="py-2 px-3 text-white">Yr {r.year}</td>
                <td className="py-2 px-3 text-right text-slate-300">{fmtUsd(r.egi)}</td>
                <td className="py-2 px-3 text-right text-slate-400">{fmtUsd(r.opex)}</td>
                <td className="py-2 px-3 text-right text-slate-400">{fmtUsd(r.reserves)}</td>
                <td className="py-2 px-3 text-right text-emerald-300">{fmtUsd(r.noi)}</td>
                <td className="py-2 px-3 text-right text-slate-300">{fmtUsd(r.debtService)}</td>
                <td className={`py-2 px-3 text-right ${r.dscr >= 1.15 ? 'text-emerald-400' : 'text-rose-400'}`}>{r.dscr.toFixed(2)}x</td>
                <td className="py-2 px-3 text-right text-slate-200">{fmtUsd(r.cashFlow)}</td>
                <td className="py-2 px-3 text-right text-sky-300">{fmtUsd(r.defFeePaid)}</td>
                <td className={`py-2 px-3 text-right ${r.defFeeRemaining <= 1 ? 'text-emerald-400' : 'text-amber-300'}`}>{fmtUsd(r.defFeeRemaining)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* 4-Milestone Equity Pay-In Schedule */}
      <div className="bg-slate-950 border border-slate-800 rounded-xl p-4">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div className="font-bold text-white">Syndicator Equity Installment Pay-In Schedule</div>
          <div className="text-[11px] font-mono text-slate-400">
            Total Equity: <strong className="text-emerald-300">{fmtUsd(totalEquity)}</strong> · TDC: <strong className="text-white">{fmtUsd(baseTdc)}</strong>
          </div>
        </div>
        <div className="grid sm:grid-cols-4 gap-3">
          {installments.map((ins) => (
            <div key={ins.milestone} className="bg-slate-900 border border-slate-800 rounded-lg p-3">
              <div className="text-[10px] text-slate-400">{ins.milestone}</div>
              <div className="text-base font-bold font-mono text-emerald-300 mt-1">{fmtUsd(ins.amount)}</div>
              <div className="text-[10px] font-mono text-slate-500 mt-0.5">{ins.pct}% · Month {ins.month}</div>
            </div>
          ))}
        </div>

        {/* Max LTV Cap & Syndicator Equity Delivery Adjuster Stress */}
        <div className="mt-4 pt-4 border-t border-slate-800 grid lg:grid-cols-2 gap-4">
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-3.5 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="font-bold text-white">Loan-to-Value (LTV) Sizing Check</span>
              <span className={`px-2 py-0.5 rounded font-mono text-[10px] font-bold ${ltvConstrained ? 'bg-amber-500/15 text-amber-300' : 'bg-emerald-500/15 text-emerald-300'}`}>
                {ltvConstrained ? 'LTV CONSTRAINED' : 'WITHIN LTV CAP ✓'}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-slate-400 mb-1">Max LTV (%)</label>
                <input type="number" value={maxLtvPct} onChange={(e) => setMaxLtvPct(Number(e.target.value) || 80)} className="w-full bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1 text-slate-200 font-mono" />
              </div>
              <div>
                <label className="block text-slate-400 mb-1">Appraisal Cap Rate (%)</label>
                <input type="number" step={0.25} value={exitCapRate} onChange={(e) => setExitCapRate(Number(e.target.value) || 5.75)} className="w-full bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1 text-slate-200 font-mono" />
              </div>
            </div>
            <div className="text-[11px] text-slate-400 font-mono flex justify-between">
              <span>Stabilized Value: <strong className="text-white">{fmtUsd(stabilizedValue)}</strong></span>
              <span>Max Loan @ {maxLtvPct}%: <strong className="text-sky-300">{fmtUsd(maxLoanByLtv)}</strong></span>
            </div>
          </div>

          <div className="bg-slate-900 border border-slate-800 rounded-xl p-3.5 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="font-bold text-white">Syndicator Equity Delivery Adjuster</span>
              <span className={`px-2 py-0.5 rounded font-mono text-[10px] font-bold ${equityAdjusterPenalty > 0 ? 'bg-rose-500/15 text-rose-300' : 'bg-emerald-500/15 text-emerald-300'}`}>
                {equityAdjusterPenalty > 0 ? `-${fmtUsd(equityAdjusterPenalty)}` : 'ON SCHEDULE ($0)'}
              </span>
            </div>
            <div>
              <label className="flex justify-between text-slate-400 mb-1">
                <span>PIS Credit Delivery Delay (Months)</span>
                <span className="font-mono text-white">{deliveryDelayMonths} mo</span>
              </label>
              <input type="range" min={0} max={12} value={deliveryDelayMonths} onChange={(e) => setDeliveryDelayMonths(Number(e.target.value))} className="w-full accent-emerald-400" />
            </div>
            <div className="text-[11px] text-slate-400 font-mono flex justify-between">
              <span>Downward Adjuster (~1.5¢/mo): <strong className="text-rose-300">-{fmtUsd(equityAdjusterPenalty)}</strong></span>
              <span>Net Equity: <strong className="text-emerald-300">{fmtUsd(netEquityAfterAdjuster)}</strong></span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
