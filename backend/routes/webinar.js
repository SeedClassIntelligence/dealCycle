// ══════════════════════════════════════════════════════════════
// routes/webinar.js
// Self-Hosted Evergreen B2B Webinar Engine ($0/mo Demio replacement)
// - Just-in-Time (15-min) session registration + .ics calendar invite
// - Watch-time heartbeat tracking & auto-segmentation
//   (REGISTERED -> NO_SHOW | LEFT_EARLY | WATCHED_75_PLUS | BOOKED_SANDBOX)
// - 48-hour expiring replay token gate
// - Pre-webinar (3 touchpoints) + Post-webinar (5-day segmented) email queue
// - Live attendee Q&A + Admin funnel analytics
// ══════════════════════════════════════════════════════════════
const express = require('express');
const crypto = require('crypto');
const { query } = require('../db/pool');

const router = express.Router();

const SITE_ORIGIN = (process.env.PUBLIC_SITE_URL || 'https://dealcycle.co').replace(/\/$/, '');
const OWNER_EMAIL = (process.env.FEEDBACK_TO_EMAIL || 'development@dealcycle.co').trim();
const CHECKLIST_URL = `${SITE_ORIGIN}/DealCycle_Tech_Stack_Audit_Checklist.pdf`;
const HIGHLIGHT_URL = `${SITE_ORIGIN}/?webinar=highlight`;

const AUDIT_PILLAR_MAP = {
  lead_to_closing_rekey: 'predev',
  slow_lihtc_screening: 'predev',
  excel_version_drift: 'predev',
  manual_qap_review: 'predev',
  funding_conflict_blindspot: 'predev',
  disconnected_acr: 'draws',
  duplicate_invoice_risk: 'draws',
  manual_lien_waivers: 'draws',
  accounting_rekeying: 'draws',
  email_zip_lender_rooms: 'draws',
  missing_cad_ip_mou: 'accountability',
  slow_esign_reuploads: 'accountability',
  ungated_sow_tasks: 'accountability',
  no_permit_cure_clock: 'accountability',
  buried_email_threads: 'accountability',
};

function nextJitSessionDate(offsetMinutes = 0) {
  const now = new Date();
  const ms = 15 * 60 * 1000;
  let next = new Date(Math.ceil(now.getTime() / ms) * ms);
  if (next.getTime() - now.getTime() < 90 * 1000) {
    next = new Date(next.getTime() + ms);
  }
  if (offsetMinutes > 0) {
    next = new Date(next.getTime() + offsetMinutes * 60 * 1000);
  }
  return next;
}

function formatIcsUtc(date) {
  return new Date(date).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
}

async function sendResendEmail(to, subject, text) {
  const resendKey = (process.env.RESEND_API_KEY || '').trim();
  if (!resendKey || !to) return { sent: false, reason: 'RESEND_API_KEY not configured' };
  try {
    const resp = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${resendKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: process.env.FEEDBACK_FROM_EMAIL || 'DealCycle <development@dealcycle.co>',
        to: [to],
        subject,
        text,
      }),
    });
    if (resp.ok) return { sent: true };
    const errBody = await resp.text().catch(() => '');
    return { sent: false, reason: `HTTP ${resp.status}: ${errBody.slice(0, 180)}` };
  } catch (err) {
    return { sent: false, reason: err?.message || 'Network error' };
  }
}

