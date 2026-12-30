import React, { useState, useEffect } from 'react';
import {
  Database,
  Calculator,
  Upload,
  FileSignature,
  CheckSquare,
  ShieldCheck,
  LogIn,
  LogOut,
  FileText,
  CheckCircle2,
  AlertTriangle,
  Send,
  RefreshCw,
  DollarSign,
  Sliders,
  UserPlus,
  Copy,
  Trash2,
} from 'lucide-react';
import { ExecutionPage } from './ExecutionPage';
import { AdminPage } from './AdminPage';
import { WorkforceImpactPage } from './WorkforceImpactPage';
import { LenderSyndicatorDesk } from './LenderSyndicatorDesk';
import { AutomationsTemplatesPage } from './AutomationsTemplatesPage';
import { FeasibilityDeepAnalytics, FeasibilityInputs } from './FeasibilityDeepAnalytics';
import { MarketQapIntelligencePage } from './MarketQapIntelligencePage';
import { BlueprintRevisionOverlayPanel } from './BlueprintRevisionOverlayPanel';
import { ActiveView } from './Navigation';
import { EffectiveVisibilityPolicy } from '../config/roleVisibility';
import { InfoTooltip } from './InfoTooltip';
import {
  devosApi,
  loginLive,
  getStoredToken,
  getStoredUser,
  clearAuthSession,
  fileToBase64,
  DevosUser,
} from '../utils/devosApi';

const BRUCE_BASE: FeasibilityInputs = {
  n1: 29,
  n2: 11,
  sf1: 600,
  sf2: 900,
  hardPSF: 332,
  land: 1,
  sitePerUnit: 20000,
  grossFactor: 1.15,
  hardCont: 0.05,
  aePct: 0.038,
  feesPerUnit: 10500,
  feeReimb: 0,
  miscPct: 0.04,
  finPct: 0.07,
  reservePerUnit: 6428,
  devFeePct: 0.1235,
  price: 0.77,
  creditRate: 0.09,
  nonElig: 0.045,
  boost: true,
  annualCreditCap: 1500000 as number | null,
  rate: 0.0777,
  amort: 40,
  dscr: 1.17,
  defPct: 0.50,
  otherSources: 2420477,
  ami: 105600,
  ua1: 105,
  ua2: 134,
  vacancy: 0.07,
  otherIncome: 15,
  opexPerUnit: 6150,
  tax: 1000,
  taxEx: true,
  tiers: [
    { amiPct: 30, share: 0.20, isMarket: false },
    { amiPct: 50, share: 0.30, isMarket: false },
    { amiPct: 60, share: 0.50, isMarket: false },
  ],
};

function fmtUsd(n: number | undefined | null) {
  if (n === undefined || n === null || Number.isNaN(n)) return '—';
  return '$' + Math.round(n).toLocaleString();
}

export type LivePageKey =
  | 'pipeline'
  | 'feasibility'
  | 'market_qap'
  | 'vault'
  | 'exec_portfolio'
  | 'exec_project'
  | 'exec_tasks'
  | 'exec_permits'
  | 'exec_contracts'
  | 'exec_capital'
  | 'exec_messages'
  | 'exec_alerts'
  | 'exec_workforce'
  | 'lender_desk'
  | 'automations'
  | 'admin_team'
  | 'admin_super';

interface LiveBackendWorkspaceProps {
  page: LivePageKey;
  user: DevosUser | null;
  onAuthChange: (u: DevosUser | null) => void;
  refreshNonce?: number;
  onOpenNewDealModal?: () => void;
  onNavigate: (view: ActiveView) => void;
  previewRoleId?: string | null;
  onStartPreviewRole?: (policy: EffectiveVisibilityPolicy | null) => void;
}

