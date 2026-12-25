import { esc, naira, duration } from '../lib.js';
import { page, flash, icon } from './layout.js';
import { THEMES } from '../themes.js';
import { isPro } from '../plans.js';

// The set-up guide. Step 1 (the account) is the sign-up form; this shows steps 2 to 6.
const STEPS = ['Account', 'Business', 'Personalise', 'Payments', 'First item', 'Launch'];
const WORD = { products: ['product', 'products'], food: ['dish', 'dishes'], bookings: ['service', 'services'] };

function frame(biz, step, body) {
  return page({
    title: `Set up · ${biz.name}`, css: ['admin'], js: ['admin'], bodyClass: 'admin welcome-pg',
    body: `<div class="wl">
<header class="wl-top"><img src="/static/brand/shop68-wordmark-dark.svg?v=4" alt="Shop68" width="104" height="30">${step < 6 ? '<form method="post" action="/admin/welcome/skip"><button class="btn ghost sm">Finish later</button></form>' : ''}</header>
<ol class="wl-steps six" aria-label="Set-up steps">${STEPS.map((s, i) => { const n = i + 1, done = n < step || step === 6; return `<li class="${done ? 'done' : n === step ? 'on' : ''}"${n === step ? ' aria-current="step"' : ''}><i>${done ? '✓' : n}</i><span>${s}</span></li>`; }).join('')}</ol>
<main id="main" tabindex="-1" class="wl-card"><p class="wl-n">Step ${step} of 6</p>${body}</main>
</div>`,
  });
}

const back = (n) => (n > 2 ? `<a class="btn ghost" href="/admin/welcome?step=${n - 1}">Back</a>` : '<span></span>');
const acts = (n, label = 'Continue') => `<div class="wl-acts">${back(n)}<button class="btn accent">${label}</button></div>`;

