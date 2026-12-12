// ═══════════════════════════════════════════════
// routes/messages.js
// Backed by durable PostgreSQL channels & messages tables
// ═══════════════════════════════════════════════

const express = require('express');
const router = express.Router();
const messagesRepo = require('../db/repositories/messages.repo');
const { requirePermission, authorizeResource, authorizeProjectParent } = require('../middleware/auth');

// GET channels
router.get('/channels', requirePermission('channels:read'), async (req, res, next) => {
  try {
    const channels = await messagesRepo.getChannels(req.query.projectId, req.organizationId);
    res.json(channels);
  } catch (err) {
    next(err);
  }
});

// GET messages for a channel
router.get('/channels/:channelId/messages', requirePermission('messages:read'), authorizeResource('channel', req => req.params.channelId), async (req, res, next) => {
  try {
    const msgs = await messagesRepo.getMessages(req.params.channelId);
    res.json(msgs);
  } catch (err) {
    next(err);
  }
});

// POST a message
router.post('/channels/:channelId/messages', requirePermission('messages:send'), authorizeResource('channel', req => req.params.channelId), async (req, res, next) => {
  try {
    const msg = await messagesRepo.sendMessage(req.params.channelId, req.body);
    res.status(201).json(msg);
  } catch (err) {
    next(err);
  }
});

// POST create channel
router.post('/channels', requirePermission('messages:send'), authorizeProjectParent, async (req, res, next) => {
  try {
    const channel = await messagesRepo.createChannel(req.body);
    res.status(201).json(channel);
  } catch (err) {
    next(err);
  }
});

// Helper: parse raw .eml text (From, Subject, Date, Body)
function parseRawEml(raw) {
  const str = String(raw || '');
  const splitIdx = str.search(/\r?\n\r?\n/);
  const headerBlock = splitIdx >= 0 ? str.slice(0, splitIdx) : '';
  const bodyBlock = splitIdx >= 0 ? str.slice(splitIdx).trim() : str.trim();
  const getHeader = (name) => {
    const m = headerBlock.match(new RegExp(`^${name}:\\s*(.+)$`, 'im'));
    return m ? m[1].trim() : '';
  };
  return {
    from: getHeader('From'),
    subject: getHeader('Subject'),
    date: getHeader('Date'),
    body: bodyBlock.slice(0, 12000),
  };
}

// POST import an email / thread (.eml or pasted Outlook/Gmail conversation) into a project channel
router.post('/import-email', requirePermission('messages:send'), async (req, res, next) => {
  try {
    const { projectId, channelId, fromName, fromEmail, subject, receivedAt, body, rawEml, linkedTaskTag } = req.body || {};
    if (!projectId) return res.status(400).json({ error: 'projectId is required.' });

    const parsed = rawEml ? parseRawEml(rawEml) : null;
    const finalSubject = String(subject || parsed?.subject || 'Imported Email Thread').trim();
    const finalFrom = String(fromName || fromEmail || parsed?.from || req.user?.name || 'External Partner').trim();
    const finalDate = String(receivedAt || parsed?.date || new Date().toISOString().slice(0, 16).replace('T', ' ')).trim();
    const finalBody = String(body || parsed?.body || '').trim();
    if (!finalBody) {
      return res.status(400).json({ error: 'Email body text or .eml content is required.' });
    }

    let targetChannelId = channelId;
    if (!targetChannelId) {
      const existing = await messagesRepo.getChannels(projectId, req.organizationId);
      const emailCh = existing.find((c) => String(c.name || '').toLowerCase().includes('email')) || existing[0];
      if (emailCh) {
        targetChannelId = emailCh.id;
      } else {
        const created = await messagesRepo.createChannel({
          projectId,
          name: 'email-inbox',
          desc: 'Captured partner, city, and lender email threads',
        });
        targetChannelId = created.id;
      }
    }

    const taskPrefix = linkedTaskTag ? `[SOW: ${linkedTaskTag}] ` : '';
    const formattedText = `[EMAIL] ${taskPrefix}Subject: ${finalSubject}\nFrom: ${finalFrom} · Date: ${finalDate}\n\n${finalBody}`;
    const msg = await messagesRepo.sendMessage(targetChannelId, {
      senderName: finalFrom,
      role: 'EMAIL',
      text: formattedText,
    });
    res.status(201).json({ message: msg, channelId: targetChannelId });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
