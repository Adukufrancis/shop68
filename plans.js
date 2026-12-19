// Shop68's own plans. Free gets a working store; Pro adds what costs us money or brings the owner more sales;
// Business adds the owner's own domain and their brand only.
export const FREE_LIMIT = 15;   // products, menu items or services on the free plan

const naira = (env, dflt) => (parseInt(process.env[env], 10) || dflt) * 100;
/** Monthly prices in kobo. Change them in Render (PRO_PRICE_NAIRA, BUSINESS_PRICE_NAIRA) without a code change. */
export const proPriceKobo = () => naira('PRO_PRICE_NAIRA', 5000);
export const businessPriceKobo = () => naira('BUSINESS_PRICE_NAIRA', 15000);
export const monthlyKobo = (tier = 'pro') => (tier === 'business' ? businessPriceKobo() : proPriceKobo());
/** A year costs ten months. */
export const priceFor = (months, tier = 'pro') => monthlyKobo(tier) * (months === 12 ? 10 : months);

const paidUp = (b, now) => Boolean(b.plan_until) && new Date(b.plan_until) > now;
/** Pro features: on for Pro and Business. */
export const isPro = (b, now = new Date()) => (b.plan === 'pro' || b.plan === 'business') && paidUp(b, now);
export const isBusiness = (b, now = new Date()) => b.plan === 'business' && paidUp(b, now);
export const planName = (b, now = new Date()) => (isBusiness(b, now) ? 'Business' : isPro(b, now) ? 'Pro' : 'Free');
export const daysLeft = (b, now = new Date()) => (isPro(b, now) ? Math.ceil((new Date(b.plan_until) - now) / 86400000) : 0);

export const FREE_FEATURES = [
  `Your own store link with up to ${FREE_LIMIT} products, menu items or services`,
  'Pay on delivery and bank transfer',
  'Every theme, your colours and your logo',
  'Orders, bookings, customers and sales in one dashboard',
  'An email the moment a new order or booking comes in',
];
export const PRO_FEATURES = [
  'Card, transfer and USSD payments with Paystack, marked paid automatically',
  'The WhatsApp assistant that answers customers day and night',
  'Unlimited products, menu items or services',
  'Deposits for bookings, so no-shows cost them, not you',
];
export const BUSINESS_FEATURES = [
  'Your own domain, like adirehouse.com.ng, with the padlock included',
  'Your brand only: no “Made with Shop68” on your store',
  'Priority help on WhatsApp from the Shop68 team',
];
