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
    const now = Date.now();
    const replayExpiresMs = new Date(reg.replay_expires_at).getTime();
    res.json({
      registrant: reg,
      replayExpired: now > replayExpiresMs,
      replaySecondsRemaining: Math.max(0, Math.floor((replayExpiresMs - now) / 1000)),
      checklistUrl: '/DealCycle_Tech_Stack_Audit_Checklist.pdf',
    });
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
    const { token, fullName, organizationName, email, deploymentInterest, notes } = req.body || {};
    let reg = null;
    if (token) {
      const r = await query(
        `UPDATE webinar_registrants
         SET segment = 'BOOKED_SANDBOX', sandbox_booked_at = NOW()
         WHERE id = $1 RETURNING *`,
        [token]
      );
      if (r.rows.length > 0) reg = r.rows[0];
    }
    const name = String(fullName || reg?.full_name || 'Executive Prospect').trim();
    const org = String(organizationName || reg?.organization_name || name).trim();
    const mail = String(email || reg?.email || 'prospect@dealcycle.co').trim().toLowerCase();
    const interest = String(deploymentInterest || reg?.deployment_interest || 'Custom Portfolio Sandbox + Free Excel Deal Import').trim();

    const reqId = `req_${Date.now()}_${crypto.randomBytes(2).toString('hex')}`;
    await query(
      `INSERT INTO public_intake_requests (
         id, request_type, organization_name, contact_name, contact_email, role_or_segment, notes, status
       ) VALUES ($1,'ENTERPRISE_QUOTE',$2,$3,$4,$5,$6,'NEW')`,
      [reqId, org, name, mail, `SANDBOX BOOKED · ${interest}`, notes ? String(notes).trim() : `Requested 1-on-1 Custom Portfolio Sandbox & Free Active Excel Deal Import from Evergreen Webinar (${Math.round(Number(reg?.max_watch_pct || 0))}% watched).`]
    );

    await sendResendEmail(
      OWNER_EMAIL,
      `[HOT LEAD — Webinar Sandbox Booked] ${org} (${name})`,
      `Name: ${name}\nFirm: ${org}\nEmail: ${mail}\nDeployment Interest: ${interest}\nWatch %: ${reg?.max_watch_pct ?? 0}%\nNotes: ${notes || 'Requested 1-on-1 Deal Migration Demo (free active Excel deal import).'}`
    );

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
    const end = new Date(start.getTime() + 20 * 60 * 1000);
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
