import { esc, naira } from '../lib.js';
import { page, flash } from './layout.js';
import { FREE_FEATURES, PRO_FEATURES, BUSINESS_FEATURES, monthlyKobo, priceFor } from '../plans.js';
import { THEMES, FONTS } from '../themes.js';

// Contact details for support, set in Render: SUPPORT_WHATSAPP (a phone number) and SUPPORT_EMAIL.
const supportWa = () => String(process.env.SUPPORT_WHATSAPP || '').replace(/\D/g, '').replace(/^0/, '234');
const supportEmail = () => process.env.SUPPORT_EMAIL || '';
const legalName = () => process.env.LEGAL_NAME || 'Shop68';
function contact() {
  const bits = [supportWa() && `<a href="https://wa.me/${supportWa()}">WhatsApp</a>`, supportEmail() && `<a href="mailto:${esc(supportEmail())}">${esc(supportEmail())}</a>`].filter(Boolean);
  return bits.length ? bits.join(' or ') : 'the contact details on our home page';
}
const foot = () => `<footer class="foot"><div class="w"><img src="/static/brand/shop68-horizontal.svg" alt="Shop68" width="101" height="28"><nav><a href="/#pricing">Pricing</a><a href="/terms">Terms</a><a href="/privacy">Privacy</a>${supportWa() ? `<a href="https://wa.me/${supportWa()}">Support</a>` : ''}</nav><span>© 2026 Shop68</span></div></footer>`;

const top = (owner) => `<header class="top"><div class="w top-in"><a class="brand" href="/" aria-label="Shop68 home"><img src="/static/brand/shop68-horizontal-reversed.svg" alt="Shop68" width="122" height="34"></a><nav>${owner
  ? '<a href="/admin">Your store</a>'
  : '<a class="hide-s" href="/#demos">Demos</a><a class="hide-s" href="/themes">Themes</a><a class="hide-s" href="/#pricing">Pricing</a><a href="/login">Log in</a><a class="btn accent sm" href="/signup">Start your store</a>'}</nav></div></header>`;

// Small working-looking store screens for the home page. Labelled as examples.
const phone = (cls, inner, href) => `<a class="phone ${cls}" href="${href}" aria-label="Open the demo store"><div class="scr">${inner}</div></a>`;
const salon = phone('t-oxblood', `<div class="m-top"><b>Glow by Ifeoma</b><span class="m-btn">Book</span></div>
<div class="m-hero"><b class="m-h">Braids that last.</b><span>Knotless, locs and wigs in Garki</span><span class="m-chip">Open now · closes 7pm</span></div>
<ul class="m-list"><li><span>Knotless braids<small>4 hr</small></span><b>₦18,000</b></li><li><span>Soft locs<small>5 hr</small></span><b>₦25,000</b></li><li><span>Wig install<small>2 hr</small></span><b>₦12,000</b></li></ul>
<div class="m-slots"><i>10:00am</i><i class="on">11:30am</i><i>1:00pm</i><i>2:30pm</i></div>`, '/demosalon');
const boutique = phone('t-chalk', `<div class="m-top"><b>ADIRE HOUSE</b><span class="m-bag">2</span></div>
<div class="m-cats"><i class="on">All</i><i>Sets</i><i>Bags</i><i>Shirts</i></div>
<ul class="m-grid"><li><span class="m-pic p1"></span><small>Indigo two-piece</small><b>₦32,000</b></li><li><span class="m-pic p2"></span><small>Tie-dye tote</small><b>₦9,500</b></li><li><span class="m-pic p3"></span><small>Kampala shirt</small><b>₦14,000</b></li><li><span class="m-pic p4"></span><small>Wrap skirt</small><b>₦11,000</b></li></ul>
<div class="m-checkout">Checkout · ₦41,500</div>`, '/demofashion');
const kitchen = phone('t-lagoon', `<div class="m-top"><b>Mama T Kitchen</b><span class="m-bag">3</span></div>
<div class="m-hero"><b class="m-h">Sunday rice, any day.</b><span>Order by 6pm for tomorrow</span></div>
<ul class="m-list"><li><span>Jollof and chicken</span><b>₦3,500</b></li><li><span>Egusi and pounded yam</span><b>₦5,000</b></li><li><span>Moi moi</span><b>₦800</b></li></ul>
<div class="m-checkout">Deliver to Wuse 2 · ₦1,500</div>`, '/demokitchen');

