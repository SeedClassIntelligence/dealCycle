import React, { useEffect, useState } from 'react';
import {
  Sliders,
  Users,
  GitBranch,
  CheckCircle2,
  XCircle,
  Plus,
  ShieldCheck,
} from 'lucide-react';
import { devosApi } from '../utils/devosApi';

const ALL_MODULES = [
  { id: 'feasibility', label: 'Feasibility Studio (LIHTC Engine)' },
  { id: 'vault', label: 'Smart Intake & Blueprint Vault' },
  { id: 'agreements', label: 'Multi-Party Onboarding Agreements' },
  { id: 'obligations', label: '30-Party Obligations & Gating' },
  { id: 'finance', label: 'Budget, Live ACR & Lender Draws' },
];

interface Props {
  onStatus: (msg: string) => void;
  onError: (msg: string) => void;
}

export const WorkspaceSetupPanel: React.FC<Props> = ({ onStatus, onError }) => {
  const [step, setStep] = useState<'guardrails' | 'raci' | 'approvals'>('guardrails');
  const [loading, setLoading] = useState(false);

  // Step 1: Guardrails
  const [companyName, setCompanyName] = useState('');
  const [primaryState, setPrimaryState] = useState('NV');
  const [minUnitFloor, setMinUnitFloor] = useState(125);
  const [devFeeCap, setDevFeeCap] = useState(15);
  const [materialChangePct, setMaterialChangePct] = useState(5);
  const [enabledModules, setEnabledModules] = useState<string[]>(ALL_MODULES.map((m) => m.id));
  const [completed, setCompleted] = useState(false);

  // Step 2: RACI & Chains
  const [raci, setRaci] = useState<any[]>([]);
  const [chains, setChains] = useState<any[]>([]);

  // Step 3: Live Approval Inbox
  const [requests, setRequests] = useState<any[]>([]);

  const loadAll = async () => {
    setLoading(true);
    try {
      const [ob, ap] = await Promise.all([
        devosApi.getWorkspaceOnboarding(),
        devosApi.listApprovals(),
      ]);
      if (ob.config) {
        setCompanyName(ob.config.company_display_name || '');
        setPrimaryState(ob.config.primary_state || 'NV');
        setMinUnitFloor(Number(ob.config.min_unit_floor || 50));
        setDevFeeCap(Number(ob.config.default_dev_fee_cap_pct || 15));
        setMaterialChangePct(Number(ob.config.material_change_threshold_pct || 5));
        setEnabledModules(Array.isArray(ob.config.enabled_modules) ? ob.config.enabled_modules : ALL_MODULES.map(m => m.id));
        setCompleted(Boolean(ob.config.onboarding_completed));
      }
      setRaci(ob.raci || []);
      setChains(ob.chains || []);
      setRequests(ap.requests || []);
    } catch (err: any) {
      onError(err.message || 'Failed to load workspace settings');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const toggleModule = (id: string) => {
    setEnabledModules((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleSaveGuardrails = async (e: React.FormEvent) => {
    e.preventDefault();
    onError('');
    try {
      await devosApi.saveWorkspaceOnboarding({
        companyDisplayName: companyName,
        primaryState,
        minUnitFloor,
        defaultDevFeeCapPct: devFeeCap,
        materialChangeThresholdPct: materialChangePct,
        enabledModules,
        onboardingCompleted: true,
      });
      setCompleted(true);
      onStatus('Tenant guardrails & active modules saved to PostgreSQL (zero code forks).');
    } catch (err: any) {
      onError(err.message || 'Failed to save guardrails');
    }
  };

  const handleSaveRaci = async () => {
    onError('');
    try {
      const payload = raci.map((r) => ({
        stageKey: r.stage_key,
        stageLabel: r.stage_label,
        responsibleRole: r.responsible_role,
        accountableRole: r.accountable_role,
        consultedRoles: r.consulted_roles || [],
        informedRoles: r.informed_roles || [],
      }));
      const res = await devosApi.saveRaciMatrix(payload);
      setRaci(res.raci || []);
      onStatus('RACI ownership matrix updated and audited.');
    } catch (err: any) {
      onError(err.message || 'Failed to save RACI');
    }
  };

  const handleCreateDefaultChain = async () => {
    onError('');
    try {
      await devosApi.createApprovalChain({
        name: 'Principal Sign-Off (> $50,000)',
        entityType: 'CHANGE_ORDER',
        minAmount: 50000,
        steps: [
          { stepOrder: 1, label: 'Principal / Org-Admin Review', requiredRole: 'org-admin' },
        ],
      });
      await loadAll();
      onStatus('Approval chain created and ready for routing.');
    } catch (err: any) {
      onError(err.message || 'Failed to create chain');
    }
  };

  const handleCreateTwoStepChain = async () => {
    onError('');
    try {
      await devosApi.createApprovalChain({
        name: '2-Step Draw & CO Routing (PM → Principal)',
        entityType: 'CHANGE_ORDER',
        minAmount: 100000,
        steps: [
          { stepOrder: 1, label: 'Project Manager Review', requiredRole: 'developer' },
          { stepOrder: 2, label: 'Principal / CFO Sign-Off', requiredRole: 'org-admin' },
        ],
      });
      await loadAll();
      onStatus('2-Step sequential approval chain (PM → Principal) created.');
    } catch (err: any) {
      onError(err.message || 'Failed to create chain');
    }
  };

  const handleSubmitSampleApproval = async () => {
    if (chains.length === 0) {
      onError('Create an approval chain in Step 2 first.');
      return;
    }
    onError('');
    try {
      await devosApi.createApprovalRequest({
        chainId: chains[0].id,
        entityType: chains[0].entity_type,
        entityId: `co-${Date.now().toString().slice(-4)}`,
        title: `CO-${Date.now().toString().slice(-3)} Site Excavation Adjustment ($185,000)`,
        amount: 185000,
      });
      await loadAll();
      onStatus('Approval request routed to Step 1.');
    } catch (err: any) {
      onError(err.message || 'Failed to submit approval');
    }
  };

  const handleDecide = async (requestId: string, decision: 'APPROVE' | 'REJECT') => {
    onError('');
    try {
      const res = await devosApi.decideApprovalStep(
        requestId,
        decision,
        decision === 'APPROVE' ? 'Approved via Workspace Inbox' : 'Returned for revision'
      );
      await loadAll();
      onStatus(`Request ${res.request.status === 'IN_PROGRESS' ? `advanced to Step ${res.request.current_step}` : res.request.status}.`);
    } catch (err: any) {
      onError(err.message || 'Approval decision blocked');
    }
  };

  return (
    <div className="space-y-5">
      {/* Guided 3-Step Header */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="text-xs font-bold text-white flex items-center gap-2">
            <span>15-Minute Tenant Setup &amp; Approval Routing</span>
            {completed && (
              <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                Setup Complete
              </span>
            )}
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5">
            Configure this company&apos;s own rules, who owns each stage (RACI), and sequential approvals — without custom code.
          </div>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {[
            { id: 'guardrails', label: '1. Guardrails', icon: Sliders },
            { id: 'raci', label: '2. RACI & Chains', icon: Users },
            { id: 'approvals', label: `3. Approvals (${requests.filter(r => r.status === 'IN_PROGRESS').length})`, icon: GitBranch },
          ].map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              onClick={() => setStep(id as any)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer ${
                step === id
                  ? 'bg-emerald-400 text-slate-950'
                  : 'bg-slate-950 border border-slate-800 text-slate-300 hover:text-white'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {label}
            </button>
          ))}
        </div>
      </div>

      {loading && <p className="text-xs text-slate-400">Syncing workspace configuration...</p>}

      {/* STEP 1: COMPANY GUARDRAILS */}
      {step === 'guardrails' && (
        <form onSubmit={handleSaveGuardrails} className="grid lg:grid-cols-12 gap-5">
          <div className="lg:col-span-7 bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-4 text-xs">
            <h3 className="text-sm font-bold text-white">Company Policy Guardrails</h3>
            <div className="grid sm:grid-cols-2 gap-3">
              <div className="sm:col-span-2">
                <label className="block text-slate-400 mb-1">Company Display Name</label>
                <input
                  value={companyName}
                  onChange={(e) => setCompanyName(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-200"
                />
              </div>
              <div>
                <label className="block text-slate-400 mb-1">Primary State / Jurisdiction</label>
                <input
                  value={primaryState}
                  onChange={(e) => setPrimaryState(e.target.value.toUpperCase())}
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-200 font-mono"
                />
              </div>
              <div>
                <label className="block text-slate-400 mb-1">Minimum Unit Floor</label>
                <input
                  type="number"
                  value={minUnitFloor}
                  onChange={(e) => setMinUnitFloor(Number(e.target.value) || 0)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-200 font-mono"
                />
              </div>
              <div>
                <label className="block text-slate-400 mb-1">Default Developer Fee Cap (%)</label>
                <input
                  type="number"
                  step="0.5"
                  value={devFeeCap}
                  onChange={(e) => setDevFeeCap(Number(e.target.value) || 0)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-200 font-mono"
                />
              </div>
              <div>
                <label className="block text-slate-400 mb-1">Re-Approval Trigger (% TDC Change)</label>
                <input
                  type="number"
                  step="0.5"
                  value={materialChangePct}
                  onChange={(e) => setMaterialChangePct(Number(e.target.value) || 0)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-200 font-mono"
                />
              </div>
            </div>
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-bold text-xs cursor-pointer"
            >
              Save Company Guardrails
            </button>
          </div>

          <div className="lg:col-span-5 bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-3 text-xs">
            <h3 className="text-sm font-bold text-white">Active Workspace Modules</h3>
            <p className="text-[11px] text-slate-400">
              Turn on only the tools this development team needs — keeps their screen clean and focused.
            </p>
            <div className="space-y-2">
              {ALL_MODULES.map((m) => (
                <label
                  key={m.id}
                  className="flex items-center justify-between bg-slate-950 border border-slate-800 rounded-lg px-3 py-2.5 cursor-pointer"
                >
                  <span className="text-slate-200 font-medium">{m.label}</span>
                  <input
                    type="checkbox"
                    checked={enabledModules.includes(m.id)}
                    onChange={() => toggleModule(m.id)}
                  />
                </label>
              ))}
            </div>
          </div>
        </form>
      )}

      {/* STEP 2: RACI & APPROVAL CHAINS */}
      {step === 'raci' && (
        <div className="grid lg:grid-cols-12 gap-5">
          <div className="lg:col-span-7 bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-4 text-xs">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-white">Who Owns What (RACI Matrix)</h3>
              <button
                onClick={handleSaveRaci}
                className="px-3 py-1.5 rounded-lg bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-bold text-xs cursor-pointer"
              >
                Save RACI
              </button>
            </div>
            <div className="space-y-2">
              {raci.map((row, idx) => (
                <div key={row.stage_key} className="bg-slate-950 border border-slate-800 rounded-lg p-3 grid sm:grid-cols-3 gap-2 items-center">
                  <div className="font-semibold text-white">{row.stage_label}</div>
                  <div>
                    <span className="text-[10px] text-slate-500 block">Responsible (Does Work)</span>
                    <select
                      value={row.responsible_role}
                      onChange={(e) => {
                        const next = [...raci];
                        next[idx] = { ...row, responsible_role: e.target.value };
                        setRaci(next);
                      }}
                      className="w-full bg-slate-900 border border-slate-700 rounded px-2 py-1 text-slate-200 mt-0.5"
                    >
                      <option value="developer">Developer / PM</option>
                      <option value="org-admin">Principal / Org-Admin</option>
                    </select>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-500 block">Accountable (Final Sign-Off)</span>
                    <select
                      value={row.accountable_role}
                      onChange={(e) => {
                        const next = [...raci];
                        next[idx] = { ...row, accountable_role: e.target.value };
                        setRaci(next);
                      }}
                      className="w-full bg-slate-900 border border-slate-700 rounded px-2 py-1 text-slate-200 mt-0.5"
                    >
                      <option value="org-admin">Principal / Org-Admin</option>
                      <option value="developer">Developer / PM</option>
                    </select>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="lg:col-span-5 bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-4 text-xs">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-white">Sequential Approval Chains</h3>
              <div className="flex gap-1.5">
                <button
                  onClick={handleCreateDefaultChain}
                  className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-[11px] cursor-pointer"
                >
                  + 1-Step Principal
                </button>
                <button
                  onClick={handleCreateTwoStepChain}
                  className="px-2.5 py-1.5 rounded-lg bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-bold text-[11px] cursor-pointer"
                >
                  + 2-Step PM → Principal
                </button>
              </div>
            </div>
            {chains.length === 0 ? (
              <p className="text-slate-400 py-4 text-center">
                No approval chains configured yet. Click a preset button above to create one in 1 click.
              </p>
            ) : (
              <div className="space-y-2.5">
                {chains.map((c) => (
                  <div key={c.id} className="bg-slate-950 border border-slate-800 rounded-lg p-3 space-y-1.5">
                    <div className="font-semibold text-white">{c.name}</div>
                    <div className="text-[10px] font-mono text-slate-400">
                      Applies to: {c.entity_type} · Threshold: ${Number(c.min_amount).toLocaleString()}+
                    </div>
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {(c.steps || []).map((s: any) => (
                        <span key={s.stepOrder} className="px-2 py-0.5 rounded bg-sky-500/15 text-sky-300 border border-sky-500/30 text-[10px] font-mono">
                          {s.stepOrder}. {s.label} ({s.requiredRole})
                        </span>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* STEP 3: LIVE APPROVAL INBOX */}
      {step === 'approvals' && (
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-4 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-white">Multi-Step Approval Inbox</h3>
              <p className="text-[11px] text-slate-400">
                Steps are enforced in strict order on the server — nobody can skip a required review role.
              </p>
            </div>
            <button
              onClick={handleSubmitSampleApproval}
              className="px-3 py-1.5 rounded-lg bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-bold text-xs flex items-center gap-1 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Route Sample Approval
            </button>
          </div>

          {requests.length === 0 ? (
            <p className="text-slate-400 py-6 text-center">
              No approval requests in queue. Click <strong className="text-slate-200">Route Sample Approval</strong> to test sequential sign-off.
            </p>
          ) : (
            <div className="space-y-3">
              {requests.map((req) => (
                <div key={req.id} className="bg-slate-950 border border-slate-800 rounded-xl p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="font-bold text-white">{req.title}</div>
                      <div className="text-[11px] text-slate-400">
                        Chain: {req.chain_name} · Amount: <span className="font-mono text-emerald-300">${Number(req.amount).toLocaleString()}</span>
                      </div>
                    </div>
                    <span className={`px-2 py-0.5 rounded text-[10px] font-mono ${
                      req.status === 'APPROVED'
                        ? 'bg-emerald-500/20 text-emerald-300'
                        : req.status === 'REJECTED'
                        ? 'bg-rose-500/20 text-rose-300'
                        : 'bg-amber-500/20 text-amber-300'
                    }`}>
                      {req.status === 'IN_PROGRESS' ? `Waiting on Step ${req.current_step}` : req.status}
                    </span>
                  </div>

                  {/* Visual Stepper */}
                  <div className="flex flex-wrap gap-2">
                    {(req.chain_steps || []).map((s: any) => {
                      const done = (req.step_history || []).find((h: any) => h.stepOrder === s.stepOrder);
                      const isCurrent = req.status === 'IN_PROGRESS' && Number(req.current_step) === Number(s.stepOrder);
                      return (
                        <div
                          key={s.stepOrder}
                          className={`px-2.5 py-1 rounded-lg border text-[11px] font-mono ${
                            done?.decision === 'APPROVE'
                              ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300'
                              : done?.decision === 'REJECT'
                              ? 'bg-rose-500/15 border-rose-500/30 text-rose-300'
                              : isCurrent
                              ? 'bg-amber-500/15 border-amber-500/40 text-amber-200'
                              : 'bg-slate-900 border-slate-800 text-slate-500'
                          }`}
                        >
                          Step {s.stepOrder}: {s.label} ({s.requiredRole})
                        </div>
                      );
                    })}
                  </div>

                  {req.status === 'IN_PROGRESS' ? (
                    <div className="flex gap-2">
                      <button
                        onClick={() => handleDecide(req.id, 'APPROVE')}
                        className="px-3 py-1.5 rounded-lg bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-bold text-xs flex items-center gap-1 cursor-pointer"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Approve Step {req.current_step}
                      </button>
                      <button
                        onClick={() => handleDecide(req.id, 'REJECT')}
                        className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-rose-500/40 text-rose-300 text-xs flex items-center gap-1 cursor-pointer"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        Reject
                      </button>
                    </div>
                  ) : (
                    <div className="text-[11px] text-slate-400 flex items-center gap-1.5">
                      <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                      Immutable decision audit logged ({(req.step_history || []).length} step record(s)).
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
