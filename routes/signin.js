import crypto from 'node:crypto';
import * as L from '../lib.js';
import * as Site from '../views/site.js';

const CODE_MINUTES = 10, MAX_TRIES = 5, MAX_SENDS = 3, RESEND_AFTER_S = 60, TRUST_DAYS = 30;

/** Log in: phone and password, then, on a browser this owner hasn't used before, a 6-digit code sent to their
 *  confirmed email. A browser that passes the code is remembered for 30 days (cookie s68dev).
 *  The code step is on when email can be sent (app.locals.loginCodes, true when RESEND_API_KEY is set) and the
 *  owner's email is confirmed; otherwise the password alone signs in, as before, so nobody is locked out. */
export function mountSignin(app, { db, h, secret, now, send, setSession, signInLimit }) {
  app.locals.loginCodes ??= Boolean(process.env.RESEND_API_KEY);
  const secure = process.env.NODE_ENV === 'production';
  const hash = (kind, v) => crypto.createHmac('sha256', secret).update(`${kind}|${v}`).digest('hex');
  const masked = (e) => { const [u, d] = String(e).split('@'); return `${u.slice(0, 2)}${'•'.repeat(Math.max(2, Math.min(6, u.length - 2)))}@${d}`; };
  const pending = (req) => { const v = L.readSession(L.cookies(req).s68pend, secret); const m = /^(\d+)-(\d+)$/.exec(v || ''); return m ? { owner: +m[1], code: +m[2] } : null; };

  async function trusted(req, ownerId) {
    const tok = String(L.cookies(req).s68dev || '');
    if (!/^[A-Za-z0-9_-]{30,60}$/.test(tok)) return false;
    return Boolean(await db.one('SELECT id FROM trusted_devices WHERE owner_id = $1 AND token_hash = $2 AND expires_at > $3', [ownerId, hash('dev', tok), now()]));
  }
  async function trust(res, ownerId) {
    const tok = crypto.randomBytes(32).toString('base64url');
    await db.q('INSERT INTO trusted_devices (owner_id, token_hash, expires_at) VALUES ($1, $2, $3)', [ownerId, hash('dev', tok), new Date(+now() + TRUST_DAYS * 86400000)]);
    res.cookie('s68dev', tok, { httpOnly: true, sameSite: 'lax', secure, maxAge: TRUST_DAYS * 86400000, path: '/' });
  }
  async function sendCode(o, rowId, purpose = 'login') {
    const code = String(crypto.randomInt(0, 1_000_000)).padStart(6, '0');
    await db.q('UPDATE login_codes SET code_hash = $2, expires_at = $3, sent_at = $4, tries = 0 WHERE id = $1', [rowId, hash(`code|${rowId}`, code), new Date(+now() + CODE_MINUTES * 60000), now()]);
    const hi = `Hello ${String(o.name).split(' ')[0]},`;
    if (purpose === 'verify') return send({ to: o.email, subject: `${code} is your Shop68 confirmation code`, lines: [hi, `Your code to confirm this email for Shop68 is ${code}. It works for ${CODE_MINUTES} minutes.`, 'We send new orders, bookings and sign-in codes to this address. If you didn’t sign up for Shop68, ignore this email.'] });
    return send({ to: o.email, subject: `${code} is your Shop68 sign-in code`, lines: [hi, `Your code to log in to Shop68 is ${code}. It works for ${CODE_MINUTES} minutes.`, 'If you didn’t just try to log in, someone may know your password. Change it now with “Forgot password?” on the log-in page.'] });
  }

  app.post('/login', h(async (req, res) => {
    const v = req.body, ph = L.phone(v.phone);
    if (!signInLimit(req.ip)) return res.status(429).send(Site.login({ error: 'Too many tries. Wait a few minutes and try again.', v }));
    const o = ph && await db.one('SELECT id, name, email, email_verified, pass_hash, session_v FROM owners WHERE phone = $1', [ph]);
    if (!o || !L.checkPassword(String(v.password || ''), o.pass_hash)) return res.status(401).send(Site.login({ error: 'That phone number and password do not match.', v }));
    const needsCode = app.locals.loginCodes && o.email_verified && L.emailOk(o.email) && !(await trusted(req, o.id));
    if (!needsCode) { setSession(res, o.id, o.session_v); return res.redirect('/admin'); }
    await db.q("UPDATE login_codes SET used = true WHERE owner_id = $1 AND NOT used AND purpose = 'login'", [o.id]);
    const row = await db.one("INSERT INTO login_codes (owner_id, code_hash, expires_at) VALUES ($1, '', $2) RETURNING id", [o.id, now()]);
    if (!(await sendCode(o, row.id))) return res.status(503).send(Site.login({ error: 'We could not send your sign-in code just now. Wait a minute and try again.', v }));
    res.cookie('s68pend', L.signSession(`${o.id}-${row.id}`, secret, CODE_MINUTES / 1440), { httpOnly: true, sameSite: 'lax', secure, maxAge: CODE_MINUTES * 60000, path: '/' });
    res.redirect(303, '/login/code');
  }));

  async function load(req) {
    const p = pending(req);
    if (!p) return null;
    const row = await db.one('SELECT c.*, o.email, o.name, o.session_v FROM login_codes c JOIN owners o ON o.id = c.owner_id WHERE c.id = $1 AND c.owner_id = $2 AND NOT c.used AND c.purpose = \'login\'', [p.code, p.owner]);
    return row && row.tries < MAX_TRIES ? row : null;
  }
  const again = (res) => { res.clearCookie('s68pend', { path: '/' }); return res.redirect('/login?expired_code=1'); };

  app.get('/login/code', h(async (req, res) => {
    const row = await load(req);
    if (!row) return again(res);
    res.send(Site.loginCode({ email: masked(row.email), note: req.query.sent ? 'A new code is on its way.' : '', error: req.query.wait ? 'Wait a minute before asking for another code.' : '' }));
  }));
  app.post('/login/code', h(async (req, res) => {
    if (!signInLimit(req.ip)) return res.status(429).send(Site.loginCode({ email: '', error: 'Too many tries. Wait a few minutes and try again.' }));
    const row = await load(req);
    if (!row) return again(res);
    const code = String(req.body.code || '').replace(/\D/g, '');
    if (+row.expires_at <= +now()) return res.status(400).send(Site.loginCode({ email: masked(row.email), error: 'That code has expired. Send a new one below.' }));
    const ok = code.length === 6 && crypto.timingSafeEqual(Buffer.from(hash(`code|${row.id}`, code)), Buffer.from(row.code_hash.padEnd(64, '0').slice(0, 64)));
    if (!ok) {
      const r = await db.one('UPDATE login_codes SET tries = tries + 1 WHERE id = $1 RETURNING tries', [row.id]);
      if (r.tries >= MAX_TRIES) { await db.q('UPDATE login_codes SET used = true WHERE id = $1', [row.id]); res.clearCookie('s68pend', { path: '/' }); return res.status(400).send(Site.login({ error: 'Too many wrong codes. Log in again to get a new one.' })); }
      return res.status(400).send(Site.loginCode({ email: masked(row.email), error: `That code isn’t right. ${MAX_TRIES - r.tries} ${MAX_TRIES - r.tries === 1 ? 'try' : 'tries'} left.` }));
    }
    await db.q('UPDATE login_codes SET used = true WHERE id = $1', [row.id]);
    res.clearCookie('s68pend', { path: '/' });
    if (req.body.remember) await trust(res, row.owner_id);
    setSession(res, row.owner_id, row.session_v);
    res.redirect(303, '/admin');
  }));
  app.post('/login/code/resend', h(async (req, res) => {
    const row = await load(req);
    if (!row) return again(res);
    if (row.sends >= MAX_SENDS || +now() - +row.sent_at < RESEND_AFTER_S * 1000) return res.redirect(303, '/login/code?wait=1');
    await db.q('UPDATE login_codes SET sends = sends + 1 WHERE id = $1', [row.id]);
    await sendCode(row, row.id);
    res.redirect(303, '/login/code?sent=1');
  }));

  // ---------------------------------------------------------------- confirming the email at sign-up
  // With email set up, a new owner (or one who changed their email) enters a 6-digit code before using the dashboard.
  const codeOk = (row, code) => code.length === 6 && crypto.timingSafeEqual(Buffer.from(hash(`code|${row.id}`, code)), Buffer.from(row.code_hash.padEnd(64, '0').slice(0, 64)));
  async function verifyRow(owner, fresh = false) {
    let row = await db.one("SELECT * FROM login_codes WHERE owner_id = $1 AND purpose = 'verify' AND NOT used AND tries < $2 ORDER BY id DESC LIMIT 1", [owner.id, MAX_TRIES]);
    if (!row || fresh) {
      await db.q("UPDATE login_codes SET used = true WHERE owner_id = $1 AND purpose = 'verify' AND NOT used", [owner.id]);
      row = await db.one("INSERT INTO login_codes (owner_id, code_hash, expires_at, purpose) VALUES ($1, '', $2, 'verify') RETURNING *", [owner.id, now()]);
      row.sentOk = await sendCode(owner, row.id, 'verify');
    }
    return row;
  }
  const after = async (owner) => ((await db.one('SELECT onboarded FROM businesses WHERE owner_id = $1', [owner.id]))?.onboarded ? '/admin' : '/admin/welcome');
  const page = (owner, x = {}) => Site.verifyEmail({ email: owner.email, ...x });

  app.get('/signup/verify', h(async (req, res) => {
    if (!req.owner) return res.redirect('/login');
    if (req.owner.email_verified || !app.locals.loginCodes) return res.redirect(await after(req.owner));
    const row = await verifyRow(req.owner);
    res.send(page(req.owner, { note: req.query.sent ? 'A new code is on its way.' : '', error: row.sentOk === false ? 'We could not send the code just now. Wait a minute, then send a new one.' : req.query.wait ? 'Wait a minute before asking for another code.' : '' }));
  }));
  app.post('/signup/verify', h(async (req, res) => {
    if (!req.owner) return res.redirect('/login');
    if (req.owner.email_verified) return res.redirect(303, await after(req.owner));
    const row = await db.one("SELECT * FROM login_codes WHERE owner_id = $1 AND purpose = 'verify' AND NOT used AND tries < $2 ORDER BY id DESC LIMIT 1", [req.owner.id, MAX_TRIES]);
    if (!row) return res.redirect(303, '/signup/verify');
    const code = String(req.body.code || '').replace(/\D/g, '');
    if (+row.expires_at <= +now()) return res.status(400).send(page(req.owner, { error: 'That code has expired. Send a new one below.' }));
    if (!codeOk(row, code)) {
      const r = await db.one('UPDATE login_codes SET tries = tries + 1 WHERE id = $1 RETURNING tries', [row.id]);
      const left = MAX_TRIES - r.tries;
      return res.status(400).send(page(req.owner, { error: left > 0 ? `That code isn’t right. ${left} ${left === 1 ? 'try' : 'tries'} left.` : 'Too many wrong codes. Send a new one below.' }));
    }
    await db.q('UPDATE login_codes SET used = true WHERE id = $1', [row.id]);
    await db.q('UPDATE owners SET email_verified = true WHERE id = $1', [req.owner.id]);
    await trust(res, req.owner.id);   // this browser just proved the email: no sign-in code here next time
    res.redirect(303, await after(req.owner));
  }));
  app.post('/signup/verify/resend', h(async (req, res) => {
    if (!req.owner) return res.redirect('/login');
    const last = await db.one("SELECT sent_at FROM login_codes WHERE owner_id = $1 AND purpose = 'verify' ORDER BY id DESC LIMIT 1", [req.owner.id]);
    const recent = await db.one("SELECT COUNT(*)::int AS n FROM login_codes WHERE owner_id = $1 AND purpose = 'verify' AND sent_at > $2", [req.owner.id, new Date(+now() - 3600000)]);
    if ((last && +now() - +last.sent_at < RESEND_AFTER_S * 1000) || recent.n >= 6) return res.redirect(303, '/signup/verify?wait=1');
    await verifyRow(req.owner, true);
    res.redirect(303, '/signup/verify?sent=1');
  }));
  app.post('/signup/verify/email', h(async (req, res) => {
    if (!req.owner) return res.redirect('/login');
    const email = String(req.body.email || '').trim().toLowerCase();
    if (!L.emailOk(email)) return res.status(400).send(page(req.owner, { error: 'Enter a working email address.' }));
    const recent = await db.one("SELECT COUNT(*)::int AS n FROM login_codes WHERE owner_id = $1 AND purpose = 'verify' AND sent_at > $2", [req.owner.id, new Date(+now() - 3600000)]);
    if (recent.n >= 6) return res.redirect(303, '/signup/verify?wait=1');
    await db.q('UPDATE owners SET email = $2, email_verified = false WHERE id = $1', [req.owner.id, email]);
    await verifyRow({ ...req.owner, email }, true);
    res.redirect(303, '/signup/verify?sent=1');
  }));
}
