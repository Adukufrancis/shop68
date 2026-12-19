import { esc, naira, phoneShown, clock, dayLabel, hm, duration, lagos } from '../lib.js';
import { page, flash, icon } from './layout.js';
import { themeCss, palette } from '../themes.js';

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

function storePage({ biz, title, body, preview = false, desc = '' }) {
  return page({
    title, desc, css: ['store'], js: ['store', ...(preview ? ['preview'] : [])],
    head: `<style id="theme">${themeCss(biz)}</style>`,
    icon: biz.logo_id ? `/p/${biz.logo_id}` : '', image: biz.cover_id ? `/p/${biz.cover_id}` : '/static/brand/og.png', theme: palette(biz).bg,
    bodyClass: `store hero-${biz.hero}`,
    body,
  });
}

/** "Open now · closes 6:00pm" from the hours and the time in Lagos. */
export function openNow(biz, now = new Date()) {
  const t = lagos(now), h = biz.hours[t.weekday];
  if (h && t.minutes >= hm(h.open) && t.minutes < hm(h.close)) return { open: true, text: `Open now · closes ${clock(hm(h.close))}` };
  for (let i = 0; i < 7; i++) {
    const d = (t.weekday + i) % 7, x = biz.hours[d];
    if (x && (i > 0 || t.minutes < hm(x.open))) return { open: false, text: `Closed · opens ${i === 0 ? '' : i === 1 ? 'tomorrow ' : DAYS[d] + ' '}${clock(hm(x.open))}` };
  }
  return { open: false, text: 'Closed' };
}

const cartButton = (biz) => (biz.mode === 'bookings' ? `<a class="btn accent sm" href="#book">Book now</a>`
  : `<button class="cart-btn" data-cart-open aria-label="Open cart">${icon('bag')}<span data-cart-count>0</span></button>`);

function header(biz) {
  return `<header class="sh"><a class="brandmark" href="/${biz.slug}">${biz.logo_id ? `<img src="/p/${biz.logo_id}" alt="">` : ''}<span>${esc(biz.name)}</span></a>
<nav><a href="/${biz.slug}#${biz.mode === 'bookings' ? 'book' : 'shop'}">${biz.mode === 'bookings' ? 'Services' : biz.mode === 'food' ? 'Menu' : 'Shop'}</a><a href="/${biz.slug}#about">About</a>${cartButton(biz)}</nav></header>`;
}

function hero(biz, { status, chips }) {
  const cta = biz.mode === 'bookings' ? ['#book', 'Book a time'] : biz.mode === 'food' ? ['#shop', 'See the menu'] : ['#shop', 'Shop now'];
  const words = `<h1 data-live="headline">${esc(biz.headline || biz.name)}</h1>
    <p class="tag" data-live="tagline" ${biz.tagline ? '' : 'hidden'}>${esc(biz.tagline)}</p>
    <div class="cta"><a class="btn accent" href="${cta[0]}">${cta[1]}</a>${biz.whatsapp ? `<a class="btn line" href="https://wa.me/${biz.whatsapp}">${icon('wa', 'ic sm')} WhatsApp</a>` : ''}</div>
    <ul class="chips"><li class="${status.open ? 'open' : ''}">${esc(status.text)}</li>${chips.map((c) => `<li>${esc(c)}</li>`).join('')}</ul>`;
  const photo = biz.cover_id ? `<img class="cover" src="/p/${biz.cover_id}" alt="">` : '<div class="cover none"></div>';
  return `<section class="hero">${photo}<div class="hero-in">${words}</div></section>`;
}

const price = (m) => `<span class="price">${naira(m.price_kobo)}</span>${m.compare_kobo && m.compare_kobo > m.price_kobo ? ` <s class="was">${naira(m.compare_kobo)}</s>` : ''}`;

