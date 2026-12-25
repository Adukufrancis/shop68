import { SHOP, P, O, CUSTOMERS, DASH, HERO_CART, SALON, nf as nfx } from './examples.js';
import { openNow, slotPicker } from './store.js';
import * as L from '../lib.js';
import { esc, naira } from '../lib.js';
import { page, flash, V } from './layout.js';
import { FREE_FEATURES, PRO_FEATURES, BUSINESS_FEATURES, monthlyKobo, priceFor } from '../plans.js';
import { THEMES, FONTS } from '../themes.js';

// Contact details for support, set in Render: SUPPORT_WHATSAPP (a phone number) and SUPPORT_EMAIL.
const supportWa = () => String(process.env.SUPPORT_WHATSAPP || '').replace(/\D/g, '').replace(/^0/, '234');
const supportEmail = () => process.env.SUPPORT_EMAIL || '';
const legalName = () => process.env.LEGAL_NAME || 'Shop68';
function contact() {
  const bits = [supportWa() && `<a href="https://wa.me/${supportWa()}">WhatsApp</a>`, supportEmail() && `<a href="mailto:${esc(supportEmail())}">${esc(supportEmail())}</a>`].filter(Boolean);
  return bits.length ? bits.join(' or ') : 'the details on our <a href="/help">help page</a>';
}
const foot = () => `<footer class="foot"><div class="w">
  <div class="ft-top">
    <div class="ft-brand"><a href="/" aria-label="Shop68 home"><img src="/static/brand/shop68-wordmark-light.svg?v=4" alt="Shop68" width="139" height="40"></a><span class="tagline">Shop smarter. Live better.</span>
      <p>One link for your business: sell products, take food orders and bookings, and get paid by Paystack, transfer or on delivery.</p></div>
    <nav aria-label="Platform"><b>Platform</b><a href="/#features">Features</a><a href="/themes">Themes</a><a href="/#pricing">Pricing</a><a href="/#demos">Demo stores</a></nav>
    <nav aria-label="Business types"><b>Business types</b><a href="/#kind-products">Products</a><a href="/#kind-food">Food</a><a href="/#kind-bookings">Bookings</a></nav>
    <nav aria-label="Account"><b>Account</b><a href="/login">Log in</a><a href="/signup">Create a store</a></nav>
    <nav aria-label="Support"><b>Support</b><a href="/help">Help and contact</a><a href="/#faq">Questions</a>${supportWa() ? `<a href="https://wa.me/${supportWa()}">WhatsApp us</a>` : ''}${supportEmail() ? `<a href="mailto:${esc(supportEmail())}">Email us</a>` : ''}<a href="/privacy">Privacy policy</a><a href="/terms">Terms of service</a></nav>
  </div>
  <div class="ft-end"><span>© ${new Date().getFullYear()} ${esc(legalName())}</span><span>Made for businesses in Nigeria</span></div>
</div></footer>`;

const top = (owner) => `<header class="top"><div class="w top-in"><a class="brand" href="/" aria-label="Shop68 home"><img src="/static/brand/shop68-wordmark-light.svg?v=4" alt="Shop68" width="132" height="38"></a><nav>${owner
  ? '<a class="btn accent sm" href="/admin">Your store</a>'
  : '<a class="hide-s" href="/#demos">Demos</a><a class="hide-s" href="/themes">Themes</a><a class="hide-s" href="/#pricing">Pricing</a><a class="hide-xs" href="/login">Log in</a><a class="btn accent sm" href="/signup">Start your store</a><details class="mnav"><summary aria-label="More pages">Menu</summary><div><a href="/#demos">Demo stores</a><a href="/themes">Themes</a><a href="/#pricing">Pricing</a><a href="/#faq">Questions</a><a class="mn-login" href="/login">Log in</a></div></details>'}</nav></div></header>`;

// Small working-looking store screens for the home page. Labelled as examples.
// Hero: a still of a real-looking Shop68 storefront. Product shots are fabric close-ups (public/hero).
// The hero shows the Adire House demo store as it is: its products, prices, stock and opening hours.
const PREVIEW = ['indigo-two-piece', 'mini-crossbody-bag', 'tie-dye-tote', 'kampala-shirt', 'eleko-wrap-skirt', 'sunset-buba-set'];
const nf = nfx;
const ic = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${d}"/></svg>`;
const inCart = (k) => HERO_CART.lines.find((l) => l.key === k)?.qty || 0;
/** The bookings example: the real Glow by Ifeoma service, hours, deposit and free times for the next open day,
 *  drawn with the same time picker as the real booking page (views/store.js slotPicker). */
function bookingPreview(now = new Date()) {
  const today = L.lagos(now).date, days = Array.from({ length: 7 }, (_, i) => L.addDays(today, i + 1));
  const day = days.find((d) => SALON.hours[L.weekdayOf(d)]) || days[0];
  const slots = L.freeSlots({ hours: SALON.hours[L.weekdayOf(day)], step: SALON.step, minutes: SALON.service.minutes, capacity: SALON.capacity, taken: [] });
  const pick = slots.find((m) => m >= 600) ?? slots[0];
  const svc = SALON.service, dur = L.duration(svc.minutes);
  return `<div class="kd-art kb" aria-hidden="true">
      <div class="kb-svc"><b>${svc.name}</b><span>${dur} · ${nf(svc.price)}</span></div>
      <div class="kb-days">${days.map((d) => { const shut = !SALON.hours[L.weekdayOf(d)]; const [wd, n] = L.dayLabel(d).replace(',', '').split(' '); return `<span class="${d === day ? 'on' : shut ? 'shut' : ''}"><small>${wd}</small>${n}</span>`; }).join('')}</div>
      <div class="kb-picker">${slotPicker({ slots, minutes: svc.minutes, selected: pick, live: false })}</div>
      <p class="kb-sum">${svc.name} · ${L.dayLabel(day)} · <b>${L.clock(pick)} to ${L.clock(pick + svc.minutes)}</b></p>
      <p class="kb-dep">Deposit <b>${nf(SALON.deposit)}</b> now on Paystack, ${nf(svc.price - SALON.deposit)} at the shop.</p>
      <span class="kb-btn">Pay ${nf(SALON.deposit)} deposit and book</span>
    </div>`;
}

const storePreview = () => {
  const open = openNow({ hours: SHOP.hours }, new Date());
  return `<figure class="sp" aria-label="Preview of ${SHOP.name}, one of the Shop68 demo stores">
  <div class="sp-chrome" aria-hidden="true"><span></span><span></span><span></span><p>${SHOP.link}</p></div>
  <div class="sp-store" aria-hidden="true">
    <header class="sp-head"><b class="sp-logo" data-l="${SHOP.name[0]}"></b><strong>${SHOP.name}</strong><nav><span>Shop</span><span>Delivery</span><span>About</span></nav><span class="sp-cart">${ic('M5 8h14l-1 13H6zM9 8V6a3 3 0 0 1 6 0v2')}<i>${HERO_CART.count}</i></span></header>
    <div class="sp-intro"><div><b class="sp-h">Wear the indigo.</b><p>Hand-dyed adire from Abeokuta · Delivered across Abuja</p></div><span class="sp-open ${open.open ? 'open' : ''}" data-hours-status="full">${open.text}</span></div>
    <div class="sp-tabs"><span class="on">All</span><span>Sets</span><span>Shirts</span><span>Bags</span></div>
    <ul class="sp-grid">${PREVIEW.map((key, k) => { const p = P[key], q = inCart(key); return `<li>
      <span class="sp-pic"><img src="${p.pic}" alt="" width="480" height="600" ${k < 3 ? 'fetchpriority="high"' : 'loading="lazy"'} decoding="async">${p.off ? `<em class="sp-badge">−${p.off}%</em>` : p.stock ? `<em class="sp-badge light">Only ${p.stock} left</em>` : ''}</span>
      <span class="sp-name">${p.name}</span><span class="sp-size">${p.category}${p.off && p.stock ? ` · Only ${p.stock} left` : ''}</span>
      <span class="sp-row"><span class="sp-price">${nf(p.price)}${p.was ? ` <s>${nf(p.was)}</s>` : ''}</span>${q ? `<span class="sp-step"><i>−</i>${q}<i>+</i></span>` : '<span class="sp-add">Add</span>'}</span></li>`; }).join('')}</ul>
    <div class="sp-bar"><span>${HERO_CART.count} items in cart</span><b>${nf(HERO_CART.sub)}</b><span class="sp-checkout">Checkout</span></div>
  </div>
  <script type="application/json" id="store-hours">${JSON.stringify(SHOP.hours)}</script><script type="module" src="/static/hours-live.js?v=${V}"></script>
</figure>`;
};

