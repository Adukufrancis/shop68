# Shop68

An online store builder for Nigerian businesses, run from a phone. Three kinds of store:

- **Products** (clothes, beauty, gadgets): categories, up to 5 photos each, stock that counts down
  (and comes back when an order is cancelled), sale prices, a cart and checkout.
- **Food** (caterers, kitchens): a menu, delivery areas and fees, a daily cut-off ("order by 6pm for tomorrow").
- **Bookings** (salons, barbers, tailors): services with length and price, opening hours, how many customers
  at once. Customers only see free times; nobody is double-booked; optional deposit paid online.

**Payments:** pay on delivery, bank transfer (customer taps "I've sent the transfer", owner checks and marks paid),
or Paystack with the business's own keys (secret key encrypted at rest). Paystack payments are verified with
Paystack before an order counts as paid, and Paystack webhooks must be signed. Unpaid online orders and
bookings release their stock or time after 30 minutes.

**Admin (Shopify-style):** Home with sales for 30 days, a 14-day chart, what needs attention and setup steps;
Orders or Bookings; Products / Menu / Services; Customers with what each has spent; Online store editor
(5 themes, each two base colours plus one accent; colours, heading font, top-of-page layout, cover and logo)
with a live preview; Payments; Settings.

Stack: Node 20+, Express 5, Postgres (`pg`). Pages are rendered on the server and stay light on slow data;
small scripts handle the cart, photo uploads (shrunk on the phone first) and the store editor's live preview.
Fonts (Open Font Licence) are served from `public/fonts`.

**WhatsApp assistant:** each store can connect its WhatsApp Business number (Meta's WhatsApp Cloud API).
The assistant answers customers from the store's own data only (prices, stock, delivery fees, hours, free booking
times, plus the owner's notes), in English or Pidgin, and hands the chat to the owner for bargaining, complaints or
anything it doesn't know. Owners read every chat, take over or hand back, and reply from Shop68. A test chat lets them
try it before connecting. Messages from WhatsApp must be signed by Meta; access tokens are encrypted at rest; each
customer is limited to 20 assistant replies an hour.

## Run it on your computer

1. Have Postgres running and create a database (`createdb shop68`), or use a free Neon database.
2. `cp .env.example .env` and fill in `DATABASE_URL` and `SESSION_SECRET`.
3. `npm install`
4. `node --env-file=.env server.js`, then open http://localhost:3000

Tables are created automatically the first time it starts.

## Tests

```bash
createdb shop68_test
TEST_DATABASE_URL=postgres://you@localhost/shop68_test npm test
```

The tests wipe that test database each run, so never point them at the real one.

## Launch settings (Render → Environment)

| Key | What it does |
|---|---|
| `HQ_PHONES` | Phone numbers that can open `/hq`, the Shop68 team page (all stores, pause a store, give Pro, password reset links). Comma-separated. |
| `HQ_EMAILS` | The team's emails, comma-separated. Set this: phone numbers aren't proven at sign-up, so with it `/hq` also needs one of these emails, confirmed. |
| `SUPPORT_WHATSAPP`, `SUPPORT_EMAIL` | Shown on the footer, Terms, Privacy and "forgot password" pages. |
| `LEGAL_NAME` | Your registered business name, used on the Terms page. |
| `RESEND_API_KEY`, `MAIL_FROM` | Email through resend.com: new-order alerts and password codes. `MAIL_FROM` like `Shop68 <hello@shop68.ng>` once your domain is verified in Resend. Without a key, emails only go to the server log. |
| `PAYSTACK_SECRET_KEY` | **Your own** Paystack secret key, for owners paying you for Pro. Set the webhook in your Paystack dashboard to `https://<your domain>/hooks/paystack-shop68`. |
| `PRO_PRICE_NAIRA`, `BUSINESS_PRICE_NAIRA` | Monthly prices (defaults 5000 and 15000). A year costs ten months. |
| `DEMO_STORES` | Set to `off` to stop making the three example stores (/demofashion, /demokitchen, /demosalon). |

**Business plan, own domain:** the owner saves their domain in Settings and points `www` to your Render address with a
CNAME. You then add the same domain in Render (Settings → Custom Domains) so Render issues the padlock certificate.

**Plans:** Free holds 15 products/services with pay on delivery and bank transfer. Pro adds Paystack checkout, the WhatsApp
assistant, unlimited products and booking deposits. Business adds the owner's own domain and removes "Made with Shop68". Pro is paid in advance (1 or 12 months) and does not auto-renew; when it
ends, those features switch off and nothing is deleted.

**Terms and Privacy** (`/terms`, `/privacy`) are a plain-language starting point written for Nigeria (NDPA 2023). Have a
Nigerian lawyer review them before launch.

## WhatsApp assistant setup (once, for the whole platform)

1. Create an app at developers.facebook.com (type Business) and add the **WhatsApp** product.
2. In Render, set `ANTHROPIC_API_KEY` (the AI; optional `AI_MODEL`, default `claude-haiku-5-5`),
   `WHATSAPP_APP_SECRET` (App settings > Basic > App secret) and `WHATSAPP_VERIFY_TOKEN` (any long random text).
3. In the app's WhatsApp > Configuration, set the callback URL to `https://<your domain>/hooks/whatsapp`, the verify
   token to the same text, and subscribe to **messages**.
4. Each store owner then pastes their phone number ID and a permanent access token under Admin > WhatsApp assistant.

Costs to know: WhatsApp charges per message for replies (from 1 October 2026 service replies are billed too), and each
AI reply uses Claude API credit. Letting stores keep using the WhatsApp Business app on the same number
("coexistence") needs Meta's Embedded Signup as a Tech Provider: a later step.

## Put it online (Render + Neon)

1. Create a Neon project and copy its connection string.
2. Push this folder to a GitHub repo, then in Render choose **New > Blueprint** and pick the repo (it reads `render.yaml`).
3. Paste the Neon string into `DATABASE_URL`. Render makes `SESSION_SECRET` for you.
4. Later: add your domain (shop68.ng) in Render's settings and set `PUBLIC_URL=https://shop68.ng`.

## Not in this first version

Automatic SMS or WhatsApp alerts to the owner, staff accounts, discount codes, custom domains per business,
and `name.shop68.ng` sub-addresses. The code is laid out so each can be added on its own.
