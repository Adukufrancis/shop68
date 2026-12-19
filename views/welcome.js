import { esc, naira, phoneShown, duration } from '../lib.js';
import { page, flash, icon } from './layout.js';
import { THEMES } from '../themes.js';

const STEPS = ['Your look', 'First item', 'Delivery', 'Payment', 'Live'];
const WORD = { products: ['product', 'products'], food: ['dish', 'dishes'], bookings: ['service', 'services'] };

function frame(biz, step, body) {
  const steps = biz.mode === 'bookings' ? ['Your look', 'First service', 'Hours', 'Payment', 'Live'] : STEPS;
  return page({
    title: `Set up · ${biz.name}`, css: ['admin'], js: ['admin'], bodyClass: 'admin welcome-pg',
    body: `<div class="wl">
<header class="wl-top"><img src="/static/brand/shop68-horizontal.svg" alt="Shop68" width="101" height="28">${step < 5 ? '<form method="post" action="/admin/welcome/skip"><button class="btn ghost sm">Skip set-up</button></form>' : ''}</header>
<ol class="wl-steps" aria-label="Set-up steps">${steps.map((s, i) => `<li class="${i + 1 < step || step === 5 ? 'done' : i + 1 === step ? 'on' : ''}"${i + 1 === step ? ' aria-current="step"' : ''}><i>${i + 1 < step || step === 5 ? '✓' : i + 1}</i><span>${s}</span></li>`).join('')}</ol>
<main class="wl-card">${body}</main>
</div>`,
  });
}