async function queueEmail(registrantId, recipientEmail, sequenceType, stepKey, subject, bodyText, scheduledFor) {
  const id = `wem_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;
  await query(
    `INSERT INTO webinar_email_queue (
       id, registrant_id, recipient_email, sequence_type, step_key, subject, body_text, scheduled_for, status
     ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,'PENDING')
     ON CONFLICT (registrant_id, step_key) DO NOTHING`,
    [id, registrantId, recipientEmail, sequenceType, stepKey, subject, bodyText, scheduledFor]
  );
}

async function queuePreWebinarTouchpoints(reg) {
  const roomUrl = `${SITE_ORIGIN}/?webinar=live&token=${reg.id}`;
  const icsUrl = `https://api.dealcycle.co/api/public/webinar/ics/${reg.id}`;
  const start = new Date(reg.session_starts_at);
  const now = new Date();
  const firstName = String(reg.full_name || 'there').split(/\s+/)[0];

  // Touchpoint 1: Immediate confirmation + .ics calendar invite
  await queueEmail(
    reg.id,
    reg.email,
    'PRE_WEBINAR',
    'pre_1_confirm_ics',
    `Confirmed: The Connected Development Pipeline Briefing (${reg.organization_name})`,
    [
      `Hi ${firstName},`,
      '',
      `Your seat is confirmed for "The Connected Development Pipeline: How Top Developers Eliminate Spreadsheet Blind Spots from Land Feasibility to Stabilization."`,
      '',
      `• Your Private Briefing Room (includes quick 45-sec interactive pre-audit that auto-unlocks entry): ${roomUrl}`,
      `• Add to Outlook / Google Calendar (.ics): ${icsUrl}`,
      `• Printable 1-Page Development Tech Stack Audit Checklist (PDF): ${CHECKLIST_URL}`,
      '',
      `Inside the live workflow demo, we walk directly through DealCycle's live UI (no fluff):`,
      `1. Screening a site & moving live Census/HUD/QAP assumptions into 4%/9% LIHTC underwriting`,
      `2. Tracking hard/soft costs, living capital stacks, ACR variances & lender draw gates`,
      `3. Enforcing Day-1 partner accountability (?sign= NDAs/SLAs, 10-day permit cure clock & portfolio risk)`,
      '',
      `See you inside,`,
      `Darnell · DealCycle (dealcycle.co)`,
      `Questions before we start? Reply directly or email ${OWNER_EMAIL}`,
    ].join('\n'),
    now
  );

  // Touchpoint 2: 24-hour reminder + 1-page Tech Stack Audit Checklist PDF
  const minus24h = new Date(Math.max(now.getTime() + 60 * 60 * 1000, start.getTime() - 24 * 60 * 60 * 1000));
  await queueEmail(
    reg.id,
    reg.email,
    'PRE_WEBINAR',
    'pre_2_checklist_pdf',
    `1-Page Prep PDF: 15 Spreadsheet Blind Spots Costing Developers $150k–$400k/Deal`,
    [
      `Hi ${firstName},`,
      '',
      `Ahead of your DealCycle Executive Briefing, grab our 1-page "Development Tech Stack Audit Checklist" PDF:`,
      CHECKLIST_URL,
      '',
      `Score ${reg.organization_name} on the 15 acquisition-to-draw handoffs (including Excel version drift, state QAP verification, CAD/Revit IP clauses, lien waiver gating, and buried Outlook permit threads).`,
      '',
      `Your Direct Briefing Room Link: ${roomUrl}`,
      '',
      `— Darnell · DealCycle (dealcycle.co)`,
    ].join('\n'),
    minus24h
  );

  // Touchpoint 3: 15-minute alert
  const minus15m = new Date(Math.max(now.getTime() + 2 * 60 * 1000, start.getTime() - 15 * 60 * 1000));
  await queueEmail(
    reg.id,
    reg.email,
    'PRE_WEBINAR',
    'pre_3_15min_alert',
    `Starting in 15 minutes: Your DealCycle Executive Briefing Room is open`,
    [
      `Hi ${firstName},`,
      '',
      `The Connected Development Pipeline briefing begins shortly. Click below to join immediately:`,
      roomUrl,
      '',
      `Tip: Have one active property address or Excel pro forma in mind — at the end we'll show you how to have us import it into a custom portfolio sandbox at zero cost.`,
      '',
      `— Darnell · DealCycle`,
    ].join('\n'),
    minus15m
  );
}

