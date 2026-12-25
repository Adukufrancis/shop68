// Store pages: categories, gallery, quantity, the cart (kept on this phone), checkout totals.
const $ = (s, el = document) => el.querySelector(s), $$ = (s, el = document) => [...el.querySelectorAll(s)];
const naira = (k) => '₦' + (k / 100).toLocaleString('en-NG', { maximumFractionDigits: 2 });
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// Shop tools: category, search and sort work together on the grid.
const gridEl = $('[data-grid]');
if (gridEl) {
  let cat = '';
  const apply = (animate = true) => {
    const q = ($('[data-search]') || {}).value?.trim().toLowerCase() || '', sort = ($('[data-sort]') || {}).value || '';
    const lis = $$('li', gridEl);
    let shown = 0;
    lis.forEach((li) => { li.hidden = (cat && li.dataset.cat !== cat) || (q && !li.dataset.name.includes(q) && !li.dataset.cat.toLowerCase().includes(q)); if (!li.hidden) shown++; });
    const by = { low: (a, b) => a.dataset.price - b.dataset.price, high: (a, b) => b.dataset.price - a.dataset.price, new: (a, b) => b.dataset.id - a.dataset.id }[sort] || ((a, b) => a.dataset.i - b.dataset.i);
    const go = () => lis.sort(by).forEach((li) => gridEl.appendChild(li));
    // Cards glide to their new places where the browser supports it.
    if (animate && document.startViewTransition && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      lis.forEach((li) => { li.style.viewTransitionName = `card-${li.dataset.id}`; });
      const vt = document.startViewTransition(go);
      vt.ready.catch(() => {});   // a second tap can cut the glide short; that's fine
      vt.finished.catch(() => {}).finally(() => lis.forEach((li) => { li.style.viewTransitionName = ''; }));
    } else go();
    $('[data-none]').hidden = shown > 0;
    // While searching or filtering, the "On sale now" row steps aside so only matching items show.
    const deals = $('.deals'); if (deals) deals.hidden = Boolean(q || cat);
  };
  $$('.cats button').forEach((b) => b.addEventListener('click', () => {
    $$('.cats button').forEach((x) => x.setAttribute('aria-selected', x === b));
    cat = b.dataset.cat; apply();
  }));
  const sIn = $('[data-search]'), sSel = $('[data-sort]');
  if (sIn) sIn.addEventListener('input', () => apply(false));
  if (sSel) sSel.addEventListener('change', apply);
  const open = $('[data-search-open]');
  if (open && sIn) open.addEventListener('click', () => { sIn.scrollIntoView({ behavior: 'smooth', block: 'center' }); setTimeout(() => sIn.focus({ preventScroll: true }), 350); });
}
// Product photos: swipe through them (scroll-snap does the swiping); dots, desktop arrows and thumbnails follow along.
$$('[data-slider]').forEach((box) => {
  const track = box.querySelector('[data-slides]'), n = track.children.length;
  const gallery = box.closest('.gallery'), thumbs = gallery ? [...gallery.querySelectorAll('[data-slide-to]')] : [];
  const dots = [...box.querySelectorAll('.dots i')], prev = box.querySelector('[data-go="-1"]'), next = box.querySelector('[data-go="1"]');
  const at = () => Math.max(0, Math.min(n - 1, Math.round(track.scrollLeft / (track.clientWidth || 1))));
  const paint = () => {
    const i = at();
    dots.forEach((d, k) => d.classList.toggle('on', k === i));
    thumbs.forEach((t, k) => { t.classList.toggle('on', k === i); t.setAttribute('aria-current', String(k === i)); });
    if (prev) prev.disabled = i === 0; if (next) next.disabled = i === n - 1;
  };
  const go = (i) => track.scrollTo({ left: i * track.clientWidth, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  let raf = 0;
  track.addEventListener('scroll', () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(paint); }, { passive: true });
  [prev, next].forEach((b) => b && b.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); go(Math.max(0, Math.min(n - 1, at() + Number(b.dataset.go)))); }));
  thumbs.forEach((t, k) => t.addEventListener('click', () => go(k)));
  addEventListener('resize', paint);
  paint();
});
// Quantity stepper
$$('[data-step]').forEach((b) => b.addEventListener('click', () => {
  const i = $('[data-qty]'), max = Number(i.max) || 50;
  i.value = Math.min(max, Math.max(1, (parseInt(i.value, 10) || 1) + Number(b.dataset.step)));
}));
// Copy account number
const copyBtn = $('[data-copy-btn]');
if (copyBtn) copyBtn.addEventListener('click', async () => {
  try { await navigator.clipboard.writeText($('[data-copy]').textContent.trim()); copyBtn.textContent = 'Copied'; } catch { /* old browser: they can still read it */ }
});

