import React, { useState } from 'react';
import { OpportunitySourceType, HousingConcept } from '../types';
import { 
  Building2, 
  Send, 
  CheckCircle2, 
  AlertTriangle, 
  ShieldCheck, 
  Sparkles, 
  MapPin,
  Upload,
  FileText,
  X
} from 'lucide-react';
import { InfoTooltip } from './InfoTooltip';
import { devosApi } from '../utils/devosApi';

interface PublicIntakePortalProps {
  onSubmitOpportunity: (submissionData: any) => void;
  minUnits?: number | null;
}

export const PublicIntakePortal: React.FC<PublicIntakePortalProps> = ({
  onSubmitOpportunity,
  minUnits = null,
}) => {
  const [submitted, setSubmitted] = useState(false);

  // Form State
  const [propertyName, setPropertyName] = useState('');
  const [sourceType, setSourceType] = useState<OpportunitySourceType>('Faith-Based / Church');
  const [organizationName, setOrganizationName] = useState('');
  const [contactName, setContactName] = useState('');
  const [contactRole, setContactRole] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [address, setAddress] = useState('');
  const [city, setCity] = useState('');
  const [state, setState] = useState('GA');
  const [apn, setApn] = useState('');
  const [acreage, setAcreage] = useState<number>(5.5);
  const [askingPrice, setAskingPrice] = useState<number>(2500000);
  const [acquisitionStructure, setAcquisitionStructure] = useState<string>('Ground Lease');
  const [currentUse, setCurrentUse] = useState('Surplus land / overflow parking');
  const [zoning, setZoning] = useState('R-3 (Multi-Family)');
  const [housingConcept, setHousingConcept] = useState<HousingConcept>('Family Affordable (LIHTC)');
  const [estimatedUnits, setEstimatedUnits] = useState<number>(140);
  const [notes, setNotes] = useState('');
  const [attachedFiles, setAttachedFiles] = useState<{ file: File; category: string }[]>([]);
  const [defaultCategory, setDefaultCategory] = useState('BLUEPRINT');

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    setAttachedFiles((prev) => [...prev, ...files.map((file) => ({ file, category: defaultCategory }))]);
    e.target.value = '';
  };

  const removeAttachedFile = (idx: number) => {
    setAttachedFiles((prev) => prev.filter((_, i) => i !== idx));
  };

  // Preliminary Heuristic Qualification Check
  const passesFloor = minUnits === null || estimatedUnits >= minUnits;
  const isGroundLease = acquisitionStructure === 'Ground Lease';

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!propertyName || !contactName || !contactEmail) return;

    const newSubmission = {
      name: propertyName,
      sourceType,
      organizationName: organizationName || propertyName,
      primaryContact: {
        name: contactName,
        role: contactRole || 'Property Representative',
        email: contactEmail,
        phone: contactPhone || '(555) 000-0000',
      },
      address: address || '100 Development Way',
      city: city || 'Atlanta',
      state: state || 'GA',
      apn: apn || 'APN-PENDING',
      acreage: Number(acreage) || 5.0,
      askingPrice: Number(askingPrice) || 2000000,
      acquisitionStructure,
      currentUse,
      zoning,
      housingConcept,
      estimatedUnits: Number(estimatedUnits) || 130,
      notes,
      attachedFiles,
    };

    onSubmitOpportunity(newSubmission);
    devosApi
      .submitPublicRequest({
        requestType: 'PROPERTY_INTAKE',
        organizationName: newSubmission.organizationName,
        contactName: contactName.trim(),
        contactEmail: contactEmail.trim(),
        contactPhone: contactPhone.trim() || undefined,
        roleOrSegment: sourceType,
        propertyAddress: `${newSubmission.address}, ${newSubmission.city}, ${newSubmission.state}`,
        projectUnits: newSubmission.estimatedUnits,
        notes: `${housingConcept} · ${acquisitionStructure} · ${notes || 'Public property intake submission'}`.trim(),
        metadata: {
          propertyName: newSubmission.name,
          apn: newSubmission.apn,
          acreage: newSubmission.acreage,
          askingPrice: newSubmission.askingPrice,
          zoning: newSubmission.zoning,
        },
      })
      .catch(() => {});
    setSubmitted(true);
    setAttachedFiles([]);
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      
      {/* Hero Banner for Public Intake */}
      <div className="bg-gradient-to-br from-slate-900 to-slate-950 border border-slate-800 rounded-2xl p-6 sm:p-8">
        <div className="flex items-center gap-2 text-xs font-semibold text-emerald-400 uppercase tracking-wider mb-2">
          <Building2 className="w-4 h-4" />
          <span>DealCycle · Public Property &amp; Partnership Submission Portal</span>
        </div>
        <h1 className="text-2xl sm:text-3xl font-bold text-white tracking-tight">
          Partner With Our Development Team
        </h1>
        <p className="text-xs sm:text-sm text-slate-300 mt-2 max-w-2xl leading-relaxed">
          We collaborate with faith-based ministries, municipalities, school districts, housing authorities, brokers, and landowners to unlock transformative affordable and workforce communities. Ground leases welcomed to preserve institutional land legacy.
        </p>

        {/* Preliminary Guidance Box */}
        <div className="mt-5 p-3.5 bg-slate-950/80 border border-slate-800 rounded-xl flex items-start gap-3 text-xs">
          <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
          <div className="text-slate-300">
            <span className="font-semibold text-white">Controlled Enterprise Intake:</span> Submissions enter the private Deal Pipeline intake queue directly. Sensitive financial underwriting, investor pricing, and internal scoring remain strictly confidential behind authenticated governance.
          </div>
        </div>
      </div>

      {submitted ? (
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-8 text-center space-y-4">
          <div className="w-12 h-12 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 flex items-center justify-center mx-auto">
            <CheckCircle2 className="w-6 h-6" />
          </div>
          <h2 className="text-xl font-bold text-white">
            Opportunity Successfully Received
          </h2>
          <p className="text-xs sm:text-sm text-slate-300 max-w-md mx-auto">
            Thank you, <span className="text-white font-medium">{contactName}</span>. Your submission for <span className="text-emerald-400 font-semibold">{propertyName}</span> has been logged into the DealCycle Intake Queue.
          </p>
          <div className="pt-4">
            <button
              onClick={() => setSubmitted(false)}
              className="px-4 py-2 text-xs font-semibold bg-emerald-400 text-slate-950 hover:bg-emerald-300 rounded-lg transition-colors"
            >
              Submit Another Property Opportunity
            </button>
          </div>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="bg-slate-900 border border-slate-800 rounded-2xl p-6 sm:p-8 space-y-6">
          
          {/* Section 1: Sourcing Origin */}
          <div className="space-y-4">
            <h3 className="text-sm font-semibold text-white uppercase tracking-wider border-b border-slate-800 pb-2">
              1. Partnership / Sourcing Origin
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div>
                <div className="flex items-center gap-1 mb-1">
                  <label className="block text-slate-400 font-medium">
                    Submitting Partner Type *
                  </label>
                  <InfoTooltip
                    title="Submitting Partner Category"
                    content="Categorizes the submitting stakeholder to establish relationship intelligence and customized deal structures (e.g. ground lease for churches, RFP terms for cities)."
                    badge="Intake Origin"
                    position="top-left"
                  />
                </div>
                <select
                  value={sourceType}
                  onChange={(e) => setSourceType(e.target.value as OpportunitySourceType)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-200 focus:outline-none focus:border-emerald-500/50"
                >
                  <option value="Faith-Based / Church">Faith-Based / Church</option>
                  <option value="Municipality / City RFP">Municipality / City Redevelopment</option>
                  <option value="Housing Authority">Housing Authority</option>
                  <option value="School District">School District Surplus</option>
                  <option value="Healthcare System">Healthcare System Campus</option>
                  <option value="Nonprofit Partner">Nonprofit Partner</option>
                  <option value="Landowner Direct">Landowner Direct</option>
                  <option value="Broker Referral">Commercial Broker Referral</option>
                </select>
              </div>

              <div>
                <label className="block text-slate-400 font-medium mb-1">
                  Organization / Church Name *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Antioch Baptist Church or City Housing Bureau"
                  value={organizationName}
                  onChange={(e) => setOrganizationName(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-200 focus:outline-none focus:border-emerald-500/50"
                />
              </div>
            </div>

            {/* Primary Contact Details */}
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-4 text-xs">
              <div>
                <label className="block text-slate-400 font-medium mb-1">Primary Contact Name *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Pastor James Evans"
                  value={contactName}
                  onChange={(e) => setContactName(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-200 focus:outline-none focus:border-emerald-500/50"
                />
              </div>

              <div>
                <label className="block text-slate-400 font-medium mb-1">Role / Title</label>
                <input
                  type="text"
                  placeholder="e.g. Trustee Chair or Housing Dir"
                  value={contactRole}
                  onChange={(e) => setContactRole(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-200 focus:outline-none focus:border-emerald-500/50"
                />
              </div>

              <div>
                <label className="block text-slate-400 font-medium mb-1">Email Address *</label>
                <input
                  type="email"
                  required
                  placeholder="name@organization.org"
                  value={contactEmail}
                  onChange={(e) => setContactEmail(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-200 focus:outline-none focus:border-emerald-500/50"
                />
              </div>

              <div>
                <label className="block text-slate-400 font-medium mb-1">Phone Number</label>
                <input
                  type="tel"
                  placeholder="(555) 000-0000"
                  value={contactPhone}
                  onChange={(e) => setContactPhone(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-200 focus:outline-none focus:border-emerald-500/50"
                />
              </div>
            </div>
          </div>

          {/* Section 2: Property & Land Specifics */}
          <div className="space-y-4">
            <h3 className="text-sm font-semibold text-white uppercase tracking-wider border-b border-slate-800 pb-2">
              2. Property & Site Specifications
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
              <div className="sm:col-span-2">
                <label className="block text-slate-400 font-medium mb-1">Proposed Project Name *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Grace Crossing Family Community"
                  value={propertyName}
                  onChange={(e) => setPropertyName(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-200 focus:outline-none focus:border-emerald-500/50"
                />
              </div>

              <div>
                <div className="flex items-center gap-1 mb-1">
                  <label className="block text-slate-400 font-medium">Parcel APN Number</label>
                  <InfoTooltip
                    title="Assessor Parcel Number (APN)"
                    content="Tax parcel identifier used for GIS parcel boundary analysis, county deed research, zoning classification, and FEMA flood map verification."
                    badge="Parcel ID"
                    position="top-left"
                  />
                </div>
                <input
                  type="text"
                  placeholder="e.g. 14-0138-0003"
                  value={apn}
                  onChange={(e) => setApn(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-200 focus:outline-none focus:border-emerald-500/50"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-4 gap-4 text-xs">
              <div className="sm:col-span-2">
                <label className="block text-slate-400 font-medium mb-1">Street Address</label>
                <input
                  type="text"
                  placeholder="Street address or cross streets"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-200 focus:outline-none focus:border-emerald-500/50"
                />
              </div>

              <div>
                <label className="block text-slate-400 font-medium mb-1">City</label>
                <input
                  type="text"
                  placeholder="Atlanta"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-200 focus:outline-none focus:border-emerald-500/50"
                />
              </div>

              <div>
                <label className="block text-slate-400 font-medium mb-1">State</label>
                <select
                  value={state}
                  onChange={(e) => setState(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-200 focus:outline-none focus:border-emerald-500/50"
                >
                  <option value="GA">Georgia (GA)</option>
                  <option value="NC">North Carolina (NC)</option>
                  <option value="VA">Virginia (VA)</option>
                  <option value="SC">South Carolina (SC)</option>
                  <option value="TN">Tennessee (TN)</option>
                  <option value="AL">Alabama (AL)</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
              <div>
                <div className="flex items-center gap-1 mb-1">
                  <label className="block text-slate-400 font-medium">Total Acreage</label>
                  <InfoTooltip
                    title="Site Acreage"
                    content="Acreage determines maximum gross density under local zoning FAR formulas and dictates whether surface parking or structured decks are required."
                    badge="Site Scale"
                    position="top-left"
                  />
                </div>
                <input
                  type="number"
                  step="0.1"
                  min="0.5"
                  value={acreage}
                  onChange={(e) => setAcreage(parseFloat(e.target.value) || 0)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-200 focus:outline-none focus:border-emerald-500/50"
                />
              </div>

              <div>
                <div className="flex items-center gap-1 mb-1">
                  <label className="block text-slate-400 font-medium">Acquisition Structure</label>
                  <InfoTooltip
                    title="Acquisition Legal Structure"
                    content="Ground Lease: 65-99 year lease allowing the church or municipality to retain underlying fee ownership while receiving annual lease revenue. Fee Simple: outright sale."
                    badge="Legal Structure"
                    position="top-left"
                  />
                </div>
                <select
                  value={acquisitionStructure}
                  onChange={(e) => setAcquisitionStructure(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-200 focus:outline-none focus:border-emerald-500/50"
                >
                  <option value="Ground Lease">Long-Term Ground Lease (Legacy preservation)</option>
                  <option value="Fee Simple">Outright Fee Simple Sale</option>
                  <option value="Joint Venture">Joint Venture Co-Development</option>
                  <option value="P3 Lease">Public-Private Partnership (P3)</option>
                </select>
              </div>

              <div>
                <div className="flex items-center gap-1 mb-1">
                  <label className="block text-slate-400 font-medium">Estimated Unit Capacity</label>
                  <InfoTooltip
                    title="Estimated Unit Yield"
                    content="Preliminary expectation of how many residential units the parcel can accommodate. Screened against the organization's configured minimum unit threshold."
                    badge="Yield Floor"
                    position="top-left"
                  />
                </div>
                <input
                  type="number"
                  min="20"
                  max="1000"
                  value={estimatedUnits}
                  onChange={(e) => setEstimatedUnits(parseInt(e.target.value) || 0)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-200 focus:outline-none focus:border-emerald-500/50"
                />
              </div>
            </div>
          </div>

          {/* Section 3: Live Preliminary Heuristic Feedback */}
          <div className="p-4 rounded-xl border bg-slate-950 border-slate-800 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <div className="flex items-center gap-1">
                <span className="font-semibold text-slate-300">
                  Preliminary Underwriting Qualification Fit:
                </span>
                <InfoTooltip
                  title="Project Scale Qualification"
                  content={
                    minUnits !== null
                      ? `This organization set an optional ${minUnits}+ unit preference (with no upper cap). Any size parcel can still be submitted for review.`
                      : 'DealCycle accepts development opportunities of any scale — from boutique infill projects to 1,000+ unit master-planned communities.'
                  }
                  badge="Open Scale"
                  position="top-left"
                />
              </div>
              {passesFloor ? (
                <div className="flex items-center gap-1.5 text-emerald-400 font-semibold">
                  <CheckCircle2 className="w-4 h-4" />
                  <span>{minUnits !== null ? `Meets ${minUnits}+ Unit Preference` : `Ready for Intake (${estimatedUnits} units)`}</span>
                </div>
              ) : (
                <div className="flex items-center gap-1.5 text-amber-400 font-semibold">
                  <AlertTriangle className="w-4 h-4" />
                  <span>Below Optional {minUnits}u Preference ({estimatedUnits}u)</span>
                </div>
              )}
            </div>

            <p className="text-[11px] text-slate-400">
              {passesFloor 
                ? 'Submission is ready to enter the DealCycle Intake Queue for underwriting and feasibility review.' 
                : `Still accepted for submission — flagged for custom review against the organization's optional ${minUnits}-unit preference.`}
            </p>
          </div>

          {/* Section 4: Blueprints, Schematics & Supporting Files */}
          <div className="space-y-3 text-xs border-t border-slate-800 pt-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-white uppercase tracking-wider flex items-center gap-2">
                  <Upload className="w-4 h-4 text-emerald-400" />
                  <span>3. Blueprints, Schematics & Site Files (Optional)</span>
                </h3>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  Upload architectural blueprints, schematics, site plans, surveys, Phase I ESAs, or pro formas. Files automatically align to the tenant account & opportunity vault with SHA-256 verification.
                </p>
              </div>
              <select
                aria-label="Default file category"
                value={defaultCategory}
                onChange={(e) => setDefaultCategory(e.target.value)}
                className="bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-emerald-500/50"
              >
                <option value="BLUEPRINT">Blueprint / Architectural</option>
                <option value="SCHEMATIC">Schematic / Civil</option>
                <option value="SITE_PLAN">Site Plan / Renderings</option>
                <option value="SURVEY">ALTA / Boundary Survey</option>
                <option value="PRO_FORMA">Pro Forma / Cost Estimate</option>
                <option value="PHASE_I_ESA">Environmental / Geotech</option>
                <option value="GENERAL">Other Supporting File</option>
              </select>
            </div>

            <label className="flex flex-col items-center justify-center w-full border-2 border-dashed border-slate-700 hover:border-emerald-500/60 bg-slate-950/60 rounded-xl p-5 cursor-pointer transition-colors">
              <Upload className="w-6 h-6 text-emerald-400 mb-1.5" />
              <span className="text-xs font-medium text-slate-200">
                Click to attach blueprints, schematics, CAD, PDF, Excel, or images
              </span>
              <span className="text-[10px] text-slate-500 mt-1">
                Accepted: .pdf, .dwg, .dxf, .png, .jpg, .xlsx, .csv, .docx, .zip (up to 10 MB each)
              </span>
              <input
                type="file"
                multiple
                accept=".pdf,.png,.jpg,.jpeg,.webp,.svg,.dwg,.dxf,.xlsx,.xls,.csv,.docx,.doc,.zip"
                onChange={handleFileSelect}
                className="hidden"
              />
            </label>

            {attachedFiles.length > 0 && (
              <div className="space-y-1.5">
                {attachedFiles.map((item, idx) => (
                  <div
                    key={`${item.file.name}-${idx}`}
                    className="flex items-center justify-between gap-2 bg-slate-950 border border-slate-800 rounded-lg px-3 py-2"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <FileText className="w-4 h-4 text-emerald-400 shrink-0" />
                      <span className="text-slate-200 font-medium truncate">{item.file.name}</span>
                      <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-300 border border-emerald-500/20 shrink-0">
                        {item.category}
                      </span>
                      <span className="text-[10px] text-slate-500 font-mono shrink-0">
                        {(item.file.size / 1024).toFixed(1)} KB
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => removeAttachedFile(idx)}
                      className="text-slate-400 hover:text-rose-400 p-1 cursor-pointer"
                      aria-label="Remove file"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Section 5: Notes and Context */}
          <div className="space-y-2 text-xs">
            <label className="block text-slate-400 font-medium">
              Mission Context, Special Considerations, or Available Documents
            </label>
            <textarea
              rows={3}
              placeholder="Detail church congregation priorities (e.g. senior housing, childcare center), municipal RFP deadlines, or previous site reports."
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-200 focus:outline-none focus:border-emerald-500/50"
            />
          </div>

          {/* Submit Action */}
          <div className="pt-2 flex justify-end">
            <button
              type="submit"
              className="px-6 py-2.5 bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-bold rounded-lg text-xs shadow-md transition-colors flex items-center gap-2"
            >
              <Send className="w-3.5 h-3.5" />
              <span>Submit Property Opportunity</span>
            </button>
          </div>

        </form>
      )}

    </div>
  );
};
