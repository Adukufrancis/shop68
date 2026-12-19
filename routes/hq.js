import * as L from '../lib.js';
import * as Hq from '../views/hq.js';
import { proPriceKobo } from '../plans.js';

/** The Shop68 team's own page. Only phone numbers listed in HQ_PHONES (comma-separated) can open it. */
export function mountHq(app, { db, h, now, host, makeLink }) {
  const team = () => String(process.env.HQ_PHONES || '').split(',').map((p) => L.phone(p)).filter(Boolean);
  // Phone numbers are not proven at sign-up, so when HQ_EMAILS is set the team member must also have confirmed one of those emails.
  const teamEmails = () => String(process.env.HQ_EMAILS || '').split(',').map((e) => e.trim().toLowerCase()).filter(Boolean);
  const isTeam = (o) => Boolean(o) && team().includes(o.phone) && (!teamEmails().length || (o.email_verified && teamEmails().includes(String(o.email || '').toLowerCase())));
  if (team().length && !teamEmails().length) console.warn('HQ: set HQ_EMAILS too, so only confirmed team emails can open /hq.');
  const mustHq = (req, res, next) => (isTeam(req.owner) ? next() : res.status(404).send('Not found'));
  const back = (res, q, msg) => res.redirect(`/hq?${q ? `q=${encodeURIComponent(q)}&` : ''}msg=${encodeURIComponent(msg)}`);

  app.get('/hq', mustHq, h(async (req, res) => {
    const q = L.clip(req.query.q, 60), t = now(), month = new Date(+t - 30 * 86400000), week = new Date(+t - 7 * 86400000);
    const like = `%${(L.phone(q) || q.toLowerCase()).replace(/[%_]/g, '')}%`;
    const [totals, stores] = await Promise.all([
      db.one(`SELECT
        (SELECT COUNT(*) FROM businesses WHERE NOT demo)::int AS stores,
        (SELECT COUNT(*) FROM businesses WHERE created_at >= $2)::int AS new_week,
        (SELECT COUNT(*) FROM businesses WHERE plan IN ('pro','business') AND plan_until > $1 AND NOT demo)::int AS pro,
        (SELECT COUNT(*) FROM businesses WHERE suspended)::int AS suspended,
        (SELECT COUNT(*) FROM orders WHERE created_at >= $3 AND status NOT IN ('awaiting_payment','cancelled'))::int
          + (SELECT COUNT(*) FROM bookings WHERE created_at >= $3 AND status NOT IN ('awaiting_payment','cancelled'))::int AS sales_month,
        (SELECT COALESCE(SUM(total_kobo), 0) FROM orders WHERE created_at >= $3 AND status NOT IN ('awaiting_payment','cancelled'))::bigint
          + (SELECT COALESCE(SUM(price_kobo), 0) FROM bookings WHERE created_at >= $3 AND status NOT IN ('awaiting_payment','cancelled'))::bigint AS gmv_month,
        (SELECT COALESCE(SUM(amount_kobo), 0) FROM plan_payments WHERE status = 'paid' AND paid_at >= $3)::bigint AS paid_month`, [t, week, month]),
      db.q(`SELECT b.id, b.slug, b.name, b.mode, b.plan, b.plan_until, b.suspended, b.demo, b.domain, b.published, b.created_at, o.id AS owner_id, o.name AS owner, o.phone, o.email,
        (SELECT COUNT(*) FROM orders x WHERE x.business_id = b.id AND x.status NOT IN ('awaiting_payment','cancelled'))::int
          + (SELECT COUNT(*) FROM bookings x WHERE x.business_id = b.id AND x.status NOT IN ('awaiting_payment','cancelled'))::int AS sales
        FROM businesses b JOIN owners o ON o.id = b.owner_id
        WHERE $1 = '%%' OR lower(b.name) LIKE $1 OR b.slug LIKE $1 OR o.phone LIKE $1 OR lower(o.name) LIKE $1 OR lower(o.email) LIKE $1
        ORDER BY b.demo, b.created_at DESC LIMIT 200`, [like]),
    ]);
    res.send(Hq.home({ me: req.owner, totals: { ...totals, gmv_month: Number(totals.gmv_month), paid_month: Number(totals.paid_month) }, stores, q, msg: req.query.msg, now: t, price: proPriceKobo() }));
  }));

  app.post('/hq/b/:id/suspend', mustHq, h(async (req, res) => {
    const on = req.body.on === '1';
    const b = await db.one('UPDATE businesses SET suspended = $2 WHERE id = $1 RETURNING name', [req.params.id, on]);
    back(res, req.body.q, b ? `${b.name} is ${on ? 'suspended' : 'live again'}.` : 'Store not found.');
  }));
  app.post('/hq/b/:id/plan', mustHq, h(async (req, res) => {
    const months = Math.min(24, Math.max(0, parseInt(req.body.months, 10) || 0));
    const b = months
      ? await db.one(`UPDATE businesses SET plan = $4, plan_until = GREATEST(COALESCE(plan_until, $2), $2) + make_interval(months => $3) WHERE id = $1 RETURNING name`, [req.params.id, now(), months, req.body.tier === 'business' ? 'business' : 'pro'])
      : await db.one("UPDATE businesses SET plan = 'free', plan_until = NULL WHERE id = $1 RETURNING name", [req.params.id]);
    back(res, req.body.q, b ? (months ? `${b.name} got ${months} month${months > 1 ? 's' : ''} of ${req.body.tier === 'business' ? 'Business' : 'Pro'}.` : `${b.name} is on Free.`) : 'Store not found.');
  }));
  app.post('/hq/o/:id/reset', mustHq, h(async (req, res) => {
    const o = await db.one('SELECT id, name, phone FROM owners WHERE id = $1', [req.params.id]);
    if (!o) return back(res, req.body.q, 'Owner not found.');
    const link = host(req) + await makeLink(o.id);
    res.send(Hq.resetLink({ me: req.owner, o, link }));
  }));
}