// ---- cart
const catEl = $('#catalog'), slug = catEl ? catEl.dataset.slug : location.pathname.split('/')[1];
const catalog = catEl ? Object.fromEntries(JSON.parse(catEl.textContent).map((p) => [p.id, p])) : {};
const KEY = `cart:${slug}`;
const load = () => { try { return JSON.parse(localStorage.getItem(KEY)) || []; } catch { return []; } };
const save = (c) => { try { localStorage.setItem(KEY, JSON.stringify(c)); } catch { /* private mode */ } };
const fresh = () => load().filter((l) => !catEl || catalog[l.id]);   // drop things no longer on sale
let cart = fresh();

function setQty(id, qty) {
  cart = fresh();   // always start from what is saved, never from an old copy of this page (back button, other tabs)
  const p = catalog[id], max = p && p.stock != null ? p.stock : 99;
  const line = cart.find((l) => l.id === id);
  qty = Math.min(max, qty);
  if (qty <= 0) cart = cart.filter((l) => l.id !== id);
  else if (line) line.qty = qty;
  else cart.push({ id, qty, name: p.name, price: p.price, photo: p.photo });
  save(cart); render();
}
function linesHtml(withControls) {
  return cart.map((l) => `<li>${l.photo ? `<img src="/p/${l.photo}" alt="">` : '<span class="nopic"></span>'}
    <div><div class="nm">${esc(l.name)}</div>${withControls ? `<div class="q"><button type="button" data-dec="${l.id}" aria-label="One fewer">−</button><span>${l.qty}</span><button type="button" data-inc="${l.id}" aria-label="One more">+</button></div>` : `<small>${l.qty} × ${naira(l.price)}</small>`}</div>
    <b>${naira(l.price * l.qty)}</b></li>`).join('');
}
const subtotal = () => cart.reduce((n, l) => n + l.price * l.qty, 0);
function render() {
  const n = cart.reduce((a, l) => a + l.qty, 0);
  $$('[data-cart-count]').forEach((s) => { s.textContent = n; s.dataset.n = n; });
  $$('[data-cart-total]').forEach((s) => { s.textContent = naira(subtotal()); });
  const bar = $('[data-cart-bar]'); if (bar) bar.hidden = !n;
  document.body.classList.toggle('has-cart-bar', Boolean(n));
  // Cards: "Add" turns into − 2 + once it's in the cart.
  $$('[data-buy]').forEach((box) => {
    const q = (cart.find((l) => l.id === Number(box.dataset.buy)) || {}).qty || 0;
    $('.add', box).hidden = q > 0; $('.mini', box).hidden = !q; $('[data-q]', box).textContent = q;
  });
  const lines = $('[data-cart-lines]');
  if (lines) {
    lines.innerHTML = linesHtml(true);
    $('[data-cart-empty]').hidden = cart.length > 0;
    $('[data-cart-sub]').textContent = naira(subtotal());
    $('[data-checkout]').hidden = !cart.length;
    const clr = $('[data-cart-clear]'); if (clr) clr.hidden = !cart.length;
  }
  const form = $('[data-checkout-form]');
  if (form) {
    $('[data-cart-field]').value = JSON.stringify(cart.map((l) => ({ id: l.id, qty: l.qty })));
    $('[data-sum-lines]').innerHTML = linesHtml(false) || '<li class="empty">Your cart is empty.</li>';
    // Each area has its own fee; big orders can deliver free (the server applies the same rule).
    const sub = subtotal(), free = Number(form.dataset.free) || 0, isFree = free > 0 && sub >= free;
    const hasAreas = $$('input[name=area]').length > 0, picked = $('input[name=area]:checked');
    const fee = !hasAreas ? 0 : picked ? (isFree ? 0 : Number(picked.dataset.fee)) : null;
    $$('[data-area-fee]').forEach((em) => { em.textContent = isFree ? 'Free' : naira(Number(em.dataset.areaFee)); em.classList.toggle('free', isFree); });
    const left = $('[data-free-left]');
    if (left) left.textContent = isFree ? 'Your order qualifies.' : `Add ${naira(free - sub)} more to get it.`;
    $('[data-sum-sub]').textContent = naira(sub);
    $('[data-sum-fee]').textContent = fee == null ? 'Choose area' : fee === 0 && hasAreas ? 'Free' : naira(fee);
    $('[data-sum-total]').textContent = naira(sub + (fee || 0));
    $('[data-place]').disabled = !cart.length;
  }
}
const drawer = $('#cart');
// Opening the cart adds a step to the browser history, so a back swipe or the back button closes the cart
// instead of leaving the page.
const openCart = () => {
  if (!drawer || !drawer.hidden) return;
  drawer.hidden = false; $('[data-cart-close]').focus();
  try { history.pushState({ s68cart: 1 }, ''); } catch { /* fine without it */ }
};
const closeCart = (fromHistory) => {
  if (!drawer || drawer.hidden) return;
  drawer.hidden = true;
  if (!fromHistory && history.state && history.state.s68cart) history.back();
};
addEventListener('popstate', () => closeCart(true));
// Coming back to this page (back swipe, another tab): show the cart as it really is now.
const refresh = () => { cart = fresh(); render(); };
addEventListener('pageshow', (e) => { if (e.persisted) { if (drawer) drawer.hidden = true; refresh(); } });
addEventListener('storage', (e) => { if (e.key === KEY) refresh(); });
document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });
document.addEventListener('click', (e) => {
  const add = e.target.closest('[data-add]');
  if (add) {
    const id = Number(add.dataset.add), have = (cart.find((l) => l.id === id) || {}).qty || 0;
    const qty = add.hasAttribute('data-from-qty') ? parseInt($('[data-qty]').value, 10) || 1 : 1;
    setQty(id, have + qty);
    fly(add);
    if (!add.classList.contains('add')) openCart();
    return;
  }
  const inc = e.target.closest('[data-inc]'), dec = e.target.closest('[data-dec]');
  if (inc) setQty(Number(inc.dataset.inc), (cart.find((l) => l.id === Number(inc.dataset.inc)) || {}).qty + 1);
  if (dec) setQty(Number(dec.dataset.dec), (cart.find((l) => l.id === Number(dec.dataset.dec)) || {}).qty - 1);
  if (e.target.closest('[data-cart-open]')) openCart();
  if (e.target.closest('[data-cart-close]') || e.target === drawer) closeCart();
});
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeCart(); });
document.addEventListener('change', (e) => { if (e.target.matches('input[name=area]')) render(); });
// Long area lists: type to filter.
const find = $('[data-area-find]');
if (find) find.addEventListener('input', () => { const q = find.value.trim().toLowerCase(); $$('[data-area-name]').forEach((l) => { l.hidden = Boolean(q) && !l.dataset.areaName.includes(q) && !l.querySelector('input').checked; }); });
render();