export function home(owner) {
  return page({
    title: 'Shop68: an online store for your business, in naira, from your phone',
    desc: 'Sell products, take orders or bookings, and get paid by Paystack, transfer or on delivery. Built for Nigerian businesses.',
    css: ['site'], js: ['site'],
    body: `${top(owner)}
<main>
<section class="hero"><div class="w hero-grid">
  <div class="copy">
    <h1>Run your whole business from one link.</h1>
    <p class="lead">Sell products, take food orders or salon bookings, get paid by card, transfer or on delivery, set delivery fees by area, and let an assistant answer WhatsApp. All from your phone.</p>
    <div class="cta"><a class="btn accent" href="/signup" data-magnet>Start your store free</a><a class="btn line" href="#demos">Try a demo store</a></div>
    <ul class="facts"><li>Prices in naira</li><li>Paystack, transfer or cash</li><li>Ready in 10 minutes</li></ul>
  </div>
  <div class="phones" aria-label="Example stores made with Shop68" data-explode>${salon}${boutique}${kitchen}<p class="cap">Example stores. Tap one to try it.</p></div>
</div></section>

<section class="suite"><div class="w">
  <h2>Everything a small business needs to sell, in one place</h2>
  <ul class="suite-grid">
    <li><b>Online store</b><span>Your link, your colours, products with photos, stock that counts down.</span></li>
    <li><b>Payments</b><span>Paystack card, transfer and USSD, bank transfer or pay on delivery.</span></li>
    <li><b>Orders and bookings</b><span>Every order or appointment in one list, with what to do next.</span></li>
    <li><b>Delivery</b><span>Your areas and fees, free delivery from an amount, cut-off times for food.</span></li>
    <li><b>WhatsApp assistant</b><span>Answers prices, stock and delivery questions day and night.</span></li>
    <li><b>Customers and sales</b><span>Who buys, how much and how often, with email alerts for new orders.</span></li>
  </ul>
</div></section>

<section class="demos" id="demos"><div class="w">
  <h2>Try a real store</h2>
  <p class="sub">Three demo stores. Browse, fill a cart and check out: nothing is really ordered.</p>
  <div class="demo-cards">
    <a class="dcard t-chalk" href="/demofashion"><span class="dc-pic" style="background-image:url('/static/demo/fashion.svg')"></span><b>Adire House</b><span>Clothes and bags · products, sizes, sale prices</span><em>Open the store</em></a>
    <a class="dcard t-lagoon" href="/demokitchen"><span class="dc-pic" style="background-image:url('/static/demo/kitchen.svg')"></span><b>Mama T Kitchen</b><span>Food · menu, delivery days, area fees</span><em>Open the store</em></a>
    <a class="dcard t-oxblood" href="/demosalon"><span class="dc-pic" style="background-image:url('/static/demo/salon.svg')"></span><b>Glow by Ifeoma</b><span>Salon · services, free times, deposits</span><em>Open the store</em></a>
  </div>
</div></section>

<section class="ba-sec"><div class="w">
  <h2>From forty chats to one link</h2>
  <p class="sub">Drag across to see the difference.</p>
  <div class="ba" data-ba style="--x:50%">
    <div class="ba-side before" aria-hidden="true">
      <span class="ba-tag">Selling in chats</span>
      <div class="chat">
        <p class="in">How much is the indigo set?</p><p class="out">₦32,000</p>
        <p class="in">Is it still available?? 🙏</p><p class="in">Send pictures again pls</p>
        <p class="out">[photo] [photo] [photo]</p><p class="in">Do you deliver to Gwarinpa?</p>
        <p class="in">Send account number</p><p class="out">0123456789 GTB</p>
        <p class="in">I've paid, check</p><p class="in">Hello?</p><p class="in">Hellooo</p>
      </div>
    </div>
    <div class="ba-side after" aria-hidden="true">
      <span class="ba-tag">Selling on Shop68</span>
      <div class="mini-store">
        <div class="ms-top"><b>Adire House</b><span>shop68.ng/adirehouse</span></div>
        <div class="ms-grid"><i class="m-pic p1"></i><i class="m-pic p2"></i><i class="m-pic p3"></i><i class="m-pic p4"></i></div>
        <div class="ms-order"><span>Order #KQ5C8N</span><b>₦41,500 · Paid with Paystack</b><span>Delivery to Gwarinpa, Tuesday</span></div>
      </div>
    </div>
    <div class="ba-handle" role="slider" tabindex="0" aria-label="Compare selling in chats with selling on Shop68" aria-valuemin="0" aria-valuemax="100" aria-valuenow="50"><span>‹ ›</span></div>
  </div>
</div></section>

<section class="kinds-sec"><div class="w">
  <h2>Three kinds of store, one setup</h2>
  <div class="acc" data-acc>
    <button class="panel t-chalk open" aria-expanded="true"><span class="ph">Products</span><span class="body"><b>Products</b><span>Clothes, bags, cosmetics, phones. Up to five photos each, stock that counts down, sale prices and a cart.</span><span class="art art-prod"><i class="m-pic p1"></i><i class="m-pic p2"></i><i class="m-pic p4"></i></span></span></button>
    <button class="panel t-lagoon" aria-expanded="false"><span class="ph">Food</span><span class="body"><b>Food</b><span>A menu with photos, delivery areas and fees, and a daily cut-off like “order by 6pm for tomorrow”.</span><span class="art art-food"><em>Jollof and chicken <i>₦3,500</i></em><em>Egusi and pounded yam <i>₦5,000</i></em><em>Moi moi <i>₦800</i></em></span></span></button>
    <button class="panel t-oxblood" aria-expanded="false"><span class="ph">Bookings</span><span class="body"><b>Bookings</b><span>Salons, barbers, tailors, cleaners. Customers pick a free time, nobody is double-booked, and a deposit stops no-shows.</span><span class="art art-book"><i>10:00am</i><i class="on">11:30am</i><i>1:00pm</i><i>2:30pm</i></span></span></button>
  </div>
</div></section>

<section class="why"><div class="w why-grid">
  <div class="why-side">
    <h2>Made for selling in Nigeria</h2>
    <div class="why-stage" data-why aria-hidden="true">
      <div class="demo d-pay on" data-k="0">
        <div class="note"><span class="dot ok">✓</span><div><b>Payment received</b><span>Paystack · just now</span></div><em>₦41,500</em></div>
        <p class="sub-l">Order <b>#KQ5C8N</b> is marked paid. No screenshot to check, no fake alert.</p>
        <div class="methods"><i>Card</i><i>Transfer</i><i>USSD</i><i>Pay on delivery</i></div>
      </div>
      <div class="demo d-phone" data-k="1">
        <div class="up"><span class="thumb"></span><div><b>indigo-set.jpg</b><span class="sizes"><s>4.2 MB</s> → 180 KB</span><span class="bar"><i></i></span></div></div>
        <p class="sub-l">Taken with your camera, shrunk on your phone, live in your store on 3G.</p>
      </div>
      <div class="demo d-wa" data-k="2">
        <p class="bub in">Una dey deliver to Gwarinpa?</p>
        <p class="bub out">Yes o! ₦3,000, and same day if you order before 12pm. shop68.ng/adirehouse</p>
        <p class="bub in">Ordered! #KQ5C8N 🙏</p>
      </div>
      <div class="demo d-dash" data-k="3">
        <span class="lab">Sales, last 30 days</span><b class="big">₦510,500</b>
        <div class="bars">${[30, 52, 40, 68, 46, 80, 62, 92, 70, 100].map((h, i) => `<i style="height:${h}%;--n:${(i * 0.05).toFixed(2)}"></i>`).join('')}</div>
        <p class="todo">3 new orders to confirm · 1 transfer to check</p>
      </div>
      <div class="demo d-look" data-k="4">
        <div class="sw"><i style="--c:#13213d;--a:#ff6a13"></i><i style="--c:#f3f3ef;--a:#a6e22e"></i><i style="--c:#3a0d12;--a:#22d3e6"></i><i style="--c:#0f3b3a;--a:#ffd23f"></i><i style="--c:#f5ead7;--a:#c2410c"></i></div>
        <div class="mini-shop"><b>Adire House</b><span>Shop now</span></div>
        <p class="sub-l">Five themes, your colours, your logo. You see it change as you edit.</p>
      </div>
      <p class="cap-s">Examples</p>
    </div>
  </div>
  <ul data-why-list>
    <li data-k="0" class="on"><b>Get paid the way people pay.</b> Paystack for card, transfer and USSD, marked paid automatically so fake alerts can't fool you. Or bank transfer, or pay on delivery.</li>
    <li data-k="1"><b>Runs on your phone.</b> Add a product with your camera. Photos are shrunk before upload, so it works on slow data.</li>
    <li data-k="2"><b>WhatsApp in every step.</b> Share your store, chat with a customer from any order, and customers can send their order to you in one tap.</li>
    <li data-k="3"><b>A real dashboard.</b> Sales for the month, what needs your attention, every customer and what they've spent.</li>
    <li data-k="4"><b>Your look, not a template.</b> Pick a theme, change the colours and see your store change as you edit.</li>
  </ul>
</div></section>

<section class="how" id="how"><div class="w">
  <h2>How it works</h2>
  <ol>
    <li><b>Sign up with your phone number</b> and choose your link, like shop68.ng/adirehouse.</li>
    <li><b>Add what you sell</b> with photos and prices, and choose how customers pay.</li>
    <li><b>Share your link</b> on WhatsApp, Instagram and TikTok. Orders and bookings arrive in your dashboard.</li>
  </ol>
</div></section>

<section class="pricing" id="pricing"><div class="w">
  <h2>Start free. Grow when the orders come.</h2>
  <div class="tiers">
    <div class="tier"><h3>Free</h3><p class="amt">₦0<small>forever</small></p><ul>${FREE_FEATURES.map((f) => `<li>${esc(f)}</li>`).join('')}</ul><a class="btn line" href="/signup">Start free</a></div>
    <div class="tier pro"><span class="ribbon">Most stores</span><h3>Pro</h3><p class="amt">${naira(monthlyKobo('pro'))}<small>a month</small></p><ul><li>Everything in Free</li>${PRO_FEATURES.map((f) => `<li>${esc(f)}</li>`).join('')}</ul><a class="btn accent" href="/signup">Start free, upgrade any time</a><p class="fine">Or ${naira(priceFor(12, 'pro'))} a year.</p></div>
    <div class="tier"><h3>Business</h3><p class="amt">${naira(monthlyKobo('business'))}<small>a month</small></p><ul><li>Everything in Pro</li>${BUSINESS_FEATURES.map((f) => `<li>${esc(f)}</li>`).join('')}</ul><a class="btn line" href="/signup">Start free, upgrade any time</a><p class="fine">Or ${naira(priceFor(12, 'business'))} a year.</p></div>
  </div>
  <p class="fine-c">Paystack's own fees on your sales go to Paystack, not us. Plans never renew by themselves.</p>
</div></section>
</main>
${foot()}`,
  });
}

