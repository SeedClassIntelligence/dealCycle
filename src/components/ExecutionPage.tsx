import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Plus,
  Send,
  AlertTriangle,
  FileCheck,
  Landmark,
  X,
  ClipboardList,
  MessageSquare,
  DollarSign,
  FolderOpen,
  Upload,
  Trash2,
  Mail,
  Copy,
} from 'lucide-react';
import { devosApi, DevosUser } from '../utils/devosApi';
import { ProjectFinancePanel } from './ProjectFinancePanel';
import { FieldOpsPanel } from './FieldOpsPanel';
import { ActiveView } from './Navigation';
import { BRAND } from '../config/brandConfig';

export type ExecutionPageType =
  | 'portfolio'
  | 'project'
  | 'tasks'
  | 'permits'
  | 'contracts'
  | 'capital'
  | 'messages'
  | 'alerts';

interface Props {
  page: ExecutionPageType;
  user: DevosUser | null;
  onNavigate: (view: ActiveView) => void;
  onStatus: (msg: string) => void;
  onError: (msg: string) => void;
}

const PHASES = [
  { key: 'predevelopment', label: 'Predevelopment', short: 'P1' },
  { key: 'entitlements', label: 'Entitlements', short: 'P2' },
  { key: 'design', label: 'Design Dev', short: 'P3' },
  { key: 'financing', label: 'Financing', short: 'P4' },
  { key: 'construction', label: 'Construction', short: 'P5' },
  { key: 'stabilization', label: 'Stabilization', short: 'P6' },
];

function resolvePhaseIndex(phase: unknown): number {
  if (typeof phase === 'number' && Number.isFinite(phase)) {
    return Math.max(0, Math.min(PHASES.length - 1, Math.round(phase) - 1));
  }
  const raw = String(phase ?? '').trim().toLowerCase();
  if (!raw) return 0;
  const asNum = Number(raw);
  if (Number.isFinite(asNum) && asNum >= 1) {
    return Math.max(0, Math.min(PHASES.length - 1, Math.round(asNum) - 1));
  }
  const idx = PHASES.findIndex(
    (x) => x.key === raw || x.label.toLowerCase() === raw || x.short.toLowerCase() === raw
  );
  return idx >= 0 ? idx : 0;
}

function initials(name?: string) {
  if (!name) return '?';
  return String(name)
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w[0].toUpperCase())
    .slice(0, 2)
    .join('');
}

