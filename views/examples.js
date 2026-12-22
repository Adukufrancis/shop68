// The examples on the home page, in one place, built from the Adire House demo store (demo.js).
// Every product, price, sale price, stock figure and delivery fee comes from the demo catalogue, and every order total
// is worked out here with the same rules as checkout. Change the demo store and the home page follows.
// These are examples: no real customer, order or payment is behind them.
import { STORES, AREAS, itemSlug } from '../demo.js';

const fashion = STORES.find((s) => s.slug === 'demofashion');

export const nf = (n) => `₦${n.toLocaleString('en-NG')}`;

export const SHOP = {
  name: fashion.name,
  slug: fashion.slug,
  link: `shop68.ng/${fashion.slug}`,
  tagline: fashion.tagline,
  hours: JSON.parse(fashion.hoursJ),
  freeFrom: fashion.free,
};

/** Products by their file name, e.g. P['indigo-two-piece'] → { name, price, was, stock, pic, ... }. */
export const P = Object.fromEntries(fashion.items.map(([name, category, price, was, stock, about]) => {
  const key = itemSlug(name);
  return [key, { key, name, category, price, was: was || 0, stock, about, pic: `/static/demo/items/${key}.jpg`,
    off: was ? Math.round((1 - price / was) * 100) : 0 }];
}));

export const AREA = Object.fromEntries(AREAS);

/** Delivery fee with the shop's free-delivery rule, as at checkout. */
export const feeFor = (area, sub) => (SHOP.freeFrom && sub >= SHOP.freeFrom ? 0 : AREA[area]);

/** The example orders. Same code = same order everywhere on the page. */
const RAW = {
  KQ5C8N: { name: 'Adaeze Okafor', short: 'Adaeze O.', lines: [['indigo-two-piece', 1], ['mini-crossbody-bag', 1]], area: 'Wuse 2', pay: 'Card · Paystack', payment: 'paid', phone: '0803 ••• 4412', address: '14 Kafe Close, Wuse 2', day: 'Tuesday' },
  KQ5C7T: { name: 'Tunde Bakare', short: 'Tunde B.', lines: [['kampala-shirt', 2]], area: 'Garki', pay: 'Pay on delivery', payment: 'unpaid' },
  KQ5C9A: { name: 'Chinedu Nwosu', short: 'Chinedu N.', lines: [['tie-dye-tote', 1]], area: 'Gwarinpa', pay: 'Bank transfer', payment: 'claimed' },
  KQ5C6R: { name: 'Chioma Obi', short: 'Chioma O.', lines: [['eleko-wrap-skirt', 1], ['indigo-palazzo', 1]], area: 'Maitama', pay: 'Bank transfer', payment: 'paid' },
};
export const O = Object.fromEntries(Object.entries(RAW).map(([code, o]) => {
  const lines = o.lines.map(([k, qty]) => ({ ...P[k], qty, sum: P[k].price * qty }));
  const sub = lines.reduce((n, l) => n + l.sum, 0), fee = feeFor(o.area, sub);
  const items = lines.map((l) => `${l.qty} × ${l.name}`).join(', ');
  return [code, { code, ...o, lines, sub, fee, total: sub + fee, items, count: lines.reduce((n, l) => n + l.qty, 0) }];
}));

/** Customers in the example dashboard: each one's spend includes the example orders shown for them. */
export const CUSTOMERS = [
  { name: 'Chioma Obi', orders: 6, spent: 94000 },
  { name: 'Tunde Bakare', orders: 3, spent: 52500 },
  { name: 'Adaeze Okafor', short: 'Adaeze O.', orders: 2, spent: 54000 },
];

/** The example dashboard: last 30 days. Average = sales ÷ orders exactly (38 × ₦13,400 = ₦509,200), as the real
 *  dashboard works it out (to the naira). The three customers above are among the 27 and their orders among the 38. */
export const DASH = { sales: 509200, orders: 38, customers: 27, newToConfirm: 3, transfersToCheck: 1 };
DASH.average = Math.round(DASH.sales / DASH.orders);
if (DASH.average * DASH.orders !== DASH.sales) throw new Error('example dashboard figures must divide exactly');
if (CUSTOMERS.reduce((a, c) => a + c.orders, 0) > DASH.orders || CUSTOMERS.reduce((a, c) => a + c.spent, 0) > DASH.sales) throw new Error('top customers exceed the dashboard totals');

/** The example store's cart in the hero: Adaeze's order before she checks out. */
export const HERO_CART = O.KQ5C8N;

// ---------------------------------------------------------------- Glow by Ifeoma (the bookings demo)
const salon = STORES.find((s) => s.slug === 'demosalon');
const [svcName, svcPrice, svcMinutes] = salon.items.find((i) => i[0] === 'Cornrows');
/** The booking example on the home page: the salon's real hours, deposit and service, its real slot length (30 min). */
export const SALON = {
  name: salon.name, slug: salon.slug, hours: JSON.parse(salon.hoursJ), capacity: salon.capacity, depositPct: salon.deposit,
  service: { name: svcName, price: svcPrice, minutes: svcMinutes }, step: 30,
  deposit: Math.round((svcPrice * salon.deposit) / 100),
};
