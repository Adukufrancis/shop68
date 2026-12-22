import express from 'express';
import * as L from '../lib.js';
import * as A from '../views/admin.js';
import { storeFacts, systemPrompt, draftReply } from '../agent.js';
import { signedByMeta, sendText, incoming } from '../whatsapp.js';
import { isPro } from '../plans.js';

const WINDOW = 24 * 3600 * 1000;   // WhatsApp: free-form replies only within 24 hours of the customer's last message

export function mountAssistant(app, { db, h, mustOwn, secret, now, host, fetchImpl }) {
  const perCustomer = L.limiter(20, 60 * 60000);   // replies per customer per hour, so a chat loop can't run up a bill
  const hostOf = (req) => (req ? host(req) : (process.env.PUBLIC_URL || ''));

  /** The assistant's next reply for a chat, or null. Never throws. */
  async function think(b, history, req) {
    try {
      const facts = await storeFacts(db, b, { now: now(), host: hostOf(req) });
      return await draftReply({ fetchImpl, system: systemPrompt(b, facts), history });
    } catch (e) { console.error('assistant', b.slug, e.message); return null; }
  }

  const cap = (name, dflt) => { const n = parseInt(process.env[name], 10); return Number.isFinite(n) && n >= 0 ? n : dflt; };
  async function overCap(b) {
    const r = await db.one(`SELECT COUNT(*) FILTER (WHERE c.business_id = $1)::int AS store, COUNT(*)::int AS everyone
      FROM wa_messages m JOIN wa_chats c ON c.id = m.chat_id WHERE m.author = 'assistant' AND m.at >= now() - interval '24 hours'`, [b.id]);
    if (r.store >= cap('AI_DAILY_LIMIT', 300) || r.everyone >= cap('AI_PLATFORM_DAILY_LIMIT', 5000)) { console.warn('assistant cap reached', b.slug, r); return true; }
    return false;
  }

  /** One customer message from WhatsApp: save it, and let the assistant answer if it's on duty. */
  async function onMessage(b, m) {
    const chat = await db.one(`INSERT INTO wa_chats (business_id, customer_phone, customer_name, last_in, last_at) VALUES ($1, $2, $3, $4, $4)
      ON CONFLICT (business_id, customer_phone) DO UPDATE SET customer_name = COALESCE(NULLIF(EXCLUDED.customer_name, ''), wa_chats.customer_name), last_in = $4, last_at = $4 RETURNING *`, [b.id, m.from, L.clip(m.name, 80), now()]);
    const body = m.text ? L.clip(m.text, 2000) : `[${m.kind || 'message'}]`;
    const saved = await db.one('INSERT INTO wa_messages (chat_id, author, body, wa_id) VALUES ($1, $2, $3, $4) ON CONFLICT (wa_id) DO NOTHING RETURNING id', [chat.id, 'customer', body, m.id]);
    if (!saved) return;                                   // WhatsApp sent the same message twice
    // The assistant works for Pro stores that aren't suspended; chats are still saved for the owner either way.
    if (!b.ai_on || b.suspended || !isPro(b, now()) || chat.mode === 'owner' || !perCustomer(`${b.id}:${m.from}`)) return;
    // Spending caps: AI replies per store per day (AI_DAILY_LIMIT, default 300) and for all of Shop68 (AI_PLATFORM_DAILY_LIMIT,
    // default 5000). Past a cap the assistant stays quiet and the chat waits for the owner, so nobody can run up the bill.
    if (await overCap(b)) { await db.q('UPDATE wa_chats SET needs_owner = true WHERE id = $1', [chat.id]); return; }
    let answer;
    if (!m.text) answer = { reply: 'Thanks! I can only read text messages for now. Please type your question, and I’ll help.', handoff: false };
    else {
      const history = (await db.q('SELECT author, body FROM (SELECT author, body, at, id FROM wa_messages WHERE chat_id = $1 ORDER BY at DESC, id DESC LIMIT 16) x ORDER BY at, id', [chat.id]));
      answer = await think(b, history, null);
    }
    if (!answer) { await db.q('UPDATE wa_chats SET needs_owner = true WHERE id = $1', [chat.id]); return; }
    try {
      const id = await sendText({ fetchImpl, token: L.unseal(b.wa_token_enc, secret), phoneId: b.wa_phone_id, to: m.from, body: answer.reply });
      await db.q('INSERT INTO wa_messages (chat_id, author, body, wa_id) VALUES ($1, $2, $3, $4)', [chat.id, 'assistant', answer.reply, id || null]);
    } catch (e) { console.error('whatsapp send', b.slug, e.message); }
    // Handing over: the assistant goes quiet in this chat until the owner hands it back.
    if (answer.handoff) await db.q("UPDATE wa_chats SET needs_owner = true, mode = 'owner' WHERE id = $1", [chat.id]);
  }

  // ---- Meta's webhook (one Shop68 app for every store; the phone number id says which store)
  app.get('/hooks/whatsapp', (req, res) => {
    const ok = req.query['hub.mode'] === 'subscribe' && process.env.WHATSAPP_VERIFY_TOKEN && req.query['hub.verify_token'] === process.env.WHATSAPP_VERIFY_TOKEN;
    return ok ? res.type('text/plain').send(String(req.query['hub.challenge'] || '')) : res.sendStatus(403);
  });
  app.post('/hooks/whatsapp', express.raw({ type: '*/*', limit: '1mb' }), h(async (req, res) => {
    const raw = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
    if (!signedByMeta(process.env.WHATSAPP_APP_SECRET, raw, req.get('x-hub-signature-256'))) return res.sendStatus(401);
    let payload; try { payload = JSON.parse(raw.toString('utf8')); } catch { return res.sendStatus(400); }
    res.sendStatus(200);                                  // answer Meta at once; replies go out after
    for (const m of incoming(payload)) {
      const b = m.phoneId && await db.one("SELECT * FROM businesses WHERE wa_phone_id = $1 AND wa_phone_id <> ''", [m.phoneId]);
      if (b && L.phone(m.from)) await onMessage(b, m).catch((e) => console.error('whatsapp in', e.message));
    }
  }));

  // ---- admin
  const ctx = (req, extra = {}) => ({ owner: req.owner, biz: req.biz, host: host(req), msg: req.query.msg, err: req.query.err, now: now(), ...extra });
  const go = (res, path, msg, err) => res.redirect(`${path}?${msg ? `msg=${encodeURIComponent(msg)}` : `err=${encodeURIComponent(err)}`}`);

  app.get('/admin/assistant', mustOwn, h(async (req, res) => {
    const chats = await db.q(`SELECT c.*, (SELECT body FROM wa_messages WHERE chat_id = c.id ORDER BY at DESC, id DESC LIMIT 1) AS last_body
      FROM wa_chats c WHERE business_id = $1 ORDER BY needs_owner DESC, last_at DESC LIMIT 100`, [req.biz.id]);
    res.send(A.assistant(ctx(req, { chats, connected: Boolean(req.biz.wa_phone_id && req.biz.wa_token_enc), aiReady: Boolean(process.env.ANTHROPIC_API_KEY), hook: `${host(req)}/hooks/whatsapp` })));
  }));
  app.post('/admin/assistant', mustOwn, h(async (req, res) => {
    const v = req.body, b = req.biz, phoneId = String(v.wa_phone_id || '').trim(), token = String(v.wa_token || '').trim();
    if (phoneId && !/^\d{6,20}$/.test(phoneId)) return go(res, '/admin/assistant', null, 'The phone number ID is the long number from Meta, digits only.');
    // Nigerian numbers in any usual form, or an international one with its country code (Meta's test numbers are +1 555...).
    const raw = String(v.wa_number || '').trim(), digits = raw.replace(/\D/g, '');
    const wa = !raw ? '' : L.phone(raw) || (/^\+|^00/.test(raw) && digits.replace(/^00/, '').length >= 8 && digits.replace(/^00/, '').length <= 15 ? digits.replace(/^00/, '') : null);
    if (wa === null) return go(res, '/admin/assistant', null, 'Enter the WhatsApp number like 0803 123 4567, or with its country code, like +1 555 652 5356.');
    const sealed = token ? L.seal(token, secret) : b.wa_token_enc;
    if (v.ai_on === 'on' && !isPro(b, now())) return go(res, '/admin/assistant', null, 'The WhatsApp assistant is part of Shop68 Pro. Go Pro under Plan, then switch it on.');
    if (v.ai_on === 'on' && !(phoneId && sealed)) return go(res, '/admin/assistant', null, 'Connect your WhatsApp number first (phone number ID and access token).');
    try {
      await db.q('UPDATE businesses SET wa_phone_id = $2, wa_token_enc = $3, wa_number = $4, ai_on = $5, ai_notes = $6 WHERE id = $1',
        [b.id, phoneId, phoneId ? sealed : '', wa, v.ai_on === 'on', L.clip(v.ai_notes, 2000)]);
    } catch (e) {
      if (e.code === '23505') return go(res, '/admin/assistant', null, 'That WhatsApp number is already connected to another store.');
      throw e;
    }
    go(res, '/admin/assistant', v.ai_on === 'on' ? 'Saved. Your assistant is answering on WhatsApp.' : 'Saved. The assistant is off.');
  }));
  // Test chat: try the assistant here, nothing is sent on WhatsApp.
  app.post('/admin/assistant/try', mustOwn, express.json({ limit: '32kb' }), h(async (req, res) => {
    if (!process.env.ANTHROPIC_API_KEY) return res.status(503).json({ error: 'The AI is not set up on this server yet (ANTHROPIC_API_KEY).' });
    if (!perCustomer(`try:${req.biz.id}`)) return res.status(429).json({ error: 'That is a lot of tests for one hour. Try again later.' });
    const history = (Array.isArray(req.body?.history) ? req.body.history : []).slice(-16)
      .map((m) => ({ author: m.author === 'customer' ? 'customer' : 'assistant', body: L.clip(m.body, 2000) })).filter((m) => m.body);
    const b = { ...req.biz, ai_notes: typeof req.body?.notes === 'string' ? L.clip(req.body.notes, 2000) : req.biz.ai_notes };
    const answer = await think(b, history, req);
    if (!answer) return res.status(502).json({ error: 'The assistant could not answer just now. Try again.' });
    res.json(answer);
  }));
  app.get('/admin/assistant/c/:id', mustOwn, h(async (req, res) => {
    const chat = /^\d+$/.test(req.params.id) && await db.one('SELECT * FROM wa_chats WHERE id = $1 AND business_id = $2', [req.params.id, req.biz.id]);
    if (!chat) return res.redirect('/admin/assistant');
    const msgs = await db.q('SELECT * FROM wa_messages WHERE chat_id = $1 ORDER BY at, id', [chat.id]);
    const open = chat.last_in && now() - chat.last_in < WINDOW;
    res.send(A.chat(ctx(req, { chat, msgs, open })));
  }));
  app.post('/admin/assistant/c/:id', mustOwn, h(async (req, res) => {
    const b = req.biz, chat = await db.one('SELECT * FROM wa_chats WHERE id = $1 AND business_id = $2', [req.params.id, b.id]);
    if (!chat) return res.redirect('/admin/assistant');
    const back = `/admin/assistant/c/${chat.id}`, v = req.body;
    if (v.mode === 'owner' || v.mode === 'bot') {
      await db.q('UPDATE wa_chats SET mode = $2, needs_owner = false WHERE id = $1', [chat.id, v.mode]);
      return go(res, back, v.mode === 'owner' ? 'You have taken over. The assistant is quiet in this chat.' : 'Handed back to the assistant.');
    }
    const text = L.clip(v.text, 2000);
    if (!text) return go(res, back, null, 'Type a message first.');
    if (!(chat.last_in && now() - chat.last_in < WINDOW)) return go(res, back, null, 'WhatsApp only allows replies within 24 hours of the customer’s last message. Ask them to message you again.');
    try {
      const id = await sendText({ fetchImpl, token: L.unseal(b.wa_token_enc, secret), phoneId: b.wa_phone_id, to: chat.customer_phone, body: text });
      await db.q('INSERT INTO wa_messages (chat_id, author, body, wa_id) VALUES ($1, $2, $3, $4)', [chat.id, 'owner', text, id || null]);
      await db.q("UPDATE wa_chats SET mode = 'owner', needs_owner = false, last_at = $2 WHERE id = $1", [chat.id, now()]);
    } catch (e) { return go(res, back, null, `WhatsApp did not send it: ${e.message}`); }
    go(res, back, 'Sent.');
  }));
}
