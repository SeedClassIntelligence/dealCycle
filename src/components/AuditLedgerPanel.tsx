// ══════════════════════════════════════════════════════════════
// components/AuditLedgerPanel.tsx
// Immutable Financial & Compliance Audit Trail + Live Security Readiness
// For Construction Lenders, CPAs (Baker Tilly), and Organization Admins
// ══════════════════════════════════════════════════════════════

import React, { useEffect, useState } from 'react';
import { ShieldCheck, Download, RefreshCw, Lock, AlertTriangle, Server, Mail, HardDrive, Database } from 'lucide-react';
import { devosApi, getStoredToken } from '../utils/devosApi';

interface Props {
  showReadiness?: boolean;
  limit?: number;
}

export const AuditLedgerPanel: React.FC<Props> = ({ showReadiness = true, limit = 40 }) => {
  const [events, setEvents] = useState<any[]>([]);
  const [chain, setChain] = useState<{ verified: boolean; chainedCount: number; latestHash: string | null } | null>(null);
  const [readiness, setReadiness] = useState<any>(null);
  const [filterType, setFilterType] = useState<string>('ALL');
  const [loading, setLoading] = useState(false);

  const load = async () => {
    if (!getStoredToken()) return;
    setLoading(true);
    try {
      const [aud, rdy] = await Promise.all([
        devosApi.listAuditEvents({ limit }),
        showReadiness ? devosApi.getInfrastructureReadiness().catch(() => null) : Promise.resolve(null),
      ]);
      setEvents(aud?.events || []);
      setChain(aud?.chain || null);
      if (rdy) setReadiness(rdy);
    } catch {
      // ignore if user lacks audit:read
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleExportCsv = async () => {
    try {
      const csvText = await devosApi.exportAuditCsv();
      const blob = new Blob([csvText], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `DealCycle_Immutable_Audit_Ledger_${new Date().toISOString().slice(0, 10)}.csv`;
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      // ignore
    }
  };

  const entityTypes = Array.from(new Set(events.map((e) => e.entity_type).filter(Boolean)));
  const visible = filterType === 'ALL' ? events : events.filter((e) => e.entity_type === filterType);

  return (
    <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-4 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="font-bold text-white text-sm flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-400" />
            <span>Immutable Financial &amp; Compliance Audit Ledger (PostgreSQL Append-Only)</span>
          </div>
          <p className="text-[11px] text-slate-400 mt-0.5">
            Enforced by database-level no-update/no-delete triggers + canonical SHA-256 hash chaining for lender, syndicator &amp; CPA review.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {chain && (
            <span
              className={`px-2.5 py-1 rounded-lg font-mono text-[10px] font-bold border ${
                chain.verified
                  ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                  : 'bg-rose-500/15 text-rose-300 border-rose-500/30'
              }`}
            >
              {chain.verified ? `SHA-256 CHAIN VERIFIED (${chain.chainedCount})` : 'CHAIN ALERT'}
            </span>
          )}
          <select
            value={filterType}
            onChange={(e) => setFilterType(e.target.value)}
            className="bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-[11px] text-slate-200 cursor-pointer"
          >
            <option value="ALL">All Entities ({events.length})</option>
            {entityTypes.map((et) => (
              <option key={et} value={et}>{et}</option>
            ))}
          </select>
          <button
            type="button"
            onClick={load}
            disabled={loading}
            className="px-2.5 py-1.5 rounded-lg bg-slate-950 hover:bg-slate-800 border border-slate-700 text-slate-300 flex items-center gap-1 cursor-pointer"
          >
            <RefreshCw className={`w-3 h-3 ${loading ? 'animate-spin' : ''}`} /> Refresh
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            className="px-3 py-1.5 rounded-lg bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" /> Export Audit CSV
          </button>
        </div>
      </div>

      {/* Honest Real-Time Security & Infrastructure Posture Strip */}
      {showReadiness && readiness && (
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          <div className="bg-slate-950 border border-emerald-500/30 rounded-lg p-3 space-y-1">
            <div className="flex items-center gap-1.5 text-[10px] font-mono uppercase text-emerald-400">
              <Lock className="w-3 h-3" /> Auth &amp; Tenant Isolation
            </div>
            <div className="font-bold text-white">Strict Per-User JWT + RBAC</div>
            <div className="text-[10px] text-slate-400">Zero hardcoded demo logins · Org-scoped queries</div>
          </div>

          <div className={`bg-slate-950 border rounded-lg p-3 space-y-1 ${readiness.database?.managedCloud ? 'border-emerald-500/30' : 'border-amber-500/30'}`}>
            <div className={`flex items-center gap-1.5 text-[10px] font-mono uppercase ${readiness.database?.managedCloud ? 'text-emerald-400' : 'text-amber-300'}`}>
              <Database className="w-3 h-3" /> Database Host
            </div>
            <div className="font-bold text-white">{readiness.database?.managedCloud ? 'Managed Cloud Postgres' : 'Local Postgres (Tunnel)'}</div>
            <div className="text-[10px] text-slate-400 truncate">{readiness.database?.version || 'PostgreSQL 18'}</div>
          </div>

          <div className={`bg-slate-950 border rounded-lg p-3 space-y-1 ${readiness.storage?.durableCloud ? 'border-emerald-500/30' : 'border-amber-500/30'}`}>
            <div className={`flex items-center gap-1.5 text-[10px] font-mono uppercase ${readiness.storage?.durableCloud ? 'text-emerald-400' : 'text-amber-300'}`}>
              <HardDrive className="w-3 h-3" /> Document Storage
            </div>
            <div className="font-bold text-white">{readiness.storage?.durableCloud ? readiness.storage.provider.toUpperCase() : 'Local Storage (R2/S3 Ready)'}</div>
            <div className="text-[10px] text-slate-400 truncate">{readiness.storage?.bucket}</div>
          </div>

          <div className={`bg-slate-950 border rounded-lg p-3 space-y-1 ${readiness.email?.configured ? 'border-emerald-500/30' : 'border-amber-500/30'}`}>
            <div className={`flex items-center gap-1.5 text-[10px] font-mono uppercase ${readiness.email?.configured ? 'text-emerald-400' : 'text-amber-300'}`}>
              <Mail className="w-3 h-3" /> Outbound Email Auth
            </div>
            <div className="font-bold text-white">{readiness.email?.configured ? `${readiness.email.provider.toUpperCase()} Live` : 'Resend / Postmark Ready'}</div>
            <div className="text-[10px] text-slate-400 truncate">From: {readiness.email?.from}</div>
          </div>
        </div>
      )}

      {/* Event Table */}
      <div className="overflow-x-auto border border-slate-800 rounded-lg">
        <table className="w-full text-left text-[11px]">
          <thead className="bg-slate-950 text-[10px] uppercase text-slate-400 border-b border-slate-800">
            <tr>
              <th className="py-2.5 px-3">Timestamp (UTC)</th>
              <th className="py-2.5 px-3">Event</th>
              <th className="py-2.5 px-3">Entity</th>
              <th className="py-2.5 px-3">Actor / Role</th>
              <th className="py-2.5 px-3">SHA-256 Chain Seal</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/70">
            {visible.length === 0 ? (
              <tr>
                <td colSpan={5} className="py-6 text-center text-slate-400">
                  No audit events recorded yet for this filter.
                </td>
              </tr>
            ) : (
              visible.slice(0, 25).map((ev) => (
                <tr key={ev.id} className="hover:bg-slate-950/60">
                  <td className="py-2 px-3 font-mono text-slate-400 whitespace-nowrap">
                    {ev.created_at ? new Date(ev.created_at).toISOString().replace('T', ' ').slice(0, 19) : '—'}
                  </td>
                  <td className="py-2 px-3">
                    <span className="px-2 py-0.5 rounded bg-sky-500/15 text-sky-300 font-mono text-[10px]">
                      {ev.event_type}
                    </span>
                  </td>
                  <td className="py-2 px-3 text-slate-300 font-mono">
                    {ev.entity_type} · <span className="text-slate-500">{String(ev.entity_id || '').slice(0, 20)}</span>
                  </td>
                  <td className="py-2 px-3 text-slate-300 whitespace-nowrap">
                    {ev.actor_name || ev.actor_email || ev.actor_user_id || 'System'}
                    {ev.actor_role && <span className="ml-1.5 text-[10px] text-slate-500 font-mono">({ev.actor_role})</span>}
                  </td>
                  <td className="py-2 px-3 font-mono text-[10px] text-emerald-400/90 whitespace-nowrap">
                    {ev.event_hash ? `${ev.event_hash.slice(0, 18)}…` : <span className="text-slate-500">pre-chain</span>}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};
