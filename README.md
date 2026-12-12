# Marj Alhamam Dairy — online store and dashboard

A bilingual (Arabic-first, English) dairy commerce platform: an editorial storefront with a real-time 3D hero, guest checkout with server-computed totals, order tracking, and a role-based operations dashboard (orders, catalog, FEFO inventory, purchasing, delivery, customers, analytics, settings).

**Stack:**

- Next.js 16 (App Router, proxy), React 19, TypeScript 6
- Tailwind CSS 4
- Supabase (Postgres, Auth, Storage, Realtime)
- three.js / React Three Fiber
- Zod
- Vitest, Playwright, pgTAP

## Quick start (local)

Requirements: Node ≥ 20.9, PostgreSQL 16 with pg_cron and pgTAP for the database tests, and Playwright's Chromium for the end-to-end tests.

```bash
npm ci
```

```bash
bash scripts/db/local-up.sh --seed
```

```bash
node scripts/local-supabase/gateway.mjs --write-env
```

The first command creates the local database with migrations and demo data. The second runs the local Supabase-compatible gateway and writes a local `.env.local`; keep it running. Then, in another terminal:

```bash
DATABASE_URL=postgres://postgres@127.0.0.1:54329/marj node scripts/create-admin.mjs admin@marj.local 'local-admin-pass-1' "Local Admin"
```

```bash
npm run dev
```

Open http://localhost:3000 (redirects to `/ar` or `/en`). The dashboard is at `/ar/admin` or `/en/admin`.

To use a real Supabase project instead, see **[docs/DEPLOYMENT.md](docs/DEPLOYMENT.md)**.

## Commands

| Command | What it does |
|---|---|
| `npm run dev` | Development server |
| `npm run build` / `npm run start` | Production build / server |
| `npm run lint` | ESLint (Next + React Compiler rules) |
| `npm run typecheck` | TypeScript |
| `npm test` | Unit tests (Vitest) |
| `npm run db:test` | pgTAP + concurrency + seed checks on a fresh local database (resets local data) |
| `ADMIN_PASSWORD=… npm run e2e -- http://localhost:3000 --reset` | Storefront, dashboard, behaviour and accessibility suites (Playwright) |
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
  lib/                   env, formatting (JOD, Asia/Amman), i18n, Supabase clients, payments
supabase/migrations/     schema, engine, APIs, RLS, config, cron
supabase/seed.sql        demo data (flagged, removable)
supabase/tests/          pgTAP suites
scripts/                 local database, local gateway, first admin, e2e suites, assets
```

## Not configured (needs the business or credentials)

- **Online payments.** No provider was supplied, so only cash on delivery is offered (DEPLOYMENT → Payments).
- **Production Supabase project and secrets:** URL, keys, `ORDER_COOKIE_SECRET`, SMTP sender, Auth redirect URL.
- **Business facts.** Contact details, opening hours, tax rate, real delivery zones and fees, real products and prices, and the brand story are needed. Neutral defaults are in place, and the dashboard's launch checklist lists each one.
