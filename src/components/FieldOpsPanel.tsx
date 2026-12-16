import React, { useEffect, useMemo, useState } from 'react';
import {
  Plus,
  Trash2,
  Upload,
  CheckCircle2,
  Calendar,
  FileSpreadsheet,
  ClipboardCheck,
  X,
} from 'lucide-react';
import { devosApi } from '../utils/devosApi';

export type FieldOpsMode = 'field' | 'schedule';
type ItemType = 'RFI' | 'SUBMITTAL' | 'DAILY_LOG' | 'PUNCH_LIST' | 'MILESTONE';

interface Props {
  projectId: string;
  mode: FieldOpsMode;
  tasks: any[];
  onTasksImported: () => void;
  onStatus: (msg: string) => void;
  onError: (msg: string) => void;
}

const TYPE_META: Record<ItemType, { label: string; badge: string }> = {
  RFI: { label: 'RFI', badge: 'bg-sky-500/15 text-sky-300 border-sky-500/40' },
  SUBMITTAL: { label: 'Submittal', badge: 'bg-violet-500/15 text-violet-300 border-violet-500/40' },
  DAILY_LOG: { label: 'Daily Log', badge: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40' },
  PUNCH_LIST: { label: 'Punch List', badge: 'bg-amber-500/15 text-amber-300 border-amber-500/40' },
  MILESTONE: { label: 'Milestone', badge: 'bg-teal-500/15 text-teal-300 border-teal-500/40' },
};

const STATUS_OPTIONS = ['OPEN', 'IN_REVIEW', 'ANSWERED', 'APPROVED', 'REVISE_RESUBMIT', 'DELAYED', 'COMPLETE', 'CLOSED'];

function parseCsvLine(line: string): string[] {
  const out: string[] = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      out.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  out.push(cur.trim());
  return out;
}

function parseLegacyCsv(text: string): any[] {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length < 2) return [];
  const headers = parseCsvLine(lines[0]).map((h) => h.toLowerCase().replace(/[^a-z0-9]/g, ''));
  const pick = (cols: string[], aliases: string[]) => {
    for (const a of aliases) {
      const idx = headers.findIndex((h) => h === a || h.includes(a));
      if (idx >= 0 && cols[idx]) return cols[idx];
    }
    return '';
  };
  return lines
    .slice(1, 201)
    .map((line) => {
      const cols = parseCsvLine(line);
      return {
        title: pick(cols, ['title', 'subject', 'name', 'task', 'item', 'summary']),
        itemType: pick(cols, ['type', 'itemtype', 'category', 'kind']),
        discipline: pick(cols, ['discipline', 'trade', 'division', 'department']) || 'General',
        specSection: pick(cols, ['spec', 'specsection', 'csi']),
        ballInCourt: pick(cols, ['ballincourt', 'assignee', 'assigned', 'owner', 'responsible', 'partner', 'contractor']),
        status: pick(cols, ['status', 'state']) || 'OPEN',
        priority: pick(cols, ['priority', 'severity']) || 'Normal',
        startDate: pick(cols, ['startdate', 'start', 'begin']),
        dueDate: pick(cols, ['duedate', 'due', 'finish', 'enddate', 'targetdate']),
        description: pick(cols, ['description', 'notes', 'note', 'question', 'comments']),
      };
    })
    .filter((r) => Boolean(r.title));
}

