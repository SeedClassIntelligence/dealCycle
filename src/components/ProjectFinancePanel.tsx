import React, { useEffect, useState } from 'react';
import {
  DollarSign,
  Plus,
  CheckCircle2,
  AlertTriangle,
  FileCheck2,
  Send,
  ShieldCheck,
} from 'lucide-react';
import { devosApi } from '../utils/devosApi';

function fmtUsd(n: number | undefined | null) {
  if (n === undefined || n === null || Number.isNaN(Number(n))) return '—';
  const v = Number(n);
  const abs = '$' + Math.round(Math.abs(v)).toLocaleString();
  return v < 0 ? `-${abs}` : abs;
}

interface Props {
  onStatus: (msg: string) => void;
  onError: (msg: string) => void;
}

export const ProjectFinancePanel: React.FC<Props> = ({ onStatus, onError }) => {
  const [projects, setProjects] = useState<any[]>([]);
  const [selectedProjectId, setSelectedProjectId] = useState<string>('');
  const [acr, setAcr] = useState<any>(null);
  const [draws, setDraws] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);

  // Simple collapsible forms (progressive disclosure)
  const [showCOForm, setShowCOForm] = useState(false);
  const [coLineId, setCoLineId] = useState('');
  const [coVendor, setCoVendor] = useState('Vegas General Contractors LLC');
  const [coDesc, setCoDesc] = useState('Site excavation adjustment');
  const [coAmount, setCoAmount] = useState('250000');

  const [addingItemDrawId, setAddingItemDrawId] = useState<string | null>(null);
  const [itemLineId, setItemLineId] = useState('');
  const [itemVendor, setItemVendor] = useState('Vegas General Contractors LLC');
  const [itemInv, setItemInv] = useState('AIA-G702-001');
  const [itemAmount, setItemAmount] = useState('1250000');

  const loadProjects = async () => {
    try {
      const list = await devosApi.listProjects();
      const arr = Array.isArray(list) ? list : [];
      setProjects(arr);
      const nextId = selectedProjectId || (arr[0] && arr[0].id) || '';
      setSelectedProjectId(nextId);
      if (nextId) await loadProjectFinance(nextId);
    } catch (err: any) {
      onError(err.message || 'Failed to load projects');
    }
  };

  const loadProjectFinance = async (projectId: string) => {
    setLoading(true);
    try {
      const [acrRes, drawsRes] = await Promise.all([
        devosApi.getProjectACR(projectId),
        devosApi.listProjectDraws(projectId),
      ]);
      setAcr(acrRes);
      setDraws(drawsRes.draws || []);
      if (acrRes.lines?.length > 0) {
        if (!coLineId) setCoLineId(acrRes.lines[0].id);
        if (!itemLineId) setItemLineId(acrRes.lines[0].id);
      }
    } catch (err: any) {
      onError(err.message || 'Failed to load project financials');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadProjects();
  }, []);

  useEffect(() => {
    if (selectedProjectId) loadProjectFinance(selectedProjectId);
  }, [selectedProjectId]);

  const handleLoadStarterBudget = async () => {
    if (!selectedProjectId) return;
    onError('');
    try {
      const starter = [
        { costCode: '01-HARD', name: 'Hard Construction Costs', category: 'HARD_COSTS', originalBudget: 35000000, committedAmount: 34200000, uncommittedForecast: 800000 },
        { costCode: '02-SOFT', name: 'Architecture & Engineering', category: 'SOFT_COSTS', originalBudget: 2800000, committedAmount: 2500000, uncommittedForecast: 300000 },
        { costCode: '03-FIN', name: 'Financing & Legal', category: 'FINANCING', originalBudget: 3200000, committedAmount: 3000000, uncommittedForecast: 200000 },
        { costCode: '04-CONT', name: 'Construction Contingency (5%)', category: 'CONTINGENCY', originalBudget: 1750000, committedAmount: 0, uncommittedForecast: 1750000 },
      ];
      for (const row of starter) {
        await devosApi.upsertBudgetLine(selectedProjectId, row);
      }
      await loadProjectFinance(selectedProjectId);
      onStatus('Loaded starter project budget lines into PostgreSQL.');
    } catch (err: any) {
      onError(err.message || 'Failed to load budget');
    }
  };

  const handleLogCO = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProjectId || !coLineId) return;
    onError('');
    try {
      await devosApi.createChangeOrder(selectedProjectId, {
        budgetLineId: coLineId,
        vendorName: coVendor,
        description: coDesc,
        amount: Number(coAmount) || 0,
      });
      setShowCOForm(false);
      await loadProjectFinance(selectedProjectId);
      onStatus('Potential Change Order logged — Live ACR forecast updated.');
    } catch (err: any) {
      onError(err.message || 'Failed to log change order');
    }
  };

  const handleCOStatus = async (coId: string, status: 'APPROVED' | 'REJECTED') => {
    onError('');
    try {
      await devosApi.updateChangeOrderStatus(coId, status);
      await loadProjectFinance(selectedProjectId);
      onStatus(`Change Order marked ${status} and audited.`);
    } catch (err: any) {
      onError(err.message || 'Failed to update change order');
    }
  };

  const handleNewDraw = async () => {
    if (!selectedProjectId) return;
    onError('');
    try {
      const res = await devosApi.createDrawRequest(selectedProjectId, new Date().toISOString().slice(0, 10));
      await loadProjectFinance(selectedProjectId);
      setAddingItemDrawId(res.draw.id);
      onStatus(`Created Draft Draw #${res.draw.draw_number}.`);
    } catch (err: any) {
      onError(err.message || 'Failed to create draw');
    }
  };

  const handleAddDrawItem = async (e: React.FormEvent, drawId: string) => {
    e.preventDefault();
    if (!itemLineId) return;
    onError('');
    try {
      await devosApi.addDrawLineItem(drawId, {
        budgetLineId: itemLineId,
        vendorName: itemVendor,
        invoiceNumber: itemInv,
        amount: Number(itemAmount) || 0,
        lienWaiverRequired: true,
        lienWaiverStatus: 'MISSING',
      });
      setAddingItemDrawId(null);
      await loadProjectFinance(selectedProjectId);
      onStatus('Pay App added to draft draw (Lien Waiver required before submit).');
    } catch (err: any) {
      onError(err.message || 'Failed to add pay app');
    }
  };

  const handleToggleWaiver = async (itemId: string) => {
    onError('');
    try {
      await devosApi.updateLienWaiverStatus(itemId, 'CONDITIONAL_RECEIVED');
      await loadProjectFinance(selectedProjectId);
      onStatus('Conditional Lien Waiver verified and logged.');
    } catch (err: any) {
      onError(err.message || 'Failed to update lien waiver');
    }
  };

  const handleSubmitDraw = async (drawId: string) => {
    onError('');
    try {
      const res = await devosApi.submitDrawPackage(drawId);
      await loadProjectFinance(selectedProjectId);
      onStatus(`Draw #${res.draw.draw_number} passed compliance checks and packaged for lender.`);
    } catch (err: any) {
      onError(err.message || 'Draw blocked by compliance check');
    }
  };

  const handleFundDraw = async (drawId: string) => {
    onError('');
    try {
      const res = await devosApi.fundDrawRequest(drawId);
      await loadProjectFinance(selectedProjectId);
      onStatus(`Draw #${res.draw.draw_number} FUNDED — Paid-to-Date updated atomically.`);
    } catch (err: any) {
      onError(err.message || 'Failed to fund draw');
    }
  };

  const s = acr?.summary;
  const varianceNeg = s && Number(s.variance) < 0;

  return (
    <div className="space-y-5">
      {/* Simple Project Picker */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <DollarSign className="w-5 h-5 text-emerald-400" />
          <div>
            <div className="text-xs font-bold text-white">Active Project Financials &amp; Lender Draws</div>
            <div className="text-[11px] text-slate-400">Live Anticipated Cost Report (ACR) with automatic lien waiver &amp; budget guardrails</div>
          </div>
        </div>
        <select
          value={selectedProjectId}
          onChange={(e) => setSelectedProjectId(e.target.value)}
          className="bg-slate-950 border border-slate-700 rounded-lg px-3 py-1.5 text-xs text-slate-200"
        >
          {projects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      </div>

      {/* 4 Headline Plain-English KPIs */}
      {s && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
            <div className="text-[11px] text-slate-400">Original Budget</div>
            <div className="text-lg font-bold font-mono text-white mt-1">{fmtUsd(s.originalBudget)}</div>
            <div className="text-[10px] text-slate-500 mt-0.5">Paid to Date: {fmtUsd(s.paidToDate)} ({s.percentDrawn}%)</div>
          </div>
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
            <div className="text-[11px] text-slate-400">Committed (incl. Approved COs)</div>
            <div className="text-lg font-bold font-mono text-sky-300 mt-1">{fmtUsd(s.totalCommitted)}</div>
            <div className="text-[10px] text-slate-500 mt-0.5">Approved COs: {fmtUsd(s.approvedChangeOrders)}</div>
          </div>
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
            <div className="text-[11px] text-slate-400">Forecast at Completion (ACR)</div>
            <div className="text-lg font-bold font-mono text-white mt-1">{fmtUsd(s.forecastAtCompletion)}</div>
            <div className="text-[10px] text-amber-300 mt-0.5">Pending CO Exposure: {fmtUsd(s.potentialChangeOrders)}</div>
          </div>
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
            <div className="text-[11px] text-slate-400">Budget Variance</div>
            <div className={`text-lg font-bold font-mono mt-1 ${varianceNeg ? 'text-rose-400' : 'text-emerald-400'}`}>
              {fmtUsd(s.variance)}
            </div>
            <div className="text-[10px] text-slate-500 mt-0.5">
              {varianceNeg ? 'Projected Overrun' : 'On / Under Budget'}
            </div>
          </div>
        </div>
      )}

      {/* Main 2-Column Workspace */}
      <div className="grid lg:grid-cols-12 gap-5">
        {/* LEFT: BUDGET LINES & CHANGE ORDERS */}
        <div className="lg:col-span-7 bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-white">Budget &amp; Anticipated Cost Report</h3>
            <div className="flex gap-2">
              {acr?.lines?.length === 0 && (
                <button
                  onClick={handleLoadStarterBudget}
                  className="px-3 py-1.5 rounded-lg bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-bold text-xs cursor-pointer"
                >
                  Load Starter Budget
                </button>
              )}
              {acr?.lines?.length > 0 && (
                <button
                  onClick={() => setShowCOForm(!showCOForm)}
                  className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Log Change Order
                </button>
              )}
            </div>
          </div>

          {showCOForm && (
            <form onSubmit={handleLogCO} className="bg-slate-950 border border-slate-800 rounded-lg p-3.5 grid sm:grid-cols-2 gap-2.5 text-xs">
              <select
                value={coLineId}
                onChange={(e) => setCoLineId(e.target.value)}
                className="bg-slate-900 border border-slate-700 rounded px-2.5 py-1.5 text-slate-200"
              >
                {(acr?.lines || []).map((l: any) => (
                  <option key={l.id} value={l.id}>{l.cost_code} — {l.name}</option>
                ))}
              </select>
              <input
                type="number"
                value={coAmount}
                onChange={(e) => setCoAmount(e.target.value)}
                placeholder="Amount ($)"
                className="bg-slate-900 border border-slate-700 rounded px-2.5 py-1.5 text-slate-200 font-mono"
              />
              <input
                type="text"
                value={coVendor}
                onChange={(e) => setCoVendor(e.target.value)}
                placeholder="Vendor"
                className="bg-slate-900 border border-slate-700 rounded px-2.5 py-1.5 text-slate-200"
              />
              <input
                type="text"
                value={coDesc}
                onChange={(e) => setCoDesc(e.target.value)}
                placeholder="Reason"
                className="bg-slate-900 border border-slate-700 rounded px-2.5 py-1.5 text-slate-200"
              />
              <div className="sm:col-span-2 flex justify-end gap-2">
                <button type="button" onClick={() => setShowCOForm(false)} className="px-3 py-1.5 text-slate-400 cursor-pointer">Cancel</button>
                <button type="submit" className="px-3 py-1.5 rounded bg-emerald-400 text-slate-950 font-bold cursor-pointer">Save Potential CO</button>
              </div>
            </form>
          )}

          {loading ? (
            <p className="text-xs text-slate-400">Loading project financials...</p>
          ) : !acr?.lines?.length ? (
            <p className="text-xs text-slate-400 py-6 text-center">
              No budget lines on this project yet. Click <strong className="text-slate-200">Load Starter Budget</strong> to test live ACR and Lender Draws immediately.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="text-[10px] uppercase text-slate-400 border-b border-slate-800">
                  <tr>
                    <th className="py-2 pr-2">Line</th>
                    <th className="py-2 px-2 text-right">Original</th>
                    <th className="py-2 px-2 text-right">Committed</th>
                    <th className="py-2 px-2 text-right">Forecast</th>
                    <th className="py-2 pl-2 text-right">Paid</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  {acr.lines.map((l: any) => (
                    <tr key={l.id}>
                      <td className="py-2.5 pr-2">
                        <div className="font-semibold text-white">{l.name}</div>
                        <div className="text-[10px] font-mono text-slate-500">{l.cost_code}</div>
                      </td>
                      <td className="py-2.5 px-2 text-right font-mono text-slate-300">{fmtUsd(l.original_budget)}</td>
                      <td className="py-2.5 px-2 text-right font-mono text-sky-300">{fmtUsd(l.total_committed)}</td>
                      <td className={`py-2.5 px-2 text-right font-mono ${l.variance < 0 ? 'text-rose-400' : 'text-white'}`}>
                        {fmtUsd(l.forecast_at_completion)}
                      </td>
                      <td className="py-2.5 pl-2 text-right font-mono text-emerald-400">{fmtUsd(l.paid_to_date)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* Change Orders List (Only shown when COs exist) */}
          {acr?.changeOrders?.length > 0 && (
            <div className="pt-3 border-t border-slate-800 space-y-2">
              <div className="text-xs font-bold text-slate-300">Change Orders ({acr.changeOrders.length})</div>
              {acr.changeOrders.map((co: any) => (
                <div key={co.id} className="bg-slate-950 border border-slate-800 rounded-lg p-2.5 flex items-center justify-between gap-2 text-xs">
                  <div className="min-w-0">
                    <div className="font-semibold text-white truncate">
                      {co.co_number} · {co.vendor_name} · <span className="font-mono text-amber-300">{fmtUsd(co.amount)}</span>
                    </div>
                    <div className="text-[11px] text-slate-400 truncate">{co.description}</div>
                  </div>
                  {co.status === 'POTENTIAL' ? (
                    <div className="flex gap-1.5 shrink-0">
                      <button onClick={() => handleCOStatus(co.id, 'APPROVED')} className="px-2 py-1 rounded bg-emerald-500/20 text-emerald-300 hover:bg-emerald-500/30 font-semibold text-[11px] cursor-pointer">
                        Approve
                      </button>
                      <button onClick={() => handleCOStatus(co.id, 'REJECTED')} className="px-2 py-1 rounded bg-slate-800 text-slate-400 hover:text-white text-[11px] cursor-pointer">
                        Reject
                      </button>
                    </div>
                  ) : (
                    <span className={`px-2 py-0.5 rounded text-[10px] font-mono ${co.status === 'APPROVED' ? 'bg-emerald-500/15 text-emerald-300' : 'bg-slate-800 text-slate-400'}`}>
                      {co.status}
                    </span>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* RIGHT: LENDER DRAW PACKAGE BUILDER */}
        <div className="lg:col-span-5 bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-white">Lender Draw Packages</h3>
            <button
              onClick={handleNewDraw}
              disabled={!acr?.lines?.length}
              className="px-3 py-1.5 rounded-lg bg-emerald-400 hover:bg-emerald-300 disabled:opacity-40 text-slate-950 font-bold text-xs flex items-center gap-1 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              New Draw
            </button>
          </div>

          {draws.length === 0 ? (
            <p className="text-xs text-slate-400 py-6 text-center">
              No lender draws yet. Click <strong className="text-slate-200">New Draw</strong> to assemble a draw package with lien waiver verification.
            </p>
          ) : (
            <div className="space-y-3">
              {draws.map((draw) => (
                <div key={draw.id} className="bg-slate-950 border border-slate-800 rounded-xl p-3.5 space-y-3 text-xs">
                  <div className="flex items-center justify-between">
                    <div>
                      <span className="font-bold text-white">Draw #{draw.draw_number}</span>
                      <span className="font-mono text-emerald-300 ml-2">{fmtUsd(draw.total_requested)}</span>
                    </div>
                    <span className={`px-2 py-0.5 rounded text-[10px] font-mono ${
                      draw.status === 'FUNDED'
                        ? 'bg-emerald-500/20 text-emerald-300'
                        : draw.status === 'SUBMITTED'
                        ? 'bg-sky-500/20 text-sky-300'
                        : 'bg-amber-500/20 text-amber-300'
                    }`}>
                      {draw.status}
                    </span>
                  </div>

                  {/* Line Items */}
                  {draw.items?.length > 0 && (
                    <div className="space-y-1.5">
                      {draw.items.map((it: any) => (
                        <div key={it.id} className="bg-slate-900/80 border border-slate-800 rounded-lg p-2 flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <div className="font-medium text-slate-200 truncate">
                              {it.invoice_number} · {it.vendor_name}
                            </div>
                            <div className="text-[10px] text-slate-400 font-mono">
                              {it.cost_code} · {fmtUsd(it.amount)}
                            </div>
                          </div>
                          {it.lien_waiver_status === 'MISSING' ? (
                            <button
                              onClick={() => handleToggleWaiver(it.id)}
                              className="px-2 py-1 rounded bg-rose-500/15 border border-rose-500/30 text-rose-300 hover:bg-rose-500/25 text-[10px] font-semibold flex items-center gap-1 cursor-pointer shrink-0"
                            >
                              <AlertTriangle className="w-3 h-3" />
                              Mark Waiver Received
                            </button>
                          ) : (
                            <span className="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 text-[10px] font-mono flex items-center gap-1 shrink-0">
                              <FileCheck2 className="w-3 h-3" />
                              Waiver OK
                            </span>
                          )}
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Add Pay App inline form */}
                  {draw.status === 'DRAFT' && addingItemDrawId === draw.id && (
                    <form onSubmit={(e) => handleAddDrawItem(e, draw.id)} className="bg-slate-900 border border-slate-700 rounded-lg p-2.5 space-y-2">
                      <select
                        value={itemLineId}
                        onChange={(e) => setItemLineId(e.target.value)}
                        className="w-full bg-slate-950 border border-slate-800 rounded px-2 py-1.5 text-slate-200"
                      >
                        {(acr?.lines || []).map((l: any) => (
                          <option key={l.id} value={l.id}>{l.cost_code} — {l.name}</option>
                        ))}
                      </select>
                      <div className="grid grid-cols-2 gap-2">
                        <input value={itemInv} onChange={(e) => setItemInv(e.target.value)} placeholder="Invoice / Pay App #" className="bg-slate-950 border border-slate-800 rounded px-2 py-1.5 text-slate-200" />
                        <input type="number" value={itemAmount} onChange={(e) => setItemAmount(e.target.value)} placeholder="Amount" className="bg-slate-950 border border-slate-800 rounded px-2 py-1.5 text-slate-200 font-mono" />
                      </div>
                      <input value={itemVendor} onChange={(e) => setItemVendor(e.target.value)} placeholder="Vendor Name" className="w-full bg-slate-950 border border-slate-800 rounded px-2 py-1.5 text-slate-200" />
                      <div className="flex justify-end gap-2">
                        <button type="button" onClick={() => setAddingItemDrawId(null)} className="text-slate-400 px-2 py-1 cursor-pointer">Cancel</button>
                        <button type="submit" className="px-3 py-1 rounded bg-emerald-400 text-slate-950 font-bold cursor-pointer">Add Pay App</button>
                      </div>
                    </form>
                  )}

                  {/* Draw Actions */}
                  <div className="flex flex-wrap gap-2 pt-1">
                    {draw.status === 'DRAFT' && (
                      <>
                        <button
                          onClick={() => setAddingItemDrawId(addingItemDrawId === draw.id ? null : draw.id)}
                          className="px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 text-[11px] cursor-pointer"
                        >
                          + Add Pay App
                        </button>
                        <button
                          onClick={() => handleSubmitDraw(draw.id)}
                          className="px-3 py-1.5 rounded-lg bg-sky-400 hover:bg-sky-300 text-slate-950 font-bold text-[11px] flex items-center gap-1 cursor-pointer"
                        >
                          <Send className="w-3 h-3" />
                          Package &amp; Submit
                        </button>
                      </>
                    )}
                    {draw.status === 'SUBMITTED' && (
                      <button
                        onClick={() => handleFundDraw(draw.id)}
                        className="px-3 py-1.5 rounded-lg bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-bold text-[11px] flex items-center gap-1 cursor-pointer"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Mark Funded
                      </button>
                    )}
                    {draw.status === 'FUNDED' && (
                      <span className="text-[11px] text-emerald-400 flex items-center gap-1">
                        <ShieldCheck className="w-3.5 h-3.5" />
                        Funded &amp; reconciled to Paid-to-Date
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
