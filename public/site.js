const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

// Before / after slider: drag, tap or use the arrow keys.
const ba = document.querySelector('[data-ba]');
if (ba) {
  const handle = ba.querySelector('.ba-handle');
  const set = (pct) => { pct = Math.max(2, Math.min(98, pct)); ba.style.setProperty('--x', pct + '%'); handle.setAttribute('aria-valuenow', Math.round(pct)); };
  const fromEvent = (e) => { const r = ba.getBoundingClientRect(); set(((e.clientX - r.left) / r.width) * 100); };
  let drag = false;
  ba.addEventListener('pointerdown', (e) => { drag = true; ba.classList.remove('hint'); ba.setPointerCapture(e.pointerId); fromEvent(e); });
  ba.addEventListener('pointermove', (e) => drag && fromEvent(e));
  ba.addEventListener('pointerup', () => { drag = false; });
  handle.addEventListener('keydown', (e) => {
    const now = parseFloat(ba.style.getPropertyValue('--x')) || 50;
    if (e.key === 'ArrowLeft') { set(now - 5); e.preventDefault(); }
    if (e.key === 'ArrowRight') { set(now + 5); e.preventDefault(); }
  });
  // One gentle sweep the first time it comes into view, so people know it moves.
  if (!reduce && !matchMedia('(max-width: 760px)').matches) new IntersectionObserver(([en], io) => {
    if (!en.isIntersecting) return; io.disconnect();
    ba.classList.add('hint'); set(18); setTimeout(() => set(78), 900); setTimeout(() => { set(50); setTimeout(() => ba.classList.remove('hint'), 900); }, 1800);
  }, { threshold: 0.6 }).observe(ba);
}

// Image accordion: hover (mouse) or tap/focus opens a panel; the others squeeze to make room.
const acc = document.querySelector('[data-acc]');
if (acc) {
  const open = (p) => acc.querySelectorAll('.panel').forEach((x) => { x.classList.toggle('open', x === p); x.setAttribute('aria-expanded', x === p); });
  acc.querySelectorAll('.panel').forEach((p) => {
    p.addEventListener('click', () => open(p));
    p.addEventListener('focus', () => open(p));
    if (matchMedia('(hover: hover)').matches) p.addEventListener('mouseenter', () => open(p));
  });
}

// The main button leans toward the pointer a little.
const magnet = document.querySelector('[data-magnet]');
if (magnet && !reduce && matchMedia('(pointer: fine)').matches) {
  magnet.style.transition = 'transform .25s cubic-bezier(.16,1,.3,1)';
  magnet.addEventListener('pointermove', (e) => { const r = magnet.getBoundingClientRect(); magnet.style.transform = `translate(${(e.clientX - r.left - r.width / 2) * 0.18}px, ${(e.clientY - r.top - r.height / 2) * 0.3}px)`; });
  magnet.addEventListener('pointerleave', () => { magnet.style.transform = ''; });
}

// "Made for selling in Nigeria": tap a theme and the little store header takes its colours.
const nl = document.querySelector('[data-nl]');
if (nl) {
  const store = nl.querySelector('.nl-store');
  nl.querySelectorAll('[data-nl-theme]').forEach((b) => b.addEventListener('click', () => {
    nl.querySelectorAll('[data-nl-theme]').forEach((x) => x.setAttribute('aria-checked', x === b));
    store.style.setProperty('--nb', b.dataset.b); store.style.setProperty('--ni', b.dataset.i);
    store.style.setProperty('--na', b.dataset.a); store.style.setProperty('--nf', `'${b.dataset.f}'`);
  }));
}

// Theme gallery: show every theme on the same kind of store.
document.querySelectorAll('[data-sample]').forEach((b) => b.addEventListener('click', () => {
  document.querySelectorAll('[data-sample]').forEach((x) => x.setAttribute('aria-selected', x === b));
  document.querySelectorAll('iframe[data-theme]').forEach((f) => {
    const store = b.dataset.sample || f.dataset.best, url = `/${store}?theme=${f.dataset.theme}`;
    f.src = url; const full = f.closest('.tcard').querySelector('[data-full]'); if (full) full.href = url;
  });
}));

