import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { makeDb } from './db.js';
import * as L from './lib.js';
import * as Site from './views/site.js';
import { paystack } from './pay.js';
import { mountAdmin } from './routes/admin.js';
import { mountStore, salesRules } from './routes/store.js';
import { mountAssistant } from './routes/assistant.js';
import { mountAccount } from './routes/account.js';
import { mountPlan } from './routes/plan.js';
import { mountHq } from './routes/hq.js';
import { mailer } from './mailer.js';
import { makeAlerts } from './alerts.js';
import { mountSignin } from './routes/signin.js';
import { isBusiness } from './plans.js';
import { THEMES } from './themes.js';
import { mountWelcome } from './routes/welcome.js';
import { ensureDemos } from './demo.js';

const here = path.dirname(fileURLToPath(import.meta.url));

export async function createApp({ db = makeDb(), secret = process.env.SESSION_SECRET, now = () => new Date(), fetchImpl = fetch, sweepEvery = 5 * 60000, send = mailer(fetchImpl) } = {}) {
  if (!secret || secret.length < 16) throw new Error('Set SESSION_SECRET to a long random string (16+ characters).');
  await db.migrate();
  if (process.env.DEMO_STORES !== 'off') await ensureDemos(db).catch((e) => console.error('demo stores', e.message));
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use('/static', express.static(path.join(here, 'public'), { maxAge: '7d' }));
  // Browsers and search engines ask for these at the root.
  app.get('/favicon.ico', (req, res) => res.sendFile(path.join(here, 'public/brand/favicon.ico'), { maxAge: '7d' }));
  app.get('/apple-touch-icon.png', (req, res) => res.sendFile(path.join(here, 'public/brand/apple-touch-icon.png'), { maxAge: '7d' }));
  app.use((req, res, next) => {
    res.set({ 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'same-origin' });
    // Pages are made fresh for each visit (opening hours, stock, prices), so browsers check back instead of showing an old copy.
    res.set('Cache-Control', 'no-cache');
    // The store editor shows the store in a frame on our own pages only.
    res.set('Content-Security-Policy', "frame-ancestors 'self'");
    // Forms only from our own pages (the sign-in cookie is SameSite=Lax as well). Paystack's webhook has no Origin.
    if (req.method === 'POST' && req.headers.origin && new URL(req.headers.origin).host !== req.headers.host) return res.status(403).send('Forbidden');
    next();
  });
  app.use(/^(?!\/hooks\/|\/admin\/assistant\/try)/, express.urlencoded({ extended: false, limit: '64kb' }));
  const h = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
  // Record ids in links are whole numbers. Anything else is a page that doesn't exist (not a database error).
  app.param(['id', 'pid'], (req, res, next, val) => (/^\d{1,9}$/.test(val) ? next() : res.status(404).send(Site.notFound())));
  const signInLimit = L.limiter(10, 15 * 60000), customerLimit = L.limiter(30, 60 * 60000);
  const host = (req) => process.env.PUBLIC_URL || `${req.protocol}://${req.get('host')}`;

  // ---- Business plan: a store on its own domain. adirehouse.com.ng/ shows /adirehouse, and its links keep working.
  const mainHost = () => { try { return new URL(process.env.PUBLIC_URL).hostname.replace(/^www\./, ''); } catch { return ''; } };
  app.use(h(async (req, res, next) => {
    const hn = String(req.hostname || '').toLowerCase().replace(/^www\./, '');
    if (!hn || hn === mainHost() || /(^localhost$|^127\.|\.onrender\.com$)/.test(hn) || /^\/(static|p|hooks)\//.test(req.path) || /^\/(favicon\.ico|apple-touch-icon\.png|robots\.txt)$/.test(req.path)) return next();
    const b = await db.one("SELECT slug, plan, plan_until FROM businesses WHERE domain = $1 AND NOT suspended", [hn]);
    if (!b || !isBusiness(b, now())) return next();
    if (/^\/(admin|login|signup|logout|forgot|reset|hq)(\/|$)/.test(req.path)) return res.redirect((process.env.PUBLIC_URL || '') + req.originalUrl);
    if (req.path !== `/${b.slug}` && !req.path.startsWith(`/${b.slug}/`)) req.url = `/${b.slug}${req.url === '/' || req.url.startsWith('/?') ? req.url.slice(1) : req.url}`;
    next();
  }));

  // ---- who is signed in
  app.use(h(async (req, res, next) => {
    // The cookie holds "<owner id>v<session version>"; a password reset raises the version and signs out old sessions.
    const [id, ver] = String(L.readSession(L.cookies(req).s68, secret) || '').split('v');
    req.owner = /^\d+$/.test(id) ? await db.one('SELECT id, name, phone, email, email_verified, alerts, session_v FROM owners WHERE id = $1 AND session_v = $2', [id, parseInt(ver, 10) || 0]) : null;
    next();
  }));
  const setSession = (res, id, v = 0) => res.cookie('s68', L.signSession(`${id}v${v}`, secret), { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', maxAge: 30 * 86400000, path: '/' });
  const mustOwn = h(async (req, res, next) => {
    if (!req.owner) return res.redirect('/login');
    // With email set up, the dashboard waits until the owner has confirmed their email with a code.
    if (app.locals.loginCodes && !req.owner.email_verified) return res.redirect('/signup/verify');
    req.biz = await db.one('SELECT * FROM businesses WHERE owner_id = $1', [req.owner.id]);
    if (!req.biz) return res.redirect('/signup');
    next();
  });

  // ---------------------------------------------------------------- home, sign up, log in
  app.get('/', (req, res) => {
    const deleted = L.cookies(req).s68note === 'deleted';
    if (deleted) res.clearCookie('s68note', { path: '/' });
    res.send(Site.home(req.owner, deleted));
  });
  app.get('/signup', (req, res) => (req.owner ? res.redirect('/admin') : res.send(Site.signup({ v: { theme: req.query.theme } }))));
  app.get('/themes', (req, res) => res.send(Site.themes()));
  app.post('/signup', h(async (req, res) => {
    const v = req.body;
    const fail = (error) => res.status(400).send(Site.signup({ error, v }));
    if (!signInLimit(req.ip)) return fail('Too many tries. Wait a few minutes and try again.');
    // Step 1 is just the account. Business name, type and link get placeholders here and are chosen in the set-up guide.
    const name = L.clip(v.name, 60), ph = L.phone(v.phone), email = String(v.email || '').trim().toLowerCase();
    const business = L.clip(v.business, 60) || `${name.split(' ')[0]}'s store`;
    const mode = ['products', 'food', 'bookings'].includes(v.mode) ? v.mode : 'products';
    if (!name) return fail('Enter your name.');
    if (!L.emailOk(email)) return fail('Enter your email address. We send new orders and password codes there.');
    if (!ph) return fail('Enter a Nigerian phone number, like 0803 123 4567.');
    if (String(v.password || '').length < 8) return fail('Use a password of at least 8 characters.');
    let slug = v.slug ? L.slugify(v.slug) : '';
    if (v.slug && !L.slugOk(slug)) return fail('Choose a store link of 3 to 30 small letters or numbers.');
    if (!slug) {
      const base = (L.slugify(name) || 'store').slice(0, 22);
      for (let i = 0; i < 8 && !slug; i++) {
        const tryIt = `${base}${i ? Math.floor(1000 + Math.random() * 9000) : ''}`;
        if (L.slugOk(tryIt) && !(await db.one('SELECT 1 FROM businesses WHERE slug = $1', [tryIt]))) slug = tryIt;
      }
      slug ||= `store${Date.now().toString(36)}`;
    }
    if (v.agree !== 'on') return fail('Please agree to the Terms and Privacy Policy to open your store.');
    try {
      const id = await db.tx(async (t) => {
        const o = await t.one('INSERT INTO owners (phone, name, pass_hash, email) VALUES ($1, $2, $3, $4) RETURNING id', [ph, name, L.hashPassword(v.password), email]);
        await t.q('INSERT INTO businesses (owner_id, slug, name, mode, whatsapp, theme, onboarded) VALUES ($1, $2, $3, $4, $5, $6, false)', [o.id, slug, business, mode, ph, THEMES[v.theme] ? v.theme : 'adire']);
        return o.id;
      });
      setSession(res, id);
      // With email set up, the next step is the 6-digit code that confirms the email; otherwise the confirm link as before.
      if (app.locals.loginCodes) return res.redirect('/signup/verify');
      await app.locals.sendVerify(req, { id, name, email });
      res.redirect('/admin/welcome');
    } catch (e) {
      if (e.code !== '23505') throw e;
      return fail(/slug/.test(e.constraint || e.detail) ? `shop68.ng/${slug} is taken. Try another link.` : 'That phone number already has a store. Log in instead.');
    }
  }));
  app.get('/login', (req, res) => (req.owner ? res.redirect('/admin') : res.send(Site.login({ note: req.query.confirmed ? 'Your email is confirmed. Log in to continue.' : '', error: req.query.expired ? 'That link has expired. Log in and send a new one from your dashboard.' : req.query.expired_code ? 'Your sign-in code has expired. Log in again to get a new one.' : '' }))));
  // For Render's health check and any uptime monitor: 200 only when the database answers.
  app.get('/healthz', h(async (req, res) => {
    try { await db.one('SELECT 1 AS ok'); res.set('Cache-Control', 'no-store').json({ ok: true }); }
    catch { res.status(503).json({ ok: false }); }
  }));
  app.get('/help', (req, res) => res.send(Site.help()));
  app.get('/terms', (req, res) => res.send(Site.terms()));
  app.get('/privacy', (req, res) => res.send(Site.privacy()));
  app.get('/pricing', (req, res) => res.redirect(301, '/#pricing'));
  app.get('/robots.txt', (req, res) => res.type('text/plain').send(`User-agent: *\nDisallow: /admin\nDisallow: /hq\nDisallow: /hooks/\nSitemap: ${host(req)}/sitemap.xml\n`));
  app.get('/sitemap.xml', h(async (req, res) => {
    const stores = await db.q('SELECT slug FROM businesses WHERE published AND NOT suspended ORDER BY id LIMIT 45000');
    const urls = ['/', '/signup', '/help', '/terms', '/privacy', ...stores.map((s) => `/${s.slug}`)];
    res.type('application/xml').send(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls.map((u) => `<url><loc>${L.esc(host(req) + u)}</loc></url>`).join('')}</urlset>`);
  }));
  app.post('/logout', (req, res) => { res.clearCookie('s68', { path: '/' }); res.redirect('/'); });

  app.get('/p/:id', h(async (req, res) => {
    const p = /^\d+$/.test(req.params.id) && await db.one('SELECT mime, data FROM photos WHERE id = $1', [req.params.id]);
    if (!p) return res.status(404).end();
    res.set({ 'Content-Type': p.mime, 'Cache-Control': 'public, max-age=31536000, immutable' }).send(p.data);
  }));

  if (process.env.NODE_ENV === 'production') {
    for (const k of ['PUBLIC_URL', 'RESEND_API_KEY', 'MAIL_FROM', 'SUPPORT_EMAIL', 'LEGAL_NAME']) if (!process.env[k]) console.warn(`[launch] ${k} is not set. See README, "Before launch".`);
  }
  const alerts = makeAlerts({ db, send });
  const sales = salesRules(db, { onNew: alerts }), pay = paystack(fetchImpl);
  mountSignin(app, { db, h, secret, now, send, setSession, signInLimit });
  const { makeLink, sendVerify } = mountAccount(app, { db, h, secret, now, host, send, setSession });
  app.locals.sendVerify = sendVerify;
  mountHq(app, { db, h, now, host, makeLink });
  mountPlan(app, { db, h, mustOwn, now, host, pay });
  mountWelcome(app, { db, h, mustOwn, host });
  mountAdmin(app, { db, h, mustOwn, secret, now, host, sales });
  mountAssistant(app, { db, h, mustOwn, secret, now, host, fetchImpl });
  mountStore(app, { db, h, secret, now, host, pay, sales, limit: customerLimit });
  if (sweepEvery) setInterval(() => sales.sweep().catch((e) => console.error('sweep', e.message)), sweepEvery).unref();

  app.use((req, res) => res.status(404).send(Site.notFound()));
  app.use((err, req, res, next) => { console.error(err); res.status(500).send('Something went wrong. Please try again.'); });
  app.locals.sales = sales;
  return app;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT) || 3000;
  createApp().then((app) => app.listen(port, () => console.log(`Shop68 on http://localhost:${port}`)))
    .catch((e) => { console.error(e.message); process.exit(1); });
}
