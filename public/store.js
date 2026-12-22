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
// Product photos
$$('[data-show]').forEach((b) => b.addEventListener('click', () => {
  $('[data-main]').src = b.dataset.show;
  $$('[data-show]').forEach((x) => x.classList.toggle('on', x === b));
}));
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
let cart = load().filter((l) => !catEl || catalog[l.id]);   // drop things no longer on sale

function setQty(id, qty) {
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
const openCart = () => { if (drawer) { drawer.hidden = false; $('[data-cart-close]').focus(); } };
const closeCart = () => { if (drawer) drawer.hidden = true; };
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

// Booking: show what's being booked as soon as a time is picked.
(() => {
  const pick = document.querySelector('[data-pick]');
  if (!pick) return;
  const show = () => { const t = document.querySelector('[data-slot]:checked'); pick.hidden = !t; if (t) pick.querySelector('[data-pick-time]').textContent = t.dataset.slot; };
  document.querySelectorAll('[data-slot]').forEach((r) => r.addEventListener('change', show));
  show();
})();
