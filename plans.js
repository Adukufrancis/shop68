// Shop68's own plans. Free gets a working store; Pro adds what costs us money or brings the owner more sales.
export const FREE_LIMIT = 15;   // products, menu items or services on the free plan

/** Monthly price in kobo. Set PRO_PRICE_NAIRA in Render to change it without a code change. */
export const proPriceKobo = () => (parseInt(process.env.PRO_PRICE_NAIRA, 10) || 5000) * 100;
/** A year costs ten months. */
export const priceFor = (months) => (months === 12 ? proPriceKobo() * 10 : proPriceKobo() * months);

export const isPro = (b, now = new Date()) => b.plan === 'pro' && Boolean(b.plan_until) && new Date(b.plan_until) > now;
export const daysLeft = (b, now = new Date()) => (isPro(b, now) ? Math.ceil((new Date(b.plan_until) - now) / 86400000) : 0);

export const PRO_FEATURES = [
  'Card, transfer and USSD payments with Paystack, marked paid automatically',
  'The WhatsApp assistant that answers customers day and night',
  'Unlimited products, menu items or services',
  'Deposits for bookings, so no-shows cost them, not you',
];
export const FREE_FEATURES = [
  `Your own store link with up to ${FREE_LIMIT} products, menu items or services`,
  'Pay on delivery and bank transfer',
  'Every theme, your colours and your logo',
  'Orders, bookings, customers and sales in one dashboard',
  'An email the moment a new order or booking comes in',
];