export const ExecutionPage: React.FC<Props> = ({ page, user, onNavigate, onStatus, onError }) => {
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

  // Portfolio: + New Project modal
  const [showNewProject, setShowNewProject] = useState(false);
  const [npName, setNpName] = useState('');
  const [npLocation, setNpLocation] = useState('Las Vegas, NV');
  const [npUnits, setNpUnits] = useState('150');
  const [npBudget, setNpBudget] = useState('42000000');
  const [npPhase, setNpPhase] = useState('predevelopment');

  // SOW Tasks: 3 filters + Add Task modal + 2-column Task Detail modal
  const [disciplineFilter, setDisciplineFilter] = useState('ALL');
  const [partnerFilter, setPartnerFilter] = useState('ALL');
  const [contractFilter, setContractFilter] = useState('ALL');
  const [tasksSubMode, setTasksSubMode] = useState<'board' | 'field' | 'schedule'>('board');
  const [showAddTask, setShowAddTask] = useState(false);
  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [newTaskDiscipline, setNewTaskDiscipline] = useState('arch');
  const [newTaskPartner, setNewTaskPartner] = useState('Arch Studio Inc.');
  const [selectedTask, setSelectedTask] = useState<any | null>(null);
  const [taskReply, setTaskReply] = useState('');
  const [taskNotes, setTaskNotes] = useState<Record<string, { sender: string; text: string }[]>>({});

  // Permits: + Add Permit modal + selected permit for Correction Items panel + 10-Day Notice to Cure
  const [showAddPermit, setShowAddPermit] = useState(false);
  const [pmName, setPmName] = useState('');
  const [pmJurisdiction, setPmJurisdiction] = useState('City of Las Vegas — Bldg');
  const [pmType, setPmType] = useState('Building');
  const [selectedPermitId, setSelectedPermitId] = useState<string | null>(null);
  const [newCorrectionText, setNewCorrectionText] = useState('');
  const [showCureForm, setShowCureForm] = useState(false);
  const [curePartnerName, setCurePartnerName] = useState('');
  const [curePartnerEmail, setCurePartnerEmail] = useState('');
  const [curePartnerRole, setCurePartnerRole] = useState('Civil Engineer');
  const [cureEnvelopeLink, setCureEnvelopeLink] = useState('');
  const [sendingCure, setSendingCure] = useState(false);

  // Contracts: + Upload Contract modal + selected contract detail panel
  const [showAddContract, setShowAddContract] = useState(false);
  const [ctPartner, setCtPartner] = useState('');
  const [ctRole, setCtRole] = useState('Civil');
  const [ctType, setCtType] = useState('Civil Engineering Services');
  const [ctValue, setCtValue] = useState('185000');
  const [ctStatus, setCtStatus] = useState('pending');
  const [selectedContractId, setSelectedContractId] = useState<string | null>(null);

  // Messages + Email Thread Capture
  const [msgText, setMsgText] = useState('');
  const [linkedTaskTag, setLinkedTaskTag] = useState('');
  const [showAddChannel, setShowAddChannel] = useState(false);
  const [newChannelName, setNewChannelName] = useState('');
  const [showImportEmail, setShowImportEmail] = useState(false);
  const [emailFrom, setEmailFrom] = useState('');
  const [emailSubject, setEmailSubject] = useState('');
  const [emailBody, setEmailBody] = useState('');
  const [importingEmail, setImportingEmail] = useState(false);

  const loadData = async (pid?: string) => {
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
      const tArr = Array.isArray(tRes) ? tRes : [];
      const cArr = Array.isArray(cRes) ? cRes : [];
      const pArr = Array.isArray(pRes) ? pRes : [];
      setTasks(tArr);
      setContracts(cArr);
      setPermits(pArr);
      if (!selectedPermitId && pArr.length > 0) {
        const withCorr = pArr.find((p: any) => p.status === 'corrections' || (p.corrections && p.corrections.length > 0));
        setSelectedPermitId((withCorr || pArr[0]).id);
      }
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
    loadData();
  }, [page]);

  useEffect(() => {
    if (selectedProjectId) loadData(selectedProjectId);
  }, [selectedProjectId]);

  useEffect(() => {
    if (!activeChannelId) return;
    devosApi.listMessages(activeChannelId).then((m) => setMessages(Array.isArray(m) ? m : [])).catch(() => {});
  }, [activeChannelId]);

  const activeProject = projects.find((p) => p.id === selectedProjectId);

  const handleCreateProject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!npName.trim()) return;
    onError('');
    try {
      const created = await devosApi.createProject({
        name: npName.trim(),
        location: npLocation.trim(),
        units: Number(npUnits) || 100,
        totalBudget: Number(npBudget) || 25000000,
        phase: npPhase,
      });
      setNpName('');
      setShowNewProject(false);
      await loadData(created.id);
      onStatus(`Project "${created.name}" created in PostgreSQL.`);
    } catch (err: any) {
      onError(err.message || 'Failed to create project');
    }
  };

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
        partner: newTaskPartner.trim() || 'Unassigned',
        contractStatus: 'executed',
      });
      setNewTaskTitle('');
      setShowAddTask(false);
      await loadData(selectedProjectId);
      onStatus('SOW Task added to Kanban board.');
    } catch (err: any) {
      onError(err.message || 'Failed to add task');
    }
  };

  const handleMoveTask = async (taskId: string, nextStatus: string) => {
    onError('');
    try {
      await devosApi.updateTaskStatus(taskId, nextStatus);
      await loadData(selectedProjectId);
      if (selectedTask && selectedTask.id === taskId) {
        setSelectedTask({ ...selectedTask, status: nextStatus });
      }
      onStatus(`Task status updated to ${nextStatus}.`);
    } catch (err: any) {
      onError(err.message || 'Failed to update task');
    }
  };

  const handleCreatePermit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pmName.trim() || !selectedProjectId) return;
    onError('');
    try {
      await devosApi.createPermit({
        projectId: selectedProjectId,
        name: pmName.trim(),
        jurisdiction: pmJurisdiction.trim(),
        type: pmType,
        status: 'draft',
      });
      setPmName('');
      setShowAddPermit(false);
      await loadData(selectedProjectId);
      onStatus('Permit added to Permit Tracker.');
    } catch (err: any) {
      onError(err.message || 'Failed to add permit');
    }
  };

  const handleAdvancePermit = async (permitId: string, nextStatus: string) => {
    onError('');
    try {
      await devosApi.updatePermitStatus(permitId, nextStatus);
      await loadData(selectedProjectId);
      onStatus(`Permit status updated to ${nextStatus}.`);
    } catch (err: any) {
      onError(err.message || 'Failed to update permit');
    }
  };

  const handleResolveCorrection = async (permitId: string, corrId: string, nextStatus: string) => {
    onError('');
    try {
      await devosApi.updatePermitCorrection(permitId, corrId, nextStatus);
      await loadData(selectedProjectId);
      onStatus(`Correction item marked ${nextStatus}.`);
    } catch (err: any) {
      onError(err.message || 'Failed to update correction');
    }
  };

  const handleAddCorrection = async (e: React.FormEvent, permitId: string) => {
    e.preventDefault();
    if (!newCorrectionText.trim()) return;
    onError('');
    try {
      await devosApi.addPermitCorrection(permitId, newCorrectionText.trim());
      setNewCorrectionText('');
      await loadData(selectedProjectId);
      onStatus('City correction item added to PostgreSQL.');
    } catch (err: any) {
      onError(err.message || 'Failed to add correction item');
    }
  };

  const handleCreateChannel = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newChannelName.trim() || !selectedProjectId) return;
    onError('');
    try {
      const slug = newChannelName.trim().toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-|-$/g, '');
      const created = await devosApi.createChannel({
        projectId: selectedProjectId,
        name: slug || newChannelName.trim(),
        type: 'project',
      });
      setNewChannelName('');
      setShowAddChannel(false);
      await loadData(selectedProjectId);
      if (created?.id) setActiveChannelId(created.id);
      onStatus(`Channel #${created?.name || slug} created.`);
    } catch (err: any) {
      onError(err.message || 'Failed to create channel');
    }
  };

  const handleCreateContract = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ctPartner.trim() || !selectedProjectId) return;
    onError('');
    try {
      await devosApi.createContract({
        projectId: selectedProjectId,
        partner: ctPartner.trim(),
        role: ctRole,
        type: ctType.trim(),
        value: Number(ctValue) || 0,
        status: ctStatus,
      });
      setCtPartner('');
      setShowAddContract(false);
      await loadData(selectedProjectId);
      onStatus('Contract added and linked to project.');
    } catch (err: any) {
      onError(err.message || 'Failed to add contract');
    }
  };

  const handleExecuteContract = async (contractId: string) => {
    onError('');
    try {
      await devosApi.executeContract(contractId);
      await loadData(selectedProjectId);
      onStatus('Contract EXECUTED — linked blocked SOW tasks automatically unblocked!');
    } catch (err: any) {
      onError(err.message || 'Failed to execute contract');
    }
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!msgText.trim() || !activeChannelId) return;
    onError('');
    try {
      const prefix = linkedTaskTag ? `[SOW: ${linkedTaskTag}] ` : '';
      await devosApi.sendMessage(activeChannelId, {
        text: `${prefix}${msgText.trim()}`,
        sender: user?.name || 'Developer Lead',
        role: user?.role || 'Developer',
      });
      setMsgText('');
      setLinkedTaskTag('');
      const mRes = await devosApi.listMessages(activeChannelId);
      setMessages(Array.isArray(mRes) ? mRes : []);
    } catch (err: any) {
      onError(err.message || 'Failed to send message');
    }
  };

  const ProjectPicker = () =>
    projects.length > 0 ? (
      <select
        value={selectedProjectId}
        onChange={(e) => setSelectedProjectId(e.target.value)}
        className="bg-slate-900 border border-slate-700 rounded-lg px-3 py-1.5 text-xs text-slate-200 cursor-pointer"
      >
        {projects.map((p) => (
          <option key={p.id} value={p.id}>{p.name}</option>
        ))}
      </select>
    ) : null;

  // ══════════════════════════════════════════════════════════════
  // 1. PORTFOLIO (Verbatim to DeveloperOS Portfolio PDF)
  // ══════════════════════════════════════════════════════════════
  if (page === 'portfolio') {
    const totalUnits = projects.reduce((s, p) => s + Number(p.units || 0), 0);
    const affordableUnits = projects.reduce(
      (s, p) => s + Number(p.affordable_units ?? p.affordableUnits ?? p.units ?? 0),
      0
    );

    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-2xl font-bold text-white tracking-tight">Portfolio</h2>
            <p className="text-xs text-slate-400 mt-0.5">All active development projects — click any card to open</p>
          </div>
          <button
            onClick={() => setShowNewProject(!showNewProject)}
            className="px-3.5 py-2 rounded-lg bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-bold text-xs flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" /> New Project
          </button>
        </div>

        {showNewProject && (
          <form onSubmit={handleCreateProject} className="bg-slate-900 border border-emerald-500/40 rounded-xl p-4 grid sm:grid-cols-5 gap-3 text-xs">
            <input required value={npName} onChange={(e) => setNpName(e.target.value)} placeholder="Project Name" className="sm:col-span-2 bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-200" />
            <input value={npLocation} onChange={(e) => setNpLocation(e.target.value)} placeholder="City, ST" className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-200" />
            <input type="number" value={npUnits} onChange={(e) => setNpUnits(e.target.value)} placeholder="Units" className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-200 font-mono" />
            <input type="number" value={npBudget} onChange={(e) => setNpBudget(e.target.value)} placeholder="Budget ($)" className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-200 font-mono" />
            <select value={npPhase} onChange={(e) => setNpPhase(e.target.value)} className="sm:col-span-2 bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-200">
              {PHASES.map((ph) => <option key={ph.key} value={ph.key}>{ph.label}</option>)}
            </select>
            <div className="sm:col-span-3 flex justify-end gap-2">
              <button type="button" onClick={() => setShowNewProject(false)} className="px-3 py-2 text-slate-400 cursor-pointer">Cancel</button>
              <button type="submit" className="px-4 py-2 rounded-lg bg-emerald-400 text-slate-950 font-bold cursor-pointer">Create Project</button>
            </div>
          </form>
        )}

        {/* 4 KPI Stat Boxes */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
            <div className="text-3xl font-bold font-mono text-white">{projects.length}</div>
            <div className="text-[10px] uppercase tracking-wider text-slate-400 mt-1">Active Projects</div>
          </div>
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
            <div className="text-3xl font-bold font-mono text-emerald-400">{totalUnits.toLocaleString()}</div>
            <div className="text-[10px] uppercase tracking-wider text-slate-400 mt-1">Total Units</div>
          </div>
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
            <div className="text-3xl font-bold font-mono text-teal-300">{affordableUnits.toLocaleString()}</div>
            <div className="text-[10px] uppercase tracking-wider text-slate-400 mt-1">Affordable Units</div>
          </div>
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
            <div className="text-3xl font-bold font-mono text-rose-400">{alerts.length}</div>
            <div className="text-[10px] uppercase tracking-wider text-slate-400 mt-1">Open Alerts</div>
          </div>
        </div>

        {/* 3-Column Project Cards with Top Status Accent Bar */}
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {projects.map((p) => {
            const phIdx = resolvePhaseIndex(p.phase);
            const phObj = PHASES[phIdx] || PHASES[0];
            const status = String(p.status || 'on-track').toLowerCase();
            const isBlocked = status === 'blocked';
            const isRisk = status === 'at-risk';
            const topBar = isBlocked ? 'bg-rose-500' : isRisk ? 'bg-amber-400' : 'bg-emerald-400';
            const dotCls = isBlocked ? 'bg-rose-400' : isRisk ? 'bg-amber-400' : 'bg-emerald-400';
            const statusTxt = isBlocked ? 'Blocked' : isRisk ? 'At Risk' : 'On Track';
            const statusCol = isBlocked ? 'text-rose-400' : isRisk ? 'text-amber-300' : 'text-emerald-400';
            const pct = Number(p.progress || (phIdx + 1) * 15);
            const projAlerts = p.id === selectedProjectId ? alerts.length : 0;

            return (
              <div
                key={p.id}
                onClick={() => {
                  setSelectedProjectId(p.id);
                  onNavigate('exec_project');
                }}
                className="bg-slate-900 border border-slate-800 hover:border-emerald-500/50 rounded-xl overflow-hidden cursor-pointer transition-all hover:-translate-y-0.5"
              >
                <div className={`h-1 w-full ${topBar}`} />
                <div className="p-5 space-y-4">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-bold text-white text-base leading-snug">{p.name}</div>
                      <div className="text-[11px] text-slate-400 mt-1">
                        {p.city || p.location || p.program || 'Multi-State'} · {p.units || 0} Units
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <div className={`flex items-center gap-1.5 text-[11px] font-medium ${statusCol}`}>
                        <span className={`w-2 h-2 rounded-full ${dotCls}`} />
                        <span>{statusTxt}</span>
                      </div>
                      <button
                        type="button"
                        onClick={async (e) => {
                          e.stopPropagation();
                          if (!window.confirm(`Delete project "${p.name}" and its project records from PostgreSQL?`)) return;
                          onError('');
                          try {
                            await devosApi.deleteProject(p.id, true);
                            onStatus(`Deleted project "${p.name}".`);
                            await loadData();
                          } catch (err: any) {
                            onError(err?.message || 'Failed to delete project');
                          }
                        }}
                        className="p-1.5 rounded-lg bg-slate-950 hover:bg-rose-500/20 border border-slate-800 hover:border-rose-500/40 text-slate-500 hover:text-rose-300 cursor-pointer"
                        title="Delete project"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-2 text-center">
                    <div className="bg-slate-950 border border-slate-800/80 rounded-lg p-2.5">
                      <div className="text-sm font-bold font-mono text-white">
                        ${((Number(p.budget || p.totalBudget || 0)) / 1e6).toFixed(1)}M
                      </div>
                      <div className="text-[9px] text-slate-500 uppercase tracking-wider mt-0.5">Budget</div>
                    </div>
                    <div className="bg-slate-950 border border-slate-800/80 rounded-lg p-2.5">
                      <div className="text-sm font-bold font-mono text-white">{pct}%</div>
                      <div className="text-[9px] text-slate-500 uppercase tracking-wider mt-0.5">Complete</div>
                    </div>
                    <div className="bg-slate-950 border border-slate-800/80 rounded-lg p-2.5">
                      <div className="text-sm font-bold font-mono text-emerald-400">{phObj.short}</div>
                      <div className="text-[9px] text-slate-500 uppercase tracking-wider mt-0.5">Phase</div>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <div className="h-1.5 bg-slate-800 rounded-full overflow-hidden">
                      <div className={`h-full rounded-full ${topBar}`} style={{ width: `${Math.min(100, pct)}%` }} />
                    </div>
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-slate-400">{phObj.label}</span>
                      <span className={projAlerts > 0 ? 'text-rose-400 font-semibold' : 'text-slate-500'}>
                        {projAlerts > 0 ? `⚠ ${projAlerts} alerts` : '0 alerts'}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  // ══════════════════════════════════════════════════════════════
  // 2. PROJECT DASHBOARD (Verbatim to DeveloperOS Project PDF)
  // ══════════════════════════════════════════════════════════════
  if (page === 'project') {
    const completeCount = tasks.filter((t) => t.status === 'complete').length;
    const inProgCount = tasks.filter((t) => t.status === 'in-progress').length;
    const blockedCount = tasks.filter((t) => t.status === 'blocked').length;
    const notStartedCount = tasks.filter((t) => t.status === 'not-started').length;
    const curIdx = resolvePhaseIndex(activeProject?.phase);
    const totalUnits = Number(activeProject?.units || 0);
    const tdc = Number(activeProject?.budget || activeProject?.totalBudget || 0);
    const pct = Number(activeProject?.progress || (curIdx + 1) * 15);

    return (
      <div className="space-y-6">
        {/* Top Project Header Card */}
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-6 space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-2xl font-bold text-white tracking-tight">{activeProject?.name || 'Active Project'}</h2>
              <div className="flex flex-wrap items-center gap-2.5 mt-2 text-xs">
                <span className="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 font-medium text-[10px] uppercase">
                  {activeProject?.type || 'Affordable Housing'}
                </span>
                {(() => {
                  const st = String(activeProject?.status || 'on-track').toLowerCase();
                  const isBlk = st === 'blocked';
                  const isRsk = st === 'at-risk';
                  return (
                    <span className={`px-2 py-0.5 rounded border font-medium text-[10px] uppercase flex items-center gap-1 ${
                      isBlk
                        ? 'bg-rose-500/10 text-rose-400 border-rose-500/30'
                        : isRsk
                        ? 'bg-amber-500/10 text-amber-300 border-amber-500/30'
                        : 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'
                    }`}>
                      <span className={`w-1.5 h-1.5 rounded-full ${isBlk ? 'bg-rose-400' : isRsk ? 'bg-amber-400' : 'bg-emerald-400'}`} />
                      {isBlk ? 'Blocked' : isRsk ? 'At Risk' : 'On Track'}
                    </span>
                  );
                })()}
                <span className="text-slate-400">{totalUnits} Units · ${(tdc / 1e6).toFixed(1)}M · LIHTC</span>
                <span className="text-slate-500">{activeProject?.location || 'Las Vegas, NV'}</span>
              </div>
            </div>
            <ProjectPicker />
          </div>

          {/* 6-Phase Connected Step Bar */}
          <div className="grid grid-cols-3 sm:grid-cols-6 border border-slate-800 rounded-lg overflow-hidden text-center text-[10px] font-semibold uppercase tracking-wider">
            {PHASES.map((ph, idx) => (
              <div
                key={ph.key}
                className={`py-2.5 px-2 border-r border-slate-800 last:border-r-0 ${
                  idx === curIdx
                    ? 'bg-emerald-400 text-slate-950 font-bold'
                    : idx < curIdx
                    ? 'bg-emerald-500/15 text-emerald-300'
                    : 'bg-slate-950 text-slate-500'
                }`}
              >
                {ph.label}
              </div>
            ))}
          </div>

          {/* 6 Quick-Action Buttons */}
          <div className="flex flex-wrap gap-2 text-xs">
            {[
              { label: 'View Tasks', view: 'exec_tasks', icon: ClipboardList },
              { label: 'Permits', view: 'exec_permits', icon: Landmark },
              { label: 'Contracts', view: 'exec_contracts', icon: FileCheck },
              { label: 'Messages', view: 'exec_messages', icon: MessageSquare },
              { label: 'Capital Stack', view: 'exec_capital', icon: DollarSign },
              { label: 'Documents', view: 'exec_documents', icon: FolderOpen },
            ].map(({ label, view, icon: Icon }) => (
              <button
                key={view}
                onClick={() => onNavigate(view as ActiveView)}
                className="px-3.5 py-2 rounded-lg bg-slate-950 hover:bg-slate-800 border border-slate-800 hover:border-emerald-500/40 text-slate-200 flex items-center gap-2 cursor-pointer transition-colors"
              >
                <Icon className="w-3.5 h-3.5 text-emerald-400" />
                <span>{label}</span>
              </button>
            ))}
          </div>
        </div>

        {/* 2-Column Project Body (Left: AI Alerts + Recent Activity | Right: Project Metrics + SOW Snapshot) */}
        <div className="grid lg:grid-cols-12 gap-6">
          <div className="lg:col-span-8 space-y-6">
            <div className="space-y-3">
              <div className="text-[10px] font-bold uppercase tracking-widest text-emerald-400 pb-2 border-b border-slate-800">
                ⚠ AI Alerts — Requires Action
              </div>
              {alerts.length === 0 ? (
                <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 text-xs text-emerald-400">
                  All project gates clear — zero active alerts.
                </div>
              ) : (
                alerts.map((a, i) => (
                  <div
                    key={a.id || i}
                    onClick={() => onNavigate(a.type === 'permit' ? 'exec_permits' : 'exec_contracts')}
                    className={`rounded-xl border p-4 cursor-pointer transition-all hover:translate-x-0.5 text-xs ${
                      a.severity === 'critical'
                        ? 'bg-rose-500/10 border-rose-500/30 text-rose-200'
                        : a.severity === 'warning'
                        ? 'bg-amber-500/10 border-amber-500/30 text-amber-200'
                        : 'bg-sky-500/10 border-sky-500/30 text-sky-200'
                    }`}
                  >
                    <div className="font-bold text-white">{a.title}</div>
                    <div className="opacity-85 mt-1">{a.description || a.message}</div>
                  </div>
                ))
              )}
            </div>

            <div className="space-y-3">
              <div className="text-[10px] font-bold uppercase tracking-widest text-emerald-400 pb-2 border-b border-slate-800">
                Recent Activity
              </div>
              <div className="space-y-2.5 text-xs">
                {contracts.slice(0, 2).map((c) => (
                  <div key={c.id} className="bg-slate-900 border border-slate-800 rounded-xl p-3.5 flex items-center gap-3">
                    <FileCheck className="w-4 h-4 text-emerald-400 shrink-0" />
                    <div>
                      <div className="font-semibold text-white">
                        {c.partner && c.partner !== c.type ? `${c.partner} — ${c.type}` : c.type} ({c.status})
                      </div>
                      <div className="text-[11px] text-slate-400">${Number(c.value || 0).toLocaleString()} · Linked to active project SOW</div>
                    </div>
                  </div>
                ))}
                {permits.slice(0, 2).map((pm) => (
                  <div key={pm.id} className="bg-slate-900 border border-slate-800 rounded-xl p-3.5 flex items-center gap-3">
                    <Landmark className="w-4 h-4 text-sky-400 shrink-0" />
                    <div>
                      <div className="font-semibold text-white">{pm.name} — {pm.jurisdiction}</div>
                      <div className="text-[11px] text-slate-400">Status: {pm.status}</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="lg:col-span-4 space-y-6">
            <div className="space-y-2.5">
              <div className="text-[10px] font-bold uppercase tracking-widest text-emerald-400 pb-2 border-b border-slate-800">
                Project Metrics
              </div>
              {[
                [totalUnits, 'Total Units', 'text-white'],
                [Number(activeProject?.affordable_units ?? activeProject?.affordableUnits ?? totalUnits), 'Affordable Units', 'text-teal-300'],
                [`$${(tdc / 1e6).toFixed(1)}M`, 'Total Development Cost', 'text-emerald-400'],
                [`${pct}%`, 'Overall Progress', 'text-emerald-300'],
              ].map(([val, lbl, cls]) => (
                <div key={lbl as string} className="bg-slate-900 border border-slate-800 rounded-xl p-4">
                  <div className={`text-2xl font-bold font-mono ${cls}`}>{val}</div>
                  <div className="text-[10px] uppercase tracking-wider text-slate-400 mt-0.5">{lbl}</div>
                </div>
              ))}
            </div>

            <div className="space-y-2 text-xs">
              <div className="text-[10px] font-bold uppercase tracking-widest text-emerald-400 pb-2 border-b border-slate-800">
                SOW Snapshot
              </div>
              {[
                ['Complete', `${completeCount} task${completeCount === 1 ? '' : 's'}`, 'text-emerald-400'],
                ['In Progress', `${inProgCount} task${inProgCount === 1 ? '' : 's'}`, 'text-sky-300'],
                ['Blocked', `${blockedCount} task${blockedCount === 1 ? '' : 's'}`, 'text-rose-400'],
                ['Not Started', `${notStartedCount} task${notStartedCount === 1 ? '' : 's'}`, 'text-slate-400'],
              ].map(([lbl, val, cls]) => (
                <div key={lbl} className="flex items-center justify-between py-2 border-b border-slate-800/80 last:border-0">
                  <span className="text-slate-400">{lbl}</span>
                  <span className={`font-semibold font-mono ${cls}`}>{val}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ══════════════════════════════════════════════════════════════
  // 3. SOW TASK BOARD (Verbatim to DeveloperOS SOW Tasks PDF + Modal)
  // ══════════════════════════════════════════════════════════════
  if (page === 'tasks') {
    const uniquePartners = Array.from(new Set(tasks.map((t) => t.partner).filter(Boolean)));
    const filteredTasks = tasks.filter((t) => {
      if (disciplineFilter !== 'ALL' && String(t.discipline || '').toLowerCase() !== disciplineFilter) return false;
      if (partnerFilter !== 'ALL' && t.partner !== partnerFilter) return false;
      if (contractFilter === 'MISSING' && t.contractStatus !== 'missing') return false;
      if (contractFilter === 'EXECUTED' && t.contractStatus !== 'executed') return false;
      return true;
    });

    return (
      <div className="space-y-4">
        {/* Compact Mode Switcher: Contract-Gated SOW Board | RFIs, Submittals, Daily Logs & Punch | Milestone Schedule */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap gap-1.5">
            {[
              { id: 'board', label: `SOW Task Board (${tasks.length})` },
              { id: 'field', label: 'RFIs · Submittals · Daily Logs · Punch' },
              { id: 'schedule', label: 'Milestone Schedule' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setTasksSubMode(tab.id as any)}
                className={`px-3 py-1.5 rounded-lg font-semibold cursor-pointer border transition-colors ${
                  tasksSubMode === tab.id
                    ? 'bg-emerald-400 text-slate-950 border-emerald-400'
                    : 'bg-slate-900 text-slate-300 border-slate-800 hover:border-slate-700'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
          {tasksSubMode !== 'board' && <ProjectPicker />}
        </div>

        {tasksSubMode !== 'board' ? (
          <FieldOpsPanel
            projectId={selectedProjectId}
            mode={tasksSubMode}
            tasks={tasks}
            onTasksImported={() => loadData(selectedProjectId)}
            onStatus={onStatus}
            onError={onError}
          />
        ) : (
          <>
        {/* Exact Toolbar: Title + 3 Filter Dropdowns + Add Task */}
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-3.5 flex flex-wrap items-center gap-2.5 text-xs">
          <span className="font-bold text-white text-sm mr-2">SOW Task Board</span>
          <ProjectPicker />
          <select value={disciplineFilter} onChange={(e) => setDisciplineFilter(e.target.value)} className="bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1.5 text-slate-200">
            <option value="ALL">All Disciplines</option>
            <option value="civil">Civil</option>
            <option value="arch">Architectural</option>
            <option value="struct">Structural</option>
            <option value="land">Landscape</option>
          </select>
          <select value={partnerFilter} onChange={(e) => setPartnerFilter(e.target.value)} className="bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1.5 text-slate-200">
            <option value="ALL">All Partners</option>
            {uniquePartners.map((p) => <option key={p} value={p}>{p}</option>)}
          </select>
          <select value={contractFilter} onChange={(e) => setContractFilter(e.target.value)} className="bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1.5 text-slate-200">
            <option value="ALL">All Contracts</option>
            <option value="EXECUTED">Executed Only</option>
            <option value="MISSING">Missing Contract</option>
          </select>
          <button
            onClick={() => setShowAddTask(!showAddTask)}
            className="ml-auto px-3.5 py-1.5 rounded-lg bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-bold flex items-center gap-1 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" /> Add Task
          </button>
        </div>

        {showAddTask && (
          <form onSubmit={handleAddTask} className="bg-slate-900 border border-emerald-500/40 rounded-xl p-4 grid sm:grid-cols-4 gap-3 text-xs">
            <input required value={newTaskTitle} onChange={(e) => setNewTaskTitle(e.target.value)} placeholder="Task Title (e.g., Landscape Plan Stamp)" className="sm:col-span-2 bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-200" />
            <select value={newTaskDiscipline} onChange={(e) => setNewTaskDiscipline(e.target.value)} className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-200">
              <option value="arch">Architectural</option>
              <option value="civil">Civil</option>
              <option value="struct">Structural</option>
              <option value="land">Landscape</option>
            </select>
            <input value={newTaskPartner} onChange={(e) => setNewTaskPartner(e.target.value)} placeholder="Assigned Partner" className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-200" />
            <div className="sm:col-span-4 flex justify-end gap-2">
              <button type="button" onClick={() => setShowAddTask(false)} className="px-3 py-1.5 text-slate-400 cursor-pointer">Cancel</button>
              <button type="submit" className="px-4 py-1.5 rounded-lg bg-emerald-400 text-slate-950 font-bold cursor-pointer">Create Task</button>
            </div>
          </form>
        )}

        {/* 4-Column Kanban Board */}
        <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-0 border border-slate-800 rounded-xl overflow-hidden bg-slate-950">
          {[
            { id: 'not-started', label: '⬡ Not Started', hdr: 'text-slate-300', badge: 'bg-slate-800 text-slate-300' },
            { id: 'in-progress', label: '◈ In Progress', hdr: 'text-sky-300', badge: 'bg-sky-500/15 text-sky-300' },
            { id: 'blocked', label: '⊗ Blocked', hdr: 'text-rose-400', badge: 'bg-rose-500/15 text-rose-300' },
            { id: 'complete', label: '✓ Complete', hdr: 'text-emerald-400', badge: 'bg-emerald-500/15 text-emerald-300' },
          ].map((col) => {
            const colTasks = filteredTasks.filter((t) => t.status === col.id);
            return (
              <div key={col.id} className="border-r border-slate-800 last:border-r-0 flex flex-col min-h-[460px]">
                <div className="px-4 py-3 bg-slate-900 border-b border-slate-800 flex items-center justify-between">
                  <span className={`text-[11px] font-bold uppercase tracking-wider ${col.hdr}`}>{col.label}</span>
                  <span className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold ${col.badge}`}>{colTasks.length}</span>
                </div>
                <div className="p-3 space-y-2.5 flex-1">
                  {colTasks.map((t) => (
                    <div
                      key={t.id}
                      onClick={() => setSelectedTask(t)}
                      className={`bg-slate-900 border rounded-lg p-3.5 text-xs cursor-pointer transition-all hover:border-emerald-500/40 ${
                        t.status === 'blocked' ? 'border-rose-500/40 bg-rose-500/5' : 'border-slate-800'
                      } ${t.status === 'complete' ? 'opacity-80' : ''}`}
                    >
                      <div className="mb-2">
                        <span className="px-2 py-0.5 rounded bg-slate-800 text-emerald-300 text-[10px] font-medium uppercase">
                          {t.discipline || 'General'}
                        </span>
                      </div>
                      <div className="font-semibold text-white leading-snug mb-3">{t.title}</div>
                      <div className="flex items-center justify-between gap-2 text-[10px]">
                        <div className="flex items-center gap-1.5 text-slate-400 min-w-0">
                          <span className="w-5 h-5 rounded-full bg-slate-800 text-emerald-300 flex items-center justify-center text-[8px] font-bold shrink-0">
                            {initials(t.partner)}
                          </span>
                          <span className="truncate">{t.partner || 'Unassigned'}</span>
                        </div>
                        <span
                          className={`font-semibold shrink-0 ${
                            t.contractStatus === 'missing'
                              ? 'text-rose-400'
                              : t.contractStatus === 'pending'
                              ? 'text-amber-300'
                              : 'text-emerald-400'
                          }`}
                        >
                          {t.contractStatus === 'missing'
                            ? '✕ No Contract'
                            : t.contractStatus === 'pending'
                            ? '◷ Pending'
                            : '✓ Executed'}
                        </span>
                      </div>
                      {t.status === 'blocked' && (
                        <div className="mt-2.5 text-[10px] text-rose-300 bg-rose-500/10 border border-rose-500/20 rounded px-2 py-1">
                          Blocked: {t.contractStatus === 'missing' ? 'awaiting executed contract' : 'dependency pending'}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>

        {/* Exact 2-Column Task Detail Modal */}
        {selectedTask && (
          <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-4" onClick={() => setSelectedTask(null)}>
            <div className="bg-slate-900 border border-slate-700 rounded-2xl max-w-3xl w-full max-h-[90vh] overflow-y-auto shadow-2xl" onClick={(e) => e.stopPropagation()}>
              <div className="px-6 py-5 border-b border-slate-800 flex items-start justify-between gap-3">
                <div>
                  <h3 className="text-xl font-bold text-white">{selectedTask.title}</h3>
                  <div className="flex gap-2 mt-2">
                    <span className="px-2 py-0.5 rounded bg-slate-800 text-emerald-300 text-[10px] font-semibold uppercase">{selectedTask.discipline || 'General'}</span>
                    <span className={`px-2 py-0.5 rounded text-[10px] font-semibold uppercase ${
                      selectedTask.contractStatus === 'missing'
                        ? 'bg-rose-500/15 text-rose-300'
                        : selectedTask.contractStatus === 'pending'
                        ? 'bg-amber-500/15 text-amber-300'
                        : 'bg-emerald-500/15 text-emerald-300'
                    }`}>
                      {selectedTask.contractStatus === 'missing'
                        ? '✕ Contract Missing'
                        : selectedTask.contractStatus === 'pending'
                        ? '◷ Contract Pending'
                        : '✓ Contract Executed'}
                    </span>
                  </div>
                </div>
                <button onClick={() => setSelectedTask(null)} className="w-8 h-8 rounded-lg bg-slate-950 border border-slate-800 flex items-center justify-center text-slate-400 hover:text-white cursor-pointer">
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="grid md:grid-cols-12 text-xs">
                <div className="md:col-span-8 p-6 border-b md:border-b-0 md:border-r border-slate-800 space-y-5">
                  <div>
                    <div className="text-[10px] font-bold uppercase tracking-widest text-emerald-400 mb-2">Description</div>
                    <div className="bg-slate-950 border border-slate-800 rounded-lg p-3.5 text-slate-300 leading-relaxed">
                      {selectedTask.description || `SOW deliverable assigned to ${selectedTask.partner || 'project team'} under ${activeProject?.name || 'active project'}.`}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] font-bold uppercase tracking-widest text-emerald-400 mb-2">Assigned Partner</div>
                    <div className="flex items-center gap-2.5 text-white font-medium">
                      <span className="w-7 h-7 rounded-full bg-slate-800 text-emerald-300 flex items-center justify-center text-[10px] font-bold">
                        {initials(selectedTask.partner)}
                      </span>
                      <span>{selectedTask.partner || 'Unassigned'}</span>
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] font-bold uppercase tracking-widest text-emerald-400 mb-2">Files &amp; Documents</div>
                    <button
                      onClick={() => { setSelectedTask(null); onNavigate('exec_documents'); }}
                      className="w-full border border-dashed border-slate-700 hover:border-emerald-400 rounded-lg p-4 text-slate-400 hover:text-emerald-300 flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <Upload className="w-4 h-4" /> Open Blueprint &amp; Document Vault
                    </button>
                  </div>
                  <div>
                    <div className="text-[10px] font-bold uppercase tracking-widest text-emerald-400 mb-2">Messages — Tied to This Task (Persisted)</div>
                    <div className="space-y-2 mb-2.5 max-h-36 overflow-y-auto">
                      {(() => {
                        const tag = `[SOW: ${selectedTask.title}]`;
                        const persisted = messages
                          .filter((m) => String(m.text || '').startsWith(tag))
                          .map((m) => ({ sender: m.sender || 'Team', text: String(m.text).slice(tag.length).trim() }));
                        const combined = [...persisted, ...(taskNotes[selectedTask.id] || [])];
                        if (combined.length === 0) {
                          return (
                            <div className="bg-slate-950 border border-slate-800 rounded-lg p-2.5 text-slate-400">
                              No task-specific messages yet. Post below to log directly to PostgreSQL &amp; the project channel.
                            </div>
                          );
                        }
                        return combined.map((n, idx) => (
                          <div key={idx} className="bg-slate-950 border border-slate-800 rounded-lg p-2.5">
                            <div className="text-[9px] uppercase text-slate-500 font-semibold">{n.sender}</div>
                            <div className="text-slate-300 mt-0.5">{n.text}</div>
                          </div>
                        ));
                      })()}
                    </div>
                    <form
                      onSubmit={async (e) => {
                        e.preventDefault();
                        if (!taskReply.trim()) return;
                        const clean = taskReply.trim();
                        setTaskReply('');
                        if (activeChannelId) {
                          try {
                            await devosApi.sendMessage(activeChannelId, {
                              text: `[SOW: ${selectedTask.title}] ${clean}`,
                              sender: user?.name || 'Developer Lead',
                              role: user?.role || 'Developer',
                            });
                            const mRes = await devosApi.listMessages(activeChannelId);
                            setMessages(Array.isArray(mRes) ? mRes : []);
                            onStatus('Task comment saved to PostgreSQL.');
                            return;
                          } catch {
                            // fallback below
                          }
                        }
                        setTaskNotes((prev) => ({
                          ...prev,
                          [selectedTask.id]: [...(prev[selectedTask.id] || []), { sender: user?.name || 'Developer', text: clean }],
                        }));
                      }}
                      className="flex gap-2"
                    >
                      <input value={taskReply} onChange={(e) => setTaskReply(e.target.value)} placeholder="Add a persisted comment tied to this task..." className="flex-1 bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-200" />
                      <button type="submit" className="px-3 py-2 rounded-lg bg-emerald-400 text-slate-950 font-bold cursor-pointer">→</button>
                    </form>
                  </div>
                </div>

                <div className="md:col-span-4 p-5 space-y-5">
                  <div>
                    <div className="text-[10px] font-bold uppercase tracking-widest text-emerald-400 mb-2">Status</div>
                    <div className="space-y-1.5">
                      {[
                        ['not-started', '⬡ Not Started'],
                        ['in-progress', '◈ In Progress'],
                        ['blocked', '⊗ Blocked'],
                        ['complete', '✓ Complete'],
                      ].map(([st, lbl]) => (
                        <button
                          key={st}
                          onClick={() => handleMoveTask(selectedTask.id, st)}
                          className={`w-full text-left px-3 py-2 rounded-lg border font-medium cursor-pointer ${
                            selectedTask.status === st
                              ? 'bg-emerald-500/15 border-emerald-400 text-emerald-300'
                              : 'bg-slate-950 border-slate-800 text-slate-300 hover:border-slate-600'
                          }`}
                        >
                          {lbl}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <div className="text-[10px] font-bold uppercase tracking-widest text-emerald-400 mb-2">Contract</div>
                    {selectedTask.contractStatus === 'missing' ? (
                      <div className="bg-rose-500/10 border border-rose-500/30 rounded-lg p-3 text-rose-200 space-y-2.5">
                        <div>✕ No executed contract found for this partner.</div>
                        <button
                          onClick={() => { setSelectedTask(null); onNavigate('exec_contracts'); }}
                          className="w-full py-1.5 rounded bg-emerald-400 text-slate-950 font-bold cursor-pointer"
                        >
                          Execute Contract
                        </button>
                      </div>
                    ) : (
                      <div className="bg-emerald-500/10 border border-emerald-500/30 rounded-lg p-3 text-emerald-300">
                        ✓ Contract executed and on file.
                      </div>
                    )}
                  </div>

                  <div>
                    <div className="text-[10px] font-bold uppercase tracking-widest text-emerald-400 mb-2">Due Date</div>
                    <div className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 font-mono text-slate-300">
                      {selectedTask.dueDate || '2026-12-31'}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
          </>
        )}
      </div>
    );
  }

  // ══════════════════════════════════════════════════════════════
  // 4. PERMIT TRACKER (Verbatim to DeveloperOS Permits PDF)
  // ══════════════════════════════════════════════════════════════
  if (page === 'permits') {
    const approved = permits.filter((p) => p.status === 'approved').length;
    const review = permits.filter((p) => ['under-review', 'in-review'].includes(String(p.status || '').toLowerCase())).length;
    const corr = permits.filter((p) => p.status === 'corrections').length;
    const draft = permits.filter((p) => p.status === 'draft').length;
    const activePermit = permits.find((p) => p.id === selectedPermitId) || permits[0];

    return (
      <div className="space-y-6 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-2xl font-bold text-white tracking-tight">Permit Tracker</h2>
            <p className="text-slate-400 mt-0.5">All permits tracked from submission through approval — corrections become tasks</p>
          </div>
          <div className="flex items-center gap-2">
            <ProjectPicker />
            <button
              onClick={() => setShowAddPermit(!showAddPermit)}
              className="px-3.5 py-2 rounded-lg bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> Add Permit
            </button>
          </div>
        </div>

        {showAddPermit && (
          <form onSubmit={handleCreatePermit} className="bg-slate-900 border border-emerald-500/40 rounded-xl p-4 grid sm:grid-cols-4 gap-3">
            <input required value={pmName} onChange={(e) => setPmName(e.target.value)} placeholder="Permit Name (e.g., Building Permit — Type V)" className="sm:col-span-2 bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-200" />
            <input value={pmJurisdiction} onChange={(e) => setPmJurisdiction(e.target.value)} placeholder="Jurisdiction" className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-200" />
            <select value={pmType} onChange={(e) => setPmType(e.target.value)} className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-200">
              <option value="Demo">Demo</option>
              <option value="Building">Building</option>
              <option value="Grading">Grading</option>
              <option value="Fire">Fire</option>
              <option value="Landscape">Landscape</option>
            </select>
            <div className="sm:col-span-4 flex justify-end gap-2">
              <button type="button" onClick={() => setShowAddPermit(false)} className="px-3 py-1.5 text-slate-400 cursor-pointer">Cancel</button>
              <button type="submit" className="px-4 py-1.5 rounded-lg bg-emerald-400 text-slate-950 font-bold cursor-pointer">Save Permit</button>
            </div>
          </form>
        )}

        {/* 4 KPI Stat Boxes */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
            <div className="text-3xl font-bold font-mono text-emerald-400">{approved}</div>
            <div className="text-[10px] uppercase tracking-wider text-slate-400 mt-1">Approved</div>
          </div>
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
            <div className="text-3xl font-bold font-mono text-sky-400">{review}</div>
            <div className="text-[10px] uppercase tracking-wider text-slate-400 mt-1">Under Review</div>
          </div>
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
            <div className="text-3xl font-bold font-mono text-amber-400">{corr}</div>
            <div className="text-[10px] uppercase tracking-wider text-slate-400 mt-1">Corrections Open</div>
          </div>
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
            <div className="text-3xl font-bold font-mono text-white">{draft}</div>
            <div className="text-[10px] uppercase tracking-wider text-slate-400 mt-1">Draft</div>
          </div>
        </div>

        {/* Exact 6-Column Permit Table */}
        <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-x-auto">
          <table className="w-full text-left">
            <thead className="text-[10px] uppercase tracking-wider text-slate-400 border-b border-slate-800 bg-slate-950/60">
              <tr>
                <th className="py-3 px-4">Permit Name</th>
                <th className="py-3 px-4">Jurisdiction</th>
                <th className="py-3 px-4">Type</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4">Last Update</th>
                <th className="py-3 px-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {permits.map((p) => {
                const isCorr = p.status === 'corrections';
                const isDraft = p.status === 'draft';
                return (
                  <tr
                    key={p.id}
                    onClick={() => setSelectedPermitId(p.id)}
                    className={`cursor-pointer transition-colors ${
                      isCorr ? 'bg-amber-500/5 hover:bg-amber-500/10' : 'hover:bg-slate-950/60'
                    }`}
                  >
                    <td className="py-3.5 px-4 font-semibold text-white">{p.name}</td>
                    <td className="py-3.5 px-4 text-slate-300">{p.jurisdiction}</td>
                    <td className="py-3.5 px-4">
                      <span className="px-2 py-0.5 rounded bg-slate-800 text-slate-200 text-[10px] uppercase font-mono">
                        {p.type}
                      </span>
                    </td>
                    <td className="py-3.5 px-4">
                      <span className={`inline-block whitespace-nowrap px-2 py-0.5 rounded text-[10px] font-semibold uppercase ${
                        p.status === 'approved'
                          ? 'bg-emerald-500/20 text-emerald-300'
                          : isCorr
                          ? 'bg-rose-500/15 text-rose-300 border border-rose-500/30'
                          : ['under-review', 'in-review'].includes(String(p.status || '').toLowerCase())
                          ? 'bg-sky-500/15 text-sky-300 border border-sky-500/30'
                          : 'bg-slate-800 text-slate-300'
                      }`}>
                        {p.status === 'approved' ? '✓ Approved' : isCorr ? 'Corrections Open' : ['under-review', 'in-review'].includes(String(p.status || '').toLowerCase()) ? 'Under Review' : p.status}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 font-mono text-slate-400 whitespace-nowrap">
                      {p.lastUpdate || String(p.updatedAt || p.submittedDate || p.approvedDate || '').slice(0, 10) || '—'} {isCorr ? '⚠' : ''}
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      {isCorr ? (
                        <button
                          onClick={(e) => { e.stopPropagation(); setSelectedPermitId(p.id); }}
                          className="px-3 py-1 rounded bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-bold text-[11px] cursor-pointer"
                        >
                          Respond
                        </button>
                      ) : isDraft ? (
                        <button
                          onClick={(e) => { e.stopPropagation(); handleAdvancePermit(p.id, 'under-review'); }}
                          className="px-3 py-1 rounded bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-[11px] cursor-pointer"
                        >
                          Submit
                        </button>
                      ) : (
                        <button
                          onClick={(e) => { e.stopPropagation(); setSelectedPermitId(p.id); }}
                          className="px-3 py-1 rounded bg-slate-950 hover:bg-slate-800 border border-slate-800 text-slate-300 text-[11px] cursor-pointer"
                        >
                          View
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Dedicated Numbered Correction Items Card Below Table (Amber Left Accent) */}
        {activePermit && (
          <div className="bg-slate-900 border border-slate-800 border-l-4 border-l-amber-400 rounded-xl p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="font-bold text-white text-sm flex items-center gap-2">
                <ClipboardList className="w-4 h-4 text-amber-400" />
                <span>{activePermit.name} — Correction Items</span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setShowCureForm(!showCureForm);
                  setCureEnvelopeLink('');
                }}
                className="px-3 py-1.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/40 text-rose-300 font-bold text-[11px] flex items-center gap-1.5 cursor-pointer"
              >
                <AlertTriangle className="w-3.5 h-3.5" /> Issue 10-Day Notice to Cure
              </button>
            </div>

            {showCureForm && (
              <div className="bg-slate-950 border border-rose-500/30 rounded-xl p-4 space-y-3">
                <div className="text-[11px] text-rose-200 font-semibold">
                  Put the responsible Civil Engineer / Architect on a formal SHA-256 documented 10-Day Cure Clock for <span className="text-white">{activePermit.name}</span>:
                </div>
                {cureEnvelopeLink ? (
                  <div className="space-y-2">
                    <div className="text-emerald-300 font-semibold text-xs">
                      ✓ 10-Day Notice to Cure created &amp; partner signing link copied!
                    </div>
                    <div className="bg-slate-900 border border-slate-800 rounded-lg px-3 py-2 font-mono text-[11px] text-emerald-300 break-all">
                      {cureEnvelopeLink}
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard?.writeText(cureEnvelopeLink).catch(() => {});
                          onStatus('10-Day Notice signing link copied.');
                        }}
                        className="px-3 py-1.5 rounded-lg bg-emerald-400 text-slate-950 font-bold cursor-pointer"
                      >
                        Copy Link
                      </button>
                      <a
                        href={`mailto:${encodeURIComponent(curePartnerEmail)}?subject=${encodeURIComponent(`[FORMAL 10-DAY NOTICE TO CURE] ${activePermit.name} (${activePermit.jurisdiction})`)}&body=${encodeURIComponent(`Hi ${curePartnerName},\n\nPlease review and acknowledge the Formal 10-Day Notice to Cure regarding overdue permit deliverables on ${activePermit.name} (${activePermit.jurisdiction}) via this secure DealCycle link:\n\n${cureEnvelopeLink}\n\nThank you,\nDevelopment Team`)}`}
                        className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-white font-semibold"
                      >
                        Email Partner Notice
                      </a>
                    </div>
                  </div>
                ) : (
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      if (!curePartnerName.trim() || !curePartnerEmail.trim()) return;
                      setSendingCure(true);
                      onError('');
                      try {
                        const openItems = (activePermit.corrections || [])
                          .filter((c: any) => c.status !== 'complete')
                          .map((c: any, i: number) => `${i + 1}. ${c.text || c.item || c.description}`)
                          .join('\n');
                        const body = `FORMAL 10-DAY NOTICE TO CURE PERMIT & SCHEDULE DEFAULT\n\nProject: ${activeProject?.name || 'Active Development'}\nPermit: ${activePermit.name} (${activePermit.jurisdiction})\nStatus: ${activePermit.status}\n\nOPEN PLAN-CHECK / PERMIT ITEMS REQUIRING IMMEDIATE ACTION:\n${openItems || 'All pending permit submittal and plan-check deliverables.'}\n\n1. REQUIRED CURE (10 CALENDAR DAYS): Within ten (10) calendar days, ${curePartnerName.trim()} (${curePartnerRole}) must deliver complete, stamped municipal resubmittals and upload native CAD/Civil/Revit working files to DealCycle.\n2. REMEDIES: Failure to cure within 10 calendar days entitles Developer to terminate for cause, transfer work product to a replacement consultant, and offset carrying-cost delay damages.`;
                        const res = await devosApi.createSignatureEnvelope({
                          projectId: selectedProjectId || undefined,
                          documentTitle: `10-Day Notice to Cure — ${activePermit.name}`,
                          documentType: 'Formal 10-Day Notice to Cure',
                          documentBody: body,
                          signerName: curePartnerName.trim(),
                          signerEmail: curePartnerEmail.trim(),
                          signerRole: curePartnerRole,
                        });
                        const link = `${window.location.origin}/?sign=${encodeURIComponent(res.signature.id)}`;
                        setCureEnvelopeLink(link);
                        navigator.clipboard?.writeText(link).catch(() => {});
                        onStatus(`10-Day Notice to Cure issued for ${activePermit.name} — saved in E-Signatures & link copied.`);
                      } catch (err: any) {
                        onError(err?.message || 'Failed to issue 10-Day Notice to Cure');
                      } finally {
                        setSendingCure(false);
                      }
                    }}
                    className="grid sm:grid-cols-3 gap-2.5"
                  >
                    <input
                      required
                      value={curePartnerName}
                      onChange={(e) => setCurePartnerName(e.target.value)}
                      placeholder="Partner / Engineer Name"
                      className="bg-slate-900 border border-slate-800 rounded-lg px-3 py-2 text-slate-200"
                    />
                    <input
                      required
                      type="email"
                      value={curePartnerEmail}
                      onChange={(e) => setCurePartnerEmail(e.target.value)}
                      placeholder="Partner Email"
                      className="bg-slate-900 border border-slate-800 rounded-lg px-3 py-2 text-slate-200"
                    />
                    <select
                      value={curePartnerRole}
                      onChange={(e) => setCurePartnerRole(e.target.value)}
                      className="bg-slate-900 border border-slate-800 rounded-lg px-3 py-2 text-slate-200"
                    >
                      <option>Civil Engineer</option>
                      <option>Architect</option>
                      <option>MEP / Structural Engineer</option>
                      <option>General Contractor</option>
                    </select>
                    <div className="sm:col-span-3 flex justify-end gap-2">
                      <button type="button" onClick={() => setShowCureForm(false)} className="px-3 py-1.5 text-slate-400 cursor-pointer">Cancel</button>
                      <button
                        type="submit"
                        disabled={sendingCure}
                        className="px-4 py-1.5 rounded-lg bg-rose-500 hover:bg-rose-400 text-white font-bold cursor-pointer disabled:opacity-50"
                      >
                        {sendingCure ? 'Issuing…' : 'Generate SHA-256 Notice & Link'}
                      </button>
                    </div>
                  </form>
                )}
              </div>
            )}
            {Array.isArray(activePermit.corrections) && activePermit.corrections.length > 0 ? (
              <div className="divide-y divide-slate-800/80">
                {activePermit.corrections.map((c: any, idx: number) => (
                  <div key={c.id} className="py-2.5 flex items-center justify-between gap-3">
                    <span className={c.status === 'complete' ? 'line-through text-slate-500' : 'text-slate-200'}>
                      {idx + 1}. {c.text || c.item || c.description}
                    </span>
                    <button
                      onClick={() => handleResolveCorrection(activePermit.id, c.id, c.status === 'complete' ? 'in-progress' : 'complete')}
                      className={`px-2.5 py-0.5 rounded text-[10px] font-semibold uppercase cursor-pointer ${
                        c.status === 'complete'
                          ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                          : c.status === 'in-progress'
                          ? 'bg-amber-500/15 text-amber-300 border border-amber-500/30'
                          : 'bg-rose-500/15 text-rose-300 border border-rose-500/30'
                      }`}
                    >
                      {c.status || 'not started'}
                    </button>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-slate-400">No open city correction items on {activePermit.name}.</p>
            )}
            <form onSubmit={(e) => handleAddCorrection(e, activePermit.id)} className="pt-2 border-t border-slate-800 flex gap-2">
              <input
                value={newCorrectionText}
                onChange={(e) => setNewCorrectionText(e.target.value)}
                placeholder="Add city plan-check correction item (e.g., Sheet C-201 storm drain invert)..."
                className="flex-1 bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-200"
              />
              <button
                type="submit"
                className="px-3.5 py-2 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold cursor-pointer shrink-0"
              >
                + Add Item
              </button>
            </form>
          </div>
        )}
      </div>
    );
  }

  // ══════════════════════════════════════════════════════════════
  // 5. CONTRACTS (Verbatim to DeveloperOS Contracts PDF)
  // ══════════════════════════════════════════════════════════════
  if (page === 'contracts') {
    const executed = contracts.filter((c) => c.status === 'executed').length;
    const missing = contracts.filter((c) => c.status === 'missing').length;
    const pending = contracts.filter((c) => c.status === 'pending').length;
    const selectedContract = contracts.find((c) => c.id === selectedContractId);

    return (
      <div className="space-y-6 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-2xl font-bold text-white tracking-tight">Contracts</h2>
            <p className="text-slate-400 mt-0.5">Contract status cross-referenced with SOW tasks — no task proceeds without coverage</p>
          </div>
          <div className="flex items-center gap-2">
            <ProjectPicker />
            <button
              onClick={() => setShowAddContract(!showAddContract)}
              className="px-3.5 py-2 rounded-lg bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> Upload Contract
            </button>
          </div>
        </div>

        {showAddContract && (
          <form onSubmit={handleCreateContract} className="bg-slate-900 border border-emerald-500/40 rounded-xl p-4 grid sm:grid-cols-5 gap-3">
            <input required value={ctPartner} onChange={(e) => setCtPartner(e.target.value)} placeholder="Partner / Entity Name" className="sm:col-span-2 bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-200" />
            <input value={ctRole} onChange={(e) => setCtRole(e.target.value)} placeholder="Role (e.g., Civil)" className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-200" />
            <input value={ctType} onChange={(e) => setCtType(e.target.value)} placeholder="Contract Scope" className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-200" />
            <input type="number" value={ctValue} onChange={(e) => setCtValue(e.target.value)} placeholder="Value ($)" className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-200 font-mono" />
            <select value={ctStatus} onChange={(e) => setCtStatus(e.target.value)} className="sm:col-span-2 bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-200">
              <option value="pending">Pending Signature</option>
              <option value="missing">Missing</option>
              <option value="executed">Executed</option>
            </select>
            <div className="sm:col-span-3 flex justify-end gap-2">
              <button type="button" onClick={() => setShowAddContract(false)} className="px-3 py-1.5 text-slate-400 cursor-pointer">Cancel</button>
              <button type="submit" className="px-4 py-1.5 rounded-lg bg-emerald-400 text-slate-950 font-bold cursor-pointer">Save Contract</button>
            </div>
          </form>
        )}

        {/* 4 KPI Stat Boxes */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
            <div className="text-3xl font-bold font-mono text-emerald-400">{executed}</div>
            <div className="text-[10px] uppercase tracking-wider text-slate-400 mt-1">Executed</div>
          </div>
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
            <div className="text-3xl font-bold font-mono text-rose-400">{missing}</div>
            <div className="text-[10px] uppercase tracking-wider text-slate-400 mt-1">Missing</div>
          </div>
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
            <div className="text-3xl font-bold font-mono text-amber-400">{pending}</div>
            <div className="text-[10px] uppercase tracking-wider text-slate-400 mt-1">Pending Signature</div>
          </div>
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
            <div className="text-3xl font-bold font-mono text-white">{contracts.length}</div>
            <div className="text-[10px] uppercase tracking-wider text-slate-400 mt-1">Total Partners</div>
          </div>
        </div>

        {/* Exact 5-Column Contracts Table */}
        <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-x-auto">
          <table className="w-full text-left">
            <thead className="text-[10px] uppercase tracking-wider text-slate-400 border-b border-slate-800 bg-slate-950/60">
              <tr>
                <th className="py-3 px-4">Partner / Entity</th>
                <th className="py-3 px-4">Role</th>
                <th className="py-3 px-4">Contract Status</th>
                <th className="py-3 px-4">Linked Tasks</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {contracts.map((c) => {
                const linked = tasks.filter(
                  (t) =>
                    (Boolean(t.contractId) && t.contractId === c.id) ||
                    (Boolean(c.partnerId) && Boolean(t.partnerId) && t.partnerId === c.partnerId)
                );
                const blockedLinked = linked.filter((t) => t.status === 'blocked').length;
                return (
                  <tr
                    key={c.id}
                    onClick={() => setSelectedContractId(c.id === selectedContractId ? null : c.id)}
                    className="hover:bg-slate-950/60 cursor-pointer transition-colors"
                  >
                    <td className="py-3.5 px-4">
                      <div className="font-semibold text-white">{c.partner || c.type || 'Partner'}</div>
                      {c.partner && c.type && c.partner !== c.type && (
                        <div className="text-[11px] text-slate-400 mt-0.5">{c.type}</div>
                      )}
                    </td>
                    <td className="py-3.5 px-4">
                      <span className="inline-block whitespace-nowrap px-2 py-0.5 rounded bg-slate-800 text-emerald-300 text-[10px] uppercase font-mono">
                        {c.role || 'Partner'}
                      </span>
                    </td>
                    <td className="py-3.5 px-4">
                      <span className={`inline-block whitespace-nowrap px-2 py-0.5 rounded text-[10px] font-semibold uppercase ${
                        c.status === 'executed'
                          ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                          : c.status === 'missing'
                          ? 'bg-rose-500/15 text-rose-300 border border-rose-500/30'
                          : 'bg-amber-500/15 text-amber-300 border border-amber-500/30'
                      }`}>
                        {c.status === 'executed' ? '✓ Executed' : c.status === 'missing' ? '✕ Missing' : '⏳ Pending'}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-slate-300">
                      {blockedLinked > 0 ? (
                        <span className="text-rose-400 font-medium">{blockedLinked} task{blockedLinked === 1 ? '' : 's'} blocked</span>
                      ) : (
                        `${linked.length} task${linked.length === 1 ? '' : 's'}`
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      {c.status !== 'executed' ? (
                        <button
                          onClick={(e) => { e.stopPropagation(); handleExecuteContract(c.id); }}
                          className="px-3 py-1 rounded bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-bold text-[11px] cursor-pointer"
                        >
                          Execute Now
                        </button>
                      ) : (
                        <button
                          onClick={(e) => { e.stopPropagation(); setSelectedContractId(c.id); }}
                          className="px-3 py-1 rounded bg-slate-950 hover:bg-slate-800 border border-slate-800 text-slate-300 text-[11px] cursor-pointer"
                        >
                          View
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Expandable Contract Detail Card */}
        {selectedContract && (
          <div className="bg-slate-900 border border-emerald-500/30 rounded-xl p-5 space-y-4">
            <div className="text-[11px] font-bold uppercase tracking-widest text-emerald-400">
              Contract Detail — {selectedContract.partner}
            </div>
            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <div className="text-[10px] uppercase text-slate-500">Contract Type</div>
                <div className="text-sm text-white font-medium mt-0.5">{selectedContract.type || 'Services Agreement'}</div>
              </div>
              <div>
                <div className="text-[10px] uppercase text-slate-500">Status</div>
                <div className="text-sm text-emerald-400 font-semibold mt-0.5 uppercase">{selectedContract.status}</div>
              </div>
              <div>
                <div className="text-[10px] uppercase text-slate-500">Executed Date</div>
                <div className="text-sm text-white font-mono mt-0.5">{selectedContract.executedDate || 'Pending Execution'}</div>
              </div>
              <div>
                <div className="text-[10px] uppercase text-slate-500">Contract Value</div>
                <div className="text-sm text-white font-mono mt-0.5">${Number(selectedContract.value || 0).toLocaleString()}</div>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // ══════════════════════════════════════════════════════════════
  // 6. CAPITAL STACK (Verbatim to DeveloperOS Capital Stack PDF + Live ACR/Draws)
  // ══════════════════════════════════════════════════════════════
  if (page === 'capital') {
    const sources = Array.isArray(capital?.sources) && capital.sources.length > 0
      ? capital.sources
      : [
          { name: 'Construction Loan — Senior Debt', status: 'Committed', amount: 19325188 },
          { name: 'LIHTC Equity — Syndicator', status: 'Pending Close', amount: 18382032 },
          { name: 'Soft / Gap Financing — State & City', status: 'Committed', amount: 4300000 },
          { name: 'Deferred Developer Fee (50%)', status: 'Committed', amount: 3876548 },
        ];
    const totalCost = Number(capital?.totalCost || sources.reduce((s: number, x: any) => s + Number(x.amount || 0), 0));
    const committedAmt = sources
      .filter((s: any) => String(s.status || '').toLowerCase().includes('commit'))
      .reduce((sum: number, s: any) => sum + Number(s.amount || 0), 0);
    const pendingAmt = Math.max(0, totalCost - committedAmt);
    const capPct = totalCost > 0 ? Math.round((committedAmt / totalCost) * 100) : 0;
    const barColors = ['bg-sky-400', 'bg-teal-400', 'bg-emerald-400', 'bg-amber-400'];

    return (
      <div className="space-y-6 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-2xl font-bold text-white tracking-tight">Capital Stack</h2>
            <p className="text-slate-400 mt-0.5">
              {activeProject?.name || 'Active Project'} — ${(totalCost / 1e6).toFixed(1)}M total development cost
            </p>
          </div>
          <ProjectPicker />
        </div>

        {/* 4 KPI Stat Boxes */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
            <div className="text-3xl font-bold font-mono text-emerald-400">${(totalCost / 1e6).toFixed(1)}M</div>
            <div className="text-[10px] uppercase tracking-wider text-slate-400 mt-1">Total Dev Cost</div>
          </div>
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
            <div className="text-3xl font-bold font-mono text-emerald-300">${(committedAmt / 1e6).toFixed(1)}M</div>
            <div className="text-[10px] uppercase tracking-wider text-slate-400 mt-1">Committed</div>
          </div>
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
            <div className="text-3xl font-bold font-mono text-amber-400">${(pendingAmt / 1e6).toFixed(1)}M</div>
            <div className="text-[10px] uppercase tracking-wider text-slate-400 mt-1">Pending</div>
          </div>
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
            <div className="text-3xl font-bold font-mono text-teal-300">{capPct}%</div>
            <div className="text-[10px] uppercase tracking-wider text-slate-400 mt-1">Capitalized</div>
          </div>
        </div>

        {/* Sources & Uses Rows */}
        <div className="space-y-3">
          <div className="text-[10px] font-bold uppercase tracking-widest text-emerald-400 pb-2 border-b border-slate-800">
            Sources &amp; Uses
          </div>
          <div className="bg-slate-900 border border-slate-800 rounded-xl divide-y divide-slate-800/80 overflow-hidden">
            {sources.map((src: any, i: number) => {
              const amt = Number(src.amount || 0);
              const pct = totalCost > 0 ? Math.round((amt / totalCost) * 100) : 0;
              const isCommitted = String(src.status || '').toLowerCase().includes('commit');
              return (
                <div key={i} className="px-5 py-4 flex flex-wrap items-center gap-4 hover:bg-slate-950/60 transition-colors">
                  <div className={`h-2 rounded-full shrink-0 ${barColors[i % barColors.length]}`} style={{ width: `${Math.max(16, pct)}px` }} />
                  <div className="flex-1 font-medium text-white text-sm min-w-[180px]">{src.name || src.source}</div>
                  <span className={`px-2 py-0.5 rounded text-[10px] font-semibold uppercase ${
                    isCommitted
                      ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                      : 'bg-amber-500/15 text-amber-300 border border-amber-500/30'
                  }`}>
                    {src.status || 'Committed'}
                  </span>
                  <div className="w-10 text-right font-mono text-slate-400">{pct}%</div>
                  <div className="w-24 text-right font-mono text-base font-bold text-white">
                    ${(amt / 1e6).toFixed(1)}M
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Amber Left-Accent Closing Deadline Card */}
        <div className="bg-slate-900 border border-slate-800 border-l-4 border-l-amber-400 rounded-xl p-5 space-y-2">
          <div className="font-bold text-white text-sm">⚠ LIHTC Equity Close — 45 Day Deadline</div>
          <p className="text-slate-400 leading-relaxed">
            Equity syndicator commitment letter requires financial closing within 45 days. Senior construction debt cannot fund until equity closes. Review closing obligations and draw schedule below.
          </p>
          <button
            onClick={() => onNavigate('exec_contracts')}
            className="mt-2 px-3.5 py-1.5 rounded-lg bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-bold text-xs cursor-pointer"
          >
            View Closing Checklist
          </button>
        </div>

        {/* Live Anticipated Cost Report (ACR), Change Orders, Lien Waivers & Lender Draws */}
        <div className="pt-2">
          <ProjectFinancePanel onStatus={onStatus} onError={onError} />
        </div>
      </div>
    );
  }

  // ══════════════════════════════════════════════════════════════
  // 7. MESSAGES (Verbatim to DeveloperOS Messages PDF)
  // ══════════════════════════════════════════════════════════════
  if (page === 'messages') {
    const activeChannel = channels.find((c) => c.id === activeChannelId);
    const directContacts = [
      { name: 'Anthony Rivera — Civil', online: true },
      { name: 'Maria Chen — Architect', online: true },
      { name: 'City Planner — Municipal', online: false },
    ];

    return (
      <div className="grid lg:grid-cols-12 border border-slate-800 rounded-xl overflow-hidden bg-slate-950 min-h-[600px]">
        {/* Left Rail: Project Channels + Direct */}
        <div className="lg:col-span-3 bg-slate-900 border-r border-slate-800 p-4 space-y-5 text-xs">
          <ProjectPicker />

          <div className="space-y-1">
            <div className="px-2 flex items-center justify-between mb-1.5">
              <span className="text-[10px] font-bold uppercase tracking-widest text-slate-500">
                Project Channels
              </span>
              <button
                onClick={() => setShowAddChannel(!showAddChannel)}
                className="text-[10px] font-semibold text-emerald-400 hover:text-emerald-300 cursor-pointer"
              >
                + New
              </button>
            </div>
            {showAddChannel && (
              <form onSubmit={handleCreateChannel} className="px-1 pb-2 flex gap-1.5">
                <input
                  value={newChannelName}
                  onChange={(e) => setNewChannelName(e.target.value)}
                  placeholder="channel-name"
                  className="flex-1 min-w-0 bg-slate-950 border border-slate-800 rounded px-2 py-1 text-[11px] text-slate-200"
                />
                <button type="submit" className="px-2 py-1 rounded bg-emerald-400 text-slate-950 font-bold text-[10px] cursor-pointer">
                  Add
                </button>
              </form>
            )}
            {channels.map((ch) => (
              <button
                key={ch.id}
                onClick={() => setActiveChannelId(ch.id)}
                className={`w-full text-left px-2.5 py-2 rounded-lg font-medium flex items-center justify-between cursor-pointer transition-colors ${
                  activeChannelId === ch.id
                    ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                    : 'text-slate-300 hover:bg-slate-800/80 border border-transparent'
                }`}
              >
                <span className="truncate"><span className="text-slate-500 mr-1.5">#</span>{ch.name}</span>
              </button>
            ))}
          </div>

          <div className="space-y-1">
            <div className="px-2 text-[10px] font-bold uppercase tracking-widest text-slate-500 mb-1.5">
              Direct
            </div>
            {directContacts.map((dc) => (
              <div key={dc.name} className="px-2.5 py-1.5 rounded-lg text-slate-300 flex items-center gap-2">
                <span className={`w-2 h-2 rounded-full ${dc.online ? 'bg-emerald-400' : 'bg-slate-600'}`} />
                <span className="truncate">{dc.name}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Right Main Chat Pane */}
        <div className="lg:col-span-9 flex flex-col justify-between bg-slate-950">
          {/* Channel Top Bar */}
          <div className="px-5 py-3.5 bg-slate-900 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div>
              <div className="font-bold text-white text-sm"># {activeChannel?.name || 'project-general'}</div>
              <div className="text-[11px] text-slate-400">
                All project stakeholders — {activeProject?.name || 'Active Project'}
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {selectedProjectId && (
                <button
                  type="button"
                  onClick={() => {
                    const addr = `deal-${selectedProjectId}@inbound.${BRAND.domain}`;
                    navigator.clipboard?.writeText(addr).catch(() => {});
                    onStatus(`Deal email address copied: ${addr} — BCC or forward Outlook/Gmail threads here.`);
                  }}
                  className="px-2.5 py-1.5 rounded-lg bg-slate-950 hover:bg-slate-800 border border-slate-700 text-slate-200 text-[11px] font-mono flex items-center gap-1.5 cursor-pointer"
                  title="Copy unique BCC/Forward email address for this deal"
                >
                  <Copy className="w-3 h-3 text-emerald-400" /> deal-{selectedProjectId.slice(0, 8)}@inbound.{BRAND.domain}
                </button>
              )}
              <button
                type="button"
                onClick={() => setShowImportEmail(!showImportEmail)}
                className="px-2.5 py-1.5 rounded-lg bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-bold text-xs flex items-center gap-1.5 cursor-pointer"
              >
                <Mail className="w-3.5 h-3.5" /> Import Email
              </button>
              <select
                value={linkedTaskTag}
                onChange={(e) => setLinkedTaskTag(e.target.value)}
                className="px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-slate-300 text-xs cursor-pointer max-w-[180px]"
                title="Attach an SOW task directly to your next message"
              >
                <option value="">🔗 Link SOW Task...</option>
                {tasks.map((t) => (
                  <option key={t.id} value={t.title}>{t.title}</option>
                ))}
              </select>
              <button onClick={() => onNavigate('exec_documents')} className="px-2.5 py-1.5 rounded-lg bg-slate-950 hover:bg-slate-800 border border-slate-800 text-slate-300 cursor-pointer">
                📎 Files
              </button>
            </div>
          </div>

          {showImportEmail && (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!selectedProjectId || !emailBody.trim()) return;
                setImportingEmail(true);
                onError('');
                try {
                  const res = await devosApi.importEmailToMessages({
                    projectId: selectedProjectId,
                    channelId: activeChannelId || undefined,
                    fromName: emailFrom.trim() || undefined,
                    subject: emailSubject.trim() || undefined,
                    body: emailBody.trim(),
                    linkedTaskTag: linkedTaskTag || undefined,
                  });
                  setEmailFrom('');
                  setEmailSubject('');
                  setEmailBody('');
                  setShowImportEmail(false);
                  const chId = res?.channelId || activeChannelId;
                  if (chId) {
                    setActiveChannelId(chId);
                    const mRes = await devosApi.listMessages(chId);
                    setMessages(Array.isArray(mRes) ? mRes : []);
                  }
                  onStatus('Email conversation imported into project Messages channel.');
                } catch (err: any) {
                  onError(err?.message || 'Failed to import email');
                } finally {
                  setImportingEmail(false);
                }
              }}
              className="px-5 py-4 bg-slate-900/90 border-b border-emerald-500/30 space-y-2.5 text-xs"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="font-bold text-emerald-300 flex items-center gap-1.5">
                  <Mail className="w-3.5 h-3.5" /> Import Outlook / Gmail Conversation Into This Deal
                </div>
                <label className="px-2.5 py-1 rounded bg-slate-950 hover:bg-slate-800 border border-slate-700 text-emerald-300 font-semibold cursor-pointer inline-flex items-center gap-1.5">
                  <Upload className="w-3 h-3" /> Load .eml / .txt File
                  <input
                    type="file"
                    accept=".eml,.txt"
                    className="hidden"
                    onChange={async (ev) => {
                      const f = ev.target.files?.[0];
                      if (!f) return;
                      const txt = await f.text();
                      const fromMatch = txt.match(/^From:\s*(.+)$/im);
                      const subjMatch = txt.match(/^Subject:\s*(.+)$/im);
                      const splitIdx = txt.search(/\r?\n\r?\n/);
                      if (fromMatch) setEmailFrom(fromMatch[1].trim());
                      if (subjMatch) setEmailSubject(subjMatch[1].trim());
                      setEmailBody(splitIdx >= 0 ? txt.slice(splitIdx).trim().slice(0, 12000) : txt.slice(0, 12000));
                      onStatus(`Parsed "${f.name}" — review and click Log Email to Deal.`);
                    }}
                  />
                </label>
              </div>
              <div className="grid sm:grid-cols-2 gap-2">
                <input
                  value={emailFrom}
                  onChange={(e) => setEmailFrom(e.target.value)}
                  placeholder="From (e.g., Jane Doe <jane@archstudio.com>)"
                  className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-1.5 text-slate-200"
                />
                <input
                  value={emailSubject}
                  onChange={(e) => setEmailSubject(e.target.value)}
                  placeholder="Email Subject (e.g., RE: Plan Check Corrections — Bldg 1)"
                  className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-1.5 text-slate-200"
                />
              </div>
              <textarea
                required
                rows={4}
                value={emailBody}
                onChange={(e) => setEmailBody(e.target.value)}
                placeholder="Paste the email thread here or upload a .eml file above..."
                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-200"
              />
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setShowImportEmail(false)} className="px-3 py-1.5 text-slate-400 cursor-pointer">Cancel</button>
                <button
                  type="submit"
                  disabled={importingEmail}
                  className="px-4 py-1.5 rounded-lg bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-bold cursor-pointer disabled:opacity-50"
                >
                  {importingEmail ? 'Saving…' : 'Log Email to Deal'}
                </button>
              </div>
            </form>
          )}

          {/* Messages Feed */}
          <div className="flex-1 p-5 space-y-4 overflow-y-auto max-h-[430px]">
            {messages.length === 0 ? (
              <p className="text-xs text-slate-500 text-center py-12">No messages in this channel yet. Start the thread below.</p>
            ) : (
              messages.map((m) => {
                const senderDisplay = m.senderName || m.sender || 'Team Member';
                const isEmail = String(m.role || '').toUpperCase() === 'EMAIL' || String(m.text || '').startsWith('[EMAIL]');
                return (
                  <div key={m.id} className="flex items-start gap-3 text-xs">
                    <div className={`w-8 h-8 rounded-full border flex items-center justify-center text-[11px] font-bold shrink-0 ${
                      isEmail
                        ? 'bg-sky-500/15 border-sky-500/40 text-sky-300'
                        : 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300'
                    }`}>
                      {isEmail ? <Mail className="w-3.5 h-3.5" /> : initials(senderDisplay)}
                    </div>
                    <div className="flex-1 space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-white">{senderDisplay}</span>
                        <span className={`px-1.5 py-0.5 rounded text-[9px] font-mono uppercase ${
                          isEmail ? 'bg-sky-500/20 text-sky-300 border border-sky-500/30' : 'bg-slate-800 text-emerald-300'
                        }`}>
                          {isEmail ? 'EMAIL' : m.role || 'Team'}
                        </span>
                      </div>
                      <div className={`border rounded-tr-xl rounded-b-xl px-4 py-2.5 text-slate-200 leading-relaxed inline-block max-w-2xl whitespace-pre-wrap ${
                        isEmail ? 'bg-sky-950/30 border-sky-500/30' : 'bg-slate-900 border-slate-800'
                      }`}>
                        {m.text}
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* SOW-Linked Message Composer */}
          <div className="px-5 py-3.5 bg-slate-900 border-t border-slate-800 space-y-2 text-xs">
            <div className="text-[10px] text-slate-400">
              📎 Linked to: <span className="text-emerald-400 font-medium">{tasks[0]?.title || 'Active Project SOW'}</span>
            </div>
            <form onSubmit={handleSendMessage} className="flex gap-2">
              <button type="button" onClick={() => onNavigate('exec_documents')} className="px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-slate-400 hover:text-white cursor-pointer">
                📎
              </button>
              <input
                value={msgText}
                onChange={(e) => setMsgText(e.target.value)}
                placeholder={`Message #${activeChannel?.name || 'general'}… use @mention to notify someone`}
                className="flex-1 bg-slate-950 border border-slate-800 rounded-lg px-3.5 py-2 text-slate-200"
              />
              <button type="submit" className="px-4 py-2 rounded-lg bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-bold flex items-center gap-1 cursor-pointer">
                <Send className="w-3.5 h-3.5" />
              </button>
            </form>
          </div>
        </div>
      </div>
    );
  }

  // ══════════════════════════════════════════════════════════════
  // 8. AI RISK INTELLIGENCE (Verbatim to DeveloperOS AI Alerts PDF)
  // ══════════════════════════════════════════════════════════════
  const critAlerts = alerts.filter((a) => a.severity === 'critical');
  const warnAlerts = alerts.filter((a) => a.severity === 'warning');
  const infoAlerts = alerts.filter((a) => a.severity !== 'critical' && a.severity !== 'warning');

  return (
    <div className="space-y-6 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold text-white tracking-tight">AI Risk Intelligence</h2>
          <p className="text-slate-400 mt-0.5">Automated risk detection across contracts, permits, financing, and schedule dependencies</p>
        </div>
        <ProjectPicker />
      </div>

      {/* Engine Status Banner */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 flex items-center gap-3.5">
        <div className="w-10 h-10 rounded-xl bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center text-emerald-400 shrink-0">
          <AlertTriangle className="w-5 h-5" />
        </div>
        <div>
          <div className="font-bold text-white text-sm">DealCycle Intelligence Engine — Active</div>
          <div className="text-slate-400">Continuously monitoring contracts, permits, dependencies, and deadlines across all projects</div>
          <div className="text-[10px] font-mono uppercase tracking-wider text-emerald-400 mt-1">
            Last scan: live · {alerts.length} alert{alerts.length === 1 ? '' : 's'} active
          </div>
        </div>
      </div>

      {/* Critical Section */}
      <div className="space-y-2.5">
        <div className="text-[10px] font-bold uppercase tracking-widest text-rose-400 pb-2 border-b border-slate-800">
          🔴 Critical — Immediate Action Required ({critAlerts.length})
        </div>
        {critAlerts.length === 0 ? (
          <p className="text-slate-500 py-2">No critical alerts.</p>
        ) : (
          critAlerts.map((a, i) => (
            <div key={a.id || i} className="bg-rose-500/10 border border-rose-500/30 rounded-xl p-4 space-y-2.5">
              <div className="font-bold text-white text-sm">{a.title}</div>
              <div className="text-rose-200/90 leading-relaxed">{a.description || a.message}</div>
              <div className="flex gap-2 pt-1">
                <button onClick={() => onNavigate('exec_contracts')} className="px-3 py-1.5 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 border border-rose-500/40 text-rose-200 font-semibold cursor-pointer">
                  Execute Contract
                </button>
                <button onClick={() => onNavigate('exec_tasks')} className="px-3 py-1.5 rounded-lg bg-slate-950/70 hover:bg-slate-950 border border-slate-700 text-slate-200 cursor-pointer">
                  View Blocked Tasks
                </button>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Warning Section */}
      <div className="space-y-2.5">
        <div className="text-[10px] font-bold uppercase tracking-widest text-amber-400 pb-2 border-b border-slate-800">
          🟡 Warning — Action Needed This Week ({warnAlerts.length})
        </div>
        {warnAlerts.length === 0 ? (
          <p className="text-slate-500 py-2">No warning alerts.</p>
        ) : (
          warnAlerts.map((a, i) => (
            <div key={a.id || i} className="bg-amber-500/10 border border-amber-500/30 rounded-xl p-4 space-y-2.5">
              <div className="font-bold text-white text-sm">{a.title}</div>
              <div className="text-amber-200/90 leading-relaxed">{a.description || a.message}</div>
              <div className="flex gap-2 pt-1">
                <button
                  onClick={() => onNavigate(a.type === 'permit' ? 'exec_permits' : 'exec_capital')}
                  className="px-3 py-1.5 rounded-lg bg-slate-950/70 hover:bg-slate-950 border border-amber-500/40 text-amber-200 font-semibold cursor-pointer"
                >
                  {a.type === 'permit' ? 'View Corrections' : 'Review Capital Stack'}
                </button>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Information Section */}
      {infoAlerts.length > 0 && (
        <div className="space-y-2.5">
          <div className="text-[10px] font-bold uppercase tracking-widest text-sky-400 pb-2 border-b border-slate-800">
            🔵 Information — Monitor ({infoAlerts.length})
          </div>
          {infoAlerts.map((a, i) => (
            <div key={a.id || i} className="bg-sky-500/10 border border-sky-500/30 rounded-xl p-4">
              <div className="font-bold text-white text-sm">{a.title}</div>
              <div className="text-sky-200/90 mt-1">{a.description || a.message}</div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