async function queueSegmentedPostSequence(reg, segment) {
  const firstName = String(reg.full_name || 'there').split(/\s+/)[0];
  const replayUrl = `${SITE_ORIGIN}/?webinar=replay&token=${reg.id}`;
  const now = new Date();
  const day = (d) => new Date(now.getTime() + d * 24 * 60 * 60 * 1000);

  let auditLine = '';
  try {
    const aRes = await query(
      'SELECT gap_count, risk_tier, primary_bottleneck, pipeline_size FROM webinar_pre_audits WHERE registrant_id = $1 LIMIT 1',
      [reg.id]
    );
    const a = aRes.rows[0];
    if (a && a.primary_bottleneck) {
      auditLine = `Based on your pre-audit (${a.gap_count ?? 0}/15 blind spots · ${a.pipeline_size || 'active pipeline'} · #1 focus: ${a.primary_bottleneck}), we can tailor your sandbox specifically around eliminating that drag first.`;
    }
  } catch {
    // ignore optional personalization lookup
  }

  if (segment === 'WATCHED_75_PLUS') {
    await queueEmail(
      reg.id,
      reg.email,
      'POST_WATCHED_75_PLUS',
      'post_75_day0_sandbox',
      `Free Excel Deal Migration for ${reg.organization_name}`,
      [
        `Hi ${firstName},`,
        '',
        `Thanks for staying through the full DealCycle Executive Briefing (${Math.round(Number(reg.max_watch_pct || 0))}% watched).`,
        ...(auditLine ? ['', auditLine] : []),
        '',
        `Since you saw how our live underwriting, ACR draw gates, and ?sign= partner SLAs connect without replacing QuickBooks or Yardi, here's the fastest zero-risk next step:`,
        '',
        `Send us ONE active Excel pro forma (or street address), and we'll import it into a private DealCycle sandbox for ${reg.organization_name} and walk your team through it live in 20 minutes — free.`,
        '',
        `• Reply with two times that work this week (or email ${OWNER_EMAIL})`,
        `• 48-Hr Timestamped Replay (to share with partners): ${replayUrl}`,
        '',
        `Interested in a Private Single-Tenant Edition branded to ${reg.organization_name} (os.yourfirm.com)? Just mention "Single-Tenant" in your reply.`,
        '',
        `— Darnell · DealCycle (dealcycle.co)`,
      ].join('\n'),
      now
    );
    await queueEmail(
      reg.id,
      reg.email,
      'POST_WATCHED_75_PLUS',
      'post_75_day2_roi',
      `How 1 caught variance (or 1 avoided permit delay) pays for DealCycle 10x`,
      [
        `Hi ${firstName},`,
        '',
        `Quick math following the briefing: on a typical 120–204 unit affordable build, one month of stalled plan-check carry costs $100k–$300k+. Most teams spend $40k–$120k/yr across Dealpath, DocuSign, Procore, and Rabbet and STILL lack LIHTC/QAP checks and a 1-click 10-Day Permit Notice to Cure.`,
        '',
        `DealCycle includes unlimited users and is soft-cost eligible. Want me to spin up your Custom Portfolio Sandbox with one real deal loaded? Reply directly to ${OWNER_EMAIL}.`,
        '',
        `— Darnell`,
      ].join('\n'),
      day(2)
    );
    await queueEmail(
      reg.id,
      reg.email,
      'POST_WATCHED_75_PLUS',
      'post_75_day5_lastcall',
      `Closing the loop — Founding Partner slot (${reg.organization_name})`,
      [
        `Hi ${firstName},`,
        '',
        `Last quick note — we're filling our 5 Year-1 Founding Partner slots ($990/mo for the full Growth tier up to 5 active builds — 40% off Year 1, renewing at $1,650/mo Year 2, unlimited users; standard tiers $950 / $1,650 / $2,750; 30% off full platform for verified 501(c)(3) nonprofits) and onboarding Managed Private Single-Tenant editions ($35k setup, $25k Anchor + $2,500–$3,000/mo).`,
        '',
        `Reply "SANDBOX" if you'd like to test one of ${reg.organization_name}'s live deals this week, or reply "LATER" and I'll check back next quarter.`,
        '',
        `— Darnell · ${OWNER_EMAIL}`,
      ].join('\n'),
      day(5)
    );
  } else if (segment === 'LEFT_EARLY') {
    await queueEmail(
      reg.id,
      reg.email,
      'POST_LEFT_EARLY',
      'post_early_day0_highlight',
      `9-Minute Live Software Highlight Reel (since you had to jump early)`,
      [
        `Hi ${firstName},`,
        '',
        `Totally get it — development schedules get pulled in ten directions. Since you caught part of the briefing, here's the condensed 9-minute highlight reel covering all 3 live workflows back-to-back:`,
        ...(auditLine ? ['', auditLine] : []),
        '',
        `• Watch the 9-Min Live UI Highlight Reel: ${HIGHLIGHT_URL}`,
        `• Or jump right back into the full 48-Hr Replay: ${replayUrl}`,
        '',
        `Want to skip video and test one of ${reg.organization_name}'s actual sites live in 15 minutes? Just reply to ${OWNER_EMAIL}.`,
        '',
        `— Darnell · DealCycle (dealcycle.co)`,
      ].join('\n'),
      now
    );
    await queueEmail(
      reg.id,
      reg.email,
      'POST_LEFT_EARLY',
      'post_early_day3_checklist',
      `Did you see Demo #3 (10-Day Permit Cure + ?sign= SLAs)?`,
      [
        `Hi ${firstName},`,
        '',
        `Most managing partners who jump early miss the Partner Accountability workflow: built-in Mutual NDAs, Architect/Civil MOUs with native CAD/Revit IP ownership, zero-login ?sign= execution, and a 1-click 10-Day Notice to Cure straight from stalled permits.`,
        '',
        `Catch it inside the 9-minute reel here: ${HIGHLIGHT_URL}`,
        `Or grab the 1-page Tech Stack Audit PDF: ${CHECKLIST_URL}`,
        '',
        `— Darnell`,
      ].join('\n'),
      day(3)
    );
    await queueEmail(
      reg.id,
      reg.email,
      'POST_LEFT_EARLY',
      'post_early_day5_sandbox',
      `Skip the video — test 1 active ${reg.organization_name} deal free`,
      [
        `Hi ${firstName},`,
        '',
        `Quick closing note — if you don't have 20 minutes for a video, skip it completely.`,
        '',
        `Reply to ${OWNER_EMAIL} with ONE active street address or Excel (.xlsx) pro forma, and I'll load it into a private DealCycle sandbox for ${reg.organization_name} so your team can inspect your own numbers live (zero cost, strict Zero-Data-Retention AI).`,
        '',
        `— Darnell · DealCycle (dealcycle.co)`,
      ].join('\n'),
      day(5)
    );
  } else if (segment === 'NO_SHOW') {
    await queueEmail(
      reg.id,
      reg.email,
      'POST_NO_SHOW',
      'post_noshow_day0_replay',
      `[48-Hr Replay] The Connected Development Pipeline (Timestamped Chapters)`,
      [
        `Hi ${firstName},`,
        '',
        `Sorry we missed you in today's DealCycle Executive Briefing! Your private replay is unlocked for the next 48 hours with clickable timestamped chapters so you can jump straight to what matters:`,
        '',
        `• Watch 48-Hr Expiring Replay: ${replayUrl}`,
        `  - 00:00  The Hook & Frankenstein Tech Stack`,
        `  - 02:43  The 3-Pillar DealCycle Framework`,
        `  - 04:53  Demo 1: Site Screening → LIHTC & QAP`,
        `  - 11:09  Demo 2: Living Capital Stacks & Draws`,
        `  - 13:08  Demo 3: Partner SLAs, Permits & Portfolio`,
        `  - 17:47  ROI & Case Study Breakdown`,
        `  - 19:14  Deployment Options & Executive Q&A`,
        '',
        `Short on time? Watch the 9-min UI Highlight Reel: ${HIGHLIGHT_URL}`,
        '',
        `— Darnell · DealCycle (dealcycle.co)`,
      ].join('\n'),
      now
    );
    await queueEmail(
      reg.id,
      reg.email,
      'POST_NO_SHOW',
      'post_noshow_day2_expiring',
      `Expiring tonight: Your DealCycle Briefing Replay + Free Excel Audit`,
      [
        `Hi ${firstName},`,
        '',
        `Quick heads-up — your 48-hour timestamped replay link expires shortly:`,
        replayUrl,
        '',
        `And here's the 1-page Development Tech Stack Audit Checklist PDF to keep: ${CHECKLIST_URL}`,
        '',
        `— Darnell · ${OWNER_EMAIL}`,
      ].join('\n'),
      day(1.5)
    );
    await queueEmail(
      reg.id,
      reg.email,
      'POST_NO_SHOW',
      'post_noshow_day4_sandbox',
      `Still want to run 1 live ${reg.organization_name} site through DealCycle?`,
      [
        `Hi ${firstName},`,
        '',
        `Schedules move fast in development — if you missed the replay window, you can still grab the 9-minute real-UI highlight reel anytime here: ${HIGHLIGHT_URL}`,
        '',
        `Or reply "SANDBOX" with one active property address or Excel pro forma and we'll screen it live in a private sandbox at zero cost.`,
        '',
        `— Darnell · ${OWNER_EMAIL}`,
      ].join('\n'),
      day(4)
    );
  }

  await query('UPDATE webinar_registrants SET post_sequence_queued = $1 WHERE id = $2', [segment, reg.id]);
}

