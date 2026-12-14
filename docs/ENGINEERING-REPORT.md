# Engineering report — Marj Alhamam Dairy

Date: 2026-12-04. Status: feature-complete for launch on a real Supabase project, pending the business configuration listed at the end.

> **Updated 2026-12-15.** Section 1 describes the current site. The test results in section 5 are those of 2026-12-04; the latest ones are in [TESTING.md](TESTING.md). Main changes since the first version:
>
> - Ordering needs a customer account (guest checkout was removed), and customers record where they live.
> - Orders are collected from the store; home delivery is switched off.
> - Products can be sold by weight, and variants have their own photos.
> - Arabic and the dark theme are the defaults until a visitor chooses otherwise.
> - Security limits, an activity log and a Content-Security-Policy were added.
> - Reports separate paid from pending amounts and keep the sales of deleted products.
> - A privacy policy and a draft of the terms of use were added.

## 1. What was implemented

### Storefront (Arabic-first, English; RTL/LTR)

| Area | What it does |
|---|---|
| Home | Editorial layout with a real-time 3D hero (React Three Fiber: procedural milk bottle with the official logo on the label, milk ribbon, pointer and scroll response). There is no 2D stand-in: until the scene's first frame is drawn the stage shows a small loading indicator, and on the rare device without WebGL it stays empty. Headline choreography is pure CSS, so it is visible without JavaScript. Sections reveal on scroll as progressive enhancement. |
| Shop | Bilingual search with Arabic normalisation (أ/إ/آ → ا, ة → ه, ى → ي, diacritics), category and price filters, in-stock filter, sort and pagination, all in the URL. Stock is shown as a state, never as raw quantities. |
| Product | Variants and options with server-validated prices, stock state, structured data (JSON-LD). |
| Cart | A drawer on desktop (native modal dialog) and a dedicated page on mobile with a toast. The whole cart is re-quoted by the server on every change, so prices, availability and stock self-heal. |
| Checkout | Needs a customer account: visitors are sent to sign in or register, then back to checkout. Pickup from the store. Totals and discounts come only from the database. Only operational payment methods are shown (cash on pickup). Requests are idempotent. |
| Confirmation | Order reference plus tracking link; a signed, httpOnly cookie (30 days) lets the customer reopen it on the same device. |
| Tracking | Reference **and** phone (any format) must match. Rate-limited. The timeline never shows internal notes. |
| Accounts | Supabase Auth sign-up (with governorate, area and street) and sign-in, password reset, order history, and an email-confirmation callback. |
| Legal | Privacy policy, and terms of use as a draft awaiting the store's approval. |
| Chrome | Announcement bar (editable, dismissible), bottom navigation on phones (icons) and tablets (icons with names), dark and light themes (dark by default, no flash), language switch that keeps the current page, branded 404 and error pages. |
| SEO | Per-page metadata, canonical URLs and `hreflang` (ar-JO / en / x-default), Open Graph, JSON-LD, sitemap (52 URLs with demo data), robots rules; private areas are `noindex`. |

### Dashboard (`/{locale}/admin`)

The dashboard has a minimal design and a role-based navigation (admin / staff / warehouse), and it lands on the Overview. Roles are enforced server-side on every page and again in the database. Hiding buttons is never the only control.

| Section | What it does |
|---|---|
| Overview | Today and all-time KPIs from real rows (net sales, paid, pending payment), 14-day sales chart, status breakdown, recent orders, top products, low stock, expiry alerts, launch checklist, recent jobs. |
| Orders | Filters (status, payment, dates, search), detail page with batch allocations, status changes per the transition table, internal notes, history, returns and refunds, cash-paid marking, print view. Updates live through Supabase Realtime, with polling as a fallback. |
| Products / Categories / Promotions | Full product editor: variants, option groups, media upload, visibility, stock settings, archive or delete. Category ordering. Discount codes with limits. |
| Inventory | Stock states, FEFO batch view (rank, days left, blocked), receive, adjust and write-off with reasons, counts, expired write-off, settings, movement ledger and period report. |
| Purchasing | Suppliers, purchase orders (draft → ordered → received), goods receipts with accepted vs rejected quantities, lots and dates. |
| Delivery | Says that delivery is off and shows where registered customers live, to plan a delivery service. Zones and order types stay in the database. |
| Customers | List, detail (stats, orders, addresses), anonymization (admin). |
| Analytics | 7/30/90/365 days or custom range, net sales split into paid and pending, daily or monthly sales, orders by hour, top products, categories, payment and order types, waste. Charts use a single hue, a table view and accessible tooltips. |
| Settings | Business, contact, hours, ordering, payments, tax, story, SEO, announcements, inventory, demo-data removal, newsletter CSV export, Team (roles plus audit log). |

