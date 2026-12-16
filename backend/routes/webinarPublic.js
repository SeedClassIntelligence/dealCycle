// ══════════════════════════════════════════════════════════════
// routes/webinarPublic.js — Public Evergreen Webinar Funnel API
// Mounted at /api/public/webinar
// ══════════════════════════════════════════════════════════════
const express = require('express');
const crypto = require('crypto');
const router = express.Router();
const { query } = require('../db/pool');
const {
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
} = require('./webinar');

router.post('/register', async (req, res, next) => {
  try {
    const { fullName, organizationName, email, roleTitle, deploymentInterest, sessionStartsAt, watchImmediately } = req.body || {};
    if (!email || !String(email).includes('@')) {
      return res.status(400).json({ error: 'A valid work email address is required.' });
    }
    const cleanName = String(fullName || 'Executive Guest').trim();
    const cleanOrg = String(organizationName || cleanName).trim();
    const cleanEmail = String(email).trim().toLowerCase();
    const cleanRole = String(roleTitle || 'Managing Partner / VP Development').trim();
    const cleanInterest = String(deploymentInterest || 'Multi-Tenant SaaS (Founding Rate)').trim();

    const startDate = watchImmediately
      ? new Date()
      : sessionStartsAt
      ? new Date(sessionStartsAt)
      : nextJitSessionDate(0);
    const replayExpires = new Date(startDate.getTime() + 48 * 60 * 60 * 1000);
    const id = `web_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;

    const { rows } = await query(
      `INSERT INTO webinar_registrants (
         id, full_name, organization_name, email, role_title, deployment_interest,
         session_starts_at, replay_expires_at, segment
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,'REGISTERED')
       RETURNING *`,
      [id, cleanName, cleanOrg, cleanEmail, cleanRole, cleanInterest, startDate, replayExpires]
    );
    const reg = rows[0];

    const reqId = `req_${Date.now()}_${crypto.randomBytes(2).toString('hex')}`;
    await query(
      `INSERT INTO public_intake_requests (
         id, request_type, organization_name, contact_name, contact_email, role_or_segment, notes, status
       ) VALUES ($1,'DEMO_ACCESS',$2,$3,$4,$5,$6,'NEW')`,
      [reqId, cleanOrg, cleanName, cleanEmail, `Webinar: ${cleanRole} · ${cleanInterest}`, `Registered for Evergreen Executive Briefing (${id}). Session: ${startDate.toISOString()}`]
    ).catch(() => {});

    await queuePreWebinarTouchpoints(reg);
    await dispatchDueEmailsInternal(5);
    await sendResendEmail(
      OWNER_EMAIL,
      `[DealCycle Webinar Registration] ${cleanOrg} (${cleanName})`,
      `New Evergreen Webinar Registrant:\nName: ${cleanName}\nFirm: ${cleanOrg}\nEmail: ${cleanEmail}\nRole: ${cleanRole}\nInterest: ${cleanInterest}\nSession: ${startDate.toISOString()}\nToken: ${id}`
    );

    res.status(201).json({
      registrant: reg,
      roomUrl: `${SITE_ORIGIN}/?webinar=live&token=${id}`,
      replayUrl: `${SITE_ORIGIN}/?webinar=replay&token=${id}`,
      icsUrl: `/api/public/webinar/ics/${id}`,
      checklistUrl: '/DealCycle_Tech_Stack_Audit_Checklist.pdf',
      highlightUrl: `${SITE_ORIGIN}/?webinar=highlight`,
    });
  } catch (err) {
    next(err);
  }
});

router.get('/session/:token', async (req, res, next) => {
  try {
    const { rows } = await query('SELECT * FROM webinar_registrants WHERE id = $1', [req.params.token]);
    if (rows.length === 0) return res.status(404).json({ error: 'Webinar registration token not found.' });
    const reg = rows[0];
    const auditRes = await query('SELECT * FROM webinar_pre_audits WHERE registrant_id = $1 LIMIT 1', [reg.id]);
    const audit = auditRes.rows[0] || null;
    const now = Date.now();
    const replayExpiresMs = new Date(reg.replay_expires_at).getTime();
    res.json({
      registrant: reg,
      audit,
      auditCompleted: Boolean(reg.audit_completed_at || audit),
      replayExpired: now > replayExpiresMs,
      replaySecondsRemaining: Math.max(0, Math.floor((replayExpiresMs - now) / 1000)),
      checklistUrl: '/DealCycle_Tech_Stack_Audit_Checklist.pdf',
    });
  } catch (err) {
    next(err);
  }
});

router.post('/audit', async (req, res, next) => {
  try {
    const {
      token,
      fullName,
      organizationName,
      email,
      pipelineSize,
      primaryBottleneck,
      currentTools,
      checkedGaps,
      biggestPainNote,
      recommendedChapterKey,
    } = req.body || {};

    const cleanBottleneck = String(primaryBottleneck || '').trim().slice(0, 140);
    if (!cleanBottleneck) {
      return res.status(400).json({ error: 'Please select your primary bottleneck before entering the briefing.' });
    }

    let reg = null;
    if (token) {
      const existing = await query('SELECT * FROM webinar_registrants WHERE id = $1', [token]);
      if (existing.rows.length > 0) reg = existing.rows[0];
    }

    const cleanName = String(fullName || reg?.full_name || 'Executive Guest').trim().slice(0, 140);
    const cleanOrg = String(organizationName || reg?.organization_name || cleanName).trim().slice(0, 180);
    const cleanEmail = String(email || reg?.email || 'guest@dealcycle.co').trim().toLowerCase().slice(0, 180);
    const cleanPipeline = String(pipelineSize || '3–5 active deals').trim().slice(0, 60);
    const cleanNote = biggestPainNote ? String(biggestPainNote).trim().slice(0, 1200) : null;

    const validTools = Array.isArray(currentTools)
      ? Array.from(new Set(currentTools.map((t) => String(t || '').trim().slice(0, 60)).filter(Boolean))).slice(0, 20)
      : [];

    const validGaps = Array.isArray(checkedGaps)
      ? Array.from(new Set(checkedGaps.map((g) => String(g || '').trim()).filter((g) => Boolean(AUDIT_PILLAR_MAP[g]))))
      : [];

    let pillarPredev = 0;
    let pillarDraws = 0;
    let pillarAcct = 0;
    for (const g of validGaps) {
      const p = AUDIT_PILLAR_MAP[g];
      if (p === 'predev') pillarPredev += 1;
      else if (p === 'draws') pillarDraws += 1;
      else if (p === 'accountability') pillarAcct += 1;
    }

    const gapCount = validGaps.length;
    const riskTier =
      gapCount <= 3 ? 'INSTITUTIONAL_GRADE' : gapCount <= 8 ? 'FRANKENSTEIN_CREEP' : 'HIGH_EXPOSURE';
    const recChapter = ['demo1', 'demo2', 'demo3'].includes(String(recommendedChapterKey || ''))
      ? String(recommendedChapterKey)
      : pillarAcct >= pillarDraws && pillarAcct >= pillarPredev
      ? 'demo3'
      : pillarDraws >= pillarPredev
      ? 'demo2'
      : 'demo1';

    const id = `wpa_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
    let auditRow;
    if (reg) {
      const { rows } = await query(
        `INSERT INTO webinar_pre_audits (
           id, registrant_id, full_name, organization_name, email,
           pipeline_size, primary_bottleneck, current_tools, checked_gaps,
           gap_count, risk_tier, pillar_predev_count, pillar_draws_count,
           pillar_accountability_count, biggest_pain_note, recommended_chapter_key
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8::jsonb,$9::jsonb,$10,$11,$12,$13,$14,$15,$16)
         ON CONFLICT (registrant_id) DO UPDATE SET
           pipeline_size = EXCLUDED.pipeline_size,
           primary_bottleneck = EXCLUDED.primary_bottleneck,
           current_tools = EXCLUDED.current_tools,
           checked_gaps = EXCLUDED.checked_gaps,
           gap_count = EXCLUDED.gap_count,
           risk_tier = EXCLUDED.risk_tier,
           pillar_predev_count = EXCLUDED.pillar_predev_count,
           pillar_draws_count = EXCLUDED.pillar_draws_count,
           pillar_accountability_count = EXCLUDED.pillar_accountability_count,
           biggest_pain_note = EXCLUDED.biggest_pain_note,
           recommended_chapter_key = EXCLUDED.recommended_chapter_key,
           completed_at = NOW()
         RETURNING *`,
        [
          id,
          reg.id,
          cleanName,
          cleanOrg,
          cleanEmail,
          cleanPipeline,
          cleanBottleneck,
          JSON.stringify(validTools),
          JSON.stringify(validGaps),
          gapCount,
          riskTier,
          pillarPredev,
          pillarDraws,
          pillarAcct,
          cleanNote,
          recChapter,
        ]
      );
      auditRow = rows[0];

      const regUpd = await query(
        `UPDATE webinar_registrants
         SET audit_completed_at = NOW(),
             audit_gap_count = $1,
             audit_risk_tier = $2,
             primary_bottleneck = $3
         WHERE id = $4
         RETURNING *`,
        [gapCount, riskTier, cleanBottleneck, reg.id]
      );
      reg = regUpd.rows[0] || reg;

      const summaryLine = `Pre-Audit: ${gapCount}/15 gaps (${riskTier}) · Pipeline: ${cleanPipeline} · #1 Bottleneck: ${cleanBottleneck}${validTools.length ? ` · Tools: ${validTools.join(', ')}` : ''}${cleanNote ? ` · Pain Note: "${cleanNote}"` : ''}`;
      await query(
        `UPDATE public_intake_requests
         SET notes = CONCAT(COALESCE(notes, ''), E'\n', $1),
             metadata_json = COALESCE(metadata_json, '{}'::jsonb) || $2::jsonb
         WHERE notes LIKE $3`,
        [
          summaryLine,
          JSON.stringify({ preAuditId: auditRow.id, gapCount, riskTier, primaryBottleneck: cleanBottleneck, pipelineSize: cleanPipeline, currentTools: validTools, checkedGaps: validGaps }),
          `%(${reg.id})%`,
        ]
      ).catch(() => {});
    } else {
      const { rows } = await query(
        `INSERT INTO webinar_pre_audits (
           id, registrant_id, full_name, organization_name, email,
           pipeline_size, primary_bottleneck, current_tools, checked_gaps,
           gap_count, risk_tier, pillar_predev_count, pillar_draws_count,
           pillar_accountability_count, biggest_pain_note, recommended_chapter_key
         ) VALUES ($1,NULL,$2,$3,$4,$5,$6,$7::jsonb,$8::jsonb,$9,$10,$11,$12,$13,$14,$15)
         RETURNING *`,
        [
          id,
          cleanName,
          cleanOrg,
          cleanEmail,
          cleanPipeline,
          cleanBottleneck,
          JSON.stringify(validTools),
          JSON.stringify(validGaps),
          gapCount,
          riskTier,
          pillarPredev,
          pillarDraws,
          pillarAcct,
          cleanNote,
          recChapter,
        ]
      );
      auditRow = rows[0];
    }

    await sendResendEmail(
      OWNER_EMAIL,
      `[DealCycle Pre-Audit: ${gapCount}/15 ${riskTier}] ${cleanOrg} (${cleanName})`,
      [
        `Developer Tech Stack Pre-Briefing Audit Completed`,
        `Firm: ${cleanOrg}`,
        `Contact: ${cleanName} (${cleanEmail})`,
        `Active Pipeline: ${cleanPipeline}`,
        `Score: ${gapCount}/15 blind spots (${riskTier})`,
        `Pillar Breakdown: Pre-Dev/LIHTC ${pillarPredev}/5 · Capital Stacks/Draws ${pillarDraws}/5 · Accountability/Permits ${pillarAcct}/5`,
        `Primary Bottleneck: ${cleanBottleneck}`,
        `Current Tools: ${validTools.length ? validTools.join(', ') : '(none selected)'}`,
        `Flagged Gaps (${gapCount}): ${validGaps.length ? validGaps.join(', ') : 'None checked'}`,
        `Pain Note: ${cleanNote || '(none provided)'}`,
      ].join('\n')
    );

    res.status(201).json({ audit: auditRow, registrant: reg });
  } catch (err) {
    next(err);
  }
});