// ---------------------------------------------------------------- sign-in pages: form on one side, Shop68 at work on the other
function auth({ title, side = 'login', body }) {
  const sides = {
    login: { h: 'Welcome back.', p: 'Your orders, bookings and customers are waiting.' },
    signup: { h: 'Open your store in 10 minutes.', p: 'Free to start. No card needed. Your own link to share on WhatsApp tonight.' },
    reset: { h: 'Let\'s get you back in.', p: 'A code by email, or a one-time link from Shop68 support.' },
  }[side];
  return page({
    title: `${title} · Shop68`, css: ['site'], bodyClass: 'auth-pg',
    body: `<div class="auth">
  <aside class="auth-side" aria-hidden="true">
    <a class="brand" href="/"><img src="/static/brand/shop68-horizontal-reversed.svg" alt="" width="122" height="34"></a>
    <div class="as-copy"><h2>${sides.h}</h2><p>${sides.p}</p></div>
    <div class="as-feed">
      <div class="as-note n1"><span class="as-ic ok">₦</span><div><b>New order · ₦41,500</b><small>Paid with Paystack · Adire House</small></div></div>
      <div class="as-note n2"><span class="as-ic bk">✓</span><div><b>Booked: Knotless braids</b><small>Tomorrow, 11:30am · Glow by Ifeoma</small></div></div>
      <div class="as-note n3"><span class="as-ic wa">✉</span><div><b>“Una dey deliver to Gwarinpa?”</b><small>Answered by your assistant: Yes, ₦3,000</small></div></div>
      <p class="as-cap">Examples</p>
    </div>
    <ul class="as-points"><li>Paystack, transfer or pay on delivery</li><li>Delivery fees by area</li><li>Runs on your phone</li></ul>
  </aside>
  <main class="auth-main">
    <a class="brand auth-mobile-brand" href="/"><img src="/static/brand/shop68-horizontal.svg" alt="Shop68" width="122" height="34"></a>
    <div class="auth-card">${body}</div>
    <p class="auth-foot"><a href="/">Home</a><a href="/#pricing">Pricing</a><a href="/terms">Terms</a><a href="/privacy">Privacy</a></p>
  </main>
</div>
<script>document.querySelectorAll('[data-reveal]').forEach(function(b){b.addEventListener('click',function(){var i=b.parentNode.querySelector('input');var show=i.type==='password';i.type=show?'text':'password';b.textContent=show?'Hide':'Show';b.setAttribute('aria-pressed',show)})})</script>`,
  });
}
const pw = (name, auto, extra = '') => `<span class="pw"><input name="${name}" type="password" required ${extra} autocomplete="${auto}"><button type="button" class="reveal" data-reveal aria-pressed="false">Show</button></span>`;