export function step({ biz, host, err, step, first, areas }) {
  const [one, many] = WORD[biz.mode] || WORD.products, shortHost = host.replace(/^https?:\/\//, '');

  if (step === 2) return frame(biz, 2, `<h1>Tell us about your business</h1><p class="muted">What do you sell? This sets up the right kind of store.</p>${flash(err, 'err')}
<form method="post" action="/admin/welcome/business" class="stack">
  <div class="wl-kinds">${[['products', 'Products', 'Clothes, beauty, gadgets, crafts', 'bag'], ['food', 'Food', 'Kitchens, caterers, bakers, drinks', 'clock'], ['bookings', 'Services', 'Salons, barbers, tailors, cleaners', 'calendar']].map(([v, a, d, ic]) => `<label><input type="radio" name="mode" value="${v}" ${biz.mode === v ? 'checked' : ''}><span>${icon(ic)}<b>${a}</b><small>${d}</small></span></label>`).join('')}</div>
  <label>Business name <input name="business" required maxlength="60" value="${esc(biz.name)}" placeholder="Adire House" data-biz-name></label>
  ${acts(2)}
</form>
<script>(function(){var n=document.querySelector('[data-biz-name]');if(/'s store$/.test(n.value)){n.select()}})()</script>`);

  if (step === 3) return frame(biz, 3, `<h1>Personalise your store</h1><p class="muted">Your link, logo and colours. You can change all of this later.</p>${flash(err, 'err')}
<form method="post" action="/admin/welcome/look" class="stack">
  <label>Store link <span class="addr-a"><span>${esc(shortHost)}/</span><input name="slug" required pattern="[a-z0-9]{3,30}" maxlength="30" value="${esc(biz.slug)}" data-slug-in></span><small>Small letters and numbers. This is the link you share.</small></label>
  <div class="wl-logo">${biz.logo_id ? `<img src="/p/${biz.logo_id}" alt="Your logo">` : `<span class="mono-l">${esc(biz.name.trim()[0] || 'S')}</span>`}
    <div><b>Logo</b><small>Square works best. Optional.</small></div>
    <label class="btn ghost sm upload">${biz.logo_id ? 'Change logo' : 'Upload logo'}<input type="file" accept="image/*" data-upload="/admin/photo?logo=1" hidden></label></div>
  <fieldset class="wl-themes"><legend>Look</legend>${Object.entries(THEMES).map(([k, t]) => `<label><input type="radio" name="theme" value="${k}" data-accent="${t.accent}" ${biz.theme === k ? 'checked' : ''}><span style="--bg:${t.bg};--ink:${t.ink};--ac:${biz.theme === k && biz.c_accent ? biz.c_accent : t.accent}"><em><b>${esc(biz.name)}</b><i>${biz.mode === 'bookings' ? 'Book' : 'Shop'}</i></em><strong>${esc(t.name)}</strong></span></label>`).join('')}</fieldset>
  <div class="grid2"><label>Button colour <span class="color-row"><input type="color" name="accent" value="${esc(biz.c_accent || THEMES[biz.theme].accent)}" data-accent-in><small>For buttons and the cart.</small></span></label>
  <label>One line about your business <span class="opt">(optional)</span><input name="tagline" maxlength="120" value="${esc(biz.tagline)}" placeholder="Hand-made clothes, delivered across Abuja."></label></div>
  ${acts(3)}
</form>
<script>(function(){var a=document.querySelector('[data-accent-in]');document.querySelectorAll('[name=theme]').forEach(function(r){r.addEventListener('change',function(){a.value=r.dataset.accent;paint()})});function paint(){var c=document.querySelector('[name=theme]:checked');if(c)c.nextElementSibling.style.setProperty('--ac',a.value)}a.addEventListener('input',paint);var s=document.querySelector('[data-slug-in]');s.addEventListener('input',function(){s.value=s.value.toLowerCase().replace(/[^a-z0-9]/g,'').slice(0,30)})})()</script>`);

  if (step === 4) {
    const pro = isPro(biz);
    return frame(biz, 4, `<h1>Configure payments</h1><p class="muted">Choose how customers pay you. Money always goes straight to you.</p>${flash(err, 'err')}
<form method="post" action="/admin/welcome/pay" class="stack">
  <label class="check big"><input type="checkbox" name="pay_delivery" ${biz.pay_delivery ? 'checked' : ''}> <span><b>${biz.mode === 'bookings' ? 'Pay at the shop' : 'Cash on delivery'}</b><small>Cash or transfer when the customer gets it.</small></span></label>
  <label class="check big"><input type="checkbox" name="pay_transfer" ${biz.pay_transfer ? 'checked' : ''}> <span><b>Bank transfer</b><small>Customers see your account after ordering and tell you when they've paid.</small></span></label>
  <div class="grid3"><label>Bank <input name="bank_name" value="${esc(biz.bank_name)}" maxlength="40" placeholder="GTBank"></label><label>Account name <input name="bank_account_name" value="${esc(biz.bank_account_name)}" maxlength="60"></label><label>Account number <input name="bank_account_no" value="${esc(biz.bank_account_no)}" inputmode="numeric" maxlength="10"></label></div>
  <div class="check big locked"><span class="lk">${icon('lock', 'ic sm')}</span><span><b>Paystack: card, transfer and USSD ${pro ? '' : '<em class="pro-b">Pro</em>'}</b><small>${pro ? 'Add your Paystack keys under Payments after set-up.' : 'Marked paid automatically, so fake alerts can\'t fool you. Comes with Pro; add it any time from your dashboard.'}</small></span></div>
  ${biz.mode === 'bookings' ? `<h2 class="wl-h2">Opening hours</h2>
  <div class="wl-choose">${[['week', 'Monday to Saturday', '9:00am – 6:00pm'], ['all', 'Every day', '9:00am – 7:00pm'], ['late', 'Every day, late', '10:00am – 9:00pm'], ['keep', 'I\'ll set my own', 'In Settings, day by day']].map(([v, a, b], i) => `<label><input type="radio" name="hours" value="${v}" ${i === 0 ? 'checked' : ''}><span><b>${a}</b><small>${b}</small></span></label>`).join('')}</div>`
    : `<h2 class="wl-h2">Delivery fees <span class="opt">(optional)</span></h2><p class="muted small">Each area has its own fee. Leave it empty if customers pick up.${areas.length ? ` Already added: ${areas.map((a) => `${esc(a.name)} ${naira(a.fee_kobo)}`).join(', ')}.` : ''}</p>
  <div class="wl-areas">${[['Wuse 2', '1,500'], ['Garki', '2,000'], ['Gwarinpa', '3,000']].map(([n, f]) => `<div class="inline-form"><input name="area" placeholder="e.g. ${n}" maxlength="60" aria-label="Area"><label class="money">₦<input name="fee" placeholder="${f}" inputmode="decimal" data-money aria-label="Fee"></label></div>`).join('')}</div>
  <label>Free delivery for orders from <span class="opt">(optional)</span><span class="money">₦<input name="free_from" inputmode="decimal" data-money placeholder="50,000"></span></label>`}
  ${acts(4)}
</form>`);
  }

  if (step === 5) {
    const photo = first && (biz.mode === 'bookings' ? first.photo_id : first.photos?.[0]);
    return frame(biz, 5, first ? `<h1>Your first ${one} is in</h1>
<div class="wl-item">${photo ? `<img src="/p/${photo}" alt="">` : '<span class="noph big"></span>'}<div><b>${esc(first.name)}</b><span>${naira(first.price_kobo)}${first.minutes ? ` · ${duration(first.minutes)}` : ''}</span>${first.description ? `<small>${esc(first.description)}</small>` : ''}</div></div>
<label class="btn ${photo ? 'ghost' : 'accent'} upload">${photo ? 'Add another photo' : 'Upload a photo'}<input type="file" accept="image/*" data-upload="/admin/photo?${biz.mode === 'bookings' ? 'service' : 'item'}=${first.id}" hidden></label>
<p class="muted small">Take it with your phone camera; it's made smaller before upload. You can add more ${many} from your dashboard.</p>
<form method="get" action="/admin/welcome"><input type="hidden" name="step" value="6">${acts(5, 'Launch my store')}</form>`
      : `<h1>Add your first ${one}</h1><p class="muted">Name, price and a short description. You'll add the photo next.</p>${flash(err, 'err')}
<form method="post" action="/admin/welcome/first" class="stack">
  <label>Name <input name="name" required maxlength="80" placeholder="${biz.mode === 'food' ? 'Jollof rice and chicken' : biz.mode === 'bookings' ? 'Knotless braids' : 'Indigo two-piece'}" autofocus></label>
  <div class="grid2"><label>Price <span class="money">₦<input name="price" required inputmode="decimal" data-money placeholder="15,000"></span></label>
  ${biz.mode === 'bookings' ? `<label>How long it takes <select name="minutes">${[30, 60, 90, 120, 180, 240, 300].map((m) => `<option value="${m}" ${m === 120 ? 'selected' : ''}>${duration(m)}</option>`).join('')}</select></label>` : `<label>Category <span class="opt">(optional)</span><input name="category" maxlength="40" placeholder="${biz.mode === 'food' ? 'Rice' : 'Sets'}"></label>`}</div>
  <label>Description <span class="opt">(optional)</span><textarea name="description" rows="3" maxlength="600" placeholder="${biz.mode === 'food' ? 'Party jollof, fried chicken and plantain.' : biz.mode === 'bookings' ? 'Hair included. Takes about 4 hours.' : 'Cotton top and wide trousers. Sizes 8 to 16.'}"></textarea></label>
  ${acts(5, `Add ${one}`)}
</form>`);
  }

  const share = `https://wa.me/?text=${encodeURIComponent(`${biz.name} is now online! ${biz.mode === 'bookings' ? 'Book' : 'Order'} here: ${host}/${biz.slug}`)}`;
  return frame(biz, 6, `<div class="wl-live"><p class="confetti" aria-hidden="true">${Array.from({ length: 18 }, (_, i) => `<i style="--i:${i}"></i>`).join('')}</p>
<p class="big-ok" aria-hidden="true">✓</p>
<h1>${esc(biz.name)} is live!</h1>
<p class="muted">Share your link everywhere your customers are: WhatsApp status, Instagram bio, TikTok.</p>
<p class="wl-link"><code>${esc(shortHost)}/${esc(biz.slug)}</code><button type="button" class="btn ghost sm" data-copy-link>Copy</button></p>
<div class="wl-acts center"><a class="btn accent" href="${share}">${icon('wa', 'ic sm')} Share on WhatsApp</a><a class="btn ghost" href="/${biz.slug}" target="_blank">See my store</a><a class="btn ghost" href="/admin">Go to dashboard</a></div>
<p class="muted small">Next: add more ${many} and photos from your dashboard.</p></div>
<script>document.querySelector('[data-copy-link]').addEventListener('click',async function(){try{await navigator.clipboard.writeText('${esc(host)}/${esc(biz.slug)}');this.textContent='Copied'}catch(e){}})</script>`);
}
