import crypto from 'node:crypto';
import { esc, naira, phoneShown, clock, dayLabel, hm, duration, lagos, addDays } from '../lib.js';
import { page, flash, icon, V } from './layout.js';
import { themeCss, palette } from '../themes.js';
import { isBusiness } from '../plans.js';
import { hoursStatus } from '../public/hours.js';
/** A one-time token for a checkout or booking form, so a double tap makes one order. */
const onceToken = () => crypto.randomBytes(16).toString('base64url');

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

const demoBar = (biz) => (biz.demo ? `<div class="demo-bar"><span><b>Demo store.</b> Browse, fill a cart and try ${biz.mode === 'bookings' ? 'booking' : 'checkout'}. Nothing is really ordered.</span><a class="btn accent sm" href="/signup">Start your own free</a></div>` : '');

function storePage({ biz, title, body, preview = false, desc = '', embed = false, chat = true }) {
  if (biz.demo && !embed) body = demoBar(biz) + body;
  // A floating WhatsApp button on store pages, so customers can always ask a question.
  if (biz.whatsapp && chat && !embed && !preview) body += `<a class="wa-float" href="https://wa.me/${biz.whatsapp}?text=${encodeURIComponent(`Hello ${biz.name}, `)}" aria-label="Chat with ${esc(biz.name)} on WhatsApp">${icon('wa', 'ic')}<span>Chat</span></a>`;
  return page({
    title, desc, css: ['store'], js: ['store', ...(preview ? ['preview'] : [])],
    head: `<style id="theme">${themeCss(biz)}</style>`,
    icon: biz.logo_id ? `/p/${biz.logo_id}` : '', image: biz.cover_id ? `/p/${biz.cover_id}` : '/static/brand/og.png?v=4', theme: palette(biz).bg,
    bodyClass: `store hero-${biz.hero}${embed ? ' embed' : ''}`,
    body,
  });
}

/** "Open now · closes 6:00pm" from the hours and the time in Lagos. */
/** Open or closed right now, in Lagos time. The same code repaints it in the browser (public/hours.js). */
export function openNow(biz, now = new Date()) { return hoursStatus(biz.hours, now); }

const cartButton = (biz) => (biz.mode === 'bookings' ? `<a class="btn accent sm" href="/${biz.slug}#book">Book now</a>`
  : `<button class="cart-btn" data-cart-open aria-label="Open cart">${icon('bag')}<span data-cart-count>0</span></button>`);

const PAYWORDS = { online: 'card', transfer: 'transfer', delivery: 'pay on delivery' };
/** "Pay on delivery, transfer or card" from the store's payment options. */
function payWords(biz, methods = []) {
  const w = methods.map((m) => (m === 'delivery' && biz.mode === 'bookings' ? 'pay at the shop' : PAYWORDS[m]));
  if (!w.length) return '';
  const t = w.length > 1 ? `${w.slice(0, -1).join(', ')} or ${w.at(-1)}` : w[0];
  return t[0].toUpperCase() + t.slice(1);
}

/** A thin strip above the header with the store's best offers, from its real settings. */
function announce(biz, areas, methods) {
  const m = [];
  if (biz.mode !== 'bookings' && areas.length && biz.free_delivery_kobo) m.push(`Free delivery on orders from ${naira(biz.free_delivery_kobo)}`);
  if (biz.mode !== 'bookings' && areas.length) m.push(`Delivery to ${areas.length} area${areas.length > 1 ? 's' : ''} from ${naira(Math.min(...areas.map((a) => a.fee_kobo)))}`);
  if (biz.mode === 'food') m.push(`Order by ${clock(hm(biz.order_cutoff) ?? 1080)} for tomorrow`);
  if (methods.includes('online')) m.push('Secure checkout with Paystack');
  else if (methods.includes('delivery') && biz.mode !== 'bookings') m.push('Pay on delivery available');
  if (biz.mode === 'bookings' && biz.deposit_pct && methods.includes('online')) m.push('Book online in a minute');
  if (!m.length) return '';
  return `<div class="ann" aria-label="Store news"><div class="ann-track">${[...m, ...m].map((x, i) => `<span${i >= m.length ? ' aria-hidden="true"' : ''}>${esc(x)}</span>`).join('')}</div></div>`;
}

function header(biz, { search = false } = {}) {
  const shop = biz.mode === 'bookings' ? ['book', 'Services'] : ['shop', biz.mode === 'food' ? 'Menu' : 'Shop'];
  return `<header class="sh"><a class="brandmark" href="/${biz.slug}">${biz.logo_id ? `<img src="/p/${biz.logo_id}" alt="">` : `<span class="mono" aria-hidden="true">${esc(biz.name.trim()[0] || 'S')}</span>`}<span>${esc(biz.name)}</span></a>
<nav><a href="/${biz.slug}#${shop[0]}">${shop[1]}</a>${biz.mode === 'bookings' ? '' : `<a href="/${biz.slug}#delivery">Delivery</a>`}<a href="/${biz.slug}#about">About</a>${search ? `<button class="icon-btn" data-search-open aria-label="Search">${icon('search')}</button>` : ''}${cartButton(biz)}</nav></header>`;
}

