# Deployment

The app is a standard Next.js 16 server app (Node ≥ 20.9) backed by a Supabase project. Any Node host works, for example Vercel, Render, Fly or a VM; nothing is host-specific.

## 1. Supabase project

1. Create a project and note its **URL**, **publishable/anon key** and **service-role key** (Project Settings → API). The service-role key is a server secret.
2. Enable **pg_cron** (Database → Extensions) if you want automatic maintenance. Without it, `1000_cron` does nothing and the jobs can be run from the dashboard.
3. Apply the migrations in order. Use one of these:
   - with the Supabase CLI:

     ```bash
     supabase link --project-ref <ref>
     ```

     ```bash
     supabase db push
     ```

   - or paste each file of `supabase/migrations/` into the SQL editor, oldest first.

   Updating a project that is already live is different: see [Updating a live project](#updating-a-live-project).
4. Optional, for a preview environment only: run `supabase/seed.sql` for the demo catalog and demo orders. Remove them before launch (Dashboard → Settings → Demo data; DATABASE → Demo data says exactly what that deletes).
5. **Auth** settings (Authentication → URL Configuration):
   - Site URL: your public URL, e.g. `https://www.example.com`.
   - Redirect URLs: add `https://www.example.com/api/auth/callback**`. The sign-up confirmation email returns there, and that route exchanges the one-time code for a session.
   - Keep "Confirm email" on (recommended). Sign-up then shows "check your email".
   - Configure a real SMTP sender (Authentication → SMTP). Supabase's built-in sender is rate-limited and meant for testing.

## 2. Environment variables

Copy `.env.example`. Never commit real values.

| Variable | Where | Required | Purpose |
|---|---|---|---|
| `NEXT_PUBLIC_SITE_URL` | public | yes | Canonical URLs, sitemap, Open Graph, auth redirects. No trailing slash. |
| `NEXT_PUBLIC_SUPABASE_URL` | public | yes | Supabase project URL. |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | public | yes | Publishable key. Safe in the browser because RLS and function grants protect the data. |
| `SUPABASE_SERVICE_ROLE_KEY` | **server only** | yes | Checkout (quote and place order), order tracking, newsletter, creating team members. Without it the storefront shows "service unavailable" for these actions instead of failing silently. |
| `ORDER_COOKIE_SECRET` | **server only** | yes | Signs the httpOnly cookie (30 days) that lets a customer reopen the confirmation page of their own recent orders on the same device. Use 32+ random bytes: `node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"` |
| `CLIENT_IP_HEADER` | server | yes | Header with the real visitor IP, used for rate limits. `x-forwarded-for` on most hosts. Set it to whatever your proxy writes. |
| `PAYMENT_PROVIDER`, `PAYMENT_WEBHOOK_SECRET` | server | no | Reserved for an online-payment integration (not implemented; see below). |

`GET /api/health` returns `{ ok, database, server_key }` and reports whether the database is reachable and the server key is configured. It never returns secret values.

## 3. Build and run

```bash
npm ci
```

```bash
npm run build
```

```bash
npm run start
```

Security headers come from `next.config.ts`: a Content-Security-Policy, `X-Content-Type-Options`, `Referrer-Policy`, `X-Frame-Options: DENY`, `Permissions-Policy` and `Cross-Origin-Opener-Policy`, plus HSTS in production.

### Updating a live project

1. Apply the **new** migration files only, before deploying the app version that comes with them. Reports added in `20261214000200` return extra fields that the new dashboard reads; the previous dashboard ignores them, so this order has no broken moment.
2. Check `supabase migration list` first. If the project's migrations were applied from the SQL editor or another tool, their recorded versions differ from the file names here and `supabase db push` would try to run everything again. In that case run just the new file, or repair the history with `supabase migration repair`.
3. Never edit a migration that has been applied; add a new file.

## 4. First admin

Create the owner's account (sign up on the site, or Supabase → Authentication → Add user), then grant the role:

```bash
DATABASE_URL='postgres://postgres:<password>@<host>:5432/postgres' node scripts/create-admin.mjs owner@example.com 'a-long-temporary-password' "Owner Name"
```

Without `DATABASE_URL` the script prints the single SQL statement to run in the SQL editor instead (`select internal.bootstrap_admin('owner@example.com');`). Nobody can grant themselves a role through the API.

Further team members are added in **Dashboard → Settings → Team**. Roles are admin, staff and warehouse. Adding members requires `SUPABASE_SERVICE_ROLE_KEY`, and without it the page says so.

## 5. Before launch: the checklist

The dashboard **Overview** shows a launch checklist driven by the database (`internal.setup_checklist`). Nothing below was invented, so each item must be confirmed by the business:

- Business name, contact phone/WhatsApp/email, address (Settings → Business, Contact).
- Opening hours. With none set, the store is treated as always open.
- Tax rate. It defaults to 0 and stays "unconfirmed" until saved.
- How orders are received. Pickup from the store is on and home delivery is off (`20261213000200`). Before switching delivery on (`order_types.is_enabled`), enter real zones with fees and minimums, and remove the demo zones.
- Real catalog: products, prices, images, stock and batches. Remove the demo data.
- Brand story / About text (Settings → Story) and SEO description.
- Terms of use (`src/lib/legal/terms.ts`): a draft until the store approves it and `TERMS_DRAFT` is set to `false`.

## Payments

**Only cash, paid when the order is collected, is operational.** No payment provider or credentials were supplied, so no gateway was implemented. The storefront offers a method only when it is enabled in settings **and** operational in code (`src/lib/payments/index.ts`), which means online payment is never shown. The dashboard toggle for online payments is disabled with an explanation. `POST /api/payments/webhook` answers `501 online_payments_not_configured`, and the database refuses to record an online payment without a provider (`payment_provider_required`).

To add a gateway later:

1. Implement `src/lib/payments/<provider>.ts`: create the payment session server-side after `place_order`, using the order total from the database.
2. Verify the provider's webhook signature with `PAYMENT_WEBHOOK_SECRET` in `/api/payments/webhook`, then call `public.settle_payment(...)` with the service role. It is idempotent per provider reference.
3. Make `onlinePaymentOperational()` return true only when the provider is configured.
4. Enable online payments in Dashboard → Settings → Payments.

Card data must never touch this app or the database; only the gateway's reference is stored.

## Realtime

`0800_security` adds `public.orders` to the `supabase_realtime` publication when it exists, and the orders board refreshes on changes. The dashboard also polls every 30 s, so it stays correct if realtime is off.

## Scheduled jobs

With pg_cron enabled, `1000_cron` schedules the expired-stock write-off (00:05 Amman) and the weekly retention purge. Runs are listed under Inventory and on the Overview ("Recent jobs"). If you enable pg_cron after migrating, re-run `1000_cron.sql`.

## Backups and data protection

- Enable Supabase point-in-time recovery or daily backups.
- Customer erasure: Dashboard → Customers → (customer) → Anonymize (admin only). Orders are kept for accounting, and personal fields are cleared.
