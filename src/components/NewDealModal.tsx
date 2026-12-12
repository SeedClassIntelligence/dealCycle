import React, { useState } from 'react';
import { 
  Deal, 
  DealStage, 
  OpportunitySourceType, 
  HousingConcept 
} from '../types';
import { X, PlusCircle, Building2, Upload, FileText } from 'lucide-react';
import { InfoTooltip } from './InfoTooltip';

interface NewDealModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCreateDeal: (newDeal: Deal, attachedFiles?: { file: File; category: string }[]) => void;
}

export const NewDealModal: React.FC<NewDealModalProps> = ({
  isOpen,
  onClose,
  onCreateDeal,
}) => {
  const [name, setName] = useState('');
  const [sourceType, setSourceType] = useState<OpportunitySourceType>('Faith-Based / Church');
  const [organizationName, setOrganizationName] = useState('');
  const [city, setCity] = useState('');
  const [state, setState] = useState('GA');
  const [stage, setStage] = useState<DealStage>('intake');
  const [units, setUnits] = useState<number>(140);
  const [acreage, setAcreage] = useState<number>(6.0);
  const [askingPrice, setAskingPrice] = useState<number>(2000000);
  const [structure, setStructure] = useState<'Ground Lease' | 'Fee Simple' | 'Joint Venture'>('Ground Lease');
  const [attachedFiles, setAttachedFiles] = useState<{ file: File; category: string }[]>([]);
  const [fileCategory, setFileCategory] = useState('BLUEPRINT');

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    setAttachedFiles((prev) => [...prev, ...files.map((file) => ({ file, category: fileCategory }))]);
    e.target.value = '';
  };

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name || !organizationName || !city) return;

    const id = `deal-${Date.now()}`;
    const code = `KGDG-${state}-${new Date().getFullYear()}-${Math.floor(10 + Math.random() * 90)}`;
    const hardCosts = units * 165000;
    const tdcRough = hardCosts * 1.45;
    const devFee = Math.round(tdcRough * 0.11);
    const permDebt = Math.round(tdcRough * 0.35);
    const lihtcEquity = Math.round(tdcRough * 0.50);

    const newDeal: Deal = {
      id,
      name,
      code,
      address: 'Address TBD',
      city,
      state,
      apn: `APN-${Math.floor(100000 + Math.random() * 900000)}`,
      sourceType,
      organizationName,
      primaryContact: {
        name: 'Primary Contact TBD',
        role: 'Representative',
        email: 'contact@partner.org',
        phone: '(555) 000-0000',
      },
      askingPrice,
      acquisitionStructure: structure,
      stage,
      decisionStatus: 'HOLD',
      housingConcept: 'Family Affordable (LIHTC)',
      affordabilityTarget: '60% AMI average (30-80% AMI)',
      targetClosingDate: '2027-12-31',
      description: `New development opportunity originated from ${sourceType} partner ${organizationName}.`,
      feasibility: {
        acreage,
        parcelGeometry: 'Regular Rectangular',
        topography: 'Flat (< 2% grade)',
        access: 'Dual Arterial Road Access',
        utilitiesStatus: 'All Utilities at Property Line',
        existingStructures: 'Vacant Land',
        floodRisk: 'Zone X (Minimal Risk)',
        environmentalCondition: 'Clean / Low Historical Risk',
        geotechCondition: 'Standard Soil Bearing',
        abnormalSiteWorkCost: 350000,
        zoningDesignation: 'Multi-Family Residential',
        allowableUse: true,
        maxFAR: 1.8,
        maxHeightFeet: 48,
        setbackFront: 20,
        setbackRear: 20,
        setbackSide: 15,
        openSpacePercent: 25,
        parkingRatioPerUnit: 1.3,
        parkingType: 'Surface Parking',
        theoreticalYield: Math.round(units * 1.3),
        planningYield: Math.round(units * 1.1),
        underwrittenYield: units,
        unitMixBreakdown: {
          oneBed: Math.round(units * 0.35),
          twoBed: Math.round(units * 0.45),
          threeBed: Math.round(units * 0.20),
        },
        targetUnitFloor: 125,
      },
      sourcesAndUses: {
        landAcquisition: askingPrice,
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
        dscrTarget: 1.20,
        interestRatePerm: 6.20,
        amortizationYears: 35,
        lihtcPricing: 0.90,
        lihtcType: '4% Bond',
      },
      kgdgEconomics: {
        totalDeveloperFee: devFee,
        kgdgSharePercent: 85,
        cashDeveloperFeeAtClosing: Math.round(devFee * 0.30),
        cashDeveloperFeeAt50Percent: Math.round(devFee * 0.25),
        cashDeveloperFeeAtPIS: Math.round(devFee * 0.20),
        deferredDeveloperFee: Math.round(devFee * 0.25),
        projectedDeferredPaybackYears: 6.0,
        predevelopmentExposure: 450000,
        recoverableExposure: 300000,
        atRiskExposure: 150000,
        completionGuaranteeExposure: Math.round(hardCosts * 0.15),
        debtRepaymentGuarantee: 0,
        lihtcRecaptureIndemnity: Math.round(lihtcEquity * 0.10),
        sponsorEquityRequirement: 300000,
      },
      diligenceItems: [
        {
          id: `dil-new-1`,
          category: 'Phase I ESA',
          name: 'Phase I Environmental Review',
          status: 'Not Started',
          assignee: 'Apex Environmental',
          targetDate: '2027-02-15',
          documentCount: 0,
        },
        {
          id: `dil-new-2`,
          category: 'Geotechnical Report',
          name: 'Geotechnical Soil Study',
          status: 'Not Started',
          assignee: 'Terracon',
          targetDate: '2027-03-01',
          documentCount: 0,
        },
        {
          id: `dil-new-3`,
          category: 'Title & Survey',
          name: 'Boundary & Topo Survey',
          status: 'Not Started',
          assignee: 'First American Title',
          targetDate: '2027-02-28',
          documentCount: 0,
        }
      ],
      risks: [],
      milestones: [
        {
          id: `m-new-1`,
          name: 'Initial Site Screen Clearance',
          targetDate: '2027-01-30',
          status: 'In Progress',
        }
      ],
      governanceApprovals: [
        {
          id: `gov-new-1`,
          decision: 'HOLD',
          approvedBy: 'Dev Manager',
          role: 'Development Manager',
          approvedDate: new Date().toISOString().split('T')[0],
          authorizedCapitalLimit: 15000,
          conditions: ['Initial APN title search and zoning code verification.'],
          diligenceReviewed: ['Intake Submission Record'],
          notes: 'Opportunity entered into intake.'
        }
      ],
      versions: []
    };

    onCreateDeal(newDeal, attachedFiles);
    setAttachedFiles([]);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/80 backdrop-blur-sm">
      <div className="bg-slate-900 border border-slate-800 rounded-2xl max-w-xl w-full p-4 sm:p-6 space-y-4 sm:space-y-5 shadow-2xl max-h-[92vh] overflow-y-auto">
        
        <div className="flex items-center justify-between pb-3 border-b border-slate-800">
          <div className="flex items-center gap-2">
            <Building2 className="w-5 h-5 text-emerald-400 shrink-0" />
            <h3 className="text-base font-bold text-white">
              Create New Development Opportunity
            </h3>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors min-h-[38px] min-w-[38px] flex items-center justify-center"
            aria-label="Close modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 text-xs">
          
          <div>
            <label className="block text-slate-400 font-medium mb-1">Opportunity Name *</label>
            <input
              type="text"
              required
              placeholder="e.g. Zion Hill Village or Northside Infill"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-200 focus:outline-none focus:border-emerald-500/50 min-h-[42px]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-slate-400 font-medium mb-1">Source Origin *</label>
              <select
                value={sourceType}
                onChange={(e) => setSourceType(e.target.value as OpportunitySourceType)}
                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-200 focus:outline-none focus:border-emerald-500/50 min-h-[42px]"
              >
                <option value="Faith-Based / Church">Faith-Based / Church</option>
                <option value="Municipality / City RFP">Municipality / City RFP</option>
                <option value="Housing Authority">Housing Authority</option>
                <option value="School District">School District</option>
                <option value="Healthcare System">Healthcare System</option>
                <option value="Nonprofit Partner">Nonprofit Partner</option>
                <option value="Broker Referral">Broker Referral</option>
                <option value="Landowner Direct">Landowner Direct</option>
              </select>
            </div>

            <div>
              <label className="block text-slate-400 font-medium mb-1">Organization / Partner *</label>
              <input
                type="text"
                required
                placeholder="e.g. Zion Hill Baptist Church"
                value={organizationName}
                onChange={(e) => setOrganizationName(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-200 focus:outline-none focus:border-emerald-500/50 min-h-[42px]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-slate-400 font-medium mb-1">City *</label>
              <input
                type="text"
                required
                placeholder="Atlanta"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-200 focus:outline-none focus:border-emerald-500/50 min-h-[42px]"
              />
            </div>

            <div>
              <label className="block text-slate-400 font-medium mb-1">State</label>
              <select
                value={state}
                onChange={(e) => setState(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-200 focus:outline-none focus:border-emerald-500/50 min-h-[42px]"
              >
                <option value="GA">GA</option>
                <option value="NC">NC</option>
                <option value="VA">VA</option>
                <option value="SC">SC</option>
                <option value="TN">TN</option>
                <option value="AL">AL</option>
              </select>
            </div>

            <div>
              <div className="flex items-center gap-1 mb-1">
                <label className="block text-slate-400 font-medium">Initial Stage Gate</label>
                <InfoTooltip
                  title="Opportunity Entry Gate"
                  content="Assign the opportunity to its progressive entry stage: Lead (unqualified broker listing), Intake (verified APN & sponsor), or Initial Screen (zoning review)."
                  badge="Entry Gate"
                  position="top-left"
                />
              </div>
              <select
                value={stage}
                onChange={(e) => setStage(e.target.value as DealStage)}
                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-200 focus:outline-none focus:border-emerald-500/50 min-h-[42px]"
              >
                <option value="lead">1. Lead</option>
                <option value="intake">2. Intake</option>
                <option value="initial_screen">3. Initial Screen</option>
                <option value="site_qualification">4. Site Qualification</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <div className="flex items-center gap-1 mb-1">
                <label className="block text-slate-400 font-medium">Target Yield (Units)</label>
                <InfoTooltip
                  title="Target Unit Count & 125u Floor"
                  content="Underwritten residential capacity. KGDG targets ≥ 125 units to optimize fixed LIHTC soft costs and full-time on-site property management."
                  badge="Operating Scale"
                  position="top-left"
                />
              </div>
              <input
                type="number"
                min="20"
                value={units}
                onChange={(e) => setUnits(parseInt(e.target.value) || 0)}
                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-200 focus:outline-none focus:border-emerald-500/50 min-h-[42px]"
              />
            </div>

            <div>
              <div className="flex items-center gap-1 mb-1">
                <label className="block text-slate-400 font-medium">Acreage</label>
                <InfoTooltip
                  title="Parcel Acreage"
                  content="Gross lot size in acres used to calculate allowable density and parking layout."
                  badge="Site Scale"
                  position="top-left"
                />
              </div>
              <input
                type="number"
                step="0.1"
                value={acreage}
                onChange={(e) => setAcreage(parseFloat(e.target.value) || 0)}
                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-200 focus:outline-none focus:border-emerald-500/50 min-h-[42px]"
              />
            </div>

            <div>
              <div className="flex items-center gap-1 mb-1">
                <label className="block text-slate-400 font-medium">Acquisition Structure</label>
                <InfoTooltip
                  title="Deal Structure"
                  content="Ground Lease preserves church/municipal land ownership with annual lease revenue. Fee Simple is outright purchase."
                  badge="Legal Structure"
                  position="top-left"
                />
              </div>
              <select
                value={structure}
                onChange={(e) => setStructure(e.target.value as any)}
                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-200 focus:outline-none focus:border-emerald-500/50 min-h-[42px]"
              >
                <option value="Ground Lease">Ground Lease</option>
                <option value="Fee Simple">Fee Simple</option>
                <option value="Joint Venture">Joint Venture</option>
              </select>
            </div>
          </div>

          {/* Blueprint / Schematic / File Ingestion */}
          <div className="space-y-2 pt-2 border-t border-slate-800">
            <div className="flex items-center justify-between gap-2">
              <label className="text-slate-300 font-medium flex items-center gap-1.5">
                <Upload className="w-3.5 h-3.5 text-emerald-400" />
                <span>Attach Blueprints, Schematics or Site Files</span>
              </label>
              <select
                aria-label="Upload category"
                value={fileCategory}
                onChange={(e) => setFileCategory(e.target.value)}
                className="bg-slate-950 border border-slate-800 rounded px-2 py-1 text-[11px] text-slate-200"
              >
                <option value="BLUEPRINT">Blueprint</option>
                <option value="SCHEMATIC">Schematic</option>
                <option value="SITE_PLAN">Site Plan</option>
                <option value="SURVEY">Survey</option>
                <option value="PRO_FORMA">Pro Forma</option>
                <option value="PHASE_I_ESA">Phase I ESA</option>
              </select>
            </div>
            <label className="flex items-center justify-center gap-2 border border-dashed border-slate-700 hover:border-emerald-500/60 rounded-lg p-3 bg-slate-950/60 cursor-pointer text-[11px] text-slate-300">
              <Upload className="w-4 h-4 text-emerald-400" />
              <span>Select .pdf, .dwg, .dxf, .png, .xlsx, .docx, or .zip (auto-aligned to tenant account)</span>
              <input
                type="file"
                multiple
                accept=".pdf,.png,.jpg,.jpeg,.dwg,.dxf,.xlsx,.xls,.csv,.docx,.zip"
                onChange={handleFileChange}
                className="hidden"
              />
            </label>
            {attachedFiles.length > 0 && (
              <div className="space-y-1">
                {attachedFiles.map((item, idx) => (
                  <div key={`${item.file.name}-${idx}`} className="flex items-center justify-between bg-slate-950 border border-slate-800 rounded px-2.5 py-1.5 text-[11px]">
                    <div className="flex items-center gap-1.5 truncate">
                      <FileText className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                      <span className="text-slate-200 truncate">{item.file.name}</span>
                      <span className="text-[10px] font-mono text-emerald-400">[{item.category}]</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setAttachedFiles((prev) => prev.filter((_, i) => i !== idx))}
                      className="text-slate-400 hover:text-rose-400"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="pt-3 flex flex-col-reverse xs:flex-row justify-end gap-2 border-t border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="w-full xs:w-auto px-4 py-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 font-medium min-h-[42px]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="w-full xs:w-auto px-5 py-2.5 rounded-lg bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-bold flex items-center justify-center gap-1.5 min-h-[42px] active:scale-98"
            >
              <PlusCircle className="w-3.5 h-3.5" />
              <span>Initialize Opportunity</span>
            </button>
          </div>

        </form>

      </div>
    </div>
  );
};