function grid(biz, items) {
  if (!items.length) return `<p class="soon">${biz.mode === 'food' ? 'The menu' : 'Products'} coming soon.</p>`;
  const cats = [...new Set(items.map((i) => i.category).filter(Boolean))];
  return `${cats.length > 1 ? `<div class="cats" role="tablist">${['All', ...cats].map((c, i) => `<button role="tab" aria-selected="${i === 0}" data-cat="${i === 0 ? '' : esc(c)}">${esc(c)}</button>`).join('')}</div>` : ''}
<ul class="grid">${items.map((m) => {
    const out = m.stock === 0;
    return `<li data-cat="${esc(m.category)}" class="${out ? 'out' : ''}"><a href="/${biz.slug}/i/${m.id}" class="pic" data-tilt>${m.photos[0] ? `<img src="/p/${m.photos[0]}" alt="${esc(m.name)}" loading="lazy" style="view-transition-name:item-${m.id};view-transition-class:pic">` : '<span class="nopic"></span>'}${out ? '<span class="badge">Sold out</span>' : m.compare_kobo > m.price_kobo ? '<span class="badge sale">Sale</span>' : ''}</a>
  <a href="/${biz.slug}/i/${m.id}" class="name">${esc(m.name)}</a>
  <div class="row"><div class="pr">${price(m)}</div>${out ? '' : `<button class="add" data-add="${m.id}" aria-label="Add ${esc(m.name)} to cart">Add</button>`}</div></li>`;
  }).join('')}</ul>`;
}

function servicesList(biz, services) {
  if (!services.length) return '<p class="soon">Services coming soon.</p>';
  return `<ul class="svc">${services.map((s) => `<li>${s.photo_id ? `<img src="/p/${s.photo_id}" alt="" loading="lazy">` : ''}<div class="txt"><b>${esc(s.name)}</b>${s.description ? `<p>${esc(s.description)}</p>` : ''}<span class="muted">${duration(s.minutes)}</span></div><div class="end"><span class="price">${naira(s.price_kobo)}</span><a class="btn accent sm" href="/${biz.slug}/book?s=${s.id}">Book</a></div></li>`).join('')}</ul>`;
}

const catalogJson = (items) => JSON.stringify(items.map((m) => ({ id: m.id, name: m.name, price: m.price_kobo, stock: m.stock, photo: m.photos[0] || null }))).replace(/</g, '\\u003c');

function cartDrawer(biz, items) {
  return `<aside class="drawer" id="cart" aria-label="Your cart" hidden><div class="dr-in">
  <div class="dr-head"><h2>Your cart</h2><button class="x" data-cart-close aria-label="Close cart">×</button></div>
  <ul class="lines" data-cart-lines></ul><p class="empty" data-cart-empty>Nothing here yet.</p>
  <div class="dr-foot"><p class="sum"><span>Subtotal</span><b data-cart-sub>₦0</b></p><a class="btn accent block" href="/${biz.slug}/checkout" data-checkout>Checkout</a></div>
</div></aside><script type="application/json" id="catalog" data-slug="${esc(biz.slug)}">${catalogJson(items)}</script>`;
}

function footer(biz) {
  return `<section class="info" id="about"><div class="w">
  <div>${biz.about ? `<h2>About ${esc(biz.name)}</h2><p>${esc(biz.about).replace(/\n/g, '<br>')}</p>` : `<h2>${esc(biz.name)}</h2>`}
    ${biz.address ? `<p class="addr">${esc(biz.address)} · <a href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(biz.address)}" target="_blank" rel="noopener">Map</a></p>` : ''}
    ${biz.whatsapp ? `<p><a class="btn line" href="https://wa.me/${biz.whatsapp}">${icon('wa', 'ic sm')} ${esc(phoneShown(biz.whatsapp))}</a></p>` : ''}</div>
  <div><h2>Opening hours</h2><table class="hours">${biz.hours.map((h, i) => `<tr><th>${DAYS[i]}</th><td>${h ? `${clock(hm(h.open))} – ${clock(hm(h.close))}` : 'Closed'}</td></tr>`).join('')}</table></div>
