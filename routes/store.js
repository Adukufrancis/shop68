import express from 'express';
import * as L from '../lib.js';
import * as S from '../views/store.js';
import { isPro } from '../plans.js';
import { THEMES } from '../themes.js';

const HOLD_MINUTES = 30; // how long an unpaid online order or booking keeps its stock or time

/** Order and booking rules shared by the store and the admin. */
export function salesRules(db, { onNew = () => {} } = {}) {
  /** Cancel an order and put its stock back (once). */
  async function cancelOrder(businessId, id) {
    await db.tx(async (t) => {
      const o = await t.one("SELECT * FROM orders WHERE id = $1 AND business_id = $2 AND status <> 'cancelled' FOR UPDATE", [id, businessId]);
      if (!o) return;
      if (!o.stock_back) for (const i of o.items) await t.q('UPDATE items SET stock = stock + $2 WHERE id = $1 AND stock IS NOT NULL', [i.item_id, i.qty]);
      await t.q("UPDATE orders SET status = 'cancelled', stock_back = true WHERE id = $1", [o.id]);
    });
  }
  /** Give back stock and times held by online payments that were never finished. */
  async function sweep() {
    const cutoff = new Date(Date.now() - HOLD_MINUTES * 60000);
    for (const o of await db.q("SELECT id, business_id FROM orders WHERE status = 'awaiting_payment' AND created_at < $1", [cutoff])) await cancelOrder(o.business_id, o.id);
    await db.q("UPDATE bookings SET status = 'cancelled' WHERE status = 'awaiting_payment' AND created_at < $1", [cutoff]);
  }
  /** Mark paid after Paystack confirms. Safe to call twice (callback and webhook).
   * The owner hears about an online sale once, when it changes from waiting to new.
   * A payment that arrives after the 30-minute hold ran out still counts: the order comes back as new and paid,
   * its stock is taken again (down to zero at most) and the owner is told, so a paid order is never lost. */
  async function markPaid(ref) {
    const o = await db.tx(async (t) => {
      const x = await t.one('SELECT * FROM orders WHERE pay_ref = $1 FOR UPDATE', [ref]);
      if (!x) return null;
      if (x.payment === 'paid') return { id: x.id, tell: false };
      if (x.status === 'cancelled') {
        if (x.stock_back) for (const i of x.items) await t.q('UPDATE items SET stock = GREATEST(stock - $2, 0) WHERE id = $1 AND stock IS NOT NULL', [i.item_id, i.qty]);
        await t.q("UPDATE orders SET payment = 'paid', status = 'new', stock_back = false WHERE id = $1", [x.id]);
        return { id: x.id, tell: true };
      }
      await t.q("UPDATE orders SET payment = 'paid', status = CASE WHEN status = 'awaiting_payment' THEN 'new' ELSE status END WHERE id = $1", [x.id]);
      return { id: x.id, tell: x.status === 'awaiting_payment' };
    });
    if (o) { if (o.tell) onNew('orders', o.id); return true; }
    const k = await db.tx(async (t) => {
      const x = await t.one('SELECT * FROM bookings WHERE pay_ref = $1 FOR UPDATE', [ref]);
      if (!x) return null;
      if (x.payment !== 'unpaid') return { id: x.id, tell: false };
      await t.q("UPDATE bookings SET payment = CASE WHEN deposit_kobo < price_kobo THEN 'deposit_paid' ELSE 'paid' END, status = CASE WHEN status IN ('awaiting_payment', 'cancelled') THEN 'new' ELSE status END WHERE id = $1", [x.id]);
      return { id: x.id, tell: x.status === 'awaiting_payment' || x.status === 'cancelled' };
    });
    if (k?.tell) onNew('bookings', k.id);
    return Boolean(k);
  }
  return { cancelOrder, sweep, markPaid, onNew };
}

/** Where an order came from, as the store page worked it out: plain words only, at most 40 characters. */
const source = (v) => String(v || '').replace(/[^A-Za-z0-9 ._-]/g, '').trim().slice(0, 40);

