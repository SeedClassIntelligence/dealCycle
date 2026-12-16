import React, { useState } from 'react';
import { MessageSquarePlus, X, Send, Bug, Lightbulb, Mail, CheckCircle2 } from 'lucide-react';
import { ActiveView } from './Navigation';
import { devosApi, DevosUser } from '../utils/devosApi';

interface Props {
  activeView: ActiveView;
  user: DevosUser | null;
}

const OWNER_EMAIL = 'development@dealcycle.co';

export const FeedbackWidget: React.FC<Props> = ({ activeView, user }) => {
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState<'TEAM_FEEDBACK' | 'BUG_REPORT'>('TEAM_FEEDBACK');
  const [priority, setPriority] = useState<'Normal' | 'High / Blocker' | 'Low'>('Normal');
  const [senderName, setSenderName] = useState(user?.name || '');
  const [senderEmail, setSenderEmail] = useState(user?.email && user.email !== 'preview@dealcycle.co' ? user.email : '');
  const [summary, setSummary] = useState('');
  const [details, setDetails] = useState('');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ saved: boolean; emailed: boolean; mailtoUrl: string } | null>(null);

  const pageLabel = activeView.replace('exec_', '').replace(/_/g, ' ');

  const buildMailtoUrl = (subj: string, bodyText: string) =>
    `mailto:${OWNER_EMAIL}?subject=${encodeURIComponent(subj)}&body=${encodeURIComponent(bodyText)}`;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!summary.trim() || !details.trim()) return;
    setBusy(true);

    const tag = kind === 'BUG_REPORT' ? 'BUG FIX' : 'SUGGESTION';
    const mailSubject = `[DealCycle ${tag} · ${priority}] ${summary.trim()}`;
    const mailBody = [
      `Type: ${tag}`,
      `Priority: ${priority}`,
      `Page: ${pageLabel}`,
      `From: ${senderName.trim() || 'Team Member'} (${senderEmail.trim() || 'no email provided'})`,
      '',
      `Summary: ${summary.trim()}`,
      '',
      `Details:\n${details.trim()}`,
    ].join('\n');
    const mailtoUrl = buildMailtoUrl(mailSubject, mailBody);

    let saved = false;
    let emailed = false;
    try {
      const res = await devosApi.submitPublicRequest({
        requestType: kind,
        organizationName: summary.trim(),
        contactName: senderName.trim() || 'Team Member',
        contactEmail: senderEmail.trim() || OWNER_EMAIL,
        roleOrSegment: `${pageLabel} · ${priority}`,
        notes: details.trim(),
        metadata: { activeView, priority, kind },
      });
      saved = Boolean(res?.request?.id);
      emailed = Boolean(res?.emailed);
    } catch {
      // Offline / static preview fallback — open direct pre-filled email to Darnell
      saved = false;
    }

    setResult({ saved, emailed, mailtoUrl });
    setBusy(false);

    // If backend wasn't reachable ("away"), trigger pre-filled email client directly
    if (!saved) {
      window.location.href = mailtoUrl;
    }
  };

  const resetForm = () => {
    setSummary('');
    setDetails('');
    setResult(null);
  };

  return (
    <>
      {!open && (
        <button
          onClick={() => setOpen(true)}
          className="fixed bottom-5 right-36 z-50 px-3.5 py-2.5 rounded-full bg-slate-900 hover:bg-slate-800 border border-amber-500/40 text-amber-300 hover:text-amber-200 font-bold text-xs shadow-2xl flex items-center gap-1.5 cursor-pointer transition-transform hover:scale-105"
          title="Submit a Suggestion or Bug Fix to Darnell"
        >
          <MessageSquarePlus className="w-3.5 h-3.5" />
          <span>Feedback / Bug</span>
        </button>
      )}

      {open && (
        <div className="fixed bottom-5 right-5 z-50 w-[370px] max-w-[calc(100vw-24px)] bg-slate-900 border border-amber-500/40 rounded-2xl shadow-2xl overflow-hidden text-xs">
          {/* Header */}
          <div className="px-4 py-3 bg-slate-950 border-b border-slate-800 flex items-center justify-between">
            <div>
              <div className="font-bold text-white flex items-center gap-1.5 text-sm">
                <MessageSquarePlus className="w-4 h-4 text-amber-400" />
                <span>Team Suggestions &amp; Bug Fixes</span>
              </div>
              <div className="text-[10px] text-slate-400 font-mono mt-0.5">
                Current Page: <span className="text-emerald-400">{pageLabel}</span> → {OWNER_EMAIL}
              </div>
            </div>
            <button
              onClick={() => setOpen(false)}
              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
              aria-label="Close Feedback Box"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {result ? (
            <div className="p-5 space-y-4">
              <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 flex items-start gap-2.5">
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <div className="font-bold text-white">
                    {result.saved ? 'Logged in DealCycle Queue!' : 'Ready to Email Darnell'}
                  </div>
                  <p className="text-[11px] text-slate-300 leading-relaxed">
                    {result.saved && result.emailed
                      ? `Saved to Master Admin queue and emailed directly to ${OWNER_EMAIL}.`
                      : result.saved
                      ? `Saved to Darnell's Master Admin queue in PostgreSQL. Click below if you also want to send a direct email copy to ${OWNER_EMAIL}.`
                      : `Live server is away — your pre-filled email to ${OWNER_EMAIL} is ready below.`}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                <a
                  href={result.mailtoUrl}
                  className="flex-1 py-2 px-3 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold flex items-center justify-center gap-1.5"
                >
                  <Mail className="w-3.5 h-3.5" /> Email {OWNER_EMAIL}
                </a>
                <button
                  type="button"
                  onClick={resetForm}
                  className="px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold cursor-pointer"
                >
                  Send Another
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="p-4 space-y-3">
              {/* Type Toggle */}
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setKind('TEAM_FEEDBACK')}
                  className={`py-2 rounded-lg font-semibold flex items-center justify-center gap-1.5 cursor-pointer border ${
                    kind === 'TEAM_FEEDBACK'
                      ? 'bg-emerald-400 text-slate-950 border-emerald-400'
                      : 'bg-slate-950 text-slate-300 border-slate-800'
                  }`}
                >
                  <Lightbulb className="w-3.5 h-3.5" /> Suggestion / Change
                </button>
                <button
                  type="button"
                  onClick={() => setKind('BUG_REPORT')}
                  className={`py-2 rounded-lg font-semibold flex items-center justify-center gap-1.5 cursor-pointer border ${
                    kind === 'BUG_REPORT'
                      ? 'bg-amber-400 text-slate-950 border-amber-400'
                      : 'bg-slate-950 text-slate-300 border-slate-800'
                  }`}
                >
                  <Bug className="w-3.5 h-3.5" /> Bug / Fix
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <input
                  value={senderName}
                  onChange={(e) => setSenderName(e.target.value)}
                  placeholder="Your Name"
                  className="bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-2 text-slate-200"
                />
                <input
                  type="email"
                  value={senderEmail}
                  onChange={(e) => setSenderEmail(e.target.value)}
                  placeholder="Your Email (optional)"
                  className="bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-2 text-slate-200"
                />
              </div>

              <div className="grid grid-cols-3 gap-2">
                <input
                  required
                  value={summary}
                  onChange={(e) => setSummary(e.target.value)}
                  placeholder={kind === 'BUG_REPORT' ? 'Short bug title…' : 'Short suggestion title…'}
                  className="col-span-2 bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-2 text-slate-200"
                />
                <select
                  value={priority}
                  onChange={(e) => setPriority(e.target.value as any)}
                  className="bg-slate-950 border border-slate-800 rounded-lg px-2 py-2 text-slate-200"
                >
                  <option>Normal</option>
                  <option>High / Blocker</option>
                  <option>Low</option>
                </select>
              </div>

              <textarea
                required
                rows={4}
                value={details}
                onChange={(e) => setDetails(e.target.value)}
                placeholder={
                  kind === 'BUG_REPORT'
                    ? 'What happened, and what did you expect to happen?'
                    : 'Describe the feature, tweak, or workflow improvement you want…'
                }
                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-2 text-slate-200"
              />

              <button
                type="submit"
                disabled={busy}
                className="w-full py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <Send className="w-3.5 h-3.5" />
                {busy ? 'Sending…' : 'Submit to Darnell'}
              </button>
            </form>
          )}
        </div>
      )}
    </>
  );
};
