import React, { useState } from 'react';
import { Building2, Lock, Mail, Eye, EyeOff, ShieldCheck, Send, CheckCircle2 } from 'lucide-react';
import { devosApi } from '../utils/devosApi';
import { BRAND } from '../config/brandConfig';

// SHA-256 digests of the default private preview passcodes (normalized uppercase, hyphens/spaces ignored).
// Server-side SITE_ACCESS_PASSCODE / KGDG_ACCESS_PASSCODE in backend/.env take precedence whenever API is reachable.
const FALLBACK_DEALCYCLE_PASSCODE_SHA256 = '667ea899f4ec37eed324aea005498638de9dca7cbaa99a5061093743cbb5f61e';
const FALLBACK_KGDG_PASSCODE_SHA256 = '24d3a11a0d383741de2fee9d1c7c045a905bcc7f0561bf1e5c7bce732a2d1271';
export const PASSCODE_SESSION_KEY =
  BRAND.id === 'kgdg'
    ? 'kgdg_private_passcode_unlocked_5710'
    : 'dealcycle_private_passcode_unlocked_849';

async function sha256Hex(input: string): Promise<string> {
  const bytes = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

interface Props {
  onUnlocked: () => void;
}

export const PrivateAccessGate: React.FC<Props> = ({ onUnlocked }) => {
  const [passcode, setPasscode] = useState('');
  const [showCode, setShowCode] = useState(false);
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState('');

  // Optional inline "Request a Passcode" form
  const [showRequestForm, setShowRequestForm] = useState(false);
  const [reqName, setReqName] = useState('');
  const [reqOrg, setReqOrg] = useState('');
  const [reqEmail, setReqEmail] = useState('');
  const [reqNote, setReqNote] = useState('');
  const [reqSent, setReqSent] = useState(false);

  const handleUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = passcode.trim().toUpperCase();
    if (!cleaned) {
      setError('Please enter your access passcode.');
      return;
    }
    setChecking(true);
    setError('');
    try {
      const res = await devosApi.verifyAccessPasscode(cleaned, BRAND.id);
      if (res?.valid) {
        sessionStorage.setItem(PASSCODE_SESSION_KEY, '1');
        onUnlocked();
        return;
      }
      setError('Invalid passcode. Contact Darnell at development@dealcycle.co to request access.');
    } catch (err: any) {
      // If backend explicitly rejected (401/400), respect it; if network/offline (static preview), verify SHA-256 locally
      if (err?.status === 401 || err?.status === 400) {
        setError(err.message || 'Invalid passcode. Contact Darnell at development@dealcycle.co to request access.');
      } else {
        try {
          const hex = await sha256Hex(cleaned.replace(/[\s-]+/g, ''));
          const expectedHex =
            BRAND.id === 'kgdg' ? FALLBACK_KGDG_PASSCODE_SHA256 : FALLBACK_DEALCYCLE_PASSCODE_SHA256;
          if (hex === expectedHex) {
            sessionStorage.setItem(PASSCODE_SESSION_KEY, '1');
            onUnlocked();
            return;
          }
          setError('Invalid passcode. Contact Darnell at development@dealcycle.co to request access.');
        } catch {
          setError('Could not verify passcode. Please contact Darnell at development@dealcycle.co.');
        }
      }
    } finally {
      setChecking(false);
    }
  };

  const handleRequestPasscode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reqEmail.trim()) return;
    try {
      await devosApi.submitPublicRequest({
        requestType: 'DEMO_ACCESS',
        organizationName: reqOrg.trim() || reqName.trim() || 'Private Preview Request',
        contactName: reqName.trim(),
        contactEmail: reqEmail.trim(),
        notes: `Passcode access request: ${reqNote.trim() || 'Requesting private partner preview passcode.'}`,
      });
    } catch {
      // Still show confirmation + direct email fallback if offline
    }
    setReqSent(true);
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-4">
      <div className="w-full max-w-md space-y-5">
        {/* Brand Header */}
        <div className="text-center space-y-2">
          <div className="inline-flex items-center gap-2.5 px-3 py-1.5 rounded-xl bg-slate-900 border border-slate-800">
            <div className="w-8 h-8 rounded-lg bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
              <Building2 className="w-4 h-4" />
            </div>
            <span className="font-bold text-white text-base tracking-tight">{BRAND.fullName}</span>
            <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
              {BRAND.badge}
            </span>
          </div>
          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-500/10 border border-amber-500/30 text-amber-300 text-[10px] font-mono uppercase tracking-wider">
            <Lock className="w-3 h-3" /> {BRAND.singleTenant ? 'Private Single-Tenant Workspace' : 'Private Partner Preview'}
          </div>
        </div>

        {/* Passcode Card */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-5 shadow-2xl">
          <div className="space-y-1">
            <h1 className="text-lg font-bold text-white">Enter Access Passcode</h1>
            <p className="text-xs text-slate-400 leading-relaxed">
              {BRAND.fullName} is private for authorized development team members, partners, lenders, and advisors. Enter your passcode below to unlock the platform.
            </p>
            {BRAND.singleTenant && (
              <p className="text-[10px] font-mono text-emerald-400/80 pt-1">
                {BRAND.licenseNotice}
              </p>
            )}
          </div>

          <form onSubmit={handleUnlock} className="space-y-3.5 text-xs">
            <div>
              <label className="block text-slate-400 mb-1.5 font-medium">
                {BRAND.id === 'kgdg' ? 'KG Development Group Access Code' : 'Partner Access Passcode'}
              </label>
              <div className="relative">
                <input
                  type={showCode ? 'text' : 'password'}
                  required
                  autoFocus
                  value={passcode}
                  onChange={(e) => {
                    setPasscode(e.target.value);
                    if (error) setError('');
                  }}
                  placeholder={BRAND.id === 'kgdg' ? 'Enter KGDG access code…' : 'Enter passcode…'}
                  className="w-full bg-slate-950 border border-slate-700 focus:border-emerald-400 rounded-xl px-3.5 py-2.5 pr-10 text-sm text-white font-mono tracking-wider focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowCode(!showCode)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white cursor-pointer"
                  title={showCode ? 'Hide passcode' : 'Show passcode'}
                >
                  {showCode ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {error && (
              <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs leading-relaxed">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={checking}
              className="w-full py-2.5 rounded-xl bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-bold text-xs flex items-center justify-center gap-2 cursor-pointer transition-colors disabled:opacity-50"
            >
              <ShieldCheck className="w-4 h-4" />
              {checking ? 'Verifying Passcode…' : `Unlock ${BRAND.name}`}
            </button>
          </form>

          {/* Direct Contact & Passcode Request */}
          <div className="pt-4 border-t border-slate-800 space-y-3 text-xs">
            <div className="bg-slate-950/80 border border-slate-800 rounded-xl p-3.5 space-y-1.5">
              <div className="text-[10px] font-mono uppercase tracking-wider text-emerald-400">
                Need a Passcode?
              </div>
              <p className="text-slate-300 leading-relaxed">
                Contact <strong className="text-white">Darnell</strong> directly at{' '}
                <a
                  href="mailto:development@dealcycle.co?subject=DealCycle%20Private%20Access%20Passcode%20Request"
                  className="text-emerald-400 hover:text-emerald-300 font-mono underline"
                >
                  development@dealcycle.co
                </a>{' '}
                to request partner access.
              </p>
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <a
                  href="mailto:development@dealcycle.co?subject=DealCycle%20Private%20Access%20Passcode%20Request"
                  className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold inline-flex items-center gap-1.5"
                >
                  <Mail className="w-3.5 h-3.5 text-emerald-400" /> Email Darnell
                </a>
                <button
                  type="button"
                  onClick={() => {
                    setShowRequestForm(!showRequestForm);
                    setReqSent(false);
                  }}
                  className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-emerald-300 font-semibold cursor-pointer"
                >
                  {showRequestForm ? 'Close Form' : 'Request Passcode Here'}
                </button>
              </div>
            </div>

            {showRequestForm && (
              reqSent ? (
                <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                  <div>
                    Request logged for <strong className="text-white">{reqEmail}</strong>. Darnell (<span className="font-mono">development@dealcycle.co</span>) will follow up with your access passcode.
                  </div>
                </div>
              ) : (
                <form onSubmit={handleRequestPasscode} className="bg-slate-950 border border-slate-800 rounded-xl p-3.5 space-y-2.5">
                  <input
                    required
                    value={reqName}
                    onChange={(e) => setReqName(e.target.value)}
                    placeholder="Your Full Name"
                    className="w-full bg-slate-900 border border-slate-800 rounded-lg px-3 py-2 text-slate-200"
                  />
                  <input
                    value={reqOrg}
                    onChange={(e) => setReqOrg(e.target.value)}
                    placeholder="Organization / Firm"
                    className="w-full bg-slate-900 border border-slate-800 rounded-lg px-3 py-2 text-slate-200"
                  />
                  <input
                    required
                    type="email"
                    value={reqEmail}
                    onChange={(e) => setReqEmail(e.target.value)}
                    placeholder="Your Email Address"
                    className="w-full bg-slate-900 border border-slate-800 rounded-lg px-3 py-2 text-slate-200"
                  />
                  <input
                    value={reqNote}
                    onChange={(e) => setReqNote(e.target.value)}
                    placeholder="Brief note (optional)"
                    className="w-full bg-slate-900 border border-slate-800 rounded-lg px-3 py-2 text-slate-200"
                  />
                  <button
                    type="submit"
                    className="w-full py-2 rounded-lg bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Send className="w-3.5 h-3.5" /> Submit Passcode Request
                  </button>
                </form>
              )
            )}
          </div>
        </div>

        <div className="text-center text-[10px] text-slate-600 font-mono">
          {BRAND.fullName} · {BRAND.tagline} · Private Access Controlled
        </div>
      </div>
    </div>
  );
};
