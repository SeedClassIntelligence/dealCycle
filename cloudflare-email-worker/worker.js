// ══════════════════════════════════════════════════════════════
// Cloudflare Email Worker ($0/mo) — Automated BCC / Forward-to-Deal
// Routes any email sent to deal-<projectId>@inbound.dealcycle.co
// (or deal-<projectId>@inbound.kgdevgroup.com) straight into that
// deal's PostgreSQL Messages channel.
// ══════════════════════════════════════════════════════════════
export default {
  async email(message, env) {
    const rawText = await new Response(message.raw).text();
    const splitIdx = rawText.search(/\r?\n\r?\n/);
    const body = splitIdx >= 0 ? rawText.slice(splitIdx).trim() : rawText.trim();

    const apiUrl = env.DEALCYCLE_API_URL || 'https://api.dealcycle.co';
    await fetch(`${apiUrl}/api/public/inbound-email`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(env.INBOUND_EMAIL_SECRET ? { 'X-Inbound-Email-Secret': env.INBOUND_EMAIL_SECRET } : {}),
      },
      body: JSON.stringify({
        to: message.to,
        from: message.from,
        subject: message.headers.get('subject') || '(No Subject)',
        text: body.slice(0, 12000),
      }),
    });
  },
};
