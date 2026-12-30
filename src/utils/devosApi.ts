// ══════════════════════════════════════════════════════════════
// src/utils/devosApi.ts
// Typed Client for Live PostgreSQL DeveloperOS Backend (/api)
// ══════════════════════════════════════════════════════════════

const TOKEN_KEY = 'devos_jwt_token';
const USER_KEY = 'devos_auth_user';

export interface DevosUser {
  id: string;
  name: string;
  email: string;
  role?: string;
  orgId?: string;
}

export function getStoredToken(): string | null {
  try {
    return sessionStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function getStoredUser(): DevosUser | null {
  try {
    const raw = sessionStorage.getItem(USER_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function setAuthSession(token: string, user: DevosUser) {
  try {
    sessionStorage.setItem(TOKEN_KEY, token);
    sessionStorage.setItem(USER_KEY, JSON.stringify(user));
  } catch {
    // ignore storage errors
  }
}

export function clearAuthSession() {
  try {
    sessionStorage.removeItem(TOKEN_KEY);
    sessionStorage.removeItem(USER_KEY);
  } catch {
    // ignore
  }
}

const CONFIGURED_API_BASE = (import.meta.env.VITE_API_URL || '').trim().replace(/\/$/, '');

function resolveApiUrl(path: string): string {
  if (/^https?:\/\//i.test(path)) return path;
  if (!CONFIGURED_API_BASE) return path;
  // On localhost or trycloudflare quick tunnels, keep relative /api so Vite's local proxy handles it
  if (typeof window !== 'undefined') {
    const h = window.location.hostname;
    if (h === 'localhost' || h === '127.0.0.1' || h.endsWith('.trycloudflare.com')) {
      return path;
    }
  }
  return `${CONFIGURED_API_BASE}${path.startsWith('/') ? path : `/${path}`}`;
}

async function apiFetch<T = any>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getStoredToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string> || {}),
  };
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const res = await fetch(resolveApiUrl(path), { ...options, headers });
  const text = await res.text();
  let data: any = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = { error: text };
  }

  if (!res.ok) {
    const err: any = new Error(data?.error || `Request failed (${res.status})`);
    err.status = res.status;
    err.details = data;
    throw err;
  }
  return data as T;
}

export async function loginLive(email: string, password: string) {
  const res = await apiFetch<{ token: string; user: DevosUser }>('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email, password }),
  });
  setAuthSession(res.token, res.user);
  return res;
}

export async function signupOrganizationLive(payload: {
  organizationName: string;
  organizationType?: string;
  name: string;
  email: string;
  password: string;
}) {
  const res = await apiFetch<{ token: string; user: DevosUser }>('/api/auth/signup-organization', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  setAuthSession(res.token, res.user);
  return res;
}

export async function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      const idx = result.indexOf(',');
      resolve(idx >= 0 ? result.slice(idx + 1) : result);
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

export const devosApi = {
  // Opportunities
  listOpportunities: () => apiFetch<{ opportunities: any[] }>('/api/opportunities'),
  createOpportunity: (body: any) =>
    apiFetch<{ opportunity: any }>('/api/opportunities', { method: 'POST', body: JSON.stringify(body) }),
  advanceOpportunityStage: (oppId: string, stage: string, reason?: string) =>
    apiFetch<{ opportunity: any }>(`/api/opportunities/${oppId}/stage`, {
      method: 'PATCH',
      body: JSON.stringify({ stage, reason }),
    }),
  promoteOpportunity: (oppId: string, reason?: string) =>
    apiFetch<{ project: any; carriedDocumentsCount: number }>(`/api/opportunities/${oppId}/promote`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    }),
  lookupParcel: (address: string) =>
    apiFetch<any>('/api/underwriting/parcel-lookup', {
      method: 'POST',
      body: JSON.stringify({ address }),
    }),

  // Blueprint / Schematic Document Vault (Auto-Aligned to Tenant & Opportunity)
  listOpportunityDocuments: (oppId: string) =>
    apiFetch<{ documents: any[] }>(`/api/opportunities/${oppId}/documents`),
  getDocumentAsset: (assetId: string) =>
    apiFetch<{ asset: any; versions: any[] }>(`/api/documents-vault/${assetId}`),
  uploadOpportunityDocument: (
    oppId: string,
    payload: { category: string; title: string; filename: string; mimeType: string; contentBase64: string }
  ) =>
    apiFetch<{ asset: any; version: any }>(`/api/opportunities/${oppId}/documents`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  // Smart Intake Queue (Drop-and-Confirm Auto-Classification + Revision Detection)
  listOpportunityIntake: (oppId: string) =>
    apiFetch<{ items: any[] }>(`/api/opportunities/${oppId}/intake`),
  dropIntakeFile: (
    oppId: string,
    payload: { filename: string; mimeType: string; contentBase64: string; sourceChannel?: string }
  ) =>
    apiFetch<{ item: any }>(`/api/opportunities/${oppId}/intake/drop`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  confirmIntakeItem: (itemId: string, overrides: Record<string, any> = {}) =>
    apiFetch<{ item: any; asset: any; version: any; updatedObligation?: any }>(`/api/intake/${itemId}/confirm`, {
      method: 'POST',
      body: JSON.stringify(overrides),
    }),
  rejectIntakeItem: (itemId: string, reason?: string) =>
    apiFetch<{ item: any }>(`/api/intake/${itemId}/reject`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    }),

  // Feasibility Studio (Deterministic Bruce Street Engine)
  calculateFeasibility: (inputs: any) =>
    apiFetch<{ results: any }>('/api/underwriting/calculate', {
      method: 'POST',
      body: JSON.stringify({ inputs }),
    }),
  generateFeasibilityRendering: (body: {
    schematicDataUrl?: string;
    cameraView: string;
    exteriorStyle: string;
    units: number;
    stories?: number;
    location?: string;
    customNotes?: string;
  }) =>
    apiFetch<{
      configured: boolean;
      provider: string | null;
      imageDataUrl: string | null;
      prompt: string;
      providerHint?: string;
    }>('/api/underwriting/generate-rendering', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  saveUnderwritingModel: (oppId: string, body: any) =>
    apiFetch<{ model: any; sources: any[] }>(`/api/opportunities/${oppId}/underwriting`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  // Parties & Multi-Party Portal Agreements
  listParties: (oppId: string) =>
    apiFetch<{ parties: any[] }>(`/api/opportunities/${oppId}/parties`),
  addParty: (oppId: string, body: any) =>
    apiFetch<{ party: any }>(`/api/opportunities/${oppId}/parties`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  listAgreementTemplates: () =>
    apiFetch<{ templates: any[] }>('/api/agreements/templates'),
  createDealAgreement: (oppId: string, body: any) =>
    apiFetch<{ agreement: any; signatures: any[] }>(`/api/opportunities/${oppId}/agreements`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  sendAgreement: (agrId: string, reason?: string) =>
    apiFetch<{ agreement: any }>(`/api/agreements/${agrId}/send`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    }),
  signAgreement: (agrId: string, body: { signatureId: string; typedName: string; consentAccepted: boolean }) =>
    apiFetch<{ agreement: any; signature: any; signatures: any[] }>(`/api/agreements/${agrId}/sign`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  // 30-Party Obligations
  listObligationTemplates: () =>
    apiFetch<{ templates: any[] }>('/api/obligations/templates'),
  listPortfolioObligations: () =>
    apiFetch<{ obligations: any[] }>('/api/obligations/portfolio'),
  createDealObligation: (oppId: string, body: any) =>
    apiFetch<{ obligation: any }>(`/api/opportunities/${oppId}/obligations`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  updateObligationStatus: (oblId: string, body: { status: string; reviewNotes?: string }) =>
    apiFetch<{ obligation: any }>(`/api/obligations/${oblId}/status`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    }),
  waiveObligation: (oblId: string, reason: string) =>
    apiFetch<{ obligation: any }>(`/api/obligations/${oblId}/waive`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    }),

  // Projects & Execution (Portfolio, SOW Kanban, Contracts, Permits, Capital, Messages, Alerts, Team)
  deleteOpportunity: (oppId: string) =>
    apiFetch<{ deleted: boolean; id: string }>(`/api/opportunities/${oppId}`, { method: 'DELETE' }),
  listProjects: () => apiFetch<any[]>('/api/projects'),
  createProject: (body: any) => apiFetch<any>('/api/projects', { method: 'POST', body: JSON.stringify(body) }),
  deleteProject: (projectId: string, force = true) =>
    apiFetch<{ success: boolean }>(
      force ? `/api/projects/${projectId}?force=true` : `/api/projects/${projectId}`,
      { method: 'DELETE' }
    ),
  listTasks: (projectId?: string) => apiFetch<any[]>(projectId ? `/api/tasks?projectId=${encodeURIComponent(projectId)}` : '/api/tasks'),
  createTask: (body: any) => apiFetch<any>('/api/tasks', { method: 'POST', body: JSON.stringify(body) }),
  updateTaskStatus: (taskId: string, status: string) =>
    apiFetch<any>(`/api/tasks/${taskId}/status`, { method: 'PATCH', body: JSON.stringify({ status }) }),
  listContracts: (projectId?: string) =>
    apiFetch<any[]>(projectId ? `/api/contracts?projectId=${encodeURIComponent(projectId)}` : '/api/contracts'),
  createContract: (body: any) => apiFetch<any>('/api/contracts', { method: 'POST', body: JSON.stringify(body) }),
  executeContract: (contractId: string) =>
    apiFetch<any>(`/api/contracts/${contractId}/execute`, { method: 'POST', body: JSON.stringify({}) }),
  listPermits: (projectId?: string) =>
    apiFetch<any[]>(projectId ? `/api/permits?projectId=${encodeURIComponent(projectId)}` : '/api/permits'),
  createPermit: (body: any) => apiFetch<any>('/api/permits', { method: 'POST', body: JSON.stringify(body) }),
  updatePermitStatus: (permitId: string, status: string) =>
    apiFetch<any>(`/api/permits/${permitId}/status`, { method: 'PATCH', body: JSON.stringify({ status }) }),
  addPermitCorrection: (permitId: string, text: string) =>
    apiFetch<any>(`/api/permits/${permitId}/corrections`, { method: 'POST', body: JSON.stringify({ text }) }),
  updatePermitCorrection: (permitId: string, corrId: string, status: string) =>
    apiFetch<any>(`/api/permits/${permitId}/corrections/${corrId}`, { method: 'PATCH', body: JSON.stringify({ status }) }),
  getCapitalStack: (projectId: string) => apiFetch<any>(`/api/capital/${projectId}`),
  listChannels: (projectId?: string) =>
    apiFetch<any[]>(projectId ? `/api/messages/channels?projectId=${encodeURIComponent(projectId)}` : '/api/messages/channels'),
  createChannel: (body: { projectId: string; name: string; type?: string }) =>
    apiFetch<any>('/api/messages/channels', { method: 'POST', body: JSON.stringify(body) }),
  listMessages: (channelId: string) => apiFetch<any[]>(`/api/messages/channels/${channelId}/messages`),
  sendMessage: (channelId: string, body: { text: string; sender?: string; role?: string }) =>
    apiFetch<any>(`/api/messages/channels/${channelId}/messages`, { method: 'POST', body: JSON.stringify(body) }),
  importEmailToMessages: (body: {
    projectId: string;
    channelId?: string;
    fromName?: string;
    fromEmail?: string;
    subject?: string;
    receivedAt?: string;
    body?: string;
    rawEml?: string;
    linkedTaskTag?: string;
  }) =>
    apiFetch<{ message: any; channelId: string }>('/api/messages/import-email', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  listAlerts: (projectId?: string) =>
    apiFetch<any[]>(projectId ? `/api/alerts?projectId=${encodeURIComponent(projectId)}` : '/api/alerts'),
  listTeam: () => apiFetch<any[]>('/api/team'),
  addTeamMember: (body: any) => apiFetch<any>('/api/team', { method: 'POST', body: JSON.stringify(body) }),

  // Development-Aligned Workforce & CDC Impact (3-Record Isolation + 7 Gates)
  getWorkforceOverview: (projectId: string) =>
    apiFetch<any>(`/api/workforce/projects/${projectId}`),
  updateWorkforcePlacement: (projectId: string, body: any) =>
    apiFetch<any>(`/api/workforce/projects/${projectId}/placement`, { method: 'PUT', body: JSON.stringify(body) }),
  addWorkforceParticipant: (projectId: string, body: any) =>
    apiFetch<any>(`/api/workforce/projects/${projectId}/participants`, { method: 'POST', body: JSON.stringify(body) }),
  addWorkforceHoursLog: (projectId: string, body: any) =>
    apiFetch<any>(`/api/workforce/projects/${projectId}/hours`, { method: 'POST', body: JSON.stringify(body) }),
  addWorkforceSupportRecord: (projectId: string, body: any) =>
    apiFetch<any>(`/api/workforce/projects/${projectId}/support`, { method: 'POST', body: JSON.stringify(body) }),

  // Role-Based Automations, Templates & In-Platform Vendor Invoice Circulation
  listAutomationTemplates: () => apiFetch<{ templates: any[] }>('/api/automations/templates'),
  toggleAutomationTemplate: (key: string, enabled: boolean, webhookUrl?: string) =>
    apiFetch<{ automation: any }>(`/api/automations/templates/${key}`, {
      method: 'PUT',
      body: JSON.stringify({ enabled, webhookUrl }),
    }),
  listInvoices: (projectId?: string) =>
    apiFetch<{ invoices: any[] }>(
      projectId ? `/api/automations/invoices?projectId=${encodeURIComponent(projectId)}` : '/api/automations/invoices'
    ),
  submitInvoice: (body: any) =>
    apiFetch<{ invoice: any }>('/api/automations/invoices', { method: 'POST', body: JSON.stringify(body) }),
  updateInvoiceStatus: (invoiceId: string, status: string) =>
    apiFetch<{ invoice: any }>(`/api/automations/invoices/${invoiceId}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    }),
  listWebhookLogs: () => apiFetch<{ logs: any[] }>('/api/automations/webhooks/logs'),
  testAutomationWebhook: (webhookUrl: string) =>
    apiFetch<{ log: any }>('/api/automations/webhooks/test', {
      method: 'POST',
      body: JSON.stringify({ webhookUrl }),
    }),
  listSignatures: (projectId?: string) =>
    apiFetch<{ signatures: any[] }>(
      projectId ? `/api/automations/signatures?projectId=${encodeURIComponent(projectId)}` : '/api/automations/signatures'
    ),
  createSignatureEnvelope: (body: any) =>
    apiFetch<{ signature: any }>('/api/automations/signatures', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  signDocumentEnvelope: (signatureId: string, signatureMode: 'TYPED' | 'DRAWN', signatureData: string) =>
    apiFetch<{ signature: any }>(`/api/automations/signatures/${signatureId}/sign`, {
      method: 'POST',
      body: JSON.stringify({ signatureMode, signatureData }),
    }),

  // Construction Finance, Live ACR, Change Orders & Lender Draws (DEVOS-CF-1)
  getProjectACR: (projectId: string) =>
    apiFetch<{ project: any; summary: any; lines: any[]; changeOrders: any[] }>(`/api/finance/projects/${projectId}/acr`),
  upsertBudgetLine: (projectId: string, body: any) =>
    apiFetch<{ budgetLine: any }>(`/api/finance/projects/${projectId}/budget-lines`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  createChangeOrder: (projectId: string, body: any) =>
    apiFetch<{ changeOrder: any }>(`/api/finance/projects/${projectId}/change-orders`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  updateChangeOrderStatus: (coId: string, status: 'APPROVED' | 'REJECTED') =>
    apiFetch<{ changeOrder: any }>(`/api/finance/change-orders/${coId}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    }),
  listProjectDraws: (projectId: string) =>
    apiFetch<{ draws: any[] }>(`/api/finance/projects/${projectId}/draws`),
  createDrawRequest: (projectId: string, periodEndDate?: string) =>
    apiFetch<{ draw: any }>(`/api/finance/projects/${projectId}/draws`, {
      method: 'POST',
      body: JSON.stringify({ periodEndDate }),
    }),
  addDrawLineItem: (drawId: string, body: any) =>
    apiFetch<{ item: any; drawTotal: number }>(`/api/finance/draws/${drawId}/items`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  updateLienWaiverStatus: (itemId: string, lienWaiverStatus: string) =>
    apiFetch<{ item: any }>(`/api/finance/draw-items/${itemId}/lien-waiver`, {
      method: 'PATCH',
      body: JSON.stringify({ lienWaiverStatus }),
    }),
  submitDrawPackage: (drawId: string) =>
    apiFetch<{ draw: any }>(`/api/finance/draws/${drawId}/submit`, {
      method: 'POST',
      body: JSON.stringify({}),
    }),
  fundDrawRequest: (drawId: string) =>
    apiFetch<{ draw: any }>(`/api/finance/draws/${drawId}/fund`, {
      method: 'POST',
      body: JSON.stringify({}),
    }),

  // Self-Serve Tenant Onboarding, RACI & Multi-Step Approvals (DEVOS-EF-4)
  getWorkspaceOnboarding: () =>
    apiFetch<{ config: any; raci: any[]; chains: any[] }>('/api/workspace/onboarding'),
  saveWorkspaceOnboarding: (body: any) =>
    apiFetch<{ config: any }>('/api/workspace/onboarding', {
      method: 'PUT',
      body: JSON.stringify(body),
    }),
  saveRaciMatrix: (assignments: any[]) =>
    apiFetch<{ raci: any[] }>('/api/workspace/raci', {
      method: 'PUT',
      body: JSON.stringify({ assignments }),
    }),
  createApprovalChain: (body: any) =>
    apiFetch<{ chain: any }>('/api/workspace/approval-chains', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  listApprovals: () =>
    apiFetch<{ requests: any[] }>('/api/workspace/approvals'),
  createApprovalRequest: (body: any) =>
    apiFetch<{ request: any }>('/api/workspace/approvals', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  decideApprovalStep: (requestId: string, decision: 'APPROVE' | 'REJECT', comment?: string) =>
    apiFetch<{ request: any }>(`/api/workspace/approvals/${requestId}/decide`, {
      method: 'POST',
      body: JSON.stringify({ decision, comment }),
    }),
  // Account Invitations (Invite Users / Partners to Create Account & Join Tenant)
  listInvitations: () =>
    apiFetch<{ invitations: any[] }>('/api/invitations'),
  createInvitation: (email: string, role: string) =>
    apiFetch<{ id: string; organizationId: string; email: string; roleId: string; expiresAt: string; token: string }>(
      '/api/invitations',
      { method: 'POST', body: JSON.stringify({ email, role }) }
    ),
  acceptInvitation: (token: string, password: string, name?: string) =>
    apiFetch<{ userId: string; organizationId: string; roleId: string }>(
      '/api/invitations/accept',
      { method: 'POST', body: JSON.stringify({ token, password, name }) }
    ),

  // Cycle AI (Portable OpenRouter ZDR 4-Lane Multi-Model Auto-Router)
  listFeasibilityVersions: () =>
    apiFetch<{ versions: any[] }>('/api/underwriting/versions'),
  saveFeasibilityVersion: (body: {
    projectName?: string;
    versionLabel: string;
    inputs: any;
    results: any;
    provenance?: Record<string, string>;
    notes?: string;
  }) =>
    apiFetch<{ version: any }>('/api/underwriting/versions', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  analyzeMarketDemographics: (address: string) =>
    apiFetch<any>('/api/market-qap/demographics', {
      method: 'POST',
      body: JSON.stringify({ address }),
    }),
  listStateQapProfiles: () =>
    apiFetch<{ profiles: any[] }>('/api/market-qap/qap-profiles'),
  analyzeStateQap: (body: { stateName: string; qapYear?: number; sourceFilename?: string; qapText: string }) =>
    apiFetch<{ profile: any; usedOpenRouter: boolean }>('/api/market-qap/qap-analyze', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  updateStateQapProfile: (
    profileId: string,
    body: {
      stateName?: string;
      qapYear?: number;
      perApplicantCap?: number;
      perUnitCostCap?: number;
      devFeeCapPct?: number;
      bondCapPct?: number;
      basisBoostRules?: string;
      deadlinesSummary?: string;
      scoringHighlights?: string[];
    }
  ) =>
    apiFetch<{ profile: any }>(`/api/market-qap/qap-profiles/${profileId}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    }),
  checkFundingConflicts: (body: { sources: string[]; totalUnits: number; bondPct?: number; devFeePct?: number }) =>
    apiFetch<{ totalChecked: number; conflictCount: number; conflicts: any[] }>('/api/market-qap/conflicts', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  getHistoricalBenchmarks: () =>
    apiFetch<{
      projectCount: number;
      totalUnits: number;
      totalBudget: number;
      avgCostPerUnit: number;
      estHardPsf: number;
      projects: any[];
    }>('/api/market-qap/historical-benchmarks'),
  getCycleModels: () =>
    apiFetch<{
      configured: boolean;
      zdr: boolean;
      lanes: Record<string, any>;
      curatedModels: Array<{ id: string; label: string; vision: boolean; inPer1M: number; outPer1M: number }>;
      tierLimits: Record<string, any>;
      dailyUsage: { total_turns: number; premium_turns: number; estimated_cost_usd: number };
    }>('/api/cycle/models'),
  getCycleDossier: (projectId: string) =>
    apiFetch<{
      roleId: string;
      roleName: string;
      project: any;
      includedModules: string[];
      lockedModules: string[];
      mismatches: string[];
    }>(`/api/cycle/dossier/${projectId}`),
  chatWithCycle: (body: {
    prompt: string;
    projectId?: string;
    modelOverride?: string;
    hasImages?: boolean;
    attachedChars?: number;
    sourceCount?: number;
    activeSkill?: string;
    contextSnapshot?: string;
    byokKey?: string;
    planTier?: string;
  }) =>
    apiFetch<{
      live: boolean;
      reply: string | null;
      dossierMeta?: {
        project: any;
        includedModules: string[];
        lockedModules: string[];
        mismatches: string[];
      };
      routing: {
        lane: string;
        model: string;
        fallbackModels: string[];
        zdr: boolean;
        steppedDown?: boolean;
        visionSubstituted?: boolean;
        failoverAttempts?: number;
        isByok?: boolean;
      };
      usage?: any;
      hint?: string;
    }>('/api/cycle/chat', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  // Public Unauthenticated Intake, Demo & Consulting Requests + Master Admin Inbound Queue
  verifyAccessPasscode: (passcode: string, brand?: string) =>
    apiFetch<{ valid: boolean; brand?: string; unlockedAt?: string }>('/api/public/verify-passcode', {
      method: 'POST',
      body: JSON.stringify({ passcode, brand }),
    }),
  getPublicSignatureEnvelope: (signatureId: string) =>
    apiFetch<{ signature: any }>(`/api/public/sign/${signatureId}`),
  signPublicEnvelope: (
    signatureId: string,
    body: { signatureMode: 'TYPED' | 'DRAWN'; signatureData: string; signerName?: string }
  ) =>
    apiFetch<{ signature: any }>(`/api/public/sign/${signatureId}`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  listCustomTemplates: () =>
    apiFetch<{ templates: any[] }>('/api/automations/custom-templates'),
  createCustomTemplate: (body: {
    name: string;
    role: string;
    category?: string;
    description?: string;
    filename?: string;
    content: string;
  }) =>
    apiFetch<{ template: any }>('/api/automations/custom-templates', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  deleteCustomTemplate: (id: string) =>
    apiFetch<{ deleted: boolean; id: string }>(`/api/automations/custom-templates/${id}`, {
      method: 'DELETE',
    }),
  submitPublicRequest: (body: {
    requestType?: 'DEMO_ACCESS' | 'PROPERTY_INTAKE' | 'WORKFORCE_CONSULTING' | 'ENTERPRISE_QUOTE' | 'TEAM_FEEDBACK' | 'BUG_REPORT';
    organizationName: string;
    contactName?: string;
    contactEmail: string;
    contactPhone?: string;
    roleOrSegment?: string;
    propertyAddress?: string;
    projectUnits?: number;
    notes?: string;
    metadata?: Record<string, any>;
  }) =>
    apiFetch<{ request: any; emailed?: boolean; ownerEmail?: string; message: string }>('/api/public/requests', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  listInboundRequests: () =>
    apiFetch<{ requests: any[] }>('/api/admin/inbound-requests'),
  updateInboundRequest: (
    requestId: string,
    body: { status?: 'NEW' | 'REVIEWED' | 'INVITED' | 'ARCHIVED'; generateInvite?: boolean; roleId?: string }
  ) =>
    apiFetch<{ request: any }>(`/api/admin/inbound-requests/${requestId}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    }),

  // Self-Hosted Evergreen B2B Webinar Funnel & Watch-Time Segmentation
  registerWebinar: (body: {
    fullName: string;
    organizationName: string;
    email: string;
    roleTitle?: string;
    deploymentInterest?: string;
    sessionStartsAt?: string;
    watchImmediately?: boolean;
  }) =>
    apiFetch<{
      registrant: any;
      roomUrl: string;
      replayUrl: string;
      icsUrl: string;
      checklistUrl: string;
      highlightUrl: string;
    }>('/api/public/webinar/register', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  getWebinarSession: (token: string) =>
    apiFetch<{
      registrant: any;
      audit?: any;
      auditCompleted?: boolean;
      replayExpired: boolean;
      replaySecondsRemaining: number;
      checklistUrl: string;
    }>(`/api/public/webinar/session/${token}`),
  submitWebinarAudit: (body: {
    token?: string;
    fullName?: string;
    organizationName?: string;
    email?: string;
    pipelineSize: string;
    primaryBottleneck: string;
    currentTools: string[];
    checkedGaps: string[];
    biggestPainNote?: string;
    recommendedChapterKey?: string;
  }) =>
    apiFetch<{ audit: any; registrant: any }>('/api/public/webinar/audit', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  reportWebinarProgress: (body: {
    token: string;
    currentSeconds: number;
    durationSeconds: number;
    leaving?: boolean;
  }) =>
    apiFetch<{ registrant: any }>('/api/public/webinar/progress', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  submitWebinarQuestion: (body: {
    token?: string;
    senderName?: string;
    senderEmail?: string;
    organization?: string;
    videoSeconds?: number;
    chapterLabel?: string;
    questionText: string;
  }) =>
    apiFetch<{ question: any }>('/api/public/webinar/question', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  bookWebinarSandbox: (body: {
    token?: string;
    fullName?: string;
    organizationName?: string;
    email?: string;
    deploymentInterest?: string;
    sandboxFocus?: string;
    preferredWindow?: string;
    notes?: string;
  }) =>
    apiFetch<{ booked: boolean; requestId: string; registrant: any }>('/api/public/webinar/book-sandbox', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  getWebinarDashboard: () =>
    apiFetch<{ summary: any; registrants: any[]; audits: any[]; painAnalytics: any; questions: any[]; emails: any[] }>('/api/webinar/dashboard'),
  evaluateWebinarSegments: () =>
    apiFetch<{ markedNoShow: number; queuedLeftEarly: number; dispatch: any }>('/api/webinar/evaluate-segments', {
      method: 'POST',
      body: JSON.stringify({}),
    }),
  dispatchWebinarEmails: () =>
    apiFetch<{ checked: number; sentCount: number; skippedNoKey: boolean; resendConfigured: boolean }>(
      '/api/webinar/dispatch-due-emails',
      { method: 'POST', body: JSON.stringify({}) }
    ),

  // Developer-Controlled 8-Role & Partner Visibility Matrix
  getMyVisibility: () => apiFetch<{ policy: any }>('/api/visibility/me'),
  getVisibilityMatrix: () => apiFetch<{ roles: any[]; overrides: any[] }>('/api/visibility/matrix'),
  updateRoleVisibility: (roleId: string, body: { visibleViews: string[]; fieldLocks: Record<string, boolean> }) => {
    const rid = encodeURIComponent(roleId);
    return apiFetch<{ role: any }>(`/api/visibility/role/${rid}`, {
      method: 'PUT',
      body: JSON.stringify(body),
    });
  },
  resetRoleVisibility: (roleId: string) => {
    const rid = encodeURIComponent(roleId);
    return apiFetch<{ role: any }>(`/api/visibility/role/${rid}/reset`, {
      method: 'POST',
      body: JSON.stringify({}),
    });
  },
  saveMemberVisibilityOverride: (body: {
    memberEmail: string;
    displayRoleId: string | null;
    visibleViews: string[] | null;
    fieldLocks: Record<string, boolean> | null;
    projectScope: string[] | null;
    notes?: string | null;
  }) =>
    apiFetch<{ override: any }>('/api/visibility/member', {
      method: 'PUT',
      body: JSON.stringify(body),
    }),
  deleteMemberVisibilityOverride: (email: string) => {
    const em = encodeURIComponent(email);
    return apiFetch<{ deleted: boolean; memberEmail: string }>(`/api/visibility/member/${em}`, {
      method: 'DELETE',
    });
  },

  // Construction Field Controls (RFIs, Submittals, Daily Logs, Punch, Milestones) + CSV Importer
  listFieldItems: (projectId: string) => apiFetch<{ items: any[] }>(`/api/field-ops/project/${projectId}`),
  createFieldItem: (projectId: string, body: Record<string, any>) =>
    apiFetch<{ item: any }>(`/api/field-ops/project/${projectId}`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  updateFieldItem: (id: string, body: Record<string, any>) =>
    apiFetch<{ item: any }>(`/api/field-ops/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    }),
  deleteFieldItem: (id: string) =>
    apiFetch<{ deleted: boolean; id: string }>(`/api/field-ops/${id}`, {
      method: 'DELETE',
    }),
  importFieldCsv: (projectId: string, body: { target: 'tasks' | 'field_items'; rows: any[] }) =>
    apiFetch<{ imported: number; target: string }>(`/api/field-ops/project/${projectId}/import-csv`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  // Verified Architect Design Parameters, 360° Site-Pin Tour, SHA-256 GC Captures & Blueprint Pins
  getArchitectSpecs: (projectId: string) =>
    apiFetch<{ spec: any; promptBlock: string; mismatches: string[] }>(`/api/site-visuals/specs/${projectId}`),
  saveArchitectSpecs: (projectId: string, body: Record<string, any>) =>
    apiFetch<{ spec: any; promptBlock: string; mismatches: string[] }>(`/api/site-visuals/specs/${projectId}`, {
      method: 'PUT',
      body: JSON.stringify(body),
    }),
  listSiteTourPins: (projectId: string) =>
    apiFetch<{ pins: any[] }>(`/api/site-visuals/pins/${projectId}`),
  createSiteTourPin: (projectId: string, body: Record<string, any>) =>
    apiFetch<{ pin: any }>(`/api/site-visuals/pins/${projectId}`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  deleteSiteTourPin: (pinId: string) =>
    apiFetch<{ deleted: boolean; id: string }>(`/api/site-visuals/pins/${pinId}`, {
      method: 'DELETE',
    }),
  uploadSitePinCapture: (pinId: string, body: Record<string, any>) =>
    apiFetch<{ capture: any }>(`/api/site-visuals/pins/${pinId}/captures`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  verifySiteCaptureProgress: (captureId: string) =>
    apiFetch<{ captureId: string; hashMatches: boolean; sha256: string; aiCheckSummary: string; aiCheckedAt: string }>(
      `/api/site-visuals/captures/${captureId}/verify-progress`,
      { method: 'POST', body: JSON.stringify({}) }
    ),
  deleteSitePinCapture: (captureId: string) =>
    apiFetch<{ deleted: boolean; id: string }>(`/api/site-visuals/captures/${captureId}`, {
      method: 'DELETE',
    }),
  listBlueprintPins: (projectId: string) =>
    apiFetch<{ pins: any[] }>(`/api/site-visuals/blueprint-pins/${projectId}`),
  createBlueprintPin: (projectId: string, body: Record<string, any>) =>
    apiFetch<{ pin: any }>(`/api/site-visuals/blueprint-pins/${projectId}`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  deleteBlueprintPin: (id: string) =>
    apiFetch<{ deleted: boolean; id: string }>(`/api/site-visuals/blueprint-pins/${id}`, {
      method: 'DELETE',
    }),

  // Master Admin Tenant Unit-Economics & Live Margin Meter
  getAdminMarginMeter: () =>
    apiFetch<{
      month: string;
      summary: any;
      planPresets: Record<string, any>;
      tenants: any[];
      recentSupportLogs: any[];
    }>('/api/admin/margin-meter'),
  updateTenantPlan: (orgId: string, body: Record<string, any>) => {
    const oid = encodeURIComponent(orgId);
    return apiFetch<{ profile: any }>(`/api/admin/margin-meter/${oid}/plan`, {
      method: 'PUT',
      body: JSON.stringify(body),
    });
  },
  logTenantSupportHours: (orgId: string, body: { hours: number; category?: string; summary?: string; loggedDate?: string }) => {
    const oid = encodeURIComponent(orgId);
    return apiFetch<{ log: any }>(`/api/admin/margin-meter/${oid}/support-hours`, {
      method: 'POST',
      body: JSON.stringify(body),
    });
  },
  deleteTenantSupportLog: (id: string) =>
    apiFetch<{ deleted: boolean; id: string }>(`/api/admin/margin-meter/support-hours/${id}`, {
      method: 'DELETE',
    }),

  // Durable PostgreSQL Pre-Dev Deal Pipeline & Partners CRM
  listPipelineDeals: () => apiFetch<{ deals: any[] }>('/api/pipeline-deals'),
  createPipelineDeal: (deal: any) =>
    apiFetch<{ deal: any }>('/api/pipeline-deals', {
      method: 'POST',
      body: JSON.stringify(deal),
    }),
  updatePipelineDeal: (id: string, deal: any) =>
    apiFetch<{ deal: any }>(`/api/pipeline-deals/${id}`, {
      method: 'PUT',
      body: JSON.stringify(deal),
    }),
  deletePipelineDeal: (id: string) =>
    apiFetch<{ deleted: boolean; id: string }>(`/api/pipeline-deals/${id}`, {
      method: 'DELETE',
    }),
  listCrmOrganizations: () => apiFetch<{ organizations: any[] }>('/api/pipeline-deals/crm/organizations'),
  saveCrmOrganization: (org: any) =>
    apiFetch<{ organization: any }>('/api/pipeline-deals/crm/organizations', {
      method: 'POST',
      body: JSON.stringify(org),
    }),
  deleteCrmOrganization: (id: string) =>
    apiFetch<{ deleted: boolean; id: string }>(`/api/pipeline-deals/crm/organizations/${id}`, {
      method: 'DELETE',
    }),

  // Immutable Audit Ledger, SHA-256 Chain Verification & Infrastructure Readiness
  listAuditEvents: (params?: { entityType?: string; entityId?: string; eventType?: string; limit?: number }) => {
    const qs = new URLSearchParams();
    if (params?.entityType) qs.set('entityType', params.entityType);
    if (params?.entityId) qs.set('entityId', params.entityId);
    if (params?.eventType) qs.set('eventType', params.eventType);
    if (params?.limit) qs.set('limit', String(params.limit));
    const q = qs.toString();
    return apiFetch<{ events: any[]; chain: any }>(q ? `/api/audit?${q}` : '/api/audit');
  },
  verifyAuditChain: () => apiFetch<{ verified: boolean; chainedCount: number; brokenAt: string | null; latestHash: string | null }>('/api/audit/verify'),
  getInfrastructureReadiness: () => apiFetch<any>('/api/audit/readiness'),
  exportAuditCsv: async (): Promise<string> => {
    const token = getStoredToken();
    const res = await fetch(resolveApiUrl('/api/audit/export'), {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (!res.ok) throw new Error('Failed to export audit CSV');
    return res.text();
  },

  // Real Authenticated Document Vault Binary Download / Preview
  downloadDocumentVersion: async (assetId: string, versionId: string, download = false): Promise<{ blob: Blob; filename: string }> => {
    const token = getStoredToken();
    const baseUrl = resolveApiUrl(`/api/documents-vault/${assetId}/versions/${versionId}/download`);
    const url = download ? `${baseUrl}?download=1` : baseUrl;
    const res = await fetch(url, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err?.error || `Document download failed (${res.status})`);
    }
    const cd = res.headers.get('content-disposition') || '';
    const m = cd.match(/filename="([^"]+)"/i);
    const filename = m ? m[1] : `document_${versionId}.pdf`;
    const blob = await res.blob();
    return { blob, filename };
  },
};
