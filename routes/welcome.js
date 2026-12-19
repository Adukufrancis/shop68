import * as L from '../lib.js';
import * as W from '../views/welcome.js';
import { THEMES } from '../themes.js';

/** The set-up guide new owners see right after signing up: look, first item, delivery or hours, payment, done. */
export function mountWelcome(app, { db, h, mustOwn, host }) {
  const go = (res, step, extra = '') => res.redirect(`/admin/welcome?step=${step}${extra}`);
  const view = (req, extra) => W.step({ owner: req.owner, biz: req.biz, host: host(req), err: req.query.err, ...extra });

  app.get('/admin/welcome', mustOwn, h(async (req, res) => {
    const b = req.biz, step = Math.min(5, Math.max(1, parseInt(req.query.step, 10) || 1));
    const table = b.mode === 'bookings' ? 'services' : 'items';
    const first = await db.one(`SELECT * FROM ${table} WHERE business_id = $1 ORDER BY id LIMIT 1`, [b.id]);
    const areas = await db.q('SELECT * FROM delivery_areas WHERE business_id = $1 ORDER BY fee_kobo', [b.id]);
    if (step === 5 && !b.onboarded) await db.q('UPDATE businesses SET onboarded = true WHERE id = $1', [b.id]);
    res.send(view(req, { step, first, areas }));
  }));

  app.post('/admin/welcome/skip', mustOwn, h(async (req, res) => {
    await db.q('UPDATE businesses SET onboarded = true WHERE id = $1', [req.biz.id]);
    res.redirect('/admin');
  }));

  app.post('/admin/welcome/:step', mustOwn, h(async (req, res) => {
    const b = req.biz, v = req.body, step = req.params.step;
    if (step === 'look') {
      await db.q('UPDATE businesses SET theme = $2, tagline = $3 WHERE id = $1', [b.id, THEMES[v.theme] ? v.theme : b.theme, L.clip(v.tagline, 120)]);
      return go(res, 2);
    }
    if (step === 'first') {
      const name = L.clip(v.name, 80), price = L.toKobo(v.price);
      if (!name || price == null) return go(res, 2, `&err=${encodeURIComponent('Give it a name and a price in naira, like 15,000.')}`);
      if (b.mode === 'bookings') {
        const minutes = parseInt(v.minutes, 10);
        if (!(minutes >= 5 && minutes <= 600)) return go(res, 2, `&err=${encodeURIComponent('Choose how long it takes.')}`);
        await db.q('INSERT INTO services (business_id, name, price_kobo, minutes) VALUES ($1, $2, $3, $4)', [b.id, name, price, minutes]);
      } else {
        await db.q('INSERT INTO items (business_id, name, price_kobo, category) VALUES ($1, $2, $3, $4)', [b.id, name, price, L.clip(v.category, 40)]);
      }
      return go(res, 2, '&added=1');
    }
    if (step === 'delivery') {
      if (b.mode === 'bookings') {
        const preset = { week: ['09:00', '18:00', true, false], all: ['09:00', '19:00', true, true], late: ['10:00', '21:00', true, true] }[v.hours];
        if (preset) {
          const [o, c, sat, sun] = preset, day = { open: o, close: c };
          await db.q('UPDATE businesses SET hours = $2 WHERE id = $1', [b.id, JSON.stringify([sun ? day : null, day, day, day, day, day, sat ? day : null])]);
        }
        return go(res, 4);
      }
      const names = [].concat(v.area || []), fees = [].concat(v.fee || []);
      for (let i = 0; i < Math.min(names.length, 6); i++) {
        const name = L.clip(names[i], 60), fee = L.toKobo(fees[i]);
        if (name && fee != null) await db.q('INSERT INTO delivery_areas (business_id, name, fee_kobo) VALUES ($1, $2, $3)', [b.id, name, fee]);
      }
      const free = String(v.free_from || '').trim() ? L.toKobo(v.free_from) : null;
      await db.q('UPDATE businesses SET free_delivery_kobo = $2 WHERE id = $1', [b.id, free || null]);
      return go(res, 4);
    }
    if (step === 'pay') {
      const transfer = v.pay_transfer === 'on', delivery = v.pay_delivery === 'on', acct = String(v.bank_account_no || '').replace(/\D/g, '');
      if (!transfer && !delivery) return go(res, 4, `&err=${encodeURIComponent('Choose at least one way to get paid.')}`);
      if (transfer && !(L.clip(v.bank_name, 40) && L.clip(v.bank_account_name, 60) && acct.length === 10)) return go(res, 4, `&err=${encodeURIComponent('For bank transfer, fill in the bank, account name and 10-digit account number.')}`);
      await db.q('UPDATE businesses SET pay_delivery = $2, pay_transfer = $3, bank_name = $4, bank_account_name = $5, bank_account_no = $6 WHERE id = $1',
        [b.id, delivery, transfer, L.clip(v.bank_name, 40), L.clip(v.bank_account_name, 60), acct]);
      return go(res, 5);
    }
    res.redirect('/admin/welcome');
  }));
}
