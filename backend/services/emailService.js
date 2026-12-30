// ══════════════════════════════════════════════════════════════
// services/emailService.js
// Transactional Email Delivery (Resend API / Postmark / Audit Log)
// Uses verified domain development@dealcycle.co (SPF/DKIM/DMARC)
// ══════════════════════════════════════════════════════════════

function getEmailStatus() {
  const from = process.env.FEEDBACK_FROM_EMAIL || 'development@dealcycle.co';
  if (process.env.RESEND_API_KEY) {
    return { provider: 'resend', configured: true, from };
  }
  if (process.env.POSTMARK_API_TOKEN) {
    return { provider: 'postmark', configured: true, from };
  }
  return { provider: 'audit-log-only', configured: false, from };
}

async function sendTransactionalEmail({ to, subject, html, text, replyTo }) {
  const status = getEmailStatus();
  const recipients = Array.isArray(to) ? to : [to];

  if (process.env.RESEND_API_KEY) {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: `DealCycle <${status.from}>`,
        to: recipients,
        subject,
        html: html || undefined,
        text: text || undefined,
        reply_to: replyTo || status.from,
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      return { delivered: false, provider: 'resend', error: data?.message || `HTTP ${res.status}` };
    }
    return { delivered: true, provider: 'resend', messageId: data?.id || null };
  }

  if (process.env.POSTMARK_API_TOKEN) {
    const res = await fetch('https://api.postmarkapp.com/email', {
      method: 'POST',
      headers: {
        'X-Postmark-Server-Token': process.env.POSTMARK_API_TOKEN,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({
        From: status.from,
        To: recipients.join(','),
        Subject: subject,
        HtmlBody: html || undefined,
        TextBody: text || undefined,
        ReplyTo: replyTo || status.from,
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      return { delivered: false, provider: 'postmark', error: data?.Message || `HTTP ${res.status}` };
    }
    return { delivered: true, provider: 'postmark', messageId: data?.MessageID || null };
  }

  console.log(`[EmailService] Queued (no outbound API key set) -> to=${recipients.join(',')} subject="${subject}"`);
  return { delivered: false, provider: 'audit-log-only', queued: true };
}

module.exports = {
  getEmailStatus,
  sendTransactionalEmail,
};
