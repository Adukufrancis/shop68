// Opening hours, shared by the server (views/store.js) and the browser (public/hours-live.js),
// so the status a page is sent with and the one it repaints every minute can never disagree.
// Times are always Africa/Lagos (WAT, UTC+1 all year, no daylight saving), whatever the server's or
// the visitor's own time zone. hours: [Sunday..Saturday], each null (closed) or { open: 'HH:MM', close: 'HH:MM' }.
// A close at or before the open means the store is open past midnight (e.g. 18:00 to 02:00).

export const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const LAGOS_MS = 60 * 60 * 1000;

export const hm = (s) => { const m = /^(\d{1,2}):(\d{2})$/.exec(String(s || '')); return m ? +m[1] * 60 + +m[2] : null; };
export const clock = (min) => { min = ((min % 1440) + 1440) % 1440; const h = Math.floor(min / 60), m = min % 60; return `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')}${h < 12 ? 'am' : 'pm'}`; };

/** Weekday (0 = Sunday) and minutes past midnight in Lagos for a moment in time (ms since epoch or a Date). */
export function lagosNow(when) {
  const t = new Date(+when + LAGOS_MS);
  return { weekday: t.getUTCDay(), minutes: t.getUTCHours() * 60 + t.getUTCMinutes() };
}

const span = (h) => { const o = hm(h?.open), c = hm(h?.close); return o == null || c == null ? null : { o, c: c <= o ? c + 1440 : c }; };

/** { open, text, short } for the store right now. short drops the "Open now · " part. */
export function hoursStatus(hours, when = Date.now()) {
  const list = Array.isArray(hours) ? hours : [];
  const { weekday: wd, minutes: m } = lagosNow(when);
  // Still open from last night's late hours?
  const y = span(list[(wd + 6) % 7]);
  if (y && y.c > 1440 && m < y.c - 1440) return done(true, `Open now · closes ${clock(y.c)}`);
  const t = span(list[wd]);
  if (t && m >= t.o && m < t.c) return done(true, `Open now · closes ${clock(t.c)}${t.c > 1440 ? ' (after midnight)' : ''}`);
  for (let i = 0; i < 7; i++) {
    const d = (wd + i) % 7, x = span(list[d]);
    if (!x || (i === 0 && m >= x.o)) continue;
    const left = i === 0 ? x.o - m : null;
    const when2 = i === 0 ? (left <= 90 ? `in ${left < 60 ? `${left} min` : left === 60 ? '1 hour' : `${Math.floor(left / 60)} hr ${left % 60} min`}, at ${clock(x.o)}` : `today at ${clock(x.o)}`)
      : i === 1 ? `tomorrow at ${clock(x.o)}` : `${DAYS[d]} at ${clock(x.o)}`;
    return done(false, `Closed · opens ${when2}`);
  }
  return done(false, 'Closed');
}
const done = (open, text) => ({ open, text, short: text.replace(/^Open now · /, '') });
