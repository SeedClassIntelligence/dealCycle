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
  ClipboardCheck,
  Check,
  Target,
  Mail,
  Zap,
  PauseCircle,
} from 'lucide-react';
import { devosApi } from '../utils/devosApi';
import { BRAND } from '../config/brandConfig';
import chaptersManifest from '../config/webinarChapters.json';
import {
  AUDIT_CHECK_ITEMS,
  AUDIT_PILLARS,
  CURRENT_TOOL_OPTIONS,
  PIPELINE_SIZE_OPTIONS,
  PRIMARY_BOTTLENECK_OPTIONS,
  classifyAuditRiskTier,
  recommendChapterForAudit,
} from '../config/webinarAuditChecklist';

export type WebinarMode = 'live' | 'replay' | 'highlight';

interface Props {
  mode?: WebinarMode;
  initialToken?: string;
  onBackHome: () => void;
  onEnterPlatform: () => void;
}

const VIDEO_CACHE_VER = 'v=02b18ae';
const CHECKLIST_PDF = '/DealCycle_Tech_Stack_Audit_Checklist.pdf';
const PREVIEW_MP4 = `/dealcycle-preview-60s.mp4?${VIDEO_CACHE_VER}`;
const HIGHLIGHT_MP4 = `/dealcycle-highlight-4m.mp4?${VIDEO_CACHE_VER}`;
const FULL_BRIEFING_MP4 = `/dealcycle-executive-briefing.mp4?${VIDEO_CACHE_VER}`;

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

function formatExecutiveStatus(segment?: string, pct?: number): string {
  if (segment === 'BOOKED_SANDBOX') return 'Sandbox Booked';
  if (segment === 'WATCHED_75_PLUS' || (pct ?? 0) >= 75) return 'Briefing Offer Unlocked';
  return 'Briefing Active';
}

const SANDBOX_FOCUS_OPTIONS = [
  'Import 1 Excel (.xlsx) Pro Forma',
  'Screen 1 Live U.S. Site Address',
  'Private Single-Tenant Architecture Review',
] as const;

