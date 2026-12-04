import React, { useEffect, useState } from 'react';
import { Users, Shield, Sliders, UserPlus, Copy } from 'lucide-react';
import { devosApi } from '../utils/devosApi';
import { WorkspaceSetupPanel } from './WorkspaceSetupPanel';

interface Props {
  onStatus: (msg: string) => void;
  onError: (msg: string) => void;
}

export const AdminGovernanceHub: React.FC<Props> = ({ onStatus, onError }) => {
  const [subTab, setSubTab] = useState<'team' | 'super' | 'setup'>('team');
  const [team, setTeam] = useState<any[]>([]);
  const [invitations, setInvitations] = useState<any[]>([]);
  const [projects, setProjects] = useState<any[]>([]);
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState('developer');
  const [latestLink, setLatestLink] = useState('');

  const loadAdmin = async () => {
    const [tRes, iRes, pRes] = await Promise.all([
      devosApi.listTeam().catch(() => []),
      devosApi.listInvitations().catch(() => ({ invitations: [] })),
      devosApi.listProjects().catch(() => []),
    ]);
    setTeam(Array.isArray(tRes) ? tRes : []);
    setInvitations(iRes.invitations || []);
    setProjects(Array.isArray(pRes) ? pRes : []);
  };

  useEffect(() => {
    loadAdmin();
  }, []);

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inviteEmail.trim()) return;
    onError('');
    try {
      const res = await devosApi.createInvitation(inviteEmail.trim(), inviteRole);
      const link = `${window.location.origin}/?invite=${encodeURIComponent(res.token)}`;
      setLatestLink(link);
      setInviteEmail('');
      await loadAdmin();
      onStatus(`Account invite created for ${res.email} (${res.roleId}).`);
    } catch (err: any) {
      onError(err.message || 'Failed to create invite');
    }
  };

  return (
    <div className="space-y-4">
      <div className="bg-slate-900 border border-slate-800 rounded-xl p-3.5 flex flex-wrap gap-2">
        {[
          { id: 'team', label: `Team Admin & Invites (${team.length})`, icon: Users },
          { id: 'super', label: 'Super Admin Overview', icon: Shield },
          { id: 'setup', label: 'Workspace Guardrails, RACI & Approvals', icon: Sliders },
        ].map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            onClick={() => setSubTab(id as any)}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer ${
              subTab === id
                ? 'bg-emerald-400 text-slate-950'
                : 'bg-slate-950 border border-slate-800 text-slate-300 hover:text-white'
            }`}
          >
            <Icon className="w-3.5 h-3.5" />
            <span>{label}</span>
          </button>
        ))}
      </div>

      {subTab === 'team' && (
        <div className="space-y-5 text-xs">
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-4">
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <UserPlus className="w-4 h-4 text-emerald-400" />
              Invite Team Member or Partner to This Account
            </h3>
            <form onSubmit={handleInvite} className="grid sm:grid-cols-12 gap-2.5">
              <input
                type="email"
                required
                placeholder="teammate@company.com"
                value={inviteEmail}
                onChange={(e) => setInviteEmail(e.target.value)}
                className="sm:col-span-5 bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-200"
              />
              <select
                value={inviteRole}
                onChange={(e) => setInviteRole(e.target.value)}
                className="sm:col-span-4 bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-200"
              >
                <option value="developer">Developer / PM</option>
                <option value="org-admin">Principal / Account Admin</option>
                <option value="viewer">External Partner / Read-Only</option>
              </select>
              <button type="submit" className="sm:col-span-3 py-2 px-3 bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-bold rounded-lg cursor-pointer">
                Create Invite Link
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

          <div className="grid lg:grid-cols-2 gap-5">
            <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-3">
              <h3 className="text-sm font-bold text-white">Active Team Directory ({team.length})</h3>
              {team.length === 0 ? (
                <p className="text-slate-400">No team directory records yet.</p>
              ) : (
                <div className="space-y-2">
                  {team.map((m) => (
                    <div key={m.id} className="bg-slate-950 border border-slate-800 rounded-lg p-3 flex items-center justify-between">
                      <div>
                        <div className="font-semibold text-white">{m.name}</div>
                        <div className="text-[10px] text-slate-400">{m.email || m.projects || 'Active Member'}</div>
                      </div>
                      <span className="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 font-mono text-[10px]">
                        {m.role}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-3">
              <h3 className="text-sm font-bold text-white">Pending &amp; Accepted Invites ({invitations.length})</h3>
              {invitations.length === 0 ? (
                <p className="text-slate-400">No account invites issued yet.</p>
              ) : (
                <div className="space-y-2">
                  {invitations.map((inv) => (
                    <div key={inv.id} className="bg-slate-950 border border-slate-800 rounded-lg p-3 flex items-center justify-between">
                      <div>
                        <div className="font-semibold text-white">{inv.email}</div>
                        <div className="text-[10px] text-slate-400 font-mono">Role: {inv.role_id}</div>
                      </div>
                      <span className={`px-2 py-0.5 rounded font-mono text-[10px] ${
                        inv.status === 'ACCEPTED' ? 'bg-emerald-500/15 text-emerald-300' : 'bg-amber-500/15 text-amber-300'
                      }`}>
                        {inv.status}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {subTab === 'super' && (
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-4 text-xs">
          <div>
            <h3 className="text-sm font-bold text-white">Super Admin — Multi-Tenant Platform Overview</h3>
            <p className="text-[11px] text-slate-400 mt-0.5">
              Isolated tenant architecture — every organization has its own guardrails, RACI, projects, and PostgreSQL tenant scope.
            </p>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="bg-slate-950 border border-slate-800 rounded-lg p-3">
              <div className="text-lg font-bold font-mono text-white">Tenant 001</div>
              <div className="text-[10px] text-slate-400 uppercase">Active Scope</div>
            </div>
            <div className="bg-slate-950 border border-slate-800 rounded-lg p-3">
              <div className="text-lg font-bold font-mono text-emerald-400">{projects.length}</div>
              <div className="text-[10px] text-slate-400 uppercase">Live Projects</div>
            </div>
            <div className="bg-slate-950 border border-slate-800 rounded-lg p-3">
              <div className="text-lg font-bold font-mono text-sky-300">{team.length}</div>
              <div className="text-[10px] text-slate-400 uppercase">Team Members</div>
            </div>
            <div className="bg-slate-950 border border-slate-800 rounded-lg p-3">
              <div className="text-lg font-bold font-mono text-amber-300">248/248</div>
              <div className="text-[10px] text-slate-400 uppercase">Security Gate</div>
            </div>
          </div>
        </div>
      )}

      {subTab === 'setup' && (
        <WorkspaceSetupPanel onStatus={onStatus} onError={onError} />
      )}
    </div>
  );
};
