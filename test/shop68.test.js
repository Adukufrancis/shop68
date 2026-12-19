import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { createApp } from '../server.js';
import { makeDb } from '../db.js';
import * as L from '../lib.js';
import { palette, contrast, THEMES } from '../themes.js';
import { keysLookRight } from '../pay.js';

const URL_ = process.env.TEST_DATABASE_URL || 'postgres://shop:shop@127.0.0.1:5432/shop68_test';
const NOW = new Date('2026-12-21T07:00:00Z');   // Monday 8am in Lagos
const PK = 'pk_test_' + 'a'.repeat(32), SK = 'sk_test_' + 'b'.repeat(32);
let db, server, base, app;

// Pretend Paystack: remembers what was started and answers verify from `paystackPaid`.
const started = []; const paystackPaid = new Map();
const fakeFetch = async (url, opts = {}) => {
  const u = String(url);
  if (u.endsWith('/transaction/initialize')) {
    const b = JSON.parse(opts.body); started.push({ ...b, auth: opts.headers.Authorization });
    return { ok: true, status: 200, json: async () => ({ status: true, data: { authorization_url: `https://checkout.paystack.com/${b.reference}` } }) };
  }
  const m = u.match(/\/transaction\/verify\/(.+)$/);
  if (m) {
    const ref = decodeURIComponent(m[1]), amt = paystackPaid.get(ref);
    return { ok: true, status: 200, json: async () => ({ status: true, data: { status: amt ? 'success' : 'abandoned', currency: 'NGN', amount: amt || 0, reference: ref } }) };
  }
  throw new Error('unexpected fetch ' + u);
};

before(async () => {
  db = makeDb(URL_);
  await db.pool.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
  app = await createApp({ db, secret: 'test-secret-0123456789', now: () => NOW, fetchImpl: fakeFetch, sweepEvery: 0 });
  server = app.listen(0); base = `http://127.0.0.1:${server.address().port}`;
});
after(async () => { server.close(); await db.close(); });

/** A tiny browser: keeps the sign-in cookie, sends forms, does not follow redirects. */
function browser() {
  let cookie = '';
  const go = async (method, path, form, headers = {}) => {
    const r = await fetch(base + path, { method, redirect: 'manual',
      headers: { ...(cookie && { cookie }), ...(form && { 'content-type': 'application/x-www-form-urlencoded' }), ...headers },
      body: form && new URLSearchParams(form) });
    const set = r.headers.get('set-cookie'); if (set) cookie = set.split(';')[0];
    return { status: r.status, location: r.headers.get('location'), text: await r.text() };
  };
  return { get: (p) => go('GET', p), post: (p, f, hd) => go('POST', p, f, hd), cookie: () => cookie };
}
async function owner(phone, slug, mode, extra = {}) {
  const b = browser();
  const r = await b.post('/signup', { name: 'Owner ' + slug, phone, business: slug.toUpperCase(), slug, mode, password: 'password123', agree: 'on', email: 'owner@example.com', ...extra });
  assert.equal(r.status, 302, r.text.slice(0, 300));
  return b;
}
/** Give a store a year of Pro, as the Shop68 team or a payment would. */
const pro = (slug) => db.q("UPDATE businesses SET plan = 'pro', plan_until = $2 WHERE slug = $1", [slug, new Date(+NOW + 365 * 86400000)]);
const idFrom = (loc) => Number(loc.match(/\/(\d+)\?/)[1]);
const codeFrom = (loc) => loc.match(/\/[ob]\/([A-Z0-9]{6})/)[1];

