-- =====================================================================
-- 0100 schema — Marj Alhamam Dairy
-- Adapted from SQL-Template-v2 (01_schema.sql). See docs/DATABASE.md for the
-- KEEP / MODIFY / DEFER / REMOVE decisions behind every change.
--
-- Money: numeric(12,3) — JOD uses 3 decimals (fils).
-- Never store secrets (payment keys, service role key) in this database.
-- =====================================================================

-- ============ Enumerations ============
-- Roles: admin = everything; staff = orders, customers, returns, delivery;
-- warehouse = inventory, batches, suppliers, purchasing. (Template's "driver" role is
-- deferred together with fleet management.)
create type public.app_role       as enum ('admin', 'staff', 'warehouse');
create type public.payment_method as enum ('cash', 'online');
-- voided: an unpaid payment of a cancelled / fully returned order (nothing to collect).
create type public.payment_status as enum ('pending', 'paid', 'failed', 'refunded', 'partially_refunded', 'voided');
create type public.discount_type  as enum ('percent', 'fixed');
create type public.refund_status  as enum ('pending', 'completed', 'failed');
create type public.return_condition as enum ('resellable', 'damaged');
-- Every quantity change is one immutable row in inventory_transactions.
-- (production_in / production_out removed: manufacturing is deferred.)
create type public.stock_txn_type as enum (
  'opening',           -- opening balance
  'purchase_receipt',  -- received from a supplier
  'purchase_return',   -- returned to a supplier
  'sale',              -- sold (FEFO allocation)
  'sale_cancel',       -- order cancelled before shipping: back to the same batch
  'customer_return',   -- goods came back from a customer (resellable or damaged)
  'adjustment',        -- manual correction (reason required)
  'count_correction',  -- stock count difference
  'waste_expired',     -- written off: expired
  'waste_damaged'      -- written off: damaged (incl. damaged customer returns)
);

-- ============ Accounts & roles ============
create table public.profiles (
  id                 uuid primary key references auth.users (id) on delete cascade,
  full_name          text,
  phone              text,
  preferred_language text not null default 'ar' check (preferred_language in ('en', 'ar')),
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);

-- A row here makes a user part of the team. A person may hold several roles.
create table public.user_roles (
  user_id    uuid not null references auth.users (id) on delete cascade,
  role       public.app_role not null,
  created_at timestamptz not null default now(),
  primary key (user_id, role)
);

-- ============ Settings ============
-- key/value JSON. is_public = readable by the storefront.
create table public.store_settings (
  key        text primary key check (key ~ '^[a-z][a-z0-9_]{1,40}$'),
  value      jsonb not null,
  is_public  boolean not null default false,
  updated_at timestamptz not null default now()
);

-- ============ Order types (configurable) ============
create table public.order_types (
  key               text primary key check (key ~ '^[a-z][a-z0-9_]{1,30}$'),
  name_en           text not null,
  name_ar           text not null,
  needs_address     boolean not null default false,
  fee               numeric(12,3) not null default 0 check (fee >= 0),
  min_order         numeric(12,3) not null default 0 check (min_order >= 0),
  allows_schedule   boolean not null default false,
  requires_schedule boolean not null default false,
  is_enabled        boolean not null default true,
  sort_order        int not null default 0,
  check (not requires_schedule or allows_schedule)
);

-- ============ Order statuses (canonical lifecycle) ============
-- new → confirmed → packed → shipped → delivered, plus cancelled and returned.
--   is_cancelled  : cancellation BEFORE shipping — restocks everything, releases the discount,
--                   voids the unpaid payment, excluded from revenue.
--   set_by_system : cannot be chosen by staff; only set by a function (returned ← process_return).
create table public.order_statuses (
  key           text primary key check (key ~ '^[a-z][a-z0-9_]{1,30}$'),
  name_en       text not null,
  name_ar       text not null,
  sort_order    int not null default 0,
  is_initial    boolean not null default false,
  is_final      boolean not null default false,
  is_cancelled  boolean not null default false,
  set_by_system boolean not null default false,
  check (not is_cancelled or is_final),
  check (not (is_initial and is_final))
);
create unique index one_initial_status on public.order_statuses ((true)) where is_initial;

-- Allowed transitions. A status with no rows here may move anywhere (until final).
create table public.order_status_transitions (
  from_status text not null references public.order_statuses (key) on update cascade on delete cascade,
  to_status   text not null references public.order_statuses (key) on update cascade on delete cascade,
  primary key (from_status, to_status),
  check (from_status <> to_status)
);

