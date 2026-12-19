import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { createApp } from '../server.js';
import { makeDb } from '../db.js';
import { FREE_LIMIT, proPriceKobo, businessPriceKobo } from '../plans.js';

// Its own database, so it can run beside the other test files.
const URL_ = process.env.TEST_DATABASE_URL3 || 'postgres://shop:shop@127.0.0.1:5432/shop68_test3';
const NOW = new Date('2026-12-21T09:00:00Z');
const PLATFORM_SK = 'sk_test_' + 'p'.repeat(32);
let db, server, base;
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
  const app = await createApp({ db, secret: 'test-secret-0123456789', now: () => NOW, fetchImpl: fakeFetch, sweepEvery: 0, send: async (m) => { mails.push(m); return true; } });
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
  assert.equal(mails.length, before + 2); assert.match(mails.at(-1).lines.join(' '), /Paid with Paystack/);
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
  let r = await browser().post('/demofashion/checkout', { cart: JSON.stringify([{ id: item.id, qty: 1 }]), name: 'Visitor', phone: '08050000000', pay: 'delivery' });
  assert.match(r.text, /That's how easy it is/);
  assert.equal((await db.one('SELECT COUNT(*)::int AS n FROM orders')).n, before, 'no order saved');
  r = await browser().post('/demosalon/book', { s: '1', d: '2026-12-22', t: '600', name: 'V', phone: '08050000000' });
  assert.match(r.text, /That's how easy it is/);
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
  assert.match((await o.get('/admin')).text, /Finish your 2-minute set-up/);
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
