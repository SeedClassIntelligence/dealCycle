import React, { useEffect, useState } from 'react';
import {
  Video,
  RefreshCw,
  Send,
  Copy,
  Mail,
  MessageSquare,
  CheckCircle2,
  Clock,
  ClipboardCheck,
  Download,
  BarChart3,
} from 'lucide-react';
import { devosApi } from '../utils/devosApi';
import { AUDIT_GAP_LABELS, classifyAuditRiskTier } from '../config/webinarAuditChecklist';

interface Props {
  onStatus: (msg: string) => void;
  onError: (msg: string) => void;
}

const SEG_BADGE: Record<string, string> = {
  BOOKED_SANDBOX: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40',
  WATCHED_75_PLUS: 'bg-teal-500/20 text-teal-300 border-teal-500/40',
  LEFT_EARLY: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
  NO_SHOW: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
  REGISTERED: 'bg-sky-500/15 text-sky-300 border-sky-500/30',
};

function csvEscape(v: unknown): string {
  const s = String(v ?? '');
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export const AdminWebinarFunnelPanel: React.FC<Props> = ({ onStatus, onError }) => {
  const [data, setData] = useState<{
    summary: any;
    registrants: any[];
    audits?: any[];
    painAnalytics?: any;
    questions: any[];
    emails: any[];
  } | null>(null);
  const [tab, setTab] = useState<'registrants' | 'audits' | 'emails' | 'questions'>('registrants');
  const [busy, setBusy] = useState(false);

  const load = async () => {
    try {
      const res = await devosApi.getWebinarDashboard();
      setData(res);
    } catch {
      // ignore when unauthorized
    }
  };

  useEffect(() => {
    load();
  }, []);

  if (!data) return null;
  const s = data.summary || {};
  const audits = Array.isArray(data.audits) ? data.audits : [];
  const pain = data.painAnalytics || {
    totalRespondents: audits.length,
    avgGapCount: 0,
    pillarAverages: { predev: 0, draws: 0, accountability: 0 },
    bottlenecks: [],
    topGaps: [],
    tools: [],
  };

  const handleEvaluate = async () => {
    setBusy(true);
    onError('');
    try {
      const r = await devosApi.evaluateWebinarSegments();
      await load();
      onStatus(
        `Segmented funnel: ${r.markedNoShow} marked NO_SHOW (48-hr replay queued), ${r.queuedLeftEarly} LEFT_EARLY (9-min reel queued), ${r.dispatch?.sentCount || 0} email(s) dispatched.`
      );
    } catch (err: any) {
      onError(err?.message || 'Failed to evaluate webinar segments');
    } finally {
      setBusy(false);
    }
  };

  const handleDispatch = async () => {
    setBusy(true);
    onError('');
    try {
      const r = await devosApi.dispatchWebinarEmails();
      await load();
      if (r.skippedNoKey) {
        onStatus(`Checked ${r.checked} due email(s). Add a free RESEND_API_KEY in backend/.env to auto-send, or copy/email directly below.`);
      } else {
        onStatus(`Dispatched ${r.sentCount} of ${r.checked} due webinar follow-up email(s) via Resend.`);
      }
    } catch (err: any) {
      onError(err?.message || 'Failed to dispatch emails');
    } finally {
      setBusy(false);
    }
  };

  const handleExportAuditsCsv = () => {
    if (audits.length === 0) return;
    const headers = [
      'Completed At',
      'Organization',
      'Contact Name',
      'Email',
      'Pipeline Size',
      'Gap Score (/15)',
      'Risk Tier',
      'Pre-Dev Gaps (/5)',
      'Draws Gaps (/5)',
      'Accountability Gaps (/5)',
      'Primary Bottleneck',
      'Current Tools',
      'Flagged Blind Spots',
      'Biggest Pain Note',
    ];
    const rows = audits.map((a) => {
      const tools = Array.isArray(a.current_tools) ? a.current_tools.join('; ') : '';
      const gaps = Array.isArray(a.checked_gaps)
        ? a.checked_gaps.map((g: string) => AUDIT_GAP_LABELS[g] || g).join('; ')
        : '';
      return [
        a.completed_at || '',
        a.organization_name || '',
        a.full_name || '',
        a.email || '',
        a.pipeline_size || '',
        a.gap_count ?? 0,
        a.risk_tier || '',
        a.pillar_predev_count ?? 0,
        a.pillar_draws_count ?? 0,
        a.pillar_accountability_count ?? 0,
        a.primary_bottleneck || '',
        tools,
        gaps,
        a.biggest_pain_note || '',
      ]
        .map(csvEscape)
        .join(',');
    });
    const blob = new Blob([[headers.map(csvEscape).join(','), ...rows].join('\r\n')], {
      type: 'text/csv;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `dealcycle-developer-pre-audits-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
    onStatus(`Exported ${audits.length} developer pre-audit record(s) to CSV.`);
  };

  return (
    <div className="bg-slate-900 border border-emerald-500/30 rounded-2xl p-5 space-y-4 text-xs">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 font-bold text-white text-sm">
            <Video className="w-4 h-4 text-emerald-400" />
            <span>Evergreen Webinar Funnel, Pre-Audits &amp; Watch-Time Segmentation</span>
          </div>
          <p className="text-slate-400 text-[11px] mt-0.5">
            Self-hosted watch-time &amp; pain-point engine backing <span className="font-mono text-emerald-300">dealcycle.co/?webinar=live</span> ·{' '}
            {s.resendConfigured ? (
              <span className="text-emerald-400 font-semibold">Resend Auto-Send Active</span>
            ) : (
              <span className="text-amber-300">Email queue persisted in PostgreSQL (add RESEND_API_KEY for auto-send or 1-click Mail below)</span>
            )}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={handleEvaluate}
            className="px-3 py-1.5 rounded-lg bg-slate-950 hover:bg-slate-800 border border-slate-700 text-slate-200 font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <Clock className="w-3.5 h-3.5 text-amber-400" /> Evaluate No-Shows
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={handleDispatch}
            className="px-3 py-1.5 rounded-lg bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <Send className="w-3.5 h-3.5" /> Dispatch Due Emails ({s.pendingEmails || 0})
          </button>
          <button
            type="button"
            onClick={load}
            className="p-1.5 rounded-lg bg-slate-950 border border-slate-800 text-slate-400 hover:text-white cursor-pointer"
            title="Refresh webinar dashboard"
          >
            <RefreshCw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
        {[
          ['Registered', s.totalRegistered || 0, 'text-white', ''],
          [
            'Audits Done',
            s.auditsCompleted ?? audits.length,
            'text-sky-300',
            (s.auditsCompleted ?? audits.length) > 0 ? `avg ${s.avgGapCount ?? pain.avgGapCount}/15 gaps` : '',
          ],
          ['Watched ≥75%', s.watched75Plus || 0, 'text-teal-300', ''],
          ['Left Early', s.leftEarly || 0, 'text-amber-300', ''],
          ['No-Show', s.noShow || 0, 'text-rose-300', ''],
          ['Sandbox Booked', s.bookedSandbox || 0, 'text-emerald-400', ''],
        ].map(([lbl, val, cls, sub]) => (
          <div key={lbl as string} className="bg-slate-950 border border-slate-800 rounded-xl p-3">
            <div className={`text-xl font-bold font-mono ${cls}`}>{val as number}</div>
            <div className="text-[10px] uppercase tracking-wider text-slate-500 mt-0.5">{lbl as string}</div>
            {sub ? <div className="text-[10px] font-mono text-slate-400 mt-0.5">{sub as string}</div> : null}
          </div>
        ))}
      </div>

      {/* Sub-Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-2.5">
        <div className="flex flex-wrap gap-2">
          {[
            ['registrants', `Registrants & Segments (${data.registrants.length})`],
            ['audits', `Pre-Audits & Pain Points (${audits.length})`],
            ['emails', `Segmented Email Queue (${data.emails.length})`],
            ['questions', `Live Q&A (${data.questions.length})`],
          ].map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id as any)}
              className={`px-3 py-1 rounded-lg font-semibold cursor-pointer ${
                tab === id ? 'bg-emerald-400 text-slate-950' : 'bg-slate-950 border border-slate-800 text-slate-300'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        {tab === 'audits' && audits.length > 0 && (
          <button
            type="button"
            onClick={handleExportAuditsCsv}
            className="px-2.5 py-1 rounded-lg bg-slate-950 hover:bg-slate-800 border border-emerald-500/40 text-emerald-300 font-semibold inline-flex items-center gap-1.5 text-[11px] cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" /> Export Audits CSV
          </button>
        )}
      </div>

      {tab === 'registrants' &&
        (data.registrants.length === 0 ? (
          <div className="text-slate-500 py-4 text-center">
            No webinar registrants yet. Share <span className="font-mono text-emerald-300">https://dealcycle.co/?webinar=live</span> to start capturing pre-audits &amp; segmenting leads.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead>
                <tr className="border-b border-slate-800 text-[10px] uppercase text-slate-400">
                  <th className="py-2 pr-3">Lead / Firm</th>
                  <th className="py-2 pr-3">Pre-Audit / #1 Pain</th>
                  <th className="py-2 pr-3">Interest</th>
                  <th className="py-2 pr-3">Watch Progress</th>
                  <th className="py-2 pr-3">Segment</th>
                  <th className="py-2 text-right">Links</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {data.registrants.map((r) => {
                  const hasAudit = r.audit_completed_at != null || r.audit_gap_count != null;
                  const tier = hasAudit ? classifyAuditRiskTier(Number(r.audit_gap_count || 0)) : null;
                  return (
                    <tr key={r.id}>
                      <td className="py-2.5 pr-3">
                        <div className="font-semibold text-white">
                          {r.full_name} · {r.organization_name}
                        </div>
                        <div className="text-[10px] text-slate-400">
                          {r.email} ({r.role_title})
                        </div>
                      </td>
                      <td className="py-2.5 pr-3">
                        {hasAudit && tier ? (
                          <div className="space-y-0.5">
                            <span className={`inline-block px-1.5 py-0.5 rounded border font-mono text-[10px] font-bold ${tier.badgeClass}`}>
                              {r.audit_gap_count}/15 · {tier.label}
                            </span>
                            {r.primary_bottleneck && (
                              <div className="text-[10px] text-slate-300 max-w-[200px] truncate" title={r.primary_bottleneck}>
                                {r.primary_bottleneck}
                              </div>
                            )}
                          </div>
                        ) : (
                          <span className="text-[10px] font-mono text-slate-500">Pending audit</span>
                        )}
                      </td>
                      <td className="py-2.5 pr-3 text-slate-300">{r.deployment_interest}</td>
                      <td className="py-2.5 pr-3 w-36">
                        <div className="flex items-center gap-2">
                          <div className="flex-1 h-2 bg-slate-800 rounded-full overflow-hidden">
                            <div className="h-full bg-emerald-400" style={{ width: `${Math.min(100, Number(r.max_watch_pct || 0))}%` }} />
                          </div>
                          <span className="font-mono text-[10px] text-slate-200 w-9 text-right">
                            {Math.round(Number(r.max_watch_pct || 0))}%
                          </span>
                        </div>
                      </td>
                      <td className="py-2.5 pr-3">
                        <span className={`px-2 py-0.5 rounded border font-mono text-[10px] font-bold ${SEG_BADGE[r.segment] || SEG_BADGE.REGISTERED}`}>
                          {r.segment}
                        </span>
                      </td>
                      <td className="py-2.5 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => {
                            const url = `${window.location.origin}/?webinar=replay&token=${r.id}`;
                            navigator.clipboard?.writeText(url).catch(() => {});
                            onStatus(`Copied 48-hr replay link for ${r.email}.`);
                          }}
                          className="px-2 py-1 rounded bg-slate-950 border border-slate-700 text-slate-300 hover:text-white text-[10px] inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Copy className="w-3 h-3 text-emerald-400" /> Replay Link
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ))}

      {tab === 'audits' &&
        (audits.length === 0 ? (
          <div className="text-slate-500 py-5 text-center space-y-1">
            <ClipboardCheck className="w-6 h-6 text-slate-600 mx-auto" />
            <div>
              No completed pre-briefing audits yet. Every registrant automatically completes the 15-point Tech Stack Audit before entering the briefing, and ranked developer pain points aggregate here.
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            {/* Aggregated Pain-Point Insights */}
            <div className="grid md:grid-cols-3 gap-3">
              {/* Pillar Exposure Averages */}
              <div className="bg-slate-950 border border-slate-800 rounded-xl p-3.5 space-y-2.5">
                <div className="flex items-center gap-1.5 text-[10px] font-mono uppercase tracking-wider text-emerald-400 font-bold">
                  <BarChart3 className="w-3.5 h-3.5" /> Avg Blind Spots by Pillar
                </div>
                {[
                  ['Pre-Dev, LIHTC & QAP', Number(pain.pillarAverages?.predev || 0), 'bg-sky-400'],
                  ['Capital Stacks, ACR & Draws', Number(pain.pillarAverages?.draws || 0), 'bg-amber-400'],
                  ['Partner SLAs, Permits & Email', Number(pain.pillarAverages?.accountability || 0), 'bg-rose-400'],
                ].map(([label, avg, barCls]) => (
                  <div key={label as string} className="space-y-1">
                    <div className="flex justify-between text-[11px]">
                      <span className="text-slate-300">{label as string}</span>
                      <span className="font-mono text-white font-bold">{avg as number} / 5</span>
                    </div>
                    <div className="h-2 bg-slate-800 rounded-full overflow-hidden">
                      <div className={`h-full ${barCls}`} style={{ width: `${Math.min(100, ((avg as number) / 5) * 100)}%` }} />
                    </div>
                  </div>
                ))}
              </div>

              {/* Ranked Primary Bottlenecks */}
              <div className="bg-slate-950 border border-slate-800 rounded-xl p-3.5 space-y-2">
                <div className="text-[10px] font-mono uppercase tracking-wider text-amber-300 font-bold">
                  #1 Developer Bottlenecks
                </div>
                <div className="space-y-2">
                  {(pain.bottlenecks || []).slice(0, 5).map((b: { key: string; count: number; pct: number }) => (
                    <div key={b.key} className="space-y-0.5">
                      <div className="flex justify-between gap-2 text-[11px]">
                        <span className="text-slate-200 truncate" title={b.key}>{b.key}</span>
                        <span className="font-mono text-amber-300 shrink-0">{b.count} ({b.pct}%)</span>
                      </div>
                      <div className="h-1.5 bg-slate-800 rounded-full overflow-hidden">
                        <div className="h-full bg-amber-400" style={{ width: `${b.pct}%` }} />
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Most Frequent Specific Blind Spots */}
              <div className="bg-slate-950 border border-slate-800 rounded-xl p-3.5 space-y-2">
                <div className="text-[10px] font-mono uppercase tracking-wider text-rose-300 font-bold">
                  Most Flagged Gaps (Top 6)
                </div>
                {(pain.topGaps || []).length === 0 ? (
                  <div className="text-[11px] text-slate-500">No individual gaps flagged yet.</div>
                ) : (
                  <div className="space-y-1.5">
                    {(pain.topGaps || []).slice(0, 6).map((g: { key: string; count: number; pct: number }) => {
                      const lbl = AUDIT_GAP_LABELS[g.key] || g.key;
                      return (
                        <div key={g.key} className="flex justify-between gap-2 text-[11px]">
                          <span className="text-slate-300 truncate" title={lbl}>{lbl}</span>
                          <span className="font-mono text-rose-300 shrink-0">{g.count} ({g.pct}%)</span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            {/* Tool Stack Landscape */}
            {(pain.tools || []).length > 0 && (
              <div className="bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 flex flex-wrap items-center gap-1.5">
                <span className="text-[10px] font-mono uppercase tracking-wider text-slate-400 mr-1">
                  Tools They Replace / Integrate:
                </span>
                {pain.tools.map((t: { key: string; count: number; pct: number }) => (
                  <span key={t.key} className="px-2 py-0.5 rounded-full bg-slate-900 border border-slate-700 text-[10px] text-slate-200 font-mono">
                    {t.key} · {t.count}
                  </span>
                ))}
              </div>
            )}

            {/* Individual Firm Submissions */}
            <div className="space-y-2.5 max-h-96 overflow-y-auto pr-1">
              {audits.map((a) => {
                const tier = classifyAuditRiskTier(Number(a.gap_count || 0));
                const tools: string[] = Array.isArray(a.current_tools) ? a.current_tools : [];
                const gaps: string[] = Array.isArray(a.checked_gaps) ? a.checked_gaps : [];
                return (
                  <div key={a.id} className="bg-slate-950 border border-slate-800 rounded-xl p-3.5 space-y-2">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <div className="font-bold text-white">
                          {a.organization_name} <span className="font-normal text-slate-400">· {a.full_name} ({a.email})</span>
                        </div>
                        <div className="text-[10px] text-slate-400 font-mono mt-0.5">
                          Pipeline: {a.pipeline_size} · Pre-Dev {a.pillar_predev_count}/5 · Draws {a.pillar_draws_count}/5 · Accountability {a.pillar_accountability_count}/5
                        </div>
                      </div>
                      <span className={`px-2 py-0.5 rounded border font-mono text-[10px] font-bold ${tier.badgeClass}`}>
                        {a.gap_count}/15 · {tier.label}
                      </span>
                    </div>
                    <div className="text-[11px] text-amber-200">
                      <strong className="text-amber-400">Primary Bottleneck:</strong> {a.primary_bottleneck}
                    </div>
                    {a.biggest_pain_note && (
                      <blockquote className="text-[11px] text-slate-200 bg-slate-900 border-l-2 border-emerald-400 px-3 py-1.5 rounded-r">
                        “{a.biggest_pain_note}”
                      </blockquote>
                    )}
                    {gaps.length > 0 && (
                      <div className="flex flex-wrap gap-1">
                        {gaps.map((g) => (
                          <span key={g} className="px-1.5 py-0.5 rounded bg-rose-500/10 border border-rose-500/25 text-rose-200 text-[10px]">
                            {AUDIT_GAP_LABELS[g] || g}
                          </span>
                        ))}
                      </div>
                    )}
                    {tools.length > 0 && (
                      <div className="text-[10px] text-slate-400">
                        <span className="text-slate-500">Current stack:</span> {tools.join(' · ')}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        ))}

      {tab === 'emails' &&
        (data.emails.length === 0 ? (
          <div className="text-slate-500 py-4 text-center">
            Queued pre-webinar (3 touchpoints) and segmented 5-day follow-up emails will appear here automatically.
          </div>
        ) : (
          <div className="space-y-2 max-h-72 overflow-y-auto">
            {data.emails.map((em) => (
              <div key={em.id} className="bg-slate-950 border border-slate-800 rounded-xl p-3 flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="px-1.5 py-0.5 rounded bg-slate-800 text-emerald-300 font-mono text-[9px]">{em.sequence_type}</span>
                    <span className={`font-mono text-[9px] font-bold ${em.status === 'SENT' ? 'text-emerald-400' : 'text-amber-300'}`}>
                      {em.status}
                    </span>
                    <span className="text-[10px] text-slate-500 truncate">{em.recipient_email}</span>
                  </div>
                  <div className="font-semibold text-white truncate mt-1">{em.subject}</div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  {em.status === 'SENT' ? (
                    <span className="text-emerald-400 inline-flex items-center gap-1 text-[10px]">
                      <CheckCircle2 className="w-3 h-3" /> Sent
                    </span>
                  ) : (
                    <a
                      href={`mailto:${encodeURIComponent(em.recipient_email)}?subject=${encodeURIComponent(em.subject)}&body=${encodeURIComponent(em.body_text)}`}
                      className="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-sky-300 font-semibold inline-flex items-center gap-1 text-[10px]"
                    >
                      <Mail className="w-3 h-3" /> Send Manually
                    </a>
                  )}
                </div>
              </div>
            ))}
          </div>
        ))}

      {tab === 'questions' &&
        (data.questions.length === 0 ? (
          <div className="text-slate-500 py-4 text-center">
            Attendee questions asked inside the webinar room will appear here with video timestamps.
          </div>
        ) : (
          <div className="space-y-2 max-h-64 overflow-y-auto">
            {data.questions.map((q) => (
              <div key={q.id} className="bg-slate-950 border border-slate-800 rounded-xl p-3 space-y-1">
                <div className="flex items-center justify-between text-[10px] text-slate-400">
                  <span className="font-semibold text-white flex items-center gap-1.5">
                    <MessageSquare className="w-3 h-3 text-emerald-400" /> {q.sender_name} ({q.organization}) · {q.sender_email}
                  </span>
                  <span className="font-mono text-emerald-300">{q.chapter_label || 'General'}</span>
                </div>
                <p className="text-slate-200">{q.question_text}</p>
              </div>
            ))}
          </div>
        ))}
    </div>
  );
};