// A dot flies from the button to the cart, and the cart count bumps.
function fly(from) {
  const to = [...document.querySelectorAll('.cart-btn, [data-cart-bar]')].find((el) => el.offsetParent);
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const bump = () => $$('[data-cart-count]').forEach((c) => { c.classList.remove('bump'); void c.offsetWidth; c.classList.add('bump'); });
  if (!to || reduce || !from.animate) return bump();
  const a = from.getBoundingClientRect(), b = to.getBoundingClientRect();
  const dot = document.createElement('i'); dot.className = 'fly';
  dot.style.left = `${a.left + a.width / 2 - 9}px`; dot.style.top = `${a.top + a.height / 2 - 9}px`;
  document.body.appendChild(dot);
  const dx = b.left + b.width / 2 - (a.left + a.width / 2), dy = b.top + b.height / 2 - (a.top + a.height / 2);
  dot.animate([{ transform: 'translate(0,0) scale(1)' }, { transform: `translate(${dx * 0.5}px, ${dy - 80}px) scale(1.15)`, offset: 0.5 }, { transform: `translate(${dx}px, ${dy}px) scale(.4)`, opacity: 0.6 }],
    { duration: 650, easing: 'cubic-bezier(.5,0,.3,1)' }).finished.then(() => { dot.remove(); bump(); });
}

