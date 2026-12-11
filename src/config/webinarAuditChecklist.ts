// ══════════════════════════════════════════════════════════════
// Shared 15-Point Developer Tech Stack Pre-Briefing Audit
// Mirrors public/DealCycle_Tech_Stack_Audit_Checklist.pdf so
// responses collected before briefing entry map 1-to-1 to the
// 3 DealCycle pillars and recommend the exact demo chapter.
// ══════════════════════════════════════════════════════════════

export type AuditPillarId = 'predev' | 'draws' | 'accountability';

export interface AuditCheckItem {
  id: string;
  pillar: AuditPillarId;
  shortLabel: string;
  title: string;
  prompt: string;
  riskTag: string;
}

export interface AuditPillarGroup {
  id: AuditPillarId;
  number: string;
  title: string;
  subtitle: string;
  recommendedChapterKey: string;
}

export const AUDIT_PILLARS: AuditPillarGroup[] = [
  {
    id: 'predev',
    number: '1',
    title: 'Pre-Development, Underwriting & Persistent Deal Context',
    subtitle: 'Check each area where you still rely on manual spreadsheets, re-typing, or disconnected files.',
    recommendedChapterKey: 'demo1',
  },
  {
    id: 'draws',
    number: '2',
    title: 'Living Capital Stacks, ACR Budgets & Lender Draws',
    subtitle: 'Check each handoff that still runs on email attachments, manual cross-checks, or re-keying.',
    recommendedChapterKey: 'demo2',
  },
  {
    id: 'accountability',
    number: '3',
    title: 'Partner Accountability, Permitting & Institutional Memory',
    subtitle: 'Check each safeguard that is currently missing, informal, or buried in Outlook / Gmail.',
    recommendedChapterKey: 'demo3',
  },
];

export const AUDIT_CHECK_ITEMS: AuditCheckItem[] = [
  // Pillar 1: Pre-Dev & LIHTC (5)
  {
    id: 'lead_to_closing_rekey',
    pillar: 'predev',
    shortLabel: 'Re-typing parcel & QCT/DDA data',
    title: 'Single Source From Lead to Closing',
    prompt: 'Parcel APNs, zoning, seller contacts, and HUD QCT/DDA flags are re-typed manually into underwriting.',
    riskTag: 'Lost site context at IC',
  },
  {
    id: 'slow_lihtc_screening',
    pillar: 'predev',
    shortLabel: 'Slow 4%/9% & Twin screening',
    title: '15-Minute 4%/9% & Twin Screening',
    prompt: 'Running a 4%, 9%, or 9%+4% Twin split plus the 25% Bond Test takes hours or days instead of minutes.',
    riskTag: 'Months burned on dead sites',
  },
  {
    id: 'excel_version_drift',
    pillar: 'predev',
    shortLabel: 'Excel pro forma version drift',
    title: 'Excel (.xlsx) Version Diffing',
    prompt: 'When a pro forma gap swings between v3 and v4, we cannot diff every changed line item in one click.',
    riskTag: 'Silent formula errors',
  },
  {
    id: 'manual_qap_review',
    pillar: 'predev',
    shortLabel: 'Manual multi-state QAP review',
    title: 'Dual-Panel Multi-State QAP Verification',
    prompt: 'Entering a new state means manually hunting through 100+ page QAP PDFs for credit, cost, and bond caps.',
    riskTag: 'Disqualified application',
  },
  {
    id: 'funding_conflict_blindspot',
    pillar: 'predev',
    shortLabel: 'Hidden HOME/HTC/bond conflicts',
    title: 'Automated Funding Conflict Checks',
    prompt: 'Davis-Bacon, IRC §50(c) basis cuts, and bond caps are checked manually when layering soft funds.',
    riskTag: 'Surprise 12–18% hard-cost hit',
  },

  // Pillar 2: Living Capital Stacks & Draws (5)
  {
    id: 'disconnected_acr',
    pillar: 'draws',
    shortLabel: 'Pro forma disconnected from ACR',
    title: 'Pro Forma Linked to Active ACR',
    prompt: 'Closed underwriting budgets live separately from active Anticipated Cost Reports (ACR) and change orders.',
    riskTag: 'Late variance discovery',
  },
  {
    id: 'duplicate_invoice_risk',
    pillar: 'draws',
    shortLabel: 'No automated duplicate-invoice block',
    title: 'Automated Duplicate-Invoice Blocking',
    prompt: 'Nothing in our system hard-blocks a vendor from submitting the same invoice number twice across draws.',
    riskTag: 'Overpayment & audit flags',
  },
  {
    id: 'manual_lien_waivers',
    pillar: 'draws',
    shortLabel: 'Manual lien waiver chasing',
    title: 'Hard Lien Waiver Disbursement Gates',
    prompt: 'Conditional and prior-draw unconditional lien waivers are chased over email instead of gating draws.',
    riskTag: '14–30 day draw holds',
  },
  {
    id: 'accounting_rekeying',
    pillar: 'draws',
    shortLabel: 'Double-entry to QuickBooks / Yardi',
    title: 'Zero Double-Entry Accounting Export',
    prompt: 'Approved vendor invoices and cost codes are manually re-keyed into QuickBooks Online or Yardi.',
    riskTag: '15+ hrs/mo manual re-keying',
  },
  {
    id: 'email_zip_lender_rooms',
    pillar: 'draws',
    shortLabel: 'Email zip files for lenders / LPs',
    title: 'Dedicated Lender / Syndicator / CPA Room',
    prompt: 'Capital partners receive emailed zip files instead of inspecting live draw packages and waterfalls.',
    riskTag: 'Slow equity installments',
  },

  // Pillar 3: Partner Accountability & Permits (5)
  {
    id: 'missing_cad_ip_mou',
    pillar: 'accountability',
    shortLabel: 'No CAD/Revit IP clauses in MOUs',
    title: 'Upfront NDA & CAD/Revit IP Protection',
    prompt: 'Architects and civil engineers start work without a signed MOU locking in native CAD/Revit file ownership.',
    riskTag: 'Design-file hostage stalls',
  },
  {
    id: 'slow_esign_reuploads',
    pillar: 'accountability',
    shortLabel: 'DocuSign fees / print-sign-scan drag',
    title: 'Zero-Login Direct E-Signature Workflow',
    prompt: 'Partners download, print/sign, and re-upload NDAs, SLAs, and waivers — or we pay extra e-sign seat fees.',
    riskTag: '2-week signature drag',
  },
  {
    id: 'ungated_sow_tasks',
    pillar: 'accountability',
    shortLabel: 'Work starts without contract / COI',
    title: 'Contract-Gated SOW Task Board',
    prompt: 'Scope-of-work tasks proceed even when a partner contract, W-9, or COI is expired or unsigned.',
    riskTag: 'Uninsured / uncovered work',
  },
  {
    id: 'no_permit_cure_clock',
    pillar: 'accountability',
    shortLabel: 'No formal 10-day permit cure clock',
    title: 'Permit Correction Log + 10-Day Cure Clock',
    prompt: 'Overdue architect/engineer city plan-check items have no tracked cure deadline or 1-click Notice to Cure.',
    riskTag: '$100k–$300k/mo carry slip',
  },
  {
    id: 'buried_email_threads',
    pillar: 'accountability',
    shortLabel: 'Buried Outlook / Gmail deal threads',
    title: 'Captured External Email Trail + Unlimited Seats',
    prompt: 'Key decisions stay trapped in private inboxes, or per-seat software fees lock outside stakeholders out.',
    riskTag: 'Institutional amnesia',
  },
];