-- ============ Catalog ============
create table public.categories (
  id             uuid primary key default gen_random_uuid(),
  slug           text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name_en        text not null,
  name_ar        text not null,
  description_en text not null default '',
  description_ar text not null default '',
  image_path     text,
  visual         jsonb not null default '{}' check (jsonb_typeof(visual) = 'object'),  -- art direction: tint, form
  sort_order     int  not null default 0,
  is_active      boolean not null default true,
  is_demo        boolean not null default false,
  created_at     timestamptz not null default now()
);

create table public.products (
  id               uuid primary key default gen_random_uuid(),
  category_id      uuid not null references public.categories (id) on delete restrict,
  slug             text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  sku              text unique,
  name_en          text not null,
  name_ar          text not null,
  description_en   text not null default '',
  description_ar   text not null default '',
  image_path       text,                          -- primary image (storage path or /public URL)
  gallery          text[] not null default '{}',  -- extra images
  base_price       numeric(12,3) not null check (base_price >= 0),
  compare_at_price numeric(12,3),                 -- previous price, shown struck through
  is_active        boolean not null default true, -- false = archived (hidden everywhere public)
  is_available     boolean not null default true, -- merchandising switch: can be ordered
  is_featured      boolean not null default false,
  attributes       jsonb not null default '{}',   -- size label, storage note, visual {form, tint}...
  sort_order       int  not null default 0,
  is_demo          boolean not null default false,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  check (compare_at_price is null or compare_at_price > base_price),
  check (jsonb_typeof(attributes) = 'object')
);

create table public.product_variants (
  id           uuid primary key default gen_random_uuid(),
  product_id   uuid not null references public.products (id) on delete cascade,
  sku          text unique,
  name_en      text not null,
  name_ar      text not null,
  price_delta  numeric(12,3) not null default 0,
  is_default   boolean not null default false,
  is_available boolean not null default true,
  sort_order   int not null default 0
);
create unique index one_default_variant on public.product_variants (product_id) where is_default;

create table public.option_groups (
  id          uuid primary key default gen_random_uuid(),
  product_id  uuid not null references public.products (id) on delete cascade,
  key         text not null,
  name_en     text not null,
  name_ar     text not null,
  min_select  int not null default 0 check (min_select >= 0),
  max_select  int check (max_select >= 1),
  sort_order  int not null default 0,
  unique (product_id, key),
  check (max_select is null or max_select >= min_select)
);

create table public.product_options (
  id           uuid primary key default gen_random_uuid(),
  group_id     uuid not null references public.option_groups (id) on delete cascade,
  name_en      text not null,
  name_ar      text not null,
  price_delta  numeric(12,3) not null default 0,
  is_default   boolean not null default false,
  is_available boolean not null default true,
  sort_order   int not null default 0
);

