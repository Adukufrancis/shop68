import crypto from 'node:crypto';
import fs from 'node:fs';
import * as L from './lib.js';

// Shop68's three example stores. Visitors browse them, fill a cart and try checkout; no order is ever saved.
// They are made once, when the server starts, with drawn pattern pictures (no photos of real people or brands).

const W = 800, H = 1000;
const rnd = (seed) => { let x = seed; return () => (x = (x * 16807) % 2147483647) / 2147483647; };

/** A tie-dye / adire style picture as SVG, from a seed and two colours. */
function adire(seed, a, b, kind) {
  const r = rnd(seed * 7919 + 13);
  const bg = `<rect width="${W}" height="${H}" fill="${b}"/>`;
  if (kind === 'stripes') {
    const lines = Array.from({ length: 14 }, (_, i) => `<rect x="${i * 70 - 200}" y="-200" width="${18 + r() * 34}" height="${H + 400}" fill="${i % 3 ? a : '#f2efe8'}" opacity="${0.75 + r() * 0.25}"/>`).join('');
    return `${bg}<g transform="rotate(${-18 - r() * 12} ${W / 2} ${H / 2})">${lines}</g>`;
  }
  if (kind === 'dots') {
    let d = '';
    for (let y = 30; y < H; y += 56) for (let x = (y / 56) % 2 ? 58 : 30; x < W; x += 56) d += `<circle cx="${x}" cy="${y}" r="${9 + r() * 5}" fill="${a}"/>`;
    return bg + d;
  }
  if (kind === 'rings') {
    const cx = 250 + r() * 300, cy = 300 + r() * 400;
    const rings = Array.from({ length: 22 }, (_, i) => `<circle cx="${cx}" cy="${cy}" r="${(22 - i) * 46}" fill="${i % 2 ? b : a}"/>`).join('');
    return `${rings}<circle cx="${cx}" cy="${cy}" r="30" fill="#f2efe8"/>`;
  }
  // folds: wavy bands like folded-cloth tie-dye
  const bands = Array.from({ length: 12 }, (_, i) => {
    const y = i * 90, amp = 30 + r() * 40;
    return `<path d="M0 ${y} Q ${W / 4} ${y - amp} ${W / 2} ${y} T ${W} ${y} V ${y + 45} Q ${W * 0.75} ${y + 45 + amp} ${W / 2} ${y + 45} T 0 ${y + 45} Z" fill="${a}" opacity="${0.7 + r() * 0.3}"/>`;
  }).join('');
  return bg + bands;
}

/** A plate of food from above, drawn simply. */
function plate(seed, food, side, bg) {
  const r = rnd(seed * 104729 + 7);
  const bits = Array.from({ length: 26 }, () => `<circle cx="${400 + (r() - 0.5) * 300}" cy="${500 + (r() - 0.5) * 300}" r="${6 + r() * 14}" fill="${food}" opacity="${0.55 + r() * 0.45}"/>`).join('');
  return `<rect width="${W}" height="${H}" fill="${bg}"/><circle cx="400" cy="500" r="330" fill="#000" opacity=".12" transform="translate(14 18)"/>
<circle cx="400" cy="500" r="330" fill="#fbfaf6"/><circle cx="400" cy="500" r="270" fill="#f1eee6"/>
<ellipse cx="370" cy="490" rx="180" ry="160" fill="${food}"/>${bits}
<ellipse cx="${520 + r() * 30}" cy="${600 + r() * 30}" rx="95" ry="70" fill="${side}"/>
<path d="M300 380 q 20 -30 50 0" stroke="#2f7d32" stroke-width="10" fill="none" stroke-linecap="round"/>`;
}

