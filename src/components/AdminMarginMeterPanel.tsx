import React, { useEffect, useState } from 'react';
import {
  DollarSign,
  TrendingUp,
  AlertTriangle,
  Cpu,
  Clock,
  RefreshCw,
  Sliders,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { devosApi } from '../utils/devosApi';

interface Props {
  onStatus: (msg: string) => void;
  onError: (msg: string) => void;
}

const PLAN_OPTIONS = [
  { id: 'STARTER', label: 'Starter · $950/mo (1–2 builds · $20 AI · 1.5h sup)' },
  { id: 'GROWTH', label: 'Growth · $1,650/mo (3–5 builds · $50 AI · 3h sup)' },
  { id: 'SCALE', label: 'Scale · $2,750/mo (6–10 builds · $100 AI · 5h sup)' },
  { id: 'FOUNDING_PILOT', label: 'Founding Pilot Yr-1 · $990/mo (≤5 builds · $50 AI)' },
  { id: 'SINGLE_TENANT', label: 'Managed Single-Tenant · $2,750/mo (≤10 builds · $95 infra)' },
  { id: 'ENTERPRISE', label: 'Enterprise · $4,000+/mo (11+ builds · $150 AI)' },
];

export const AdminMarginMeterPanel: React.FC<Props> = ({ onStatus, onError }) => {
  const [data, setData] = useState<{
    month: string;
    summary: any;
    planPresets: Record<string, any>;
    tenants: any[];
    recentSupportLogs: any[];
  } | null>(null);
  const [editingOrg, setEditingOrg] = useState<any | null>(null);
  const [planTier, setPlanTier] = useState('GROWTH');
  const [isNonprofit, setIsNonprofit] = useState(false);
  const [customRev, setCustomRev] = useState('');
  const [savingPlan, setSavingPlan] = useState(false);

  // Support hours quick-logger
  const [showLogHours, setShowLogHours] = useState(false);
  const [logOrgId, setLogOrgId] = useState('');
  const [logHours, setLogHours] = useState('1.0');
  const [logCategory, setLogCategory] = useState('SUPPORT');
  const [logSummary, setLogSummary] = useState('');
  const [savingLog, setSavingLog] = useState(false);

  const load = async () => {
    try {
      const res = await devosApi.getAdminMarginMeter();
      setData(res);
      if (res?.tenants?.[0] && !logOrgId) setLogOrgId(res.tenants[0].organizationId);
    } catch {
      // hidden in single-tenant mode or non-admin
    }
  };

  useEffect(() => {
    load();
  }, []);

  if (!data) return null;
  const s = data.summary || {};

  const openPlanEditor = (t: any) => {
    setEditingOrg(t);
    setPlanTier(t.planTier || 'GROWTH');
    setIsNonprofit(Boolean(t.isVerifiedNonprofit));
    setCustomRev(String(t.monthlyRevenueUsd ?? ''));
  };

  const handleSavePlan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingOrg) return;
    setSavingPlan(true);
    onError('');
    try {
      await devosApi.updateTenantPlan(editingOrg.organizationId, {
        planTier,
        isVerifiedNonprofit: isNonprofit,
        monthlyRevenueUsd: customRev !== '' ? Number(customRev) : undefined,
      });
      setEditingOrg(null);
      await load();
      onStatus(`Updated billing profile & unit-economic caps for "${editingOrg.organizationName}".`);
    } catch (err: any) {
      onError(err?.message || 'Failed to save tenant plan profile.');
    } finally {
      setSavingPlan(false);
    }
  };

  const handleLogSupport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!logOrgId || !logHours) return;
    setSavingLog(true);
    onError('');
    try {
      await devosApi.logTenantSupportHours(logOrgId, {
        hours: Number(logHours),
        category: logCategory,
        summary: logSummary.trim() || undefined,
      });
      setLogSummary('');
      setLogHours('1.0');
      setShowLogHours(false);
      await load();
      onStatus(`Logged ${logHours}h (${logCategory}) — net margin recalculated live.`);
    } catch (err: any) {
      onError(err?.message || 'Failed to log support hours.');
    } finally {
      setSavingLog(false);
    }
  };

  const handleDeleteLog = async (id: string) => {
    onError('');
    try {
      await devosApi.deleteTenantSupportLog(id);
      await load();
      onStatus('Removed support hour log.');
    } catch (err: any) {
      onError(err?.message || 'Failed to remove support log.');
    }
  };

  return (
    <div className="bg-slate-900 border border-emerald-500/35 rounded-2xl p-5 space-y-4 text-xs">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 font-bold text-white text-sm">
            <DollarSign className="w-4 h-4 text-emerald-400" />
            <span>Tenant Unit-Economics &amp; Live Margin Meter ({data.month})</span>
            {(s.alertCount || 0) > 0 && (
              <span className="px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/40 font-mono text-[10px]">
                {s.alertCount} Trigger(s)
              </span>
            )}
          </div>
          <p className="text-slate-400 text-[11px] mt-0.5">
            Automatic monthly profitability monitor: Cycle AI burn vs. tier cap (80% step-down / BYOK trigger), active builds vs. plan cap (upsell trigger), R2 storage, and logged support hours.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setShowLogHours((v) => !v)}
            className="px-3 py-1.5 rounded-lg bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-bold inline-flex items-center gap-1 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" /> Log Support Hours
          </button>
          <button
            type="button"
            onClick={load}
            className="p-1.5 rounded-lg bg-slate-950 border border-slate-800 text-slate-400 hover:text-white cursor-pointer"
            title="Refresh margin meter"
          >
            <RefreshCw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Portfolio Unit-Economics KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
        {[
          ['Monthly MRR', `$${Number(s.totalMrrUsd || 0).toLocaleString()}`, 'text-white'],
          ['Hard Infra + AI', `$${Number(s.totalHardCostUsd || 0).toFixed(2)}`, 'text-sky-300'],
          ['Raw Gross Margin', `${s.portfolioGrossMarginPct ?? 0}%`, 'text-emerald-400'],
          ['Support Cost MTD', `$${Number(s.totalSupportCostUsd || 0).toLocaleString()}`, 'text-amber-300'],
          [
            'Net Margin (Post-Sup)',
            `${s.portfolioNetMarginPct ?? 0}%`,
            (s.portfolioNetMarginPct ?? 100) >= 75 ? 'text-emerald-300' : 'text-rose-400',
          ],
          [
            'Upsell Triggers',
            String(s.upsellCandidates || 0),
            (s.upsellCandidates || 0) > 0 ? 'text-amber-300' : 'text-slate-400',
          ],
        ].map(([lbl, val, cls]) => (
          <div key={lbl as string} className="bg-slate-950 border border-slate-800 rounded-xl p-3">
            <div className={`text-lg font-bold font-mono ${cls}`}>{val as string}</div>
            <div className="text-[10px] uppercase tracking-wider text-slate-500 mt-0.5">{lbl as string}</div>
          </div>
        ))}
      </div>

      {/* Quick Support Hours Logger */}
      {showLogHours && (
        <form onSubmit={handleLogSupport} className="bg-slate-950 border border-emerald-500/40 rounded-xl p-3.5 grid sm:grid-cols-12 gap-2">
          <select
            value={logOrgId}
            onChange={(e) => setLogOrgId(e.target.value)}
            className="sm:col-span-3 bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-2 text-slate-100"
          >
            {data.tenants.map((t) => (
              <option key={t.organizationId} value={t.organizationId}>
                {t.organizationName}
              </option>
            ))}
          </select>
          <input
            type="number"
            step="0.25"
            min="0.25"
            max="100"
            required
            value={logHours}
            onChange={(e) => setLogHours(e.target.value)}
            placeholder="Hours"
            className="sm:col-span-2 bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-2 text-slate-100"
          />
          <select
            value={logCategory}
            onChange={(e) => setLogCategory(e.target.value)}
            className="sm:col-span-2 bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-2 text-slate-100"
          >
            <option value="ONBOARDING">Onboarding</option>
            <option value="TRAINING">Training</option>
            <option value="SUPPORT">Support</option>
            <option value="UNDERWRITING">Underwriting</option>
            <option value="CUSTOM_DEV">Custom Dev</option>
          </select>
          <input
            value={logSummary}
            onChange={(e) => setLogSummary(e.target.value)}
            placeholder="Brief note (e.g. Excel pro forma onboarding call)"
            className="sm:col-span-3 bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-2 text-slate-100"
          />
          <button
            type="submit"
            disabled={savingLog}
            className="sm:col-span-2 bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-bold rounded-lg py-2 cursor-pointer disabled:opacity-50"
          >
            {savingLog ? 'Saving…' : 'Log Hours'}
          </button>
        </form>
      )}

      {/* Inline Plan / Tier Editor */}
      {editingOrg && (
        <form onSubmit={handleSavePlan} className="bg-slate-950 border border-amber-500/45 rounded-xl p-4 space-y-3">
          <div className="flex items-center justify-between">
            <div className="font-bold text-white flex items-center gap-1.5">
              <Sliders className="w-3.5 h-3.5 text-amber-400" />
              Assign Tier &amp; Caps: {editingOrg.organizationName}
            </div>
            <button type="button" onClick={() => setEditingOrg(null)} className="text-slate-400 hover:text-white cursor-pointer">
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="grid sm:grid-cols-12 gap-2.5 items-center">
            <select
              value={planTier}
              onChange={(e) => {
                const next = e.target.value;
                setPlanTier(next);
                const pr = data.planPresets?.[next];
                if (pr) {
                  const mult = isNonprofit && next !== 'FOUNDING_PILOT' && next !== 'SINGLE_TENANT' ? 0.7 : 1;
                  setCustomRev(String(Math.round(pr.monthlyRevenueUsd * mult)));
                }
              }}
              className="sm:col-span-5 bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-2 text-slate-100"
            >
              {PLAN_OPTIONS.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.label}
                </option>
              ))}
            </select>
            <input
              type="number"
              min={0}
              value={customRev}
              onChange={(e) => setCustomRev(e.target.value)}
              placeholder="Monthly Revenue ($)"
              className="sm:col-span-2 bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-2 text-slate-100 font-mono"
            />
            <label className="sm:col-span-3 flex items-center gap-1.5 text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={isNonprofit}
                onChange={(e) => {
                  const chk = e.target.checked;
                  setIsNonprofit(chk);
                  const pr = data.planPresets?.[planTier];
                  if (pr && planTier !== 'FOUNDING_PILOT' && planTier !== 'SINGLE_TENANT') {
                    setCustomRev(String(Math.round(pr.monthlyRevenueUsd * (chk ? 0.7 : 1))));
                  }
                }}
                className="accent-emerald-400 w-3.5 h-3.5"
              />
              <span>501(c)(3) Nonprofit (30% off)</span>
            </label>
            <button
              type="submit"
              disabled={savingPlan}
              className="sm:col-span-2 bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold rounded-lg py-2 cursor-pointer disabled:opacity-50"
            >
              {savingPlan ? 'Saving…' : 'Save Tier'}
            </button>
          </div>
        </form>
      )}

      {/* Per-Tenant Economics Table */}
      <div className="overflow-x-auto">
        <table className="w-full text-left">
          <thead>
            <tr className="border-b border-slate-800 text-[10px] uppercase text-slate-400">
              <th className="py-2 pr-3">Organization / Plan</th>
              <th className="py-2 pr-3">Active Builds</th>
              <th className="py-2 pr-3">Cycle AI Burn</th>
              <th className="py-2 pr-3">Storage (R2)</th>
              <th className="py-2 pr-3">Support MTD</th>
              <th className="py-2 pr-3">Gross / Net Margin</th>
              <th className="py-2 text-right">Tier</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/70">
            {data.tenants.map((t) => {
              const overBuilds = t.activeBuilds > t.buildsCap;
              const highAi = t.aiBurnPct >= 80;
              const overSup = t.supportHoursMtd > t.supportCapHours;
              return (
                <React.Fragment key={t.organizationId}>
                  <tr>
                    <td className="py-2.5 pr-3">
                      <div className="font-semibold text-white flex items-center gap-1.5">
                        <span>{t.organizationName}</span>
                        {t.isVerifiedNonprofit && (
                          <span className="px-1.5 py-0.2 rounded bg-sky-500/15 text-sky-300 border border-sky-500/35 font-mono text-[9px]">
                            501(c)(3)
                          </span>
                        )}
                      </div>
                      <div className="text-[10px] font-mono text-emerald-300">
                        {t.planLabel} · ${Number(t.monthlyRevenueUsd).toLocaleString()}/mo
                      </div>
                    </td>
                    <td className="py-2.5 pr-3 font-mono">
                      <span className={overBuilds ? 'text-amber-300 font-bold' : 'text-slate-200'}>
                        {t.activeBuilds} / {t.buildsCap}
                      </span>
                      {overBuilds && (
                        <div className="text-[9px] text-amber-400 font-bold inline-flex items-center gap-0.5 ml-1">
                          <TrendingUp className="w-3 h-3" /> UPSELL
                        </div>
                      )}
                    </td>
                    <td className="py-2.5 pr-3 w-36">
                      <div className="flex items-center justify-between font-mono text-[10px]">
                        <span className={highAi ? 'text-rose-300 font-bold' : 'text-slate-200'}>
                          <Cpu className="w-3 h-3 inline mr-0.5 text-sky-400" />${t.aiBurnUsd.toFixed(2)}
                        </span>
                        <span className="text-slate-500">/ ${t.aiCapUsd}</span>
                      </div>
                      <div className="h-1.5 bg-slate-800 rounded-full overflow-hidden mt-1">
                        <div
                          className={`h-full ${t.aiBurnPct >= 100 ? 'bg-rose-500' : highAi ? 'bg-amber-400' : 'bg-emerald-400'}`}
                          style={{ width: `${Math.min(100, t.aiBurnPct)}%` }}
                        />
                      </div>
                    </td>
                    <td className="py-2.5 pr-3 font-mono text-[10px] text-slate-300">
                      {t.storageGb} / {t.storageCapGb} GB
                      <div className="text-[9px] text-slate-500">${t.storageCostUsd.toFixed(2)}/mo · {t.captureCount} photos</div>
                    </td>
                    <td className="py-2.5 pr-3 font-mono text-[10px]">
                      <span className={overSup ? 'text-amber-300 font-bold' : 'text-slate-200'}>
                        <Clock className="w-3 h-3 inline mr-0.5 text-amber-400" />
                        {t.supportHoursMtd}h / {t.supportCapHours}h
                      </span>
                      <div className="text-[9px] text-slate-500">${t.supportCostUsd.toFixed(0)} (@ ${t.supportRateUsd}/h)</div>
                    </td>
                    <td className="py-2.5 pr-3 font-mono">
                      <div className="text-emerald-400 font-bold">{t.rawGrossMarginPct}% gross</div>
                      <div className={`text-[10px] ${t.netMarginPct >= 75 ? 'text-slate-300' : 'text-rose-400 font-bold'}`}>
                        {t.netMarginPct}% net (${Number(t.netMarginUsd).toLocaleString()})
                      </div>
                    </td>
                    <td className="py-2.5 text-right">
                      <button
                        type="button"
                        onClick={() => openPlanEditor(t)}
                        className="px-2.5 py-1 rounded bg-slate-950 hover:bg-slate-800 border border-slate-700 text-slate-200 text-[10px] font-semibold cursor-pointer"
                      >
                        Edit Tier
                      </button>
                    </td>
                  </tr>
                  {Array.isArray(t.alerts) && t.alerts.length > 0 && (
                    <tr className="bg-amber-500/5">
                      <td colSpan={7} className="px-3 py-2 space-y-1">
                        {t.alerts.map((al: any) => (
                          <div
                            key={al.code}
                            className={`text-[11px] flex items-center gap-1.5 ${
                              al.severity === 'HIGH' ? 'text-rose-300 font-semibold' : 'text-amber-200'
                            }`}
                          >
                            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                            <span>{al.message}</span>
                          </div>
                        ))}
                      </td>
                    </tr>
                  )}
                </React.Fragment>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Recent Support Hour Entries */}
      {data.recentSupportLogs.length > 0 && (
        <div className="border-t border-slate-800 pt-3 space-y-1.5">
          <div className="text-[10px] font-mono uppercase tracking-wider text-slate-400 font-bold">
            Recent Logged Support &amp; Onboarding Hours ({data.recentSupportLogs.length})
          </div>
          <div className="space-y-1 max-h-36 overflow-y-auto">
            {data.recentSupportLogs.map((l) => (
              <div key={l.id} className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-1.5 flex items-center justify-between gap-2 text-[11px]">
                <div className="truncate">
                  <span className="font-mono text-emerald-300 font-bold mr-2">{l.hours}h</span>
                  <span className="px-1.5 py-0.2 rounded bg-slate-800 text-amber-300 font-mono text-[9px] mr-2">{l.category}</span>
                  <span className="font-semibold text-white mr-1.5">{l.organization_name}</span>
                  <span className="text-slate-400">{l.summary || 'Logged support time'}</span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="font-mono text-[10px] text-slate-500">{String(l.logged_date).slice(0, 10)}</span>
                  <button
                    type="button"
                    onClick={() => handleDeleteLog(l.id)}
                    className="text-slate-500 hover:text-rose-400 cursor-pointer"
                    title="Delete entry"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
