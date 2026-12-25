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
| `SUPPORT_WHATSAPP`, `SUPPORT_EMAIL` | Shown on `/help`, the footer, Terms, Privacy and "forgot password" pages. Set at least one before launch, or nobody can reach you. |
| `LEGAL_NAME` | Your registered business name, used on the Terms page. |
| `RESEND_API_KEY`, `MAIL_FROM` | Email through resend.com: owner alerts for new orders and bookings, customer confirmations (when the customer gives an email), password codes and email confirmation. `MAIL_FROM` like `Shop68 <hello@shop68.ng>` once your domain is verified in Resend. Without a key, emails only go to the server log. |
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

## Before launch

Health check: `GET /healthz` answers 200 only when the database answers. `render.yaml` points Render at it; point a free
uptime monitor (for example UptimeRobot) at it too, so you hear when the site is down.

**Launch blockers (as of 22 Dec 2026)**
1. **Render free plan sleeps** after 15 minutes without visits; the first visit then takes up to a minute. Customers will leave. Move the web service to a paid instance before real merchants.
2. **Email sender:** verify your domain in Resend (Domains → add the SPF/DKIM DNS records it shows), then set `MAIL_FROM` on that domain. Until then Resend's test sender only delivers to your own Resend account email, so customers and merchants get nothing.
3. **Support contact:** set `SUPPORT_EMAIL` and/or `SUPPORT_WHATSAPP`.
4. **Paystack:** one full test-mode payment (order, booking deposit, plan) on the live site, then the same with live keys and a small real amount you refund yourself.
5. **Demo store photos** are drawn/generated stand-ins. Replace them with real, licensed photos before promoting the demos.
6. **Lawyer review** of `/terms`, `/privacy` and `/help`.

**Sign-in codes.** Once `RESEND_API_KEY` is set, owners with a confirmed email get a 6-digit code by email after
their password when they log in on a new browser; a browser that passes it is remembered for 30 days (changing the
password forgets them all). New owners confirm their email with a 6-digit code right after
signing up, before the dashboard opens; existing owners who haven't confirmed are asked for a code the next time they
open the dashboard (they can correct a wrong address on that page). Without `RESEND_API_KEY` all of this is off and
the password alone signs in, so nobody is locked out while email isn't working.

**Data and photos.** Everything, including uploaded photos (table `photos`), is in the Neon Postgres database, not on
Render's disk, so redeploys and restarts lose nothing. Photos are shrunk in the browser (cut-outs keep their see-through background) and capped at 4 MB each. Neon's
free plan has a small storage limit and a short restore window: upgrade Neon before you have many stores, and know how to
restore (Neon → Branches → Restore to a point in time). Take a manual backup before risky changes:
`pg_dump "$DATABASE_URL" -Fc -f shop68-YYYY-MM-DD.dump` (restore with `pg_restore -d "$DATABASE_URL" --clean file.dump` into a new Neon branch first).

**Deploy and roll back**
1. Run `npm test` on your computer; all must pass.
2. Back up the database (above) if the update changes `db.js`.
3. Upload the changed files to GitHub; Render deploys `main` by itself. Watch Render → Logs until "Shop68 on" appears, then open `/healthz` and your store.
4. Check: homepage, one demo store, log in, dashboard.
5. Something wrong? Render → your service → Events → pick the last good deploy → **Rollback**. Database changes in this app only ever add columns or tables, so an older version still runs on the newer database.

**Monitoring:** Render → Logs shows errors (`mail failed`, `alert`, `paystack`). At start-up in production the server logs
`[launch] X is not set` for each missing key above.

## WhatsApp assistant setup (once, for the whole platform)

1. Create an app at developers.facebook.com (type Business) and add the **WhatsApp** product.
2. In Render, set `ANTHROPIC_API_KEY` (the AI; optional `AI_MODEL`, default `claude-haiku-5-5`),
   `WHATSAPP_APP_SECRET` (App settings > Basic > App secret) and `WHATSAPP_VERIFY_TOKEN` (any long random text).
3. In the app's WhatsApp > Configuration, set the callback URL to `https://<your domain>/hooks/whatsapp`, the verify
   token to the same text, and subscribe to **messages**.
4. Each store owner then pastes their phone number ID and a permanent access token under Admin > WhatsApp assistant.

Spending caps: each store gets at most `AI_DAILY_LIMIT` AI replies in 24 hours (default 300), all of Shop68 at most
`AI_PLATFORM_DAILY_LIMIT` (default 5000), and each customer at most 20 an hour. Past a cap the assistant stays quiet and
the chat shows as needing the owner. Also set a monthly spend limit in the Claude Console, so the bill can never pass it.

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