router.post('/progress', async (req, res, next) => {
  try {
    const { token, currentSeconds, durationSeconds, leaving } = req.body || {};
    if (!token) return res.status(400).json({ error: 'token is required.' });
    const existing = await query('SELECT * FROM webinar_registrants WHERE id = $1', [token]);
    if (existing.rows.length === 0) return res.status(404).json({ error: 'Registrant not found.' });
    const reg = existing.rows[0];

    const dur = Math.max(60, Math.round(Number(durationSeconds || reg.video_duration_seconds || 900)));
    const cur = Math.max(0, Math.round(Number(currentSeconds || 0)));
    const maxSec = Math.max(Number(reg.max_watch_seconds || 0), cur);
    const pct = Math.min(100, Number(((maxSec / dur) * 100).toFixed(2)));

    let nextSegment = reg.segment;
    if (reg.segment !== 'BOOKED_SANDBOX') {
      if (pct >= 75) nextSegment = 'WATCHED_75_PLUS';
      else if (pct >= 2) nextSegment = 'LEFT_EARLY';
    }

    const { rows } = await query(
      `UPDATE webinar_registrants
       SET attended_at = COALESCE(attended_at, NOW()),
           left_at = CASE WHEN $1 THEN NOW() ELSE left_at END,
           max_watch_seconds = $2,
           video_duration_seconds = $3,
           max_watch_pct = $4,
           segment = $5
       WHERE id = $6
       RETURNING *`,
      [Boolean(leaving), maxSec, dur, pct, nextSegment, token]
    );
    const updated = rows[0];

    if (
      (nextSegment === 'WATCHED_75_PLUS' && updated.post_sequence_queued !== 'WATCHED_75_PLUS') ||
      (leaving && nextSegment === 'LEFT_EARLY' && !updated.post_sequence_queued)
    ) {
      await queueSegmentedPostSequence(updated, nextSegment);
      await dispatchDueEmailsInternal(5);
    }

    res.json({ registrant: updated });
  } catch (err) {
    next(err);
  }
});

