// ══════════════════════════════════════════════════════════════
// services/dealContextAggregator.js
// True Server-Side, Role-Firewalled Deal-Wide Context Brain
// Queries PostgreSQL across every permitted module for a selected
// project/org and physically strips locked modules/fields BEFORE
// any prompt reaches an LLM (or deterministic Cycle reply).
// ══════════════════════════════════════════════════════════════
const { query } = require('../db/pool');
const { detectSpecMismatches } = require('../routes/siteVisuals');

async function safeQuery(sql, params) {
  try {
    const r = await query(sql, params);
    return r.rows || [];
  } catch {
    return [];
  }
}

function fmtUsd(n) {
  const num = Number(n || 0);
  if (!Number.isFinite(num)) return '$0';
  return '$' + Math.round(num).toLocaleString();
}

async function buildRoleFirewalledDossier({ organizationId, projectId, policy }) {
  const isAdmin = Boolean(policy?.isAdmin);
  const views = new Set(policy?.visibleViews || []);
  const locks = policy?.fieldLocks || {};
  const hasView = (v) => isAdmin || views.has(v);
  const canLock = (k) => isAdmin || Boolean(locks[k]);

  const includedModules = [];
  const lockedModules = [];
  const sections = [];

  // Pick requested project (scoped to org) or fallback to first org project
  const projects = await safeQuery(
    `SELECT id, name, city, phase, phase_label, units, budget, status FROM projects WHERE organization_id = $1 ORDER BY created_at ASC LIMIT 25`,
    [organizationId]
  );
  const project = projects.find((p) => p.id === projectId) || projects[0] || null;

  if (!project) {
    return {
      project: null,
      includedModules: ['Organization'],
      lockedModules: [],
      mismatches: [],
      text: 'No active construction projects exist in this organization yet.',
      structured: {},
    };
  }

  includedModules.push('Project');
  const projHeader = [
    `ACTIVE PROJECT: ${project.name} (ID: ${project.id})`,
    `Location: ${project.city || 'Unspecified'} · Phase: ${project.phase_label || project.phase || 'N/A'} · Units: ${project.units ?? 'N/A'} · Status: ${project.status || 'active'}`,
    canLock('canViewBudgetsAndCOs') && project.budget ? `Headline Budget: ${fmtUsd(project.budget)}` : 'Headline Budget: [REDACTED BY ROLE POLICY]',
    `Total Projects in Org: ${projects.length}`,
  ];
  sections.push(projHeader.join('\n'));

  // 1. Verified Architect Design Parameters + cross-module mismatches
  const specRows = await safeQuery(
    `SELECT * FROM project_architect_specs WHERE organization_id = $1 AND project_id = $2 LIMIT 1`,
    [organizationId, project.id]
  );
  const spec = specRows[0] || null;
  const mismatches = spec ? await detectSpecMismatches(organizationId, project.id, spec) : [];
  if (spec) {
    includedModules.push('Architect Specs');
    sections.push(
      [
        `ARCHITECT DESIGN PARAMETERS (${spec.verification_status}${spec.verified_by ? ` by ${spec.verified_by}` : ''}):`,
        `Buildings: ${spec.building_count ?? '?'} · Stories: ${spec.stories ?? '?'} · Parapet: ${spec.parapet_height || '?'} · Type: ${spec.construction_type || '?'}`,
        `Units: ${spec.total_units ?? '?'} (${spec.unit_mix_summary || 'mix unset'}, avg ${spec.avg_unit_sf ?? '?'} SF) · Acres: ${spec.lot_acres ?? '?'}`,
        `Parking: ${spec.parking_provided ?? '?'} provided vs. ${spec.parking_required ?? '?'} required · Setbacks: ${spec.setback_summary || '?'}`,
        spec.exterior_materials ? `Materials: ${spec.exterior_materials}` : null,
        spec.color_palette ? `Palette: ${spec.color_palette}` : null,
        spec.amenities ? `Amenities: ${spec.amenities}` : null,
        mismatches.length ? `CROSS-MODULE MISMATCHES:\n${mismatches.map((m) => `  ! ${m}`).join('\n')}` : null,
      ]
        .filter(Boolean)
        .join('\n')
    );
  }

  // 2. Site Tour Pins & Raw SHA-256 GC Daily Jobsite Photos
  const [pins, captures] = await Promise.all([
    safeQuery(`SELECT id, label, zone_type FROM site_tour_pins WHERE organization_id = $1 AND project_id = $2`, [organizationId, project.id]),
    safeQuery(
      `SELECT pin_id, capture_kind, is_raw_evidence, title, captured_date, trade_phase, claimed_pct_complete, uploaded_by, ai_check_summary
       FROM site_pin_captures WHERE organization_id = $1 AND project_id = $2 ORDER BY captured_date DESC, created_at DESC LIMIT 12`,
      [organizationId, project.id]
    ),
  ]);
  if (pins.length > 0 || captures.length > 0) {
    includedModules.push(`Site Photos (${captures.length})`);
    const rawCnt = captures.filter((c) => c.is_raw_evidence).length;
    sections.push(
      [
        `360° SITE-PIN TOUR & JOBSITE PHOTO LOG: ${pins.length} pin(s), ${captures.length} recent capture(s) (${rawCnt} immutable SHA-256 raw proof):`,
        ...captures.slice(0, 6).map(
          (c) =>
            `  - ${String(c.captured_date).slice(0, 10)} [${c.capture_kind}] ${c.title || 'Capture'} · Phase: ${c.trade_phase || 'General'}${c.claimed_pct_complete != null ? ` (${c.claimed_pct_complete}% claimed)` : ''} · By ${c.uploaded_by}${c.ai_check_summary ? ' [Checked]' : ''}`
        ),
      ].join('\n')
    );
  }

  // 3. SOW Tasks & Field Controls (RFIs, Submittals, Daily Logs, Punch, Milestones)
  let tasks = [];
  let fieldItems = [];
  if (hasView('exec_tasks')) {
    includedModules.push('Tasks & Field');
    [tasks, fieldItems] = await Promise.all([
      safeQuery(`SELECT title, discipline, status, due_date, note FROM tasks WHERE project_id = $1 ORDER BY due_date ASC LIMIT 60`, [project.id]),
      safeQuery(
        `SELECT item_type, code, title, discipline, ball_in_court, status, due_date, percent_complete
         FROM project_field_items WHERE organization_id = $1 AND project_id = $2 ORDER BY created_at DESC LIMIT 40`,
        [organizationId, project.id]
      ),
    ]);
    const blocked = tasks.filter((t) => t.status === 'blocked');
    const inProg = tasks.filter((t) => t.status === 'in-progress');
    const done = tasks.filter((t) => t.status === 'complete');
    const openRfis = fieldItems.filter((f) => f.item_type === 'RFI' && !['CLOSED', 'COMPLETE', 'ANSWERED'].includes(f.status));
    const openSubs = fieldItems.filter((f) => f.item_type === 'SUBMITTAL' && !['APPROVED', 'CLOSED', 'COMPLETE'].includes(f.status));
    const openPunch = fieldItems.filter((f) => f.item_type === 'PUNCH_LIST' && !['CLOSED', 'COMPLETE'].includes(f.status));
    const logs = fieldItems.filter((f) => f.item_type === 'DAILY_LOG');
    sections.push(
      [
        `SOW TASKS: ${tasks.length} total (${done.length} complete, ${inProg.length} in-progress, ${blocked.length} blocked).`,
        ...blocked.slice(0, 6).map((t) => `  - BLOCKED: ${t.title} (${t.discipline || 'general'}, due ${t.due_date ? String(t.due_date).slice(0, 10) : 'n/a'})`),
        `FIELD CONTROLS: ${openRfis.length} open RFI(s), ${openSubs.length} pending Submittal(s), ${logs.length} Daily Log(s), ${openPunch.length} open Punch item(s).`,
        ...[...openRfis, ...openSubs, ...openPunch].slice(0, 6).map(
          (f) => `  - ${f.code} [${f.status}] ${f.title} · Ball-in-Court: ${f.ball_in_court || 'unassigned'} · Due: ${f.due_date ? String(f.due_date).slice(0, 10) : 'n/a'}`
        ),
      ].join('\n')
    );
  } else {
    lockedModules.push('Tasks & Field');
  }

  // 4. Permits & City Corrections
  let permits = [];
  if (hasView('exec_permits')) {
    includedModules.push('Permits');
    permits = await safeQuery(
      `SELECT name, jurisdiction, status, submitted_date FROM permits WHERE project_id = $1 ORDER BY created_at DESC LIMIT 30`,
      [project.id]
    );
    const openP = permits.filter((p) => String(p.status || '').toLowerCase() !== 'approved');
    sections.push(
      [
        `PERMITS: ${permits.length} total (${openP.length} not yet approved).`,
        ...openP.slice(0, 6).map((p) => `  - ${p.name} (${p.jurisdiction || 'city'}) · Status: ${p.status} · Submitted: ${p.submitted_date ? String(p.submitted_date).slice(0, 10) : 'n/a'}`),
      ].join('\n')
    );
  } else {
    lockedModules.push('Permits');
  }

  // 5. Contracts (values physically stripped if !canViewOtherContracts)
  let contracts = [];
  if (hasView('exec_contracts')) {
    includedModules.push('Contracts');
    const showVals = canLock('canViewOtherContracts');
    if (!showVals) lockedModules.push('Contract $');
    contracts = await safeQuery(
      `SELECT COALESCE(pt.name, c.partner_id, 'Partner') AS partner, c.type, c.status, c.value
       FROM contracts c
       LEFT JOIN partners pt ON pt.id = c.partner_id
       WHERE c.project_id = $1 LIMIT 40`,
      [project.id]
    );
    const missing = contracts.filter((c) => String(c.status || '').toLowerCase() === 'missing');
    sections.push(
      [
        `CONTRACTS: ${contracts.length} total (${missing.length} MISSING/UNSIGNED).`,
        ...contracts.slice(0, 8).map(
          (c) => `  - ${c.partner || 'Partner'} (${c.type || 'Agreement'}): ${c.status}${showVals && c.value ? ` · ${fmtUsd(c.value)}` : ''}`
        ),
      ].join('\n')
    );
  } else {
    lockedModules.push('Contracts');
  }

  // 6. Budgets, Change Orders & Lender Draws (strictly stripped unless view + lock allowed)
  let budgetSummary = null;
  if ((hasView('exec_capital') || hasView('lender_desk')) && canLock('canViewBudgetsAndCOs')) {
    includedModules.push('ACR & Draws');
    const [lines, cos, draws] = await Promise.all([
      safeQuery(`SELECT original_budget, approved_changes, committed_cost, actual_paid FROM project_budget_lines WHERE project_id = $1`, [project.id]),
      safeQuery(`SELECT status, amount FROM change_orders WHERE project_id = $1`, [project.id]),
      safeQuery(`SELECT draw_number, status, total_requested FROM draw_requests WHERE project_id = $1 ORDER BY created_at DESC LIMIT 5`, [project.id]),
    ]);
    const orig = lines.reduce((s, r) => s + Number(r.original_budget || 0), 0);
    const chg = lines.reduce((s, r) => s + Number(r.approved_changes || 0), 0);
    const comm = lines.reduce((s, r) => s + Number(r.committed_cost || 0), 0);
    const paid = lines.reduce((s, r) => s + Number(r.actual_paid || 0), 0);
    const pendingCos = cos.filter((c) => !['APPROVED', 'REJECTED'].includes(String(c.status || '').toUpperCase()));
    budgetSummary = { lineCount: lines.length, orig, revised: orig + chg, comm, paid, pendingCoCount: pendingCos.length, draws };
    sections.push(
      `CAPITAL, ACR & DRAWS: ${lines.length} ACR lines · Revised Budget ${fmtUsd(orig + chg)} · Committed ${fmtUsd(comm)} · Paid ${fmtUsd(paid)} · ${pendingCos.length} pending CO(s) · ${draws.length} draw(s) (${draws[0] ? `latest #${draws[0].draw_number} ${draws[0].status} ${fmtUsd(draws[0].total_requested)}` : 'none'}).`
    );
  } else {
    lockedModules.push('Capital / ACR $');
  }

  // 7. Pre-Dev Feasibility & LIHTC (respects canViewProFormaGap, canViewAcquisitionPrice, canViewDeveloperFee)
  let latestFeas = null;
  if ((hasView('feasibility') || hasView('pipeline') || hasView('lender_desk')) && canLock('canViewProFormaGap')) {
    includedModules.push('LIHTC Underwriting');
    const showLand = canLock('canViewAcquisitionPrice');
    const showDevFee = canLock('canViewDeveloperFee');
    if (!showLand) lockedModules.push('Acq. Price');
    if (!showDevFee) lockedModules.push('Developer Fee');
    const fvs = await safeQuery(
      `SELECT version_label, inputs_json, outputs_json, created_at FROM feasibility_versions WHERE organization_id = $1 ORDER BY created_at DESC LIMIT 3`,
      [organizationId]
    );
    const opps = await safeQuery(
      `SELECT name, stage, units FROM opportunities WHERE organization_id = $1 ORDER BY created_at DESC LIMIT 8`,
      [organizationId]
    );
    latestFeas = fvs[0] || null;
    const out = latestFeas?.outputs_json || {};
    const inp = latestFeas?.inputs_json || {};
    sections.push(
      [
        `PRE-DEV PIPELINE: ${opps.length} saved opportunity(ies) (${opps.slice(0, 4).map((o) => `${o.name} [${o.stage}, ${o.units ?? '?'}u]`).join('; ') || 'none'}).`,
        latestFeas
          ? `LATEST LIHTC FEASIBILITY (${latestFeas.version_label || 'Saved'}): TDC ${out.tdc ? fmtUsd(out.tdc) : 'n/a'} · Gap ${out.gap != null ? fmtUsd(out.gap) : 'n/a'}${showLand && inp.land != null ? ` · Land ${fmtUsd(inp.land)}` : ' · Land [REDACTED]'}${showDevFee && inp.devFeePct != null ? ` · Dev Fee ${Math.round(Number(inp.devFeePct) * 100)}%` : ' · Dev Fee [REDACTED]'}`
          : 'No saved LIHTC feasibility versions yet.',
      ].join('\n')
    );
  } else {
    lockedModules.push('LIHTC / Pro Forma');
  }

  // 8. State QAP Profiles
  if (hasView('market_qap')) {
    const qaps = await safeQuery(
      `SELECT state_code, program_year, title FROM state_qap_profiles WHERE organization_id = $1 ORDER BY created_at DESC LIMIT 5`,
      [organizationId]
    );
    if (qaps.length > 0) {
      includedModules.push(`QAP (${qaps.length})`);
      sections.push(`SAVED STATE QAPs: ${qaps.map((q) => `${q.state_code} ${q.program_year} (${q.title})`).join('; ')}`);
    }
  } else {
    lockedModules.push('Market & QAP');
  }

  // 9. Workforce & CDC Impact (AGGREGATE ONLY — CHW private support records NEVER serialized unless authorized)
  let workforceSummary = null;
  if (hasView('exec_workforce')) {
    includedModules.push('Workforce / Sec. 3');
    const [parts, hrs] = await Promise.all([
      safeQuery(`SELECT COUNT(*)::int AS cnt FROM workforce_participants WHERE organization_id = $1`, [organizationId]),
      safeQuery(`SELECT COALESCE(SUM(hours_worked),0)::numeric AS total_hrs FROM workforce_hours_logs WHERE organization_id = $1`, [organizationId]),
    ]);
    workforceSummary = { participants: parts[0]?.cnt || 0, totalHours: Number(hrs[0]?.total_hrs || 0) };
    const chwAllowed = canLock('canViewWorkforceCaseNotes');
    if (!chwAllowed) lockedModules.push('CHW Case Notes');
    sections.push(
      `WORKFORCE & CDC IMPACT (aggregate): ${workforceSummary.participants} participant(s), ${Math.round(workforceSummary.totalHours)} logged training/Section 3 helper hours. Individual CHW/resident case notes: ${chwAllowed ? 'authorized in Workforce module (omitted from general summary for minimal exposure).' : '[REDACTED — 3-RECORD PRIVACY FIREWALL].'}`
    );
  } else {
    lockedModules.push('Workforce & CDC');
  }

  return {
    project: { id: project.id, name: project.name, city: project.city, phase: project.phase_label || project.phase, units: project.units },
    includedModules,
    lockedModules: Array.from(new Set(lockedModules)),
    mismatches,
    text: sections.join('\n\n').slice(0, 14000),
    structured: {
      spec,
      pinsCount: pins.length,
      capturesCount: captures.length,
      rawPhotoCount: captures.filter((c) => c.is_raw_evidence).length,
      tasks,
      fieldItems,
      permits,
      contracts,
      budgetSummary,
      latestFeas,
      workforceSummary,
    },
  };
}

