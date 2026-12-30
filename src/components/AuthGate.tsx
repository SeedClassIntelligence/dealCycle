import React, { useState } from 'react';
import { Building2, LogIn, UserPlus, ArrowLeft, ShieldCheck, CheckCircle2, AlertTriangle, Send } from 'lucide-react';
import { devosApi, loginLive, signupOrganizationLive, DevosUser } from '../utils/devosApi';
import { BRAND } from '../config/brandConfig';

interface AuthGateProps {
  initialInviteToken?: string;
  onAuthenticated: (user: DevosUser) => void;
  onBackToLanding: () => void;
}

export const AuthGate: React.FC<AuthGateProps> = ({
  initialInviteToken = '',
  onAuthenticated,
  onBackToLanding,
}) => {
  const [mode, setMode] = useState<'login' | 'signup' | 'accept_invite'>(
    initialInviteToken ? 'accept_invite' : 'login'
  );
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [inviteToken, setInviteToken] = useState(initialInviteToken);
  const [fullName, setFullName] = useState('');
  const [invitePassword, setInvitePassword] = useState('');

  // Self-Serve Organization Sign Up
  const [signupOrg, setSignupOrg] = useState('');
  const [signupName, setSignupName] = useState('');
  const [signupEmail, setSignupEmail] = useState('');
  const [signupPassword, setSignupPassword] = useState('');
  const [signupType, setSignupType] = useState('Real Estate Developer');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    setLoading(true);
    try {
      const res = await loginLive(email.trim(), password);
      onAuthenticated(res.user);
    } catch (err: any) {
      setError(err?.message || 'Invalid email or password.');
    } finally {
      setLoading(false);
    }
  };

  const handleAcceptInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    setLoading(true);
    try {
      await devosApi.acceptInvitation(inviteToken.trim(), invitePassword, fullName.trim());
      setSuccess('Account created and linked to your organization! Sign in below with your invited email and password.');
      setMode('login');
      setInvitePassword('');
    } catch (err: any) {
      setError(err?.message || 'Could not accept invitation token.');
    } finally {
      setLoading(false);
    }
  };

  const handleSignupOrg = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    setLoading(true);
    try {
      const res = await signupOrganizationLive({
        organizationName: signupOrg.trim(),
        organizationType: signupType,
        name: signupName.trim(),
        email: signupEmail.trim(),
        password: signupPassword,
      });
      onAuthenticated(res.user);
    } catch (err: any) {
      setError(err?.message || 'Could not create organization account.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col">
      {/* Clean Public Auth Header */}
      <header className="border-b border-slate-800 bg-slate-950/95">
        <div className="max-w-5xl mx-auto h-16 px-4 sm:px-6 flex items-center justify-between">
          <button
            onClick={onBackToLanding}
            className="flex items-center gap-2.5 text-left cursor-pointer"
          >
            <div className="w-8 h-8 rounded-lg bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
              <Building2 className="w-4 h-4" />
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <span className="text-sm font-bold text-white">{BRAND.fullName}</span>
                <span className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-400 border border-emerald-500/25">{BRAND.badge}</span>
              </div>
              <span className="text-[9px] text-slate-400 uppercase tracking-wider block">{BRAND.tagline}</span>
            </div>
          </button>

          <button
            onClick={onBackToLanding}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-800 text-xs text-slate-300 hover:text-white cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Back to Front Page
          </button>
        </div>
      </header>

      {/* Centered Enterprise Auth Card */}
      <main className="flex-1 flex items-center justify-center p-4 sm:p-6">
        <div className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-2xl p-6 sm:p-7 shadow-2xl space-y-5">
          <div className="space-y-1.5 text-center">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-[10px] font-mono uppercase">
              <ShieldCheck className="w-3.5 h-3.5" /> {BRAND.singleTenant ? 'Private Single-Tenant Authentication' : 'Authenticated Multi-Tenant Access'}
            </div>
            <h1 className="text-xl font-bold text-white tracking-tight">
              {mode === 'login'
                ? `Sign In to ${BRAND.name}`
                : mode === 'signup'
                ? `Create Your ${BRAND.name} Account`
                : 'Accept Team Invitation'}
            </h1>
            <p className="text-xs text-slate-400">
              {mode === 'signup'
                ? 'Provision your own isolated multi-tenant workspace in PostgreSQL 18 — then invite your team, architects, GCs, and lenders from Team Admin.'
                : mode === 'accept_invite'
                ? 'Your Team Admin generates a 7-day invite link inside Team Admin → + Invite Member. Paste your token below to join.'
                : 'All project budgets, blueprints, permits, and capital stacks are strictly protected behind tenant-isolated authentication.'}
            </p>
          </div>

          {/* Mode Switcher (hides public Sign Up on private Single-Tenant editions) */}
          <div className={`grid ${BRAND.singleTenant ? 'grid-cols-2' : 'grid-cols-3'} gap-1 bg-slate-950 border border-slate-800 rounded-xl p-1 text-[11px]`}>
            <button
              type="button"
              onClick={() => { setMode('login'); setError(''); }}
              className={`py-2 rounded-lg font-semibold cursor-pointer transition-colors ${
                mode === 'login' ? 'bg-emerald-400 text-slate-950' : 'text-slate-400 hover:text-white'
              }`}
            >
              Sign In
            </button>
            {!BRAND.singleTenant && (
              <button
                type="button"
                onClick={() => { setMode('signup'); setError(''); }}
                className={`py-2 rounded-lg font-semibold cursor-pointer transition-colors ${
                  mode === 'signup' ? 'bg-emerald-400 text-slate-950' : 'text-slate-400 hover:text-white'
                }`}
              >
                Sign Up
              </button>
            )}
            <button
              type="button"
              onClick={() => { setMode('accept_invite'); setError(''); }}
              className={`py-2 rounded-lg font-semibold cursor-pointer transition-colors ${
                mode === 'accept_invite' ? 'bg-emerald-400 text-slate-950' : 'text-slate-400 hover:text-white'
              }`}
            >
              Accept Invite
            </button>
          </div>

          {error && (
            <div className="p-3 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {success && (
            <div className="p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{success}</span>
            </div>
          )}

          {mode === 'login' && (
            <form onSubmit={handleSignIn} className="space-y-3.5 text-xs">
              <div>
                <label className="block text-slate-400 mb-1">Work Email</label>
                <input
                  type="email"
                  required
                  autoComplete="email"
                  placeholder="name@company.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3.5 py-2.5 text-slate-200 focus:outline-none focus:border-emerald-500/50"
                />
              </div>
              <div>
                <label className="block text-slate-400 mb-1">Password</label>
                <input
                  type="password"
                  required
                  autoComplete="current-password"
                  placeholder="Enter your password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3.5 py-2.5 text-slate-200 focus:outline-none focus:border-emerald-500/50"
                />
              </div>
              <button
                type="submit"
                disabled={loading}
                className="w-full py-2.5 rounded-lg bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-bold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
              >
                <LogIn className="w-4 h-4" />
                <span>{loading ? 'Authenticating...' : 'Sign In to Workspace'}</span>
              </button>
            </form>
          )}

          {mode === 'accept_invite' && (
            <form onSubmit={handleAcceptInvite} className="space-y-3.5 text-xs">
              <div>
                <label className="block text-slate-400 mb-1">Invitation Token</label>
                <input
                  type="text"
                  required
                  placeholder="Paste your 7-day invite token"
                  value={inviteToken}
                  onChange={(e) => setInviteToken(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3.5 py-2.5 text-slate-200 font-mono"
                />
              </div>
              <div>
                <label className="block text-slate-400 mb-1">Your Full Name</label>
                <input
                  type="text"
                  required
                  placeholder="e.g., Jordan Ellis"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3.5 py-2.5 text-slate-200"
                />
              </div>
              <div>
                <label className="block text-slate-400 mb-1">Create Password (min 8 characters)</label>
                <input
                  type="password"
                  required
                  minLength={8}
                  placeholder="Create a secure password"
                  value={invitePassword}
                  onChange={(e) => setInvitePassword(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3.5 py-2.5 text-slate-200"
                />
              </div>
              <button
                type="submit"
                disabled={loading}
                className="w-full py-2.5 rounded-lg bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-bold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
              >
                <UserPlus className="w-4 h-4" />
                <span>{loading ? 'Creating Account...' : 'Create Account & Join Organization'}</span>
              </button>
            </form>
          )}

          {mode === 'signup' && (
            <form onSubmit={handleSignupOrg} className="space-y-3.5 text-xs">
              <div>
                <label className="block text-slate-400 mb-1">Organization / Company Name</label>
                <input
                  type="text"
                  required
                  placeholder="e.g., A Solution Group CDC"
                  value={signupOrg}
                  onChange={(e) => setSignupOrg(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3.5 py-2.5 text-slate-200"
                />
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-slate-400 mb-1">Your Full Name</label>
                  <input
                    type="text"
                    required
                    placeholder="Full name"
                    value={signupName}
                    onChange={(e) => setSignupName(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2.5 text-slate-200"
                  />
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">Organization Type</label>
                  <select
                    value={signupType}
                    onChange={(e) => setSignupType(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2.5 text-slate-200"
                  >
                    <option>Real Estate Developer</option>
                    <option>CDC / Nonprofit Partner</option>
                    <option>Lender / Syndicator</option>
                    <option>General Contractor / Architect</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-slate-400 mb-1">Work Email</label>
                <input
                  type="email"
                  required
                  placeholder="name@company.com"
                  value={signupEmail}
                  onChange={(e) => setSignupEmail(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3.5 py-2.5 text-slate-200"
                />
              </div>
              <div>
                <label className="block text-slate-400 mb-1">Create Password (min 8 characters)</label>
                <input
                  type="password"
                  required
                  minLength={8}
                  placeholder="Create a secure password"
                  value={signupPassword}
                  onChange={(e) => setSignupPassword(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3.5 py-2.5 text-slate-200"
                />
              </div>
              <button
                type="submit"
                disabled={loading}
                className="w-full py-2.5 rounded-lg bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-bold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
              >
                <Send className="w-3.5 h-3.5" />
                <span>{loading ? 'Provisioning Workspace...' : 'Create Organization & Sign In'}</span>
              </button>
            </form>
          )}
        </div>
      </main>
    </div>
  );
};