</div></section>
<footer class="sf"><span>© ${esc(biz.name)}</span><a href="/" class="made"><img src="/static/brand/shop68-symbol${palette(biz).dark ? '-reversed' : ''}.svg" alt="" width="18" height="18">Made with Shop68</a></footer>`;
}

export function storefront({ biz, services, items, areas, preview, now }) {
  const chips = [];
  if (biz.mode === 'bookings' && services.length) chips.push(`From ${naira(Math.min(...services.map((s) => s.price_kobo)))}`);
  if (biz.mode !== 'bookings' && items.length) chips.push(`${items.length} ${biz.mode === 'food' ? 'dishes' : 'products'}`);
  if (biz.mode !== 'bookings') chips.push(areas.length ? `Delivers to ${areas.length} area${areas.length > 1 ? 's' : ''}` : 'Pick-up');
  if (biz.mode === 'food') chips.push(`Order by ${clock(hm(biz.order_cutoff) ?? 1080)} for tomorrow`);
  const main = biz.mode === 'bookings'
    ? `<section class="sec" id="book"><div class="w"><h2 class="st">Services</h2>${servicesList(biz, services)}</div></section>`
    : `<section class="sec" id="shop"><div class="w"><h2 class="st">${biz.mode === 'food' ? 'Menu' : 'Shop'}</h2>${grid(biz, items)}</div></section>`;
  return storePage({
    biz, preview, title: biz.name, desc: biz.tagline,
    body: `${header(biz)}<main>${hero(biz, { status: openNow(biz, now), chips })}${main}</main>${footer(biz)}${biz.mode === 'bookings' ? '' : cartDrawer(biz, items)}`,
  });
}

export function itemPage({ biz, item, items, more }) {
  const out = item.stock === 0;
  return storePage({
    biz, title: `${item.name} · ${biz.name}`, desc: item.description,
    body: `${header(biz)}<main class="w item">
  <p class="crumb"><a href="/${biz.slug}#shop">← ${biz.mode === 'food' ? 'Menu' : 'Shop'}</a></p>
  <div class="item-grid">
    <div class="gallery">${item.photos.length ? `<img src="/p/${item.photos[0]}" alt="${esc(item.name)}" data-main style="view-transition-name:item-${item.id};view-transition-class:pic">${item.photos.length > 1 ? `<div class="thumbs">${item.photos.map((p, i) => `<button data-show="/p/${p}" aria-label="Photo ${i + 1}" class="${i ? '' : 'on'}"><img src="/p/${p}" alt=""></button>`).join('')}</div>` : ''}` : '<span class="nopic big"></span>'}</div>
    <div class="buy">
      <h1>${esc(item.name)}</h1><p class="big-price">${price(item)}</p>
      ${item.description ? `<p class="desc">${esc(item.description).replace(/\n/g, '<br>')}</p>` : ''}
      ${out ? '<p class="badge-l">Sold out</p>' : `${item.stock != null && item.stock <= 5 ? `<p class="few">Only ${item.stock} left</p>` : ''}
      <div class="qty-row"><div class="stepper"><button type="button" data-step="-1" aria-label="Fewer">−</button><input type="number" value="1" min="1" max="${item.stock ?? 50}" data-qty aria-label="How many"><button type="button" data-step="1" aria-label="More">+</button></div>
      <button class="btn accent" data-add="${item.id}" data-from-qty>Add to cart</button></div>`}
      ${biz.whatsapp ? `<p><a class="btn line sm" href="https://wa.me/${biz.whatsapp}?text=${encodeURIComponent(`Hello ${biz.name}, I'm asking about ${item.name}.`)}">${icon('wa', 'ic sm')} Ask on WhatsApp</a></p>` : ''}
    </div>
  </div>
  ${more.length ? `<section class="sec"><h2 class="st">You may also like</h2>${grid(biz, more)}</section>` : ''}
</main>${footer(biz)}${cartDrawer(biz, items)}`,
  });
}

export function checkout({ biz, areas, methods, firstDay, error, v = {} }) {
  const label = { delivery: biz.mode === 'food' || biz.mode === 'products' ? 'Pay on delivery' : 'Pay at the shop', transfer: 'Bank transfer', online: 'Card, transfer or USSD (Paystack)' };
  const help = { delivery: 'Cash or transfer when your order arrives.', transfer: `Transfer to ${esc(biz.bank_name)} after you order. The account details show on the next page.`, online: 'Pay securely now on Paystack.' };
  return storePage({
    biz, title: `Checkout · ${biz.name}`,
    body: `${header(biz)}<main class="w checkout">
<h1>Checkout</h1>${flash(error, 'err')}
<noscript><p class="flash err">Your browser needs JavaScript turned on to use the cart.</p></noscript>
<form method="post" action="/${biz.slug}/checkout" class="co-grid" data-checkout-form>
  <input type="hidden" name="cart" data-cart-field value="${esc(v.cart || '')}">
  <div class="co-main">
    <section><h2>Your details</h2><div class="fields">
      <label>Name <input name="name" required maxlength="60" value="${esc(v.name)}" autocomplete="name"></label>
      <label>Phone number <input name="phone" required inputmode="tel" value="${esc(v.phone)}" autocomplete="tel" placeholder="0803 123 4567"></label>
      ${methods.includes('online') ? `<label>Email <span class="opt">for your Paystack receipt (optional)</span><input name="email" type="email" maxlength="120" value="${esc(v.email)}" autocomplete="email"></label>` : ''}
    </div></section>
    <section><h2>${areas.length ? 'Delivery' : 'Pick-up'}</h2><div class="fields">
      ${areas.length ? `<label>Area <select name="area" required data-fees><option value="">Choose your area</option>${areas.map((a) => `<option value="${a.id}" data-fee="${a.fee_kobo}" ${String(v.area) === String(a.id) ? 'selected' : ''}>${esc(a.name)} · ${naira(a.fee_kobo)}</option>`).join('')}</select></label>
      <label>Address <input name="address" required maxlength="160" value="${esc(v.address)}" autocomplete="street-address"></label>` : `<p>Collect your order from <b>${esc(biz.address || biz.name)}</b>.</p>`}
      ${biz.mode === 'food' ? `<label>Delivery day <input type="date" name="day" min="${firstDay}" value="${esc(v.day || firstDay)}" required><small>Order by ${clock(hm(biz.order_cutoff) ?? 1080)} for the next day.</small></label>` : ''}
      <label>Note <span class="opt">(optional)</span><input name="note" maxlength="200" value="${esc(v.note)}"></label>
    </div></section>
    <section><h2>Payment</h2><div class="pay">${methods.map((m, i) => `<label class="paym"><input type="radio" name="pay" value="${m}" ${(v.pay ? v.pay === m : i === 0) ? 'checked' : ''} required><span><b>${label[m]}</b><small>${help[m]}</small></span></label>`).join('')}</div></section>
  </div>
  <aside class="co-sum"><h2>Order</h2><ul class="lines" data-sum-lines></ul>
    <p class="row"><span>Subtotal</span><b data-sum-sub>₦0</b></p><p class="row"><span>Delivery</span><b data-sum-fee>${areas.length ? 'Choose area' : '₦0'}</b></p>
    <p class="row total"><span>Total</span><b data-sum-total>₦0</b></p>
    <button class="btn accent block" data-place>Place order</button><p class="muted small">You'll get an order code to keep.</p></aside>
</form></main>`,
  });
}

export function bookPage({ biz, service, days, day, slots, depositKobo, methods, error, v = {} }) {
  return storePage({
    biz, title: `Book ${service.name} · ${biz.name}`,
    body: `${header(biz)}<main class="w booking">
  <p class="crumb"><a href="/${biz.slug}#book">← Services</a></p>
  <div class="bk-head">${service.photo_id ? `<img src="/p/${service.photo_id}" alt="">` : ''}<div><h1>${esc(service.name)}</h1><p class="muted">${duration(service.minutes)} · <span class="price">${naira(service.price_kobo)}</span></p></div></div>
  ${flash(error, 'err')}
  <h2>Choose a day</h2>
  <div class="days">${days.map((d) => `<a href="/${biz.slug}/book?s=${service.id}&d=${d.date}" class="${d.date === day ? 'on' : ''} ${d.open ? '' : 'shut'}" ${d.date === day ? 'aria-current="date"' : ''}><small>${dayLabel(d.date).split(',')[0]}</small><b>${new Date(d.date + 'T12:00:00Z').getUTCDate()}</b></a>`).join('')}</div>
  <form method="post" action="/${biz.slug}/book" class="bk-form">
    <input type="hidden" name="s" value="${service.id}"><input type="hidden" name="d" value="${day}">
    <h2>Time on ${dayLabel(day)}</h2>
    ${slots.length ? `<div class="slots">${slots.map((m) => `<label><input type="radio" name="t" value="${m}" required ${String(v.t) === String(m) ? 'checked' : ''}><span>${clock(m)}</span></label>`).join('')}</div>
    <div class="fields">
      <label>Name <input name="name" required maxlength="60" value="${esc(v.name)}" autocomplete="name"></label>
      <label>Phone number <input name="phone" required inputmode="tel" value="${esc(v.phone)}" autocomplete="tel" placeholder="0803 123 4567"></label>
      ${depositKobo ? `<label>Email <span class="opt">for your receipt (optional)</span><input name="email" type="email" maxlength="120" value="${esc(v.email)}"></label>` : ''}
      <label>Note <span class="opt">(optional)</span><input name="note" maxlength="200" value="${esc(v.note)}"></label>
    </div>
    ${depositKobo ? `<p class="dep">A deposit of <b>${naira(depositKobo)}</b> holds your time. You pay it now on Paystack and the rest at the shop.</p>`
      : methods.length ? `<p class="muted">You pay at the shop.</p>` : ''}
    <button class="btn accent block">${depositKobo ? `Pay ${naira(depositKobo)} deposit and book` : `Book for ${naira(service.price_kobo)}`}</button>`
      : '<p class="soon">No free times this day. Try another day.</p>'}
  </form>
</main>`,
  });
}

/** After an order or booking: what happens next, transfer details if needed, and WhatsApp. */
export function receipt({ biz, kind, x, lines, wa, error }) {
  const isOrder = kind === 'order';
  const title = x.status === 'awaiting_payment' ? 'Payment not finished' : x.status === 'cancelled' ? 'Cancelled' : isOrder ? 'Order placed' : 'You are booked';
  const transfer = isOrder && x.pay_method === 'transfer' && x.payment !== 'paid' && x.status !== 'cancelled';
  return storePage({
    biz, title: `${title} · ${biz.name}`,
    body: `${header(biz)}<main class="w receipt">
  <h1>${title}</h1>${flash(error, 'err')}
  <p class="code">${isOrder ? 'Order' : 'Booking'} code <b>${x.code}</b></p>
  <ul class="rlines">${lines.map((l) => `<li>${l}</li>`).join('')}</ul>
  ${transfer ? `<section class="bank"><h2>Transfer ${naira(x.total_kobo)} to</h2>
    <dl><dt>Bank</dt><dd>${esc(biz.bank_name)}</dd><dt>Account name</dt><dd>${esc(biz.bank_account_name)}</dd><dt>Account number</dt><dd><b data-copy>${esc(biz.bank_account_no)}</b> <button type="button" class="btn line sm" data-copy-btn>Copy</button></dd></dl>
    <p class="muted small">Use your order code ${x.code} as the transfer description.</p>
    ${x.payment === 'claimed' ? '<p class="ok">Thanks. The shop will check their account and confirm.</p>' : `<form method="post" action="/${biz.slug}/o/${x.code}/sent"><button class="btn accent">I’ve sent the transfer</button></form>`}</section>` : ''}
  ${x.status === 'awaiting_payment' ? `<form method="post" action="/${biz.slug}/${isOrder ? 'o' : 'b'}/${x.code}/pay"><button class="btn accent">Try paying again</button></form>` : ''}
  ${wa ? `<p><a class="btn line" href="${esc(wa)}">${icon('wa', 'ic sm')} Send details to ${esc(biz.name)} on WhatsApp</a></p>` : ''}
  <p><a href="/${biz.slug}">Back to ${esc(biz.name)}</a></p>
  ${isOrder && x.status !== 'awaiting_payment' ? '<script>try{localStorage.removeItem("cart:' + esc(biz.slug) + '")}catch(e){}</script>' : ''}
</main>`,
  });
}

export const closed = (biz) => storePage({ biz, title: biz.name, body: `<main class="w receipt"><h1>${esc(biz.name)}</h1><p>This store is closed for now. Please check back later.</p></main>` });
