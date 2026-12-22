import * as L from '../lib.js';
import * as W from '../views/welcome.js';
import { THEMES, hexOk } from '../themes.js';

/**
 * The set-up guide after creating an account (step 1 is the sign-up form):
 * 2 your business, 3 personalise, 4 payments (and delivery or hours), 5 first product or service, 6 launch.
 */
export function mountWelcome(app, { db, h, mustOwn, host }) {
  const go = (res, step, extra = '') => res.redirect(`/admin/welcome?step=${step}${extra}`);
  const fail = (res, step, msg) => go(res, step, `&err=${encodeURIComponent(msg)}`);

  app.get('/admin/welcome', mustOwn, h(async (req, res) => {
    const b = req.biz, table = b.mode === 'bookings' ? 'services' : 'items';
    const first = await db.one(`SELECT * FROM ${table} WHERE business_id = $1 ORDER BY id LIMIT 1`, [b.id]);
    // Coming back later without a step: pick up where they left off. Every step keeps what was saved.
    const resume = first ? 5 : /'s store$/.test(b.name) ? 2 : 3;
    const step = Math.min(6, Math.max(2, parseInt(req.query.step, 10) || resume));
    const areas = await db.q('SELECT * FROM delivery_areas WHERE business_id = $1 ORDER BY fee_kobo', [b.id]);
    if (step === 6 && !b.onboarded) await db.q('UPDATE businesses SET onboarded = true WHERE id = $1', [b.id]);
    res.send(W.step({ owner: req.owner, biz: b, host: host(req), err: req.query.err, step, first, areas }));
  }));

  app.post('/admin/welcome/skip', mustOwn, h(async (req, res) => {
    await db.q('UPDATE businesses SET onboarded = true WHERE id = $1', [req.biz.id]);
    res.redirect('/admin');
  }));

  app.post('/admin/welcome/:step', mustOwn, h(async (req, res) => {
    const b = req.biz, v = req.body, step = req.params.step;

    if (step === 'business') {
      const name = L.clip(v.business, 60), mode = ['products', 'food', 'bookings'].includes(v.mode) ? v.mode : b.mode;
      if (!name) return fail(res, 2, 'Enter your business name.');
      // The type can change only before anything has been added.
      const used = (await db.one('SELECT (SELECT COUNT(*) FROM items WHERE business_id = $1) + (SELECT COUNT(*) FROM services WHERE business_id = $1) AS n', [b.id])).n > 0;
      await db.q('UPDATE businesses SET name = $2, mode = $3 WHERE id = $1', [b.id, name, used ? b.mode : mode]);
      return go(res, 3);
    }

    if (step === 'look') {
      const slug = L.slugify(v.slug || b.slug);
      if (!L.slugOk(slug)) return fail(res, 3, 'Choose a store link of 3 to 30 small letters or numbers.');
      const theme = THEMES[v.theme] ? v.theme : b.theme;
      const accent = hexOk(v.accent) && v.accent.toLowerCase() !== THEMES[theme].accent.toLowerCase() ? v.accent.toLowerCase() : '';
      try {
        await db.q('UPDATE businesses SET slug = $2, theme = $3, c_accent = $4, tagline = $5 WHERE id = $1', [b.id, slug, theme, accent, L.clip(v.tagline, 120)]);
      } catch (e) {
        if (e.code === '23505') return fail(res, 3, `shop68.ng/${slug} is taken. Try another link.`);
        throw e;
      }
      return go(res, 4);
    }

    if (step === 'pay') {
      const transfer = v.pay_transfer === 'on', delivery = v.pay_delivery === 'on', acct = String(v.bank_account_no || '').replace(/\D/g, '');
      if (!transfer && !delivery) return fail(res, 4, 'Choose at least one way to get paid.');
      if (transfer && !(L.clip(v.bank_name, 40) && L.clip(v.bank_account_name, 60) && acct.length === 10)) return fail(res, 4, 'For bank transfer, fill in the bank, account name and 10-digit account number.');
      await db.q('UPDATE businesses SET pay_delivery = $2, pay_transfer = $3, bank_name = $4, bank_account_name = $5, bank_account_no = $6 WHERE id = $1',
        [b.id, delivery, transfer, L.clip(v.bank_name, 40), L.clip(v.bank_account_name, 60), acct]);
      if (b.mode === 'bookings') {
        const preset = { week: ['09:00', '18:00', true, false], all: ['09:00', '19:00', true, true], late: ['10:00', '21:00', true, true] }[v.hours];
        if (preset) {
          const [o, c, sat, sun] = preset, day = { open: o, close: c };
          await db.q('UPDATE businesses SET hours = $2 WHERE id = $1', [b.id, JSON.stringify([sun ? day : null, day, day, day, day, day, sat ? day : null])]);
        }
      } else {
        const names = [].concat(v.area || []), fees = [].concat(v.fee || []);
        for (let i = 0; i < Math.min(names.length, 6); i++) {
          const name = L.clip(names[i], 60), fee = L.toKobo(fees[i]);
          // Going back and forward again doesn't add the same area twice: a repeated name updates its fee.
          if (name && fee != null && !(await db.one('UPDATE delivery_areas SET fee_kobo = $3 WHERE business_id = $1 AND lower(name) = lower($2) RETURNING id', [b.id, name, fee]))) await db.q('INSERT INTO delivery_areas (business_id, name, fee_kobo) VALUES ($1, $2, $3)', [b.id, name, fee]);
        }
        const free = String(v.free_from || '').trim() ? L.toKobo(v.free_from) : null;
        await db.q('UPDATE businesses SET free_delivery_kobo = $2 WHERE id = $1', [b.id, free || null]);
      }
      return go(res, 5);
    }

    if (step === 'first') {
      // The guide adds the first one only; more are added from the catalogue, where the plan limit applies.
      const has = await db.one(`SELECT 1 FROM ${b.mode === 'bookings' ? 'services' : 'items'} WHERE business_id = $1 LIMIT 1`, [b.id]);
      if (has) return go(res, 5);
      const name = L.clip(v.name, 80), price = L.toKobo(v.price), description = L.clip(v.description, 600);
      if (!name || price == null) return fail(res, 5, 'Give it a name and a price in naira, like 15,000.');
      if (b.mode === 'bookings') {
        const minutes = parseInt(v.minutes, 10);
        if (!(minutes >= 5 && minutes <= 600)) return fail(res, 5, 'Choose how long it takes.');
        await db.q('INSERT INTO services (business_id, name, description, price_kobo, minutes) VALUES ($1, $2, $3, $4, $5)', [b.id, name, description, price, minutes]);
      } else {
        await db.q('INSERT INTO items (business_id, name, description, price_kobo, category) VALUES ($1, $2, $3, $4, $5)', [b.id, name, description, price, L.clip(v.category, 40)]);
      }
      return go(res, 5);
    }
    res.redirect('/admin/welcome');
  }));
}