export function home(owner, deleted = false) {
  return page({
    title: 'Shop68: an online store for your business, in naira, from your phone',
    desc: 'Sell products, take orders or bookings, and get paid by Paystack, transfer or on delivery. Built for Nigerian businesses.',
    css: ['site'], js: ['site'],
    body: `${top(owner)}${deleted ? '<p class="gone-note" role="status">Your store and account have been deleted. Thank you for trying Shop68.<button type="button" aria-label="Close" onclick="this.parentNode.remove()">×</button></p>' : ''}
<main>
<section class="hero" aria-labelledby="hero-h"><div class="w hero-grid">
  <div class="copy">
    <h1 id="hero-h">Your business deserves more than a WhatsApp status.</h1>
    <p class="lead">Everything you need to sell online, manage orders and grow your business — all from one simple link.</p>
    <div class="cta"><a class="btn accent" href="/signup">Create your free store</a><a class="btn line" href="#demos">Explore demo stores</a></div>
    <ul class="trust-l">
      <li>${ic('M5 12.5l4 4 10-10')}Built for Nigerian businesses</li>
      <li>${ic('M5 12.5l4 4 10-10')}Prices in naira</li>
      <li>${ic('M5 12.5l4 4 10-10')}No credit card required</li>
    </ul>
  </div>
  <div class="hero-art">${storePreview()}<p class="hero-note">This is ${SHOP.name}, one of our demo stores. <a href="/${SHOP.slug}">Open it and try a checkout</a>.</p></div>
</div></section>

<section class="suite" id="features" aria-labelledby="suite-h"><div class="w">
  <header class="su-head">
    <h2 id="suite-h">Everything a small business needs to sell, in one place</h2>
    <p>No more notebooks, screenshots of payment alerts or forty-message chats to take one order. Shop68 gives you a store, a way to get paid and one place to run it all.</p>
  </header>

  <div class="su-row su-a">
    <article class="su-feat su-store">
      <div class="su-txt"><h3>Online store</h3><p>Your link, your colours, products with photos, and stock that counts down.</p></div>
      <div class="ui ui-product" aria-hidden="true">
        <img src="${P['indigo-two-piece'].pic}" alt="" width="480" height="600" loading="lazy" decoding="async">
        <div class="uip-info">
          <span class="uip-store">${SHOP.name}</span>
          <b class="uip-name">${P['indigo-two-piece'].name}</b>
          <span class="uip-price">${nf(P['indigo-two-piece'].price)} <s>${nf(P['indigo-two-piece'].was)}</s></span>
          <span class="uip-stock">Only ${P['indigo-two-piece'].stock} left</span>
          <span class="uip-qty"><i>−</i>1<i>+</i></span>
          <span class="uip-add">Add to cart</span>
          <span class="uip-link">${SHOP.link}</span>
        </div>
      </div>
    </article>
    <article class="su-feat su-pay">
      <div class="su-txt"><h3>Payments</h3><p>Paystack card, transfer and USSD, bank transfer or pay on delivery.</p></div>
      <div class="ui ui-pay" aria-hidden="true">
        <span class="uipay-h">How will you pay?</span>
        <span class="uipay-opt on"><i></i><b>Card, transfer or USSD</b><em>Paystack · Pro</em></span>
        <span class="uipay-opt"><i></i><b>Bank transfer</b><em>GTBank · 0123456789</em></span>
        <span class="uipay-opt"><i></i><b>Pay on delivery</b><em>Cash or transfer</em></span>
        <span class="uipay-ok"><b>✓</b>Order ${O.KQ5C8N.code} marked paid</span>
      </div>
    </article>
  </div>

  <div class="su-row su-b">
    <article class="su-feat su-orders">
      <div class="su-txt"><h3>Orders and bookings</h3><p>Every order or appointment in one list, with what to do next.</p></div>
      <div class="ui ui-orders" aria-hidden="true">
        <span class="uio-todo">3 new orders to confirm</span>
        <span class="uio-row"><b>${O.KQ5C7T.name}</b><span>#${O.KQ5C7T.code} · ${O.KQ5C7T.items} + ${O.KQ5C7T.area} ${nf(O.KQ5C7T.fee)}</span><em>${nf(O.KQ5C7T.total)}</em><i class="p-new">New</i></span>
        <span class="uio-row"><b>${O.KQ5C9A.name}</b><span>#${O.KQ5C9A.code} · ${O.KQ5C9A.items} + ${O.KQ5C9A.area} ${nf(O.KQ5C9A.fee)}</span><em>${nf(O.KQ5C9A.total)}</em><i class="p-claim">Says paid</i></span>
        <span class="uio-row"><b>${O.KQ5C6R.name}</b><span>#${O.KQ5C6R.code} · ${O.KQ5C6R.items} + ${O.KQ5C6R.area} ${nf(O.KQ5C6R.fee)}</span><em>${nf(O.KQ5C6R.total)}</em><i class="p-paid">Paid</i></span>
        <span class="uio-row"><b>Ifeoma N.</b><span>Knotless braids · Sat 11:30am</span><em>₦18,000</em><i class="p-ok">Confirmed</i></span>
      </div>
    </article>
    <article class="su-feat su-deliv">
      <div class="su-txt"><h3>Delivery</h3><p>Your delivery areas and fees, free delivery thresholds and food cut-off times.</p></div>
      <div class="ui ui-deliv" aria-hidden="true">
        <span class="uid-row"><span>Wuse 2</span><b>${nf(1500)}</b></span>
        <span class="uid-row"><span>Garki</span><b>₦1,500</b></span>
        <span class="uid-row"><span>Gwarinpa</span><b>₦3,000</b></span>
        <span class="uid-row"><span>Lugbe</span><b>₦3,000</b></span>
        <span class="uid-note">Free delivery from ₦50,000</span>
        <span class="uid-note">Food stores: order by 6:00pm for tomorrow</span>
      </div>
    </article>
  </div>

  <div class="su-row su-c">
    <article class="su-small">
      <h3>WhatsApp assistant <em class="pro-t">Pro</em></h3><p>Answers prices, stock and delivery questions day and night.</p>
      <div class="ui-chat" aria-hidden="true"><span class="in">How much is the indigo two-piece?</span><span class="out">The ${P['indigo-two-piece'].name} is ${nf(P['indigo-two-piece'].price)} (was ${nf(P['indigo-two-piece'].was)}). We have ${P['indigo-two-piece'].stock} left, sizes 8 to 16.</span></div>
    </article>
    <article class="su-small">
      <h3>Customers and sales</h3><p>See who buys, how much they spend and how often, with email alerts for new orders.</p>
      <div class="ui-cust" aria-hidden="true">${CUSTOMERS.slice(0, 2).map((c) => `<span><b>${c.name}</b><em>${c.orders} orders</em><i>${nf(c.spent)}</i></span>`).join('')}<span class="mail">✉ New order ${O.KQ5C8N.code}: ${nf(O.KQ5C8N.total)} from Adaeze</span></div>
    </article>
  </div>
  <p class="su-ex">Names, orders and figures in these previews are examples.</p>
</div></section>

<section class="demos" id="demos" aria-labelledby="demos-h"><div class="w">
  <header class="dm-head">
    <h2 id="demos-h">See what your business could look like.</h2>
    <p>Explore real examples of what you can build with Shop68. From products and food orders to service bookings, everything starts with one simple link.</p>
  </header>
  <div class="dm-list">
    <article class="dm dm-fashion">
      <a class="dm-shot" href="/demofashion" tabindex="-1" aria-hidden="true"><span class="dm-bar"><i></i><i></i><i></i><em>shop68.ng/demofashion</em></span><img src="/static/demo/shot-fashion.jpg" alt="" width="960" height="720" loading="lazy" decoding="async"></a>
      <div class="dm-txt">
        <span class="dm-cat">Fashion</span>
        <h3>Adire House</h3>
        <p>Hand-dyed adire made into everyday clothes, with sizes, sale prices and stock that counts down.</p>
        <a class="dm-go" href="/demofashion">Explore store<span class="sr"> – Adire House</span></a>
      </div>
    </article>
    <article class="dm dm-kitchen">
      <a class="dm-shot" href="/demokitchen" tabindex="-1" aria-hidden="true"><span class="dm-bar"><i></i><i></i><i></i><em>shop68.ng/demokitchen</em></span><img src="/static/demo/shot-kitchen.jpg" alt="" width="960" height="720" loading="lazy" decoding="async"></a>
      <div class="dm-txt">
        <span class="dm-cat">Food</span>
        <h3>Mama T Kitchen</h3>
        <p>Home-style Nigerian food with a menu, delivery areas and fees, and an order-by-6pm cut-off.</p>
        <a class="dm-go" href="/demokitchen">Explore store<span class="sr"> – Mama T Kitchen</span></a>
      </div>
    </article>
    <article class="dm dm-salon">
      <a class="dm-shot" href="/demosalon" tabindex="-1" aria-hidden="true"><span class="dm-bar"><i></i><i></i><i></i><em>shop68.ng/demosalon</em></span><img src="/static/demo/shot-salon.jpg" alt="" width="960" height="720" loading="lazy" decoding="async"></a>
      <div class="dm-txt">
        <span class="dm-cat">Salon</span>
        <h3>Glow by Ifeoma</h3>
        <p>Braids, locs and wigs in Garki. Customers choose a service and a free time, then pay a deposit.</p>
        <a class="dm-go" href="/demosalon">Explore store<span class="sr"> – Glow by Ifeoma</span></a>
      </div>
    </article>
  </div>
  <p class="dm-note">These are demo stores. You can browse, fill a cart and go through checkout, but nothing is really ordered or paid.</p>
</div></section>

<section class="ba-sec" aria-labelledby="ba-h"><div class="w">
  <header class="ba-head">
    <h2 id="ba-h">From forty chats to one link</h2>
    <p>Instead of answering the same questions in every conversation, your customers order from your store. Shop68 keeps each order, its payment and the customer's details together in one list.</p>
  </header>
  <div class="ba" data-ba style="--x:50%">
    <div class="ba-side before">
      <span class="ba-tag"><i></i>Selling in chats</span>
      <div class="wa-win" aria-label="Example WhatsApp conversation">
        <div class="wa-top"><span class="wa-av">AO</span><b>Adaeze O.</b><small>last seen today at 4:12 pm</small></div>
        <div class="wa-msgs">
          <span class="wa-day">Today</span>
          <p class="in">Good afternoon. How much is the indigo two-piece?<time>2:14 pm</time></p>
          <p class="out">${nf(P['indigo-two-piece'].price)} ma<time>2:31 pm ✓✓</time></p>
          <p class="in">Is size 12 still available?<time>2:33 pm</time></p>
          <p class="in">Pls send the pictures again<time>2:33 pm</time></p>
          <p class="out pic"><img src="${P['indigo-two-piece'].pic}" alt="" width="480" height="600" loading="lazy"><img src="${P['mini-crossbody-bag'].pic}" alt="" width="480" height="600" loading="lazy"><time>2:40 pm ✓✓</time></p>
          <p class="in">Do you deliver to ${O.KQ5C8N.area}? How much?<time>2:52 pm</time></p>
          <p class="out">Yes, ${nf(O.KQ5C8N.fee)}<time>3:20 pm ✓✓</time></p>
          <p class="in">Ok I'll take it, and the small yellow bag. Send account number<time>3:21 pm</time></p>
          <p class="out">GTBank 0123456789, ${SHOP.name}<time>3:45 pm ✓✓</time></p>
          <p class="in">I've paid. Pls check<time>3:58 pm</time></p>
          <p class="in">Hello?<time>4:40 pm</time></p>
        </div>
      </div>
      <div class="wa-list" aria-hidden="true">
        <b class="wa-lh">Chats</b>
        <span><i>CN</i><b>Chinedu</b><em>Is the tie-dye tote still available?</em><u>3</u></span>
        <span><i>TA</i><b>Tola A.</b><em>How much is delivery to Lugbe?</em><u>2</u></span>
        <span><i>+2</i><b>+234 81 ••• 2290</b><em>Send account number</em><u>1</u></span>
        <span><i>BI</i><b>Bisi</b><em>I sent the money since morning</em><u>4</u></span>
        <span><i>FK</i><b>Funke K.</b><em>Pls send pictures again</em><u>2</u></span>
      </div>
    </div>
    <div class="ba-side after">
      <span class="ba-tag"><i></i>Selling on Shop68</span>
      <div class="so-list" aria-hidden="true">
        <b class="so-lh">Orders</b>
        <span><b>#${O.KQ5C8N.code}</b><em>${O.KQ5C8N.short}</em><i class="p-paid">Paid</i></span>
        <span><b>#${O.KQ5C9A.code}</b><em>${O.KQ5C9A.short}</em><i class="p-claim">Says paid</i></span>
        <span><b>#KQ5CB2</b><em>Tola A.</em><i class="p-new">Unpaid</i></span>
        <span><b>#KQ5CC7</b><em>Bisi O.</em><i class="p-paid">Paid</i></span>
        <span><b>#KQ5CD4</b><em>Funke K.</em><i class="p-paid">Paid</i></span>
      </div>
      <div class="so-order" aria-label="Example Shop68 order">
        <div class="so-top"><b>Order #${O.KQ5C8N.code}</b><span class="pill-s">New</span><span class="pill-p">Paid</span></div>
        ${O.KQ5C8N.lines.map((l) => `<div class="so-item"><img src="${l.pic}" alt="" width="480" height="600" loading="lazy"><span><b>${l.name}</b><small>${l.category} · ${l.qty} × ${nf(l.price)}</small></span><em>${nf(l.sum)}</em></div>`).join('')}
        <dl class="so-sum">
          <div><dt>Items</dt><dd>${nf(O.KQ5C8N.sub)}</dd></div>
          <div><dt>Delivery to ${O.KQ5C8N.area}</dt><dd>${nf(O.KQ5C8N.fee)}</dd></div>
          <div class="tot"><dt>Total</dt><dd>${nf(O.KQ5C8N.total)}</dd></div>
        </dl>
        <dl class="so-info">
          <div><dt>Payment</dt><dd>${O.KQ5C8N.pay}</dd></div>
          <div><dt>Deliver on</dt><dd>${O.KQ5C8N.day}</dd></div>
          <div><dt>Customer</dt><dd>${O.KQ5C8N.name}</dd></div>
          <div><dt>Phone</dt><dd>${O.KQ5C8N.phone}</dd></div>
          <div><dt>Address</dt><dd>${O.KQ5C8N.address}</dd></div>
        </dl>
        <div class="so-acts"><span class="b1">Confirm</span><span class="b2">WhatsApp customer</span></div>
      </div>
    </div>
    <div class="ba-handle" role="slider" tabindex="0" aria-label="Compare selling in chats with selling on Shop68" aria-valuemin="0" aria-valuemax="100" aria-valuenow="50"><span aria-hidden="true"><svg viewBox="0 0 24 24" width="18" height="18"><path d="M9 6l-6 6 6 6M15 6l6 6-6 6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg></span></div>
  </div>
  <p class="ba-hint">Drag the handle, or use the arrow keys, to compare. The chats and orders shown are examples.</p>
  <div class="ba-diff">
    <ul class="d-wa"><li>The same questions in every chat</li><li>Transfers checked by scrolling your bank app</li><li>Orders spread across conversations</li></ul>
    <ul class="d-so"><li>Product, price and stock on the page</li><li>Every order in one list, with its payment status</li><li>Delivery area, day and address on the order</li></ul>
  </div>
</div></section>

<section class="kinds-sec" aria-labelledby="kinds-h"><div class="w">
  <header class="kd-head">
    <h2 id="kinds-h">Three kinds of store, one setup</h2>
    <p>Pick what you sell when you sign up. Your store, checkout and dashboard follow the way your business works.</p>
  </header>

  <article class="kd kd-prod" id="kind-products">
    <div class="kd-txt">
      <h3>Products</h3>
      <p class="kd-for">Clothes, bags, cosmetics, phones</p>
      <p>Up to five photos per product, stock that counts down, sale prices and a cart that adds delivery to the customer's area.</p>
      <a class="kd-go" href="/demofashion">See Adire House</a>
    </div>
    <div class="kd-art kp" aria-hidden="true">
      ${['indigo-two-piece', 'kampala-shirt', 'tie-dye-tote'].map((k, i) => { const p = P[k]; return `<div class="kp-item">
        <span class="kp-pic"><img src="${p.pic}" alt="" width="480" height="600" loading="lazy">${p.off ? '<i>Sale</i>' : ''}</span>
        <b>${p.name}</b><span class="kp-price">${nf(p.price)}${p.was ? ` <s>${nf(p.was)}</s>` : ''}</span><span class="kp-stock ${p.stock ? '' : 'ok'}">${p.stock ? `Only ${p.stock} left` : 'In stock'}</span><span class="kp-add">Add to cart</span>
      </div>`; }).join('')}
    </div>
  </article>

  <article class="kd kd-food" id="kind-food">
    <div class="kd-txt">
      <h3>Food</h3>
      <p class="kd-for">Restaurants, home kitchens, food vendors</p>
      <p>A menu with photos, delivery areas and fees, and a daily cut-off like “order by 6pm for tomorrow”.</p>
      <a class="kd-go" href="/demokitchen">See Mama T Kitchen</a>
    </div>
    <div class="kd-art kf" aria-hidden="true">
      <div class="kf-top"><b>Mama T Kitchen</b><span>Order by 6:00pm for tomorrow</span></div>
      <div class="kf-menu">
        <span class="kf-h">Rice</span>
        <span class="kf-row"><b>Jollof rice and chicken</b><em>Party jollof, fried chicken and plantain</em><i>₦3,500</i><u>− 2 +</u></span>
        <span class="kf-row"><b>Ofada rice and ayamase</b><em>Local rice with green pepper sauce</em><i>₦4,500</i><u class="add">Add</u></span>
        <span class="kf-h">Soups</span>
        <span class="kf-row"><b>Egusi and pounded yam</b><em>Melon soup with beef and stockfish</em><i>₦5,000</i><u class="add">Add</u></span>
        <span class="kf-h">Party</span>
        <span class="kf-row"><b>Small chops tray</b><em>Puff-puff, samosa, spring rolls and gizzard for 10</em><i>₦12,000 <s>₦15,000</s></i><u class="add">Add</u></span>
      </div>
      <div class="kf-foot"><span>Delivery to Wuse 2 · ₦1,500</span><span>Free delivery from ₦25,000</span></div>
    </div>
  </article>

  <article class="kd kd-book" id="kind-bookings">
    <div class="kd-txt">
      <h3>Bookings</h3>
      <p class="kd-for">Salons, barbers, tailors, cleaners</p>
      <p>Customers pick a free time, nobody is double-booked, and a deposit stops no-shows.</p>
      <a class="kd-go" href="/demosalon">See Glow by Ifeoma</a>
    </div>
    ${bookingPreview()}
  </article>
</div></section>

<section class="ng" aria-labelledby="ng-h"><div class="w">
  <header class="ng-head">
    <h2 id="ng-h">Made for selling in Nigeria</h2>
    <p>Built for how people here really buy: on their phones, in WhatsApp chats, with Paystack, transfers and cash on delivery.</p>
  </header>
  <div class="ng-grid">
    <article class="ng-pay">
      <h3>Know when you've really been paid</h3>
      <p>When a customer pays with Paystack, Shop68 checks the payment with Paystack and marks the order paid. No screenshot to trust. Bank transfers and pay on delivery stay with you to confirm.</p>
      <div class="ng-ui np" aria-hidden="true">
        <div class="np-top"><span><small>Order</small><b>#${O.KQ5C8N.code}</b></span><span class="np-amt">${nf(O.KQ5C8N.total)}</span></div>
        <div class="np-meta"><span><small>Method</small>Card · Paystack</span><span><small>Status</small><i class="ok">Paid</i></span><span><small>Customer</small>Adaeze O.</span></div>
        <ol class="np-steps">
          <li><b>Customer paid on Paystack</b><time>3:58 pm</time></li>
          <li><b>Payment checked with Paystack</b><time>3:58 pm</time></li>
          <li><b>Order marked paid</b><time>3:58 pm</time></li>
        </ol>
        <div class="np-other"><span><b>#${O.KQ5C9A.code}</b> · ${O.KQ5C9A.pay} · ${nf(O.KQ5C9A.total)}</span><i class="claim">Says paid</i><em>Check your bank app, then mark it paid.</em></div>
      </div>
      <p class="ng-fine">Paystack card, transfer and USSD come with Pro. Bank transfer and pay on delivery work on every plan.</p>
    </article>

    <article class="ng-wa">
      <h3>Your store, shared in WhatsApp</h3>
      <p>Post your link in chats and on your status. Customers can ask about a product, or send you their order details in one tap after they order.</p>
      <div class="ng-ui nw" aria-hidden="true">
        <p class="out">Good morning! The new indigo sets are in. Order here: <u>${SHOP.link}</u><time>9:12 am</time></p>
        <p class="in">Hello ${SHOP.name}, I ordered on Shop68: ${O.KQ5C8N.items}. Total ${nf(O.KQ5C8N.total)}. Order code ${O.KQ5C8N.code}. My name is Adaeze.<time>3:59 pm</time></p>
        <p class="out">Thank you Adaeze! Delivering on Tuesday.<time>4:05 pm</time></p>
      </div>
    </article>

    <article class="ng-img">
      <h3>Light on data</h3>
      <p>Add products with your phone camera. Photos are resized and compressed on your phone before they upload, so they load fast on slow connections.</p>
      <div class="ng-ui ni" aria-hidden="true">
        <img src="/static/hero/upload-example.jpg" alt="" width="320" height="400" loading="lazy">
        <dl>
          <div><dt>From your camera</dt><dd><s>4.2 MB</s><small>3024 × 4032</small></dd></div>
          <div><dt>In your store</dt><dd><b>180 KB</b><small>1050 × 1400</small></dd></div>
        </dl>
      </div>
    </article>

    <article class="ng-dash">
      <h3>A dashboard that tells you what to do next</h3>
      <p>Sales for the last 30 days, what needs your attention, and every customer with what they've spent.</p>
      <div class="ng-ui nd" aria-hidden="true">
        <div class="nd-stats"><span><small>Sales, last 30 days</small><b>${nf(DASH.sales)}</b></span><span><small>Orders</small><b>${DASH.orders}</b></span><span><small>Average order</small><b>${nf(DASH.average)}</b></span><span><small>Customers</small><b>${DASH.customers}</b></span></div>
        <div class="nd-cols">
          <div><b class="nd-h">Needs your attention</b><span class="nd-todo">3 new orders to confirm</span><span class="nd-todo">1 customer says they have sent a transfer. Check your bank app.</span></div>
          <div><b class="nd-h">Customers</b>${CUSTOMERS.map((c) => `<span class="nd-c"><em>${c.short || c.name}</em><i>${c.orders} orders · ${nf(c.spent)}</i></span>`).join('')}</div>
        </div>
      </div>
    </article>

    <article class="ng-look">
      <h3>Your colours, your look</h3>
      <p>Pick a theme, then change the colours and logo. Tap one to try it.</p>
      <div class="ng-ui nl" data-nl>
        <div class="nl-store" style="--nb:#13213d;--ni:#f7f7f4;--na:#ff6a13;--nf:'Bricolage Grotesque'" aria-hidden="true"><span class="nl-logo">A</span><b>Adire House</b><span class="nl-btn">Shop now</span></div>
        <div class="nl-sw" role="radiogroup" aria-label="Try a theme">${Object.entries(THEMES).map(([k, t], i) => `<button type="button" role="radio" aria-checked="${i === 0}" aria-label="${esc(t.name)}" data-nl-theme style="--tb:${t.bg};--ta:${t.accent}" data-b="${t.bg}" data-i="${t.ink}" data-a="${t.accent}" data-f="${esc(FONTS[t.font].name)}"><i></i></button>`).join('')}</div>
        <a class="nl-more" href="/themes">See all themes</a>
      </div>
    </article>
  </div>
  <p class="ng-ex">Names, orders and figures in this section are examples.</p>
</div></section>

<section class="how" id="how" aria-labelledby="how-h"><div class="w">
  <header class="hw-head">
    <h2 id="how-h">How it works</h2>
    <p>Three steps from sign-up to your first order. Set-up takes about five minutes, and you can do it all from your phone.</p>
  </header>
  <ol class="hw-steps">
    <li class="hw">
      <span class="hw-n">01</span>
      <h3>Create your store</h3>
      <p>Sign up with your email and phone number, tell us what you sell and choose your link.</p>
      <div class="hw-ui" aria-hidden="true">
        <span class="hw-step">Step 2 of 6</span>
        <b class="hw-h">Tell us about your business</b>
        <span class="hw-kinds"><i class="on">Products</i><i>Food</i><i>Services</i></span>
        <span class="hw-f"><small>Business name</small><em>Adire House</em></span>
        <span class="hw-f"><small>Store link</small><em><u>shop68.ng/</u>adirehouse</em></span>
      </div>
    </li>
    <li class="hw">
      <span class="hw-n">02</span>
      <h3>Add what you sell</h3>
      <p>Add products, menu items or services with photos and prices, and choose how customers pay.</p>
      <div class="hw-ui" aria-hidden="true">
        <div class="hw-prod"><img src="${P['indigo-two-piece'].pic}" alt="" width="480" height="600" loading="lazy"><span><b>Indigo two-piece</b><small>Sets</small></span></div>
        <span class="hw-row"><span class="hw-f"><small>Price</small><em>${nf(P['indigo-two-piece'].price)}</em></span><span class="hw-f"><small>Was price</small><em>${nf(P['indigo-two-piece'].was)}</em></span></span>
        <span class="hw-f"><small>Stock</small><em>${P['indigo-two-piece'].stock}</em></span>
        <span class="hw-pay"><i class="on">Bank transfer</i><i class="on">Cash on delivery</i></span>
      </div>
    </li>
    <li class="hw">
      <span class="hw-n">03</span>
      <h3>Start taking orders</h3>
      <p>Share your link on WhatsApp, Instagram and TikTok. Orders and bookings arrive in your dashboard, with an email for each one.</p>
      <div class="hw-ui" aria-hidden="true">
        <span class="hw-link"><em>shop68.ng/adirehouse</em><i>Share</i></span>
        <span class="hw-mail"><small>Email · just now</small><b>New order #${O.KQ5C8N.code} · ${nf(O.KQ5C8N.total)}</b><span>${O.KQ5C8N.short} · ${O.KQ5C8N.count} items · Paid with Paystack</span></span>
        <span class="hw-todo">3 new orders to confirm</span>
      </div>
    </li>
  </ol>
  <div class="hw-cta"><a class="btn accent" href="/signup">Create your free store</a><span>No card needed.</span></div>
</div></section>

<section class="pricing" id="pricing" aria-labelledby="pr-h"><div class="w">
  <header class="pr-head">
    <div><h2 id="pr-h">Start free. Grow when the orders come.</h2>
    <p>Every plan includes your store, your dashboard and every theme. Prices in naira.</p></div>
    <div class="pr-toggle" role="radiogroup" aria-label="Billing period" data-bill>
      <button type="button" role="radio" aria-checked="true" data-bill-k="m">Monthly</button>
      <button type="button" role="radio" aria-checked="false" data-bill-k="y">Yearly <span>2 months free</span></button>
    </div>
  </header>
  <div class="tiers">
    <article class="tier t-free">
      <h3>Free</h3><p class="tier-for">To open your store and take your first orders.</p>
      <p class="amt"><b>₦0</b><small>forever</small></p><p class="amt-note">No card needed.</p>
      <a class="btn line" href="${owner ? '/admin' : '/signup'}">${owner ? 'Go to your store' : 'Start free'}</a>
      <ul>${FREE_FEATURES.map((f) => `<li>${esc(f)}</li>`).join('')}</ul>
    </article>
    <article class="tier t-pro">
      <div class="tier-top"><h3>Pro</h3><span class="tier-rec">Recommended</span></div><p class="tier-for">For stores that want online payments and more to sell.</p>
      <p class="amt" data-m="${naira(monthlyKobo('pro'))}" data-y="${naira(priceFor(12, 'pro'))}"><b>${naira(monthlyKobo('pro'))}</b><small data-per>a month</small></p>
      <p class="amt-note" data-m="or ${naira(priceFor(12, 'pro'))} a year" data-y="Save ${naira(monthlyKobo('pro') * 2)} on 12 months">or ${naira(priceFor(12, 'pro'))} a year</p>
      <a class="btn accent" href="${owner ? '/admin/plan' : '/signup'}">${owner ? 'Upgrade to Pro' : 'Start free, upgrade any time'}</a>
      <ul><li class="ev">Everything in Free, plus:</li>${PRO_FEATURES.map((f) => `<li>${esc(f)}</li>`).join('')}</ul>
    </article>
    <article class="tier t-biz">
      <h3>Business</h3><p class="tier-for">For brands that want their own domain and no Shop68 badge.</p>
      <p class="amt" data-m="${naira(monthlyKobo('business'))}" data-y="${naira(priceFor(12, 'business'))}"><b>${naira(monthlyKobo('business'))}</b><small data-per>a month</small></p>
      <p class="amt-note" data-m="or ${naira(priceFor(12, 'business'))} a year" data-y="Save ${naira(monthlyKobo('business') * 2)} on 12 months">or ${naira(priceFor(12, 'business'))} a year</p>
      <a class="btn line" href="${owner ? '/admin/plan' : '/signup'}">${owner ? 'Upgrade to Business' : 'Start free, upgrade any time'}</a>
      <ul><li class="ev">Everything in Pro, plus:</li>${BUSINESS_FEATURES.map((f) => `<li>${esc(f)}</li>`).join('')}</ul>
    </article>
  </div>
  <div class="pr-terms">
    <p><b>Payment fees.</b> Shop68 takes no percentage of your sales. Paystack payments go to your own Paystack account, and Paystack charges its own fees on them. Those fees are not part of your Shop68 plan.</p>
    <p><b>No automatic renewal.</b> Plans are paid in advance for 1 or 12 months on Paystack and never renew by themselves. When a plan ends, your store moves to Free and nothing you’ve added is deleted.</p>
  </div>
</div></section>

<section class="faq" id="faq" aria-labelledby="faq-h"><div class="w faq-grid">
  <header class="faq-head">
    <h2 id="faq-h">Questions</h2>
    <p>What business owners ask before they start.</p>
  </header>
  <div class="fq-list"><details class="fq"><summary>What is Shop68?</summary><p>Shop68 gives your business its own online store: one link where customers see what you sell, order or book, and pay. Behind it is a dashboard for your orders, bookings, customers and sales.</p></details><details class="fq"><summary>Who can use Shop68?</summary><p>Businesses in Nigeria that sell products (clothes, beauty, gadgets, crafts), sell food (kitchens, caterers, bakers, drinks) or offer services (salons, barbers, tailors, cleaners). You need to be 18 or older to open a store.</p></details><details class="fq"><summary>Can I start for free?</summary><p>Yes. The Free plan costs nothing and needs no card. You get your store link with up to 15 products, menu items or services, pay on delivery and bank transfer, every theme and the full dashboard. Upgrade only when you need more.</p></details><details class="fq"><summary>How do customers pay?</summary><p>You choose which ways to accept: pay on delivery (or pay at the shop for bookings), bank transfer to your account, and, with Pro, card, transfer or USSD through your own Paystack account. The money goes to you. Shop68 never holds your customers’ money.</p></details><details class="fq"><summary>Can customers pay by bank transfer or on delivery?</summary><p>Yes, both work on every plan. For a transfer, the customer sees your bank details after ordering and taps “I’ve sent the transfer”. The order then shows “Says paid” until you check your bank app and mark it paid, because only Paystack payments are confirmed automatically. Pay on delivery shows as “Pay at the shop” for bookings.</p></details><details class="fq"><summary>Can I use Shop68 for a restaurant or food business?</summary><p>Yes. Choose Food when you sign up. You get a menu with categories and photos, delivery areas with their own fees, an optional free-delivery amount, and a daily cut-off such as “order by 6pm for tomorrow”. Customers pick their delivery day at checkout.</p></details><details class="fq"><summary>Can I accept salon and service bookings?</summary><p>Yes. Choose Services and add each service with its price and how long it takes. Set your opening hours and how many customers you can serve at the same time. Customers pick a free time, and times that are full stop showing, so nobody is double-booked. With Pro you can take a deposit through Paystack.</p></details><details class="fq"><summary>Do I need a website or technical knowledge?</summary><p>No. You set everything up from your phone in about five minutes: your business, your link, your look, how you get paid and your first product. Shop68 is your website. With the Business plan you can also use your own domain.</p></details><details class="fq"><summary>Can I manage orders from my phone?</summary><p>Yes. Your dashboard works in your phone’s browser, so there is no app to install. You can add products with your camera, confirm orders, mark transfers paid and message a customer on WhatsApp from their order.</p></details><details class="fq"><summary>Can I share my store on WhatsApp and Instagram?</summary><p>Yes. Your store is a normal link, so you can put it in WhatsApp chats and your status, your Instagram bio, TikTok or anywhere else. The Share button in your dashboard opens WhatsApp with your link ready to send.</p></details><details class="fq"><summary>Can I use my own domain?</summary><p>Yes, with the Business plan. Buy a domain from any seller, point it to Shop68 with the record shown in your Settings, then message Shop68 support to switch it on. The padlock (https) is included. On other plans your store uses your Shop68 link.</p></details><details class="fq"><summary>Can I change my store’s appearance?</summary><p>Yes, at any time, on every plan. Pick one of five themes, set your button colour, and add your logo, a cover photo and a line about your business.</p></details><details class="fq"><summary>What happens when I upgrade my subscription?</summary><p>You pay for Pro or Business in your dashboard, for one month or twelve months (twelve months cost the same as ten), by card, transfer or USSD on Paystack. The plan starts as soon as Paystack confirms the payment. If you pay again before it ends, the new time is added to the time you have left.</p></details><details class="fq"><summary>Can I change my plan later?</summary><p>Yes. Start on Free and pay for Pro or Business from your dashboard whenever you’re ready. When you pay for a plan, your store switches to that plan and the new months are added to any paid time you have left. If you stop paying, your store moves back to Free when the time runs out.</p></details><details class="fq"><summary>Does Shop68 charge transaction fees?</summary><p>Shop68 does not take a percentage of your sales. Payments through Paystack go to your own Paystack account, and Paystack charges its own fees on them under its pricing. Bank transfers and pay on delivery have no Shop68 fee.</p></details><details class="fq"><summary>Can I cancel my subscription?</summary><p>There is nothing to cancel: plans never renew by themselves. When your paid time ends, your store moves back to Free. Paystack checkout and the WhatsApp assistant switch off and you can’t add more than the Free limit, but nothing you have added is deleted. Time already paid for is not refunded unless the law requires it or we made a mistake. You can delete your store and account at any time in Settings.</p></details></div>
</div></section>
</main>
${foot()}`,
  });
}

