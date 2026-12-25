import { esc } from './lib.js';

// Email through Resend (resend.com), with RESEND_API_KEY and MAIL_FROM set in Render.
// Without a key the message is written to the server log instead, so local development still works.
// Returns true only when Resend accepted the message, so callers never treat a failed email as sent.
// rows: optional [label, value] pairs shown as a small table (order code, amount, date...).
export function mailer(fetchImpl = fetch) {
  return async function send({ to, subject, lines, link, rows = [], from: fromName, replyTo }) {
    const text = [...lines, ...rows.map(([k, v]) => `${k}: ${v}`), link ? `\n${link.text}: ${link.href}` : '', '\n— Shop68'].join('\n');
    const html = `<!doctype html><html><body style="margin:0;background:#f4f3ef;padding:24px 12px">
<div style="max-width:540px;margin:0 auto;background:#fff;border:1px solid #e4e2da;border-radius:14px;overflow:hidden;font:16px/1.55 -apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;color:#16181d">
<div style="background:#121212;color:#fff;padding:16px 24px;font-weight:800;font-size:18px;letter-spacing:-.01em"><span style="font-style:italic;color:#fff">Shop</span><span style="font-style:italic;color:#ff6a00">68</span>${fromName ? `<span style="font-weight:500;opacity:.8"> · ${esc(fromName)}</span>` : ''}</div>
<div style="padding:24px">
${lines.map((l) => `<p style="margin:0 0 12px">${esc(l)}</p>`).join('')}
${rows.length ? `<table role="presentation" style="width:100%;border-collapse:collapse;margin:8px 0 16px;font-size:15px">${rows.map(([k, v]) => `<tr><td style="padding:8px 0;border-top:1px solid #eceae3;color:#5b6070;width:40%">${esc(k)}</td><td style="padding:8px 0;border-top:1px solid #eceae3;font-weight:600">${esc(v)}</td></tr>`).join('')}</table>` : ''}
${link ? `<p style="margin:20px 0 4px"><a href="${esc(link.href)}" style="display:inline-block;background:#121212;color:#fff;padding:12px 20px;border-radius:10px;text-decoration:none;font-weight:700">${esc(link.text)}</a></p>` : ''}
</div>
<div style="padding:14px 24px;border-top:1px solid #eceae3;color:#6b7080;font-size:12.5px">Sent by Shop68 for ${fromName ? esc(fromName) : 'your store'}. Shop68 runs online stores for businesses in Nigeria.</div>
</div></body></html>`;
    const key = process.env.RESEND_API_KEY;
    if (!key || !to) { console.log(`[mail to ${to || 'nobody'}] ${subject}\n${text}`); return false; }
    try {
      const body = { from: process.env.MAIL_FROM || 'Shop68 <onboarding@resend.dev>', to: [to], subject, text, html };
      if (replyTo) body.reply_to = replyTo;
      const r = await fetchImpl('https://api.resend.com/emails', {
        method: 'POST',
        headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(15000),
      });
      if (!r.ok) console.error('mail failed', r.status, subject, (await r.text()).slice(0, 200));
      return r.ok;
    } catch (e) { console.error('mail failed', subject, e.message); return false; }
  };
}
