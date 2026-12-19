import { esc } from './lib.js';

// Email through Resend (resend.com), with RESEND_API_KEY and MAIL_FROM set in Render.
// Without a key the message is written to the server log instead, so local development still works.
export function mailer(fetchImpl = fetch) {
  return async function send({ to, subject, lines, link }) {
    const text = [...lines, link ? `\n${link.text}: ${link.href}` : ''].join('\n');
    const html = `<div style="font:16px/1.5 -apple-system,Segoe UI,Roboto,sans-serif;color:#13213d;max-width:520px">
${lines.map((l) => `<p style="margin:0 0 12px">${esc(l)}</p>`).join('')}
${link ? `<p style="margin:20px 0"><a href="${esc(link.href)}" style="background:#ff6a13;color:#1a0d03;padding:12px 20px;border-radius:999px;text-decoration:none;font-weight:700">${esc(link.text)}</a></p>` : ''}
<p style="margin:24px 0 0;color:#5b6474;font-size:13px">Shop68</p></div>`;
    const key = process.env.RESEND_API_KEY;
    if (!key || !to) { console.log(`[mail to ${to || 'nobody'}] ${subject}\n${text}`); return false; }
    try {
      const r = await fetchImpl('https://api.resend.com/emails', {
        method: 'POST',
        headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ from: process.env.MAIL_FROM || 'Shop68 <onboarding@resend.dev>', to: [to], subject, text, html }),
        signal: AbortSignal.timeout(15000),
      });
      if (!r.ok) console.error('mail', r.status, (await r.text()).slice(0, 200));
      return r.ok;
    } catch (e) { console.error('mail', e.message); return false; }
  };
}