// Theme gallery: the big preview switches the real store to the theme you pick.
const tp = document.querySelector('[data-tp]');
if (tp) {
  let theme = 'adire', store = 'demofashion';
  const desk = tp.querySelector('[data-tp-desk]'), mob = tp.querySelector('[data-tp-mob]'), use = tp.querySelector('[data-tp-use]'), url = tp.querySelector('[data-tp-url]');
  const names = Object.fromEntries([...tp.querySelectorAll('[data-tp-theme]')].map((b) => [b.dataset.tpTheme, b.querySelector('b').textContent]));
  const show = () => {
    const src = `/${store}?theme=${theme}&embed=1`;
    tp.classList.add('swap');
    setTimeout(() => { desk.src = src; mob.src = src; }, 180);
    use.href = `/signup?theme=${theme}`; use.textContent = `Use ${names[theme]}`; url.textContent = `shop68.ng/${store}`;
  };
  [desk, mob].forEach((f) => f.addEventListener('load', () => tp.classList.remove('swap')));
  tp.querySelectorAll('[data-tp-theme]').forEach((b) => b.addEventListener('click', () => {
    tp.querySelectorAll('[data-tp-theme]').forEach((x) => x.setAttribute('aria-checked', x === b)); theme = b.dataset.tpTheme; show();
  }));
  tp.querySelectorAll('[data-tp-store]').forEach((b) => b.addEventListener('click', () => {
    tp.querySelectorAll('[data-tp-store]').forEach((x) => x.setAttribute('aria-pressed', x === b)); store = b.dataset.tpStore; show();
  }));
}

// Pricing: switch the prices between monthly and yearly. Without JavaScript the monthly prices show, with the yearly price under each.
const bill = document.querySelector('[data-bill]');
if (bill) {
  bill.querySelectorAll('[data-bill-k]').forEach((b) => b.addEventListener('click', () => {
    const y = b.dataset.billK === 'y';
    bill.querySelectorAll('[data-bill-k]').forEach((x) => x.setAttribute('aria-checked', x === b));
    document.querySelectorAll('.tier .amt[data-m]').forEach((a) => {
      a.querySelector('b').textContent = y ? a.dataset.y : a.dataset.m;
      a.querySelector('[data-per]').textContent = y ? 'a year' : 'a month';
    });
    document.querySelectorAll('.tier .amt-note[data-m]').forEach((n) => { n.textContent = y ? n.dataset.y : n.dataset.m; });
  }));
  bill.addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    const other = bill.querySelector('[aria-checked="false"]'); other.click(); other.focus(); e.preventDefault();
  });
}

// Opening hours: the page works out "Open now" or "Closed" from the store's hours and the time in Lagos,
// and keeps it right while the page stays open (or comes back from the back button).
(() => {
  const el = document.getElementById('store-hours');
  if (!el) return;
  let H; try { H = JSON.parse(el.textContent); } catch { return; }
  const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const hm = (s) => { const m = /^(\d{1,2}):(\d{2})$/.exec(String(s || '')); return m ? +m[1] * 60 + +m[2] : null; };
  const clock = (min) => { const h = Math.floor(min / 60), m = min % 60; return `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')}${h < 12 ? 'am' : 'pm'}`; };
  const status = () => {
    const t = new Date(Date.now() + 3600000), wd = t.getUTCDay(), mins = t.getUTCHours() * 60 + t.getUTCMinutes(), h = H[wd];   // Lagos is UTC+1 all year
    if (h && mins >= hm(h.open) && mins < hm(h.close)) return { open: true, text: `Open now · closes ${clock(hm(h.close))}` };
    for (let i = 0; i < 7; i++) {
      const d = (wd + i) % 7, x = H[d];
      if (x && (i > 0 || mins < hm(x.open))) return { open: false, text: `Closed · opens ${i === 0 ? '' : i === 1 ? 'tomorrow ' : DAYS[d] + ' '}${clock(hm(x.open))}` };
    }
    return { open: false, text: 'Closed' };
  };
  const paint = () => {
    const s = status();
    document.querySelectorAll('[data-hours-status]').forEach((n) => {
      const k = n.dataset.hoursStatus;
      n.textContent = k === 'head' ? (s.open ? 'Open now' : 'Hours') : k === 'short' ? s.text.replace(/^Open now · /, '') : s.text;
      if (k === 'full') n.classList.toggle('open', s.open);
    });
  };
  paint(); setInterval(paint, 60000); addEventListener('pageshow', paint);
})();
