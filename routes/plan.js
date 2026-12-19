import express from 'express';
import * as L from '../lib.js';
import * as A from '../views/admin.js';
import { priceFor } from '../plans.js';

const TIERS = ['pro', 'business'];

/** Paying Shop68 for Pro, with Shop68's own Paystack account (PAYSTACK_SECRET_KEY in Render). */
export function mountPlan(app, { db, h, mustOwn, now, host, pay }) {
  const platformKey = () => process.env.PAYSTACK_SECRET_KEY || '';
  const go = (res, msg, err) => res.redirect(`/admin/plan?${msg ? `msg=${encodeURIComponent(msg)}` : `err=${encodeURIComponent(err)}`}`);

  /** Adds the months once, however many times Paystack tells us. */
  async function applyPayment(ref, amountKobo) {
    return db.tx(async (t) => {
      const p = await t.one("UPDATE plan_payments SET status = 'paid', paid_at = $3 WHERE ref = $1 AND status = 'pending' AND amount_kobo <= $2 RETURNING *", [ref, amountKobo, now()]);
      if (!p) return false;
      await t.q(`UPDATE businesses SET plan = $4, plan_until = GREATEST(COALESCE(plan_until, $2), $2) + make_interval(months => $3) WHERE id = $1`, [p.business_id, now(), p.months, TIERS.includes(p.plan) ? p.plan : 'pro']);
      return true;
    });
  }

  app.get('/admin/plan', mustOwn, h(async (req, res) => {
    const history = await db.q("SELECT * FROM plan_payments WHERE business_id = $1 AND status = 'paid' ORDER BY paid_at DESC LIMIT 24", [req.biz.id]);
    res.send(A.plan({ owner: req.owner, biz: req.biz, host: host(req), msg: req.query.msg, err: req.query.err, history, now: now(), ready: Boolean(platformKey()) }));
  }));

  app.post('/admin/plan', mustOwn, h(async (req, res) => {
    const months = req.body.months === '12' ? 12 : 1, tier = req.body.tier === 'business' ? 'business' : 'pro';
    let email = req.owner.email;
    if (!L.emailOk(email)) {
      if (!L.emailOk(req.body.email)) return go(res, null, 'Add your email address. Paystack sends your receipt there.');
      email = String(req.body.email).trim().toLowerCase();
      await db.q('UPDATE owners SET email = $2 WHERE id = $1', [req.owner.id, email]);
    }
    if (!platformKey()) return go(res, null, 'Payments for Pro are not switched on yet. Please try again later.');
    const ref = `P68${req.biz.id}${L.newCode()}`, amount = priceFor(months, tier);
    await db.q('INSERT INTO plan_payments (business_id, ref, months, amount_kobo, plan) VALUES ($1, $2, $3, $4, $5)', [req.biz.id, ref, months, amount, tier]);
    try {
      const url = await pay.start(platformKey(), { email, amountKobo: amount, reference: ref, callbackUrl: `${host(req)}/admin/plan/paid`, metadata: { shop68_plan: tier, months, store: req.biz.slug } });
      res.redirect(303, url);
    } catch (e) {
      console.error('plan start', e.message);
      go(res, null, 'We could not reach Paystack. Please try again in a minute.');
    }
  }));

  // Paystack brings the owner back here; we ask Paystack before believing it.
  app.get('/admin/plan/paid', mustOwn, h(async (req, res) => {
    const ref = String(req.query.reference || req.query.trxref || '');
    const p = ref && await db.one('SELECT * FROM plan_payments WHERE ref = $1 AND business_id = $2', [ref, req.biz.id]);
    if (!p) return res.redirect('/admin/plan');
    if (p.status === 'paid') return go(res, `You are on ${p.plan === 'business' ? 'Business' : 'Pro'}. Thank you!`);
    try {
      if (await pay.paid(platformKey(), ref, p.amount_kobo) && await applyPayment(ref, p.amount_kobo)) return go(res, `You are on ${p.plan === 'business' ? 'Business' : 'Pro'}. Thank you!`);
    } catch (e) { console.error('plan verify', e.message); }
    go(res, null, 'Paystack has not confirmed the payment yet. If money left your account, it will show here within a few minutes.');
  }));

  app.post('/hooks/paystack-shop68', express.raw({ type: '*/*', limit: '200kb' }), h(async (req, res) => {
    const raw = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
    if (!platformKey() || !pay.signedBy(platformKey(), raw, req.get('x-paystack-signature'))) return res.status(401).end();
    let ev; try { ev = JSON.parse(raw.toString('utf8')); } catch { return res.status(400).end(); }
    if (ev.event === 'charge.success' && ev.data?.currency === 'NGN') await applyPayment(String(ev.data.reference || ''), Number(ev.data.amount) || 0);
    res.sendStatus(200);
  }));

  return { applyPayment };
}
