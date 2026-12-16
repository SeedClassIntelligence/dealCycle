import React, { useEffect, useState } from 'react';
import {
  Shield,
  Eye,
  EyeOff,
  Lock,
  Unlock,
  RotateCcw,
  Save,
  Check,
  Sparkles,
  UserCog,
  Trash2,
  X,
} from 'lucide-react';
import { devosApi } from '../utils/devosApi';
import type { ActiveView } from './Navigation';
import {
  EffectiveVisibilityPolicy,
  FIELD_LOCK_META,
  FieldLocks,
  MODULE_VIEW_GROUPS,
  RolePolicyEntry,
} from '../config/roleVisibility';

interface Props {
  projects: any[];
  editingMember: { name: string; email: string; role: string } | null;
  onCloseMemberEditor: () => void;
  previewRoleId: string | null;
  onStartPreviewRole: (policy: EffectiveVisibilityPolicy | null) => void;
  onMemberRoleChanged: () => void;
  onStatus: (msg: string) => void;
  onError: (msg: string) => void;
}

export const RoleVisibilityMatrixPanel: React.FC<Props> = ({
  projects,
  editingMember,
  onCloseMemberEditor,
  previewRoleId,
  onStartPreviewRole,
  onMemberRoleChanged,
  onStatus,
  onError,
}) => {
  const [roles, setRoles] = useState<RolePolicyEntry[]>([]);
  const [overrides, setOverrides] = useState<any[]>([]);
  const [selectedRoleId, setSelectedRoleId] = useState<string>('gc');
  const [draftViews, setDraftViews] = useState<ActiveView[]>([]);
  const [draftLocks, setDraftLocks] = useState<FieldLocks>({
    canViewAcquisitionPrice: false,
    canViewDeveloperFee: false,
    canViewProFormaGap: false,
    canViewBudgetsAndCOs: false,
    canViewOtherContracts: false,
    canViewWorkforceCaseNotes: false,
  });
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);

  // Per-partner individual override drawer state
  const [memRoleId, setMemRoleId] = useState('gc');
  const [memUseCustomViews, setMemUseCustomViews] = useState(false);
  const [memViews, setMemViews] = useState<ActiveView[]>([]);
  const [memLocks, setMemLocks] = useState<FieldLocks | null>(null);
  const [memProjects, setMemProjects] = useState<string[]>([]);
  const [memNotes, setMemNotes] = useState('');
  const [savingMem, setSavingMem] = useState(false);

  const loadMatrix = async () => {
    try {
      const res = await devosApi.getVisibilityMatrix();
      const list: RolePolicyEntry[] = res?.roles || [];
      setRoles(list);
      setOverrides(res?.overrides || []);
      setLoadFailed(false);
      const current = list.find((r) => r.id === selectedRoleId) || list[0];
      if (current) {
        setSelectedRoleId(current.id);
        setDraftViews([...current.visibleViews]);
        setDraftLocks({ ...current.fieldLocks });
        setDirty(false);
      }
    } catch {
      setLoadFailed(true);
    }
  };

  useEffect(() => {
    loadMatrix();
  }, []);

  // Hydrate individual member override editor when developer clicks "Edit" on a team row
  useEffect(() => {
    if (!editingMember || roles.length === 0) return;
    const email = (editingMember.email || '').toLowerCase();
    const existing = overrides.find((o) => String(o.member_email || '').toLowerCase() === email);
    const matchedRole =
      roles.find((r) => r.id === (existing?.display_role_id || editingMember.role)) ||
      roles.find((r) => r.id === 'gc') ||
      roles[0];
    setMemRoleId(matchedRole.id);
    const hasCustom = Boolean(existing?.visible_views || existing?.field_locks);
    setMemUseCustomViews(hasCustom);
    setMemViews(Array.isArray(existing?.visible_views) ? existing.visible_views : [...matchedRole.visibleViews]);
    setMemLocks(existing?.field_locks ? { ...matchedRole.fieldLocks, ...existing.field_locks } : { ...matchedRole.fieldLocks });
    setMemProjects(Array.isArray(existing?.project_scope) ? existing.project_scope : []);
    setMemNotes(existing?.notes || '');
  }, [editingMember, overrides, roles]);

  const selectedRole = roles.find((r) => r.id === selectedRoleId);

  const handleSelectRole = (role: RolePolicyEntry) => {
    setSelectedRoleId(role.id);
    setDraftViews([...role.visibleViews]);
    setDraftLocks({ ...role.fieldLocks });
    setDirty(false);
  };

  const toggleView = (viewId: ActiveView) => {
    if (selectedRole?.lockedAdmin) return;
    setDraftViews((prev) => (prev.includes(viewId) ? prev.filter((v) => v !== viewId) : [...prev, viewId]));
    setDirty(true);
  };

  const toggleLock = (key: keyof FieldLocks) => {
    if (selectedRole?.lockedAdmin) return;
    setDraftLocks((prev) => ({ ...prev, [key]: !prev[key] }));
    setDirty(true);
  };

  const handleSaveRole = async () => {
    if (!selectedRole || selectedRole.lockedAdmin) return;
    setSaving(true);
    onError('');
    try {
      const res = await devosApi.updateRoleVisibility(selectedRole.id, {
        visibleViews: draftViews,
        fieldLocks: draftLocks,
      });
      const updated: RolePolicyEntry = res.role;
      setRoles((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));
      setDirty(false);
      if (previewRoleId === updated.id) {
        onStartPreviewRole({
          roleId: updated.id,
          roleName: updated.name,
          isAdmin: false,
          visibleViews: updated.visibleViews,
          fieldLocks: updated.fieldLocks,
          projectScope: null,
        });
      }
      onStatus(`Saved visibility policy for "${updated.name}" (${updated.visibleViews.length} modules visible). Enforced live in UI & API.`);
    } catch (err: any) {
      onError(err?.message || 'Could not save role visibility policy.');
    } finally {
      setSaving(false);
    }
  };

  const handleResetRole = async () => {
    if (!selectedRole || selectedRole.lockedAdmin) return;
    setSaving(true);
    onError('');
    try {
      const res = await devosApi.resetRoleVisibility(selectedRole.id);
      const updated: RolePolicyEntry = res.role;
      setRoles((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));
      setDraftViews([...updated.visibleViews]);
      setDraftLocks({ ...updated.fieldLocks });
      setDirty(false);
      onStatus(`Reset "${updated.name}" back to recommended least-privilege defaults.`);
    } catch (err: any) {
      onError(err?.message || 'Could not reset role visibility policy.');
    } finally {
      setSaving(false);
    }
  };

  const handleTogglePreview = () => {
    if (!selectedRole) return;
    if (previewRoleId === selectedRole.id) {
      onStartPreviewRole(null);
      onStatus('Exited role preview — back to full Developer Admin view.');
      return;
    }
    onStartPreviewRole({
      roleId: selectedRole.id,
      roleName: selectedRole.name,
      isAdmin: selectedRole.lockedAdmin,
      visibleViews: draftViews.includes('help_guide') ? draftViews : [...draftViews, 'help_guide'],
      fieldLocks: draftLocks,
      projectScope: null,
    });
    onStatus(`Now previewing DealCycle as "${selectedRole.name}". Check the sidebar — hidden tabs are locked immediately.`);
  };

  const handleSaveMemberOverride = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingMember?.email) {
      onError('This member needs an email address before saving individual overrides.');
      return;
    }
    setSavingMem(true);
    onError('');
    try {
      await devosApi.saveMemberVisibilityOverride({
        memberEmail: editingMember.email,
        displayRoleId: memRoleId,
        visibleViews: memUseCustomViews ? memViews : null,
        fieldLocks: memUseCustomViews ? memLocks : null,
        projectScope: memProjects.length > 0 ? memProjects : null,
        notes: memNotes.trim() || null,
      });
      await loadMatrix();
      onMemberRoleChanged();
      onStatus(`Updated access & visibility controls for ${editingMember.name || editingMember.email}.`);
      onCloseMemberEditor();
    } catch (err: any) {
      onError(err?.message || 'Failed to save partner visibility override.');
    } finally {
      setSavingMem(false);
    }
  };

  const handleRemoveOverride = async (email: string) => {
    onError('');
    try {
      await devosApi.deleteMemberVisibilityOverride(email);
      await loadMatrix();
      onStatus(`Removed custom override for ${email} — now inherits their role default.`);
    } catch (err: any) {
      onError(err?.message || 'Failed to remove override.');
    }
  };

  if (loadFailed) {
    return (
      <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 text-xs text-slate-400">
        Sign in as a <strong className="text-white">Developer / Principal Admin</strong> to configure the organization role &amp; partner visibility matrix.
      </div>
    );
  }

  if (roles.length === 0 || !selectedRole) return null;

  const visibleCount = draftViews.filter((v) => v !== 'help_guide').length;
  const totalCount = MODULE_VIEW_GROUPS.reduce((sum, g) => sum + g.items.length, 0);
  const locksOpenCount = FIELD_LOCK_META.filter((f) => draftLocks[f.key]).length;

  return (
    <div className="bg-slate-900 border border-emerald-500/35 rounded-2xl p-5 space-y-5 text-xs">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-sm font-bold text-white">
            <Shield className="w-4 h-4 text-emerald-400" />
            <span>Developer-Controlled Role &amp; Partner Visibility Matrix</span>
            <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
              UI + API 403 Enforced
            </span>
          </div>
          <p className="text-[11px] text-slate-400 max-w-3xl leading-relaxed">
            Control exactly which modules, financial screens, and sensitive numbers each partner role can see. Hidden tabs disappear from navigation, direct API calls return <code className="text-slate-300">403 Forbidden</code>, and Cycle AI automatically enforces the same locks.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleTogglePreview}
            className={`px-3 py-1.5 rounded-lg font-bold inline-flex items-center gap-1.5 cursor-pointer border transition-colors ${
              previewRoleId === selectedRole.id
                ? 'bg-amber-400 text-slate-950 border-amber-400'
                : 'bg-slate-950 hover:bg-slate-800 text-amber-300 border-amber-500/40'
            }`}
          >
            {previewRoleId === selectedRole.id ? (
              <>
                <EyeOff className="w-3.5 h-3.5" /> Exit Role Preview
              </>
            ) : (
              <>
                <Eye className="w-3.5 h-3.5" /> Preview As {selectedRole.shortLabel}
              </>
            )}
          </button>
          {!selectedRole.lockedAdmin && (
            <>
              <button
                type="button"
                disabled={saving}
                onClick={handleResetRole}
                className="px-3 py-1.5 rounded-lg bg-slate-950 hover:bg-slate-800 border border-slate-700 text-slate-300 font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <RotateCcw className="w-3.5 h-3.5" /> Reset Default
              </button>
              <button
                type="button"
                disabled={saving || !dirty}
                onClick={handleSaveRole}
                className="px-3.5 py-1.5 rounded-lg bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
              >
                <Save className="w-3.5 h-3.5" /> {saving ? 'Saving…' : 'Save Role Policy'}
              </button>
            </>
          )}
        </div>
      </div>

      {/* Inline Per-Partner Individual Override Editor (triggered from Team table Edit button) */}
      {editingMember && (
        <form onSubmit={handleSaveMemberOverride} className="bg-slate-950 border border-amber-500/45 rounded-xl p-4 space-y-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="font-bold text-white flex items-center gap-1.5 text-xs">
                <UserCog className="w-4 h-4 text-amber-400" />
                Individual Partner Access: {editingMember.name}{' '}
                <span className="font-mono text-slate-400 font-normal">({editingMember.email || 'no email'})</span>
              </div>
              <p className="text-[11px] text-slate-400 mt-0.5">
                Assign this partner’s role, restrict them to specific deals/projects, or override individual screens just for them.
              </p>
            </div>
            <button type="button" onClick={onCloseMemberEditor} className="p-1 text-slate-400 hover:text-white cursor-pointer">
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[10px] uppercase font-mono text-slate-400 mb-1">Assigned Partner Role</label>
              <select
                value={memRoleId}
                onChange={(e) => {
                  const nextId = e.target.value;
                  setMemRoleId(nextId);
                  const r = roles.find((x) => x.id === nextId);
                  if (r && !memUseCustomViews) {
                    setMemViews([...r.visibleViews]);
                    setMemLocks({ ...r.fieldLocks });
                  }
                }}
                className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-slate-100"
              >
                {roles.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[10px] uppercase font-mono text-slate-400 mb-1">Internal Access Note (optional)</label>
              <input
                value={memNotes}
                onChange={(e) => setMemNotes(e.target.value)}
                placeholder="e.g. Co-GP on Bruce St — hide Phase B acquisition pricing"
                className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-slate-100"
              />
            </div>
          </div>

          {projects.length > 0 && (
            <div className="space-y-1.5">
              <div className="text-[10px] uppercase font-mono text-slate-400">
                Project Scope <span className="text-slate-500">(leave unchecked to allow all org projects)</span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {projects.map((p) => {
                  const active = memProjects.includes(p.id);
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() =>
                        setMemProjects((prev) => (prev.includes(p.id) ? prev.filter((x) => x !== p.id) : [...prev, p.id]))
                      }
                      className={`px-2.5 py-1 rounded-lg border text-[11px] cursor-pointer ${
                        active
                          ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200 font-semibold'
                          : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {active ? '✓ ' : ''}
                      {p.name}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <label className="flex items-center gap-2 text-slate-200 cursor-pointer">
            <input
              type="checkbox"
              checked={memUseCustomViews}
              onChange={(e) => setMemUseCustomViews(e.target.checked)}
              className="accent-amber-400 w-3.5 h-3.5"
            />
            <span>Customize individual visible modules for this person (override role defaults)</span>
          </label>

          {memUseCustomViews && (
            <div className="flex flex-wrap gap-1.5 p-3 rounded-lg bg-slate-900 border border-slate-800">
              {MODULE_VIEW_GROUPS.flatMap((g) => g.items).map((item) => {
                const on = memViews.includes(item.id);
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() =>
                      setMemViews((prev) => (prev.includes(item.id) ? prev.filter((x) => x !== item.id) : [...prev, item.id]))
                    }
                    className={`px-2 py-1 rounded border text-[10px] font-medium cursor-pointer ${
                      on
                        ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200'
                        : 'bg-slate-950 border-slate-800 text-slate-500 line-through'
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>
          )}

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={onCloseMemberEditor}
              className="px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-slate-300 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={savingMem}
              className="px-4 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold cursor-pointer disabled:opacity-50"
            >
              {savingMem ? 'Saving…' : 'Save Partner Override'}
            </button>
          </div>
        </form>
      )}

      {/* 8-Role Selector Strip */}
      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-2">
        {roles.map((r) => {
          const active = r.id === selectedRole.id;
          const isPreviewing = previewRoleId === r.id;
          const count = (active ? draftViews : r.visibleViews).filter((v) => v !== 'help_guide').length;
          return (
            <button
              key={r.id}
              type="button"
              onClick={() => handleSelectRole(r)}
              className={`p-3 rounded-xl border text-left cursor-pointer transition-colors space-y-1 ${
                active
                  ? 'bg-emerald-500/15 border-emerald-400 text-white'
                  : 'bg-slate-950 border-slate-800 text-slate-300 hover:border-slate-700'
              }`}
            >
              <div className="flex items-center justify-between gap-1">
                <span className="text-[9px] font-mono uppercase tracking-wider text-slate-400">{r.category}</span>
                <div className="flex items-center gap-1">
                  {isPreviewing && (
                    <span className="text-[9px] font-mono px-1.5 py-0.2 rounded bg-amber-400 text-slate-950 font-bold">
                      LIVE
                    </span>
                  )}
                  {r.isCustomized && (
                    <span className="text-[9px] font-mono px-1.5 py-0.2 rounded bg-sky-500/20 text-sky-300 border border-sky-500/40">
                      Custom
                    </span>
                  )}
                </div>
              </div>
              <div className="font-bold text-xs leading-snug">{r.shortLabel}</div>
              <div className="text-[10px] font-mono text-emerald-300">
                {count}/{totalCount} screens visible
              </div>
            </button>
          );
        })}
      </div>

      {/* Selected Role Editor */}
      <div className="grid lg:grid-cols-12 gap-4">
        {/* Left 7 Cols: Toggleable Module / Sidebar Screens */}
        <div className="lg:col-span-7 bg-slate-950 border border-slate-800 rounded-xl p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-2.5">
            <div>
              <div className="font-bold text-white">{selectedRole.name}</div>
              <div className="text-[11px] text-slate-400 mt-0.5">{selectedRole.description}</div>
            </div>
            <span className="font-mono text-[10px] px-2 py-0.5 rounded bg-slate-900 border border-slate-700 text-emerald-300 shrink-0">
              {visibleCount} / {totalCount} ON
            </span>
          </div>

          <div className="space-y-3.5">
            {MODULE_VIEW_GROUPS.map((grp) => (
              <div key={grp.group} className="space-y-1.5">
                <div className="text-[10px] font-mono uppercase tracking-wider text-slate-500 font-semibold">
                  {grp.group}
                </div>
                <div className="grid sm:grid-cols-2 gap-1.5">
                  {grp.items.map((item) => {
                    const enabled = selectedRole.lockedAdmin || draftViews.includes(item.id);
                    return (
                      <button
                        key={item.id}
                        type="button"
                        disabled={selectedRole.lockedAdmin}
                        onClick={() => toggleView(item.id)}
                        className={`px-3 py-2 rounded-lg border text-left flex items-center justify-between gap-2 transition-colors ${
                          selectedRole.lockedAdmin ? 'opacity-80 cursor-not-allowed' : 'cursor-pointer'
                        } ${
                          enabled
                            ? 'bg-emerald-500/10 border-emerald-500/40 text-white'
                            : 'bg-slate-900/60 border-slate-800 text-slate-500 hover:border-slate-700'
                        }`}
                      >
                        <span className="flex items-center gap-2 truncate">
                          <span
                            className={`w-4 h-4 rounded flex items-center justify-center shrink-0 border ${
                              enabled
                                ? 'bg-emerald-400 border-emerald-400 text-slate-950'
                                : 'bg-slate-950 border-slate-700'
                            }`}
                          >
                            {enabled && <Check className="w-3 h-3 stroke-[3]" />}
                          </span>
                          <span className="truncate font-medium">{item.label}</span>
                        </span>
                        {item.sensitive && (
                          <span className="text-[9px] font-mono px-1.5 py-0.2 rounded bg-rose-500/10 text-rose-300 border border-rose-500/25 shrink-0">
                            $ / Priv
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Right 5 Cols: Sensitive Financial & Privacy Field Locks */}
        <div className="lg:col-span-5 bg-slate-950 border border-slate-800 rounded-xl p-4 space-y-3 flex flex-col justify-between">
          <div className="space-y-3">
            <div className="flex items-center justify-between border-b border-slate-800 pb-2.5">
              <div className="font-bold text-white flex items-center gap-1.5">
                <Lock className="w-3.5 h-3.5 text-amber-400" />
                Sensitive Data &amp; Privacy Locks
              </div>
              <span className="font-mono text-[10px] text-amber-300">{locksOpenCount}/6 visible</span>
            </div>

            <div className="space-y-2">
              {FIELD_LOCK_META.map((field) => {
                const open = selectedRole.lockedAdmin || draftLocks[field.key];
                return (
                  <button
                    key={field.key}
                    type="button"
                    disabled={selectedRole.lockedAdmin}
                    onClick={() => toggleLock(field.key)}
                    className={`w-full p-2.5 rounded-xl border text-left flex items-start gap-2.5 transition-colors ${
                      selectedRole.lockedAdmin ? 'opacity-80 cursor-not-allowed' : 'cursor-pointer'
                    } ${
                      open
                        ? 'bg-slate-900 border-emerald-500/35'
                        : 'bg-rose-500/5 border-rose-500/25 hover:border-rose-500/45'
                    }`}
                  >
                    <span
                      className={`mt-0.5 p-1 rounded-md shrink-0 ${
                        open ? 'bg-emerald-500/15 text-emerald-400' : 'bg-rose-500/15 text-rose-400'
                      }`}
                    >
                      {open ? <Unlock className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
                    </span>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <span className={`font-semibold text-[11px] ${open ? 'text-white' : 'text-rose-200'}`}>
                          {field.label}
                        </span>
                        <span
                          className={`text-[9px] font-mono uppercase font-bold ${
                            open ? 'text-emerald-400' : 'text-rose-400'
                          }`}
                        >
                          {open ? 'Visible' : 'Hidden'}
                        </span>
                      </div>
                      <p className="text-[10px] text-slate-400 mt-0.5 leading-snug">{field.hint}</p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/25 text-[11px] text-emerald-200 flex items-start gap-2">
            <Sparkles className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
            <span>
              <strong>Cycle AI Role Firewall Active:</strong> When any lock above is <strong>Hidden</strong>, Cycle AI is automatically instructed never to disclose or summarize those figures for users in this role.
            </span>
          </div>
        </div>
      </div>

      {/* Active Per-Partner Overrides List */}
      {overrides.length > 0 && (
        <div className="border-t border-slate-800 pt-3.5 space-y-2">
          <div className="text-[10px] font-mono uppercase tracking-wider text-amber-300 font-bold">
            Active Per-Partner Overrides ({overrides.length})
          </div>
          <div className="grid sm:grid-cols-2 gap-2">
            {overrides.map((ov) => (
              <div key={ov.member_email} className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="font-semibold text-white truncate">{ov.member_email}</div>
                  <div className="text-[10px] font-mono text-slate-400">
                    Role: {ov.display_role_id || 'inherited'}
                    {Array.isArray(ov.visible_views) ? ` · ${ov.visible_views.length} custom screens` : ''}
                    {Array.isArray(ov.project_scope) ? ` · ${ov.project_scope.length} project(s)` : ''}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handleRemoveOverride(ov.member_email)}
                  className="p-1.5 rounded bg-slate-900 hover:bg-rose-500/20 border border-slate-800 text-slate-400 hover:text-rose-300 cursor-pointer"
                  title="Remove override and restore role default"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
