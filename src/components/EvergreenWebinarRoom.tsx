import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Building2,
  ArrowLeft,
  ArrowRight,
  Play,
  CheckCircle2,
  ShieldCheck,
  Sparkles,
  Send,
  Clock,
  Users,
  Lock,
  Calendar,
  FileDown,
  ChevronDown,
  ChevronUp,
  Copy,
  AlertTriangle,
  Film,
} from 'lucide-react';
import { devosApi } from '../utils/devosApi';
import chaptersManifest from '../config/webinarChapters.json';

export type WebinarMode = 'live' | 'replay' | 'highlight';

interface Props {
  mode?: WebinarMode;
  initialToken?: string;
  onBackHome: () => void;
  onEnterPlatform: () => void;
}

const CHECKLIST_PDF = '/DealCycle_Tech_Stack_Audit_Checklist.pdf';
const PREVIEW_MP4 = '/dealcycle-preview-60s.mp4';
const HIGHLIGHT_MP4 = '/dealcycle-highlight-4m.mp4';
const FULL_BRIEFING_MP4 = '/dealcycle-executive-briefing.mp4';

const SIMULATED_QA = [
  {
    q: 'Do we have to abandon the Excel pro formas our team already trusts?',
    a: 'No. Feasibility Studio supports native Excel (.xlsx) round-trip — import your existing assumptions, export a 3-sheet .xlsx workbook, and compare saved PostgreSQL versions side-by-side so investment committee can see every line item that moved the funding gap.',
  },
  {
    q: 'Does DealCycle force us to replace QuickBooks Online or Yardi?',
    a: 'Not at all. Keep QuickBooks or Yardi as your accounting general ledger. DealCycle circulates vendor invoices inside each deal, hard-blocks duplicate invoice numbers, gates draws behind Lien Waivers, and exports clean accounting-ready CSV batches with zero double-entry.',
  },
  {
    q: 'Will our non-technical team members and outside engineers actually adopt it?',
    a: 'Yes. External architects, civil engineers, and subcontractors do not even need a DealCycle login to sign NDAs or MOUs via direct ?sign= links or BCC emails straight from Outlook/Gmail. Inside the workspace, every screen has a spoken Audio Guide and a role-based Self-Service Help Center.',
  },
  {
    q: 'Is our deal data and historical cost pricing protected from competitors & AI training?',
    a: 'Yes. Every organization is isolated inside PostgreSQL 18, Cycle AI routes exclusively over Zero-Data-Retention endpoints (data_collection: deny), and firms wanting total physical separation can deploy our Private Single-Tenant Edition on their own domain and dedicated database across all 50 states.',
  },
];

function resolveIcsDownloadUrl(token: string) {
  const base = ((import.meta as any).env?.VITE_API_URL || '').trim().replace(/\/$/, '');
  if (typeof window !== 'undefined') {
    const h = window.location.hostname;
    if (!base || h === 'localhost' || h === '127.0.0.1' || h.endsWith('.trycloudflare.com')) {
      return `/api/public/webinar/ics/${encodeURIComponent(token)}`;
    }
  }
  return `${base}/api/public/webinar/ics/${encodeURIComponent(token)}`;
}

function getNextQuarterHour(): Date {
  const now = new Date();
  const step = 15 * 60 * 1000;
  let next = new Date(Math.ceil(now.getTime() / step) * step);
  if (next.getTime() - now.getTime() < 60 * 1000) {
    next = new Date(next.getTime() + step);
  }
  return next;
}

