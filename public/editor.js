// Store editor: every change shows in the preview straight away; Save makes it live.
const form = document.querySelector('[data-editor]');
if (form) {
  const frame = form.querySelector('[data-frame]');
  const val = (n) => { const el = form.querySelector(`[name="${n}"]:checked`) || form.querySelector(`[name="${n}"]:not([type=radio])`); return el ? el.value : ''; };
  const lum = (hex) => { const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
  const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
  const send = () => {
    const d = { bg: val('c_bg'), ink: val('c_ink'), accent: val('c_accent'), font: val('font'), hero: val('hero'), headline: val('headline'), tagline: val('tagline') };
    form.querySelector('[data-contrast]').hidden = ratio(d.bg, d.ink) >= 4.5;
    frame.contentWindow && frame.contentWindow.postMessage({ shop68: d }, location.origin);
  };
  form.addEventListener('change', (e) => {
    const t = e.target;
    if (t.name === 'theme') {   // a theme sets all three colours and its font
      form.querySelector('[name=c_bg]').value = t.dataset.bg;
      form.querySelector('[name=c_ink]').value = t.dataset.ink;
      form.querySelector('[name=c_accent]').value = t.dataset.accent;
      const f = form.querySelector(`[name=font][value="${t.dataset.font}"]`); if (f) f.checked = true;
    }
    form.querySelector('[data-dirty]').hidden = false;
    send();
  });
  form.addEventListener('input', () => { form.querySelector('[data-dirty]').hidden = false; send(); });
  frame.addEventListener('load', send);
  form.querySelectorAll('[data-size]').forEach((b) => b.addEventListener('click', () => {
    form.querySelectorAll('[data-size]').forEach((x) => x.classList.toggle('on', x === b));
    form.querySelector('.device').classList.toggle('desk', b.dataset.size === 'desk');
  }));
}
