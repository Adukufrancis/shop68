// Repaints "Open now" / "Closed · opens ..." every minute from the store's hours, in Lagos time,
// with the same code the server used (public/hours.js), so the two always agree.
import { hoursStatus } from './hours.js';
const el = document.getElementById('store-hours');
if (el) {
  let H = null; try { H = JSON.parse(el.textContent); } catch { /* leave the server's text */ }
  const paint = () => {
    const s = hoursStatus(H, Date.now());
    document.querySelectorAll('[data-hours-status]').forEach((n) => {
      const k = n.dataset.hoursStatus;
      n.textContent = k === 'head' ? (s.open ? 'Open now' : 'Hours') : k === 'short' ? s.short : s.text;
      if (k === 'full') n.classList.toggle('open', s.open);
    });
  };
  if (H) { paint(); setInterval(paint, 60000); addEventListener('pageshow', paint); }
}