test('helpers: phones, money, time, secrets, keys, theme contrast', () => {
  assert.equal(L.phone('0803 123 4567'), '2348031234567');
  assert.equal(L.toKobo('8,000'), 800000);
  assert.equal(L.duration(90), '1 hr 30 min');
  assert.equal(L.at('2026-12-21', 540).toISOString(), '2026-12-21T08:00:00.000Z');
  assert.equal(L.firstDeliveryDay('18:00', new Date('2026-12-21T17:00:00Z')), '2026-12-23');
  const s = L.seal(SK, 'k'.repeat(20));
  assert.notEqual(s, SK); assert.equal(L.unseal(s, 'k'.repeat(20)), SK); assert.equal(L.unseal(s, 'x'.repeat(20)), '');
  assert.ok(keysLookRight(PK, SK)); assert.ok(!keysLookRight(PK, 'sk_live_' + 'b'.repeat(32)));
  for (const [k, t] of Object.entries(THEMES)) assert.ok(contrast(t.bg, t.ink) >= 7, `${k} text is readable`);
  assert.equal(palette({ theme: 'chalk' }).onAccent, '#111111');   // dark text on acid green
});

test('free slots', () => {
  const hours = { open: '09:00', close: '12:00' };
  assert.deepEqual(L.freeSlots({ hours, step: 60, minutes: 60, capacity: 1, taken: [{ start: 600, end: 660 }] }), [540, 660]);
  assert.deepEqual(L.freeSlots({ hours, step: 60, minutes: 60, capacity: 2, taken: [{ start: 600, end: 660 }] }), [540, 600, 660]);
});

test('products: cart checkout uses server prices, counts stock down, and never oversells', async () => {
  const o = await owner('0803 000 0001', 'adirehouse', 'products');
  let r = await o.post('/admin/catalog/new', { name: 'Indigo two-piece', price: '32000', compare: '40000', stock: '2', category: 'Sets', available: 'on' });
  const set = idFrom(r.location);
  r = await o.post('/admin/catalog/new', { name: 'Tie-dye tote', price: '9500', category: 'Bags', available: 'on' });
  const tote = idFrom(r.location);
  await o.post('/admin/areas', { name: 'Wuse 2', fee: '1500' });
  r = await browser().get('/adirehouse');
  assert.match(r.text, /Indigo two-piece/); assert.match(r.text, /₦40,000/); assert.match(r.text, /data-cat="Bags"/);
  const area = (await browser().get('/adirehouse/checkout')).text.match(/name="area" value="(\d+)" data-fee/)[1];
  const buy = (cart, extra = {}) => browser().post('/adirehouse/checkout', { cart: JSON.stringify(cart), name: 'Kemi', phone: '0701 222 3333', area, address: '12 Ademola St', pay: 'delivery', ...extra });

  r = await buy([{ id: set, qty: 1, price: 1 }, { id: tote, qty: 2 }]);   // the "price" sent by the browser is ignored
  assert.equal(r.status, 303);
  const code = codeFrom(r.location);
  r = await browser().get(r.location);
  assert.match(r.text, /Order placed/); assert.match(r.text, /₦52,500/);   // 32000 + 2×9500 + 1500
  r = await buy([{ id: set, qty: 2 }]);
  assert.equal(r.status, 400); assert.match(r.text, /Only 1 Indigo two-piece left/);
  // Two customers racing for the last one: exactly one gets it.
  const race = await Promise.all([buy([{ id: set, qty: 1 }]), buy([{ id: set, qty: 1 }]), buy([{ id: set, qty: 1 }])]);
  assert.equal(race.filter((x) => x.status === 303).length, 1);
  assert.match((await browser().get('/adirehouse')).text, /Sold out/);
  // The owner cancels the first order: its stock comes back.
  const oid = (await db.one('SELECT id FROM orders WHERE code = $1', [code])).id;
  await o.post(`/admin/sales/${oid}/status`, { status: 'cancelled' });
  assert.equal((await db.one('SELECT stock FROM items WHERE id = $1', [set])).stock, 1);
  await o.post(`/admin/sales/${oid}/status`, { status: 'cancelled' });   // cancelling twice does not double it
  assert.equal((await db.one('SELECT stock FROM items WHERE id = $1', [set])).stock, 1);
  // Bad input
  assert.equal((await buy([])).status, 400);
  assert.match((await buy([{ id: 999999, qty: 1 }])).text, /no longer on sale/);
  assert.match((await buy([{ id: tote, qty: 1 }], { pay: 'online' })).text, /Choose how you will pay/);   // Paystack not set up
  // Admin pages all open
  for (const p of ['/admin', '/admin/sales', `/admin/sales/${oid}`, '/admin/catalog', `/admin/catalog/${set}`, '/admin/customers', '/admin/store', '/admin/payments', '/admin/settings']) {
    assert.equal((await o.get(p)).status, 200, p);
  }
  assert.match((await o.get('/admin/customers')).text, /Kemi/);
});

