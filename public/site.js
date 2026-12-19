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

// "Made for selling in Nigeria": the example on the left follows the point you're reading.
const stage = document.querySelector('[data-why]'), list = document.querySelector('[data-why-list]');
if (stage && list) {
  const items = [...list.children];
  const show = (k) => {
    stage.querySelectorAll('.demo').forEach((d) => d.classList.toggle('on', d.dataset.k === String(k)));
    items.forEach((li) => li.classList.toggle('on', li.dataset.k === String(k)));
  };
  items.forEach((li) => { li.addEventListener('mouseenter', () => show(li.dataset.k)); li.addEventListener('click', () => show(li.dataset.k)); });
  if (matchMedia('(min-width: 921px)').matches) {
    const io = new IntersectionObserver((es) => es.forEach((e) => e.isIntersecting && show(e.target.dataset.k)), { rootMargin: '-45% 0px -45% 0px' });
    items.forEach((li) => io.observe(li));
  } else if (!reduce) {
    // Phones: the examples take turns while the section is on screen.
    let k = 0, timer = null;
    new IntersectionObserver(([e]) => {
      clearInterval(timer);
      if (e.isIntersecting) timer = setInterval(() => { k = (k + 1) % items.length; show(k); }, 3200);
    }).observe(stage);
  }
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