const PREFERRED_WINDOW_OPTIONS = [
  'This Week (Morning)',
  'This Week (Afternoon)',
  'Next Week',
] as const;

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
  const [completedAudit, setCompletedAudit] = useState<any | null>(null);
  const [step, setStep] = useState<'register' | 'audit' | 'room'>(() => {
    if (initialMode === 'highlight') return 'room';
    if (initialToken) {
      try {
        if (localStorage.getItem(`dealcycle_webinar_audit_done_${initialToken}`) === '1') {
          return 'room';
        }
      } catch {
        // ignore
      }
      return 'audit';
    }
    return 'register';
  });
  const inRoom = step === 'room';
  const [replayExpired, setReplayExpired] = useState(false);
  const [replaySecsLeft, setReplaySecsLeft] = useState<number>(48 * 3600);

  // Interactive Pre-Briefing Developer Tech Stack Audit (Step 2 — auto-unlocks room)
  const [auditPipeline, setAuditPipeline] = useState<string>('3–5 active deals');
  const [auditBottleneck, setAuditBottleneck] = useState<string>('');
  const [auditTools, setAuditTools] = useState<string[]>(['Excel / Google Sheets', 'Outlook / Gmail']);
  const [auditGaps, setAuditGaps] = useState<string[]>([]);
  const [confirmZeroGaps, setConfirmZeroGaps] = useState<boolean>(false);
  const [auditPainNote, setAuditPainNote] = useState<string>('');
  const [auditSubmitting, setAuditSubmitting] = useState<boolean>(false);
  const [auditError, setAuditError] = useState<string>('');

  // Just-in-Time (15-min) countdown clock
  const [jitTarget, setJitTarget] = useState<Date>(() => getNextQuarterHour());
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [joinTiming, setJoinTiming] = useState<'now' | 'jit'>('now');

  // Registration form
  const [regName, setRegName] = useState('');
  const [regOrg, setRegOrg] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regRole, setRegRole] = useState('Managing Partner / Principal');
  const [regInterest, setRegInterest] = useState('Multi-Tenant SaaS (Yr-1 Founding $990/mo — 40% Off Growth)');
  const [submitting, setSubmitting] = useState(false);
  const [regError, setRegError] = useState('');
  const [copiedNotice, setCopiedNotice] = useState('');

  // Video player & watch-time tracking
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const sandboxCardRef = useRef<HTMLDivElement | null>(null);
  const [currentSec, setCurrentSec] = useState(0);
  const [durationSec, setDurationSec] = useState(chaptersManifest.totalDurationSeconds || 1372);
  const [maxPct, setMaxPct] = useState(0);
  const [isPausedRecovery, setIsPausedRecovery] = useState(false);
  const lastReportedRef = useRef(0);

  // Q&A + Sandbox booking
  const [openQaIdx, setOpenQaIdx] = useState<number | null>(0);
  const [qaText, setQaText] = useState('');
  const [qaSent, setQaSent] = useState(false);
  const [sandboxFocus, setSandboxFocus] = useState<string>(SANDBOX_FOCUS_OPTIONS[0]);
  const [preferredWindow, setPreferredWindow] = useState<string>(PREFERRED_WINDOW_OPTIONS[0]);
  const [bookingNotes, setBookingNotes] = useState('');
  const [bookingSent, setBookingSent] = useState(false);
  const [bookingSubmitting, setBookingSubmitting] = useState(false);
  const [bookingRefId, setBookingRefId] = useState('');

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

  // Hydrate existing token session & pre-audit status from PostgreSQL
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
        if (res.auditCompleted || res.audit || res.registrant?.audit_completed_at) {
          setCompletedAudit(
            res.audit || {
              gap_count: res.registrant?.audit_gap_count ?? 0,
              risk_tier: res.registrant?.audit_risk_tier || 'FRANKENSTEIN_CREEP',
              primary_bottleneck: res.registrant?.primary_bottleneck || '',
              recommended_chapter_key: recommendChapterForAudit(res.registrant?.primary_bottleneck || '', []),
            }
          );
          try {
            localStorage.setItem(`dealcycle_webinar_audit_done_${token}`, '1');
          } catch {
            // ignore
          }
          if (initialToken) setStep('room');
        } else if (initialToken && viewMode !== 'highlight') {
          setStep('audit');
        }
      })
      .catch(() => {});
  }, [token, initialToken, viewMode]);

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
      setStep('audit');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err: any) {
      setRegError(err?.message || 'Registration could not reach the server — continuing to your quick pre-briefing audit.');
      setViewMode('live');
      setStep('audit');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } finally {
      setSubmitting(false);
    }
  };

  const toggleAuditGap = (id: string) => {
    setAuditGaps((prev) => {
      const next = prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id];
      if (next.length > 0) setConfirmZeroGaps(false);
      return next;
    });
    if (auditError) setAuditError('');
  };

  const toggleAuditTool = (tool: string) => {
    setAuditTools((prev) => (prev.includes(tool) ? prev.filter((x) => x !== tool) : [...prev, tool]));
  };

  const togglePillarAllGaps = (pillarId: string) => {
    const ids = AUDIT_CHECK_ITEMS.filter((i) => i.pillar === pillarId).map((i) => i.id);
    setAuditGaps((prev) => {
      const allChecked = ids.every((id) => prev.includes(id));
      const next = allChecked
        ? prev.filter((id) => !ids.includes(id))
        : Array.from(new Set([...prev, ...ids]));
      if (next.length > 0) setConfirmZeroGaps(false);
      return next;
    });
    if (auditError) setAuditError('');
  };

  const submitAuditInternal = async (allowFastPass = false) => {
    if (!auditBottleneck) {
      setAuditError('Please select your #1 bottleneck so we can tailor your briefing entry.');
      return;
    }
    if (!allowFastPass && auditGaps.length === 0 && !confirmZeroGaps) {
      setAuditError('Check at least one gap below, use Fast-Pass, or confirm all 15 safeguards are already automated.');
      return;
    }
    setAuditSubmitting(true);
    setAuditError('');
    const recChapterKey = recommendChapterForAudit(auditBottleneck, auditGaps);
    const localFallback = {
      pipeline_size: auditPipeline,
      primary_bottleneck: auditBottleneck,
      current_tools: auditTools,
      checked_gaps: auditGaps,
      gap_count: auditGaps.length,
      risk_tier: classifyAuditRiskTier(auditGaps.length).code,
      biggest_pain_note: auditPainNote.trim() || null,
      recommended_chapter_key: recChapterKey,
    };
    try {
      const res = await devosApi.submitWebinarAudit({
        token: token || undefined,
        fullName: registrant?.full_name || regName.trim() || undefined,
        organizationName: registrant?.organization_name || regOrg.trim() || undefined,
        email: registrant?.email || regEmail.trim() || undefined,
        pipelineSize: auditPipeline,
        primaryBottleneck: auditBottleneck,
        currentTools: auditTools,
        checkedGaps: auditGaps,
        biggestPainNote: auditPainNote.trim() || undefined,
        recommendedChapterKey: recChapterKey,
      });
      setCompletedAudit(res?.audit || localFallback);
      if (res?.registrant) setRegistrant(res.registrant);
    } catch {
      // Never lock out a verified prospect if the local API tunnel momentarily blips
      setCompletedAudit(localFallback);
    } finally {
      if (token) {
        try {
          localStorage.setItem(`dealcycle_webinar_audit_done_${token}`, '1');
        } catch {
          // ignore
        }
      }
      setAuditSubmitting(false);
      setStep('room');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleCompleteAudit = async (e: React.FormEvent) => {
    e.preventDefault();
    await submitAuditInternal(false);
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
    setBookingSubmitting(true);
    try {
      const res = await devosApi.bookWebinarSandbox({
        token: token || undefined,
        fullName: registrant?.full_name || regName || 'Executive Prospect',
        organizationName: registrant?.organization_name || regOrg || 'Development Firm',
        email: registrant?.email || regEmail || 'prospect@dealcycle.co',
        deploymentInterest: regInterest || registrant?.deployment_interest,
        sandboxFocus,
        preferredWindow,
        notes: bookingNotes.trim() || undefined,
      });
      if (res?.registrant) setRegistrant(res.registrant);
      if (res?.requestId) setBookingRefId(res.requestId);
    } catch {
      // ignore
    } finally {
      setBookingSubmitting(false);
      setBookingSent(true);
    }
  };

  const scrollToSandboxBooking = () => {
    sandboxCardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  const liveAuditTier = classifyAuditRiskTier(auditGaps.length);
  const estHoursLow = Math.max(4, auditGaps.length * 3);
  const estHoursHigh = Math.max(8, auditGaps.length * 5);
  const estAnnualCarryExposure = auditGaps.length >= 9 ? '$250k–$600k+' : auditGaps.length >= 4 ? '$100k–$300k' : '$40k–$100k';
  const completedAuditTier = completedAudit ? classifyAuditRiskTier(Number(completedAudit.gap_count || 0)) : null;
  const recommendedChapter = useMemo(() => {
    const key = completedAudit?.recommended_chapter_key;
    if (!key) return null;
    return chapters.find((c) => c.key === key) || null;
  }, [chapters, completedAudit]);

  const jitSecsLeft = Math.max(0, Math.floor((jitTarget.getTime() - nowMs) / 1000));
  const jitLabel = jitTarget.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  const offerUnlocked = currentSec >= 1067 || maxPct >= 75 || viewMode === 'highlight';
  const inOfferZone = currentSec >= 1154 || maxPct >= 84;
  const inMidDropoffZone = viewMode !== 'highlight' && currentSec >= 788 && currentSec < 1067;

  const prepMailtoHref = useMemo(() => {
    const org = registrant?.organization_name || regOrg || 'Our Firm';
    const subj = encodeURIComponent(`DealCycle Sandbox Prep (${bookingRefId || 'Priority'}) — ${org}`);
    const body = encodeURIComponent(
      `Hi Darnell,\n\nWe just requested a Free 20-Min Deal Migration Sandbox for ${org}.\n\n• Focus: ${sandboxFocus}\n• Preferred Window: ${preferredWindow}\n• Deployment Track: ${regInterest}\n\nAttached is one active Excel (.xlsx) pro forma (or property address below) to load into our private sandbox:\n\nSite / Deal Name: \nTwo times that work this week:\n1. \n2. \n`
    );
    return `mailto:${BRAND.supportEmail}?subject=${subj}&body=${body}`;
  }, [registrant, regOrg, bookingRefId, sandboxFocus, preferredWindow, regInterest]);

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
              className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-300 hover:text-white font-medium cursor-pointer"
            >
              Member Sign-In
            </button>
          </div>
        </div>
      </header>

      {step === 'register' ? (
        /* ═══════════════════════════════════════════════════════════════ */
        /* STEP 1: HIGH-CONVERTING REGISTRATION + 71s REAL-UI PREVIEW     */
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
                Built for Managing Partners, VPs of Development, Acquisitions Directors, and Nonprofit CDCs. See how to replace disconnected Excel models, email chains, DocuSign folders, and static lender reports with one unified PostgreSQL 18 operating system —{' '}
                <strong className="text-emerald-300">without disrupting QuickBooks, Yardi, or your existing field tools.</strong>
              </p>

              {/* 4-Metric Executive Proof Strip */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
                <div className="bg-slate-900/90 border border-slate-800 rounded-xl px-3 py-2">
                  <div className="font-mono font-bold text-emerald-400">22:53 HD</div>
                  <div className="text-slate-400">Live UI · Zero Slides</div>
                </div>
                <div className="bg-slate-900/90 border border-slate-800 rounded-xl px-3 py-2">
                  <div className="font-mono font-bold text-white">4% / 9% / Twin</div>
                  <div className="text-slate-400">Dual-Panel QAP Checks</div>
                </div>
                <div className="bg-slate-900/90 border border-slate-800 rounded-xl px-3 py-2">
                  <div className="font-mono font-bold text-emerald-400">$0 / Seat</div>
                  <div className="text-slate-400">Unlimited Partners</div>
                </div>
                <div className="bg-slate-900/90 border border-slate-800 rounded-xl px-3 py-2">
                  <div className="font-mono font-bold text-white">Free Import</div>
                  <div className="text-slate-400">1 Active Excel Deal</div>
                </div>
              </div>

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
                  <span className="font-semibold text-slate-200">71-Second Live UI Preview · Narrated Platform Walkthrough</span>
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
                  Step 1: Reserve your seat. Step 2: Complete our quick 45-second Tech Stack Audit to <strong className="text-slate-200">automatically unlock</strong> your tailored briefing room, <code className="text-slate-300">.ics</code> calendar invite, 48-hour replay, and Audit PDF.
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
                  <option>Nonprofit / CDC Executive Director</option>
                  <option>Housing Authority / Workforce Partner</option>
                  <option>Development / Project Manager</option>
                  <option>CFO / Controller / Asset Manager</option>
                  <option>Lender / Syndicator / CPA</option>
                </select>
                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-3.5 rounded-xl bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-bold text-sm flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  <Play className="w-4 h-4" />
                  {submitting ? 'Reserving Your Seat…' : 'Unlock Briefing & Get My Risk Score →'}
                </button>
                <div className="text-[10px] text-center text-slate-500">
                  Zero sales pressure · No credit card · Includes free 1-deal Excel migration offer at the end
                </div>
              </form>

              <div className="pt-3 border-t border-slate-800 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
                <span className="flex items-center gap-1.5">
                  <Lock className="w-3.5 h-3.5 text-emerald-400" /> Instant access · 48-hr replay
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setViewMode('highlight');
                    setStep('room');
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
                setStep('register');
              }}
              className="px-5 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-white font-semibold text-xs cursor-pointer"
            >
              Re-Register for Next Session
            </button>
          </div>
        </main>
      ) : step === 'audit' ? (
        /* ═══════════════════════════════════════════════════════════════ */
        /* STEP 2: AUTOMATED PRE-BRIEFING DEVELOPER TECH STACK AUDIT GATE */
        /* Completing this form persists pain points & auto-enters room   */
        /* ═══════════════════════════════════════════════════════════════ */
        <main className="flex-1 max-w-5xl w-full mx-auto px-4 sm:px-6 py-8 space-y-6">
          {/* 3-Step Funnel Progress Strip */}
          <div className="grid grid-cols-3 gap-2 text-[11px] font-mono">
            <div className="px-3 py-2 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span className="truncate">1. Seat Reserved</span>
            </div>
            <div className="px-3 py-2 rounded-xl bg-emerald-400 text-slate-950 font-bold flex items-center gap-2 shadow-lg shadow-emerald-950/50">
              <ClipboardCheck className="w-4 h-4 shrink-0" />
              <span className="truncate">2. 45-Sec Pre-Audit</span>
            </div>
            <div className="px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-slate-400 flex items-center gap-2">
              <Play className="w-4 h-4 shrink-0" />
              <span className="truncate">3. Auto-Enter Briefing</span>
            </div>
          </div>

          {regError && (
            <div className="bg-amber-500/10 border border-amber-500/30 rounded-xl px-4 py-2.5 text-xs text-amber-200">
              {regError}
            </div>
          )}

          {/* Header + Live Score Card */}
          <div className="bg-slate-900 border border-emerald-500/35 rounded-2xl p-6 flex flex-col md:flex-row md:items-center justify-between gap-5">
            <div className="space-y-1.5 max-w-2xl">
              <div className="text-[10px] font-mono uppercase tracking-widest text-emerald-400 font-bold">
                Automated Pre-Briefing Check{registrant?.organization_name ? ` · ${registrant.organization_name}` : ''}
              </div>
              <h1 className="text-2xl font-bold text-white tracking-tight">
                Development Tech Stack Pre-Audit (Auto-Unlocks Your Room)
              </h1>
              <p className="text-xs text-slate-300 leading-relaxed">
                Complete this quick checklist before joining the Executive Briefing. The instant you submit, your room opens automatically with your score saved and the live workflow demo that matches your #1 bottleneck highlighted.
              </p>
            </div>

            <div className="bg-slate-950 border border-slate-800 rounded-xl p-4 min-w-[235px] text-center space-y-1.5 shrink-0">
              <div className="text-[10px] font-mono uppercase tracking-wider text-slate-400">Live Exposure Score</div>
              <div className="text-3xl font-extrabold font-mono text-white">
                {auditGaps.length} <span className="text-base text-slate-500">/ 15</span>
              </div>
              <span className={`inline-block px-2.5 py-0.5 rounded-full border text-[10px] font-mono font-bold ${liveAuditTier.badgeClass}`}>
                {liveAuditTier.label}
              </span>
              {auditGaps.length > 0 && (
                <div className="pt-1.5 mt-1 border-t border-slate-800 text-[10px] font-mono text-slate-300 space-y-0.5">
                  <div>Est. Drag: <strong className="text-amber-300">~{estHoursLow}–{estHoursHigh} hrs/mo</strong></div>
                  <div>Carry Exposure: <strong className="text-rose-300">{estAnnualCarryExposure}/yr</strong></div>
                </div>
              )}
            </div>
          </div>

          <form onSubmit={handleCompleteAudit} className="space-y-5">
            {/* Part A: Snapshot Context */}
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-5 text-xs">
              <div className="space-y-2">
                <div className="font-bold text-white flex items-center justify-between">
                  <span>A1. How many active deals are currently in your pipeline?</span>
                  <span className="text-[10px] font-mono text-emerald-400">Required</span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {PIPELINE_SIZE_OPTIONS.map((opt) => (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => setAuditPipeline(opt)}
                      className={`px-3 py-2 rounded-lg border font-semibold cursor-pointer transition-colors ${
                        auditPipeline === opt
                          ? 'bg-emerald-400 text-slate-950 border-emerald-400'
                          : 'bg-slate-950 text-slate-300 border-slate-800 hover:border-slate-600'
                      }`}
                    >
                      {opt}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <div className="font-bold text-white flex items-center justify-between">
                  <span>A2. What is your #1 operational bottleneck right now?</span>
                  <span className="text-[10px] font-mono text-amber-300">Required — picks your demo focus</span>
                </div>
                <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2">
                  {PRIMARY_BOTTLENECK_OPTIONS.map((opt) => {
                    const selected = auditBottleneck === opt.label;
                    return (
                      <button
                        key={opt.label}
                        type="button"
                        onClick={() => {
                          setAuditBottleneck(opt.label);
                          if (auditError) setAuditError('');
                        }}
                        className={`px-3 py-2.5 rounded-xl border text-left font-semibold cursor-pointer transition-colors flex items-center gap-2 ${
                          selected
                            ? 'bg-emerald-500/20 border-emerald-400 text-white'
                            : 'bg-slate-950 border-slate-800 text-slate-300 hover:border-slate-600'
                        }`}
                      >
                        <span
                          className={`w-4 h-4 rounded-full border flex items-center justify-center shrink-0 ${
                            selected ? 'bg-emerald-400 border-emerald-400 text-slate-950' : 'border-slate-600'
                          }`}
                        >
                          {selected && <Check className="w-3 h-3 stroke-[3]" />}
                        </span>
                        <span className="leading-snug">{opt.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2">
                <div className="font-bold text-white flex items-center justify-between">
                  <span>A3. Which tools are you currently stitching together?</span>
                  <span className="text-[10px] font-mono text-slate-400">Select all that apply</span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {CURRENT_TOOL_OPTIONS.map((tool) => {
                    const active = auditTools.includes(tool);
                    return (
                      <button
                        key={tool}
                        type="button"
                        onClick={() => toggleAuditTool(tool)}
                        className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-medium cursor-pointer transition-colors ${
                          active
                            ? 'bg-sky-500/20 border-sky-400 text-sky-200'
                            : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-slate-200 hover:border-slate-700'
                        }`}
                      >
                        {active ? '✓ ' : '+ '}
                        {tool}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Fast-Pass Bar for Time-Crunched Executives once #1 Bottleneck is selected */}
            {auditBottleneck && (
              <div className="bg-emerald-500/10 border border-emerald-500/30 rounded-xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="text-emerald-200">
                  <strong className="text-white">#1 Focus locked:</strong> {auditBottleneck} — check your blind spots below for a full score, or jump right in now.
                </span>
                <button
                  type="button"
                  disabled={auditSubmitting}
                  onClick={() => submitAuditInternal(true)}
                  className="px-3.5 py-1.5 rounded-lg bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-bold text-[11px] inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                >
                  <Zap className="w-3.5 h-3.5" /> Fast-Pass Straight to Briefing →
                </button>
              </div>
            )}

            {/* Part B: 15 Blind-Spot Checks across the 3 PDF Pillars */}
            <div className="space-y-4">
              {AUDIT_PILLARS.map((pillar) => {
                const items = AUDIT_CHECK_ITEMS.filter((i) => i.pillar === pillar.id);
                const pillarHits = items.filter((i) => auditGaps.includes(i.id)).length;
                const allSelected = pillarHits === items.length;
                return (
                  <div key={pillar.id} className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden">
                    <div className="px-5 py-3 bg-slate-950 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="text-xs font-bold text-white uppercase tracking-wide">
                          {pillar.number}. {pillar.title}
                        </div>
                        <div className="text-[11px] text-slate-400">{pillar.subtitle}</div>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => togglePillarAllGaps(pillar.id)}
                          className="text-[10px] font-mono px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 cursor-pointer"
                        >
                          {allSelected ? 'Clear Pillar' : 'Flag All 5'}
                        </button>
                        <span className="font-mono text-[11px] px-2.5 py-0.5 rounded-full bg-slate-900 border border-slate-700 text-emerald-300 font-bold">
                          {pillarHits} / 5 checked
                        </span>
                      </div>
                    </div>
                    <div className="grid md:grid-cols-2 divide-y md:divide-y-0 md:gap-px bg-slate-800/70">
                      {items.map((item) => {
                        const checked = auditGaps.includes(item.id);
                        return (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => toggleAuditGap(item.id)}
                            className={`w-full px-4 py-3 text-left flex items-start gap-2.5 text-xs cursor-pointer transition-colors ${
                              checked ? 'bg-rose-950/50 hover:bg-rose-950/70' : 'bg-slate-900 hover:bg-slate-800/70'
                            }`}
                          >
                            <span
                              className={`w-4 h-4 mt-0.5 rounded border flex items-center justify-center shrink-0 transition-colors ${
                                checked
                                  ? 'bg-rose-500 border-rose-400 text-white'
                                  : 'bg-slate-950 border-slate-600'
                              }`}
                            >
                              {checked && <Check className="w-3 h-3 stroke-[3]" />}
                            </span>
                            <div className="flex-1 space-y-0.5">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="font-bold text-white">{item.title}</span>
                                <span className="text-[10px] font-mono text-rose-300 bg-rose-500/10 border border-rose-500/25 px-1.5 rounded">
                                  {item.riskTag}
                                </span>
                              </div>
                              <p className="text-[11px] text-slate-300 leading-snug">{item.prompt}</p>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Part C: Optional Free-Text Pain Point + Auto-Unlock Submit */}
            <div className="bg-slate-900 border border-emerald-500/35 rounded-2xl p-5 space-y-4 text-xs">
              <div className="space-y-1.5">
                <label className="font-bold text-white block">
                  C. Optional — What single deal delay, cost surprise, or spreadsheet headache would you eliminate first?
                </label>
                <textarea
                  rows={2}
                  value={auditPainNote}
                  onChange={(e) => setAuditPainNote(e.target.value)}
                  placeholder="e.g. Architect held up city permit corrections for 4 months with no SLA; or Excel pro forma v7 didn't match our lender draw budget..."
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-slate-100"
                />
              </div>

              {auditGaps.length === 0 && (
                <label className="flex items-center gap-2.5 text-slate-300 bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={confirmZeroGaps}
                    onChange={(e) => {
                      setConfirmZeroGaps(e.target.checked);
                      if (auditError) setAuditError('');
                    }}
                    className="accent-emerald-400 w-4 h-4"
                  />
                  <span>None of the 15 blind spots above apply — our stack already automates all of them (continue with 0/15).</span>
                </label>
              )}

              {auditError && (
                <div className="bg-rose-500/10 border border-rose-500/30 rounded-xl px-3.5 py-2.5 text-rose-200 font-medium">
                  {auditError}
                </div>
              )}

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
                <div className="text-[11px] text-slate-400">
                  <strong className="text-slate-200">{liveAuditTier.label}:</strong> {liveAuditTier.summary}
                </div>
                <button
                  type="submit"
                  disabled={auditSubmitting}
                  className="px-6 py-3.5 rounded-xl bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-bold text-sm inline-flex items-center justify-center gap-2 shrink-0 cursor-pointer disabled:opacity-50"
                >
                  <Play className="w-4 h-4" />
                  {auditSubmitting ? 'Unlocking Briefing Room…' : 'Complete Audit & Enter Briefing →'}
                </button>
              </div>
            </div>
          </form>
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
                  {registrant.organization_name} · {Math.round(maxPct)}% watched · {formatExecutiveStatus(registrant.segment, maxPct)}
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
                  onClick={() => {
                    setViewMode('live');
                    if (!completedAudit) {
                      setStep(token ? 'audit' : 'register');
                    }
                  }}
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

          {/* Personalized Pre-Audit Summary & Recommended Chapter Jump */}
          {completedAudit && completedAuditTier && viewMode !== 'highlight' && (
            <div className="bg-emerald-500/10 border border-emerald-500/35 rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="flex flex-wrap items-center gap-2.5">
                <Target className="w-4 h-4 text-emerald-400 shrink-0" />
                <span className="font-bold text-white">Pre-Audit Saved:</span>
                <span className={`px-2 py-0.5 rounded border font-mono text-[10px] font-bold ${completedAuditTier.badgeClass}`}>
                  {completedAudit.gap_count ?? 0}/15 Gaps · {completedAuditTier.label}
                </span>
                {completedAudit.primary_bottleneck && (
                  <span className="text-slate-300">
                    #1 Focus: <strong className="text-emerald-200">{completedAudit.primary_bottleneck}</strong>
                  </span>
                )}
              </div>
              {recommendedChapter && (
                <button
                  type="button"
                  onClick={() => handleSeekChapter(recommendedChapter.startSeconds)}
                  className="px-3 py-1.5 rounded-lg bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-bold text-[11px] inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Play className="w-3 h-3" /> Jump to {recommendedChapter.label} ({fmtMmSs(recommendedChapter.startSeconds)})
                </button>
              )}
            </div>
          )}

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
                  onPlay={() => setIsPausedRecovery(false)}
                  onTimeUpdate={handleTimeUpdate}
                  onPause={() => {
                    if (videoRef.current && (videoRef.current.currentTime || 0) >= 30 && !videoRef.current.ended) {
                      setIsPausedRecovery(true);
                    }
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
                    setIsPausedRecovery(false);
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

                {/* Live Chapter-Synced Retention Checkpoint & 19:14–22:53 Offer Takeover Bar */}
                {viewMode !== 'highlight' && (
                  inOfferZone ? (
                    <div className="px-4 py-3 bg-emerald-500/15 border-t border-emerald-500/40 flex flex-wrap items-center justify-between gap-3 text-xs">
                      <div className="flex items-center gap-2 text-emerald-100">
                        <Sparkles className="w-4 h-4 text-emerald-400 shrink-0" />
                        <span>
                          <strong className="text-white">Offer Unlocked:</strong> Free 1-Deal Excel Migration Sandbox + 5 Year-1 Founding Partner Slots (<strong className="text-emerald-300">$990/mo Growth · 40% off</strong>).
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={scrollToSandboxBooking}
                        className="px-3.5 py-1.5 rounded-lg bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-bold text-[11px] shrink-0 cursor-pointer"
                      >
                        {bookingSent ? '✓ Sandbox Reserved' : 'Claim Free Excel Import →'}
                      </button>
                    </div>
                  ) : inMidDropoffZone ? (
                    <div className="px-4 py-2.5 bg-amber-500/10 border-t border-amber-500/30 flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="text-amber-100">
                        <strong className="text-white">Up next at 17:47:</strong> Exact ROI math + the Free 1-Deal Excel Import &amp; Founding Partner offer (19:14).
                      </span>
                      <button
                        type="button"
                        onClick={() => handleSeekChapter(1067)}
                        className="px-3 py-1 rounded-lg bg-amber-400/20 hover:bg-amber-400/30 border border-amber-400/40 text-amber-200 font-bold text-[11px] shrink-0 cursor-pointer"
                      >
                        Skip Ahead to ROI &amp; Offer (17:47) →
                      </button>
                    </div>
                  ) : (
                    <div className="px-4 py-2 bg-slate-900/90 border-t border-slate-800/80 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
                      <span>
                        Tip: Stay through <strong className="text-slate-200">19:14</strong> to unlock your Founding Partner slot, or click any timestamped chapter below.
                      </span>
                      <button
                        type="button"
                        onClick={scrollToSandboxBooking}
                        className="text-emerald-400 hover:text-emerald-300 font-semibold cursor-pointer"
                      >
                        Ready to test 1 real deal now? →
                      </button>
                    </div>
                  )
                )}

                {/* Pause-State Drop-Off Recovery Bar */}
                {isPausedRecovery && !bookingSent && viewMode !== 'highlight' && (
                  <div className="px-4 py-2.5 bg-sky-500/10 border-t border-sky-500/30 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="text-sky-100 flex items-center gap-2">
                      <PauseCircle className="w-4 h-4 text-sky-400 shrink-0" />
                      <span>Pulled into a call? Save your spot or skip straight to a live test of your own deal.</span>
                    </span>
                    <div className="flex flex-wrap items-center gap-2 text-[11px]">
                      <button
                        type="button"
                        onClick={() => setViewMode('highlight')}
                        className="px-2.5 py-1 rounded-lg bg-slate-900 border border-slate-700 text-slate-200 hover:text-white font-semibold cursor-pointer"
                      >
                        9-Min Reel
                      </button>
                      <button
                        type="button"
                        onClick={scrollToSandboxBooking}
                        className="px-2.5 py-1 rounded-lg bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-bold cursor-pointer"
                      >
                        Book Free Excel Import
                      </button>
                    </div>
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
                ref={sandboxCardRef}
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
                    <li>• <strong>Yr-1 Founding Partner (5 slots):</strong> $990/mo Growth tier (40% off · up to 5 builds; renews $1,650/mo Yr 2)</li>
                    <li>• <strong>Standard Multi-Tenant:</strong> $950 (1–2) · $1,650 (3–5) · $2,750/mo (6–10) · 11+ Custom</li>
                    <li>• <strong>Verified 501(c)(3) / CDC:</strong> 30% off any full-platform tier ($0 as invited partner)</li>
                    <li>• <strong>Managed Single-Tenant:</strong> $35k setup ($25k Anchor) + $2.5k–$3k/mo · Internal use only</li>
                    <li>• <strong>Unlimited Users:</strong> Zero per-seat fees · Soft-cost eligible · Capped AI + BYOK</li>
                  </ul>
                </div>

                {bookingSent ? (
                  <div className="bg-emerald-500/15 border border-emerald-500/40 rounded-xl p-4 text-emerald-100 space-y-3">
                    <div className="font-bold flex items-center justify-between gap-2">
                      <span className="flex items-center gap-1.5">
                        <CheckCircle2 className="w-4 h-4 text-emerald-400" /> Custom Sandbox Reserved!
                      </span>
                      {bookingRefId && (
                        <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-slate-950/70 border border-emerald-500/30 text-emerald-300">
                          {bookingRefId}
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-emerald-200/90 leading-relaxed">
                      Logged at priority status ({sandboxFocus} · {preferredWindow}). Want us to pre-load your deal before we meet? Send 1 <code className="text-white">.xlsx</code> pro forma or site address directly to{' '}
                      <span className="font-mono text-white">{BRAND.supportEmail}</span> now:
                    </p>
                    <a
                      href={prepMailtoHref}
                      className="w-full py-2.5 px-3 rounded-lg bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-bold text-xs flex items-center justify-center gap-1.5"
                    >
                      <Mail className="w-3.5 h-3.5" /> Email Your Excel Pro Forma / Site Address Now →
                    </a>
                  </div>
                ) : (
                  <form onSubmit={handleBookSandbox} className="space-y-3">
                    <div className="space-y-1.5">
                      <div className="text-[10px] font-mono uppercase tracking-wider text-slate-400 font-bold">
                        1. What should we load free?
                      </div>
                      <div className="space-y-1">
                        {SANDBOX_FOCUS_OPTIONS.map((opt) => (
                          <button
                            key={opt}
                            type="button"
                            onClick={() => setSandboxFocus(opt)}
                            className={`w-full text-left px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold cursor-pointer transition-colors ${
                              sandboxFocus === opt
                                ? 'bg-emerald-500/20 border-emerald-400 text-white'
                                : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-slate-200'
                            }`}
                          >
                            {sandboxFocus === opt ? '✓ ' : '○ '}
                            {opt}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <div className="text-[10px] font-mono uppercase tracking-wider text-slate-400 font-bold">
                        2. Preferred 20-Min Window
                      </div>
                      <div className="grid grid-cols-3 gap-1.5">
                        {PREFERRED_WINDOW_OPTIONS.map((win) => (
                          <button
                            key={win}
                            type="button"
                            onClick={() => setPreferredWindow(win)}
                            className={`px-2 py-1.5 rounded-lg border text-[10px] font-semibold cursor-pointer transition-colors ${
                              preferredWindow === win
                                ? 'bg-sky-500/20 border-sky-400 text-sky-100'
                                : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-slate-200'
                            }`}
                          >
                            {win.replace('This Week ', '').replace('(', '').replace(')', '')}
                          </button>
                        ))}
                      </div>
                    </div>

                    <select
                      value={regInterest}
                      onChange={(e) => setRegInterest(e.target.value)}
                      className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-[11px] text-slate-200"
                    >
                      <option>Multi-Tenant SaaS (Yr-1 Founding $990/mo — 40% Off Growth)</option>
                      <option>Starter Plan (1–2 Builds · $950/mo)</option>
                      <option>Growth / Scale Plan (3–10 Builds · $1,650–$2,750/mo)</option>
                      <option>Verified 501(c)(3) Nonprofit / CDC (30% Off Full Platform)</option>
                      <option>Managed Private Single-Tenant ($35k Setup · $2.5k–$3k/mo)</option>
                      <option>Evaluating Options / 11+ Active Builds</option>
                    </select>

                    <input
                      value={bookingNotes}
                      onChange={(e) => setBookingNotes(e.target.value)}
                      placeholder="Optional: city/state, deal size, or QAP round"
                      className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-200"
                    />
                    <button
                      type="submit"
                      disabled={bookingSubmitting}
                      className="w-full py-2.5 rounded-xl bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      <ShieldCheck className="w-4 h-4" />
                      {bookingSubmitting ? 'Reserving Sandbox…' : 'Book Free Deal Migration Sandbox'}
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
                  className="w-full py-2 rounded-lg bg-slate-950 hover:bg-slate-800 border border-slate-800 text-slate-400 hover:text-slate-200 font-medium flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  Existing Member Sign-In <ArrowRight className="w-3.5 h-3.5" />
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