async function dispatchDueEmailsInternal(limit = 25) {
  const { rows } = await query(
    `SELECT * FROM webinar_email_queue
     WHERE status = 'PENDING' AND scheduled_for <= NOW()
     ORDER BY scheduled_for ASC
     LIMIT $1`,
    [limit]
  );
  let sentCount = 0;
  let skippedNoKey = false;
  for (const row of rows) {
    const r = await sendResendEmail(row.recipient_email, row.subject, row.body_text);
    if (r.sent) {
      await query(`UPDATE webinar_email_queue SET status = 'SENT', sent_at = NOW(), error_text = NULL WHERE id = $1`, [row.id]);
      sentCount += 1;
    } else if (String(r.reason).includes('RESEND_API_KEY')) {
      skippedNoKey = true;
      break;
    } else {
      await query(`UPDATE webinar_email_queue SET status = 'FAILED', error_text = $1 WHERE id = $2`, [r.reason, row.id]);
    }
  }
  return { checked: rows.length, sentCount, skippedNoKey, resendConfigured: Boolean((process.env.RESEND_API_KEY || '').trim()) };
}

// ── ADMIN ENDPOINTS (/api/webinar/*) ───────────────────────────
function adminOrOrgAdmin(req, res, next) {
  const perms = req.authorization?.permissions || [];
  if (perms.includes('platform:admin:stats') || perms.includes('org:admin:manage')) {
    return next();
  }
  return res.status(403).json({ error: 'Forbidden — admin access required' });
}

