import React, { useEffect, useState } from 'react';
import {
  Zap,
  Receipt,
  FileSpreadsheet,
  Download,
  Plus,
  CheckCircle2,
  ShieldCheck,
  Webhook,
} from 'lucide-react';
import { devosApi } from '../utils/devosApi';
import { InfoTooltip } from './InfoTooltip';

interface Props {
  onStatus: (msg: string) => void;
  onError: (msg: string) => void;
}

const STARTER_TEMPLATES = [
  {
    id: 'aia-g703',
    name: 'AIA G702 / G703 Schedule of Values (SOV)',
    role: 'GC & Finance',
    desc: 'Standard monthly progress billing continuation sheet with Cost Code, Scheduled Value, Work Completed, Retainage (10%), and Balance to Finish.',
    filename: 'DealCycle_AIA_G703_Schedule_of_Values_Template.csv',
    content:
      'Cost Code,Line Item Description,Scheduled Value,Previous Applications,This Period,Materials Stored,Total Completed,% Complete,Balance to Finish,Retainage (10%)\n01-100,General Conditions,1850000,450000,150000,0,600000,32.4%,1250000,60000\n02-100,Site Work & Grading,2400000,1200000,400000,0,1600000,66.7%,800000,160000\n03-100,Concrete & Foundations,4100000,0,850000,0,850000,20.7%,3250000,85000\n',
  },
  {
    id: 'qbo-yardi-bills',
    name: 'QuickBooks Online / Yardi Vendor Bill Import',
    role: 'Accounting / CFO',
    desc: 'Ready-to-import accounting batch template for vendor invoices, cost codes, and draw allocations.',
    filename: 'DealCycle_QuickBooks_Yardi_Vendor_Bills_Template.csv',
    content:
      'Vendor,Invoice Number,Invoice Date,Due Date,Cost Code,Description,Amount,Lien Waiver Verified,Draw Number\nStudio K Architecture,INV-2026-104,2026-12-01,2026-12-31,03-100,100% CD Stamp Milestone,145000,YES,Draw 1\nDesert Civil Engineers,INV-2026-088,2026-12-02,2027-01-01,03-100,Grading Plan Resubmittal,42500,YES,Draw 1\n',
  },
  {
    id: 'closing-checklist',
    name: '30-Party LIHTC Financial Closing Checklist',
    role: 'Developer & Syndicator',
    desc: 'Complete closing checklist covering Title, ALTA Survey, Phase I ESA, LURA, Legal Opinions, Insurance COIs, and 25% Bond Test verification.',
    filename: 'DealCycle_30Party_Closing_Checklist_Template.csv',
    content:
      'Category,Deliverable,Responsible Party,Required For,Status\nTitle & Survey,ALTA/NSPS Land Title Survey,Civil / Surveyor,Financial Closing,Pending\nEnvironmental,Phase I ESA (ASTM E1527-21),Environmental Consultant,Financial Closing,Received\nTax Credits,25% Tax-Exempt Bond Test Certification,CPA / Cost Cert,Financial Closing,Pending\nLegal,Executed Regulatory Agreement (LURA),Bond / Tax Counsel,Financial Closing,Pending\n',
  },
  {
    id: 'lien-waiver-log',
    name: 'Conditional & Unconditional Lien Waiver Log',
    role: 'Lender & GC',
    desc: 'Tracks current-draw conditional waivers and prior-draw unconditional waivers per trade to clear lender 422 disbursement gates.',
    filename: 'DealCycle_Lien_Waiver_Compliance_Log.csv',
    content:
      'Draw #,Vendor / Subcontractor,Trade,Invoice Amount,Current Conditional Waiver,Prior Unconditional Waiver,Cleared to Fund\n1,Summit Builders GC,General Contractor,1450000,Received,N/A (Draw 1),YES\n1,Vegas Mechanical,Plumbing & HVAC,215000,Pending,N/A (Draw 1),NO\n',
  },
  {
    id: 'permit-resubmittal',
    name: 'City Plan-Check Correction Response Matrix',
    role: 'Architect & Civil',
    desc: 'Formatted municipal correction log mapping each city comment to sheet number, discipline, responsible partner, and revision cloud.',
    filename: 'DealCycle_PlanCheck_Correction_Matrix.csv',
    content:
      'Comment #,Sheet Ref,Discipline,City Review Comment,Assigned Partner,Revision Cloud,Status\n1,A-104,Architectural,Verify Type VA fire-rated corridor UL assembly,Studio K Architecture,Rev 2,In Progress\n2,C-201,Civil,Update storm drain invert elevation at tie-in,Desert Civil Engineers,Rev 2,Open\n',
  },
  {
    id: 'workforce-hours',
    name: 'Workforce & HUD Section 3 Daily Hours Log',
    role: 'Workforce / CDC / GC',
    desc: 'Appendix A daily trade hours & competency sign-off sheet with Section 3 eligibility flag (isolated from CHW support records).',
    filename: 'DealCycle_Workforce_Section3_Hours_Log.csv',
    content:
      'Date,Participant,Employer,Trade,Tasks Performed,Hours,Competency Item,Supervisor Signed,Section 3 Eligible\n2026-12-03,Sample Helper,General Contractor Partner,Carpentry & Framing,Measured & staged wall framing under supervision,8,Plumb wall assembly,YES,YES\n',
  },
];

