# Marj Alhamam Dairy — online store and dashboard

A bilingual (Arabic-first, English) dairy commerce platform: an editorial storefront with a real-time 3D hero, checkout from a customer account with server-computed totals, order tracking, and a role-based operations dashboard (orders, catalog, FEFO inventory, purchasing, customers and where they live, analytics, settings).

**How ordering works today:** anyone can browse; placing an order needs a customer account. Orders are collected from the store and paid in cash on pickup. Home delivery and online payment are switched off (delivery keeps its tables and settings in the database).

**Stack:**

- Next.js 16 (App Router, proxy), React 19, TypeScript 6
- Tailwind CSS 4
- Supabase (Postgres, Auth, Storage, Realtime)
- three.js / React Three Fiber
- Zod
- Vitest, Playwright, pgTAP

## Quick start (local)

Requirements: Node ≥ 20.9, PostgreSQL 16 with pg_cron and pgTAP for the database tests, and Playwright for the end-to-end tests (not a project dependency: see [docs/TESTING.md](docs/TESTING.md#end-to-end-suites)).

```bash
npm ci
```

```bash
bash scripts/db/local-up.sh --seed
```

```bash
node scripts/local-supabase/gateway.mjs --write-env
```

`local-up.sh` creates the local database with migrations and demo data. `gateway.mjs` runs the local Supabase-compatible gateway and writes a local `.env.local`; keep it running. Then, in another terminal:

```bash
DATABASE_URL=postgres://postgres@127.0.0.1:54329/marj node scripts/create-admin.mjs admin@marj.local 'local-admin-pass-1' "Local Admin"
```

```bash
npm run dev
```

Open http://localhost:3000. It redirects to `/ar`, or to `/en` for a visitor who chose English before; the browser language is ignored. The dashboard is at `/ar/admin` or `/en/admin`.

To use a real Supabase project instead, see **[docs/DEPLOYMENT.md](docs/DEPLOYMENT.md)**.

## Commands

| Command | What it does |
|---|---|
| `npm run dev` | Development server |
| `npm run build` / `npm run start` | Production build / server |
| `npm run lint` | ESLint (Next + React Compiler rules) |
| `npm run typecheck` | Generates the route types (`next typegen`), then runs TypeScript |
| `npm test` | Unit tests (Vitest) |
| `npm run db:test` | pgTAP + concurrency + seed checks on a fresh local database (resets local data) |
| `ADMIN_PASSWORD=… npm run e2e -- http://localhost:3000 --reset` | Storefront, dashboard, behaviour and accessibility suites (Playwright): 39/39, 19/19, 32/32 and 128/128 pages on 2026-12-15; see TESTING |
| `npm run assets` | Rebuilds icons and the OG image from the official logo (resize only) |

## Documentation

- **[docs/DEPLOYMENT.md](docs/DEPLOYMENT.md)**: Supabase setup, environment variables, first admin, launch checklist, payments.
- **[docs/DATABASE.md](docs/DATABASE.md)**: migrations, the SQL template audit (KEEP / MODIFY / DEFER / REMOVE), security model, RLS audit, jobs.
- **[docs/TESTING.md](docs/TESTING.md)**: what is tested, how, and the latest results.
- **[docs/ENGINEERING-REPORT.md](docs/ENGINEERING-REPORT.md)**: implementation report and missing configuration.

## Layout

```
src/
  proxy.ts               locale routing (/ar, /en) + Supabase session refresh
  app/[locale]/(store)/  storefront pages
  app/[locale]/admin/    dashboard pages (role-checked on the server and again in the database)
  app/actions/           server actions: store (quote, order, track), auth, admin (whitelisted ops)
  app/api/               health, auth callback, newsletter CSV export, payments webhook (501)
  components/            UI by area (home/hero = 3D scene, no 2D fallback)
  lib/                   env, formatting (JOD, Asia/Amman), i18n, legal texts, Supabase clients, payments
supabase/migrations/     schema, engine, APIs, RLS, config, cron, then dated changes (never edit an applied file)
supabase/seed.sql        demo data (flagged, removable)
supabase/tests/          pgTAP suites
scripts/                 local database, local gateway, first admin, e2e suites, assets
```

## Not configured (needs the business or credentials)

- **Online payments.** No provider was supplied, so only cash on pickup is offered (DEPLOYMENT → Payments).
- **Secrets of each deployment:** Supabase URL and keys, `ORDER_COOKIE_SECRET`, SMTP sender, Auth redirect URL.
- **Business facts.** Whatever the store has not entered yet (contact details, opening hours, tax rate, brand story…) is listed by the launch checklist on the dashboard's Overview. Neutral defaults are used until then.
- **Terms of use.** `/ar/terms` and `/en/terms` are a draft that describes how the site works and lists what the store must still decide. Once approved, write the decisions into `src/lib/legal/terms.ts` and set `TERMS_DRAFT` to `false`; until then the page shows a draft notice and stays out of search engines.