// 3D tilt on product photos (mouse only): the card turns toward the pointer.
if (matchMedia('(pointer: fine)').matches && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
  $$('[data-tilt]').forEach((el) => {
    el.addEventListener('pointermove', (e) => {
      const r = el.getBoundingClientRect(), x = (e.clientX - r.left) / r.width - 0.5, y = (e.clientY - r.top) / r.height - 0.5;
      el.style.transform = `perspective(700px) rotateY(${x * 10}deg) rotateX(${-y * 10}deg)`;
      el.style.setProperty('--gx', `${(x + 0.5) * 100}%`); el.style.setProperty('--gy', `${(y + 0.5) * 100}%`);
    });
    el.addEventListener('pointerleave', () => { el.style.transform = ''; });
  });
}

// Checkout and booking: one tap places one order. The button waits while the page sends it.
document.querySelectorAll('[data-checkout-form], [data-once-form]').forEach((f) => f.addEventListener('submit', () => {
  const btn = f.querySelector('button[type=submit], button:not([type])');
  if (!btn) return;
  setTimeout(() => { btn.disabled = true; btn.dataset.was = btn.textContent; btn.textContent = 'Sending…'; }, 0);
  // If the page is shown again from the back button, the button works again.
  addEventListener('pageshow', () => { btn.disabled = false; if (btn.dataset.was) btn.textContent = btn.dataset.was; }, { once: true });
}));

// Booking: show what's being booked as soon as a time is picked.
(() => {
  const pick = document.querySelector('[data-pick]');
  if (!pick) return;
  const show = () => { const t = document.querySelector('[data-slot]:checked'); pick.hidden = !t; if (t) pick.querySelector('[data-pick-time]').textContent = t.dataset.slot; };
  document.querySelectorAll('[data-slot]').forEach((r) => r.addEventListener('change', show));
  show();
})();

