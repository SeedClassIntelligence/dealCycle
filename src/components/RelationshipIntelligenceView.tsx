import React, { useState } from 'react';
import { OrganizationRecord } from '../types';
import { 
  Building2, 
  UserCheck, 
  Calendar, 
  MapPin, 
  Search, 
  History,
  ArrowLeft,
  ChevronRight,
  Plus
} from 'lucide-react';
import { InfoTooltip } from './InfoTooltip';
import { BRAND } from '../config/brandConfig';

interface RelationshipIntelligenceViewProps {
  organizations: OrganizationRecord[];
  onSelectDealFromOrg?: (dealName: string) => void;
  onAddOrganization?: (org: OrganizationRecord) => void;
}

export const RelationshipIntelligenceView: React.FC<RelationshipIntelligenceViewProps> = ({
  organizations,
  onAddOrganization,
}) => {
  const [selectedOrgId, setSelectedOrgId] = useState<string>(organizations[0]?.id || '');
  const [searchQuery, setSearchQuery] = useState('');
  const [mobileDetailViewActive, setMobileDetailViewActive] = useState(false);
  const [showAddForm, setShowAddForm] = useState(false);
  const [newName, setNewName] = useState('');
  const [newType, setNewType] = useState<OrganizationRecord['type']>('Faith-Based / Church');
  const [newCity, setNewCity] = useState('');
  const [newState, setNewState] = useState('NV');
  const [newLead, setNewLead] = useState('');

  const handleAddOrgSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim() || !onAddOrganization) return;
    const created: OrganizationRecord = {
      id: `crm-${Date.now()}`,
      name: newName.trim(),
      type: newType,
      city: newCity.trim() || 'Las Vegas',
      state: newState.trim().toUpperCase() || 'NV',
      relationshipLead: newLead.trim() || 'Development Lead',
      relationshipStatus: 'Active Partner',
      keyDecisionMakers: [],
      meetingHistory: [],
      stalledDealsHistory: [],
      knownPropertiesControlled: [],
      tags: [newType],
    };
    onAddOrganization(created);
    setSelectedOrgId(created.id);
    setNewName('');
    setNewCity('');
    setNewLead('');
    setShowAddForm(false);
  };

  const filteredOrgs = organizations.filter((org) =>
    org.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
    org.city.toLowerCase().includes(searchQuery.toLowerCase()) ||
    org.type.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const selectedOrg = organizations.find((o) => o.id === selectedOrgId) || organizations[0];

  const handleSelectOrgMobile = (id: string) => {
    setSelectedOrgId(id);
    setMobileDetailViewActive(true);
  };

  return (
    <div className="space-y-4 sm:space-y-6">
      
      {/* Header */}
      <div className="pb-3 sm:pb-4 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-1.5">
            <h2 className="text-lg sm:text-xl font-bold text-white tracking-tight">
              Institutional Memory &amp; Sourcing Engine
            </h2>
            <InfoTooltip 
              title="Institutional Relationship Intelligence"
              content={`Enterprise development requires remembering relationships across decades. When a church or city proposal doesn't work out initially, ${BRAND.name} preserves decision makers, land parcels, meeting notes, and follow-up milestones in PostgreSQL so institutional trust is never lost in an employee's inbox.`}
              badge="Institutional Memory"
              position="bottom-left"
            />
          </div>
          <p className="text-xs text-slate-400 mt-0.5">
            PostgreSQL-backed partner memory preserving churches, municipalities, CDCs, and land trusts across decades.
          </p>
        </div>
        {onAddOrganization && (
          <button
            type="button"
            onClick={() => setShowAddForm(!showAddForm)}
            className="px-3.5 py-2 rounded-lg bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-bold text-xs flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" /> Add Partner Org
          </button>
        )}
      </div>

      {showAddForm && (
        <form onSubmit={handleAddOrgSubmit} className="bg-slate-900 border border-emerald-500/40 rounded-xl p-4 grid sm:grid-cols-5 gap-3 text-xs">
          <input required value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="Partner Organization Name" className="sm:col-span-2 bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-200" />
          <select value={newType} onChange={(e) => setNewType(e.target.value as any)} className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-200">
            <option>Faith-Based / Church</option>
            <option>Municipality / City RFP</option>
            <option>Nonprofit / CDC</option>
            <option>Direct Owner</option>
            <option>Broker</option>
          </select>
          <input value={newCity} onChange={(e) => setNewCity(e.target.value)} placeholder="City (e.g., Las Vegas)" className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-200" />
          <input value={newState} onChange={(e) => setNewState(e.target.value)} placeholder="ST" maxLength={2} className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-200 uppercase font-mono" />
          <input value={newLead} onChange={(e) => setNewLead(e.target.value)} placeholder="Relationship Lead" className="sm:col-span-2 bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-200" />
          <div className="sm:col-span-3 flex justify-end gap-2">
            <button type="button" onClick={() => setShowAddForm(false)} className="px-3 py-1.5 text-slate-400 cursor-pointer">Cancel</button>
            <button type="submit" className="px-4 py-1.5 rounded-lg bg-emerald-400 text-slate-950 font-bold cursor-pointer">Save to PostgreSQL</button>
          </div>
        </form>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6">
        
        {/* Organizations Sidebar (Directory) */}
        <div className={`lg:col-span-4 space-y-3 ${mobileDetailViewActive ? 'hidden lg:block' : 'block'}`}>
          <div className="relative">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder="Search partner organizations..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full bg-slate-900 border border-slate-800 rounded-lg pl-9 pr-8 py-2 text-xs text-slate-200 placeholder:text-slate-500 focus:outline-none focus:border-emerald-500/50 min-h-[42px]"
            />
            <div className="absolute right-2.5 top-1/2 -translate-y-1/2">
              <InfoTooltip
                title="Partner Directory"
                content="Search partner churches, municipal housing directors, school board surplus committees, and nonprofit community land trusts."
                badge="Search Directory"
                position="bottom-left"
              />
            </div>
          </div>

          <div className="space-y-2">
            {filteredOrgs.map((org) => {
              const isSelected = org.id === selectedOrg?.id;
              return (
                <div
                  key={org.id}
                  onClick={() => handleSelectOrgMobile(org.id)}
                  className={`p-3.5 rounded-xl border cursor-pointer transition-all active:scale-98 ${
                    isSelected
                      ? 'bg-slate-900 border-emerald-500/50 text-white shadow-md'
                      : 'bg-slate-950/60 border-slate-800/80 text-slate-300 hover:border-slate-700'
                  }`}
                >
                  <div className="flex items-center justify-between text-xs mb-1">
                    <span className="font-semibold text-emerald-400 text-[11px]">{org.type}</span>
                    <span className="text-slate-400 text-[11px]">{org.city}, {org.state}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-semibold">{org.name}</h3>
                    <ChevronRight className="w-4 h-4 text-slate-600 lg:hidden" />
                  </div>
                  <div className="flex items-center gap-2 text-[11px] text-slate-400 mt-2">
                    <UserCheck className="w-3 h-3 text-slate-400 shrink-0" />
                    <span className="truncate">Lead: {org.relationshipLead}</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Organization Detail Panel */}
        {selectedOrg && (
          <div className={`lg:col-span-8 space-y-4 sm:space-y-6 ${!mobileDetailViewActive ? 'hidden lg:block' : 'block'}`}>
            
            {/* Mobile Back to Partner Directory Button */}
            <div className="lg:hidden">
              <button
                onClick={() => setMobileDetailViewActive(false)}
                className="flex items-center gap-1.5 text-xs font-semibold text-emerald-400 bg-slate-900 border border-slate-800 px-3 py-2 rounded-lg min-h-[44px]"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>← Back to Partner Directory</span>
              </button>
            </div>

            {/* Main Org Profile Card */}
            <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 sm:p-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pb-4 border-b border-slate-800">
                <div>
                  <div className="flex items-center gap-2 text-xs">
                    <span className="text-emerald-400 font-semibold">{selectedOrg.type}</span>
                    <span className="text-slate-500">·</span>
                    <span className="text-slate-400">{selectedOrg.city}, {selectedOrg.state}</span>
                  </div>
                  <h3 className="text-lg sm:text-xl font-bold text-white mt-1">
                    {selectedOrg.name}
                  </h3>
                </div>

                <div className="flex items-center gap-1.5 text-xs text-slate-400">
                  <span>Lead:</span>
                  <span className="font-semibold text-slate-200">{selectedOrg.relationshipLead}</span>
                </div>
              </div>

              {/* Key Decision Makers */}
              <div className="mt-4 sm:mt-5">
                <div className="flex items-center gap-1.5 mb-2.5">
                  <h4 className="text-xs font-semibold text-slate-400 uppercase tracking-wider">
                    Key Decision Makers & Governance
                  </h4>
                  <InfoTooltip
                    title="Decision-Maker Mapping"
                    content="Church pastors, board of trustees, finance chairs, or municipal directors who hold real voting approval authority for land dispositions and ground lease agreements."
                    badge="Stakeholder Map"
                    position="top-left"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {selectedOrg.keyDecisionMakers.map((dm, idx) => (
                    <div key={idx} className="bg-slate-950 p-3 sm:p-3.5 rounded-lg border border-slate-800 text-xs">
                      <div className="font-semibold text-white">{dm.name}</div>
                      <div className="text-emerald-400 text-[11px] font-medium">{dm.title}</div>
                      <div className="text-slate-400 text-[11px] mt-1 break-words">{dm.email} · {dm.phone}</div>
                      <p className="text-slate-300 text-[11px] mt-2 italic">
                        &quot;{dm.notes}&quot;
                      </p>
                    </div>
                  ))}
                </div>
              </div>

              {/* Known Properties Controlled by this Partner */}
              <div className="mt-5 sm:mt-6">
                <div className="flex items-center gap-1.5 mb-2.5">
                  <h4 className="text-xs font-semibold text-slate-400 uppercase tracking-wider">
                    Controlled Property Portfolio
                  </h4>
                  <InfoTooltip
                    title="Controlled Real Estate Assets"
                    content="Inventory of other land parcels, overflow parking lots, or surplus facilities owned by this entity that could become future development phases."
                    badge="Asset Tracking"
                    position="top-left"
                  />
                </div>
                <div className="space-y-2">
                  {selectedOrg.knownPropertiesControlled.map((prop, idx) => (
                    <div key={idx} className="bg-slate-950 p-3 rounded-lg border border-slate-800 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-1 sm:gap-2">
                      <div>
                        <div className="font-semibold text-slate-200 flex items-center gap-1.5">
                          <MapPin className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                          <span className="truncate">{prop.address}</span>
                          <span className="text-slate-400 font-mono shrink-0">({prop.acreage} Ac)</span>
                        </div>
                        <div className="text-slate-400 text-[11px] mt-0.5">
                          Current Use: {prop.currentUse} · Zoning: {prop.zoning}
                        </div>
                      </div>
                      <div className="text-emerald-400 font-medium text-[11px] sm:text-right">
                        {prop.notes}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Stalled Deals Memory */}
            <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 sm:p-5">
              <div className="flex items-center gap-1.5 mb-3">
                <h4 className="text-xs font-semibold text-slate-400 uppercase tracking-wider flex items-center gap-2">
                  <History className="w-4 h-4 text-amber-400" />
                  <span>Previous Proposals & Stalled Deals History</span>
                </h4>
                <InfoTooltip
                  title="Stalled Proposal Intelligence"
                  content="Details past attempts, reason the deal paused (e.g. congregation voting threshold, subsidy cycle timing), and agreed follow-up dates to re-engage when conditions shift."
                  badge="Deal History"
                  position="top-left"
                />
              </div>

              {selectedOrg.stalledDealsHistory.length === 0 ? (
                <p className="text-xs text-slate-400">No prior stalled proposals. First partnership engagement.</p>
              ) : (
                <div className="space-y-2.5">
                  {selectedOrg.stalledDealsHistory.map((deal, idx) => (
                    <div key={idx} className="bg-slate-950 p-3 sm:p-3.5 rounded-lg border border-slate-800 text-xs space-y-1">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-amber-300">{deal.dealName}</span>
                        <span className="font-mono text-slate-400">{deal.year}</span>
                      </div>
                      <p className="text-slate-300 text-[11px]">
                        <span className="text-slate-400 font-medium">Why it stalled:</span> {deal.stalledReason}
                      </p>
                      <div className="text-slate-400 text-[10px] pt-1">
                        Resolution / Follow-up: {deal.followUpDate}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Meeting History Log */}
            <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 sm:p-5">
              <div className="flex items-center gap-1.5 mb-3">
                <h4 className="text-xs font-semibold text-slate-400 uppercase tracking-wider flex items-center gap-2">
                  <Calendar className="w-4 h-4 text-emerald-400" />
                  <span>Meeting & Proposal Interaction Log</span>
                </h4>
                <InfoTooltip
                  title="Engagement History"
                  content="Log of all formal board presentations, pastoral meetings, municipal sessions, and developer MOUs."
                  badge="Activity Log"
                  position="top-left"
                />
              </div>

              <div className="space-y-2.5 sm:space-y-3">
                {selectedOrg.meetingHistory.map((m, idx) => (
                  <div key={idx} className="bg-slate-950 p-3 sm:p-3.5 rounded-lg border border-slate-800 text-xs space-y-1.5">
                    <div className="flex flex-col xs:flex-row xs:items-center justify-between gap-0.5">
                      <span className="font-mono text-emerald-400 font-semibold">{m.date}</span>
                      <span className="text-slate-400 text-[11px]">{m.attendees}</span>
                    </div>
                    <p className="text-slate-200">{m.summary}</p>
                    <div className="text-[11px] text-slate-400 pt-1 border-t border-slate-900">
                      <span className="text-slate-300 font-medium">Next Steps:</span> {m.nextSteps}
                    </div>
                  </div>
                ))}
              </div>
            </div>

          </div>
        )}

      </div>

    </div>
  );
};