-- ============ Customers ============
-- Identified by phone, so guests can order without an account.
create table public.customers (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid references auth.users (id) on delete set null,
  full_name  text not null,
  phone      text not null unique,
  email      text,
  is_demo    boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Saved addresses belong to the account (never to a phone number).
create table public.addresses (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references auth.users (id) on delete cascade,
  label        text,
  line1        text not null check (length(btrim(line1)) between 3 and 300),
  area         text,
  city         text,
  zone_id      uuid,
  instructions text,
  latitude     numeric(9,6),
  longitude    numeric(9,6),
  is_default   boolean not null default false,
  created_at   timestamptz not null default now()
);
create unique index one_default_address on public.addresses (user_id) where is_default;

-- ============ Discounts & promotions ============
create table public.discount_codes (
  id                    uuid primary key default gen_random_uuid(),
  code                  text not null unique check (code = upper(code) and code ~ '^[A-Z0-9_-]{3,32}$'),
  type                  public.discount_type not null,
  value                 numeric(12,3) not null check (value > 0),
  min_order             numeric(12,3) not null default 0 check (min_order >= 0),
  order_types           text[],
  starts_at             timestamptz,
  expires_at            timestamptz,
  max_uses              int check (max_uses > 0),
  max_uses_per_customer int check (max_uses_per_customer > 0),
  used_count            int not null default 0 check (used_count >= 0),
  is_active             boolean not null default true,
  -- Promotion surface: only codes marked public are announced on the storefront.
  is_public             boolean not null default false,
  promo_title_en        text,
  promo_title_ar        text,
  created_at            timestamptz not null default now(),
  check (type <> 'percent' or value <= 100),
  check (starts_at is null or expires_at is null or expires_at > starts_at)
);

-- ============ Delivery zones ============
create table public.delivery_zones (
  id                 uuid primary key default gen_random_uuid(),
  name_en            text not null,
  name_ar            text not null,
  areas              text[] not null default '{}',
  fee                numeric(12,3) not null default 0 check (fee >= 0),
  min_order          numeric(12,3) not null default 0 check (min_order >= 0),
  free_delivery_over numeric(12,3) check (free_delivery_over > 0),
  estimated_minutes  int check (estimated_minutes > 0),
  is_active          boolean not null default true,
  sort_order         int not null default 0,
  is_demo            boolean not null default false
);
alter table public.addresses add constraint addresses_zone_fk foreign key (zone_id) references public.delivery_zones (id) on delete set null;

-- ============ Orders ============
create table public.orders (
  id                  uuid primary key default gen_random_uuid(),
  reference           text not null unique,
  client_request_id   uuid unique,                   -- idempotency key from checkout (double-submit safe)
  user_id             uuid references auth.users (id) on delete set null,
  customer_id         uuid not null references public.customers (id) on delete restrict,
  customer_name       text not null,
  customer_phone      text not null,
  customer_email      text,
  order_type          text not null references public.order_types (key) on update cascade on delete restrict,
  status              text not null references public.order_statuses (key) on update cascade on delete restrict,
  delivery_area       text,
  delivery_address    text,
  delivery_directions text,
  zone_id             uuid references public.delivery_zones (id) on delete set null,
  scheduled_for       timestamptz,
  notes               text,                          -- customer's delivery notes (visible to the customer)
  subtotal            numeric(12,3) not null default 0 check (subtotal >= 0),
  discount_total      numeric(12,3) not null default 0 check (discount_total >= 0),
  fee_total           numeric(12,3) not null default 0 check (fee_total >= 0),
  tax_total           numeric(12,3) not null default 0 check (tax_total >= 0),
  total               numeric(12,3) not null default 0 check (total >= 0),
  returned_total      numeric(12,3) not null default 0 check (returned_total >= 0),  -- net value of returned goods
  currency            char(3) not null,
  discount_code_id    uuid references public.discount_codes (id) on delete set null,
  cancel_reason       text,
  cancelled_at        timestamptz,
  delivered_at        timestamptz,
  is_demo             boolean not null default false,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  check (returned_total <= total)
);

-- Names and prices are copied into the order: later catalog edits never change history.
create table public.order_items (
  id                uuid primary key default gen_random_uuid(),
  order_id          uuid not null references public.orders (id) on delete cascade,
  product_id        uuid references public.products (id) on delete set null,
  variant_id        uuid references public.product_variants (id) on delete set null,
  inventory_id      uuid,
  product_name_en   text not null,
  product_name_ar   text not null,
  variant_name_en   text,
  variant_name_ar   text,
  unit_price        numeric(12,3) not null check (unit_price >= 0),
  quantity          int not null check (quantity > 0),
  returned_quantity int not null default 0 check (returned_quantity >= 0),
  line_total        numeric(12,3) generated always as (unit_price * quantity) stored,
  check (returned_quantity <= quantity)              -- hard stop: never return more than purchased
);

create table public.order_item_options (
  id            uuid primary key default gen_random_uuid(),
  order_item_id uuid not null references public.order_items (id) on delete cascade,
  option_id     uuid references public.product_options (id) on delete set null,
  group_name_en text not null,
  group_name_ar text not null,
  name_en       text not null,
  name_ar       text not null,
  price_delta   numeric(12,3) not null default 0
);

-- Never store card data. Online payments keep only the gateway reference.
create table public.payments (
  id               uuid primary key default gen_random_uuid(),
  order_id         uuid not null references public.orders (id) on delete cascade,
  method           public.payment_method not null,
  provider         text,
  status           public.payment_status not null default 'pending',
  amount           numeric(12,3) not null check (amount >= 0),   -- amount due / paid
  currency         char(3) not null,
  transaction_ref  text,
  failure_reason   text,
  provider_payload jsonb,
  paid_at          timestamptz,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);
create unique index payments_provider_ref on public.payments (provider, transaction_ref) where transaction_ref is not null;

-- Internal team notes — never visible to customers.
create table public.order_notes (
  id         uuid primary key default gen_random_uuid(),
  order_id   uuid not null references public.orders (id) on delete cascade,
  author_id  uuid default auth.uid() references auth.users (id) on delete set null,
  body       text not null check (length(btrim(body)) between 1 and 2000),
  created_at timestamptz not null default now()
);

create table public.order_status_history (
  id          bigint generated always as identity primary key,
  order_id    uuid not null references public.orders (id) on delete cascade,
  from_status text,
  status      text not null,
  note        text,
  changed_by  uuid,
  changed_at  timestamptz not null default now()
);

-- ============ Returns & refunds (separated from cancellation) ============
-- A return document groups returned lines; each line records its condition.
create table public.order_returns (
  id                uuid primary key default gen_random_uuid(),
  reference         text not null unique,
  order_id          uuid not null references public.orders (id) on delete restrict,
  client_request_id uuid unique,                     -- idempotency: the same request never creates two returns
  reason            text not null check (length(btrim(reason)) between 2 and 500),
  notes             text,
  is_full_return    boolean not null default false,
  goods_value       numeric(12,3) not null default 0 check (goods_value >= 0),  -- net of the order discount
  created_by        uuid default auth.uid() references auth.users (id) on delete set null,
  created_at        timestamptz not null default now()
);

create table public.order_return_items (
  id                 uuid primary key default gen_random_uuid(),
  return_id          uuid not null references public.order_returns (id) on delete restrict,
  order_item_id      uuid not null references public.order_items (id) on delete restrict,
  quantity           int not null check (quantity > 0),
  condition          public.return_condition not null,
  restocked_quantity int not null default 0 check (restocked_quantity >= 0),
  unit_price         numeric(12,3) not null check (unit_price >= 0),
  check (restocked_quantity <= quantity)
);

create table public.refunds (
  id           uuid primary key default gen_random_uuid(),
  order_id     uuid not null references public.orders (id) on delete restrict,
  return_id    uuid references public.order_returns (id) on delete restrict,
  amount       numeric(12,3) not null check (amount > 0),
  method       public.payment_method not null,
  status       public.refund_status not null default 'pending',
  reason       text not null check (length(btrim(reason)) between 2 and 500),
  reference    text,                                -- cash voucher number or gateway refund id
  created_by   uuid default auth.uid() references auth.users (id) on delete set null,
  created_at   timestamptz not null default now(),
  processed_by uuid references auth.users (id) on delete set null,
  processed_at timestamptz
);

-- =====================================================================
-- Inventory (single central stock location — multi-warehouse deferred)
-- =====================================================================
-- One row per product and per variant, created automatically.
-- quantity is the on-hand balance and is ONLY changed by inventory_transactions.
create table public.inventory (
  id                      uuid primary key default gen_random_uuid(),
  product_id              uuid not null references public.products (id) on delete cascade,
  variant_id              uuid references public.product_variants (id) on delete cascade,
  unit                    text not null default 'pcs',
  track_stock             boolean not null default false,
  track_batches           boolean not null default false,  -- lot + expiry tracking, FEFO
  quantity                numeric(14,3) not null default 0 check (quantity >= 0),
  low_stock_threshold     numeric(14,3) not null default 5 check (low_stock_threshold >= 0),
  expiry_alert_days       int check (expiry_alert_days >= 0),
  min_sale_shelf_days     int not null default 0 check (min_sale_shelf_days >= 0),
  default_shelf_life_days int check (default_shelf_life_days > 0),
  last_cost               numeric(12,3) check (last_cost >= 0),
  updated_at              timestamptz not null default now(),
  unique nulls not distinct (product_id, variant_id),
  check (not track_batches or track_stock)
);

create table public.suppliers (
  id                 uuid primary key default gen_random_uuid(),
  name               text not null check (length(btrim(name)) between 2 and 160),
  contact_name       text,
  phone              text,
  email              text,
  address            text,
  tax_number         text,
  payment_terms_days int check (payment_terms_days >= 0),
  notes              text,
  is_active          boolean not null default true,
  is_demo            boolean not null default false,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);

create table public.supplier_items (
  supplier_id  uuid not null references public.suppliers (id) on delete cascade,
  inventory_id uuid not null references public.inventory (id) on delete cascade,
  supplier_sku text,
  default_cost numeric(12,3) check (default_cost >= 0),
  is_preferred boolean not null default false,
  primary key (supplier_id, inventory_id)
);

-- Batches (lots). Every quantity received becomes a batch with production + expiry dates.
create table public.inventory_batches (
  id               uuid primary key default gen_random_uuid(),
  inventory_id     uuid not null references public.inventory (id) on delete restrict,
  lot_number       text not null,
  production_date  date,
  expiry_date      date,                            -- null = non-perishable
  received_at      timestamptz not null default clock_timestamp(),
  initial_quantity numeric(14,3) not null default 0 check (initial_quantity >= 0),
  quantity         numeric(14,3) not null default 0 check (quantity >= 0),
  unit_cost        numeric(12,3) check (unit_cost >= 0),
  supplier_id      uuid references public.suppliers (id) on delete set null,
  is_blocked       boolean not null default false,  -- quality hold / recall: never sold
  blocked_reason   text,
  notes            text,
  created_at       timestamptz not null default now(),
  unique (inventory_id, lot_number),
  check (expiry_date is null or production_date is null or expiry_date >= production_date),
  check (not is_blocked or length(btrim(coalesce(blocked_reason, ''))) >= 2)
);

-- ============ Purchasing ============
create table public.purchase_orders (
  id            uuid primary key default gen_random_uuid(),
  reference     text not null unique,
  supplier_id   uuid not null references public.suppliers (id) on delete restrict,
  status        text not null default 'draft'
                check (status in ('draft', 'ordered', 'partially_received', 'received', 'cancelled')),
  order_date    date not null default current_date,
  expected_date date,
  subtotal      numeric(14,3) not null default 0,
  tax_total     numeric(14,3) not null default 0 check (tax_total >= 0),
  shipping_cost numeric(14,3) not null default 0 check (shipping_cost >= 0),
  total         numeric(14,3) not null default 0,
  currency      char(3) not null,
  notes         text,
  created_by    uuid default auth.uid() references auth.users (id) on delete set null,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create table public.purchase_order_items (
  id                uuid primary key default gen_random_uuid(),
  purchase_order_id uuid not null references public.purchase_orders (id) on delete cascade,
  inventory_id      uuid not null references public.inventory (id) on delete restrict,
  quantity_ordered  numeric(14,3) not null check (quantity_ordered > 0),
  quantity_received numeric(14,3) not null default 0 check (quantity_received >= 0),
  unit_cost         numeric(12,3) not null check (unit_cost >= 0),
  line_total        numeric(14,3) generated always as (quantity_ordered * unit_cost) stored,
  notes             text
);

create table public.purchase_receipts (
  id                uuid primary key default gen_random_uuid(),
  reference         text not null unique,
  purchase_order_id uuid references public.purchase_orders (id) on delete restrict,
  supplier_id       uuid not null references public.suppliers (id) on delete restrict,
  invoice_number    text,
  received_at       timestamptz not null default now(),
  received_by       uuid default auth.uid() references auth.users (id) on delete set null,
  total_cost        numeric(14,3) not null default 0,
  notes             text
);

create table public.purchase_receipt_items (
  id                uuid primary key default gen_random_uuid(),
  receipt_id        uuid not null references public.purchase_receipts (id) on delete restrict,
  po_item_id        uuid references public.purchase_order_items (id) on delete restrict,
  inventory_id      uuid not null references public.inventory (id) on delete restrict,
  batch_id          uuid references public.inventory_batches (id) on delete restrict,
  quantity          numeric(14,3) not null check (quantity >= 0),
  quantity_rejected numeric(14,3) not null default 0 check (quantity_rejected >= 0),
  rejection_reason  text,
  unit_cost         numeric(12,3) not null check (unit_cost >= 0),
  check (quantity > 0 or quantity_rejected > 0)
);

-- ============ Stock ledger ============
-- Positive = in, negative = out. balance_after = item balance after the movement.
-- Rows are immutable: mistakes are corrected with a new movement.
create table public.inventory_transactions (
  id                  bigint generated always as identity primary key,
  inventory_id        uuid not null references public.inventory (id) on delete restrict,
  batch_id            uuid references public.inventory_batches (id) on delete restrict,
  type                public.stock_txn_type not null,
  quantity            numeric(14,3) not null check (quantity <> 0),
  unit_cost           numeric(12,3),
  balance_after       numeric(14,3),
  reason              text,
  order_id            uuid references public.orders (id) on delete restrict,
  order_item_id       uuid references public.order_items (id) on delete restrict,
  order_return_id     uuid references public.order_returns (id) on delete restrict,
  purchase_receipt_id uuid references public.purchase_receipts (id) on delete restrict,
  source              text not null default 'user' check (source in ('user', 'system', 'job')),
  created_by          uuid default auth.uid(),
  created_at          timestamptz not null default now()
);

alter table public.order_items
  add constraint order_items_inventory_fk foreign key (inventory_id) references public.inventory (id) on delete set null;

-- =====================================================================
-- System
-- =====================================================================
create table public.audit_log (
  id         bigint generated always as identity primary key,
  table_name text not null,
  record_id  text,
  action     text not null check (action in ('INSERT', 'UPDATE', 'DELETE')),
  old_data   jsonb,
  new_data   jsonb,
  changed_by uuid,
  changed_at timestamptz not null default now()
);

create table public.rate_limits (
  bucket       text not null,
  key          text not null,
  window_start timestamptz not null default now(),
  hits         int not null default 0,
  primary key (bucket, key)
);

-- Scheduled / manual maintenance runs (write-offs, retention purge).
create table public.job_runs (
  id          bigint generated always as identity primary key,
  job         text not null,
  source      text not null check (source in ('cron', 'manual')),
  started_at  timestamptz not null default clock_timestamp(),
  finished_at timestamptz,
  ok          boolean,
  result      jsonb,
  error       text,
  run_by      uuid
);

create table public.newsletter_subscribers (
  id                uuid primary key default gen_random_uuid(),
  email             text not null,
  locale            text not null default 'ar' check (locale in ('ar', 'en')),
  unsubscribe_token uuid not null default gen_random_uuid() unique,
  unsubscribed_at   timestamptz,
  created_at        timestamptz not null default now()
);
create unique index newsletter_email on public.newsletter_subscribers (lower(email));

-- ============ Indexes ============
create index on public.products (category_id);
create index on public.products (is_featured) where is_featured;
create index on public.products (created_at desc);
create index on public.product_variants (product_id);
create index on public.option_groups (product_id);
create index on public.product_options (group_id);
create index on public.customers (user_id);
create index on public.addresses (user_id);
create index on public.orders (user_id);
create index on public.orders (customer_id);
create index on public.orders (status, created_at desc);
create index on public.orders (created_at desc);
create index on public.orders (discount_code_id);
create index on public.orders (zone_id);
create index on public.orders (customer_phone);
create index on public.order_items (order_id);
create index on public.order_items (product_id);
create index on public.order_items (inventory_id);
create index on public.order_item_options (order_item_id);
create index on public.payments (order_id);
create index on public.order_notes (order_id);
create index on public.order_status_history (order_id);
create index on public.order_returns (order_id);
create index on public.order_return_items (return_id);
create index on public.order_return_items (order_item_id);
create index on public.refunds (order_id);
create index on public.refunds (return_id);
create index on public.inventory (variant_id);
create index on public.supplier_items (inventory_id);
create index on public.inventory_batches (inventory_id, expiry_date) where quantity > 0;
create index on public.inventory_batches (expiry_date) where quantity > 0;
create index on public.inventory_batches (supplier_id);
create index on public.purchase_orders (supplier_id);
create index on public.purchase_orders (status);
create index on public.purchase_order_items (purchase_order_id);
create index on public.purchase_order_items (inventory_id);
create index on public.purchase_receipts (purchase_order_id);
create index on public.purchase_receipts (supplier_id);
create index on public.purchase_receipt_items (receipt_id);
create index on public.purchase_receipt_items (po_item_id);
create index on public.purchase_receipt_items (batch_id);
create index on public.inventory_transactions (inventory_id, created_at desc);
create index on public.inventory_transactions (batch_id);
create index on public.inventory_transactions (order_id);
create index on public.inventory_transactions (order_item_id);
create index on public.inventory_transactions (order_return_id);
create index on public.inventory_transactions (purchase_receipt_id);
create index on public.inventory_transactions (type, created_at desc);
create index on public.audit_log (table_name, changed_at desc);
create index on public.rate_limits (window_start);
create index on public.job_runs (job, started_at desc);