export function signup({ owner, error, v = {} }) {
  return auth({
    title: 'Start your store', side: 'signup',
    body: `<h1>Start your store</h1><p class="auth-sub">Free forever on the basic plan. Takes about two minutes.</p>
${flash(error, 'err')}
<form method="post" action="/signup" class="stack">
  ${THEMES[v.theme] ? `<input type="hidden" name="theme" value="${esc(v.theme)}"><p class="flash">Your store will start in the <b>${esc(THEMES[v.theme].name)}</b> theme. You can change it any time.</p>` : ''}
  <fieldset><legend>What do you sell?</legend><div class="kind">
    <label><input type="radio" name="mode" value="products" ${!v.mode || v.mode === 'products' ? 'checked' : ''}><span><b>Products</b><small>Clothes, beauty, gadgets</small></span></label>
    <label><input type="radio" name="mode" value="food" ${v.mode === 'food' ? 'checked' : ''}><span><b>Food</b><small>Caterers, kitchens, bakers</small></span></label>
    <label><input type="radio" name="mode" value="bookings" ${v.mode === 'bookings' ? 'checked' : ''}><span><b>Services</b><small>Salons, barbers, tailors</small></span></label>
  </div></fieldset>
  <label>Business name <input name="business" required maxlength="60" value="${esc(v.business)}" placeholder="Adire House"></label>
  <label>Store link <span class="addr"><span>shop68.ng/</span><input name="slug" required pattern="[a-z0-9]{3,30}" maxlength="30" value="${esc(v.slug)}" placeholder="adirehouse" data-slug></span><small>Small letters and numbers, 3 to 30.</small></label>
  <label>Your name <input name="name" required maxlength="60" value="${esc(v.name)}" autocomplete="name"></label>
  <label>Phone number <input name="phone" required inputmode="tel" placeholder="0803 123 4567" value="${esc(v.phone)}" autocomplete="tel"></label>
  <label>Password ${pw('password', 'new-password', 'minlength="8"')}<small>At least 8 characters.</small></label>
  <label>Email <span class="opt">(recommended)</span> <input name="email" type="email" maxlength="120" value="${esc(v.email)}" autocomplete="email" placeholder="you@example.com"><small>We email you when an order comes in, and if you forget your password.</small></label>
  <label class="agree"><input type="checkbox" name="agree" required ${v.agree ? 'checked' : ''}> <span>I agree to the <a href="/terms" target="_blank">Terms</a> and <a href="/privacy" target="_blank">Privacy Policy</a>.</span></label>
  <button class="btn accent block" data-create>Create my store</button>
</form>
<p class="auth-alt">Already have a store? <a href="/login">Log in</a></p>
<script>(function(){var b=document.querySelector('[name=business]'),s=document.querySelector('[data-slug]'),t=!s.value;s.addEventListener('input',function(){t=false});b.addEventListener('input',function(){if(t)s.value=b.value.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]/g,'').slice(0,30)});var g=document.querySelector('[name=agree]'),c=document.querySelector('[data-create]'),u=function(){c.disabled=!g.checked;c.title=g.checked?'':'Tick “I agree” first'};g.addEventListener('change',u);u()})()</script>`,
  });
}