// ---------------------------------------------------------------- sign-in pages: form on one side, Shop68 at work on the other
function auth({ title, side = 'login', body }) {
  const sides = {
    login: { h: 'Welcome back.', p: 'Your orders, bookings and customers are waiting.' },
    signup: { h: 'Create your Shop68 store.', p: 'Account, business, look, payments, first product, launch. Free to start, no card needed.' },
    reset: { h: 'Let\'s get you back in.', p: 'A code by email, or a one-time link from Shop68 support.' },
  }[side];
  return page({
    title: `${title} · Shop68`, css: ['site'], bodyClass: 'auth-pg',
    body: `<div class="auth">
  <aside class="auth-side" aria-hidden="true">
    <a class="brand" href="/"><img src="/static/brand/shop68-wordmark-light.svg?v=4" alt="" width="166" height="48"></a><span class="tagline">Shop smarter. Live better.</span>
    <div class="as-copy"><h2>${sides.h}</h2><p>${sides.p}</p></div>
    <div class="as-feed">
      <div class="as-note n1"><span class="as-ic ok">₦</span><div><b>New order · ₦41,500</b><small>Paid with Paystack · Adire House</small></div></div>
      <div class="as-note n2"><span class="as-ic bk">✓</span><div><b>Booked: Knotless braids</b><small>Tomorrow, 11:30am · Glow by Ifeoma</small></div></div>
      <div class="as-note n3"><span class="as-ic wa">✉</span><div><b>“Una dey deliver to Gwarinpa?”</b><small>Answered by your assistant: Yes, ₦3,000</small></div></div>
      <p class="as-cap">Examples</p>
    </div>
    <ul class="as-points"><li>Paystack, transfer or pay on delivery</li><li>Delivery fees by area</li><li>Runs on your phone</li></ul>
  </aside>
  <main id="main" tabindex="-1" class="auth-main">
    <a class="brand auth-mobile-brand" href="/"><img src="/static/brand/shop68-wordmark-dark.svg?v=4" alt="Shop68" width="132" height="38"></a>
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
    title: 'Create your Shop68 store', side: 'signup',
    body: `<p class="step-l">Step 1 of 6</p><h1>Create your account</h1><p class="auth-sub">Next you'll tell us about your business and set up your store. About five minutes in all.</p>
${flash(error, 'err')}
<form method="post" action="/signup" class="stack">
  ${THEMES[v.theme] ? `<input type="hidden" name="theme" value="${esc(v.theme)}"><p class="flash">Your store will start in the <b>${esc(THEMES[v.theme].name)}</b> theme.</p>` : ''}
  <label>Your name <input name="name" required maxlength="60" value="${esc(v.name)}" autocomplete="name" placeholder="Funke Adeyemi" autofocus></label>
  <label>Email <input name="email" type="email" required maxlength="120" value="${esc(v.email)}" autocomplete="email" placeholder="you@example.com"><small>For new orders and password resets.</small></label>
  <label>Phone number <span class="ph-in"><span>🇳🇬 +234</span><input name="phone" required inputmode="tel" placeholder="0803 123 4567" value="${esc(v.phone)}" autocomplete="tel"></span><small>You'll log in with this.</small></label>
  <label>Password ${pw('password', 'new-password', 'minlength="8"')}<small>At least 8 characters.</small></label>
  <label class="agree"><input type="checkbox" name="agree" required ${v.agree ? 'checked' : ''}> <span>I agree to the <a href="/terms" target="_blank">Terms</a> and <a href="/privacy" target="_blank">Privacy Policy</a>.</span></label>
  <button class="btn accent block" data-create>Create account and continue</button>
</form>
<p class="auth-alt">Already have a store? <a href="/login">Log in</a></p>
<script>(function(){var g=document.querySelector('[name=agree]'),c=document.querySelector('[data-create]'),u=function(){c.disabled=!g.checked;c.title=g.checked?'':'Tick “I agree” first'};g.addEventListener('change',u);u()})()</script>`,
  });
}

export function login({ error, note, v = {} }) {
  return auth({
    title: 'Log in', side: 'login',
    body: `<h1>Log in</h1><p class="auth-sub">Use the phone number you signed up with.</p>
${flash(note)}${flash(error, 'err')}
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

/** After the password, on a new browser: the 6-digit code from the owner's email. */
export function loginCode({ email, error, note }) {
  return auth({
    title: 'Enter your code', side: 'login',
    body: `<h1>Check your email</h1><p class="auth-sub">${email ? `We sent a 6-digit code to <b>${esc(email)}</b>.` : 'We sent a 6-digit code to your email.'} It works for 10 minutes.</p>
${flash(note)}${flash(error, 'err')}
<form method="post" action="/login/code" class="stack">
  <label>6-digit code <input name="code" required inputmode="numeric" pattern="[0-9]{6}" maxlength="6" autocomplete="one-time-code" class="code-in" autofocus></label>
  <label class="agree"><input type="checkbox" name="remember" value="1" checked> Remember this browser for 30 days</label>
  <button class="btn accent block">Log in</button>
</form>
<form method="post" action="/login/code/resend" class="auth-alt"><span>No email? Check your spam folder, or </span><button class="linkish">send a new code</button></form>
<p class="auth-alt"><a href="/login">Back to log in</a></p>`,
  });
}

/** Step after creating the account: the 6-digit code that confirms the owner's email. */
export function verifyEmail({ email, error, note }) {
  return auth({
    title: 'Confirm your email', side: 'signup',
    body: `<p class="step-l">Step 1 of 6 · Confirm your email</p><h1>Check your email</h1><p class="auth-sub">We sent a 6-digit code to <b>${esc(email)}</b>. New orders, bookings and sign-in codes go to this address, so let’s make sure it’s right.</p>
${flash(note)}${flash(error, 'err')}
<form method="post" action="/signup/verify" class="stack">
  <label>6-digit code <input name="code" required inputmode="numeric" pattern="[0-9]{6}" maxlength="6" autocomplete="one-time-code" class="code-in" autofocus></label>
  <button class="btn accent block">Confirm and continue</button>
</form>
<form method="post" action="/signup/verify/resend" class="auth-alt"><span>No email? Check your spam folder, or </span><button class="linkish">send a new code</button></form>
<details class="auth-alt"><summary class="linkish">Wrong email address?</summary>
<form method="post" action="/signup/verify/email" class="stack" style="margin-top:12px;text-align:left">
  <label>Your email <input name="email" type="email" required maxlength="120" autocomplete="email" value="${esc(email)}"></label>
  <button class="btn line block">Save and send a new code</button>
</form></details>`,
  });
}

export const notFound = () => page({ title: 'Not found · Shop68', css: ['site'], body: `${top(null)}<main id="main" tabindex="-1" class="w narrow form-page"><h1>That page isn't here</h1><p>Check the link, or <a href="/">go to Shop68</a>.</p></main>` });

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
  body: `${top(null)}<main id="main" tabindex="-1" class="w legal"><h1>${title}</h1><p class="muted">Last updated ${updated}</p>
${sections.map(([h, ...ps]) => `<h2>${h}</h2>${ps.map((p) => (Array.isArray(p) ? `<ul>${p.map((li) => `<li>${li}</li>`).join('')}</ul>` : `<p>${p}</p>`)).join('')}`).join('\n')}
</main>${foot()}`,
});

export const terms = () => legal('Terms of Service', '22 December 2026', [
  ['Who we are', `Shop68 is run by ${esc(legalName())} (“Shop68”, “we”, “us”). Shop68 lets businesses in Nigeria (“store owners”) make an online store where their customers can order, book and pay. These terms are between Shop68 and store owners. By opening a store you agree to them.`],
  ['Your account', 'You must be 18 or older and give true details. Keep your password private: you are responsible for what happens in your account. Tell us at once if you think someone else has used it.'],
  ['Your store and what you sell', 'You are the seller. Your products, services, prices, delivery, refunds and the promises you make to customers are yours, not Shop68\'s. You must have the right to sell what you list and to use the photos and words you upload.',
    'You may not use Shop68 to sell or advertise:', ['anything illegal in Nigeria, including drugs, weapons, and stolen or counterfeit goods', 'adult or sexual services, gambling, or investment and “double your money” schemes', 'medicines that need a prescription, or anything that claims to cure disease', 'anything that deceives customers, such as fake reviews, fake discounts or goods you do not have'],
    'We may hide, pause or close a store that breaks these terms, puts customers at risk or gets serious complaints. Where we can, we will tell you first and give you a chance to fix it.'],
  ['Payments', 'Customers pay you directly: on delivery, by bank transfer to your account, or through your own Paystack account. Shop68 does not hold your customers\' money. Paystack\'s own terms and fees apply to payments made through Paystack. Always confirm a transfer in your bank app before you deliver: screenshots and alerts can be faked.'],
  ['Plans and billing', `The Free plan costs nothing. Pro and Business are paid in advance for one or twelve months through Paystack, at the prices on our pricing page, and start as soon as Paystack confirms the payment. Business includes everything in Pro, plus your own domain (switched on by Shop68 support once you point it to us) and no “Made with Shop68” on your store. Plans do not renew by themselves. When one ends, your store moves back to Free: Paystack checkout, deposits, the WhatsApp assistant and your own domain switch off, and you can't add more than the Free limit, but nothing you have already added is deleted. We do not refund time already paid for, unless the law requires it or we have made a mistake. We will give at least 30 days' notice of a price change, and it will not affect time you have already paid for.`],
  ['Refunds and cancellations', 'Customers buy from store owners, not from Shop68, so refunds, returns, cancellations and missed bookings are agreed between the customer and the store. Store owners should say their own policy clearly on their store. A refund of a Paystack payment is made by the store owner from their own Paystack dashboard; a refund of a bank transfer is sent back by the store owner. Shop68 cannot reverse or refund a customer\'s payment to a store.', 'For Shop68 plans, see Plans and billing below.'],
  ['The WhatsApp assistant', 'The assistant writes replies from your store\'s details and the notes you give it. It can make mistakes. You are responsible for the messages sent from your WhatsApp number, for following WhatsApp\'s and Meta\'s rules, and for checking chats it hands to you.'],
  ['Customers\' information', 'You will receive your customers\' names, phone numbers and addresses. Use them only to serve those customers, keep them safe, and follow the Nigeria Data Protection Act 2023. Do not send customers marketing they have not agreed to.'],
  ['Our service', 'We work to keep Shop68 running and safe, but we cannot promise it will never be slow, unavailable or free of errors. We may change features over time. As far as the law allows, Shop68 is not responsible for lost sales, lost profits or indirect losses, and our total responsibility to you is limited to what you paid us in the three months before the problem.'],
  ['Closing your store', `You can stop using Shop68 at any time. To delete your store and account, go to Settings, then Delete account, and confirm with your store link and password. Your store, products, photos, orders, bookings, customers and WhatsApp chats are deleted straight away and can't be recovered. Time left on a paid plan is not refunded. If you can't sign in, message us on ${contact()}.`],
  ['Changes and law', 'We may update these terms. If a change is important we will tell you in your dashboard or by email before it applies. These terms are governed by the laws of the Federal Republic of Nigeria.'],
  ['Contact', `Questions? Message us on ${contact()}.`],
]);

export const privacy = () => legal('Privacy Policy', '22 December 2026', [
  ['Summary', `Shop68 is run by ${esc(legalName())}, which is responsible for the information described here. We collect what we need to run your store and your customers\' orders, we keep it safe, and we do not sell it. This policy explains what we collect, why, and your rights under the Nigeria Data Protection Act 2023.`],
  ['Store owners: what we collect', ['your name, phone number, email address and password (stored only as a scrambled hash we cannot read)', 'your business details, products, photos, prices, opening hours and bank details for transfers', 'your Paystack and WhatsApp keys, stored encrypted', 'records of your Shop68 plan payments', 'basic technical data, such as your internet address, to keep the service secure']],
  ['Customers: what we collect', ['the name, phone number, optional email, delivery address and notes you enter when you order or book', 'what you ordered or booked and how you chose to pay', 'messages you send to a store\'s WhatsApp number, if that store uses the Shop68 assistant'],
    'When you order from a store, that store owner receives your details to serve you. The store owner is responsible for how they use them.'],
  ['Why we use it', ['to show stores, take orders and bookings, and send receipts and alerts', 'to process payments through Paystack and plan payments to Shop68', 'to reset passwords and keep accounts secure', 'to answer support messages', 'to meet legal duties, such as keeping financial records']],
  ['Who we share it with', 'Only the services we need to run Shop68, under their own security and privacy terms:', ['Paystack, for payments', 'Meta (WhatsApp), for stores that connect the assistant', 'Anthropic, which provides the AI that drafts assistant replies, for stores that switch the assistant on; for each reply it receives the store\'s details (name, address, products, prices, stock, hours, delivery areas, free booking times and the owner’s notes for the assistant) and up to the last 16 messages in that chat, not the customer\'s phone number', 'our hosting, database and email providers'],
    'Some of these providers store data outside Nigeria. We use them only with appropriate safeguards, as the Nigeria Data Protection Act allows. We share information with authorities only when the law requires it.'],
  ['How long we keep it', 'We keep account and store data while the store is open. When a store owner deletes their store in Settings, the store and its data (products, photos, orders, bookings, customers and WhatsApp chats) are removed from Shop68 straight away. Copies can remain for a short time in our database provider\'s backups until those expire. Paystack keeps its own records of payments made through it, under its own terms.'],
  ['Your rights', `You can ask to see, correct or delete your information, ask us to stop using it, or ask for a copy. Message us on ${contact()}. If you are a customer of a store, you can also contact the store directly. If you are not happy with our answer, you can complain to the Nigeria Data Protection Commission.`],
  ['Cookies', 'Store owners get a cookie that keeps them logged in, a short-lived one while they enter a sign-in code, and, if they choose, one that remembers their browser for 30 days so they are not asked for a code every time. Stores keep your cart on your own device. We do not use advertising cookies.'],
  ['Security', 'We use encrypted connections, scramble passwords, encrypt payment and WhatsApp keys, and limit who can reach our systems. No service is perfectly secure, so if we learn of a breach that affects you, we will tell you and the regulator as the law requires.'],
  ['Changes', 'If we change this policy in an important way, we will say so here and, for store owners, in the dashboard or by email.'],
]);

// ---------------------------------------------------------------- help and contact
// Only real contact details from Render (SUPPORT_WHATSAPP, SUPPORT_EMAIL). Nothing invented: no office, phone line or registration.
export const help = () => {
  const wa = supportWa(), em = supportEmail();
  const ways = [wa && `<li><a class="btn accent" href="https://wa.me/${wa}">Message us on WhatsApp</a></li>`, em && `<li><a class="btn line" href="mailto:${esc(em)}">Email ${esc(em)}</a></li>`].filter(Boolean);
  return page({
    title: 'Help and contact · Shop68', css: ['site'], desc: 'How to reach Shop68, and who to contact about an order, a booking, a payment or a refund.',
    body: `${top(null)}<main id="main" tabindex="-1" class="w legal help">
<h1>Help and contact</h1>
<p class="lead-d">Shop68 runs the online stores. Each store is run by its own business. Who to contact depends on what you need.</p>
<h2>Store owners</h2>
<p>For help with your account, your store, your plan or a payment to Shop68, contact the Shop68 team:</p>
${ways.length ? `<ul class="help-ways">${ways.join('')}</ul>` : '<p class="muted">Our support contacts are being set up. Please check back soon.</p>'}
<p>Forgot your password? <a href="/forgot">Reset it here</a>.</p>
<h2>Customers of a store</h2>
<p>Your order or booking is with the business you bought from. For delivery times, changes, cancellations, refunds or a problem with what you received, contact that business: their WhatsApp and address are on their store page and on your receipt. Keep your order or booking code handy.</p>
<p>If a store has misled you or you think it is a scam, tell us${ways.length ? ' using the details above' : ''}, with the store link and your order code. We can pause or close stores that break our <a href="/terms">terms</a>.</p>
<h2>Payments and fees</h2>
<ul>
<li>Card, bank transfer and USSD payments through Paystack go straight to the store owner's own Paystack account. Paystack processes them, and charges the store owner its own fee, shown on Paystack's pricing page. Shop68 takes no percentage of sales.</li>
<li>Bank transfers to a store's account and pay on delivery are between the customer and the store. Shop68 never holds customers' money.</li>
<li>Shop68 plans (Pro and Business) are paid to Shop68 through Paystack, in advance, and never renew by themselves.</li>
</ul>
<h2>Refunds and cancellations</h2>
<p>Refunds for orders and bookings are decided and paid by the store. Shop68 cannot reverse a payment made to a store. For Shop68 plans, we do not refund time already paid for unless the law requires it or we made a mistake. The full rules are in our <a href="/terms">terms of service</a>.</p>
<h2>Your data</h2>
<p>Store owners can delete their store and account themselves in Settings, then Delete account. To see or correct your information, or if you can't sign in, contact us as above. Our <a href="/privacy">privacy policy</a> explains what we keep and why.</p>
</main>${foot()}`,
  });
};

// ---------------------------------------------------------------- theme gallery
const SAMPLE = { adire: 'demofashion', chalk: 'demofashion', oxblood: 'demosalon', lagoon: 'demokitchen', shea: 'demokitchen' };
export function themes() {
  return page({
    title: 'Themes · Shop68', css: ['site'], js: ['site'], desc: 'Five store themes made for Nigerian businesses. See each one on a real store.',
    body: `${top(null)}<main id="main" tabindex="-1" class="themes-pg"><div class="w">
  <h1>Pick a look. Make it yours.</h1>
  <p class="lead-d">Every theme works for products, food and bookings, on phones first. Change the colours, the heading font and the top of the page after you sign up, and see it change as you edit.</p>
  <section class="tp" data-tp>
    <div class="tp-side">
      <p class="tp-l">Pick a theme</p>
      <div class="tp-themes" role="radiogroup" aria-label="Theme">${Object.entries(THEMES).map(([k, t], i) => `<button type="button" role="radio" aria-checked="${i === 0}" data-tp-theme="${k}" style="--tbg:${t.bg};--tac:${t.accent}"><i></i><span><b>${esc(t.name)}</b><small>${esc(t.note)}</small></span></button>`).join('')}</div>
      <p class="tp-l">On a</p>
      <div class="tp-stores">${[['demofashion', 'Fashion store'], ['demokitchen', 'Food store'], ['demosalon', 'Salon']].map(([s2, n], i) => `<button type="button" aria-pressed="${i === 0}" data-tp-store="${s2}">${n}</button>`).join('')}</div>
      <a class="btn accent" href="/signup?theme=adire" data-tp-use>Use Adire</a>
      <p class="tp-hint">The preview is a real store: scroll it, tap products, add to cart.</p>
    </div>
    <div class="tp-view">
      <div class="tp-browser"><div class="tp-bar"><i></i><i></i><i></i><span data-tp-url>shop68.ng/demofashion</span></div><div class="tp-frame"><iframe src="/demofashion?theme=adire&embed=1" title="Theme preview, computer" data-tp-desk></iframe></div></div>
      <div class="tp-phone"><div class="tp-frame"><iframe src="/demofashion?theme=adire&embed=1" title="Theme preview, phone" data-tp-mob></iframe></div></div>
    </div>
  </section>
  <h2 class="tp-h">All themes</h2>
  <div class="store-pick" role="tablist" aria-label="See the themes on"><span>See them on:</span>
    <button role="tab" aria-selected="true" data-sample="">Best match</button><button role="tab" aria-selected="false" data-sample="demofashion">Fashion</button><button role="tab" aria-selected="false" data-sample="demokitchen">Food</button><button role="tab" aria-selected="false" data-sample="demosalon">Salon</button>
  </div>
  <ul class="theme-grid">${Object.entries(THEMES).map(([k, t]) => `<li class="tcard">
    <div class="tframe"><iframe src="/${SAMPLE[k]}?theme=${k}&embed=1" data-theme="${k}" data-best="${SAMPLE[k]}" title="${esc(t.name)} theme preview" loading="lazy" tabindex="-1" aria-hidden="true"></iframe></div>
    <div class="tmeta"><div><h2>${esc(t.name)}</h2><p>${esc(t.note)} · ${esc(FONTS[t.font].name)}</p></div><span class="sw3"><i style="background:${t.bg}"></i><i style="background:${t.ink}"></i><i style="background:${t.accent}"></i></span></div>
    <div class="tacts"><a class="btn accent sm" href="/signup?theme=${k}">Use ${esc(t.name)}</a><a class="btn line sm" href="/${SAMPLE[k]}?theme=${k}" data-full target="_blank" rel="noopener">See it full size</a></div>
  </li>`).join('')}</ul>
  <p class="fine-c">More themes are coming, including ones made by Nigerian designers.</p>
</div></main>${foot()}`,
  });
}
