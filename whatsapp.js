import crypto from 'node:crypto';

// WhatsApp Business Platform (Cloud API).
const GRAPH = () => `https://graph.facebook.com/${process.env.WHATSAPP_API_VERSION || 'v23.0'}`;

/** Meta signs each webhook with the app secret: X-Hub-Signature-256: sha256=<hex HMAC of the raw body>. */
export function signedByMeta(appSecret, raw, header) {
  if (!appSecret || typeof header !== 'string' || !header.startsWith('sha256=')) return false;
  const want = 'sha256=' + crypto.createHmac('sha256', appSecret).update(raw).digest('hex');
  return header.length === want.length && crypto.timingSafeEqual(Buffer.from(header), Buffer.from(want));
}

export async function sendText({ fetchImpl = fetch, token, phoneId, to, body }) {
  const r = await fetchImpl(`${GRAPH()}/${encodeURIComponent(phoneId)}/messages`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ messaging_product: 'whatsapp', recipient_type: 'individual', to, type: 'text', text: { preview_url: true, body } }),
    signal: AbortSignal.timeout(20000),
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.error?.message || `WhatsApp answered ${r.status}`);
  return d.messages?.[0]?.id || '';
}

/** The customer messages in one webhook body: [{phoneId, from, name, text, id, kind}]. */
export function incoming(payload) {
  const out = [];
  for (const entry of payload?.entry || []) for (const ch of entry.changes || []) {
    const v = ch.value || {};
    if (ch.field !== 'messages' || !v.messages) continue;
    const names = Object.fromEntries((v.contacts || []).map((c) => [c.wa_id, c.profile?.name || '']));
    for (const m of v.messages) {
      const text = m.type === 'text' ? m.text?.body : m.type === 'button' ? m.button?.text : m.type === 'interactive' ? (m.interactive?.button_reply?.title || m.interactive?.list_reply?.title) : null;
      out.push({ phoneId: v.metadata?.phone_number_id, from: m.from, name: names[m.from] || '', text: text || '', id: m.id, kind: m.type });
    }
  }
  return out;
}
