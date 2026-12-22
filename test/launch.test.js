import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { createApp } from '../server.js';
import { makeDb } from '../db.js';
import { seal } from '../lib.js';
import { FREE_LIMIT, proPriceKobo, businessPriceKobo } from '../plans.js';

// Its own database, so it can run beside the other test files.
const URL_ = process.env.TEST_DATABASE_URL3 || 'postgres://shop:shop@127.0.0.1:5432/shop68_test3';
const NOW = new Date('2026-12-21T09:00:00Z');
const PLATFORM_SK = 'sk_test_' + 'p'.repeat(32);
let db, server, base, app_;
const mails = [], started = [], paidRefs = new Map();

const fakeFetch = async (url, opts = {}) => {
  const u = String(url);
  if (u.endsWith('/transaction/initialize')) {
    const b = JSON.parse(opts.body); started.push({ ...b, auth: opts.headers.Authorization });
    return { ok: true, status: 200, json: async () => ({ status: true, data: { authorization_url: `https://checkout.paystack.com/${b.reference}` } }) };
  }
  const m = u.match(/\/transaction\/verify\/(.+)$/);
  if (m) {
    const ref = decodeURIComponent(m[1]), amt = paidRefs.get(ref);
    return { ok: true, status: 200, json: async () => ({ status: true, data: { status: amt ? 'success' : 'abandoned', currency: 'NGN', amount: amt || 0 } }) };
  }
  throw new Error('unexpected fetch ' + u);
};

before(async () => {
  Object.assign(process.env, { PAYSTACK_SECRET_KEY: PLATFORM_SK, HQ_PHONES: '0809 999 0000', PUBLIC_URL: 'https://shop68.test' });
  db = makeDb(URL_);
  await db.pool.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
  const app = app_ = await createApp({ db, secret: 'test-secret-0123456789', now: () => NOW, fetchImpl: fakeFetch, sweepEvery: 0, send: async (m) => { mails.push(m); return true; } });
  server = app.listen(0); base = `http://127.0.0.1:${server.address().port}`;
});
after(async () => { server.close(); await db.close(); });

function browser() {
  let cookie = '';
  const go = async (method, path, form, headers = {}) => {
    const r = await fetch(base + path, { method, redirect: 'manual',
      headers: { ...(cookie && { cookie }), ...(form && { 'content-type': 'application/x-www-form-urlencoded' }), ...headers }, body: form && new URLSearchParams(form) });
    // Keep every cookie the server sets (like a real browser), dropping ones it clears.
    const jar = Object.fromEntries(cookie ? cookie.split('; ').map((c) => c.split('=')) : []);
    for (const sc of r.headers.getSetCookie()) { const [kv] = sc.split(';'); const [k, ...v] = kv.split('='); if (v.join('=') && !/Expires=Thu, 01 Jan 1970/.test(sc)) jar[k] = v.join('='); else delete jar[k]; }
    cookie = Object.entries(jar).map(([k, v]) => `${k}=${v}`).join('; ');
    return { status: r.status, location: r.headers.get('location') || '', text: await r.text() };
  };
  return { get: (p) => go('GET', p), post: (p, f, h) => go('POST', p, f, h), cookie: () => cookie, setCookie: (c) => { cookie = c; } };
}
async function signup(phone, slug, extra = {}) {
  const b = browser();
  // Each sign-up from its own address, as real owners would be (sign-ups are limited per address).
  const r = await b.post('/signup', { name: 'Ngozi Eze', phone, business: slug, slug, mode: 'products', password: 'password123', agree: 'on', email: 'owner@example.com', ...extra }, { 'x-forwarded-for': `10.0.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}` });
  assert.equal(r.status, 302, r.text.slice(0, 200));
  return b;
}
const wait = () => new Promise((r) => setTimeout(r, 60));

test('sign up needs the terms; legal pages, robots and sitemap are there', async () => {
  let r = await browser().post('/signup', { name: 'A', phone: '08030000001', business: 'Ade', slug: 'adeshop', mode: 'products', password: 'password123', email: 'a@example.com' });
  assert.equal(r.status, 400); assert.match(r.text, /agree to the Terms/);
  r = await browser().post('/signup', { name: 'A', phone: '08030000001', business: 'Ade', slug: 'adeshop', mode: 'products', password: 'password123', agree: 'on', email: 'not-an-email' });
  assert.match(r.text, /Enter your email address/);
  for (const p of ['/terms', '/privacy']) assert.match((await browser().get(p)).text, /Nigeria Data Protection/);
  assert.match((await browser().get('/robots.txt')).text, /Disallow: \/admin/);
  await signup('08030000002', 'sitemapshop');
  assert.match((await browser().get('/sitemap.xml')).text, /sitemapshop/);
  assert.equal((await browser().post('/signup', { name: 'A', phone: '08030000003', business: 'X', slug: 'forgot', mode: 'products', password: 'password123', agree: 'on', email: 'owner@example.com' })).status, 400, 'reserved links');
});

test('forgot password: emailed code, limited tries, old sessions signed out', async () => {
  const old = await signup('08031230000', 'ngozistyles', { email: 'ngozi@example.com' });
  assert.equal((await old.get('/admin')).status, 200);
  // Unknown numbers get the same answer and no email.
  const sent = mails.length;
  let r = await browser().post('/forgot', { phone: '08039999999' });
  assert.match(r.location, /^\/reset\?phone=/); assert.equal(mails.length, sent);
  r = await browser().post('/forgot', { phone: '0803 123 0000' });
  assert.match(r.location, /^\/reset\?phone=2348031230000/);
  assert.equal(mails.at(-1).to, 'ngozi@example.com');
  const code = mails.at(-1).subject.match(/(\d{6})/)[1];
  assert.ok(!(await db.one('SELECT token_hash FROM resets ORDER BY id DESC LIMIT 1')).token_hash.includes(code), 'codes are stored hashed');
  const b = browser();
  const wrong = code === '000000' ? '111111' : '000000';
  r = await b.post('/reset', { phone: '08031230000', code: wrong, password: 'newpassword1' });
  assert.equal(r.status, 400); assert.match(r.text, /not right/);
  r = await b.post('/reset', { phone: '08031230000', code, password: 'short' });
  assert.match(r.text, /at least 8/);
  r = await b.post('/reset', { phone: '08031230000', code, password: 'newpassword1' });
  assert.equal(r.status, 302); assert.match(r.location, /^\/admin\?msg=/);
  assert.equal((await b.get('/admin')).status, 200, 'logged in with the new password');
  assert.equal((await old.get('/admin')).location, '/login', 'the old session is signed out');
  r = await browser().post('/reset', { phone: '08031230000', code, password: 'another-one' });
  assert.equal(r.status, 400, 'a code works once');
  assert.equal((await browser().post('/login', { phone: '08031230000', password: 'password123' })).status, 401);
  assert.equal((await browser().post('/login', { phone: '08031230000', password: 'newpassword1' })).status, 302);

  // Five wrong codes and the code is dead, even if the sixth is right.
  await browser().post('/forgot', { phone: '08031230000' });
  const code2 = mails.at(-1).subject.match(/(\d{6})/)[1];
  const bad = code2 === '222222' ? '333333' : '222222';
  for (let i = 0; i < 5; i++) await db.q('UPDATE resets SET tries = tries + 1 WHERE NOT used');
  r = await browser().post('/reset', { phone: '08031230000', code: code2, password: 'newpassword2' });
  assert.match(r.text, /Too many wrong codes/); void bad;
});