export const LiveBackendWorkspace: React.FC<LiveBackendWorkspaceProps> = ({
  page,
  user: propUser,
  onAuthChange,
  refreshNonce = 0,
  onOpenNewDealModal,
  onNavigate,
  previewRoleId,
  onStartPreviewRole,
}) => {
  const [user, setUserState] = useState<DevosUser | null>(() => propUser || getStoredUser());
  const setUser = (u: DevosUser | null) => {
    setUserState(u);
    onAuthChange(u);
  };
  useEffect(() => {
    setUserState(propUser);
  }, [propUser]);
  const [contractsSubTab, setContractsSubTab] = useState<'contracts' | 'agreements'>('contracts');
  const [promotingId, setPromotingId] = useState<string | null>(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [authError, setAuthError] = useState('');
  const [authSuccess, setAuthSuccess] = useState('');
  const [authLoading, setAuthLoading] = useState(false);

  // Account Invite Acceptance (auto-detects ?invite=<token> in URL)
  const [authMode, setAuthMode] = useState<'login' | 'accept_invite'>(() => {
    try {
      return new URLSearchParams(window.location.search).get('invite') ? 'accept_invite' : 'login';
    } catch {
      return 'login';
    }
  });
  const [inviteTokenInput, setInviteTokenInput] = useState(() => {
    try {
      return new URLSearchParams(window.location.search).get('invite') || '';
    } catch {
      return '';
    }
  });
  const [inviteFullName, setInviteFullName] = useState('');
  const [invitePassword, setInvitePassword] = useState('');

  // Tenant Account Invitations (Tab 3)
  const [invitations, setInvitations] = useState<any[]>([]);
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState('developer');
  const [latestInviteLink, setLatestInviteLink] = useState('');

  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  // Live opportunities
  const [opportunities, setOpportunities] = useState<any[]>([]);
  const [selectedOppId, setSelectedOppId] = useState<string>('');

  // Tab 1: Feasibility Studio + Live Parcel & Entitlement Lookup (QCT/DDA/FEMA/OZ)
  const [uwInputs, setUwInputs] = useState(BRUCE_BASE);
  const [uwResults, setUwResults] = useState<any>(null);
  const [calcLoading, setCalcLoading] = useState(false);
  const [parcelAddress, setParcelAddress] = useState('800 N Bruce St, Las Vegas, NV 89101');
  const [parcelResult, setParcelResult] = useState<any>(null);
  const [parcelLoading, setParcelLoading] = useState(false);

  // Tab 2: Smart Intake & Revision-Controlled Blueprint Vault + Side-by-Side Document Reviewer
  const [oppDocs, setOppDocs] = useState<any[]>([]);
  const [intakeItems, setIntakeItems] = useState<any[]>([]);
  const [reviewItem, setReviewItem] = useState<any | null>(null);
  const [reviewForm, setReviewForm] = useState({
    title: '',
    category: 'BLUEPRINT',
    discipline: 'ARCHITECTURAL',
    sheetNumber: '',
    revisionLabel: 'Rev 1',
    revisionNotes: '',
  });
  const [vaultSubTab, setVaultSubTab] = useState<'vault' | 'overlay'>('vault');
  const [vaultProjects, setVaultProjects] = useState<any[]>([]);
  const [vaultProjectId, setVaultProjectId] = useState<string>('');
  useEffect(() => {
    if (page !== 'vault' || !getStoredToken()) return;
    devosApi
      .listProjects()
      .then((list) => {
        const arr = Array.isArray(list) ? list : [];
        setVaultProjects(arr);
        if (arr[0] && !vaultProjectId) setVaultProjectId(arr[0].id);
      })
      .catch(() => {});
  }, [page]);
  const [vaultFilter, setVaultFilter] = useState<
    | 'ALL'
    | 'PLANS'
    | 'CONTRACTS'
    | 'PERMITS'
    | 'DILIGENCE'
    | 'FINANCING'
    | 'DRAWS'
    | 'CLOSING'
    | 'COMPLIANCE'
  >('ALL');
  const [expandedAssetId, setExpandedAssetId] = useState<string | null>(null);
  const [assetVersions, setAssetVersions] = useState<Record<string, any[]>>({});
  const [dragOver, setDragOver] = useState(false);
  const [uploading, setUploading] = useState(false);

  // Tab 3: Onboarding & Multi-Party Agreements
  const [templates, setTemplates] = useState<any[]>([]);
  const [parties, setParties] = useState<any[]>([]);
  const [partnerName, setPartnerName] = useState('A Solution Group CDC');
  const [partnerEmail, setPartnerEmail] = useState('partner@asolutiongroup.org');
  const [partnerRole, setPartnerRole] = useState('Sponsor / Nonprofit Partner');
  const [feeSplit, setFeeSplit] = useState('80/20');
  const [activeAgreement, setActiveAgreement] = useState<{ agreement: any; signatures: any[] } | null>(null);

  // Tab 4: 30-Party Obligations
  const [oblTemplates, setOblTemplates] = useState<any[]>([]);
  const [portfolioObligations, setPortfolioObligations] = useState<any[]>([]);

  const isConnected = Boolean(user && getStoredToken());

  const refreshLiveData = async () => {
    if (!getStoredToken()) return;
    try {
      const [oppRes, tplRes, oblTplRes, portOblRes, invRes] = await Promise.all([
        devosApi.listOpportunities(),
        devosApi.listAgreementTemplates(),
        devosApi.listObligationTemplates(),
        devosApi.listPortfolioObligations(),
        devosApi.listInvitations().catch(() => ({ invitations: [] })),
      ]);
      const opps = oppRes.opportunities || [];
      setOpportunities(opps);
      const nextOppId = selectedOppId || (opps[0] && opps[0].id) || '';
      setSelectedOppId(nextOppId);
      setTemplates(tplRes.templates || []);
      setOblTemplates(oblTplRes.templates || []);
      setPortfolioObligations(portOblRes.obligations || []);
      setInvitations(invRes.invitations || []);

      if (nextOppId) {
        const [docsRes, intakeRes, partiesRes] = await Promise.all([
          devosApi.listOpportunityDocuments(nextOppId),
          devosApi.listOpportunityIntake(nextOppId),
          devosApi.listParties(nextOppId),
        ]);
        setOppDocs(docsRes.documents || []);
        setIntakeItems(intakeRes.items || []);
        setParties(partiesRes.parties || []);
      }
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to sync with PostgreSQL backend');
    }
  };

  useEffect(() => {
    if (isConnected) {
      refreshLiveData();
      runLiveCalculation(BRUCE_BASE);
    }
  }, [isConnected, refreshNonce]);

  const handleLookupParcel = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!parcelAddress.trim()) return;
    setParcelLoading(true);
    setErrorMsg('');
    try {
      const res = await devosApi.lookupParcel(parcelAddress.trim());
      setParcelResult(res);
      if (!res?.found) {
        setErrorMsg(res?.error || 'Could not locate parcel address.');
      } else {
        setStatusMsg(`Entitlement check complete for ${res.matchedAddress}`);
      }
    } catch (err: any) {
      setErrorMsg(err.message || 'Parcel entitlement lookup failed');
    } finally {
      setParcelLoading(false);
    }
  };

  const handleExportProformaCsv = () => {
    if (!uwResults) return;
    const rows = [
      ['Metric', 'Value', 'Notes'],
      ['1BR Units', uwInputs.n1, 'Input'],
      ['2BR Units', uwInputs.n2, 'Input'],
      ['Total Units', uwResults.units, 'Calculated'],
      ['Hard Cost ($/GSF)', uwInputs.hardPSF, 'Input'],
      ['LIHTC Credit Rate', uwInputs.creditRate, uwInputs.boost ? '130% QCT/DDA Boost Applied' : '100% Standard Basis'],
      ['Credit Price ($)', uwInputs.price, 'Input'],
      ['Perm Loan Rate', uwInputs.rate, `${uwInputs.amort} yr amort / ${uwInputs.dscr}x DSCR`],
      ['Total Development Cost (TDC)', Math.round(uwResults.tdc), `${Math.round(uwResults.tdcPerUnit)} / unit`],
      ['Developer Fee', Math.round(uwResults.devFee), uwResults.devFeeWithin15Cap ? 'Within 15% Cap' : 'Exceeds 15% Cap'],
      ['Gross Potential Rent (GPR)', Math.round(uwResults.gpr), 'Annual'],
      ['Operating Expenses', Math.round(uwResults.opex), 'Annual'],
      ['Net Operating Income (NOI)', Math.round(uwResults.noi), 'Annual'],
      ['Permanent Loan', Math.round(uwResults.debt), 'Sized via Target DSCR'],
      ['LIHTC Equity', Math.round(uwResults.equity), `Annual Credits: ${Math.round(uwResults.credits)}`],
      ['50% Deferred Developer Fee Cap', Math.round(uwResults.defCap), 'Max Deferral'],
      ['Funding Gap After Fee Deferral', Math.round(uwResults.gapAfter), uwResults.gapAfter <= 0 ? 'PENCILS' : 'NEEDS GAP FUNDS'],
      ['25% Bond Test Minimum', Math.round(uwResults.bondTest25Min), `30% Cap: ${Math.round(uwResults.bondCap30Max)}`],
    ];
    const csv = rows.map((r) => r.map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `DealCycle_LIHTC_ProForma_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    setStatusMsg('Pro Forma exported to Excel-ready CSV.');
  };

  const openDocumentReviewer = (item: any) => {
    setReviewItem(item);
    setReviewForm({
      title: item.target_asset_title || item.filename?.replace(/\.[^.]+$/, '') || 'Untitled Document',
      category: item.suggested_category || 'GENERAL',
      discipline: item.suggested_discipline || 'GENERAL',
      sheetNumber: item.suggested_sheet_number || '',
      revisionLabel: item.suggested_revision_label || 'Rev 1',
      revisionNotes: item.classification_reason || '',
    });
  };

  const handleSaveReviewedIntake = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewItem) return;
    setErrorMsg('');
    try {
      await devosApi.confirmIntakeItem(reviewItem.id, {
        title: reviewForm.title.trim() || reviewItem.filename,
        category: reviewForm.category,
        discipline: reviewForm.discipline,
        sheetNumber: reviewForm.sheetNumber.trim() || undefined,
        revisionLabel: reviewForm.revisionLabel.trim() || 'Rev 1',
        revisionNotes: reviewForm.revisionNotes.trim() || undefined,
        targetAssetId: reviewItem.suggested_target_asset_id || undefined,
        linkObligationId: reviewItem.suggested_obligation_id || undefined,
      });
      setReviewItem(null);
      await refreshLiveData();
      setStatusMsg(`Verified & committed "${reviewForm.title}" to the Document Vault with your corrected metadata.`);
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to confirm reviewed document');
    }
  };

  const handlePromoteOpportunity = async (opp: any) => {
    setPromotingId(opp.id);
    setErrorMsg('');
    setStatusMsg('');
    try {
      const created = await devosApi.createProject({
        name: opp.name,
        location: opp.location || 'Las Vegas, NV',
        units: Number(opp.units || 150),
        totalBudget: Number(opp.totalBudget || opp.tdc || 42000000),
        phase: 'predevelopment',
      });
      setStatusMsg(`"${opp.name}" promoted to Active Execution Project (${created?.id || 'saved'}).`);
      onNavigate('exec_portfolio');
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to promote deal to Active Project');
    } finally {
      setPromotingId(null);
    }
  };

  useEffect(() => {
    if (!isConnected || !selectedOppId) return;
    (async () => {
      try {
        const [docsRes, intakeRes, partiesRes] = await Promise.all([
          devosApi.listOpportunityDocuments(selectedOppId),
          devosApi.listOpportunityIntake(selectedOppId),
          devosApi.listParties(selectedOppId),
        ]);
        setOppDocs(docsRes.documents || []);
        setIntakeItems(intakeRes.items || []);
        setParties(partiesRes.parties || []);
      } catch {
        // ignore
      }
    })();
  }, [selectedOppId]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setAuthSuccess('');
    setAuthLoading(true);
    try {
      const res = await loginLive(email, password);
      setUser(res.user);
      setStatusMsg('Connected to live PostgreSQL backend.');
    } catch (err: any) {
      setAuthError(err.message || 'Login failed');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleAcceptInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setAuthSuccess('');
    setAuthLoading(true);
    try {
      await devosApi.acceptInvitation(inviteTokenInput.trim(), invitePassword, inviteFullName.trim());
      setAuthSuccess('Account created and linked to this workspace! You can now sign in with your invited email and password.');
      setAuthMode('login');
      setInvitePassword('');
    } catch (err: any) {
      setAuthError(err.message || 'Could not accept invitation');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleCreateAccountInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inviteEmail.trim()) return;
    setErrorMsg('');
    setStatusMsg('');
    try {
      const res = await devosApi.createInvitation(inviteEmail.trim(), inviteRole);
      const link = `${window.location.origin}/?invite=${encodeURIComponent(res.token)}`;
      setLatestInviteLink(link);
      setInviteEmail('');
      const invRes = await devosApi.listInvitations().catch(() => ({ invitations: [] }));
      setInvitations(invRes.invitations || []);
      setStatusMsg(`Account invite created for ${res.email} (${res.roleId}). Share the link below so they can create their account.`);
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to create account invite');
    }
  };

  const handleLogout = () => {
    clearAuthSession();
    setUser(null);
    setUwResults(null);
    setOpportunities([]);
  };

  const runLiveCalculation = async (inputs = uwInputs) => {
    setCalcLoading(true);
    setErrorMsg('');
    try {
      const res = await devosApi.calculateFeasibility(inputs);
      setUwResults(res.results);
    } catch (err: any) {
      setErrorMsg(err.message || 'Calculation failed');
    } finally {
      setCalcLoading(false);
    }
  };

  const handleDropFiles = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0 || !selectedOppId) return;
    setUploading(true);
    setErrorMsg('');
    setStatusMsg('');
    try {
      const files = Array.from(fileList);
      for (const file of files) {
        const contentBase64 = await fileToBase64(file);
        await devosApi.dropIntakeFile(selectedOppId, {
          filename: file.name,
          mimeType: file.type || 'application/pdf',
          contentBase64,
          sourceChannel: 'DROPZONE',
        });
      }
      const intakeRes = await devosApi.listOpportunityIntake(selectedOppId);
      setIntakeItems(intakeRes.items || []);
      setStatusMsg(`Queued ${files.length} file${files.length === 1 ? '' : 's'} for 1-click confirmation.`);
    } catch (err: any) {
      setErrorMsg(err.message || 'Smart intake drop failed');
    } finally {
      setUploading(false);
    }
  };

  const handleConfirmIntake = async (item: any, markObligationReceived: boolean) => {
    setErrorMsg('');
    setStatusMsg('');
    try {
      const res = await devosApi.confirmIntakeItem(item.id, {
        markObligationReceived,
      });
      const [docsRes, intakeRes, portOblRes] = await Promise.all([
        devosApi.listOpportunityDocuments(selectedOppId),
        devosApi.listOpportunityIntake(selectedOppId),
        devosApi.listPortfolioObligations(),
      ]);
      setOppDocs(docsRes.documents || []);
      setIntakeItems(intakeRes.items || []);
      setPortfolioObligations(portOblRes.obligations || []);
      if (expandedAssetId === res.asset.id) {
        const det = await devosApi.getDocumentAsset(res.asset.id);
        setAssetVersions((prev) => ({ ...prev, [res.asset.id]: det.versions || [] }));
      }
      setStatusMsg(
        `Confirmed "${res.asset.title}" (${res.asset.current_revision_label || 'Rev 1'}) into Vault` +
          (res.updatedObligation ? ` · Obligation marked RECEIVED.` : '.')
      );
    } catch (err: any) {
      setErrorMsg(err.message || 'Confirmation failed');
    }
  };

  const handleRejectIntake = async (itemId: string) => {
    setErrorMsg('');
    try {
      await devosApi.rejectIntakeItem(itemId, 'Dismissed from intake queue');
      const intakeRes = await devosApi.listOpportunityIntake(selectedOppId);
      setIntakeItems(intakeRes.items || []);
      setStatusMsg('Intake item dismissed and logged.');
    } catch (err: any) {
      setErrorMsg(err.message || 'Dismiss failed');
    }
  };

  const handleToggleHistory = async (assetId: string) => {
    if (expandedAssetId === assetId) {
      setExpandedAssetId(null);
      return;
    }
    setExpandedAssetId(assetId);
    try {
      const det = await devosApi.getDocumentAsset(assetId);
      setAssetVersions((prev) => ({ ...prev, [assetId]: det.versions || [] }));
    } catch {
      // ignore
    }
  };

  const handleGenerateAndSendAgreement = async () => {
    if (!selectedOppId || templates.length === 0) return;
    setErrorMsg('');
    setStatusMsg('');
    try {
      // Ensure partner + internal lead are onboarded on this deal
      const p1 = await devosApi.addParty(selectedOppId, {
        partyRole: partnerRole,
        signerName: partnerName,
        signerEmail: partnerEmail,
        accessLevel: 'EXTERNAL_PENDING_NDA',
      });
      const p2 = await devosApi.addParty(selectedOppId, {
        partyRole: 'Lead Developer',
        userId: user?.id,
        signerName: user?.name || 'Lead Developer',
        signerEmail: user?.email || 'development@dealcycle.co',
        accessLevel: 'INTERNAL_TEAM',
      });

      const oppName = opportunities.find((o) => o.id === selectedOppId)?.name || 'Development Deal';
      const created = await devosApi.createDealAgreement(selectedOppId, {
        templateId: templates[0].id,
        title: `${oppName} — Onboarding & Mutual NDA`,
        variables: {
          dealName: oppName,
          developerName: 'KG Development Group',
          partnerName,
          feeSplitPct: feeSplit,
        },
        partyIds: [p1.party.id, p2.party.id],
      });

      const sent = await devosApi.sendAgreement(created.agreement.id, 'Issued via DeveloperOS Live Portal');
      setActiveAgreement({ agreement: sent.agreement, signatures: created.signatures });
      setStatusMsg('Tailored multi-party agreement generated, hashed, and SENT for portal signature.');
      const partiesRes = await devosApi.listParties(selectedOppId);
      setParties(partiesRes.parties || []);
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to generate agreement');
    }
  };

  const handleSignParty = async (sig: any) => {
    if (!activeAgreement) return;
    setErrorMsg('');
    try {
      const res = await devosApi.signAgreement(activeAgreement.agreement.id, {
        signatureId: sig.id,
        typedName: sig.signer_name,
        consentAccepted: true,
      });
      setActiveAgreement({ agreement: res.agreement, signatures: res.signatures });
      setStatusMsg(`Signed by ${sig.signer_name} · Agreement status: ${res.agreement.status}`);
      const partiesRes = await devosApi.listParties(selectedOppId);
      setParties(partiesRes.parties || []);
    } catch (err: any) {
      setErrorMsg(err.message || 'Signing failed');
    }
  };

  const handleAttachObligation = async (tpl: any) => {
    if (!selectedOppId) return;
    setErrorMsg('');
    try {
      await devosApi.createDealObligation(selectedOppId, {
        templateId: tpl.id,
        partyType: tpl.party_type,
        partyName: tpl.party_type,
        deliverable: tpl.deliverable,
        neededByStage: tpl.needed_by_stage,
        blocksStage: tpl.blocks_stage,
        validityDays: tpl.validity_days,
      });
      setStatusMsg(`Added gate-blocking obligation "${tpl.party_type}" (blocks ${tpl.blocks_stage || 'next gate'}).`);
      const portRes = await devosApi.listPortfolioObligations();
      setPortfolioObligations(portRes.obligations || []);
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to add obligation');
    }
  };

  const handleObligationAction = async (oblId: string, action: 'RECEIVED' | 'ACCEPTED' | 'WAIVE') => {
    setErrorMsg('');
    try {
      if (action === 'WAIVE') {
        await devosApi.waiveObligation(oblId, 'Authorized waiver via Live Studio');
      } else {
        await devosApi.updateObligationStatus(oblId, { status: action, reviewNotes: `Updated to ${action}` });
      }
      setStatusMsg(`Obligation updated to ${action}.`);
      const portRes = await devosApi.listPortfolioObligations();
      setPortfolioObligations(portRes.obligations || []);
    } catch (err: any) {
      setErrorMsg(err.message || 'Obligation update failed');
    }
  };

  if (!isConnected && false) {
    return (
      <div className="max-w-lg mx-auto bg-slate-900 border border-slate-800 rounded-2xl p-6 sm:p-8 space-y-5">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 flex items-center justify-center">
              <Database className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-white">
                {authMode === 'login' ? 'Sign In to Live Workspace' : 'Accept Account Invite'}
              </h2>
              <p className="text-xs text-slate-400">PostgreSQL 18.4 · Multi-Tenant RBAC · 248 Verified Tests</p>
            </div>
          </div>
        </div>

        <div className="flex gap-2 text-xs">
          <button
            type="button"
            onClick={() => { setAuthMode('login'); setAuthError(''); }}
            className={`flex-1 py-2 rounded-lg font-semibold cursor-pointer ${
              authMode === 'login'
                ? 'bg-emerald-400 text-slate-950'
                : 'bg-slate-950 border border-slate-800 text-slate-300'
            }`}
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => { setAuthMode('accept_invite'); setAuthError(''); }}
            className={`flex-1 py-2 rounded-lg font-semibold cursor-pointer ${
              authMode === 'accept_invite'
                ? 'bg-emerald-400 text-slate-950'
                : 'bg-slate-950 border border-slate-800 text-slate-300'
            }`}
          >
            Have an Invite Code?
          </button>
        </div>

        {authSuccess && (
          <div className="p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs">
            {authSuccess}
          </div>
        )}

        {authError && (
          <div className="p-3 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs">
            {authError}
          </div>
        )}

        {authMode === 'login' ? (
          <form onSubmit={handleLogin} className="space-y-3 text-xs">
            <div>
              <label className="block text-slate-400 mb-1">Account Email</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-200"
              />
            </div>
            <div>
              <label className="block text-slate-400 mb-1">Password</label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-200"
              />
            </div>
            <button
              type="submit"
              disabled={authLoading}
              className="w-full py-2.5 bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-bold rounded-lg flex items-center justify-center gap-2 cursor-pointer"
            >
              <LogIn className="w-4 h-4" />
              <span>{authLoading ? 'Connecting...' : 'Sign In to Live Workspace'}</span>
            </button>
          </form>
        ) : (
          <form onSubmit={handleAcceptInvite} className="space-y-3 text-xs">
            <p className="text-slate-400">
              Enter your invite code (or open your invite link) to create your personal login tied directly to the inviting organization.
            </p>
            <div>
              <label className="block text-slate-400 mb-1">Invite Token</label>
              <input
                type="text"
                required
                placeholder="Paste invite token from your link"
                value={inviteTokenInput}
                onChange={(e) => setInviteTokenInput(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-200 font-mono"
              />
            </div>
            <div>
              <label className="block text-slate-400 mb-1">Your Full Name</label>
              <input
                type="text"
                required
                placeholder="e.g., Jordan Ellis"
                value={inviteFullName}
                onChange={(e) => setInviteFullName(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-200"
              />
            </div>
            <div>
              <label className="block text-slate-400 mb-1">Choose Password (min 8 characters)</label>
              <input
                type="password"
                required
                minLength={8}
                placeholder="Create a secure password"
                value={invitePassword}
                onChange={(e) => setInvitePassword(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-200"
              />
            </div>
            <button
              type="submit"
              disabled={authLoading}
              className="w-full py-2.5 bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-bold rounded-lg flex items-center justify-center gap-2 cursor-pointer"
            >
              <UserPlus className="w-4 h-4" />
              <span>{authLoading ? 'Creating Account...' : 'Create Account & Join Organization'}</span>
            </button>
          </form>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {statusMsg && (
        <div className="p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{statusMsg}</span>
          </div>
          <button onClick={() => setStatusMsg('')} className="text-emerald-400/70 hover:text-emerald-200 cursor-pointer text-[11px]">Dismiss</button>
        </div>
      )}
      {errorMsg && (
        <div className="p-3 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
          <button onClick={() => setErrorMsg('')} className="text-rose-400/70 hover:text-rose-200 cursor-pointer text-[11px]">Dismiss</button>
        </div>
      )}

      {/* LIVE DEAL PIPELINE (100% PostgreSQL Opportunities + Promote to Active Project) */}
      {page === 'pipeline' && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-2xl font-bold text-white tracking-tight">Deal Pipeline</h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Live pre-development opportunities in PostgreSQL — underwrite in Feasibility or promote directly into Active Execution
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={() => {
                  const link = `${window.location.origin}/?portal=intake`;
                  navigator.clipboard?.writeText(link);
                  setStatusMsg(`Public Intake link copied: ${link} — share with external brokers, landowners, or partners.`);
                }}
                className="px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 hover:border-emerald-500/40 text-slate-200 text-xs font-medium flex items-center gap-1.5 cursor-pointer"
                title="Copy the public front-door submission link to share externally"
              >
                <Copy className="w-3.5 h-3.5 text-emerald-400" /> Copy Public Intake Link
              </button>
              <button
                onClick={refreshLiveData}
                className="p-2 rounded-lg bg-slate-900 border border-slate-800 hover:border-slate-700 text-slate-300 cursor-pointer"
                title="Refresh pipeline"
              >
                <RefreshCw className="w-3.5 h-3.5" />
              </button>
              {onOpenNewDealModal && (
                <button
                  onClick={onOpenNewDealModal}
                  className="px-3.5 py-2 rounded-lg bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-bold text-xs cursor-pointer"
                >
                  + New Deal
                </button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
              <div className="text-3xl font-bold font-mono text-white">{opportunities.length}</div>
              <div className="text-[10px] uppercase tracking-wider text-slate-400 mt-1">Pre-Dev Deals</div>
            </div>
            <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
              <div className="text-3xl font-bold font-mono text-emerald-400">
                {opportunities.filter((o) => String(o.stage || '').includes('underwriting')).length}
              </div>
              <div className="text-[10px] uppercase tracking-wider text-slate-400 mt-1">In Underwriting</div>
            </div>
            <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
              <div className="text-3xl font-bold font-mono text-amber-300">{portfolioObligations.length}</div>
              <div className="text-[10px] uppercase tracking-wider text-slate-400 mt-1">30-Party Obligations</div>
            </div>
            <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
              <div className="text-3xl font-bold font-mono text-sky-300">{oppDocs.length}</div>
              <div className="text-[10px] uppercase tracking-wider text-slate-400 mt-1">Active Deal Docs</div>
            </div>
          </div>

          {opportunities.length === 0 ? (
            <div className="bg-slate-900 border border-slate-800 rounded-xl p-8 text-center text-xs text-slate-400 space-y-3">
              <div>No pre-development opportunities in PostgreSQL yet.</div>
              {onOpenNewDealModal && (
                <button
                  onClick={onOpenNewDealModal}
                  className="px-4 py-2 rounded-lg bg-emerald-400 text-slate-950 font-bold cursor-pointer"
                >
                  + Create First Deal
                </button>
              )}
            </div>
          ) : (
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {opportunities.map((opp) => {
                const isSelected = opp.id === selectedOppId;
                return (
                  <div
                    key={opp.id}
                    className={`bg-slate-900 border rounded-xl overflow-hidden flex flex-col justify-between transition-colors ${
                      isSelected ? 'border-emerald-500/50' : 'border-slate-800 hover:border-slate-700'
                    }`}
                  >
                    <div className="h-1 w-full bg-emerald-400" />
                    <div className="p-5 space-y-3 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="font-bold text-white text-base leading-snug">{opp.name}</div>
                          <div className="text-[11px] font-mono text-slate-400 mt-0.5">
                            {opp.code || opp.id.slice(0, 12)} · {opp.source_type || opp.sourceType || 'Direct'}
                          </div>
                        </div>
                        <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 shrink-0">
                          {String(opp.stage || 'intake').replace(/_/g, ' ')}
                        </span>
                      </div>
                      {opp.description && (
                        <p className="text-xs text-slate-400 line-clamp-2">{opp.description}</p>
                      )}
                    </div>
                    <div className="px-5 py-3 bg-slate-950/60 border-t border-slate-800/80 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                      <div className="flex items-center gap-1.5">
                        <button
                          onClick={() => {
                            setSelectedOppId(opp.id);
                            onNavigate('feasibility');
                          }}
                          className="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 font-medium cursor-pointer"
                        >
                          Feasibility
                        </button>
                        <button
                          onClick={() => {
                            setSelectedOppId(opp.id);
                            onNavigate('exec_documents');
                          }}
                          className="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 font-medium cursor-pointer"
                        >
                          Docs
                        </button>
                        <button
                          onClick={async () => {
                            if (!window.confirm(`Delete pre-dev deal "${opp.name}" permanently from PostgreSQL?`)) return;
                            setErrorMsg('');
                            try {
                              await devosApi.deleteOpportunity(opp.id);
                              setStatusMsg(`Deleted deal "${opp.name}".`);
                              await refreshLiveData();
                            } catch (err: any) {
                              setErrorMsg(err?.message || 'Failed to delete deal');
                            }
                          }}
                          className="p-1.5 rounded bg-slate-900 hover:bg-rose-500/20 border border-slate-800 hover:border-rose-500/40 text-slate-400 hover:text-rose-300 cursor-pointer"
                          title="Delete deal"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <button
                        disabled={promotingId === opp.id}
                        onClick={() => handlePromoteOpportunity(opp)}
                        className="px-2.5 py-1 rounded bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-bold cursor-pointer disabled:opacity-50"
                      >
                        {promotingId === opp.id ? 'Promoting...' : 'Promote to Project →'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* UNIFIED CONTRACTS & PRE-DEV AGREEMENTS HUB */}
      {page === 'exec_contracts' && (
        <div className="flex items-center gap-2 border-b border-slate-800 pb-3">
          <button
            onClick={() => setContractsSubTab('contracts')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
              contractsSubTab === 'contracts'
                ? 'bg-emerald-400 text-slate-950'
                : 'bg-slate-900 border border-slate-800 text-slate-300 hover:text-white'
            }`}
          >
            Active Project Contracts
          </button>
          <button
            onClick={() => setContractsSubTab('agreements')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
              contractsSubTab === 'agreements'
                ? 'bg-emerald-400 text-slate-950'
                : 'bg-slate-900 border border-slate-800 text-slate-300 hover:text-white'
            }`}
          >
            Pre-Dev Agreements &amp; 30-Party Obligations ({portfolioObligations.length})
          </button>
        </div>
      )}

      {/* DEDICATED AUTOMATIONS, VENDOR INVOICES & STARTER TEMPLATES HUB */}
      {page === 'automations' && (
        <AutomationsTemplatesPage
          onStatus={(msg) => setStatusMsg(msg)}
          onError={(msg) => setErrorMsg(msg)}
        />
      )}

      {/* DEDICATED LENDER, SYNDICATOR & CPA REVIEW DESK */}
      {page === 'lender_desk' && (
        <LenderSyndicatorDesk
          onStatus={(msg) => setStatusMsg(msg)}
          onError={(msg) => setErrorMsg(msg)}
        />
      )}

      {/* OPTIONAL WORKFORCE & CDC IMPACT MODULE (3-Record Firewall + 7 Gates) */}
      {page === 'exec_workforce' && (
        <WorkforceImpactPage
          onStatus={(msg) => setStatusMsg(msg)}
          onError={(msg) => setErrorMsg(msg)}
        />
      )}

      {/* EXECUTION FULL-PAGE SCREENS */}
      {page.startsWith('exec_') && page !== 'exec_workforce' && !(page === 'exec_contracts' && contractsSubTab === 'agreements') && (
        <ExecutionPage
          page={page.replace('exec_', '') as any}
          user={user}
          onNavigate={onNavigate}
          onStatus={(msg) => setStatusMsg(msg)}
          onError={(msg) => setErrorMsg(msg)}
        />
      )}

      {/* DEDICATED MARKET & QAP INTELLIGENCE PAGE */}
      {page === 'market_qap' && (
        <MarketQapIntelligencePage
          onStatus={(msg) => setStatusMsg(msg)}
          onError={(msg) => setErrorMsg(msg)}
        />
      )}

      {/* ADMIN FULL-PAGE SCREENS */}
      {(page === 'admin_team' || page === 'admin_super') && (
        <AdminPage
          page={page === 'admin_team' ? 'team' : 'super'}
          previewRoleId={previewRoleId}
          onStartPreviewRole={onStartPreviewRole}
          onStatus={(msg) => setStatusMsg(msg)}
          onError={(msg) => setErrorMsg(msg)}
        />
      )}

      {/* FEASIBILITY STUDIO */}
      {page === 'feasibility' && (
        <div className="grid lg:grid-cols-12 gap-5">
          <div className="lg:col-span-5 bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5">
                <h3 className="text-sm font-bold text-white">Deterministic LIHTC Inputs</h3>
                <InfoTooltip
                  title="LIHTC Feasibility & Pencil Test"
                  content="Enter unit count, hard construction cost per square foot, tax credit pricing (4% bond or 9% competitive), and permanent debt terms. DealCycle computes Total Development Cost (TDC), Equity, Debt, and tells you whether the project PENCILS or needs gap funding."
                  badge="Underwriting"
                  position="bottom-right"
                />
              </div>
              <div className="flex gap-1.5">
                <button
                  onClick={() => { setUwInputs(BRUCE_BASE); runLiveCalculation(BRUCE_BASE); }}
                  className="px-2 py-1 text-[10px] rounded bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
                >
                  204u 4% Base
                </button>
                <button
                  onClick={() => {
                    const p = { ...BRUCE_BASE, boost: true };
                    setUwInputs(p);
                    runLiveCalculation(p);
                  }}
                  className="px-2 py-1 text-[10px] rounded bg-slate-800 hover:bg-slate-700 text-emerald-300 cursor-pointer"
                >
                  +130% Boost
                </button>
                <button
                  onClick={() => {
                    const p = { ...BRUCE_BASE, n1: 45, n2: 39, creditRate: 0.09, price: 0.88, annualCreditCap: 1500000 };
                    setUwInputs(p);
                    runLiveCalculation(p);
                  }}
                  className="px-2 py-1 text-[10px] rounded bg-slate-800 hover:bg-slate-700 text-amber-300 cursor-pointer"
                >
                  84u 9% Cap
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              {[
                ['1BR Units', 'n1', 1],
                ['2BR Units', 'n2', 1],
                ['Hard Cost ($/GSF)', 'hardPSF', 5],
                ['Credit Price ($)', 'price', 0.01],
                ['Credit Rate (0.04 / 0.09)', 'creditRate', 0.01],
                ['Perm Loan Rate (0.06)', 'rate', 0.0025],
                ['DSCR Target', 'dscr', 0.05],
                ['Dev Fee % (0.15)', 'devFeePct', 0.01],
              ].map(([label, key, step]) => (
                <div key={key as string}>
                  <label className="block text-slate-400 mb-1">{label}</label>
                  <input
                    type="number"
                    step={step as number}
                    value={(uwInputs as any)[key as string]}
                    onChange={(e) =>
                      setUwInputs((prev) => ({ ...prev, [key as string]: parseFloat(e.target.value) || 0 }))
                    }
                    className="w-full bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1.5 text-slate-200 font-mono"
                  />
                </div>
              ))}
            </div>

            <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={uwInputs.boost}
                onChange={(e) => setUwInputs((prev) => ({ ...prev, boost: e.target.checked }))}
              />
              <span>130% QCT / DDA Basis Boost</span>
            </label>

            <button
              onClick={() => runLiveCalculation(uwInputs)}
              disabled={calcLoading}
              className="w-full py-2.5 bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-bold rounded-lg text-xs cursor-pointer"
            >
              {calcLoading ? 'Calculating on PostgreSQL Server...' : 'Run Deterministic Calculation'}
            </button>
          </div>

          <div className="lg:col-span-7 bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-white">Pencil Test &amp; Underwriting Readout</h3>
              <div className="flex items-center gap-2">
                {uwResults && (
                  <button
                    onClick={handleExportProformaCsv}
                    className="px-2.5 py-1 rounded-lg bg-slate-950 hover:bg-slate-800 border border-slate-700 text-slate-200 text-[11px] font-medium cursor-pointer"
                    title="Download Pro Forma summary as CSV"
                  >
                    Export CSV
                  </button>
                )}
                {uwResults && (() => {
                const gapAfter = Number(uwResults.gapAfter || 0);
                const SOFT_FUND_BENCHMARK = 4300000;
                const verdict =
                  gapAfter <= 0
                    ? { label: 'PENCILS', cls: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40' }
                    : gapAfter <= SOFT_FUND_BENCHMARK
                    ? { label: 'NEEDS GAP FUNDS', cls: 'bg-amber-500/20 text-amber-300 border-amber-500/40' }
                    : { label: 'DOES NOT PENCIL', cls: 'bg-rose-500/20 text-rose-300 border-rose-500/40' };
                return (
                  <span className={`px-3 py-1 rounded-full text-xs font-bold border ${verdict.cls}`}>
                    {verdict.label}
                  </span>
                );
              })()}
              </div>
            </div>

            {uwResults ? (() => {
              const gapAfter = Number(uwResults.gapAfter || 0);
              const rawGap = Number(uwResults.gap || 0);
              const SOFT_FUND_BENCHMARK = 4300000;
              const gapPerUnit = uwResults.units ? gapAfter / uwResults.units : 0;
              const defPctUsed = Number(uwInputs.defPct ?? 0.5);
              // Estimate 15-yr cumulative cash flow available to repay Deferred Developer Fee (IRS IRC §42 test)
              const estAnnualDs = uwResults.noi && uwInputs.dscr ? uwResults.noi / Math.max(1.05, Number(uwInputs.dscr)) : 0;
              let est15YrCashFlow = 0;
              for (let yr = 1; yr <= 15; yr++) {
                const yrEgi = Number(uwResults.egi || 0) * Math.pow(1.02, yr - 1);
                const yrOpex = Number(uwResults.opex || 0) * Math.pow(1.03, yr - 1);
                const lpFee = 5100 * Math.pow(1.03, yr - 1);
                est15YrCashFlow += Math.max(0, yrEgi - yrOpex - estAnnualDs - lpFee);
              }
              const ddfNeededToClose = Math.max(0, rawGap);
              const ddfRepayable15Yr = ddfNeededToClose <= est15YrCashFlow;
              const fullTargetDdfRepayable = Number(uwResults.defCap || 0) <= est15YrCashFlow;
              const verdictBox =
                gapAfter <= 0
                  ? {
                      cls: 'bg-emerald-500/10 border-emerald-500/30 text-emerald-200',
                      title: 'This deal pencils on current numbers.',
                      detail: `Sources cover 100% of Total Development Cost (${fmtUsd(uwResults.tdc)}) with ${fmtUsd(Math.abs(gapAfter))} cushion after ${Math.round(defPctUsed * 100)}% fee deferral (${fmtUsd(uwResults.defCap)}).${!fullTargetDdfRepayable ? ` Note: Est. 15-yr cash flow (${fmtUsd(est15YrCashFlow)}) caps IRS-repayable deferred fee below ${fmtUsd(uwResults.defCap)}.` : ''}`,
                    }
                  : gapAfter <= SOFT_FUND_BENCHMARK
                  ? {
                      cls: 'bg-amber-500/10 border-amber-500/30 text-amber-200',
                      title: `Needs ${fmtUsd(gapAfter)} in additional soft / gap funding (${fmtUsd(gapPerUnit)}/unit).`,
                      detail: `Within typical public gap-funding capacity ($4.3M benchmark) after ${Math.round(defPctUsed * 100)}% developer-fee deferral (${fmtUsd(uwResults.defCap)}).`,
                    }
                  : {
                      cls: 'bg-rose-500/10 border-rose-500/30 text-rose-200',
                      title: `Does not pencil on current numbers — ${fmtUsd(gapAfter)} shortfall (${fmtUsd(gapPerUnit)}/unit).`,
                      detail: `Shortfall after ${Math.round(defPctUsed * 100)}% developer-fee deferral (${fmtUsd(uwResults.defCap)}) exceeds typical $4.3M soft-fund capacity. Test 130% boost, higher credit price, lower perm rate, or a 9% phase.`,
                    };

              return (
                <>
                  <div className={`rounded-xl border p-3.5 text-xs ${verdictBox.cls}`}>
                    <div className="font-bold text-sm">{verdictBox.title}</div>
                    <div className="opacity-90 mt-1">{verdictBox.detail}</div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
                    {[
                      ['Total Development Cost', fmtUsd(uwResults.tdc), `${fmtUsd(uwResults.tdcPerUnit)} / unit`, 'text-white'],
                      ['Developer Fee (15% Cap)', fmtUsd(uwResults.devFee), uwResults.devFeeWithin15Cap ? 'Pass · Within Cap' : 'Fail · Exceeds Cap', 'text-emerald-400'],
                      ['Gross Potential Rent', fmtUsd(uwResults.gpr), `${uwResults.units} total units`, 'text-slate-200'],
                      ['Operating Expenses', fmtUsd(uwResults.opex), uwInputs.taxEx !== false ? 'Excl. 501(c)(3) exempt tax' : 'Includes property tax', 'text-slate-200'],
                      ['Net Operating Income', fmtUsd(uwResults.noi), `DSCR ${uwInputs.dscr}x`, 'text-emerald-300'],
                      ['Permanent Loan', fmtUsd(uwResults.debt), `${(uwInputs.rate * 100).toFixed(2)}% / ${uwInputs.amort}yr`, 'text-sky-300'],
                      ['LIHTC Equity', fmtUsd(uwResults.equity), `Credits: ${fmtUsd(uwResults.credits)}/yr`, 'text-teal-300'],
                      ['Gap After Fee Deferral', fmtUsd(uwResults.gapAfter), `${Math.round(defPctUsed * 100)}% DDF: ${fmtUsd(uwResults.defCap)}${Number(uwInputs.otherSources || 0) > 0 ? ` · Soft: ${fmtUsd(uwInputs.otherSources)}` : ''}`, gapAfter <= 0 ? 'text-emerald-400' : 'text-rose-400'],
                      ['15-Yr Cash Flow (DDF Cap)', fmtUsd(est15YrCashFlow), `25% Bond Min: ${fmtUsd(uwResults.bondTest25Min)}`, fullTargetDdfRepayable ? 'text-emerald-300' : 'text-amber-300'],
                    ].map(([label, val, sub, color]) => (
                      <div key={label} className="bg-slate-950 border border-slate-800 rounded-lg p-3">
                        <div className="text-[10px] text-slate-400 uppercase tracking-wider">{label}</div>
                        <div className={`text-base font-bold font-mono mt-1 ${color}`}>{val}</div>
                        <div className="text-[10px] text-slate-500 mt-0.5">{sub}</div>
                      </div>
                    ))}
                  </div>

                  {/* Clean 5-Row Pencil Test Scorecard */}
                  <div className="bg-slate-950 border border-slate-800 rounded-xl p-3.5 text-xs space-y-1.5">
                    <div className="text-[11px] font-bold text-slate-300 uppercase tracking-wider mb-2">Pencil Test Scorecard</div>
                    {[
                      ['A. Funding gap closed after fee deferral', gapAfter <= 0],
                      ['B. Gap within $4.3M soft-fund benchmark', gapAfter <= SOFT_FUND_BENCHMARK],
                      ['C. Developer fee within 15% cap', Boolean(uwResults.devFeeWithin15Cap)],
                      [`D. Required DDF (${fmtUsd(ddfNeededToClose)}) repayable inside 15 yrs (Est. CF ${fmtUsd(est15YrCashFlow)})`, ddfRepayable15Yr],
                      [`E. Full ${Math.round(defPctUsed * 100)}% target DDF (${fmtUsd(uwResults.defCap)}) repayable inside 15 yrs`, fullTargetDdfRepayable],
                    ].map(([label, ok]) => (
                      <div key={label as string} className="flex items-center justify-between py-1 border-b border-slate-800/70 last:border-0">
                        <span className="text-slate-300">{label}</span>
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${ok ? 'bg-emerald-500/15 text-emerald-300' : 'bg-rose-500/15 text-rose-300'}`}>
                          {ok ? 'Pass' : 'Fail'}
                        </span>
                      </div>
                    ))}
                  </div>
                </>
              );
            })() : (
              <p className="text-xs text-slate-400">Run a calculation to see whether this deal pencils.</p>
            )}
          </div>

          {/* LIVE PARCEL & ENTITLEMENT INTELLIGENCE MAP (HUD QCT/DDA + FEMA Flood + Opportunity Zone) */}
          <div className="lg:col-span-12 bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-4 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-1.5">
                  <h3 className="text-sm font-bold text-white">Live Parcel &amp; Entitlement Map Lookup</h3>
                  <InfoTooltip
                    title="Automated Government GIS Entitlement Check"
                    content="Queries free official US Census, HUD Qualified Census Tract (QCT), HUD Difficult Development Area (DDA), FEMA National Flood Hazard Layer (NFHL), and Federal Opportunity Zone APIs in parallel — automatically detecting 130% LIHTC Basis Boost eligibility and floodplain risk."
                    badge="Open-Source GIS"
                    position="bottom-right"
                  />
                </div>
                <p className="text-slate-400 mt-0.5">
                  Enter any US parcel address to verify HUD QCT/DDA (130% Boost), FEMA Flood Zone, Opportunity Zone, and Census Tract automatically
                </p>
              </div>
            </div>

            <form onSubmit={handleLookupParcel} className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={parcelAddress}
                onChange={(e) => setParcelAddress(e.target.value)}
                placeholder="Enter street address, city, state (e.g., 800 N Bruce St, Las Vegas, NV 89101)"
                className="flex-1 bg-slate-950 border border-slate-800 rounded-lg px-3.5 py-2.5 text-slate-200 focus:outline-none focus:border-emerald-500/50"
              />
              <button
                type="submit"
                disabled={parcelLoading}
                className="px-4 py-2.5 rounded-lg bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-bold cursor-pointer shrink-0 disabled:opacity-50"
              >
                {parcelLoading ? 'Querying HUD & FEMA...' : 'Check QCT / DDA / Flood / OZ'}
              </button>
            </form>

            {parcelResult?.found && (
              <div className="grid lg:grid-cols-12 gap-4 pt-1">
                <div className="lg:col-span-7 space-y-3">
                  <div className="bg-slate-950 border border-slate-800 rounded-lg p-3 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="font-bold text-white">{parcelResult.matchedAddress}</div>
                      <div className="text-[11px] font-mono text-slate-400 mt-0.5">
                        {parcelResult.census?.countyName ? `${parcelResult.census.countyName} · ` : ''}
                        {parcelResult.census?.geoid ? `Tract GEOID: ${parcelResult.census.geoid} · ` : ''}
                        ({parcelResult.coordinates.lat.toFixed(4)}, {parcelResult.coordinates.lon.toFixed(4)})
                      </div>
                    </div>
                    {parcelResult.entitlements?.basisBoost130?.eligible && (
                      <button
                        type="button"
                        onClick={() => {
                          const next = { ...uwInputs, boost: true };
                          setUwInputs(next);
                          runLiveCalculation(next);
                          setStatusMsg('130% QCT/DDA Basis Boost applied directly to Feasibility model!');
                        }}
                        className="px-3 py-1.5 rounded-lg bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-bold text-[11px] cursor-pointer"
                      >
                        Apply 130% Boost to Model →
                      </button>
                    )}
                  </div>

                  <div className="grid sm:grid-cols-2 gap-2.5">
                    {[
                      ['130% LIHTC Basis Boost', parcelResult.entitlements?.basisBoost130?.label, parcelResult.entitlements?.basisBoost130?.eligible ? 'emerald' : 'slate'],
                      ['HUD QCT (Census Tract)', parcelResult.entitlements?.qct?.label, parcelResult.entitlements?.qct?.eligible ? 'emerald' : 'slate'],
                      ['HUD DDA (Difficult Dev Area)', parcelResult.entitlements?.dda?.label, parcelResult.entitlements?.dda?.eligible ? 'emerald' : 'slate'],
                      ['FEMA Flood Zone (NFHL)', parcelResult.entitlements?.flood?.label, parcelResult.entitlements?.flood?.sfha ? 'rose' : 'sky'],
                      ['Federal Opportunity Zone', parcelResult.entitlements?.opportunityZone?.label, parcelResult.entitlements?.opportunityZone?.eligible ? 'amber' : 'slate'],
                    ].map(([lbl, val, tone]) => (
                      <div key={lbl as string} className="bg-slate-950 border border-slate-800 rounded-lg p-3">
                        <div className="text-[10px] uppercase tracking-wider text-slate-400">{lbl}</div>
                        <div
                          className={`font-semibold mt-1 ${
                            tone === 'emerald'
                              ? 'text-emerald-300'
                              : tone === 'rose'
                              ? 'text-rose-300'
                              : tone === 'amber'
                              ? 'text-amber-300'
                              : tone === 'sky'
                              ? 'text-sky-300'
                              : 'text-slate-300'
                          }`}
                        >
                          {val}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="lg:col-span-5 bg-slate-950 border border-slate-800 rounded-xl overflow-hidden min-h-[240px]">
                  <iframe
                    title="Parcel Entitlement Map"
                    src={parcelResult.mapEmbedUrl}
                    className="w-full h-full min-h-[240px] border-0"
                    loading="lazy"
                  />
                </div>
              </div>
            )}
          </div>

          <FeasibilityDeepAnalytics
            uwInputs={uwInputs}
            parcelResult={parcelResult}
            onApplyInputs={(patch) => {
              const next = { ...uwInputs, ...patch };
              setUwInputs(next);
              runLiveCalculation(next);
            }}
            onStatus={(msg) => setStatusMsg(msg)}
          />
        </div>
      )}

      {/* SMART INTAKE & REVISION-CONTROLLED BLUEPRINT VAULT (Verbatim to Documents PDF) */}
      {page === 'vault' && (() => {
        const pendingIntake = intakeItems.filter((i) => i.status === 'PENDING_REVIEW');
        const filteredDocs = oppDocs.filter((doc) => {
          const cat = String(doc.category || '').toUpperCase();
          if (vaultFilter === 'PLANS') return ['BLUEPRINT', 'SCHEMATIC', 'SITE_PLAN', 'ARCHITECTURAL', 'CIVIL', 'MEP', 'STRUCTURAL'].includes(cat);
          if (vaultFilter === 'CONTRACTS') return ['CONTRACT', 'AGREEMENT', 'MOU', 'NDA', 'PSA', 'GROUND_LEASE'].includes(cat);
          if (vaultFilter === 'PERMITS') return ['PERMIT', 'ZONING', 'ENTITLEMENT', 'CORRECTIONS'].includes(cat);
          if (vaultFilter === 'DILIGENCE') return ['SURVEY', 'ENVIRONMENTAL', 'GEOTECH', 'APPRAISAL', 'MARKET_STUDY', 'TITLE_COMMITMENT', 'CNA'].includes(cat);
          if (vaultFilter === 'FINANCING') return ['FINANCING', 'PRO_FORMA', 'LIHTC', 'QAP', 'LOI', 'TERM_SHEET', 'COMMITMENT'].includes(cat);
          if (vaultFilter === 'DRAWS') return ['PAY_APP', 'LIEN_WAIVER', 'CHANGE_ORDER', 'DRAW', 'DATE_DOWN'].includes(cat);
          if (vaultFilter === 'CLOSING') return ['CLOSING', 'LOAN_DOC', 'LURA', 'INSURANCE', 'COI', 'BOND', 'OPERATING_AGREEMENT'].includes(cat);
          if (vaultFilter === 'COMPLIANCE') return ['COFO', 'COST_CERT', '8609', 'DAVIS_BACON', 'AS_BUILT', 'WARRANTY', 'CLOSEOUT'].includes(cat);
          return true;
        });

        return (
          <div className="space-y-6 text-xs">
            {/* Header + Upload File Button */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-2xl font-bold text-white tracking-tight">Documents</h2>
                <p className="text-slate-400 mt-0.5">
                  Full-lifecycle real estate development vault — plans, contracts, permits, due diligence, LIHTC financing, draws/lien waivers, closing, and closeout
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {vaultProjects.length > 0 && (
                  <select
                    value={vaultProjectId}
                    onChange={(e) => setVaultProjectId(e.target.value)}
                    className="bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-xs text-slate-200 cursor-pointer"
                  >
                    {vaultProjects.map((p) => (
                      <option key={p.id} value={p.id}>{p.name}</option>
                    ))}
                  </select>
                )}
                <label className="px-3.5 py-2 rounded-lg bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-bold flex items-center gap-1.5 cursor-pointer">
                  <Upload className="w-3.5 h-3.5" />
                  <span>{uploading ? 'Scanning...' : '+ Upload File'}</span>
                  <input
                    type="file"
                    multiple
                    disabled={uploading}
                    accept=".pdf,.png,.jpg,.jpeg,.dwg,.dxf,.xlsx,.xls,.csv,.docx,.zip"
                    onChange={(e) => {
                      handleDropFiles(e.target.files);
                      e.target.value = '';
                    }}
                    className="hidden"
                  />
                </label>
              </div>
            </div>

            {/* Sub-Tab Bar: Document Vault vs. Blueprint Red/Blue Revision Overlay & Sheet Pins */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => setVaultSubTab('vault')}
                  className={`px-3 py-1.5 rounded-lg font-bold border cursor-pointer ${
                    vaultSubTab === 'vault'
                      ? 'bg-emerald-400 text-slate-950 border-emerald-400'
                      : 'bg-slate-900 text-slate-300 border-slate-800 hover:border-slate-700'
                  }`}
                >
                  Document Vault &amp; Smart Intake
                </button>
                <button
                  type="button"
                  onClick={() => setVaultSubTab('overlay')}
                  className={`px-3 py-1.5 rounded-lg font-bold border cursor-pointer ${
                    vaultSubTab === 'overlay'
                      ? 'bg-emerald-400 text-slate-950 border-emerald-400'
                      : 'bg-slate-900 text-slate-300 border-slate-800 hover:border-slate-700'
                  }`}
                >
                  Revision Overlay (Red / Blue Diff) &amp; Sheet Pins
                </button>
              </div>
            </div>

            {vaultSubTab === 'overlay' ? (
              <BlueprintRevisionOverlayPanel
                projectId={vaultProjectId}
                onJumpToSheet={(targetSheet) => {
                  setVaultFilter('PLANS');
                  setVaultSubTab('vault');
                  setStatusMsg(`Filtered Plans & Drawings for sheet callout target: "${targetSheet}".`);
                }}
                onStatus={(msg) => setStatusMsg(msg)}
                onError={(msg) => setErrorMsg(msg)}
              />
            ) : (
              <>
            {/* Complete Real Estate Development Document Taxonomy */}
            <div className="flex flex-wrap gap-2">
              {[
                { id: 'ALL', label: 'All Files', tip: 'Every document stored across the full deal lifecycle.' },
                { id: 'PLANS', label: 'Plans & Drawings', tip: 'Architectural, Civil, Structural, MEP, Landscape, and ALTA/Site Plans.' },
                { id: 'CONTRACTS', label: 'Contracts & MOUs', tip: 'PSAs, Ground Leases, Architect/GC/Engineer contracts, JV agreements, MOUs, and NDAs.' },
                { id: 'PERMITS', label: 'Permits & Entitlements', tip: 'Zoning approvals, site plans, grading/building/fire permits, and city plan-check corrections.' },
                { id: 'DILIGENCE', label: 'Due Diligence & Reports', tip: 'Phase I/II Environmental, Geotech/Soils, Appraisals, Market Studies, CNAs, and Title Commitments.' },
                { id: 'FINANCING', label: 'Financing & LIHTC', tip: '4%/9% QAP applications, Tax Credit reservations, Syndicator LOIs, Lender term sheets, and Pro Formas.' },
                { id: 'DRAWS', label: 'Draws & Lien Waivers', tip: 'AIA G702/G703 Pay Apps, Conditional/Unconditional Lien Waivers, Change Orders, and Title Date-Downs.' },
                { id: 'CLOSING', label: 'Closing & Legal', tip: 'Operating Agreements, Loan Docs, Regulatory Agreements (LURA), Insurance/COIs, and Bond Indentures.' },
                { id: 'COMPLIANCE', label: 'Compliance & Closeout', tip: 'Certificates of Occupancy, Cost Certifications, IRS Form 8609s, Davis-Bacon payroll, As-Builts, and Warranties.' },
              ].map((f) => (
                <button
                  key={f.id}
                  title={f.tip}
                  onClick={() => setVaultFilter(f.id as any)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer transition-colors ${
                    vaultFilter === f.id
                      ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/40'
                      : 'bg-slate-900 text-slate-300 border border-slate-800 hover:text-white'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>

            {/* Smart Intake Review Queue (appears automatically when files are dropped) */}
            {pendingIntake.length > 0 && (
              <div className="bg-amber-500/5 border border-amber-500/30 rounded-xl p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-bold text-amber-300 uppercase tracking-wider">
                    Needs Review ({pendingIntake.length}) — Auto-Classified
                  </h3>
                  <span className="text-[11px] text-slate-400">1-click confirm into vault</span>
                </div>
                <div className="space-y-2.5">
                  {pendingIntake.map((item) => (
                    <div
                      key={item.id}
                      className="bg-slate-950 border border-slate-800 rounded-lg p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-semibold text-white truncate">{item.filename}</span>
                          {item.suggested_sheet_number && (
                            <span className="px-1.5 py-0.5 text-[10px] font-mono rounded bg-sky-500/15 text-sky-300 border border-sky-500/30">
                              {item.suggested_sheet_number}
                            </span>
                          )}
                          <span className="px-1.5 py-0.5 text-[10px] font-mono rounded bg-slate-800 text-slate-300">
                            {item.suggested_category}
                          </span>
                          <span className="px-1.5 py-0.5 text-[10px] font-mono rounded bg-emerald-500/15 text-emerald-300">
                            {item.suggested_revision_label}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-400">
                          {item.target_asset_title
                            ? `Updates "${item.target_asset_title}" (${item.target_asset_current_rev || 'Rev 1'} → ${item.suggested_revision_label})`
                            : item.classification_reason}
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          onClick={() => openDocumentReviewer(item)}
                          className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-emerald-300 font-semibold cursor-pointer"
                        >
                          Review &amp; Correct
                        </button>
                        <button
                          onClick={() => handleConfirmIntake(item, Boolean(item.suggested_obligation_id))}
                          className="px-3 py-1.5 rounded-lg bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-bold cursor-pointer"
                        >
                          {item.suggested_target_asset_id ? `Confirm ${item.suggested_revision_label}` : 'Confirm'}
                        </button>
                        <button
                          onClick={() => handleRejectIntake(item.id)}
                          className="px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-400 cursor-pointer"
                        >
                          Dismiss
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Document Card Grid + Dashed Upload Card (Verbatim to Documents PDF) */}
            <div className="grid sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3.5">
              {filteredDocs.map((doc) => {
                const isOpen = expandedAssetId === doc.id;
                const versions = assetVersions[doc.id] || [];
                return (
                  <div key={doc.id} className="bg-slate-900 border border-slate-800 hover:border-emerald-500/40 rounded-xl p-4 flex flex-col justify-between space-y-3 transition-all">
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <FileText className="w-6 h-6 text-emerald-400" />
                        <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-300 border border-emerald-500/20">
                          {doc.current_revision_label || `v${doc.version_count || 1}`}
                        </span>
                      </div>
                      <div className="font-semibold text-white text-sm leading-snug">{doc.title}</div>
                      <div className="text-[11px] text-slate-400 font-mono">
                        {doc.sheet_number ? `${doc.sheet_number} · ` : ''}{doc.category} · {doc.version_count || 1} rev{(doc.version_count || 1) === 1 ? '' : 's'}
                      </div>
                    </div>

                    <div className="pt-2 border-t border-slate-800/80 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <button
                          onClick={() => handleToggleHistory(doc.id)}
                          className="text-[11px] text-emerald-400 hover:text-emerald-300 font-medium cursor-pointer"
                        >
                          {isOpen ? 'Hide Revision History' : 'View Revision History'}
                        </button>
                        {doc.latest_version_id && (
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={async () => {
                                try {
                                  const { blob } = await devosApi.downloadDocumentVersion(doc.id, doc.latest_version_id, false);
                                  const url = URL.createObjectURL(blob);
                                  window.open(url, '_blank', 'noopener,noreferrer');
                                  setStatusMsg(`Opened verified PDF binary for "${doc.title}".`);
                                } catch (e: any) {
                                  setErrorMsg(e?.message || 'Could not open PDF');
                                }
                              }}
                              className="px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-sky-300 text-[10px] font-semibold cursor-pointer"
                            >
                              View PDF
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                try {
                                  const { blob, filename } = await devosApi.downloadDocumentVersion(doc.id, doc.latest_version_id, true);
                                  const url = URL.createObjectURL(blob);
                                  const a = document.createElement('a');
                                  a.href = url;
                                  a.download = filename;
                                  a.click();
                                  URL.revokeObjectURL(url);
                                  setStatusMsg(`Downloaded SHA-256 verified file: ${filename}`);
                                } catch (e: any) {
                                  setErrorMsg(e?.message || 'Download failed');
                                }
                              }}
                              className="px-2 py-0.5 rounded bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30 text-emerald-300 text-[10px] font-semibold cursor-pointer"
                            >
                              Download
                            </button>
                          </div>
                        )}
                      </div>
                      {isOpen && (
                        <div className="space-y-1">
                          {versions.map((v) => (
                            <div key={v.id} className="flex items-center justify-between gap-2 text-[10px] bg-slate-950 rounded px-2 py-1">
                              <span className="font-mono text-slate-200 truncate">{v.revision_label || `v${v.version_number}`}</span>
                              <div className="flex items-center gap-2 shrink-0">
                                <span className={v.is_superseded ? 'text-slate-500' : 'text-emerald-400 font-semibold'}>
                                  {v.is_superseded ? 'Superseded' : 'Active'}
                                </span>
                                <button
                                  type="button"
                                  onClick={async () => {
                                    try {
                                      const { blob, filename } = await devosApi.downloadDocumentVersion(doc.id, v.id, true);
                                      const url = URL.createObjectURL(blob);
                                      const a = document.createElement('a');
                                      a.href = url;
                                      a.download = filename;
                                      a.click();
                                      URL.revokeObjectURL(url);
                                    } catch (e: any) {
                                      setErrorMsg(e?.message || 'Download failed');
                                    }
                                  }}
                                  className="text-sky-400 hover:text-sky-300 underline cursor-pointer"
                                >
                                  PDF
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}

              {/* Dashed "+ Upload Document" Dropzone Card */}
              <label
                onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
                onDragLeave={() => setDragOver(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragOver(false);
                  handleDropFiles(e.dataTransfer.files);
                }}
                className={`border-2 border-dashed rounded-xl p-6 min-h-[150px] flex flex-col items-center justify-center text-center cursor-pointer transition-colors ${
                  dragOver
                    ? 'border-emerald-400 bg-emerald-500/10 text-emerald-300'
                    : 'border-slate-700 hover:border-emerald-500/50 bg-slate-900/50 text-slate-400 hover:text-white'
                }`}
              >
                <div className="text-2xl font-light mb-1">+</div>
                <div className="font-semibold text-xs">{uploading ? 'Classifying...' : 'Upload Document'}</div>
                <div className="text-[10px] text-slate-500 mt-1">Drop PDF, DWG, DXF, XLSX</div>
                <input
                  type="file"
                  multiple
                  disabled={uploading}
                  accept=".pdf,.png,.jpg,.jpeg,.dwg,.dxf,.xlsx,.xls,.csv,.docx,.zip"
                  onChange={(e) => {
                    handleDropFiles(e.target.files);
                    e.target.value = '';
                  }}
                  className="hidden"
                />
              </label>
            </div>
              </>
            )}
            </div>
        );
      })()}

      {/* ACCOUNT INVITES, MULTI-PARTY AGREEMENTS & 30-PARTY OBLIGATIONS */}
      {page === 'exec_contracts' && contractsSubTab === 'agreements' && (
        <div className="space-y-5">
          {/* Invite People to Create Their Account on This Tenant */}
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-4 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-white flex items-center gap-2">
                  <UserPlus className="w-4 h-4 text-emerald-400" />
                  <span>Invite People to This Account</span>
                </h3>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  Send a secure 7-day invite link so teammates, partners, or consultants can create their login bound directly to this organization.
                </p>
              </div>
            </div>

            <form onSubmit={handleCreateAccountInvite} className="grid sm:grid-cols-12 gap-2.5">
              <input
                type="email"
                required
                placeholder="person@company.com"
                value={inviteEmail}
                onChange={(e) => setInviteEmail(e.target.value)}
                className="sm:col-span-5 bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-200"
              />
              <select
                value={inviteRole}
                onChange={(e) => setInviteRole(e.target.value)}
                className="sm:col-span-4 bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-200"
              >
                <option value="developer">Developer / Project Manager</option>
                <option value="org-admin">Principal / Account Admin</option>
                <option value="viewer">External Partner / Read-Only Viewer</option>
              </select>
              <button
                type="submit"
                className="sm:col-span-3 py-2 px-3 bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-bold rounded-lg cursor-pointer"
              >
                Create Invite Link
              </button>
            </form>

            {latestInviteLink && (
              <div className="bg-emerald-500/10 border border-emerald-500/30 rounded-lg p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-[11px] font-bold text-emerald-300">Shareable One-Time Signup Link (7-day expiry):</div>
                  <div className="font-mono text-[11px] text-slate-200 truncate mt-0.5">{latestInviteLink}</div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(latestInviteLink);
                    setStatusMsg('Invite signup link copied to clipboard.');
                  }}
                  className="px-3 py-1.5 rounded-lg bg-emerald-400 text-slate-950 font-bold text-[11px] flex items-center gap-1 cursor-pointer shrink-0"
                >
                  <Copy className="w-3.5 h-3.5" />
                  Copy Link
                </button>
              </div>
            )}

            {invitations.length > 0 && (
              <div className="pt-2 border-t border-slate-800 space-y-1.5">
                <div className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider">
                  Account Invitations ({invitations.length})
                </div>
                <div className="grid sm:grid-cols-2 gap-2">
                  {invitations.slice(0, 6).map((inv) => (
                    <div key={inv.id} className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-slate-200 font-medium truncate">{inv.email}</div>
                        <div className="text-[10px] text-slate-500 font-mono">Role: {inv.role_id}</div>
                      </div>
                      <span className={`px-2 py-0.5 rounded text-[10px] font-mono ${
                        inv.status === 'ACCEPTED'
                          ? 'bg-emerald-500/15 text-emerald-300'
                          : inv.status === 'PENDING'
                          ? 'bg-amber-500/15 text-amber-300'
                          : 'bg-slate-800 text-slate-400'
                      }`}>
                        {inv.status}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="grid lg:grid-cols-12 gap-5">
          <div className="lg:col-span-5 bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-4 text-xs">
            <h3 className="text-sm font-bold text-white">Tailor &amp; Issue Portal Onboarding Agreement</h3>
            <div>
              <label className="block text-slate-400 mb-1">Partner / Party Name</label>
              <input
                type="text"
                value={partnerName}
                onChange={(e) => setPartnerName(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-200"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-slate-400 mb-1">Partner Email</label>
                <input
                  type="email"
                  value={partnerEmail}
                  onChange={(e) => setPartnerEmail(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-200"
                />
              </div>
              <div>
                <label className="block text-slate-400 mb-1">Fee Split / Terms</label>
                <input
                  type="text"
                  value={feeSplit}
                  onChange={(e) => setFeeSplit(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-200"
                />
              </div>
            </div>
            <div>
              <label className="block text-slate-400 mb-1">Party Role</label>
              <input
                type="text"
                value={partnerRole}
                onChange={(e) => setPartnerRole(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-200"
              />
            </div>
            <button
              onClick={handleGenerateAndSendAgreement}
              className="w-full py-2.5 bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-bold rounded-lg flex items-center justify-center gap-2 cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" />
              <span>Generate Tailored Agreement &amp; Send for Signature</span>
            </button>

            {parties.length > 0 && (
              <div className="pt-3 border-t border-slate-800 space-y-1.5">
                <div className="text-[11px] font-semibold text-slate-300 uppercase">Onboarded Deal Parties</div>
                {parties.map((p) => (
                  <div key={p.id} className="flex items-center justify-between bg-slate-950 border border-slate-800 rounded px-2.5 py-1.5">
                    <div>
                      <div className="text-slate-200 font-medium">{p.signer_name}</div>
                      <div className="text-[10px] text-slate-500">{p.party_role}</div>
                    </div>
                    <span className={`text-[10px] font-mono px-1.5 py-0.5 rounded ${
                      p.access_level === 'EXTERNAL_ACTIVE' || p.access_level === 'INTERNAL_TEAM'
                        ? 'bg-emerald-500/10 text-emerald-400'
                        : 'bg-amber-500/10 text-amber-300'
                    }`}>
                      {p.access_level}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="lg:col-span-7 bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-4 text-xs">
            <h3 className="text-sm font-bold text-white">Portal Signing Room</h3>
            {activeAgreement ? (
              <>
                <div className="flex items-center justify-between">
                  <div className="font-semibold text-white">{activeAgreement.agreement.title}</div>
                  <span className="font-mono text-[10px] px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-400 border border-emerald-500/30">
                    {activeAgreement.agreement.status}
                  </span>
                </div>
                <pre className="bg-slate-950 border border-slate-800 rounded-lg p-3 text-[11px] text-slate-300 whitespace-pre-wrap font-sans">
                  {activeAgreement.agreement.rendered_body}
                </pre>
                <div className="text-[10px] font-mono text-slate-500">
                  Document SHA-256: {activeAgreement.agreement.checksum}
                </div>
                <div className="space-y-2">
                  {activeAgreement.signatures.map((sig) => (
                    <div key={sig.id} className="flex items-center justify-between bg-slate-950 border border-slate-800 rounded-lg p-3">
                      <div>
                        <div className="font-semibold text-white">{sig.signer_name}</div>
                        <div className="text-[10px] text-slate-400">{sig.signer_email}</div>
                      </div>
                      {sig.status === 'SIGNED' ? (
                        <span className="text-emerald-400 font-mono text-[11px] flex items-center gap-1">
                          <ShieldCheck className="w-3.5 h-3.5" /> Signed ({sig.signature_hash?.slice(0, 10)}...)
                        </span>
                      ) : (
                        <button
                          onClick={() => handleSignParty(sig)}
                          className="px-3 py-1.5 rounded-lg bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-bold text-[11px] cursor-pointer"
                        >
                          Sign as {sig.signer_name}
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </>
            ) : (
              <p className="text-slate-400">
                Generate an agreement on the left to test live variable merging, multi-party signing, and automatic deal-room unlock.
              </p>
            )}
          </div>
        </div>
        </div>
      )}

      {/* 30-PARTY OBLIGATIONS (Rendered cleanly below Agreements) */}
      {page === 'exec_contracts' && contractsSubTab === 'agreements' && (
        <div className="grid lg:grid-cols-12 gap-5 text-xs">
          <div className="lg:col-span-5 bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-3 max-h-[520px] overflow-y-auto">
            <h3 className="text-sm font-bold text-white">30-Party Starting Obligation Library ({oblTemplates.length})</h3>
            {oblTemplates.map((tpl) => (
              <div key={tpl.id} className="bg-slate-950 border border-slate-800 rounded-lg p-3 flex items-start justify-between gap-2">
                <div>
                  <div className="font-semibold text-white">{tpl.party_type}</div>
                  <div className="text-[11px] text-slate-400 mt-0.5">{tpl.deliverable}</div>
                  <div className="text-[10px] font-mono text-emerald-400 mt-1">
                    Blocks: {tpl.blocks_stage || 'none'} {tpl.validity_days ? `· ${tpl.validity_days}d expiry` : ''}
                  </div>
                </div>
                <button
                  onClick={() => handleAttachObligation(tpl)}
                  className="px-2.5 py-1 rounded bg-slate-800 hover:bg-emerald-400 hover:text-slate-950 text-slate-200 font-semibold shrink-0 cursor-pointer"
                >
                  + Add
                </button>
              </div>
            ))}
          </div>

          <div className="lg:col-span-7 bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-3">
            <h3 className="text-sm font-bold text-white">
              Portfolio Obligations — "Who Owes Us What" ({portfolioObligations.length})
            </h3>
            {portfolioObligations.length === 0 ? (
              <p className="text-slate-400">Click "+ Add" on any party from the 30-party library to attach a gate-blocking obligation.</p>
            ) : (
              <div className="space-y-2">
                {portfolioObligations.map((o) => (
                  <div key={o.id} className="bg-slate-950 border border-slate-800 rounded-lg p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <div className="font-semibold text-white">{o.party_type} · <span className="text-emerald-400">{o.opportunity_name}</span></div>
                      <div className="text-[11px] text-slate-400">{o.deliverable}</div>
                      <div className="text-[10px] font-mono text-slate-500 mt-1">
                        Status: <span className="text-white">{o.status}</span> · Blocks: {o.blocks_stage || 'none'}
                      </div>
                    </div>
                    <div className="flex gap-1.5 shrink-0">
                      {o.status === 'REQUESTED' && (
                        <button
                          onClick={() => handleObligationAction(o.id, 'RECEIVED')}
                          className="px-2.5 py-1 rounded bg-sky-500/20 text-sky-300 border border-sky-500/30 cursor-pointer"
                        >
                          Mark Received
                        </button>
                      )}
                      {['REQUESTED', 'RECEIVED'].includes(o.status) && (
                        <>
                          <button
                            onClick={() => handleObligationAction(o.id, 'ACCEPTED')}
                            className="px-2.5 py-1 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 cursor-pointer"
                          >
                            Accept
                          </button>
                          <button
                            onClick={() => handleObligationAction(o.id, 'WAIVE')}
                            className="px-2.5 py-1 rounded bg-amber-500/20 text-amber-300 border border-amber-500/30 cursor-pointer"
                          >
                            Waive
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* 2-COLUMN SIDE-BY-SIDE DOCUMENT REVIEWER & HUMAN-IN-THE-LOOP CORRECTION MODAL */}
      {reviewItem && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setReviewItem(null)}
        >
          <div
            className="bg-slate-900 border border-emerald-500/40 rounded-2xl max-w-4xl w-full max-h-[90vh] overflow-y-auto shadow-2xl text-xs"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 bg-slate-950 border-b border-slate-800 flex items-center justify-between gap-3">
              <div>
                <div className="text-[10px] font-mono uppercase tracking-widest text-emerald-400">
                  Document Reviewer · Human-in-the-Loop Verification
                </div>
                <h3 className="text-base font-bold text-white mt-0.5">{reviewItem.filename}</h3>
              </div>
              <button
                onClick={() => setReviewItem(null)}
                className="px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-300 cursor-pointer"
              >
                Close
              </button>
            </div>

            <div className="grid md:grid-cols-12 divide-y md:divide-y-0 md:divide-x divide-slate-800">
              {/* LEFT PANE: Captured Document Structure & Outline */}
              <div className="md:col-span-5 p-5 space-y-4 bg-slate-950/50">
                <div className="text-[10px] font-bold uppercase tracking-widest text-sky-400">
                  Captured Document Structure &amp; Outline
                </div>

                <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-2.5">
                  <div className="flex items-center gap-2 text-white font-semibold">
                    <FileText className="w-4 h-4 text-emerald-400 shrink-0" />
                    <span className="truncate">{reviewItem.filename}</span>
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-[11px] pt-2 border-t border-slate-800">
                    <div>
                      <div className="text-slate-500">MIME Type</div>
                      <div className="font-mono text-slate-300">{reviewItem.mime_type || 'application/pdf'}</div>
                    </div>
                    <div>
                      <div className="text-slate-500">Detected Revision</div>
                      <div className="font-mono text-emerald-300">{reviewItem.suggested_revision_label || 'Rev 1'}</div>
                    </div>
                    <div>
                      <div className="text-slate-500">Detected Sheet</div>
                      <div className="font-mono text-sky-300">{reviewItem.suggested_sheet_number || 'None detected'}</div>
                    </div>
                    <div>
                      <div className="text-slate-500">Auto-Category</div>
                      <div className="font-mono text-amber-300">{reviewItem.suggested_category || 'GENERAL'}</div>
                    </div>
                  </div>
                </div>

                <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-2">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Auto-Classification Rationale
                  </div>
                  <p className="text-slate-300 leading-relaxed">
                    {reviewItem.classification_reason || 'Scanned filename and structure for sheet code, discipline, and existing revision match.'}
                  </p>
                  {reviewItem.target_asset_title && (
                    <div className="pt-2 border-t border-slate-800 text-[11px] text-emerald-300">
                      Matched existing sheet: <span className="font-semibold">{reviewItem.target_asset_title}</span> ({reviewItem.target_asset_current_rev || 'Rev 1'} → {reviewForm.revisionLabel})
                    </div>
                  )}
                </div>

                <div className="text-[11px] text-slate-400 leading-relaxed">
                  Spot-check every extracted field on the right. Fix any typo, wrong sheet code, or category before committing this file permanently into PostgreSQL.
                </div>
              </div>

              {/* RIGHT PANE: Editable Extracted Fields Form */}
              <form onSubmit={handleSaveReviewedIntake} className="md:col-span-7 p-5 space-y-4">
                <div className="text-[10px] font-bold uppercase tracking-widest text-emerald-400">
                  Verify &amp; Correct Captured Data
                </div>

                <div>
                  <label className="block text-slate-400 mb-1">Document Title</label>
                  <input
                    required
                    value={reviewForm.title}
                    onChange={(e) => setReviewForm({ ...reviewForm, title: e.target.value })}
                    className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-200 focus:outline-none focus:border-emerald-500/50"
                  />
                </div>

                <div className="grid sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-slate-400 mb-1">Document Category (9-Bucket Taxonomy)</label>
                    <select
                      value={reviewForm.category}
                      onChange={(e) => setReviewForm({ ...reviewForm, category: e.target.value })}
                      className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-200"
                    >
                      <option value="BLUEPRINT">Plans &amp; Drawings (Blueprint)</option>
                      <option value="SITE_PLAN">Plans &amp; Drawings (Site Plan)</option>
                      <option value="CONTRACT">Contracts &amp; MOUs (Contract)</option>
                      <option value="MOU">Contracts &amp; MOUs (MOU / LOI)</option>
                      <option value="PERMIT">Permits &amp; Entitlements</option>
                      <option value="ENVIRONMENTAL">Due Diligence (Environmental / ESA)</option>
                      <option value="SURVEY">Due Diligence (ALTA Survey)</option>
                      <option value="TITLE_COMMITMENT">Due Diligence (Title Commitment)</option>
                      <option value="PRO_FORMA">Financing &amp; LIHTC (Pro Forma / QAP)</option>
                      <option value="PAY_APP">Draws &amp; Lien Waivers (AIA Pay App)</option>
                      <option value="LIEN_WAIVER">Draws &amp; Lien Waivers (Lien Waiver)</option>
                      <option value="CLOSING">Closing &amp; Legal (LURA / Loan Docs)</option>
                      <option value="COMPLIANCE">Compliance &amp; Closeout (CofO / 8609)</option>
                      <option value="GENERAL">General Project File</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-slate-400 mb-1">Discipline</label>
                    <select
                      value={reviewForm.discipline}
                      onChange={(e) => setReviewForm({ ...reviewForm, discipline: e.target.value })}
                      className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-200"
                    >
                      <option value="ARCHITECTURAL">Architectural</option>
                      <option value="CIVIL">Civil</option>
                      <option value="STRUCTURAL">Structural</option>
                      <option value="LANDSCAPE">Landscape</option>
                      <option value="MEP">MEP</option>
                      <option value="LEGAL">Legal / Contracts</option>
                      <option value="FINANCE">Finance / Draws</option>
                      <option value="GENERAL">General</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-slate-400 mb-1">Sheet Number / Reference Code</label>
                    <input
                      value={reviewForm.sheetNumber}
                      onChange={(e) => setReviewForm({ ...reviewForm, sheetNumber: e.target.value })}
                      placeholder="e.g., A-101, C-201, Draw-04"
                      className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-200 font-mono"
                    />
                  </div>

                  <div>
                    <label className="block text-slate-400 mb-1">Revision Label</label>
                    <input
                      value={reviewForm.revisionLabel}
                      onChange={(e) => setReviewForm({ ...reviewForm, revisionLabel: e.target.value })}
                      placeholder="e.g., Rev 1, Rev 2, Permit Set"
                      className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-200 font-mono"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-slate-400 mb-1">Reviewer Notes / Correction Log</label>
                  <textarea
                    rows={3}
                    value={reviewForm.revisionNotes}
                    onChange={(e) => setReviewForm({ ...reviewForm, revisionNotes: e.target.value })}
                    placeholder="Add notes or corrections spotted during review..."
                    className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-200"
                  />
                </div>

                <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-800">
                  <button
                    type="button"
                    onClick={() => setReviewItem(null)}
                    className="px-3.5 py-2 rounded-lg text-slate-400 hover:text-white cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-lg bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-bold cursor-pointer"
                  >
                    Verify &amp; Commit to Vault
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
