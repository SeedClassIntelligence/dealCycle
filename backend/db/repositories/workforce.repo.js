// ══════════════════════════════════════════════════════════════
// db/repositories/workforce.repo.js
// Development-Aligned Workforce & CDC Impact Repository
// Enforces 3-Record Separation (Classroom / Work / Confidential CHW)
// ══════════════════════════════════════════════════════════════
const { query } = require('../pool');

const DEFAULT_SEVEN_GATES = [
  { gate: 0, name: 'Readiness Screen', target: 'T-20 wks', deliverable: 'Screen scored; director approves or declines', status: 'complete' },
  { gate: 1, name: 'Agreements', target: 'T-14 wks', deliverable: 'Partnership, GC & host addenda signed; COI on file; funding plan complete', status: 'complete' },
  { gate: 2, name: 'Setup', target: 'T-8 wks', deliverable: 'Classroom space secured; instructors & liaison named; cohort calendar set', status: 'complete' },
  { gate: 3, name: 'Recruitment & Intake', target: 'T-6 to T-1', deliverable: 'Applicants screened & hired; IDPs and voluntary consents signed', status: 'in-progress' },
  { gate: 4, name: 'Launch', target: 'T (Week 1)', deliverable: 'Week 1 begins; GC site orientation & PPE complete; daily hours log live', status: 'not-started' },
  { gate: 5, name: 'Completion & Transition', target: 'T+12 wks', deliverable: 'OSHA-30/CPR cards, hours-by-trade reports, union apps, transfer packets', status: 'not-started' },
  { gate: 6, name: 'Closeout', target: 'End', deliverable: 'Aggregate outcome report, quality review, placement package updated', status: 'not-started' },
];

async function ensurePlacement(organizationId, projectId) {
  const { rows } = await query(
    'SELECT * FROM workforce_placements WHERE organization_id = $1 AND project_id = $2',
    [organizationId, projectId]
  );
  if (rows.length > 0) return rows[0];

  const id = `wfp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const { rows: inserted } = await query(`
    INSERT INTO workforce_placements (id, organization_id, project_id, training_location, next_continuity_project, gates_json)
    VALUES ($1, $2, $3, 'On-Site / Partner Community Classroom', 'Next Partner Development in Pipeline', $4::jsonb)
    RETURNING *
  `, [id, organizationId, projectId, JSON.stringify(DEFAULT_SEVEN_GATES)]);
  return inserted[0];
}

async function getProjectWorkforceOverview(organizationId, projectId, canViewConfidentialSupport = false) {
  const placement = await ensurePlacement(organizationId, projectId);

  const [partRes, hoursRes, supportCountRes] = await Promise.all([
    query('SELECT * FROM workforce_participants WHERE organization_id = $1 AND project_id = $2 ORDER BY created_at ASC', [organizationId, projectId]),
    query('SELECT * FROM workforce_hours_logs WHERE organization_id = $1 AND project_id = $2 ORDER BY work_date DESC, created_at DESC', [organizationId, projectId]),
    query('SELECT COUNT(*)::int AS total, COUNT(*) FILTER (WHERE medicaid_enrolled)::int AS medicaid_count FROM workforce_support_records WHERE organization_id = $1 AND project_id = $2', [organizationId, projectId]),
  ]);

  let supportRecords = null;
  if (canViewConfidentialSupport) {
    const supRes = await query(
      'SELECT * FROM workforce_support_records WHERE organization_id = $1 AND project_id = $2 ORDER BY created_at DESC',
      [organizationId, projectId]
    );
    supportRecords = supRes.rows;
  }

  const participants = partRes.rows;
  const hoursLogs = hoursRes.rows;

  const totalOnSiteHours = hoursLogs.reduce((s, h) => s + Number(h.hours || 0), 0);
  const section3Hours = hoursLogs.filter((h) => h.section3_eligible).reduce((s, h) => s + Number(h.hours || 0), 0);
  const oshaCertified = participants.filter((p) => p.osha30_issued).length;
  const cprCertified = participants.filter((p) => p.cpr_issued).length;
  const transferReady = participants.filter((p) => p.transfer_packet_ready).length;

  const hoursByTrade = {};
  for (const h of hoursLogs) {
    hoursByTrade[h.trade] = (hoursByTrade[h.trade] || 0) + Number(h.hours || 0);
  }

  return {
    placement,
    participants,
    hoursLogs,
    supportRecords, // null unless caller has CHW/Clinical/Admin clearance
    aggregates: {
      enrolledCount: participants.length,
      oshaCertified,
      cprCertified,
      transferReady,
      totalOnSiteHours,
      section3Hours,
      section3Pct: totalOnSiteHours > 0 ? Math.round((section3Hours / totalOnSiteHours) * 100) : 0,
      supportCasesCount: supportCountRes.rows[0]?.total || 0,
      medicaidEnrolledCount: supportCountRes.rows[0]?.medicaid_count || 0,
      hoursByTrade,
    },
  };
}

async function updatePlacement(organizationId, projectId, data) {
  const existing = await ensurePlacement(organizationId, projectId);
  const { rows } = await query(`
    UPDATE workforce_placements SET
      enabled = $1,
      cdc_partner = $2,
      gc_partner = $3,
      training_location = $4,
      cohort_size_target = $5,
      supervision_ratio = $6,
      next_continuity_project = $7,
      project_pct_complete = $8,
      gates_json = $9::jsonb,
      updated_at = NOW()
    WHERE id = $10
    RETURNING *
  `, [
    data.enabled !== undefined ? Boolean(data.enabled) : existing.enabled,
    data.cdcPartner || existing.cdc_partner,
    data.gcPartner || existing.gc_partner,
    data.trainingLocation !== undefined ? data.trainingLocation : existing.training_location,
    Number(data.cohortSizeTarget || existing.cohort_size_target),
    data.supervisionRatio || existing.supervision_ratio,
    data.nextContinuityProject !== undefined ? data.nextContinuityProject : existing.next_continuity_project,
    data.projectPctComplete !== undefined ? Number(data.projectPctComplete) : existing.project_pct_complete,
    JSON.stringify(Array.isArray(data.gates) ? data.gates : existing.gates_json),
    existing.id,
  ]);
  return rows[0];
}

async function addParticipant(organizationId, projectId, data) {
  const id = `wfp_u_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const { rows } = await query(`
    INSERT INTO workforce_participants (
      id, organization_id, project_id, full_name, cohort_number, stage,
      primary_trade, classroom_hours, attendance_pct, osha30_issued, cpr_issued,
      idp_closed, competency_signoffs, transfer_packet_ready
    ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)
    RETURNING *
  `, [
    id,
    organizationId,
    projectId,
    String(data.fullName || 'New Participant').trim(),
    Number(data.cohortNumber || 1),
    data.stage || 'training',
    data.primaryTrade || 'Carpentry & Framing',
    Number(data.classroomHours || 0),
    Number(data.attendancePct || 100),
    Boolean(data.osha30Issued),
    Boolean(data.cprIssued),
    Boolean(data.idpClosed),
    Number(data.competencySignoffs || 0),
    Boolean(data.transferPacketReady),
  ]);
  return rows[0];
}