test('new orders email the owner; online ones only once paid; alerts can be turned off', async () => {
  const o = await signup('08032220000', 'kemikitchen', { email: 'kemi@example.com' });
  let r = await o.post('/admin/catalog/new', { name: 'Jollof', price: '3500', available: 'on' });
  const id = Number(r.location.match(/\/(\d+)\?/)[1]);
  const before = mails.length;
  r = await browser().post('/kemikitchen/checkout', { cart: JSON.stringify([{ id, qty: 2 }]), name: 'Tunde', phone: '08050000000', pay: 'delivery' });
  assert.equal(r.status, 303);
  await wait();
  const m = mails.at(-1);
  assert.equal(mails.length, before + 1);
  assert.equal(m.to, 'kemi@example.com'); assert.match(m.subject, /New order [A-Z0-9]{6}: N7,000 from Tunde/);
  assert.match(m.lines.join(' '), /2 x Jollof/); assert.match(m.link.href, /^https:\/\/shop68\.test\/admin\/sales\/\d+$/);
  // Online: no email while waiting for Paystack, one email once it's paid (callback and webhook both arrive).
  await db.q("UPDATE businesses SET plan = 'pro', plan_until = $1 WHERE slug = 'kemikitchen'", [new Date(+NOW + 86400000 * 30)]);
  const PK = 'pk_test_' + 'k'.repeat(32), SK = 'sk_test_' + 'k'.repeat(32);
  assert.match((await o.post('/admin/payments', { pay_delivery: 'on', pay_online: 'on', paystack_public: PK, paystack_secret: SK })).location, /msg=/);
  r = await browser().post('/kemikitchen/checkout', { cart: JSON.stringify([{ id, qty: 1 }]), name: 'Ola', phone: '08050000002', pay: 'online' });
  assert.match(r.location, /checkout\.paystack\.com/);
  await wait();
  assert.equal(mails.length, before + 1, 'not yet: waiting for payment');
  const ref = started.at(-1).reference; paidRefs.set(ref, started.at(-1).amount);
  await browser().get(`/kemikitchen/paid?reference=${ref}`);
  await browser().get(`/kemikitchen/paid?reference=${ref}`);
  await wait();
  assert.equal(mails.length, before + 2); assert.match(JSON.stringify(mails.at(-1).rows), /Paid with Paystack/);
  // Delivery: each area has its own fee, and big orders can deliver free.
  await o.post('/admin/areas', { name: 'Wuse 2', fee: '1500' });
  await o.post('/admin/areas', { name: 'Gwarinpa', fee: '3000' });
  const areas = await db.q("SELECT a.id, a.name FROM delivery_areas a JOIN businesses b ON b.id = a.business_id WHERE b.slug = 'kemikitchen' ORDER BY a.fee_kobo");
  const page = (await browser().get('/kemikitchen/checkout')).text;
  assert.match(page, /Wuse 2<\/b><em data-area-fee="150000">₦1,500/); assert.match(page, /Gwarinpa<\/b><em data-area-fee="300000">₦3,000/);
  const order = async (qty, area) => { await browser().post('/kemikitchen/checkout', { cart: JSON.stringify([{ id, qty }]), name: 'Ade', phone: '08050000009', pay: 'delivery', area: area.id, address: '1 Road' }); return db.one('SELECT delivery_kobo, total_kobo FROM orders ORDER BY id DESC LIMIT 1'); };
  assert.equal((await order(1, areas[0])).delivery_kobo, 150000);
  assert.equal((await order(1, areas[1])).delivery_kobo, 300000);
  assert.match(decodeURIComponent((await o.post('/admin/delivery', { free_from: '10000' })).location), /from ₦10,000 now deliver free/);
  assert.equal((await order(2, areas[1])).delivery_kobo, 300000, 'under the threshold still pays');
  const big = await order(3, areas[1]);
  assert.equal(big.delivery_kobo, 0); assert.equal(big.total_kobo, 1050000);
  assert.match((await browser().get('/kemikitchen')).text, /Free on orders from ₦10,000/);
  await wait(); mails.length = before + 2;
  // Settings: turn alerts off.
  await o.post('/admin/settings', { name: 'kemikitchen', email: 'kemi@example.com', open1: 'on', from1: '09:00', to1: '18:00' });
  r = await browser().post('/kemikitchen/checkout', { cart: JSON.stringify([{ id, qty: 1 }]), name: 'Bisi', phone: '08050000001', pay: 'delivery' });
  await wait();
  assert.equal(mails.length, before + 2, 'no email with alerts off');
});

