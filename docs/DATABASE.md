# Database

Supabase PostgreSQL. Everything lives in `supabase/migrations/` (apply in filename order) plus an optional
demo seed in `supabase/seed.sql`. The schema was adapted from the supplied **SQL-Template-v2**; the decisions
are recorded below.

| Migration | Contents |
|---|---|
| `0100_schema` | Tables, enums, constraints, indexes. Money is `numeric(12,3)` (JOD has 3 decimals). |
| `0200_core` | Role helpers (`is_admin/is_staff/is_warehouse/is_team`, `require_access`), settings, phone normalisation (+962), rate limits, audit log, immutability guards. Creates the non-exposed `internal` schema. |
| `0300_inventory` | Inventory items, batches (lots), FEFO consumption, stock ledger, adjustments, counts, write-offs, suppliers, purchase orders and receipts. |
| `0400_orders` | Pricing engine, `quote_order`, `place_order`, lifecycle guards, cancellation, tracking, payments, returns and refunds, newsletter. |
| `0500_catalog_api` | Storefront reads (explicit field lists; stock exposed as a state, never raw quantities). Arabic-aware search normalisation. |
| `0600_admin_api` | Dashboard reads and writes. Every function checks the caller's role first. |
| `0700_jobs` | Scheduled maintenance through `internal.run_job` and a `job_runs` log. |
| `0800_security` | RLS on every table, privilege whitelist, `media` storage bucket, realtime on `orders`, first-admin bootstrap. |
| `0900_config` | Business configuration with safe, neutral defaults (see "Configuration" below). |
| `1000_cron` | `pg_cron` schedules (does nothing if `pg_cron` is unavailable). |

The ten files above are `202612040001…0010`. Changes since then:

| Migration | Contents |
|---|---|
| `20261207000100_accounts_weight` | Customer accounts and order history, images per variant, selling by weight. |
| `20261207000200_variant_line_images` | Order lines show the photo of the chosen variant. |
| `20261208000100_profile_phone_trigger` | Customers can save a phone number on their profile. |
| `20261213000100_map_location` | Map location of the store in the `contact` setting. |
| `20261213000200_customer_location_pickup_only` | **Pickup only:** home delivery is disabled (its tables and settings stay). Customers record governorate, area and street at sign-up. |
| `20261214000100_security_events` | Log of suspicious activity, written by the server and read by admins; kept 180 days. |
| `20261214000200_reports_paid_and_deleted_products` | Reports separate paid from pending amounts and keep the sales of deleted products; `catalog_home` says whether batch tracking is in use. See "Figures in the reports". |

## Template audit: KEEP / MODIFY / DEFER / REMOVE

**KEEP** means adopted essentially as designed. **MODIFY** means kept, but changed for correctness, security or this business. **DEFER** means outside this release's scope and not created (it can be added later without reworking what exists). **REMOVE** means replaced, because the template behaviour was unsafe or contradicted the requirements.

