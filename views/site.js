import { esc } from '../lib.js';
import { page, flash } from './layout.js';

const top = (owner) => `<header class="top"><a class="brand" href="/" aria-label="Shop68 home"><img src="/static/brand/shop68-horizontal-reversed.svg" alt="Shop68" width="137" height="34"></a><nav>${owner
  ? '<a href="/admin">Your store</a>'
  : '<a href="/login">Log in</a><a class="btn accent sm" href="/signup">Start your store</a>'}</nav></header>`;

// Small working-looking store screens for the home page. Labelled as examples.
const phone = (cls, inner) => `<div class="phone ${cls}"><div class="scr">${inner}</div></div>`;
const salon = phone('t-oxblood', `<div class="m-top"><b>Glow by Ifeoma</b><span class="m-btn">Book</span></div>
<div class="m-hero"><b class="m-h">Braids that last.</b><span>Knotless, locs and wigs in Garki</span><span class="m-chip">Open now · closes 7pm</span></div>
<ul class="m-list"><li><span>Knotless braids<small>4 hr</small></span><b>₦18,000</b></li><li><span>Soft locs<small>5 hr</small></span><b>₦25,000</b></li><li><span>Wig install<small>2 hr</small></span><b>₦12,000</b></li></ul>
<div class="m-slots"><i>10:00am</i><i class="on">11:30am</i><i>1:00pm</i><i>2:30pm</i></div>`);
const boutique = phone('t-chalk', `<div class="m-top"><b>ADIRE HOUSE</b><span class="m-bag">2</span></div>
<div class="m-cats"><i class="on">All</i><i>Sets</i><i>Bags</i><i>Shirts</i></div>
<ul class="m-grid"><li><span class="m-pic p1"></span><small>Indigo two-piece</small><b>₦32,000</b></li><li><span class="m-pic p2"></span><small>Tie-dye tote</small><b>₦9,500</b></li><li><span class="m-pic p3"></span><small>Kampala shirt</small><b>₦14,000</b></li><li><span class="m-pic p4"></span><small>Wrap skirt</small><b>₦11,000</b></li></ul>
<div class="m-checkout">Checkout · ₦41,500</div>`);
const kitchen = phone('t-lagoon', `<div class="m-top"><b>Mama T Kitchen</b><span class="m-bag">3</span></div>
<div class="m-hero"><b class="m-h">Sunday rice, any day.</b><span>Order by 6pm for tomorrow</span></div>
<ul class="m-list"><li><span>Jollof and chicken</span><b>₦3,500</b></li><li><span>Egusi and pounded yam</span><b>₦5,000</b></li><li><span>Moi moi</span><b>₦800</b></li></ul>
<div class="m-checkout">Deliver to Wuse 2 · ₦1,500</div>`);

export function home(owner) {
  return page({
    title: 'Shop68: an online store for your business, in naira, from your phone',
    desc: 'Sell products, take orders or bookings, and get paid by Paystack, transfer or on delivery. Built for Nigerian businesses.',
    css: ['site'], js: ['site'],
    body: `${top(owner)}
<main>
<section class="hero"><div class="w hero-grid">
  <div class="copy">
    <h1>Your shop, online by tonight.</h1>
    <p class="lead">Products, food orders or salon bookings on one page with your own link. Customers pay by card, transfer or on delivery, and you run it all from your phone.</p>
    <div class="cta"><a class="btn accent" href="/signup" data-magnet>Start your store</a><a class="btn line" href="#how">See how it works</a></div>
    <ul class="facts"><li>Prices in naira</li><li>Paystack, transfer or cash</li><li>Share on WhatsApp</li></ul>
  </div>
  <div class="phones" aria-label="Example stores made with Shop68" data-explode>${salon}${boutique}${kitchen}<p class="cap">Example stores</p></div>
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
  <h2>Made for selling in Nigeria</h2>
  <ul>
    <li><b>Get paid the way people pay.</b> Paystack for card, transfer and USSD, marked paid automatically so fake alerts can't fool you. Or bank transfer, or pay on delivery.</li>
    <li><b>Runs on your phone.</b> Add a product with your camera. Photos are shrunk before upload, so it works on slow data.</li>
    <li><b>WhatsApp in every step.</b> Share your store, chat with a customer from any order, and customers can send their order to you in one tap.</li>
    <li><b>A real dashboard.</b> Sales for the month, what needs your attention, every customer and what they've spent.</li>
    <li><b>Your look, not a template.</b> Pick a theme, change the colours and see your store change as you edit.</li>
  </ul>
</div></section>

<section class="how" id="how"><div class="w">
  <h2>How it works</h2>
  <ol>
    <li><b>Sign up with your phone number</b> and choose your link, like shop68.ng/adirehouse.</li>
    <li><b>Add what you sell</b> with photos and prices, and choose how customers pay.</li>
    <li><b>Share your link</b> on WhatsApp, Instagram and TikTok. Orders and bookings arrive in your dashboard.</li>
  </ol>
  <p class="free">Free while we're starting out. <a class="btn accent" href="/signup">Start your store</a></p>
</div></section>
</main>
<footer class="foot"><div class="w"><img src="/static/brand/shop68-horizontal.svg" alt="Shop68" width="113" height="28"><span>Built in Abuja.</span></div></footer>`,
  });
}

