/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { Building2, ArrowLeft, LogIn, ArrowRightCircle, Copy, Lock } from 'lucide-react';
import { Deal, DealStage, OrganizationRecord } from './types';
import { Navigation, ActiveView } from './components/Navigation';
import { ExecutiveSummaryBanner } from './components/ExecutiveSummaryBanner';
import { DealListPipeline } from './components/DealListPipeline';
import { DealDetailView } from './components/DealDetailView';
import { RelationshipIntelligenceView } from './components/RelationshipIntelligenceView';
import { InstitutionalMemoryView } from './components/InstitutionalMemoryView';
import { PublicIntakePortal } from './components/PublicIntakePortal';
import { NewDealModal } from './components/NewDealModal';
import { LandingPage } from './components/LandingPage';
import { LiveBackendWorkspace } from './components/LiveBackendWorkspace';
import { DealCycleFunnel } from './components/DealCycleFunnel';
import { CycleAgentDrawer } from './components/CycleAgentDrawer';
import { FeedbackWidget } from './components/FeedbackWidget';
import { PartnerSignPortal } from './components/PartnerSignPortal';
import { HelpGuidePage } from './components/HelpGuidePage';
import { RenderingsStudioPage } from './components/RenderingsStudioPage';
import { EvergreenWebinarRoom, WebinarMode } from './components/EvergreenWebinarRoom';
import { PublicFeatureSeoPage, PUBLIC_SEO_PAGES } from './components/PublicFeatureSeoPage';
import { AuthGate } from './components/AuthGate';
import { PrivateAccessGate, PASSCODE_SESSION_KEY } from './components/PrivateAccessGate';
import { BRAND } from './config/brandConfig';
import type { EffectiveVisibilityPolicy } from './config/roleVisibility';
import { calculateTotalUses } from './utils/underwritingCalculators';
import { loadTenantCriteria, saveTenantCriteria, TenantCriteria } from './utils/tenantCriteria';
import {
  devosApi,
  fileToBase64,
  getStoredToken,
  getStoredUser,
  clearAuthSession,
  DevosUser,
} from './utils/devosApi';

class WorkspaceErrorBoundary extends React.Component<
  { children: React.ReactNode; onReset: () => void },
  { hasError: boolean; message: string }
