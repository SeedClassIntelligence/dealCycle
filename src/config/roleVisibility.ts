// ══════════════════════════════════════════════════════════════
// Shared Frontend Role Visibility Definitions & Helpers
// Mirrors backend/middleware/visibility.js for UI matrix editing
// and live "Preview As Role" simulations.
// ══════════════════════════════════════════════════════════════
import type { ActiveView } from '../components/Navigation';

export interface FieldLocks {
  canViewAcquisitionPrice: boolean;
  canViewDeveloperFee: boolean;
  canViewProFormaGap: boolean;
  canViewBudgetsAndCOs: boolean;
  canViewOtherContracts: boolean;
  canViewWorkforceCaseNotes: boolean;
  [key: string]: boolean;
}

export interface EffectiveVisibilityPolicy {
  roleId: string;
  roleName: string;
  isAdmin: boolean;
  hasCustomOverride?: boolean;
  visibleViews: ActiveView[];
  fieldLocks: FieldLocks;
  projectScope: string[] | null;
}

export interface RolePolicyEntry {
  id: string;
  name: string;
  shortLabel: string;
  category: string;
  lockedAdmin: boolean;
  description: string;
  isCustomized?: boolean;
  defaultViews: ActiveView[];
  visibleViews: ActiveView[];
  defaultFieldLocks: FieldLocks;
  fieldLocks: FieldLocks;
  updatedAt?: string | null;
  updatedBy?: string | null;
}

export const MODULE_VIEW_GROUPS: {
  group: string;
  items: { id: ActiveView; label: string; sensitive?: boolean }[];
}[] = [
  {
    group: 'Command & Portfolio',
    items: [
      { id: 'funnel', label: 'Guided Funnel' },
      { id: 'exec_portfolio', label: 'Portfolio Rollup' },
    ],
  },
  {
    group: 'Pre-Development & Underwriting',
    items: [
      { id: 'pipeline', label: 'Deal Pipeline', sensitive: true },
      { id: 'feasibility', label: 'Feasibility / LIHTC', sensitive: true },
      { id: 'market_qap', label: 'Market & QAP Intel' },
      { id: 'renderings', label: 'Renderings Studio' },
      { id: 'relationships', label: 'Partners & CRM', sensitive: true },
      { id: 'institutional_memory', label: 'Post-Mortem Memory', sensitive: true },
    ],
  },
  {
    group: 'Project Execution & Field',
    items: [
      { id: 'exec_project', label: 'Project Overview' },
      { id: 'exec_tasks', label: 'SOW Tasks & Field Log' },
      { id: 'exec_permits', label: 'Permit Tracker' },
      { id: 'exec_contracts', label: 'Contracts & MOUs' },
      { id: 'exec_capital', label: 'Capital, ACR & Draws', sensitive: true },
      { id: 'exec_documents', label: 'Documents & Blueprints' },
      { id: 'exec_messages', label: 'Messages & Email Trail' },
      { id: 'exec_alerts', label: 'AI Risk Alerts' },
      { id: 'exec_workforce', label: 'Workforce & CDC Impact' },
    ],
  },
  {
    group: 'Capital, Invoices & Admin',
    items: [
      { id: 'lender_desk', label: 'Lender / Syndicator Desk', sensitive: true },
      { id: 'automations', label: 'Automations & Invoices' },
      { id: 'admin_team', label: 'Team Admin & Roles', sensitive: true },
    ],
  },
];

export const FIELD_LOCK_META: { key: keyof FieldLocks; label: string; hint: string }[] = [
  {
    key: 'canViewAcquisitionPrice',
    label: 'Acquisition / Land Price',
    hint: 'Hides negotiated land purchase price and seller terms from non-capital partners.',
  },
  {
    key: 'canViewDeveloperFee',
    label: 'Developer Fee & Waterfall',
    hint: 'Hides paid/deferred developer fee calculations and sponsor equity splits.',
  },
  {
    key: 'canViewProFormaGap',
    label: 'Internal LIHTC Pro Forma & Gap',
    hint: 'Controls access to underwriting gap scenarios, credit pricing, and Cycle AI summaries of them.',
  },
  {
    key: 'canViewBudgetsAndCOs',
    label: 'Project Budgets, ACR & Change Orders',
    hint: 'Keep OFF for architects, inspectors, or read-only observers; ON for PMs and lenders.',
  },
  {
    key: 'canViewOtherContracts',
    label: "Other Vendors' Contract Values",
    hint: 'Prevents subs and consultants from viewing competing contract fees across the project.',
  },
  {
    key: 'canViewWorkforceCaseNotes',
    label: 'CHW / Workforce Privacy Records',
    hint: '3-record privacy firewall for CDC supportive-services & resident case notes (OFF for GC/Lender by default).',
  },
];

export const INVITE_ROLE_OPTIONS = [
  { id: 'developer', label: 'Internal Project Manager' },
  { id: 'gc', label: 'General Contractor (GC) — Pre-Dev & Fees Hidden' },
  { id: 'architect_engineer', label: 'Architect / Civil / MEP Engineer — Financials Hidden' },
  { id: 'subcontractor', label: 'Subcontractor / Trade Partner — Field Access Only' },
  { id: 'lender_syndicator', label: 'Lender / Syndicator / CPA — Capital & Draw Desk' },
  { id: 'cdc_workforce', label: 'Nonprofit CDC / Workforce & Services Partner' },
  { id: 'viewer', label: 'Read-Only Stakeholder / Municipal Inspector' },
  { id: 'org-admin', label: 'Developer / Principal (Full Admin)' },
] as const;

export const FULL_OPEN_FIELD_LOCKS: FieldLocks = {
  canViewAcquisitionPrice: true,
  canViewDeveloperFee: true,
  canViewProFormaGap: true,
  canViewBudgetsAndCOs: true,
  canViewOtherContracts: true,
  canViewWorkforceCaseNotes: true,
};