// Clothing rail (Business layout): scroll the rail; tapping a piece swings it out into a panel with Add to cart.
(() => {
  const box = document.querySelector('[data-hang]'), dataEl = document.getElementById('hang-data');
  if (!box || !dataEl) return;
  let data = []; try { data = JSON.parse(dataEl.textContent); } catch { return; }
  const track = box.querySelector('[data-hang-track]'), panel = box.querySelector('[data-hang-detail]');
  const reduce = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const q = (s) => panel.querySelector(s);
  const prev = box.querySelector('[data-hang-go="-1"]'), next = box.querySelector('[data-hang-go="1"]');
  const arrows = () => { prev.disabled = track.scrollLeft < 8; next.disabled = track.scrollLeft + track.clientWidth > track.scrollWidth - 8; };
  box.querySelectorAll('[data-hang-go]').forEach((b) => b.addEventListener('click', () => track.scrollBy({ left: Number(b.dataset.hangGo) * track.clientWidth * 0.8, behavior: reduce() ? 'auto' : 'smooth' })));
  track.addEventListener('scroll', arrows, { passive: true }); addEventListener('resize', arrows); arrows();
  let from = null;
  const open = (btn) => {
    const m = data[Number(btn.dataset.garment)]; if (!m) return;
    from = btn;
    q('[data-hd-img]').src = `/p/${m.photo}`; q('[data-hd-img]').alt = m.name;
    q('[data-hd-cat]').textContent = m.cat; q('[data-hd-name]').textContent = m.name;
    q('[data-hd-price]').textContent = m.price; q('[data-hd-was]').textContent = m.was;
    q('[data-hd-desc]').textContent = m.desc; q('[data-hd-few]').textContent = m.out ? 'Sold out' : m.few ? `Only ${m.few} left` : '';
    const add = q('[data-hd-add]'); add.dataset.add = m.id; add.disabled = m.out; add.textContent = m.out ? 'Sold out' : 'Add to cart';
    q('[data-hd-link]').href = m.href;
    panel.hidden = false; box.classList.add('open');
    const big = q('[data-hd-img]'), small = btn.querySelector('img');
    if (!reduce() && big.animate) {
      const go = () => {   // the garment flies from the rail to the panel
        const a = small.getBoundingClientRect(), b = big.getBoundingClientRect();
        if (!a.width || !b.width) return;
        big.animate([{ transform: `translate(${a.left - b.left}px, ${a.top - b.top}px) scale(${a.width / b.width}) rotate(-4deg)`, transformOrigin: '0 0' },
          { transform: 'none', transformOrigin: '0 0' }], { duration: 520, easing: 'cubic-bezier(.16, 1, .3, 1)' });
        q('.hd-info').animate([{ opacity: 0, transform: 'translateY(10px)' }, { opacity: 1, transform: 'none' }], { duration: 380, delay: 120, easing: 'ease-out', fill: 'backwards' });
      };
      big.complete ? go() : big.addEventListener('load', go, { once: true });
    }
    q('[data-hang-close]').focus({ preventScroll: true });
  };
  const close = () => {
    if (panel.hidden) return;
    panel.hidden = true; box.classList.remove('open');
    if (from) from.focus({ preventScroll: true });
  };
  track.addEventListener('click', (e) => { const b = e.target.closest('[data-garment]'); if (b) open(b); });
  q('[data-hang-close]').addEventListener('click', close);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !panel.hidden && document.getElementById('cart')?.hidden !== false) close(); });
})();

// Sort menu: a styled list in the store's own colours instead of the browser's plain drop-down.
// The real <select> stays in the page (hidden) and still drives the sorting, so this only changes the look.
(() => {
  const sel = document.querySelector('[data-sort]');
  if (!sel) return;
  const opts = [...sel.options];
  const box = document.createElement('div'); box.className = 'sortbox';
  box.innerHTML = `<button type="button" class="sortbtn" aria-haspopup="listbox" aria-expanded="false"><span class="sl">Sort</span><b></b><svg viewBox="0 0 12 8" aria-hidden="true"><path d="M1 1.5l5 5 5-5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg></button>
    <ul class="sortmenu" role="listbox" aria-label="Sort products" tabindex="-1" hidden>${opts.map((o, i) => `<li role="option" data-i="${i}" id="sort-o${i}"><span>${o.textContent}</span><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8.5l3.2 3L13 4.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg></li>`).join('')}</ul>`;
  sel.after(box); sel.hidden = true;
  const btn = box.querySelector('.sortbtn'), menu = box.querySelector('.sortmenu'), items = [...menu.children];
  let active = 0;
  const paint = () => {
    btn.querySelector('b').textContent = sel.options[sel.selectedIndex].textContent;
    items.forEach((li, i) => { li.setAttribute('aria-selected', String(i === sel.selectedIndex)); li.classList.toggle('on', i === active); });
    menu.setAttribute('aria-activedescendant', `sort-o${active}`);
  };
  const open = () => { active = sel.selectedIndex; menu.hidden = false; btn.setAttribute('aria-expanded', 'true'); paint(); menu.focus(); };
  const close = (focus = true) => { if (menu.hidden) return; menu.hidden = true; btn.setAttribute('aria-expanded', 'false'); if (focus) btn.focus(); };
  const pick = (i) => { if (sel.selectedIndex !== i) { sel.selectedIndex = i; sel.dispatchEvent(new Event('change', { bubbles: true })); } paint(); close(); };
  btn.addEventListener('click', () => (menu.hidden ? open() : close()));
  btn.addEventListener('keydown', (e) => { if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); open(); } });
  menu.addEventListener('click', (e) => { const li = e.target.closest('[data-i]'); if (li) pick(Number(li.dataset.i)); });
  menu.addEventListener('mousemove', (e) => { const li = e.target.closest('[data-i]'); if (li && Number(li.dataset.i) !== active) { active = Number(li.dataset.i); paint(); } });
  menu.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); active = Math.min(items.length - 1, active + 1); paint(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); active = Math.max(0, active - 1); paint(); }
    else if (e.key === 'Home') { e.preventDefault(); active = 0; paint(); }
    else if (e.key === 'End') { e.preventDefault(); active = items.length - 1; paint(); }
    else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(active); }
    else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); }
    else if (e.key === 'Tab') close(false);
  });
  document.addEventListener('click', (e) => { if (!box.contains(e.target)) close(false); });
  paint();
})();