export function login({ error, v = {} }) {
  return auth({
    title: 'Log in', side: 'login',
    body: `<h1>Log in</h1><p class="auth-sub">Use the phone number you signed up with.</p>
${flash(error, 'err')}
<form method="post" action="/login" class="stack">
  <label>Phone number <span class="ph-in"><span>🇳🇬 +234</span><input name="phone" required inputmode="tel" value="${esc(v.phone)}" autocomplete="tel" placeholder="0803 123 4567" autofocus></span></label>
  <label><span class="lab-row">Password <a href="/forgot">Forgot password?</a></span>${pw('password', 'current-password')}</label>
  <button class="btn accent block">Log in</button>
</form>
<div class="or"><span>New to Shop68?</span></div>
<a class="btn line block" href="/signup">Start your store free</a>
<p class="auth-alt">Just looking? <a href="/demofashion">Try a demo store</a></p>`,
  });
}

export const notFound = () => page({ title: 'Not found · Shop68', css: ['site'], body: `${top(null)}<main class="w narrow form-page"><h1>That page isn't here</h1><p>Check the link, or <a href="/">go to Shop68</a>.</p></main>` });

// ---------------------------------------------------------------- forgotten password
const formPage = (title, inner) => auth({ title, side: 'reset', body: inner });

export const forgot = ({ error, v = {} }) => formPage('Forgot password', `<h1>Forgot your password?</h1>
<p class="muted">Enter the phone number you log in with. If your account has an email address, we'll send you a 6-digit code.</p>
${flash(error, 'err')}
<form method="post" action="/forgot" class="stack">
  <label>Phone number <input name="phone" required inputmode="tel" value="${esc(v.phone)}" autocomplete="tel" placeholder="0803 123 4567"></label>
  <button class="btn accent block">Send me a code</button>
</form>
<p class="muted">No email on your account? Message Shop68 support on ${contact()} from your store's phone number, and we'll send you a link.</p>`);

