import React, { useEffect, useRef, useState } from 'react';
import {
  Zap,
  Receipt,
  FileSpreadsheet,
  Download,
  Plus,
  CheckCircle2,
  ShieldCheck,
  Webhook,
  PenTool,
  Printer,
  Send,
  RotateCcw,
  Upload,
  Copy,
  Mail,
  Trash2,
  FileCheck2,
} from 'lucide-react';
import { devosApi } from '../utils/devosApi';
import { announceTabGuide } from '../utils/cycleAudioGuide';
import { InfoTooltip } from './InfoTooltip';

interface Props {
  onStatus: (msg: string) => void;
  onError: (msg: string) => void;
}

const LEGAL_ONBOARDING_TEMPLATES = [
  {
    id: 'partner-mutual-nda',
    category: 'LEGAL_AGREEMENT',
    name: 'Mutual NDA & Non-Circumvention Agreement',
    role: 'All Partners',
    desc: 'Required before any partner accesses site plans, proformas, land-owner contacts, or QAP strategy. Prohibits circumvention of the Developer for 24 months.',
    filename: 'DealCycle_Mutual_NDA_NonCircumvention.txt',
    content: `MUTUAL NON-DISCLOSURE & NON-CIRCUMVENTION AGREEMENT (NDA)

This Mutual Non-Disclosure and Non-Circumvention Agreement ("Agreement") is entered into inside DealCycle between the Developer / Sponsor Organization ("Disclosing Party") and the undersigned Partner / Consultant / Subcontractor ("Receiving Party").

1. CONFIDENTIAL INFORMATION: Includes all site addresses, parcel data, owner identities, LIHTC/financing proformas, architectural/civil drawings, QAP scoring models, investor/lender contacts, and development budgets shared on or off the DealCycle platform.
2. STRICT NON-CIRCUMVENTION (24 MONTHS): Receiving Party shall not directly or indirectly contact, solicit, negotiate with, or enter into any transaction with any landowner, broker, municipality, equity syndicator, or lender introduced by Disclosing Party without prior written consent.
3. WORK PRODUCT PROTECTION: Receiving Party shall not copy, redistribute, or reuse Disclosing Party's deal structures, site studies, or drawings for any competing project.
4. EQUITABLE RELIEF: Breach entitles Disclosing Party to immediate injunctive relief, recovery of reasonable attorneys' fees, and removal from the project.`,
  },
  {
    id: 'architect-engineer-mou-sla',
    category: 'LEGAL_AGREEMENT',
    name: 'Architect / Civil Engineer MOU & Performance SLA',
    role: 'Architect & Civil',
    desc: 'Prevents stalled designs and permit holdups. Locks in fixed milestone deadlines, 10-day cure period, and Developer ownership of native CAD/Revit files upon payment.',
    filename: 'DealCycle_Architect_Civil_MOU_Performance_SLA.txt',
    content: `MEMORANDUM OF UNDERSTANDING (MOU) & DESIGN/ENGINEERING PERFORMANCE SLA

This Performance SLA governs all architectural, civil, structural, and MEP services performed for the Project.

1. BINDING MILESTONE SCHEDULE & PLAN-CHECK SLA:
   - Schematic Design / Site Plan: Delivered per DealCycle Schedule Milestone.
   - Municipal Plan-Check Correction Responses: Partner MUST submit complete, stamped revisions within ten (10) business days of receiving city correction comments.
2. IP, CAD & REVIT FILE OWNERSHIP (ANTI-HOSTAGE CLAUSE): Upon payment for completed milestone phases, Developer owns full, irrevocable license and possession of all native CAD (.dwg), Revit (.rvt), Civil 3D, PDF, and stamped plan sets. Partner may NOT withhold native working files to stall permitting or financing.
3. 10-DAY NOTICE TO CURE & TERMINATION FOR CAUSE: If Partner misses any committed deliverable or permit resubmittal deadline by more than five (5) business days, Developer may issue a Formal 10-Day Notice to Cure inside DealCycle. Failure to cure within ten (10) calendar days entitles Developer to immediately terminate for cause, transfer all work product to a replacement firm, and offset delay damages against unpaid invoices.
4. MILESTONE-GATED BILLING: Invoices are payable only upon verified milestone delivery and valid Conditional/Unconditional Lien Waivers.`,
  },
  {
    id: 'partner-onboarding-packet',
    category: 'LEGAL_AGREEMENT',
    name: 'Partner Onboarding & Compliance Packet (W-9, COI, E&O)',
    role: 'All Partners',
    desc: 'Single upfront onboarding sign-off certifying active license, W-9, General Liability COI, Professional E&O insurance, and milestone-gated invoicing rules.',
    filename: 'DealCycle_Partner_Onboarding_Compliance_Packet.txt',
    content: `PARTNER ONBOARDING, INSURANCE & COMPLIANCE CERTIFICATION

Before commencing work or submitting any invoice on a DealCycle project, the undersigned Partner certifies and agrees to the following mandatory onboarding controls:

1. TAX & LICENSING COMPLIANCE: Partner holds an active, unencumbered state professional/contractor license in good standing and has submitted a current IRS Form W-9 to the Project Vault.
2. INSURANCE REQUIREMENTS: Partner maintains active Commercial General Liability ($1M/$2M minimum) and Professional Liability / Errors & Omissions ($1M minimum for Architects/Engineers) naming Developer as Additional Insured.
3. IN-PLATFORM ACCOUNTABILITY: All plan-check corrections, RFIs, milestone deliverables, and invoices must be submitted through DealCycle with full audit timestamps.
4. PAYMENT GATE: No invoice will be approved for lender draw disbursement without verified milestone completion and executed Conditional/Unconditional Lien Waivers.`,
  },
  {
    id: 'formal-10day-notice-to-cure',
    category: 'LEGAL_AGREEMENT',
    name: 'Formal 10-Day Notice to Cure / Schedule Default',
    role: 'Developer / PM',
    desc: 'Enforceable written notice putting a non-performing architect, civil engineer, or subcontractor on a documented 10-day cure clock before termination & file handover.',
    filename: 'DealCycle_Formal_10Day_Notice_to_Cure.txt',
    content: `FORMAL 10-DAY NOTICE TO CURE SCHEDULE DEFAULT & DEMAND FOR DELIVERABLES

NOTICE IS HEREBY GIVEN that the undersigned Partner is in material schedule default on the referenced Development Project due to missed deliverables and/or overdue municipal permit resubmittals.

1. REQUIRED CURE ACTION (10 CALENDAR DAYS): Within ten (10) calendar days of receipt of this Notice, Partner must deliver: (a) complete, code-compliant stamped responses to all open municipal plan-check / SOW items, and (b) a written recovery schedule signed by Partner's Principal-in-Charge.
2. PRESERVATION OF WORK PRODUCT: Partner shall immediately upload all current native CAD/Revit/Civil working files and calculations to the DealCycle Project Vault.
3. REMEDIES UPON FAILURE TO CURE: Failure to cure within ten (10) calendar days will result in immediate termination for cause, suspension of pending invoice disbursements, transfer of the scope to a replacement consultant, and reservation of all Developer rights to recover carrying-cost delay damages.`,
  },
  {
    id: 'subcontractor-msa',
    category: 'LEGAL_AGREEMENT',
    name: 'Master Subcontractor Services Agreement (MSA)',
    role: 'GC & Subcontractors',
    desc: 'Standard Master Agreement for plumbing, electrical, framing, concrete, and trade partners covering schedule compliance, safety, lien waivers, and retainage.',
    filename: 'DealCycle_Master_Subcontractor_Agreement.txt',
    content: `MASTER SUBCONTRACTOR SERVICES AGREEMENT (MSA)

1. SCOPE & SCHEDULE: Subcontractor shall furnish all labor, materials, tools, and supervision required to execute each issued Work Order in strict adherence to the Master Construction Schedule. Time is of the essence.
2. SAFETY & COMPLIANCE: Subcontractor shall comply with all OSHA regulations, municipal building codes, and HUD Section 3 / Prevailing Wage reporting requirements where applicable.
3. PROGRESS BILLING & RETAINAGE: Pay applications must be submitted via DealCycle with AIA G702/G703 SOV breakdown, 10% retainage, and executed Conditional Lien Waivers.
4. DEFAULT & SUPPLEMENTATION: If Subcontractor fails to staff the project adequately or cure defective work within 72 hours of written notice, GC/Developer may supplement labor and deduct actual costs from the subcontract balance.`,
  },
];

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