/** Four quick reasons to trust the store, all from its own settings. */
function trust(biz, areas, methods, status) {
  const t = [];
  if (biz.mode !== 'bookings') t.push(['truck', areas.length ? `Delivery to ${areas.length} area${areas.length > 1 ? 's' : ''}` : 'Pick-up', areas.length ? `From ${naira(Math.min(...areas.map((a) => a.fee_kobo)))}${biz.free_delivery_kobo ? `, free from ${naira(biz.free_delivery_kobo)}` : ''}` : esc(biz.address || 'Collect from the shop')]);
  else if (biz.address) t.push(['pin', 'Find us', esc(biz.address)]);
  const pw = payWords(biz, methods);
  if (pw) t.push([methods.includes('online') ? 'lock' : 'card', 'How to pay', pw]);
  t.push(['clock', `<span data-hours-status="head">${status.open ? 'Open now' : 'Hours'}</span>`, biz.mode === 'food' ? `Order by ${clock(hm(biz.order_cutoff) ?? 1080)} for tomorrow` : `<span data-hours-status="short">${esc(status.text.replace(/^Open now · /, ''))}</span>`]);
  if (biz.whatsapp) t.push(['wa', 'Questions?', `<a href="https://wa.me/${biz.whatsapp}">Chat on WhatsApp</a>`]);
  return `<section class="trust"><ul class="w">${t.map(([ic, h, p]) => `<li>${icon(ic)}<span><b>${h}</b><small>${p}</small></span></li>`).join('')}</ul></section>`;
}

function hero(biz, { status, chips }) {
  const cta = biz.mode === 'bookings' ? ['#book', 'Book a time'] : biz.mode === 'food' ? ['#shop', 'See the menu'] : ['#shop', 'Shop now'];
  const words = `<h1 data-live="headline">${esc(biz.headline || biz.name)}</h1>
    <p class="tag" data-live="tagline" ${biz.tagline ? '' : 'hidden'}>${esc(biz.tagline)}</p>
    <div class="cta"><a class="btn accent" href="${cta[0]}">${cta[1]}</a>${biz.whatsapp ? `<a class="btn line" href="https://wa.me/${biz.whatsapp}">${icon('wa', 'ic sm')} WhatsApp</a>` : ''}</div>
    <ul class="chips"><li class="${status.open ? 'open' : ''}" data-hours-status="full">${esc(status.text)}</li>${chips.map((c) => `<li>${esc(c)}</li>`).join('')}</ul>`;
  const photo = biz.cover_id ? `<img class="cover" src="/p/${biz.cover_id}" alt="">` : '<div class="cover none"></div>';
  return `<section class="hero">${photo}<div class="hero-in">${words}</div></section>`;
}

const price = (m) => `<span class="price">${naira(m.price_kobo)}</span>${m.compare_kobo && m.compare_kobo > m.price_kobo ? ` <s class="was">${naira(m.compare_kobo)}</s>` : ''}`;

function card(biz, m, i = 0, vt = true) {   // vt: this copy carries the photo's page animation (not the duplicate in "On sale now")
  const out = m.stock === 0, off = m.compare_kobo > m.price_kobo ? Math.round((1 - m.price_kobo / m.compare_kobo) * 100) : 0;
  const badge = out ? '<span class="badge">Sold out</span>' : off ? `<span class="badge sale">−${off}%</span>` : m.stock != null && m.stock <= 3 ? `<span class="badge few">Only ${m.stock} left</span>` : '';
  return `<li data-cat="${esc(m.category)}" data-price="${m.price_kobo}" data-i="${i}" data-id="${m.id}" data-name="${esc(m.name.toLowerCase())}" class="${out ? 'out' : ''}">
  ${m.photos.length > 1 ? photoSlider(m, `/${biz.slug}/i/${m.id}`, badge, vt) : `<a href="/${biz.slug}/i/${m.id}" class="pic" data-tilt>${m.photos[0] ? `<img src="/p/${m.photos[0]}" alt="${esc(m.name)}" loading="lazy"${vt ? ` style="view-transition-name:item-${m.id};view-transition-class:pic"` : ''}>` : '<span class="nopic"></span>'}${badge}</a>`}
  ${m.category ? `<span class="cat-l">${esc(m.category)}</span>` : ''}
  <a href="/${biz.slug}/i/${m.id}" class="name">${esc(m.name)}</a>
  <div class="row"><div class="pr">${price(m)}</div>${out ? '' : `<div class="buybox" data-buy="${m.id}"><button class="add" data-add="${m.id}" aria-label="Add ${esc(m.name)} to cart">${icon('bag', 'ic sm')}<span>Add</span></button><div class="mini" hidden><button type="button" data-dec="${m.id}" aria-label="One fewer">−</button><span data-q></span><button type="button" data-inc="${m.id}" aria-label="One more">+</button></div></div>`}</div></li>`;
}