test('bank transfer: customer says they paid, owner checks and marks paid', async () => {
  const o = await owner('0803 000 0002', 'mamatkitchen', 'food');
  let r = await o.post('/admin/payments', { pay_delivery: 'on', pay_transfer: 'on', bank_name: 'GTBank', bank_account_name: 'Mama T Kitchen', bank_account_no: '0123456789' });
  assert.match(r.location, /msg=/);
  r = await o.post('/admin/catalog/new', { name: 'Jollof and chicken', price: '3500', available: 'on' });
  const jollof = idFrom(r.location);
  const order = (day) => browser().post('/mamatkitchen/checkout', { cart: JSON.stringify([{ id: jollof, qty: 2 }]), name: 'Ada', phone: '08120000001', day, pay: 'transfer' });
  assert.equal((await order('2026-12-21')).status, 400, 'today is too soon for food');
  r = await order('2026-12-22');
  assert.equal(r.status, 303);
  const code = codeFrom(r.location);
  r = await browser().get(r.location);
  assert.match(r.text, /0123456789/); assert.match(r.text, /I’ve sent the transfer/);
  await browser().post(`/mamatkitchen/o/${code}/sent`, {});
  assert.equal((await db.one('SELECT payment FROM orders WHERE code = $1', [code])).payment, 'claimed');
  assert.match((await o.get('/admin')).text, /says they have sent a transfer/);
  const oid = (await db.one('SELECT id FROM orders WHERE code = $1', [code])).id;
  await o.post(`/admin/sales/${oid}/paid`, {});
  assert.equal((await db.one('SELECT payment FROM orders WHERE code = $1', [code])).payment, 'paid');
  // Transfer needs real bank details
  r = await o.post('/admin/payments', { pay_transfer: 'on', bank_name: 'GTBank', bank_account_name: 'X', bank_account_no: '123' });
  assert.match(r.location, /err=/);
});