export function signup({ owner, error, v = {} }) {
  return page({
    title: 'Start your store · Shop68', css: ['site'],
    body: `${top(owner)}<main class="w narrow form-page">
<h1>Start your store</h1>
${flash(error, 'err')}
<form method="post" action="/signup" class="stack">
  <fieldset><legend>What do you sell?</legend><div class="kind">
    <label><input type="radio" name="mode" value="products" ${!v.mode || v.mode === 'products' ? 'checked' : ''}><span><b>Products</b><small>Clothes, beauty, gadgets</small></span></label>
    <label><input type="radio" name="mode" value="food" ${v.mode === 'food' ? 'checked' : ''}><span><b>Food</b><small>Caterers, kitchens, bakers</small></span></label>
    <label><input type="radio" name="mode" value="bookings" ${v.mode === 'bookings' ? 'checked' : ''}><span><b>Services</b><small>Salons, barbers, tailors</small></span></label>
  </div></fieldset>
  <label>Business name <input name="business" required maxlength="60" value="${esc(v.business)}" placeholder="Adire House"></label>
  <label>Store link <span class="addr"><span>shop68.ng/</span><input name="slug" required pattern="[a-z0-9]{3,30}" maxlength="30" value="${esc(v.slug)}" placeholder="adirehouse" data-slug></span><small>Small letters and numbers, 3 to 30.</small></label>
  <label>Your name <input name="name" required maxlength="60" value="${esc(v.name)}" autocomplete="name"></label>
  <label>Phone number <input name="phone" required inputmode="tel" placeholder="0803 123 4567" value="${esc(v.phone)}" autocomplete="tel"></label>
  <label>Password <input name="password" type="password" required minlength="8" autocomplete="new-password"><small>At least 8 characters.</small></label>
  <button class="btn accent">Create my store</button>
</form>
<p class="muted">Already have a store? <a href="/login">Log in</a>.</p>
</main>
<script>(function(){var b=document.querySelector('[name=business]'),s=document.querySelector('[data-slug]'),t=!s.value;s.addEventListener('input',function(){t=false});b.addEventListener('input',function(){if(t)s.value=b.value.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]/g,'').slice(0,30)})})()</script>`,
  });
}

export function login({ error, v = {} }) {
  return page({
    title: 'Log in · Shop68', css: ['site'],
    body: `${top(null)}<main class="w narrow form-page">
<h1>Log in</h1>
${flash(error, 'err')}
<form method="post" action="/login" class="stack">
  <label>Phone number <input name="phone" required inputmode="tel" value="${esc(v.phone)}" autocomplete="tel"></label>
  <label>Password <input name="password" type="password" required autocomplete="current-password"></label>
  <button class="btn accent">Log in</button>
</form>
<p class="muted">New here? <a href="/signup">Start your store</a>.</p>
</main>`,
  });
}

export const notFound = () => page({ title: 'Not found · Shop68', css: ['site'], body: `${top(null)}<main class="w narrow form-page"><h1>That page isn't here</h1><p>Check the link, or <a href="/">go to Shop68</a>.</p></main>` });