function grid(biz, items, { tools = true, vt = true } = {}) {
  if (!items.length) return `<p class="soon">${biz.mode === 'food' ? 'The menu' : 'Products'} coming soon.</p>`;
  const cats = [...new Set(items.map((i) => i.category).filter(Boolean))];
  const count = (c) => items.filter((i) => i.category === c).length;
  const bar = tools && items.length > 3 ? `<div class="tools">
  ${cats.length > 1 ? `<div class="cats" role="tablist">${['', ...cats].map((c, i) => `<button role="tab" aria-selected="${i === 0}" data-cat="${esc(c)}">${c ? esc(c) : 'All'}<i>${c ? count(c) : items.length}</i></button>`).join('')}</div>` : '<span></span>'}
  <div class="find"><label class="search">${icon('search', 'ic sm')}<input type="search" placeholder="Search ${biz.mode === 'food' ? 'the menu' : 'products'}" aria-label="Search" data-search></label>
  <select data-sort aria-label="Sort"><option value="">Featured</option><option value="low">Price: low to high</option><option value="high">Price: high to low</option><option value="new">Newest</option></select></div>
</div>` : '';
  return `${bar}<ul class="grid" data-grid>${items.map((m, i) => card(biz, m, i, vt)).join('')}</ul><p class="none" data-none hidden>Nothing matches. Try another word.</p>`;
}

function servicesList(biz, services) {
  if (!services.length) return '<p class="soon">Services coming soon.</p>';
  return `<ul class="svc">${services.map((s) => `<li>${s.photo_id ? `<img src="/p/${s.photo_id}" alt="" loading="lazy">` : ''}<div class="txt"><b>${esc(s.name)}</b>${s.description ? `<p>${esc(s.description)}</p>` : ''}<span class="muted">${duration(s.minutes)}</span></div><div class="end"><span class="price">${naira(s.price_kobo)}</span><a class="btn accent sm" href="/${biz.slug}/book?s=${s.id}">Book</a></div></li>`).join('')}</ul>`;
}

/** Photos you swipe through (a product with more than one photo): native scroll-snap, so swiping works with no script;
 *  public/store.js adds the dots, the arrows on desktop and the thumbnails. link: each photo opens the product (in the shop grid). */
function slides(m, link = '', vt = true) {
  const n = m.photos.length;
  const pics = m.photos.map((p, k) => {
    const img = `<img src="/p/${p}" alt="${k ? `${esc(m.name)}, photo ${k + 1} of ${n}` : esc(m.name)}" ${k ? 'loading="lazy"' : link ? 'loading="lazy"' : ''} ${k || !vt ? '' : `style="view-transition-name:item-${m.id};view-transition-class:pic"`}>`;
    return link ? `<a href="${link}" class="slide"${k ? ' tabindex="-1"' : ''}>${img}</a>` : `<div class="slide">${img}</div>`;
  }).join('');
  return `<div class="slides" data-slides>${pics}</div>
  <span class="dots" aria-hidden="true">${m.photos.map((_, k) => `<i${k ? '' : ' class="on"'}></i>`).join('')}</span>
  <button type="button" class="sl-prev" data-go="-1" aria-label="Previous photo" disabled>‹</button><button type="button" class="sl-next" data-go="1" aria-label="Next photo">›</button>`;
}
const photoSlider = (m, link, badge, vt = true) => `<div class="pic" data-slider data-tilt>${slides(m, link, vt)}${badge}</div>`;

const catalogJson = (items) => JSON.stringify(items.map((m) => ({ id: m.id, name: m.name, price: m.price_kobo, stock: m.stock, photo: m.photos[0] || null }))).replace(/</g, '\\u003c');

function cartDrawer(biz, items) {
  return `<aside class="drawer" id="cart" aria-label="Your cart" hidden><div class="dr-in">
  <div class="dr-head"><h2>Your cart</h2><button class="x" data-cart-close aria-label="Close cart">×</button></div>
  <ul class="lines" data-cart-lines></ul><p class="empty" data-cart-empty>Nothing here yet.</p>
  <div class="dr-foot"><p class="sum"><span>Subtotal</span><b data-cart-sub>₦0</b></p><a class="btn accent block" href="/${biz.slug}/checkout" data-checkout>Checkout</a><button type="button" class="clear-cart" data-cart-clear hidden>Clear cart</button></div>
</div></aside><script type="application/json" id="catalog" data-slug="${esc(biz.slug)}">${catalogJson(items)}</script>`;
}

