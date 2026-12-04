import React, { useEffect, useState } from 'react';
import {
  Building2,
  ClipboardList,
  FileCheck,
  Landmark,
  DollarSign,
  MessageSquare,
  AlertTriangle,
  CheckCircle2,
  Plus,
  Send,
} from 'lucide-react';
import { devosApi, DevosUser } from '../utils/devosApi';
import { ProjectFinancePanel } from './ProjectFinancePanel';

interface Props {
  user: DevosUser | null;
  onStatus: (msg: string) => void;
  onError: (msg: string) => void;
}

const PHASES = ['predevelopment', 'entitlements', 'design', 'financing', 'construction', 'stabilization'];

export const ProjectExecutionHub: React.FC<Props> = ({ user, onStatus, onError }) => {
  const [subTab, setSubTab] = useState<'portfolio' | 'tasks' | 'contracts_permits' | 'capital' | 'messages' | 'alerts'>('portfolio');
  const [projects, setProjects] = useState<any[]>([]);
  const [selectedProjectId, setSelectedProjectId] = useState<string>('');
  const [tasks, setTasks] = useState<any[]>([]);
  const [contracts, setContracts] = useState<any[]>([]);
  const [permits, setPermits] = useState<any[]>([]);
  const [capital, setCapital] = useState<any>(null);
  const [channels, setChannels] = useState<any[]>([]);
  const [activeChannelId, setActiveChannelId] = useState<string>('');
  const [messages, setMessages] = useState<any[]>([]);
  const [alerts, setAlerts] = useState<any[]>([]);

  // Inline quick forms
  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [newTaskDiscipline, setNewTaskDiscipline] = useState('arch');
  const [msgText, setMsgText] = useState('');

  const loadExecutionData = async (pid?: string) => {
    try {
      const projList = await devosApi.listProjects();
      const arr = Array.isArray(projList) ? projList : [];
      setProjects(arr);
      const activeId = pid || selectedProjectId || (arr[0] && arr[0].id) || '';
      setSelectedProjectId(activeId);

      if (!activeId) return;

      const [tRes, cRes, pRes, capRes, chRes, alRes] = await Promise.all([
        devosApi.listTasks(activeId).catch(() => []),
        devosApi.listContracts(activeId).catch(() => []),
        devosApi.listPermits(activeId).catch(() => []),
        devosApi.getCapitalStack(activeId).catch(() => null),
        devosApi.listChannels(activeId).catch(() => []),
        devosApi.listAlerts(activeId).catch(() => []),
      ]);
      setTasks(Array.isArray(tRes) ? tRes : []);
      setContracts(Array.isArray(cRes) ? cRes : []);
      setPermits(Array.isArray(pRes) ? pRes : []);
      setCapital(capRes);
      const chArr = Array.isArray(chRes) ? chRes : [];
      setChannels(chArr);
      const nextCh = activeChannelId && chArr.some((c: any) => c.id === activeChannelId)
        ? activeChannelId
        : (chArr[0]?.id || '');
      setActiveChannelId(nextCh);
      if (nextCh) {
        const mRes = await devosApi.listMessages(nextCh).catch(() => []);
        setMessages(Array.isArray(mRes) ? mRes : []);
      } else {
        setMessages([]);
      }
      setAlerts(Array.isArray(alRes) ? alRes : []);
    } catch (err: any) {
      onError(err.message || 'Failed to load execution data');
    }
  };

  useEffect(() => {
    loadExecutionData();
  }, []);

  useEffect(() => {
    if (selectedProjectId) loadExecutionData(selectedProjectId);
  }, [selectedProjectId]);

  useEffect(() => {
    if (!activeChannelId) return;
    devosApi.listMessages(activeChannelId).then((m) => setMessages(Array.isArray(m) ? m : [])).catch(() => {});
  }, [activeChannelId]);

  const activeProject = projects.find((p) => p.id === selectedProjectId);

  const handleAddTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTaskTitle.trim() || !selectedProjectId) return;
    onError('');
    try {
      await devosApi.createTask({
        projectId: selectedProjectId,
        title: newTaskTitle.trim(),
        discipline: newTaskDiscipline,
        status: 'not-started',
        partner: 'Assigned Team',
      });
      setNewTaskTitle('');
      await loadExecutionData(selectedProjectId);
      onStatus('SOW Task added to Kanban board.');
    } catch (err: any) {
      onError(err.message || 'Failed to create task');
    }
  };

  const handleMoveTask = async (taskId: string, nextStatus: string) => {
    onError('');
    try {
      await devosApi.updateTaskStatus(taskId, nextStatus);
      await loadExecutionData(selectedProjectId);
      onStatus(`Task moved to ${nextStatus}.`);
    } catch (err: any) {
      onError(err.message || 'Failed to update task');
    }
  };

  const handleExecuteContract = async (contractId: string) => {
    onError('');
    try {
      await devosApi.executeContract(contractId);
      await loadExecutionData(selectedProjectId);
      onStatus('Contract EXECUTED — linked blocked SOW tasks automatically unblocked!');
    } catch (err: any) {
      onError(err.message || 'Failed to execute contract');
    }
  };

  const handleResolveCorrection = async (permitId: string, corrId: string) => {
    onError('');
    try {
      await devosApi.updatePermitCorrection(permitId, corrId, 'complete');
      await loadExecutionData(selectedProjectId);
      onStatus('Permit correction item marked complete.');
    } catch (err: any) {
      onError(err.message || 'Failed to update correction');
    }
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!msgText.trim() || !activeChannelId) return;
    onError('');
    try {
      await devosApi.sendMessage(activeChannelId, {
        text: msgText.trim(),
        sender: user?.name || 'Developer Lead',
        role: user?.role || 'Developer',
      });
      setMsgText('');
      const mRes = await devosApi.listMessages(activeChannelId);
      setMessages(Array.isArray(mRes) ? mRes : []);
    } catch (err: any) {
      onError(err.message || 'Failed to send message');
    }
  };

  const criticalCount = alerts.filter((a) => a.severity === 'critical').length;
  const blockedTasks = tasks.filter((t) => t.status === 'blocked').length;

  return (
    <div className="space-y-4">
      {/* Project Selector + Clean Sub-Nav */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {[
            { id: 'portfolio', label: 'Portfolio & Project', icon: Building2 },
            { id: 'tasks', label: `SOW Kanban (${tasks.length})`, icon: ClipboardList },
            { id: 'contracts_permits', label: `Contracts & Permits`, icon: FileCheck },
            { id: 'capital', label: 'Capital, ACR & Draws', icon: DollarSign },
            { id: 'messages', label: `Messages`, icon: MessageSquare },
            { id: 'alerts', label: `AI Alerts (${alerts.length})`, icon: AlertTriangle },
          ].map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              onClick={() => setSubTab(id as any)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors ${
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

        {projects.length > 0 && (
          <select
            value={selectedProjectId}
            onChange={(e) => setSelectedProjectId(e.target.value)}
            className="bg-slate-950 border border-slate-700 rounded-lg px-3 py-1.5 text-xs text-slate-200"
          >
            {projects.map((p) => (
              <option key={p.id} value={p.id}>{p.name}</option>
            ))}
          </select>
        )}
      </div>

      {/* 1. PORTFOLIO & ACTIVE PROJECT DASHBOARD */}
      {subTab === 'portfolio' && (
        <div className="space-y-5">
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {projects.map((p) => {
              const isSelected = p.id === selectedProjectId;
              return (
                <div
                  key={p.id}
                  onClick={() => setSelectedProjectId(p.id)}
                  className={`bg-slate-900 border rounded-xl p-4 cursor-pointer transition-all ${
                    isSelected ? 'border-emerald-400 ring-1 ring-emerald-400/30' : 'border-slate-800 hover:border-slate-700'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-bold text-white text-sm">{p.name}</div>
                      <div className="text-[11px] text-slate-400 mt-0.5">{p.location || 'Active Development'} · {p.units || 0} units</div>
                    </div>
                    <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-emerald-500/15 text-emerald-300">
                      {p.phase || 'active'}
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-2 mt-3 text-center">
                    <div className="bg-slate-950 rounded-lg p-2">
                      <div className="text-xs font-bold font-mono text-white">
                        ${((Number(p.budget || p.totalBudget || 0)) / 1e6).toFixed(1)}M
                      </div>
                      <div className="text-[9px] text-slate-500 uppercase">Budget</div>
                    </div>
                    <div className="bg-slate-950 rounded-lg p-2">
                      <div className="text-xs font-bold font-mono text-emerald-300">{p.progress || 0}%</div>
                      <div className="text-[9px] text-slate-500 uppercase">Complete</div>
                    </div>
                    <div className="bg-slate-950 rounded-lg p-2">
                      <div className="text-xs font-bold font-mono text-amber-300">{p.units || 0}</div>
                      <div className="text-[9px] text-slate-500 uppercase">Units</div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {activeProject && (
            <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-base font-bold text-white">{activeProject.name}</h3>
                  <p className="text-xs text-slate-400">
                    {activeProject.location || 'United States'} · {activeProject.units || 0} Units · {blockedTasks} blocked SOW task(s) · {criticalCount} critical alert(s)
                  </p>
                </div>
                <div className="flex flex-wrap gap-1.5 text-[11px]">
                  <button onClick={() => setSubTab('tasks')} className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer">Open Kanban</button>
                  <button onClick={() => setSubTab('contracts_permits')} className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer">Contracts &amp; Permits</button>
                  <button onClick={() => setSubTab('capital')} className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer">Capital &amp; Draws</button>
                </div>
              </div>

              {/* 6-Phase Progress Bar */}
              <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5 text-center text-[10px] font-semibold uppercase">
                {PHASES.map((ph, idx) => {
                  const curIdx = Math.max(0, PHASES.indexOf((activeProject.phase || '').toLowerCase()));
                  const isActive = idx === curIdx;
                  const isDone = idx < curIdx;
                  return (
                    <div
                      key={ph}
                      className={`py-2 px-1 rounded-lg border ${
                        isActive
                          ? 'bg-emerald-400 text-slate-950 border-emerald-400'
                          : isDone
                          ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                          : 'bg-slate-950 text-slate-500 border-slate-800'
                      }`}
                    >
                      {ph}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* 2. SOW TASK BOARD (4-COLUMN KANBAN) */}
      {subTab === 'tasks' && (
        <div className="space-y-4">
          <form onSubmit={handleAddTask} className="bg-slate-900 border border-slate-800 rounded-xl p-3.5 flex flex-wrap gap-2 text-xs">
            <input
              value={newTaskTitle}
              onChange={(e) => setNewTaskTitle(e.target.value)}
              placeholder="Add new SOW task (e.g., Final Landscape Stamp)..."
              className="flex-1 min-w-[220px] bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-200"
            />
            <select
              value={newTaskDiscipline}
              onChange={(e) => setNewTaskDiscipline(e.target.value)}
              className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-200"
            >
              <option value="arch">Architectural</option>
              <option value="civil">Civil</option>
              <option value="struct">Structural</option>
              <option value="land">Landscape</option>
              <option value="mep">MEP</option>
            </select>
            <button type="submit" className="px-3.5 py-2 rounded-lg bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-bold flex items-center gap-1 cursor-pointer">
              <Plus className="w-3.5 h-3.5" /> Add Task
            </button>
          </form>

          <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-3">
            {[
              { id: 'not-started', label: 'Not Started', tone: 'text-slate-300' },
              { id: 'in-progress', label: 'In Progress', tone: 'text-sky-300' },
              { id: 'blocked', label: 'Blocked', tone: 'text-rose-400' },
              { id: 'complete', label: 'Complete', tone: 'text-emerald-400' },
            ].map((col) => {
              const colTasks = tasks.filter((t) => t.status === col.id);
              return (
                <div key={col.id} className="bg-slate-900 border border-slate-800 rounded-xl p-3 space-y-2.5">
                  <div className={`text-xs font-bold uppercase tracking-wider flex items-center justify-between ${col.tone}`}>
                    <span>{col.label}</span>
                    <span className="px-2 py-0.5 rounded bg-slate-950 text-[10px] font-mono">{colTasks.length}</span>
                  </div>
                  <div className="space-y-2">
                    {colTasks.length === 0 ? (
                      <div className="text-[11px] text-slate-500 text-center py-4">Empty</div>
                    ) : (
                      colTasks.map((t) => (
                        <div
                          key={t.id}
                          className={`bg-slate-950 border rounded-lg p-3 text-xs space-y-2 ${
                            t.status === 'blocked' ? 'border-rose-500/40' : 'border-slate-800'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1">
                            <span className="px-1.5 py-0.5 rounded bg-slate-800 text-[10px] uppercase font-mono text-slate-300">
                              {t.discipline || 'general'}
                            </span>
                            {t.contractStatus === 'missing' && (
                              <span className="text-[10px] text-rose-400 font-semibold">No Contract</span>
                            )}
                          </div>
                          <div className="font-semibold text-white">{t.title}</div>
                          <div className="text-[10px] text-slate-400">{t.partner || 'Unassigned'}</div>
                          <div className="flex flex-wrap gap-1 pt-1">
                            {col.id !== 'in-progress' && (
                              <button onClick={() => handleMoveTask(t.id, 'in-progress')} className="px-1.5 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-[10px] text-sky-300 cursor-pointer">
                                Start
                              </button>
                            )}
                            {col.id !== 'complete' && (
                              <button onClick={() => handleMoveTask(t.id, 'complete')} className="px-1.5 py-0.5 rounded bg-emerald-500/15 hover:bg-emerald-500/25 text-[10px] text-emerald-300 cursor-pointer">
                                Done
                              </button>
                            )}
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* 3. CONTRACTS & PERMITS */}
      {subTab === 'contracts_permits' && (
        <div className="grid lg:grid-cols-2 gap-5">
          {/* Contracts */}
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-3 text-xs">
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <FileCheck className="w-4 h-4 text-emerald-400" />
              Contracts ({contracts.length})
            </h3>
            <p className="text-[11px] text-slate-400">
              Executing a missing contract automatically unblocks linked SOW tasks on the Kanban board.
            </p>
            {contracts.length === 0 ? (
              <p className="text-slate-500 py-4">No contracts on this project yet.</p>
            ) : (
              <div className="space-y-2">
                {contracts.map((c) => (
                  <div key={c.id} className="bg-slate-950 border border-slate-800 rounded-lg p-3 flex items-center justify-between gap-2">
                    <div>
                      <div className="font-semibold text-white">{c.partner || c.title}</div>
                      <div className="text-[10px] text-slate-400 font-mono">
                        {c.role || c.type} · ${Number(c.value || 0).toLocaleString()}
                      </div>
                    </div>
                    {c.status === 'executed' ? (
                      <span className="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 font-mono text-[10px]">
                        Executed
                      </span>
                    ) : (
                      <button
                        onClick={() => handleExecuteContract(c.id)}
                        className="px-2.5 py-1 rounded-lg bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-bold text-[11px] cursor-pointer"
                      >
                        Execute Now
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Permits & Corrections */}
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-3 text-xs">
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <Landmark className="w-4 h-4 text-sky-400" />
              Permits &amp; City Corrections ({permits.length})
            </h3>
            {permits.length === 0 ? (
              <p className="text-slate-500 py-4">No permits tracked on this project yet.</p>
            ) : (
              <div className="space-y-2.5">
                {permits.map((p) => (
                  <div key={p.id} className="bg-slate-950 border border-slate-800 rounded-lg p-3 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <div className="font-semibold text-white">{p.name}</div>
                        <div className="text-[10px] text-slate-400">{p.jurisdiction} · {p.type}</div>
                      </div>
                      <span className={`px-2 py-0.5 rounded text-[10px] font-mono ${
                        p.status === 'approved' ? 'bg-emerald-500/15 text-emerald-300' :
                        p.status === 'corrections' ? 'bg-rose-500/15 text-rose-300' :
                        'bg-sky-500/15 text-sky-300'
                      }`}>
                        {p.status}
                      </span>
                    </div>
                    {Array.isArray(p.corrections) && p.corrections.length > 0 && (
                      <div className="pt-2 border-t border-slate-800 space-y-1">
                        {p.corrections.map((cor: any) => (
                          <div key={cor.id} className="flex items-center justify-between gap-2 text-[11px]">
                            <span className={cor.status === 'complete' ? 'line-through text-slate-500' : 'text-slate-300'}>
                              • {cor.item || cor.description}
                            </span>
                            {cor.status !== 'complete' ? (
                              <button
                                onClick={() => handleResolveCorrection(p.id, cor.id)}
                                className="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 text-[10px] cursor-pointer shrink-0"
                              >
                                Resolve
                              </button>
                            ) : (
                              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* 4. CAPITAL STACK + LIVE ACR & LENDER DRAWS */}
      {subTab === 'capital' && (
        <div className="space-y-5">
          {capital && Array.isArray(capital.sources) && capital.sources.length > 0 && (
            <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-3 text-xs">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-white">Capital Stack — Sources &amp; Uses</h3>
                <span className="font-mono text-emerald-300 font-bold">
                  Total: ${Number(capital.totalCost || 0).toLocaleString()}
                </span>
              </div>
              <div className="space-y-2">
                {capital.sources.map((src: any, i: number) => {
                  const pct = capital.totalCost ? Math.round((Number(src.amount) / Number(capital.totalCost)) * 100) : 0;
                  return (
                    <div key={i} className="bg-slate-950 border border-slate-800 rounded-lg p-3 space-y-1.5">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-white">{src.name || src.source}</span>
                        <div className="flex items-center gap-2">
                          <span className="px-2 py-0.5 rounded bg-slate-800 text-[10px] font-mono text-slate-300">{src.status || 'committed'}</span>
                          <span className="font-mono text-emerald-300 font-bold">${Number(src.amount || 0).toLocaleString()} ({pct}%)</span>
                        </div>
                      </div>
                      <div className="h-1.5 bg-slate-800 rounded-full overflow-hidden">
                        <div className="h-full bg-emerald-400 rounded-full" style={{ width: `${Math.min(100, pct)}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          <ProjectFinancePanel onStatus={onStatus} onError={onError} />
        </div>
      )}

      {/* 5. IN-PLATFORM MESSAGING */}
      {subTab === 'messages' && (
        <div className="grid lg:grid-cols-12 gap-4 bg-slate-900 border border-slate-800 rounded-xl overflow-hidden min-h-[420px]">
          <div className="lg:col-span-4 border-r border-slate-800 p-4 space-y-2 text-xs">
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Project Channels</div>
            {channels.length === 0 ? (
              <p className="text-slate-500">No channels on this project yet.</p>
            ) : (
              channels.map((ch) => (
                <button
                  key={ch.id}
                  onClick={() => setActiveChannelId(ch.id)}
                  className={`w-full text-left px-3 py-2 rounded-lg font-medium cursor-pointer ${
                    activeChannelId === ch.id
                      ? 'bg-emerald-400/15 text-emerald-300 border border-emerald-500/30'
                      : 'text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  # {ch.name}
                </button>
              ))
            )}
          </div>
          <div className="lg:col-span-8 flex flex-col justify-between p-4 space-y-4">
            <div className="space-y-3 max-h-[320px] overflow-y-auto">
              {messages.length === 0 ? (
                <p className="text-xs text-slate-500 text-center py-8">No messages in this channel yet. Start the thread below.</p>
              ) : (
                messages.map((m) => (
                  <div key={m.id} className="bg-slate-950 border border-slate-800 rounded-lg p-3 text-xs">
                    <div className="flex items-center justify-between mb-1">
                      <span className="font-bold text-white">{m.sender || 'Team Member'}</span>
                      <span className="text-[10px] text-slate-500 font-mono">{m.role || ''}</span>
                    </div>
                    <div className="text-slate-300">{m.text}</div>
                  </div>
                ))
              )}
            </div>
            <form onSubmit={handleSendMessage} className="flex gap-2">
              <input
                value={msgText}
                onChange={(e) => setMsgText(e.target.value)}
                placeholder="Write a message tied to this project channel..."
                className="flex-1 bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-slate-200"
              />
              <button type="submit" className="px-3.5 py-2 rounded-lg bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-bold text-xs flex items-center gap-1 cursor-pointer">
                <Send className="w-3.5 h-3.5" /> Send
              </button>
            </form>
          </div>
        </div>
      )}

      {/* 6. AI RISK ALERTS */}
      {subTab === 'alerts' && (
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-3 text-xs">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-white">Automated Risk Intelligence</h3>
              <p className="text-[11px] text-slate-400">Live deterministic alerts across missing contracts, blocked tasks, permits, and capital gaps.</p>
            </div>
            <span className="px-2.5 py-1 rounded-full bg-emerald-500/15 text-emerald-300 text-[10px] font-mono">
              Live Monitor Active
            </span>
          </div>
          {alerts.length === 0 ? (
            <p className="text-emerald-400 py-6 text-center">Zero active risk alerts on this project.</p>
          ) : (
            <div className="space-y-2">
              {alerts.map((a, idx) => (
                <div
                  key={a.id || idx}
                  className={`rounded-lg border p-3.5 flex items-start justify-between gap-3 ${
                    a.severity === 'critical'
                      ? 'bg-rose-500/10 border-rose-500/30 text-rose-200'
                      : a.severity === 'warning'
                      ? 'bg-amber-500/10 border-amber-500/30 text-amber-200'
                      : 'bg-sky-500/10 border-sky-500/30 text-sky-200'
                  }`}
                >
                  <div>
                    <div className="font-bold">{a.title}</div>
                    <div className="opacity-90 mt-0.5">{a.description || a.message}</div>
                  </div>
                  <span className="px-2 py-0.5 rounded bg-slate-950/60 text-[10px] font-mono uppercase shrink-0">
                    {a.severity || 'info'}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