async function addHoursLog(organizationId, projectId, data) {
  const id = `wfh_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const { rows } = await query(`
    INSERT INTO workforce_hours_logs (
      id, organization_id, project_id, participant_id, participant_name,
      work_date, employer, trade, tasks_performed, hours,
      competency_item, supervisor_name, supervisor_signed, section3_eligible
    ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)
    RETURNING *
  `, [
    id,
    organizationId,
    projectId,
    data.participantId || null,
    String(data.participantName || '').trim(),
    data.workDate || new Date().toISOString().slice(0, 10),
    String(data.employer || 'General Contractor Partner').trim(),
    String(data.trade || 'General Site').trim(),
    String(data.tasksPerformed || '').trim(),
    Number(data.hours || 4),
    data.competencyItem || null,
    String(data.supervisorName || 'Site Supervisor').trim(),
    data.supervisorSigned !== false,
    data.section3Eligible !== false,
  ]);
  return rows[0];
}

async function addSupportRecord(organizationId, projectId, data) {
  const id = `wfs_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const { rows } = await query(`
    INSERT INTO workforce_support_records (
      id, organization_id, project_id, participant_code, chw_name,
      clinical_supervisor, barrier_category, voluntary_consent,
      medicaid_enrolled, followup_stage, referral_summary
    ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
    RETURNING *
  `, [
    id,
    organizationId,
    projectId,
    String(data.participantCode || `P-${Math.floor(100 + Math.random() * 899)}`).trim(),
    String(data.chwName || 'Certified CHW').trim(),
    String(data.clinicalSupervisor || 'Clinical Supervisor (NV Certified)').trim(),
    String(data.barrierCategory || 'Transportation').trim(),
    data.voluntaryConsent !== false,
    Boolean(data.medicaidEnrolled),
    data.followupStage || 'active',
    String(data.referralSummary || '').trim(),
  ]);
  return rows[0];
}

module.exports = {
  DEFAULT_SEVEN_GATES,
  getProjectWorkforceOverview,
  updatePlacement,
  addParticipant,
  addHoursLog,
  addSupportRecord,
};
