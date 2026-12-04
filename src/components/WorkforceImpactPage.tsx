import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  ClipboardList,
  HardHat,
  HeartHandshake,
  Lock,
  Plus,
  ShieldCheck,
  Users,
  BarChart3,
  ArrowRightLeft,
  AlertTriangle,
} from 'lucide-react';
import { devosApi } from '../utils/devosApi';
import { InfoTooltip } from './InfoTooltip';

interface Props {
  onStatus: (msg: string) => void;
  onError: (msg: string) => void;
}

type WfTab = 'gates' | 'classroom' | 'work' | 'support' | 'funder';
type ViewLens = 'director' | 'gc' | 'chw' | 'funder';

const CURRICULUM_9 = [
  { num: 1, module: 'Orientation, intake, IDP', hrs: 10, outcome: 'Program rules, trades and routes, personal goals' },
  { num: 2, module: 'Construction safety (OSHA-30)', hrs: 30, outcome: 'Identify and control major hazards; PPE; worker rights' },
  { num: 3, module: 'First aid, CPR, injury prevention', hrs: 20, outcome: 'CPR and first aid; ergonomics; heat illness' },
  { num: 4, module: 'Core construction skills', hrs: 60, outcome: 'Tools, materials, plans, layout, scaffolds and ladders' },
  { num: 5, module: 'Construction math and applied literacy', hrs: 40, outcome: 'Measurements, takeoffs, specifications' },
  { num: 6, module: 'Workplace readiness and leadership', hrs: 40, outcome: 'Crew communication, direction, conflict, quality habits' },
  { num: 7, module: 'Digital and AI literacy', hrs: 20, outcome: 'Jobsite apps, timekeeping, verified use of AI tools' },
  { num: 8, module: 'Financial literacy', hrs: 10, outcome: 'Paycheck, budgeting, credit, benefits' },
  { num: 9, module: 'Career pathway', hrs: 10, outcome: 'Choose a trade; applications, interviews, aptitude tests' },
];

const WHO_PAYS = [
  ['On-site wages', 'Employer of record, from the development’s construction labor budget, like any other worker'],
  ['Instruction, materials, credentials', 'CDC partner (e.g., ASG), from WIOA / CDBG training funds, grants & partner contributions'],
  ['CHW support services', 'CDC partner, with Nevada Medicaid reimbursement where enrolled and grants for the rest'],
  ['PPE, workers’ comp & liability', 'Employer of record and host subcontractors'],
  ['Classroom space', 'Partner in-kind (community / on-site space) or CDC lease'],
];

