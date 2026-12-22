import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { createApp } from '../server.js';
import { makeDb } from '../db.js';
import { parseReply, storeFacts } from '../agent.js';
import { incoming } from '../whatsapp.js';

// Its own database, so it can run beside the other test file.
const URL_ = process.env.TEST_DATABASE_URL2 || 'postgres://shop:shop@127.0.0.1:5432/shop68_test2';
const NOW = new Date('2026-12-21T09:00:00Z');   // Monday 10am in Lagos
const APP_SECRET = 'meta-app-secret-123', VERIFY = 'verify-me';
let db, server, base;
const claudeCalls = [], sent = [];
let nextAnswer = { reply: 'The Indigo two-piece is ₦32,000. Order here: link', handoff: false };

const fakeFetch = async (url, opts = {}) => {
  const u = String(url);
  if (u === 'https://api.anthropic.com/v1/messages') {
    claudeCalls.push(JSON.parse(opts.body));
    return { ok: true, status: 200, json: async () => ({ content: [{ type: 'text', text: JSON.stringify(nextAnswer) }] }) };
  }
  if (u.startsWith('https://graph.facebook.com/')) {
    sent.push({ url: u, auth: opts.headers.Authorization, body: JSON.parse(opts.body) });
    return { ok: true, status: 200, json: async () => ({ messages: [{ id: `wamid.out${sent.length}` }] }) };
  }
  throw new Error('unexpected fetch ' + u);
};

before(async () => {
  Object.assign(process.env, { ANTHROPIC_API_KEY: 'sk-ant-test', WHATSAPP_APP_SECRET: APP_SECRET, WHATSAPP_VERIFY_TOKEN: VERIFY });
  db = makeDb(URL_);
  await db.pool.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
  const app = await createApp({ db, secret: 'test-secret-0123456789', now: () => NOW, fetchImpl: fakeFetch, sweepEvery: 0 });
  server = app.listen(0); base = `http://127.0.0.1:${server.address().port}`;
});
after(async () => { server.close(); await db.close(); });