// Clear cart: the first tap asks, a second tap within a few seconds empties it.
(() => {
  const b = document.querySelector('[data-cart-clear]');
  if (!b) return;
  let timer = 0;
  const reset = () => { clearTimeout(timer); b.classList.remove('armed'); b.textContent = 'Clear cart'; };
  b.addEventListener('click', () => {
    if (!b.classList.contains('armed')) { b.classList.add('armed'); b.textContent = 'Tap again to clear'; timer = setTimeout(reset, 3500); return; }
    reset(); cart = []; save(cart); render();
    const close = document.querySelector('[data-cart-close]'); if (close) close.focus();
  });
})();

// Where did this customer come from? Read once per visit from the link (utm_source, or the ad click ids) or the page
// that sent them here, keep it for the visit, and send it with the order or booking so the owner sees what works.
(() => {
  const slug = location.pathname.split('/')[1] || '', key = `src:${slug}`;
  const name = (s) => {
    s = String(s || '').toLowerCase();
    const known = [['instagram', 'Instagram'], ['facebook', 'Facebook'], ['fb', 'Facebook'], ['whatsapp', 'WhatsApp'], ['wa.me', 'WhatsApp'], ['tiktok', 'TikTok'], ['twitter', 'X'], ['t.co', 'X'], ['x.com', 'X'], ['google', 'Google'], ['snapchat', 'Snapchat'], ['youtube', 'YouTube'], ['telegram', 'Telegram'], ['linkedin', 'LinkedIn']];
    // Short tags people use in links: ig, fb, tt, wa, x (alone or at the start, like ig_story).
    const short = { ig: 'Instagram', insta: 'Instagram', fb: 'Facebook', tt: 'TikTok', wa: 'WhatsApp', x: 'X', yt: 'YouTube', snap: 'Snapchat', tg: 'Telegram' };
    const first = s.split(/[^a-z0-9]+/)[0];
    if (short[first]) return short[first];
    const hit = known.find(([k]) => s.includes(k));
    return hit ? hit[1] : s.replace(/[^a-z0-9 ._-]/g, '').slice(0, 40);
  };
  try {
    if (!sessionStorage.getItem(key)) {
      const q = new URLSearchParams(location.search);
      let src = q.get('utm_source') || q.get('src') || (q.get('fbclid') ? 'facebook' : q.get('gclid') ? 'google' : q.get('ttclid') ? 'tiktok' : '');
      if (!src && document.referrer) { const r = new URL(document.referrer); if (r.host !== location.host) src = r.hostname.replace(/^www\./, ''); }
      sessionStorage.setItem(key, src ? name(src) : 'Direct');
    }
    const src = sessionStorage.getItem(key);
    document.querySelectorAll('[data-src-form]').forEach((f) => { const i = document.createElement('input'); i.type = 'hidden'; i.name = 'src'; i.value = src; f.appendChild(i); });
  } catch { /* private mode: fine without it */ }
})();