export const reset = ({ error, v = {}, sent }) => formPage('New password', `<h1>Set a new password</h1>
${sent && !error ? '<p class="flash">If that number has a Shop68 store with an email address, a 6-digit code is on its way. Check your inbox and spam folder.</p>' : ''}
${flash(error, 'err')}
<form method="post" action="/reset" class="stack">
  <label>Phone number <input name="phone" required inputmode="tel" value="${esc(v.phone)}" autocomplete="tel"></label>
  <label>6-digit code <input name="code" required inputmode="numeric" pattern="\d{6}" maxlength="6" autocomplete="one-time-code" class="code-in"></label>
  <label>New password ${pw('password', 'new-password', 'minlength="8"')}<small>At least 8 characters. You'll be logged out everywhere else.</small></label>
  <button class="btn accent block">Save new password</button>
</form>
<p class="muted">No code? <a href="/forgot">Send another</a>, or message support on ${contact()}.</p>`);

export const resetLink = ({ token, error, gone }) => formPage('New password', gone
  ? `<h1>This link has expired</h1><p>Reset links work once, for 24 hours. <a href="/forgot">Ask for a code</a>, or message support on ${contact()}.</p>`
  : `<h1>Set a new password</h1>${flash(error, 'err')}
<form method="post" action="/reset/t/${esc(token)}" class="stack">
  <label>New password ${pw('password', 'new-password', 'minlength="8"')}<small>At least 8 characters.</small></label>
  <button class="btn accent block">Save new password</button>
</form>`);

