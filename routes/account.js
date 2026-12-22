import crypto from 'node:crypto';
import * as L from '../lib.js';
import * as Site from '../views/site.js';

const CODE_MINUTES = 15, LINK_HOURS = 24, MAX_TRIES = 5;

/** Forgotten passwords: a 6-digit code by email, or a one-time link from Shop68 support. */
export function mountAccount(app, { db, h, secret, now, host, send, setSession }) {
  const limit = L.limiter(10, 15 * 60000);
  const codeHash = (ownerId, code) => crypto.createHash('sha256').update(`${secret}|code|${ownerId}|${code}`).digest('hex');
  const linkHash = (token) => crypto.createHash('sha256').update(`${secret}|link|${token}`).digest('hex');

  /** Support makes a link for an owner who has no email (see routes/hq.js). */
  async function makeLink(ownerId) {
    const token = crypto.randomBytes(24).toString('base64url');
    await db.q('UPDATE resets SET used = true WHERE owner_id = $1 AND NOT used', [ownerId]);
    await db.q('INSERT INTO resets (owner_id, token_hash, expires_at) VALUES ($1, $2, $3)', [ownerId, linkHash(token), new Date(+now() + LINK_HOURS * 3600000)]);
    return `/reset/t/${token}`;
  }
  async function setPassword(res, ownerId, resetId, password) {
    const o = await db.one('UPDATE owners SET pass_hash = $2, session_v = session_v + 1 WHERE id = $1 RETURNING id, session_v', [ownerId, L.hashPassword(password)]);
    await db.q('UPDATE resets SET used = true WHERE owner_id = $1', [ownerId]);
    await db.q('DELETE FROM trusted_devices WHERE owner_id = $1', [ownerId]);   // a new password: every browser proves itself again
    setSession(res, o.id, o.session_v);
    res.redirect('/admin?msg=' + encodeURIComponent('Your password is changed. You are logged in.'));
  }

  app.get('/forgot', (req, res) => res.send(Site.forgot({})));
  app.post('/forgot', h(async (req, res) => {
    const ph = L.phone(req.body.phone);
    if (!ph) return res.status(400).send(Site.forgot({ error: 'Enter the phone number you signed up with.', v: req.body }));
    if (!limit(req.ip)) return res.status(429).send(Site.forgot({ error: 'Too many tries. Wait a few minutes and try again.', v: req.body }));
    const o = await db.one('SELECT id, name, email, email_verified FROM owners WHERE phone = $1', [ph]);
    // Codes go only to a confirmed email once email is switched on, so a mistyped address can't receive them.
    if (o && L.emailOk(o.email) && (o.email_verified || !process.env.RESEND_API_KEY)) {
      const code = String(crypto.randomInt(0, 1_000_000)).padStart(6, '0');
      await db.q('UPDATE resets SET used = true WHERE owner_id = $1 AND NOT used', [o.id]);
      await db.q('INSERT INTO resets (owner_id, token_hash, expires_at) VALUES ($1, $2, $3)', [o.id, codeHash(o.id, code), new Date(+now() + CODE_MINUTES * 60000)]);
      await send({ to: o.email, subject: `Your Shop68 code is ${code}`, lines: [`Hello ${o.name.split(' ')[0]},`, `Your code to set a new Shop68 password is ${code}. It works for ${CODE_MINUTES} minutes.`, 'If you did not ask for this, ignore this email. Your password stays the same.'] });
    }
    // The same answer whether or not the number has a store, so this page can't be used to look people up.
    res.redirect(`/reset?phone=${encodeURIComponent(ph)}`);
  }));

  app.get('/reset', (req, res) => res.send(Site.reset({ v: { phone: L.phoneShown(L.phone(req.query.phone) || '') }, sent: true })));
  app.post('/reset', h(async (req, res) => {
    const v = req.body, fail = (error, code = 400) => res.status(code).send(Site.reset({ error, v: { phone: v.phone } }));
    if (!limit(req.ip)) return fail('Too many tries. Wait a few minutes and try again.', 429);
    const ph = L.phone(v.phone), code = String(v.code || '').replace(/\D/g, '');
    if (String(v.password || '').length < 8) return fail('Use a new password of at least 8 characters.');
    const o = ph && await db.one('SELECT id FROM owners WHERE phone = $1', [ph]);
    const r = o && await db.one('SELECT * FROM resets WHERE owner_id = $1 AND NOT used AND expires_at > $2 ORDER BY id DESC LIMIT 1', [o.id, now()]);
    if (!r) return fail('That code has run out or is wrong. Ask for a new one.');
    if (r.tries >= MAX_TRIES) return fail('Too many wrong codes. Ask for a new one.');
    if (code.length !== 6 || codeHash(o.id, code) !== r.token_hash) {
      await db.q('UPDATE resets SET tries = tries + 1 WHERE id = $1', [r.id]);
      return fail('That code is not right. Check the email and try again.');
    }
    await setPassword(res, o.id, r.id, v.password);
  }));

  const byLink = (token) => db.one('SELECT * FROM resets WHERE token_hash = $1 AND NOT used AND expires_at > $2', [linkHash(String(token)), now()]);
  app.get('/reset/t/:token', h(async (req, res) => {
    const r = await byLink(req.params.token);
    res.status(r ? 200 : 410).send(Site.resetLink({ token: req.params.token, gone: !r }));
  }));
  app.post('/reset/t/:token', h(async (req, res) => {
    if (!limit(req.ip)) return res.status(429).send(Site.resetLink({ token: req.params.token, error: 'Too many tries. Wait a few minutes.' }));
    const r = await byLink(req.params.token);
    if (!r) return res.status(410).send(Site.resetLink({ token: req.params.token, gone: true }));
    if (String(req.body.password || '').length < 8) return res.status(400).send(Site.resetLink({ token: req.params.token, error: 'Use a new password of at least 8 characters.' }));
    await setPassword(res, r.owner_id, r.id, req.body.password);
  }));

  // ---- confirming an email address: a signed link, valid only while the email is unchanged.
  const mailOn = () => Boolean(process.env.RESEND_API_KEY);
  const verifyToken = (id, email) => crypto.createHmac('sha256', secret).update(`verify|${id}|${email}`).digest('base64url').slice(0, 32);
  const resendLimit = L.limiter(4, 60 * 60000);
  /** Email the owner a link to confirm their address. Call after sign-up or when the email changes. */
  async function sendVerify(req, owner) {
    if (!L.emailOk(owner.email)) return;
    const link = `${host(req)}/verify-email?o=${owner.id}&t=${verifyToken(owner.id, owner.email)}`;
    return send({ to: owner.email, subject: 'Confirm your email for Shop68', lines: [`Hello ${String(owner.name || '').split(' ')[0]},`, 'Tap the button to confirm this is your email. We use it for new-order alerts and to help you if you forget your password.'], link: { text: 'Confirm my email', href: link } });
  }
  app.get('/verify-email', h(async (req, res) => {
    const id = parseInt(req.query.o, 10), o = id && await db.one('SELECT id, email FROM owners WHERE id = $1', [id]);
    const ok = o && L.emailOk(o.email) && String(req.query.t || '') === verifyToken(o.id, o.email);
    if (ok) await db.q('UPDATE owners SET email_verified = true WHERE id = $1', [o.id]);
    const msg = ok ? 'Your email is confirmed. Thank you!' : 'That link has expired or the email has changed. Send a new one from your dashboard.';
    res.redirect(req.owner ? `/admin?${ok ? 'msg' : 'err'}=${encodeURIComponent(msg)}` : `/login?${ok ? 'confirmed=1' : 'expired=1'}`);
  }));
  app.post('/admin/verify/resend', h(async (req, res) => {
    if (!req.owner) return res.redirect('/login');
    if (!resendLimit(req.owner.id)) return res.redirect('/admin?err=' + encodeURIComponent('We have sent a few already. Check your spam folder, or try again in an hour.'));
    const sent = await sendVerify(req, req.owner);
    if (sent === false && mailOn()) return res.redirect('/admin?err=' + encodeURIComponent('We could not send the email just now. Please try again in a few minutes.'));
    res.redirect('/admin?msg=' + encodeURIComponent(`We sent a new link to ${req.owner.email}.`));
  }));

  return { makeLink, sendVerify, mailOn };
}