router.get('/dashboard', adminOrOrgAdmin, async (req, res, next) => {
  try {
    const [regRes, qRes, emailRes, auditRes] = await Promise.all([
      query('SELECT * FROM webinar_registrants ORDER BY registered_at DESC LIMIT 100'),
      query('SELECT * FROM webinar_questions ORDER BY created_at DESC LIMIT 100'),
      query('SELECT * FROM webinar_email_queue ORDER BY created_at DESC LIMIT 150'),
      query('SELECT * FROM webinar_pre_audits ORDER BY completed_at DESC LIMIT 200'),
    ]);
    const registrants = regRes.rows;
    const audits = auditRes.rows;
    const nAudits = audits.length;

    const gapCounts = {};
    const bottleneckCounts = {};
    const toolCounts = {};
    const riskTierCounts = { INSTITUTIONAL_GRADE: 0, FRANKENSTEIN_CREEP: 0, HIGH_EXPOSURE: 0 };
    let totalGaps = 0;
    let sumPredev = 0;
    let sumDraws = 0;
    let sumAcct = 0;

    for (const a of audits) {
      totalGaps += Number(a.gap_count || 0);
      sumPredev += Number(a.pillar_predev_count || 0);
      sumDraws += Number(a.pillar_draws_count || 0);
      sumAcct += Number(a.pillar_accountability_count || 0);
      if (a.risk_tier && Object.prototype.hasOwnProperty.call(riskTierCounts, a.risk_tier)) {
        riskTierCounts[a.risk_tier] += 1;
      }
      if (a.primary_bottleneck) {
        bottleneckCounts[a.primary_bottleneck] = (bottleneckCounts[a.primary_bottleneck] || 0) + 1;
      }
      const gaps = Array.isArray(a.checked_gaps) ? a.checked_gaps : [];
      for (const g of gaps) {
        gapCounts[g] = (gapCounts[g] || 0) + 1;
      }
      const tools = Array.isArray(a.current_tools) ? a.current_tools : [];
      for (const t of tools) {
        toolCounts[t] = (toolCounts[t] || 0) + 1;
      }
    }

    const rankEntries = (obj) =>
      Object.entries(obj)
        .map(([key, count]) => ({
          key,
          count,
          pct: nAudits > 0 ? Math.round((count / nAudits) * 100) : 0,
        }))
        .sort((a, b) => b.count - a.count || a.key.localeCompare(b.key));

    const avgGapCount = nAudits > 0 ? Number((totalGaps / nAudits).toFixed(1)) : 0;
    const painAnalytics = {
      totalRespondents: nAudits,
      avgGapCount,
      pillarAverages: {
        predev: nAudits > 0 ? Number((sumPredev / nAudits).toFixed(1)) : 0,
        draws: nAudits > 0 ? Number((sumDraws / nAudits).toFixed(1)) : 0,
        accountability: nAudits > 0 ? Number((sumAcct / nAudits).toFixed(1)) : 0,
      },
      riskTierCounts,
      bottlenecks: rankEntries(bottleneckCounts),
      topGaps: rankEntries(gapCounts),
      tools: rankEntries(toolCounts),
    };

    const summary = {
      totalRegistered: registrants.length,
      auditsCompleted: nAudits,
      avgGapCount,
      watched75Plus: registrants.filter((r) => r.segment === 'WATCHED_75_PLUS').length,
      leftEarly: registrants.filter((r) => r.segment === 'LEFT_EARLY').length,
      noShow: registrants.filter((r) => r.segment === 'NO_SHOW').length,
      bookedSandbox: registrants.filter((r) => r.segment === 'BOOKED_SANDBOX').length,
      pendingEmails: emailRes.rows.filter((e) => e.status === 'PENDING').length,
      sentEmails: emailRes.rows.filter((e) => e.status === 'SENT').length,
      resendConfigured: Boolean((process.env.RESEND_API_KEY || '').trim()),
    };
    res.json({ summary, registrants, audits, painAnalytics, questions: qRes.rows, emails: emailRes.rows });
  } catch (err) {
    next(err);
  }
});

