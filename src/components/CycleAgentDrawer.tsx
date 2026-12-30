import React, { useState, useRef, useEffect } from 'react';
import { Sparkles, X, Send, ArrowRight, ShieldCheck, Volume2, Lock } from 'lucide-react';
import { ActiveView } from './Navigation';
import { devosApi, getStoredToken } from '../utils/devosApi';
import { speakCycleText } from '../utils/cycleAudioGuide';

interface CycleMessage {
  id: string;
  role: 'cycle' | 'user';
  text: string;
  action?: { label: string; view: ActiveView };
  routing?: { lane: string; model: string; zdr: boolean; steppedDown?: boolean; live?: boolean };
}

interface Props {
  activeView: ActiveView;
  dealsCount: number;
  onNavigate: (view: ActiveView) => void;
}

export const CycleAgentDrawer: React.FC<Props> = ({ activeView, dealsCount, onNavigate }) => {
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [modelOverride, setModelOverride] = useState('auto');
  const [curatedModels, setCuratedModels] = useState<Array<{ id: string; label: string }>>([
    { id: 'auto', label: 'Auto · Best model per task (ZDR)' },
    { id: 'google/gemini-4-neon', label: 'Gemini 4 Neon (1M ctx)' },
    { id: 'anthropic/claude-sonnet-5.5', label: 'Claude Sonnet 5.5 (1M ctx)' },
    { id: 'openai/gpt-5.3-codex', label: 'OpenAI GPT-5.3 Codex (400K ctx)' },
    { id: 'openai/gpt-5.6-luna', label: 'OpenAI GPT-5.6 Luna (1M ctx)' },
    { id: 'z-ai/glm-5.3-flash', label: 'GLM-5.3 Flash (MIT, 1M ctx)' },
  ]);
  const [openRouterLive, setOpenRouterLive] = useState(false);
  const [projects, setProjects] = useState<any[]>([]);
  const [selectedProjectId, setSelectedProjectId] = useState<string>('auto');
  const [dossierMeta, setDossierMeta] = useState<{
    includedModules: string[];
    lockedModules: string[];
    mismatches: string[];
  } | null>(null);
  const [messages, setMessages] = useState<CycleMessage[]>([
    {
      id: 'welcome',
      role: 'cycle',
      text: 'Hi — I’m Cycle, your built-in DealCycle AI agent (OpenRouter ZDR 4-Lane Auto-Router). I monitor your live projects, blocked SOW tasks, missing contracts, permit corrections, and ACR budgets automatically. What would you like to check?',
    },
  ]);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onOpen = () => setOpen(true);
    window.addEventListener('dealcycle:open-cycle', onOpen);
    return () => window.removeEventListener('dealcycle:open-cycle', onOpen);
  }, []);

  useEffect(() => {
    if (!open || !getStoredToken()) return;
    devosApi
      .getCycleModels()
      .then((res) => {
        if (Array.isArray(res?.curatedModels) && res.curatedModels.length > 0) {
          setCuratedModels(res.curatedModels);
        }
        setOpenRouterLive(Boolean(res?.configured));
      })
      .catch(() => {});
    devosApi
      .listProjects()
      .then((list) => {
        const arr = Array.isArray(list) ? list : [];
        setProjects(arr);
        if (arr[0] && selectedProjectId === 'auto') {
          setSelectedProjectId(arr[0].id);
        }
      })
      .catch(() => {});
  }, [open]);

  useEffect(() => {
    if (!open || !getStoredToken()) return;
    devosApi
      .getCycleDossier(selectedProjectId || 'auto')
      .then((d) => {
        setDossierMeta({
          includedModules: d.includedModules || [],
          lockedModules: d.lockedModules || [],
          mismatches: d.mismatches || [],
        });
      })
      .catch(() => {});
  }, [open, selectedProjectId]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, open]);

  const answerFromLiveState = async (question: string): Promise<{ text: string; action?: { label: string; view: ActiveView } }> => {
    const q = question.toLowerCase();

    if (!getStoredToken()) {
      return {
        text: `You currently have ${dealsCount} deals in your Pre-Development Deal Pipeline. Sign in on any Execution screen (e.g., Portfolio) so I can inspect your live PostgreSQL projects, SOW blockers, permits, contracts, and ACR draws.`,
        action: { label: 'Open Deal Pipeline', view: 'pipeline' },
      };
    }

    const projects = await devosApi.listProjects().catch(() => []);
    const pArr = Array.isArray(projects) ? projects : [];
    const activeProj = pArr[0];

    if (!activeProj) {
      return {
        text: `You have ${dealsCount} pre-development deals in your pipeline and 0 active construction projects yet. Promote a deal from Deal Pipeline to start execution tracking.`,
        action: { label: 'Open Deal Pipeline', view: 'pipeline' },
      };
    }

    const [tasks, contracts, permits, alerts, acr] = await Promise.all([
      devosApi.listTasks(activeProj.id).catch(() => []),
      devosApi.listContracts(activeProj.id).catch(() => []),
      devosApi.listPermits(activeProj.id).catch(() => []),
      devosApi.listAlerts(activeProj.id).catch(() => []),
      devosApi.getProjectACR(activeProj.id).catch(() => null),
    ]);

    const tArr = Array.isArray(tasks) ? tasks : [];
    const cArr = Array.isArray(contracts) ? contracts : [];
    const pmArr = Array.isArray(permits) ? permits : [];
    const alArr = Array.isArray(alerts) ? alerts : [];

    const blockedTasks = tArr.filter((t: any) => t.status === 'blocked');
    const missingContracts = cArr.filter((c: any) => c.status === 'missing');
    const openPermits = pmArr.filter((p: any) => p.status !== 'approved');
    const openCorrections = pmArr.flatMap((p: any) =>
      (p.corrections || []).filter((c: any) => c.status !== 'complete')
    );

    if (q.includes('block') || q.includes('risk') || q.includes('alert') || q.includes('urgent')) {
      const parts: string[] = [];
      if (missingContracts.length > 0) {
        parts.push(
          `• ${missingContracts.length} missing contract(s): ${missingContracts.map((c: any) => `${c.partner} (${c.type})`).join(', ')}. Executing them automatically unblocks linked SOW tasks.`
        );
      }
      if (blockedTasks.length > 0) {
        parts.push(
          `• ${blockedTasks.length} blocked SOW task(s): ${blockedTasks.map((t: any) => t.title).join(', ')}.`
        );
      }
      if (openCorrections.length > 0) {
        parts.push(`• ${openCorrections.length} open city plan-check correction item(s) across ${openPermits.length} permit(s).`);
      }
      if (parts.length === 0) {
        return {
          text: `Good news — ${activeProj.name} has zero missing contracts, zero blocked SOW tasks, and zero open permit corrections right now.`,
          action: { label: 'View AI Risk Intelligence', view: 'exec_alerts' },
        };
      }
      return {
        text: `Here is what is actively blocking ${activeProj.name} (${alArr.length} live risk alerts):\n${parts.join('\n')}`,
        action:
          missingContracts.length > 0
            ? { label: 'Execute Missing Contract', view: 'exec_contracts' }
            : { label: 'Open AI Alerts', view: 'exec_alerts' },
      };
    }

    if (q.includes('capital') || q.includes('budget') || q.includes('acr') || q.includes('draw') || q.includes('money') || q.includes('cost')) {
      const orig = Number(acr?.summary?.total_original_budget || activeProj.budget || 0);
      const comm = Number(acr?.summary?.total_committed || 0);
      const paid = Number(acr?.summary?.total_paid || 0);
      const lines = acr?.lines?.length || 0;
      return {
        text: `${activeProj.name} Financial Snapshot:\n• Total Budget (ACR): $${(orig / 1e6).toFixed(2)}M across ${lines} tracked cost lines\n• Committed Contracts: $${(comm / 1e6).toFixed(2)}M\n• Paid to Date: $${(paid / 1e6).toFixed(2)}M\n• Lien Waiver Gate: Active (draws cannot fund without verified waivers).`,
        action: { label: 'Open Capital & Draws', view: 'exec_capital' },
      };
    }

    if (q.includes('permit') || q.includes('correction') || q.includes('city')) {
      return {
        text: `${activeProj.name} has ${pmArr.length} tracked permit(s) — ${openPermits.length} still in progress and ${openCorrections.length} open city plan-check correction item(s). You can log new corrections or mark items complete directly in the Permit Tracker.`,
        action: { label: 'Open Permit Tracker', view: 'exec_permits' },
      };
    }

    if (q.includes('contract') || q.includes('agreement') || q.includes('vendor')) {
      const executed = cArr.filter((c: any) => c.status === 'executed').length;
      const pending = cArr.filter((c: any) => c.status === 'pending').length;
      return {
        text: `${activeProj.name} Contracts Summary: ${executed} executed, ${pending} pending, and ${missingContracts.length} missing.${
          missingContracts.length > 0
            ? ` Priority action: execute ${missingContracts[0].partner} (${missingContracts[0].type}) to unblock SOW work.`
            : ''
        }`,
        action: { label: 'Open Contracts & Agreements', view: 'exec_contracts' },
      };
    }

    if (q.includes('next') || q.includes('step') || q.includes('funnel') || q.includes('flow')) {
      return {
        text: `Across your workspace: ${dealsCount} pre-dev deals in Deal Pipeline and ${pArr.length} active projects in Portfolio. On ${activeProj.name}, your immediate next steps are:\n1. Clear ${missingContracts.length} missing contract(s) to unblock SOW tasks.\n2. Resolve ${openCorrections.length} open city permit correction item(s).\n3. Prepare your next lender draw in Capital & Draws.`,
        action: { label: 'Open DealCycle Funnel', view: 'funnel' },
      };
    }

    return {
      text: `Live Workspace Pulse (${activeView.replace('exec_', '').replace('_', ' ')}):\n• Active Projects: ${pArr.length} (Primary: ${activeProj.name})\n• SOW Tasks: ${tArr.length} total (${blockedTasks.length} blocked)\n• Contracts: ${cArr.length} (${missingContracts.length} missing)\n• Permits: ${pmArr.length} (${openCorrections.length} open city corrections)\n• Live AI Alerts: ${alArr.length}\n\nAsk me about blockers, permits, contracts, capital/ACR, or your next step.`,
      action: { label: 'Open Project Overview', view: 'exec_project' },
    };
  };

  const handleSend = async (promptText?: string) => {
    const clean = (promptText ?? input).trim();
    if (!clean || busy) return;
    setInput('');
    setMessages((prev) => [...prev, { id: `u-${Date.now()}`, role: 'user', text: clean }]);
    setBusy(true);
    try {
      const localReply = await answerFromLiveState(clean);
      let finalText = localReply.text;
      let routingMeta: CycleMessage['routing'] | undefined;

      if (getStoredToken()) {
        try {
          const llm = await devosApi.chatWithCycle({
            prompt: clean,
            projectId: selectedProjectId && selectedProjectId !== 'auto' ? selectedProjectId : undefined,
            modelOverride,
            contextSnapshot: localReply.text,
          });
          if (llm?.dossierMeta) {
            setDossierMeta({
              includedModules: llm.dossierMeta.includedModules || [],
              lockedModules: llm.dossierMeta.lockedModules || [],
              mismatches: llm.dossierMeta.mismatches || [],
            });
          }
          if (llm?.routing) {
            routingMeta = {
              lane: llm.routing.lane,
              model: llm.routing.model,
              zdr: llm.routing.zdr,
              steppedDown: llm.routing.steppedDown,
              live: llm.live,
            };
          }
          if (llm?.reply) {
            finalText = llm.reply;
          }
        } catch {
          // Graceful fallback to deterministic workspace answer
        }
      }

      setMessages((prev) => [
        ...prev,
        { id: `c-${Date.now()}`, role: 'cycle', text: finalText, action: localReply.action, routing: routingMeta },
      ]);
    } catch {
      setMessages((prev) => [
        ...prev,
        { id: `c-${Date.now()}`, role: 'cycle', text: 'I could not reach the live workspace right now. Please try again in a moment.' },
      ]);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      {/* Floating "Ask Cycle" Launcher Button (mobile only; desktop docks cleanly in sidebar footer to never overlap page content) */}
      {!open && (
        <button
          onClick={() => setOpen(true)}
          className="lg:hidden fixed bottom-4 right-4 z-50 px-3.5 py-2 rounded-full bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-bold text-xs shadow-2xl shadow-emerald-950/60 flex items-center gap-1.5 cursor-pointer transition-transform hover:scale-105"
          title="Open Cycle — Built-in DealCycle AI Agent"
        >
          <Sparkles className="w-4 h-4" />
          <span>Ask Cycle</span>
        </button>
      )}

      {/* Slide-Over Cycle AI Agent Drawer */}
      {open && (
        <div className="fixed bottom-5 right-5 z-50 w-[360px] max-w-[calc(100vw-24px)] h-[520px] max-h-[calc(100vh-40px)] bg-slate-900 border border-emerald-500/40 rounded-2xl shadow-2xl flex flex-col overflow-hidden">
          {/* Header */}
          <div className="px-4 py-3 bg-slate-950 border-b border-slate-800 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-emerald-500/15 border border-emerald-500/40 flex items-center justify-center text-emerald-400">
                <Sparkles className="w-4 h-4" />
              </div>
              <div>
                <div className="text-sm font-bold text-white flex items-center gap-1.5">
                  <span>Cycle</span>
                  <span className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 uppercase">
                    Built-In AI
                  </span>
                </div>
                <div className="text-[10px] text-slate-400 flex items-center gap-1">
                  <ShieldCheck className="w-3 h-3 text-emerald-400" />
                  <span>Tenant-isolated · Included in DealCycle</span>
                </div>
              </div>
            </div>
            <button
              onClick={() => setOpen(false)}
              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
              aria-label="Close Cycle"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Active Deal / Project Scope + Live Role-Firewalled Context Chips */}
          {projects.length > 0 && (
            <div className="px-3 py-2 bg-slate-950 border-b border-slate-800 space-y-1.5">
              <div className="flex items-center gap-2">
                <span className="text-[9px] font-mono uppercase text-slate-400 shrink-0">Deal Brain</span>
                <select
                  value={selectedProjectId}
                  onChange={(e) => setSelectedProjectId(e.target.value)}
                  className="flex-1 bg-slate-900 border border-emerald-500/35 rounded-md px-2 py-1 text-[10px] text-white font-semibold cursor-pointer truncate"
                >
                  {projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.units || 0}u)
                    </option>
                  ))}
                </select>
              </div>
              {dossierMeta && (
                <div className="flex flex-wrap gap-1">
                  {dossierMeta.includedModules.slice(0, 7).map((m) => (
                    <span key={m} className="px-1.5 py-0.2 rounded bg-emerald-500/10 border border-emerald-500/25 text-[9px] font-mono text-emerald-300">
                      ✓ {m}
                    </span>
                  ))}
                  {dossierMeta.lockedModules.map((m) => (
                    <span key={m} className="px-1.5 py-0.2 rounded bg-rose-500/10 border border-rose-500/25 text-[9px] font-mono text-rose-300 inline-flex items-center gap-0.5">
                      <Lock className="w-2.5 h-2.5" /> {m}
                    </span>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* ZDR Model Selector Bar */}
          <div className="px-3 py-2 bg-slate-950/90 border-b border-slate-800 flex items-center gap-2">
            <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 font-mono text-[9px] uppercase shrink-0">
              {openRouterLive ? 'ZDR Live' : 'ZDR Ready'}
            </span>
            <select
              value={modelOverride}
              onChange={(e) => setModelOverride(e.target.value)}
              className="flex-1 bg-slate-900 border border-slate-800 rounded-md px-2 py-1 text-[10px] text-slate-200 font-mono cursor-pointer truncate"
              title="OpenRouter ZDR 4-Lane Auto-Router"
            >
              {curatedModels.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label}
                </option>
              ))}
            </select>
          </div>

          {/* Quick Prompt Chips */}
          <div className="px-3 py-2 bg-slate-950/60 border-b border-slate-800/80 flex flex-wrap gap-1.5">
            {[
              'Deal-wide snapshot',
              'Architect specs & mismatches',
              'Open RFIs & site photos',
              'What is blocking my project?',
              'Summarize capital & ACR',
            ].map((chip) => (
              <button
                key={chip}
                onClick={() => handleSend(chip)}
                className="px-2.5 py-1 rounded-full bg-slate-900 hover:bg-slate-800 border border-slate-700 hover:border-emerald-500/40 text-[10px] text-slate-300 hover:text-emerald-300 cursor-pointer transition-colors"
              >
                {chip}
              </button>
            ))}
          </div>

          {/* Messages Feed */}
          <div className="flex-1 overflow-y-auto p-4 space-y-3 text-xs">
            {messages.map((m) => (
              <div key={m.id} className={`flex flex-col ${m.role === 'user' ? 'items-end' : 'items-start'}`}>
                <div
                  className={`max-w-[90%] rounded-xl px-3.5 py-2.5 whitespace-pre-line leading-relaxed ${
                    m.role === 'user'
                      ? 'bg-emerald-400 text-slate-950 font-medium'
                      : 'bg-slate-950 border border-slate-800 text-slate-200'
                  }`}
                >
                  {m.text}
                </div>
                {m.role === 'cycle' && (
                  <button
                    type="button"
                    onClick={() => speakCycleText(m.text)}
                    className="mt-1 text-[10px] text-slate-400 hover:text-emerald-300 inline-flex items-center gap-1 cursor-pointer"
                    title="Read this response aloud"
                  >
                    <Volume2 className="w-3 h-3" /> Read Aloud
                  </button>
                )}
                {m.routing && (
                  <div className="mt-1 text-[9px] font-mono text-slate-500 flex items-center gap-1.5">
                    <span className="text-emerald-400/90">
                      {m.routing.zdr ? 'ZDR' : 'STD'} · {m.routing.lane} → {m.routing.model}
                    </span>
                    {m.routing.steppedDown && <span className="text-amber-400">(stepped-down)</span>}
                  </div>
                )}
                {m.action && (
                  <button
                    onClick={() => {
                      onNavigate(m.action!.view);
                      setOpen(false);
                    }}
                    className="mt-1.5 px-3 py-1 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30 text-emerald-300 text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
                  >
                    <span>{m.action.label}</span>
                    <ArrowRight className="w-3 h-3" />
                  </button>
                )}
              </div>
            ))}
            {busy && <div className="text-[11px] text-emerald-400 animate-pulse">Cycle is checking live workspace data...</div>}
            <div ref={endRef} />
          </div>

          {/* Composer */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSend();
            }}
            className="p-3 bg-slate-950 border-t border-slate-800 flex gap-2"
          >
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask Cycle about deals, blockers, draws..."
              className="flex-1 bg-slate-900 border border-slate-800 rounded-lg px-3 py-2 text-xs text-slate-200 focus:outline-none focus:border-emerald-500/50"
            />
            <button
              type="submit"
              disabled={busy || !input.trim()}
              className="px-3 py-2 rounded-lg bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-bold cursor-pointer disabled:opacity-50"
            >
              <Send className="w-3.5 h-3.5" />
            </button>
          </form>
        </div>
      )}
    </>
  );
};
