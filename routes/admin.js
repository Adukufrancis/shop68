import express from 'express';
import * as L from '../lib.js';
import * as A from '../views/admin.js';
import { THEMES, FONTS, hexOk } from '../themes.js';
import { keysLookRight, isTestKey } from '../pay.js';
import { isPro, isBusiness, FREE_LIMIT } from '../plans.js';

/** The store owner's admin, under /admin. */
export function mountAdmin(app, { db, h, mustOwn, secret, now, host, sales }) {
  const ctx = (req, extra = {}) => ({ owner: req.owner, biz: req.biz, host: host(req), msg: req.query.msg, err: req.query.err, now: now(), ...extra });
  const go = (res, path, msg, err) => res.redirect(`${path}${path.includes('?') ? '&' : '?'}${msg ? `msg=${encodeURIComponent(msg)}` : `err=${encodeURIComponent(err)}`}`);

  app.get('/dashboard', (req, res) => res.redirect(301, '/admin'));

  // ---------------------------------------------------------------- home
  app.get('/admin', mustOwn, h(async (req, res) => {
    const b = req.biz, today = L.lagos(now()).date, since = L.at(L.addDays(today, -29), 0);
    const table = b.mode === 'bookings' ? 'bookings' : 'orders', amount = b.mode === 'bookings' ? 'price_kobo' : 'total_kobo';
    // A sale counts once it is done or paid, and not if it was cancelled.
    const counted = "(status <> 'cancelled' AND (status = 'done' OR payment = 'paid'))";
    const [tot, daily, cust, recent, newOnes, claimed, items, services] = await Promise.all([
      db.one(`SELECT COALESCE(SUM(${amount}) FILTER (WHERE ${counted}), 0)::int AS sales, COUNT(*) FILTER (WHERE status IN ('new','confirmed','done'))::int AS count, COUNT(*) FILTER (WHERE ${counted})::int AS paid FROM ${table} WHERE business_id = $1 AND created_at >= $2`, [b.id, since]),
      db.q(`SELECT to_char(created_at AT TIME ZONE 'Africa/Lagos', 'YYYY-MM-DD') AS d, SUM(${amount})::int AS k FROM ${table} WHERE business_id = $1 AND created_at >= $2 AND ${counted} GROUP BY 1`, [b.id, L.at(L.addDays(today, -13), 0)]),
      db.one(`SELECT COUNT(DISTINCT customer_phone)::int AS n FROM ${table} WHERE business_id = $1 AND status <> 'cancelled'`, [b.id]),
      db.q(`SELECT * FROM ${table} WHERE business_id = $1 AND status <> 'awaiting_payment' ORDER BY created_at DESC LIMIT 6`, [b.id]),
      db.one(`SELECT COUNT(*)::int AS n FROM ${table} WHERE business_id = $1 AND status = 'new'`, [b.id]),
      b.mode === 'bookings' ? { n: 0 } : db.one("SELECT COUNT(*)::int AS n FROM orders WHERE business_id = $1 AND payment = 'claimed' AND status <> 'cancelled'", [b.id]),
      db.q('SELECT stock, photos FROM items WHERE business_id = $1', [b.id]),
      db.q('SELECT id FROM services WHERE business_id = $1', [b.id]),
    ]);
    const by = Object.fromEntries(daily.map((r) => [r.d, r.k]));
    const days = Array.from({ length: 14 }, (_, i) => { const date = L.addDays(today, i - 13); return { date, kobo: by[date] || 0 }; });
    const w = A.modeWords(b.mode), todo = [];
    if (newOnes.n) todo.push({ href: '/admin/sales', text: `${newOnes.n} new ${newOnes.n === 1 ? w.sale : w.sales.toLowerCase()} to confirm` });
    if (claimed.n) todo.push({ href: '/admin/sales?f=action', text: `${claimed.n} customer${claimed.n === 1 ? ' says they have' : 's say they have'} sent a transfer. Check your bank app.` });
    if (b.mode === 'bookings') {
      const td = await db.one("SELECT COUNT(*)::int AS n FROM bookings WHERE business_id = $1 AND status IN ('new','confirmed') AND starts_at >= $2 AND starts_at < $3", [b.id, L.at(today, 0), L.at(L.addDays(today, 1), 0)]);
      if (td.n) todo.push({ href: '/admin/sales', text: `${td.n} booking${td.n === 1 ? '' : 's'} today` });
    }
    const waiting = await db.one('SELECT COUNT(*)::int AS n FROM wa_chats WHERE business_id = $1 AND needs_owner', [b.id]);
    if (waiting.n) todo.push({ href: '/admin/assistant', text: `${waiting.n} WhatsApp chat${waiting.n === 1 ? ' needs' : 's need'} you. The assistant handed over.` });
    const sold = items.filter((i) => i.stock === 0).length;
    if (sold) todo.push({ href: '/admin/catalog', text: `${sold} ${sold === 1 ? 'item is' : 'items are'} sold out` });
    const count = b.mode === 'bookings' ? services.length : items.length;
    const steps = [
      { label: `Add 3 ${w.things.toLowerCase()}`, href: '/admin/catalog', done: count >= 3 },
      { label: 'Add a cover photo', href: '/admin/store', done: Boolean(b.cover_id) },
      { label: 'Choose your theme and colours', href: '/admin/store', done: b.theme !== 'adire' || Boolean(b.c_accent || b.headline || b.tagline) },
      { label: 'Choose how customers pay', href: '/admin/payments', done: b.pay_transfer || b.pay_online },
      { label: 'Write a few lines about your business', href: '/admin/settings', done: Boolean(b.about) },
    ];
    // What's next: upcoming bookings for a week, food orders for the next three days, products confirmed but not delivered.
    const next = b.mode === 'bookings'
      ? await db.q("SELECT * FROM bookings WHERE business_id = $1 AND status IN ('new','confirmed') AND starts_at >= now() AND starts_at < now() + interval '7 days' ORDER BY starts_at LIMIT 6", [b.id])
      : b.mode === 'food'
        ? await db.q("SELECT *, to_char(deliver_on, 'YYYY-MM-DD') AS deliver_day FROM orders WHERE business_id = $1 AND status IN ('new','confirmed') AND deliver_on BETWEEN $2::date AND $2::date + 2 ORDER BY deliver_on, created_at LIMIT 6", [b.id, today])
        : await db.q("SELECT * FROM orders WHERE business_id = $1 AND status = 'confirmed' ORDER BY created_at LIMIT 6", [b.id]);
    const nextRows = next.map((r) => (b.mode === 'bookings'
      ? { href: '/admin/sales', when: `${L.dayLabel(L.lagos(r.starts_at).date)}, ${L.clock(L.lagos(r.starts_at).minutes)}`, name: r.customer_name, what: r.service_name, status: r.status }
      : { href: `/admin/sales/${r.id}`, when: r.deliver_day ? L.dayLabel(r.deliver_day) : `#${r.code}`, name: r.customer_name, what: `${r.items.map((i) => `${i.qty} × ${i.name}`).join(', ')}${r.area_name ? ` · ${r.area_name}` : ' · pick-up'}`, status: r.status }));
    const recentRows = recent.map((r) => (b.mode === 'bookings'
      ? { href: '/admin/sales', name: r.customer_name, what: `${r.service_name}, ${L.dayLabel(L.lagos(r.starts_at).date)} ${L.clock(L.lagos(r.starts_at).minutes)}`, kobo: r.price_kobo, status: r.status }
      : { href: `/admin/sales/${r.id}`, name: r.customer_name, what: r.items.map((i) => `${i.qty} × ${i.name}`).join(', '), kobo: r.total_kobo, status: r.status }));
    const srcTable = b.mode === 'bookings' ? 'bookings' : 'orders';
    const sources = await db.q(`SELECT source, COUNT(*)::int AS n FROM ${srcTable} WHERE business_id = $1 AND source <> '' AND status NOT IN ('awaiting_payment','cancelled') AND created_at >= $2 GROUP BY source ORDER BY n DESC, source LIMIT 6`, [b.id, new Date(+now() - 30 * 86400000)]);
    res.send(A.home(ctx(req, { stats: { sales: tot.sales, count: tot.count, paid: tot.paid, customers: cust.n }, days, todo, recent: recentRows, next: nextRows, sources, steps })));
  }));

  // ---------------------------------------------------------------- orders and bookings
  app.get('/admin/sales', mustOwn, h(async (req, res) => {
    const b = req.biz;
    if (b.mode === 'bookings') {
      const past = req.query.past === '1', today = L.at(L.lagos(now()).date, 0);
      const rows = await db.q(`SELECT b.*, EXTRACT(EPOCH FROM (ends_at - starts_at))::int / 60 AS minutes FROM bookings b WHERE business_id = $1 AND status <> 'awaiting_payment' AND starts_at ${past ? '<' : '>='} $2 ORDER BY starts_at ${past ? 'DESC' : ''} LIMIT 300`, [b.id, today]);
      const list = rows.map((x) => { const t = L.lagos(x.starts_at); return { ...x, day: t.date, start: t.minutes }; });
      return res.send(A.bookings(ctx(req, { list, past })));
    }
    const f = ['all', 'action', 'unpaid', 'done', 'cancelled'].includes(req.query.f) ? req.query.f : 'all';
    const where = { all: "status <> 'awaiting_payment'", action: "(status = 'new' OR (payment = 'claimed' AND status <> 'cancelled'))", unpaid: "payment <> 'paid' AND status IN ('new','confirmed')", done: "status = 'done'", cancelled: "status = 'cancelled'" }[f];
    const list = await db.q(`SELECT *, to_char(created_at AT TIME ZONE 'Africa/Lagos', 'YYYY-MM-DD') AS created_day, to_char(deliver_on, 'YYYY-MM-DD') AS deliver_day FROM orders WHERE business_id = $1 AND ${where} ORDER BY created_at DESC LIMIT 300`, [b.id]);
    res.send(A.orders(ctx(req, { list, filter: f })));
  }));
  app.get('/admin/sales/:id', mustOwn, h(async (req, res) => {
    const o = /^\d+$/.test(req.params.id) && await db.one("SELECT *, to_char(deliver_on, 'YYYY-MM-DD') AS deliver_day FROM orders WHERE id = $1 AND business_id = $2", [req.params.id, req.biz.id]);
    if (!o) return res.redirect('/admin/sales');
    res.send(A.orderPage(ctx(req, { o })));
  }));
  app.post('/admin/sales/:id/status', mustOwn, h(async (req, res) => {
    const s = req.body.status;
    if (!['confirmed', 'done', 'cancelled'].includes(s)) return go(res, `/admin/sales/${req.params.id}`, null, 'Unknown status.');
    if (s === 'cancelled') await sales.cancelOrder(req.biz.id, req.params.id);
    else await db.q(`UPDATE orders SET status = $3 WHERE id = $1 AND business_id = $2 AND status NOT IN ('cancelled', 'awaiting_payment')`, [req.params.id, req.biz.id, s]);
    go(res, `/admin/sales/${req.params.id}`, { confirmed: 'Order confirmed.', done: 'Marked done.', cancelled: 'Order cancelled. Stock is back.' }[s]);
  }));
  app.post('/admin/sales/:id/paid', mustOwn, h(async (req, res) => {
    await db.q("UPDATE orders SET payment = 'paid' WHERE id = $1 AND business_id = $2 AND pay_method <> 'online' AND status <> 'cancelled'", [req.params.id, req.biz.id]);
    go(res, `/admin/sales/${req.params.id}`, 'Marked as paid.');
  }));
  app.post('/admin/bookings/:id/status', mustOwn, h(async (req, res) => {
    const s = req.body.status;
    if (!['confirmed', 'done', 'cancelled'].includes(s)) return go(res, '/admin/sales', null, 'Unknown status.');
    await db.q("UPDATE bookings SET status = $3 WHERE id = $1 AND business_id = $2 AND status NOT IN ('cancelled', 'awaiting_payment')", [req.params.id, req.biz.id, s]);
    go(res, '/admin/sales', { confirmed: 'Booking confirmed.', done: 'Marked done.', cancelled: 'Booking cancelled. That time is free again.' }[s]);
  }));

  // ---------------------------------------------------------------- catalogue
  app.get('/admin/catalog', mustOwn, h(async (req, res) => {
    const b = req.biz;
    const [services, items, areas] = await Promise.all([
      db.q('SELECT * FROM services WHERE business_id = $1 ORDER BY id', [b.id]),
      db.q('SELECT * FROM items WHERE business_id = $1 ORDER BY category, id', [b.id]),
      db.q('SELECT * FROM delivery_areas WHERE business_id = $1 ORDER BY name', [b.id]),
    ]);
    res.send(A.catalog(ctx(req, { services, items, areas })));
  }));
  const isSvc = (req) => req.biz.mode === 'bookings';
  const table = (req) => (isSvc(req) ? 'services' : 'items');
  const categories = async (req) => (await db.q("SELECT DISTINCT category FROM items WHERE business_id = $1 AND category <> '' ORDER BY 1", [req.biz.id])).map((r) => r.category);
  const findThing = (req) => /^\d+$/.test(req.params.id) && db.one(`SELECT * FROM ${table(req)} WHERE id = $1 AND business_id = $2`, [req.params.id, req.biz.id]);

  /** Free stores hold FREE_LIMIT things; Pro has no limit. */
  const full = async (req) => !isPro(req.biz, now()) && (await db.one(`SELECT COUNT(*)::int AS n FROM ${table(req)} WHERE business_id = $1`, [req.biz.id])).n >= FREE_LIMIT;
  const fullMsg = `The free plan holds ${FREE_LIMIT}. Go Pro for no limit, or delete one first.`;
  app.get('/admin/catalog/new', mustOwn, h(async (req, res) => {
    if (await full(req)) return go(res, '/admin/catalog', null, fullMsg);
    res.send(A.itemForm(ctx(req, { item: {}, categories: await categories(req) })));
  }));
  app.get('/admin/catalog/:id', mustOwn, h(async (req, res) => {
    const item = await findThing(req);
    if (!item) return res.redirect('/admin/catalog');
    res.send(A.itemForm(ctx(req, { item, categories: await categories(req) })));
  }));

  /** Reads the item form. Returns { error } or the columns to save. */
  function readThing(req) {
    const v = req.body, name = L.clip(v.name, 80), price_kobo = L.toKobo(v.price);
    if (!name) return { error: 'Give it a name.' };
    if (price_kobo == null) return { error: 'Enter a price in naira, like 3500.' };
    const description = L.clip(v.description, 600);
    if (isSvc(req)) {
      const minutes = parseInt(v.minutes, 10);
      if (!(minutes >= 5 && minutes <= 600)) return { error: 'How long it takes must be between 5 and 600 minutes.' };
      return { name, description, price_kobo, minutes, active: v.available === 'on' };
    }
    const compare = v.compare ? L.toKobo(v.compare) : null;
    if (v.compare && compare == null) return { error: 'The "was" price must be a number.' };
    let stock = null;
    if (String(v.stock ?? '').trim() !== '') {
      stock = parseInt(v.stock, 10);
      if (!(stock >= 0 && stock <= 1_000_000)) return { error: 'Stock must be a whole number, or empty for no limit.' };
    }
    return { name, description, price_kobo, compare_kobo: compare && compare > price_kobo ? compare : null, stock, category: L.clip(v.category, 40), available: v.available === 'on' };
  }
  app.post('/admin/catalog/new', mustOwn, h(async (req, res) => {
    if (await full(req)) return go(res, '/admin/catalog', null, fullMsg);
    const r = readThing(req);
    if (r.error) return res.status(400).send(A.itemForm(ctx(req, { item: req.body, categories: await categories(req), err: r.error, msg: null })));
    const cols = Object.keys(r);
    const row = await db.one(`INSERT INTO ${table(req)} (business_id, ${cols.join(', ')}) VALUES ($1, ${cols.map((_, i) => `$${i + 2}`).join(', ')}) RETURNING id`, [req.biz.id, ...Object.values(r)]);
    go(res, `/admin/catalog/${row.id}`, 'Saved. Now add a photo.');
  }));
  app.post('/admin/catalog/:id', mustOwn, h(async (req, res) => {
    const item = await findThing(req);
    if (!item) return res.redirect('/admin/catalog');
    const r = readThing(req);
    if (r.error) return go(res, `/admin/catalog/${item.id}`, null, r.error);
    const cols = Object.keys(r);
    await db.q(`UPDATE ${table(req)} SET ${cols.map((c, i) => `${c} = $${i + 3}`).join(', ')} WHERE id = $1 AND business_id = $2`, [item.id, req.biz.id, ...Object.values(r)]);
    go(res, `/admin/catalog/${item.id}`, 'Saved.');
  }));
  app.post('/admin/catalog/:id/delete', mustOwn, h(async (req, res) => {
    const item = await findThing(req);
    if (item) {
      const ph = isSvc(req) ? [item.photo_id].filter(Boolean) : item.photos;
      await db.tx(async (t) => {
        await t.q(`DELETE FROM ${table(req)} WHERE id = $1 AND business_id = $2`, [item.id, req.biz.id]);
        if (ph.length) await t.q('DELETE FROM photos WHERE id = ANY($1) AND business_id = $2', [ph, req.biz.id]);
      });
    }
    go(res, '/admin/catalog', 'Deleted.');
  }));
  app.post('/admin/catalog/:id/photo/:pid/remove', mustOwn, h(async (req, res) => {
    if (!isSvc(req)) {
      await db.tx(async (t) => {
        const it = await t.one('UPDATE items SET photos = array_remove(photos, $3::int) WHERE id = $1 AND business_id = $2 RETURNING id', [req.params.id, req.biz.id, req.params.pid]);
        if (it) await t.q('DELETE FROM photos WHERE id = $1 AND business_id = $2', [req.params.pid, req.biz.id]);
      });
    }
    go(res, `/admin/catalog/${req.params.id}`, 'Photo removed.');
  }));

  // Photos arrive already made smaller by the browser (public/admin.js), as the raw image.
  app.post('/admin/photo', mustOwn, express.raw({ type: 'image/*', limit: '4mb' }), h(async (req, res) => {
    const buf = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0), mime = L.imageType(buf), q = req.query, b = req.biz;
    if (!mime) return res.status(400).json({ error: 'Send a JPEG, PNG or WebP photo.' });
    if ((q.item && !/^\d{1,9}$/.test(q.item)) || (q.service && !/^\d{1,9}$/.test(q.service))) return res.status(404).json({ error: 'Not found.' });
    const target = q.item ? await db.one('SELECT id, photos FROM items WHERE id = $1 AND business_id = $2', [q.item, b.id])
      : q.service ? await db.one('SELECT id, photo_id FROM services WHERE id = $1 AND business_id = $2', [q.service, b.id]) : null;
    if ((q.item || q.service) && !target) return res.status(404).json({ error: 'Not found.' });
    if (q.item && target.photos.length >= 5) return res.status(400).json({ error: 'Five photos at most. Remove one first.' });
    await db.tx(async (t) => {
      const p = await t.one('INSERT INTO photos (business_id, mime, data) VALUES ($1, $2, $3) RETURNING id', [b.id, mime, buf]);
      let old = null;
      if (q.item) await t.q('UPDATE items SET photos = array_append(photos, $2) WHERE id = $1', [target.id, p.id]);
      else if (q.service) { old = target.photo_id; await t.q('UPDATE services SET photo_id = $2 WHERE id = $1', [target.id, p.id]); }
      else if (q.logo) { old = b.logo_id; await t.q('UPDATE businesses SET logo_id = $2 WHERE id = $1', [b.id, p.id]); }
      else { old = b.cover_id; await t.q('UPDATE businesses SET cover_id = $2 WHERE id = $1', [b.id, p.id]); }
      if (old) await t.q('DELETE FROM photos WHERE id = $1 AND business_id = $2', [old, b.id]);
    });
    res.json({ ok: true });
  }));

  // Delivery areas
  app.post('/admin/delivery', mustOwn, h(async (req, res) => {
    const raw = String(req.body.free_from || '').trim(), kobo = raw ? L.toKobo(raw) : null;
    if (raw && !kobo) return go(res, '/admin/catalog#areas', null, 'Free delivery needs an amount in naira, like 50000, or leave it empty.');
    await db.q('UPDATE businesses SET free_delivery_kobo = $2 WHERE id = $1', [req.biz.id, kobo || null]);
    go(res, '/admin/catalog#areas', kobo ? `Orders from ${L.naira(kobo)} now deliver free.` : 'Free delivery is off.');
  }));
  const readArea = (v) => { const name = L.clip(v.name, 60), fee_kobo = L.toKobo(v.fee); return name && fee_kobo != null ? { name, fee_kobo } : null; };
  app.post('/admin/areas', mustOwn, h(async (req, res) => {
    const a = readArea(req.body);
    if (!a) return go(res, '/admin/catalog', null, 'An area needs a name and a delivery fee.');
    await db.q('INSERT INTO delivery_areas (business_id, name, fee_kobo) VALUES ($1, $2, $3)', [req.biz.id, a.name, a.fee_kobo]);
    go(res, '/admin/catalog', 'Area added.');
  }));
  app.post('/admin/areas/:id', mustOwn, h(async (req, res) => {
    if (req.body.delete) { await db.q('DELETE FROM delivery_areas WHERE id = $1 AND business_id = $2', [req.params.id, req.biz.id]); return go(res, '/admin/catalog', 'Area removed.'); }
    const a = readArea(req.body);
    if (!a) return go(res, '/admin/catalog', null, 'An area needs a name and a delivery fee.');
    await db.q('UPDATE delivery_areas SET name = $3, fee_kobo = $4 WHERE id = $1 AND business_id = $2', [req.params.id, req.biz.id, a.name, a.fee_kobo]);
    go(res, '/admin/catalog', 'Area saved.');
  }));

  // ---------------------------------------------------------------- customers
  app.get('/admin/customers', mustOwn, h(async (req, res) => {
    const b = req.biz, amount = b.mode === 'bookings' ? 'price_kobo' : 'total_kobo', table = b.mode === 'bookings' ? 'bookings' : 'orders';
    const list = await db.q(`SELECT customer_phone AS phone, (array_agg(customer_name ORDER BY created_at DESC))[1] AS name, COUNT(*)::int AS count,
      COALESCE(SUM(${amount}) FILTER (WHERE status = 'done' OR payment = 'paid'), 0)::int AS spent, to_char(MAX(created_at) AT TIME ZONE 'Africa/Lagos', 'YYYY-MM-DD') AS last_day
      FROM ${table} WHERE business_id = $1 AND status NOT IN ('cancelled', 'awaiting_payment') GROUP BY customer_phone ORDER BY MAX(created_at) DESC LIMIT 500`, [b.id]);
    res.send(A.customers(ctx(req, { list })));
  }));

  // ---------------------------------------------------------------- online store
  app.get('/admin/store', mustOwn, (req, res) => res.send(A.store(ctx(req))));
  app.post('/admin/store', mustOwn, h(async (req, res) => {
    const v = req.body, theme = THEMES[v.theme] ? v.theme : 'adire', t = THEMES[theme];
    // Keep a colour only if the owner changed it from the theme's own.
    const own = (k, def) => (hexOk(v[k]) && v[k].toLowerCase() !== def.toLowerCase() ? v[k].toLowerCase() : '');
    await db.q('UPDATE businesses SET theme=$2, c_bg=$3, c_ink=$4, c_accent=$5, font=$6, hero=$7, headline=$8, tagline=$9 WHERE id=$1', [
      req.biz.id, theme, own('c_bg', t.bg), own('c_ink', t.ink), own('c_accent', t.accent),
      FONTS[v.font] && v.font !== t.font ? v.font : '', ['photo', 'split', 'type'].includes(v.hero) ? v.hero : 'photo',
      L.clip(v.headline, 60), L.clip(v.tagline, 120)]);
    // Shop layout: special layouts are for Business stores selling products; anything else stays the grid.
    await db.q('UPDATE businesses SET showcase = $2 WHERE id = $1', [req.biz.id, v.showcase === 'rail' && req.biz.mode === 'products' && isBusiness(req.biz, now()) ? 'rail' : 'grid']);
    go(res, '/admin/store', 'Published. Your store has the new look.');
  }));

  // ---------------------------------------------------------------- payments
  app.get('/admin/payments', mustOwn, (req, res) => {
    const sec = L.unseal(req.biz.paystack_secret_enc, secret);
    res.send(A.payments(ctx(req, { hasSecret: Boolean(sec), testMode: isTestKey(sec) })));
  });
  app.post('/admin/payments', mustOwn, h(async (req, res) => {
    const v = req.body, b = req.biz;
    const pub = String(v.paystack_public || '').trim(), newSec = String(v.paystack_secret || '').trim();
    let sealed = b.paystack_secret_enc;
    if (newSec) {
      if (!keysLookRight(pub, newSec)) return go(res, '/admin/payments', null, 'Those Paystack keys do not look right. Copy both from the same mode (test or live).');
      sealed = L.seal(newSec, secret);
    } else if (pub && pub !== b.paystack_public && sealed && !keysLookRight(pub, L.unseal(sealed, secret))) {
      return go(res, '/admin/payments', null, 'That public key does not match the saved secret key.');
    }
    const online = v.pay_online === 'on', transfer = v.pay_transfer === 'on', delivery = v.pay_delivery === 'on';
    const acct = String(v.bank_account_no || '').replace(/\D/g, '');
    if (online && !isPro(b, now())) return go(res, '/admin/payments', null, 'Paystack payments are part of Shop68 Pro. Go Pro under Plan, then turn this on.');
    if (online && !(pub && sealed)) return go(res, '/admin/payments', null, 'Add your Paystack public and secret keys to take online payments.');
    if (transfer && !(L.clip(v.bank_name, 40) && L.clip(v.bank_account_name, 60) && acct.length === 10)) return go(res, '/admin/payments', null, 'For bank transfer, fill in the bank, account name and 10-digit account number.');
    if (!online && !transfer && !delivery) return go(res, '/admin/payments', null, 'Turn on at least one way to pay.');
    const deposit = Math.min(100, Math.max(0, parseInt(v.deposit_pct, 10) || 0));
    if (b.mode === 'bookings' && deposit && !online) return go(res, '/admin/payments', null, 'Deposits are paid online, so turn on Paystack first.');
    await db.q('UPDATE businesses SET pay_delivery=$2, pay_transfer=$3, pay_online=$4, bank_name=$5, bank_account_name=$6, bank_account_no=$7, paystack_public=$8, paystack_secret_enc=$9, deposit_pct=$10 WHERE id=$1',
      [b.id, delivery, transfer, online, L.clip(v.bank_name, 40), L.clip(v.bank_account_name, 60), acct, pub, sealed, b.mode === 'bookings' ? deposit : 0]);
    go(res, '/admin/payments', 'Payments saved.');
  }));

  // ---------------------------------------------------------------- delete account
  // Needs the store link typed out and the password. Deleting the owner removes the store and everything under it.
  app.post('/admin/account/delete', mustOwn, h(async (req, res) => {
    const b = req.biz, v = req.body;
    if (b.demo) return go(res, '/admin/settings', null, 'Demo stores cannot be deleted.');
    if (String(v.confirm || '').trim().toLowerCase() !== b.slug) return go(res, '/admin/settings', null, `To delete, type your store link exactly: ${b.slug}`);
    const o = await db.one('SELECT pass_hash FROM owners WHERE id = $1', [req.owner.id]);
    if (!o || !L.checkPassword(String(v.password || ''), o.pass_hash)) return go(res, '/admin/settings', null, 'That password is not right. Nothing was deleted.');
    await db.q('DELETE FROM owners WHERE id = $1', [req.owner.id]);
    res.clearCookie('s68', { path: '/' });
    // A one-time note for the home page: shown once, gone on refresh, never in a link someone could share.
    res.cookie('s68note', 'deleted', { httpOnly: true, sameSite: 'lax', maxAge: 60000, path: '/' });
    res.redirect('/');
  }));

  // ---------------------------------------------------------------- settings
  app.get('/admin/settings', mustOwn, (req, res) => res.send(A.settings(ctx(req))));
  app.post('/admin/settings', mustOwn, h(async (req, res) => {
    const v = req.body, b = req.biz, name = L.clip(v.name, 60), wa = v.whatsapp ? L.phone(v.whatsapp) : '';
    if (!name) return go(res, '/admin/settings', null, 'Your business needs a name.');
    if (wa === null) return go(res, '/admin/settings', null, 'Enter a Nigerian WhatsApp number, like 0803 123 4567.');
    const hours = [0, 1, 2, 3, 4, 5, 6].map((i) => {
      if (v[`open${i}`] !== 'on') return null;
      const a = L.hm(v[`from${i}`]), c = L.hm(v[`to${i}`]);
      return a != null && c != null && c > a ? { open: v[`from${i}`], close: v[`to${i}`] } : 'bad';
    });
    if (hours.includes('bad')) return go(res, '/admin/settings', null, 'Each open day needs a closing time after its opening time.');
    const email = String(v.email || '').trim().toLowerCase();
    if (email && !L.emailOk(email)) return go(res, '/admin/settings', null, 'That email address does not look right.');
    const changed = email !== (req.owner.email || '');
    await db.q('UPDATE owners SET email = $2, alerts = $3, email_verified = CASE WHEN $4 THEN false ELSE email_verified END WHERE id = $1', [req.owner.id, email, v.alerts === 'on', changed]);
    if (changed && email) await app.locals.sendVerify(req, { ...req.owner, email });
    if (isBusiness(b, now()) && v.domain !== undefined) {
      const domain = String(v.domain || '').trim().toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/\/.*$/, '');
      if (domain && !/^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,}$/.test(domain)) return go(res, '/admin/settings', null, 'Type your domain like adirehouse.com.ng, without https:// or slashes.');
      if (domain && /shop68/.test(domain)) return go(res, '/admin/settings', null, 'Use a domain you own.');
      try { await db.q('UPDATE businesses SET domain = $2 WHERE id = $1', [b.id, domain]); } catch (e) {
        if (e.code === '23505') return go(res, '/admin/settings', null, 'That domain is already connected to another store.');
        throw e;
      }
    }
    await db.q('UPDATE businesses SET name=$2, about=$3, whatsapp=$4, address=$5, published=$6, hours=$7, slot_minutes=$8, capacity=$9, order_cutoff=$10 WHERE id=$1', [
      b.id, name, L.clip(v.about, 1200), wa, L.clip(v.address, 140), v.published === 'on', JSON.stringify(hours),
      [15, 30, 60].includes(+v.slot) ? +v.slot : b.slot_minutes, Math.min(50, Math.max(1, parseInt(v.capacity, 10) || b.capacity)),
      L.hm(v.cutoff) != null ? v.cutoff : b.order_cutoff]);
    go(res, '/admin/settings', 'Settings saved.');
  }));
}