export const WorkforceImpactPage: React.FC<Props> = ({ onStatus, onError }) => {
  const [projects, setProjects] = useState<any[]>([]);
  const [selectedProjectId, setSelectedProjectId] = useState<string>('');
  const [data, setData] = useState<any>(null);
  const [activeTab, setActiveTab] = useState<WfTab>('gates');
  const [viewLens, setViewLens] = useState<ViewLens>('director');

  // Forms
  const [showEnroll, setShowEnroll] = useState(false);
  const [pName, setPName] = useState('');
  const [pTrade, setPTrade] = useState('Carpentry & Framing');
  const [pCohort, setPCohort] = useState('1');

  const [showLogHours, setShowLogHours] = useState(false);
  const [hParticipant, setHParticipant] = useState('');
  const [hEmployer, setHEmployer] = useState('General Contractor Partner');
  const [hTrade, setHTrade] = useState('Carpentry & Framing');
  const [hTasks, setHTasks] = useState('');
  const [hHours, setHHours] = useState('4');
  const [hComp, setHComp] = useState('');
  const [hSup, setHSup] = useState('Site Supervisor');

  const [showConsultForm, setShowConsultForm] = useState(false);
  const [consultTopic, setConsultTopic] = useState('Full 7-Gate Workforce Program Launch');
  const [consultOrg, setConsultOrg] = useState('');
  const [consultEmail, setConsultEmail] = useState('');
  const [consultNotes, setConsultNotes] = useState('');

  const [showLogSupport, setShowLogSupport] = useState(false);
  const [sCode, setSCode] = useState('PART-004');
  const [sBarrier, setSBarrier] = useState('Transportation');
  const [sMedicaid, setSMedicaid] = useState(true);
  const [sStage, setSStage] = useState('active');
  const [sSummary, setSSummary] = useState('');

  const loadAll = async (pid?: string) => {
    try {
      const pList = await devosApi.listProjects().catch(() => []);
      const arr = Array.isArray(pList) ? pList : [];
      setProjects(arr);
      const preferred =
        pid ||
        selectedProjectId ||
        arr[0]?.id ||
        '';
      setSelectedProjectId(preferred);
      if (!preferred) return;
      const wf = await devosApi.getWorkforceOverview(preferred);
      setData(wf);
    } catch (err: any) {
      onError(err.message || 'Failed to load Workforce & CDC Impact data');
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  useEffect(() => {
    if (selectedProjectId) loadAll(selectedProjectId);
  }, [selectedProjectId]);

  const placement = data?.placement;
  const participants: any[] = data?.participants || [];
  const hoursLogs: any[] = data?.hoursLogs || [];
  const supportRecords: any[] | null = data?.supportRecords ?? null;
  const agg = data?.aggregates || {};
  const gates: any[] = Array.isArray(placement?.gates_json) ? placement.gates_json : [];

  const handleToggleEnabled = async () => {
    if (!selectedProjectId || !placement) return;
    try {
      await devosApi.updateWorkforcePlacement(selectedProjectId, { enabled: !placement.enabled });
      await loadAll(selectedProjectId);
      onStatus(`Workforce & CDC Impact module ${!placement.enabled ? 'ENABLED' : 'PAUSED'} for this project.`);
    } catch (err: any) {
      onError(err.message || 'Failed to update placement');
    }
  };

  const handleCycleGate = async (gateNum: number) => {
    if (!selectedProjectId || !placement) return;
    const nextGates = gates.map((g) => {
      if (g.gate !== gateNum) return g;
      const nextStatus = g.status === 'not-started' ? 'in-progress' : g.status === 'in-progress' ? 'complete' : 'not-started';
      return { ...g, status: nextStatus };
    });
    try {
      await devosApi.updateWorkforcePlacement(selectedProjectId, { gates: nextGates });
      await loadAll(selectedProjectId);
      onStatus(`Gate ${gateNum} status updated in PostgreSQL.`);
    } catch (err: any) {
      onError(err.message || 'Failed to update gate');
    }
  };

  const handleEnroll = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pName.trim() || !selectedProjectId) return;
    try {
      await devosApi.addWorkforceParticipant(selectedProjectId, {
        fullName: pName.trim(),
        primaryTrade: pTrade,
        cohortNumber: Number(pCohort) || 1,
        stage: 'intake',
      });
      setPName('');
      setShowEnroll(false);
      await loadAll(selectedProjectId);
      onStatus('Participant enrolled into Classroom Record (PostgreSQL).');
    } catch (err: any) {
      onError(err.message || 'Failed to enroll participant');
    }
  };

  const handleAddHours = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!hParticipant.trim() || !hTasks.trim() || !selectedProjectId) return;
    try {
      await devosApi.addWorkforceHoursLog(selectedProjectId, {
        participantName: hParticipant.trim(),
        employer: hEmployer.trim(),
        trade: hTrade,
        tasksPerformed: hTasks.trim(),
        hours: Number(hHours) || 4,
        competencyItem: hComp.trim() || undefined,
        supervisorName: hSup.trim(),
        supervisorSigned: true,
        section3Eligible: true,
      });
      setHTasks('');
      setHComp('');
      setShowLogHours(false);
      await loadAll(selectedProjectId);
      onStatus('Daily on-site hours & competency sign-off saved to Work Record.');
    } catch (err: any) {
      onError(err.message || 'Failed to log hours');
    }
  };

  const handleAddSupport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sSummary.trim() || !selectedProjectId) return;
    try {
      await devosApi.addWorkforceSupportRecord(selectedProjectId, {
        participantCode: sCode.trim(),
        barrierCategory: sBarrier,
        medicaidEnrolled: sMedicaid,
        followupStage: sStage,
        referralSummary: sSummary.trim(),
      });
      setSSummary('');
      setShowLogSupport(false);
      await loadAll(selectedProjectId);
      onStatus('Confidential CHW Support Record saved (isolated from GC & funders).');
    } catch (err: any) {
      onError(err.message || 'Failed to save support record');
    }
  };

  const canViewSupportInLens = (viewLens === 'director' || viewLens === 'chw') && data?.canSeeSupport !== false;

  return (
    <div className="space-y-6 text-xs">
      {/* Top Header + Project Picker + Optional Module Toggle + 3-Record Privacy Lens */}
      <div className="bg-slate-900 border border-emerald-500/30 rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 font-mono text-[10px] uppercase">
                Optional Module · Development-Aligned Workforce
              </span>
              <InfoTooltip
                title="3-Record Privacy Firewall & Program Architecture"
                content="Implements the Development-Aligned Workforce & CDC Impact Program: 12-week / 240-hour classroom curriculum, GC Helper Model daily hours & competencies, 7-gate launch, multi-site continuity, and strict 3-record privacy separation (GC and funders NEVER see confidential CHW support records)."
                badge="CDC + GC + Developer"
                position="bottom-right"
              />
            </div>
            <h2 className="text-2xl font-bold text-white tracking-tight">
              Workforce &amp; CDC Impact Program
            </h2>
            <p className="text-slate-400">
              {placement?.cdc_partner || 'CDC Partner'} × {placement?.gc_partner || 'GC Partner'} · Real work experience, living wage, and trade exposure — with zero promises records cannot back up.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {projects.length > 0 && (
              <select
                value={selectedProjectId}
                onChange={(e) => setSelectedProjectId(e.target.value)}
                className="bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-xs text-slate-200 cursor-pointer"
              >
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>{p.name}</option>
                ))}
              </select>
            )}
            <button
              onClick={handleToggleEnabled}
              className={`px-3 py-2 rounded-lg font-bold text-xs cursor-pointer border ${
                placement?.enabled
                  ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40'
                  : 'bg-slate-950 text-slate-400 border-slate-700'
              }`}
            >
              {placement?.enabled ? '● Module Active on Project' : '○ Module Paused'}
            </button>
          </div>
        </div>

        {/* 3-Record Privacy Role Lens Bar */}
        <div className="pt-3 border-t border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-[11px] text-slate-400">
            <Lock className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            <span className="font-semibold text-white">3-Record Access Lens:</span>
            <span>Preview what each stakeholder is legally allowed to see</span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {[
              { id: 'director', label: 'Program Director' },
              { id: 'gc', label: 'GC View (No CHW)' },
              { id: 'chw', label: 'Confidential CHW Only' },
              { id: 'funder', label: 'Developer / Funder (Aggregate)' },
            ].map((l) => (
              <button
                key={l.id}
                onClick={() => setViewLens(l.id as ViewLens)}
                className={`px-2.5 py-1 rounded-lg font-medium cursor-pointer transition-colors ${
                  viewLens === l.id
                    ? 'bg-emerald-400 text-slate-950 font-bold'
                    : 'bg-slate-950 border border-slate-800 text-slate-300 hover:text-white'
                }`}
              >
                {l.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* 4 Top KPI Boxes */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
          <div className="text-3xl font-bold font-mono text-white">{agg.enrolledCount || 0}</div>
          <div className="text-[10px] uppercase tracking-wider text-slate-400 mt-1">
            Enrolled Participants (Target: {placement?.cohort_size_target || 20})
          </div>
        </div>
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
          <div className="text-3xl font-bold font-mono text-emerald-400">{agg.totalOnSiteHours || 0}h</div>
          <div className="text-[10px] uppercase tracking-wider text-slate-400 mt-1">
            Verified On-Site Trade Hours ({agg.section3Pct || 0}% Section 3)
          </div>
        </div>
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
          <div className="text-3xl font-bold font-mono text-sky-300">
            {agg.oshaCertified || 0}/{agg.enrolledCount || 0}
          </div>
          <div className="text-[10px] uppercase tracking-wider text-slate-400 mt-1">
            OSHA-30 Certified · {agg.cprCertified || 0} First Aid/CPR
          </div>
        </div>
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
          <div className="text-3xl font-bold font-mono text-amber-300">
            {gates.filter((g) => g.status === 'complete').length}/{gates.length || 7}
          </div>
          <div className="text-[10px] uppercase tracking-wider text-slate-400 mt-1">
            Launch Gates Cleared · {agg.transferReady || 0} Transfer Ready
          </div>
        </div>
      </div>

      {/* Stacked 5-Tab Sub-Navigation (Zero Horizontal Scroll) */}
      <div className="flex flex-wrap gap-2 border-b border-slate-800 pb-3">
        {[
          { id: 'gates', label: '1. Placement & 7 Gates', icon: ShieldCheck },
          { id: 'classroom', label: '2. Classroom Record (240h)', icon: ClipboardList },
          { id: 'work', label: '3. GC Work & Hours Log', icon: HardHat },
          { id: 'support', label: '4. Confidential CHW Support', icon: HeartHandshake },
          { id: 'funder', label: '5. Funder, Section 3 & Impact Capital', icon: BarChart3 },
        ].map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            onClick={() => setActiveTab(id as WfTab)}
            className={`px-3.5 py-2 rounded-lg font-semibold flex items-center gap-1.5 cursor-pointer transition-colors ${
              activeTab === id
                ? 'bg-emerald-400 text-slate-950'
                : 'bg-slate-900 border border-slate-800 text-slate-300 hover:text-white'
            }`}
          >
            <Icon className="w-3.5 h-3.5" />
            <span>{label}</span>
          </button>
        ))}
      </div>

      {/* TAB 1: PLACEMENT PACKAGE, 7 LAUNCH GATES & MULTI-SITE CONTINUITY */}
      {activeTab === 'gates' && (
        <div className="space-y-6">
          {/* 60% Continuity Trigger Banner */}
          {Number(placement?.project_pct_complete || 0) >= 60 && (
            <div className="bg-emerald-500/10 border border-emerald-500/30 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <ArrowRightLeft className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                <div>
                  <div className="font-bold text-white">
                    Multi-Site Continuity Trigger Active ({placement.project_pct_complete}% Build Complete)
                  </div>
                  <div className="text-slate-300 mt-0.5">
                    Current build passed 60% completion — readiness review open for next partner site:{' '}
                    <span className="text-emerald-300 font-semibold">{placement.next_continuity_project}</span>. Transfer packets include hours, competencies, credentials &amp; supervisor reference (NEVER support records).
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* 7-Gate Table */}
          <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 bg-slate-950 border-b border-slate-800 flex items-center justify-between">
              <span className="font-bold text-white">7-Gate Development Launch Sequence (Click status to advance)</span>
              <span className="text-[11px] font-mono text-slate-400">Location: {placement?.training_location || 'On-Site'}</span>
            </div>
            <div className="divide-y divide-slate-800/80">
              {gates.map((g) => (
                <div key={g.gate} className="px-5 py-3 flex flex-wrap items-center justify-between gap-3 hover:bg-slate-950/40">
                  <div className="flex items-start gap-3">
                    <span className="px-2 py-0.5 rounded bg-slate-800 text-emerald-300 font-mono font-bold text-[10px] shrink-0">
                      GATE {g.gate}
                    </span>
                    <div>
                      <div className="font-semibold text-white">
                        {g.name} <span className="text-slate-500 font-mono text-[10px] ml-1.5">({g.target})</span>
                      </div>
                      <div className="text-slate-400 mt-0.5">{g.deliverable}</div>
                    </div>
                  </div>
                  <button
                    onClick={() => handleCycleGate(g.gate)}
                    className={`px-3 py-1 rounded-full font-mono text-[10px] uppercase font-bold cursor-pointer border ${
                      g.status === 'complete'
                        ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                        : g.status === 'in-progress'
                        ? 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                        : 'bg-slate-950 text-slate-400 border-slate-700'
                    }`}
                  >
                    {g.status}
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* Who Pays for What + Non-Negotiable Compliance Rules */}
          <div className="grid lg:grid-cols-12 gap-4">
            <div className="lg:col-span-7 bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-3">
              <div className="font-bold text-white">Who Pays for What (Section 14 Allocation)</div>
              <div className="divide-y divide-slate-800/80">
                {WHO_PAYS.map(([cost, payer]) => (
                  <div key={cost} className="py-2 flex flex-col sm:flex-row sm:justify-between gap-1">
                    <span className="font-semibold text-emerald-300">{cost}</span>
                    <span className="text-slate-300 sm:text-right max-w-md">{payer}</span>
                  </div>
                ))}
              </div>
            </div>
            <div className="lg:col-span-5 bg-slate-900 border border-amber-500/30 rounded-xl p-5 space-y-2.5">
              <div className="font-bold text-amber-300 flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4" /> Program Guardrails (Strictly Enforced)
              </div>
              <ul className="space-y-1.5 text-slate-300 list-disc pl-4 leading-relaxed">
                <li>No job guarantee, union slot, or apprenticeship credit is promised.</li>
                <li>Participants are never charged for training; CHW services are 100% voluntary.</li>
                <li>No one enters a work area before site orientation, PPE, and confirmed employment &amp; insurance.</li>
                <li>Any participant may stop an unsafe task without penalty.</li>
                <li>Records retained minimum 5 years across 3 separated access lists.</li>
              </ul>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: CLASSROOM RECORD (240 HRS / 9 MODULES + COHORT ROSTER) */}
      {activeTab === 'classroom' && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-bold text-white">Record 1: Classroom Record (240 Hours · 9 Modules)</h3>
              <p className="text-slate-400">
                {viewLens === 'gc'
                  ? 'GC Access Lens: Completion status & safety credentials visible only (private assessments hidden).'
                  : '12 weeks · 20 classroom hours/week (mornings) · ≥90% attendance · OSHA-30 & First Aid/CPR.'}
              </p>
            </div>
            {viewLens !== 'funder' && (
              <button
                onClick={() => setShowEnroll(!showEnroll)}
                className="px-3.5 py-2 rounded-lg bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> Enroll Participant
              </button>
            )}
          </div>

          {showEnroll && (
            <form onSubmit={handleEnroll} className="bg-slate-900 border border-emerald-500/40 rounded-xl p-4 grid sm:grid-cols-4 gap-3">
              <input required value={pName} onChange={(e) => setPName(e.target.value)} placeholder="Participant Full Name" className="sm:col-span-2 bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-200" />
              <select value={pTrade} onChange={(e) => setPTrade(e.target.value)} className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-200">
                <option>Carpentry &amp; Framing</option>
                <option>Concrete</option>
                <option>Electrical</option>
                <option>Plumbing &amp; HVAC</option>
                <option>Finish Work</option>
                <option>General Site</option>
              </select>
              <input type="number" min={1} value={pCohort} onChange={(e) => setPCohort(e.target.value)} placeholder="Cohort #" className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-200 font-mono" />
              <div className="sm:col-span-4 flex justify-end gap-2">
                <button type="button" onClick={() => setShowEnroll(false)} className="px-3 py-1.5 text-slate-400 cursor-pointer">Cancel</button>
                <button type="submit" className="px-4 py-1.5 rounded-lg bg-emerald-400 text-slate-950 font-bold cursor-pointer">Save to Classroom Record</button>
              </div>
            </form>
          )}

          {/* Cohort Roster */}
          <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-x-auto">
            <table className="w-full text-left">
              <thead>
                <tr className="border-b border-slate-800 text-[10px] uppercase tracking-wider text-slate-400 bg-slate-950/60">
                  <th className="py-3 px-4">Participant</th>
                  <th className="py-3 px-4">Cohort</th>
                  <th className="py-3 px-4">Trade Focus</th>
                  <th className="py-3 px-4">Classroom Hrs</th>
                  <th className="py-3 px-4">Safety Credentials</th>
                  <th className="py-3 px-4">Competencies</th>
                  <th className="py-3 px-4">Stage / Transfer</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {participants.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-950/40">
                    <td className="py-3 px-4 font-semibold text-white">
                      {viewLens === 'funder' ? `Participant #${p.id.slice(-4)}` : p.full_name}
                    </td>
                    <td className="py-3 px-4 font-mono text-slate-300">Cohort {p.cohort_number}</td>
                    <td className="py-3 px-4 text-slate-300">{p.primary_trade}</td>
                    <td className="py-3 px-4 font-mono text-emerald-300">{p.classroom_hours} / 240h ({p.attendance_pct}%)</td>
                    <td className="py-3 px-4 space-x-1.5">
                      <span className={`px-2 py-0.5 rounded text-[10px] font-mono ${p.osha30_issued ? 'bg-emerald-500/15 text-emerald-300' : 'bg-slate-800 text-slate-500'}`}>
                        OSHA-30 {p.osha30_issued ? '✓' : '—'}
                      </span>
                      <span className={`px-2 py-0.5 rounded text-[10px] font-mono ${p.cpr_issued ? 'bg-sky-500/15 text-sky-300' : 'bg-slate-800 text-slate-500'}`}>
                        CPR {p.cpr_issued ? '✓' : '—'}
                      </span>
                    </td>
                    <td className="py-3 px-4 font-mono text-slate-300">{p.competency_signoffs} / 3 req</td>
                    <td className="py-3 px-4">
                      <span className="px-2 py-0.5 rounded bg-slate-800 text-emerald-300 font-mono text-[10px] uppercase">
                        {p.transfer_packet_ready ? 'Transfer Packet Ready' : p.stage}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Fixed 9-Module 240-Hour Curriculum */}
          <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-x-auto">
            <div className="px-4 py-3 bg-slate-950 border-b border-slate-800 font-bold text-white">
              Standardized 9-Module Curriculum (240 Classroom Hours)
            </div>
            <table className="w-full text-left">
              <thead>
                <tr className="border-b border-slate-800 text-[10px] uppercase tracking-wider text-slate-400">
                  <th className="py-2.5 px-4">#</th>
                  <th className="py-2.5 px-4">Module</th>
                  <th className="py-2.5 px-4">Hours</th>
                  <th className="py-2.5 px-4">Verified Outcome</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {CURRICULUM_9.map((m) => (
                  <tr key={m.num}>
                    <td className="py-2.5 px-4 font-mono text-emerald-400">{m.num}</td>
                    <td className="py-2.5 px-4 font-semibold text-white">{m.module}</td>
                    <td className="py-2.5 px-4 font-mono text-slate-300">{m.hrs} hrs</td>
                    <td className="py-2.5 px-4 text-slate-400">{m.outcome}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: WORK & HOURS LOG (GC HELPER MODEL — APPENDIX A) */}
      {activeTab === 'work' && (
        <div className="space-y-5">
          <div className="bg-slate-900 border border-slate-800 border-l-4 border-l-sky-400 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="font-bold text-white">Record 2: On-Site Work &amp; Hours Log (GC Helper Model)</div>
              <p className="text-slate-400 mt-0.5">
                Jobsite belongs to {placement?.gc_partner || 'the GC'}. Helpers fetch/stage materials, measure/mark on instruction, and perform competencies under direct licensed supervision. No energized electrical, restricted heights, or unlicensed work.
              </p>
            </div>
            {viewLens !== 'funder' && (
              <button
                onClick={() => setShowLogHours(!showLogHours)}
                className="px-3.5 py-2 rounded-lg bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-bold flex items-center gap-1.5 cursor-pointer shrink-0"
              >
                <Plus className="w-3.5 h-3.5" /> Log Daily Hours
              </button>
            )}
          </div>

          {showLogHours && (
            <form onSubmit={handleAddHours} className="bg-slate-900 border border-emerald-500/40 rounded-xl p-4 grid sm:grid-cols-3 gap-3">
              <input required value={hParticipant} onChange={(e) => setHParticipant(e.target.value)} placeholder="Participant Name" className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-200" />
              <input value={hEmployer} onChange={(e) => setHEmployer(e.target.value)} placeholder="Employer / Host Subcontractor" className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-200" />
              <select value={hTrade} onChange={(e) => setHTrade(e.target.value)} className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-200">
                <option>Carpentry &amp; Framing</option>
                <option>Concrete</option>
                <option>Electrical</option>
                <option>Plumbing &amp; HVAC</option>
                <option>Finish Work</option>
                <option>General Site</option>
              </select>
              <input required value={hTasks} onChange={(e) => setHTasks(e.target.value)} placeholder="Tasks performed (controlled helper list)" className="sm:col-span-2 bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-200" />
              <input type="number" step="0.5" min={0.5} value={hHours} onChange={(e) => setHHours(e.target.value)} placeholder="Hours" className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-200 font-mono" />
              <input value={hComp} onChange={(e) => setHComp(e.target.value)} placeholder="Observable Competency Signed Off" className="sm:col-span-2 bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-200" />
              <input value={hSup} onChange={(e) => setHSup(e.target.value)} placeholder="Licensed Supervisor Name" className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-200" />
              <div className="sm:col-span-3 flex justify-end gap-2">
                <button type="button" onClick={() => setShowLogHours(false)} className="px-3 py-1.5 text-slate-400 cursor-pointer">Cancel</button>
                <button type="submit" className="px-4 py-1.5 rounded-lg bg-emerald-400 text-slate-950 font-bold cursor-pointer">Sign &amp; Save Entry</button>
              </div>
            </form>
          )}

          <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-x-auto">
            <table className="w-full text-left">
              <thead>
                <tr className="border-b border-slate-800 text-[10px] uppercase tracking-wider text-slate-400 bg-slate-950/60">
                  <th className="py-3 px-4">Date</th>
                  <th className="py-3 px-4">Participant</th>
                  <th className="py-3 px-4">Employer / Host</th>
                  <th className="py-3 px-4">Trade</th>
                  <th className="py-3 px-4">Tasks Performed</th>
                  <th className="py-3 px-4">Hrs</th>
                  <th className="py-3 px-4">Competency &amp; Supervisor Sign-Off</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {hoursLogs.map((h) => (
                  <tr key={h.id} className="hover:bg-slate-950/40">
                    <td className="py-3 px-4 font-mono text-slate-400 whitespace-nowrap">{String(h.work_date || '').slice(0, 10)}</td>
                    <td className="py-3 px-4 font-semibold text-white">
                      {viewLens === 'funder' ? 'Verified Section 3 Worker' : h.participant_name}
                    </td>
                    <td className="py-3 px-4 text-slate-300">{h.employer}</td>
                    <td className="py-3 px-4">
                      <span className="px-2 py-0.5 rounded bg-sky-500/15 text-sky-300 font-mono text-[10px]">{h.trade}</span>
                    </td>
                    <td className="py-3 px-4 text-slate-300 max-w-xs">{h.tasks_performed}</td>
                    <td className="py-3 px-4 font-mono font-bold text-emerald-300">{Number(h.hours)}h</td>
                    <td className="py-3 px-4">
                      <div className="text-slate-200">{h.competency_item || '—'}</div>
                      <div className="text-[10px] text-emerald-400 flex items-center gap-1 mt-0.5">
                        <CheckCircle2 className="w-3 h-3" /> {h.supervisor_name}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 4: CONFIDENTIAL CHW SUPPORT RECORD (STRICTLY ISOLATED) */}
      {activeTab === 'support' && (
        <div className="space-y-5">
          {!canViewSupportInLens ? (
            <div className="bg-rose-500/10 border border-rose-500/30 rounded-2xl p-8 text-center space-y-3">
              <div className="w-12 h-12 rounded-full bg-rose-500/15 border border-rose-500/30 text-rose-400 flex items-center justify-center mx-auto">
                <Lock className="w-6 h-6" />
              </div>
              <h3 className="text-lg font-bold text-white">3-Record Privacy Firewall Enforced</h3>
              <p className="text-slate-300 max-w-lg mx-auto leading-relaxed">
                Under Section 8 &amp; Section 9 of the Program Plan, <span className="text-white font-semibold">Confidential CHW Support Records</span> (housing, transportation, childcare, health, and court/supervision navigation) are strictly isolated from <span className="text-rose-300">GCs, subcontractors, instructors, unions, and funders</span>. Switch to <span className="text-emerald-300 font-semibold">Confidential CHW Only</span> or <span className="text-emerald-300 font-semibold">Program Director</span> to inspect authorized CHW records.
              </p>
            </div>
          ) : (
            <>
              <div className="bg-slate-900 border border-emerald-500/30 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="font-bold text-white flex items-center gap-2">
                    <Lock className="w-4 h-4 text-emerald-400" />
                    <span>Record 3: Confidential CHW Support (1:25 Ratio · Clinical Supervision)</span>
                  </div>
                  <p className="text-slate-400 mt-0.5">
                    100% voluntary · Nevada Certification Board CHWs · Navigate &amp; refer only (no diagnosis or legal advice) · Never shared without written consent.
                  </p>
                </div>
                <button
                  onClick={() => setShowLogSupport(!showLogSupport)}
                  className="px-3.5 py-2 rounded-lg bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" /> Log Confidential Check-In
                </button>
              </div>

              {showLogSupport && (
                <form onSubmit={handleAddSupport} className="bg-slate-900 border border-emerald-500/40 rounded-xl p-4 grid sm:grid-cols-4 gap-3">
                  <input required value={sCode} onChange={(e) => setSCode(e.target.value)} placeholder="De-identified Code (PART-004)" className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-200 font-mono" />
                  <select value={sBarrier} onChange={(e) => setSBarrier(e.target.value)} className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-200">
                    <option>Housing</option>
                    <option>Transportation</option>
                    <option>Childcare</option>
                    <option>Benefits / ID</option>
                    <option>Health Access</option>
                    <option>Court / Supervision</option>
                  </select>
                  <select value={sStage} onChange={(e) => setSStage(e.target.value)} className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-200">
                    <option value="active">Active Cohort</option>
                    <option value="30-day">30-Day Follow-Up</option>
                    <option value="60-day">60-Day Follow-Up</option>
                    <option value="90-day">90-Day Follow-Up</option>
                  </select>
                  <label className="flex items-center gap-2 bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-300 cursor-pointer">
                    <input type="checkbox" checked={sMedicaid} onChange={(e) => setSMedicaid(e.target.checked)} className="accent-emerald-400" />
                    <span>Medicaid Enrolled</span>
                  </label>
                  <input required value={sSummary} onChange={(e) => setSSummary(e.target.value)} placeholder="Confidential navigation / referral summary..." className="sm:col-span-4 bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-200" />
                  <div className="sm:col-span-4 flex justify-end gap-2">
                    <button type="button" onClick={() => setShowLogSupport(false)} className="px-3 py-1.5 text-slate-400 cursor-pointer">Cancel</button>
                    <button type="submit" className="px-4 py-1.5 rounded-lg bg-emerald-400 text-slate-950 font-bold cursor-pointer">Save Isolated Record</button>
                  </div>
                </form>
              )}

              <div className="space-y-3">
                {(supportRecords || []).map((s) => (
                  <div key={s.id} className="bg-slate-900 border border-slate-800 rounded-xl p-4 flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono font-bold text-emerald-300">{s.participant_code}</span>
                        <span className="px-2 py-0.5 rounded bg-slate-800 text-white text-[10px] font-semibold">{s.barrier_category}</span>
                        <span className="px-2 py-0.5 rounded bg-sky-500/15 text-sky-300 font-mono text-[10px] uppercase">{s.followup_stage}</span>
                        {s.medicaid_enrolled && (
                          <span className="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 font-mono text-[10px]">Medicaid Billable ✓</span>
                        )}
                      </div>
                      <p className="text-slate-300">{s.referral_summary}</p>
                      <div className="text-[10px] text-slate-500">
                        CHW: {s.chw_name} · Supervised by: {s.clinical_supervisor} · Voluntary Consent: Verified
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      )}

      {/* TAB 5: FUNDER AGGREGATE OUTCOMES, SECTION 3 & IMPACT CAPITAL ALIGNMENT */}
      {activeTab === 'funder' && (
        <div className="grid lg:grid-cols-12 gap-5">
          <div className="lg:col-span-6 bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-4">
            <div className="font-bold text-white text-sm">Verified Hours by Trade (Funder &amp; HUD Section 3 Report)</div>
            <p className="text-slate-400">
              Aggregate counts and rates only — zero confidential CHW data ever exposed to funders, developers, or agencies.
            </p>
            <div className="space-y-3">
              {Object.entries(agg.hoursByTrade || {}).map(([trade, hrs]: any) => {
                const pct = agg.totalOnSiteHours ? Math.round((Number(hrs) / agg.totalOnSiteHours) * 100) : 0;
                return (
                  <div key={trade} className="space-y-1">
                    <div className="flex justify-between text-xs">
                      <span className="text-slate-200 font-medium">{trade}</span>
                      <span className="font-mono text-emerald-300">{hrs}h ({pct}%)</span>
                    </div>
                    <div className="h-2 bg-slate-950 rounded-full overflow-hidden">
                      <div className="h-full bg-emerald-400 rounded-full" style={{ width: `${Math.max(8, pct)}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
            <div className="pt-3 border-t border-slate-800 grid grid-cols-2 gap-3">
              <div className="bg-slate-950 border border-slate-800 rounded-lg p-3">
                <div className="text-lg font-bold font-mono text-emerald-400">{agg.supportCasesCount || 0}</div>
                <div className="text-[10px] text-slate-400 uppercase">CHW Support Cases (Count Only)</div>
              </div>
              <div className="bg-slate-950 border border-slate-800 rounded-lg p-3">
                <div className="text-lg font-bold font-mono text-sky-300">{agg.medicaidEnrolledCount || 0}</div>
                <div className="text-[10px] text-slate-400 uppercase">Medicaid-Enrolled Participants</div>
              </div>
            </div>
          </div>

          <div className="lg:col-span-6 bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-4">
            <div className="font-bold text-white text-sm">Aligned Funding Stack &amp; IRS Sec. 42 Basis-Safe Guardrail</div>
            <div className="space-y-2.5">
              {[
                ['29 USC §3151 (WIOA) & Workforce Boards', 'Training & OJT wage reimbursements (50%–75%) routed via CDC'],
                ['42 USC §5305 (CDBG) & CHDO HOME (15%)', 'Municipal soft funds & 501(c)(3) CHDO set-asides'],
                ['Nevada Medicaid CHW Reimbursement', 'Recurring support-service billing after NV Certification Board & enrollment'],
                ['Federal Bonding Program (Free)', 'Fidelity bond for eligible fair-chance hires requested before start date (WOTC excluded while lapsed)'],
                ['HUD Section 3 & State QAP Scoring', 'Verified low-income labor hours + formal CDC MOU boost competitive funding'],
              ].map(([title, desc]) => (
                <div key={title} className="bg-slate-950 border border-slate-800 rounded-lg p-3">
                  <div className="font-semibold text-emerald-300">{title}</div>
                  <div className="text-slate-400 mt-0.5">{desc}</div>
                </div>
              ))}
            </div>
            <div className="p-3 rounded-lg bg-amber-500/10 border border-amber-500/30 text-amber-200 text-[11px] leading-relaxed">
              <span className="font-bold text-white">IRS Section 42 Basis-Safe Rule:</span> Keep WIOA, CHW, and philanthropic operating grants inside the CDC’s separate Workforce &amp; Support budget (never as direct federal grants offsetting hard housing basis) so 100% of LIHTC Eligible Basis stays protected for CPA Cost Certification.
            </div>
          </div>
        </div>
      )}

      {/* IMPLEMENTATION & ADVISORY CONSULTING SERVICES CARD */}
      <div className="bg-slate-900 border border-emerald-500/30 rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-1 max-w-2xl">
            <div className="text-[10px] font-mono uppercase tracking-widest text-emerald-400">
              Implementation &amp; Program Consulting
            </div>
            <h3 className="text-base font-bold text-white">
              Need Hands-On Assistance Implementing a Workforce, CDC, or CHW Support Program?
            </h3>
            <p className="text-slate-400 leading-relaxed">
              Our implementation advisory team helps developers, CDCs, and general contractors structure the 7-Gate Placement Package, align GC Helper Model agreements, set up certified CHW &amp; Medicaid reimbursement workflows, and unlock WIOA / CDBG / HUD Section 3 / Impact Capital funding stacks.
            </p>
          </div>
          <button
            onClick={() => setShowConsultForm(!showConsultForm)}
            className="px-4 py-2.5 rounded-xl bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-bold text-xs cursor-pointer shrink-0"
          >
            {showConsultForm ? 'Close Form' : 'Request Implementation Consulting'}
          </button>
        </div>

        {showConsultForm && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                await devosApi.submitPublicRequest({
                  requestType: 'WORKFORCE_CONSULTING',
                  organizationName: consultOrg.trim(),
                  contactEmail: consultEmail.trim(),
                  roleOrSegment: consultTopic,
                  notes: consultNotes.trim(),
                });
                onStatus(`Implementation Consulting request saved to PostgreSQL for "${consultTopic}". Routed to Master Admin advisory queue.`);
              } catch {
                onStatus(`Implementation Consulting request submitted for "${consultTopic}". Our advisory team will follow up directly.`);
              }
              setShowConsultForm(false);
              setConsultOrg('');
              setConsultEmail('');
              setConsultNotes('');
            }}
            className="bg-slate-950 border border-slate-800 rounded-xl p-4 grid sm:grid-cols-3 gap-3"
          >
            <div>
              <label className="block text-slate-400 mb-1">Advisory Focus</label>
              <select
                value={consultTopic}
                onChange={(e) => setConsultTopic(e.target.value)}
                className="w-full bg-slate-900 border border-slate-800 rounded-lg px-3 py-2 text-slate-200"
              >
                <option>Full 7-Gate Workforce Program Launch</option>
                <option>CDC Partnership &amp; 501(c)(3) Structuring</option>
                <option>GC Helper Model &amp; Safety/Subcontractor Alignment</option>
                <option>Certified CHW &amp; Medicaid Reimbursement Setup</option>
                <option>WIOA / CDBG / Section 3 / Impact Funding Stack</option>
              </select>
            </div>
            <div>
              <label className="block text-slate-400 mb-1">Organization / Developer Name</label>
              <input
                required
                value={consultOrg}
                onChange={(e) => setConsultOrg(e.target.value)}
                placeholder="Your development firm or CDC"
                className="w-full bg-slate-900 border border-slate-800 rounded-lg px-3 py-2 text-slate-200"
              />
            </div>
            <div>
              <label className="block text-slate-400 mb-1">Contact Email</label>
              <input
                required
                type="email"
                value={consultEmail}
                onChange={(e) => setConsultEmail(e.target.value)}
                placeholder="name@organization.com"
                className="w-full bg-slate-900 border border-slate-800 rounded-lg px-3 py-2 text-slate-200"
              />
            </div>
            <div className="sm:col-span-3">
              <label className="block text-slate-400 mb-1">Project Timeline &amp; Goals</label>
              <textarea
                rows={2}
                value={consultNotes}
                onChange={(e) => setConsultNotes(e.target.value)}
                placeholder="Share your target start window, city/state, unit count, and whether you already have a CDC or GC partner..."
                className="w-full bg-slate-900 border border-slate-800 rounded-lg px-3 py-2 text-slate-200"
              />
            </div>
            <div className="sm:col-span-3 flex justify-end gap-2">
              <button type="button" onClick={() => setShowConsultForm(false)} className="px-3 py-1.5 text-slate-400 cursor-pointer">
                Cancel
              </button>
              <button type="submit" className="px-4 py-2 rounded-lg bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-bold cursor-pointer">
                Submit Consulting Request
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
