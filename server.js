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

const here = path.dirname(fileURLToPath(import.meta.url));

export async function createApp({ db = makeDb(), secret = process.env.SESSION_SECRET, now = () => new Date(), fetchImpl = fetch, sweepEvery = 5 * 60000 } = {}) {
  if (!secret || secret.length < 16) throw new Error('Set SESSION_SECRET to a long random string (16+ characters).');
  await db.migrate();
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use('/static', express.static(path.join(here, 'public'), { maxAge: '7d' }));
  // Browsers and search engines ask for these at the root.
  app.get('/favicon.ico', (req, res) => res.sendFile(path.join(here, 'public/brand/favicon.ico'), { maxAge: '7d' }));
  app.get('/apple-touch-icon.png', (req, res) => res.sendFile(path.join(here, 'public/brand/apple-touch-icon.png'), { maxAge: '7d' }));
  app.use((req, res, next) => {
    res.set({ 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'same-origin' });
    // The store editor shows the store in a frame on our own pages only.
    res.set('Content-Security-Policy', "frame-ancestors 'self'");
    // Forms only from our own pages (the sign-in cookie is SameSite=Lax as well). Paystack's webhook has no Origin.
    if (req.method === 'POST' && req.headers.origin && new URL(req.headers.origin).host !== req.headers.host) return res.status(403).send('Forbidden');
    next();
  });
  app.use(/^(?!\/hooks\/|\/admin\/assistant\/try)/, express.urlencoded({ extended: false, limit: '64kb' }));
  const h = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
  const signInLimit = L.limiter(10, 15 * 60000), customerLimit = L.limiter(30, 60 * 60000);
  const host = (req) => process.env.PUBLIC_URL || `${req.protocol}://${req.get('host')}`;

  // ---- who is signed in
  app.use(h(async (req, res, next) => {
    const id = L.readSession(L.cookies(req).s68, secret);
    req.owner = id ? await db.one('SELECT id, name, phone FROM owners WHERE id = $1', [id]) : null;
    next();
  }));
  const setSession = (res, id) => res.cookie('s68', L.signSession(id, secret), { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', maxAge: 30 * 86400000, path: '/' });
  const mustOwn = h(async (req, res, next) => {
    if (!req.owner) return res.redirect('/login');
    req.biz = await db.one('SELECT * FROM businesses WHERE owner_id = $1', [req.owner.id]);
    if (!req.biz) return res.redirect('/signup');
    next();
  });

  // ---------------------------------------------------------------- home, sign up, log in
  app.get('/', (req, res) => res.send(Site.home(req.owner)));
  app.get('/signup', (req, res) => (req.owner ? res.redirect('/admin') : res.send(Site.signup({}))));
  app.post('/signup', h(async (req, res) => {
    const v = req.body;
    const fail = (error) => res.status(400).send(Site.signup({ error, v }));
    if (!signInLimit(req.ip)) return fail('Too many tries. Wait a few minutes and try again.');
    const name = L.clip(v.name, 60), business = L.clip(v.business, 60), slug = L.slugify(v.slug), ph = L.phone(v.phone);
    const mode = ['products', 'food', 'bookings'].includes(v.mode) ? v.mode : 'products';
    if (!name || !business) return fail('Fill in your name and your business name.');
    if (!ph) return fail('Enter a Nigerian phone number, like 0803 123 4567.');
    if (!L.slugOk(slug)) return fail('Choose a store link of 3 to 30 small letters or numbers.');
    if (String(v.password || '').length < 8) return fail('Use a password of at least 8 characters.');
    try {
      const id = await db.tx(async (t) => {
        const o = await t.one('INSERT INTO owners (phone, name, pass_hash) VALUES ($1, $2, $3) RETURNING id', [ph, name, L.hashPassword(v.password)]);
        await t.q('INSERT INTO businesses (owner_id, slug, name, mode, whatsapp) VALUES ($1, $2, $3, $4, $5)', [o.id, slug, business, mode, ph]);
        return o.id;
      });
      setSession(res, id);
      res.redirect('/admin?msg=' + encodeURIComponent('Your store is ready. Follow the steps below to finish it.'));
    } catch (e) {
      if (e.code !== '23505') throw e;
      return fail(/slug/.test(e.constraint || e.detail) ? `shop68.ng/${slug} is taken. Try another link.` : 'That phone number already has a store. Log in instead.');
    }
  }));
  app.get('/login', (req, res) => (req.owner ? res.redirect('/admin') : res.send(Site.login({}))));
  app.post('/login', h(async (req, res) => {
    const v = req.body, ph = L.phone(v.phone);
    if (!signInLimit(req.ip)) return res.status(429).send(Site.login({ error: 'Too many tries. Wait a few minutes and try again.', v }));
    const o = ph && await db.one('SELECT id, pass_hash FROM owners WHERE phone = $1', [ph]);
    if (!o || !L.checkPassword(String(v.password || ''), o.pass_hash)) return res.status(401).send(Site.login({ error: 'That phone number and password do not match.', v }));
    setSession(res, o.id);
    res.redirect('/admin');
  }));
  app.post('/logout', (req, res) => { res.clearCookie('s68', { path: '/' }); res.redirect('/'); });

  app.get('/p/:id', h(async (req, res) => {
    const p = /^\d+$/.test(req.params.id) && await db.one('SELECT mime, data FROM photos WHERE id = $1', [req.params.id]);
    if (!p) return res.status(404).end();
    res.set({ 'Content-Type': p.mime, 'Cache-Control': 'public, max-age=31536000, immutable' }).send(p.data);
  }));

  const sales = salesRules(db), pay = paystack(fetchImpl);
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
