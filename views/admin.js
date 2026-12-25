import { esc, naira, phoneShown, clock, dayLabel, duration } from '../lib.js';
import { page, flash, icon } from './layout.js';
import { THEMES, FONTS, palette } from '../themes.js';
import { isPro, isBusiness, planName, daysLeft, FREE_LIMIT, PRO_FEATURES, FREE_FEATURES, BUSINESS_FEATURES, monthlyKobo, priceFor } from '../plans.js';

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MODE = {
  bookings: { things: 'Services', thing: 'service', sales: 'Bookings', sale: 'booking' },
  food: { things: 'Menu', thing: 'menu item', sales: 'Orders', sale: 'order' },
  products: { things: 'Products', thing: 'product', sales: 'Orders', sale: 'order' },
};
export const modeWords = (m) => MODE[m] || MODE.products;
const STATUS = { awaiting_payment: 'Awaiting payment', new: 'New', confirmed: 'Confirmed', done: 'Done', cancelled: 'Cancelled' };
const PAY = { unpaid: 'Unpaid', claimed: 'Says paid', paid: 'Paid', deposit_paid: 'Deposit paid', failed: 'Payment failed' };
const METHOD = { delivery: 'Pay on delivery', transfer: 'Bank transfer', online: 'Paystack' };
/** Naira for a form field, with commas: 32000 kobo-free → "32,000". */
const money = (kobo) => (kobo == null || kobo === '' ? '' : (kobo / 100).toLocaleString('en-NG', { maximumFractionDigits: 2 }));
const pill = (kind, text) => `<span class="pill ${kind}">${esc(text)}</span>`;
export const statusPill = (s) => pill(`s-${s}`, STATUS[s] || s);
export const payPill = (p) => pill(`p-${p}`, PAY[p] || p);

/** The admin frame: sidebar, top bar with the live store link, and the page. */
export function shell({ owner, biz, active, title, body, msg, err, actions = '', host, wide = false, js = [], now = new Date() }) {
  const w = modeWords(biz.mode);
  const nav = [
    ['home', '/admin', 'Home'],
    [biz.mode === 'bookings' ? 'calendar' : 'orders', '/admin/sales', w.sales],
    ['tag', '/admin/catalog', w.things],
    ['users', '/admin/customers', 'Customers'],
    ['store', '/admin/store', 'Online store'],
    ['wa', '/admin/assistant', 'WhatsApp assistant'],
    ['card', '/admin/payments', 'Payments'],
    ['gear', '/admin/settings', 'Settings'],
    ['star', '/admin/plan', isPro(biz, now) ? `Plan: ${planName(biz, now)}` : 'Plan'],
  ];
  const left = daysLeft(biz, now);
  const unverified = process.env.RESEND_API_KEY && owner.email && !owner.email_verified;
  const banner = biz.suspended ? '<p class="banner bad">Your store is paused by Shop68, so customers can\'t see it. Message Shop68 support to sort it out.</p>'
    : unverified ? `<div class="banner verify"><span>Confirm your email: we sent a link to <b>${esc(owner.email)}</b>. It turns on order alerts and password help.</span><form method="post" action="/admin/verify/resend"><button class="btn ghost sm">Send again</button></form></div>`
    : left && left <= 5 && active !== '/admin/plan' ? `<p class="banner">Pro ends in ${left} day${left > 1 ? 's' : ''}. <a href="/admin/plan">Renew</a> to keep Paystack and the WhatsApp assistant.</p>` : '';
  const link = `${host}/${biz.slug}`;
  return page({
    title: `${title} · ${biz.name}`,
    css: ['admin'],
    js: ['admin', ...js],
    bodyClass: 'admin',
    body: `<div class="frame">
<aside class="side" id="side">
  <a class="logo" href="/admin" aria-label="Shop68"><img src="/static/brand/shop68-wordmark-light.svg?v=4" alt="Shop68" width="111" height="32"></a>
  <div class="biz"><b>${esc(biz.name)}</b><span>${esc(owner.name)}</span></div>
  <nav>${nav.map(([ic, href, label]) => `<a href="${href}" class="${active === href ? 'on' : ''}">${icon(ic)}<span>${label}</span></a>`).join('')}</nav>
  <button type="button" class="theme-sw" data-theme-sw aria-pressed="false"><span class="knob" aria-hidden="true"></span><span>Dark mode</span></button>
  <form method="post" action="/logout" class="out"><button class="logout">${icon('out', 'ic sm')} Log out</button></form>
</aside>
<div class="main">
  <header class="bar">
    <button class="menu-btn" aria-controls="side" aria-expanded="false" data-menu>Menu</button>
    <a class="live" href="/${biz.slug}" target="_blank" rel="noopener">${esc(link.replace(/^https?:\/\//, ''))} ${icon('ext', 'ic sm')}</a>
    <button type="button" class="copy-btn" data-copy-text="${esc(link)}">Copy link</button>
    <a class="btn ghost sm" href="https://wa.me/?text=${encodeURIComponent(`${biz.name}: ${link}?utm_source=whatsapp`)}">${icon('wa', 'ic sm')} Share</a>
  </header>
  <main id="main" tabindex="-1" class="content${wide ? ' wide' : ''}">
    <div class="head"><h1>${esc(title)}</h1><div class="acts">${actions}</div></div>
    ${banner}${flash(msg)}${flash(err, 'err')}
    ${body}
  </main>
</div></div>`,
  });
}

// ---------------------------------------------------------------- home
function chart(days) {
  const max = Math.max(1, ...days.map((d) => d.kobo));
  const W = 640, H = 160, bw = W / days.length;
  return `<figure class="chart"><svg viewBox="0 0 ${W} ${H + 24}" role="img" aria-label="Sales for the last ${days.length} days">
${days.map((d, i) => { const h = Math.round((d.kobo / max) * (H - 8)); return `<g><title>${dayLabel(d.date)}: ${naira(d.kobo)}</title><rect x="${i * bw + 3}" y="${H - h}" width="${bw - 6}" height="${Math.max(h, d.kobo ? 2 : 1)}" rx="3" class="${d.kobo ? 'bar' : 'bar zero'}"/>${i % 2 === 0 || days.length <= 7 ? `<text x="${i * bw + bw / 2}" y="${H + 18}" text-anchor="middle">${new Date(d.date + 'T12:00:00Z').getUTCDate()}</text>` : ''}</g>`; }).join('')}
</svg></figure>`;
}