function deliverySec(biz, areas) {
  if (biz.mode === 'bookings') return '';
  return `<section class="sec deliver" id="delivery"><div class="w">
  <div class="dv-head"><h2 class="st">Delivery</h2>${biz.free_delivery_kobo && areas.length ? `<p class="pill-l">${icon('truck', 'ic sm')} Free on orders from ${naira(biz.free_delivery_kobo)}</p>` : ''}</div>
  ${areas.length ? `<ul class="zones">${areas.map((a) => `<li><span>${esc(a.name)}</span><b>${naira(a.fee_kobo)}</b></li>`).join('')}</ul>
  <p class="muted">Not on the list? ${biz.whatsapp ? `<a href="https://wa.me/${biz.whatsapp}?text=${encodeURIComponent(`Hello ${biz.name}, do you deliver to my area?`)}">Ask on WhatsApp</a>` : 'Ask the shop'}.${biz.mode === 'food' ? ` Orders by ${clock(hm(biz.order_cutoff) ?? 1080)} arrive the next day.` : ''}</p>`
    : `<p>Pick up your order from <b>${esc(biz.address || biz.name)}</b>.${biz.address ? ` <a href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(biz.address)}" target="_blank" rel="noopener">Open in Maps</a>` : ''}</p>`}
</div></section>`;
}

function footer(biz, { now = new Date(), methods = [] } = {}) {
  const today = lagos(now).weekday, status = openNow(biz, now), pw = payWords(biz, methods);
  return `<section class="info" id="about"><div class="w">
  <div class="about">${biz.about ? `<h2>About ${esc(biz.name)}</h2><p>${esc(biz.about).replace(/\n/g, '<br>')}</p>` : `<h2>${esc(biz.name)}</h2>${biz.tagline ? `<p>${esc(biz.tagline)}</p>` : ''}`}
    <div class="contact">
      ${biz.whatsapp ? `<a class="btn accent" href="https://wa.me/${biz.whatsapp}">${icon('wa', 'ic sm')} Chat on WhatsApp</a>` : ''}
      ${biz.address ? `<a class="btn line" href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(biz.address)}" target="_blank" rel="noopener">${icon('pin', 'ic sm')} Directions</a>` : ''}
    </div>
    ${biz.address ? `<p class="addr">${icon('pin', 'ic sm')} ${esc(biz.address)}</p>` : ''}
    ${biz.whatsapp ? `<p class="addr">${icon('wa', 'ic sm')} ${esc(phoneShown(biz.whatsapp))}</p>` : ''}
  </div>
  <div class="hours-card"><h2>Opening hours</h2><p class="now ${status.open ? 'open' : ''}" data-hours-status="full">${esc(status.text)}</p><script type="application/json" id="store-hours">${JSON.stringify(biz.hours).replace(/</g, '\\u003c')}</script>
    <table class="hours">${biz.hours.map((h, i) => `<tr class="${i === today ? 'today' : ''}"><th>${DAYS[i]}</th><td>${h ? `${clock(hm(h.open))} – ${clock(hm(h.close))}${hm(h.close) <= hm(h.open) ? ' (next day)' : ''}` : 'Closed'}</td></tr>`).join('')}</table><p class="muted small">Times are Lagos time (WAT).</p><script type="module" src="/static/hours-live.js?v=${V}"></script></div>
</div></section>
<footer class="sf"><div class="w sf-in">
  <div><b class="sf-name">${esc(biz.name)}</b>${pw ? `<small>${esc(pw)}</small>` : ''}</div>
  <nav><a href="/${biz.slug}#${biz.mode === 'bookings' ? 'book' : 'shop'}">${biz.mode === 'bookings' ? 'Services' : biz.mode === 'food' ? 'Menu' : 'Shop'}</a>${biz.mode === 'bookings' ? '' : `<a href="/${biz.slug}#delivery">Delivery</a>`}<a href="/${biz.slug}#about">About</a></nav>
  <div class="sf-end"><span>© ${new Date(now).getFullYear()} ${esc(biz.name)}</span>${isBusiness(biz) ? '' : `<a href="${esc(process.env.PUBLIC_URL || '/')}" class="made"><img src="/static/brand/shop68-symbol-${palette(biz).dark ? 'light' : 'dark'}.svg?v=4" alt="" width="18" height="18">Made with Shop68</a>`}</div>