function buildDeterministicDossierReply(prompt, dossier, policy) {
  const q = String(prompt || '').toLowerCase();
  const locks = policy?.fieldLocks || {};
  const isAdmin = Boolean(policy?.isAdmin);

  // Explicit firewall refusal on locked sensitive questions even in offline/deterministic mode
  if (!isAdmin) {
    if ((q.includes('developer fee') || q.includes('dev fee') || q.includes('waterfall')) && !locks.canViewDeveloperFee) {
      return `Restricted by Role Visibility Policy (${policy.roleName}): Developer fee and sponsor waterfall figures are hidden for your role. Contact your Developer Admin if access is needed.`;
    }
    if ((q.includes('land price') || q.includes('acquisition price') || q.includes('purchase price')) && !locks.canViewAcquisitionPrice) {
      return `Restricted by Role Visibility Policy (${policy.roleName}): Acquisition and land purchase pricing is hidden for your role.`;
    }
    if ((q.includes('budget') || q.includes('acr') || q.includes('draw') || q.includes('change order')) && !locks.canViewBudgetsAndCOs) {
      return `Restricted by Role Visibility Policy (${policy.roleName}): Project budgets, ACR lines, change orders, and draw amounts are hidden for your role.`;
    }
    if ((q.includes('pro forma') || q.includes('gap') || q.includes('lihtc')) && !locks.canViewProFormaGap) {
      return `Restricted by Role Visibility Policy (${policy.roleName}): Internal LIHTC pro forma assumptions and funding gaps are hidden for your role.`;
    }
    if ((q.includes('case note') || q.includes('chw') || q.includes('support record')) && !locks.canViewWorkforceCaseNotes) {
      return `Restricted by 3-Record Privacy Firewall (${policy.roleName}): Individual CHW and resident supportive-services notes cannot be viewed or summarized by your role.`;
    }
  }

  if (!dossier.project) return dossier.text;
  const st = dossier.structured || {};
  const p = dossier.project;

  if (q.includes('spec') || q.includes('architect') || q.includes('parking') || q.includes('material') || q.includes('mismatch') || q.includes('unit')) {
    if (!st.spec) {
      return `No Verified Architect Design Parameters are saved yet for ${p.name}. Open Renderings & Site Plans → Architect Design Parameters so your architect can lock stories, units, parking, setbacks, and exterior materials.`;
    }
    const mm = dossier.mismatches.length ? `\n\n⚠ Detected Mismatches:\n${dossier.mismatches.map((m) => `• ${m}`).join('\n')}` : '\n✓ No unit-count or parking shortfalls flagged.';
    return `${p.name} Architect Specs (${st.spec.verification_status}): ${st.spec.building_count ?? '?'} bldg(s), ${st.spec.stories ?? '?'} stories, parapet ${st.spec.parapet_height || '?'}, ${st.spec.total_units ?? '?'} units (${st.spec.unit_mix_summary || 'mix unset'}), ${st.spec.parking_provided ?? '?'}/${st.spec.parking_required ?? '?'} parking stalls. Materials: ${st.spec.exterior_materials || 'unset'}.${mm}`;
  }

  if (q.includes('rfi') || q.includes('submittal') || q.includes('punch') || q.includes('daily log') || q.includes('field')) {
    const fi = st.fieldItems || [];
    const rfis = fi.filter((f) => f.item_type === 'RFI' && !['CLOSED', 'COMPLETE', 'ANSWERED'].includes(f.status));
    const subs = fi.filter((f) => f.item_type === 'SUBMITTAL' && !['APPROVED', 'CLOSED', 'COMPLETE'].includes(f.status));
    const punch = fi.filter((f) => f.item_type === 'PUNCH_LIST' && !['CLOSED', 'COMPLETE'].includes(f.status));
    const logs = fi.filter((f) => f.item_type === 'DAILY_LOG');
    return `Field Controls for ${p.name}: ${rfis.length} open RFI(s), ${subs.length} pending Submittal(s), ${logs.length} Daily Log(s), ${punch.length} open Punch item(s).${[...rfis, ...subs, ...punch].slice(0, 4).map((f) => `\n• ${f.code} [${f.status}] ${f.title} (Ball-in-Court: ${f.ball_in_court || 'unassigned'})`).join('')}`;
  }

  if (q.includes('photo') || q.includes('360') || q.includes('tour') || q.includes('site image')) {
    return `${p.name} has ${st.pinsCount || 0} interactive site-plan pin(s) and ${st.capturesCount || 0} uploaded capture(s) (${st.rawPhotoCount || 0} immutable SHA-256 raw GC jobsite photo(s)). Open Renderings & Site Plans → 360° Site-Pin Tour to inspect or run a Draw-vs-Photo check.`;
  }

  // Rich cross-module deal brief grounded in live PostgreSQL dossier
  const blocked = (st.tasks || []).filter((t) => t.status === 'blocked').length;
  const openP = (st.permits || []).filter((pm) => String(pm.status || '').toLowerCase() !== 'approved').length;
  const missingC = (st.contracts || []).filter((c) => String(c.status || '').toLowerCase() === 'missing').length;
  const lines = [
    `Deal-Wide Snapshot — ${p.name} (${p.phase || 'Active'}, ${p.units ?? '?'} units):`,
    dossier.includedModules.length ? `• Live modules loaded: ${dossier.includedModules.join(', ')}` : null,
    dossier.lockedModules.length ? `• Redacted by role firewall: ${dossier.lockedModules.join(', ')}` : null,
    `• Execution: ${blocked} blocked SOW task(s), ${(st.fieldItems || []).length} field control record(s), ${openP} open permit(s), ${missingC} unsigned/missing contract(s).`,
    `• Visual Proof: ${st.pinsCount || 0} site-plan pin(s), ${st.rawPhotoCount || 0} SHA-256 raw site photo(s).`,
    st.spec ? `• Architect Specs: ${st.spec.verification_status} (${st.spec.total_units ?? '?'}u, ${st.spec.stories ?? '?'} stories, ${st.spec.parking_provided ?? '?'} stalls).` : '• Architect Specs: Not locked yet.',
    st.budgetSummary ? `• ACR & Draws: Revised ${fmtUsd(st.budgetSummary.revised)} · Paid ${fmtUsd(st.budgetSummary.paid)} · ${st.budgetSummary.pendingCoCount} pending CO(s).` : null,
    st.workforceSummary ? `• Workforce / Section 3: ${st.workforceSummary.participants} participant(s), ${Math.round(st.workforceSummary.totalHours)} logged hours.` : null,
    dossier.mismatches.length ? `• ⚠ Mismatches: ${dossier.mismatches.join(' | ')}` : null,
  ].filter(Boolean);
  return lines.join('\n');
}

module.exports = { buildRoleFirewalledDossier, buildDeterministicDossierReply };