/** A salon picture: a simple head with braids, drawn. */
function hair(seed, hairC, bg) {
  const r = rnd(seed * 31337 + 3);
  const braids = Array.from({ length: 16 }, (_, i) => {
    const x = 260 + i * 19, len = 420 + r() * 120;
    return `<path d="M${x} 330 C ${x - 20} ${450} ${x + 20} ${550} ${x - 10 + r() * 20} ${330 + len}" stroke="${hairC}" stroke-width="15" fill="none" stroke-linecap="round"/>`;
  }).join('');
  return `<rect width="${W}" height="${H}" fill="${bg}"/><circle cx="400" cy="300" r="170" fill="${hairC}"/>${braids}
<ellipse cx="400" cy="360" rx="120" ry="140" fill="#8a5a3c"/><rect x="355" y="480" width="90" height="90" fill="#8a5a3c"/>
<path d="M200 1000 C 220 700 580 700 600 1000 Z" fill="#f2efe8" opacity=".9"/>`;
}
const svg = (inner) => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">${inner}</svg>`);

const hours = (o, c, sat = ['10:00', '16:00'], sun = null) => JSON.stringify([sun, ...Array(5).fill({ open: o, close: c }), sat ? { open: sat[0], close: sat[1] } : null]);
// Kept in step with the examples on the home page (e.g. Gwarinpa ₦3,000). Change both together.
export const AREAS = [['Wuse 2', 1500], ['Garki', 1500], ['Maitama', 2000], ['Gwarinpa', 3000], ['Lugbe', 3000], ['Kubwa', 3500]];
/** Raise this when the demo content changes: older demo stores are rebuilt on the next start. */
export const DEMO_VERSION = 4;