export function step({ owner, biz, host, err, step, first, areas }) {
  const [one, many] = WORD[biz.mode] || WORD.products, link = `${host.replace(/^https?:\/\//, '')}/${biz.slug}`;
  const next = (n, label = 'Continue') => `<div class="wl-acts">${n > 2 ? `<a class="btn ghost" href="/admin/welcome?step=${n - 2}">Back</a>` : '<span></span>'}<button class="btn accent">${label}</button></div>`;
  if (step === 1) return frame(biz, 1, `<h1>Welcome, ${esc(owner.name.split(' ')[0])}. Let's open ${esc(biz.name)}.</h1>
<p class="muted">Five quick steps. Everything can be changed later.</p>
<form method="post" action="/admin/welcome/look" class="stack">
  <fieldset class="wl-themes"><legend>Pick a look</legend>${Object.entries(THEMES).map(([k, t]) => `<label><input type="radio" name="theme" value="${k}" ${biz.theme === k ? 'checked' : ''}><span style="--bg:${t.bg};--ink:${t.ink};--ac:${t.accent}"><em><b>${esc(biz.name)}</b><i>${biz.mode === 'bookings' ? 'Book' : 'Shop'}</i></em><strong>${esc(t.name)}</strong></span></label>`).join('')}</fieldset>
  <label>One line about your business <input name="tagline" maxlength="120" value="${esc(biz.tagline)}" placeholder="${biz.mode === 'food' ? 'Home-style jollof and soups, delivered warm.' : biz.mode === 'bookings' ? 'Knotless braids and locs in Garki.' : 'Hand-made clothes, delivered across Abuja.'}"><small>Shows under your store name. <a href="/themes" target="_blank">See the themes on real stores</a></small></label>
  ${next(2)}
</form>`);

  if (step === 2) return frame(biz, 2, first ? `<h1>Nice. Your first ${one} is in.</h1>
<div class="wl-item">${(biz.mode === 'bookings' ? first.photo_id : first.photos?.[0]) ? `<img src="/p/${biz.mode === 'bookings' ? first.photo_id : first.photos[0]}" alt="">` : '<span class="noph big"></span>'}<div><b>${esc(first.name)}</b><span>${naira(first.price_kobo)}${first.minutes ? ` · ${duration(first.minutes)}` : ''}</span></div></div>
<label class="btn ghost upload">Add a photo<input type="file" accept="image/*" capture="environment" data-upload="/admin/photo?${biz.mode === 'bookings' ? 'service' : 'item'}=${first.id}" hidden></label>
<p class="muted small">Stores with photos sell much more. You can add more ${many} from your dashboard any time.</p>
<form method="get" action="/admin/welcome"><input type="hidden" name="step" value="3">${next(3)}</form>`
    : `<h1>Add your first ${one}</h1><p class="muted">Just a name and a price. Photos come next.</p>${flash(err, 'err')}
<form method="post" action="/admin/welcome/first" class="stack">
  <label>Name <input name="name" required maxlength="80" placeholder="${biz.mode === 'food' ? 'Jollof rice and chicken' : biz.mode === 'bookings' ? 'Knotless braids' : 'Indigo two-piece'}" autofocus></label>
  <div class="grid2"><label>Price <span class="money">₦<input name="price" required inputmode="decimal" data-money placeholder="15,000"></span></label>
  ${biz.mode === 'bookings' ? `<label>How long it takes <select name="minutes">${[30, 60, 90, 120, 180, 240, 300].map((m) => `<option value="${m}" ${m === 120 ? 'selected' : ''}>${duration(m)}</option>`).join('')}</select></label>` : `<label>Category <span class="opt">(optional)</span><input name="category" maxlength="40" placeholder="${biz.mode === 'food' ? 'Rice' : 'Sets'}"></label>`}</div>
  ${next(3, `Add ${one}`)}
</form>`);

  if (step === 3) return frame(biz, 3, biz.mode === 'bookings' ? `<h1>When are you open?</h1><p class="muted">Customers can only book inside these hours.</p>
<form method="post" action="/admin/welcome/delivery" class="stack">
  <div class="wl-choose">${[['week', 'Monday to Saturday', '9:00am – 6:00pm'], ['all', 'Every day', '9:00am – 7:00pm'], ['late', 'Every day, late', '10:00am – 9:00pm'], ['keep', 'I\'ll set my own', 'In Settings, day by day']].map(([v, a, b], i) => `<label><input type="radio" name="hours" value="${v}" ${i === 0 ? 'checked' : ''}><span><b>${a}</b><small>${b}</small></span></label>`).join('')}</div>
  ${next(4)}
</form>` : `<h1>Where do you deliver?</h1><p class="muted">Add your areas and what each costs. Near areas can cost less than far ones. Leave it empty if customers pick up.</p>
<form method="post" action="/admin/welcome/delivery" class="stack">
  ${areas.length ? `<p class="small">Already added: ${areas.map((a) => `${esc(a.name)} ${naira(a.fee_kobo)}`).join(', ')}</p>` : ''}
  <div class="wl-areas">${[['Wuse 2', '1,500'], ['Garki', '2,000'], ['Gwarinpa', '3,000']].map(([n, f]) => `<div class="inline-form"><input name="area" placeholder="e.g. ${n}" maxlength="60" aria-label="Area"><label class="money">₦<input name="fee" placeholder="${f}" inputmode="decimal" data-money aria-label="Fee"></label></div>`).join('')}</div>
  <label>Free delivery for orders from <span class="opt">(optional)</span><span class="money">₦<input name="free_from" inputmode="decimal" data-money placeholder="50,000"></span></label>
  ${next(4)}
</form>`);

  if (step === 4) return frame(biz, 4, `<h1>How do customers pay you?</h1><p class="muted">Card payments with Paystack come with Pro, any time you want them.</p>${flash(err, 'err')}
<form method="post" action="/admin/welcome/pay" class="stack">
  <label class="check big"><input type="checkbox" name="pay_delivery" ${biz.pay_delivery ? 'checked' : ''}> <span><b>${biz.mode === 'bookings' ? 'Pay at the shop' : 'Pay on delivery'}</b><small>Cash or transfer when the customer gets it.</small></span></label>
  <label class="check big"><input type="checkbox" name="pay_transfer" ${biz.pay_transfer ? 'checked' : ''} data-show-bank> <span><b>Bank transfer first</b><small>Customers see your account after ordering and tell you when they've paid.</small></span></label>
  <div class="grid3" data-bank><label>Bank <input name="bank_name" value="${esc(biz.bank_name)}" maxlength="40" placeholder="GTBank"></label><label>Account name <input name="bank_account_name" value="${esc(biz.bank_account_name)}" maxlength="60"></label><label>Account number <input name="bank_account_no" value="${esc(biz.bank_account_no)}" inputmode="numeric" maxlength="10"></label></div>
  ${next(5, 'Open my store')}
</form>`);

  const share = `https://wa.me/?text=${encodeURIComponent(`${biz.name} is now online! ${biz.mode === 'bookings' ? 'Book' : 'Order'} here: ${host}/${biz.slug}`)}`;
  return frame(biz, 5, `<div class="wl-live"><p class="confetti" aria-hidden="true">${Array.from({ length: 18 }, (_, i) => `<i style="--i:${i}"></i>`).join('')}</p>
<p class="big-ok" aria-hidden="true">✓</p>
<h1>${esc(biz.name)} is live!</h1>
<p class="muted">Share your link everywhere your customers are: WhatsApp status, Instagram bio, TikTok.</p>
<p class="wl-link"><code data-link>${esc(link)}</code><button type="button" class="btn ghost sm" data-copy-link>Copy</button></p>
<div class="wl-acts center"><a class="btn accent" href="${share}">${icon('wa', 'ic sm')} Share on WhatsApp</a><a class="btn ghost" href="/${biz.slug}" target="_blank">See my store</a><a class="btn ghost" href="/admin">Go to dashboard</a></div>
<p class="muted small">Next: add more ${many} and photos, and choose your colours under Online store.${owner.email ? '' : ' Add your email in Settings so you hear about every new order.'}</p></div>
<script>document.querySelector('[data-copy-link]').addEventListener('click',async function(){try{await navigator.clipboard.writeText('${esc(host)}/${esc(biz.slug)}');this.textContent='Copied'}catch(e){}})</script>`);
}