## 2. Design decisions

- **Brand from the logo, not redrawn.** The official logo is used as supplied: only resized and placed on brand grounds (`scripts/assets.mjs`). The palette is derived from its green (`#005c28`) with a warm cream scale and a dark "moonlit pasture" theme. The typography is Fraunces + Instrument Sans for Latin text and El Messiri + IBM Plex Sans Arabic for Arabic.
- **Arabic-first.** `/` redirects to `/ar` unless the visitor chose English before. Layouts use logical properties throughout, so RTL is a first-class layout rather than a mirror.
- **The database is the single source of truth for money and stock.** The browser sends only product ids and quantities. `quote_order`/`place_order` compute everything, and the UI shows exactly what the server returned.
- **No invented facts.** Unconfirmed settings default to neutral values (tax 0 unconfirmed, no hours), and the Overview checklist tracks them. Claims on the home page appear only while they are true (cash payment while enabled, batch tracking once batches exist). The only brand claim is "since 1987", which is printed on the official logo.
- **Progressive enhancement.** Text and content are present and visible without JavaScript. The 3D scene is an enhancement loaded after `load` + idle, and motion respects `prefers-reduced-motion`.
- **Dashboard writes go through one whitelisted server action** (`mutate(op, args)`) that calls a named database function with the user's own session. There is no generic "run any function" path.

## 3. Database changes

There are ten base migrations in `supabase/migrations/` and seven later ones; details are in [DATABASE.md](DATABASE.md). Highlights:

- **Strict role checks.** `require_access()` replaced the template's "no user = trusted" rule. Scheduled jobs moved to a non-exposed `internal` schema, which pg_cron runs as the owner.
- **Canonical lifecycle and stock.** `new → confirmed → packed → shipped → delivered` plus `cancelled` and system-only `returned`. Cancellation restocks and voids; returns (resellable vs damaged) and refunds are separate.
- **FEFO batches.** Expired, blocked and short-shelf-life stock is never sold. Availability is derived from sellable stock. Every quantity change is an immutable ledger row, and concurrency is tested.
- **Server-only checkout and tracking.** These functions are granted only to `service_role` (the Next.js server passes the verified user and real IP). They are rate-limited and idempotent.
- **APIs and security.** The `catalog_*` (public) and `admin_*` (role-checked) APIs are explicit-field functions. RLS is enabled on all 38 tables, and the privilege whitelist is asserted by tests.

### SQL template outcome (KEEP / MODIFY / DEFER / REMOVE)

| Decision | Areas |
|---|---|
| **KEEP** | Accounts and roles (admin/staff/warehouse), settings, catalog, inventory ledger and stock views, delivery zones and order types, payments sanitising, audit log, newsletter. |
| **MODIFY** | Stock engine (internal, FEFO, locks); purchasing/receiving; order statuses; `place_order`/`track_order` (server-only, hardened); discounts; rate limits (IP from the server); retention and anonymization; RLS policies; config (store preset, JOD/Amman/+962, neutral defaults); demo data through the real engine. |
| **DEFER** | Manufacturing (materials, recipes, production runs), fleet (vehicles, drivers, routes, driver role). |
| **REMOVE** | `assert_allowed` (unsafe), the sold-out trigger (replaced by derived availability), `production_*` movement types, `return_order_item`, `best_sellers`/`sales_by_day` (replaced), the cron design relying on missing `auth.uid()`. |

## 4. Integrations

| Integration | State |
|---|---|
| Supabase Postgres + RLS | Implemented and tested (local PostgreSQL 16). |
| Supabase Auth | Implemented: password sign-in and sign-up, server session refresh in the proxy, email-confirmation callback. Team accounts are created with the service-role key. |
| Supabase Storage | Implemented: `media` bucket, admin-only writes. Tested through the local gateway. |
| Supabase Realtime | Implemented for the orders views, with polling fallback. **Live push not verified**, because the local emulator has no Realtime; the fallback path was verified. |
| pg_cron | Implemented and verified live (job ran with no user session). |
| Online payments | **Not configured.** No provider or credentials were supplied. Never shown; webhook returns 501; the database refuses online payments without a provider. |
| Email (SMTP) | Uses Supabase Auth emails. A production SMTP sender must be configured. |