export function mountStore(app, { db, h, secret, now, host, pay, sales, limit }) {
  // Each checkout and booking page carries a one-time token ("once"). A second submit with the same token,
  // from a double tap or a network retry, gets the first order instead of making another.
  const seen = new Map();
  async function onlyOnce(key, make) {
    if (!key) return { row: await make() };
    for (const [k, v] of seen) if (Date.now() - v.at > 10 * 60000) seen.delete(k);
    const had = seen.get(key);
    if (had) return { row: await had.p.catch(() => null), again: true };
    const p = make();
    seen.set(key, { at: Date.now(), p });
    try {
      const row = await p;
      if (!row || row.error || row.taken) seen.delete(key);   // nothing was made: the customer may try again
      return { row };
    } catch (e) { seen.delete(key); throw e; }
  }
  const onceKey = (b, v) => (/^[A-Za-z0-9_-]{16,64}$/.test(String(v.once || '')) ? `${b.id}:${v.once}` : '');
  const loadBiz = h(async (req, res, next) => {
    const slug = String(req.params.slug).toLowerCase();
    req.biz = L.slugOk(slug) ? await db.one('SELECT * FROM businesses WHERE slug = $1', [slug]) : null;
    if (!req.biz) return next('route');
    // Example stores can be seen in any theme: /demofashion?theme=chalk (used by the theme gallery).
    if (req.biz.demo && THEMES[req.query.theme]) req.biz = { ...req.biz, theme: req.query.theme, c_bg: '', c_ink: '', c_accent: '', font: '' };
    if (req.biz.suspended) return res.status(503).send(S.closed(req.biz));
    if (!req.biz.published && req.owner?.id !== req.biz.owner_id) return res.status(503).send(S.closed(req.biz));
    next();
  });
  const live = (b) => Promise.all([
    db.q('SELECT * FROM services WHERE business_id = $1 AND active ORDER BY price_kobo, id', [b.id]),
    db.q('SELECT * FROM items WHERE business_id = $1 AND available ORDER BY (stock IS NOT DISTINCT FROM 0), category, id', [b.id]),
    db.q('SELECT * FROM delivery_areas WHERE business_id = $1 ORDER BY fee_kobo, name', [b.id]),
  ]);
  // Paystack is a Pro feature: when a plan runs out, the store falls back to its other ways to pay.
  const methodsOf = (b) => [isPro(b, now()) && b.pay_online && b.paystack_public && b.paystack_secret_enc && 'online', b.pay_transfer && b.bank_account_no && 'transfer', b.pay_delivery && 'delivery'].filter(Boolean);
  const secretOf = (b) => L.unseal(b.paystack_secret_enc, secret);
  const email = (v, ph, req) => (L.emailOk(v) ? String(v).trim() : `customer.${ph}@${(process.env.PUBLIC_URL ? new URL(process.env.PUBLIC_URL).host : req.hostname).replace(/:\d+$/, '')}`);

  /** Send the customer to Paystack. Returns false (and leaves the order waiting) if Paystack refuses. */
  async function startPayment(req, res, b, { table, row, amount }) {
    const ref = `S68${row.code}${L.newCode().slice(0, 4)}`;
    await db.q(`UPDATE ${table} SET pay_ref = $2 WHERE id = $1`, [row.id, ref]);
    try {
      const url = await pay.start(secretOf(b), { email: email(row.customer_email, row.customer_phone, req), amountKobo: amount, reference: ref, callbackUrl: `${host(req)}/${b.slug}/paid`, metadata: { shop: b.slug, code: row.code } });
      res.redirect(303, url);
      return true;
    } catch (e) {
      console.error('paystack start', b.slug, e.message);
      return false;
    }
  }

  // ---------------------------------------------------------------- pages
  app.get('/:slug', loadBiz, h(async (req, res) => {
    const [services, items, areas] = await live(req.biz);
    res.send(S.storefront({ biz: req.biz, services, items, areas, methods: methodsOf(req.biz), preview: req.query.preview === '1', embed: req.biz.demo && req.query.embed === '1', now: now() }));
  }));
  app.get('/:slug/i/:id', loadBiz, h(async (req, res) => {
    const [, items] = await live(req.biz);
    const item = items.find((i) => String(i.id) === req.params.id);
    if (!item) return res.redirect(`/${req.biz.slug}`);
    const more = items.filter((i) => i.id !== item.id && i.stock !== 0).sort((a, b) => (b.category === item.category) - (a.category === item.category)).slice(0, 4);
    res.send(S.itemPage({ biz: req.biz, item, items, more, areas: await db.q('SELECT * FROM delivery_areas WHERE business_id = $1 ORDER BY fee_kobo', [req.biz.id]), methods: methodsOf(req.biz) }));
  }));

  // ---------------------------------------------------------------- checkout (products and food)
  async function checkoutPage(req, res, { error, v } = {}) {
    const b = req.biz;
    if (b.mode === 'bookings') return res.redirect(`/${b.slug}`);
    const [, , areas] = await live(b);
    res.status(error ? 400 : 200).send(S.checkout({ biz: b, areas, methods: methodsOf(b), days: L.deliveryDays(b, now()), today: L.lagos(now()).date, error, v }));
  }
  app.get('/:slug/checkout', loadBiz, h((req, res) => checkoutPage(req, res)));
  app.post('/:slug/checkout', loadBiz, h(async (req, res) => {
    const b = req.biz, v = req.body;
    if (b.mode === 'bookings') return res.redirect(`/${b.slug}`);
    const fail = (error) => checkoutPage(req, res, { error, v });
    if (!b.demo && !limit(req.ip)) return fail('Too many orders from this connection. Try again later.');
    let cart;
    try { cart = JSON.parse(v.cart || '[]'); } catch { cart = []; }
    const want = new Map();
    for (const l of Array.isArray(cart) ? cart.slice(0, 50) : []) {
      const id = parseInt(l?.id, 10), qty = parseInt(l?.qty, 10);
      if (id > 0 && qty > 0 && qty <= 99) want.set(id, (want.get(id) || 0) + qty);
    }
    if (!want.size) return fail('Your cart is empty. Add something first.');
    const name = L.clip(v.name, 60), ph = L.phone(v.phone), methods = methodsOf(b), method = methods.includes(v.pay) ? v.pay : null;
    if (!name) return fail('Enter your name.');
    if (!ph) return fail('Enter a Nigerian phone number, like 0803 123 4567.');
    if (!method) return fail('Choose how you will pay.');
    let day = null;
    if (b.mode === 'food') {
      // Only days after the cut-off when the kitchen is open.
      const ok = L.deliveryDays(b, now(), 31);
      day = String(v.day || '');
      if (!ok.includes(day)) return fail(`Choose a delivery day from ${L.dayLabel(ok[0] || L.firstDeliveryDay(b.order_cutoff, now()))}.`);
    }
    const areas = await db.q('SELECT * FROM delivery_areas WHERE business_id = $1', [b.id]);
    let area = null;
    if (areas.length) {
      area = areas.find((a) => String(a.id) === String(v.area));
      if (!area) return fail('Choose your delivery area.');
      if (!L.clip(v.address, 160)) return fail('Enter your delivery address.');
    }
    // Example stores check everything a real store checks, then show the order they would have made.
    // Nothing is saved, no stock moves and no payment starts.
    if (b.demo) {
      const rows = await db.q('SELECT * FROM items WHERE business_id = $1 AND id = ANY($2) AND available ORDER BY id', [b.id, [...want.keys()]]);
      if (rows.length !== want.size) return fail('Something in your cart is no longer on sale. Check your cart and try again.');
      const short = rows.find((r) => r.stock != null && r.stock < want.get(r.id));
      if (short) return fail(short.stock ? `Only ${short.stock} ${short.name} left. Lower the number in your cart.` : `${short.name} just sold out. Remove it from your cart.`);
      const lines = rows.map((r) => ({ name: r.name, price_kobo: r.price_kobo, qty: want.get(r.id) }));
      const sub = lines.reduce((n, l) => n + l.price_kobo * l.qty, 0), fee = L.deliveryFee(b, area, sub);
      return res.send(S.demoDone({ biz: b, kind: 'order', summary: { lines, sub, fee, total: sub + fee, area: area?.name || '', day, method } }));
    }
    const code = L.newCode();
    // Prices and stock come from the database, inside one transaction, never from the browser.
    const { row: made, again } = await onlyOnce(onceKey(b, v), () => db.tx(async (t) => {
      const rows = await t.q('SELECT * FROM items WHERE business_id = $1 AND id = ANY($2) AND available ORDER BY id FOR UPDATE', [b.id, [...want.keys()]]);
      if (rows.length !== want.size) return { error: 'Something in your cart is no longer on sale. Check your cart and try again.' };
      const short = rows.find((r) => r.stock != null && r.stock < want.get(r.id));
      if (short) return { error: short.stock ? `Only ${short.stock} ${short.name} left. Lower the number in your cart.` : `${short.name} just sold out. Remove it from your cart.` };
      const lines = rows.map((r) => ({ item_id: r.id, name: r.name, price_kobo: r.price_kobo, qty: want.get(r.id) }));
      for (const l of lines) await t.q('UPDATE items SET stock = stock - $2 WHERE id = $1 AND stock IS NOT NULL', [l.item_id, l.qty]);
      const sub = lines.reduce((n, l) => n + l.price_kobo * l.qty, 0), fee = L.deliveryFee(b, area, sub);
      return t.one(`INSERT INTO orders (business_id, items, subtotal_kobo, delivery_kobo, total_kobo, area_name, address, deliver_on, customer_name, customer_phone, customer_email, note, code, status, pay_method, source)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16) RETURNING *`,
      [b.id, JSON.stringify(lines), sub, fee, sub + fee, area?.name || '', area ? L.clip(v.address, 160) : '', day, name, ph, L.emailOk(v.email) ? v.email.trim() : '', L.clip(v.note, 200), code, method === 'online' ? 'awaiting_payment' : 'new', method, source(v.src)]);
    }));
    if (!made) return fail('Something went wrong. Please try again.');
    if (made.error) return fail(made.error);
    if (again) return res.redirect(303, `/${b.slug}/o/${made.code}`);
    if (made.status === 'new') sales.onNew('orders', made.id);
    if (method === 'online' && await startPayment(req, res, b, { table: 'orders', row: made, amount: made.total_kobo })) return;
    res.redirect(303, `/${b.slug}/o/${made.code}${method === 'online' ? '?err=pay' : ''}`);
  }));

  // ---------------------------------------------------------------- receipts
  const orderLines = (b, o) => [
    ...o.items.map((i) => `${i.qty} × ${L.esc(i.name)} <span class="r">${L.naira(i.price_kobo * i.qty)}</span>`),
    o.area_name ? `Delivery to ${L.esc(o.area_name)} <span class="r">${L.naira(o.delivery_kobo)}</span>` : 'Pick-up',
    `<b>Total</b> <span class="r"><b>${L.naira(o.total_kobo)}</b></span>`,
    o.deliver_day ? `For ${L.dayLabel(o.deliver_day)}` : '',
    `Payment: ${{ paid: 'paid', claimed: 'transfer sent, waiting for the shop to check', unpaid: o.pay_method === 'delivery' ? 'on delivery' : 'not yet', failed: 'failed' }[o.payment]}`,
  ].filter(Boolean);
  app.get('/:slug/o/:code', loadBiz, h(async (req, res) => {
    const b = req.biz, o = /^[A-Z0-9]{6}$/.test(req.params.code) && await db.one("SELECT *, to_char(deliver_on, 'YYYY-MM-DD') AS deliver_day FROM orders WHERE business_id = $1 AND code = $2", [b.id, req.params.code]);
    if (!o) return res.redirect(`/${b.slug}`);
    const list = o.items.map((i) => `${i.qty} × ${i.name}`).join(', ');
    res.send(S.receipt({ biz: b, kind: 'order', x: o, lines: orderLines(b, o), error: req.query.err === 'pay' ? 'We could not start the payment. Try again, or choose another way to pay.' : '',
      wa: b.whatsapp && L.waLink(b.whatsapp, `Hello ${b.name}, I ordered on Shop68: ${list}. Total ${L.naira(o.total_kobo)}. Order code ${o.code}. My name is ${o.customer_name}.`) }));
  }));
  app.post('/:slug/o/:code/sent', loadBiz, h(async (req, res) => {
    await db.q("UPDATE orders SET payment = 'claimed' WHERE business_id = $1 AND code = $2 AND pay_method = 'transfer' AND payment = 'unpaid' AND status <> 'cancelled'", [req.biz.id, req.params.code]);
    res.redirect(303, `/${req.biz.slug}/o/${req.params.code}`);
  }));
  // Express 5 routes cannot hold patterns, so the same handler is mounted for orders (o) and bookings (b).
  for (const kind of ['o', 'b']) app.post(`/:slug/${kind}/:code/pay`, loadBiz, h(async (req, res) => {
    req.params.kind = kind;
    const b = req.biz, table = kind === 'o' ? 'orders' : 'bookings';
    const row = await db.one(`SELECT * FROM ${table} WHERE business_id = $1 AND code = $2 AND status = 'awaiting_payment'`, [b.id, req.params.code]);
    if (row && await startPayment(req, res, b, { table, row, amount: table === 'orders' ? row.total_kobo : row.deposit_kobo })) return;
    res.redirect(303, `/${b.slug}/${req.params.kind}/${req.params.code}${row ? '?err=pay' : ''}`);
  }));

  // Paystack sends the customer back here with ?reference=…; we check with Paystack before believing it.
  app.get('/:slug/paid', loadBiz, h(async (req, res) => {
    const b = req.biz, ref = String(req.query.reference || req.query.trxref || '');
    const o = ref && await db.one('SELECT code, total_kobo AS amount FROM orders WHERE business_id = $1 AND pay_ref = $2', [b.id, ref]);
    const k = !o && ref && await db.one('SELECT code, deposit_kobo AS amount FROM bookings WHERE business_id = $1 AND pay_ref = $2', [b.id, ref]);
    const row = o || k;
    if (!row) return res.redirect(`/${b.slug}`);
    try { if (await pay.paid(secretOf(b), ref, row.amount)) await sales.markPaid(ref); } catch (e) { console.error('paystack verify', b.slug, e.message); }
    res.redirect(303, `/${b.slug}/${o ? 'o' : 'b'}/${row.code}`);
  }));

  // Paystack's webhook, signed with the business's secret key.
  app.post('/hooks/paystack/:slug', express.raw({ type: '*/*', limit: '200kb' }), h(async (req, res) => {
    const b = L.slugOk(req.params.slug) && await db.one('SELECT * FROM businesses WHERE slug = $1', [req.params.slug]);
    const sec = b && secretOf(b), raw = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
    if (!sec || !pay.signedBy(sec, raw, req.get('x-paystack-signature'))) return res.status(401).end();
    let ev;
    try { ev = JSON.parse(raw.toString('utf8')); } catch { return res.status(400).end(); }
    if (ev.event === 'charge.success' && ev.data?.currency === 'NGN') {
      const ref = String(ev.data.reference || '');
      const row = await db.one('SELECT total_kobo AS amount FROM orders WHERE business_id = $1 AND pay_ref = $2 UNION ALL SELECT deposit_kobo FROM bookings WHERE business_id = $1 AND pay_ref = $2', [b.id, ref]);
      if (row && Number(ev.data.amount) >= row.amount) await sales.markPaid(ref);
    }
    res.sendStatus(200);
  }));

  // ---------------------------------------------------------------- bookings
  async function slotsFor(b, service, day, q = db) {
    const rows = await q.q("SELECT starts_at, ends_at FROM bookings WHERE business_id = $1 AND status <> 'cancelled' AND starts_at < $3 AND ends_at > $2", [b.id, L.at(day, 0), L.at(day, 24 * 60)]);
    const taken = rows.map((r) => ({ start: (r.starts_at - L.at(day, 0)) / 60000, end: (r.ends_at - L.at(day, 0)) / 60000 }));
    const t = L.lagos(now());
    return L.freeSlots({ hours: b.hours[L.weekdayOf(day)], step: b.slot_minutes, minutes: service.minutes, capacity: b.capacity, taken, nowMinutes: day === t.date ? t.minutes : -1 });
  }
  const depositOf = (b, service) => (b.deposit_pct && methodsOf(b).includes('online') ? Math.round((service.price_kobo * b.deposit_pct) / 100) : 0);
  async function bookForm(req, res, { day, error, v } = {}) {
    const b = req.biz;
    if (b.mode !== 'bookings') return res.redirect(`/${b.slug}`);
    const sid = req.query.s ?? req.body?.s;
    const service = /^\d+$/.test(String(sid)) && await db.one('SELECT * FROM services WHERE id = $1 AND business_id = $2 AND active', [sid, b.id]);
    if (!service) return res.redirect(`/${b.slug}`);
    const today = L.lagos(now()).date;
    const days = Array.from({ length: 14 }, (_, i) => { const date = L.addDays(today, i); return { date, open: Boolean(b.hours[L.weekdayOf(date)]) }; });
    let pick = days.find((d) => d.date === (day || req.query.d));
    let slots = pick ? await slotsFor(b, service, pick.date) : null;
    // No day chosen yet: open on the first day that still has a free time (late in the day, that's tomorrow or later).
    if (!pick) for (const d of days.filter((x) => x.open)) { const s2 = await slotsFor(b, service, d.date); if (s2.length) { pick = d; slots = s2; break; } }
    if (!pick) { pick = days.find((d) => d.open) || days[0]; slots = await slotsFor(b, service, pick.date); }
    res.status(error ? 400 : 200).send(S.bookPage({ biz: b, service, days, day: pick.date, slots, depositKobo: depositOf(b, service), methods: methodsOf(b), error, v }));
  }
  app.get('/:slug/book', loadBiz, h((req, res) => bookForm(req, res)));
  app.post('/:slug/book', loadBiz, h(async (req, res) => {
    const b = req.biz, v = req.body;
    if (b.mode !== 'bookings') return res.redirect(`/${b.slug}`);
    const fail = (error) => bookForm(req, res, { day: v.d, error, v });
    if (!b.demo && !limit(req.ip)) return fail('Too many bookings from this connection. Try again later.');
    const name = L.clip(v.name, 60), ph = L.phone(v.phone), start = parseInt(v.t, 10), day = String(v.d || '');
    if (!name) return fail('Enter your name.');
    if (!ph) return fail('Enter a Nigerian phone number, like 0803 123 4567.');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || !Number.isInteger(start)) return fail('Choose a time.');
    const today = L.lagos(now()).date;
    if (day < today || day > L.addDays(today, 13)) return fail('Choose a day in the next two weeks.');
    if (b.demo) {
      const service = /^\d+$/.test(String(v.s)) && await db.one('SELECT * FROM services WHERE id = $1 AND business_id = $2 AND active', [v.s, b.id]);
      if (!service) return res.redirect(`/${b.slug}`);
      if (!(await slotsFor(b, service, day)).includes(start)) return fail('That time is not free. Please choose another.');
      return res.send(S.demoDone({ biz: b, kind: 'booking', summary: { service: service.name, minutes: service.minutes, price: service.price_kobo, deposit: depositOf(b, service), day, start } }));
    }
    const code = L.newCode();
    // Lock the business row so two customers cannot take the last place at the same moment.
    const { row: made, again } = await onlyOnce(onceKey(b, v), () => db.tx(async (t) => {
      const biz = await t.one('SELECT * FROM businesses WHERE id = $1 FOR UPDATE', [b.id]);
      const service = await t.one('SELECT * FROM services WHERE id = $1 AND business_id = $2 AND active', [v.s, b.id]);
      if (!service) return null;
      if (!(await slotsFor(biz, service, day, t)).includes(start)) return { taken: true };
      const deposit = depositOf(biz, service);
      return t.one(`INSERT INTO bookings (business_id, service_id, service_name, price_kobo, deposit_kobo, starts_at, ends_at, customer_name, customer_phone, customer_email, note, code, status, source)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14) RETURNING *`,
      [b.id, service.id, service.name, service.price_kobo, deposit, L.at(day, start), L.at(day, start + service.minutes), name, ph, L.emailOk(v.email) ? v.email.trim() : '', L.clip(v.note, 200), code, deposit ? 'awaiting_payment' : 'new', source(v.src)]);
    }));
    if (!made) return res.redirect(`/${b.slug}`);
    if (made.taken) return fail('Someone just took that time. Please choose another.');
    if (again) return res.redirect(303, `/${b.slug}/b/${made.code}`);
    if (made.status === 'new') sales.onNew('bookings', made.id);
    if (made.deposit_kobo && await startPayment(req, res, b, { table: 'bookings', row: made, amount: made.deposit_kobo })) return;
    res.redirect(303, `/${b.slug}/b/${made.code}${made.deposit_kobo ? '?err=pay' : ''}`);
  }));
  app.get('/:slug/b/:code', loadBiz, h(async (req, res) => {
    const b = req.biz, k = /^[A-Z0-9]{6}$/.test(req.params.code) && await db.one('SELECT * FROM bookings WHERE business_id = $1 AND code = $2', [b.id, req.params.code]);
    if (!k) return res.redirect(`/${b.slug}`);
    const t = L.lagos(k.starts_at), when = `${L.dayLabel(t.date)} at ${L.clock(t.minutes)}`;
    const lines = [`<b>${L.esc(k.service_name)}</b>, ${when}`, `Price: ${L.naira(k.price_kobo)}`,
      k.deposit_kobo ? `Deposit: ${L.naira(k.deposit_kobo)} · ${k.payment === 'unpaid' ? 'not paid yet' : 'paid'}` : '', b.address ? `Where: ${L.esc(b.address)}` : ''].filter(Boolean);
    res.send(S.receipt({ biz: b, kind: 'booking', x: k, lines, error: req.query.err === 'pay' ? 'We could not start the deposit payment. Try again in a moment.' : '',
      wa: b.whatsapp && k.status !== 'awaiting_payment' && L.waLink(b.whatsapp, `Hello ${b.name}, I booked ${k.service_name} for ${when} on Shop68. Booking code ${k.code}. My name is ${k.customer_name}.`) }));
  }));
}