// ---------------------------------------------------------------- legal
// A plain-language starting point. Have a Nigerian lawyer review both pages before you rely on them.
const legal = (title, updated, sections) => page({
  title: `${title} · Shop68`, css: ['site'], desc: `${title} for Shop68 store owners and their customers.`,
  body: `${top(null)}<main class="w legal"><h1>${title}</h1><p class="muted">Last updated ${updated}</p>
${sections.map(([h, ...ps]) => `<h2>${h}</h2>${ps.map((p) => (Array.isArray(p) ? `<ul>${p.map((li) => `<li>${li}</li>`).join('')}</ul>` : `<p>${p}</p>`)).join('')}`).join('\n')}
</main>${foot()}`,
});

export const terms = () => legal('Terms of Service', '19 December 2026', [
  ['Who we are', `Shop68 is run by ${esc(legalName())} (“Shop68”, “we”, “us”). Shop68 lets businesses in Nigeria (“store owners”) make an online store where their customers can order, book and pay. These terms are between Shop68 and store owners. By opening a store you agree to them.`],
  ['Your account', 'You must be 18 or older and give true details. Keep your password private: you are responsible for what happens in your account. Tell us at once if you think someone else has used it.'],
  ['Your store and what you sell', 'You are the seller. Your products, services, prices, delivery, refunds and the promises you make to customers are yours, not Shop68\'s. You must have the right to sell what you list and to use the photos and words you upload.',
    'You may not use Shop68 to sell or advertise:', ['anything illegal in Nigeria, including drugs, weapons, and stolen or counterfeit goods', 'adult or sexual services, gambling, or investment and “double your money” schemes', 'medicines that need a prescription, or anything that claims to cure disease', 'anything that deceives customers, such as fake reviews, fake discounts or goods you do not have'],
    'We may hide, pause or close a store that breaks these terms, puts customers at risk or gets serious complaints. Where we can, we will tell you first and give you a chance to fix it.'],
  ['Payments', 'Customers pay you directly: on delivery, by bank transfer to your account, or through your own Paystack account. Shop68 does not hold your customers\' money. Paystack\'s own terms and fees apply to payments made through Paystack. Always confirm a transfer in your bank app before you deliver: screenshots and alerts can be faked.'],
  ['Plans and billing', `The Free plan costs nothing. Pro is paid in advance for one or twelve months through Paystack, and starts as soon as the payment is confirmed. It does not renew by itself. When it ends, your store moves back to Free: Paystack checkout and the WhatsApp assistant switch off, and you can't add more than the Free limit, but nothing you have already added is deleted. We do not refund time already paid for, unless the law requires it or we have made a mistake. We will give at least 30 days' notice of a price change, and it will not affect time you have already paid for.`],
  ['The WhatsApp assistant', 'The assistant writes replies from your store\'s details and the notes you give it. It can make mistakes. You are responsible for the messages sent from your WhatsApp number, for following WhatsApp\'s and Meta\'s rules, and for checking chats it hands to you.'],
  ['Customers\' information', 'You will receive your customers\' names, phone numbers and addresses. Use them only to serve those customers, keep them safe, and follow the Nigeria Data Protection Act 2023. Do not send customers marketing they have not agreed to.'],
  ['Our service', 'We work to keep Shop68 running and safe, but we cannot promise it will never be slow, unavailable or free of errors. We may change features over time. As far as the law allows, Shop68 is not responsible for lost sales, lost profits or indirect losses, and our total responsibility to you is limited to what you paid us in the three months before the problem.'],
  ['Closing your store', `You can stop using Shop68 at any time. To delete your store and its data, message us on ${contact()}. We may keep records we must keep by law, such as payment records.`],
  ['Changes and law', 'We may update these terms. If a change is important we will tell you in your dashboard or by email before it applies. These terms are governed by the laws of the Federal Republic of Nigeria.'],
  ['Contact', `Questions? Message us on ${contact()}.`],
]);