export const STORES = [
  {
    slug: 'demofashion', name: 'Adire House', mode: 'products', theme: 'adire', hero: 'photo', free: 50000,
    headline: 'Wear the indigo.', tagline: 'Hand-dyed adire from Abeokuta, made into everyday clothes. Delivered across Abuja.',
    about: 'Every piece is dyed by hand with indigo and cassava paste, so no two are the same. This is a demo store made by Shop68 to show what yours could look like.',
    address: 'Shop 7, Banex Plaza, Wuse 2, Abuja', hoursJ: hours('09:00', '18:00'), cover: ['folds', '#1d3f8f', '#c9d3e6'],
    items: [
      ['Indigo two-piece', 'Sets', 32000, 40000, 3, 'Cotton top and wide trousers. Sizes 8 to 16.', ['rings', '#1d3f8f', '#e6ecf7'], ['folds', '#1d3f8f', '#e6ecf7']],
      ['Night-sky kaftan', 'Kaftans', 27000, null, null, 'Loose, long and light. One size fits most.', ['rings', '#7a1f2b', '#f3d3d8']],
      ['Kampala shirt', 'Shirts', 14000, null, null, 'Short sleeves, real buttons, made to be worn out.', ['stripes', '#c25a1c', '#1a1a1a']],
      ['Tie-dye tote', 'Bags', 9500, 12000, null, 'Big enough for a laptop and lunch.', ['stripes', '#2a6fd6', '#dfe8f5']],
      ['Eleko wrap skirt', 'Skirts', 11000, null, null, 'Ties at the side, fits sizes 8 to 18.', ['dots', '#f2efe8', '#1d3f8f']],
      ['Leaf adire scarf', 'Bags', 6500, null, 0, 'Soft cotton scarf with the leaf pattern.', ['rings', '#4f5d4f', '#c7cec6']],
      ['Sunset buba set', 'Sets', 35000, null, 2, 'Top and wrapper in orange and indigo.', ['folds', '#d0641e', '#f7dfc8'], ['stripes', '#d0641e', '#1d3f8f']],
      ['Oxblood shirt', 'Shirts', 15500, 18000, null, 'Long sleeves, deep red, hand-dyed.', ['folds', '#6b1420', '#e9c7cc']],
      ['Mini crossbody bag', 'Bags', 8000, null, null, 'For your phone, keys and a lipstick.', ['dots', '#1d3f8f', '#f4c95d']],
      ['Indigo palazzo', 'Skirts', 13000, null, null, 'Wide-leg trousers that move with you.', ['stripes', '#1d3f8f', '#e6ecf7']],
    ],
  },
  {
    slug: 'demokitchen', name: 'Mama T Kitchen', mode: 'food', theme: 'lagoon', hero: 'split', free: 25000,
    headline: 'Sunday rice, any day.', tagline: 'Home-style Nigerian food, cooked fresh and delivered warm. Order by 6pm for tomorrow.',
    about: 'Big pots, real pepper and generous portions. This is a demo store made by Shop68 to show how a food business can take orders.',
    address: '14 Aminu Kano Crescent, Wuse 2, Abuja', hoursJ: hours('08:00', '20:00', ['09:00', '18:00'], { open: '12:00', close: '18:00' }), cover: ['plate', '#d9541e', '#7a9a3a', '#0f3b3a'],
    items: [
      ['Jollof rice and chicken', 'Rice', 3500, null, null, 'Party jollof, fried chicken and plantain.', ['plate', '#d9541e', '#e8b13a', '#0f3b3a']],
      ['Ofada rice and ayamase', 'Rice', 4500, null, null, 'Local rice with green pepper sauce.', ['plate', '#c2a477', '#3f6b2a', '#0f3b3a']],
      ['Egusi and pounded yam', 'Soups', 5000, null, null, 'Melon soup with beef and stockfish.', ['plate', '#d8b23c', '#f3eee0', '#0f3b3a']],
      ['Goat meat pepper soup', 'Soups', 4000, null, null, 'Hot, peppery and good for the soul.', ['plate', '#8a3b1c', '#d9541e', '#0f3b3a']],
      ['Moi moi', 'Sides', 800, null, null, 'Steamed bean pudding with egg and fish.', ['plate', '#d98b3a', '#f3eee0', '#0f3b3a']],
      ['Fried plantain', 'Sides', 1000, null, null, 'Sweet, ripe and golden.', ['plate', '#e8a93a', '#c86a1c', '#0f3b3a']],
      ['Small chops tray', 'Party', 12000, 15000, null, 'Puff-puff, samosa, spring rolls and gizzard for 10.', ['plate', '#c8862e', '#8a3b1c', '#0f3b3a']],
      ['Chapman', 'Drinks', 1500, null, null, 'The classic, with cucumber and orange.', ['plate', '#b3202e', '#e8a93a', '#0f3b3a']],
    ],
  },
  {
    slug: 'demosalon', name: 'Glow by Ifeoma', mode: 'bookings', theme: 'oxblood', hero: 'split',
    headline: 'Braids that last.', tagline: 'Knotless, locs and wigs in Garki. Book your chair in a minute.',
    about: 'Three chairs, ten years and a lot of patience. Up to three clients at a time, so book ahead on Saturdays. This is a demo store made by Shop68 to show how bookings work.',
    address: '22 Ahmadu Bello Way, Garki, Abuja', hoursJ: hours('09:00', '19:00', ['09:00', '19:00']), cover: ['hair', '#1b1210', '#e8b9a0'], capacity: 3, deposit: 20,
    items: [
      ['Knotless braids (medium)', 18000, 240, 'Hair included. Wash and blow-dry before we start.', ['hair', '#1b1210', '#f1c9b3']],
      ['Cornrows', 6000, 90, 'Straight back or simple designs.', ['hair', '#2a1a12', '#d8a58c']],
      ['Soft locs', 25000, 300, 'Lightweight, ready in one sitting.', ['hair', '#3a2216', '#efd0bd']],
      ['Wig install and styling', 12000, 120, 'Bring your wig, we customise the lace.', ['hair', '#121212', '#e3b6a4']],
      ['Silk press', 8000, 90, 'Wash, treat and press for natural hair.', ['hair', '#24150e', '#f0d4c4']],
      ['Kids braids', 7000, 120, 'For ages 4 to 12, with beads if they want.', ['hair', '#2a1a12', '#cfe3f0']],
    ],
  },
];

export const DEMO_SLUGS = STORES.map((s) => s.slug);

/** Adire House products have photos of their cloth (public/demo/items/<name>.jpg, a second view as <name>-2.jpg).
 * The home page shows the same files, so a product looks the same everywhere. */