## 5. Tests actually executed

Results of 2026-12-04, on the production build of that day. Nothing listed was skipped or assumed. For current results, and which end-to-end suites need updating, see [TESTING.md](TESTING.md).

| Suite | Result |
|---|---|
| ESLint | 0 errors, 0 warnings |
| TypeScript | 0 errors |
| Vitest | 33/33 (3 files) |
| `next build` | success, 64 routes |
| pgTAP | 186/186 (5 files) |
| Concurrency | 12/12 |
| Demo seed | 16 orders through the engine |
| Live pg_cron | passed |
| E2E storefront (EN + AR) | 29/29 |
| E2E dashboard | 19/19 |
| Client behaviour | 28/28 |
| Accessibility (axe, WCAG 2.1 A/AA) | 110/110 pages |
| Web Vitals (throttled Pixel 7) | home LCP 1.8–1.9 s, CLS ≤ 0.007 on all measured pages |

A hosted Supabase project (PostgreSQL 17) was also checked at the database level: migrations, seed, privileges for each role, checkout and tracking, and jobs. All of them passed; details are in [TESTING.md](TESTING.md#hosted-supabase-project-2026-12-04).

Not executed: Lighthouse (the tool was not available), the app end-to-end against the hosted project (HTTP, Auth emails, Realtime push), manual screen-reader passes, real email delivery.

### Defects found and fixed during the final verification pass

| Defect | Fix |
|---|---|
| The locale/session proxy never ran: with a `src/` layout Next.js only loads `src/proxy.ts`, so `/` returned 404 and sessions were not refreshed. | Moved the file; regression checks were added to the storefront suite. |
| The hero headline was hidden until JavaScript hydrated (LCP 6.4 s on throttled mobile; invisible without JS). | Moved to a CSS entrance and progressive scroll reveals. The WebGL scene is now deferred until after load + idle (LCP 1.9 s). The Motion dependency was removed. |
| Accessibility violations: contrast of warning and muted text, the white-on-coral sale badge in dark mode, accessible names that omitted visible text, chart marks without a role, and a link distinguishable only by colour. | Fixed, then re-verified at 110/110. |
| 15 React-Compiler lint errors (setState in effects, impure render, ref access in render). | Fixed structurally: external stores, derived state, a state-driven dialog. Date maths now uses the Amman business day instead of the UTC date, which differed between 00:00 and 03:00. |
| The open-redirect guard could be bypassed with `/\t/evil.com`. | Hardened and unit-tested. |
| The test harness polluted the dev database and was not repeatable. | It now restores a clean seed, and the e2e runner has `--reset`. |

## 6. Missing configuration (cannot be established from the provided files)

1. A Supabase project: URL, anon key, **service-role key** (server-only), Auth Site URL plus the redirect URL `…/api/auth/callback**`, SMTP sender, and pg_cron enabled.
2. `NEXT_PUBLIC_SITE_URL` and `ORDER_COOKIE_SECRET` (32+ random bytes); `CLIENT_IP_HEADER` matching the host's proxy.
3. The first admin (`scripts/create-admin.mjs` or `internal.bootstrap_admin`).
4. Business facts:
   - contact details, opening hours, tax rate
   - delivery zones and fees, if delivery is switched on
   - real products, prices, images, stock and batches
   - brand story and SEO text
   - the decisions listed at the end of the draft terms of use
   - removal of the demo data
5. Online payments: a provider, credentials and an integration, if wanted. Until then, cash on pickup only.

## 7. Run commands

```bash
npm ci
```

```bash
bash scripts/db/local-up.sh --seed
```

```bash
node scripts/local-supabase/gateway.mjs --write-env
```

```bash
DATABASE_URL=postgres://postgres@127.0.0.1:54329/marj node scripts/create-admin.mjs admin@marj.local 'local-admin-pass-1' "Local Admin"
```

```bash
npm run dev
```

Verification:

```bash
npm run lint && npm run typecheck && npm test && npm run build
```

```bash
npm run db:test
```

```bash
npm run start
```

```bash
ADMIN_PASSWORD=local-admin-pass-1 npm run e2e -- http://localhost:3000 --reset
```

Production: see [DEPLOYMENT.md](DEPLOYMENT.md).

## 8. Known limitations

- Next.js dev mode logs a warning about the inline theme script on 404 pages. Production builds do not; this was checked.
- Live Realtime push and email-confirmation links need one check on a real Supabase project (see TESTING.md).
- The local gateway emulates only what the app uses. It is for development and tests, never for production.
