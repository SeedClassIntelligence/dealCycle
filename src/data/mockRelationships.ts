import { OrganizationRecord } from '../types';

export const mockOrganizations: OrganizationRecord[] = [
  {
    id: 'org-grace-temple',
    name: 'Grace Temple Baptist Church',
    type: 'Faith-Based / Church',
    city: 'Atlanta',
    state: 'GA',
    relationshipLead: 'Marcus Vance (VP Acquisitions)',
    relationshipStatus: 'Active Partner',
    keyDecisionMakers: [
      {
        name: 'Pastor Donald J. Holloway',
        title: 'Senior Pastor',
        email: 'dholloway@gracetempleatl.org',
        phone: '(404) 555-0142',
        notes: 'Chairs the Trustee Board; passionate about senior & family affordable housing in South Atlanta.'
      },
      {
        name: 'Sister Carolyn Reeves',
        title: 'Head of Board of Trustees',
        email: 'creeves@gracetempleatl.org',
        phone: '(404) 555-0199',
        notes: 'Former municipal auditor; values transparent audit trails and long-term ground lease revenue.'
      }
    ],
    meetingHistory: [
      {
        date: '2026-08-14',
        attendees: 'Marcus Vance, Pastor Holloway, Trustee Board (7 members)',
        summary: 'Presented concept for 156-unit family affordable housing on their surplus 6.8-acre south campus parcel.',
        nextSteps: 'Complete preliminary underwriting and soil test results before Congregation vote.'
      },
      {
        date: '2026-06-02',
        attendees: 'Marcus Vance, Sister Carolyn Reeves',
        summary: 'Reviewed ground lease structure vs joint venture ownership.',
        nextSteps: 'Draft 75-year ground lease term sheet with upfront base rent plus deferred developer fee share.'
      }
    ],
    stalledDealsHistory: [
      {
        dealName: 'Grace Manor Phase I (Corner Lot)',
        year: 2024,
        stalledReason: 'First attempt stalled because previous joint venture partner insisted on outright land sale rather than ground lease; trustees refused to alienate church legacy assets.',
        followUpDate: 'Resolved via 2026 ground lease structure.'
      }
    ],
    knownPropertiesControlled: [
      {
        address: '1420 Cascade Road SW, Atlanta, GA',
        acreage: 6.8,
        currentUse: 'Overflow gravel parking and unimproved woodland',
        zoning: 'MR-3 (Multi-Residential Infill)',
        notes: 'Primary site for Grace Temple Community Village under active underwriting.'
      },
      {
        address: '1510 Cascade Road SW, Atlanta, GA',
        acreage: 2.4,
        currentUse: 'Community youth annex & vacant parsonage',
        zoning: 'R-4 (Requires rezoning to multi-family)',
        notes: 'Potential Phase II site once Phase I receives LIHTC allocation.'
      }
    ],
    tags: ['Faith-Based', 'Atlanta Beltline Adjacent', 'Ground Lease Preferred', 'High Priority']
  },
  {
    id: 'org-city-redevelopment',
    name: 'City of Richmond Redevelopment & Housing Authority (RRHA)',
    type: 'Municipality / City RFP',
    city: 'Richmond',
    state: 'VA',
    relationshipLead: 'Evelyn Hayes (Director of Public Partnerships)',
    relationshipStatus: 'Active Partner',
    keyDecisionMakers: [
      {
        name: 'Darnell Washington, AICP',
        title: 'Director of Equitable Development',
        email: 'd.washington@rva-redev.gov',
        phone: '(804) 555-3312',
        notes: 'Oversees public land dispositions; strict requirement for min 125 units to amortize community amenities.'
      },
      {
        name: 'Mayor’s Office Liaison Alicia Patel',
        title: 'Senior Policy Advisor for Housing',
        email: 'alicia.patel@richmondgov.com',
        phone: '(804) 555-4819',
        notes: 'Can assist with expedited site plan hearings and local Housing Trust Fund gap awards.'
      }
    ],
    meetingHistory: [
      {
        date: '2026-09-12',
        attendees: 'Evelyn Hayes, Darnell Washington',
        summary: 'Reviewed Riverfront East RFP shortlist score. KGDG ranked #1 on financial closing track record.',
        nextSteps: 'Submit Investment Committee approved letter and preliminary bond inducement request.'
      }
    ],
    stalledDealsHistory: [
      {
        dealName: 'Manchester Warehouse Infill',
        year: 2023,
        stalledReason: 'City withdrew RFP due to historic district environmental covenants that would have capped height at 3 stories, failing density threshold.',
        followUpDate: 'Site re-released in 2025 as parkland; KGDG declined.'
      }
    ],
    knownPropertiesControlled: [
      {
        address: '800 E Main Canal District, Richmond, VA',
        acreage: 5.2,
        currentUse: 'Decommissioned municipal fleet storage yard',
        zoning: 'B-4 Central Business (High density residential permitted)',
        notes: 'Underwriting Riverfront East 184 units.'
      }
    ],
    tags: ['Municipal RFP', 'Local Trust Fund Available', 'P3 Structure']
  },
  {
    id: 'org-bethel-tabernacle',
    name: 'Bethel Tabernacle Church & Ministries',
    type: 'Faith-Based / Church',
    city: 'Charlotte',
    state: 'NC',
    relationshipLead: 'Marcus Vance',
    relationshipStatus: 'Active Partner',
    keyDecisionMakers: [
      {
        name: 'Bishop Arthur Sterling',
        title: 'Presiding Bishop',
        email: 'bishop.sterling@bethelchar.org',
        phone: '(704) 555-8831',
        notes: 'Commands deep respect in West Charlotte; insists on childcare and job training incubator in ground floor space.'
      }
    ],
    meetingHistory: [
      {
        date: '2026-07-22',
        attendees: 'Marcus Vance, Bishop Sterling, General Counsel',
        summary: 'Negotiated 99-year ground lease and agreed to 142 units of workforce & senior housing.',
        nextSteps: 'Executing Phase I ESA and boundary survey.'
      }
    ],
    stalledDealsHistory: [],
    knownPropertiesControlled: [
      {
        address: '3200 West Blvd, Charlotte, NC',
        acreage: 8.1,
        currentUse: 'Church sanctuary + 5.5 acres undeveloped field',
        zoning: 'MUDD-O (Mixed Use Development)',
        notes: 'Site for Bethel Tabernacle Commons.'
      }
    ],
    tags: ['Faith-Based', 'Charlotte', '99-Yr Lease', 'Childcare Component']
  },
  {
    id: 'org-wake-school-district',
    name: 'Wake County Public School System (Surplus Board)',
    type: 'School District',
    city: 'Raleigh',
    state: 'NC',
    relationshipLead: 'Evelyn Hayes',
    relationshipStatus: 'Cultivating',
    keyDecisionMakers: [
      {
        name: 'Dr. Katherine Sanders',
        title: 'Chief Operating Officer & Facilities',
        email: 'ksanders@wcpss.net',
        phone: '(919) 555-9021',
        notes: 'Seeking teacher-workforce housing preference on decommissioned middle school parcels.'
      }
    ],
    meetingHistory: [
      {
        date: '2026-08-05',
        attendees: 'Evelyn Hayes, Dr. Sanders, School Board Attorney',
        summary: 'Explored legal mechanisms for teacher leasing preference under state fair housing statutes.',
        nextSteps: 'Provide legal memo on local workforce housing preference.'
      }
    ],
    stalledDealsHistory: [
      {
        dealName: 'Old Garner Elementary Site',
        year: 2024,
        stalledReason: 'Asbestos abatement estimate exceeded $1.8M and county commissioner pushback over bus routing.',
        followUpDate: 'Follow-up planned Q1 2027 if state brownfield remediation tax credit passes.'
      }
    ],
    knownPropertiesControlled: [
      {
        address: '1200 Rock Quarry Rd, Raleigh, NC',
        acreage: 9.4,
        currentUse: 'Decommissioned administration annex',
        zoning: 'O&I (Office & Institutional)',
        notes: 'Intake record created: Lincoln School District Surplus.'
      }
    ],
    tags: ['Surplus School', 'Workforce Housing', 'Legislative Preference']
  }
];