router.post('/evaluate-segments', adminOrOrgAdmin, async (req, res, next) => {
  try {
    const noShows = await query(
      `UPDATE webinar_registrants
       SET segment = 'NO_SHOW'
       WHERE segment = 'REGISTERED'
         AND attended_at IS NULL
         AND session_starts_at < NOW() - INTERVAL '30 minutes'
       RETURNING *`
    );
    for (const reg of noShows.rows) {
      await queueSegmentedPostSequence(reg, 'NO_SHOW');
    }
    const earlies = await query(
      `SELECT * FROM webinar_registrants
       WHERE segment = 'LEFT_EARLY'
         AND post_sequence_queued IS NULL
         AND attended_at < NOW() - INTERVAL '30 minutes'`
    );
    for (const reg of earlies.rows) {
      await queueSegmentedPostSequence(reg, 'LEFT_EARLY');
    }
    const dispatch = await dispatchDueEmailsInternal(25);
    res.json({ markedNoShow: noShows.rows.length, queuedLeftEarly: earlies.rows.length, dispatch });
  } catch (err) {
    next(err);
  }
});

router.post('/dispatch-due-emails', adminOrOrgAdmin, async (req, res, next) => {
  try {
    const result = await dispatchDueEmailsInternal(50);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

Object.assign(router, {
  SITE_ORIGIN,
  OWNER_EMAIL,
  CHECKLIST_URL,
  AUDIT_PILLAR_MAP,
  nextJitSessionDate,
  formatIcsUtc,
  sendResendEmail,
  queuePreWebinarTouchpoints,
  queueSegmentedPostSequence,
  dispatchDueEmailsInternal,
});

module.exports = router;