function fmtMmSs(totalSec: number): string {
  const s = Math.max(0, Math.floor(totalSec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

function fmtCountdownHms(totalSec: number): string {
  const s = Math.max(0, Math.floor(totalSec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  if (h > 0) return `${h}h ${String(m).padStart(2, '0')}m ${String(r).padStart(2, '0')}s`;
  return `${String(m).padStart(2, '0')}m ${String(r).padStart(2, '0')}s`;
}

export const EvergreenWebinarRoom: React.FC<Props> = ({
  mode: initialMode = 'live',
  initialToken = '',
  onBackHome,
  onEnterPlatform,
}) => {
  const [viewMode, setViewMode] = useState<WebinarMode>(initialMode);
  const [token, setToken] = useState<string>(() => {
    if (initialToken) return initialToken;
    try {
      return localStorage.getItem('dealcycle_webinar_token') || '';
    } catch {
      return '';
    }
  });
  const [registrant, setRegistrant] = useState<any | null>(null);
  const [inRoom, setInRoom] = useState<boolean>(
    initialMode === 'highlight' || Boolean(initialToken)
  );
  const [replayExpired, setReplayExpired] = useState(false);
  const [replaySecsLeft, setReplaySecsLeft] = useState<number>(48 * 3600);

  // Just-in-Time (15-min) countdown clock
  const [jitTarget, setJitTarget] = useState<Date>(() => getNextQuarterHour());
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [joinTiming, setJoinTiming] = useState<'now' | 'jit'>('now');

  // Registration form
  const [regName, setRegName] = useState('');
  const [regOrg, setRegOrg] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regRole, setRegRole] = useState('Managing Partner / Principal');
  const [regInterest, setRegInterest] = useState('Multi-Tenant SaaS (Founding Rate $500/mo)');
  const [submitting, setSubmitting] = useState(false);
  const [regError, setRegError] = useState('');
  const [copiedNotice, setCopiedNotice] = useState('');

  // Video player & watch-time tracking
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [currentSec, setCurrentSec] = useState(0);
  const [durationSec, setDurationSec] = useState(chaptersManifest.totalDurationSeconds || 900);
  const [maxPct, setMaxPct] = useState(0);
  const lastReportedRef = useRef(0);

  // Q&A + Sandbox booking
  const [openQaIdx, setOpenQaIdx] = useState<number | null>(0);
  const [qaText, setQaText] = useState('');
  const [qaSent, setQaSent] = useState(false);
  const [bookingNotes, setBookingNotes] = useState('');
  const [bookingSent, setBookingSent] = useState(false);

  const chapters = chaptersManifest.chapters;

  const activeChapter = useMemo(() => {
    let found = chapters[0];
    for (const ch of chapters) {
      if (currentSec >= ch.startSeconds) found = ch;
    }
    return found;
  }, [chapters, currentSec]);

  // Tick 1s clock for JIT timer & 48-hr replay countdown
  useEffect(() => {
    const id = window.setInterval(() => {
      const t = Date.now();
      setNowMs(t);
      if (t >= jitTarget.getTime()) {
        setJitTarget(getNextQuarterHour());
      }
      if (viewMode === 'replay' && !replayExpired) {
        setReplaySecsLeft((prev) => {
          if (prev <= 1) {
            setReplayExpired(true);
            return 0;
          }
          return prev - 1;
        });
      }
    }, 1000);
    return () => window.clearInterval(id);
  }, [jitTarget, viewMode, replayExpired]);

  // Hydrate existing token session from PostgreSQL
  useEffect(() => {
    if (!token) return;
    devosApi
      .getWebinarSession(token)
      .then((res) => {
        setRegistrant(res.registrant);
        setMaxPct(Number(res.registrant?.max_watch_pct || 0));
        setReplayExpired(Boolean(res.replayExpired));
        setReplaySecsLeft(Number(res.replaySecondsRemaining || 0));
        if (res.registrant?.sandbox_booked_at) setBookingSent(true);
      })
      .catch(() => {});
  }, [token]);

  // Report watch progress heartbeat on unload (marks LEFT_EARLY if <75%)
  useEffect(() => {
    if (!token || !inRoom || viewMode === 'highlight') return;
    const handleLeave = () => {
      const v = videoRef.current;
      if (!v) return;
      devosApi
        .reportWebinarProgress({
          token,
          currentSeconds: Math.floor(v.currentTime || 0),
          durationSeconds: Math.floor(v.duration || durationSec),
          leaving: true,
        })
        .catch(() => {});
    };
    window.addEventListener('beforeunload', handleLeave);
    return () => window.removeEventListener('beforeunload', handleLeave);
  }, [token, inRoom, viewMode, durationSec]);

  const handleTimeUpdate = () => {
    const v = videoRef.current;
    if (!v) return;
    const cur = v.currentTime || 0;
    const dur = v.duration && Number.isFinite(v.duration) ? v.duration : durationSec;
    setCurrentSec(cur);
    if (dur > 30) setDurationSec(dur);
    const pct = dur > 0 ? Math.min(100, (cur / dur) * 100) : 0;
    setMaxPct((prev) => Math.max(prev, pct));

    // Report heartbeat every 12 seconds to PostgreSQL watch-time segmentation engine
    if (token && viewMode !== 'highlight' && Math.abs(cur - lastReportedRef.current) >= 12) {
      lastReportedRef.current = cur;
      devosApi
        .reportWebinarProgress({
          token,
          currentSeconds: Math.floor(cur),
          durationSeconds: Math.floor(dur),
          leaving: false,
        })
        .then((r) => {
          if (r?.registrant) setRegistrant(r.registrant);
        })
        .catch(() => {});
    }
  };

  const handleSeekChapter = (startSeconds: number) => {
    const v = videoRef.current;
    if (!v) return;
    v.currentTime = startSeconds;
    v.play().catch(() => {});
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!regEmail.trim()) return;
    setSubmitting(true);
    setRegError('');
    try {
      const res = await devosApi.registerWebinar({
        fullName: regName.trim(),
        organizationName: regOrg.trim(),
        email: regEmail.trim(),
        roleTitle: regRole,
        deploymentInterest: regInterest,
        sessionStartsAt: joinTiming === 'jit' ? jitTarget.toISOString() : new Date().toISOString(),
        watchImmediately: joinTiming === 'now',
      });
      const newToken = res.registrant.id;
      setToken(newToken);
      setRegistrant(res.registrant);
      setReplayExpired(false);
      setReplaySecsLeft(48 * 3600);
      try {
        localStorage.setItem('dealcycle_webinar_token', newToken);
        window.history.replaceState({}, '', `/?webinar=live&token=${encodeURIComponent(newToken)}`);
      } catch {
        // ignore
      }
      setViewMode('live');
      setInRoom(true);
    } catch (err: any) {
      setRegError(err?.message || 'Registration could not reach the server — entering briefing directly.');
      setInRoom(true);
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmitQuestion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!qaText.trim()) return;
    try {
      await devosApi.submitWebinarQuestion({
        token: token || undefined,
        senderName: registrant?.full_name || regName || 'Executive Attendee',
        senderEmail: registrant?.email || regEmail || 'webinar-guest@dealcycle.co',
        organization: registrant?.organization_name || regOrg || 'Webinar Room',
        videoSeconds: Math.floor(currentSec),
        chapterLabel: activeChapter?.label || 'General',
        questionText: qaText.trim(),
      });
    } catch {
      // ignore
    }
    setQaText('');
    setQaSent(true);
    setTimeout(() => setQaSent(false), 4500);
  };

  const handleBookSandbox = async (e?: React.FormEvent) => {
    e?.preventDefault();
    try {
      const res = await devosApi.bookWebinarSandbox({
        token: token || undefined,
        fullName: registrant?.full_name || regName || 'Executive Prospect',
        organizationName: registrant?.organization_name || regOrg || 'Development Firm',
        email: registrant?.email || regEmail || 'prospect@dealcycle.co',
        deploymentInterest: registrant?.deployment_interest || regInterest,
        notes: bookingNotes.trim() || undefined,
      });
      if (res?.registrant) setRegistrant(res.registrant);
    } catch {
      // ignore
    }
    setBookingSent(true);
  };

  const jitSecsLeft = Math.max(0, Math.floor((jitTarget.getTime() - nowMs) / 1000));
  const jitLabel = jitTarget.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  const offerUnlocked = maxPct >= 65 || viewMode === 'highlight';

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col">
      {/* Top Bar */}
      <header className="border-b border-slate-800 bg-slate-950/95 sticky top-0 z-30 backdrop-blur-md">
        <div className="max-w-7xl mx-auto h-14 px-4 sm:px-6 flex items-center justify-between gap-3">
          <button onClick={onBackHome} className="flex items-center gap-2 text-xs text-slate-300 hover:text-white cursor-pointer">
            <ArrowLeft className="w-3.5 h-3.5" />
            <div className="w-7 h-7 rounded-lg bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
              <Building2 className="w-3.5 h-3.5" />
            </div>
            <span className="font-bold text-white">DealCycle</span>
            <span className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-400 border border-emerald-500/25 uppercase">
              {viewMode === 'replay' ? '48-Hr Replay' : viewMode === 'highlight' ? 'Highlight Reel' : 'Executive Briefing'}
            </span>
          </button>

          <div className="flex items-center gap-2 text-xs">
            {viewMode === 'replay' && !replayExpired && (
              <span className="hidden md:inline-flex items-center gap-1.5 font-mono text-[11px] px-2.5 py-1 rounded-full bg-amber-500/10 border border-amber-500/30 text-amber-300">
                <Clock className="w-3 h-3" /> Expires in {fmtCountdownHms(replaySecsLeft)}
              </span>
            )}
            {viewMode === 'live' && !inRoom && (
              <span className="hidden md:inline-flex items-center gap-1.5 font-mono text-[11px] px-2.5 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-emerald-300">
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" /> Next Session ({jitLabel}): {fmtCountdownHms(jitSecsLeft)}
              </span>
            )}
            <a
              href={CHECKLIST_PDF}
              download="DealCycle_Tech_Stack_Audit_Checklist.pdf"
              className="hidden sm:inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 font-medium"
            >
              <FileDown className="w-3.5 h-3.5 text-emerald-400" /> Audit PDF
            </a>
            <button
              onClick={onEnterPlatform}
              className="px-3.5 py-1.5 rounded-lg bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-bold cursor-pointer"
            >
              Launch Platform →
            </button>
          </div>
        </div>
      </header>

      {!inRoom ? (
        /* ═══════════════════════════════════════════════════════════════ */
        /* STEP 1: HIGH-CONVERTING REGISTRATION + 60s REAL-UI PREVIEW     */
        /* ═══════════════════════════════════════════════════════════════ */
        <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-10 space-y-10">
          <div className="grid lg:grid-cols-12 gap-8 items-start">
            {/* Left 7 Cols: Analytical Positioning + 60-Second Real UI Preview Video */}
            <div className="lg:col-span-7 space-y-5">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs font-mono">
                <Clock className="w-3.5 h-3.5" /> Executive Briefing &amp; 3 Live UI Workflow Demos · Next Start in {fmtCountdownHms(jitSecsLeft)}
              </div>

              <h1 className="text-3xl sm:text-4xl font-bold text-white tracking-tight leading-[1.14]">
                The Connected Development Pipeline: How Top Developers Eliminate Spreadsheet Blind Spots from Land Feasibility to Stabilization
              </h1>

              <p className="text-sm text-slate-300 leading-relaxed">
                Built for Managing Partners, VPs of Development, Directors of Acquisitions, and Development Managers. See how to replace disconnected Excel models, email chains, DocuSign folders, and static lender reports with one unified PostgreSQL 18 operating system —{' '}
                <strong className="text-emerald-300">without disrupting QuickBooks, Yardi, or your existing field tools.</strong>
              </p>

              {/* 60-Second Narrated Real-UI Platform Preview Clip */}
              <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shadow-2xl">
                <video
                  src={PREVIEW_MP4}
                  controls
                  playsInline
                  preload="metadata"
                  className="w-full aspect-video bg-slate-950"
                />
                <div className="px-4 py-2.5 bg-slate-950 border-t border-slate-800 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
                  <span className="font-semibold text-slate-200">60-Second Live UI Preview · Narrated Platform Walkthrough</span>
                  <span className="font-mono text-emerald-400">1080p HD · Real Screens, Zero Mockups</span>
                </div>
              </div>

              {/* 3 Financial-Risk-Reduction Bullets */}
              <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-5 space-y-3 text-xs">
                <div className="font-mono text-[10px] uppercase tracking-widest text-emerald-400 font-bold">
                  3 Financial Risks We Eliminate Live Inside This Briefing
                </div>
                <ul className="space-y-2.5 text-slate-200">
                  <li className="flex items-start gap-2.5">
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                    <span>
                      <strong>Silent Pre-Dev Burn ($150k–$400k/site):</strong> Live walkthrough of taking a raw U.S. address straight into deterministic 4%/9% LIHTC, 9%+4% Twin, Excel <code className="text-emerald-300">.xlsx</code> version diffing, Census ACS, and Dual-Panel State QAP PDF verification.
                    </span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                    <span>
                      <strong>Draw Holds &amp; Duplicate Billing:</strong> Watch living capital stacks connect directly to exact-decimal ACR budgets, automatic PostgreSQL duplicate-invoice blocking, hard 422 Lien Waiver gates, and 1-click QuickBooks/Yardi CSV batch export.
                    </span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                    <span>
                      <strong>Stalled Architects &amp; Engineers ($100k–$300k/mo carry):</strong> See built-in Mutual NDAs, CAD/Revit IP-protected MOUs executed via zero-login <code className="text-emerald-300">?sign=</code> SHA-256 links, 1-click 10-Day Permit Notices to Cure, and Outlook/Gmail thread capture.
                    </span>
                  </li>
                </ul>
              </div>
            </div>

            {/* Right 5 Cols: Just-in-Time Registration Box */}
            <div className="lg:col-span-5 bg-slate-900 border border-emerald-500/40 rounded-2xl p-6 space-y-5 shadow-2xl lg:sticky lg:top-20">
              <div className="space-y-1">
                <span className="text-[10px] font-mono uppercase tracking-wider text-emerald-400 font-bold">
                  Free Registration + 1-Page Audit Checklist PDF
                </span>
                <h2 className="text-xl font-bold text-white">Reserve Your Executive Briefing Seat</h2>
                <p className="text-xs text-slate-400">
                  Includes instant room entry (or next 15-minute Just-in-Time session), an Outlook/Google <code className="text-slate-300">.ics</code> calendar invite, 48-hour timestamped replay, and our 1-page Development Tech Stack Audit Checklist PDF.
                </p>
              </div>

              {/* Session Timing Picker (JIT every 15 mins OR Watch Immediately) */}
              <div className="grid grid-cols-2 gap-2 text-xs">
                <button
                  type="button"
                  onClick={() => setJoinTiming('now')}
                  className={`p-2.5 rounded-xl border text-left cursor-pointer transition-colors ${
                    joinTiming === 'now'
                      ? 'bg-emerald-500/15 border-emerald-400 text-white'
                      : 'bg-slate-950 border-slate-800 text-slate-400 hover:border-slate-700'
                  }`}
                >
                  <div className="font-bold">Watch Now</div>
                  <div className="text-[10px] font-mono text-emerald-300 mt-0.5">Instant On-Demand</div>
                </button>
                <button
                  type="button"
                  onClick={() => setJoinTiming('jit')}
                  className={`p-2.5 rounded-xl border text-left cursor-pointer transition-colors ${
                    joinTiming === 'jit'
                      ? 'bg-emerald-500/15 border-emerald-400 text-white'
                      : 'bg-slate-950 border-slate-800 text-slate-400 hover:border-slate-700'
                  }`}
                >
                  <div className="font-bold">Today · {jitLabel}</div>
                  <div className="text-[10px] font-mono text-amber-300 mt-0.5">In {fmtCountdownHms(jitSecsLeft)}</div>
                </button>
              </div>

              {regError && (
                <div className="bg-amber-500/10 border border-amber-500/30 rounded-lg px-3 py-2 text-[11px] text-amber-200">
                  {regError}
                </div>
              )}

              <form onSubmit={handleRegister} className="space-y-3 text-xs">
                <input
                  required
                  value={regName}
                  onChange={(e) => setRegName(e.target.value)}
                  placeholder="Full Name"
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3.5 py-2.5 text-slate-100"
                />
                <input
                  required
                  value={regOrg}
                  onChange={(e) => setRegOrg(e.target.value)}
                  placeholder="Development Firm / Housing Authority / CDC"
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3.5 py-2.5 text-slate-100"
                />
                <input
                  required
                  type="email"
                  value={regEmail}
                  onChange={(e) => setRegEmail(e.target.value)}
                  placeholder="Work Email Address"
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3.5 py-2.5 text-slate-100"
                />
                <select
                  value={regRole}
                  onChange={(e) => setRegRole(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3.5 py-2.5 text-slate-100"
                >
                  <option>Managing Partner / Principal</option>
                  <option>VP of Development</option>
                  <option>Director of Acquisitions / Underwriting</option>
                  <option>Development / Project Manager</option>
                  <option>CFO / Controller / Asset Manager</option>
                  <option>Lender / Syndicator / CPA</option>
                </select>
                <select
                  value={regInterest}
                  onChange={(e) => setRegInterest(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3.5 py-2.5 text-slate-100"
                >
                  <option>Multi-Tenant SaaS (Founding Rate $500/mo)</option>
                  <option>Private Single-Tenant Branded Edition</option>
                  <option>Enterprise Portfolio + Workforce / CDC</option>
                  <option>Evaluating Both Options</option>
                </select>
                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-3.5 rounded-xl bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-bold text-sm flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  <Play className="w-4 h-4" />
                  {submitting ? 'Preparing Your Briefing Room…' : 'Enter Briefing & Get Audit PDF'}
                </button>
              </form>

              <div className="pt-3 border-t border-slate-800 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
                <span className="flex items-center gap-1.5">
                  <Lock className="w-3.5 h-3.5 text-emerald-400" /> Instant access · 48-hr replay
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setViewMode('highlight');
                    setInRoom(true);
                  }}
                  className="text-emerald-400 hover:text-emerald-300 font-semibold underline cursor-pointer"
                >
                  Short on time? 9-Min Demo Reel →
                </button>
              </div>
            </div>
          </div>

          {/* Timestamped Briefing Agenda Strip */}
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-mono uppercase tracking-widest text-emerald-400 font-bold">
                Full Run-of-Show ({fmtMmSs(chaptersManifest.totalDurationSeconds)} · Zero Filler)
              </div>
              <a
                href={CHECKLIST_PDF}
                download="DealCycle_Tech_Stack_Audit_Checklist.pdf"
                className="text-xs font-semibold text-emerald-300 hover:text-emerald-200 inline-flex items-center gap-1.5"
              >
                <FileDown className="w-3.5 h-3.5" /> Download 1-Page Prep Checklist PDF
              </a>
            </div>
            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
              {chapters.map((ch) => (
                <div key={ch.key} className="bg-slate-950 border border-slate-800 rounded-xl p-3.5 space-y-1">
                  <div className="font-mono text-[11px] text-emerald-400 font-bold">{fmtMmSs(ch.startSeconds)}</div>
                  <div className="font-semibold text-white leading-snug">{ch.label}</div>
                </div>
              ))}
            </div>
          </div>
        </main>
      ) : viewMode === 'replay' && replayExpired ? (
        /* ═══════════════════════════════════════════════════════════════ */
        /* EXPIRED 48-HOUR REPLAY GATE                                     */
        /* ═══════════════════════════════════════════════════════════════ */
        <main className="flex-1 max-w-xl w-full mx-auto px-4 py-20 text-center space-y-5">
          <AlertTriangle className="w-10 h-10 text-amber-400 mx-auto" />
          <h1 className="text-2xl font-bold text-white">Your 48-Hour Briefing Replay Has Expired</h1>
          <p className="text-sm text-slate-400 leading-relaxed">
            This private replay window has closed. You can jump straight into a 1-on-1 Deal Migration Demo (we’ll import one of your active Excel deals into a private DealCycle sandbox free) or register for the next Just-in-Time session.
          </p>
          <div className="flex flex-wrap justify-center gap-3">
            <button
              onClick={() => handleBookSandbox()}
              className="px-5 py-2.5 rounded-xl bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-bold text-xs cursor-pointer"
            >
              {bookingSent ? '✓ Walkthrough Requested!' : 'Book 1-on-1 Deal Migration Demo'}
            </button>
            <button
              onClick={() => {
                setViewMode('live');
                setReplayExpired(false);
                setInRoom(false);
              }}
              className="px-5 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-white font-semibold text-xs cursor-pointer"
            >
              Re-Register for Next Session
            </button>
          </div>
        </main>
      ) : (
        /* ═══════════════════════════════════════════════════════════════ */
        /* STEP 2: FULL EVERGREEN BRIEFING ROOM / REPLAY / 4-MIN REEL     */
        /* ═══════════════════════════════════════════════════════════════ */
        <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 space-y-6">
          {/* Welcome / Resource Strip */}
          <div className="bg-slate-900 border border-slate-800 rounded-xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="font-bold text-white">
                {viewMode === 'highlight'
                  ? '9-Minute Live Software Walkthrough Highlight Reel'
                  : 'The Connected Development Pipeline — 22-Min Executive Briefing'}
              </span>
              {registrant && (
                <span className="text-[11px] font-mono text-emerald-300 bg-emerald-500/10 border border-emerald-500/25 px-2 py-0.5 rounded">
                  {registrant.organization_name} · {Math.round(maxPct)}% watched ({registrant.segment})
                </span>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2 text-[11px]">
              {viewMode !== 'highlight' ? (
                <button
                  type="button"
                  onClick={() => setViewMode('highlight')}
                  className="px-2.5 py-1 rounded-lg bg-slate-950 hover:bg-slate-800 border border-slate-700 text-slate-200 inline-flex items-center gap-1 cursor-pointer"
                >
                  <Film className="w-3 h-3 text-emerald-400" /> Switch to 9-Min Reel
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setViewMode('live')}
                  className="px-2.5 py-1 rounded-lg bg-slate-950 hover:bg-slate-800 border border-emerald-500/40 text-emerald-300 font-semibold inline-flex items-center gap-1 cursor-pointer"
                >
                  <Play className="w-3 h-3" /> Watch Full Briefing
                </button>
              )}
              {token && (
                <>
                  <a
                    href={resolveIcsDownloadUrl(token)}
                    className="px-2.5 py-1 rounded-lg bg-slate-950 hover:bg-slate-800 border border-slate-700 text-slate-200 inline-flex items-center gap-1"
                  >
                    <Calendar className="w-3 h-3 text-sky-400" /> Add to Calendar (.ics)
                  </a>
                  <button
                    type="button"
                    onClick={() => {
                      const url = `${window.location.origin}/?webinar=replay&token=${encodeURIComponent(token)}`;
                      navigator.clipboard?.writeText(url).catch(() => {});
                      setCopiedNotice('48-hr replay link copied!');
                      setTimeout(() => setCopiedNotice(''), 2500);
                    }}
                    className="px-2.5 py-1 rounded-lg bg-slate-950 hover:bg-slate-800 border border-slate-700 text-slate-200 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Copy className="w-3 h-3 text-emerald-400" /> {copiedNotice || 'Copy 48-Hr Replay'}
                  </button>
                </>
              )}
            </div>
          </div>

          <div className="grid lg:grid-cols-12 gap-6 items-start">
            {/* Left 8 Cols: 1080p HD Narrated Video Player + Timestamped Chapters + Simulated-Live Q&A */}
            <div className="lg:col-span-8 space-y-5">
              <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shadow-2xl">
                <video
                  key={viewMode === 'highlight' ? 'hl' : 'full'}
                  ref={videoRef}
                  src={viewMode === 'highlight' ? HIGHLIGHT_MP4 : FULL_BRIEFING_MP4}
                  controls
                  autoPlay
                  playsInline
                  preload="metadata"
                  onTimeUpdate={handleTimeUpdate}
                  onPause={() => {
                    if (token && viewMode !== 'highlight' && videoRef.current) {
                      devosApi
                        .reportWebinarProgress({
                          token,
                          currentSeconds: Math.floor(videoRef.current.currentTime || 0),
                          durationSeconds: Math.floor(videoRef.current.duration || durationSec),
                        })
                        .then((r) => {
                          if (r?.registrant) setRegistrant(r.registrant);
                        })
                        .catch(() => {});
                    }
                  }}
                  onEnded={() => {
                    setMaxPct(100);
                    if (token && viewMode !== 'highlight') {
                      devosApi
                        .reportWebinarProgress({
                          token,
                          currentSeconds: Math.floor(durationSec),
                          durationSeconds: Math.floor(durationSec),
                          leaving: false,
                        })
                        .then((r) => {
                          if (r?.registrant) setRegistrant(r.registrant);
                        })
                        .catch(() => {});
                    }
                  }}
                  className="w-full aspect-video bg-slate-950"
                />

                {viewMode !== 'highlight' && (
                  <div className="px-4 py-3 bg-slate-950 border-t border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="text-slate-300">
                      Now Playing:{' '}
                      <strong className="text-emerald-300">{activeChapter?.label}</strong>
                    </span>
                    <span className="font-mono text-[11px] text-slate-400">
                      {fmtMmSs(currentSec)} / {fmtMmSs(durationSec)} · Neural Audio (Kokoro-82M)
                    </span>
                  </div>
                )}
              </div>

              {/* Clickable Timestamped Chapters */}
              {viewMode !== 'highlight' && (
                <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-3 text-xs">
                  <div className="font-mono text-[10px] uppercase tracking-widest text-emerald-400 font-bold">
                    Jump Directly to Any Timestamped Chapter
                  </div>
                  <div className="grid sm:grid-cols-2 gap-2">
                    {chapters.map((ch) => {
                      const isActive = activeChapter?.key === ch.key;
                      return (
                        <button
                          key={ch.key}
                          type="button"
                          onClick={() => handleSeekChapter(ch.startSeconds)}
                          className={`text-left px-3 py-2.5 rounded-xl border flex items-center gap-3 cursor-pointer transition-colors ${
                            isActive
                              ? 'bg-emerald-500/15 border-emerald-400 text-white'
                              : 'bg-slate-950 border-slate-800 text-slate-300 hover:border-slate-700'
                          }`}
                        >
                          <span className="font-mono text-[11px] font-bold text-emerald-400 shrink-0">
                            {fmtMmSs(ch.startSeconds)}
                          </span>
                          <span className="font-medium truncate">{ch.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Pre-Recorded Executive Q&A (4 Core Objections) */}
              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-3 text-xs">
                <div className="font-bold text-white text-sm">
                  Executive Q&amp;A — The 4 Most Common Questions (Migration, Excel, Adoption &amp; Security)
                </div>
                <div className="divide-y divide-slate-800">
                  {SIMULATED_QA.map((item, idx) => {
                    const open = openQaIdx === idx;
                    return (
                      <div key={item.q} className="py-2.5">
                        <button
                          type="button"
                          onClick={() => setOpenQaIdx(open ? null : idx)}
                          className="w-full flex items-center justify-between gap-3 text-left font-semibold text-slate-100 hover:text-emerald-300 cursor-pointer"
                        >
                          <span>{item.q}</span>
                          {open ? (
                            <ChevronUp className="w-4 h-4 text-emerald-400 shrink-0" />
                          ) : (
                            <ChevronDown className="w-4 h-4 text-slate-500 shrink-0" />
                          )}
                        </button>
                        {open && <p className="mt-2 text-slate-400 leading-relaxed pr-4">{item.a}</p>}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Right 4 Cols: Timed Offer Stack + 1-Page PDF + Live Q&A Box */}
            <div className="lg:col-span-4 space-y-4 text-xs lg:sticky lg:top-20">
              {/* Custom Portfolio Sandbox / Free Excel Migration CTA */}
              <div
                className={`rounded-2xl p-5 space-y-4 border transition-all ${
                  offerUnlocked
                    ? 'bg-slate-900 border-emerald-400 shadow-xl shadow-emerald-950/60'
                    : 'bg-slate-900 border-slate-800'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span
                    className={`px-2 py-0.5 rounded border font-mono text-[10px] uppercase font-bold ${
                      offerUnlocked
                        ? 'bg-emerald-400 text-slate-950 border-emerald-400'
                        : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                    }`}
                  >
                    {offerUnlocked ? '★ Briefing Offer Unlocked' : 'Next Step · Free Sandbox'}
                  </span>
                  <Sparkles className="w-4 h-4 text-emerald-400" />
                </div>

                <div>
                  <div className="text-base font-bold text-white">
                    Book a 1-on-1 Deal Migration Demo (Free Excel Import)
                  </div>
                  <p className="text-slate-400 mt-1 leading-relaxed">
                    Send us <strong className="text-white">one active Excel pro forma or U.S. site address</strong> — we’ll import it into a private sandbox and walk your team through it live in 20 minutes.
                  </p>
                  <ul className="mt-2.5 space-y-1 text-[11px] text-slate-300">
                    <li>• <strong>Multi-Tenant SaaS:</strong> $500/mo Year-1 Founding Rate (5 slots)</li>
                    <li>• <strong>Private Single-Tenant:</strong> Your brand, domain &amp; isolated DB</li>
                    <li>• <strong>Unlimited Users:</strong> Zero per-seat fees · Soft-cost eligible</li>
                  </ul>
                </div>

                {bookingSent ? (
                  <div className="bg-emerald-500/15 border border-emerald-500/40 rounded-xl p-3.5 text-emerald-200 space-y-1">
                    <div className="font-bold flex items-center gap-1.5">
                      <CheckCircle2 className="w-4 h-4 text-emerald-400" /> Custom Sandbox Requested!
                    </div>
                    <p className="text-[11px]">
                      Your request is logged at priority status. Darnell (<span className="font-mono">dealcycle702@gmail.com</span>) will reach out with your 20-min live migration link.
                    </p>
                  </div>
                ) : (
                  <form onSubmit={handleBookSandbox} className="space-y-2.5">
                    <input
                      value={bookingNotes}
                      onChange={(e) => setBookingNotes(e.target.value)}
                      placeholder="Optional: site city/state or 'Private Single-Tenant'"
                      className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-200"
                    />
                    <button
                      type="submit"
                      className="w-full py-2.5 rounded-xl bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <ShieldCheck className="w-4 h-4" /> Book Free Deal Migration Sandbox
                    </button>
                  </form>
                )}

                <a
                  href={CHECKLIST_PDF}
                  download="DealCycle_Tech_Stack_Audit_Checklist.pdf"
                  className="w-full py-2 rounded-lg bg-slate-950 hover:bg-slate-800 border border-slate-700 text-slate-200 font-semibold flex items-center justify-center gap-1.5"
                >
                  <FileDown className="w-3.5 h-3.5 text-emerald-400" /> Download 1-Page Tech Stack Audit PDF
                </a>

                <button
                  type="button"
                  onClick={onEnterPlatform}
                  className="w-full py-2 rounded-lg bg-slate-950 hover:bg-slate-800 border border-slate-800 text-slate-300 font-medium flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  Enter Live Platform (Passcode) <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>

              {/* Real Live Q&A Capture Box */}
              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-3">
                <div className="font-bold text-white flex items-center gap-1.5">
                  <Users className="w-4 h-4 text-emerald-400" /> Ask the Host a Question
                </div>
                <form onSubmit={handleSubmitQuestion} className="space-y-2.5">
                  <textarea
                    required
                    rows={3}
                    value={qaText}
                    onChange={(e) => setQaText(e.target.value)}
                    placeholder="Ask about your state QAP, Excel pro forma import, QuickBooks/Yardi CSV, or single-tenant branding..."
                    className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-200"
                  />
                  <button
                    type="submit"
                    className="w-full py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-white font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Send className="w-3.5 h-3.5 text-emerald-400" /> Submit Timestamped Question
                  </button>
                </form>
                {qaSent && (
                  <div className="text-emerald-300 text-[11px] font-semibold">
                    ✓ Question logged at {fmtMmSs(currentSec)} — we’ll reply directly to your email.
                  </div>
                )}
              </div>
            </div>
          </div>
        </main>
      )}
    </div>
  );
};