</div></footer>`;
}

/** On phones: a bar at the bottom with the cart total, once something is in the cart. */
const cartBar = () => `<button class="cart-bar" data-cart-open data-cart-bar hidden><span>${icon('bag', 'ic sm')} View cart <i data-cart-count>0</i></span><b data-cart-total>₦0</b></button>`;

// ---------------------------------------------------------------- clothing rail (Business plan layout)
/** Products hang on a rail; tapping one swings it out into a panel with its price and Add to cart.
 *  Uses each product's first photo; white backgrounds melt into the backdrop (multiply), cut-out PNGs look best. */
export const railOn = (biz, items) => biz.mode === 'products' && biz.showcase === 'rail' && isBusiness(biz) && items.filter((m) => m.photos[0]).length >= 3;
function clothingRail(biz, items) {
  const hung = items.filter((m) => m.photos[0]).slice(0, 30);
  const data = hung.map((m) => ({ id: m.id, name: m.name, cat: m.category || '', price: naira(m.price_kobo), was: m.compare_kobo > m.price_kobo ? naira(m.compare_kobo) : '',
    desc: String(m.description || '').slice(0, 220), few: m.stock != null && m.stock > 0 && m.stock <= 5 ? m.stock : null, out: m.stock === 0, photo: m.photos[0], href: `/${biz.slug}/i/${m.id}` }));
  return `<section class="hang-sec" id="collection" aria-label="Collection"><div class="hang" data-hang>
  <div class="hang-head"><p class="hang-kicker">The collection</p><p class="hang-hint">Scroll the rail · tap a piece to see it</p></div>
  <div class="hang-stage">
    <div class="hang-bar" aria-hidden="true"></div>
    <ul class="hang-track" data-hang-track>${hung.map((m, i) => `<li style="--d:${(i % 5) * 0.4}s"><button type="button" class="garment${m.stock === 0 ? ' out' : ''}" data-garment="${i}" aria-label="${esc(m.name)}, ${naira(m.price_kobo)}${m.stock === 0 ? ', sold out' : ''}">
      <span class="hook" aria-hidden="true"></span><span class="tag" aria-hidden="true">${naira(m.price_kobo)}</span>
      <img src="/p/${m.photos[0]}" alt="" loading="${i < 6 ? 'eager' : 'lazy'}" decoding="async" style="view-transition-name:item-${m.id};view-transition-class:pic"></button></li>`).join('')}</ul>
    <button type="button" class="hang-nav prev" data-hang-go="-1" aria-label="Scroll the rail left">‹</button><button type="button" class="hang-nav next" data-hang-go="1" aria-label="Scroll the rail right">›</button>
  </div>
  <div class="hang-detail" data-hang-detail hidden role="dialog" aria-label="Product">
    <button type="button" class="x" data-hang-close aria-label="Back to the rail">×</button>
    <div class="hd-pic"><img alt="" data-hd-img></div>
    <div class="hd-info"><p class="hd-cat" data-hd-cat></p><h3 data-hd-name></h3><p class="hd-price"><b data-hd-price></b> <s data-hd-was></s></p>
      <p class="hd-desc" data-hd-desc></p><p class="hd-few" data-hd-few></p>
      <div class="hd-act"><button type="button" class="btn accent" data-hd-add>Add to cart</button><a class="hd-more" data-hd-link href="#">Full details</a></div></div>
  </div>
</div><script type="application/json" id="hang-data">${JSON.stringify(data).replace(/</g, '\\u003c')}</script></section>`;
}

export function storefront({ biz, services, items, areas, methods = [], preview, now, embed = false }) {
  const status = openNow(biz, now), chips = [];
  if (biz.mode === 'bookings' && services.length) chips.push(`From ${naira(Math.min(...services.map((s) => s.price_kobo)))}`);
  if (biz.mode !== 'bookings' && items.length) chips.push(`${items.length} ${biz.mode === 'food' ? 'dishes' : 'products'}`);
  const deals = items.filter((m) => m.compare_kobo > m.price_kobo && m.stock !== 0);
  const main = biz.mode === 'bookings'
    ? `<section class="sec" id="book"><div class="w"><div class="sec-head"><h2 class="st">Services</h2><p class="muted">${services.length} service${services.length === 1 ? '' : 's'} · pick one to see free times</p></div>${servicesList(biz, services)}</div></section>`
    : `${deals.length >= 2 && items.length >= 8 ? `<section class="sec deals"><div class="w"><div class="sec-head"><h2 class="st">On sale now</h2></div><ul class="grid rail">${deals.map((m, i) => card(biz, m, i, false)).join('')}</ul></div></section>` : ''}