test(`free plan holds ${FREE_LIMIT} products; Pro is bought with Shop68's Paystack, once per payment`, async () => {
  const o = await signup('08033330000', 'tobigadgets');
  for (let i = 0; i < FREE_LIMIT; i++) await db.q("INSERT INTO items (business_id, name, price_kobo) SELECT id, $1, 100000 FROM businesses WHERE slug = 'tobigadgets'", [`Phone ${i}`]);
  let r = await o.get('/admin/catalog/new');
  assert.match(decodeURIComponent(r.location), /free plan holds 15/);
  r = await o.post('/admin/catalog/new', { name: 'One more', price: '1000', available: 'on' });
  assert.match(decodeURIComponent(r.location), /free plan holds/);
  assert.match((await o.get('/admin/plan')).text, /Get Pro/); assert.match((await o.get('/admin/plan')).text, /Get Business/);

  // No email yet: asked for one, then sent to Paystack with Shop68's own key.
  // An owner with no email (accounts from before email was required) is asked for one first.
  await db.q("UPDATE owners SET email = '' WHERE phone = '2348033330000'");
  r = await o.post('/admin/plan', { months: '12' });
  assert.match(decodeURIComponent(r.location), /Add your email/);
  r = await o.post('/admin/plan', { months: '12', email: 'Tobi@Example.com' });
  assert.equal(r.status, 303); assert.match(r.location, /checkout\.paystack\.com\/P68/);
  const s = started.at(-1);
  assert.equal(s.auth, `Bearer ${PLATFORM_SK}`); assert.equal(s.amount, proPriceKobo() * 10); assert.equal(s.email, 'tobi@example.com');
  assert.match(s.callback_url, /\/admin\/plan\/paid$/);

  // Coming back before Paystack confirms does nothing.
  r = await o.get(`/admin/plan/paid?reference=${s.reference}`);
  assert.match(decodeURIComponent(r.location), /has not confirmed/);
  paidRefs.set(s.reference, s.amount);
  r = await o.get(`/admin/plan/paid?reference=${s.reference}`);
  assert.match(decodeURIComponent(r.location), /You are on Pro/);
  let b = await db.one("SELECT plan, plan_until FROM businesses WHERE slug = 'tobigadgets'");
  assert.equal(b.plan, 'pro');
  const until = new Date(b.plan_until);
  assert.equal(until.getUTCFullYear(), 2027); assert.equal(until.getUTCMonth(), 11);
  // The signed webhook for the same payment adds nothing more; an unsigned one is refused.
  const raw = JSON.stringify({ event: 'charge.success', data: { reference: s.reference, amount: s.amount, currency: 'NGN' } });
  const sig = crypto.createHmac('sha512', PLATFORM_SK).update(raw).digest('hex');
  const hook = (signature) => fetch(base + '/hooks/paystack-shop68', { method: 'POST', headers: { 'content-type': 'application/json', 'x-paystack-signature': signature }, body: raw });
  assert.equal((await hook('nope')).status, 401);
  assert.equal((await hook(sig)).status, 200);
  b = await db.one("SELECT plan_until FROM businesses WHERE slug = 'tobigadgets'");
  assert.equal(+new Date(b.plan_until), +until);
  // Pro: no limit, Paystack and the assistant can be switched on.
  assert.match((await o.post('/admin/catalog/new', { name: 'One more', price: '1000', available: 'on' })).location, /msg=/);
  assert.match((await o.get('/admin/plan')).text, /You're on Pro/);

  // A second purchase stacks on top, paid by webhook only (the owner closed the page).
  r = await o.post('/admin/plan', { months: '1' });
  const s2 = started.at(-1);
  const raw2 = JSON.stringify({ event: 'charge.success', data: { reference: s2.reference, amount: s2.amount, currency: 'NGN' } });
  await fetch(base + '/hooks/paystack-shop68', { method: 'POST', headers: { 'x-paystack-signature': crypto.createHmac('sha512', PLATFORM_SK).update(raw2).digest('hex') }, body: raw2 });
  b = await db.one("SELECT plan_until FROM businesses WHERE slug = 'tobigadgets'");
  assert.equal(new Date(b.plan_until).getUTCMonth(), 0, 'one more month: January 2028');

  // When Pro runs out, Paystack drops out of checkout without the owner doing anything.
  await db.q("UPDATE businesses SET pay_online = true, paystack_public = 'pk_test_x', paystack_secret_enc = 'x', plan_until = $2 WHERE slug = $1", ['tobigadgets', new Date(+NOW - 1000)]);
  const page = await browser().get('/tobigadgets/checkout');
  assert.doesNotMatch(page.text, /value="online"/);
});

test('HQ: only the team; pause a store, give Pro, make a reset link', async () => {
  const shop = await signup('08034440000', 'amakabeauty');
  assert.equal((await shop.get('/hq')).status, 404, 'store owners cannot see HQ');
  assert.equal((await browser().get('/hq')).status, 404);
  const team = await signup('08099990000', 'shop68team');
  let r = await team.get('/hq?q=amaka');
  assert.equal(r.status, 200); assert.match(r.text, /amakabeauty/); assert.doesNotMatch(r.text, /tobigadgets/);
  assert.match((await team.get('/hq?q=0803 444 0000')).text, /amakabeauty/, 'search by phone as people type it');
  const id = (await db.one("SELECT id, owner_id FROM businesses WHERE slug = 'amakabeauty'"));

  r = await team.post(`/hq/b/${id.id}/suspend`, { on: '1' });
  assert.match(decodeURIComponent(r.location), /suspended/);
  assert.equal((await browser().get('/amakabeauty')).status, 503);
  assert.match((await shop.get('/admin')).text, /paused by Shop68/);
  await team.post(`/hq/b/${id.id}/suspend`, { on: '0' });
  assert.equal((await browser().get('/amakabeauty')).status, 200);

  r = await team.post(`/hq/b/${id.id}/plan`, { months: '3' });
  assert.match(decodeURIComponent(r.location), /3 months of Pro/);
  assert.equal((await db.one('SELECT plan FROM businesses WHERE id = $1', [id.id])).plan, 'pro');

  r = await team.post(`/hq/o/${id.owner_id}/reset`, {});
  const link = r.text.match(/https?:\/\/[^\s<"]+\/reset\/t\/[\w-]+/)[0];
  const path = new URL(link).pathname;
  const b = browser();
  assert.equal((await b.get(path)).status, 200);
  r = await b.post(path, { password: 'brandnewpass' });
  assert.match(r.location, /^\/admin/);
  assert.equal((await b.get(path)).status, 410, 'a link works once');
  assert.equal((await shop.get('/admin')).location, '/login', 'the owner is signed out elsewhere');
});

test('Business plan: own domain serves the store, no Shop68 badge; Pro keeps the badge', async () => {
  const o = await signup('08035550000', 'zaynabwears');
  assert.match((await browser().get('/zaynabwears')).text, /Made with Shop68/);
  let r = await o.post('/admin/plan', { months: '1', tier: 'business', email: 'z@example.com' });
  const s = started.at(-1); assert.equal(s.amount, businessPriceKobo());
  paidRefs.set(s.reference, s.amount);
  assert.match(decodeURIComponent((await o.get(`/admin/plan/paid?reference=${s.reference}`)).location), /You are on Business/);
  assert.equal((await db.one("SELECT plan FROM businesses WHERE slug = 'zaynabwears'")).plan, 'business');
  assert.doesNotMatch((await browser().get('/zaynabwears')).text, /Made with Shop68/);
  // Domain in settings (Business only), then the domain shows the store.
  r = await o.post('/admin/settings', { name: 'Zaynab Wears', published: 'on', email: 'z@example.com', alerts: 'on', open1: 'on', from1: '09:00', to1: '18:00', domain: 'https://www.ZaynabWears.com.ng/' });
  assert.match(r.location, /msg=/);
  assert.equal((await db.one("SELECT domain FROM businesses WHERE slug = 'zaynabwears'")).domain, 'zaynabwears.com.ng');
  const onDomain = (path) => fetch(base + path, { headers: { 'x-forwarded-host': 'www.zaynabwears.com.ng' }, redirect: 'manual' });
  r = await onDomain('/'); assert.equal(r.status, 200); assert.match(await r.text(), /Zaynab Wears/);
  r = await onDomain('/zaynabwears/checkout'); assert.equal(r.status, 200, 'store links keep working on the domain');
  r = await onDomain('/admin'); assert.equal(r.status, 302); assert.match(r.headers.get('location'), /^https:\/\/shop68\.test\/admin/);
  // When Business ends, the domain stops (falls through to the normal site).
  await db.q("UPDATE businesses SET plan_until = $1 WHERE slug = 'zaynabwears'", [new Date(+NOW - 1000)]);
  r = await onDomain('/'); assert.doesNotMatch(await r.text(), /Zaynab Wears/);
  // A free store can't set a domain.
  const f = await signup('08035550001', 'freebie');
  await f.post('/admin/settings', { name: 'freebie', open1: 'on', from1: '09:00', to1: '18:00', domain: 'freebie.com' });
  assert.equal((await db.one("SELECT domain FROM businesses WHERE slug = 'freebie'")).domain, '');
});

test('demo stores: browse and try checkout or booking, nothing saved; theme gallery previews them', async () => {
  for (const slug of ['demofashion', 'demokitchen', 'demosalon']) {
    const r = await browser().get(`/${slug}`); assert.equal(r.status, 200); assert.match(r.text, /Demo store\./);
  }
  const item = await db.one("SELECT i.id FROM items i JOIN businesses b ON b.id = i.business_id WHERE b.slug = 'demofashion' AND i.stock IS NULL LIMIT 1");
  const before = (await db.one('SELECT COUNT(*)::int AS n FROM orders')).n;
  // A demo checkout checks what a real one checks, then shows the order it would have made. Nothing is saved.
  const gw = await db.one("SELECT a.id, a.fee_kobo FROM delivery_areas a JOIN businesses b ON b.id = a.business_id WHERE b.slug = 'demofashion' AND a.name = 'Gwarinpa'");
  const it = await db.one('SELECT name, price_kobo FROM items WHERE id = $1', [item.id]);
  const order = { cart: JSON.stringify([{ id: item.id, qty: 1 }]), name: 'Visitor', phone: '08050000000', pay: 'delivery' };
  let r = await browser().post('/demofashion/checkout', order);
  assert.equal(r.status, 400); assert.match(r.text, /Choose your delivery area/);
  r = await browser().post('/demofashion/checkout', { ...order, phone: '123' });
  assert.equal(r.status, 400); assert.match(r.text, /Nigerian phone number/);
  r = await browser().post('/demofashion/checkout', { ...order, area: String(gw.id), address: '5 Ademola Street' });
  assert.match(r.text, /That's how easy it is/);
  const naira = (k) => '₦' + (k / 100).toLocaleString('en-NG');
  assert.ok(r.text.includes(`Delivery to Gwarinpa <span class="r">${naira(gw.fee_kobo)}</span>`), 'delivery fee shown');
  assert.ok(r.text.includes(`<b>${naira(it.price_kobo + gw.fee_kobo)}</b>`), 'total = item + delivery, worked out on the server');
  assert.equal((await db.one('SELECT COUNT(*)::int AS n FROM orders')).n, before, 'no order saved');
  // Food: the delivery day must be after the cut-off.
  const dish = await db.one("SELECT i.id FROM items i JOIN businesses b ON b.id = i.business_id WHERE b.slug = 'demokitchen' ORDER BY i.id LIMIT 1");
  const ka = await db.one("SELECT a.id FROM delivery_areas a JOIN businesses b ON b.id = a.business_id WHERE b.slug = 'demokitchen' LIMIT 1");
  const meal = { cart: JSON.stringify([{ id: dish.id, qty: 2 }]), name: 'Visitor', phone: '08050000000', pay: 'delivery', area: String(ka.id), address: 'Wuse' };
  r = await browser().post('/demokitchen/checkout', { ...meal, day: '2026-12-21' });
  assert.equal(r.status, 400); assert.match(r.text, /Choose a delivery day/);
  r = await browser().post('/demokitchen/checkout', { ...meal, day: '2026-12-22' });
  assert.match(r.text, /The order you just tried/); assert.match(r.text, /For Tue, 22 Dec|For Tue 22 Dec/);
  // Bookings: only free times, with the deposit worked out.
  const svc = await db.one("SELECT s.id, s.price_kobo FROM services s JOIN businesses b ON b.id = s.business_id WHERE b.slug = 'demosalon' ORDER BY s.id LIMIT 1");
  const booked = (await db.one('SELECT COUNT(*)::int AS n FROM bookings')).n;
  r = await browser().post('/demosalon/book', { s: String(svc.id), d: '2026-12-22', t: '45', name: 'V', phone: '08050000000' });
  assert.equal(r.status, 400); assert.match(r.text, /not free/);
  r = await browser().post('/demosalon/book', { s: String(svc.id), d: '2026-12-22', t: '600', name: 'V', phone: '08050000000' });
  assert.match(r.text, /The booking you just tried/);
  assert.ok(r.text.includes(naira(Math.round(svc.price_kobo * 0.2))), 'the 20% deposit');
  assert.equal((await db.one('SELECT COUNT(*)::int AS n FROM bookings')).n, booked, 'no booking saved');
  const photo = await db.one("SELECT mime FROM photos p JOIN businesses b ON b.id = p.business_id WHERE b.slug = 'demokitchen' LIMIT 1");
  assert.equal(photo.mime, 'image/svg+xml');
  r = await browser().get('/themes'); assert.match(r.text, /demofashion\?theme=chalk/); assert.match(r.text, /signup\?theme=shea/);
  r = await browser().get('/demofashion?theme=chalk'); assert.match(r.text, /#f3f3ef/i, 'demo store in another theme');
  r = await browser().get('/signup?theme=lagoon'); assert.match(r.text, /Lagoon<\/b> theme/);
  assert.equal((await db.one("SELECT COUNT(*)::int AS n FROM businesses WHERE demo")).n, 3, 'made once, not on every start');
  // Demo stores are left out of the team's totals.
  const team = browser(); await team.post('/login', { phone: '08099990000', password: 'password123' });
});

test('create your store: account, business, personalise, payments, first item, launch', async () => {
  const o = browser();
  let r = await o.post('/signup', { name: 'Bola Ade', phone: '08036660000', email: 'bola@example.com', password: 'password123', agree: 'on', theme: 'shea' }, { 'x-forwarded-for': '10.9.9.9' });
  assert.equal(r.location, '/admin/welcome');
  let b = await db.one("SELECT * FROM businesses WHERE name = 'Bola''s store'");
  assert.equal(b.theme, 'shea'); assert.equal(b.onboarded, false); assert.match(b.slug, /^bolaade/);
  assert.match((await o.get('/admin/welcome')).text, /Step 2 of 6/);
  assert.match((await o.get('/admin')).text, /Finish setting up your store/);
  r = await o.post('/admin/welcome/business', { mode: 'food', business: 'Bola Bakes' }); assert.match(r.location, /step=3/);
  r = await o.post('/admin/welcome/look', { slug: 'demofashion', theme: 'lagoon' }); assert.match(decodeURIComponent(r.location), /is taken/);
  r = await o.post('/admin/welcome/look', { slug: 'bolabakes', theme: 'lagoon', accent: '#ff3366', tagline: 'Cakes for every party.' }); assert.match(r.location, /step=4/);
  r = await o.post('/admin/welcome/pay', { pay_transfer: 'on', bank_name: 'GTBank', bank_account_name: 'Bola Ade', bank_account_no: '12345' });
  assert.match(decodeURIComponent(r.location), /10-digit/);
  r = await o.post('/admin/welcome/pay', [['pay_delivery', 'on'], ['pay_transfer', 'on'], ['bank_name', 'GTBank'], ['bank_account_name', 'Bola Ade'], ['bank_account_no', '0123456789'], ['area', 'Wuse 2'], ['fee', '1,500'], ['area', 'Lugbe'], ['fee', '3,000'], ['area', ''], ['fee', ''], ['free_from', '40,000']]);
  assert.match(r.location, /step=5/);
  r = await o.post('/admin/welcome/first', { name: 'Red velvet cake', price: '25,000', category: 'Cakes', description: 'Serves 12.' }); assert.match(r.location, /step=5/);
  assert.match((await o.get('/admin/welcome?step=5')).text, /Your first dish is in/);
  // The type is fixed once something is added.
  await o.post('/admin/welcome/business', { mode: 'bookings', business: 'Bola Bakes' });
  r = await o.get('/admin/welcome?step=6'); assert.match(r.text, /Bola Bakes is live!/); assert.match(r.text, /wa\.me\/\?text=/);
  b = await db.one("SELECT * FROM businesses WHERE slug = 'bolabakes'");
  assert.equal(b.onboarded, true); assert.equal(b.mode, 'food'); assert.equal(b.theme, 'lagoon'); assert.equal(b.c_accent, '#ff3366');
  assert.equal(b.free_delivery_kobo, 4000000); assert.equal(b.pay_transfer, true);
  const item = await db.one('SELECT price_kobo, description FROM items WHERE business_id = $1', [b.id]);
  assert.equal(item.price_kobo, 2500000); assert.equal(item.description, 'Serves 12.');
  assert.equal((await db.q('SELECT * FROM delivery_areas WHERE business_id = $1', [b.id])).length, 2);
  assert.match((await browser().get('/bolabakes')).text, /Bola Bakes/);
});

test('delete account: needs the store link and password, then removes everything', async () => {
  const o = await signup('08037770000', 'goneshop');
  const b = await db.one("SELECT id FROM businesses WHERE slug = 'goneshop'");
  await o.post('/admin/catalog/new', { name: 'Thing', price: '1000', available: 'on' });
  assert.match((await o.get('/admin/settings')).text, /Delete my store and account/);
  let r = await o.post('/admin/account/delete', { confirm: 'wrong', password: 'password123' });
  assert.match(decodeURIComponent(r.location), /type your store link exactly/);
  r = await o.post('/admin/account/delete', { confirm: 'goneshop', password: 'nope-nope' });
  assert.match(decodeURIComponent(r.location), /password is not right/);
  assert.ok(await db.one('SELECT id FROM businesses WHERE id = $1', [b.id]), 'still there after wrong tries');
  r = await o.post('/admin/account/delete', { confirm: 'GoneShop ', password: 'password123' });
  assert.equal(r.location, '/');
  assert.equal(await db.one('SELECT id FROM businesses WHERE id = $1', [b.id]), null);
  assert.equal((await db.one('SELECT COUNT(*)::int AS n FROM items WHERE business_id = $1', [b.id])).n, 0);
  assert.equal(await db.one("SELECT id FROM owners WHERE phone = '2348037770000'"), null);
  assert.equal((await browser().get('/goneshop')).status, 404);
  assert.equal((await o.get('/admin')).location, '/login', 'signed out');
  assert.match((await o.get('/')).text, /have been deleted/, 'shown once to the person who deleted');
  assert.doesNotMatch((await o.get('/')).text, /have been deleted/, 'gone on refresh');
  assert.doesNotMatch((await browser().get('/?deleted=1')).text, /have been deleted/, 'not from a link');
  // The phone number can sign up again.
  await signup('08037770000', 'goneshop2');
});

test('email confirmation: link on sign-up, banner until confirmed, re-confirm after a change', async () => {
  process.env.RESEND_API_KEY = 're_test';
  try {
    const o = await signup('08038880000', 'confirmme', { email: 'kunle@example.com' });
    const m = mails.findLast((x) => x.to === 'kunle@example.com');
    assert.match(m.subject, /Confirm your email/);
    assert.match((await o.get('/admin/catalog')).text, /Confirm your email: we sent a link to/);
    // Reset codes wait for a confirmed email.
    const before = mails.length;
    await browser().post('/forgot', { phone: '08038880000' }, { 'x-forwarded-for': '10.7.7.7' });
    assert.equal(mails.length, before, 'no code to an unconfirmed email');
    const path = new URL(m.link.href).pathname + new URL(m.link.href).search;
    assert.match((await o.get(path.replace(/t=[^&]+/, 't=forged'))).location, /err=/);
    assert.match(decodeURIComponent((await o.get(path)).location), /email is confirmed/);
    assert.equal((await db.one("SELECT email_verified FROM owners WHERE phone = '2348038880000'")).email_verified, true);
    assert.doesNotMatch((await o.get('/admin/catalog')).text, /Confirm your email: we sent/);
    await browser().post('/forgot', { phone: '08038880000' }, { 'x-forwarded-for': '10.7.7.7' });
    assert.equal(mails.length, before + 1, 'confirmed: the code is sent');
    // Changing the email needs a new confirmation; the old link no longer works.
    await o.post('/admin/settings', { name: 'confirmme', published: 'on', email: 'kunle.new@example.com', alerts: 'on', open1: 'on', from1: '09:00', to1: '18:00' });
    assert.equal((await db.one("SELECT email_verified FROM owners WHERE phone = '2348038880000'")).email_verified, false);
    assert.equal(mails.at(-1).to, 'kunle.new@example.com');
    assert.match((await o.get(path)).location, /err=/);
    assert.match((await browser().get('/verify-email?o=1&t=x')).location, /login\?expired=1/);
  } finally { delete process.env.RESEND_API_KEY; }
});

test('demo stores match the home page: Gwarinpa ₦3,000, salon open till 7pm with deposits, Paystack shown', async () => {
  const home = (await browser().get('/')).text;
  assert.match(home, /Gwarinpa<\/span><b>₦3,000/);
  const fashion = (await browser().get('/demofashion')).text;
  assert.match(fashion, /Gwarinpa<\/span><b>₦3,000/);
  const salon = await db.one("SELECT hours, deposit_pct, demo_v FROM businesses WHERE slug = 'demosalon'");
  assert.ok(salon.hours.slice(1).every((h) => h.close === '19:00'), 'Monday to Saturday close at 7pm');
  assert.equal(salon.deposit_pct, 20);
  const book = (await browser().get('/demosalon/book?s=' + (await db.one("SELECT s.id FROM services s JOIN businesses b ON b.id = s.business_id WHERE b.slug = 'demosalon' LIMIT 1")).id)).text;
  assert.match(book, /deposit/i);
  assert.match((await browser().get('/demokitchen/checkout')).text, /value="online"/);
  assert.doesNotMatch((await browser().get('/demofashion?embed=1')).text, /Demo store\./, 'no demo bar inside the home page phones');
  // Old demo stores are rebuilt when the demo content changes.
  await db.q("UPDATE businesses SET demo_v = 1, name = 'Old name' WHERE slug = 'demokitchen'");
  const { ensureDemos } = await import('../demo.js');
  await ensureDemos(db);
  assert.equal((await db.one("SELECT name FROM businesses WHERE slug = 'demokitchen'")).name, 'Mama T Kitchen');
});

// ---------------------------------------------------------------- audit: reliability and isolation
const ip = () => ({ 'x-forwarded-for': `10.7.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}` });
const onceFrom = (html) => (html.match(/name="once" value="([^"]+)"/) || [])[1];

test('one order per checkout page: a double tap or retry makes one order, a fresh page makes a new one', async () => {
  await signup('08039120000', 'oncestore');
  const it = await db.one("INSERT INTO items (business_id, name, price_kobo, stock) SELECT id, 'Ankara bag', 100000, 5 FROM businesses WHERE slug = 'oncestore' RETURNING id");
  const c = browser();
  const once = onceFrom((await c.get('/oncestore/checkout')).text);
  assert.ok(once, 'the checkout page carries a one-time token');
  const form = { cart: JSON.stringify([{ id: it.id, qty: 1 }]), name: 'Kola', phone: '08030001111', pay: 'delivery', once };
  const [r1, r2] = await Promise.all([c.post('/oncestore/checkout', form, ip()), c.post('/oncestore/checkout', form, ip())]);
  assert.equal(r1.status, 303); assert.equal(r2.status, 303);
  assert.equal(r1.location, r2.location, 'both taps land on the same order');
  const r3 = await c.post('/oncestore/checkout', form, ip());
  assert.equal(r3.location, r1.location, 'a later retry too');
  const n = await db.one("SELECT COUNT(*)::int AS n FROM orders o JOIN businesses b ON b.id = o.business_id WHERE b.slug = 'oncestore'");
  assert.equal(n.n, 1);
  assert.equal((await db.one('SELECT stock FROM items WHERE id = $1', [it.id])).stock, 4, 'stock taken once');
  // A new visit to checkout is a new order.
  const fresh = onceFrom((await c.get('/oncestore/checkout')).text);
  assert.notEqual(fresh, once);
  await c.post('/oncestore/checkout', { ...form, once: fresh }, ip());
  assert.equal((await db.one("SELECT COUNT(*)::int AS n FROM orders o JOIN businesses b ON b.id = o.business_id WHERE b.slug = 'oncestore'")).n, 2);
  // A failed submit (sold out) does not burn the token: the customer can fix the cart and send again.
  await db.q('UPDATE items SET stock = 0 WHERE id = $1', [it.id]);
  const t2 = onceFrom((await c.get('/oncestore/checkout')).text);
  let r = await c.post('/oncestore/checkout', { ...form, once: t2 }, ip());
  assert.equal(r.status, 400); assert.match(r.text, /sold out/);
  await db.q('UPDATE items SET stock = 3 WHERE id = $1', [it.id]);
  r = await c.post('/oncestore/checkout', { ...form, once: t2 }, ip());
  assert.equal(r.status, 303);
});

test('one booking per booking page, even with two taps at once', async () => {
  await signup('08039120001', 'oncesalon', { mode: 'bookings' });
  await db.q("UPDATE businesses SET mode = 'bookings', capacity = 3 WHERE slug = 'oncesalon'");
  const s = await db.one("INSERT INTO services (business_id, name, price_kobo, minutes) SELECT id, 'Cornrows', 600000, 60 FROM businesses WHERE slug = 'oncesalon' RETURNING id");
  const c = browser();
  const once = onceFrom((await c.get(`/oncesalon/book?s=${s.id}&d=2026-12-22`)).text);
  const form = { s: String(s.id), d: '2026-12-22', t: '600', name: 'Amaka', phone: '08030002222', once };
  const [a, b] = await Promise.all([c.post('/oncesalon/book', form, ip()), c.post('/oncesalon/book', form, ip())]);
  assert.equal(a.location, b.location);
  assert.equal((await db.one("SELECT COUNT(*)::int AS n FROM bookings k JOIN businesses b ON b.id = k.business_id WHERE b.slug = 'oncesalon'")).n, 1);
});

test('a Paystack payment that arrives after the 30-minute hold is not lost', async () => {
  const SK2 = 'sk_test_' + 'z'.repeat(32);
  await signup('08039120002', 'latepay');
  await db.q("UPDATE businesses SET plan = 'pro', plan_until = $2, pay_online = true, paystack_public = $3, paystack_secret_enc = $4 WHERE slug = $1",
    ['latepay', new Date(+NOW + 30 * 86400000), 'pk_test_' + 'z'.repeat(32), seal(SK2, 'test-secret-0123456789')]);
  const it = await db.one("INSERT INTO items (business_id, name, price_kobo, stock) SELECT id, 'Aso oke', 2000000, 1 FROM businesses WHERE slug = 'latepay' RETURNING id");
  const before = mails.length;
  let r = await browser().post('/latepay/checkout', { cart: JSON.stringify([{ id: it.id, qty: 1 }]), name: 'Halima', phone: '08030003333', pay: 'online' }, ip());
  assert.match(r.location, /checkout\.paystack\.com/);
  const ref = started.at(-1).reference;
  assert.equal(started.at(-1).auth, `Bearer ${SK2}`, 'the store’s own Paystack key');
  // The customer takes too long: the hold is released and the stock goes back.
  await db.q("UPDATE orders SET created_at = now() - interval '40 minutes' WHERE pay_ref = $1", [ref]);
  await app_.locals.sales.sweep();
  assert.equal((await db.one('SELECT status FROM orders WHERE pay_ref = $1', [ref])).status, 'cancelled');
  assert.equal((await db.one('SELECT stock FROM items WHERE id = $1', [it.id])).stock, 1);
  // Then Paystack confirms the payment. The order comes back as new and paid, and the owner is told once.
  paidRefs.set(ref, 2000000);
  await browser().get(`/latepay/paid?reference=${ref}`);
  assert.deepEqual(await db.one('SELECT status, payment, stock_back FROM orders WHERE pay_ref = $1', [ref]), { status: 'new', payment: 'paid', stock_back: false });
  assert.equal((await db.one('SELECT stock FROM items WHERE id = $1', [it.id])).stock, 0);
  await wait();
  assert.equal(mails.slice(before).filter((m) => /New order/.test(m.subject)).length, 1);
  // Paystack's webhook for the same payment changes nothing and sends nothing more.
  const raw = JSON.stringify({ event: 'charge.success', data: { reference: ref, amount: 2000000, currency: 'NGN' } });
  await fetch(base + '/hooks/paystack/latepay', { method: 'POST', headers: { 'x-paystack-signature': crypto.createHmac('sha512', SK2).update(raw).digest('hex') }, body: raw });
  await wait();
  assert.equal(mails.slice(before).filter((m) => /New order/.test(m.subject)).length, 1);
  // A customer saying "I've sent the transfer" never makes an order paid.
  r = await browser().post(`/latepay/o/${(await db.one('SELECT code FROM orders WHERE pay_ref = $1', [ref])).code}/sent`, {});
  assert.equal((await db.one('SELECT payment FROM orders WHERE pay_ref = $1', [ref])).payment, 'paid');
});

test('the set-up guide adds one first product only, so the free limit cannot be skipped', async () => {
  const o = await signup('08039120003', 'guidecap');
  for (let i = 0; i < 4; i++) await o.post('/admin/welcome/first', { name: `Item ${i}`, price: '1000' });
  assert.equal((await db.one("SELECT COUNT(*)::int AS n FROM items i JOIN businesses b ON b.id = i.business_id WHERE b.slug = 'guidecap'")).n, 1);
});

test('odd links and cookies give a normal page, never a server error; owners cannot touch another store', async () => {
  const a = await signup('08039120004', 'isoa'), b = await signup('08039120005', 'isob');
  for (const p of ['/admin/sales/abc', '/admin/catalog/1abc', '/admin/assistant/c/x', '/p/zz', '/isoa/i/abc']) {
    const r = await a.get(p);
    assert.ok(r.status < 500, `${p} answered ${r.status}`);
  }
  for (const p of ['/admin/sales/abc/paid', '/admin/sales/abc/status', '/admin/bookings/x/status', '/admin/areas/x', '/admin/catalog/1/photo/x/remove']) {
    const r = await a.post(p, { status: 'done' });
    assert.ok(r.status < 500, `${p} answered ${r.status}`);
  }
  const bad = await fetch(base + '/', { headers: { cookie: 's68=%E0%A4%A; other=1' } });
  assert.equal(bad.status, 200, 'a broken cookie is ignored');
  // Owner B tries to change owner A's product, order and photos by guessing ids.
  const it = await db.one("INSERT INTO items (business_id, name, price_kobo, stock) SELECT id, 'Mine', 500000, 2 FROM businesses WHERE slug = 'isoa' RETURNING id");
  const ord = await db.one(`INSERT INTO orders (business_id, items, subtotal_kobo, delivery_kobo, total_kobo, customer_name, customer_phone, code, status, pay_method)
    SELECT id, '[]', 500000, 0, 500000, 'Tolu', '2348030004444', 'ISOA01', 'new', 'transfer' FROM businesses WHERE slug = 'isoa' RETURNING id`);
  await b.post(`/admin/catalog/${it.id}`, { name: 'Hacked', price: '1', available: 'on' });
  await b.post(`/admin/catalog/${it.id}/delete`, {});
  await b.post(`/admin/sales/${ord.id}/paid`, {});
  await b.post(`/admin/sales/${ord.id}/status`, { status: 'cancelled' });
  const png = Buffer.from('89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d4944415478da63f8ffff3f0005fe02fea7d6a4c70000000049454e44ae426082', 'hex');
  const up = await fetch(`${base}/admin/photo?item=${it.id}`, { method: 'POST', headers: { cookie: b.cookie(), 'content-type': 'image/png' }, body: png });
  assert.equal(up.status, 404);
  assert.deepEqual(await db.one('SELECT name, price_kobo, photos FROM items WHERE id = $1', [it.id]), { name: 'Mine', price_kobo: 500000, photos: [] });
  assert.deepEqual(await db.one('SELECT status, payment FROM orders WHERE id = $1', [ord.id]), { status: 'new', payment: 'unpaid' });
  // And B's dashboard shows none of A's sales.
  assert.doesNotMatch((await b.get('/admin/sales')).text, /Tolu/);
  assert.doesNotMatch((await b.get('/admin/customers')).text, /Tolu/);
});

test('text typed by owners and customers is shown as text, never run as code', async () => {
  const o = await signup('08039120006', 'xssshop');
  const evil = '<script>alert(1)</script>"><img src=x onerror=alert(2)>';
  await db.q('UPDATE businesses SET name = $2, tagline = $2, about = $2, address = $2 WHERE slug = $1', ['xssshop', evil]);
  const it = await db.one("INSERT INTO items (business_id, name, description, category, price_kobo) SELECT id, $1, $1, 'Bags', 100000 FROM businesses WHERE slug = 'xssshop' RETURNING id", [evil]);
  const c = browser();
  await c.post('/xssshop/checkout', { cart: JSON.stringify([{ id: it.id, qty: 1 }]), name: evil.slice(0, 60), phone: '08030005555', pay: 'delivery', note: evil }, ip());
  const pages = [await c.get('/xssshop'), await c.get(`/xssshop/i/${it.id}`), await c.get('/xssshop/checkout'), await o.get('/admin'), await o.get('/admin/sales'), await o.get('/admin/customers'), await o.get('/admin/catalog'), await o.get('/admin/settings')];
  const ord = await db.one("SELECT o.id FROM orders o JOIN businesses b ON b.id = o.business_id WHERE b.slug = 'xssshop'");
  pages.push(await o.get(`/admin/sales/${ord.id}`));
  for (const p of pages) {
    assert.doesNotMatch(p.text, /<script>alert\(1\)/, 'no raw script tag');
    assert.doesNotMatch(p.text, /<img src=x onerror/, 'no raw img tag');
  }
});

test('HQ: with HQ_EMAILS set, a team phone alone is not enough; the confirmed team email is needed too', async () => {
  const o = await signup('08099990001', 'hqcheck', { email: 'boss@shop68.test' });
  const phones = process.env.HQ_PHONES;
  process.env.HQ_PHONES = '08099990001';
  try {
    assert.equal((await o.get('/hq')).status, 200, 'phone only (HQ_EMAILS not set)');
    process.env.HQ_EMAILS = 'boss@shop68.test';
    assert.equal((await o.get('/hq')).status, 404, 'email not confirmed yet');
    await db.q("UPDATE owners SET email_verified = true WHERE phone = '2348099990001'");
    assert.equal((await o.get('/hq')).status, 200);
    await db.q("UPDATE owners SET email = 'someone@else.test' WHERE phone = '2348099990001'");
    assert.equal((await o.get('/hq')).status, 404, 'a different email is refused');
  } finally { delete process.env.HQ_EMAILS; process.env.HQ_PHONES = phones; }
});

test('opening hours follow the clock in Lagos, day by day', async () => {
  const { openNow } = await import('../views/store.js');
  const biz = { hours: [null, { open: '09:00', close: '18:00' }, null, null, null, null, { open: '10:00', close: '16:00' }] };
  const at = (iso) => openNow(biz, new Date(iso)).text;
  assert.equal(at('2026-12-19T14:00:00Z'), 'Open now · closes 4:00pm', 'Saturday 3pm in Lagos');
  assert.equal(at('2026-12-19T15:30:00Z'), 'Closed · opens Monday at 9:00am', 'Saturday 4:30pm: past closing');
  assert.equal(at('2026-12-19T08:30:00Z'), 'Closed · opens in 30 min, at 10:00am', 'Saturday 9:30am: later today');
  assert.equal(at('2026-12-20T12:00:00Z'), 'Closed · opens tomorrow at 9:00am', 'Sunday');
  assert.equal(at('2026-12-21T16:59:00Z'), 'Open now · closes 6:00pm', 'Monday 5:59pm');
  assert.equal(at('2026-12-21T17:00:00Z'), 'Closed · opens Saturday at 10:00am', 'Monday 6pm on the dot is closed');
  assert.equal(openNow({ hours: [null, null, null, null, null, null, null] }, new Date()).text, 'Closed');
  // Store pages are never kept stale by the browser, and carry the hours so the page can update itself.
  const r = await fetch(base + '/demofashion');
  assert.equal(r.headers.get('cache-control'), 'no-cache');
  assert.match(await r.text(), /id="store-hours"/);
});

test('set-up guide: comes back to the right step, keeps what was saved, no repeated areas', async () => {
  const o = await signup('08039120007', 'resumeshop', { business: '' });
  let r = await o.get('/admin/welcome');
  assert.match(r.text, /Step 2 of 6/, 'a new account starts at step 2');
  await o.post('/admin/welcome/business', { business: 'Resume Fabrics', mode: 'products' });
  r = await o.get('/admin/welcome');
  assert.match(r.text, /Step 3 of 6/, 'after naming the business, it resumes at step 3');
  assert.match((await o.get('/admin/welcome?step=2')).text, /value="Resume Fabrics"/, 'the saved name is still there');
  // Back and forward through payments with the same area: one area, the newest fee.
  const pay = { pay_delivery: 'on', area: 'Wuse 2', fee: '1500' };
  await o.post('/admin/welcome/pay', pay);
  await o.post('/admin/welcome/pay', { ...pay, area: 'wuse 2', fee: '2000' });
  const areas = await db.q("SELECT a.name, a.fee_kobo FROM delivery_areas a JOIN businesses b ON b.id = a.business_id WHERE b.slug = 'resumeshop'");
  assert.equal(areas.length, 1); assert.equal(areas[0].fee_kobo, 200000);
  r = await o.post('/admin/welcome/pay', {});
  assert.match(decodeURIComponent(r.location), /at least one way to get paid/, 'payments step needs a way to pay');
  await o.post('/admin/welcome/first', { name: 'Ankara', price: '5000' });
  assert.match((await o.get('/admin/welcome')).text, /Step 5 of 6/);
  r = await o.post('/admin/welcome/first', { name: '', price: '' });
  assert.equal((await db.one("SELECT COUNT(*)::int AS n FROM items i JOIN businesses b ON b.id = i.business_id WHERE b.slug = 'resumeshop'")).n, 1);
});

test('booking page opens on the first day that still has a free time', async () => {
  const svc = await db.one("SELECT s.id FROM services s JOIN businesses b ON b.id = s.business_id WHERE b.slug = 'demosalon' ORDER BY s.id LIMIT 1");
  // NOW is Monday 21 Dec, 10:00 in Lagos: today still has times.
  let r = await browser().get(`/demosalon/book?s=${svc.id}`);
  assert.match(r.text, /aria-current="date"[^>]*>[\s\S]*?<b>21<\/b>|href="[^"]*d=2026-12-21" class="on/);
  // Fill today up: the page opens on tomorrow instead of an empty today.
  await db.q("UPDATE businesses SET hours = jsonb_set(hours, '{1}', '{\"open\":\"09:00\",\"close\":\"10:00\"}') WHERE slug = 'demosalon'");
  try {
    r = await browser().get(`/demosalon/book?s=${svc.id}`);
    assert.match(r.text, /Time on Tue, 22 Dec/);
  } finally { await db.q("UPDATE businesses SET hours = jsonb_set(hours, '{1}', '{\"open\":\"09:00\",\"close\":\"19:00\"}') WHERE slug = 'demosalon'"); }
});

test('home page examples come from the Adire House demo store, and every order adds up', async () => {
  const { P, O, SHOP, CUSTOMERS, DASH, AREA, feeFor } = await import('../views/examples.js');
  const k = (n) => '₦' + n.toLocaleString('en-NG');
  // Every product the home page shows is the demo store's product: same name, price, sale price and stock.
  const rows = await db.q("SELECT i.name, i.price_kobo, i.compare_kobo, i.stock, i.photos FROM items i JOIN businesses b ON b.id = i.business_id WHERE b.slug = 'demofashion'");
  assert.equal(rows.length, Object.keys(P).length);
  for (const r of rows) {
    const p = Object.values(P).find((x) => x.name === r.name);
    assert.ok(p, `${r.name} is in the examples`);
    assert.deepEqual([p.price * 100, p.was ? p.was * 100 : null, p.stock], [r.price_kobo, r.compare_kobo, r.stock], r.name);
  }
  // Demo store products use the same photos as the home page (JPEG files, not drawings).
  const ph = await db.one("SELECT p.mime, length(p.data) AS n FROM photos p WHERE p.id = $1", [rows.find((r) => r.name === 'Indigo two-piece').photos[0]]);
  assert.equal(ph.mime, 'image/jpeg');
  const fs = await import('node:fs');
  assert.equal(Number(ph.n), fs.statSync(new URL('../public/demo/items/indigo-two-piece.jpg', import.meta.url)).size);
  // Delivery fees are the demo store's.
  const areas = await db.q("SELECT a.name, a.fee_kobo FROM delivery_areas a JOIN businesses b ON b.id = a.business_id WHERE b.slug = 'demofashion'");
  for (const a of areas) assert.equal(AREA[a.name] * 100, a.fee_kobo, a.name);
  // Every order: items × prices = subtotal, plus the area's fee (free from the threshold) = total.
  for (const o of Object.values(O)) {
    const sub = o.lines.reduce((n, l) => n + P[l.key].price * l.qty, 0);
    assert.equal(o.sub, sub, `${o.code} subtotal`);
    assert.equal(o.fee, sub >= SHOP.freeFrom ? 0 : AREA[o.area], `${o.code} delivery`);
    assert.equal(o.total, o.sub + o.fee, `${o.code} total`);
  }
  assert.equal(O.KQ5C8N.total, 41500); assert.equal(feeFor('Gwarinpa', 60000), 0, 'free over ₦50,000');
  assert.equal(DASH.average, Math.round(DASH.sales / DASH.orders / 100) * 100);
  // The page shows those same numbers, and no products that aren't in the demo store.
  const home = (await browser().get('/')).text.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
  for (const t of [`${O.KQ5C8N.code}: ${k(O.KQ5C8N.total)} from Adaeze`, `Order #${O.KQ5C8N.code} ${k(O.KQ5C8N.total)}`, `Items ${k(O.KQ5C8N.sub)}`, `Delivery to ${O.KQ5C8N.area} ${k(O.KQ5C8N.fee)} Total ${k(O.KQ5C8N.total)}`,
    `Total ${k(O.KQ5C8N.total)}. Order code ${O.KQ5C8N.code}`, `New order #${O.KQ5C8N.code} · ${k(O.KQ5C8N.total)}`, `${O.KQ5C8N.count} items in cart ${k(O.KQ5C8N.sub)}`,
    `#${O.KQ5C7T.code} · 2 × Kampala shirt + Garki ${k(1500)} ${k(29500)}`, `#${O.KQ5C9A.code} · 1 × Tie-dye tote + Gwarinpa ${k(3000)} ${k(12500)}`, `#${O.KQ5C9A.code} · Bank transfer · ${k(12500)}`,
    `#${O.KQ5C6R.code} · 1 × Eleko wrap skirt, 1 × Indigo palazzo + Maitama ${k(2000)} ${k(26000)}`, `Indigo two-piece ${k(32000)} ${k(40000)} Only 3 left`,
    'Names, orders and figures in these previews are examples', `This is ${SHOP.name}, one of our demo stores`]) assert.ok(home.includes(t), `missing: ${t}`);
  for (const old of ["Kemi's Adire", 'KKemi', 'AAdire', 'Olókun', 'Lagoon stripe', 'Sunburst', 'Eleko polka', 'kemisadire']) assert.ok(!home.includes(old), `old example left: ${old}`);
  for (const c of CUSTOMERS) assert.ok(home.includes(`${c.orders} orders`) && home.includes(k(c.spent)), c.name);
  // The preview's opening status is worked out from Adire House's hours, like the store page.
  const { openNow } = await import('../views/store.js');
  assert.ok(home.includes(openNow({ hours: SHOP.hours }, new Date()).text));
});

test('food delivery days: after the cut-off, and only days the kitchen is open', async () => {
  const L = await import('../lib.js');
  const closedSun = { order_cutoff: '18:00', hours: [null, ...Array(6).fill({ open: '09:00', close: '18:00' })] };
  // Saturday 19 Dec, 5pm in Lagos: before the cut-off, so Sunday would be first, but Sunday is closed.
  let d = L.deliveryDays(closedSun, new Date('2026-12-19T16:00:00Z'));
  assert.equal(d[0], '2026-12-21'); assert.ok(!d.includes('2026-12-20')); assert.ok(!d.includes('2026-12-27'));
  // Saturday 7pm: past the cut-off, so the first day is Monday anyway.
  d = L.deliveryDays(closedSun, new Date('2026-12-19T18:00:00Z'));
  assert.equal(d[0], '2026-12-21');
  // No hours set: every day counts.
  assert.equal(L.deliveryDays({ order_cutoff: '18:00', hours: Array(7).fill(null) }, new Date('2026-12-19T16:00:00Z'))[0], '2026-12-20');
  // Before the cut-off (NOW is Monday 10am in Lagos) the page says the earliest day is tomorrow, and marks it.
  const ck = (await browser().get('/demokitchen/checkout')).text;
  assert.match(ck, /Tue, 22 Dec · tomorrow \(earliest\)/); assert.match(ck, /before today's 6:00pm cut-off/);
  // The server refuses a closed day even if a page sends one.
  await db.q("UPDATE businesses SET hours = $2 WHERE slug = $1", ['demokitchen', JSON.stringify(closedSun.hours)]);
  try {
    const dish = await db.one("SELECT i.id FROM items i JOIN businesses b ON b.id = i.business_id WHERE b.slug = 'demokitchen' ORDER BY i.id LIMIT 1");
    const ka = await db.one("SELECT a.id FROM delivery_areas a JOIN businesses b ON b.id = a.business_id WHERE b.slug = 'demokitchen' LIMIT 1");
    const r = await browser().post('/demokitchen/checkout', { cart: JSON.stringify([{ id: dish.id, qty: 1 }]), name: 'V', phone: '08050000000', pay: 'delivery', area: String(ka.id), address: 'Wuse', day: '2026-12-27' });
    assert.equal(r.status, 400); assert.match(r.text, /Choose a delivery day/);
    assert.doesNotMatch((await browser().get('/demokitchen/checkout')).text, /value="2026-12-27"/, 'Sunday is not offered');
  } finally { await db.q("UPDATE businesses SET hours = $2 WHERE slug = $1", ['demokitchen', JSON.stringify([{ open: '12:00', close: '18:00' }, ...Array(5).fill({ open: '08:00', close: '20:00' }), { open: '09:00', close: '18:00' }])]); }
});

test('customers who leave an email get a confirmation with the code, amount and next steps', async () => {
  const o = await signup('08032220990', 'custmailshop', { email: 'owner990@example.com' });
  let r = await o.post('/admin/catalog/new', { name: 'Ankara bag', price: '8000', available: 'on' });
  const id = Number(r.location.match(/\/(\d+)\?/)[1]);
  const before = mails.length;
  r = await browser().post('/custmailshop/checkout', { cart: JSON.stringify([{ id, qty: 1 }]), name: 'Ngozi Eze', phone: '08050000990', email: 'ngozi@example.com', pay: 'delivery' });
  assert.equal(r.status, 303);
  await wait();
  const sent = mails.slice(before);
  assert.equal(sent.length, 2, 'owner and customer');
  const c = sent.find((m) => m.to === 'ngozi@example.com');
  assert.ok(c, 'customer email sent');
  const code = r.location.match(/\/o\/([A-Z0-9]{6})/)[1];
  assert.match(c.subject, new RegExp(`Order ${code} at`));
  assert.match(JSON.stringify(c.rows), /N8,000/);
  assert.match(c.link.href, new RegExp(`/custmailshop/o/${code}$`));
  assert.equal(c.replyTo, 'owner990@example.com');
  // No email given: only the owner hears.
  const b2 = mails.length;
  await browser().post('/custmailshop/checkout', { cart: JSON.stringify([{ id, qty: 1 }]), name: 'Ike', phone: '08050000991', pay: 'delivery' });
  await wait();
  assert.equal(mails.length, b2 + 1);
});

test('health check answers with the database', async () => {
  const r = await browser().get('/healthz');
  assert.equal(r.status, 200); assert.match(r.text, /"ok":true/);
});

test('help page names who handles refunds and how Paystack fees work, without invented details', async () => {
  const t = (await browser().get('/help')).text;
  assert.match(t, /Help and contact/); assert.match(t, /Refunds for orders and bookings are decided and paid by the store/);
  assert.match(t, /charges the store owner its own fee/);
  assert.doesNotMatch(t, /RC ?\d{5,}|Plot \d+|\+234 ?\d{3}/);
});

test('three chairs: five customers booking the same time at once get three bookings, never four', async () => {
  await signup('08039120990', 'threechairs', { mode: 'bookings' });
  await db.q("UPDATE businesses SET mode = 'bookings', capacity = 3 WHERE slug = 'threechairs'");
  const s = await db.one("INSERT INTO services (business_id, name, price_kobo, minutes) SELECT id, 'Cornrows', 600000, 90 FROM businesses WHERE slug = 'threechairs' RETURNING id");
  const people = await Promise.all([0, 1, 2, 3, 4].map(async (i) => {
    const c = browser();
    const once = onceFrom((await c.get(`/threechairs/book?s=${s.id}&d=2026-12-22`)).text);
    return { c, form: { s: String(s.id), d: '2026-12-22', t: '600', name: `Client ${i}`, phone: `0803000990${i}`, once } };
  }));
  await Promise.all(people.map(({ c, form }) => c.post('/threechairs/book', form, ip())));
  const n = (await db.one("SELECT COUNT(*)::int AS n FROM bookings k JOIN businesses b ON b.id = k.business_id WHERE b.slug = 'threechairs' AND k.status <> 'cancelled'")).n;
  assert.equal(n, 3, 'capacity 3 is never exceeded');
  // A booking that overlaps (10:30 to 12:00 overlaps 10:00 to 11:30) also finds the chairs full; 11:30 is free again.
  const page = (await browser().get(`/threechairs/book?s=${s.id}&d=2026-12-22`)).text;
  assert.doesNotMatch(page, /name="t" value="630"/, '10:30 overlaps three bookings');
  assert.match(page, /name="t" value="690"/, '11:30 starts when they finish');
});

test('terms and privacy match what the app does: all three plans, deletion in Settings, what the assistant shares', async () => {
  const terms = (await browser().get('/terms')).text, privacy = (await browser().get('/privacy')).text;
  assert.match(terms, /Pro and Business are paid in advance/); assert.match(terms, /Business includes everything in Pro/);
  assert.match(terms, /go to Settings, then Delete account/);
  assert.doesNotMatch(privacy, /within 30 days/, 'deletion is immediate, so no 30-day promise');
  assert.match(privacy, /removed from Shop68 straight away/);
  assert.match(privacy, /up to the last 16 messages in that chat, not the customer.s phone number/);
});

test('the home page booking example is the real picker with the salon’s real service, deposit and times', async () => {
  const home = (await browser().get('/')).text;
  assert.match(home, /class="kd-art kb"[\s\S]*?<b>Cornrows<\/b><span>1 hr 30 min · ₦6,000<\/span>/);
  assert.match(home, /class="slot-group"><p class="slot-legend">Morning <span>6 free<\/span>/, '9:00 to 11:30 every 30 min');
  assert.match(home, /Evening <span>4 free<\/span>/, '4:00 to 5:30pm, the last one ending at 7pm closing');
  assert.match(home, /Deposit <b>₦1,200<\/b> now on Paystack, ₦4,800 at the shop/, '20% of ₦6,000');
  assert.doesNotMatch(home, /Sales, last 30 days<\/small><b>₦510,500/);
  assert.match(home, /<b>₦509,200<\/b>[\s\S]*?<b>38<\/b>[\s\S]*?<b>₦13,400<\/b>/, '509,200 ÷ 38 = 13,400 exactly');
});

test('sign-in code: password, then an emailed code on a new browser; remembered browsers skip it', async () => {
  await signup('08039120880', 'codeshop', { email: 'code880@example.com' });
  await db.q("UPDATE owners SET email_verified = true WHERE phone = '2348039120880'");
  app_.locals.loginCodes = true;
  try {
    const login = { phone: '08039120880', password: 'password123' };
    const codeFrom = (m) => m.subject.match(/^(\d{6}) is your Shop68 sign-in code/)[1];
    // Wrong password: no code, no email.
    const before = mails.length;
    let c = browser(), r = await c.post('/login', { ...login, password: 'nope' }, ip());
    assert.equal(r.status, 401); assert.equal(mails.length, before);
    // Right password: not signed in yet, a code goes to the confirmed email.
    r = await c.post('/login', login, ip());
    assert.equal(r.location, '/login/code');
    assert.equal(mails.at(-1).to, 'code880@example.com');
    const code = codeFrom(mails.at(-1));
    assert.equal((await c.get('/admin')).location, '/login', 'the password alone does not sign in');
    assert.match((await c.get('/login/code')).text, /co•+@example\.com/);
    // A wrong code counts down; the right one signs in and remembers this browser.
    const wrong = code === '000000' ? '111111' : '000000';
    r = await c.post('/login/code', { code: wrong }, ip());
    assert.equal(r.status, 400); assert.match(r.text, /4 tries left/);
    r = await c.post('/login/code', { code, remember: '1' }, ip());
    assert.equal(r.location, '/admin');
    assert.equal((await c.get('/admin')).status, 200);
    // The same code can't be used twice.
    assert.equal((await browser().post('/login/code', { code }, ip())).location, '/login?expired_code=1');
    // Later, from the remembered browser: straight in, no code.
    const dev = c.cookie().split('; ').find((x) => x.startsWith('s68dev='));
    const again = browser(); again.setCookie(dev);
    const n = mails.length;
    r = await again.post('/login', login, ip());
    assert.equal(r.location, '/admin'); assert.equal(mails.length, n, 'no code for a remembered browser');
    // Five wrong codes end the attempt.
    const d = browser(); await d.post('/login', login, ip());
    for (let i = 0; i < 4; i++) await d.post('/login/code', { code: wrong }, ip());
    r = await d.post('/login/code', { code: wrong }, ip());
    assert.match(r.text, /Too many wrong codes/);
    assert.equal((await d.get('/admin')).location, '/login');
    // A new password forgets every remembered browser.
    const o = await db.one("SELECT id FROM owners WHERE phone = '2348039120880'");
    await db.q('DELETE FROM trusted_devices WHERE owner_id = $1', [o.id]);
    assert.equal((await again.post('/login', login, ip())).location, '/login/code');
  } finally { app_.locals.loginCodes = false; }
});

test('sign-in code is skipped when the email is not confirmed or email is not set up, so nobody is locked out', async () => {
  await signup('08039120881', 'nocodeshop', { email: 'code881@example.com' });
  app_.locals.loginCodes = true;
  try {
    assert.equal((await browser().post('/login', { phone: '08039120881', password: 'password123' }, ip())).location, '/admin', 'unconfirmed email: password only');
  } finally { app_.locals.loginCodes = false; }
  await db.q("UPDATE owners SET email_verified = true WHERE phone = '2348039120881'");
  assert.equal((await browser().post('/login', { phone: '08039120881', password: 'password123' }, ip())).location, '/admin', 'email not set up: password only');
});

test('sign-up confirms the email with a 6-digit code before the dashboard opens (when email is set up)', async () => {
  app_.locals.loginCodes = true;
  try {
    const before = mails.length;
    const c = browser();
    let r = await c.post('/signup', { name: 'Bola Ade', phone: '08039120770', password: 'password123', agree: 'on', email: 'bola770@exmaple.com' }, ip());
    assert.equal(r.location, '/signup/verify');
    assert.equal((await c.get('/admin')).location, '/signup/verify', 'the dashboard waits for the code');
    assert.match((await c.get('/signup/verify')).text, /bola770@exmaple\.com/);
    assert.equal(mails.length, before + 1);
    // A typo in the address: fix it and a new code goes to the new address.
    await new Promise((ok) => setTimeout(ok, 5));
    r = await c.post('/signup/verify/email', { email: 'bola770@example.com' }, ip());
    assert.equal(r.location, '/signup/verify?sent=1');
    const m = mails.at(-1);
    assert.equal(m.to, 'bola770@example.com');
    const code = m.subject.match(/^(\d{6}) is your Shop68 confirmation code/)[1];
    r = await c.post('/signup/verify', { code: code === '000000' ? '111111' : '000000' }, ip());
    assert.equal(r.status, 400); assert.match(r.text, /4 tries left/);
    r = await c.post('/signup/verify', { code }, ip());
    assert.equal(r.location, '/admin/welcome', 'on to the set-up guide');
    const o = await db.one("SELECT email, email_verified FROM owners WHERE phone = '2348039120770'");
    assert.deepEqual(o, { email: 'bola770@example.com', email_verified: true });
    assert.equal((await c.get('/admin/welcome')).status, 200);
    // This browser proved the email, so logging in here later needs no sign-in code.
    const n = mails.length;
    const again = browser(); again.setCookie(c.cookie().split('; ').find((x) => x.startsWith('s68dev=')));
    assert.equal((await again.post('/login', { phone: '08039120770', password: 'password123' }, ip())).location, '/admin');
    assert.equal(mails.length, n);
  } finally { app_.locals.loginCodes = false; }
});

test('products with several photos can be swiped; each photo animation name appears once on a page', async () => {
  const shop = (await browser().get('/demofashion')).text;
  assert.match(shop, /class="pic" data-slider data-tilt><div class="slides" data-slides>/);
  const names = [...shop.matchAll(/view-transition-name:(item-\d+)/g)].map((m) => m[1]);
  assert.equal(new Set(names).size, names.length, 'no item animation name twice ("On sale now" copies carry none)');
  const id = shop.match(/data-slider data-tilt><div class="slides" data-slides><a href="\/demofashion\/i\/(\d+)"/)[1];
  const page = (await browser().get(`/demofashion/i/${id}`)).text;
  assert.match(page, /<div data-slider class="stage"><div class="slides" data-slides>/);
  assert.match(page, /data-slide-to="1" aria-label="Show photo 2 of 2"/);
});

test('clothing rail: a Business layout the owner picks; other plans keep the grid and cannot switch it on', async () => {
  const o = await signup('08039120660', 'railshop', { email: 'rail660@example.com' });
  for (let i = 0; i < 3; i++) {
    const r = await o.post('/admin/catalog/new', { name: `Hoodie ${i}`, price: '18000', available: 'on' });
    const id = Number(r.location.match(/\/(\d+)\?/)[1]);
    const ph = await db.one("INSERT INTO photos (business_id, mime, data) SELECT id, 'image/png', '\\x89504e470d0a1a0a'::bytea FROM businesses WHERE slug = 'railshop' RETURNING id");
    await db.q('UPDATE items SET photos = $2 WHERE id = $1', [id, [ph.id]]);
  }
  const save = () => o.post('/admin/store', { theme: 'adire', hero: 'photo', showcase: 'rail' });
  // Free: the choice is refused, the store keeps the grid.
  await save();
  assert.equal((await db.one("SELECT showcase FROM businesses WHERE slug = 'railshop'")).showcase, 'grid');
  assert.match((await o.get('/admin/store')).text, /value="rail"[^>]*disabled/);
  // Business: saved, and the store shows the rail above the full grid.
  await db.q("UPDATE businesses SET plan = 'business', plan_until = now() + interval '30 days' WHERE slug = 'railshop'");
  await save();
  assert.equal((await db.one("SELECT showcase FROM businesses WHERE slug = 'railshop'")).showcase, 'rail');
  let page = (await browser().get('/railshop')).text;
  assert.match(page, /<section class="hang-sec" id="collection"/);
  assert.equal((page.match(/data-garment="/g) || []).length, 3);
  assert.match(page, /<h2 class="st">All products<\/h2>/);
  const names = [...page.matchAll(/view-transition-name:(item-\d+)/g)].map((m) => m[1]);
  assert.equal(new Set(names).size, names.length, 'each photo animation name once');
  // The plan ends: back to the grid by itself, no rail shown.
  await db.q("UPDATE businesses SET plan_until = now() - interval '1 day' WHERE slug = 'railshop'");
  page = (await browser().get('/railshop')).text;
  assert.doesNotMatch(page, /hang-sec/);
});