test('Paystack: pay online, verified with Paystack; webhooks must be signed; unpaid holds are released', async () => {
  const o = await owner('0803 000 0003', 'glowshop', 'products');
  let r = await o.post('/admin/payments', { pay_online: 'on', paystack_public: PK, paystack_secret: SK });
  assert.match(decodeURIComponent(r.location), /part of Shop68 Pro/, 'Paystack checkout needs Pro');
  await pro('glowshop');
  r = await o.post('/admin/payments', { pay_online: 'on', paystack_public: PK, paystack_secret: 'sk_live_' + 'c'.repeat(32) });
  assert.match(r.location, /err=/, 'mixed test/live keys are refused');
  r = await o.post('/admin/payments', { pay_online: 'on', paystack_public: PK, paystack_secret: SK });
  assert.match(r.location, /msg=/);
  const stored = await db.one("SELECT paystack_secret_enc FROM businesses WHERE slug = 'glowshop'");
  assert.ok(!stored.paystack_secret_enc.includes(SK), 'secret key is not stored as plain text');
  assert.match((await o.get('/admin/payments')).text, /Test keys/);
  r = await o.post('/admin/catalog/new', { name: 'Shea butter', price: '4000', stock: '6', available: 'on' });
  const shea = idFrom(r.location);
  const buy = () => browser().post('/glowshop/checkout', { cart: JSON.stringify([{ id: shea, qty: 2 }]), name: 'Bisi', phone: '08030000009', email: 'bisi@example.com', pay: 'online' });

  r = await buy();
  assert.equal(r.status, 303); assert.match(r.location, /^https:\/\/checkout\.paystack\.com\//);
  const s = started.at(-1);
  assert.equal(s.amount, 800000); assert.equal(s.currency, 'NGN'); assert.equal(s.auth, `Bearer ${SK}`); assert.equal(s.email, 'bisi@example.com');
  assert.equal((await db.one('SELECT stock FROM items WHERE id = $1', [shea])).stock, 4, 'stock held while paying');
  // Coming back without paying: still waiting, not shown to the owner as an order.
  r = await browser().get(`/glowshop/paid?reference=${s.reference}`);
  assert.equal((await db.one('SELECT status, payment FROM orders WHERE pay_ref = $1', [s.reference])).payment, 'unpaid');
  assert.doesNotMatch((await o.get('/admin/sales')).text, /Bisi/);
  // Paid: Paystack confirms, the order becomes new and paid.
  paystackPaid.set(s.reference, 800000);
  r = await browser().get(`/glowshop/paid?reference=${s.reference}`);
  assert.match(r.location, /\/glowshop\/o\//);
  assert.deepEqual(await db.one('SELECT status, payment FROM orders WHERE pay_ref = $1', [s.reference]), { status: 'new', payment: 'paid' });

  // Webhook: forged signature refused; a real one marks another order paid.
  r = await buy(); const s2 = started.at(-1);
  const body = JSON.stringify({ event: 'charge.success', data: { reference: s2.reference, amount: 800000, currency: 'NGN' } });
  const hook = (sig, b = body) => fetch(`${base}/hooks/paystack/glowshop`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-paystack-signature': sig }, body: b });
  assert.equal((await hook('0'.repeat(128))).status, 401);
  const cheap = JSON.stringify({ event: 'charge.success', data: { reference: s2.reference, amount: 100, currency: 'NGN' } });
  assert.equal((await hook(crypto.createHmac('sha512', SK).update(cheap).digest('hex'), cheap)).status, 200);
  assert.equal((await db.one('SELECT payment FROM orders WHERE pay_ref = $1', [s2.reference])).payment, 'unpaid', 'underpaid is not paid');
  assert.equal((await hook(crypto.createHmac('sha512', SK).update(body).digest('hex'))).status, 200);
  assert.equal((await db.one('SELECT payment FROM orders WHERE pay_ref = $1', [s2.reference])).payment, 'paid');

  // Abandoned payment: after 30 minutes the hold is released and the stock comes back.
  r = await buy(); const s3 = started.at(-1);
  assert.equal((await db.one('SELECT stock FROM items WHERE id = $1', [shea])).stock, 0);
  await db.q("UPDATE orders SET created_at = now() - interval '31 minutes' WHERE pay_ref = $1", [s3.reference]);
  await app.locals.sales.sweep();
  assert.equal((await db.one('SELECT status FROM orders WHERE pay_ref = $1', [s3.reference])).status, 'cancelled');
  assert.equal((await db.one('SELECT stock FROM items WHERE id = $1', [shea])).stock, 2);
});

test('bookings: free times only, no double booking, deposits through Paystack', async () => {
  const o = await owner('0803 000 0004', 'glowbyifeoma', 'bookings');
  let r = await o.post('/admin/catalog/new', { name: 'Knotless braids', price: '18000', minutes: '120', available: 'on' });
  const sid = idFrom(r.location);
  r = await browser().get(`/glowbyifeoma/book?s=${sid}&d=2026-12-22`);
  assert.match(r.text, /value="540"/);
  const book = (who, t = '540') => browser().post('/glowbyifeoma/book', { s: sid, d: '2026-12-22', t, name: who, phone: '08120000002' });
  r = await book('Ada'); assert.equal(r.status, 303);
  r = await book('Bola'); assert.equal(r.status, 400); assert.match(r.text, /Someone just took that time/);
  const race = await Promise.all([book('C1', '840'), book('C2', '840'), book('C3', '840')]);
  assert.equal(race.filter((x) => x.status === 303).length, 1);
  assert.match((await o.get('/admin/sales')).text, /Ada/);

  // Turn on a 20% deposit: booking now goes to Paystack for ₦3,600.
  assert.match((await o.post('/admin/payments', { pay_delivery: 'on', deposit_pct: '20' })).location, /err=/, 'deposit needs Paystack');
  await pro('glowbyifeoma');
  await o.post('/admin/payments', { pay_delivery: 'on', pay_online: 'on', paystack_public: PK, paystack_secret: SK, deposit_pct: '20' });
  r = await book('Dayo', '660');
  assert.match(r.location, /checkout\.paystack\.com/);
  const s = started.at(-1); assert.equal(s.amount, 360000);
  r = await book('Efe', '660'); assert.equal(r.status, 400, 'the time is held while Dayo pays');
  paystackPaid.set(s.reference, 360000);
  r = await browser().get(`/glowbyifeoma/paid?reference=${s.reference}`);
  assert.deepEqual(await db.one('SELECT status, payment FROM bookings WHERE pay_ref = $1', [s.reference]), { status: 'new', payment: 'deposit_paid' });
});

test('owners only touch their own store; editor saves the look; sign-in is checked', async () => {
  const a = browser(), b = browser();
  assert.equal((await a.post('/login', { phone: '08030000001', password: 'wrong' })).status, 401);
  await a.post('/login', { phone: '08030000001', password: 'password123' });   // adirehouse
  await b.post('/login', { phone: '08030000002', password: 'password123' });   // mamatkitchen
  const item = await db.one("SELECT i.id FROM items i JOIN businesses s ON s.id = i.business_id WHERE s.slug = 'adirehouse' LIMIT 1");
  await b.post(`/admin/catalog/${item.id}/delete`, {});
  assert.ok(await db.one('SELECT id FROM items WHERE id = $1', [item.id]), 'still there');
  assert.equal((await b.get(`/admin/catalog/${item.id}`)).status, 302);
  const area = await db.one("SELECT d.id FROM delivery_areas d JOIN businesses s ON s.id = d.business_id WHERE s.slug = 'adirehouse'");
  await b.post(`/admin/areas/${area.id}`, { delete: '1' });
  assert.ok(await db.one('SELECT id FROM delivery_areas WHERE id = $1', [area.id]));
  assert.equal((await browser().get('/admin')).location, '/login');

  // Store editor
  let r = await a.post('/admin/store', { theme: 'chalk', c_bg: '#f3f3ef', c_ink: '#121212', c_accent: '#ff0055', font: 'fraunces', hero: 'split', headline: 'Wear the indigo.', tagline: 'Hand-dyed in Abeokuta' });
  const biz = await db.one("SELECT theme, c_bg, c_accent, font, hero, headline FROM businesses WHERE slug = 'adirehouse'");
  assert.deepEqual(biz, { theme: 'chalk', c_bg: '', c_accent: '#ff0055', font: 'fraunces', hero: 'split', headline: 'Wear the indigo.' });
  r = await browser().get('/adirehouse');
  assert.match(r.text, /--accent:#ff0055/); assert.match(r.text, /hero-split/); assert.match(r.text, /Wear the indigo\./);
  // Script in a name is shown as text
  await a.post('/admin/settings', { name: '<script>alert(1)</script>', published: 'on' });
  assert.doesNotMatch((await browser().get('/adirehouse')).text, /<script>alert/);
  // Closed store
  await a.post('/admin/settings', { name: 'Adire House' });
  assert.equal((await browser().get('/adirehouse')).status, 503);
  assert.equal((await a.get('/adirehouse')).status, 200, 'the owner can still see it');
  // Cross-site form posts are refused; photos must be real images.
  assert.equal((await fetch(base + '/logout', { method: 'POST', redirect: 'manual', headers: { origin: 'https://evil.example' } })).status, 403);
  const send = (body) => fetch(`${base}/admin/photo?cover=1`, { method: 'POST', headers: { cookie: a.cookie(), 'content-type': 'image/jpeg' }, body });
  assert.equal((await send(Buffer.from('<svg onload=alert(1)>'))).status, 400);
  assert.equal((await send(Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(64)]))).status, 200);
});