function browser() {
  let cookie = '';
  const go = async (method, path, body, type = 'form') => {
    const r = await fetch(base + path, { method, redirect: 'manual', headers: { ...(cookie && { cookie }), ...(body && { 'content-type': type === 'json' ? 'application/json' : 'application/x-www-form-urlencoded' }) },
      body: body && (type === 'json' ? JSON.stringify(body) : new URLSearchParams(body)) });
    const set = r.headers.get('set-cookie'); if (set) cookie = set.split(';')[0];
    return { status: r.status, location: r.headers.get('location'), text: await r.text() };
  };
  return { get: (p) => go('GET', p), post: (p, b, t) => go('POST', p, b, t) };
}
const hook = (payload, secret = APP_SECRET) => {
  const body = JSON.stringify(payload);
  return fetch(`${base}/hooks/whatsapp`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-hub-signature-256': 'sha256=' + crypto.createHmac('sha256', secret).update(body).digest('hex') }, body });
};
const waMsg = (text, id, from = '2348099990000', type = 'text') => ({ object: 'whatsapp_business_account', entry: [{ changes: [{ field: 'messages', value: {
  metadata: { phone_number_id: '109876543210' }, contacts: [{ wa_id: from, profile: { name: 'Kemi' } }],
  messages: [{ from, id, type, ...(type === 'text' ? { text: { body: text } } : { image: { id: 'img1' } }) }] } }] }] });
const settle = () => new Promise((r) => setTimeout(r, 150));

test('reading replies and webhooks', () => {
  assert.deepEqual(parseReply('```json\n{"reply":"Hi","handoff":true}\n```'), { reply: 'Hi', handoff: true });
  assert.deepEqual(parseReply('Hello there'), { reply: 'Hello there', handoff: false });
  assert.equal(incoming(waMsg('hi', 'w1'))[0].text, 'hi');
});

test('the assistant answers from the store, hands over, and the owner can take over', async () => {
  const o = browser();
  await o.post('/signup', { name: 'Funke', phone: '08031112222', business: 'Adire House', slug: 'adirehouse', mode: 'products', password: 'password123', agree: 'on', email: 'owner@example.com' });
  await o.post('/admin/catalog/new', { name: 'Indigo two-piece', price: '32000', stock: '3', available: 'on' });
  await o.post('/admin/catalog/new', { name: 'Leaf scarf', price: '6500', stock: '0', available: 'on' });
  await o.post('/admin/areas', { name: 'Gwarinpa', fee: '3000' });
  // Turning it on needs a connected number
  let r = await o.post('/admin/assistant', { ai_on: 'on', wa_number: '08031112222', wa_phone_id: '109876543210', wa_token: 'EAAG-secret-token' });
  assert.match(decodeURIComponent(r.location), /part of Shop68 Pro/, 'the assistant needs Pro');
  await db.q("UPDATE businesses SET plan = 'pro', plan_until = now() + interval '1 year' WHERE slug = 'adirehouse'");
  r = await o.post('/admin/assistant', { ai_on: 'on', ai_notes: '' });
  assert.match(r.location, /err=/);
  r = await o.post('/admin/assistant', { ai_on: 'on', wa_number: '08031112222', wa_phone_id: '109876543210', wa_token: 'EAAG-secret-token', ai_notes: 'Exchanges within 3 days, no refunds.' });
  assert.match(r.location, /msg=/);
  const b = await db.one("SELECT wa_token_enc FROM businesses WHERE slug = 'adirehouse'");
  assert.ok(b.wa_token_enc && !b.wa_token_enc.includes('EAAG'), 'token stored sealed');

  // Store facts carry real prices, stock and fees
  const facts = await storeFacts(db, await db.one("SELECT * FROM businesses WHERE slug = 'adirehouse'"), { now: NOW, host: 'https://shop68.ng' });
  assert.match(facts, /Indigo two-piece: ₦32,000; 3 left/); assert.match(facts, /Leaf scarf: ₦6,500; SOLD OUT/);
  assert.match(facts, /Gwarinpa ₦3,000/); assert.match(facts, /Exchanges within 3 days/); assert.match(facts, /open now/);

  // Webhook: Meta's check, then a signed message
  assert.equal((await fetch(`${base}/hooks/whatsapp?hub.mode=subscribe&hub.verify_token=${VERIFY}&hub.challenge=42`)).status, 200);
  assert.equal((await fetch(`${base}/hooks/whatsapp?hub.mode=subscribe&hub.verify_token=wrong&hub.challenge=42`)).status, 403);
  assert.equal((await hook(waMsg('hi', 'wx'), 'forged')).status, 401);
  assert.equal((await hook(waMsg('How much is the indigo set?', 'w1'))).status, 200);
  await settle();
  assert.equal(claudeCalls.length, 1);
  assert.match(claudeCalls[0].system, /Indigo two-piece: ₦32,000/); assert.match(claudeCalls[0].system, /Never offer or agree to a discount/);
  assert.deepEqual(claudeCalls[0].messages, [{ role: 'user', content: 'How much is the indigo set?' }]);
  assert.equal(sent.length, 1);
  assert.match(sent[0].url, /\/109876543210\/messages$/); assert.equal(sent[0].auth, 'Bearer EAAG-secret-token');
  assert.equal(sent[0].body.to, '2348099990000'); assert.match(sent[0].body.text.body, /₦32,000/);
  // The same message delivered twice is answered once
  await hook(waMsg('How much is the indigo set?', 'w1')); await settle();
  assert.equal(sent.length, 1);

  // A photo gets a polite text-only answer without asking the AI
  await hook(waMsg('', 'w2', '2348099990000', 'image')); await settle();
  assert.equal(claudeCalls.length, 1); assert.match(sent.at(-1).body.text.body, /only read text/);

  // Bargaining: the assistant hands over and goes quiet
  nextAnswer = { reply: 'Let me ask the owner about that and she will reply you shortly.', handoff: true };
  await hook(waMsg('Abeg do 25k last price', 'w3')); await settle();
  let chat = await db.one('SELECT * FROM wa_chats');
  assert.equal(chat.needs_owner, true); assert.equal(chat.mode, 'owner');
  assert.equal(claudeCalls.at(-1).messages.length, 5, 'the whole chat so far, alternating customer and shop');
  const before = sent.length;
  await hook(waMsg('Hello?', 'w4')); await settle();
  assert.equal(sent.length, before, 'quiet while the owner has the chat');
  assert.match((await o.get('/admin')).text, /WhatsApp chat needs you/);

  // The owner replies from Shop68, then hands back
  r = await o.post(`/admin/assistant/c/${chat.id}`, { text: 'Hi Kemi, best I can do is ₦30,000.' });
  assert.match(r.location, /msg=/); assert.match(sent.at(-1).body.text.body, /₦30,000/);
  assert.match((await o.get(`/admin/assistant/c/${chat.id}`)).text, /best I can do/);
  await o.post(`/admin/assistant/c/${chat.id}`, { mode: 'bot' });
  nextAnswer = { reply: 'Great! Order here.', handoff: false };
  await hook(waMsg('Ok I will take it', 'w5')); await settle();
  assert.equal(sent.at(-1).body.text.body, 'Great! Order here.');
  assert.match(claudeCalls.at(-1).messages.at(-2).content, /\(the owner replied\) Hi Kemi/);

  // Spending cap: once the store has had its AI replies for the day, the assistant goes quiet and the owner is told.
  const used = (await db.one("SELECT COUNT(*)::int AS n FROM wa_messages WHERE author = 'assistant'")).n;
  process.env.AI_DAILY_LIMIT = String(used);
  try {
    const calls = claudeCalls.length, s0 = sent.length;
    await hook(waMsg('Another question', 'w5b')); await settle();
    assert.equal(claudeCalls.length, calls, 'no AI call past the cap'); assert.equal(sent.length, s0);
    assert.equal((await db.one('SELECT needs_owner FROM wa_chats WHERE id = $1', [chat.id])).needs_owner, true);
    process.env.AI_DAILY_LIMIT = String(used + 5); process.env.AI_PLATFORM_DAILY_LIMIT = String(used);
    await hook(waMsg('And another', 'w5c')); await settle();
    assert.equal(claudeCalls.length, calls, 'the Shop68-wide cap holds too');
  } finally { delete process.env.AI_DAILY_LIMIT; delete process.env.AI_PLATFORM_DAILY_LIMIT; }

  // Turned off: messages are saved, nothing is sent
  await o.post('/admin/assistant', { wa_number: '08031112222', wa_phone_id: '109876543210', ai_notes: '' });
  const n = sent.length; await hook(waMsg('Are you there?', 'w6')); await settle();
  assert.equal(sent.length, n);
  assert.ok(await db.one("SELECT id FROM wa_messages WHERE body = 'Are you there?'"));

  // Test chat in the admin; other stores and signed-out people can't use it
  nextAnswer = { reply: 'We deliver to Gwarinpa for ₦3,000.', handoff: false };
  r = await o.post('/admin/assistant/try', { history: [{ author: 'customer', body: 'Una dey deliver to Gwarinpa?' }] }, 'json');
  assert.equal(r.status, 200); assert.equal(JSON.parse(r.text).reply, 'We deliver to Gwarinpa for ₦3,000.');
  assert.equal((await browser().post('/admin/assistant/try', { history: [] }, 'json')).status, 302);
  const other = browser();
  await other.post('/signup', { name: 'X', phone: '08035550000', business: 'Other', slug: 'otherstore', mode: 'food', password: 'password123', agree: 'on', email: 'owner@example.com' });
  assert.equal((await other.get(`/admin/assistant/c/${chat.id}`)).status, 302);
  r = await other.post('/admin/assistant', { wa_phone_id: '109876543210', wa_token: 'x', ai_notes: '' });
  assert.match(decodeURIComponent(r.location), /already connected to another store/);
  assert.equal((await o.get('/admin/assistant')).status, 200);
});

test('the WhatsApp number box takes Nigerian numbers or international ones with a country code', async () => {
  const o = browser();
  await o.post('/signup', { name: 'Intl', phone: '08035551212', business: 'Intl', slug: 'intlwa', mode: 'products', password: 'password123', agree: 'on', email: 'intl@example.com' });
  await db.q("UPDATE businesses SET plan = 'pro', plan_until = now() + interval '30 days' WHERE slug = 'intlwa'");
  let r = await o.post('/admin/assistant', { wa_number: '+1 555 652 5356', wa_phone_id: '1519192704616867', wa_token: 'EAAG-test', ai_notes: '' });
  assert.match(r.location, /msg=/);
  assert.equal((await db.one("SELECT wa_number FROM businesses WHERE slug = 'intlwa'")).wa_number, '15556525356');
  assert.match((await o.get('/admin/assistant')).text, /value="\+15556525356"/);
  r = await o.post('/admin/assistant', { wa_number: '0803 123 4567', wa_phone_id: '1519192704616867', ai_notes: '' });
  assert.equal((await db.one("SELECT wa_number FROM businesses WHERE slug = 'intlwa'")).wa_number, '2348031234567');
  r = await o.post('/admin/assistant', { wa_number: '12345', wa_phone_id: '1519192704616867', ai_notes: '' });
  assert.match(decodeURIComponent(r.location), /country code/);
});