export const itemSlug = (name) => name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const ITEM_DIR = new URL('./public/demo/items/', import.meta.url);
const itemPhotos = (name) => [itemSlug(name), `${itemSlug(name)}-2`].map((f) => new URL(`${f}.jpg`, ITEM_DIR)).filter((u) => fs.existsSync(u)).map((u) => fs.readFileSync(u));

export function picture(spec, seed) {
  const [kind, a, b, c] = spec;
  if (kind === 'plate') return svg(plate(seed, a, b, c));
  if (kind === 'hair') return svg(hair(seed, a, b));
  return svg(adire(seed, a, b, kind));
}

/** Make any example store that doesn't exist yet. Safe to run on every start. */
export async function ensureDemos(db) {
  for (const [n, s] of STORES.entries()) {
    const have = await db.one('SELECT id, demo, demo_v FROM businesses WHERE slug = $1', [s.slug]);
    if (have && (!have.demo || have.demo_v === DEMO_VERSION)) continue;   // up to date (or a real store already has the link)
    if (have) await db.q('DELETE FROM businesses WHERE id = $1', [have.id]);
    await db.tx(async (t) => {
      const o = await t.one(`INSERT INTO owners (phone, name, pass_hash) VALUES ($1, 'Shop68 demo', $2) ON CONFLICT (phone) DO UPDATE SET name = owners.name RETURNING id`,
        [`demo${n + 1}`, L.hashPassword(crypto.randomBytes(24).toString('hex'))]);
      // Demo stores show every feature, Paystack and deposits included. Checkout in a demo never reaches Paystack.
      const b = await t.one(`INSERT INTO businesses (owner_id, slug, name, mode, theme, hero, headline, tagline, about, address, hours, free_delivery_kobo, capacity, pay_delivery, pay_transfer, bank_name, bank_account_name, bank_account_no, demo, onboarded,
          plan, plan_until, pay_online, paystack_public, paystack_secret_enc, deposit_pct, demo_v)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,true,true,'Demo Bank',$3,'0000000000',true,true,'pro','2100-01-01',true,'pk_test_demo','demo',$14,$15) RETURNING id`,
      [o.id, s.slug, s.name, s.mode, s.theme, s.hero, s.headline, s.tagline, s.about, s.address, s.hoursJ, s.free ? s.free * 100 : null, s.capacity || 1, s.deposit || 0, DEMO_VERSION]);
      const pic = async (spec, seed) => (await t.one("INSERT INTO photos (business_id, mime, data) VALUES ($1, 'image/svg+xml', $2) RETURNING id", [b.id, picture(spec, seed)])).id;
      await t.q('UPDATE businesses SET cover_id = $2 WHERE id = $1', [b.id, await pic(s.cover, 999 + n)]);
      for (const [i, it] of s.items.entries()) {
        if (s.mode === 'bookings') {
          const [name, price, minutes, description, spec] = it;
          await t.q('INSERT INTO services (business_id, name, description, price_kobo, minutes, photo_id) VALUES ($1,$2,$3,$4,$5,$6)', [b.id, name, description, price * 100, minutes, await pic(spec, i + 1)]);
        } else {
          const [name, category, price, compare, stock, description, ...specs] = it;
          const photos = [];
          const real = s.slug === 'demofashion' ? itemPhotos(name) : [];
          if (real.length) for (const data of real) photos.push((await t.one("INSERT INTO photos (business_id, mime, data) VALUES ($1, 'image/jpeg', $2) RETURNING id", [b.id, data])).id);
          else for (const [k, sp] of specs.entries()) photos.push(await pic(sp, i * 10 + k + 1));
          await t.q('INSERT INTO items (business_id, name, category, price_kobo, compare_kobo, stock, description, photos) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)',
            [b.id, name, category, price * 100, compare ? compare * 100 : null, stock, description, photos]);
        }
      }
      if (s.mode !== 'bookings') for (const [name, fee] of AREAS) await t.q('INSERT INTO delivery_areas (business_id, name, fee_kobo) VALUES ($1,$2,$3)', [b.id, name, fee * 100]);
    });
  }
}