export const privacy = () => legal('Privacy Policy', '19 December 2026', [
  ['Summary', 'We collect what we need to run your store and your customers\' orders, we keep it safe, and we do not sell it. This policy explains what we collect, why, and your rights under the Nigeria Data Protection Act 2023.'],
  ['Store owners: what we collect', ['your name, phone number, email address and password (stored only as a scrambled hash we cannot read)', 'your business details, products, photos, prices, opening hours and bank details for transfers', 'your Paystack and WhatsApp keys, stored encrypted', 'records of your Shop68 plan payments', 'basic technical data, such as your internet address, to keep the service secure']],
  ['Customers: what we collect', ['the name, phone number, optional email, delivery address and notes you enter when you order or book', 'what you ordered or booked and how you chose to pay', 'messages you send to a store\'s WhatsApp number, if that store uses the Shop68 assistant'],
    'When you order from a store, that store owner receives your details to serve you. The store owner is responsible for how they use them.'],
  ['Why we use it', ['to show stores, take orders and bookings, and send receipts and alerts', 'to process payments through Paystack and plan payments to Shop68', 'to reset passwords and keep accounts secure', 'to answer support messages', 'to meet legal duties, such as keeping financial records']],
  ['Who we share it with', 'Only the services we need to run Shop68, under their own security and privacy terms:', ['Paystack, for payments', 'Meta (WhatsApp), for stores that connect the assistant', 'Anthropic, which provides the AI that drafts assistant replies; it receives the store\'s details and the recent messages in that chat', 'our hosting, database and email providers'],
    'Some of these providers store data outside Nigeria. We use them only with appropriate safeguards, as the Nigeria Data Protection Act allows. We share information with authorities only when the law requires it.'],
  ['How long we keep it', 'We keep account and store data while the store is open. When a store is deleted we remove its data within 30 days, except records we must keep by law (for example, payment records, usually for six years).'],
  ['Your rights', `You can ask to see, correct or delete your information, ask us to stop using it, or ask for a copy. Message us on ${contact()}. If you are a customer of a store, you can also contact the store directly. If you are not happy with our answer, you can complain to the Nigeria Data Protection Commission.`],
  ['Cookies', 'We use one cookie to keep store owners logged in. Stores keep your cart on your own device. We do not use advertising cookies.'],
  ['Security', 'We use encrypted connections, scramble passwords, encrypt payment and WhatsApp keys, and limit who can reach our systems. No service is perfectly secure, so if we learn of a breach that affects you, we will tell you and the regulator as the law requires.'],
  ['Changes', 'If we change this policy in an important way, we will say so here and, for store owners, in the dashboard or by email.'],
]);

// ---------------------------------------------------------------- theme gallery
const SAMPLE = { adire: 'demofashion', chalk: 'demofashion', oxblood: 'demosalon', lagoon: 'demokitchen', shea: 'demokitchen' };
export function themes() {
  return page({
    title: 'Themes · Shop68', css: ['site'], js: ['site'], desc: 'Five store themes made for Nigerian businesses. See each one on a real store.',
    body: `${top(null)}<main class="themes-pg"><div class="w">
  <h1>Pick a look. Make it yours.</h1>
  <p class="lead-d">Every theme works for products, food and bookings, on phones first. Change the colours, the heading font and the top of the page after you sign up, and see it change as you edit.</p>
  <div class="store-pick" role="tablist" aria-label="See the themes on"><span>See them on:</span>
    <button role="tab" aria-selected="true" data-sample="">Best match</button><button role="tab" aria-selected="false" data-sample="demofashion">Fashion</button><button role="tab" aria-selected="false" data-sample="demokitchen">Food</button><button role="tab" aria-selected="false" data-sample="demosalon">Salon</button>
  </div>
  <ul class="theme-grid">${Object.entries(THEMES).map(([k, t]) => `<li class="tcard">
    <div class="tframe"><iframe src="/${SAMPLE[k]}?theme=${k}" data-theme="${k}" data-best="${SAMPLE[k]}" title="${esc(t.name)} theme preview" loading="lazy" tabindex="-1" aria-hidden="true"></iframe></div>
    <div class="tmeta"><div><h2>${esc(t.name)}</h2><p>${esc(t.note)} · ${esc(FONTS[t.font].name)}</p></div><span class="sw3"><i style="background:${t.bg}"></i><i style="background:${t.ink}"></i><i style="background:${t.accent}"></i></span></div>
    <div class="tacts"><a class="btn accent sm" href="/signup?theme=${k}">Use ${esc(t.name)}</a><a class="btn line sm" href="/${SAMPLE[k]}?theme=${k}" data-full target="_blank" rel="noopener">See it full size</a></div>
  </li>`).join('')}</ul>
  <p class="fine-c">More themes are coming, including ones made by Nigerian designers.</p>
</div></main>${foot()}`,
  });
}
