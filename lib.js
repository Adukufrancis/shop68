import crypto from 'node:crypto';

// ---------- text ----------
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const clip = (s, n) => String(s ?? '').trim().slice(0, n);

// ---------- money: stored in kobo, typed and shown in naira ----------
export function toKobo(naira) {
  const n = Number(String(naira ?? '').replace(/[₦,\s]/g, ''));
  return Number.isFinite(n) && n >= 0 && n <= 100_000_000 ? Math.round(n * 100) : null;
}
export const naira = (kobo) => '₦' + (kobo / 100).toLocaleString('en-NG', { maximumFractionDigits: 2 });

// ---------- Nigerian phone numbers: kept as 234XXXXXXXXXX ----------
export function phone(s) {
  let d = String(s ?? '').replace(/\D/g, '');
  if (d.startsWith('0') && d.length === 11) d = '234' + d.slice(1);
  else if (d.length === 10 && /^[789]/.test(d)) d = '234' + d;
  return /^234[789]\d{9}$/.test(d) ? d : null;
}
export const phoneShown = (p) => (p && p.startsWith('234') ? '0' + p.slice(3) : p || '');
export const waLink = (p, text) => `https://wa.me/${p}?text=${encodeURIComponent(text)}`;

// ---------- page addresses ----------
const RESERVED = new Set(['dashboard', 'login', 'logout', 'signup', 'p', 'static', 'admin', 'api', 'about', 'help', 'terms', 'privacy', 'shop68', 'www', 'app', 'support', 'forgot', 'reset', 'hq', 'hooks', 'pricing', 'robots', 'sitemap', 'blog', 'contact', 'plans', 'billing', 'settings', 'account', 'store', 'stores', 'shop', 'themes', 'demos', 'welcome', 'features', 'healthz', 'refunds']);
export function slugify(s) {
  return String(s ?? '').toLowerCase().normalize('NFKD').replace(/[^\w\s-]/g, '').replace(/[\s_-]+/g, '').slice(0, 30);
}
export const slugOk = (s) => /^[a-z0-9]{3,30}$/.test(s) && !RESERVED.has(s);
export const newCode = () => Array.from(crypto.randomBytes(6), (b) => 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'[b % 31]).join('');

// ---------- time: Nigeria is UTC+1 all year (no daylight saving) ----------
const OFFSET = 60 * 60 * 1000;
/** Lagos wall-clock parts for a Date. */
export function lagos(d = new Date()) {
  const t = new Date(d.getTime() + OFFSET);
  return { date: t.toISOString().slice(0, 10), minutes: t.getUTCHours() * 60 + t.getUTCMinutes(), weekday: t.getUTCDay() };
}
/** A Date for a Lagos date ("2026-12-21") and minutes after midnight. */
export const at = (date, minutes) => new Date(Date.parse(date + 'T00:00:00Z') + minutes * 60000 - OFFSET);
export const addDays = (date, n) => new Date(Date.parse(date + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10);
export const weekdayOf = (date) => new Date(date + 'T00:00:00Z').getUTCDay();
export const hm = (s) => { const m = /^(\d{1,2}):(\d{2})$/.exec(String(s ?? '')); return m && +m[1] < 24 && +m[2] < 60 ? +m[1] * 60 + +m[2] : null; };
export const clock = (min) => { const h = Math.floor(min / 60), m = min % 60; return `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')}${h < 12 ? 'am' : 'pm'}`; };
export const duration = (m) => (m < 60 ? `${m} min` : `${Math.floor(m / 60)} hr${m % 60 ? ` ${m % 60} min` : ''}`);
export const dayLabel = (date) => new Date(date + 'T12:00:00Z').toLocaleDateString('en-NG', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });

/**
 * Free start times (minutes after midnight) on one day.
 * hours: that weekday's {open, close} or null. taken: [{start, end}] in minutes for live bookings that day.
 * A time is free while fewer than `capacity` bookings overlap the service's length, and the service ends by closing.
 * Today, only times at least 30 minutes from now.
 */
export function freeSlots({ hours, step, minutes, capacity, taken, nowMinutes = -1 }) {
  if (!hours) return [];
  const open = hm(hours.open), close = hm(hours.close);
  if (open == null || close == null || close <= open) return [];
  const out = [];
  for (let s = open; s + minutes <= close; s += step) {
    if (s < nowMinutes + 30) continue;
    const clash = taken.filter((b) => b.start < s + minutes && b.end > s).length;
    if (clash < capacity) out.push(s);
  }
  return out;
}

/** The first day an order can be delivered: tomorrow, or the day after when ordered past the cut-off. */
/** Food delivery days a customer can pick: from the first day the cut-off allows, only days the business is open
 * (every day if no hours are set), up to `count` days and never more than 30 days ahead. */
export function deliveryDays(biz, now = new Date(), count = 14) {
  const first = firstDeliveryDay(biz.order_cutoff, now), hrs = Array.isArray(biz.hours) ? biz.hours : [];
  const anyHours = hrs.some(Boolean), out = [];
  for (let i = 0; i <= 30 && out.length < count; i++) {
    const d = addDays(first, i), wd = new Date(d + 'T12:00:00Z').getUTCDay();
    if (!anyHours || hrs[wd]) out.push(d);
  }
  return out;
}
export function firstDeliveryDay(cutoff, now = new Date()) {
  const { date, minutes } = lagos(now);
  const c = hm(cutoff) ?? 18 * 60;
  return addDays(date, minutes >= c ? 2 : 1);
}

// ---------- passwords and sign-in cookie ----------
export function hashPassword(pw) {
  const salt = crypto.randomBytes(16);
  return `s1$${salt.toString('hex')}$${crypto.scryptSync(pw, salt, 32).toString('hex')}`;
}
export function checkPassword(pw, stored) {
  const [, salt, hash] = String(stored).split('$');
  if (!salt || !hash) return false;
  const got = crypto.scryptSync(pw, Buffer.from(salt, 'hex'), 32);
  return crypto.timingSafeEqual(got, Buffer.from(hash, 'hex'));
}
const DAY = 86400000;
export function signSession(ownerId, secret, days = 30) {
  const body = `${ownerId}.${Date.now() + days * DAY}`;
  return `${body}.${crypto.createHmac('sha256', secret).update(body).digest('base64url')}`;
}
export function readSession(token, secret) {
  const [id, exp, mac] = String(token ?? '').split('.');
  if (!id || !exp || !mac) return null;
  const want = crypto.createHmac('sha256', secret).update(`${id}.${exp}`).digest('base64url');
  if (mac.length !== want.length || !crypto.timingSafeEqual(Buffer.from(mac), Buffer.from(want))) return null;
  return Number(exp) > Date.now() ? id : null;
}
export function cookies(req) {
  const dec = (x) => { try { return decodeURIComponent(x); } catch { return x; } };   // a malformed cookie is ignored, not a crash
  return Object.fromEntries(String(req.headers.cookie || '').split(';').map((c) => c.trim().split('=')).filter((p) => p[0]).map(([k, ...v]) => [k, dec(v.join('='))]));
}

// ---------- a small per-address limiter (one server; resets on restart) ----------
export function limiter(max, windowMs) {
  const hits = new Map();
  return (key) => {
    const now = Date.now();
    const h = (hits.get(key) || []).filter((t) => now - t < windowMs);
    h.push(now); hits.set(key, h);
    if (hits.size > 50_000) hits.clear();
    return h.length <= max;
  };
}

// ---------- photos: JPEG, PNG or WebP by their first bytes ----------
export function imageType(buf) {
  if (buf.length > 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg';
  if (buf.length > 8 && buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png';
  if (buf.length > 12 && buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP') return 'image/webp';
  return null;
}

// ---------- secrets kept in the database (a business's Paystack secret key) ----------
const keyFrom = (secret) => crypto.createHash('sha256').update('shop68-data:' + secret).digest();
export function seal(text, secret) {
  const iv = crypto.randomBytes(12), c = crypto.createCipheriv('aes-256-gcm', keyFrom(secret), iv);
  const body = Buffer.concat([c.update(String(text), 'utf8'), c.final()]);
  return ['v1', iv.toString('base64url'), c.getAuthTag().toString('base64url'), body.toString('base64url')].join('.');
}
export function unseal(sealed, secret) {
  const [v, iv, tag, body] = String(sealed || '').split('.');
  if (v !== 'v1') return '';
  try {
    const d = crypto.createDecipheriv('aes-256-gcm', keyFrom(secret), Buffer.from(iv, 'base64url'));
    d.setAuthTag(Buffer.from(tag, 'base64url'));
    return Buffer.concat([d.update(Buffer.from(body, 'base64url')), d.final()]).toString('utf8');
  } catch { return ''; }
}
export const emailOk = (s) => /^[^\s@]{1,64}@[^\s@]{1,190}\.[a-z]{2,}$/i.test(String(s || ''));

/** Delivery fee for an area, after the store's free-delivery threshold. */
export const deliveryFee = (biz, area, subtotalKobo) => (!area ? 0 : biz.free_delivery_kobo && subtotalKobo >= biz.free_delivery_kobo ? 0 : area.fee_kobo);
