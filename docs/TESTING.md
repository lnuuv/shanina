# Testing

The first table is the latest run (2026-12-15). Its machine had no Docker and no PostgreSQL installation, so `db:test` ran on PostgreSQL 16 and pgTAP from npm packages, with small stand-ins for `psql`, `pg_prove` and `pg_cron` (the schedules were recorded, not executed).

| Layer | Command | Result |
|---|---|---|
| Lint (ESLint 9 + Next + React Compiler rules) | `npm run lint` | 0 errors, 0 warnings |
| Types (TypeScript 6, strict) | `npm run typecheck` | 0 errors |
| Unit (Vitest) | `npm test` | 5 files, 60 tests passed |
| Production build | `npm run build` | compiled; proxy registered |
| Database (pgTAP) | `npm run db:test` | 7 files, 240 assertions, PASS |
| Database concurrency (two or more real sessions) | part of `db:test` | 12 checks passed |
| Demo seed through the real engine | part of `db:test` | 16 demo orders placed |
| End-to-end dashboard (Playwright, Microsoft Edge) | `scripts/e2e/admin.mjs` | 19/19 |

`npm run typecheck` generates the route types (`PageProps`, `LayoutProps`) first, so it works on a fresh clone without a build.

### End-to-end suites

Playwright and axe-core are not project dependencies. Install them without saving, with a browser, before running `npm run e2e`:

```bash
npm install --no-save playwright axe-core
```

```bash
npx playwright install chromium
```

**Three of the four suites are older than the current site and need updating.** They passed on 2026-12-04 (storefront 29/29, behaviour 28/28, accessibility 110/110), and the site has changed on purpose since:

| Suite | What it still expects | What the site does now |
|---|---|---|
| `storefront.mjs` (fails) | `/` follows the browser language; checkout as a guest | Arabic unless the visitor chose English; checkout needs an account |
| `ui.mjs` (fails) | The theme follows the system | Dark unless the visitor chose light |
| `a11y.mjs` (runs, covers less) | The theme follows the system; the checkout form opens for a guest | It audits the dark theme twice and the sign-in page instead of checkout. It also reports one violation on `/en/about` (`label-content-name-mismatch`) |

On 2026-12-15 a separate axe-core run (same WCAG rules) covered the pages changed that day, in both themes and languages: terms, privacy, shop at 375, 768, 1024 and 1280 px, home, more, Overview, Analytics and Customers. 48/48 had no violations.

The live `pg_cron` check (`bash scripts/db/cron-live.sh`) last passed on 2026-12-04.

## The local stack

The official Supabase Docker stack could not be downloaded in this environment, so the tests run against:

- **Real PostgreSQL 16 + pg_cron** with the real migrations (`scripts/db/local-up.sh`). A small stub (`scripts/db/supabase-stub.sql`) creates the Supabase-provided pieces: the `auth`/`storage` schemas, the `anon`/`authenticated`/`service_role` roles, `auth.uid()`, and the realtime publication.
- **A local gateway** (`scripts/local-supabase/gateway.mjs`) that emulates the subset of the Supabase HTTP APIs the app uses:
  - PostgREST RPC, run *as the caller's role with JWT claims*, so grants, RLS and `require_access` behave as on Supabase.
  - GoTrue password auth and admin user creation.
  - Storage upload/download, authorised by the `storage.objects` policies.

What this does **not** cover, and should be checked once on a real Supabase project:

- **Realtime push.** The emulator has none, so the dashboard runs with `NEXT_PUBLIC_REALTIME=off` and polls. The failure path was checked: with realtime enabled against a backend without it, the dashboard falls back to polling with no errors. Live push itself is unverified here.
- **Email confirmation links.** The emulator auto-confirms sign-ups. The `/api/auth/callback` route was exercised only for its rejection paths (hostile `next`, invalid code).
- **Hosted Supabase specifics** (extension schemas, the real `auth.users` triggers). The migrations avoid `pgcrypto` and other extension functions, so nothing depends on the local layout. These have since been checked on a hosted project (below).

## Hosted Supabase project (2026-12-04)

The ten migrations and `seed.sql` were applied to a new hosted project (PostgreSQL 17, eu-central-1) and checked there with SQL, including role simulation (`set local role anon|authenticated|service_role` + JWT claims) inside transactions that were rolled back afterwards:

- Every migration applied without errors, including the `auth.users` trigger, the `media` bucket and its `storage.objects` policies, the realtime publication and the two pg_cron jobs.
- The stored migration text is identical to the files (md5), except for one blank line inside `quote_order` in `0400_orders` (whitespace only).
- **Structure:** 37 tables, all with RLS on; no definer function without `search_path`.
- **Seed:** 16 demo orders through the engine; no negative stock; the ledger balances.
- **anon privileges:** anon can execute only the 16 public catalog/config functions and read only the 9 catalog tables.
- **authenticated privileges:** a signed-in customer cannot read other people's data, change stock, call dashboard functions ("forbidden") or grant itself a role.
- **Service-role functions:** `place_order`/`track_order` work for the service role only. The quote ignored a tampered price, and tracking accepted a differently formatted phone and refused a wrong one.
- **Jobs:** the write-off job runs without a user session.
- **Advisors:** Supabase's security advisor reports no errors. Its warnings are the intended public `catalog_*` functions and the role-checked dashboard functions, plus `rate_limits` having RLS with no policy, which is deliberate deny-all. The performance advisor reports only INFO/WARN items: unindexed audit foreign keys, indexes unused on a new database, and overlapping permissive policies.

