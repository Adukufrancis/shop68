// Inside the editor's preview frame: apply the owner's unsaved choices.
const FONTS = { bricolage: 'Bricolage Grotesque', fraunces: 'Fraunces', unbounded: 'Unbounded' };
const lum = (hex) => { const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
addEventListener('message', (e) => {
  if (e.origin !== location.origin || !e.data || !e.data.shop68) return;
  const d = e.data.shop68, r = document.documentElement.style;
  r.setProperty('--bg', d.bg); r.setProperty('--ink', d.ink); r.setProperty('--accent', d.accent);
  r.setProperty('--on-accent', ratio(d.accent, '#111111') >= ratio(d.accent, '#ffffff') ? '#111111' : '#ffffff');
  if (FONTS[d.font]) r.setProperty('--display', `"${FONTS[d.font]}"`);
  r.colorScheme = lum(d.bg) < 0.25 ? 'dark' : 'light';
  document.body.className = document.body.className.replace(/hero-\w+/, `hero-${d.hero}`);
  const h = document.querySelector('[data-live=headline]'), t = document.querySelector('[data-live=tagline]');
  if (h) h.textContent = d.headline || document.querySelector('.brandmark span').textContent;
  if (t) { t.textContent = d.tagline; t.hidden = !d.tagline; }
});
// Links inside the preview stay inside it and never place orders.
document.addEventListener('submit', (e) => e.preventDefault(), true);