| Template area | Decision | Outcome |
|---|---|---|
| Accounts: `profiles`, `user_roles`, `handle_new_user`, last-admin protection | KEEP | Unchanged in purpose; the last admin can never be removed or demoted. |
| Roles `admin`, `staff`, `warehouse` | KEEP | admin = everything; staff = orders, customers, returns, delivery; warehouse = inventory, batches, suppliers, purchasing. |
| Role `driver` and `current_driver_id()` | DEFER | Goes with fleet management (below). |
| `assert_allowed()` (let any caller without `auth.uid()` through) | REMOVE → `require_access()` | Every privileged entry point checks the role strictly. "No user" is never treated as trusted. |
| `store_settings`, `setting()`, opening hours (`is_open_at/now`) | KEEP | Preset changed to `store` (see Configuration). |
| Catalog: categories, products, variants, option groups/options | KEEP | Public reads go through `catalog_*` functions with explicit fields. |
| `inventory_soldout` trigger (flipped `products.is_available` at zero stock) | REMOVE | Availability is derived from *sellable* stock (`internal.sellable_qty`). Restocking never needs a manual re-enable, and expired or blocked batches never count. |
| Inventory items, batches, `apply_stock_txn`, immutable ledger (`inventory_transactions`) | KEEP | Golden rule kept: quantities change only through ledger rows. |
| `create_batch`, `consume_stock` | MODIFY | Moved to the `internal` schema (not callable through the API). Consumption is strict FEFO and skips expired, blocked and short-shelf-life batches, with row locks for concurrent buyers. |
| `add_stock_batch`, `adjust_stock`, `count_stock`, `write_off_expired` | MODIFY | Role-checked wrappers; the write-off runs per batch in its own sub-transaction, and every change is a ledger row with a reason. |
| Stock views `stock_items`, `low_stock`, `expiring_batches`, `batch_trace`, `stock_movement_summary` | KEEP | `security_invoker`, so RLS applies to the reader. |
| Stock movement types `production_in` / `production_out` | REMOVE | Manufacturing is deferred. |
| Suppliers, supplier items, purchase orders, receipts, `receive_purchase` | MODIFY | Receipts record accepted vs rejected quantities with reasons, lot numbers and dates. Accepted quantities create batches. |
| `materials`, `recipes`, `production_runs`, `record_production` | DEFER | Manufacturing is out of scope. |
| `vehicles`, `drivers`, `delivery_routes`, `route_stops` and route functions | DEFER | "No fleet tracking" per the brief. Delivery = zones, fees and minimums. |
| Delivery zones and order types | KEEP | Fees, minimums and free-delivery thresholds come only from the database. |
| Order statuses (template: `out_for_delivery`, `completed`) | MODIFY | One canonical lifecycle: `new → confirmed → packed → shipped → delivered`, plus `cancelled` and system-only `returned`. Final orders are locked. |
| `place_order` | MODIFY | Granted to `service_role` only (the Next.js server is the single gateway, passing the verified user id and real client IP). All prices, discounts, fees, tax and totals are computed in SQL. Idempotent via `client_request_id`. |
| — | ADD `quote_order` | The same pricing engine without side effects, used by cart and checkout. |
| `discount_for`, `check_discount` | MODIFY | Internal. Usage limits are checked under lock, so a single-use code cannot be redeemed twice concurrently (tested). |
| `track_order` | MODIFY | Reference **and** phone must match. Rate-limited per reference and per IP. Returns a public JSON without internal notes, staff names or cost data. |
| `return_order_item` | REMOVE → `process_return` + `order_return_items` + `refunds` | Returns are separate from cancellation. Resellable units go back to stock, damaged ones are written off, and refunds are tracked (pending → completed/failed). Cancelling restocks automatically. |
| `move_order_status` | MODIFY → `change_order_status` | Transition table enforced, history row with note, stock released on cancel. |
| `settle_payment`, `reset_failed_payment`, payment sanitising | KEEP | Cards are never stored, only a gateway reference. `mark_cash_paid` added for cash on delivery. |
| `best_sellers`, `sales_by_day` | REMOVE → `admin_overview` / `admin_analytics` | Metrics come from order rows only. Net sales = non-cancelled orders minus returned goods, paid or not; the paid and pending parts are returned separately ("Figures in the reports"). |
| Newsletter subscribe/unsubscribe | KEEP | Server-only and rate-limited; the admin export neutralises CSV formulas. |
| `audit_log` and `audit_row` | KEEP | Attributed to the acting user. Admin-only read. |
| `rate_limits`, `rate_limit_hit` | MODIFY | The IP is supplied by the server (`CLIENT_IP_HEADER`), not read from request headers inside SQL. |
| `anonymize_customer`, `purge_old_data` | MODIFY | Work moved to `internal`. Users reach it through role-checked wrappers, and cron through `run_job`. |
| `08_jobs.sql` (cron relying on "no `auth.uid()`") | REMOVE → `0700_jobs` + `1000_cron` | `pg_cron` calls `internal.run_job()` as the database owner. Every run is logged in `job_runs`. |
| `05_security.sql` policies | MODIFY | Audited table by table (below). Driver policies deferred. |
| `06_config.sql` | MODIFY | See Configuration. |
| `07_demo.sql` | MODIFY → `supabase/seed.sql` | Demo orders go through the real engine. Every demo row is flagged `is_demo` and removable in one step (`purge_demo_data`). |
| — | ADD `admin_*` / `catalog_*` API, `job_runs`, `order_return_items`, `refunds` | Needed by the dashboard and storefront. |

### Mandatory corrections (all applied)

1. Preset `store` instead of `restaurant`.
2. One canonical lifecycle (no `out_for_delivery` / `completed` anywhere).
3. Cancellation separate from returns.
4. Scheduled jobs no longer depend on the absence of `auth.uid()`.
5. JOD with 3 decimals, `Asia/Amman`, country code `+962`.
6. Batches and FEFO; expired or blocked stock is never sold; stock is safe under concurrency.

## Figures in the reports

| Figure | Meaning |
|---|---|
| Net sales (`revenue`) | Non-cancelled orders minus returned goods, **whether paid or not**. |
| Paid (`paid`, and `spent` per customer) | Money received: paid orders minus refunds. |
| Pending (`unpaid`) | What is still to be collected on non-cancelled orders, after returns. |

- `internal.order_money` computes paid and pending once per order; every report reads it.
- Order lines keep the product's name. When a product is deleted its lines lose the link (`product_id` is null), so top products group those lines by the saved name and mark them `is_deleted`, and "by category" shows them under "Other (deleted products)". `internal.sold_lines` does this.
- The storefront's best sellers (`internal.product_sales`) still rank existing products only.

## Security model

There are two walls, and the frontend is never trusted.

1. **Grants (what each API role may call at all).**
   - `anon`/`authenticated` can read public catalog functions and their own data.
   - Customer-facing writes (`quote_order`, `place_order`, `track_order`, newsletter) are granted to `service_role` only and are called by the Next.js server.
   - Dashboard functions are granted to `authenticated`, and each one starts with `require_access(...)`.
   - The `internal` schema has `USAGE` for `authenticated`, but the only executable function there is `internal.sellable_qty` (needed by the stock views). This is asserted by a test.