function downloadCsv(filename: string, content: string) {
  const blob = new Blob([content], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export const AutomationsTemplatesPage: React.FC<Props> = ({ onStatus, onError }) => {
  const [subTab, setSubTab] = useState<'automations' | 'invoices' | 'templates'>('automations');
  const [templates, setTemplates] = useState<any[]>([]);
  const [roleFilter, setRoleFilter] = useState<string>('ALL');
  const [webhookInput, setWebhookInput] = useState<string>('');

  // Invoices
  const [projects, setProjects] = useState<any[]>([]);
  const [selectedProjectId, setSelectedProjectId] = useState<string>('');
  const [invoices, setInvoices] = useState<any[]>([]);
  const [showNewInv, setShowNewInv] = useState(false);
  const [invVendor, setInvVendor] = useState('');
  const [invRole, setInvRole] = useState('Architect');
  const [invNum, setInvNum] = useState('');
  const [invCode, setInvCode] = useState('03-100');
  const [invAmount, setInvAmount] = useState('');
  const [invWaiver, setInvWaiver] = useState(true);
  const [invNotes, setInvNotes] = useState('');

  const loadAll = async (pid?: string) => {
    try {
      const [tplRes, pList] = await Promise.all([
        devosApi.listAutomationTemplates().catch(() => ({ templates: [] })),
        devosApi.listProjects().catch(() => []),
      ]);
      const tpls = tplRes?.templates || [];
      setTemplates(tpls);
      const n8n = tpls.find((t: any) => t.key === 'n8n_webhook_bridge');
      if (n8n?.webhookUrl && !webhookInput) setWebhookInput(n8n.webhookUrl);

      const pArr = Array.isArray(pList) ? pList : [];
      setProjects(pArr);
      const activeId = pid || selectedProjectId || pArr[0]?.id || '';
      setSelectedProjectId(activeId);

      const invRes = await devosApi.listInvoices(activeId || undefined).catch(() => ({ invoices: [] }));
      setInvoices(invRes?.invoices || []);
    } catch (err: any) {
      onError(err.message || 'Failed to load automations & invoices');
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  useEffect(() => {
    if (selectedProjectId) {
      devosApi.listInvoices(selectedProjectId).then((r) => setInvoices(r?.invoices || [])).catch(() => {});
    }
  }, [selectedProjectId]);

  const handleToggleAutomation = async (tpl: any) => {
    try {
      await devosApi.toggleAutomationTemplate(
        tpl.key,
        !tpl.enabled,
        tpl.key === 'n8n_webhook_bridge' ? webhookInput : undefined
      );
      await loadAll(selectedProjectId);
      onStatus(`Automation "${tpl.title}" ${!tpl.enabled ? 'ENABLED' : 'PAUSED'} in PostgreSQL.`);
    } catch (err: any) {
      onError(err.message || 'Failed to update automation');
    }
  };

  const handleSubmitInvoice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProjectId || !invVendor.trim() || !invNum.trim() || !invAmount) return;
    onError('');
    try {
      await devosApi.submitInvoice({
        projectId: selectedProjectId,
        vendorName: invVendor.trim(),
        vendorRole: invRole,
        invoiceNumber: invNum.trim(),
        costCode: invCode,
        amount: Number(invAmount),
        waiverAttached: invWaiver,
        notes: invNotes.trim(),
      });
      setInvVendor('');
      setInvNum('');
      setInvAmount('');
      setInvNotes('');
      setShowNewInv(false);
      await loadAll(selectedProjectId);
      onStatus('Vendor invoice submitted to deal circulation (duplicate check passed).');
    } catch (err: any) {
      onError(err.message || 'Could not submit invoice');
    }
  };

  const handleInvoiceAction = async (invId: string, status: string) => {
    try {
      await devosApi.updateInvoiceStatus(invId, status);
      await loadAll(selectedProjectId);
      onStatus(`Invoice marked ${status} in PostgreSQL.`);
    } catch (err: any) {
      onError(err.message || 'Failed to update invoice');
    }
  };

  const handleExportQboCsv = () => {
    const header = 'Vendor,Role,Invoice Number,Cost Code,Amount,Lien Waiver Attached,Status,Submitted Date';
    const lines = invoices.map((i) =>
      [
        i.vendor_name,
        i.vendor_role,
        i.invoice_number,
        i.cost_code,
        Number(i.amount),
        i.waiver_attached ? 'YES' : 'NO',
        i.status,
        String(i.submitted_at || '').slice(0, 10),
      ]
        .map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`)
        .join(',')
    );
    downloadCsv(`DealCycle_QuickBooks_Yardi_Export_${new Date().toISOString().slice(0, 10)}.csv`, [header, ...lines].join('\n'));
    onStatus(`Exported ${invoices.length} invoice(s) to QuickBooks / Yardi CSV.`);
  };

  const roles = ['ALL', ...Array.from(new Set(templates.map((t) => t.role)))];
  const filteredTemplates = roleFilter === 'ALL' ? templates : templates.filter((t) => t.role === roleFilter);

  return (
    <div className="space-y-6 text-xs">
      {/* Header */}
      <div className="bg-slate-900 border border-emerald-500/30 rounded-2xl p-5 flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1 max-w-2xl">
          <div className="flex items-center gap-2">
            <span className="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 font-mono text-[10px] uppercase">
              Dedicated Workspace · Zero Clutter on Core Deal Pages
            </span>
            <InfoTooltip
              title="Automations, Invoices & Templates Hub"
              content="Keeps advanced workflow automations, vendor invoice circulation, and 1-click starter templates in one dedicated hub so every role (Developer, Architect, Plumber/GC, Accountant, Lender) can configure what they need without cluttering core deal pages."
              badge="Open-Source Ready"
              position="bottom-right"
            />
          </div>
          <h2 className="text-2xl font-bold text-white tracking-tight">
            Automations, Invoices &amp; Templates
          </h2>
          <p className="text-slate-400">
            1-click role-based workflow automations, in-platform vendor invoice circulation with duplicate-bill protection, QuickBooks/Yardi export, and open-source starter templates.
          </p>
        </div>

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
      </div>

      {/* Clean 3-Tab Switcher */}
      <div className="flex flex-wrap gap-2 border-b border-slate-800 pb-3">
        {[
          { id: 'automations', label: `1. Role Automations (${templates.filter((t) => t.enabled).length} Active)`, icon: Zap },
          { id: 'invoices', label: `2. Vendor Invoice Circulation (${invoices.length})`, icon: Receipt },
          { id: 'templates', label: `3. 1-Click Starter Templates (${STARTER_TEMPLATES.length})`, icon: FileSpreadsheet },
        ].map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            onClick={() => setSubTab(id as any)}
            className={`px-3.5 py-2 rounded-lg font-semibold flex items-center gap-1.5 cursor-pointer transition-colors ${
              subTab === id
                ? 'bg-emerald-400 text-slate-950'
                : 'bg-slate-900 border border-slate-800 text-slate-300 hover:text-white'
            }`}
          >
            <Icon className="w-3.5 h-3.5" />
            <span>{label}</span>
          </button>
        ))}
      </div>

      {/* TAB 1: ROLE-BASED 1-CLICK AUTOMATIONS */}
      {subTab === 'automations' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-1.5">
            {roles.map((r) => (
              <button
                key={r}
                onClick={() => setRoleFilter(r)}
                className={`px-3 py-1.5 rounded-lg font-medium cursor-pointer ${
                  roleFilter === r
                    ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                    : 'bg-slate-900 border border-slate-800 text-slate-400 hover:text-white'
                }`}
              >
                {r === 'ALL' ? 'All Roles' : r}
              </button>
            ))}
          </div>

          <div className="grid md:grid-cols-2 gap-3.5">
            {filteredTemplates.map((tpl) => (
              <div
                key={tpl.key}
                className={`bg-slate-900 border rounded-xl p-4 flex flex-col justify-between gap-3 ${
                  tpl.enabled ? 'border-emerald-500/40' : 'border-slate-800'
                }`}
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="px-2 py-0.5 rounded bg-slate-800 text-emerald-300 font-mono text-[10px]">
                      {tpl.role}
                    </span>
                    <button
                      onClick={() => handleToggleAutomation(tpl)}
                      className={`px-3 py-1 rounded-full font-mono text-[10px] font-bold uppercase cursor-pointer border ${
                        tpl.enabled
                          ? 'bg-emerald-400 text-slate-950 border-emerald-400'
                          : 'bg-slate-950 text-slate-400 border-slate-700 hover:text-white'
                      }`}
                    >
                      {tpl.enabled ? '● Enabled' : '○ Off'}
                    </button>
                  </div>
                  <div className="font-bold text-white text-sm">{tpl.title}</div>
                  <p className="text-slate-400 leading-relaxed">{tpl.desc}</p>
                </div>

                {tpl.key === 'n8n_webhook_bridge' && (
                  <div className="pt-2 border-t border-slate-800 flex gap-2">
                    <input
                      value={webhookInput}
                      onChange={(e) => setWebhookInput(e.target.value)}
                      placeholder="https://your-n8n-instance/webhook/dealcycle"
                      className="flex-1 bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1.5 text-slate-200 font-mono text-[11px]"
                    />
                    <button
                      onClick={() => devosApi.toggleAutomationTemplate(tpl.key, true, webhookInput).then(() => { loadAll(selectedProjectId); onStatus('n8n / Webhook endpoint saved.'); })}
                      className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-emerald-300 font-semibold flex items-center gap-1 cursor-pointer"
                    >
                      <Webhook className="w-3.5 h-3.5" /> Save
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 2: IN-PLATFORM VENDOR INVOICE CIRCULATION */}
      {subTab === 'invoices' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-slate-400">
              Architects, civil engineers, plumbers, and GCs submit invoices directly inside the deal — PostgreSQL blocks duplicate invoice numbers automatically.
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={handleExportQboCsv}
                className="px-3 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 text-emerald-400" /> Export QuickBooks / Yardi CSV
              </button>
              <button
                onClick={() => setShowNewInv(!showNewInv)}
                className="px-3.5 py-2 rounded-lg bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> Submit Vendor Invoice
              </button>
            </div>
          </div>

          {showNewInv && (
            <form onSubmit={handleSubmitInvoice} className="bg-slate-900 border border-emerald-500/40 rounded-xl p-4 grid sm:grid-cols-3 gap-3">
              <input required value={invVendor} onChange={(e) => setInvVendor(e.target.value)} placeholder="Vendor / Subcontractor (e.g., Studio K Architecture)" className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-200" />
              <select value={invRole} onChange={(e) => setInvRole(e.target.value)} className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-200">
                <option>Architect</option>
                <option>Civil Engineer</option>
                <option>Plumber / Mechanical</option>
                <option>Electrical</option>
                <option>General Contractor</option>
                <option>Legal / CPA</option>
              </select>
              <input required value={invNum} onChange={(e) => setInvNum(e.target.value)} placeholder="Invoice # (e.g., INV-2026-105)" className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-200 font-mono" />
              <input value={invCode} onChange={(e) => setInvCode(e.target.value)} placeholder="ACR Cost Code (02-100)" className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-200 font-mono" />
              <input required type="number" step="0.01" min={1} value={invAmount} onChange={(e) => setInvAmount(e.target.value)} placeholder="Amount ($)" className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-200 font-mono" />
              <label className="flex items-center gap-2 bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-300 cursor-pointer">
                <input type="checkbox" checked={invWaiver} onChange={(e) => setInvWaiver(e.target.checked)} className="accent-emerald-400" />
                <span>Conditional Lien Waiver Attached</span>
              </label>
              <input value={invNotes} onChange={(e) => setInvNotes(e.target.value)} placeholder="Scope / milestone notes..." className="sm:col-span-3 bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-200" />
              <div className="sm:col-span-3 flex justify-end gap-2">
                <button type="button" onClick={() => setShowNewInv(false)} className="px-3 py-1.5 text-slate-400 cursor-pointer">Cancel</button>
                <button type="submit" className="px-4 py-1.5 rounded-lg bg-emerald-400 text-slate-950 font-bold cursor-pointer">Submit Into Deal</button>
              </div>
            </form>
          )}

          {invoices.length === 0 ? (
            <div className="bg-slate-900 border border-slate-800 rounded-xl p-8 text-center text-slate-400">
              No vendor invoices submitted on this project yet. Click <span className="text-emerald-300 font-semibold">+ Submit Vendor Invoice</span> to test duplicate-bill protection and approval circulation.
            </div>
          ) : (
            <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-x-auto">
              <table className="w-full text-left">
                <thead>
                  <tr className="border-b border-slate-800 text-[10px] uppercase tracking-wider text-slate-400 bg-slate-950/60">
                    <th className="py-3 px-4">Vendor</th>
                    <th className="py-3 px-4">Invoice #</th>
                    <th className="py-3 px-4">Cost Code</th>
                    <th className="py-3 px-4">Amount</th>
                    <th className="py-3 px-4">Waiver</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  {invoices.map((inv) => (
                    <tr key={inv.id} className="hover:bg-slate-950/40">
                      <td className="py-3 px-4">
                        <div className="font-semibold text-white">{inv.vendor_name}</div>
                        <div className="text-[10px] text-slate-500">{inv.vendor_role}</div>
                      </td>
                      <td className="py-3 px-4 font-mono text-slate-300">{inv.invoice_number}</td>
                      <td className="py-3 px-4 font-mono text-slate-400">{inv.cost_code}</td>
                      <td className="py-3 px-4 font-mono font-bold text-white">${Number(inv.amount).toLocaleString()}</td>
                      <td className="py-3 px-4">
                        <span className={`px-2 py-0.5 rounded font-mono text-[10px] ${inv.waiver_attached ? 'bg-emerald-500/15 text-emerald-300' : 'bg-rose-500/15 text-rose-300'}`}>
                          {inv.waiver_attached ? 'Attached ✓' : 'Missing'}
                        </span>
                      </td>
                      <td className="py-3 px-4">
                        <span className="px-2 py-0.5 rounded bg-slate-800 text-sky-300 font-mono text-[10px] uppercase">
                          {inv.status}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right space-x-1.5">
                        {inv.status === 'SUBMITTED' && (
                          <button
                            onClick={() => handleInvoiceAction(inv.id, 'APPROVED')}
                            className="px-2.5 py-1 rounded bg-emerald-400 text-slate-950 font-bold text-[10px] cursor-pointer"
                          >
                            Approve
                          </button>
                        )}
                        {inv.status === 'APPROVED' && (
                          <button
                            onClick={() => handleInvoiceAction(inv.id, 'IN_DRAW')}
                            className="px-2.5 py-1 rounded bg-sky-400 text-slate-950 font-bold text-[10px] cursor-pointer"
                          >
                            Attach to Draw
                          </button>
                        )}
                        {inv.status === 'IN_DRAW' && (
                          <button
                            onClick={() => handleInvoiceAction(inv.id, 'PAID')}
                            className="px-2.5 py-1 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 font-semibold text-[10px] cursor-pointer"
                          >
                            Mark Paid
                          </button>
                        )}
                        {inv.status === 'PAID' && (
                          <span className="text-emerald-400 inline-flex items-center gap-1 text-[10px] font-mono">
                            <CheckCircle2 className="w-3 h-3" /> Paid
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* TAB 3: 1-CLICK PRE-BUILT STARTER TEMPLATES */}
      {subTab === 'templates' && (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {STARTER_TEMPLATES.map((t) => (
            <div key={t.id} className="bg-slate-900 border border-slate-800 hover:border-emerald-500/40 rounded-xl p-5 flex flex-col justify-between space-y-4">
              <div className="space-y-2">
                <span className="inline-block px-2 py-0.5 rounded bg-slate-800 text-emerald-300 font-mono text-[10px]">
                  {t.role}
                </span>
                <div className="font-bold text-white text-sm">{t.name}</div>
                <p className="text-slate-400 leading-relaxed">{t.desc}</p>
              </div>
              <button
                onClick={() => {
                  downloadCsv(t.filename, t.content);
                  onStatus(`Downloaded "${t.name}" starter template.`);
                }}
                className="w-full py-2 rounded-lg bg-slate-950 hover:bg-emerald-400 border border-slate-700 hover:border-emerald-400 text-slate-200 hover:text-slate-950 font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
              >
                <Download className="w-3.5 h-3.5" /> 1-Click Download Template
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
