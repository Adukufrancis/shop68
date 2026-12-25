import pg from 'pg';

// Postgres in every environment (Neon on Render, a local server in development and tests).
export function makeDb(url = process.env.DATABASE_URL) {
  if (!url) throw new Error('Set DATABASE_URL to a Postgres connection string.');
  const ssl = /sslmode=require|neon\.tech/.test(url) ? { rejectUnauthorized: false } : undefined;
  const pool = new pg.Pool({ connectionString: url, ssl, max: 10 });
  const q = async (sql, args = []) => (await pool.query(sql, args)).rows;
  const one = async (sql, args = []) => (await pool.query(sql, args)).rows[0] || null;
  /** Run fn(client) in one transaction. */
  async function tx(fn) {
    const c = await pool.connect();
    try {
      await c.query('BEGIN');
      const out = await fn({ q: async (s, a = []) => (await c.query(s, a)).rows, one: async (s, a = []) => (await c.query(s, a)).rows[0] || null });
      await c.query('COMMIT');
      return out;
    } catch (e) { await c.query('ROLLBACK').catch(() => {}); throw e; } finally { c.release(); }
  }
  return { pool, q, one, tx, migrate: () => pool.query(SCHEMA), close: () => pool.end() };
}

const SCHEMA = `
CREATE TABLE IF NOT EXISTS owners (
  id SERIAL PRIMARY KEY,
  phone TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  pass_hash TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS businesses (
  id SERIAL PRIMARY KEY,
  owner_id INT UNIQUE NOT NULL REFERENCES owners(id) ON DELETE CASCADE,
  slug TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  -- bookings: services and time slots. food: a menu, delivery days and a cut-off. products: goods with stock.
  mode TEXT NOT NULL CHECK (mode IN ('bookings', 'food', 'products')),
  tagline TEXT NOT NULL DEFAULT '',
  headline TEXT NOT NULL DEFAULT '',
  about TEXT NOT NULL DEFAULT '',
  whatsapp TEXT NOT NULL DEFAULT '',
  address TEXT NOT NULL DEFAULT '',
  -- Look: a theme, optional colour changes, a heading font and the top-of-page layout.
  theme TEXT NOT NULL DEFAULT 'adire',
  c_bg TEXT NOT NULL DEFAULT '',
  c_ink TEXT NOT NULL DEFAULT '',
  c_accent TEXT NOT NULL DEFAULT '',
  font TEXT NOT NULL DEFAULT '',
  hero TEXT NOT NULL DEFAULT 'photo' CHECK (hero IN ('photo', 'split', 'type')),
  cover_id INT,
  logo_id INT,
  -- One entry per weekday, Sunday first: {"open":"09:00","close":"18:00"} or null when closed.
  hours JSONB NOT NULL DEFAULT '[null,{"open":"09:00","close":"18:00"},{"open":"09:00","close":"18:00"},{"open":"09:00","close":"18:00"},{"open":"09:00","close":"18:00"},{"open":"09:00","close":"18:00"},{"open":"10:00","close":"16:00"}]',
  slot_minutes INT NOT NULL DEFAULT 30,
  capacity INT NOT NULL DEFAULT 1,
  order_cutoff TEXT NOT NULL DEFAULT '18:00',
  -- Payments the business accepts.
  pay_delivery BOOLEAN NOT NULL DEFAULT true,   -- cash or transfer when the order arrives / at the shop
  pay_transfer BOOLEAN NOT NULL DEFAULT false,  -- transfer first to the account below; owner confirms
  pay_online BOOLEAN NOT NULL DEFAULT false,    -- Paystack, with the business's own keys
  deposit_pct INT NOT NULL DEFAULT 0 CHECK (deposit_pct BETWEEN 0 AND 100), -- bookings: share paid when booking
  bank_name TEXT NOT NULL DEFAULT '',
  bank_account_name TEXT NOT NULL DEFAULT '',
  bank_account_no TEXT NOT NULL DEFAULT '',
  paystack_public TEXT NOT NULL DEFAULT '',
  paystack_secret_enc TEXT NOT NULL DEFAULT '',
  published BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS photos (
  id SERIAL PRIMARY KEY,
  business_id INT NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  mime TEXT NOT NULL,
  data BYTEA NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS services (
  id SERIAL PRIMARY KEY,
  business_id INT NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  price_kobo INT NOT NULL CHECK (price_kobo >= 0),
  minutes INT NOT NULL CHECK (minutes BETWEEN 5 AND 600),
  photo_id INT,
  active BOOLEAN NOT NULL DEFAULT true
);
CREATE TABLE IF NOT EXISTS bookings (
  id SERIAL PRIMARY KEY,
  business_id INT NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  service_id INT REFERENCES services(id) ON DELETE SET NULL,
  service_name TEXT NOT NULL,
  price_kobo INT NOT NULL,
  deposit_kobo INT NOT NULL DEFAULT 0,
  starts_at TIMESTAMPTZ NOT NULL,
  ends_at TIMESTAMPTZ NOT NULL,
  customer_name TEXT NOT NULL,
  customer_phone TEXT NOT NULL,
  customer_email TEXT NOT NULL DEFAULT '',
  note TEXT NOT NULL DEFAULT '',
  code TEXT UNIQUE NOT NULL,
  status TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('awaiting_payment', 'new', 'confirmed', 'done', 'cancelled')),
  payment TEXT NOT NULL DEFAULT 'unpaid' CHECK (payment IN ('unpaid', 'paid', 'deposit_paid', 'failed')),
  pay_ref TEXT UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS bookings_business_time ON bookings (business_id, starts_at);
CREATE TABLE IF NOT EXISTS items (
  id SERIAL PRIMARY KEY,
  business_id INT NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  category TEXT NOT NULL DEFAULT '',
  price_kobo INT NOT NULL CHECK (price_kobo >= 0),
  compare_kobo INT,                         -- "was" price, shown crossed out
  stock INT CHECK (stock >= 0),             -- null: no limit
  photos INT[] NOT NULL DEFAULT '{}',
  available BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS delivery_areas (
  id SERIAL PRIMARY KEY,
  business_id INT NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  fee_kobo INT NOT NULL CHECK (fee_kobo >= 0)
);
CREATE TABLE IF NOT EXISTS orders (
  id SERIAL PRIMARY KEY,
  business_id INT NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  items JSONB NOT NULL,                     -- [{item_id, name, price_kobo, qty}] as sold
  subtotal_kobo INT NOT NULL,
  delivery_kobo INT NOT NULL,
  total_kobo INT NOT NULL,
  area_name TEXT NOT NULL DEFAULT '',
  address TEXT NOT NULL DEFAULT '',
  deliver_on DATE,                          -- food only
  customer_name TEXT NOT NULL,
  customer_phone TEXT NOT NULL,
  customer_email TEXT NOT NULL DEFAULT '',
  note TEXT NOT NULL DEFAULT '',
  code TEXT UNIQUE NOT NULL,
  status TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('awaiting_payment', 'new', 'confirmed', 'done', 'cancelled')),
  pay_method TEXT NOT NULL DEFAULT 'delivery' CHECK (pay_method IN ('delivery', 'transfer', 'online')),
  payment TEXT NOT NULL DEFAULT 'unpaid' CHECK (payment IN ('unpaid', 'claimed', 'paid', 'failed')),
  pay_ref TEXT UNIQUE,
  stock_back BOOLEAN NOT NULL DEFAULT false, -- stock already returned (cancelled or payment abandoned)
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS orders_business_created ON orders (business_id, created_at);
-- WhatsApp assistant
ALTER TABLE businesses ADD COLUMN IF NOT EXISTS wa_phone_id TEXT NOT NULL DEFAULT '';
ALTER TABLE businesses ADD COLUMN IF NOT EXISTS wa_number TEXT NOT NULL DEFAULT '';
ALTER TABLE businesses ADD COLUMN IF NOT EXISTS wa_token_enc TEXT NOT NULL DEFAULT '';
ALTER TABLE businesses ADD COLUMN IF NOT EXISTS ai_on BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE businesses ADD COLUMN IF NOT EXISTS ai_notes TEXT NOT NULL DEFAULT '';
CREATE UNIQUE INDEX IF NOT EXISTS businesses_wa_phone ON businesses (wa_phone_id) WHERE wa_phone_id <> '';
CREATE TABLE IF NOT EXISTS wa_chats (
  id SERIAL PRIMARY KEY,
  business_id INT NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  customer_phone TEXT NOT NULL,
  customer_name TEXT NOT NULL DEFAULT '',
  mode TEXT NOT NULL DEFAULT 'bot' CHECK (mode IN ('bot', 'owner')),  -- owner: the assistant stays quiet
  needs_owner BOOLEAN NOT NULL DEFAULT false,
  last_in TIMESTAMPTZ,                          -- WhatsApp allows free-form replies for 24 hours after this
  last_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (business_id, customer_phone)
);
CREATE TABLE IF NOT EXISTS wa_messages (
  id SERIAL PRIMARY KEY,
  chat_id INT NOT NULL REFERENCES wa_chats(id) ON DELETE CASCADE,
  author TEXT NOT NULL CHECK (author IN ('customer', 'assistant', 'owner')),
  body TEXT NOT NULL,
  wa_id TEXT UNIQUE,                            -- WhatsApp's message id, so a repeated webhook is ignored
  at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS wa_messages_chat ON wa_messages (chat_id, at);
-- Accounts: email for resets and alerts; session_v changes on a password reset, signing out every old session.
ALTER TABLE owners ADD COLUMN IF NOT EXISTS email TEXT NOT NULL DEFAULT '';
ALTER TABLE owners ADD COLUMN IF NOT EXISTS alerts BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE owners ADD COLUMN IF NOT EXISTS session_v INT NOT NULL DEFAULT 0;
ALTER TABLE owners ADD COLUMN IF NOT EXISTS email_verified BOOLEAN NOT NULL DEFAULT false;
CREATE TABLE IF NOT EXISTS resets (
  id SERIAL PRIMARY KEY,
  owner_id INT NOT NULL REFERENCES owners(id) ON DELETE CASCADE,
  token_hash TEXT UNIQUE NOT NULL,              -- a 6-digit emailed code, or a long link made by Shop68 support
  expires_at TIMESTAMPTZ NOT NULL,
  tries INT NOT NULL DEFAULT 0,
  used BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
-- Plans and the Shop68 team's controls
ALTER TABLE businesses ADD COLUMN IF NOT EXISTS plan TEXT NOT NULL DEFAULT 'free';
ALTER TABLE businesses ADD COLUMN IF NOT EXISTS plan_until TIMESTAMPTZ;
ALTER TABLE businesses ADD COLUMN IF NOT EXISTS suspended BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE businesses ADD COLUMN IF NOT EXISTS free_delivery_kobo INT;
ALTER TABLE businesses ADD COLUMN IF NOT EXISTS domain TEXT NOT NULL DEFAULT '';          -- Business plan: the owner's own domain
CREATE UNIQUE INDEX IF NOT EXISTS businesses_domain ON businesses (domain) WHERE domain <> '';
ALTER TABLE businesses ADD COLUMN IF NOT EXISTS demo BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE businesses ADD COLUMN IF NOT EXISTS demo_v INT NOT NULL DEFAULT 0;      -- Shop68's example stores: browse, no real orders
ALTER TABLE businesses ADD COLUMN IF NOT EXISTS onboarded BOOLEAN NOT NULL DEFAULT true;  -- new stores start false and get the set-up guide   -- orders from this subtotal deliver free; null: never
CREATE TABLE IF NOT EXISTS plan_payments (
  id SERIAL PRIMARY KEY,
  business_id INT NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  ref TEXT UNIQUE NOT NULL,
  months INT NOT NULL,
  amount_kobo INT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'paid')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  paid_at TIMESTAMPTZ
);
ALTER TABLE plan_payments ADD COLUMN IF NOT EXISTS plan TEXT NOT NULL DEFAULT 'pro';
-- Sign-in codes: after the password, a 6-digit code by email on a browser the owner hasn't used before.
CREATE TABLE IF NOT EXISTS login_codes (
  id SERIAL PRIMARY KEY,
  owner_id INT NOT NULL REFERENCES owners(id) ON DELETE CASCADE,
  code_hash TEXT NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  tries INT NOT NULL DEFAULT 0,
  sends INT NOT NULL DEFAULT 1,
  sent_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  used BOOLEAN NOT NULL DEFAULT false
);
-- Browsers that passed a sign-in code, remembered for 30 days (only a hash of the cookie is kept).
CREATE TABLE IF NOT EXISTS trusted_devices (
  id SERIAL PRIMARY KEY,
  owner_id INT NOT NULL REFERENCES owners(id) ON DELETE CASCADE,
  token_hash TEXT UNIQUE NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS trusted_devices_owner ON trusted_devices (owner_id);
ALTER TABLE orders ADD COLUMN IF NOT EXISTS source TEXT NOT NULL DEFAULT '';     -- where the customer came from: Instagram, WhatsApp, TikTok...
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS source TEXT NOT NULL DEFAULT '';
ALTER TABLE businesses ADD COLUMN IF NOT EXISTS showcase TEXT NOT NULL DEFAULT 'grid';   -- Business plan shop layouts: 'grid' or 'rail' (clothing rail)
ALTER TABLE login_codes ADD COLUMN IF NOT EXISTS purpose TEXT NOT NULL DEFAULT 'login';   -- 'login', or 'verify' (confirming the email at sign-up)
`;