const ESIGN_PRESETS: Record<string, string> = {
  'Mutual NDA & Non-Circumvention': LEGAL_ONBOARDING_TEMPLATES[0].content,
  'Architect / Civil MOU & SLA': LEGAL_ONBOARDING_TEMPLATES[1].content,
  'Partner Onboarding Compliance Packet': LEGAL_ONBOARDING_TEMPLATES[2].content,
  'Formal 10-Day Notice to Cure': LEGAL_ONBOARDING_TEMPLATES[3].content,
  'Master Subcontractor MSA': LEGAL_ONBOARDING_TEMPLATES[4].content,
  'Conditional Lien Waiver':
    'Upon receipt by the undersigned of a check or wire in the approved draw amount, and when properly endorsed and paid by the bank upon which it is drawn, this document becomes effective to release any mechanic\'s lien, stop payment notice, or bond right the undersigned has on the referenced real estate development project through the current draw period.',
  'Unconditional Lien Waiver':
    'The undersigned claimant has been paid and has received progress payment in full for all labor, services, equipment, or materials furnished to the referenced project through the prior draw period and hereby unconditionally waives and releases any mechanic\'s lien, stop notice, or bond right for that period.',
  'AIA Draw Certification':
    'The undersigned certifies that to the best of their knowledge, information, and belief, the Work covered by this Application for Payment has been completed in accordance with the Contract Documents, that all amounts have been paid for Work for which previous Certificates for Payment were issued, and that current payment shown is now due.',
  'Subcontractor SOW Agreement':
    'The Subcontractor agrees to furnish all labor, materials, supervision, insurance certificates, and permits necessary to complete the defined Scope of Work in strict compliance with project schedules, safety standards, and municipal building codes.',
};

function buildPartnerSignUrl(envelopeId: string) {
  const origin = typeof window !== 'undefined' ? window.location.origin : 'https://dealcycle.co';
  return `${origin}/?sign=${encodeURIComponent(envelopeId)}`;
}

function buildPartnerMailto(sig: any) {
  const link = buildPartnerSignUrl(sig.id);
  const subject = encodeURIComponent(`[Action Required] Please Review & E-Sign: ${sig.document_title}`);
  const body = encodeURIComponent(
    `Hi ${sig.signer_name || 'Partner'},\n\nPlease review and electronically sign "${sig.document_title}" (${sig.document_type}) directly inside DealCycle using this secure link:\n\n${link}\n\nNo account or printing/re-uploading is required — once signed, both parties receive the cryptographically sealed SHA-256 PDF certificate.\n\nThank you,\nDealCycle Project Team`
  );
  return `mailto:${encodeURIComponent(sig.signer_email || '')}?subject=${subject}&body=${body}`;
}