export const FieldOpsPanel: React.FC<Props> = ({
  projectId,
  mode,
  tasks,
  onTasksImported,
  onStatus,
  onError,
}) => {
  const [items, setItems] = useState<any[]>([]);
  const [typeFilter, setTypeFilter] = useState<'ALL' | ItemType>('ALL');
  const [showAdd, setShowAdd] = useState(false);
  const [showImport, setShowImport] = useState(false);

  // Add item form
  const [itemType, setItemType] = useState<ItemType>(mode === 'schedule' ? 'MILESTONE' : 'RFI');
  const [title, setTitle] = useState('');
  const [discipline, setDiscipline] = useState('Architectural');
  const [specSection, setSpecSection] = useState('');
  const [ballInCourt, setBallInCourt] = useState('');
  const [priority, setPriority] = useState('Normal');
  const [startDate, setStartDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [dueDate, setDueDate] = useState('');
  const [weather, setWeather] = useState('');
  const [crewCount, setCrewCount] = useState('');
  const [description, setDescription] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Inline response box
  const [answeringId, setAnsweringId] = useState<string | null>(null);
  const [answerDraft, setAnswerDraft] = useState('');

  // Legacy CSV Importer
  const [csvTarget, setCsvTarget] = useState<'field_items' | 'tasks'>('field_items');
  const [csvText, setCsvText] = useState('');
  const [importing, setImporting] = useState(false);
  const parsedRows = useMemo(() => parseLegacyCsv(csvText), [csvText]);

  useEffect(() => {
    setItemType(mode === 'schedule' ? 'MILESTONE' : 'RFI');
  }, [mode]);

  const loadItems = async () => {
    if (!projectId) return;
    try {
      const res = await devosApi.listFieldItems(projectId);
      setItems(Array.isArray(res?.items) ? res.items : []);
    } catch {
      setItems([]);
    }
  };

  useEffect(() => {
    loadItems();
  }, [projectId]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!projectId || !title.trim()) return;
    setSubmitting(true);
    onError('');
    try {
      const res = await devosApi.createFieldItem(projectId, {
        itemType,
        title: title.trim(),
        discipline,
        specSection: specSection.trim() || undefined,
        ballInCourt: ballInCourt.trim() || undefined,
        priority,
        startDate: startDate || undefined,
        dueDate: dueDate || undefined,
        weather: itemType === 'DAILY_LOG' ? weather.trim() || undefined : undefined,
        crewCount: itemType === 'DAILY_LOG' && crewCount !== '' ? Number(crewCount) : undefined,
        description: description.trim() || undefined,
      });
      setTitle('');
      setSpecSection('');
      setBallInCourt('');
      setDescription('');
      setWeather('');
      setCrewCount('');
      setShowAdd(false);
      await loadItems();
      onStatus(`Logged ${res.item.code}: ${res.item.title}`);
    } catch (err: any) {
      onError(err?.message || 'Failed to add field item.');
    } finally {
      setSubmitting(false);
    }
  };

  const handlePatch = async (id: string, patch: any) => {
    onError('');
    try {
      await devosApi.updateFieldItem(id, patch);
      setAnsweringId(null);
      setAnswerDraft('');
      await loadItems();
    } catch (err: any) {
      onError(err?.message || 'Failed to update field item.');
    }
  };

  const handleDelete = async (id: string, code: string) => {
    onError('');
    try {
      await devosApi.deleteFieldItem(id);
      await loadItems();
      onStatus(`Deleted ${code}.`);
    } catch (err: any) {
      onError(err?.message || 'Failed to delete field item.');
    }
  };

  const handleCsvFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => setCsvText(String(reader.result || ''));
    reader.readAsText(file);
  };

  const handleRunImport = async () => {
    if (!projectId || parsedRows.length === 0) return;
    setImporting(true);
    onError('');
    try {
      const res = await devosApi.importFieldCsv(projectId, { target: csvTarget, rows: parsedRows });
      setCsvText('');
      setShowImport(false);
      if (csvTarget === 'tasks') {
        onTasksImported();
      } else {
        await loadItems();
      }
      onStatus(`Imported ${res.imported} legacy row(s) from CSV into ${res.target === 'tasks' ? 'SOW Task Board' : 'Field Controls'}.`);
    } catch (err: any) {
      onError(err?.message || 'CSV import failed.');
    } finally {
      setImporting(false);
    }
  };

  if (!projectId) {
    return (
      <div className="bg-slate-900 border border-slate-800 rounded-xl p-6 text-center text-xs text-slate-400">
        Select an active project above to manage RFIs, Submittals, Daily Logs, Punch Lists, and Milestones.
      </div>
    );
  }

  const fieldOnly = items.filter((i) => i.item_type !== 'MILESTONE');
  const visibleField = typeFilter === 'ALL' ? fieldOnly : fieldOnly.filter((i) => i.item_type === typeFilter);
  const todayIso = new Date().toISOString().slice(0, 10);

  const openRfis = items.filter((i) => i.item_type === 'RFI' && !['CLOSED', 'COMPLETE', 'ANSWERED'].includes(i.status)).length;
  const openSubs = items.filter((i) => i.item_type === 'SUBMITTAL' && !['APPROVED', 'CLOSED', 'COMPLETE'].includes(i.status)).length;
  const dailyLogs = items.filter((i) => i.item_type === 'DAILY_LOG').length;
  const openPunch = items.filter((i) => i.item_type === 'PUNCH_LIST' && !['CLOSED', 'COMPLETE'].includes(i.status)).length;
  const overdueCount = fieldOnly.filter(
    (i) => i.due_date && String(i.due_date).slice(0, 10) < todayIso && !['CLOSED', 'COMPLETE', 'APPROVED'].includes(i.status)
  ).length;

  // Build schedule bar window combining MILESTONE records + SOW tasks with due dates
  const scheduleEntries = useMemo(() => {
    const ms = items
      .filter((i) => i.item_type === 'MILESTONE' || (i.start_date && i.due_date))
      .map((i) => {
        const end = String(i.due_date || i.start_date || todayIso).slice(0, 10);
        const start = String(i.start_date || end).slice(0, 10);
        return {
          id: i.id,
          isFieldItem: true,
          code: i.code,
          title: i.title,
          owner: i.ball_in_court || i.discipline || 'Team',
          start,
          end: end < start ? start : end,
          pct: Number(i.percent_complete || 0),
          status: i.status,
        };
      });
    const tEntries = tasks
      .filter((t) => t.due_date || t.dueDate)
      .map((t) => {
        const end = String(t.due_date || t.dueDate).slice(0, 10);
        const startDt = new Date(new Date(end).getTime() - 10 * 86400000);
        const start = Number.isNaN(startDt.getTime()) ? end : startDt.toISOString().slice(0, 10);
        const status = String(t.status || 'not-started').toUpperCase();
        return {
          id: t.id,
          isFieldItem: false,
          code: 'SOW',
          title: t.title,
          owner: t.partner || t.discipline || 'Unassigned',
          start,
          end,
          pct: status === 'COMPLETE' ? 100 : status === 'IN-PROGRESS' ? 50 : 0,
          status,
        };
      });
    return [...ms, ...tEntries].sort((a, b) => a.start.localeCompare(b.start));
  }, [items, tasks, todayIso]);

  const timelineBounds = useMemo(() => {
    if (scheduleEntries.length === 0) return { minMs: Date.now(), spanMs: 30 * 86400000 };
    const starts = scheduleEntries.map((e) => new Date(e.start).getTime()).filter(Number.isFinite);
    const ends = scheduleEntries.map((e) => new Date(e.end).getTime()).filter(Number.isFinite);
    const minMs = Math.min(...starts);
    const maxMs = Math.max(...ends, minMs + 7 * 86400000);
    return { minMs, spanMs: Math.max(7 * 86400000, maxMs - minMs) };
  }, [scheduleEntries]);

  return (
    <div className="space-y-4 text-xs">
      {/* Shared Legacy CSV Importer Drawer (Excel / Procore / Smartsheet migration) */}
      {showImport && (
        <div className="bg-slate-900 border border-sky-500/45 rounded-xl p-4 space-y-3">
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="font-bold text-white flex items-center gap-1.5">
                <FileSpreadsheet className="w-4 h-4 text-sky-400" />
                Legacy Spreadsheet / Procore CSV Bulk Importer
              </div>
              <p className="text-[11px] text-slate-400 mt-0.5">
                Upload or paste a CSV export from Excel, Procore, or Smartsheet (headers auto-matched: <code className="text-slate-300">Title, Type, Discipline, Ball in Court, Status, Start Date, Due Date, Notes</code>).
              </p>
            </div>
            <button type="button" onClick={() => setShowImport(false)} className="p-1 text-slate-400 hover:text-white cursor-pointer">
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={csvTarget}
              onChange={(e) => setCsvTarget(e.target.value as any)}
              className="bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-slate-200"
            >
              <option value="field_items">Import into Field Controls (RFIs / Submittals / Punch / Milestones)</option>
              <option value="tasks">Import into SOW Task Board</option>
            </select>
            <label className="px-3 py-1.5 rounded-lg bg-slate-950 hover:bg-slate-800 border border-slate-700 text-sky-300 font-semibold inline-flex items-center gap-1.5 cursor-pointer">
              <Upload className="w-3.5 h-3.5" /> Choose .csv File
              <input type="file" accept=".csv,text/csv" onChange={handleCsvFile} className="hidden" />
            </label>
          </div>
          <textarea
            rows={4}
            value={csvText}
            onChange={(e) => setCsvText(e.target.value)}
            placeholder={'Title,Type,Discipline,Ball in Court,Due Date,Status\nClarify fire-wall rating at Bldg 2 stair,RFI,Architectural,Smith Architects,2026-12-20,OPEN\nExterior storefront glazing package,SUBMITTAL,Envelope,Apex Glass,2026-12-28,IN_REVIEW'}
            className="w-full bg-slate-950 border border-slate-800 rounded-lg p-2.5 font-mono text-[11px] text-slate-200"
          />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] text-slate-400 font-mono">
              {parsedRows.length > 0 ? `${parsedRows.length} row(s) detected and ready to import` : 'Paste at least a header row + 1 data row'}
            </span>
            <button
              type="button"
              disabled={importing || parsedRows.length === 0}
              onClick={handleRunImport}
              className="px-4 py-1.5 rounded-lg bg-sky-400 hover:bg-sky-300 text-slate-950 font-bold cursor-pointer disabled:opacity-40"
            >
              {importing ? 'Importing…' : `Import ${parsedRows.length} Row(s)`}
            </button>
          </div>
        </div>
      )}

      {/* Action Bar */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl p-3 flex flex-wrap items-center justify-between gap-2">
        {mode === 'field' ? (
          <div className="flex flex-wrap gap-1.5">
            {(['ALL', 'RFI', 'SUBMITTAL', 'DAILY_LOG', 'PUNCH_LIST'] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setTypeFilter(t)}
                className={`px-2.5 py-1 rounded-lg font-semibold cursor-pointer ${
                  typeFilter === t ? 'bg-emerald-400 text-slate-950' : 'bg-slate-950 border border-slate-800 text-slate-300'
                }`}
              >
                {t === 'ALL' ? `All (${fieldOnly.length})` : `${TYPE_META[t].label}s (${fieldOnly.filter((x) => x.item_type === t).length})`}
              </button>
            ))}
          </div>
        ) : (
          <div className="flex items-center gap-2 font-bold text-white">
            <Calendar className="w-4 h-4 text-emerald-400" />
            <span>Milestone &amp; SOW Timeline ({scheduleEntries.length} dated items)</span>
          </div>
        )}
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setShowImport(!showImport)}
            className="px-3 py-1.5 rounded-lg bg-slate-950 hover:bg-slate-800 border border-sky-500/40 text-sky-300 font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" /> Import CSV (Excel / Procore)
          </button>
          <button
            type="button"
            onClick={() => setShowAdd(!showAdd)}
            className="px-3 py-1.5 rounded-lg bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-bold inline-flex items-center gap-1 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" /> {mode === 'schedule' ? 'Add Milestone' : 'Log Field Item'}
          </button>
        </div>
      </div>

      {/* Add Form */}
      {showAdd && (
        <form onSubmit={handleCreate} className="bg-slate-900 border border-emerald-500/40 rounded-xl p-4 grid sm:grid-cols-6 gap-2.5">
          <select
            value={itemType}
            onChange={(e) => setItemType(e.target.value as ItemType)}
            className="sm:col-span-1 bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-2 text-slate-200"
          >
            <option value="RFI">RFI</option>
            <option value="SUBMITTAL">Submittal</option>
            <option value="DAILY_LOG">Daily Log</option>
            <option value="PUNCH_LIST">Punch List</option>
            <option value="MILESTONE">Milestone</option>
          </select>
          <input
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={
              itemType === 'DAILY_LOG'
                ? 'e.g. Foundation pour completed — Bldg 1 East'
                : itemType === 'MILESTONE'
                ? 'e.g. City Building Permit Issued / Groundbreaking'
                : 'Short title / subject…'
            }
            className="sm:col-span-3 bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-200"
          />
          <input
            value={ballInCourt}
            onChange={(e) => setBallInCourt(e.target.value)}
            placeholder="Ball in Court (partner / firm)"
            className="sm:col-span-2 bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-200"
          />
          <select
            value={discipline}
            onChange={(e) => setDiscipline(e.target.value)}
            className="sm:col-span-1 bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-2 text-slate-200"
          >
            <option>Architectural</option>
            <option>Civil</option>
            <option>Structural</option>
            <option>MEP</option>
            <option>Envelope</option>
            <option>Sitework</option>
            <option>Permitting</option>
            <option>General</option>
          </select>
          {itemType === 'DAILY_LOG' ? (
            <>
              <input
                value={weather}
                onChange={(e) => setWeather(e.target.value)}
                placeholder="Weather (e.g. Clear 68°F)"
                className="sm:col-span-1 bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-2 text-slate-200"
              />
              <input
                type="number"
                min={0}
                value={crewCount}
                onChange={(e) => setCrewCount(e.target.value)}
                placeholder="Crew count"
                className="sm:col-span-1 bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-2 text-slate-200"
              />
            </>
          ) : (
            <>
              <input
                value={specSection}
                onChange={(e) => setSpecSection(e.target.value)}
                placeholder="Spec / Sheet (e.g. 08 41 13)"
                className="sm:col-span-1 bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-2 text-slate-200"
              />
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value)}
                className="sm:col-span-1 bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-2 text-slate-200"
              >
                <option>Normal</option>
                <option>High</option>
                <option>Critical</option>
              </select>
            </>
          )}
          <input
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            title="Start Date"
            className="sm:col-span-1 bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-2 text-slate-200"
          />
          <input
            type="date"
            value={dueDate}
            onChange={(e) => setDueDate(e.target.value)}
            title="Due Date"
            className="sm:col-span-1 bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-2 text-slate-200"
          />
          <button
            type="submit"
            disabled={submitting}
            className="sm:col-span-1 bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-bold rounded-lg py-2 px-3 cursor-pointer disabled:opacity-50"
          >
            {submitting ? 'Saving…' : 'Save'}
          </button>
          <textarea
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Details, question, inspection note, or daily site observations…"
            className="sm:col-span-6 bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-200"
          />
        </form>
      )}

      {mode === 'field' ? (
        <>
          {/* KPI Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
            {[
              ['Open RFIs', openRfis, 'text-sky-300'],
              ['Pending Submittals', openSubs, 'text-violet-300'],
              ['Daily Logs', dailyLogs, 'text-emerald-300'],
              ['Open Punch Items', openPunch, 'text-amber-300'],
              ['Overdue Ball-in-Court', overdueCount, overdueCount > 0 ? 'text-rose-400' : 'text-slate-400'],
            ].map(([label, val, cls]) => (
              <div key={label as string} className="bg-slate-900 border border-slate-800 rounded-xl p-3">
                <div className={`text-xl font-bold font-mono ${cls}`}>{val as number}</div>
                <div className="text-[10px] uppercase tracking-wider text-slate-500 mt-0.5">{label as string}</div>
              </div>
            ))}
          </div>

          {visibleField.length === 0 ? (
            <div className="bg-slate-900 border border-slate-800 rounded-xl p-8 text-center space-y-1.5 text-slate-400">
              <ClipboardCheck className="w-7 h-7 text-slate-600 mx-auto" />
              <div className="font-semibold text-slate-200">No field items logged yet for this project.</div>
              <div className="text-[11px]">
                Click <strong>Log Field Item</strong> to track RFIs, submittals, daily field logs, or punch items — or click <strong>Import CSV</strong> to bring over an existing Procore / Excel log.
              </div>
            </div>
          ) : (
            <div className="space-y-2">
              {visibleField.map((it) => {
                const meta = TYPE_META[it.item_type as ItemType] || TYPE_META.RFI;
                const due = it.due_date ? String(it.due_date).slice(0, 10) : '';
                const overdue = due && due < todayIso && !['CLOSED', 'COMPLETE', 'APPROVED'].includes(it.status);
                return (
                  <div key={it.id} className="bg-slate-900 border border-slate-800 rounded-xl p-3.5 space-y-2">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="space-y-0.5 min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className={`px-2 py-0.5 rounded border font-mono text-[10px] font-bold ${meta.badge}`}>
                            {it.code}
                          </span>
                          <span className="font-bold text-white">{it.title}</span>
                          {it.spec_section && (
                            <span className="text-[10px] font-mono text-slate-400">Spec {it.spec_section}</span>
                          )}
                          {overdue && (
                            <span className="text-[9px] font-mono px-1.5 py-0.2 rounded bg-rose-500/20 text-rose-300 border border-rose-500/40 font-bold">
                              OVERDUE
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-400 flex flex-wrap gap-3">
                          <span>{it.discipline}</span>
                          {it.ball_in_court && (
                            <span>
                              Ball in Court: <strong className="text-amber-300">{it.ball_in_court}</strong>
                            </span>
                          )}
                          {due && <span>Due: {due}</span>}
                          {it.weather && <span>Weather: {it.weather}</span>}
                          {it.crew_count !== null && it.crew_count !== undefined && <span>Crew: {it.crew_count}</span>}
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <select
                          value={it.status}
                          onChange={(e) => handlePatch(it.id, { status: e.target.value })}
                          className="bg-slate-950 border border-slate-700 rounded-lg px-2 py-1 text-[10px] font-mono text-slate-200"
                        >
                          {STATUS_OPTIONS.map((st) => (
                            <option key={st} value={st}>
                              {st}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          onClick={() => {
                            setAnsweringId(answeringId === it.id ? null : it.id);
                            setAnswerDraft(it.response_text || '');
                          }}
                          className="px-2 py-1 rounded-lg bg-slate-950 hover:bg-slate-800 border border-slate-700 text-emerald-300 text-[10px] font-semibold cursor-pointer"
                        >
                          {it.response_text ? 'Edit Response' : 'Respond'}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(it.id, it.code)}
                          className="p-1.5 rounded-lg bg-slate-950 hover:bg-rose-500/20 border border-slate-800 text-slate-400 hover:text-rose-300 cursor-pointer"
                          title="Delete item"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                    {it.description && <p className="text-slate-300 text-[11px] leading-relaxed">{it.description}</p>}
                    {it.response_text && answeringId !== it.id && (
                      <div className="bg-emerald-500/10 border-l-2 border-emerald-400 px-3 py-1.5 rounded-r text-[11px] text-emerald-100 flex items-start gap-1.5">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                        <span>
                          <strong>Official Response:</strong> {it.response_text}
                        </span>
                      </div>
                    )}
                    {answeringId === it.id && (
                      <div className="flex gap-2">
                        <input
                          value={answerDraft}
                          onChange={(e) => setAnswerDraft(e.target.value)}
                          placeholder="Enter RFI answer, submittal disposition, or punch closeout verification…"
                          className="flex-1 bg-slate-950 border border-emerald-500/40 rounded-lg px-3 py-1.5 text-slate-100"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            handlePatch(it.id, {
                              responseText: answerDraft,
                              status: it.item_type === 'RFI' ? 'ANSWERED' : 'APPROVED',
                            })
                          }
                          className="px-3 py-1.5 rounded-lg bg-emerald-400 text-slate-950 font-bold cursor-pointer"
                        >
                          Save &amp; Clear
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </>
      ) : (
        /* Milestone & SOW Horizontal Bar Schedule View */
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-2.5">
          {scheduleEntries.length === 0 ? (
            <div className="py-8 text-center text-slate-400">
              No dated milestones or SOW tasks yet. Click <strong>Add Milestone</strong> above to map your project timeline.
            </div>
          ) : (
            scheduleEntries.map((row) => {
              const sMs = new Date(row.start).getTime();
              const eMs = new Date(row.end).getTime();
              const leftPct = Math.max(0, Math.min(92, ((sMs - timelineBounds.minMs) / timelineBounds.spanMs) * 100));
              const widthPct = Math.max(6, Math.min(100 - leftPct, ((Math.max(eMs, sMs + 86400000) - sMs) / timelineBounds.spanMs) * 100));
              const delayed = row.end < todayIso && row.pct < 100;
              return (
                <div key={`${row.isFieldItem ? 'f' : 't'}_${row.id}`} className="grid sm:grid-cols-12 gap-2 items-center py-1.5 border-b border-slate-800/70 last:border-b-0">
                  <div className="sm:col-span-4 min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="font-mono text-[9px] px-1.5 py-0.2 rounded bg-slate-800 text-emerald-300 shrink-0">
                        {row.code}
                      </span>
                      <span className="font-semibold text-white truncate" title={row.title}>
                        {row.title}
                      </span>
                    </div>
                    <div className="text-[10px] text-slate-500 font-mono mt-0.5">
                      {row.owner} · {row.start} → {row.end}
                    </div>
                  </div>
                  <div className="sm:col-span-7 relative h-6 bg-slate-950 border border-slate-800 rounded-md overflow-hidden">
                    <div
                      className={`absolute top-1 bottom-1 rounded ${
                        row.pct >= 100 ? 'bg-emerald-500/40 border border-emerald-400' : delayed ? 'bg-rose-500/35 border border-rose-400' : 'bg-sky-500/30 border border-sky-400'
                      }`}
                      style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
                    >
                      <div
                        className={`h-full rounded-l ${row.pct >= 100 ? 'bg-emerald-400/70' : delayed ? 'bg-rose-400/70' : 'bg-sky-400/60'}`}
                        style={{ width: `${row.pct}%` }}
                      />
                    </div>
                  </div>
                  <div className="sm:col-span-1 text-right font-mono text-[10px] text-slate-300">
                    {row.isFieldItem ? (
                      <select
                        value={row.pct}
                        onChange={(e) => {
                          const p = Number(e.target.value);
                          handlePatch(row.id, { percentComplete: p, status: p === 100 ? 'COMPLETE' : p > 0 ? 'IN_REVIEW' : 'OPEN' });
                        }}
                        className="bg-slate-950 border border-slate-800 rounded px-1 py-0.5 text-[10px]"
                      >
                        {[0, 25, 50, 75, 100].map((v) => (
                          <option key={v} value={v}>
                            {v}%
                          </option>
                        ))}
                      </select>
                    ) : (
                      <span>{row.pct}%</span>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}
    </div>
  );
};
