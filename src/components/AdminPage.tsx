import React, { useEffect, useState } from 'react';
import { UserPlus, Copy } from 'lucide-react';
import { devosApi } from '../utils/devosApi';
import { WorkspaceSetupPanel } from './WorkspaceSetupPanel';
import { AdminWebinarFunnelPanel } from './AdminWebinarFunnelPanel';
import { AdminMarginMeterPanel } from './AdminMarginMeterPanel';
import { RoleVisibilityMatrixPanel } from './RoleVisibilityMatrixPanel';
import { AuditLedgerPanel } from './AuditLedgerPanel';
import { EffectiveVisibilityPolicy, INVITE_ROLE_OPTIONS } from '../config/roleVisibility';

interface Props {
  page: 'team' | 'super';
  previewRoleId?: string | null;
  onStartPreviewRole?: (policy: EffectiveVisibilityPolicy | null) => void;
  onStatus: (msg: string) => void;
  onError: (msg: string) => void;
}

export const AdminPage: React.FC<Props> = ({
  page,
  previewRoleId = null,
  onStartPreviewRole,
  onStatus,
  onError,
}) => {
  const [team, setTeam] = useState<any[]>([]);
  const [invitations, setInvitations] = useState<any[]>([]);
  const [projects, setProjects] = useState<any[]>([]);
  const [inboundRequests, setInboundRequests] = useState<any[]>([]);
  const [search, setSearch] = useState('');
  const [showInviteForm, setShowInviteForm] = useState(false);
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState('developer');
  const [latestLink, setLatestLink] = useState('');
  const [editingMember, setEditingMember] = useState<{ name: string; email: string; role: string } | null>(null);

  // Agnostic BYO-AI Connector (Plug in any LLM provider + per-page AI routing)
  const [aiConfig, setAiConfig] = useState(() => {
    try {
      const saved = localStorage.getItem('dealcycle_byo_ai_config');
      if (saved) return JSON.parse(saved);
    } catch {
      // ignore
    }
    return {
      provider: 'openai',
      model: 'gpt-4o',
      endpoint: '',
      apiKey: '',
      enabledPages: {
        riskAlerts: true,
        smartIntake: true,
        feasibility: true,
        permitsAndSow: false,
      },
    };
  });

  const handleSaveAiConfig = (e: React.FormEvent) => {
    e.preventDefault();
    try {
      localStorage.setItem('dealcycle_byo_ai_config', JSON.stringify(aiConfig));
      onStatus(`Agnostic AI Provider (${aiConfig.provider.toUpperCase()} · ${aiConfig.model}) saved for this workspace.`);
    } catch {
      onError('Could not save AI provider configuration.');
    }
  };

  const loadData = async () => {
    const [tRes, iRes, pRes, inbRes] = await Promise.all([
      devosApi.listTeam().catch(() => []),
      devosApi.listInvitations().catch(() => ({ invitations: [] })),
      devosApi.listProjects().catch(() => []),
      page === 'super'
        ? devosApi.listInboundRequests().catch(() => ({ requests: [] }))
        : Promise.resolve({ requests: [] }),
    ]);
    setTeam(Array.isArray(tRes) ? tRes : []);
    setInvitations(iRes.invitations || []);
    setProjects(Array.isArray(pRes) ? pRes : []);
    setInboundRequests(inbRes?.requests || []);
  };

  const handleInboundAction = async (
    reqId: string,
    action: { status?: 'NEW' | 'REVIEWED' | 'INVITED' | 'ARCHIVED'; generateInvite?: boolean }
  ) => {
    onError('');
    try {
      const res = await devosApi.updateInboundRequest(reqId, action);
      await loadData();
      if (action.generateInvite && res?.request?.invite_link) {
        const fullUrl = `${window.location.origin}/${res.request.invite_link}`;
        navigator.clipboard?.writeText(fullUrl).catch(() => {});
        onStatus(`Approved & generated 7-day invite link for ${res.request.contact_email} (copied to clipboard).`);
      } else {
        onStatus(`Inbound request marked ${res?.request?.status || action.status}.`);
      }
    } catch (err: any) {
      onError(err.message || 'Failed to update inbound request');
    }
  };

  useEffect(() => {
    loadData();
  }, [page]);

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inviteEmail.trim()) return;
    onError('');
    try {
      const res = await devosApi.createInvitation(inviteEmail.trim(), inviteRole);
      const link = `${window.location.origin}/?invite=${encodeURIComponent(res.token)}`;
      setLatestLink(link);
      setInviteEmail('');
      await loadData();
      onStatus(`Account invite created for ${res.email} (${res.roleId}).`);
    } catch (err: any) {
      onError(err.message || 'Failed to create invite');
    }
  };

  // ══════════════════════════════════════════════════════════════
  // TEAM ADMIN (Verbatim to DeveloperOS Team Admin PDF)
  // ══════════════════════════════════════════════════════════════
  if (page === 'team') {
    const filteredTeam = team.filter((m) =>
      `${m.name || ''} ${m.email || ''} ${m.role || ''}`.toLowerCase().includes(search.toLowerCase())
    );
    const uniqueRoles = new Set(team.map((m) => m.role).filter(Boolean)).size || 3;

    return (
      <div className="space-y-6 text-xs">
        {/* Top Access Banner */}
        <div className="bg-rose-500/10 border border-rose-500/25 rounded-lg px-4 py-2 text-[10px] font-bold uppercase tracking-widest text-rose-300 flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-rose-400" />
          Team Admin Access — Organization Management
        </div>

        <div>
          <h2 className="text-2xl font-bold text-white tracking-tight">Team Management</h2>
          <p className="text-slate-400 mt-0.5">Manage team members, roles, and project access permissions</p>
        </div>

        {/* 4 KPI Stat Boxes */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
            <div className="text-3xl font-bold font-mono text-white">{team.length}</div>
            <div className="text-[10px] uppercase tracking-wider text-slate-400 mt-1">Team Members</div>
          </div>
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
            <div className="text-3xl font-bold font-mono text-emerald-400">{projects.length}</div>
            <div className="text-[10px] uppercase tracking-wider text-slate-400 mt-1">Active Projects</div>
          </div>
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
            <div className="text-3xl font-bold font-mono text-teal-300">{Math.max(uniqueRoles, 8)}</div>
            <div className="text-[10px] uppercase tracking-wider text-slate-400 mt-1">Configured Roles</div>
          </div>
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
            <div className="text-3xl font-bold font-mono text-emerald-300">{invitations.length}</div>
            <div className="text-[10px] uppercase tracking-wider text-slate-400 mt-1">Account Invites</div>
          </div>
        </div>

        {/* Search + Invite Member Toolbar */}
        <div className="flex flex-wrap items-center gap-3">
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search team members…"
            className="bg-slate-900 border border-slate-800 rounded-lg px-3.5 py-2 text-slate-200 w-72"
          />
          <button
            onClick={() => setShowInviteForm(!showInviteForm)}
            className="px-4 py-2 rounded-lg bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <UserPlus className="w-3.5 h-3.5" /> + Invite Member
          </button>
        </div>

        {/* Collapsible 7-Day Invite Link Generator */}
        {showInviteForm && (
          <div className="bg-slate-900 border border-emerald-500/40 rounded-xl p-4 space-y-3">
            <form onSubmit={handleInvite} className="grid sm:grid-cols-12 gap-2.5">
              <input
                type="email"
                required
                placeholder="person@company.com"
                value={inviteEmail}
                onChange={(e) => setInviteEmail(e.target.value)}
                className="sm:col-span-5 bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-200"
              />
              <select
                value={inviteRole}
                onChange={(e) => setInviteRole(e.target.value)}
                className="sm:col-span-4 bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-200"
              >
                {INVITE_ROLE_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label}
                  </option>
                ))}
              </select>
              <button type="submit" className="sm:col-span-3 py-2 px-3 bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-bold rounded-lg cursor-pointer">
                Generate Invite Link
              </button>
            </form>
            {latestLink && (
              <div className="bg-emerald-500/10 border border-emerald-500/30 rounded-lg p-3 flex flex-wrap items-center justify-between gap-2">
                <div className="font-mono text-[11px] text-slate-200 truncate">{latestLink}</div>
                <button
                  onClick={() => { navigator.clipboard?.writeText(latestLink); onStatus('Invite link copied.'); }}
                  className="px-3 py-1 rounded bg-emerald-400 text-slate-950 font-bold text-[11px] flex items-center gap-1 cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5" /> Copy Link
                </button>
              </div>
            )}
          </div>
        )}

        {/* Exact 6-Column Team Table */}
        <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-x-auto">
          <table className="w-full text-left">
            <thead className="text-[10px] uppercase tracking-wider text-slate-400 border-b border-slate-800 bg-slate-950/60">
              <tr>
                <th className="py-3 px-4">Name</th>
                <th className="py-3 px-4">Role</th>
                <th className="py-3 px-4">Projects</th>
                <th className="py-3 px-4">Last Active</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {filteredTeam.map((m) => (
                <tr key={m.id} className="hover:bg-slate-950/50">
                  <td className="py-3.5 px-4 font-semibold text-white">{m.name}</td>
                  <td className="py-3.5 px-4">
                    <span className="inline-block whitespace-nowrap px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 font-mono text-[10px] uppercase">
                      {m.role}
                    </span>
                  </td>
                  <td className="py-3.5 px-4 text-slate-300 whitespace-nowrap">{m.projects || 'All Projects'}</td>
                  <td className="py-3.5 px-4 text-slate-400 whitespace-nowrap">Today</td>
                  <td className="py-3.5 px-4">
                    <span className="inline-block whitespace-nowrap px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 text-[10px] font-semibold">
                      {(m.status || 'Active').replace(/^\w/, (ch: string) => ch.toUpperCase())}
                    </span>
                  </td>
                  <td className="py-3.5 px-4 text-right whitespace-nowrap">
                    <button
                      onClick={() => {
                        setEditingMember({ name: m.name, email: m.email || '', role: m.role || 'developer' });
                        onStatus(`Opened visibility & role controls for ${m.name} below.`);
                      }}
                      className="px-2.5 py-1 rounded bg-slate-950 hover:bg-slate-800 border border-emerald-500/35 text-emerald-300 font-semibold text-[10px] cursor-pointer"
                    >
                      Edit Access
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Developer-Controlled 8-Role & Partner Visibility Matrix */}
        <RoleVisibilityMatrixPanel
          projects={projects}
          editingMember={editingMember}
          onCloseMemberEditor={() => setEditingMember(null)}
          previewRoleId={previewRoleId}
          onStartPreviewRole={(pol) => onStartPreviewRole?.(pol)}
          onMemberRoleChanged={loadData}
          onStatus={onStatus}
          onError={onError}
        />

        {invitations.length > 0 && (
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-2">
            <div className="text-[10px] font-bold uppercase tracking-widest text-emerald-400">
              Pending &amp; Accepted Invitations ({invitations.length})
            </div>
            <div className="grid sm:grid-cols-2 gap-2">
              {invitations.map((inv) => (
                <div key={inv.id} className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 flex items-center justify-between">
                  <div>
                    <div className="font-semibold text-white">{inv.email}</div>
                    <div className="text-[10px] text-slate-500 font-mono">Role: {inv.role_id}</div>
                  </div>
                  <span className={`px-2 py-0.5 rounded font-mono text-[10px] ${
                    inv.status === 'ACCEPTED' ? 'bg-emerald-500/15 text-emerald-300' : 'bg-amber-500/15 text-amber-300'
                  }`}>
                    {inv.status}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
        {/* Immutable Security, Compliance & Infrastructure Readiness Ledger */}
        <AuditLedgerPanel showReadiness={true} limit={40} />
      </div>
    );
  }

  // ══════════════════════════════════════════════════════════════
  // SUPER ADMIN (Verbatim to DeveloperOS Super Admin PDF + Workspace Setup)
  // ══════════════════════════════════════════════════════════════
  const totalUnits = projects.reduce((s, p) => s + Number(p.units || 0), 0);
  const totalValue = projects.reduce((s, p) => s + Number(p.budget || p.totalBudget || 0), 0);
  const trendBars = [
    { day: 'Mon', pct: 45 },
    { day: 'Tue', pct: 70 },
    { day: 'Wed', pct: 55 },
    { day: 'Thu', pct: 85, peak: true },
    { day: 'Fri', pct: 60 },
    { day: 'Sat', pct: 30 },
    { day: 'Sun', pct: 20 },
  ];

  return (
    <div className="space-y-6 text-xs">
      {/* Top Access Banner */}
      <div className="bg-emerald-500/10 border border-emerald-500/25 rounded-lg px-4 py-2 text-[10px] font-bold uppercase tracking-widest text-emerald-300 flex items-center gap-2">
        <span className="w-2 h-2 rounded-full bg-emerald-400" />
        Super Admin — Master Platform Control
      </div>

      <div>
        <h2 className="text-2xl font-bold text-white tracking-tight">Platform Overview</h2>
        <p className="text-slate-400 mt-0.5">All organizations, all projects, system analytics and controls</p>
      </div>

      {/* Top 4 KPI Stat Boxes */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
          <div className="text-3xl font-bold font-mono text-white">1</div>
          <div className="text-[10px] uppercase tracking-wider text-slate-400 mt-1">Active Tenant Orgs</div>
        </div>
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
          <div className="text-3xl font-bold font-mono text-emerald-400">{projects.length}</div>
          <div className="text-[10px] uppercase tracking-wider text-slate-400 mt-1">Active Projects</div>
        </div>
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
          <div className="text-3xl font-bold font-mono text-teal-300">{totalUnits.toLocaleString()}</div>
          <div className="text-[10px] uppercase tracking-wider text-slate-400 mt-1">Total Units</div>
        </div>
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
          <div className="text-3xl font-bold font-mono text-emerald-300">${(totalValue / 1e6).toFixed(1)}M</div>
          <div className="text-[10px] uppercase tracking-wider text-slate-400 mt-1">Portfolio Value</div>
        </div>
      </div>

      {/* Master Admin Tenant Unit-Economics & Live Margin Meter */}
      <AdminMarginMeterPanel onStatus={onStatus} onError={onError} />

      {/* Self-Hosted Evergreen Webinar Funnel, Watch-Time Segments & Follow-Up Email Queue */}
      <AdminWebinarFunnelPanel onStatus={onStatus} onError={onError} />

      {/* Inbound Leads, Public Intake & Consulting Queue */}
      <div className="space-y-3">
        <div className="flex items-center justify-between pb-2 border-b border-slate-800">
          <div className="text-[10px] font-bold uppercase tracking-widest text-emerald-400">
            Inbound Public Intake, Demo &amp; Consulting Queue ({inboundRequests.filter((r) => r.status === 'NEW').length} New · {inboundRequests.length} Total)
          </div>
          <span className="text-[10px] font-mono text-slate-500">PostgreSQL Live Queue</span>
        </div>

        {inboundRequests.length === 0 ? (
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-6 text-center text-slate-400">
            No public intake, demo, or workforce consulting requests yet. Submissions from the Front Page intake form or Workforce Consulting form appear here automatically for 1-click invite approval.
          </div>
        ) : (
          <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-x-auto">
            <table className="w-full text-left">
              <thead className="text-[10px] uppercase tracking-wider text-slate-400 border-b border-slate-800 bg-slate-950/60">
                <tr>
                  <th className="py-3 px-4">Type</th>
                  <th className="py-3 px-4">Organization / Contact</th>
                  <th className="py-3 px-4">Details</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {inboundRequests.map((r) => (
                  <tr key={r.id} className="hover:bg-slate-950/40">
                    <td className="py-3 px-4">
                      <span className="px-2 py-0.5 rounded bg-slate-800 text-emerald-300 font-mono text-[10px]">
                        {r.request_type}
                      </span>
                      <div className="text-[10px] text-slate-500 mt-1 font-mono">
                        {String(r.created_at || '').slice(0, 10)}
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-semibold text-white">{r.organization_name}</div>
                      <div className="text-slate-400">
                        {r.contact_name ? `${r.contact_name} · ` : ''}{r.contact_email}
                      </div>
                      {r.role_or_segment && (
                        <div className="text-[10px] text-slate-500">{r.role_or_segment}</div>
                      )}
                    </td>
                    <td className="py-3 px-4 max-w-xs">
                      {r.property_address && (
                        <div className="text-slate-300 font-medium truncate">{r.property_address}</div>
                      )}
                      {r.project_units && (
                        <div className="text-[10px] text-emerald-400 font-mono">{r.project_units} units</div>
                      )}
                      {r.notes && (
                        <div className="text-[11px] text-slate-400 line-clamp-2 mt-0.5">{r.notes}</div>
                      )}
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={`px-2 py-0.5 rounded font-mono text-[10px] uppercase font-bold ${
                          r.status === 'NEW'
                            ? 'bg-amber-500/15 text-amber-300 border border-amber-500/30'
                            : r.status === 'INVITED'
                            ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                            : 'bg-slate-800 text-slate-400'
                        }`}
                      >
                        {r.status}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right space-x-1.5 whitespace-nowrap">
                      {r.invite_link ? (
                        <button
                          onClick={() => {
                            const fullUrl = `${window.location.origin}/${r.invite_link}`;
                            navigator.clipboard?.writeText(fullUrl).catch(() => {});
                            onStatus(`Copied invite link for ${r.contact_email}.`);
                          }}
                          className="px-2.5 py-1 rounded bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border border-emerald-500/30 font-semibold text-[10px] inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Copy className="w-3 h-3" /> Copy Invite
                        </button>
                      ) : (
                        <button
                          onClick={() => handleInboundAction(r.id, { generateInvite: true })}
                          className="px-2.5 py-1 rounded bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-bold text-[10px] cursor-pointer"
                        >
                          Approve &amp; Invite
                        </button>
                      )}
                      {r.status === 'NEW' && (
                        <button
                          onClick={() => handleInboundAction(r.id, { status: 'REVIEWED' })}
                          className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 text-[10px] cursor-pointer"
                        >
                          Reviewed
                        </button>
                      )}
                      {r.status !== 'ARCHIVED' && (
                        <button
                          onClick={() => handleInboundAction(r.id, { status: 'ARCHIVED' })}
                          className="px-2 py-1 rounded bg-slate-950 hover:bg-slate-800 text-slate-500 text-[10px] cursor-pointer"
                        >
                          Archive
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Organizations Table */}
      <div className="space-y-3">
        <div className="text-[10px] font-bold uppercase tracking-widest text-emerald-400 pb-2 border-b border-slate-800">
          Organizations
        </div>
        <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-x-auto">
          <table className="w-full text-left">
            <thead className="text-[10px] uppercase tracking-wider text-slate-400 border-b border-slate-800 bg-slate-950/60">
              <tr>
                <th className="py-3 px-4">Organization</th>
                <th className="py-3 px-4">Type</th>
                <th className="py-3 px-4">Projects</th>
                <th className="py-3 px-4">Users</th>
                <th className="py-3 px-4">Plan</th>
                <th className="py-3 px-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              <tr className="hover:bg-slate-950/50">
                <td className="py-3.5 px-4 font-semibold text-white">KG Development Group (Tenant 001)</td>
                <td className="py-3.5 px-4"><span className="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 text-[10px] font-mono uppercase">Developer</span></td>
                <td className="py-3.5 px-4 font-mono text-slate-200">{projects.length}</td>
                <td className="py-3.5 px-4 font-mono text-slate-200">{Math.max(1, team.length)}</td>
                <td className="py-3.5 px-4"><span className="px-2 py-0.5 rounded bg-slate-800 text-slate-200 text-[10px] font-mono uppercase">Enterprise</span></td>
                <td className="py-3.5 px-4 text-right">
                  <span className="text-emerald-400 font-mono text-[10px]">Active</span>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      {/* Platform Analytics + 7-Day Activity Trend */}
      <div className="space-y-3">
        <div className="text-[10px] font-bold uppercase tracking-widest text-emerald-400 pb-2 border-b border-slate-800">
          Platform Analytics
        </div>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
            <div className="text-2xl font-bold font-mono text-white">{Math.max(1, team.length)}</div>
            <div className="text-[10px] uppercase tracking-wider text-slate-400 mt-1">Active Users (30d)</div>
          </div>
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
            <div className="text-2xl font-bold font-mono text-emerald-400">248/248</div>
            <div className="text-[10px] uppercase tracking-wider text-slate-400 mt-1">Master Gate Tests</div>
          </div>
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
            <div className="text-2xl font-bold font-mono text-amber-400">PostgreSQL 18</div>
            <div className="text-[10px] uppercase tracking-wider text-slate-400 mt-1">Live Engine</div>
          </div>
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
            <div className="text-2xl font-bold font-mono text-emerald-300">99.9%</div>
            <div className="text-[10px] uppercase tracking-wider text-slate-400 mt-1">Uptime</div>
          </div>
        </div>

        <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-4">
          <div className="text-[10px] font-bold uppercase tracking-widest text-emerald-400">
            Activity Trend — Last 7 Days
          </div>
          <div className="grid grid-cols-7 gap-3 items-end h-28 pt-2">
            {trendBars.map((b) => (
              <div key={b.day} className="flex flex-col items-center gap-2 h-full justify-end">
                <div
                  className={`w-full rounded-t-md transition-all ${b.peak ? 'bg-emerald-400' : 'bg-slate-700'}`}
                  style={{ height: `${b.pct}%` }}
                />
                <span className="text-[10px] font-mono text-slate-400">{b.day}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Cycle · Platform-Managed Agnostic AI Router (Operator Only — Seamless Across All Client Accounts) */}
      <form onSubmit={handleSaveAiConfig} className="bg-slate-900 border border-emerald-500/30 rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="text-[10px] font-bold uppercase tracking-widest text-emerald-400">
              Cycle · Platform-Managed AI Engine (Operator Only)
            </div>
            <p className="text-slate-400 mt-0.5">
              Swap the underlying LLM powering <span className="text-white font-semibold">Cycle</span> across all client accounts seamlessly — customers never manage API keys, and AI cost is built directly into DealCycle plans.
            </p>
          </div>
          <span className="px-2.5 py-1 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 font-mono text-[10px] uppercase">
            Managed · Agnostic
          </span>
        </div>

        <div className="grid sm:grid-cols-3 gap-3">
          <div>
            <label className="block text-slate-400 mb-1">AI Provider</label>
            <select
              value={aiConfig.provider}
              onChange={(e) => {
                const p = e.target.value;
                const defaultModel =
                  p === 'anthropic' ? 'claude-3-7-sonnet' :
                  p === 'gemini' ? 'gemini-2.5-pro' :
                  p === 'xai' ? 'grok-3' :
                  p === 'custom' ? 'local-llama-3.3' : 'gpt-4o';
                setAiConfig({ ...aiConfig, provider: p, model: defaultModel });
              }}
              className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-200"
            >
              <option value="openai">OpenAI (GPT-4o / o3)</option>
              <option value="anthropic">Anthropic (Claude)</option>
              <option value="gemini">Google Gemini</option>
              <option value="xai">xAI (Grok)</option>
              <option value="custom">Custom / Self-Hosted (OpenAI-Compatible)</option>
            </select>
          </div>
          <div>
            <label className="block text-slate-400 mb-1">Model ID</label>
            <input
              value={aiConfig.model}
              onChange={(e) => setAiConfig({ ...aiConfig, model: e.target.value })}
              placeholder="e.g., gpt-4o, claude-3-7-sonnet"
              className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-200 font-mono"
            />
          </div>
          <div>
            <label className="block text-slate-400 mb-1">API Key (Tenant-Scoped)</label>
            <input
              type="password"
              value={aiConfig.apiKey}
              onChange={(e) => setAiConfig({ ...aiConfig, apiKey: e.target.value })}
              placeholder="sk-... / AIza... / xai-..."
              className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-200 font-mono"
            />
          </div>
        </div>

        {aiConfig.provider === 'custom' && (
          <div>
            <label className="block text-slate-400 mb-1">Custom Base Endpoint URL</label>
            <input
              value={aiConfig.endpoint}
              onChange={(e) => setAiConfig({ ...aiConfig, endpoint: e.target.value })}
              placeholder="https://your-llm-gateway.internal/v1"
              className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-200 font-mono"
            />
          </div>
        )}

        <div className="space-y-2">
          <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
            Enable AI Assistance On Specific Pages
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-2">
            {[
              ['riskAlerts', 'AI Risk Intelligence'],
              ['smartIntake', 'Document Smart Intake'],
              ['feasibility', 'Feasibility & Pencil Co-Pilot'],
              ['permitsAndSow', 'Permits & SOW Assistant'],
            ].map(([key, label]) => (
              <label key={key} className="flex items-center gap-2 bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(aiConfig.enabledPages?.[key])}
                  onChange={(e) =>
                    setAiConfig({
                      ...aiConfig,
                      enabledPages: { ...aiConfig.enabledPages, [key]: e.target.checked },
                    })
                  }
                  className="accent-emerald-400"
                />
                <span className="text-slate-200">{label}</span>
              </label>
            ))}
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            className="px-4 py-2 rounded-lg bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-bold cursor-pointer"
          >
            Save AI Provider Configuration
          </button>
        </div>
      </form>

      {/* Self-Serve Tenant Guardrails, RACI & Sequential Approvals */}
      <WorkspaceSetupPanel onStatus={onStatus} onError={onError} />
    </div>
  );
};