2. **RLS (which rows).** Enabled on every table; see the table below.

Every `SECURITY DEFINER` function uses `set search_path = ''` and fully qualified names.

Error messages are stable keys (for example `out_of_stock` or `forbidden`) that the UI translates. They never contain internal details.

### RLS audit (38 tables, RLS enabled on all)

| Table | Policies | Who |
|---|---|---|
| `products`, `categories`, `product_variants`, `option_groups`, `product_options` | `read_active`/`read_visible` (select), `admin_all` | Public sees active, published rows only; admin manages. |
| `store_settings` | `read_public` (select), `admin_all` | Public sees only keys marked public. |
| `order_types`, `delivery_zones`, `order_statuses` | `read_enabled`/`read_active`/`read_all`, `admin_all` | Public reads what checkout needs. |
| `order_status_transitions` | `team_read`, `admin_all` | |
| `orders` | `read_orders` (select) | Owner or team. **No direct writes**: orders change only through engine functions. |
| `order_items`, `order_item_options`, `payments`, `order_status_history` | `via_order` / `via_item` (select) | Visible when the parent order is visible. |
| `order_notes`, `order_returns`, `order_return_items`, `refunds` | `team_read` (select) | Never visible to customers (internal notes stay internal). |
| `customers` | `own_or_staff` (select), `own_update` | |
| `addresses` | `own_all`, `staff_read` | |
| `profiles` | `own_read`, `own_update` | Role changes are impossible here; roles live in `user_roles`. |
| `user_roles` | `own_read`, `admin_all` | Last-admin trigger protects against lock-out. |
| `inventory`, `inventory_batches`, `suppliers`, `supplier_items`, `purchase_orders`, `purchase_order_items` | `team_read`, `warehouse_write`, `admin_all` | |
| `inventory_transactions`, `purchase_receipts`, `purchase_receipt_items` | `team_read` (select) | Written only by engine functions. `inventory_transactions` is immutable (trigger), as are `audit_log`, `order_status_history` and `order_return_items`. |
| `job_runs` | `team_read` | |
| `audit_log` | `admin_read` | |
| `newsletter_subscribers` | `admin_read`, `admin_delete` | |
| `rate_limits`, `security_events` | none | Closed to API roles; only definer functions touch them (`admin_security_events` for admins). |

Storage: bucket `media` (public read; images only; 3 MB). Insert, update and delete are admin-only through `storage.objects` policies.

## Configuration (no invented business facts)

`0900_config` sets **neutral, safe defaults**, which the dashboard's launch checklist lists until someone confirms them:

| Setting | Default | Notes |
|---|---|---|
| Tax | rate 0, `confirmed = false` | |
| Opening hours | none | The store is treated as open. |
| Contact details | empty | |
| Delivery | fee 0 / minimum 0 until zones are created | The demo seed adds two clearly named demo zones. |
| Pickup / delivery | pickup enabled, delivery disabled | `0900_config` started the other way round; `20261213000200` switched them. |
| Payments | cash enabled (paid on pickup); online disabled | See DEPLOYMENT → Payments. |

Re-running the migration never overwrites existing settings (`on conflict do nothing`).

The only brand fact used is "since 1987", which appears on the supplied official logo. No certifications, health claims, prices or policies were invented. Demo catalog prices exist only in the demo seed, flagged `is_demo`.

## Scheduled jobs

| Job | Schedule (UTC) | Amman time | What it does |
|---|---|---|---|
| `mad-write-off-expired` | `5 21 * * *` | 00:05 | Writes off expired batches, one ledger row each. |
| `mad-purge-old-data` | `30 0 * * 5` | Friday 03:30 | Retention per `retention` settings: expired rate-limit rows, raw gateway payloads on payments, long-unsubscribed newsletter rows, old audit entries. |

Both can be run manually from the dashboard (role-checked) and are recorded in `job_runs`.

## First admin

Nobody can make themselves admin through the API. After the owner's account exists (sign up, or create it in Supabase → Authentication), use either option:

```bash
DATABASE_URL='postgres://…' node scripts/create-admin.mjs owner@example.com 'a-long-temporary-password' "Owner Name"
```

or run this in the Supabase SQL editor (as the database owner):

```sql
select internal.bootstrap_admin('owner@example.com');
```

Later team members are added from **Dashboard → Settings → Team**, which needs `SUPABASE_SERVICE_ROLE_KEY` on the server.

## Demo data

`supabase/seed.sql` loads a demo catalog and up to 26 demo orders, placed through the real engine with whichever way of ordering is enabled (orders that run out of stock are skipped). Before launch, use **Dashboard → Settings → Demo data → Remove demo data**, or run `select public.purge_demo_data();` as an admin.

It deletes only:

- rows flagged `is_demo`: orders with their payments, returns, history and stock movements; customers with no other orders; products with their stock; categories; suppliers; and delivery zones no order uses;
- discount codes starting with `DEMO` that no order used;
- purchase orders that contain a demo product, and purchase receipts left without any item.

Orders and customers created by hand while testing are **not** flagged, so it does not remove them.
