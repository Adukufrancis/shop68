// Store pages: categories, gallery, quantity, the cart (kept on this phone), checkout totals.
const $ = (s, el = document) => el.querySelector(s), $$ = (s, el = document) => [...el.querySelectorAll(s)];
const naira = (k) => '₦' + (k / 100).toLocaleString('en-NG', { maximumFractionDigits: 2 });
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// Category tabs
$$('.cats button').forEach((b) => b.addEventListener('click', () => {
  $$('.cats button').forEach((x) => x.setAttribute('aria-selected', x === b));
  $$('.grid li').forEach((li) => { li.hidden = Boolean(b.dataset.cat) && li.dataset.cat !== b.dataset.cat; });
}));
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
    const area = $('[data-fees]'), fee = area && area.selectedOptions[0] && area.selectedOptions[0].dataset.fee ? Number(area.selectedOptions[0].dataset.fee) : area ? null : 0;
    $('[data-sum-sub]').textContent = naira(subtotal());
    $('[data-sum-fee]').textContent = fee == null ? 'Choose area' : naira(fee);
    $('[data-sum-total]').textContent = naira(subtotal() + (fee || 0));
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
    if (add.classList.contains('add')) { add.textContent = 'Added'; add.classList.add('done'); setTimeout(() => { add.textContent = 'Add'; add.classList.remove('done'); }, 1200); }
    else openCart();
    return;
  }
  const inc = e.target.closest('[data-inc]'), dec = e.target.closest('[data-dec]');
  if (inc) setQty(Number(inc.dataset.inc), (cart.find((l) => l.id === Number(inc.dataset.inc)) || {}).qty + 1);
  if (dec) setQty(Number(dec.dataset.dec), (cart.find((l) => l.id === Number(dec.dataset.dec)) || {}).qty - 1);
  if (e.target.closest('[data-cart-open]')) openCart();
  if (e.target.closest('[data-cart-close]') || e.target === drawer) closeCart();
});
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeCart(); });
document.addEventListener('change', (e) => { if (e.target.matches('[data-fees]')) render(); });
render();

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