${railOn(biz, items) ? clothingRail(biz, items) : ''}<section class="sec" id="shop"><div class="w"><div class="sec-head"><h2 class="st">${railOn(biz, items) ? 'All products' : biz.mode === 'food' ? 'Menu' : 'Shop'}</h2>${items.length ? `<p class="muted">${items.length} ${biz.mode === 'food' ? 'dishes' : 'products'}</p>` : ''}</div>${grid(biz, items, { vt: !railOn(biz, items) })}</div></section>
${deliverySec(biz, areas)}`;
  return storePage({
    biz, preview, embed, title: biz.name, desc: biz.tagline,
    body: `${header(biz, { search: biz.mode !== 'bookings' && items.length > 3 })}<main id="main" tabindex="-1">${hero(biz, { status, chips })}${trust(biz, areas, methods, status)}${main}</main>${footer(biz, { now, methods })}${biz.mode === 'bookings' ? '' : cartDrawer(biz, items) + cartBar()}`,
  });
}

export function itemPage({ biz, item, items, more, areas = [], methods = [] }) {
  const out = item.stock === 0;
  return storePage({
    biz, title: `${item.name} · ${biz.name}`, desc: item.description,
    body: `${header(biz)}<main id="main" tabindex="-1" class="w item">
  <p class="crumb"><a href="/${biz.slug}#shop">← ${biz.mode === 'food' ? 'Menu' : 'Shop'}</a></p>
  <div class="item-grid">
    <div class="gallery">${item.photos.length > 1 ? `<div data-slider class="stage">${slides(item)}</div><div class="thumbs">${item.photos.map((p, i) => `<button type="button" data-slide-to="${i}" aria-label="Show photo ${i + 1} of ${item.photos.length}" class="${i ? '' : 'on'}"><img src="/p/${p}" alt=""></button>`).join('')}</div>`
      : item.photos.length ? `<img src="/p/${item.photos[0]}" alt="${esc(item.name)}" data-main style="view-transition-name:item-${item.id};view-transition-class:pic">` : '<span class="nopic big"></span>'}</div>
    <div class="buy">
      <h1>${esc(item.name)}</h1><p class="big-price">${price(item)}</p>
      ${item.description ? `<p class="desc">${esc(item.description).replace(/\n/g, '<br>')}</p>` : ''}
      ${out ? '<p class="badge-l">Sold out</p>' : `${item.stock != null && item.stock <= 5 ? `<p class="few">Only ${item.stock} left</p>` : ''}
      <div class="qty-row"><div class="stepper"><button type="button" data-step="-1" aria-label="Fewer">−</button><input type="number" value="1" min="1" max="${item.stock ?? 50}" data-qty aria-label="How many"><button type="button" data-step="1" aria-label="More">+</button></div>
      <button class="btn accent" data-add="${item.id}" data-from-qty>Add to cart</button></div>`}
      ${biz.whatsapp ? `<p><a class="btn line sm" href="https://wa.me/${biz.whatsapp}?text=${encodeURIComponent(`Hello ${biz.name}, I'm asking about ${item.name}.`)}">${icon('wa', 'ic sm')} Ask on WhatsApp</a></p>` : ''}
      <ul class="perks">
        ${biz.mode !== 'bookings' ? `<li>${icon('truck', 'ic sm')}<span>${areas.length ? `Delivery from ${naira(Math.min(...areas.map((x) => x.fee_kobo)))} to ${areas.length} area${areas.length > 1 ? 's' : ''}${biz.free_delivery_kobo ? `. Free from ${naira(biz.free_delivery_kobo)}` : ''}. <a href="/${biz.slug}#delivery">See areas</a>` : `Pick up from ${esc(biz.address || 'the shop')}`}</span></li>` : ''}
        ${payWords(biz, methods) ? `<li>${icon(methods.includes('online') ? 'lock' : 'card', 'ic sm')}<span>${esc(payWords(biz, methods))}</span></li>` : ''}
        ${biz.mode === 'food' ? `<li>${icon('clock', 'ic sm')}<span>Order by ${clock(hm(biz.order_cutoff) ?? 1080)} for tomorrow</span></li>` : ''}
      </ul>
    </div>
  </div>
  ${more.length ? `<section class="sec"><h2 class="st">You may also like</h2>${grid(biz, more, { tools: false })}</section>` : ''}
</main>${footer(biz, { methods })}${cartDrawer(biz, items)}${cartBar()}`,
  });
}

export function checkout({ biz, areas, methods, days, today, error, v = {} }) {
  const label = { delivery: biz.mode === 'food' || biz.mode === 'products' ? 'Pay on delivery' : 'Pay at the shop', transfer: 'Bank transfer', online: 'Card, transfer or USSD (Paystack)' };
  const help = { delivery: 'Cash or transfer when your order arrives.', transfer: `Transfer to ${esc(biz.bank_name)} after you order. The account details show on the next page.`, online: 'Pay securely now on Paystack.' };
  return storePage({
    biz, chat: false, title: `Checkout · ${biz.name}`,
    body: `${header(biz)}<main id="main" tabindex="-1" class="w checkout">
<h1>Checkout</h1>${flash(error, 'err')}
<noscript><p class="flash err">Your browser needs JavaScript turned on to use the cart.</p></noscript>
<form method="post" action="/${biz.slug}/checkout" class="co-grid" data-checkout-form data-src-form data-free="${biz.free_delivery_kobo || 0}"><input type="hidden" name="once" value="${onceToken()}">
  <input type="hidden" name="cart" data-cart-field value="${esc(v.cart || '')}">
  <div class="co-main">
    <section><h2>Your details</h2><div class="fields">
      <label>Name <input name="name" required maxlength="60" value="${esc(v.name)}" autocomplete="name"></label>
      <label>Phone number <input name="phone" required inputmode="tel" value="${esc(v.phone)}" autocomplete="tel" placeholder="0803 123 4567"></label>
      ${methods.includes('online') ? `<label>Email <span class="opt">for your Paystack receipt (optional)</span><input name="email" type="email" maxlength="120" value="${esc(v.email)}" autocomplete="email"></label>` : ''}
    </div></section>
    <section><h2>${areas.length ? 'Delivery' : 'Pick-up'}</h2><div class="fields">
      ${areas.length ? `<fieldset class="areas"><legend>Where should we deliver?</legend>
        ${areas.length > 8 ? '<input type="search" class="area-find" placeholder="Search your area" aria-label="Search your area" data-area-find>' : ''}
        <div class="area-list">${areas.map((a) => `<label class="area" data-area-name="${esc(a.name.toLowerCase())}"><input type="radio" name="area" value="${a.id}" data-fee="${a.fee_kobo}" required ${String(v.area) === String(a.id) ? 'checked' : ''}><span><b>${esc(a.name)}</b><em data-area-fee="${a.fee_kobo}">${naira(a.fee_kobo)}</em></span></label>`).join('')}</div>
        ${biz.free_delivery_kobo ? `<p class="free-note" data-free-note>Free delivery on orders from <b>${naira(biz.free_delivery_kobo)}</b>. <span data-free-left></span></p>` : ''}
        <p class="muted small">Area not listed? ${biz.whatsapp ? `<a href="https://wa.me/${biz.whatsapp}?text=${encodeURIComponent(`Hello ${biz.name}, do you deliver to my area?`)}">Ask on WhatsApp</a>` : 'Ask the shop'} before you order.</p>
      </fieldset>
      <label>Address <input name="address" required maxlength="160" value="${esc(v.address)}" autocomplete="street-address"></label>` : `<p>Collect your order from <b>${esc(biz.address || biz.name)}</b>.</p>`}
      ${biz.mode === 'food' ? `<label>Delivery day <select name="day" required>${(days || []).map((d, i) => `<option value="${d}" ${(v.day ? v.day === d : i === 0) ? 'selected' : ''}>${dayLabel(d)}${today && d === addDays(today, 1) ? ' · tomorrow' : ''}${i === 0 ? ' (earliest)' : ''}</option>`).join('')}</select><small>${today && days?.[0] === addDays(today, 1) ? `You're ordering before today's ${clock(hm(biz.order_cutoff) ?? 1080)} cut-off, so the earliest delivery is tomorrow.` : `Orders after ${clock(hm(biz.order_cutoff) ?? 1080)} miss the next day, so the earliest delivery is ${days?.[0] ? dayLabel(days[0]) : 'shown here'}.`} Food is cooked for the day you choose. Same-day delivery isn't offered.</small></label>` : ''}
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

/** The grouped time picker (Morning, Afternoon, Evening; start and end of each time). The booking page uses it
 *  with real radio buttons; the home page shows the same markup, not clickable (live: false). */
export function slotPicker({ slots, minutes, selected = null, live = true }) {
  return [['Morning', 0, 720], ['Afternoon', 720, 960], ['Evening', 960, 1440]].map(([label, from, to]) => {
    const part = slots.filter((m) => m >= from && m < to);
    if (!part.length) return '';
    const times = part.map((m) => {
      const face = `<span><b>${clock(m)}</b><small>to ${clock(m + minutes)}</small></span>`;
      return live ? `<label><input type="radio" name="t" value="${m}" required ${String(selected) === String(m) ? 'checked' : ''} data-slot="${clock(m)} to ${clock(m + minutes)}">${face}</label>`
        : `<div class="slot${String(selected) === String(m) ? ' on' : ''}">${face}</div>`;
    }).join('');
    return live ? `<fieldset class="slot-group"><legend>${label} <span>${part.length} free</span></legend><div class="slots">${times}</div></fieldset>`
      : `<div class="slot-group"><p class="slot-legend">${label} <span>${part.length} free</span></p><div class="slots">${times}</div></div>`;
  }).join('');
}

export function bookPage({ biz, service, days, day, slots, depositKobo, methods, error, v = {} }) {
  return storePage({
    biz, chat: false, title: `Book ${service.name} · ${biz.name}`,
    body: `${header(biz)}<main id="main" tabindex="-1" class="w booking">
  <p class="crumb"><a href="/${biz.slug}#book">← Services</a></p>
  <div class="bk-head">${service.photo_id ? `<img src="/p/${service.photo_id}" alt="">` : ''}<div><h1>${esc(service.name)}</h1><p class="muted">${duration(service.minutes)} · <span class="price">${naira(service.price_kobo)}</span></p></div></div>
  ${flash(error, 'err')}
  <h2>Choose a day</h2>
  <div class="days">${days.map((d) => `<a href="/${biz.slug}/book?s=${service.id}&d=${d.date}" class="${d.date === day ? 'on' : ''} ${d.open ? '' : 'shut'}" ${d.date === day ? 'aria-current="date"' : ''}><small>${dayLabel(d.date).split(',')[0]}</small><b>${new Date(d.date + 'T12:00:00Z').getUTCDate()}</b></a>`).join('')}</div>
  <form method="post" action="/${biz.slug}/book" class="bk-form" data-once-form data-src-form><input type="hidden" name="once" value="${onceToken()}">
    <input type="hidden" name="s" value="${service.id}"><input type="hidden" name="d" value="${day}">
    <h2>Time on ${dayLabel(day)}</h2>
    <p class="muted small slot-why">${esc(service.name)} takes ${duration(service.minutes)}. Only times that are free for the whole ${duration(service.minutes)} and finish by closing are shown; full or past times are left out.</p>
    ${slots.length ? `${slotPicker({ slots, minutes: service.minutes, selected: v.t })}
    <p class="bk-pick" data-pick aria-live="polite" hidden>${esc(service.name)} · ${dayLabel(day)} · <b data-pick-time></b></p>
    <div class="fields">
      <label>Name <input name="name" required maxlength="60" value="${esc(v.name)}" autocomplete="name"></label>
      <label>Phone number <input name="phone" required inputmode="tel" value="${esc(v.phone)}" autocomplete="tel" placeholder="0803 123 4567"></label>
      ${depositKobo ? `<label>Email <span class="opt">for your receipt (optional)</span><input name="email" type="email" maxlength="120" value="${esc(v.email)}"></label>` : ''}
      <label>Note <span class="opt">(optional)</span><input name="note" maxlength="200" value="${esc(v.note)}"></label>
    </div>
    ${depositKobo ? `<p class="dep">A deposit of <b>${naira(depositKobo)}</b> holds your time. You pay it now on Paystack and the rest, <b>${naira(service.price_kobo - depositKobo)}</b>, at the shop.</p>`
      : methods.length ? `<p class="muted">You pay at the shop.</p>` : ''}
    <button class="btn accent block">${depositKobo ? `Pay ${naira(depositKobo)} deposit and book` : `Book for ${naira(service.price_kobo)}`}</button>`
      : `<p class="soon">No free times this day: it's fully booked, closed, or too late for ${duration(service.minutes)} before closing. Try another day.</p>`}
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
    body: `${header(biz)}<main id="main" tabindex="-1" class="w receipt">
  <h1>${title}</h1>${flash(error, 'err')}
  <p class="code">${isOrder ? 'Order' : 'Booking'} code <b>${x.code}</b> <button type="button" class="copy-btn" data-copy-text="${x.code}">Copy</button></p>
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

export const closed = (biz) => storePage({ biz, title: biz.name, body: `<main id="main" tabindex="-1" class="w receipt"><h1>${esc(biz.name)}</h1><p>This store is closed for now. Please check back later.</p></main>` });

/** What a customer would see after ordering, in an example store, where nothing is saved. */
const PAY_WORDS = { online: 'Card, transfer or USSD on Paystack', transfer: 'Bank transfer', delivery: 'Pay on delivery' };
export const demoDone = ({ biz, kind, summary }) => storePage({ biz, title: `Demo ${kind} · ${biz.name}`, body: `${header(biz)}<main id="main" tabindex="-1" class="w receipt demo-done">
  <p class="big-tick" aria-hidden="true">✓</p>
  <h1>That's how easy it is.</h1>
  <p class="lead-l">This is a demo, so nothing was saved and no one was charged. In a real store, this ${kind} would now be in the owner's dashboard, with an email alert${kind === 'order' ? ' and the customer\'s receipt' : ' and the time held'}.</p>
  ${summary && kind === 'order' ? `<section class="demo-sum" aria-label="The order this demo would have made"><h2>The order you just tried</h2><ul class="rlines">
    ${summary.lines.map((l) => `<li>${l.qty} × ${esc(l.name)} <span class="r">${naira(l.price_kobo * l.qty)}</span></li>`).join('')}
    <li>${summary.area ? `Delivery to ${esc(summary.area)}` : 'Pick-up'} <span class="r">${summary.area && !summary.fee ? 'Free' : naira(summary.fee)}</span></li>
    <li><b>Total</b> <span class="r"><b>${naira(summary.total)}</b></span></li>
    ${summary.day ? `<li>For ${dayLabel(summary.day)}</li>` : ''}
    <li>Payment: ${PAY_WORDS[summary.method] || ''}</li></ul></section>` : ''}
  ${summary && kind === 'booking' ? `<section class="demo-sum" aria-label="The booking this demo would have made"><h2>The booking you just tried</h2><ul class="rlines">
    <li><b>${esc(summary.service)}</b>, ${dayLabel(summary.day)} at ${clock(summary.start)} <span class="r">${duration(summary.minutes)}</span></li>
    <li>Price <span class="r">${naira(summary.price)}</span></li>
    ${summary.deposit ? `<li>Deposit to hold the time <span class="r">${naira(summary.deposit)}</span></li><li>Pay at the shop <span class="r">${naira(summary.price - summary.deposit)}</span></li>` : ''}</ul></section>` : ''}
  <div class="cta"><a class="btn accent" href="/signup">Start your store free</a><a class="btn line" href="/${biz.slug}">Back to the demo</a></div>
  <p class="muted small">Your store would look like this, with your own products, prices, colours and link.</p>
  <script>try{localStorage.removeItem("cart:${esc(biz.slug)}")}catch(e){}</script>
</main>` });