export const AUDIT_GAP_LABELS: Record<string, string> = Object.fromEntries(
  AUDIT_CHECK_ITEMS.map((item) => [item.id, item.shortLabel])
);

export const PIPELINE_SIZE_OPTIONS = [
  '1–2 active deals',
  '3–5 active deals',
  '6–15 active deals',
  '15+ active deals',
] as const;

export const PRIMARY_BOTTLENECK_OPTIONS = [
  { label: 'Underwriting & Excel Version Drift', pillar: 'predev' as AuditPillarId },
  { label: 'State QAP Rules & Funding Gaps', pillar: 'predev' as AuditPillarId },
  { label: 'Slow Lender Draws, Waivers & Invoices', pillar: 'draws' as AuditPillarId },
  { label: 'Stalled Architects, Engineers & Permits', pillar: 'accountability' as AuditPillarId },
  { label: 'Partner Onboarding, NDAs & Accountability', pillar: 'accountability' as AuditPillarId },
  { label: 'Buried Emails & Disconnected LP Reporting', pillar: 'accountability' as AuditPillarId },
] as const;

export const CURRENT_TOOL_OPTIONS = [
  'Excel / Google Sheets',
  'Outlook / Gmail',
  'QuickBooks Online',
  'Yardi / RealPage',
  'DocuSign / Adobe Sign',
  'Procore / Buildertrend',
  'Dealpath',
  'Rabbet / Northspyre',
  'Dropbox / SharePoint',
  'Smartsheet / Asana / Monday',
] as const;

export function classifyAuditRiskTier(gapCount: number): {
  code: 'INSTITUTIONAL_GRADE' | 'FRANKENSTEIN_CREEP' | 'HIGH_EXPOSURE';
  label: string;
  summary: string;
  badgeClass: string;
} {
  if (gapCount <= 3) {
    return {
      code: 'INSTITUTIONAL_GRADE',
      label: 'Institutional Grade',
      summary: 'Strong controls already in place — focus on AI speed, multi-state QAP reuse & historical cost benchmarking.',
      badgeClass: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40',
    };
  }
  if (gapCount <= 8) {
    return {
      code: 'FRANKENSTEIN_CREEP',
      label: 'Frankenstein Stack Creep',
      summary: 'Typical mid-market exposure — losing 15–30 hrs/mo to handoffs with silent Excel, waiver, or permit friction.',
      badgeClass: 'bg-amber-500/15 text-amber-300 border-amber-500/40',
    };
  }
  return {
    code: 'HIGH_EXPOSURE',
    label: 'High Carry-Cost Exposure',
    summary: 'Heavy reliance on manual spreadsheets and email threads — one stalled permit or missed cap pays for a unified OS 10× over.',
    badgeClass: 'bg-rose-500/15 text-rose-300 border-rose-500/40',
  };
}

export function recommendChapterForAudit(primaryBottleneck: string, checkedGaps: string[]): string {
  const matched = PRIMARY_BOTTLENECK_OPTIONS.find((b) => b.label === primaryBottleneck);
  const gapSet = new Set(checkedGaps);
  const counts: Record<AuditPillarId, number> = { predev: 0, draws: 0, accountability: 0 };
  for (const item of AUDIT_CHECK_ITEMS) {
    if (gapSet.has(item.id)) counts[item.pillar] += 1;
  }
  const topPillar: AuditPillarId =
    matched?.pillar ||
    (counts.accountability >= counts.draws && counts.accountability >= counts.predev
      ? 'accountability'
      : counts.draws >= counts.predev
      ? 'draws'
      : 'predev');

  if (topPillar === 'predev') return 'demo1';
  if (topPillar === 'draws') return 'demo2';
  return 'demo3';
}