function downloadCsv(filename: string, content: string) {
  const blob = new Blob([content], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function openPrintableCertificate(sig: any, projectName: string) {
  const win = window.open('', '_blank', 'width=840,height=920');
  if (!win) return;
  const sigVisual =
    sig.signature_mode === 'DRAWN' && String(sig.signature_data || '').startsWith('data:image/')
      ? `<img src="${sig.signature_data}" alt="Drawn signature" style="max-height:72px;border-bottom:1px solid #0f172a;padding-bottom:6px;" />`
      : `<div style="font-family:Georgia,serif;font-style:italic;font-size:28px;color:#0f172a;border-bottom:1px solid #0f172a;display:inline-block;padding:4px 16px;">${sig.signature_data || sig.signer_name}</div>`;

  win.document.write(`<!doctype html><html><head><title>DealCycle Executed Certificate - ${sig.document_title}</title>
  <style>body{font-family:system-ui,sans-serif;color:#0f172a;padding:36px;max-width:760px;margin:auto;line-height:1.55;}
  .badge{display:inline-block;background:#dcfce7;color:#166534;border:1px solid #86efac;padding:3px 10px;border-radius:6px;font-size:11px;font-weight:700;letter-spacing:0.06em;text-transform:uppercase;}
  .box{background:#f8fafc;border:1px solid #cbd5e1;border-radius:10px;padding:18px;margin:18px 0;}
  .mono{font-family:monospace;font-size:11px;word-break:break-all;color:#334155;}
  </style></head><body>
  <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:2px solid #0f172a;padding-bottom:14px;">
    <div><div style="font-weight:800;font-size:18px;">DealCycle (dealcycle.co)</div><div style="font-size:12px;color:#475569;">Native Cryptographic E-Signature Certificate</div></div>
    <span class="badge">Executed &amp; Sealed</span>
  </div>
  <h2 style="margin-top:22px;margin-bottom:4px;">${sig.document_title}</h2>
  <div style="font-size:13px;color:#475569;">Type: <strong>${sig.document_type}</strong> · Project: <strong>${projectName || 'Portfolio Workspace'}</strong></div>
  <div class="box"><div style="font-size:11px;text-transform:uppercase;color:#64748b;font-weight:700;margin-bottom:6px;">Executed Document Text</div><div style="white-space:pre-wrap;font-size:13px;">${sig.document_body}</div></div>
  <div class="box">
    <div style="font-size:11px;text-transform:uppercase;color:#64748b;font-weight:700;margin-bottom:10px;">Electronic Signature</div>
    ${sigVisual}
    <div style="margin-top:14px;font-size:12px;">
      <div><strong>Signer:</strong> ${sig.signer_name} (${sig.signer_role}) — ${sig.signer_email}</div>
      <div><strong>Signed At (UTC):</strong> ${sig.signed_at}</div>
      <div><strong>Recorded IP:</strong> ${sig.signer_ip || 'Recorded'}</div>
      <div><strong>Envelope ID:</strong> <span class="mono">${sig.id}</span></div>
      <div><strong>SHA-256 Seal:</strong> <span class="mono">${sig.document_hash}</span></div>
    </div>
  </div>
  <p style="font-size:11px;color:#64748b;">This electronic signature was executed under the U.S. ESIGN Act and UETA inside DealCycle and cryptographically sealed with SHA-256.</p>
  <script>window.print();</script></body></html>`);
  win.document.close();
}

export const AutomationsTemplatesPage: React.FC<Props> = ({ onStatus, onError }) => {
  const [subTab, setSubTab] = useState<'automations' | 'invoices' | 'esign' | 'templates'>('automations');
  const [templates, setTemplates] = useState<any[]>([]);
  const [webhookLogs, setWebhookLogs] = useState<any[]>([]);
  const [roleFilter, setRoleFilter] = useState<string>('ALL');
  const [webhookInput, setWebhookInput] = useState<string>('');
  const [testingWebhook, setTestingWebhook] = useState(false);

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

  // Native E-Signatures
  const [signatures, setSignatures] = useState<any[]>([]);
  const [showNewSig, setShowNewSig] = useState(false);
  const [sigTitle, setSigTitle] = useState('');
  const [sigType, setSigType] = useState('Conditional Lien Waiver');
  const [sigBody, setSigBody] = useState(ESIGN_PRESETS['Conditional Lien Waiver']);
  const [sigSignerName, setSigSignerName] = useState('');
  const [sigSignerEmail, setSigSignerEmail] = useState('');
  const [sigSignerRole, setSigSignerRole] = useState('Subcontractor');

  // Active Signing Modal
  const [signingDoc, setSigningDoc] = useState<any | null>(null);
  const [sigMode, setSigMode] = useState<'TYPED' | 'DRAWN'>('TYPED');
  const [typedSignature, setTypedSignature] = useState('');
  const [hasDrawn, setHasDrawn] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef(false);

  // Custom Organization Templates + Send-to-Partner E-Sign Modal
  const [customTemplates, setCustomTemplates] = useState<any[]>([]);
  const [showUploadTpl, setShowUploadTpl] = useState(false);
  const [newTplName, setNewTplName] = useState('');
  const [newTplRole, setNewTplRole] = useState('All Partners');
  const [newTplCategory, setNewTplCategory] = useState<'LEGAL_AGREEMENT' | 'SPREADSHEET'>('LEGAL_AGREEMENT');
  const [newTplDesc, setNewTplDesc] = useState('');
  const [newTplContent, setNewTplContent] = useState('');
  const [newTplFilename, setNewTplFilename] = useState('');

  const [sendTemplateModal, setSendTemplateModal] = useState<{
    name: string;
    role: string;
    content: string;
  } | null>(null);
  const [partnerName, setPartnerName] = useState('');
  const [partnerEmail, setPartnerEmail] = useState('');
  const [partnerRole, setPartnerRole] = useState('Architect / Engineer');
  const [sendBody, setSendBody] = useState('');
  const [sentEnvelope, setSentEnvelope] = useState<any | null>(null);
  const [sendingEnvelope, setSendingEnvelope] = useState(false);

  const loadAll = async (pid?: string) => {
    try {
      const [tplRes, pList, logRes, customTplRes] = await Promise.all([
        devosApi.listAutomationTemplates().catch(() => ({ templates: [] })),
        devosApi.listProjects().catch(() => []),
        devosApi.listWebhookLogs().catch(() => ({ logs: [] })),
        devosApi.listCustomTemplates().catch(() => ({ templates: [] })),
      ]);
      const tpls = tplRes?.templates || [];
      setTemplates(tpls);
      setWebhookLogs(logRes?.logs || []);
      setCustomTemplates(customTplRes?.templates || []);
      const n8n = tpls.find((t: any) => t.key === 'n8n_webhook_bridge');
      if (n8n?.webhookUrl && !webhookInput) setWebhookInput(n8n.webhookUrl);

      const pArr = Array.isArray(pList) ? pList : [];
      setProjects(pArr);
      const activeId = pid || selectedProjectId || pArr[0]?.id || '';
      setSelectedProjectId(activeId);

      const [invRes, sigRes] = await Promise.all([
        devosApi.listInvoices(activeId || undefined).catch(() => ({ invoices: [] })),
        devosApi.listSignatures(activeId || undefined).catch(() => ({ signatures: [] })),
      ]);
      setInvoices(invRes?.invoices || []);
      setSignatures(sigRes?.signatures || []);
    } catch (err: any) {
      onError(err.message || 'Failed to load automations, invoices & e-signatures');
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  useEffect(() => {
    if (selectedProjectId) {
      devosApi.listInvoices(selectedProjectId).then((r) => setInvoices(r?.invoices || [])).catch(() => {});
      devosApi.listSignatures(selectedProjectId).then((r) => setSignatures(r?.signatures || [])).catch(() => {});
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

  const handleTestWebhook = async () => {
    if (!webhookInput.trim()) {
      onError('Enter a webhook URL first (e.g., n8n, Make, Zapier, or webhook.site test URL).');
      return;
    }
    setTestingWebhook(true);
    onError('');
    try {
      const res = await devosApi.testAutomationWebhook(webhookInput.trim());
      await loadAll(selectedProjectId);
      if (res?.log?.success) {
        onStatus(`Live webhook test SUCCEEDED (HTTP ${res.log.http_status}). Logged in PostgreSQL.`);
      } else {
        onError(`Webhook test reached endpoint but returned: ${res?.log?.response_excerpt || 'Error'}`);
      }
    } catch (err: any) {
      onError(err.message || 'Webhook test failed');
    } finally {
      setTestingWebhook(false);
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
      onStatus('Vendor invoice submitted to deal circulation (duplicate check passed + webhooks dispatched).');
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

  const handleCreateSignature = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sigTitle.trim() || !sigBody.trim() || !sigSignerName.trim() || !sigSignerEmail.trim()) return;
    onError('');
    try {
      await devosApi.createSignatureEnvelope({
        projectId: selectedProjectId || undefined,
        documentTitle: sigTitle.trim(),
        documentType: sigType,
        documentBody: sigBody.trim(),
        signerName: sigSignerName.trim(),
        signerEmail: sigSignerEmail.trim(),
        signerRole: sigSignerRole,
      });
      setSigTitle('');
      setSigSignerName('');
      setSigSignerEmail('');
      setShowNewSig(false);
      await loadAll(selectedProjectId);
      onStatus('Native e-signature envelope created in PostgreSQL. Ready for signing.');
    } catch (err: any) {
      onError(err.message || 'Failed to create signature envelope');
    }
  };

  // HTML5 Canvas drawing handlers
  const getCanvasPoint = (e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    const clientX = 'touches' in e ? e.touches[0].clientX : e.clientX;
    const clientY = 'touches' in e ? e.touches[0].clientY : e.clientY;
    return {
      x: ((clientX - rect.left) / rect.width) * canvas.width,
      y: ((clientY - rect.top) / rect.height) * canvas.height,
    };
  };

  const startDraw = (e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>) => {
    const ctx = canvasRef.current?.getContext('2d');
    if (!ctx) return;
    drawingRef.current = true;
    const { x, y } = getCanvasPoint(e);
    ctx.beginPath();
    ctx.moveTo(x, y);
  };

  const moveDraw = (e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current) return;
    const ctx = canvasRef.current?.getContext('2d');
    if (!ctx) return;
    const { x, y } = getCanvasPoint(e);
    ctx.strokeStyle = '#34d399';
    ctx.lineWidth = 2.5;
    ctx.lineCap = 'round';
    ctx.lineTo(x, y);
    ctx.stroke();
    setHasDrawn(true);
  };

  const endDraw = () => {
    drawingRef.current = false;
  };

  const clearCanvas = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.getContext('2d')?.clearRect(0, 0, canvas.width, canvas.height);
    setHasDrawn(false);
  };

  const handleExecuteSignature = async () => {
    if (!signingDoc) return;
    const data =
      sigMode === 'DRAWN'
        ? hasDrawn && canvasRef.current
          ? canvasRef.current.toDataURL('image/png')
          : ''
        : typedSignature.trim();
    if (!data) {
      onError(sigMode === 'DRAWN' ? 'Please draw your signature on the pad first.' : 'Please type your legal name to sign.');
      return;
    }
    onError('');
    try {
      const res = await devosApi.signDocumentEnvelope(signingDoc.id, sigMode, data);
      setSigningDoc(null);
      setTypedSignature('');
      setHasDrawn(false);
      await loadAll(selectedProjectId);
      onStatus(`Document sealed with SHA-256 (${String(res.signature?.document_hash || '').slice(0, 12)}…) in PostgreSQL.`);
    } catch (err: any) {
      onError(err.message || 'Failed to execute signature');
    }
  };

  const handleExportQboCsv = () => {
    const activeProj = projects.find((p) => p.id === selectedProjectId);
    const loc = activeProj?.name || 'Active Project';
    const header = 'BillNo,Supplier,BillDate,DueDate,Terms,Memo,Account,LineDescription,LineAmount,Location';
    const lines = invoices.map((i) => {
      const billDate = String(i.submitted_at || new Date().toISOString()).slice(0, 10);
      const due = new Date(new Date(billDate).getTime() + 30 * 86400000).toISOString().slice(0, 10);
      return [
        i.invoice_number,
        i.vendor_name,
        billDate,
        due,
        'Net 30',
        `Cost Code ${i.cost_code} | Waiver: ${i.waiver_attached ? 'Attached' : 'Missing'} | Status: ${i.status}`,
        `Construction WIP:${i.cost_code}`,
        `${i.vendor_role || 'Vendor'} — ${i.notes || i.invoice_number}`,
        Number(i.amount).toFixed(2),
        loc,
      ]
        .map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`)
        .join(',');
    });
    downloadCsv(`DealCycle_QuickBooks_Online_Bills_${new Date().toISOString().slice(0, 10)}.csv`, [header, ...lines].join('\n'));
    onStatus(`Exported ${invoices.length} invoice(s) in QuickBooks Online Bills CSV format.`);
  };

  const handleExportYardiCsv = () => {
    const activeProj = projects.find((p) => p.id === selectedProjectId);
    const propCode = (activeProj?.id || 'PROP01').slice(0, 12).toUpperCase();
    const header = 'PropertyCode,VendorName,VendorRole,InvoiceNumber,InvoiceDate,PostMonth,GLAccount,CostCode,Amount,LienWaiverStatus,ApprovalStatus,Notes';
    const lines = invoices.map((i) => {
      const invDate = String(i.submitted_at || new Date().toISOString()).slice(0, 10);
      const postMonth = invDate.slice(0, 7);
      return [
        propCode,
        i.vendor_name,
        i.vendor_role,
        i.invoice_number,
        invDate,
        postMonth,
        `1500-${String(i.cost_code || '00-000').replace(/[^0-9]/g, '').slice(0, 5)}`,
        i.cost_code,
        Number(i.amount).toFixed(2),
        i.waiver_attached ? 'CONDITIONAL_ATTACHED' : 'MISSING',
        i.status,
        i.notes || '',
      ]
        .map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`)
        .join(',');
    });
    downloadCsv(`DealCycle_Yardi_Voyager_AP_${new Date().toISOString().slice(0, 10)}.csv`, [header, ...lines].join('\n'));
    onStatus(`Exported ${invoices.length} invoice(s) in Yardi Voyager AP Import CSV format.`);
  };

  const handleUploadTemplateFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setNewTplFilename(file.name);
    if (!newTplName) setNewTplName(file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' '));
    try {
      const text = await file.text();
      setNewTplContent(text.slice(0, 40000));
      onStatus(`Loaded "${file.name}" — review and click Save Template to add to your team library.`);
    } catch {
      onError('Could not read file text. Paste the agreement text directly below.');
    }
  };

  const handleSaveCustomTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTplName.trim() || !newTplContent.trim()) return;
    onError('');
    try {
      await devosApi.createCustomTemplate({
        name: newTplName.trim(),
        role: newTplRole,
        category: newTplCategory,
        description: newTplDesc.trim() || 'Custom organization template saved in PostgreSQL.',
        filename: newTplFilename || undefined,
        content: newTplContent.trim(),
      });
      setNewTplName('');
      setNewTplDesc('');
      setNewTplContent('');
      setNewTplFilename('');
      setShowUploadTpl(false);
      await loadAll(selectedProjectId);
      onStatus('Custom template saved to PostgreSQL — ready to send to partners for in-platform E-Sign.');
    } catch (err: any) {
      onError(err?.message || 'Failed to save custom template');
    }
  };

  const handleDeleteCustomTemplate = async (id: string, name: string) => {
    try {
      await devosApi.deleteCustomTemplate(id);
      await loadAll(selectedProjectId);
      onStatus(`Removed custom template "${name}".`);
    } catch (err: any) {
      onError(err?.message || 'Failed to delete template');
    }
  };

  const handleOpenSendTemplate = (tpl: { name: string; role: string; content: string }) => {
    setSendTemplateModal(tpl);
    setSendBody(tpl.content);
    setPartnerRole(tpl.role || 'Architect / Engineer');
    setPartnerName('');
    setPartnerEmail('');
    setSentEnvelope(null);
  };

  const handleCreatePartnerEnvelope = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sendTemplateModal || !partnerName.trim() || !partnerEmail.trim()) return;
    setSendingEnvelope(true);
    onError('');
    try {
      const res = await devosApi.createSignatureEnvelope({
        projectId: selectedProjectId || undefined,
        documentTitle: `${sendTemplateModal.name} — ${activeProjectName}`,
        documentType: sendTemplateModal.name,
        documentBody: sendBody.trim(),
        signerName: partnerName.trim(),
        signerEmail: partnerEmail.trim(),
        signerRole: partnerRole,
      });
      const env = res?.signature;
      setSentEnvelope(env);
      await loadAll(selectedProjectId);
      const link = buildPartnerSignUrl(env.id);
      try {
        await navigator.clipboard.writeText(link);
      } catch {
        // ignore clipboard denial
      }
      onStatus(`E-Sign envelope created for ${partnerName.trim()} — direct partner signing link copied!`);
    } catch (err: any) {
      onError(err?.message || 'Failed to create partner e-sign envelope');
    } finally {
      setSendingEnvelope(false);
    }
  };

  const roles = ['ALL', ...Array.from(new Set(templates.map((t) => t.role)))];
  const filteredTemplates = roleFilter === 'ALL' ? templates : templates.filter((t) => t.role === roleFilter);
  const activeProjectName = projects.find((p) => p.id === selectedProjectId)?.name || 'Portfolio Workspace';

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
              title="Automations, Invoices & Native E-Signatures"
              content="Keeps role-based automations, live outbound webhooks (n8n/Make/Zapier), vendor invoice circulation, native SHA-256 e-signatures, and 1-click starter templates in one dedicated hub."
              badge="100% Built-In · $0/mo"
              position="bottom-right"
            />
          </div>
          <h2 className="text-2xl font-bold text-white tracking-tight">
            Automations, Invoices &amp; E-Signatures
          </h2>
          <p className="text-slate-400">
            1-click role automations with live outbound webhooks, vendor invoice circulation with duplicate-bill protection, native SHA-256 e-signatures, and downloadable starter templates.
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

      {/* Clean 4-Tab Switcher */}
      <div className="flex flex-wrap gap-2 border-b border-slate-800 pb-3">
        {[
          { id: 'automations', label: `1. Role Automations (${templates.filter((t) => t.enabled).length} Active)`, icon: Zap },
          { id: 'invoices', label: `2. Vendor Invoices (${invoices.length})`, icon: Receipt },
          { id: 'esign', label: `3. Native E-Signatures (${signatures.length})`, icon: PenTool },
          { id: 'templates', label: `4. Legal & Starter Templates (${LEGAL_ONBOARDING_TEMPLATES.length + STARTER_TEMPLATES.length + customTemplates.length})`, icon: FileSpreadsheet },
        ].map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            onClick={() => {
              setSubTab(id as any);
              announceTabGuide(`automations:${id}`);
            }}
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

      {/* TAB 1: ROLE-BASED 1-CLICK AUTOMATIONS + LIVE WEBHOOK DISPATCHER */}
      {subTab === 'automations' && (
        <div className="space-y-5">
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
                  <div className="pt-2 border-t border-slate-800 space-y-2">
                    <div className="flex flex-wrap gap-2">
                      <input
                        value={webhookInput}
                        onChange={(e) => setWebhookInput(e.target.value)}
                        placeholder="https://your-n8n-or-make-url/webhook/dealcycle"
                        className="flex-1 min-w-[200px] bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1.5 text-slate-200 font-mono text-[11px]"
                      />
                      <button
                        onClick={() =>
                          devosApi.toggleAutomationTemplate(tpl.key, true, webhookInput).then(() => {
                            loadAll(selectedProjectId);
                            onStatus('Live webhook endpoint saved & enabled.');
                          })
                        }
                        className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-emerald-300 font-semibold flex items-center gap-1 cursor-pointer"
                      >
                        <Webhook className="w-3.5 h-3.5" /> Save
                      </button>
                      <button
                        disabled={testingWebhook}
                        onClick={handleTestWebhook}
                        className="px-3 py-1.5 rounded-lg bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-bold flex items-center gap-1 cursor-pointer disabled:opacity-50"
                      >
                        <Send className="w-3.5 h-3.5" /> {testingWebhook ? 'Sending…' : 'Send Test Event'}
                      </button>
                    </div>
                    <div className="text-[10px] text-slate-500">
                      Fires HMAC-SHA256 signed JSON POST payloads on <span className="font-mono text-slate-400">invoice.submitted</span>, <span className="font-mono text-slate-400">invoice.status_changed</span>, <span className="font-mono text-slate-400">document.signature_requested</span>, and <span className="font-mono text-slate-400">document.signed</span>.
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>

          {/* Outbound Webhook Delivery Log */}
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-3">
            <div className="flex items-center justify-between">
              <div className="font-bold text-white flex items-center gap-2">
                <Webhook className="w-4 h-4 text-emerald-400" />
                Live Outbound Webhook Delivery Log ({webhookLogs.length})
              </div>
              <span className="text-[10px] font-mono text-slate-500">HMAC-SHA256 Signed · 6s Timeout</span>
            </div>
            {webhookLogs.length === 0 ? (
              <div className="text-slate-500 py-3">
                No outbound webhook events dispatched yet. Save any n8n / Make / Zapier / custom URL above and click <span className="text-emerald-300 font-semibold">Send Test Event</span>.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left">
                  <thead>
                    <tr className="border-b border-slate-800 text-[10px] uppercase text-slate-400">
                      <th className="py-2 pr-3">Event</th>
                      <th className="py-2 pr-3">Target URL</th>
                      <th className="py-2 pr-3">Result</th>
                      <th className="py-2 pr-3">Response</th>
                      <th className="py-2 text-right">Time</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/60">
                    {webhookLogs.map((l) => (
                      <tr key={l.id}>
                        <td className="py-2 pr-3 font-mono text-emerald-300">{l.event_type}</td>
                        <td className="py-2 pr-3 font-mono text-slate-400 max-w-[240px] truncate">{l.target_url}</td>
                        <td className="py-2 pr-3">
                          <span className={`px-2 py-0.5 rounded font-mono text-[10px] ${l.success ? 'bg-emerald-500/15 text-emerald-300' : 'bg-rose-500/15 text-rose-300'}`}>
                            {l.success ? `OK ${l.http_status}` : `FAIL ${l.http_status || 'NET'}`}
                          </span>
                        </td>
                        <td className="py-2 pr-3 text-slate-400 max-w-[220px] truncate">{l.response_excerpt}</td>
                        <td className="py-2 text-right font-mono text-slate-500">{String(l.dispatched_at || '').slice(0, 19).replace('T', ' ')}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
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
            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={handleExportQboCsv}
                className="px-3 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 text-emerald-400" /> QuickBooks Online CSV
              </button>
              <button
                onClick={handleExportYardiCsv}
                className="px-3 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 text-sky-400" /> Yardi Voyager AP CSV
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

      {/* TAB 3: NATIVE IN-PLATFORM E-SIGNATURES (SHA-256 SEALED) */}
      {subTab === 'esign' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-slate-400">
              Native ESIGN/UETA e-signatures built directly into DealCycle ($0/mo) — typed or drawn signature, IP + UTC timestamp, cryptographic SHA-256 seal, and printable certificate.
            </div>
            <button
              onClick={() => setShowNewSig(!showNewSig)}
              className="px-3.5 py-2 rounded-lg bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> New E-Signature Envelope
            </button>
          </div>

          {showNewSig && (
            <form onSubmit={handleCreateSignature} className="bg-slate-900 border border-emerald-500/40 rounded-xl p-4 space-y-3">
              <div className="grid sm:grid-cols-2 gap-3">
                <input
                  required
                  value={sigTitle}
                  onChange={(e) => setSigTitle(e.target.value)}
                  placeholder="Document Title (e.g., Draw #1 Conditional Lien Waiver - Plumbing)"
                  className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-200"
                />
                <select
                  value={sigType}
                  onChange={(e) => {
                    setSigType(e.target.value);
                    if (ESIGN_PRESETS[e.target.value]) setSigBody(ESIGN_PRESETS[e.target.value]);
                  }}
                  className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-200"
                >
                  {Object.keys(ESIGN_PRESETS).map((k) => (
                    <option key={k}>{k}</option>
                  ))}
                </select>
                <input
                  required
                  value={sigSignerName}
                  onChange={(e) => setSigSignerName(e.target.value)}
                  placeholder="Signer Full Legal Name"
                  className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-200"
                />
                <input
                  required
                  type="email"
                  value={sigSignerEmail}
                  onChange={(e) => setSigSignerEmail(e.target.value)}
                  placeholder="Signer Email"
                  className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-200"
                />
                <select
                  value={sigSignerRole}
                  onChange={(e) => setSigSignerRole(e.target.value)}
                  className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-200"
                >
                  <option>Subcontractor</option>
                  <option>General Contractor</option>
                  <option>Architect / Engineer</option>
                  <option>Developer / Managing Member</option>
                  <option>Lender / CPA</option>
                </select>
              </div>
              <textarea
                required
                rows={4}
                value={sigBody}
                onChange={(e) => setSigBody(e.target.value)}
                placeholder="Document legal text to be sealed with SHA-256 upon execution..."
                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-200"
              />
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setShowNewSig(false)} className="px-3 py-1.5 text-slate-400 cursor-pointer">Cancel</button>
                <button type="submit" className="px-4 py-1.5 rounded-lg bg-emerald-400 text-slate-950 font-bold cursor-pointer">
                  Create Envelope
                </button>
              </div>
            </form>
          )}

          {signatures.length === 0 ? (
            <div className="bg-slate-900 border border-slate-800 rounded-xl p-8 text-center text-slate-400">
              No signature envelopes on this project yet. Click <span className="text-emerald-300 font-semibold">+ New E-Signature Envelope</span> to create and sign a Lien Waiver, SOW, or Draw Certification with a cryptographic SHA-256 audit seal.
            </div>
          ) : (
            <div className="grid md:grid-cols-2 gap-4">
              {signatures.map((s) => (
                <div
                  key={s.id}
                  className={`bg-slate-900 border rounded-xl p-4 space-y-3 ${
                    s.status === 'SIGNED' ? 'border-emerald-500/40' : 'border-slate-800'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="px-2 py-0.5 rounded bg-slate-800 text-emerald-300 font-mono text-[10px]">
                        {s.document_type}
                      </span>
                      <div className="font-bold text-white text-sm mt-1">{s.document_title}</div>
                      <div className="text-slate-400 text-[11px]">
                        Signer: <span className="text-slate-200 font-medium">{s.signer_name}</span> ({s.signer_role}) · {s.signer_email}
                      </div>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded font-mono text-[10px] uppercase font-bold ${
                        s.status === 'SIGNED'
                          ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                          : 'bg-amber-500/15 text-amber-300 border border-amber-500/30'
                      }`}
                    >
                      {s.status}
                    </span>
                  </div>

                  <p className="text-slate-400 bg-slate-950/70 border border-slate-800/80 rounded-lg p-2.5 line-clamp-3">
                    {s.document_body}
                  </p>

                  {s.status === 'SIGNED' ? (
                    <div className="bg-emerald-500/5 border border-emerald-500/20 rounded-lg p-3 space-y-1.5">
                      <div className="flex items-center justify-between">
                        <span className="text-emerald-300 font-semibold flex items-center gap-1">
                          <ShieldCheck className="w-3.5 h-3.5" /> Cryptographically Sealed (SHA-256)
                        </span>
                        <button
                          onClick={() => openPrintableCertificate(s, activeProjectName)}
                          className="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Printer className="w-3 h-3 text-emerald-400" /> Print / Save PDF
                        </button>
                      </div>
                      <div className="font-mono text-[10px] text-slate-400 truncate">Hash: {s.document_hash}</div>
                      <div className="font-mono text-[10px] text-slate-500">
                        Signed: {String(s.signed_at || '').slice(0, 19).replace('T', ' ')} UTC · IP: {s.signer_ip}
                      </div>
                    </div>
                  ) : (
                    <div className="flex flex-wrap items-center justify-end gap-2">
                      <button
                        onClick={() => {
                          const link = buildPartnerSignUrl(s.id);
                          navigator.clipboard?.writeText(link).catch(() => {});
                          onStatus(`Partner signing link copied for ${s.signer_name} (${link})`);
                        }}
                        className="px-2.5 py-1.5 rounded-lg bg-slate-950 hover:bg-slate-800 border border-slate-700 text-slate-200 font-semibold flex items-center gap-1 cursor-pointer"
                      >
                        <Copy className="w-3 h-3 text-emerald-400" /> Copy Partner Link
                      </button>
                      <a
                        href={buildPartnerMailto(s)}
                        className="px-2.5 py-1.5 rounded-lg bg-slate-950 hover:bg-slate-800 border border-slate-700 text-slate-200 font-semibold flex items-center gap-1"
                      >
                        <Mail className="w-3 h-3 text-sky-400" /> Email Partner
                      </a>
                      <button
                        onClick={() => {
                          setSigningDoc(s);
                          setTypedSignature(s.signer_name || '');
                          setSigMode('TYPED');
                          setHasDrawn(false);
                        }}
                        className="px-3.5 py-1.5 rounded-lg bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-bold flex items-center gap-1.5 cursor-pointer"
                      >
                        <PenTool className="w-3.5 h-3.5" /> Sign Now
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 4: PARTNER ONBOARDING AGREEMENTS, CUSTOM UPLOADS & STARTER TEMPLATES */}
      {subTab === 'templates' && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="text-slate-400 max-w-2xl">
              Send NDAs, Architect/Engineer Performance SLAs, Onboarding Packets, and 10-Day Cure Notices directly to partners for <span className="text-emerald-300 font-semibold">in-platform SHA-256 E-Sign</span> (no download-sign-reupload loop), or upload your own firm templates.
            </div>
            <button
              onClick={() => setShowUploadTpl(!showUploadTpl)}
              className="px-3.5 py-2 rounded-lg bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" /> Upload / Add Custom Template
            </button>
          </div>

          {showUploadTpl && (
            <form onSubmit={handleSaveCustomTemplate} className="bg-slate-900 border border-emerald-500/40 rounded-xl p-4 space-y-3">
              <div className="font-bold text-white text-sm">Add Custom Organization Template (Saved in PostgreSQL)</div>
              <div className="grid sm:grid-cols-3 gap-3">
                <input
                  required
                  value={newTplName}
                  onChange={(e) => setNewTplName(e.target.value)}
                  placeholder="Template Name (e.g., Civil Engineer Milestone SLA)"
                  className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-200"
                />
                <select
                  value={newTplRole}
                  onChange={(e) => setNewTplRole(e.target.value)}
                  className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-200"
                >
                  <option>All Partners</option>
                  <option>Architect &amp; Civil</option>
                  <option>GC &amp; Subcontractors</option>
                  <option>Developer / PM</option>
                  <option>Lender &amp; Syndicator</option>
                </select>
                <select
                  value={newTplCategory}
                  onChange={(e) => setNewTplCategory(e.target.value as any)}
                  className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-200"
                >
                  <option value="LEGAL_AGREEMENT">Legal Agreement (E-Sign Ready)</option>
                  <option value="SPREADSHEET">Operational Spreadsheet / Checklist</option>
                </select>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <input
                  value={newTplDesc}
                  onChange={(e) => setNewTplDesc(e.target.value)}
                  placeholder="Short description of when the team should use this template..."
                  className="flex-1 min-w-[220px] bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-200"
                />
                <label className="px-3 py-2 rounded-lg bg-slate-950 hover:bg-slate-800 border border-slate-700 text-emerald-300 font-semibold cursor-pointer inline-flex items-center gap-1.5">
                  <Upload className="w-3.5 h-3.5" /> Load .txt / .md / .csv File
                  <input type="file" accept=".txt,.md,.csv" onChange={handleUploadTemplateFile} className="hidden" />
                </label>
              </div>
              <textarea
                required
                rows={5}
                value={newTplContent}
                onChange={(e) => setNewTplContent(e.target.value)}
                placeholder="Paste agreement clauses or upload a file above..."
                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-200 font-mono text-[11px]"
              />
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setShowUploadTpl(false)} className="px-3 py-1.5 text-slate-400 cursor-pointer">Cancel</button>
                <button type="submit" className="px-4 py-1.5 rounded-lg bg-emerald-400 text-slate-950 font-bold cursor-pointer">Save to Template Library</button>
              </div>
            </form>
          )}

          {/* Custom Organization Templates */}
          {customTemplates.length > 0 && (
            <div className="space-y-3">
              <div className="text-[11px] font-mono uppercase tracking-wider text-emerald-400 font-bold">
                Your Organization Templates ({customTemplates.length})
              </div>
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {customTemplates.map((ct) => (
                  <div key={ct.id} className="bg-slate-900 border border-emerald-500/30 rounded-xl p-5 flex flex-col justify-between space-y-4">
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 font-mono text-[10px]">
                          {ct.role} · Custom
                        </span>
                        <button
                          onClick={() => handleDeleteCustomTemplate(ct.id, ct.name)}
                          className="text-slate-500 hover:text-rose-400 cursor-pointer"
                          title="Delete custom template"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <div className="font-bold text-white text-sm">{ct.name}</div>
                      <p className="text-slate-400 leading-relaxed">{ct.description || 'Custom firm template.'}</p>
                    </div>
                    <div className="flex gap-2">
                      <button
                        onClick={() => handleOpenSendTemplate({ name: ct.name, role: ct.role, content: ct.content })}
                        className="flex-1 py-2 px-3 rounded-lg bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <Send className="w-3.5 h-3.5" /> Send for E-Sign
                      </button>
                      <button
                        onClick={() => {
                          downloadCsv(ct.filename || `${ct.name}.txt`, ct.content);
                          onStatus(`Downloaded "${ct.name}".`);
                        }}
                        className="px-3 py-2 rounded-lg bg-slate-950 hover:bg-slate-800 border border-slate-700 text-slate-300 cursor-pointer"
                        title="Download copy"
                      >
                        <Download className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Partner Onboarding & Accountability Legal Agreements */}
          <div className="space-y-3">
            <div className="flex items-center gap-2 text-[11px] font-mono uppercase tracking-wider text-emerald-400 font-bold">
              <FileCheck2 className="w-4 h-4" />
              Partner Onboarding &amp; Accountability Agreements ({LEGAL_ONBOARDING_TEMPLATES.length}) — In-Platform E-Sign Ready
            </div>
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {LEGAL_ONBOARDING_TEMPLATES.map((t) => (
                <div key={t.id} className="bg-slate-900 border border-slate-800 hover:border-emerald-500/40 rounded-xl p-5 flex flex-col justify-between space-y-4">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="px-2 py-0.5 rounded bg-slate-800 text-emerald-300 font-mono text-[10px]">
                        {t.role}
                      </span>
                      <span className="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 font-mono text-[9px] uppercase">
                        E-Sign Ready
                      </span>
                    </div>
                    <div className="font-bold text-white text-sm">{t.name}</div>
                    <p className="text-slate-400 leading-relaxed">{t.desc}</p>
                  </div>
                  <div className="flex gap-2">
                    <button
                      onClick={() => handleOpenSendTemplate({ name: t.name, role: t.role, content: t.content })}
                      className="flex-1 py-2 px-3 rounded-lg bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Send className="w-3.5 h-3.5" /> Send to Partner
                    </button>
                    <button
                      onClick={() => {
                        downloadCsv(t.filename, t.content);
                        onStatus(`Downloaded "${t.name}" blank copy.`);
                      }}
                      className="px-3 py-2 rounded-lg bg-slate-950 hover:bg-slate-800 border border-slate-700 text-slate-300 hover:text-white cursor-pointer"
                      title="Download blank copy"
                    >
                      <Download className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Operational Spreadsheets & Checklists */}
          <div className="space-y-3">
            <div className="text-[11px] font-mono uppercase tracking-wider text-slate-400 font-bold">
              Operational Spreadsheets &amp; Checklists ({STARTER_TEMPLATES.length})
            </div>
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
                    <Download className="w-3.5 h-3.5" /> 1-Click Download CSV
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* SEND AGREEMENT TO PARTNER FOR IN-PLATFORM E-SIGN MODAL */}
      {sendTemplateModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-emerald-500/40 rounded-2xl max-w-xl w-full p-6 space-y-4 shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="text-[10px] font-mono uppercase text-emerald-400">In-Platform Partner E-Sign</div>
                <h3 className="text-lg font-bold text-white">{sendTemplateModal.name}</h3>
                <div className="text-slate-400 text-[11px]">
                  Project: <span className="text-slate-200 font-semibold">{activeProjectName}</span> · Zero download/re-upload needed
                </div>
              </div>
              <button onClick={() => { setSendTemplateModal(null); setSentEnvelope(null); }} className="text-slate-400 hover:text-white cursor-pointer text-sm">✕</button>
            </div>

            {sentEnvelope ? (
              <div className="bg-emerald-500/10 border border-emerald-500/30 rounded-xl p-4 space-y-3">
                <div className="font-bold text-emerald-300 flex items-center gap-2 text-sm">
                  <CheckCircle2 className="w-4 h-4" /> Envelope Ready for Partner Execution
                </div>
                <p className="text-slate-300 text-xs">
                  Share this direct signing link with <strong>{sentEnvelope.signer_name}</strong> ({sentEnvelope.signer_email}). They sign directly inside DealCycle — no account needed — and both parties get the SHA-256 sealed PDF.
                </p>
                <div className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 font-mono text-[11px] text-emerald-300 break-all">
                  {buildPartnerSignUrl(sentEnvelope.id)}
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    onClick={() => {
                      navigator.clipboard?.writeText(buildPartnerSignUrl(sentEnvelope.id)).catch(() => {});
                      onStatus('Partner signing link copied to clipboard.');
                    }}
                    className="px-3.5 py-2 rounded-lg bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    <Copy className="w-3.5 h-3.5" /> Copy Signing Link
                  </button>
                  <a
                    href={buildPartnerMailto(sentEnvelope)}
                    className="px-3.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-white font-semibold flex items-center gap-1.5"
                  >
                    <Mail className="w-3.5 h-3.5 text-sky-400" /> Email Partner
                  </a>
                  <button
                    onClick={() => {
                      const env = sentEnvelope;
                      setSendTemplateModal(null);
                      setSentEnvelope(null);
                      setSubTab('esign');
                      setSigningDoc(env);
                      setTypedSignature(env.signer_name || '');
                      setSigMode('TYPED');
                      setHasDrawn(false);
                    }}
                    className="px-3.5 py-2 rounded-lg bg-slate-950 hover:bg-slate-800 border border-slate-700 text-slate-200 font-semibold flex items-center gap-1.5 cursor-pointer"
                  >
                    <PenTool className="w-3.5 h-3.5 text-emerald-400" /> Sign In-App Now
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleCreatePartnerEnvelope} className="space-y-3">
                <div className="grid sm:grid-cols-2 gap-3">
                  <input
                    required
                    value={partnerName}
                    onChange={(e) => setPartnerName(e.target.value)}
                    placeholder="Partner / Principal Full Name"
                    className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-200"
                  />
                  <input
                    required
                    type="email"
                    value={partnerEmail}
                    onChange={(e) => setPartnerEmail(e.target.value)}
                    placeholder="Partner Email Address"
                    className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-200"
                  />
                </div>
                <select
                  value={partnerRole}
                  onChange={(e) => setPartnerRole(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-200"
                >
                  <option>Architect / Engineer</option>
                  <option>Civil Engineer</option>
                  <option>General Contractor</option>
                  <option>Subcontractor</option>
                  <option>Co-Developer / JV Partner</option>
                  <option>Consultant / Attorney</option>
                </select>
                <textarea
                  required
                  rows={7}
                  value={sendBody}
                  onChange={(e) => setSendBody(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-200 text-[11px] leading-relaxed"
                />
                <div className="flex justify-end gap-2">
                  <button type="button" onClick={() => setSendTemplateModal(null)} className="px-3 py-2 text-slate-400 cursor-pointer">Cancel</button>
                  <button
                    type="submit"
                    disabled={sendingEnvelope}
                    className="px-4 py-2 rounded-lg bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <Send className="w-3.5 h-3.5" /> {sendingEnvelope ? 'Creating Link…' : 'Create Partner E-Sign Link'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* NATIVE E-SIGNATURE EXECUTION MODAL */}
      {signingDoc && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-emerald-500/40 rounded-2xl max-w-xl w-full p-6 space-y-4 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="text-[10px] font-mono uppercase text-emerald-400">{signingDoc.document_type}</div>
                <h3 className="text-lg font-bold text-white">{signingDoc.document_title}</h3>
                <div className="text-slate-400 text-[11px]">
                  Signing as <span className="text-white font-semibold">{signingDoc.signer_name}</span> ({signingDoc.signer_email})
                </div>
              </div>
              <button onClick={() => setSigningDoc(null)} className="text-slate-400 hover:text-white cursor-pointer text-sm">✕</button>
            </div>

            <div className="bg-slate-950 border border-slate-800 rounded-xl p-3.5 max-h-40 overflow-y-auto text-slate-300 leading-relaxed whitespace-pre-wrap">
              {signingDoc.document_body}
            </div>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setSigMode('TYPED')}
                className={`flex-1 py-1.5 rounded-lg font-semibold cursor-pointer ${sigMode === 'TYPED' ? 'bg-emerald-400 text-slate-950' : 'bg-slate-950 border border-slate-800 text-slate-400'}`}
              >
                Type Signature
              </button>
              <button
                type="button"
                onClick={() => setSigMode('DRAWN')}
                className={`flex-1 py-1.5 rounded-lg font-semibold cursor-pointer ${sigMode === 'DRAWN' ? 'bg-emerald-400 text-slate-950' : 'bg-slate-950 border border-slate-800 text-slate-400'}`}
              >
                Draw Signature
              </button>
            </div>

            {sigMode === 'TYPED' ? (
              <div className="space-y-2">
                <input
                  value={typedSignature}
                  onChange={(e) => setTypedSignature(e.target.value)}
                  placeholder="Type your full legal name..."
                  className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-slate-200"
                />
                <div className="bg-slate-950 border border-slate-800 rounded-xl p-4 text-center">
                  <div className="font-serif italic text-2xl text-emerald-300">
                    {typedSignature || 'Signature Preview'}
                  </div>
                </div>
              </div>
            ) : (
              <div className="space-y-2">
                <canvas
                  ref={canvasRef}
                  width={520}
                  height={130}
                  onMouseDown={startDraw}
                  onMouseMove={moveDraw}
                  onMouseUp={endDraw}
                  onMouseLeave={endDraw}
                  onTouchStart={startDraw}
                  onTouchMove={moveDraw}
                  onTouchEnd={endDraw}
                  className="w-full h-[130px] bg-slate-950 border border-slate-700 rounded-xl cursor-crosshair touch-none"
                />
                <div className="flex justify-between items-center text-[10px] text-slate-500">
                  <span>Draw with mouse or finger above</span>
                  <button type="button" onClick={clearCanvas} className="text-slate-300 hover:text-white inline-flex items-center gap-1 cursor-pointer">
                    <RotateCcw className="w-3 h-3" /> Clear Pad
                  </button>
                </div>
              </div>
            )}

            <div className="text-[10px] text-slate-500">
              By clicking <strong className="text-slate-300">Sign &amp; Seal Document</strong>, you consent to electronic execution under the U.S. ESIGN Act &amp; UETA. DealCycle records your IP, UTC timestamp, and a cryptographic SHA-256 seal in PostgreSQL.
            </div>

            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setSigningDoc(null)} className="px-3.5 py-2 text-slate-400 cursor-pointer">Cancel</button>
              <button
                type="button"
                onClick={handleExecuteSignature}
                className="px-4 py-2 rounded-lg bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <ShieldCheck className="w-4 h-4" /> Sign &amp; Seal Document
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