router.post('/question', async (req, res, next) => {
  try {
    const { token, senderName, senderEmail, organization, videoSeconds, chapterLabel, questionText } = req.body || {};
    if (!questionText || !String(questionText).trim()) {
      return res.status(400).json({ error: 'questionText is required.' });
    }
    let reg = null;
    if (token) {
      const r = await query('SELECT * FROM webinar_registrants WHERE id = $1', [token]);
      if (r.rows.length > 0) reg = r.rows[0];
    }
    const id = `wq_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;
    const name = String(senderName || reg?.full_name || 'Webinar Attendee').trim();
    const email = String(senderEmail || reg?.email || 'guest@dealcycle.co').trim().toLowerCase();
    const org = String(organization || reg?.organization_name || 'Executive Guest').trim();
    const secs = Math.max(0, Math.round(Number(videoSeconds || 0)));

    const { rows } = await query(
      `INSERT INTO webinar_questions (
         id, registrant_id, sender_name, sender_email, organization, video_seconds, chapter_label, question_text
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
       RETURNING *`,
      [id, reg?.id || null, name, email, org, secs, chapterLabel ? String(chapterLabel).slice(0, 120) : null, String(questionText).trim()]
    );

    await sendResendEmail(
      OWNER_EMAIL,
      `[DealCycle Webinar Q&A] ${org} — ${name}`,
      `From: ${name} (${email})\nFirm: ${org}\nChapter: ${chapterLabel || 'General'} (${secs}s)\n\nQuestion:\n${String(questionText).trim()}`
    );

    res.status(201).json({ question: rows[0] });
  } catch (err) {
    next(err);
  }
});

router.post('/book-sandbox', async (req, res, next) => {
  try {
    const {
      token,
      fullName,
      organizationName,
      email,
      deploymentInterest,
      sandboxFocus,
      preferredWindow,
      notes,
    } = req.body || {};
    let reg = null;
    let audit = null;
    if (token) {
      const r = await query(
        `UPDATE webinar_registrants
         SET segment = 'BOOKED_SANDBOX',
             sandbox_booked_at = NOW(),
             deployment_interest = COALESCE(NULLIF($2, ''), deployment_interest)
         WHERE id = $1 RETURNING *`,
        [token, deploymentInterest ? String(deploymentInterest).trim() : '']
      );
      if (r.rows.length > 0) reg = r.rows[0];

      // Stop any stale automated no-show / left-early / last-call emails once booked
      await query(
        `UPDATE webinar_email_queue
         SET status = 'CANCELLED', error_text = 'Cancelled automatically after sandbox booking'
         WHERE registrant_id = $1 AND status = 'PENDING'`,
        [token]
      ).catch(() => {});

      const aRes = await query(
        'SELECT gap_count, risk_tier, primary_bottleneck, pipeline_size FROM webinar_pre_audits WHERE registrant_id = $1 LIMIT 1',
        [token]
      ).catch(() => ({ rows: [] }));
      audit = aRes.rows[0] || null;
    }
    const name = String(fullName || reg?.full_name || 'Executive Prospect').trim();
    const org = String(organizationName || reg?.organization_name || name).trim();
    const mail = String(email || reg?.email || 'prospect@dealcycle.co').trim().toLowerCase();
    const interest = String(deploymentInterest || reg?.deployment_interest || 'Custom Portfolio Sandbox + Free Excel Deal Import').trim();
    const focus = String(sandboxFocus || 'Import 1 Active Excel (.xlsx) Pro Forma').trim();
    const windowPref = String(preferredWindow || 'This Week').trim();
    const auditContext = audit
      ? `Pre-Audit: ${audit.gap_count ?? 0}/15 (${audit.risk_tier}) · Pipeline: ${audit.pipeline_size || 'N/A'} · #1 Focus: ${audit.primary_bottleneck || 'N/A'}`
      : 'Pre-Audit: not submitted';

    const combinedNotes = [
      `Sandbox Focus: ${focus}`,
      `Preferred Window: ${windowPref}`,
      auditContext,
      notes ? `Prospect Notes: ${String(notes).trim()}` : `Booked from Evergreen Webinar (${Math.round(Number(reg?.max_watch_pct || 0))}% watched).`,
    ].join(' | ');

    const reqId = `req_${Date.now()}_${crypto.randomBytes(2).toString('hex')}`;
    await query(
      `INSERT INTO public_intake_requests (
         id, request_type, organization_name, contact_name, contact_email, role_or_segment, notes, status
       ) VALUES ($1,'ENTERPRISE_QUOTE',$2,$3,$4,$5,$6,'NEW')`,
      [reqId, org, name, mail, `SANDBOX BOOKED · ${interest}`, combinedNotes]
    );

    await sendResendEmail(
      OWNER_EMAIL,
      `[HOT LEAD — Webinar Sandbox Booked] ${org} (${name})`,
      [
        `Name: ${name}`,
        `Firm: ${org}`,
        `Email: ${mail}`,
        `Deployment Interest: ${interest}`,
        `Sandbox Focus: ${focus}`,
        `Preferred Window: ${windowPref}`,
        `Watch %: ${reg?.max_watch_pct ?? 0}%`,
        auditContext,
        `Confirmation ID: ${reqId}`,
        `Notes: ${notes || '(none provided)'}`,
      ].join('\n')
    );

    if (mail && mail.includes('@') && mail !== 'prospect@dealcycle.co') {
      const firstName = name.split(/\s+/)[0] || 'there';
      await sendResendEmail(
        mail,
        `Confirmed: Free 20-Min Deal Migration Sandbox for ${org} (${reqId})`,
        [
          `Hi ${firstName},`,
          '',
          `Your 1-on-1 DealCycle Deal Migration Sandbox request is confirmed (${reqId}).`,
          '',
          `• Session Focus: ${focus}`,
          `• Preferred Window: ${windowPref}`,
          `• Deployment Track: ${interest}`,
          '',
          `FASTEST WAY TO PREP (Takes 30 Seconds):`,
          `Reply directly to this email (${OWNER_EMAIL}) with ONE active Excel (.xlsx) pro forma OR a U.S. street address you want us to screen, plus two time slots that fit your calendar. We will pre-load your private sandbox before our 20-minute walkthrough — zero cost, zero AI training on your deal data.`,
          '',
          `Printable 1-Page Audit Checklist PDF: ${CHECKLIST_URL}`,
          '',
          `— Darnell · DealCycle (dealcycle.co)`,
        ].join('\n')
      );
    }

    res.status(201).json({ booked: true, requestId: reqId, registrant: reg });
  } catch (err) {
    next(err);
  }
});

router.get('/ics/:token', async (req, res, next) => {
  try {
    const { rows } = await query('SELECT * FROM webinar_registrants WHERE id = $1', [req.params.token]);
    const reg = rows[0];
    const start = reg ? new Date(reg.session_starts_at) : nextJitSessionDate(0);
    const end = new Date(start.getTime() + 25 * 60 * 1000);
    const roomUrl = reg ? `${SITE_ORIGIN}/?webinar=live&token=${reg.id}` : `${SITE_ORIGIN}/?webinar=live`;

    const ics = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//DealCycle//Evergreen Executive Briefing//EN',
      'CALSCALE:GREGORIAN',
      'METHOD:PUBLISH',
      'BEGIN:VEVENT',
      `UID:${reg ? reg.id : Date.now()}@dealcycle.co`,
      `DTSTAMP:${formatIcsUtc(new Date())}`,
      `DTSTART:${formatIcsUtc(start)}`,
      `DTEND:${formatIcsUtc(end)}`,
      'SUMMARY:DealCycle Executive Briefing — The Connected Development Pipeline',
      `DESCRIPTION:Join your private briefing room: ${roomUrl}\\n\\nDownload 1-page Tech Stack Audit Checklist PDF: ${CHECKLIST_URL}\\n\\nAgenda: 3-Pillar Framework\\, 3 Live Workflow Demos (LIHTC/QAP\\, Living Capital Stacks & Draws\\, Partner SLAs & 10-Day Permit Cure)\\, ROI Case Study & Q&A.`,
      `LOCATION:${roomUrl}`,
      'STATUS:CONFIRMED',
      'BEGIN:VALARM',
      'TRIGGER:-PT15M',
      'ACTION:DISPLAY',
      'DESCRIPTION:DealCycle Executive Briefing starts in 15 minutes',
      'END:VALARM',
      'END:VEVENT',
      'END:VCALENDAR',
    ].join('\r\n');

    res.setHeader('Content-Type', 'text/calendar; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="DealCycle_Executive_Briefing.ics"');
    res.send(ics);
  } catch (err) {
    next(err);
  }
});

module.exports = router;