Not yet checked on the hosted project: the app itself against it (HTTP, Auth emails, Realtime push), because the service-role key and a deployment were not available here.

## Running everything locally

```bash
npm ci
```

```bash
bash scripts/db/local-up.sh --seed
```

```bash
node scripts/local-supabase/gateway.mjs --write-env
```

`--write-env` writes a local-only `.env.local` with locally signed keys; leave the gateway running. In another terminal:

```bash
DATABASE_URL=postgres://postgres@127.0.0.1:54329/marj node scripts/create-admin.mjs admin@marj.local 'local-admin-pass-1' "Local Admin"
```

```bash
npm run build && npm run start
```

```bash
ADMIN_PASSWORD=local-admin-pass-1 node scripts/e2e/run.mjs http://localhost:3000 --reset
```

- `--reset` rebuilds the local database (migrations + demo seed) and recreates the admin before the suites run. The suites place real orders and consume real stock, so repeated runs without a reset eventually sell out the demo inventory, and the store then correctly refuses those orders.
- `npm run db:test` shares the `marj` database (pg_cron only runs there), so it resets your local data. It ends by restoring a clean seeded database; set `LOCAL_ADMIN_EMAIL` and `LOCAL_ADMIN_PASSWORD` to also recreate the admin.

## What the suites check

**Database (pgTAP, `supabase/tests/`)**

- `01_security`: RLS enabled on every table; anonymous and customer roles cannot read internal data, place orders directly or call privileged functions; there is no "no user = trusted" bypass; every definer function pins `search_path`; role boundaries hold; the last admin is protected; stock is changed only by the ledger.
- `02_orders_pricing_fefo`: server-side pricing (client prices and discounts ignored, variant deltas, zone fee and minimum, 3-decimal JOD, +962 phones); order validation; FEFO allocation, and that expired, blocked and short-shelf-life batches are never sold; no overselling; idempotent request ids; customers see only their own orders.
- `03_lifecycle_returns`: the canonical transitions only, final orders locked, cancellation restock, returns (resellable vs damaged), refunds.
- `04_discounts_tracking_jobs`: discount limits (global, per customer, expiry, release on cancel); tracking needs reference and phone, leaks no internal notes and locks after repeated wrong guesses; adjustments, counts and batch blocking need reasons; receiving with rejections; the job runner works without a user; pg_cron schedules.
- `05_admin_api`: role boundaries per dashboard function (staff/warehouse/customer), online payment refused without a provider, inventory valuation and FEFO ranks.
- `06_pickup_only`: the order types as the migrations leave them (pickup on, delivery off); delivery orders are refused; a pickup order needs no zone or address and has no fee; it goes through to "delivered".
- `07_reports`: paid and pending amounts per customer, on the Overview and in Analytics, after cancellations, returns and refunds; deleted products kept under their own name and under "Other" by category; order types named in both languages; batch tracking reported only when it is in use.

`00_setup.sql` switches delivery back on and pickup off for the fixtures, because files 02–04 test zones, fees and addresses. `06_pickup_only` restores the real setup inside its own transaction.

**Concurrency (`scripts/db/concurrency.sh`)**: the last unit bought by two sessions at once, a single-use discount redeemed concurrently, 10 parallel buyers for 5 batch-tracked units, and opposite line orders (the deadlock pattern).

**Storefront (EN + AR)**:

- Locale routing; branded 404 with status 404.
- Bilingual search; size selection.
- A tampered client price is ignored, because totals come from the server.
- Checkout shows no delivery zone or address fields.
- Order placed, confirmation shown and cart cleared.
- Tracking refuses a wrong phone and accepts any phone format.
- No browser errors.

**Dashboard**:

- An anonymous visitor is redirected; the admin lands on the Overview.
- Status change writes history; an internal note never appears in public tracking.
- Return and refund complete; a damaged write-off appears in the ledger.
- Product create/delete works; the online-payment toggle is disabled.
- A warehouse member gets a restricted nav, is redirected away from Products, sees no order status controls, and can use Inventory.
- The Arabic dashboard renders RTL; no browser errors.

**Client behaviour (`ui.mjs`)**:

- Theme: system default, persistence, and no flash (set before paint).
- Announcement dismissal is remembered.
- The WebGL hero renders on capable desktops.
- Cart: the drawer on desktop (Esc and resize both close it); a toast and the cart page on mobile.
- Admin dialogs: open, Esc, close button, backdrop, focus inside, unmount on close.

**Accessibility (`a11y.mjs`)**: 11 storefront pages and 14 dashboard pages in EN/AR × light/dark, plus 5 mobile pages in EN/AR. Automated rules catch only part of WCAG; keyboard paths are covered by the behaviour suite, but screen-reader passes were not done.

## Performance (measured, not a Lighthouse score)

These were measured with Playwright on a Pixel 7 profile with 4× CPU slowdown and about 1.6 Mbps / 150 ms network, against the production build:

| Page | LCP | CLS |
|---|---|---|
| Home `/en` | 1.9 s | 0.001 |
| Home `/ar` | 1.8 s | 0.000 |
| `/en/shop` | 1.2 s | 0.000 |
| Product | 1.1 s | 0.000 |
| Checkout | 1.1 s | 0.007 |

The WebGL scene's chunk starts loading at `load` and the canvas mounts when the main thread is idle, so its compilation does not delay the first paint (a small loading indicator holds the space; there is no 2D stand-in). These figures were measured before the 2D poster was removed. Lighthouse was not run, because the tool was not available in this environment.