export function home({ owner, biz, host, stats, days, todo, recent, next = [], sources = [], steps, msg, err }) {
  const w = modeWords(biz.mode);
  const left = steps.filter((s) => !s.done);
  return shell({
    owner, biz, host, msg, err, active: '/admin', title: `Good to see you, ${owner.name.split(' ')[0]}`,
    body: `${biz.onboarded ? '' : '<section class="card setup"><h2>Finish setting up your store</h2><p class="muted">About five minutes: pick a look, add your first item, delivery and payment.</p><p><a class="btn accent" href="/admin/welcome">Continue set-up</a></p></section>'}${left.length && biz.onboarded ? `<section class="card setup"><h2>Finish setting up</h2><p class="muted">${steps.length - left.length} of ${steps.length} done. Pages with photos and payment options get more ${w.sales.toLowerCase()}.</p>
  <ol class="steps">${steps.map((s) => `<li class="${s.done ? 'done' : ''}"><a href="${s.href}">${esc(s.label)}</a></li>`).join('')}</ol></section>` : ''}
<div class="cols lead">
  <section class="card attn${todo.length ? ' on' : ''}"><h2>Needs your attention</h2>${todo.length ? `<ul class="todo">${todo.map((t) => `<li><a href="${t.href}">${esc(t.text)}</a></li>`).join('')}</ul>` : '<p class="muted">You are up to date. New orders, bookings and transfers to check will show here.</p>'}</section>
  <section class="card"><h2>${{ bookings: 'Coming up this week', food: 'To cook and deliver', products: 'Confirmed, ready to send' }[biz.mode]}</h2>${next.length ? `<ul class="recent nextup">${next.map((r) => `<li><a href="${r.href}"><b>${esc(r.when)} · ${esc(r.name)}</b><span>${esc(r.what)}</span></a><span class="r">${statusPill(r.status)}</span></li>`).join('')}</ul><p class="small"><a href="/admin/sales">See all ${w.sales.toLowerCase()}</a></p>` : `<p class="muted">${{ bookings: 'No bookings in the next 7 days.', food: 'No orders to deliver in the next 3 days.', products: 'No confirmed orders waiting to be sent.' }[biz.mode]}</p>`}</section>
</div>
<section class="card"><div class="stats">
  <div><span>Sales, last 30 days</span><b>${naira(stats.sales)}</b></div>
  <div><span>${w.sales}</span><b>${stats.count.toLocaleString('en-NG')}</b></div>
  <div><span>Average ${w.sale}</span><b>${stats.paid ? naira(Math.round(stats.sales / stats.paid / 100) * 100) : '—'}</b></div>
  <div><span>Customers</span><b>${stats.customers.toLocaleString('en-NG')}</b></div>
</div>
<h2 class="sub">Last 14 days</h2>${days.some((d) => d.kobo) ? `${chart(days)}<p class="muted small">Counts ${w.sales.toLowerCase()} that are paid or done.</p>` : `<p class="muted">Your daily sales will show here once ${w.sales.toLowerCase()} are paid or done.</p>`}</section>
<section class="card"><h2>Where your ${w.sales.toLowerCase()} come from</h2>${sources.length ? `<ul class="srcs">${sources.map((r) => `<li><span>${esc(r.source)}</span><span class="srcbar" style="--w:${Math.max(6, Math.round((100 * r.n) / sources[0].n))}%"></span><b>${r.n}</b></li>`).join('')}</ul><p class="muted small">Last 30 days. Share links with <code>?utm_source=instagram</code> (or tiktok, facebook…) on the end to see which ones bring sales. The Share button above does this for WhatsApp.</p>` : `<p class="muted">Once customers order, you'll see here whether they came from WhatsApp, Instagram, TikTok or elsewhere. Tip: share your link with <code>?utm_source=instagram</code> on the end.</p>`}</section>
<section class="card"><h2>Latest ${w.sales.toLowerCase()}</h2>${recent.length ? `<ul class="recent">${recent.map((r) => `<li><a href="${r.href}"><b>${esc(r.name)}</b><span>${esc(r.what)}</span></a><span class="r">${naira(r.kobo)}${statusPill(r.status)}</span></li>`).join('')}</ul>` : `<p class="muted">No ${w.sales.toLowerCase()} yet. Share your link on WhatsApp to get the first one.</p>`}</section>`,
  });
}

// ---------------------------------------------------------------- orders
const FILTERS = [['all', 'All'], ['action', 'Needs action'], ['unpaid', 'Unpaid'], ['done', 'Done'], ['cancelled', 'Cancelled']];
export function orders({ owner, biz, host, list, filter, msg, err }) {
  return shell({
    owner, biz, host, msg, err, active: '/admin/sales', title: 'Orders', wide: true,
    body: `<nav class="filters">${FILTERS.map(([k, l]) => `<a href="?f=${k}" class="${filter === k ? 'on' : ''}">${l}</a>`).join('')}</nav>
<section class="card flush">${list.length ? `<table class="table"><thead><tr><th>Order</th><th>Date</th><th>Customer</th><th>Payment</th><th>Status</th><th class="num">Total</th></tr></thead><tbody>
${list.map((o) => `<tr data-href="/admin/sales/${o.id}"><td><a href="/admin/sales/${o.id}">#${o.code}</a></td><td>${dayLabel(o.created_day)}${o.deliver_day ? `<small>for ${dayLabel(o.deliver_day)}</small>` : ''}</td><td>${esc(o.customer_name)}<small>${esc(phoneShown(o.customer_phone))}</small></td><td>${payPill(o.payment)}<small>${METHOD[o.pay_method]}</small></td><td>${statusPill(o.status)}</td><td class="num">${naira(o.total_kobo)}</td></tr>`).join('')}
</tbody></table>` : '<p class="empty">No orders here yet.</p>'}</section>`,
  });
}

const statusForms = (base, x) => {
  const next = { awaiting_payment: ['cancelled'], new: ['confirmed', 'cancelled'], confirmed: ['done', 'cancelled'], done: [], cancelled: [] }[x.status];
  const label = { confirmed: 'Confirm', done: 'Mark done', cancelled: 'Cancel' };
  return next.map((s) => `<form method="post" action="${base}/status"><input type="hidden" name="status" value="${s}"><button class="btn ${s === 'cancelled' ? 'ghost danger' : s === 'confirmed' ? '' : 'ghost'}">${label[s]}</button></form>`).join('');
};

export function orderPage({ owner, biz, host, o, msg, err }) {
  const wa = `https://wa.me/${o.customer_phone}?text=${encodeURIComponent(`Hello ${o.customer_name}, this is ${biz.name} about your order #${o.code}.`)}`;
  const canMarkPaid = o.payment !== 'paid' && o.status !== 'cancelled' && o.pay_method !== 'online';
  return shell({
    owner, biz, host, msg, err, active: '/admin/sales', title: `Order #${o.code}`,
    actions: `<a class="btn ghost" href="${wa}">${icon('wa', 'ic sm')} WhatsApp customer</a>`,
    body: `<div class="cols wide-left">
<section class="card"><h2>Items</h2><table class="table lines">${o.items.map((i) => `<tr><td>${i.qty} ×</td><td>${esc(i.name)}</td><td class="num">${naira(i.price_kobo * i.qty)}</td></tr>`).join('')}
<tr class="sum"><td></td><td>Subtotal</td><td class="num">${naira(o.subtotal_kobo)}</td></tr>
<tr class="sum"><td></td><td>${o.area_name ? `Delivery to ${esc(o.area_name)}` : 'Pick-up'}</td><td class="num">${naira(o.delivery_kobo)}</td></tr>
<tr class="sum total"><td></td><td>Total</td><td class="num">${naira(o.total_kobo)}</td></tr></table>
<div class="row-acts">${statusForms(`/admin/sales/${o.id}`, o)}</div></section>
<div>
<section class="card"><h2>Status</h2><p>${statusPill(o.status)} ${payPill(o.payment)}</p><p class="muted">${METHOD[o.pay_method]}${o.pay_ref ? ` · ref ${esc(o.pay_ref)}` : ''}</p>${o.source ? `<p class="muted small">Came from: <b>${esc(o.source)}</b></p>` : ''}
${o.payment === 'claimed' ? '<p class="note">The customer says they have sent the transfer. Check your bank app, then mark it paid.</p>' : ''}
${canMarkPaid ? `<form method="post" action="/admin/sales/${o.id}/paid"><button class="btn ${o.payment === 'claimed' ? '' : 'ghost'}">Mark as paid</button></form>` : ''}</section>
<section class="card"><h2>Customer</h2><p><b>${esc(o.customer_name)}</b><br>${esc(phoneShown(o.customer_phone))}${o.customer_email ? `<br>${esc(o.customer_email)}` : ''}</p>
${o.address ? `<p>${esc(o.address)}<br><span class="muted">${esc(o.area_name)}</span></p>` : ''}
${o.deliver_day ? `<p>Deliver on <b>${dayLabel(o.deliver_day)}</b></p>` : ''}
${o.note ? `<p class="note">“${esc(o.note)}”</p>` : ''}</section>
</div></div>`,
  });
}

// ---------------------------------------------------------------- bookings
export function bookings({ owner, biz, host, list, past, msg, err }) {
  let day = '';
  const rows = list.map((b) => {
    const head = b.day !== day ? `<h3 class="day">${dayLabel((day = b.day))}</h3>` : '';
    return `${head}<article class="booking ${b.status}">
  <div class="time">${clock(b.start)}<small>${duration(b.minutes)}</small></div>
  <div><b>${esc(b.customer_name)}</b> · ${esc(b.service_name)} · ${naira(b.price_kobo)}
    <div class="muted small">#${b.code} · ${esc(phoneShown(b.customer_phone))}${b.note ? ` · “${esc(b.note)}”` : ''}</div>
    <div class="pills">${statusPill(b.status)}${b.payment !== 'unpaid' ? payPill(b.payment) : ''}${b.deposit_kobo ? `<span class="muted small">deposit ${naira(b.deposit_kobo)}</span>` : ''}</div></div>
  <div class="row-acts"><a class="btn ghost sm" href="https://wa.me/${b.customer_phone}?text=${encodeURIComponent(`Hello ${b.customer_name}, this is ${biz.name} about your ${b.service_name} booking.`)}">${icon('wa', 'ic sm')}</a>${statusForms(`/admin/bookings/${b.id}`, b).replace(/class="btn/g, 'class="btn sm')}</div>
</article>`;
  }).join('');
  return shell({
    owner, biz, host, msg, err, active: '/admin/sales', title: 'Bookings',
    actions: `<a class="btn ghost" href="?past=${past ? 0 : 1}">${past ? 'Show upcoming' : 'Show past'}</a>`,
    body: `<section class="card">${rows || `<p class="empty">${past ? 'No past bookings.' : 'No upcoming bookings. Share your link to get the first one.'}</p>`}</section>`,
  });
}

// ---------------------------------------------------------------- catalogue
const limitNote = (biz, n, w) => (isPro(biz) ? '' : `<p class="note small">${n} of ${FREE_LIMIT} ${w.things.toLowerCase()} on the free plan.${n >= FREE_LIMIT - 3 ? ' <a href="/admin/plan">Go Pro</a> for no limit.' : ''}</p>`);

export function catalog({ owner, biz, host, services, items, areas, msg, err }) {
  const w = modeWords(biz.mode);
  if (biz.mode === 'bookings') {
    return shell({
      owner, biz, host, msg, err, active: '/admin/catalog', title: 'Services',
      actions: '<a class="btn" href="/admin/catalog/new">Add service</a>',
      body: `${limitNote(biz, services.length, w)}<section class="card flush">${services.length ? `<table class="table"><thead><tr><th></th><th>Service</th><th>Length</th><th class="num">Price</th><th>Status</th></tr></thead><tbody>
${services.map((s) => `<tr data-href="/admin/catalog/${s.id}"><td class="ph">${s.photo_id ? `<img src="/p/${s.photo_id}" alt="">` : '<span class="noph"></span>'}</td><td><a href="/admin/catalog/${s.id}">${esc(s.name)}</a></td><td>${duration(s.minutes)}</td><td class="num">${naira(s.price_kobo)}</td><td>${s.active ? pill('s-confirmed', 'Bookable') : pill('s-cancelled', 'Hidden')}</td></tr>`).join('')}</tbody></table>` : '<p class="empty">Add the services customers can book, with price and how long each takes.</p>'}</section>`,
    });
  }
  return shell({
    owner, biz, host, msg, err, active: '/admin/catalog', title: w.things, wide: true,
    actions: `<a class="btn" href="/admin/catalog/new">Add ${w.thing}</a>`,
    body: `${limitNote(biz, items.length, w)}<section class="card flush">${items.length ? `<table class="table"><thead><tr><th></th><th>${biz.mode === 'food' ? 'Item' : 'Product'}</th><th>Category</th><th>Stock</th><th class="num">Price</th><th>Status</th></tr></thead><tbody>
${items.map((m) => `<tr data-href="/admin/catalog/${m.id}"><td class="ph">${m.photos[0] ? `<img src="/p/${m.photos[0]}" alt="">` : '<span class="noph"></span>'}</td><td><a href="/admin/catalog/${m.id}">${esc(m.name)}</a></td><td>${esc(m.category) || '<span class="muted">—</span>'}</td><td>${m.stock == null ? '<span class="muted">No limit</span>' : m.stock === 0 ? pill('s-cancelled', 'Sold out') : `${m.stock} left`}</td><td class="num">${naira(m.price_kobo)}${m.compare_kobo ? `<small class="was">${naira(m.compare_kobo)}</small>` : ''}</td><td>${m.available ? pill('s-confirmed', 'On sale') : pill('s-cancelled', 'Hidden')}</td></tr>`).join('')}</tbody></table>` : `<p class="empty">Add your first ${w.thing}: a clear photo, a name and a price is enough.</p>`}</section>
<section class="card" id="areas"><h2>Delivery areas</h2><p class="muted">With no areas, customers pick up from your address.</p>
${areas.map((a) => `<form method="post" action="/admin/areas/${a.id}" class="inline-form"><input name="name" value="${esc(a.name)}" required maxlength="60" aria-label="Area"><label class="money">₦<input name="fee" value="${money(a.fee_kobo)}" inputmode="decimal" data-money required aria-label="Delivery fee"></label><button class="btn ghost sm">Save</button><button class="btn ghost sm danger" name="delete" value="1">Remove</button></form>`).join('')}
<form method="post" action="/admin/areas" class="inline-form"><input name="name" placeholder="e.g. Wuse 2" required maxlength="60" aria-label="New area"><label class="money">₦<input name="fee" placeholder="1,500" inputmode="decimal" data-money required aria-label="Delivery fee"></label><button class="btn sm">Add area</button></form>
<p class="muted small">Each area has its own fee, so near areas can cost less than far ones. Customers see every area and its fee at checkout.</p>
${areas.length ? `<form method="post" action="/admin/delivery" class="inline-form free-form"><label>Free delivery for orders from <span class="money">₦<input name="free_from" value="${money(biz.free_delivery_kobo)}" inputmode="decimal" data-money placeholder="e.g. 50,000" aria-label="Free delivery from"></span></label><button class="btn ghost sm">Save</button><small>Leave empty for no free delivery. Big orders get a reason to spend a bit more.</small></form>` : ''}</section>`,
  });
}

export function itemForm({ owner, biz, host, item, categories, msg, err }) {
  const w = modeWords(biz.mode);
  const isNew = !item.id, isService = biz.mode === 'bookings';
  const photos = isService ? (item.photo_id ? [item.photo_id] : []) : (item.photos || []);
  const max = isService ? 1 : 5;
  return shell({
    owner, biz, host, msg, err, active: '/admin/catalog', title: isNew ? `Add ${w.thing}` : item.name,
    actions: '<a class="btn ghost" href="/admin/catalog">Back</a>',
    body: `<form method="post" action="/admin/catalog/${isNew ? 'new' : item.id}" class="cols wide-left">
<div>
<section class="card stack">
  <label>Name <input name="name" value="${esc(item.name)}" required maxlength="80" placeholder="${isService ? 'Knotless braids (medium)' : biz.mode === 'food' ? 'Jollof rice and chicken' : 'Adire two-piece set'}"></label>
  <label>Description <textarea name="description" rows="4" maxlength="600" placeholder="What is it, what's included, sizes or portions">${esc(item.description)}</textarea></label>
</section>
<section class="card"><h2>Photos</h2>
  ${isNew ? '<p class="muted">Save first, then add photos.</p>' : `<div class="photos" data-photos>${photos.map((p, i) => `<figure><img src="/p/${p}" alt="">${isService ? '' : `<button class="x" formaction="/admin/catalog/${item.id}/photo/${p}/remove" formnovalidate aria-label="Remove photo ${i + 1}">×</button>`}</figure>`).join('')}
  ${photos.length < max ? `<label class="add-photo">+ Add photo<input type="file" accept="image/*" data-upload="/admin/photo?${isService ? 'service' : 'item'}=${item.id}" hidden></label>` : ''}</div>
  <p class="muted small">${isService ? 'One photo of this style.' : 'Up to 5. The first one shows in your shop.'} Photos are made smaller on your phone before upload.</p>`}
</section>
<section class="card"><h2>Price</h2><div class="grid2">
  <label>Price <span class="money">₦<input name="price" value="${/^\d+$/.test(String(item.price_kobo ?? '')) ? money(item.price_kobo) : esc(item.price ?? '')}" inputmode="decimal" data-money required placeholder="e.g. 15,000"></span></label>
  ${isService ? `<label>How long it takes <span class="money"><input name="minutes" value="${item.minutes || ''}" inputmode="numeric" required> min</span></label>`
    : `<label>Was price <span class="money">₦<input name="compare" value="${item.compare_kobo ? money(item.compare_kobo) : esc(item.compare ?? '')}" inputmode="decimal" data-money></span><small>Optional. Shows crossed out, for a sale.</small></label>`}
</div></section>
</div>
<div>
<section class="card stack"><h2>Status</h2>
  <label class="check"><input type="checkbox" name="available" ${item.available !== false && item.active !== false ? 'checked' : ''}> ${isService ? 'Customers can book this' : 'On sale in your shop'}</label>
  ${isService ? '' : `<label>Category <input name="category" value="${esc(item.category)}" list="cats" maxlength="40" placeholder="${biz.mode === 'food' ? 'Rice, Soups, Small chops' : 'Dresses, Bags, Shoes'}"><datalist id="cats">${categories.map((c) => `<option value="${esc(c)}">`).join('')}</datalist></label>
  <label>Stock <input name="stock" value="${item.stock ?? ''}" inputmode="numeric" placeholder="Leave empty for no limit"><small>Goes down with each order and back up when one is cancelled. At 0 it shows as sold out.</small></label>`}
</section>
<div class="save-bar"><button class="btn">${isNew ? 'Save' : 'Save changes'}</button>
${isNew ? '' : `<button class="btn ghost danger" formaction="/admin/catalog/${item.id}/delete" formnovalidate data-confirm="Delete ${esc(item.name)}?">Delete</button>`}</div>
</div></form>`,
  });
}

// ---------------------------------------------------------------- customers
export function customers({ owner, biz, host, list }) {
  return shell({
    owner, biz, host, active: '/admin/customers', title: 'Customers', wide: true,
    body: `<section class="card flush">${list.length ? `<table class="table"><thead><tr><th>Customer</th><th>Phone</th><th class="num">${modeWords(biz.mode).sales}</th><th class="num">Spent</th><th>Last time</th><th></th></tr></thead><tbody>
${list.map((c) => `<tr><td>${esc(c.name)}</td><td>${esc(phoneShown(c.phone))}</td><td class="num">${c.count}</td><td class="num">${naira(c.spent)}</td><td>${dayLabel(c.last_day)}</td><td><a class="btn ghost sm" href="https://wa.me/${c.phone}">${icon('wa', 'ic sm')} Message</a></td></tr>`).join('')}
</tbody></table>` : '<p class="empty">Everyone who books or orders shows up here, with what they have spent.</p>'}</section>`,
  });
}

// ---------------------------------------------------------------- online store: theme editor with live preview
export function store({ owner, biz, host, msg, err }) {
  const p = palette(biz);
  return shell({
    owner, biz, host, msg, err, active: '/admin/store', title: 'Online store', wide: true, js: ['editor'],
    actions: `<a class="btn ghost" href="/${biz.slug}" target="_blank" rel="noopener">View store</a>`,
    body: `<form method="post" action="/admin/store" class="editor" data-editor>
<div class="controls">
  <section class="card"><h2>Theme</h2><div class="themes">${Object.entries(THEMES).map(([k, t]) => `<label class="theme" style="--b:${t.bg};--i:${t.ink};--a:${t.accent}">
    <input type="radio" name="theme" value="${k}" ${biz.theme === k ? 'checked' : ''} data-bg="${t.bg}" data-ink="${t.ink}" data-accent="${t.accent}" data-font="${t.font}">
    <span class="sw"><i></i><i></i><i></i></span><b>${t.name}</b><small>${t.note}</small></label>`).join('')}</div></section>
  <section class="card"><h2>Colours</h2><p class="muted small">Two main colours, and one bright accent for buttons.</p>
    <div class="colors">
      <label>Background <input type="color" name="c_bg" value="${p.bg}"></label>
      <label>Text <input type="color" name="c_ink" value="${p.ink}"></label>
      <label>Accent <input type="color" name="c_accent" value="${p.accent}"></label>
    </div><p class="warn small" data-contrast hidden>Text and background are too close. Customers may struggle to read it.</p></section>
  <section class="card"><h2>Heading font</h2><div class="fonts">${Object.entries(FONTS).map(([k, f]) => `<label class="font"><input type="radio" name="font" value="${k}" ${p.font === k ? 'checked' : ''}><span style="font-family:'${f.name}'">${esc(biz.name)}</span><small>${f.name}, ${f.note}</small></label>`).join('')}</div></section>
  <section class="card"><h2>Top of the page</h2>
    <div class="seg">${[['photo', 'Big photo'], ['split', 'Photo beside text'], ['type', 'Words only']].map(([k, l]) => `<label><input type="radio" name="hero" value="${k}" ${biz.hero === k ? 'checked' : ''}><span>${l}</span></label>`).join('')}</div>
    <div class="stack mt">
      <div class="cover-row">${biz.cover_id ? `<img src="/p/${biz.cover_id}" alt="Cover photo">` : '<span class="noph big"></span>'}<label class="btn ghost sm">${biz.cover_id ? 'Change' : 'Add'} cover photo<input type="file" accept="image/*" data-upload="/admin/photo?cover=1" hidden></label></div>
      <div class="cover-row">${biz.logo_id ? `<img src="/p/${biz.logo_id}" alt="Logo" class="logo-prev">` : '<span class="noph"></span>'}<label class="btn ghost sm">${biz.logo_id ? 'Change' : 'Add'} logo<input type="file" accept="image/*" data-upload="/admin/photo?logo=1" hidden></label></div>
      <label>Big heading <input name="headline" value="${esc(biz.headline)}" maxlength="60" placeholder="${esc(biz.name)}" data-live="headline"><small>Leave empty to use your business name.</small></label>
      <label>Line under it <input name="tagline" value="${esc(biz.tagline)}" maxlength="120" data-live="tagline"></label>
    </div></section>
  ${biz.mode === 'products' ? `<section class="card"><h2>Shop layout</h2><p class="muted small">How your products are shown on your store page.${isBusiness(biz) ? '' : ' Special layouts are part of the Business plan.'}</p>
    <div class="seg">${[['grid', 'Grid'], ['rail', 'Clothing rail']].map(([k, l]) => `<label><input type="radio" name="showcase" value="${k}" ${(biz.showcase || 'grid') === k ? 'checked' : ''} ${k !== 'grid' && !isBusiness(biz) ? 'disabled' : ''}><span>${l}${k !== 'grid' && !isBusiness(biz) ? ' · Business' : ''}</span></label>`).join('')}</div>
    <p class="muted small mt">Clothing rail: your products hang on a rail customers scroll through; tapping one swings it out with its price and Add to cart. Looks best with photos on a plain white background, or cut-out photos (on iPhone: press and hold the item in a photo, then Share or Copy).${isBusiness(biz) ? '' : ' <a href="/admin/plan">See plans</a>'}</p></section>` : ''}
  <div class="save-bar sticky"><button class="btn">Save and publish</button><span class="muted small" data-dirty hidden>Unsaved changes</span></div>
</div>
<div class="preview"><div class="device"><div class="dbar"><span>${esc(host.replace(/^https?:\/\//, ''))}/${esc(biz.slug)}</span><div class="dsize"><button type="button" data-size="phone" class="on">Phone</button><button type="button" data-size="desk">Desktop</button></div></div>
<iframe src="/${biz.slug}?preview=1" title="Preview of your store" data-frame></iframe></div></div>
</form>`,
  });
}

// ---------------------------------------------------------------- payments
export function payments({ owner, biz, host, hasSecret, testMode, msg, err }) {
  const hook = `${host}/hooks/paystack/${biz.slug}`;
  return shell({
    owner, biz, host, msg, err, active: '/admin/payments', title: 'Payments',
    body: `<form method="post" action="/admin/payments" class="stack">
<section class="card"><label class="check big"><input type="checkbox" name="pay_delivery" ${biz.pay_delivery ? 'checked' : ''}> <span><b>${biz.mode === 'bookings' ? 'Pay at the shop' : 'Pay on delivery'}</b><small>Cash or transfer when the customer gets their order or service.</small></span></label></section>
<section class="card"><label class="check big"><input type="checkbox" name="pay_transfer" ${biz.pay_transfer ? 'checked' : ''}> <span><b>Bank transfer first</b><small>Customers see your account details, transfer, then tap “I’ve paid”. You check your bank app and mark it paid. Always check before you deliver: screenshots can be faked.</small></span></label>
  <div class="grid3 mt"><label>Bank <input name="bank_name" value="${esc(biz.bank_name)}" maxlength="40" placeholder="GTBank"></label>
  <label>Account name <input name="bank_account_name" value="${esc(biz.bank_account_name)}" maxlength="60"></label>
  <label>Account number <input name="bank_account_no" value="${esc(biz.bank_account_no)}" inputmode="numeric" maxlength="10" pattern="\\d{10}"></label></div></section>
<section class="card">${isPro(biz) ? '' : '<p class="note small">Paystack payments are part of Pro. <a href="/admin/plan">See plans</a></p>'}<label class="check big"><input type="checkbox" name="pay_online" ${biz.pay_online && isPro(biz) ? 'checked' : ''} ${isPro(biz) ? '' : 'disabled'}> <span><b>Card, transfer or USSD with Paystack</b><small>Customers pay on Paystack's page and the order is marked paid automatically, so fake alerts can't fool you. Money goes straight to your Paystack account.</small></span></label>
  <div class="grid2 mt"><label>Public key <input name="paystack_public" value="${esc(biz.paystack_public)}" placeholder="pk_live_…" autocomplete="off" spellcheck="false"></label>
  <label>Secret key <input name="paystack_secret" type="password" placeholder="${hasSecret ? 'Saved. Type a new one to replace it.' : 'sk_live_…'}" autocomplete="off" spellcheck="false"></label></div>
  ${hasSecret ? `<p class="small">${testMode ? pill('p-claimed', 'Test keys') + ' Payments are pretend until you switch to live keys.' : pill('p-paid', 'Live keys')}</p>` : ''}
  <p class="muted small">Find both in your Paystack dashboard under Settings → API Keys & Webhooks. Paste this as your webhook URL there too: <code>${esc(hook)}</code></p>
  ${biz.mode === 'bookings' ? `<label class="mt">Deposit when booking <span class="money"><input name="deposit_pct" value="${biz.deposit_pct}" inputmode="numeric" class="w4">%</span><small>0 means customers pay nothing online when they book. With a deposit, no-shows cost them, not you.</small></label>` : ''}
</section>
<div class="save-bar"><button class="btn">Save payments</button></div>
</form>`,
  });
}

// ---------------------------------------------------------------- settings
export function settings({ owner, biz, host, msg, err, now }) {
  const hours = biz.hours.map((h, i) => `<div class="hours-row"><span>${DAYS[i]}</span><label class="check"><input type="checkbox" name="open${i}" ${h ? 'checked' : ''}> Open</label>
<input type="time" name="from${i}" value="${h?.open || '09:00'}" aria-label="${DAYS[i]} opens"><span class="muted">to</span><input type="time" name="to${i}" value="${h?.close || '18:00'}" aria-label="${DAYS[i]} closes"></div>`).join('');
  return shell({
    owner, biz, host, msg, err, active: '/admin/settings', title: 'Settings',
    body: `<form method="post" action="/admin/settings" class="stack">
<section class="card stack"><h2>Business</h2>
  <label>Business name <input name="name" value="${esc(biz.name)}" required maxlength="60"></label>
  <label>About <textarea name="about" rows="4" maxlength="1200">${esc(biz.about)}</textarea></label>
  <div class="grid2"><label>WhatsApp number <input name="whatsapp" value="${esc(phoneShown(biz.whatsapp))}" inputmode="tel" placeholder="0803 123 4567"></label>
  <label>Address <input name="address" value="${esc(biz.address)}" maxlength="140"></label></div>
  <p class="muted small">Page address: <b>${esc(host.replace(/^https?:\/\//, ''))}/${esc(biz.slug)}</b></p>
  <label class="check"><input type="checkbox" name="published" ${biz.published ? 'checked' : ''}> Store is open to customers</label>
</section>
<section class="card stack"><h2>Opening hours</h2>${hours}
  ${biz.mode === 'bookings' ? `<div class="grid2"><label>Booking times every <select name="slot">${[15, 30, 60].map((n) => `<option value="${n}" ${biz.slot_minutes === n ? 'selected' : ''}>${n} minutes</option>`).join('')}</select></label>
  <label>Customers at the same time <input name="capacity" value="${biz.capacity}" inputmode="numeric"><small>Chairs or staff working.</small></label></div>` : ''}
  ${biz.mode === 'food' ? `<label>Order cut-off <input type="time" name="cutoff" value="${esc(biz.order_cutoff)}" class="w-auto"><small>Orders after this time are for the day after tomorrow.</small></label>` : ''}
</section>
${isBusiness(biz) ? `<section class="card stack"><h2>Your own domain</h2>
  <label>Domain <input name="domain" value="${esc(biz.domain)}" placeholder="adirehouse.com.ng" autocomplete="off" spellcheck="false"></label>
  <ol class="muted small steps-l"><li>Buy the domain from any seller (Whogohost, Qservers, Namecheap…).</li><li>In its DNS settings, point <b>www</b> with a CNAME record to <b>${esc(host.replace(/^https?:\/\//, ''))}</b>.</li><li>Save it here, then message Shop68 support. We switch it on and add the padlock (https), usually the same day.</li></ol>
</section>` : ''}
<section class="card stack"><h2>Your account</h2>
  <label>Email <input name="email" type="email" value="${esc(owner.email)}" maxlength="120" autocomplete="email" placeholder="you@example.com"><small>${owner.email && owner.email_verified ? '✓ Confirmed. ' : owner.email && process.env.RESEND_API_KEY ? 'Not confirmed yet: check your inbox. ' : ''}For new-order alerts and to reset your password. Shop68 never shares it.</small></label>
  <label class="check"><input type="checkbox" name="alerts" ${owner.alerts ? 'checked' : ''}> Email me when a new ${modeWords(biz.mode).sale} comes in</label>
  <p class="muted small">Log in with ${esc(phoneShown(owner.phone))}. Forgot your password? Log out and use “Forgot password” on the login page.</p>
</section>
<div class="save-bar"><button class="btn">Save settings</button></div>
</form>
<section class="card danger-zone"><h2>Delete account</h2>
  <p>This deletes your store, products, photos, orders, bookings, customers and WhatsApp chats for good. Your store link stops working at once. This can't be undone${isPro(biz) ? ', and Pro or Business time you have left is not refunded' : ''}.</p>
  <details><summary class="btn ghost danger">Delete my store and account</summary>
  <form method="post" action="/admin/account/delete" class="stack del-form">
    <label>Type your store link to confirm: <b>${esc(biz.slug)}</b><input name="confirm" required autocomplete="off" spellcheck="false" placeholder="Type it here"></label>
    <label>Your password <input name="password" type="password" required autocomplete="current-password"></label>
    <button class="btn danger-solid" data-confirm="${esc(biz.name)}, its products, orders, customers and photos will be deleted for good. You can't undo this." data-confirm-title="Delete your store?" data-confirm-yes="Delete my store">Delete everything for good</button>
  </form></details>
</section>`,
  });
}

// ---------------------------------------------------------------- plan
export function plan({ owner, biz, host, msg, err, history, now, ready }) {
  const name = planName(biz, now), left = daysLeft(biz, now);
  const until = biz.plan_until && new Date(biz.plan_until).toLocaleDateString('en-NG', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Africa/Lagos' });
  const tick = (t) => `<li>${esc(t)}</li>`;
  const buy = (tier) => `<form method="post" action="/admin/plan" class="stack">
      <input type="hidden" name="tier" value="${tier}">
      ${owner.email ? '' : '<label>Email for your receipt <input name="email" type="email" required maxlength="120" autocomplete="email"></label>'}
      <div class="choose">
        <label><input type="radio" name="months" value="1" checked><span><b>1 month</b><small>${naira(priceFor(1, tier))}</small></span></label>
        <label><input type="radio" name="months" value="12"><span><b>12 months</b><small>${naira(priceFor(12, tier))}, 2 free</small></span></label>
      </div>
      <button class="btn ${tier === 'pro' ? 'accent' : ''}"${ready ? '' : ' disabled'}>${name.toLowerCase() === tier ? 'Add more time' : `Get ${tier === 'pro' ? 'Pro' : 'Business'}`}</button>
    </form>`;
  return shell({
    owner, biz, host, msg, err, now, active: '/admin/plan', title: 'Plan',
    actions: pill(name === 'Free' ? 's-cancelled' : 's-done', name),
    body: `${name !== 'Free' ? `<section class="card"><h2>You're on ${name}</h2><p>Paid until <b>${esc(until)}</b> (${left} day${left > 1 ? 's' : ''} left). Paying again adds time on top. Switching plan starts the new plan from today's remaining time.</p></section>` : ''}
<div class="plans three">
  <section class="card plan-card${name === 'Free' ? ' current' : ''}"><h2>Free</h2><p class="price">₦0</p><ul class="ticks">${FREE_FEATURES.map(tick).join('')}</ul>${name === 'Free' ? '<p class="muted small">Your current plan.</p>' : ''}</section>
  <section class="card plan-card pro${name === 'Pro' ? ' current' : ''}"><span class="ribbon">Most stores</span><h2>Pro</h2><p class="price">${naira(monthlyKobo('pro'))}<small>a month</small></p>
    <ul class="ticks"><li>Everything in Free</li>${PRO_FEATURES.map(tick).join('')}</ul>${buy('pro')}</section>
  <section class="card plan-card tier-biz${name === 'Business' ? ' current' : ''}"><h2>Business</h2><p class="price">${naira(monthlyKobo('business'))}<small>a month</small></p>
    <ul class="ticks"><li>Everything in Pro</li>${BUSINESS_FEATURES.map(tick).join('')}</ul>${buy('business')}</section>
</div>
${ready ? '<p class="muted small">Pay by card, bank transfer or USSD on Paystack. Your plan starts as soon as Paystack confirms. Plans never renew by themselves.</p>' : '<p class="muted small">Paying for a plan is not switched on yet.</p>'}
${history.length ? `<section class="card flush"><h2 class="pad">Payments</h2><table class="table"><thead><tr><th>Date</th><th>Plan</th><th class="num">Amount</th></tr></thead><tbody>${history.map((p) => `<tr><td>${new Date(p.paid_at).toLocaleDateString('en-NG', { timeZone: 'Africa/Lagos' })}</td><td>${p.plan === 'business' ? 'Business' : 'Pro'}, ${p.months} month${p.months > 1 ? 's' : ''}</td><td class="num">${naira(p.amount_kobo)}</td></tr>`).join('')}</tbody></table></section>` : ''}`,
  });
}

// ---------------------------------------------------------------- WhatsApp assistant
const ago = (d) => { const m = Math.round((Date.now() - new Date(d)) / 60000); return m < 1 ? 'now' : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} d ago`; };

export function assistant({ owner, biz, host, chats, connected, aiReady, hook, msg, err }) {
  const status = biz.ai_on && isPro(biz) ? pill('s-done', 'Answering on WhatsApp') : connected ? pill('s-cancelled', 'Off') : pill('p-unpaid', 'Not connected');
  return shell({
    owner, biz, host, msg, err, active: '/admin/assistant', title: 'WhatsApp assistant', wide: true, js: ['assistant'],
    actions: status,
    body: `<div class="cols wide-left">
<div>
  <section class="card"><h2>Try it</h2><p class="muted small">Chat as a customer would. It answers from your ${biz.mode === 'bookings' ? 'services, prices and free times' : 'products, prices, stock and delivery fees'}. Nothing is sent on WhatsApp.</p>
    <div class="trychat" data-try>
      <div class="thread" data-thread><p class="hint">Try: “How much is ${biz.mode === 'bookings' ? 'braids' : 'it'}?”, “Una dey deliver to Gwarinpa?” or “Are you open now?”</p></div>
      <form class="composer" data-try-form><input name="q" placeholder="Type like a customer…" autocomplete="off" maxlength="500" aria-label="Message as a customer"><button class="btn">Send</button></form>
      ${aiReady ? '' : '<p class="note small">The AI is not switched on for this server yet. Add ANTHROPIC_API_KEY in Render to use it.</p>'}
    </div>
  </section>
  <section class="card flush"><h2 class="pad">Chats</h2>${chats.length ? `<ul class="chats">${chats.map((c) => `<li><a href="/admin/assistant/c/${c.id}" class="${c.needs_owner ? 'needs' : ''}">
    <b>${esc(c.customer_name || phoneShown(c.customer_phone))}</b><span class="muted small">${esc(phoneShown(c.customer_phone))} · ${ago(c.last_at)}</span>
    <span class="last">${esc((c.last_body || '').slice(0, 90))}</span>
    <span class="tags">${c.needs_owner ? pill('s-new', 'Needs you') : ''}${c.mode === 'owner' ? pill('s-confirmed', 'You are replying') : pill('s-done', 'Assistant')}</span></a></li>`).join('')}</ul>`
      : '<p class="empty">When customers message your WhatsApp number, their chats show here. You can read everything the assistant says and take over any chat.</p>'}</section>
</div>
<form method="post" action="/admin/assistant" class="stack">
  <section class="card stack"><h2>Assistant</h2>
    ${isPro(biz) ? '' : '<p class="note small">The assistant answers on WhatsApp for Pro stores. You can try it here for free. <a href="/admin/plan">See plans</a></p>'}
    <label class="check big"><input type="checkbox" name="ai_on" ${biz.ai_on && isPro(biz) ? 'checked' : ''} ${isPro(biz) ? '' : 'disabled'}> <span><b>Answer customers automatically</b><small>It replies within seconds, day and night, using only what's in your store. When it can't help (bargaining, complaints, custom orders) it tells the customer you'll reply and hands the chat to you.</small></span></label>
    <label>Things it should know <textarea name="ai_notes" rows="6" maxlength="2000" data-notes placeholder="${biz.mode === 'bookings' ? 'e.g. Bring your own hair or buy it here (₦4,000). We don’t do relaxers. Lateness over 20 minutes loses the slot.' : 'e.g. Sizes run small, so order one size up. No refunds, but exchanges within 3 days. Same-day delivery if you order before 12pm.'}">${esc(biz.ai_notes)}</textarea><small>Your rules, extra prices and answers to common questions. It follows these.</small></label>
  </section>
  <section class="card stack"><h2>Your WhatsApp number</h2>
    <p class="muted small">Connect a WhatsApp Business number through Meta (WhatsApp Cloud API). Copy the two values from Meta's WhatsApp → API setup page.</p>
    <label>WhatsApp number <input name="wa_number" value="${esc(biz.wa_number && !biz.wa_number.startsWith('234') ? `+${biz.wa_number}` : phoneShown(biz.wa_number))}" inputmode="tel" placeholder="0803 123 4567"><small>Optional. A Nigerian number, or one with its country code, like +1 555 652 5356.</small></label>
    <label>Phone number ID <input name="wa_phone_id" value="${esc(biz.wa_phone_id)}" inputmode="numeric" autocomplete="off" spellcheck="false"></label>
    <label>Access token <input name="wa_token" type="password" autocomplete="off" spellcheck="false" placeholder="${biz.wa_token_enc ? 'Saved. Paste a new one to replace it.' : 'Paste the permanent token'}"></label>
    <p class="muted small">Webhook URL for Meta: <code>${esc(hook)}</code></p>
  </section>
  <div class="save-bar"><button class="btn">Save</button></div>
</form>
</div>`,
  });
}

export function chat({ owner, biz, host, chat: c, msgs, open, msg, err }) {
  const who = { customer: c.customer_name || 'Customer', assistant: 'Assistant', owner: 'You' };
  return shell({
    owner, biz, host, msg, err, active: '/admin/assistant', title: c.customer_name || phoneShown(c.customer_phone),
    actions: `<a class="btn ghost" href="https://wa.me/${c.customer_phone}">${icon('wa', 'ic sm')} Open in WhatsApp</a><a class="btn ghost" href="/admin/assistant">All chats</a>`,
    body: `<section class="card">
  <div class="chat-head"><span>${esc(phoneShown(c.customer_phone))}</span>
    <form method="post" action="/admin/assistant/c/${c.id}">${c.mode === 'owner'
      ? `${pill('s-confirmed', 'You are replying')} <button class="btn ghost sm" name="mode" value="bot">Hand back to the assistant</button>`
      : `${pill('s-done', 'Assistant is replying')} <button class="btn ghost sm" name="mode" value="owner">Take over</button>`}</form></div>
  ${c.needs_owner ? '<p class="note">The assistant handed this chat to you. Reply below or in WhatsApp.</p>' : ''}
  <div class="thread big">${msgs.map((m) => `<div class="bubble ${m.author}"><span class="by">${esc(who[m.author])} · ${new Date(m.at).toLocaleString('en-NG', { timeZone: 'Africa/Lagos', hour: 'numeric', minute: '2-digit', day: 'numeric', month: 'short' })}</span>${esc(m.body).replace(/\n/g, '<br>')}</div>`).join('')}</div>
  ${open ? `<form method="post" action="/admin/assistant/c/${c.id}" class="composer"><input name="text" placeholder="Reply as ${esc(biz.name)}…" maxlength="2000" required aria-label="Your reply"><button class="btn">Send</button></form><p class="muted small">Replying takes over this chat from the assistant.</p>`
    : '<p class="muted small">More than 24 hours since the customer last wrote, so WhatsApp only allows replies after they message again. You can still open the chat in WhatsApp.</p>'}
</section>`,
  });
}