> {
  constructor(props: { children: React.ReactNode; onReset: () => void }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }
  static getDerivedStateFromError(error: Error) {
    return { hasError: true, message: error?.message || 'Unexpected rendering error' };
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="bg-rose-500/10 border border-rose-500/30 rounded-xl p-6 text-sm text-rose-200 space-y-3">
          <div className="font-bold text-white">Workspace encountered an error</div>
          <div className="text-xs font-mono opacity-80">{this.state.message}</div>
          <button
            onClick={() => {
              this.setState({ hasError: false, message: '' });
              this.props.onReset();
            }}
            className="px-3.5 py-1.5 rounded-lg bg-emerald-400 text-slate-950 font-bold text-xs cursor-pointer"
          >
            Return to Deal Pipeline
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

// Strict Per-User Enterprise Auth Mode — zero hardcoded credentials or guest auto-logins
export const OPEN_ACCESS_MODE = false;
// Private Partner Passcode Gate — requires passcode from Darnell (development@dealcycle.co) before viewing site
export const REQUIRE_ACCESS_PASSCODE = true;

function normalizeDealRecord(raw: any): Deal {
  return {
    ...raw,
    versions: Array.isArray(raw?.versions) ? raw.versions : [],
    diligenceItems: Array.isArray(raw?.diligenceItems) ? raw.diligenceItems : [],
    risks: Array.isArray(raw?.risks) ? raw.risks : [],
    milestones: Array.isArray(raw?.milestones) ? raw.milestones : [],
    governanceApprovals: Array.isArray(raw?.governanceApprovals) ? raw.governanceApprovals : [],
  };
}

export default function App() {
  const params = typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null;
  const signEnvelopeParam = params?.get('sign') || '';
  const inviteTokenParam = params?.get('invite') || '';
  const hasInviteParam = Boolean(inviteTokenParam);
  const hasPublicIntakeParam = params?.get('portal') === 'intake';
  const webinarParamRaw = (params?.get('webinar') || '').trim().toLowerCase();
  const hasWebinarParam = Boolean(webinarParamRaw);
  const initialWebinarMode: WebinarMode =
    webinarParamRaw === 'replay' ? 'replay' : webinarParamRaw === 'highlight' ? 'highlight' : 'live';
  const webinarTokenParam = (params?.get('token') || '').trim();
  const publicPageParam = (params?.get('page') || '').trim().toLowerCase();
  const initialFeaturePage = PUBLIC_SEO_PAGES[publicPageParam] ? publicPageParam : '';
  const initialComparePage = publicPageParam === 'compare';

  const [deals, setDeals] = useState<Deal[]>([]);
  const [organizations, setOrganizations] = useState<OrganizationRecord[]>([]);
  const [selectedDealId, setSelectedDealId] = useState<string | null>(null);
  const [promotingDeal, setPromotingDeal] = useState(false);
  const [globalNotice, setGlobalNotice] = useState('');
  const [tenantCriteria, setTenantCriteria] = useState<TenantCriteria>(() => loadTenantCriteria());

  const updateCriteria = (patch: Partial<TenantCriteria>) => {
    setTenantCriteria((prev) => {
      const next = { ...prev, ...patch };
      saveTenantCriteria(next);
      return next;
    });
  };

  const [passcodeUnlocked, setPasscodeUnlocked] = useState<boolean>(() => {
    if (!REQUIRE_ACCESS_PASSCODE) return true;
    try {
      return sessionStorage.getItem(PASSCODE_SESSION_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [authUser, setAuthUser] = useState<DevosUser | null>(() => getStoredUser());
  const [myVisibility, setMyVisibility] = useState<EffectiveVisibilityPolicy | null>(null);
  const [previewVisibility, setPreviewVisibility] = useState<EffectiveVisibilityPolicy | null>(null);
  const activeVisibility = previewVisibility || myVisibility;
  const [activeView, setActiveViewState] = useState<ActiveView>(hasInviteParam ? 'feasibility' : 'funnel');
  const [viewHistory, setViewHistory] = useState<ActiveView[]>([]);
  const [isNewDealModalOpen, setIsNewDealModalOpen] = useState(false);
  const [showPublicIntake, setShowPublicIntake] = useState(hasPublicIntakeParam);
  const [showWebinar, setShowWebinar] = useState(hasWebinarParam);
  const [webinarToken, setWebinarToken] = useState(webinarTokenParam);
  const [publicFeatureSlug, setPublicFeatureSlug] = useState(initialFeaturePage);
  const [showLanding, setShowLanding] = useState(
    !BRAND.singleTenant && !hasInviteParam && !hasPublicIntakeParam && !hasWebinarParam && !initialFeaturePage && !getStoredToken()
  );
  const [refreshNonce, setRefreshNonce] = useState(0);

  // Hydrate server-side Developer-controlled role visibility policy for the signed-in user
  useEffect(() => {
    if (!passcodeUnlocked || !getStoredToken()) {
      setMyVisibility(null);
      return;
    }
    devosApi
      .getMyVisibility()
      .then((res) => {
        if (res?.policy) setMyVisibility(res.policy);
      })
      .catch(() => {});
  }, [authUser, passcodeUnlocked]);

  const isViewBlockedByPolicy = Boolean(
    activeVisibility &&
      !activeVisibility.isAdmin &&
      !(previewVisibility && activeView === 'admin_team') &&
      !activeVisibility.visibleViews.includes(activeView)
  );

  // Keep <link rel="canonical"> matched to the active public SEO route so Google indexes each page separately
  useEffect(() => {
    try {
      const url = new URL(window.location.href);
      const keepParams = new URLSearchParams();
      if (url.searchParams.get('page')) keepParams.set('page', url.searchParams.get('page')!);
      else if (url.searchParams.get('webinar')) keepParams.set('webinar', url.searchParams.get('webinar')!);
      else if (url.searchParams.get('portal')) keepParams.set('portal', url.searchParams.get('portal')!);
      const qs = keepParams.toString();
      const canonicalHref = `https://dealcycle.co/${qs ? `?${qs}` : ''}`;
      let link = document.querySelector('link[rel="canonical"]') as HTMLLinkElement | null;
      if (!link) {
        link = document.createElement('link');
        link.rel = 'canonical';
        document.head.appendChild(link);
      }
      link.href = canonicalHref;
    } catch {
      // ignore
    }
  }, [showLanding, showWebinar, showPublicIntake, publicFeatureSlug]);

  // Load durable tenant-scoped Pre-Dev Deals & Partners CRM from PostgreSQL 18 upon authentication
  useEffect(() => {
    if (!passcodeUnlocked || !getStoredToken()) {
      setDeals([]);
      setOrganizations([]);
      return;
    }
    let cancelled = false;
    Promise.all([
      devosApi.listPipelineDeals().catch(() => ({ deals: [] })),
      devosApi.listCrmOrganizations().catch(() => ({ organizations: [] })),
    ]).then(([dealRes, orgRes]) => {
      if (cancelled) return;
      setDeals((dealRes?.deals || []).map(normalizeDealRecord));
      setOrganizations(orgRes?.organizations || []);
    });
    return () => {
      cancelled = true;
    };
  }, [authUser, passcodeUnlocked, refreshNonce]);

  const selectedDeal = deals.find((d) => d.id === selectedDealId) || null;

  const navigateTo = (nextView: ActiveView) => {
    const safeView: ActiveView = BRAND.singleTenant && nextView === 'admin_super' ? 'admin_team' : nextView;
    setSelectedDealId(null);
    setActiveViewState((current) => {
      if (current === safeView) return current;
      setViewHistory((hist) => [...hist.slice(-19), current]);
      try {
        window.history.pushState({ view: safeView }, '');
      } catch {
        // ignore
      }
      return safeView;
    });
  };

  const handleGoBack = () => {
    if (selectedDealId) {
      setSelectedDealId(null);
      return;
    }
    setViewHistory((hist) => {
      if (hist.length === 0) return hist;
      const prev = hist[hist.length - 1];
      setActiveViewState(prev);
      return hist.slice(0, -1);
    });
  };

  useEffect(() => {
    const onPopState = () => {
      handleGoBack();
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const previousView = viewHistory.length > 0 ? viewHistory[viewHistory.length - 1] : null;

  const handleSignOut = () => {
    clearAuthSession();
    try {
      sessionStorage.removeItem(PASSCODE_SESSION_KEY);
    } catch {
      // ignore
    }
    setPasscodeUnlocked(!REQUIRE_ACCESS_PASSCODE);
    setAuthUser(null);
    setShowLanding(true);
  };

  const handleUpdateDeal = (updatedDeal: Deal) => {
    setDeals((prev) => prev.map((d) => (d.id === updatedDeal.id ? updatedDeal : d)));
    if (getStoredToken()) {
      devosApi.updatePipelineDeal(updatedDeal.id, updatedDeal).catch((err) => {
        setGlobalNotice(`Could not save deal update to PostgreSQL: ${err?.message || 'Unknown error'}`);
      });
    }
  };

  const handleUpdateDealStage = (dealId: string, newStage: DealStage) => {
    const existing = deals.find((d) => d.id === dealId);
    const updated = existing ? { ...existing, stage: newStage } : null;
    setDeals((prev) => prev.map((d) => (d.id === dealId ? { ...d, stage: newStage } : d)));
    if (updated && getStoredToken()) {
      devosApi.updatePipelineDeal(dealId, updated).catch((err) => {
        setGlobalNotice(`Could not save stage change to PostgreSQL: ${err?.message || 'Unknown error'}`);
      });
    }
  };

  const handleDeleteDeal = async (dealId: string) => {
    const target = deals.find((d) => d.id === dealId);
    setDeals((prev) => prev.filter((d) => d.id !== dealId));
    setSelectedDealId(null);
    if (getStoredToken()) {
      try {
        await devosApi.deletePipelineDeal(dealId);
        setGlobalNotice(`Deleted "${target?.name || dealId}" permanently from PostgreSQL and recorded audit entry.`);
      } catch (err: any) {
        setGlobalNotice(`Delete failed: ${err?.message || 'Unknown error'}`);
        setRefreshNonce((n) => n + 1);
      }
    }
  };

  const handleAddOrganization = async (org: OrganizationRecord) => {
    setOrganizations((prev) => [org, ...prev]);
    if (getStoredToken()) {
      try {
        await devosApi.saveCrmOrganization(org);
        setGlobalNotice(`Saved partner "${org.name}" to PostgreSQL Relationship Intelligence.`);
      } catch (err: any) {
        setGlobalNotice(`Could not save partner: ${err?.message || 'Unknown error'}`);
      }
    }
  };

  // Graduate any Pre-Dev Deal straight into an Active Execution Project in PostgreSQL
  const handlePromoteDealToExecution = async (deal: Deal) => {
    setPromotingDeal(true);
    setGlobalNotice('');
    try {
      const tdc = calculateTotalUses(deal.sourcesAndUses) || 42000000;
      const units = deal.feasibility?.underwrittenYield || 150;
      if (getStoredToken()) {
        await devosApi.createProject({
          name: deal.name,
          location: `${deal.city}, ${deal.state}`,
          units,
          totalBudget: Math.round(tdc),
          phase: 'predevelopment',
        });
        setRefreshNonce((n) => n + 1);
      }
      setSelectedDealId(null);
      navigateTo('exec_portfolio');
      setGlobalNotice(`"${deal.name}" graduated from Pre-Development into Active Execution (Portfolio).`);
    } catch (err: any) {
      setGlobalNotice(`Could not promote deal: ${err?.message || 'Sign in to Execution first.'}`);
    } finally {
      setPromotingDeal(false);
    }
  };

  // Handle creating a new deal -> updates rich pipeline AND syncs to PostgreSQL when signed in
  const handleCreateNewDeal = async (newDeal: Deal, attachedFiles: { file: File; category: string }[] = []) => {
    setDeals((prev) => [newDeal, ...prev]);
    setSelectedDealId(newDeal.id);
    setActiveViewState('pipeline');

    if (!getStoredToken()) return;
    try {
      await devosApi.createPipelineDeal(newDeal);
      const created = await devosApi.createOpportunity({
        name: newDeal.name,
        code: newDeal.code,
        sourceType: newDeal.sourceType,
        housingConcept: newDeal.housingConcept,
        stage: newDeal.stage || 'intake',
        description: newDeal.description,
      });
      const oppId = created?.opportunity?.id;
      if (oppId && attachedFiles.length > 0) {
        for (const item of attachedFiles) {
          const contentBase64 = await fileToBase64(item.file);
          await devosApi.uploadOpportunityDocument(oppId, {
            category: item.category,
            title: item.file.name,
            filename: item.file.name,
            mimeType: item.file.type || 'application/pdf',
            contentBase64,
          });
        }
      }
      setRefreshNonce((n) => n + 1);
    } catch (err) {
      console.warn('[DealCycle] Live deal sync skipped:', err);
    }
  };

  // Handle public portal submission -> adds to pipeline + partners CRM + live PostgreSQL when signed in
  const handlePublicSubmission = async (submission: any) => {
    const newDealId = `deal-pub-${Date.now()}`;
    const hardCosts = (submission.estimatedUnits || 120) * 165000;
    const tdcRough = hardCosts * 1.45;
    const devFee = Math.round(tdcRough * 0.11);
    const permDebt = Math.round(tdcRough * 0.35);
    const lihtcEquity = Math.round(tdcRough * 0.5);

    const newDeal: Deal = {
      id: newDealId,
      name: submission.name,
      code: `DC-${submission.state || 'US'}-2026-${Math.floor(10 + Math.random() * 89)}`,
      address: submission.address,
      city: submission.city,
      state: submission.state,
      apn: submission.apn,
      sourceType: submission.sourceType,
      organizationName: submission.organizationName,
      primaryContact: submission.primaryContact,
      askingPrice: submission.askingPrice,
      acquisitionStructure: submission.acquisitionStructure,
      stage: 'intake',
      decisionStatus: 'HOLD',
      housingConcept: submission.housingConcept,
      affordabilityTarget: '60% AMI average',
      targetClosingDate: '2027-12-31',
      description: `[Public Portal Inbound] ${submission.notes || 'Inbound submission from ' + submission.sourceType + ' partner.'}`,
      isPublicSubmission: true,
      feasibility: {
        acreage: submission.acreage,
        parcelGeometry: 'Regular Rectangular',
        topography: 'Flat (< 2% grade)',
        access: 'Dual Arterial Road Access',
        utilitiesStatus: 'All Utilities at Property Line',
        existingStructures: 'Vacant Land',
        floodRisk: 'Zone X (Minimal Risk)',
        environmentalCondition: 'Clean / Low Historical Risk',
        geotechCondition: 'Standard Soil Bearing',
        abnormalSiteWorkCost: 350000,
        zoningDesignation: submission.zoning,
        allowableUse: true,
        maxFAR: 1.8,
        maxHeightFeet: 48,
        setbackFront: 20,
        setbackRear: 20,
        setbackSide: 15,
        openSpacePercent: 25,
        parkingRatioPerUnit: 1.3,
        parkingType: 'Surface Parking',
        theoreticalYield: Math.round(submission.estimatedUnits * 1.3),
        planningYield: Math.round(submission.estimatedUnits * 1.1),
        underwrittenYield: submission.estimatedUnits,
        unitMixBreakdown: {
          oneBed: Math.round(submission.estimatedUnits * 0.35),
          twoBed: Math.round(submission.estimatedUnits * 0.45),
          threeBed: Math.round(submission.estimatedUnits * 0.2),
        },
        targetUnitFloor: 125,
      },
      sourcesAndUses: {
        landAcquisition: submission.askingPrice,
        demolitionAndSitePrep: 350000,
        hardConstruction: hardCosts,
        hardCostContingencyPercent: 8.0,
        architectureAndEngineering: Math.round(hardCosts * 0.05),
        permitsAndImpactFees: Math.round(hardCosts * 0.025),
        financingCostsAndInterest: Math.round(hardCosts * 0.08),
        operatingAndDebtReserves: Math.round(hardCosts * 0.03),
        legalAndSyndication: 400000,
        developerFee: devFee,
        otherSoftCosts: 500000,
        constructionDebt: Math.round(hardCosts * 0.9),
        permanentDebt: permDebt,
        lihtcEquity: lihtcEquity,
        taxExemptBonds: Math.round(hardCosts * 0.85),
        homeFunds: 1200000,
        cdbgFunds: 600000,
        housingTrustFund: 1000000,
        stateLocalHousingFunds: 800000,
        tifOrAbatementNote: 0,
        grantsAndAHP: 500000,
        sellerFinancing: 0,
        deferredDeveloperFee: Math.round(devFee * 0.25),
        sponsorEquity: 300000,
        noiProjected: Math.round(permDebt * 0.075),
        dscrTarget: 1.2,
        interestRatePerm: 6.2,
        amortizationYears: 35,
        lihtcPricing: 0.9,
        lihtcType: '4% Bond',
      },
      kgdgEconomics: {
        totalDeveloperFee: devFee,
        kgdgSharePercent: 85,
        cashDeveloperFeeAtClosing: Math.round(devFee * 0.3),
        cashDeveloperFeeAt50Percent: Math.round(devFee * 0.25),
        cashDeveloperFeeAtPIS: Math.round(devFee * 0.2),
        deferredDeveloperFee: Math.round(devFee * 0.25),
        projectedDeferredPaybackYears: 6.0,
        predevelopmentExposure: 0,
        recoverableExposure: 0,
        atRiskExposure: 0,
        completionGuaranteeExposure: 0,
        debtRepaymentGuarantee: 0,
        lihtcRecaptureIndemnity: 0,
        sponsorEquityRequirement: 0,
      },
      diligenceItems: [],
      risks: [],
      milestones: [],
      governanceApprovals: [],
      versions: [],
    };

    setDeals((prev) => [newDeal, ...prev]);

    const orgExists = organizations.some((o) => o.name.toLowerCase() === String(submission.organizationName || '').toLowerCase());
    if (!orgExists && submission.organizationName) {
      setOrganizations((prev) => [
        {
          id: `org-${Date.now()}`,
          name: submission.organizationName,
          type: submission.sourceType,
          city: submission.city,
          state: submission.state,
          relationshipLead: 'Acquisitions Lead',
          relationshipStatus: 'Prospective',
          keyDecisionMakers: [
            {
              name: submission.primaryContact?.name || 'Primary Contact',
              title: submission.primaryContact?.role || 'Representative',
              email: submission.primaryContact?.email || '',
              phone: submission.primaryContact?.phone || '',
              notes: 'Inbound property submitter.',
            },
          ],
          meetingHistory: [],
          stalledDealsHistory: [],
          knownPropertiesControlled: [],
          tags: [submission.sourceType, 'Inbound Intake'],
        },
        ...prev,
      ]);
    }

    if (!getStoredToken()) return;
    try {
      await devosApi.createPipelineDeal(newDeal);
      const created = await devosApi.createOpportunity({
        name: submission.name,
        code: newDeal.code,
        sourceType: submission.sourceType,
        housingConcept: submission.housingConcept,
        stage: 'intake',
        description: newDeal.description,
      });
      const oppId = created?.opportunity?.id;
      const files: { file: File; category: string }[] = submission.attachedFiles || [];
      if (oppId && files.length > 0) {
        for (const item of files) {
          const contentBase64 = await fileToBase64(item.file);
          await devosApi.uploadOpportunityDocument(oppId, {
            category: item.category,
            title: item.file.name,
            filename: item.file.name,
            mimeType: item.file.type || 'application/pdf',
            contentBase64,
          });
        }
      }
      setRefreshNonce((n) => n + 1);
    } catch (err) {
      console.warn('[DealCycle] Public intake sync skipped:', err);
    }
  };

  // DIRECT PARTNER E-SIGNATURE PORTAL (?sign=<envelopeId>) — unauthenticated partner signing
  if (signEnvelopeParam) {
    return <PartnerSignPortal envelopeId={signEnvelopeParam} />;
  }

  // FULL-SITE ACCESS PASSCODE GATE: Locks the home page, compare page, webinar, intake portal, AND workspace
  // until the visitor enters a valid access code from Darnell.
  if (REQUIRE_ACCESS_PASSCODE && !passcodeUnlocked) {
    return <PrivateAccessGate onUnlocked={() => setPasscodeUnlocked(true)} />;
  }

  // PUBLIC SEO VIEW 1: Dedicated Evergreen Sales Webinar Room (?webinar=live | replay | highlight)
  if (showWebinar) {
    return (
      <EvergreenWebinarRoom
        mode={initialWebinarMode}
        initialToken={webinarToken}
        onBackHome={() => {
          setShowWebinar(false);
          setShowLanding(true);
        }}
        onEnterPlatform={() => {
          setShowWebinar(false);
          setShowLanding(false);
          setActiveViewState('funnel');
        }}
      />
    );
  }

  // PUBLIC SEO VIEW 1B: Dedicated Platform Module Showcase Pages (?page=lihtc-underwriting, etc.)
  if (publicFeatureSlug) {
    return (
      <PublicFeatureSeoPage
        slug={publicFeatureSlug}
        onBackHome={() => {
          setPublicFeatureSlug('');
          setShowLanding(true);
        }}
        onOpenCompare={() => {
          setPublicFeatureSlug('');
          setShowLanding(true);
          try {
            window.history.pushState({}, '', '/?page=compare');
          } catch {
            // ignore
          }
        }}
        onOpenWebinar={() => {
          setPublicFeatureSlug('');
          setShowWebinar(true);
        }}
        onEnterPlatform={() => {
          setPublicFeatureSlug('');
          setShowLanding(false);
          setActiveViewState('funnel');
        }}
      />
    );
  }

  // PUBLIC SEO VIEW 2: External Property Submission Portal (outside private dashboard)
  if (showPublicIntake) {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col">
        <header className="sticky top-0 z-30 bg-slate-950/90 backdrop-blur-md border-b border-slate-800">
          <div className="max-w-5xl mx-auto h-14 px-4 sm:px-6 flex items-center justify-between gap-3">
            <button
              onClick={() => {
                setShowPublicIntake(false);
                setShowLanding(true);
              }}
              className="flex items-center gap-2 text-xs text-slate-300 hover:text-white cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <div className="w-7 h-7 rounded-lg bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
                <Building2 className="w-3.5 h-3.5" />
              </div>
              <span className="font-bold text-white">DealCycle</span>
              <span className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-400 border border-emerald-500/25">.co</span>
            </button>
            <button
              onClick={() => {
                setShowPublicIntake(false);
                setShowLanding(false);
              }}
              className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs text-slate-200 flex items-center gap-1.5 cursor-pointer"
            >
              <LogIn className="w-3.5 h-3.5 text-emerald-400" />
              <span>Team Sign In</span>
            </button>
          </div>
        </header>
        <main className="flex-1 py-8 px-4 sm:px-6">
          <PublicIntakePortal
            onSubmitOpportunity={handlePublicSubmission}
            minUnits={tenantCriteria.minUnits}
          />
        </main>
      </div>
    );
  }

  // PUBLIC SEO VIEW 3: Marketing / Compare / Evergreen Briefing Landing Page (100% Google-indexable)
  if (showLanding) {
    return (
      <LandingPage
        initialView={initialComparePage ? 'competitors' : 'home'}
        onEnterPlatform={() => {
          setActiveViewState('funnel');
          setShowLanding(false);
        }}
        onOpenIntakePortal={() => {
          setShowLanding(false);
          setShowPublicIntake(true);
        }}
        onOpenWebinarRoom={(newToken?: string) => {
          if (newToken) setWebinarToken(newToken);
          setShowLanding(false);
          setShowWebinar(true);
        }}
        onSubmitOpportunity={handlePublicSubmission}
        minUnits={tenantCriteria.minUnits}
      />
    );
  }

  // STRICT ENTERPRISE AUTH GATE: Real per-user JWT authentication required (zero demo auto-login)
  const effectiveUser = authUser;
  const isAuthenticated = Boolean(authUser && getStoredToken());
  if (!isAuthenticated) {
    return (
      <AuthGate
        initialInviteToken={inviteTokenParam}
        onAuthenticated={(u) => {
          setAuthUser(u);
          setActiveViewState('funnel');
          setShowLanding(false);
        }}
        onBackToLanding={() => setShowLanding(true)}
      />
    );
  }

  // PRIVATE AUTHENTICATED DASHBOARD
  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col">
      <Navigation
        activeView={activeView}
        setActiveView={navigateTo}
        previousView={selectedDeal ? 'pipeline' : previousView}
        onGoBack={handleGoBack}
        onOpenNewDealModal={() => setIsNewDealModalOpen(true)}
        user={effectiveUser}
        onSignOut={handleSignOut}
        visibilityPolicy={activeVisibility}
        isPreviewingRole={Boolean(previewVisibility)}
        onExitPreviewRole={() => setPreviewVisibility(null)}
      />

      <main className="flex-1 lg:pl-60 w-full">
        <div className="max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-5 pb-24 space-y-5">
          {globalNotice && (
            <div className="p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs flex items-center justify-between gap-2">
              <span>{globalNotice}</span>
              <button onClick={() => setGlobalNotice('')} className="text-emerald-400/70 hover:text-emerald-200 cursor-pointer text-[11px]">
                Dismiss
              </button>
            </div>
          )}

          <WorkspaceErrorBoundary onReset={() => { setSelectedDealId(null); navigateTo('pipeline'); }}>
            {isViewBlockedByPolicy && activeVisibility ? (
              <div className="max-w-lg mx-auto my-16 bg-slate-900 border border-amber-500/40 rounded-2xl p-8 text-center space-y-4">
                <div className="w-12 h-12 rounded-2xl bg-amber-500/15 border border-amber-500/35 text-amber-400 flex items-center justify-center mx-auto">
                  <Lock className="w-6 h-6" />
                </div>
                <h2 className="text-lg font-bold text-white">Restricted by Role Visibility Policy</h2>
                <p className="text-xs text-slate-400 leading-relaxed">
                  This section is currently hidden for the <strong className="text-white">{activeVisibility.roleName}</strong> role by the organization’s Developer Admin. Direct API requests to this module are also blocked (<code className="text-amber-300">403 Forbidden</code>).
                </p>
                <div className="flex flex-wrap justify-center gap-2 pt-1 text-xs">
                  <button
                    type="button"
                    onClick={() => navigateTo((activeVisibility.visibleViews[0] as ActiveView) || 'help_guide')}
                    className="px-4 py-2 rounded-lg bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-bold cursor-pointer"
                  >
                    Go to Allowed Workspace
                  </button>
                  {previewVisibility && (
                    <button
                      type="button"
                      onClick={() => setPreviewVisibility(null)}
                      className="px-4 py-2 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold cursor-pointer"
                    >
                      Exit Role Preview
                    </button>
                  )}
                </div>
              </div>
            ) : selectedDeal ? (
              <div className="space-y-4">
                {/* Bridge Bar: Execution Quick-Links + Graduate Pre-Dev Deal -> Active Execution Project */}
                <div className="bg-slate-900 border border-emerald-500/30 rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-semibold text-white mr-1">Execution Tools:</span>
                    {[
                      { label: 'SOW Tasks', view: 'exec_tasks' as ActiveView },
                      { label: 'Permits', view: 'exec_permits' as ActiveView },
                      { label: 'Contracts', view: 'exec_contracts' as ActiveView },
                      { label: 'Capital & Draws', view: 'exec_capital' as ActiveView },
                      { label: 'Documents', view: 'exec_documents' as ActiveView },
                      { label: 'Messages', view: 'exec_messages' as ActiveView },
                    ].map((item) => (
                      <button
                        key={item.view}
                        onClick={() => navigateTo(item.view)}
                        className="px-2.5 py-1 rounded-md bg-slate-950 hover:bg-slate-800 border border-slate-800 hover:border-emerald-500/40 text-slate-200 font-medium cursor-pointer transition-colors"
                      >
                        {item.label}
                      </button>
                    ))}
                  </div>
                  <button
                    disabled={promotingDeal}
                    onClick={() => handlePromoteDealToExecution(selectedDeal)}
                    className="px-3.5 py-1.5 rounded-lg bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <ArrowRightCircle className="w-3.5 h-3.5" />
                    <span>{promotingDeal ? 'Promoting...' : 'Promote to Active Project'}</span>
                  </button>
                </div>

                <DealDetailView
                  deal={selectedDeal}
                  onBack={() => setSelectedDealId(null)}
                  onUpdateDeal={handleUpdateDeal}
                  onDeleteDeal={handleDeleteDeal}
                  currentUserRole={authUser?.role || 'VP Acquisitions'}
                  minUnits={tenantCriteria.minUnits}
                />
              </div>
            ) : activeView === 'funnel' ? (
              <DealCycleFunnel
                dealsCount={deals.filter((d) => !['declined', 'no_go', 'completed'].includes(d.stage)).length}
                onNavigate={navigateTo}
                onOpenNewDealModal={() => setIsNewDealModalOpen(true)}
              />
            ) : activeView === 'pipeline' ? (
              <div className="space-y-4">
                <div className="bg-slate-900 border border-slate-800 rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
                  <div className="flex flex-wrap items-center gap-3">
                    <span className="font-semibold text-white">Optional Screening Filter:</span>
                    <label className="flex items-center gap-1.5 text-slate-400">
                      <span>Min Units (optional)</span>
                      <input
                        type="number"
                        min={0}
                        placeholder="None"
                        value={tenantCriteria.minUnits ?? ''}
                        onChange={(e) => {
                          const v = e.target.value.trim();
                          updateCriteria({ minUnits: v === '' || Number(v) <= 0 ? null : Number(v) });
                        }}
                        className="w-20 bg-slate-950 border border-slate-700 rounded px-2 py-1 text-emerald-300 font-mono text-xs placeholder:text-slate-600"
                      />
                    </label>
                    {tenantCriteria.minUnits !== null && (
                      <button
                        onClick={() => updateCriteria({ minUnits: null })}
                        className="text-[11px] text-slate-400 hover:text-white underline cursor-pointer"
                      >
                        Clear filter
                      </button>
                    )}
                    <span className="text-[11px] text-slate-500 hidden md:inline">
                      No upper cap — leave blank to evaluate deals of any size (10 to 5,000+ units)
                    </span>
                  </div>
                  <button
                    onClick={() => {
                      const link = `${window.location.origin}/?portal=intake`;
                      navigator.clipboard?.writeText(link);
                      setGlobalNotice(`Public Intake link copied: ${link} — share with external brokers, churches, or landowners.`);
                    }}
                    className="px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-700 hover:border-emerald-500/40 text-slate-200 text-xs font-medium flex items-center gap-1.5 cursor-pointer"
                  >
                    <Copy className="w-3.5 h-3.5 text-emerald-400" /> Copy Public Intake Link
                  </button>
                </div>
                <ExecutiveSummaryBanner
                  deals={deals}
                  minUnits={tenantCriteria.minUnits}
                />
                <DealListPipeline
                  deals={deals}
                  onSelectDeal={(deal) => setSelectedDealId(deal.id)}
                  onUpdateDealStage={handleUpdateDealStage}
                  minUnits={tenantCriteria.minUnits}
                />
              </div>
            ) : activeView === 'relationships' ? (
              <RelationshipIntelligenceView organizations={organizations} onAddOrganization={handleAddOrganization} />
            ) : activeView === 'institutional_memory' ? (
              <InstitutionalMemoryView deals={deals} onSelectDeal={(deal) => setSelectedDealId(deal.id)} />
            ) : activeView === 'help_guide' ? (
              <HelpGuidePage onNavigate={navigateTo} />
            ) : activeView === 'renderings' ? (
              <RenderingsStudioPage />
            ) : (
              <LiveBackendWorkspace
                page={activeView === 'exec_documents' ? 'vault' : (activeView as any)}
                user={effectiveUser}
                onAuthChange={setAuthUser}
                refreshNonce={refreshNonce}
                onOpenNewDealModal={() => setIsNewDealModalOpen(true)}
                onNavigate={navigateTo}
                previewRoleId={previewVisibility?.roleId || null}
                onStartPreviewRole={setPreviewVisibility}
              />
            )}
          </WorkspaceErrorBoundary>
        </div>
      </main>

      <NewDealModal
        isOpen={isNewDealModalOpen}
        onClose={() => setIsNewDealModalOpen(false)}
        onCreateDeal={handleCreateNewDeal}
      />

      {/* Team Suggestions & Bug Fix Box (PostgreSQL + Direct Email to development@dealcycle.co) */}
      <FeedbackWidget activeView={activeView} user={effectiveUser} />

      {/* Cycle — Built-in Managed DealCycle AI Agent (Works seamlessly in any account) */}
      <CycleAgentDrawer
        activeView={activeView}
        dealsCount={deals.length}
        onNavigate={navigateTo}
      />

      <footer className="lg:pl-60 border-t border-slate-900 bg-slate-950 py-4 pb-6 text-xs text-slate-400">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-2">
          <div>{BRAND.fullName} ({BRAND.domain}) · {BRAND.tagline}</div>
          <div className="font-mono text-[11px] text-slate-400 flex items-center gap-3">
            <span>{BRAND.singleTenant ? 'Private Single-Tenant OS' : 'Multi-Tenant OS'} · PostgreSQL 18</span>
            {!BRAND.singleTenant && (
              <button
                onClick={() => setShowLanding(true)}
                className="text-emerald-400 hover:text-emerald-300 underline cursor-pointer"
              >
                Front Page &amp; Public Intake
              </button>
            )}
          </div>
        </div>
      </footer>
    </div>
  );
}
