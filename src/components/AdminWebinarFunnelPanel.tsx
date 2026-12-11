import React, { useEffect, useState } from 'react';
import { Video, RefreshCw, Send, Copy, Mail, MessageSquare, CheckCircle2, Clock } from 'lucide-react';
import { devosApi } from '../utils/devosApi';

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

export const AdminWebinarFunnelPanel: React.FC<Props> = ({ onStatus, onError }) => {
  const [data, setData] = useState<{ summary: any; registrants: any[]; questions: any[]; emails: any[] } | null>(null);
  const [tab, setTab] = useState<'registrants' | 'emails' | 'questions'>('registrants');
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

  const handleEvaluate = async () => {
    setBusy(true);
    onError('');
    try {
      const r = await devosApi.evaluateWebinarSegments();
      await load();
      onStatus(
        `Segmented funnel: ${r.markedNoShow} marked NO_SHOW (48-hr replay queued), ${r.queuedLeftEarly} LEFT_EARLY (4-min reel queued), ${r.dispatch?.sentCount || 0} email(s) dispatched.`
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

  return (
    <div className="bg-slate-900 border border-emerald-500/30 rounded-2xl p-5 space-y-4 text-xs">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 font-bold text-white text-sm">
            <Video className="w-4 h-4 text-emerald-400" />
            <span>Evergreen Webinar Funnel &amp; Watch-Time Segmentation</span>
          </div>
          <p className="text-slate-400 text-[11px] mt-0.5">
            Self-hosted watch-time engine backing <span className="font-mono text-emerald-300">dealcycle.co/?webinar=live</span> ·{' '}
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
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
        {[
          ['Registered', s.totalRegistered || 0, 'text-white'],
          ['Watched ≥75%', s.watched75Plus || 0, 'text-teal-300'],
          ['Left Early', s.leftEarly || 0, 'text-amber-300'],
          ['No-Show', s.noShow || 0, 'text-rose-300'],
          ['Sandbox Booked', s.bookedSandbox || 0, 'text-emerald-400'],
        ].map(([lbl, val, cls]) => (
          <div key={lbl as string} className="bg-slate-950 border border-slate-800 rounded-xl p-3">
            <div className={`text-xl font-bold font-mono ${cls}`}>{val as number}</div>
            <div className="text-[10px] uppercase tracking-wider text-slate-500 mt-0.5">{lbl as string}</div>
          </div>
        ))}
      </div>

      {/* Sub-Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-slate-800 pb-2.5">
        {[
          ['registrants', `Registrants & Segments (${data.registrants.length})`],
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

      {tab === 'registrants' && (
        data.registrants.length === 0 ? (
          <div className="text-slate-500 py-4 text-center">No webinar registrants yet. Share <span className="font-mono text-emerald-300">https://dealcycle.co/?webinar=live</span> to start capturing &amp; segmenting leads.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead>
                <tr className="border-b border-slate-800 text-[10px] uppercase text-slate-400">
                  <th className="py-2 pr-3">Lead / Firm</th>
                  <th className="py-2 pr-3">Interest</th>
                  <th className="py-2 pr-3">Watch Progress</th>
                  <th className="py-2 pr-3">Segment</th>
                  <th className="py-2 text-right">Links</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {data.registrants.map((r) => (
                  <tr key={r.id}>
                    <td className="py-2.5 pr-3">
                      <div className="font-semibold text-white">{r.full_name} · {r.organization_name}</div>
                      <div className="text-[10px] text-slate-400">{r.email} ({r.role_title})</div>
                    </td>
                    <td className="py-2.5 pr-3 text-slate-300">{r.deployment_interest}</td>
                    <td className="py-2.5 pr-3 w-40">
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
                ))}
              </tbody>
            </table>
          </div>
        )
      )}

      {tab === 'emails' && (
        data.emails.length === 0 ? (
          <div className="text-slate-500 py-4 text-center">Queued pre-webinar (3 touchpoints) and segmented 5-day follow-up emails will appear here automatically.</div>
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
        )
      )}

      {tab === 'questions' && (
        data.questions.length === 0 ? (
          <div className="text-slate-500 py-4 text-center">Attendee questions asked inside the webinar room will appear here with video timestamps.</div>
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
        )
      )}
    </div>
  );
};
