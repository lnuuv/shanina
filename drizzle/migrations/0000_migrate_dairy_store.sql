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
grant all on public.profiles to service_role;
grant select, insert, update, delete on public.profiles to authenticated;
alter table public.profiles enable row level security;


-- A row here makes a user part of the team. A person may hold several roles.
create table public.user_roles (
  user_id    uuid not null references auth.users (id) on delete cascade,
  role       public.app_role not null,
  created_at timestamptz not null default now(),
  primary key (user_id, role)
);
grant all on public.user_roles to service_role;
grant select, insert, update, delete on public.user_roles to authenticated;
alter table public.user_roles enable row level security;


-- ============ Settings ============
-- key/value JSON. is_public = readable by the storefront.
create table public.store_settings (
  key        text primary key check (key ~ '^[a-z][a-z0-9_]{1,40}$'),
  value      jsonb not null,
  is_public  boolean not null default false,
  updated_at timestamptz not null default now()
);
grant all on public.store_settings to service_role;
grant select, insert, update, delete on public.store_settings to authenticated;
alter table public.store_settings enable row level security;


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
grant all on public.order_types to service_role;
grant select, insert, update, delete on public.order_types to authenticated;
alter table public.order_types enable row level security;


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
grant all on public.order_statuses to service_role;
grant select, insert, update, delete on public.order_statuses to authenticated;
alter table public.order_statuses enable row level security;

create unique index one_initial_status on public.order_statuses ((true)) where is_initial;

-- Allowed transitions. A status with no rows here may move anywhere (until final).
create table public.order_status_transitions (
  from_status text not null references public.order_statuses (key) on update cascade on delete cascade,
  to_status   text not null references public.order_statuses (key) on update cascade on delete cascade,
  primary key (from_status, to_status),
  check (from_status <> to_status)
);
grant all on public.order_status_transitions to service_role;
grant select, insert, update, delete on public.order_status_transitions to authenticated;
alter table public.order_status_transitions enable row level security;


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
grant all on public.categories to service_role;
grant select, insert, update, delete on public.categories to authenticated;
alter table public.categories enable row level security;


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
grant all on public.products to service_role;
grant select, insert, update, delete on public.products to authenticated;
alter table public.products enable row level security;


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
grant all on public.product_variants to service_role;
grant select, insert, update, delete on public.product_variants to authenticated;
alter table public.product_variants enable row level security;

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
grant all on public.option_groups to service_role;
grant select, insert, update, delete on public.option_groups to authenticated;
alter table public.option_groups enable row level security;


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
grant all on public.product_options to service_role;
grant select, insert, update, delete on public.product_options to authenticated;
alter table public.product_options enable row level security;


-- ============ Customers ============
-- Identified by phone, so guests can order without an account.
create table public.customers (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid,
  full_name  text not null,
  phone      text not null unique,
  email      text,
  is_demo    boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
grant all on public.customers to service_role;
grant select, insert, update, delete on public.customers to authenticated;
alter table public.customers enable row level security;


-- Saved addresses belong to the account (never to a phone number).
create table public.addresses (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null,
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
grant all on public.addresses to service_role;
grant select, insert, update, delete on public.addresses to authenticated;
alter table public.addresses enable row level security;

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
grant all on public.discount_codes to service_role;
grant select, insert, update, delete on public.discount_codes to authenticated;
alter table public.discount_codes enable row level security;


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
grant all on public.delivery_zones to service_role;
grant select, insert, update, delete on public.delivery_zones to authenticated;
alter table public.delivery_zones enable row level security;

alter table public.addresses add constraint addresses_zone_fk foreign key (zone_id) references public.delivery_zones (id) on delete set null;

-- ============ Orders ============
create table public.orders (
  id                  uuid primary key default gen_random_uuid(),
  reference           text not null unique,
  client_request_id   uuid unique,                   -- idempotency key from checkout (double-submit safe)
  user_id             uuid,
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
grant all on public.orders to service_role;
grant select, insert, update, delete on public.orders to authenticated;
alter table public.orders enable row level security;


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
grant all on public.order_items to service_role;
grant select, insert, update, delete on public.order_items to authenticated;
alter table public.order_items enable row level security;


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
grant all on public.order_item_options to service_role;
grant select, insert, update, delete on public.order_item_options to authenticated;
alter table public.order_item_options enable row level security;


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
grant all on public.payments to service_role;
grant select, insert, update, delete on public.payments to authenticated;
alter table public.payments enable row level security;

create unique index payments_provider_ref on public.payments (provider, transaction_ref) where transaction_ref is not null;

-- Internal team notes — never visible to customers.
create table public.order_notes (
  id         uuid primary key default gen_random_uuid(),
  order_id   uuid not null references public.orders (id) on delete cascade,
  author_id  uuid default auth.uid(),
  body       text not null check (length(btrim(body)) between 1 and 2000),
  created_at timestamptz not null default now()
);
grant all on public.order_notes to service_role;
grant select, insert, update, delete on public.order_notes to authenticated;
alter table public.order_notes enable row level security;


create table public.order_status_history (
  id          bigint generated always as identity primary key,
  order_id    uuid not null references public.orders (id) on delete cascade,
  from_status text,
  status      text not null,
  note        text,
  changed_by  uuid,
  changed_at  timestamptz not null default now()
);
grant all on public.order_status_history to service_role;
grant select, insert, update, delete on public.order_status_history to authenticated;
alter table public.order_status_history enable row level security;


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
  created_by        uuid default auth.uid(),
  created_at        timestamptz not null default now()
);
grant all on public.order_returns to service_role;
grant select, insert, update, delete on public.order_returns to authenticated;
alter table public.order_returns enable row level security;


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
grant all on public.order_return_items to service_role;
grant select, insert, update, delete on public.order_return_items to authenticated;
alter table public.order_return_items enable row level security;


create table public.refunds (
  id           uuid primary key default gen_random_uuid(),
  order_id     uuid not null references public.orders (id) on delete restrict,
  return_id    uuid references public.order_returns (id) on delete restrict,
  amount       numeric(12,3) not null check (amount > 0),
  method       public.payment_method not null,
  status       public.refund_status not null default 'pending',
  reason       text not null check (length(btrim(reason)) between 2 and 500),
  reference    text,                                -- cash voucher number or gateway refund id
  created_by   uuid default auth.uid(),
  created_at   timestamptz not null default now(),
  processed_by uuid,
  processed_at timestamptz
);
grant all on public.refunds to service_role;
grant select, insert, update, delete on public.refunds to authenticated;
alter table public.refunds enable row level security;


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
grant all on public.inventory to service_role;
grant select, insert, update, delete on public.inventory to authenticated;
alter table public.inventory enable row level security;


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
grant all on public.suppliers to service_role;
grant select, insert, update, delete on public.suppliers to authenticated;
alter table public.suppliers enable row level security;


create table public.supplier_items (
  supplier_id  uuid not null references public.suppliers (id) on delete cascade,
  inventory_id uuid not null references public.inventory (id) on delete cascade,
  supplier_sku text,
  default_cost numeric(12,3) check (default_cost >= 0),
  is_preferred boolean not null default false,
  primary key (supplier_id, inventory_id)
);
grant all on public.supplier_items to service_role;
grant select, insert, update, delete on public.supplier_items to authenticated;
alter table public.supplier_items enable row level security;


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
grant all on public.inventory_batches to service_role;
grant select, insert, update, delete on public.inventory_batches to authenticated;
alter table public.inventory_batches enable row level security;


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
  created_by    uuid default auth.uid(),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
grant all on public.purchase_orders to service_role;
grant select, insert, update, delete on public.purchase_orders to authenticated;
alter table public.purchase_orders enable row level security;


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
grant all on public.purchase_order_items to service_role;
grant select, insert, update, delete on public.purchase_order_items to authenticated;
alter table public.purchase_order_items enable row level security;


create table public.purchase_receipts (
  id                uuid primary key default gen_random_uuid(),
  reference         text not null unique,
  purchase_order_id uuid references public.purchase_orders (id) on delete restrict,
  supplier_id       uuid not null references public.suppliers (id) on delete restrict,
  invoice_number    text,
  received_at       timestamptz not null default now(),
  received_by       uuid default auth.uid(),
  total_cost        numeric(14,3) not null default 0,
  notes             text
);
grant all on public.purchase_receipts to service_role;
grant select, insert, update, delete on public.purchase_receipts to authenticated;
alter table public.purchase_receipts enable row level security;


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
grant all on public.purchase_receipt_items to service_role;
grant select, insert, update, delete on public.purchase_receipt_items to authenticated;
alter table public.purchase_receipt_items enable row level security;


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
grant all on public.inventory_transactions to service_role;
grant select, insert, update, delete on public.inventory_transactions to authenticated;
alter table public.inventory_transactions enable row level security;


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
grant all on public.audit_log to service_role;
grant select, insert, update, delete on public.audit_log to authenticated;
alter table public.audit_log enable row level security;


create table public.rate_limits (
  bucket       text not null,
  key          text not null,
  window_start timestamptz not null default now(),
  hits         int not null default 0,
  primary key (bucket, key)
);
grant all on public.rate_limits to service_role;
grant select, insert, update, delete on public.rate_limits to authenticated;
alter table public.rate_limits enable row level security;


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
grant all on public.job_runs to service_role;
grant select, insert, update, delete on public.job_runs to authenticated;
alter table public.job_runs enable row level security;


create table public.newsletter_subscribers (
  id                uuid primary key default gen_random_uuid(),
  email             text not null,
  locale            text not null default 'ar' check (locale in ('ar', 'en')),
  unsubscribe_token uuid not null default gen_random_uuid() unique,
  unsubscribed_at   timestamptz,
  created_at        timestamptz not null default now()
);
grant all on public.newsletter_subscribers to service_role;
grant select, insert, update, delete on public.newsletter_subscribers to authenticated;
alter table public.newsletter_subscribers enable row level security;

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

-- =====================================================================
-- 0200 core — roles, settings, phone numbers, rate limits, audit, immutability
-- Adapted from template 02_functions_core.sql.
--
-- SECURITY CHANGE vs template: the template's assert_allowed() let any caller WITHOUT
-- a user (auth.uid() is null) through, assuming it was the server or a cron job. That made
-- every privileged function fully open to anyone the function was ever granted to by mistake.
-- Here every privileged entry point checks the caller's role strictly (require_access), and
-- scheduled jobs run through the non-exposed "internal" schema instead (see 0700).
-- Error messages are stable English keys (e.g. out_of_stock) that the UI translates.
-- =====================================================================

-- Non-exposed schema for engine code and jobs. PostgREST only exposes "public".
create schema if not exists internal;
revoke all on schema internal from public;
-- Functions created here later are never executable by API roles unless granted explicitly.
alter default privileges in schema internal revoke execute on functions from public;

-- ============ Generic helpers ============
create function public.set_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin new.updated_at := now(); return new; end $$;

create function public.has_role(p_role public.app_role) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.user_roles where user_id = (select auth.uid()) and role = p_role)
$$;

create function public.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$ select public.has_role('admin'::public.app_role) $$;

-- Order desk: admin + staff
create function public.is_staff() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.user_roles where user_id = (select auth.uid()) and role in ('admin', 'staff'))
$$;

-- Stock & purchasing: admin + warehouse
create function public.is_warehouse() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.user_roles where user_id = (select auth.uid()) and role in ('admin', 'warehouse'))
$$;

-- Anyone on the team
create function public.is_team() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.user_roles where user_id = (select auth.uid()))
$$;

create function public.my_roles() returns text[]
language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(role::text order by role), '{}') from public.user_roles where user_id = (select auth.uid())
$$;

-- Strict guard: a signed-in user with the right role, nothing else.
create function public.require_access(p_ok boolean) returns void
language plpgsql stable set search_path = '' as $$
begin
  if (select auth.uid()) is null or not coalesce(p_ok, false) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
end $$;

create function public.setting(p_key text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select value from public.store_settings where key = p_key
$$;

create function public.money_round(n numeric) returns numeric
language sql stable security definer set search_path = '' as $$
  select round(n, coalesce((public.setting('currency') ->> 'decimals')::int, 3))
$$;

create function public.try_uuid(p text) returns uuid
language plpgsql immutable set search_path = '' as $$
begin return p::uuid; exception when others then return null; end $$;

create function public.store_timezone() returns text
language sql stable security definer set search_path = '' as $$
  select coalesce(public.setting('hours') ->> 'timezone', 'Asia/Amman')
$$;

-- "Today" in the store's timezone (expiry dates are local dates).
create function public.local_today() returns date
language sql stable security definer set search_path = '' as $$
  select (now() at time zone public.store_timezone())::date
$$;

create function public.new_reference(p_prefix text) returns text
language sql volatile set search_path = '' as $$
  select upper(p_prefix) || '-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8))
$$;

-- ============ Phone normalisation ============
-- 0791234567, 00962791234567, +962 79 123 4567, ٠٧٩١٢٣٤٥٦٧ → +962791234567. null if invalid.
create function public.normalize_phone(p text) returns text
language plpgsql stable security definer set search_path = '' as $$
declare
  cfg   jsonb := coalesce(public.setting('phone'), '{}');
  cc    text  := nullif(regexp_replace(coalesce(cfg ->> 'country_code', ''), '[^0-9]', '', 'g'), '');
  trunk text  := coalesce(cfg ->> 'trunk_prefix', '0');
  s     text;
begin
  s := translate(coalesce(p, ''), '٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹', '01234567890123456789');
  s := regexp_replace(s, '[^0-9+]', '', 'g');
  if s = '' then return null; end if;
  if s like '00%' then
    s := '+' || substr(s, 3);
  elsif s not like '+%' then
    if cc is null then
      s := '+' || s;
    elsif s like cc || '%' and length(s) >= length(cc) + 8 then
      s := '+' || s;
    elsif trunk <> '' and s like trunk || '%' then
      s := '+' || cc || substr(s, length(trunk) + 1);
    else
      s := '+' || cc || s;
    end if;
  end if;
  if cc is not null and trunk <> '' and s like '+' || cc || trunk || '%' then
    s := '+' || cc || substr(s, length(cc) + length(trunk) + 2);
  end if;
  if s !~ '^\+[1-9][0-9]{7,14}$' then return null; end if;
  return s;
end $$;

create function public.normalize_phone_column() returns trigger
language plpgsql set search_path = '' as $$
declare v text;
begin
  if new.phone is null or new.phone like 'deleted:%' then return new; end if;
  v := public.normalize_phone(new.phone);
  if v is null then
    if tg_argv[0] = 'strict' then raise exception 'invalid_phone'; end if;
    return new;
  end if;
  new.phone := v;
  return new;
end $$;
create trigger customers_phone before insert or update of phone on public.customers
  for each row execute function public.normalize_phone_column('strict');
create trigger suppliers_phone before insert or update of phone on public.suppliers
  for each row execute function public.normalize_phone_column('lenient');
create trigger profiles_phone before insert or update of phone on public.profiles
  for each row execute function public.normalize_phone_column('lenient');

-- ============ Rate limiting ============
-- Records one hit; raises rate_limited past p_max within the window. p_max null/0 = no limit.
-- The client IP is passed in by the application server (the only caller of the public
-- order/track endpoints), so limits apply to real visitors, not to the server's own IP.
create function public.rate_limit_hit(p_bucket text, p_key text, p_max int, p_window_seconds int) returns void
language plpgsql security definer set search_path = '' as $$
declare v_hits int;
begin
  if p_key is null or btrim(p_key) = '' or coalesce(p_max, 0) <= 0 then return; end if;
  insert into public.rate_limits as r (bucket, key, window_start, hits) values (p_bucket, p_key, now(), 1)
  on conflict (bucket, key) do update
    set hits = case when r.window_start < now() - make_interval(secs => p_window_seconds) then 1 else r.hits + 1 end,
        window_start = case when r.window_start < now() - make_interval(secs => p_window_seconds) then now() else r.window_start end
  returning hits into v_hits;
  if v_hits > p_max then raise exception 'rate_limited'; end if;
end $$;

-- Peek without counting: true when the key is currently over its limit.
create function public.rate_limit_blocked(p_bucket text, p_key text, p_max int, p_window_seconds int) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(p_max, 0) > 0 and p_key is not null and exists (
    select 1 from public.rate_limits
     where bucket = p_bucket and key = p_key and hits >= p_max
       and window_start >= now() - make_interval(secs => p_window_seconds))
$$;

-- ============ Opening hours ============
-- No "days" object configured = always open (hours not yet confirmed by the business).
create function public.is_open_at(p_at timestamptz) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare
  h jsonb := public.setting('hours');
  loc timestamp; t time; d jsonb; y jsonb; o time; c time;
begin
  if h is null or jsonb_typeof(h -> 'days') is distinct from 'object' or h -> 'days' = '{}'::jsonb then return true; end if;
  loc := p_at at time zone coalesce(h ->> 'timezone', 'Asia/Amman');
  t := loc::time;
  d := h -> 'days' -> lower(to_char(loc, 'dy'));
  y := h -> 'days' -> lower(to_char(loc - interval '1 day', 'dy'));
  if d ? 'open' and d ? 'close' and not coalesce((d ->> 'closed')::boolean, false) then
    o := (d ->> 'open')::time; c := (d ->> 'close')::time;
    if c > o then
      if t >= o and t < c then return true; end if;
    elsif t >= o then
      return true;
    end if;
  end if;
  if y ? 'open' and y ? 'close' and not coalesce((y ->> 'closed')::boolean, false) then
    o := (y ->> 'open')::time; c := (y ->> 'close')::time;
    if c <= o and t < c then return true; end if;
  end if;
  return false;
end $$;

create function public.is_open_now() returns boolean
language sql stable security definer set search_path = '' as $$ select public.is_open_at(now()) $$;

create function public.can_transition(p_from text, p_to text) returns boolean
language sql stable security definer set search_path = '' as $$
  select p_from is not distinct from p_to
      or (not exists (select 1 from public.order_status_transitions where from_status = p_from)
          or exists (select 1 from public.order_status_transitions where from_status = p_from and to_status = p_to))
$$;

-- ============ Accounts ============
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, full_name, phone)
  values (new.id, new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'phone')
  on conflict do nothing;
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

-- The last admin can never be removed or demoted (also blocks deleting that auth user).
create function public.protect_last_admin() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if old.role = 'admin' and (tg_op = 'DELETE' or new.role <> 'admin' or new.user_id <> old.user_id)
     and not exists (select 1 from public.user_roles where role = 'admin' and user_id <> old.user_id) then
    raise exception 'last_admin';
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end $$;
create trigger user_roles_last_admin before update or delete on public.user_roles
  for each row execute function public.protect_last_admin();

-- ============ updated_at ============
do $$ declare t text; begin
  foreach t in array array['profiles', 'products', 'customers', 'orders', 'payments', 'inventory', 'store_settings',
                           'suppliers', 'purchase_orders'] loop
    execute format('create trigger set_updated_at before update on public.%I for each row execute function public.set_updated_at()', t);
  end loop;
end $$;

-- ============ Audit log ============
-- Stores only changed fields (before/after), who and when. Counters with their own ledgers are skipped.
create function public.audit_row() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  ignored text[] := array['updated_at', 'quantity', 'used_count', 'quantity_received', 'subtotal', 'total'];
  o jsonb := case when tg_op <> 'INSERT' then to_jsonb(old) end;
  n jsonb := case when tg_op <> 'DELETE' then to_jsonb(new) end;
  r jsonb := coalesce(n, o);
  d_old jsonb; d_new jsonb;
begin
  if tg_op = 'UPDATE' then
    select jsonb_object_agg(k, o -> k), jsonb_object_agg(k, n -> k) into d_old, d_new
      from jsonb_object_keys(n) k
     where k <> all (ignored) and (n -> k) is distinct from (o -> k);
    if d_new is null then return null; end if;
  else
    d_old := o; d_new := n;
  end if;
  insert into public.audit_log (table_name, record_id, action, old_data, new_data, changed_by)
  values (tg_table_name, coalesce(r ->> 'id', r ->> 'key', r ->> 'user_id', r ->> 'code'), tg_op, d_old, d_new, (select auth.uid()));
  return null;
end $$;

do $$ declare t text; begin
  foreach t in array array['products', 'product_variants', 'product_options', 'option_groups', 'categories',
                           'store_settings', 'discount_codes', 'user_roles', 'order_types', 'order_statuses',
                           'inventory', 'inventory_batches', 'suppliers', 'supplier_items', 'purchase_orders',
                           'purchase_order_items', 'delivery_zones', 'refunds'] loop
    execute format('create trigger audit after insert or update or delete on public.%I for each row execute function public.audit_row()', t);
  end loop;
end $$;

-- Ledgers are append-only. Corrections are new rows.
create function public.forbid_change() returns trigger
language plpgsql set search_path = '' as $$
begin
  if current_setting('app.allow_purge', true) = 'on' then
    return case when tg_op = 'DELETE' then old else new end;   -- retention purge / demo purge only
  end if;
  raise exception 'immutable_record';
end $$;
do $$ declare t text; begin
  foreach t in array array['inventory_transactions', 'audit_log', 'order_status_history', 'order_return_items'] loop
    execute format('create trigger immutable before update or delete on public.%I for each row execute function public.forbid_change()', t);
  end loop;
end $$;

-- ============ Payment data protection ============
create function public.strip_sensitive(j jsonb) returns jsonb
language plpgsql immutable set search_path = '' as $$
declare k text; v jsonb; out jsonb;
  pat constant text := '(card|pan$|cvv|cvc|csc|expiry|exp_month|exp_year|expiration|security_code|account_number|iban|password|secret|pin$)';
begin
  if j is null then return null; end if;
  if jsonb_typeof(j) = 'object' then
    out := '{}';
    for k, v in select * from jsonb_each(j) loop
      if lower(k) !~ pat then out := out || jsonb_build_object(k, public.strip_sensitive(v)); end if;
    end loop;
    return out;
  elsif jsonb_typeof(j) = 'array' then
    select coalesce(jsonb_agg(public.strip_sensitive(e)), '[]') into out from jsonb_array_elements(j) e;
    return out;
  end if;
  return j;
end $$;

create function public.sanitize_payment() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.provider_payload := public.strip_sensitive(new.provider_payload);
  return new;
end $$;
create trigger payments_sanitize before insert or update of provider_payload on public.payments
  for each row execute function public.sanitize_payment();

-- ============ Small rules ============
create function public.check_option_defaults() returns trigger
language plpgsql set search_path = '' as $$
declare v_max int; v_n int;
begin
  select max_select into v_max from public.option_groups where id = new.group_id;
  select count(*) into v_n from public.product_options where group_id = new.group_id and is_default and id <> new.id;
  if v_max is not null and v_n + 1 > v_max then raise exception 'too_many_defaults'; end if;
  return new;
end $$;
create trigger product_options_defaults before insert or update of is_default, group_id on public.product_options
  for each row when (new.is_default) execute function public.check_option_defaults();

create function public.single_default_address() returns trigger
language plpgsql set search_path = '' as $$
begin
  update public.addresses set is_default = false where user_id = new.user_id and id <> new.id and is_default;
  return new;
end $$;
create trigger addresses_single_default before insert or update of is_default on public.addresses
  for each row when (new.is_default) execute function public.single_default_address();

create function public.set_default_address(p_id uuid) returns void
language sql security invoker set search_path = '' as $$
  update public.addresses set is_default = true where id = p_id and user_id = (select auth.uid());
$$;

-- =====================================================================
-- 0300 inventory — items, batches (lots), FEFO, warehouse operations, purchasing
-- Adapted from template 03_functions_inventory.sql (materials/recipes/production deferred).
--
-- Golden rule: quantities are NEVER edited directly. Every change is a row in
-- inventory_transactions, and that row updates the batch and item balances.
-- =====================================================================

-- ============ Inventory items ============
-- Every product and variant gets an inventory row automatically (tracking off until enabled).
create function public.add_inventory_row() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_table_name = 'products' then
    insert into public.inventory (product_id) values (new.id) on conflict do nothing;
  else
    insert into public.inventory (product_id, variant_id) values (new.product_id, new.id) on conflict do nothing;
  end if;
  return null;
end $$;
create trigger products_inventory after insert on public.products         for each row execute function public.add_inventory_row();
create trigger variants_inventory after insert on public.product_variants for each row execute function public.add_inventory_row();

-- Switching tracking modes requires a zero balance so no quantity is ever left without a batch.
create function public.guard_inventory_settings() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.track_batches is distinct from old.track_batches and old.quantity <> 0 then
    raise exception 'stock_must_be_zero';
  end if;
  if not new.track_stock and old.track_stock and old.quantity <> 0 then
    raise exception 'stock_must_be_zero';
  end if;
  return new;
end $$;
create trigger inventory_settings_guard before update of track_batches, track_stock on public.inventory
  for each row execute function public.guard_inventory_settings();

-- NOTE (MODIFY vs template): the template flipped products.is_available to false when stock hit
-- zero. Availability is now DERIVED from sellable stock (see internal.sellable_qty), so a product
-- returns to "in stock" as soon as fresh batches arrive, and is_available stays a purely
-- editorial switch that the system never overrides.

-- ============ Applying a movement ============
create function public.apply_stock_txn() returns trigger
language plpgsql security definer set search_path = '' as $$
declare inv public.inventory; b public.inventory_batches;
begin
  select * into inv from public.inventory where id = new.inventory_id for update;
  if not found then raise exception 'invalid_inventory'; end if;
  if not inv.track_stock then raise exception 'stock_not_tracked'; end if;
  if inv.track_batches and new.batch_id is null then raise exception 'batch_required'; end if;
  if not inv.track_batches and new.batch_id is not null then raise exception 'batch_not_tracked'; end if;

  if new.batch_id is not null then
    select * into b from public.inventory_batches where id = new.batch_id for update;
    if b.inventory_id <> new.inventory_id then raise exception 'batch_mismatch'; end if;
    if b.quantity + new.quantity < 0 then raise exception 'insufficient_stock'; end if;
    update public.inventory_batches set quantity = quantity + new.quantity where id = b.id;
    new.unit_cost := coalesce(new.unit_cost, b.unit_cost);
  end if;

  if inv.quantity + new.quantity < 0 then raise exception 'insufficient_stock'; end if;
  update public.inventory set quantity = quantity + new.quantity where id = inv.id;
  new.balance_after := inv.quantity + new.quantity;
  new.unit_cost := coalesce(new.unit_cost, inv.last_cost);
  new.created_by := coalesce(new.created_by, (select auth.uid()));
  new.created_at := now();
  return new;
end $$;
create trigger apply_stock_txn before insert on public.inventory_transactions
  for each row execute function public.apply_stock_txn();

-- ============ Sellable stock ============
-- What can actually be sold today: excludes blocked batches, expired batches and batches
-- closer to expiry than min_sale_shelf_days. null = stock not tracked (unlimited).
create function internal.sellable_qty(p_inventory_id uuid) returns numeric
language sql stable security definer set search_path = '' as $$
  select case
    when not i.track_stock then null
    when not i.track_batches then i.quantity
    else coalesce((select sum(b.quantity) from public.inventory_batches b
                    where b.inventory_id = i.id and b.quantity > 0 and not b.is_blocked
                      and (b.expiry_date is null or b.expiry_date >= public.local_today() + i.min_sale_shelf_days)), 0)
  end
  from public.inventory i where i.id = p_inventory_id
$$;

-- The inventory row an order line draws from: the variant's if it tracks stock, else the product's.
create function internal.inventory_for(p_product_id uuid, p_variant_id uuid) returns uuid
language sql stable security definer set search_path = '' as $$
  select coalesce(
    (select id from public.inventory where p_variant_id is not null and variant_id = p_variant_id and track_stock),
    (select id from public.inventory where product_id = p_product_id and variant_id is null and track_stock))
$$;

-- ============ Internal helpers ============
create function internal.create_batch(p_inventory_id uuid, p_lot text, p_production_date date, p_expiry_date date,
                                      p_unit_cost numeric, p_supplier_id uuid, p_initial numeric)
returns public.inventory_batches
language plpgsql security definer set search_path = '' as $$
declare inv public.inventory; b public.inventory_batches; v_lot text := nullif(btrim(coalesce(p_lot, '')), '');
begin
  select * into inv from public.inventory where id = p_inventory_id;
  if v_lot is null then
    v_lot := to_char(public.local_today(), 'YYYYMMDD') || '-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 4));
  end if;
  if exists (select 1 from public.inventory_batches where inventory_id = p_inventory_id and lot_number = v_lot) then
    raise exception 'duplicate_lot';
  end if;
  if p_expiry_date is not null and p_production_date is not null and p_expiry_date < p_production_date then
    raise exception 'invalid_dates';
  end if;
  insert into public.inventory_batches (inventory_id, lot_number, production_date, expiry_date, initial_quantity, unit_cost, supplier_id)
  values (p_inventory_id, v_lot, p_production_date,
          coalesce(p_expiry_date, coalesce(p_production_date, public.local_today()) + inv.default_shelf_life_days),
          p_initial, p_unit_cost, p_supplier_id)
  returning * into b;
  return b;
end $$;

-- Take stock out. Batch-tracked items: First-Expired-First-Out unless a batch is given.
-- Order: earliest expiry, then oldest production, then oldest receipt. Never-expiring last.
--   p_ref: {"order_id", "order_item_id", "reason", "source"}
--   p_min_expiry: skip batches that expire before this date (sales use today + min_sale_shelf_days)
-- Returns the cost of what was taken.
create function internal.consume_stock(p_inventory_id uuid, p_qty numeric, p_type public.stock_txn_type,
                                       p_ref jsonb default '{}', p_batch_id uuid default null, p_min_expiry date default null)
returns numeric
language plpgsql security definer set search_path = '' as $$
declare
  inv public.inventory; b record; v_left numeric := p_qty; v_take numeric; v_cost numeric := 0;
  v_allow_blocked boolean := p_type in ('waste_expired', 'waste_damaged', 'adjustment', 'count_correction', 'purchase_return');
  v_source text := coalesce(p_ref ->> 'source', 'user');
begin
  if p_qty is null or p_qty <= 0 then raise exception 'invalid_quantity'; end if;
  -- Locking the item row serialises concurrent orders for the same item: the second
  -- order waits, then sees the reduced balance (no overselling of the last unit).
  select * into inv from public.inventory where id = p_inventory_id for update;
  if not found then raise exception 'invalid_inventory'; end if;

  if not inv.track_batches then
    if p_batch_id is not null then raise exception 'batch_not_tracked'; end if;
    if inv.quantity < p_qty then raise exception 'out_of_stock'; end if;
    insert into public.inventory_transactions (inventory_id, type, quantity, unit_cost, reason, order_id, order_item_id, source)
    values (p_inventory_id, p_type, -p_qty, inv.last_cost, p_ref ->> 'reason',
            public.try_uuid(p_ref ->> 'order_id'), public.try_uuid(p_ref ->> 'order_item_id'), v_source);
    return p_qty * coalesce(inv.last_cost, 0);
  end if;

  for b in
    select * from public.inventory_batches
     where inventory_id = p_inventory_id and quantity > 0
       and (p_batch_id is null or id = p_batch_id)
       and (v_allow_blocked or not is_blocked)
       and (p_min_expiry is null or expiry_date is null or expiry_date >= p_min_expiry)
     order by expiry_date nulls last, production_date nulls last, received_at, id
     for update
  loop
    v_take := least(v_left, b.quantity);
    insert into public.inventory_transactions (inventory_id, batch_id, type, quantity, unit_cost, reason,
                                               order_id, order_item_id, source)
    values (p_inventory_id, b.id, p_type, -v_take, b.unit_cost, p_ref ->> 'reason',
            public.try_uuid(p_ref ->> 'order_id'), public.try_uuid(p_ref ->> 'order_item_id'), v_source);
    v_cost := v_cost + v_take * coalesce(b.unit_cost, inv.last_cost, 0);
    v_left := v_left - v_take;
    exit when v_left = 0;
  end loop;
  if v_left > 0 then raise exception 'out_of_stock'; end if;
  return v_cost;
end $$;

-- ============ Warehouse operations (warehouse role) ============
-- New batch as opening stock or positive adjustment. (Suppliers: use receive_purchase.)
create function public.add_stock_batch(p_inventory_id uuid, p_quantity numeric, p_lot_number text default null,
                                       p_production_date date default null, p_expiry_date date default null,
                                       p_unit_cost numeric default null, p_reason text default null,
                                       p_type public.stock_txn_type default 'opening')
returns uuid
language plpgsql security definer set search_path = '' as $$
declare inv public.inventory; b public.inventory_batches;
begin
  perform public.require_access(public.is_warehouse());
  if p_type not in ('opening', 'adjustment') then raise exception 'invalid_type'; end if;
  if p_quantity is null or p_quantity <= 0 then raise exception 'invalid_quantity'; end if;
  select * into inv from public.inventory where id = p_inventory_id;
  if not found then raise exception 'invalid_inventory'; end if;
  if not inv.track_batches then raise exception 'batch_not_tracked'; end if;
  b := internal.create_batch(p_inventory_id, p_lot_number, p_production_date, p_expiry_date, p_unit_cost, null, p_quantity);
  insert into public.inventory_transactions (inventory_id, batch_id, type, quantity, unit_cost, reason)
  values (p_inventory_id, b.id, p_type, p_quantity, p_unit_cost, coalesce(nullif(btrim(p_reason), ''), 'opening stock'));
  if p_unit_cost is not null then update public.inventory set last_cost = p_unit_cost where id = p_inventory_id; end if;
  return b.id;
end $$;

-- Manual adjustment, damage / expiry write-off, or return to supplier. Reason required.
-- Outgoing movements on batch-tracked items without a batch are allocated FEFO.
create function public.adjust_stock(p_inventory_id uuid, p_quantity numeric, p_type public.stock_txn_type,
                                    p_reason text, p_batch_id uuid default null, p_unit_cost numeric default null)
returns numeric
language plpgsql security definer set search_path = '' as $$
declare v_qty numeric := p_quantity; v_bal numeric; inv public.inventory;
begin
  perform public.require_access(public.is_warehouse());
  if p_type not in ('opening', 'adjustment', 'waste_expired', 'waste_damaged', 'purchase_return') then
    raise exception 'invalid_type';
  end if;
  if coalesce(length(btrim(p_reason)), 0) < 2 then raise exception 'reason_required'; end if;
  if v_qty is null or v_qty = 0 then raise exception 'invalid_quantity'; end if;
  if p_type in ('waste_expired', 'waste_damaged', 'purchase_return') then v_qty := -abs(v_qty); end if;
  if p_type = 'opening' and v_qty < 0 then raise exception 'invalid_quantity'; end if;
  select * into inv from public.inventory where id = p_inventory_id;
  if not found then raise exception 'invalid_inventory'; end if;

  if v_qty < 0 and inv.track_batches and p_batch_id is null then
    perform internal.consume_stock(p_inventory_id, -v_qty, p_type, jsonb_build_object('reason', btrim(p_reason)));
  else
    insert into public.inventory_transactions (inventory_id, batch_id, type, quantity, unit_cost, reason)
    values (p_inventory_id, p_batch_id, p_type, v_qty, p_unit_cost, btrim(p_reason));
  end if;
  select quantity into v_bal from public.inventory where id = p_inventory_id;
  return v_bal;
end $$;

-- Stock count: enter what was physically counted; the difference is recorded as a correction.
create function public.count_stock(p_inventory_id uuid, p_counted numeric, p_batch_id uuid default null,
                                   p_reason text default 'stock count')
returns numeric
language plpgsql security definer set search_path = '' as $$
declare v_now numeric; v_diff numeric; inv public.inventory;
begin
  perform public.require_access(public.is_warehouse());
  if p_counted is null or p_counted < 0 then raise exception 'invalid_quantity'; end if;
  select * into inv from public.inventory where id = p_inventory_id for update;
  if not found then raise exception 'invalid_inventory'; end if;
  if inv.track_batches and p_batch_id is null then raise exception 'batch_required'; end if;
  if p_batch_id is not null then
    select quantity into v_now from public.inventory_batches where id = p_batch_id and inventory_id = p_inventory_id for update;
    if not found then raise exception 'batch_mismatch'; end if;
  else
    v_now := inv.quantity;
  end if;
  v_diff := p_counted - v_now;
  if v_diff <> 0 then
    insert into public.inventory_transactions (inventory_id, batch_id, type, quantity, reason)
    values (p_inventory_id, p_batch_id, 'count_correction', v_diff, coalesce(nullif(btrim(p_reason), ''), 'stock count'));
  end if;
  return v_diff;
end $$;

-- Quality hold / recall. A blocked batch is never sold; a reason is mandatory.
create function public.set_batch_block(p_batch_id uuid, p_blocked boolean, p_reason text default null) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.require_access(public.is_warehouse());
  if p_blocked and coalesce(length(btrim(p_reason)), 0) < 2 then raise exception 'reason_required'; end if;
  update public.inventory_batches
     set is_blocked = p_blocked, blocked_reason = case when p_blocked then btrim(p_reason) end
   where id = p_batch_id;
  if not found then raise exception 'invalid_batch'; end if;
end $$;

-- ============ Purchasing ============
create function public.purchase_order_defaults() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    new.reference := coalesce(new.reference,
      public.new_reference(coalesce(nullif(btrim(public.setting('purchasing') ->> 'po_prefix'), ''), 'PO')));
    new.currency := coalesce(new.currency, public.setting('currency') ->> 'code', 'JOD');
    if new.status not in ('draft', 'ordered') then raise exception 'invalid_status'; end if;
  elsif new.status is distinct from old.status then
    if old.status in ('received', 'cancelled') then raise exception 'purchase_order_locked'; end if;
    if new.status in ('partially_received', 'received') and coalesce(current_setting('app.receiving', true), '') <> 'on' then
      raise exception 'status_set_by_receiving';
    end if;
    if new.status = 'cancelled' and exists (select 1 from public.purchase_order_items
                                            where purchase_order_id = new.id and quantity_received > 0) then
      raise exception 'cannot_cancel_received';
    end if;
    if new.status = 'draft' and old.status <> 'draft' then raise exception 'invalid_status'; end if;
  end if;
  new.total := new.subtotal + new.tax_total + new.shipping_cost;
  return new;
end $$;
create trigger purchase_orders_defaults before insert or update on public.purchase_orders
  for each row execute function public.purchase_order_defaults();

create function public.guard_po_items() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_status text; v_po uuid := coalesce(new.purchase_order_id, old.purchase_order_id);
begin
  if current_setting('app.allow_purge', true) = 'on' then
    return case when tg_op = 'DELETE' then old else new end;   -- demo purge only
  end if;
  select status into v_status from public.purchase_orders where id = v_po;
  if v_status in ('received', 'cancelled') and coalesce(current_setting('app.receiving', true), '') <> 'on' then
    raise exception 'purchase_order_locked';
  end if;
  if tg_op = 'DELETE' and old.quantity_received > 0 then raise exception 'below_received'; end if;
  if tg_op = 'UPDATE' then
    if new.quantity_ordered < new.quantity_received then raise exception 'below_received'; end if;
    if new.inventory_id <> old.inventory_id and old.quantity_received > 0 then raise exception 'below_received'; end if;
    if new.quantity_received <> old.quantity_received and coalesce(current_setting('app.receiving', true), '') <> 'on' then
      raise exception 'status_set_by_receiving';
    end if;
  end if;
  if tg_op = 'INSERT' and new.quantity_received <> 0 then raise exception 'status_set_by_receiving'; end if;
  return case when tg_op = 'DELETE' then old else new end;
end $$;
create trigger po_items_guard before insert or update or delete on public.purchase_order_items
  for each row execute function public.guard_po_items();

create function public.po_items_totals() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_po uuid := coalesce(new.purchase_order_id, old.purchase_order_id);
begin
  update public.purchase_orders
     set subtotal = coalesce((select sum(line_total) from public.purchase_order_items where purchase_order_id = v_po), 0)
   where id = v_po;
  return null;
end $$;
create trigger po_items_totals after insert or update or delete on public.purchase_order_items
  for each row execute function public.po_items_totals();

-- Receive goods, with or without a purchase order.
-- {
--   "purchase_order_id": "...",   (optional)        "supplier_id": "..." (required without a PO)
--   "invoice_number": "...", "notes": "...",
--   "items": [ { "po_item_id": "..." | "inventory_id": "...",
--                "quantity": 100, "quantity_rejected": 5, "rejection_reason": "...",
--                "unit_cost": 0.450, "lot_number": "...",
--                "production_date": "2026-12-01", "expiry_date": "2026-12-08" } ]
-- }
create function public.receive_purchase(payload jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  po public.purchase_orders; poi public.purchase_order_items; inv public.inventory; b public.inventory_batches;
  v_receipt uuid; v_ref text; v_supplier uuid; it jsonb;
  v_inv uuid; v_qty numeric; v_rej numeric; v_cost numeric; v_total numeric := 0; v_tol numeric;
  v_batch uuid; v_lines int := 0; v_pdate date; v_edate date;
begin
  perform public.require_access(public.is_warehouse());
  if jsonb_typeof(payload -> 'items') is distinct from 'array' or jsonb_array_length(payload -> 'items') = 0 then
    raise exception 'invalid_items';
  end if;
  v_tol := coalesce((public.setting('purchasing') ->> 'over_receipt_percent')::numeric, 0) / 100;

  if nullif(payload ->> 'purchase_order_id', '') is not null then
    select * into po from public.purchase_orders where id = public.try_uuid(payload ->> 'purchase_order_id') for update;
    if not found then raise exception 'invalid_purchase_order'; end if;
    if po.status not in ('ordered', 'partially_received') then raise exception 'purchase_order_locked'; end if;
    v_supplier := po.supplier_id;
  else
    v_supplier := public.try_uuid(payload ->> 'supplier_id');
    if not exists (select 1 from public.suppliers where id = v_supplier) then raise exception 'invalid_supplier'; end if;
  end if;

  v_ref := public.new_reference(coalesce(nullif(btrim(public.setting('purchasing') ->> 'receipt_prefix'), ''), 'GRN'));
  insert into public.purchase_receipts (reference, purchase_order_id, supplier_id, invoice_number, notes)
  values (v_ref, po.id, v_supplier, nullif(btrim(coalesce(payload ->> 'invoice_number', '')), ''),
          nullif(btrim(coalesce(payload ->> 'notes', '')), ''))
  returning id into v_receipt;

  perform set_config('app.receiving', 'on', true);
  for it in select value from jsonb_array_elements(payload -> 'items') loop
    v_lines := v_lines + 1;
    poi := null;
    if nullif(it ->> 'po_item_id', '') is not null then
      if po.id is null then raise exception 'invalid_purchase_order'; end if;
      select * into poi from public.purchase_order_items
       where id = public.try_uuid(it ->> 'po_item_id') and purchase_order_id = po.id for update;
      if not found then raise exception 'invalid_po_item'; end if;
      v_inv := poi.inventory_id;
    else
      v_inv := public.try_uuid(it ->> 'inventory_id');
    end if;
    select * into inv from public.inventory where id = v_inv;
    if not found then raise exception 'invalid_inventory'; end if;
    if not inv.track_stock then raise exception 'stock_not_tracked'; end if;

    begin
      v_qty   := coalesce((it ->> 'quantity')::numeric, 0);
      v_rej   := coalesce((it ->> 'quantity_rejected')::numeric, 0);
      v_cost  := coalesce((it ->> 'unit_cost')::numeric, poi.unit_cost);
      v_pdate := nullif(it ->> 'production_date', '')::date;
      v_edate := nullif(it ->> 'expiry_date', '')::date;
    exception when others then
      raise exception 'invalid_quantity';
    end;
    if v_qty < 0 or v_rej < 0 or (v_qty = 0 and v_rej = 0) then raise exception 'invalid_quantity'; end if;
    if v_cost is null or v_cost < 0 then raise exception 'cost_required'; end if;
    if v_rej > 0 and coalesce(length(btrim(it ->> 'rejection_reason')), 0) < 2 then raise exception 'reason_required'; end if;
    if poi.id is not null and poi.quantity_received + v_qty > poi.quantity_ordered * (1 + v_tol) then
      raise exception 'over_receipt';
    end if;
    -- Never receive already-expired goods into sellable stock.
    if v_qty > 0 and v_edate is not null and v_edate < public.local_today() then raise exception 'already_expired'; end if;

    v_batch := null;
    if v_qty > 0 then
      if inv.track_batches then
        b := internal.create_batch(v_inv, coalesce(nullif(it ->> 'lot_number', ''), v_ref || '-' || v_lines),
                                   v_pdate, v_edate, v_cost, v_supplier, v_qty);
        v_batch := b.id;
      end if;
      insert into public.inventory_transactions (inventory_id, batch_id, type, quantity, unit_cost, purchase_receipt_id, reason)
      values (v_inv, v_batch, 'purchase_receipt', v_qty, v_cost, v_receipt, v_ref);
      update public.inventory set last_cost = v_cost where id = v_inv;
    end if;

    insert into public.purchase_receipt_items (receipt_id, po_item_id, inventory_id, batch_id, quantity,
                                               quantity_rejected, rejection_reason, unit_cost)
    values (v_receipt, poi.id, v_inv, v_batch, v_qty, v_rej, nullif(btrim(coalesce(it ->> 'rejection_reason', '')), ''), v_cost);
    if poi.id is not null then
      update public.purchase_order_items set quantity_received = quantity_received + v_qty where id = poi.id;
    end if;
    v_total := v_total + v_qty * v_cost;
  end loop;

  update public.purchase_receipts set total_cost = v_total where id = v_receipt;
  if po.id is not null then
    update public.purchase_orders
       set status = case when not exists (select 1 from public.purchase_order_items
                                           where purchase_order_id = po.id and quantity_received < quantity_ordered)
                         then 'received' else 'partially_received' end
     where id = po.id;
  end if;
  perform set_config('app.receiving', 'off', true);
  return jsonb_build_object('reference', v_ref, 'receipt_id', v_receipt, 'total_cost', v_total);
end $$;

-- ============ Reporting views (respect the caller's RLS) ============
create function public.expiry_alert_days() returns int
language sql stable security definer set search_path = '' as $$
  select coalesce((public.setting('inventory') ->> 'expiry_alert_days')::int, 3)
$$;

create view public.stock_items with (security_invoker = true) as
select i.id as inventory_id,
       case when i.variant_id is not null then 'variant' else 'product' end as kind,
       i.product_id, i.variant_id,
       p.name_en || coalesce(' — ' || v.name_en, '') as name_en,
       p.name_ar || coalesce(' — ' || v.name_ar, '') as name_ar,
       coalesce(v.sku, p.sku) as sku,
       i.unit, i.track_stock, i.track_batches, i.quantity,
       internal.sellable_qty(i.id) as sellable_quantity,
       i.low_stock_threshold, i.last_cost,
       -- Batch-tracked stock is valued at each batch's own cost (falling back to the last cost);
       -- other stock at the last purchase cost. Unknown cost counts as 0 (never estimated).
       case when i.track_batches
            then coalesce((select round(sum(b.quantity * coalesce(b.unit_cost, i.last_cost, 0)), 3)
                             from public.inventory_batches b where b.inventory_id = i.id and b.quantity > 0), 0)
            else round(i.quantity * coalesce(i.last_cost, 0), 3) end as stock_value
  from public.inventory i
  join public.products p on p.id = i.product_id
  left join public.product_variants v on v.id = i.variant_id;

-- Low stock is measured on SELLABLE quantity: expired or blocked units do not count.
create view public.low_stock with (security_invoker = true) as
select * from public.stock_items where track_stock and sellable_quantity <= low_stock_threshold;

create view public.expiring_batches with (security_invoker = true) as
select b.id as batch_id, b.lot_number, s.inventory_id, s.kind, s.name_en, s.name_ar, s.unit,
       b.quantity, b.production_date, b.expiry_date,
       b.expiry_date - public.local_today() as days_left,
       case when b.expiry_date < public.local_today() then 'expired'
            when b.expiry_date = public.local_today() then 'expires_today'
            else 'expiring_soon' end as state,
       b.is_blocked, round(b.quantity * coalesce(b.unit_cost, i.last_cost, 0), 3) as value_at_risk
  from public.inventory_batches b
  join public.inventory i on i.id = b.inventory_id
  join public.stock_items s on s.inventory_id = b.inventory_id
 where b.quantity > 0 and b.expiry_date is not null
   and b.expiry_date <= public.local_today() + coalesce(i.expiry_alert_days, public.expiry_alert_days());

-- Recall support: who bought from a given batch.
create view public.batch_trace with (security_invoker = true) as
select b.id as batch_id, b.lot_number, s.name_en, s.name_ar,
       o.id as order_id, o.reference as order_reference, o.customer_name, o.customer_phone, o.created_at as ordered_at,
       -sum(t.quantity) as quantity
  from public.inventory_transactions t
  join public.inventory_batches b on b.id = t.batch_id
  join public.stock_items s on s.inventory_id = b.inventory_id
  join public.orders o on o.id = t.order_id
 where t.type in ('sale', 'sale_cancel', 'customer_return')
 group by b.id, b.lot_number, s.name_en, s.name_ar, o.id, o.reference, o.customer_name, o.customer_phone, o.created_at
having -sum(t.quantity) > 0;

create view public.stock_movement_summary with (security_invoker = true) as
select t.inventory_id, s.name_en, s.name_ar, t.type,
       (t.created_at at time zone public.store_timezone())::date as day,
       sum(t.quantity) as quantity, round(sum(t.quantity * coalesce(t.unit_cost, 0)), 3) as value
  from public.inventory_transactions t
  join public.stock_items s on s.inventory_id = t.inventory_id
 group by 1, 2, 3, 4, 5;

-- =====================================================================
-- 0400 orders — pricing engine, quote, place_order, lifecycle, cancellation,
--               tracking, payments, returns & refunds, newsletter
-- Adapted from template 04_functions_orders.sql.
--
-- Customer-facing entry points (quote_order, place_order, track_order, newsletter) are
-- granted to service_role ONLY: the Next.js server is the single gateway. It passes the
-- verified user id and the real client IP, which makes IP rate limits meaningful.
-- Every price, discount, fee, tax and total is computed here from the database.
-- =====================================================================

-- ============ Order defaults & lifecycle guards ============
create function public.set_order_defaults() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.reference is null then
    new.reference := upper(coalesce(nullif(btrim(public.setting('orders') ->> 'reference_prefix'), ''), 'MAD'))
                     || '-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8));
  end if;
  if new.status is null then
    select key into new.status from public.order_statuses where is_initial;
    if new.status is null then raise exception 'no_initial_status'; end if;
  end if;
  if new.currency is null then
    new.currency := coalesce(public.setting('currency') ->> 'code', 'JOD');
  end if;
  return new;
end $$;
create trigger orders_defaults before insert on public.orders for each row execute function public.set_order_defaults();

-- Final orders are locked; transitions must be allowed; system statuses (returned) can only be
-- set by the returns engine (app.system_status = on).
create function public.guard_order_status() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_system boolean := coalesce(current_setting('app.system_status', true), '') = 'on';
begin
  if not exists (select 1 from public.order_statuses where key = old.status) then return new; end if;  -- key rename
  if not exists (select 1 from public.order_statuses where key = new.status) then raise exception 'invalid_status'; end if;
  if exists (select 1 from public.order_statuses where key = old.status and is_final) and not v_system then
    raise exception 'order_closed';
  end if;
  if exists (select 1 from public.order_statuses where key = new.status and set_by_system) and not v_system then
    raise exception 'status_set_by_system';
  end if;
  if not public.can_transition(old.status, new.status) then raise exception 'invalid_transition'; end if;
  if exists (select 1 from public.order_statuses where key = new.status and is_cancelled) then
    new.cancelled_at := now();
  end if;
  if new.status = coalesce(public.setting('delivery') ->> 'status_on_delivered', 'delivered') then
    new.delivered_at := now();
  end if;
  return new;
end $$;
create trigger orders_guard before update of status on public.orders
  for each row when (old.status is distinct from new.status) execute function public.guard_order_status();

-- Status history + cancellation side effects (restock, discount release, payment void/refund)
-- + cash-on-delivery settlement when delivered.
create function public.on_order_status() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_old text := case when tg_op = 'UPDATE' then old.status end;
  t record; pay public.payments; inv public.inventory;
begin
  if tg_op = 'UPDATE' and not exists (select 1 from public.order_statuses where key = old.status) then
    return null;
  end if;
  insert into public.order_status_history (order_id, from_status, status, note, changed_by)
  values (new.id, v_old, new.status, nullif(current_setting('app.status_note', true), ''), (select auth.uid()));

  if tg_op = 'UPDATE'
     and exists (select 1 from public.order_statuses where key = new.status and is_cancelled)
     and not exists (select 1 from public.order_statuses where key = old.status and is_cancelled) then
    -- Every sale movement is reversed into the very batch it came from.
    -- Stock rows are locked in the same fixed order as place_order (no deadlocks with new orders).
    perform 1 from public.inventory
     where id in (select inventory_id from public.inventory_transactions where order_id = new.id and type = 'sale')
     order by id for update;
    for t in select * from public.inventory_transactions where order_id = new.id and type = 'sale' order by id loop
      select * into inv from public.inventory where id = t.inventory_id;
      if inv.track_stock and (t.batch_id is not null) = inv.track_batches then
        insert into public.inventory_transactions (inventory_id, batch_id, type, quantity, unit_cost, order_id, order_item_id, reason, source)
        values (t.inventory_id, t.batch_id, 'sale_cancel', -t.quantity, t.unit_cost, t.order_id, t.order_item_id, 'order cancelled', 'system');
      end if;
    end loop;
    if new.discount_code_id is not null then
      update public.discount_codes set used_count = greatest(used_count - 1, 0) where id = new.discount_code_id;
    end if;
    for pay in select * from public.payments where order_id = new.id for update loop
      if pay.status in ('pending', 'failed') then
        update public.payments set status = 'voided' where id = pay.id;
      elsif pay.status = 'paid' then
        insert into public.refunds (order_id, amount, method, reason, created_by)
        values (new.id, pay.amount, pay.method, 'order cancelled', (select auth.uid()));
      end if;
    end loop;
  end if;

  if tg_op = 'UPDATE' and new.status = coalesce(public.setting('delivery') ->> 'status_on_delivered', 'delivered')
     and coalesce((public.setting('payment') ->> 'cash_paid_on_delivery')::boolean, true) then
    update public.payments set status = 'paid'
     where order_id = new.id and method = 'cash' and status = 'pending' and amount > 0;
  end if;
  return null;
end $$;
create trigger orders_status_insert after insert on public.orders for each row execute function public.on_order_status();
create trigger orders_status_update after update of status on public.orders
  for each row when (old.status is distinct from new.status) execute function public.on_order_status();

create function public.set_paid_at() returns trigger
language plpgsql set search_path = '' as $$
begin if new.status = 'paid' and old.status <> 'paid' then new.paid_at := now(); end if; return new; end $$;
create trigger payments_paid_at before update of status on public.payments for each row execute function public.set_paid_at();

-- ============ Discounts ============
create function internal.discount_for(p_code text, p_subtotal numeric, p_order_type text default null, p_phone text default null)
returns table (discount_id uuid, amount numeric)
language plpgsql stable security definer set search_path = '' as $$
declare d public.discount_codes;
begin
  select * into d from public.discount_codes where code = upper(btrim(p_code)) and is_active;
  if not found
     or (d.starts_at is not null and d.starts_at > now())
     or (d.expires_at is not null and d.expires_at <= now())
     or (d.max_uses is not null and d.used_count >= d.max_uses)
     or (p_order_type is not null and d.order_types is not null and not (p_order_type = any (d.order_types))) then
    raise exception 'invalid_discount';
  end if;
  if d.max_uses_per_customer is not null and p_phone is not null
     and (select count(*) from public.orders o join public.order_statuses s on s.key = o.status
           where o.discount_code_id = d.id and o.customer_phone = p_phone and not s.is_cancelled) >= d.max_uses_per_customer then
    raise exception 'discount_limit_reached';
  end if;
  if p_subtotal < d.min_order then raise exception 'discount_min_order'; end if;
  discount_id := d.id;
  amount := least(p_subtotal, case d.type when 'percent' then public.money_round(p_subtotal * d.value / 100) else d.value end);
  return next;
end $$;

-- ============ Pricing engine (shared by quote_order and place_order) ============
-- Prices ONE cart line from the database. Raises a stable error key when the line is invalid.
-- Input: {"product_id", "variant_id"?, "quantity", "option_ids"?: [...]}
create function internal.price_item(it jsonb, p_max_qty int) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  pr public.products; vr public.product_variants; grp record;
  v_ids uuid[]; v_qty int; v_unit numeric; v_inv uuid; v_opts jsonb;
begin
  if jsonb_typeof(it) is distinct from 'object' then raise exception 'invalid_items'; end if;
  if coalesce(it ->> 'quantity', '') !~ '^[0-9]{1,4}$' then raise exception 'invalid_quantity'; end if;
  v_qty := (it ->> 'quantity')::int;
  if v_qty not between 1 and p_max_qty then raise exception 'invalid_quantity'; end if;

  select p.* into pr from public.products p join public.categories c on c.id = p.category_id
   where p.id = public.try_uuid(it ->> 'product_id') and p.is_active and p.is_available and c.is_active;
  if not found then raise exception 'product_unavailable'; end if;

  if nullif(it ->> 'variant_id', '') is null then
    select * into vr from public.product_variants where product_id = pr.id and is_default and is_available;
  else
    select * into vr from public.product_variants where id = public.try_uuid(it ->> 'variant_id') and product_id = pr.id;
    if not found then raise exception 'invalid_variant'; end if;
    if not vr.is_available then raise exception 'product_unavailable'; end if;
  end if;
  if vr.id is null and exists (select 1 from public.product_variants where product_id = pr.id) then
    raise exception 'variant_required';
  end if;

  if it ? 'option_ids' and jsonb_typeof(it -> 'option_ids') <> 'array' then raise exception 'invalid_option'; end if;
  select coalesce(array_agg(distinct public.try_uuid(x)), '{}') into v_ids
    from jsonb_array_elements_text(coalesce(it -> 'option_ids', '[]'::jsonb)) x;
  if array_position(v_ids, null) is not null then raise exception 'invalid_option'; end if;
  if (select count(*) from public.product_options o join public.option_groups g on g.id = o.group_id
       where g.product_id = pr.id and o.is_available and o.id = any (v_ids)) <> cardinality(v_ids) then
    raise exception 'invalid_option';
  end if;
  -- Required group left empty: fall back to its default option.
  v_ids := v_ids || coalesce((
    select array_agg(o.id) from public.option_groups g
      join public.product_options o on o.group_id = g.id and o.is_default and o.is_available
     where g.product_id = pr.id and g.min_select > 0
       and not exists (select 1 from public.product_options o2 where o2.group_id = g.id and o2.id = any (v_ids))
  ), '{}');
  for grp in
    select g.min_select, g.max_select,
           (select count(*) from public.product_options o where o.group_id = g.id and o.id = any (v_ids)) as n
      from public.option_groups g where g.product_id = pr.id
  loop
    if grp.n < grp.min_select then raise exception 'option_required'; end if;
    if grp.max_select is not null and grp.n > grp.max_select then raise exception 'option_conflict'; end if;
  end loop;

  v_unit := pr.base_price + coalesce(vr.price_delta, 0)
            + coalesce((select sum(price_delta) from public.product_options where id = any (v_ids)), 0);
  if v_unit < 0 then raise exception 'invalid_price'; end if;
  v_unit := public.money_round(v_unit);
  v_inv := internal.inventory_for(pr.id, vr.id);

  select coalesce(jsonb_agg(jsonb_build_object('id', o.id, 'group_name_en', g.name_en, 'group_name_ar', g.name_ar,
                                               'name_en', o.name_en, 'name_ar', o.name_ar, 'price_delta', o.price_delta)
                            order by g.sort_order, o.sort_order), '[]')
    into v_opts
    from public.product_options o join public.option_groups g on g.id = o.group_id where o.id = any (v_ids);

  return jsonb_build_object(
    'product_id', pr.id, 'variant_id', vr.id, 'inventory_id', v_inv, 'quantity', v_qty,
    'unit_price', v_unit, 'line_total', v_unit * v_qty,
    'slug', pr.slug, 'image_path', pr.image_path, 'visual', pr.attributes -> 'visual',
    'name_en', pr.name_en, 'name_ar', pr.name_ar, 'variant_name_en', vr.name_en, 'variant_name_ar', vr.name_ar,
    'option_ids', to_jsonb(v_ids), 'options', v_opts);
end $$;

-- Resolves order type + delivery zone into fee / minimum. Raises on invalid input.
create function internal.resolve_fulfilment(payload jsonb, p_strict boolean)
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  ot public.order_types; zn public.delivery_zones;
  v_dlv jsonb := coalesce(public.setting('delivery'), '{}');
  v_key text := nullif(payload ->> 'order_type', '');
  v_zone_required boolean := false;
begin
  if v_key is null and not p_strict then
    select * into ot from public.order_types where is_enabled order by sort_order limit 1;
  else
    select * into ot from public.order_types where key = v_key and is_enabled;
  end if;
  if ot.key is null then raise exception 'order_type_unavailable'; end if;

  if ot.needs_address then
    if nullif(payload ->> 'zone_id', '') is not null then
      select * into zn from public.delivery_zones where id = public.try_uuid(payload ->> 'zone_id') and is_active;
      if not found then raise exception 'invalid_zone'; end if;
    elsif coalesce((v_dlv ->> 'require_zone')::boolean, true)
          and exists (select 1 from public.delivery_zones where is_active) then
      v_zone_required := true;
      if p_strict then raise exception 'zone_required'; end if;
    end if;
  end if;

  return jsonb_build_object(
    'order_type', ot.key, 'order_type_name_en', ot.name_en, 'order_type_name_ar', ot.name_ar,
    'needs_address', ot.needs_address, 'allows_schedule', ot.allows_schedule, 'requires_schedule', ot.requires_schedule,
    'zone_id', zn.id, 'zone_name_en', zn.name_en, 'zone_name_ar', zn.name_ar, 'zone_required', v_zone_required,
    'estimated_minutes', zn.estimated_minutes,
    'fee', case when zn.id is not null then zn.fee else ot.fee end,
    'min_order', greatest(ot.min_order, coalesce(zn.min_order, 0)),
    'free_delivery_over', zn.free_delivery_over);
end $$;

-- Tax: inclusive (part of the price, shown for information) or exclusive (added on top).
create function internal.compute_tax(p_taxable numeric) returns numeric
language sql stable security definer set search_path = '' as $$
  select case when coalesce((public.setting('tax') ->> 'rate')::numeric, 0) <= 0 then 0
              when coalesce((public.setting('tax') ->> 'inclusive')::boolean, true)
                then public.money_round(p_taxable - p_taxable / (1 + (public.setting('tax') ->> 'rate')::numeric))
              else public.money_round(p_taxable * (public.setting('tax') ->> 'rate')::numeric) end
$$;

-- ============ Quote (read-only, no side effects) ============
-- Validates a cart against live catalog, stock, fulfilment and discount rules and returns the
-- authoritative numbers. Never raises for line problems: each line reports its own status so the
-- cart can self-heal (remove unavailable items, cap quantities, refresh prices).
create function public.quote_order(payload jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_ord   jsonb := coalesce(public.setting('orders'), '{}');
  v_taxs  jsonb := coalesce(public.setting('tax'), '{}');
  v_maxq  int   := coalesce((v_ord ->> 'max_quantity')::int, 50);
  v_maxit int   := coalesce((v_ord ->> 'max_items')::int, 50);
  v_code  text  := nullif(upper(btrim(coalesce(payload ->> 'discount_code', ''))), '');
  v_phone text  := public.normalize_phone(payload #>> '{customer,phone}');
  it jsonb; v_line jsonb; v_lines jsonb := '[]'; i int := 0;
  v_sub numeric := 0; v_disc numeric := 0; v_fee numeric := 0; v_tax numeric := 0; v_total numeric;
  v_ful jsonb; v_ful_err text; v_disc_err text; v_ok boolean := true; v_avail numeric; inv_need jsonb := '{}';
  k text; v_need numeric;
begin
  if jsonb_typeof(payload -> 'items') is distinct from 'array' then raise exception 'invalid_items'; end if;
  if jsonb_array_length(payload -> 'items') > v_maxit then raise exception 'invalid_items'; end if;

  for it in select value from jsonb_array_elements(payload -> 'items') loop
    i := i + 1;
    begin
      v_line := internal.price_item(it, v_maxq) || jsonb_build_object('index', i - 1, 'ok', true);
      if v_line ->> 'inventory_id' is not null then
        inv_need := jsonb_set(inv_need, array[v_line ->> 'inventory_id'],
                              to_jsonb(coalesce((inv_need ->> (v_line ->> 'inventory_id'))::numeric, 0) + (v_line ->> 'quantity')::numeric));
      end if;
    exception when others then
      v_line := jsonb_build_object('index', i - 1, 'ok', false, 'error', sqlerrm,
                                   'product_id', it ->> 'product_id', 'variant_id', it ->> 'variant_id',
                                   'quantity', it -> 'quantity', 'line_total', 0);
    end;
    v_lines := v_lines || jsonb_build_array(v_line);
  end loop;

  -- Stock: total requested per inventory item (several lines can share one item).
  for k, v_need in select key, value::numeric from jsonb_each_text(inv_need) loop
    v_avail := internal.sellable_qty(k::uuid);
    if v_avail is not null and v_avail < v_need then
      select coalesce(jsonb_agg(case when l ->> 'inventory_id' = k
                                     then l || jsonb_build_object('ok', false, 'error', 'out_of_stock', 'available', floor(v_avail))
                                     else l end order by (l ->> 'index')::int), '[]')
        into v_lines from jsonb_array_elements(v_lines) l;
    end if;
  end loop;

  select coalesce(sum((l ->> 'line_total')::numeric) filter (where (l ->> 'ok')::boolean), 0),
         bool_and((l ->> 'ok')::boolean)
    into v_sub, v_ok from jsonb_array_elements(v_lines) l;
  v_ok := coalesce(v_ok, false) and i > 0;

  begin
    v_ful := internal.resolve_fulfilment(payload, false);
  exception when others then
    v_ful_err := sqlerrm; v_ok := false;
    v_ful := jsonb_build_object('fee', 0, 'min_order', 0);
  end;
  v_fee := coalesce((v_ful ->> 'fee')::numeric, 0);
  if (v_ful ->> 'free_delivery_over') is not null and v_sub >= (v_ful ->> 'free_delivery_over')::numeric then v_fee := 0; end if;

  if v_code is not null then
    begin
      select d.amount into v_disc from internal.discount_for(v_code, v_sub, v_ful ->> 'order_type', v_phone) d;
    exception when others then
      v_disc_err := sqlerrm; v_disc := 0;
    end;
  end if;

  v_tax := internal.compute_tax(greatest(v_sub - v_disc, 0)
             + case when coalesce((v_taxs ->> 'apply_to_fee')::boolean, false) then v_fee else 0 end);
  v_total := greatest(v_sub - v_disc, 0) + v_fee
             + case when coalesce((v_taxs ->> 'inclusive')::boolean, true) then 0 else v_tax end;

  return jsonb_build_object(
    'lines', v_lines,
    'subtotal', v_sub,
    'discount', jsonb_build_object('code', v_code, 'amount', v_disc, 'error', v_disc_err),
    'fee', v_fee,
    'fulfilment', v_ful, 'fulfilment_error', v_ful_err,
    'below_min_order', v_sub < coalesce((v_ful ->> 'min_order')::numeric, 0),
    'tax', jsonb_build_object('rate', coalesce((v_taxs ->> 'rate')::numeric, 0),
                              'inclusive', coalesce((v_taxs ->> 'inclusive')::boolean, true), 'amount', v_tax),
    'total', v_total,
    'currency', coalesce(public.setting('currency') ->> 'code', 'JOD'),
    'accepting', coalesce((v_ord ->> 'accepting')::boolean, true)
                 and (not coalesce((v_ord ->> 'enforce_hours')::boolean, false) or public.is_open_now()),
    'can_checkout', v_ok and v_sub >= coalesce((v_ful ->> 'min_order')::numeric, 0)
                    and coalesce((v_ord ->> 'accepting')::boolean, true));
end $$;

-- ============ Place order (atomic) ============
-- {
--   "client_request_id": "uuid",              idempotency key (double submit returns the same order)
--   "customer": {"name", "phone", "email"?},
--   "order_type": "delivery",
--   "zone_id": "...", "address": {"area", "line1", "directions"},
--   "notes": "...", "payment_method": "cash", "discount_code": "...",
--   "items": [ {"product_id", "variant_id"?, "quantity", "option_ids"?} ]
-- }
-- p_user_id / p_client_ip are supplied by the application server (service_role only).
create function public.place_order(payload jsonb, p_user_id uuid default null, p_client_ip text default null)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_name   text := btrim(coalesce(payload #>> '{customer,name}', ''));
  v_phone  text := public.normalize_phone(payload #>> '{customer,phone}');
  v_email  text := nullif(lower(btrim(coalesce(payload #>> '{customer,email}', ''))), '');
  v_area   text := nullif(btrim(coalesce(payload #>> '{address,area}', '')), '');
  v_addr   text := nullif(btrim(coalesce(payload #>> '{address,line1}', '')), '');
  v_dir    text := left(nullif(btrim(coalesce(payload #>> '{address,directions}', '')), ''), 300);
  v_notes  text := left(nullif(btrim(coalesce(payload ->> 'notes', '')), ''), 500);
  v_req    uuid := public.try_uuid(payload ->> 'client_request_id');
  v_ord    jsonb := coalesce(public.setting('orders'), '{}');
  v_pay    jsonb := coalesce(public.setting('payment'), '{}');
  v_taxs   jsonb := coalesce(public.setting('tax'), '{}');
  v_cur    text  := coalesce(public.setting('currency') ->> 'code', 'JOD');
  v_maxit  int   := coalesce((v_ord ->> 'max_items')::int, 50);
  v_maxq   int   := coalesce((v_ord ->> 'max_quantity')::int, 50);
  v_rl     jsonb := coalesce(public.setting('rate_limits'), '{}');
  v_code   text  := nullif(upper(btrim(coalesce(payload ->> 'discount_code', ''))), '');
  v_method public.payment_method;
  v_ful    jsonb; v_when timestamptz;
  v_cust uuid; v_order uuid; v_ref text; v_status text; v_item uuid; v_did uuid; v_line jsonb; it jsonb;
  v_sub numeric := 0; v_disc numeric := 0; v_fee numeric := 0; v_tax numeric := 0; v_total numeric;
  v_existing public.orders; v_priced jsonb := '[]';
begin
  -- 0. Idempotency: the same checkout submitted twice returns the first order.
  if v_req is not null then
    select * into v_existing from public.orders where client_request_id = v_req;
    if found then
      if v_existing.customer_phone is distinct from v_phone then raise exception 'invalid_request'; end if;
      return jsonb_build_object('reference', v_existing.reference, 'status', v_existing.status, 'total', v_existing.total,
                                'currency', v_existing.currency, 'duplicate', true);
    end if;
  end if;

  -- 1. Customer & request
  if v_name = '' or length(v_name) > 100 then raise exception 'invalid_name'; end if;
  if v_phone is null then raise exception 'invalid_phone'; end if;
  if v_email is not null and (length(v_email) > 254 or v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$') then
    raise exception 'invalid_email';
  end if;
  if jsonb_typeof(payload -> 'items') is distinct from 'array'
     or jsonb_array_length(payload -> 'items') not between 1 and v_maxit then raise exception 'invalid_items'; end if;
  if coalesce(payload ->> 'payment_method', 'cash') not in ('cash', 'online') then raise exception 'invalid_payment_method'; end if;
  v_method := coalesce(payload ->> 'payment_method', 'cash')::public.payment_method;

  perform public.rate_limit_hit('order_phone', v_phone, (v_rl ->> 'orders_per_phone_hour')::int, 3600);
  perform public.rate_limit_hit('order_ip', p_client_ip, (v_rl ->> 'orders_per_ip_hour')::int, 3600);

  -- 2. Store rules (enforced here, not just in the UI)
  if not coalesce((v_ord ->> 'accepting')::boolean, true) then raise exception 'orders_paused'; end if;
  v_ful := internal.resolve_fulfilment(payload, true);
  if (v_method = 'cash' and not coalesce((v_pay ->> 'cash_enabled')::boolean, true))
     or (v_method = 'online' and not coalesce((v_pay ->> 'online_enabled')::boolean, false)) then
    raise exception 'payment_method_unavailable';
  end if;
  if (v_ful ->> 'needs_address')::boolean then
    if v_addr is null or length(v_addr) < 3 or length(v_addr) > 300 then raise exception 'address_required'; end if;
    if v_area is null then v_area := coalesce(v_ful ->> 'zone_name_ar', v_ful ->> 'zone_name_en'); end if;
  else
    v_addr := null; v_area := null; v_dir := null;
  end if;
  v_fee := (v_ful ->> 'fee')::numeric;

  if nullif(btrim(coalesce(payload ->> 'scheduled_for', '')), '') is not null then
    if not (v_ful ->> 'allows_schedule')::boolean then raise exception 'schedule_unavailable'; end if;
    begin v_when := (payload ->> 'scheduled_for')::timestamptz;
    exception when others then raise exception 'invalid_schedule'; end;
    if v_when < now() + make_interval(mins => coalesce((v_ord ->> 'schedule_min_minutes')::int, 30))
       or v_when > now() + make_interval(days => coalesce((v_ord ->> 'schedule_max_days')::int, 14)) then
      raise exception 'invalid_schedule';
    end if;
    if coalesce((v_ord ->> 'enforce_hours')::boolean, false) and not public.is_open_at(v_when) then raise exception 'store_closed'; end if;
  else
    if (v_ful ->> 'requires_schedule')::boolean then raise exception 'schedule_required'; end if;
    if coalesce((v_ord ->> 'enforce_hours')::boolean, false) and not public.is_open_now() then raise exception 'store_closed'; end if;
  end if;

  -- 3. Price every line from the database, then lock the stock rows they draw from, all at once and
  --    in one fixed order (by id). Concurrent orders for the same items queue here instead of
  --    deadlocking (the order-line foreign keys would otherwise take shared locks first).
  for it in select value from jsonb_array_elements(payload -> 'items') loop
    v_priced := v_priced || jsonb_build_array(internal.price_item(it, v_maxq));
  end loop;
  perform 1 from public.inventory
   where id in (select (l ->> 'inventory_id')::uuid from jsonb_array_elements(v_priced) l where l ->> 'inventory_id' is not null)
   order by id for update;

  -- Customer (phone identifies). An existing customer's record is never overwritten from a new order.
  insert into public.customers (user_id, full_name, phone, email)
  values (p_user_id, v_name, v_phone, v_email)
  on conflict (phone) do update set phone = excluded.phone
  returning id into v_cust;

  insert into public.orders (user_id, customer_id, customer_name, customer_phone, customer_email, order_type,
                             delivery_area, delivery_address, delivery_directions, zone_id, scheduled_for, notes,
                             currency, client_request_id)
  values (p_user_id, v_cust, v_name, v_phone, v_email, v_ful ->> 'order_type',
          v_area, v_addr, v_dir, public.try_uuid(v_ful ->> 'zone_id'), v_when, v_notes, v_cur, v_req)
  returning id, reference, status into v_order, v_ref, v_status;

  -- 4. Lines (already priced), stock taken FEFO under the locks taken above
  for v_line in select value from jsonb_array_elements(v_priced) loop
    insert into public.order_items (order_id, product_id, variant_id, inventory_id, product_name_en, product_name_ar,
                                    variant_name_en, variant_name_ar, unit_price, quantity)
    values (v_order, (v_line ->> 'product_id')::uuid, public.try_uuid(v_line ->> 'variant_id'),
            public.try_uuid(v_line ->> 'inventory_id'), v_line ->> 'name_en', v_line ->> 'name_ar',
            v_line ->> 'variant_name_en', v_line ->> 'variant_name_ar',
            (v_line ->> 'unit_price')::numeric, (v_line ->> 'quantity')::int)
    returning id into v_item;
    if v_line ->> 'inventory_id' is not null then
      perform internal.consume_stock((v_line ->> 'inventory_id')::uuid, (v_line ->> 'quantity')::numeric, 'sale',
                jsonb_build_object('order_id', v_order, 'order_item_id', v_item, 'reason', v_ref, 'source', 'system'),
                null,
                public.local_today() + (select min_sale_shelf_days from public.inventory where id = (v_line ->> 'inventory_id')::uuid));
    end if;
    insert into public.order_item_options (order_item_id, option_id, group_name_en, group_name_ar, name_en, name_ar, price_delta)
    select v_item, (o ->> 'id')::uuid, o ->> 'group_name_en', o ->> 'group_name_ar', o ->> 'name_en', o ->> 'name_ar',
           (o ->> 'price_delta')::numeric
      from jsonb_array_elements(v_line -> 'options') o;
    v_sub := v_sub + (v_line ->> 'line_total')::numeric;
  end loop;

  -- 5. Minimum, delivery fee, discount (locked), tax, total
  if v_sub < (v_ful ->> 'min_order')::numeric then raise exception 'below_min_order'; end if;
  if (v_ful ->> 'free_delivery_over') is not null and v_sub >= (v_ful ->> 'free_delivery_over')::numeric then v_fee := 0; end if;

  if v_code is not null then
    -- Concurrent orders on one code run one after another: global and per-customer limits hold.
    perform 1 from public.discount_codes where code = v_code for update;
    select d.discount_id, d.amount into v_did, v_disc
      from internal.discount_for(v_code, v_sub, v_ful ->> 'order_type', v_phone) d;
    update public.discount_codes set used_count = used_count + 1
     where id = v_did and (max_uses is null or used_count < max_uses);
    if not found then raise exception 'invalid_discount'; end if;
  end if;

  v_tax := internal.compute_tax(greatest(v_sub - v_disc, 0)
             + case when coalesce((v_taxs ->> 'apply_to_fee')::boolean, false) then v_fee else 0 end);
  v_total := greatest(v_sub - v_disc, 0) + v_fee
             + case when coalesce((v_taxs ->> 'inclusive')::boolean, true) then 0 else v_tax end;

  update public.orders set subtotal = v_sub, discount_total = v_disc, fee_total = v_fee,
         tax_total = v_tax, total = v_total, discount_code_id = v_did
   where id = v_order;
  insert into public.payments (order_id, method, provider, amount, currency)
  values (v_order, v_method, case when v_method = 'cash' then 'cash' end, v_total, v_cur);

  return jsonb_build_object('reference', v_ref, 'status', v_status, 'total', v_total, 'currency', v_cur,
                            'prep_minutes', (v_ord ->> 'prep_minutes')::int,
                            'estimated_minutes', (v_ful ->> 'estimated_minutes')::int,
                            'scheduled_for', v_when, 'payment_method', v_method);
end $$;

-- ============ Staff: lifecycle operations ============
create function public.allowed_next_statuses(p_order_id uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_status text;
begin
  perform public.require_access(public.is_team());
  select status into v_status from public.orders where id = p_order_id;
  if v_status is null or exists (select 1 from public.order_statuses where key = v_status and is_final) then
    return '[]';
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object('key', s.key, 'name_en', s.name_en, 'name_ar', s.name_ar,
                                        'is_cancelled', s.is_cancelled, 'is_final', s.is_final) order by s.sort_order)
      from public.order_statuses s
     where s.key <> v_status and not s.set_by_system and public.can_transition(v_status, s.key)), '[]');
end $$;

-- Change an order's status. Cancelling requires a reason. Locked once final.
create function public.change_order_status(p_order_id uuid, p_status text, p_note text default null) returns text
language plpgsql security definer set search_path = '' as $$
declare v_cancel boolean;
begin
  perform public.require_access(public.is_staff());
  select is_cancelled into v_cancel from public.order_statuses where key = p_status;
  if not found then raise exception 'invalid_status'; end if;
  if v_cancel and coalesce(length(btrim(p_note)), 0) < 2 then raise exception 'reason_required'; end if;
  perform set_config('app.status_note', coalesce(left(btrim(p_note), 500), ''), true);
  update public.orders
     set status = p_status,
         cancel_reason = case when v_cancel then left(btrim(p_note), 500) else cancel_reason end
   where id = p_order_id;
  if not found then raise exception 'invalid_order'; end if;
  perform set_config('app.status_note', '', true);
  return p_status;
end $$;

create function public.add_order_note(p_order_id uuid, p_body text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  perform public.require_access(public.is_team());
  if coalesce(length(btrim(p_body)), 0) < 1 then raise exception 'note_required'; end if;
  insert into public.order_notes (order_id, author_id, body) values (p_order_id, (select auth.uid()), left(btrim(p_body), 2000))
  returning id into v_id;
  return v_id;
end $$;

-- Staff can only settle CASH payments. Online payments change only through the gateway webhook.
create function public.mark_cash_paid(p_order_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.require_access(public.is_staff());
  update public.payments set status = 'paid'
   where order_id = p_order_id and method = 'cash' and status = 'pending';
  if not found then raise exception 'payment_not_pending'; end if;
end $$;

-- ============ Returns (after shipping) — separate from cancellation ============
-- {
--   "order_id": "...", "client_request_id": "uuid", "reason": "...", "notes": "...",
--   "items": [ {"order_item_id": "...", "quantity": 1, "condition": "resellable" | "damaged"} ],
--   "refund_amount": 1.250        (optional; defaults to the maximum refundable)
-- }
-- • Never more than purchased (per line, cumulative — enforced by a table constraint too).
-- • Idempotent per client_request_id (no duplicate returns from double submits).
-- • Stock goes back to the exact batches it was sold from. Damaged goods enter and are
--   immediately written off (customer_return + waste_damaged), so every unit stays traceable.
-- • Refund ≤ net value of the returned goods (order discount pro-rated) and ≤ amount paid − refunded.
-- • Unpaid (cash) orders: the amount due is reduced instead of creating a refund.
-- • When every unit is returned the order moves to "returned" (system status).
create function public.process_return(payload jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  o public.orders; pay public.payments; oi public.order_items; inv public.inventory; it jsonb; s record;
  v_req uuid := public.try_uuid(payload ->> 'client_request_id');
  v_reason text := btrim(coalesce(payload ->> 'reason', ''));
  v_ret uuid; v_ref text; v_qty int; v_cond public.return_condition; v_left numeric; v_take numeric;
  v_restocked int; v_goods numeric := 0; v_full boolean; v_value numeric; v_refund numeric; v_max numeric;
  v_rid uuid; v_returnable text[];
begin
  perform public.require_access(public.is_staff());
  if v_req is not null then
    select id, reference into v_ret, v_ref from public.order_returns where client_request_id = v_req;
    if found then return jsonb_build_object('return_id', v_ret, 'reference', v_ref, 'duplicate', true); end if;
  end if;

  select * into o from public.orders where id = public.try_uuid(payload ->> 'order_id') for update;
  if not found then raise exception 'invalid_order'; end if;
  perform 1 from public.inventory
   where id in (select inventory_id from public.order_items where order_id = o.id and inventory_id is not null)
   order by id for update;
  select coalesce(array_agg(x), array['shipped', 'delivered'])
    into v_returnable from jsonb_array_elements_text(coalesce(public.setting('returns') -> 'returnable_statuses', '[]')) x;
  if not (o.status = any (v_returnable)) then raise exception 'order_not_returnable'; end if;
  if length(v_reason) < 2 then raise exception 'reason_required'; end if;
  if jsonb_typeof(payload -> 'items') is distinct from 'array' or jsonb_array_length(payload -> 'items') = 0 then
    raise exception 'invalid_items';
  end if;

  v_ref := public.new_reference(coalesce(nullif(btrim(public.setting('returns') ->> 'prefix'), ''), 'RET'));
  insert into public.order_returns (reference, order_id, client_request_id, reason, notes)
  values (v_ref, o.id, v_req, v_reason, nullif(btrim(coalesce(payload ->> 'notes', '')), ''))
  returning id into v_ret;

  for it in select value from jsonb_array_elements(payload -> 'items') loop
    if coalesce(it ->> 'quantity', '') !~ '^[0-9]{1,4}$' or (it ->> 'quantity')::int <= 0 then
      raise exception 'invalid_quantity';
    end if;
    v_qty := (it ->> 'quantity')::int;
    begin v_cond := coalesce(nullif(it ->> 'condition', ''), 'resellable')::public.return_condition;
    exception when others then raise exception 'invalid_condition'; end;

    select * into oi from public.order_items where id = public.try_uuid(it ->> 'order_item_id') and order_id = o.id for update;
    if not found then raise exception 'invalid_order_item'; end if;
    if oi.returned_quantity + v_qty > oi.quantity then raise exception 'return_exceeds_purchased'; end if;
    update public.order_items set returned_quantity = returned_quantity + v_qty where id = oi.id;

    v_restocked := 0;
    select * into inv from public.inventory where id = oi.inventory_id;
    if oi.inventory_id is not null and inv.track_stock then
      v_left := v_qty;
      for s in
        select t.batch_id, -sum(t.quantity) as net, max(t.unit_cost) as unit_cost
          from public.inventory_transactions t
          left join public.inventory_batches b on b.id = t.batch_id
         where t.order_item_id = oi.id and t.type in ('sale', 'sale_cancel', 'customer_return')
         group by t.batch_id, b.expiry_date
        having -sum(t.quantity) > 0
         order by b.expiry_date desc nulls first
      loop
        if (s.batch_id is not null) <> inv.track_batches then raise exception 'inventory_settings_changed'; end if;
        v_take := least(v_left, s.net);
        insert into public.inventory_transactions (inventory_id, batch_id, type, quantity, unit_cost, order_id,
                                                   order_item_id, order_return_id, reason)
        values (oi.inventory_id, s.batch_id, 'customer_return', v_take, s.unit_cost, o.id, oi.id, v_ret,
                v_ref || ' · ' || v_cond::text || ' · ' || v_reason);
        if v_cond = 'damaged' then
          insert into public.inventory_transactions (inventory_id, batch_id, type, quantity, unit_cost, order_id,
                                                     order_item_id, order_return_id, reason)
          values (oi.inventory_id, s.batch_id, 'waste_damaged', -v_take, s.unit_cost, o.id, oi.id, v_ret,
                  v_ref || ' · returned damaged');
        end if;
        v_left := v_left - v_take;
        exit when v_left = 0;
      end loop;
      if v_cond = 'resellable' then v_restocked := v_qty - v_left; end if;
    end if;

    insert into public.order_return_items (return_id, order_item_id, quantity, condition, restocked_quantity, unit_price)
    values (v_ret, oi.id, v_qty, v_cond, v_restocked, oi.unit_price);
    v_goods := v_goods + v_qty * oi.unit_price;
  end loop;

  -- Value of the return, net of the order discount and including any exclusive tax share.
  v_full := not exists (select 1 from public.order_items where order_id = o.id and returned_quantity < quantity);
  if v_full then
    v_value := o.total - o.returned_total;
  else
    v_value := least(public.money_round(v_goods / nullif(o.subtotal, 0) * (o.total - o.fee_total)), o.total - o.returned_total);
  end if;
  v_value := greatest(coalesce(v_value, 0), 0);
  update public.orders set returned_total = returned_total + v_value where id = o.id;
  update public.order_returns set goods_value = v_value, is_full_return = v_full where id = v_ret;

  select * into pay from public.payments where order_id = o.id order by created_at limit 1 for update;
  if pay.status in ('paid', 'partially_refunded') then
    v_max := least(v_value, pay.amount - coalesce((select sum(amount) from public.refunds
                                                   where order_id = o.id and status <> 'failed'), 0));
    v_max := greatest(v_max, 0);
    if nullif(payload ->> 'refund_amount', '') is not null then
      begin v_refund := public.money_round((payload ->> 'refund_amount')::numeric);
      exception when others then raise exception 'invalid_refund'; end;
      if v_refund < 0 or v_refund > v_max then raise exception 'invalid_refund'; end if;
    else
      v_refund := v_max;
    end if;
    if v_refund > 0 then
      insert into public.refunds (order_id, return_id, amount, method, reason)
      values (o.id, v_ret, v_refund, pay.method, v_ref || ' · ' || v_reason) returning id into v_rid;
    end if;
  elsif pay.status = 'pending' then
    if nullif(payload ->> 'refund_amount', '') is not null and (payload ->> 'refund_amount')::numeric > 0 then
      raise exception 'nothing_to_refund';
    end if;
    if v_full then
      update public.payments set status = 'voided' where id = pay.id;
    else
      update public.payments set amount = greatest(amount - v_value, 0) where id = pay.id;
    end if;
  end if;

  if v_full then
    perform set_config('app.system_status', 'on', true);
    perform set_config('app.status_note', v_ref, true);
    update public.orders set status = coalesce(public.setting('returns') ->> 'status_on_full_return', 'returned') where id = o.id;
    perform set_config('app.system_status', 'off', true);
    perform set_config('app.status_note', '', true);
  end if;

  return jsonb_build_object('return_id', v_ret, 'reference', v_ref, 'value', v_value, 'full_return', v_full,
                            'refund_id', v_rid, 'refund_amount', coalesce(v_refund, 0));
end $$;

-- Close a pending refund once the money has actually moved (cash voucher or gateway refund id).
create function public.complete_refund(p_refund_id uuid, p_status text, p_reference text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare r public.refunds; pay public.payments; v_done numeric;
begin
  perform public.require_access(public.is_staff());
  if p_status not in ('completed', 'failed') then raise exception 'invalid_status'; end if;
  select * into r from public.refunds where id = p_refund_id for update;
  if not found then raise exception 'invalid_refund'; end if;
  if r.status <> 'pending' then raise exception 'refund_closed'; end if;
  update public.refunds
     set status = p_status::public.refund_status, reference = nullif(btrim(coalesce(p_reference, '')), ''),
         processed_by = (select auth.uid()), processed_at = now()
   where id = r.id;
  if p_status = 'completed' then
    select * into pay from public.payments where order_id = r.order_id order by created_at limit 1 for update;
    select coalesce(sum(amount), 0) into v_done from public.refunds where order_id = r.order_id and status = 'completed';
    update public.payments
       set status = case when v_done >= pay.amount then 'refunded' else 'partially_refunded' end::public.payment_status
     where id = pay.id and status in ('paid', 'partially_refunded');
  end if;
end $$;

-- ============ Order JSON (shared by tracking and the customer account) ============
-- Customer-safe view of an order: no internal notes, no staff ids, no gateway payloads.
create function internal.order_public_json(p_order_id uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'reference', o.reference, 'created_at', o.created_at, 'updated_at', o.updated_at,
    'status', o.status, 'status_name_en', s.name_en, 'status_name_ar', s.name_ar,
    'is_final', s.is_final, 'is_cancelled', s.is_cancelled,
    'order_type', o.order_type, 'order_type_name_en', t.name_en, 'order_type_name_ar', t.name_ar,
    'customer_name', o.customer_name,
    'delivery', jsonb_build_object('area', o.delivery_area, 'address', o.delivery_address,
                                   'directions', o.delivery_directions, 'notes', o.notes,
                                   'zone_name_en', z.name_en, 'zone_name_ar', z.name_ar,
                                   'estimated_minutes', z.estimated_minutes),
    'totals', jsonb_build_object('subtotal', o.subtotal, 'discount', o.discount_total, 'fee', o.fee_total,
                                 'tax', o.tax_total, 'total', o.total, 'returned', o.returned_total),
    'tax_inclusive', coalesce((public.setting('tax') ->> 'inclusive')::boolean, true),
    'currency', o.currency, 'scheduled_for', o.scheduled_for, 'delivered_at', o.delivered_at,
    'cancelled_at', o.cancelled_at,
    'payment', (select jsonb_build_object('method', p.method, 'status', p.status)
                  from public.payments p where p.order_id = o.id order by p.created_at limit 1),
    'items', coalesce((select jsonb_agg(jsonb_build_object(
                'name_en', i.product_name_en, 'name_ar', i.product_name_ar,
                'variant_name_en', i.variant_name_en, 'variant_name_ar', i.variant_name_ar,
                'quantity', i.quantity, 'returned_quantity', i.returned_quantity,
                'unit_price', i.unit_price, 'line_total', i.line_total,
                'slug', pr.slug, 'image_path', pr.image_path, 'visual', pr.attributes -> 'visual',
                'options', coalesce((select jsonb_agg(jsonb_build_object('name_en', io.name_en, 'name_ar', io.name_ar))
                                       from public.order_item_options io where io.order_item_id = i.id), '[]'))
              order by i.product_name_en)
              from public.order_items i left join public.products pr on pr.id = i.product_id
             where i.order_id = o.id), '[]'),
    'timeline', coalesce((select jsonb_agg(jsonb_build_object('status', h.status, 'name_en', hs.name_en,
                                                              'name_ar', hs.name_ar, 'at', h.changed_at) order by h.id)
                            from public.order_status_history h join public.order_statuses hs on hs.key = h.status
                           where h.order_id = o.id), '[]'),
    'steps', coalesce((select jsonb_agg(jsonb_build_object('key', st.key, 'name_en', st.name_en, 'name_ar', st.name_ar)
                                        order by st.sort_order)
                         from public.order_statuses st where not st.is_cancelled and not st.set_by_system), '[]'))
  from public.orders o
  join public.order_statuses s on s.key = o.status
  join public.order_types t on t.key = o.order_type
  left join public.delivery_zones z on z.id = o.zone_id
 where o.id = p_order_id
$$;

-- ============ Tracking (service_role; reference AND phone required) ============
-- Only FAILED lookups are counted: genuine customers never lock themselves out, while guessing
-- phones for a reference (per reference) or references in bulk (per IP) is throttled.
create function public.track_order(p_reference text, p_phone text, p_client_ip text default null)
returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_rl  jsonb := coalesce(public.setting('rate_limits'), '{}');
  v_win int   := coalesce((v_rl ->> 'track_window_minutes')::int, 15) * 60;
  v_ref text  := upper(btrim(coalesce(p_reference, '')));
  v_max_ref int := coalesce((v_rl ->> 'track_per_reference')::int, 10);
  v_max_ip  int := (v_rl ->> 'track_per_ip')::int;
  v_id uuid;
begin
  if public.rate_limit_blocked('track_ref', v_ref, v_max_ref, v_win)
     or public.rate_limit_blocked('track_ip', p_client_ip, v_max_ip, v_win) then
    raise exception 'rate_limited';
  end if;
  select id into v_id from public.orders
   where reference = v_ref and customer_phone = public.normalize_phone(p_phone);
  if v_id is null then
    perform public.rate_limit_hit('track_ref', v_ref, v_max_ref + 1, v_win);
    perform public.rate_limit_hit('track_ip', p_client_ip, case when v_max_ip > 0 then v_max_ip + 1 end, v_win);
    return null;
  end if;
  return internal.order_public_json(v_id);
end $$;

-- Signed-in customers: their own orders.
create function public.my_orders() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
           'reference', o.reference, 'created_at', o.created_at, 'status', o.status,
           'status_name_en', s.name_en, 'status_name_ar', s.name_ar, 'total', o.total, 'currency', o.currency,
           'items', (select count(*) from public.order_items i where i.order_id = o.id))
         order by o.created_at desc), '[]')
    from public.orders o join public.order_statuses s on s.key = o.status
   where (select auth.uid()) is not null and o.user_id = (select auth.uid())
$$;

create function public.my_order(p_reference text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select internal.order_public_json(o.id) from public.orders o
   where (select auth.uid()) is not null and o.user_id = (select auth.uid()) and o.reference = upper(btrim(p_reference))
$$;

-- ============ Online payments (server only, after verifying the gateway signature) ============
create function public.settle_payment(p_reference text, p_transaction_ref text, p_status text,
                                      p_amount numeric, p_reason text default null, p_payload jsonb default null)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare pay public.payments; v_order public.orders; v_next text := public.setting('orders') ->> 'status_on_paid';
begin
  if p_status not in ('paid', 'failed') then raise exception 'invalid_status'; end if;
  select p.* into pay from public.payments p join public.orders o on o.id = p.order_id
   where o.reference = upper(btrim(p_reference)) and p.method = 'online'
   order by p.created_at limit 1 for update of p;
  if not found then raise exception 'payment_not_found'; end if;
  if pay.status = 'paid' then return jsonb_build_object('ok', true, 'already', true); end if;
  if p_status = 'paid' and (p_amount is null or abs(p_amount - pay.amount) > 0.0005) then
    raise exception 'amount_mismatch';
  end if;
  update public.payments
     set status = p_status::public.payment_status,
         provider = coalesce(provider, public.setting('payment') ->> 'provider'),
         transaction_ref = p_transaction_ref,
         failure_reason = case when p_status = 'failed' then left(coalesce(p_reason, 'failed'), 200) end,
         provider_payload = p_payload
   where id = pay.id;
  select * into v_order from public.orders where id = pay.order_id;
  -- Paid after the order was cancelled: the money must go back.
  if p_status = 'paid' and pay.status = 'voided' then
    insert into public.refunds (order_id, amount, method, reason) values (pay.order_id, pay.amount, 'online', 'paid after cancellation');
  elsif p_status = 'paid' and v_next is not null
     and exists (select 1 from public.order_statuses where key = v_order.status and is_initial)
     and exists (select 1 from public.order_statuses where key = v_next)
     and public.can_transition(v_order.status, v_next) then
    update public.orders set status = v_next where id = pay.order_id;
  end if;
  return jsonb_build_object('ok', true, 'status', p_status);
end $$;

create function public.reset_failed_payment(p_reference text, p_phone text) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  update public.payments p set status = 'pending', failure_reason = null
    from public.orders o
   where o.id = p.order_id and p.method = 'online' and p.status = 'failed'
     and o.reference = upper(btrim(p_reference))
     and o.customer_phone = public.normalize_phone(p_phone);
  return found;
end $$;

-- ============ Newsletter (server only) ============
create function public.subscribe_newsletter(p_email text, p_locale text default 'ar', p_client_ip text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare e text := lower(btrim(coalesce(p_email, '')));
begin
  if length(e) > 254 or e !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'invalid_email'; end if;
  perform public.rate_limit_hit('newsletter_ip', p_client_ip, 20, 3600);
  insert into public.newsletter_subscribers (email, locale)
  values (e, case when p_locale = 'en' then 'en' else 'ar' end) on conflict do nothing;
  update public.newsletter_subscribers set unsubscribed_at = null where lower(email) = e and unsubscribed_at is not null;
end $$;

create function public.unsubscribe_newsletter(p_token uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  update public.newsletter_subscribers set unsubscribed_at = now() where unsubscribe_token = p_token and unsubscribed_at is null;
  return found;
end $$;

-- ============ Privacy ============
create function public.anonymize_customer(p_customer_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.require_access(public.is_admin());
  perform internal.anonymize_customer(p_customer_id);
end $$;

create function internal.anonymize_customer(p_customer_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.orders
     set customer_name = 'Deleted customer', customer_phone = 'deleted:' || p_customer_id::text, customer_email = null,
         delivery_address = null, delivery_directions = null, notes = null
   where customer_id = p_customer_id;
  update public.customers
     set full_name = 'Deleted customer', phone = 'deleted:' || id::text, email = null, user_id = null
   where id = p_customer_id;
end $$;

-- =====================================================================
-- 0500 catalog API — storefront reads (anon + authenticated)
-- Explicit field lists: only public data leaves the database. Stock is reported as a state
-- (in stock / low / sold out), derived from SELLABLE batches (never expired or blocked).
-- =====================================================================

-- Arabic-aware search normalisation: alef forms, taa marbuta, alef maqsura, diacritics, tatweel.
create function internal.search_norm(p text) returns text
language sql immutable set search_path = '' as $$
  select lower(regexp_replace(translate(coalesce(p, ''), 'أإآٱةى', 'ااااهي'), '[ًٌٍَُِّْـ]', '', 'g'))
$$;
-- translate() maps position by position: أ→ا إ→ا آ→ا ٱ→ا ة→ه ى→ي

-- Net units sold per product from COMPLETED orders (delivered / returned), minus returns.
create function internal.product_sales() returns table (product_id uuid, net_qty bigint)
language sql stable security definer set search_path = '' as $$
  select i.product_id, sum(i.quantity - i.returned_quantity)::bigint
    from public.order_items i
    join public.orders o on o.id = i.order_id
    join public.order_statuses s on s.key = o.status
   where s.is_final and not s.is_cancelled and i.product_id is not null
   group by i.product_id
  having sum(i.quantity - i.returned_quantity) > 0
$$;

create function internal.stock_state(p_product_id uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_has_variants boolean; v_min numeric; v_any boolean := false; v_low boolean := false; r record;
  v_qty numeric; v_threshold numeric; v_tracked boolean := false;
begin
  select exists (select 1 from public.product_variants where product_id = p_product_id) into v_has_variants;
  for r in
    select v.id as variant_id, v.is_available
      from public.product_variants v where v.product_id = p_product_id
    union all
    select null, true where not v_has_variants
  loop
    if not r.is_available then continue; end if;
    v_qty := internal.sellable_qty(internal.inventory_for(p_product_id, r.variant_id));
    if v_qty is null then v_any := true; continue; end if;
    v_tracked := true;
    select low_stock_threshold into v_threshold from public.inventory where id = internal.inventory_for(p_product_id, r.variant_id);
    if v_qty > 0 then
      v_any := true;
      if v_qty <= v_threshold then v_low := true; end if;
      v_min := least(coalesce(v_min, v_qty), v_qty);
    end if;
  end loop;
  return jsonb_build_object('in_stock', v_any, 'low_stock', v_any and v_low,
                            'available', case when v_tracked and not v_has_variants then floor(least(coalesce(v_min, 0), 99)) end);
end $$;

-- Compact product representation for grids and rails.
create function internal.product_card(p_id uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', p.id, 'slug', p.slug, 'name_en', p.name_en, 'name_ar', p.name_ar,
    'description_en', left(p.description_en, 220), 'description_ar', left(p.description_ar, 220),
    'image_path', p.image_path, 'visual', p.attributes -> 'visual',
    'size_en', p.attributes ->> 'size_en', 'size_ar', p.attributes ->> 'size_ar',
    'price', p.base_price + coalesce(dv.price_delta, 0),
    'price_from', p.base_price + coalesce((select min(v.price_delta) from public.product_variants v
                                            where v.product_id = p.id and v.is_available), 0),
    'compare_at_price', p.compare_at_price,
    'has_variants', exists (select 1 from public.product_variants v where v.product_id = p.id),
    'has_options', exists (select 1 from public.option_groups g where g.product_id = p.id),
    'default_variant_id', dv.id,
    'is_featured', p.is_featured, 'is_available', p.is_available, 'created_at', p.created_at,
    'category', jsonb_build_object('slug', c.slug, 'name_en', c.name_en, 'name_ar', c.name_ar),
    'stock', case when p.is_available then internal.stock_state(p.id)
                  else jsonb_build_object('in_stock', false, 'low_stock', false) end)
  from public.products p
  join public.categories c on c.id = p.category_id
  left join lateral (select v.id, v.price_delta from public.product_variants v
                      where v.product_id = p.id and v.is_default and v.is_available limit 1) dv on true
 where p.id = p_id
$$;

-- Everything the storefront shell needs in one call.
create function public.store_config() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'settings', coalesce((select jsonb_object_agg(key, value) from public.store_settings where is_public), '{}'),
    'order_types', coalesce((select jsonb_agg(jsonb_build_object('key', key, 'name_en', name_en, 'name_ar', name_ar,
                                    'needs_address', needs_address, 'fee', fee, 'min_order', min_order,
                                    'allows_schedule', allows_schedule) order by sort_order)
                               from public.order_types where is_enabled), '[]'),
    'zones', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'name_en', name_en, 'name_ar', name_ar, 'areas', areas,
                              'fee', fee, 'min_order', min_order, 'free_delivery_over', free_delivery_over,
                              'estimated_minutes', estimated_minutes) order by sort_order)
                         from public.delivery_zones where is_active), '[]'),
    'open_now', public.is_open_now())
$$;

create function public.catalog_categories() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
           'id', c.id, 'slug', c.slug, 'name_en', c.name_en, 'name_ar', c.name_ar,
           'description_en', c.description_en, 'description_ar', c.description_ar,
           'image_path', c.image_path, 'visual', c.visual,
           'product_count', (select count(*) from public.products p where p.category_id = c.id and p.is_active))
         order by c.sort_order, c.name_en), '[]')
    from public.categories c where c.is_active
$$;

-- Shop listing. p: {q, category, availability: 'in_stock', price_min, price_max, sort, limit, offset}
-- sort: featured (default) | best_selling | newest | price_asc | price_desc
create function public.catalog_products(p jsonb default '{}') returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_q text := nullif(internal.search_norm(btrim(coalesce(p ->> 'q', ''))), '');
  v_cat text := nullif(p ->> 'category', '');
  v_in_stock boolean := coalesce(p ->> 'availability', '') = 'in_stock';
  v_min numeric; v_max numeric;
  v_sort text := coalesce(nullif(p ->> 'sort', ''), 'featured');
  v_limit int := least(greatest(coalesce((p ->> 'limit')::int, 24), 1), 60);
  v_offset int := greatest(coalesce((p ->> 'offset')::int, 0), 0);
  v_items jsonb; v_total int; v_range jsonb;
begin
  begin
    v_min := nullif(p ->> 'price_min', '')::numeric;
    v_max := nullif(p ->> 'price_max', '')::numeric;
  exception when others then v_min := null; v_max := null; end;

  with base as (
    select pr.id, pr.base_price, pr.created_at, pr.sort_order, pr.is_featured, coalesce(s.net_qty, 0) as sold,
           internal.product_card(pr.id) as card
      from public.products pr
      join public.categories c on c.id = pr.category_id and c.is_active
      left join internal.product_sales() s on s.product_id = pr.id
     where pr.is_active
       and (v_cat is null or c.slug = v_cat)
       and (v_q is null or internal.search_norm(pr.name_en || ' ' || pr.name_ar || ' ' || pr.description_en || ' '
                                                || pr.description_ar || ' ' || c.name_en || ' ' || c.name_ar
                                                || ' ' || coalesce(pr.sku, '')) like '%' || v_q || '%')
  ), filtered as (
    select * from base
     where (not v_in_stock or (card #>> '{stock,in_stock}')::boolean)
       and (v_min is null or (card ->> 'price')::numeric >= v_min)
       and (v_max is null or (card ->> 'price')::numeric <= v_max)
  )
  select (select count(*) from filtered),
         (select jsonb_build_object('min', min((card ->> 'price')::numeric), 'max', max((card ->> 'price')::numeric)) from base),
         coalesce((select jsonb_agg(card order by
                     case when v_sort = 'best_selling' then -sold end nulls last,
                     case when v_sort = 'newest' then extract(epoch from created_at) end desc nulls last,
                     case when v_sort = 'price_asc' then (card ->> 'price')::numeric end asc nulls last,
                     case when v_sort = 'price_desc' then (card ->> 'price')::numeric end desc nulls last,
                     case when v_sort = 'featured' then is_featured end desc nulls last,
                     (card #>> '{stock,in_stock}')::boolean desc, sort_order, id)
                   from (select * from filtered
                          order by case when v_sort = 'best_selling' then -sold end nulls last,
                                   case when v_sort = 'newest' then extract(epoch from created_at) end desc nulls last,
                                   case when v_sort = 'price_asc' then (card ->> 'price')::numeric end asc nulls last,
                                   case when v_sort = 'price_desc' then (card ->> 'price')::numeric end desc nulls last,
                                   case when v_sort = 'featured' then is_featured end desc nulls last,
                                   (card #>> '{stock,in_stock}')::boolean desc, sort_order, id
                          limit v_limit offset v_offset) page), '[]')
    into v_total, v_range, v_items;

  return jsonb_build_object('items', v_items, 'total', v_total, 'limit', v_limit, 'offset', v_offset,
                            'price_range', v_range);
end $$;

create function public.catalog_product(p_slug text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select internal.product_card(p.id) || jsonb_build_object(
    'description_en', p.description_en, 'description_ar', p.description_ar,
    'gallery', to_jsonb(p.gallery), 'attributes', p.attributes, 'sku', p.sku, 'updated_at', p.updated_at,
    'variants', coalesce((select jsonb_agg(jsonb_build_object(
                    'id', v.id, 'name_en', v.name_en, 'name_ar', v.name_ar, 'price', p.base_price + v.price_delta,
                    'is_default', v.is_default,
                    'in_stock', v.is_available and coalesce(internal.sellable_qty(internal.inventory_for(p.id, v.id)) > 0, true))
                  order by v.sort_order, v.name_en) from public.product_variants v where v.product_id = p.id), '[]'),
    'option_groups', coalesce((select jsonb_agg(jsonb_build_object(
                    'id', g.id, 'key', g.key, 'name_en', g.name_en, 'name_ar', g.name_ar,
                    'min_select', g.min_select, 'max_select', g.max_select,
                    'options', coalesce((select jsonb_agg(jsonb_build_object('id', o.id, 'name_en', o.name_en, 'name_ar', o.name_ar,
                                            'price_delta', o.price_delta, 'is_default', o.is_default) order by o.sort_order)
                                         from public.product_options o where o.group_id = g.id and o.is_available), '[]'))
                  order by g.sort_order) from public.option_groups g where g.product_id = p.id), '[]'),
    'related', coalesce((select jsonb_agg(internal.product_card(r.id) order by r.is_featured desc, r.sort_order)
                           from (select r.id, r.is_featured, r.sort_order from public.products r
                                  where r.category_id = p.category_id and r.id <> p.id and r.is_active
                                  order by r.is_featured desc, r.sort_order limit 4) r), '[]'))
  from public.products p join public.categories c on c.id = p.category_id
 where p.slug = p_slug and p.is_active and c.is_active
$$;

-- Promotions that are live right now and announced publicly.
create function internal.active_promotions() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
           'code', d.code, 'type', d.type, 'value', d.value, 'min_order', d.min_order,
           'title_en', d.promo_title_en, 'title_ar', d.promo_title_ar, 'expires_at', d.expires_at)
         order by d.expires_at nulls last, d.created_at desc), '[]')
    from public.discount_codes d
   where d.is_active and d.is_public
     and (d.starts_at is null or d.starts_at <= now())
     and (d.expires_at is null or d.expires_at > now())
     and (d.max_uses is null or d.used_count < d.max_uses)
$$;

-- Homepage in one call. Rails are empty (and hidden by the UI) when there is no real data.
create function public.catalog_home() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'categories', public.catalog_categories(),
    'featured', coalesce((select jsonb_agg(internal.product_card(x.id) order by x.sort_order)
                            from (select p.id, p.sort_order from public.products p join public.categories c on c.id = p.category_id
                                   where p.is_active and c.is_active and p.is_featured order by p.sort_order limit 8) x), '[]'),
    'best_sellers', coalesce((select jsonb_agg(internal.product_card(x.product_id) || jsonb_build_object('rank', x.rn) order by x.rn)
                                from (select s.product_id, row_number() over (order by s.net_qty desc, p.sort_order) as rn
                                        from internal.product_sales() s
                                        join public.products p on p.id = s.product_id and p.is_active
                                        join public.categories c on c.id = p.category_id and c.is_active
                                       order by s.net_qty desc, p.sort_order limit 8) x), '[]'),
    'on_sale', coalesce((select jsonb_agg(internal.product_card(x.id) order by x.sort_order)
                           from (select p.id, p.sort_order from public.products p join public.categories c on c.id = p.category_id
                                  where p.is_active and c.is_active and p.compare_at_price is not null
                                  order by p.sort_order limit 8) x), '[]'),
    'new_arrivals', coalesce((select jsonb_agg(internal.product_card(x.id) order by x.created_at desc)
                                from (select p.id, p.created_at from public.products p join public.categories c on c.id = p.category_id
                                       where p.is_active and c.is_active order by p.created_at desc limit 6) x), '[]'),
    'promotions', internal.active_promotions())
$$;

create function public.catalog_sitemap() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'products', coalesce((select jsonb_agg(jsonb_build_object('slug', p.slug, 'updated_at', p.updated_at))
                            from public.products p join public.categories c on c.id = p.category_id
                           where p.is_active and c.is_active), '[]'),
    'categories', coalesce((select jsonb_agg(jsonb_build_object('slug', slug)) from public.categories where is_active), '[]'))
$$;

-- =====================================================================
-- 0600 admin API — dashboard reads and writes
-- Every function checks the caller's role first (require_access). All numbers come from
-- real rows: nothing here fabricates or estimates business metrics.
-- Revenue = Σ(total − returned_total) of orders that are not cancelled ("net sales").
-- =====================================================================

create function public.admin_session() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('user_id', u.id, 'email', u.email, 'full_name', pr.full_name, 'roles', public.my_roles())
    from auth.users u left join public.profiles pr on pr.id = u.id
   where u.id = (select auth.uid())
$$;

create function internal.local_date(p timestamptz) returns date
language sql stable security definer set search_path = '' as $$
  select (p at time zone public.store_timezone())::date
$$;

-- Launch readiness: settings that must be confirmed by the business before going live.
create function internal.setup_checklist() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_agg(c) from (
    select jsonb_build_object('key', 'contact', 'ok', coalesce(public.setting('contact') ->> 'phone', '') <> '') c
    union all select jsonb_build_object('key', 'hours', 'ok', coalesce(public.setting('hours') -> 'days', '{}') <> '{}')
    union all select jsonb_build_object('key', 'tax', 'ok', coalesce((public.setting('tax') ->> 'confirmed')::boolean, false))
    union all select jsonb_build_object('key', 'delivery', 'ok', exists (select 1 from public.delivery_zones where is_active and not is_demo))
    union all select jsonb_build_object('key', 'catalog', 'ok', exists (select 1 from public.products where is_active and not is_demo))
    union all select jsonb_build_object('key', 'stock', 'ok', exists (select 1 from public.inventory i join public.products p on p.id = i.product_id
                                                                   where i.track_stock and not p.is_demo))
    union all select jsonb_build_object('key', 'demo', 'ok', not exists (select 1 from public.products where is_demo)
                                                            and not exists (select 1 from public.orders where is_demo))
    union all select jsonb_build_object('key', 'story', 'ok', coalesce((public.setting('story') ->> 'confirmed')::boolean, false))
  ) x
$$;

-- ============ Overview ============
create function public.admin_overview() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_today date := public.local_today(); r jsonb;
begin
  perform public.require_access(public.is_team());
  with o as (
    select o.*, s.is_cancelled, s.is_final, internal.local_date(o.created_at) as d
      from public.orders o join public.order_statuses s on s.key = o.status
  )
  select jsonb_build_object(
    'kpis', jsonb_build_object(
      'total_orders', (select count(*) from o),
      'today_orders', (select count(*) from o where d = v_today),
      'revenue', (select coalesce(sum(total - returned_total), 0) from o where not is_cancelled),
      'revenue_today', (select coalesce(sum(total - returned_total), 0) from o where not is_cancelled and d = v_today),
      'average_order_value', (select coalesce(round(avg(total - returned_total), 3), 0) from o where not is_cancelled),
      'pending_orders', (select count(*) from o where not is_final),
      'cancelled_orders', (select count(*) from o where is_cancelled)),
    'by_status', coalesce((select jsonb_agg(jsonb_build_object('key', s.key, 'name_en', s.name_en, 'name_ar', s.name_ar,
                                   'count', (select count(*) from o where o.status = s.key)) order by s.sort_order)
                             from public.order_statuses s), '[]'),
    'sales_by_day', (select jsonb_agg(jsonb_build_object('day', g.day, 'orders', coalesce(x.orders, 0), 'revenue', coalesce(x.revenue, 0))
                                      order by g.day)
                       from generate_series(v_today - 13, v_today, interval '1 day') as g(day)
                       left join (select d, count(*) as orders, sum(total - returned_total) as revenue
                                    from o where not is_cancelled group by d) x on x.d = g.day::date),
    'recent_orders', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'reference', reference, 'customer_name', customer_name,
                                      'status', status, 'total', total, 'created_at', created_at) order by created_at desc)
                                 from (select * from o order by created_at desc limit 8) r), '[]'),
    'top_products', coalesce((select jsonb_agg(jsonb_build_object('product_id', t.product_id, 'name_en', p.name_en, 'name_ar', p.name_ar,
                                     'quantity', t.net_qty, 'image_path', p.image_path, 'visual', p.attributes -> 'visual') order by t.net_qty desc)
                                from (select * from internal.product_sales() order by net_qty desc limit 5) t
                                join public.products p on p.id = t.product_id), '[]'),
    'low_stock', coalesce((select jsonb_agg(jsonb_build_object('inventory_id', inventory_id, 'name_en', name_en, 'name_ar', name_ar,
                                  'sellable', sellable_quantity, 'threshold', low_stock_threshold, 'unit', unit) order by sellable_quantity)
                             from (select * from public.low_stock order by sellable_quantity limit 8) l), '[]'),
    'expiring', coalesce((select jsonb_agg(jsonb_build_object('batch_id', batch_id, 'lot_number', lot_number, 'name_en', name_en,
                                 'name_ar', name_ar, 'quantity', quantity, 'expiry_date', expiry_date, 'days_left', days_left,
                                 'state', state, 'value_at_risk', value_at_risk) order by expiry_date)
                            from (select * from public.expiring_batches order by expiry_date limit 8) e), '[]'),
    'pending_refunds', (select count(*) from public.refunds where status = 'pending'),
    'checklist', internal.setup_checklist(),
    'last_jobs', coalesce((select jsonb_agg(jsonb_build_object('job', job, 'source', source, 'started_at', started_at,
                                  'ok', ok, 'result', result) order by started_at desc)
                             from (select * from public.job_runs order by started_at desc limit 4) j), '[]'),
    'accepting', coalesce((public.setting('orders') ->> 'accepting')::boolean, true),
    'currency', public.setting('currency'))
  into r;
  return r;
end $$;

-- ============ Orders ============
-- p: {q, status, from, to, order_type, payment_status, limit, offset}
create function public.admin_orders(p jsonb default '{}') returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_q text := nullif(btrim(coalesce(p ->> 'q', '')), '');
  v_phone text := public.normalize_phone(p ->> 'q');
  v_status text := nullif(p ->> 'status', '');
  v_from date := nullif(p ->> 'from', '')::date;
  v_to date := nullif(p ->> 'to', '')::date;
  v_type text := nullif(p ->> 'order_type', '');
  v_pay text := nullif(p ->> 'payment_status', '');
  v_limit int := least(greatest(coalesce((p ->> 'limit')::int, 30), 1), 100);
  v_offset int := greatest(coalesce((p ->> 'offset')::int, 0), 0);
  r jsonb;
begin
  perform public.require_access(public.is_team());
  with base as (
    select o.*, pay.method as pay_method, pay.status as pay_status
      from public.orders o
      left join lateral (select method, status from public.payments where order_id = o.id order by created_at limit 1) pay on true
     where (v_q is null or o.reference ilike '%' || v_q || '%' or o.customer_name ilike '%' || v_q || '%'
            or (v_phone is not null and o.customer_phone = v_phone) or o.customer_phone like '%' || v_q || '%')
       and (v_from is null or internal.local_date(o.created_at) >= v_from)
       and (v_to is null or internal.local_date(o.created_at) <= v_to)
       and (v_type is null or o.order_type = v_type)
       and (v_pay is null or pay.status::text = v_pay)
  )
  select jsonb_build_object(
    'total', (select count(*) from base where v_status is null or status = v_status),
    'status_counts', coalesce((select jsonb_object_agg(status, n) from (select status, count(*) n from base group by status) c), '{}'),
    'items', coalesce((select jsonb_agg(jsonb_build_object(
                'id', id, 'reference', reference, 'customer_name', customer_name, 'customer_phone', customer_phone,
                'order_type', order_type, 'status', status, 'total', total, 'currency', currency,
                'delivery_area', delivery_area, 'payment_method', pay_method, 'payment_status', pay_status,
                'items', (select coalesce(sum(quantity), 0) from public.order_items where order_id = b.id),
                'created_at', created_at, 'is_demo', is_demo) order by created_at desc)
              from (select * from base where v_status is null or status = v_status
                     order by created_at desc limit v_limit offset v_offset) b), '[]'))
  into r;
  return r;
end $$;

create function public.admin_order(p_id uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare r jsonb;
begin
  perform public.require_access(public.is_team());
  select jsonb_build_object(
    'order', to_jsonb(o) - 'client_request_id',
    'status', jsonb_build_object('key', s.key, 'name_en', s.name_en, 'name_ar', s.name_ar, 'is_final', s.is_final,
                                 'is_cancelled', s.is_cancelled),
    'order_type', jsonb_build_object('key', t.key, 'name_en', t.name_en, 'name_ar', t.name_ar, 'needs_address', t.needs_address),
    'zone', case when z.id is not null then jsonb_build_object('id', z.id, 'name_en', z.name_en, 'name_ar', z.name_ar) end,
    'discount_code', (select code from public.discount_codes where id = o.discount_code_id),
    'customer', (select jsonb_build_object('id', c.id, 'full_name', c.full_name, 'phone', c.phone, 'email', c.email,
                        'has_account', c.user_id is not null,
                        'orders', (select count(*) from public.orders x where x.customer_id = c.id))
                   from public.customers c where c.id = o.customer_id),
    'items', coalesce((select jsonb_agg(jsonb_build_object(
                'id', i.id, 'product_id', i.product_id, 'name_en', i.product_name_en, 'name_ar', i.product_name_ar,
                'variant_name_en', i.variant_name_en, 'variant_name_ar', i.variant_name_ar,
                'unit_price', i.unit_price, 'quantity', i.quantity, 'returned_quantity', i.returned_quantity,
                'line_total', i.line_total,
                'options', coalesce((select jsonb_agg(jsonb_build_object('name_en', io.name_en, 'name_ar', io.name_ar,
                                                      'price_delta', io.price_delta))
                                       from public.order_item_options io where io.order_item_id = i.id), '[]'),
                'allocations', coalesce((select jsonb_agg(jsonb_build_object('lot_number', b.lot_number, 'expiry_date', b.expiry_date,
                                                          'quantity', -a.qty) order by b.expiry_date nulls last)
                                           from (select batch_id, sum(quantity) qty from public.inventory_transactions
                                                  where order_item_id = i.id and type in ('sale', 'sale_cancel') group by batch_id
                                                 having sum(quantity) <> 0) a
                                           join public.inventory_batches b on b.id = a.batch_id), '[]'))
              order by i.product_name_en) from public.order_items i where i.order_id = o.id), '[]'),
    'payments', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'method', p.method, 'provider', p.provider,
                                 'status', p.status, 'amount', p.amount, 'transaction_ref', p.transaction_ref,
                                 'failure_reason', p.failure_reason, 'paid_at', p.paid_at) order by p.created_at)
                            from public.payments p where p.order_id = o.id), '[]'),
    'refunds', coalesce((select jsonb_agg(jsonb_build_object('id', f.id, 'amount', f.amount, 'method', f.method, 'status', f.status,
                                'reason', f.reason, 'reference', f.reference, 'created_at', f.created_at,
                                'processed_at', f.processed_at) order by f.created_at)
                           from public.refunds f where f.order_id = o.id), '[]'),
    'returns', coalesce((select jsonb_agg(jsonb_build_object('id', rt.id, 'reference', rt.reference, 'reason', rt.reason,
                                'notes', rt.notes, 'goods_value', rt.goods_value, 'is_full_return', rt.is_full_return,
                                'created_at', rt.created_at,
                                'items', (select jsonb_agg(jsonb_build_object('name_en', i.product_name_en, 'name_ar', i.product_name_ar,
                                                 'quantity', ri.quantity, 'condition', ri.condition, 'restocked', ri.restocked_quantity))
                                            from public.order_return_items ri join public.order_items i on i.id = ri.order_item_id
                                           where ri.return_id = rt.id)) order by rt.created_at)
                           from public.order_returns rt where rt.order_id = o.id), '[]'),
    'notes', coalesce((select jsonb_agg(jsonb_build_object('id', n.id, 'body', n.body, 'created_at', n.created_at,
                              'author', coalesce(pr.full_name, u.email)) order by n.created_at desc)
                         from public.order_notes n left join public.profiles pr on pr.id = n.author_id
                         left join auth.users u on u.id = n.author_id where n.order_id = o.id), '[]'),
    'history', coalesce((select jsonb_agg(jsonb_build_object('from_status', h.from_status, 'status', h.status, 'note', h.note,
                                'changed_at', h.changed_at, 'by', coalesce(pr.full_name, u.email)) order by h.id)
                           from public.order_status_history h left join public.profiles pr on pr.id = h.changed_by
                           left join auth.users u on u.id = h.changed_by where h.order_id = o.id), '[]'),
    'next_statuses', public.allowed_next_statuses(o.id),
    'returnable', o.status = any (coalesce((select array_agg(x) from jsonb_array_elements_text(public.setting('returns') -> 'returnable_statuses') x),
                                           array['shipped', 'delivered'])))
  into r
  from public.orders o
  join public.order_statuses s on s.key = o.status
  join public.order_types t on t.key = o.order_type
  left join public.delivery_zones z on z.id = o.zone_id
  where o.id = p_id;
  if r is null then raise exception 'invalid_order'; end if;
  return r;
end $$;

-- ============ Catalog: products ============
create function public.admin_products(p jsonb default '{}') returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_q text := nullif(internal.search_norm(btrim(coalesce(p ->> 'q', ''))), ''); v_cat uuid := public.try_uuid(p ->> 'category_id');
  v_state text := nullif(p ->> 'state', '');
begin
  perform public.require_access(public.is_admin());
  return coalesce((select jsonb_agg(jsonb_build_object(
      'id', pr.id, 'slug', pr.slug, 'sku', pr.sku, 'name_en', pr.name_en, 'name_ar', pr.name_ar,
      'image_path', pr.image_path, 'visual', pr.attributes -> 'visual', 'base_price', pr.base_price,
      'compare_at_price', pr.compare_at_price, 'is_active', pr.is_active, 'is_available', pr.is_available,
      'is_featured', pr.is_featured, 'is_demo', pr.is_demo, 'sort_order', pr.sort_order,
      'category', jsonb_build_object('id', c.id, 'name_en', c.name_en, 'name_ar', c.name_ar),
      'variants', (select count(*) from public.product_variants v where v.product_id = pr.id),
      'stock', internal.stock_state(pr.id),
      'sold', coalesce((select net_qty from internal.product_sales() s where s.product_id = pr.id), 0),
      'updated_at', pr.updated_at) order by c.sort_order, pr.sort_order, pr.name_en)
    from public.products pr join public.categories c on c.id = pr.category_id
   where (v_q is null or internal.search_norm(pr.name_en || ' ' || pr.name_ar || ' ' || coalesce(pr.sku, '')) like '%' || v_q || '%')
     and (v_cat is null or pr.category_id = v_cat)
     and (v_state is null or (v_state = 'active' and pr.is_active) or (v_state = 'archived' and not pr.is_active)
          or (v_state = 'featured' and pr.is_featured))), '[]');
end $$;

create function public.admin_product(p_id uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare r jsonb;
begin
  perform public.require_access(public.is_admin());
  select to_jsonb(pr) || jsonb_build_object(
    'variants', coalesce((select jsonb_agg(to_jsonb(v) || jsonb_build_object('inventory', (select to_jsonb(i) from public.inventory i where i.variant_id = v.id))
                                           order by v.sort_order) from public.product_variants v where v.product_id = pr.id), '[]'),
    'option_groups', coalesce((select jsonb_agg(to_jsonb(g) || jsonb_build_object('options',
                        coalesce((select jsonb_agg(to_jsonb(o) order by o.sort_order) from public.product_options o where o.group_id = g.id), '[]'))
                        order by g.sort_order) from public.option_groups g where g.product_id = pr.id), '[]'),
    'inventory', (select to_jsonb(i) from public.inventory i where i.product_id = pr.id and i.variant_id is null),
    'has_orders', exists (select 1 from public.order_items oi where oi.product_id = pr.id))
  into r from public.products pr where pr.id = p_id;
  if r is null then raise exception 'invalid_product'; end if;
  return r;
end $$;

-- Create / update a product with its variants (and stock settings) in one transaction.
-- Variants missing from the payload are deleted, or disabled when history references them.
create function public.save_product(payload jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid := public.try_uuid(payload ->> 'id'); v jsonb; v_vid uuid; v_keep uuid[] := '{}'; r record;
  v_inv jsonb := payload -> 'inventory'; v_track boolean; v_batches boolean; g jsonb; v_gid uuid; o jsonb; v_keep_g uuid[] := '{}';
  v_keep_o uuid[];
begin
  perform public.require_access(public.is_admin());
  if coalesce(length(btrim(payload ->> 'name_en')), 0) < 2 or coalesce(length(btrim(payload ->> 'name_ar')), 0) < 2 then
    raise exception 'name_required';
  end if;
  if public.try_uuid(payload ->> 'category_id') is null then raise exception 'category_required'; end if;

  if v_id is null then
    insert into public.products (category_id, slug, sku, name_en, name_ar, description_en, description_ar, image_path, gallery,
                                 base_price, compare_at_price, is_active, is_available, is_featured, attributes, sort_order)
    values ((payload ->> 'category_id')::uuid, lower(btrim(payload ->> 'slug')), nullif(btrim(coalesce(payload ->> 'sku', '')), ''),
            btrim(payload ->> 'name_en'), btrim(payload ->> 'name_ar'),
            coalesce(payload ->> 'description_en', ''), coalesce(payload ->> 'description_ar', ''),
            nullif(payload ->> 'image_path', ''),
            coalesce((select array_agg(x) from jsonb_array_elements_text(coalesce(payload -> 'gallery', '[]')) x), '{}'),
            (payload ->> 'base_price')::numeric, nullif(payload ->> 'compare_at_price', '')::numeric,
            coalesce((payload ->> 'is_active')::boolean, true), coalesce((payload ->> 'is_available')::boolean, true),
            coalesce((payload ->> 'is_featured')::boolean, false), coalesce(payload -> 'attributes', '{}'),
            coalesce((payload ->> 'sort_order')::int, 0))
    returning id into v_id;
  else
    update public.products set
      category_id = (payload ->> 'category_id')::uuid, slug = lower(btrim(payload ->> 'slug')),
      sku = nullif(btrim(coalesce(payload ->> 'sku', '')), ''),
      name_en = btrim(payload ->> 'name_en'), name_ar = btrim(payload ->> 'name_ar'),
      description_en = coalesce(payload ->> 'description_en', ''), description_ar = coalesce(payload ->> 'description_ar', ''),
      image_path = nullif(payload ->> 'image_path', ''),
      gallery = coalesce((select array_agg(x) from jsonb_array_elements_text(coalesce(payload -> 'gallery', '[]')) x), '{}'),
      base_price = (payload ->> 'base_price')::numeric, compare_at_price = nullif(payload ->> 'compare_at_price', '')::numeric,
      is_active = coalesce((payload ->> 'is_active')::boolean, true),
      is_available = coalesce((payload ->> 'is_available')::boolean, true),
      is_featured = coalesce((payload ->> 'is_featured')::boolean, false),
      attributes = coalesce(payload -> 'attributes', '{}'), sort_order = coalesce((payload ->> 'sort_order')::int, 0)
    where id = v_id;
    if not found then raise exception 'invalid_product'; end if;
  end if;

  -- Variants
  if jsonb_typeof(payload -> 'variants') = 'array' then
    update public.product_variants set is_default = false where product_id = v_id;
    for v in select value from jsonb_array_elements(payload -> 'variants') loop
      v_vid := public.try_uuid(v ->> 'id');
      if v_vid is not null and exists (select 1 from public.product_variants where id = v_vid and product_id = v_id) then
        update public.product_variants set name_en = btrim(v ->> 'name_en'), name_ar = btrim(v ->> 'name_ar'),
               sku = nullif(btrim(coalesce(v ->> 'sku', '')), ''), price_delta = coalesce((v ->> 'price_delta')::numeric, 0),
               is_default = coalesce((v ->> 'is_default')::boolean, false),
               is_available = coalesce((v ->> 'is_available')::boolean, true), sort_order = coalesce((v ->> 'sort_order')::int, 0)
         where id = v_vid;
      else
        insert into public.product_variants (product_id, name_en, name_ar, sku, price_delta, is_default, is_available, sort_order)
        values (v_id, btrim(v ->> 'name_en'), btrim(v ->> 'name_ar'), nullif(btrim(coalesce(v ->> 'sku', '')), ''),
                coalesce((v ->> 'price_delta')::numeric, 0), coalesce((v ->> 'is_default')::boolean, false),
                coalesce((v ->> 'is_available')::boolean, true), coalesce((v ->> 'sort_order')::int, 0))
        returning id into v_vid;
      end if;
      v_keep := v_keep || v_vid;
    end loop;
    for r in select id from public.product_variants where product_id = v_id and not (id = any (v_keep)) loop
      begin
        delete from public.product_variants where id = r.id;
      exception when others then
        update public.product_variants set is_available = false, is_default = false where id = r.id;
      end;
    end loop;
  end if;

  -- Option groups (optional): replace definitions; options referenced by orders keep their history via snapshots.
  if jsonb_typeof(payload -> 'option_groups') = 'array' then
    for g in select value from jsonb_array_elements(payload -> 'option_groups') loop
      v_gid := public.try_uuid(g ->> 'id');
      if v_gid is not null and exists (select 1 from public.option_groups where id = v_gid and product_id = v_id) then
        update public.option_groups set key = g ->> 'key', name_en = g ->> 'name_en', name_ar = g ->> 'name_ar',
               min_select = coalesce((g ->> 'min_select')::int, 0), max_select = nullif(g ->> 'max_select', '')::int,
               sort_order = coalesce((g ->> 'sort_order')::int, 0) where id = v_gid;
      else
        insert into public.option_groups (product_id, key, name_en, name_ar, min_select, max_select, sort_order)
        values (v_id, g ->> 'key', g ->> 'name_en', g ->> 'name_ar', coalesce((g ->> 'min_select')::int, 0),
                nullif(g ->> 'max_select', '')::int, coalesce((g ->> 'sort_order')::int, 0)) returning id into v_gid;
      end if;
      v_keep_g := v_keep_g || v_gid;
      v_keep_o := '{}';
      for o in select value from jsonb_array_elements(coalesce(g -> 'options', '[]')) loop
        if public.try_uuid(o ->> 'id') is not null and exists (select 1 from public.product_options where id = (o ->> 'id')::uuid and group_id = v_gid) then
          update public.product_options set name_en = o ->> 'name_en', name_ar = o ->> 'name_ar',
                 price_delta = coalesce((o ->> 'price_delta')::numeric, 0), is_default = coalesce((o ->> 'is_default')::boolean, false),
                 is_available = coalesce((o ->> 'is_available')::boolean, true), sort_order = coalesce((o ->> 'sort_order')::int, 0)
           where id = (o ->> 'id')::uuid;
          v_keep_o := v_keep_o || (o ->> 'id')::uuid;
        else
          insert into public.product_options (group_id, name_en, name_ar, price_delta, is_default, is_available, sort_order)
          values (v_gid, o ->> 'name_en', o ->> 'name_ar', coalesce((o ->> 'price_delta')::numeric, 0),
                  coalesce((o ->> 'is_default')::boolean, false), coalesce((o ->> 'is_available')::boolean, true),
                  coalesce((o ->> 'sort_order')::int, 0)) returning id into v_vid;
          v_keep_o := v_keep_o || v_vid;
        end if;
      end loop;
      delete from public.product_options where group_id = v_gid and not (id = any (v_keep_o));
    end loop;
    delete from public.option_groups where product_id = v_id and not (id = any (v_keep_g));
  end if;

  -- Stock settings apply to the rows orders draw from: each variant, or the product itself.
  if jsonb_typeof(v_inv) = 'object' then
    v_track := coalesce((v_inv ->> 'track_stock')::boolean, false);
    v_batches := v_track and coalesce((v_inv ->> 'track_batches')::boolean, false);
    update public.inventory set
      track_stock = v_track, track_batches = v_batches,
      unit = coalesce(nullif(v_inv ->> 'unit', ''), unit),
      low_stock_threshold = coalesce((v_inv ->> 'low_stock_threshold')::numeric, low_stock_threshold),
      default_shelf_life_days = nullif(v_inv ->> 'default_shelf_life_days', '')::int,
      min_sale_shelf_days = coalesce((v_inv ->> 'min_sale_shelf_days')::int, 0),
      expiry_alert_days = nullif(v_inv ->> 'expiry_alert_days', '')::int
    where product_id = v_id
      and (variant_id is not null
           or not exists (select 1 from public.product_variants where product_id = v_id));
  end if;
  return v_id;
end $$;

create function public.archive_product(p_id uuid, p_archived boolean default true) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.require_access(public.is_admin());
  update public.products set is_active = not p_archived, is_featured = case when p_archived then false else is_featured end where id = p_id;
  if not found then raise exception 'invalid_product'; end if;
end $$;

-- Hard delete only when nothing references the product; otherwise archive it.
create function public.delete_product(p_id uuid) returns text
language plpgsql security definer set search_path = '' as $$
begin
  perform public.require_access(public.is_admin());
  if exists (select 1 from public.order_items where product_id = p_id)
     or exists (select 1 from public.inventory_transactions t join public.inventory i on i.id = t.inventory_id where i.product_id = p_id) then
    update public.products set is_active = false, is_featured = false where id = p_id;
    return 'archived';
  end if;
  delete from public.products where id = p_id;
  return 'deleted';
end $$;

-- ============ Catalog: categories ============
create function public.admin_categories() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.require_access(public.is_team());
  return coalesce((select jsonb_agg(to_jsonb(c) || jsonb_build_object(
            'product_count', (select count(*) from public.products p where p.category_id = c.id),
            'active_products', (select count(*) from public.products p where p.category_id = c.id and p.is_active))
          order by c.sort_order, c.name_en) from public.categories c), '[]');
end $$;

create function public.save_category(payload jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_id uuid := public.try_uuid(payload ->> 'id');
begin
  perform public.require_access(public.is_admin());
  if coalesce(length(btrim(payload ->> 'name_en')), 0) < 2 or coalesce(length(btrim(payload ->> 'name_ar')), 0) < 2 then
    raise exception 'name_required';
  end if;
  if v_id is null then
    insert into public.categories (slug, name_en, name_ar, description_en, description_ar, image_path, visual, sort_order, is_active)
    values (lower(btrim(payload ->> 'slug')), btrim(payload ->> 'name_en'), btrim(payload ->> 'name_ar'),
            coalesce(payload ->> 'description_en', ''), coalesce(payload ->> 'description_ar', ''),
            nullif(payload ->> 'image_path', ''), coalesce(payload -> 'visual', '{}'),
            coalesce((payload ->> 'sort_order')::int, (select coalesce(max(sort_order), 0) + 1 from public.categories)),
            coalesce((payload ->> 'is_active')::boolean, true))
    returning id into v_id;
  else
    update public.categories set slug = lower(btrim(payload ->> 'slug')), name_en = btrim(payload ->> 'name_en'),
           name_ar = btrim(payload ->> 'name_ar'), description_en = coalesce(payload ->> 'description_en', ''),
           description_ar = coalesce(payload ->> 'description_ar', ''), image_path = nullif(payload ->> 'image_path', ''),
           visual = coalesce(payload -> 'visual', visual), is_active = coalesce((payload ->> 'is_active')::boolean, true)
     where id = v_id;
    if not found then raise exception 'invalid_category'; end if;
  end if;
  return v_id;
end $$;

create function public.reorder_categories(p_ids uuid[]) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.require_access(public.is_admin());
  update public.categories c set sort_order = x.ord from unnest(p_ids) with ordinality as x(id, ord) where c.id = x.id;
end $$;

-- A category with products cannot be deleted: move or archive them first.
create function public.delete_category(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.require_access(public.is_admin());
  if exists (select 1 from public.products where category_id = p_id) then raise exception 'category_not_empty'; end if;
  delete from public.categories where id = p_id;
end $$;

-- ============ Promotions (discount codes) ============
create function public.admin_discounts() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.require_access(public.is_admin());
  return coalesce((select jsonb_agg(to_jsonb(d) || jsonb_build_object(
            'live', d.is_active and (d.starts_at is null or d.starts_at <= now()) and (d.expires_at is null or d.expires_at > now())
                    and (d.max_uses is null or d.used_count < d.max_uses)) order by d.created_at desc)
          from public.discount_codes d), '[]');
end $$;

create function public.save_discount(payload jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_id uuid := public.try_uuid(payload ->> 'id');
begin
  perform public.require_access(public.is_admin());
  if v_id is null then
    insert into public.discount_codes (code, type, value, min_order, order_types, starts_at, expires_at, max_uses,
                                       max_uses_per_customer, is_active, is_public, promo_title_en, promo_title_ar)
    values (upper(btrim(payload ->> 'code')), (payload ->> 'type')::public.discount_type, (payload ->> 'value')::numeric,
            coalesce((payload ->> 'min_order')::numeric, 0), null,
            nullif(payload ->> 'starts_at', '')::timestamptz, nullif(payload ->> 'expires_at', '')::timestamptz,
            nullif(payload ->> 'max_uses', '')::int, nullif(payload ->> 'max_uses_per_customer', '')::int,
            coalesce((payload ->> 'is_active')::boolean, true), coalesce((payload ->> 'is_public')::boolean, false),
            nullif(btrim(coalesce(payload ->> 'promo_title_en', '')), ''), nullif(btrim(coalesce(payload ->> 'promo_title_ar', '')), ''))
    returning id into v_id;
  else
    update public.discount_codes set
      code = upper(btrim(payload ->> 'code')), type = (payload ->> 'type')::public.discount_type, value = (payload ->> 'value')::numeric,
      min_order = coalesce((payload ->> 'min_order')::numeric, 0),
      starts_at = nullif(payload ->> 'starts_at', '')::timestamptz, expires_at = nullif(payload ->> 'expires_at', '')::timestamptz,
      max_uses = nullif(payload ->> 'max_uses', '')::int, max_uses_per_customer = nullif(payload ->> 'max_uses_per_customer', '')::int,
      is_active = coalesce((payload ->> 'is_active')::boolean, true), is_public = coalesce((payload ->> 'is_public')::boolean, false),
      promo_title_en = nullif(btrim(coalesce(payload ->> 'promo_title_en', '')), ''),
      promo_title_ar = nullif(btrim(coalesce(payload ->> 'promo_title_ar', '')), '')
    where id = v_id;
    if not found then raise exception 'invalid_discount'; end if;
  end if;
  return v_id;
end $$;

-- ============ Inventory ============
-- p: {q, filter: 'low' | 'expiring' | 'tracked' | 'untracked'}
create function public.admin_inventory(p jsonb default '{}') returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_q text := nullif(internal.search_norm(btrim(coalesce(p ->> 'q', ''))), ''); v_f text := nullif(p ->> 'filter', '');
begin
  perform public.require_access(public.is_team());
  return jsonb_build_object(
    'items', coalesce((select jsonb_agg(jsonb_build_object(
        'inventory_id', s.inventory_id, 'kind', s.kind, 'product_id', s.product_id, 'variant_id', s.variant_id,
        'name_en', s.name_en, 'name_ar', s.name_ar, 'sku', s.sku, 'unit', s.unit,
        'track_stock', s.track_stock, 'track_batches', s.track_batches, 'quantity', s.quantity,
        'sellable', s.sellable_quantity, 'threshold', s.low_stock_threshold, 'stock_value', s.stock_value,
        'low', s.track_stock and s.sellable_quantity <= s.low_stock_threshold,
        'next_expiry', (select min(b.expiry_date) from public.inventory_batches b where b.inventory_id = s.inventory_id and b.quantity > 0),
        'batches', (select count(*) from public.inventory_batches b where b.inventory_id = s.inventory_id and b.quantity > 0),
        'expiring', (select count(*) from public.expiring_batches e where e.inventory_id = s.inventory_id),
        'image_path', pr.image_path, 'visual', pr.attributes -> 'visual', 'archived', not pr.is_active)
      order by (s.track_stock and s.sellable_quantity <= s.low_stock_threshold) desc, s.name_en)
      from public.stock_items s join public.products pr on pr.id = s.product_id
     where (v_q is null or internal.search_norm(s.name_en || ' ' || s.name_ar || ' ' || coalesce(s.sku, '')) like '%' || v_q || '%')
       -- Products with variants draw stock from their variants: hide the unused product-level row.
       and not (s.kind = 'product' and exists (select 1 from public.product_variants v where v.product_id = s.product_id) and not s.track_stock)
       and (v_f is null
            or (v_f = 'low' and s.track_stock and s.sellable_quantity <= s.low_stock_threshold)
            or (v_f = 'expiring' and exists (select 1 from public.expiring_batches e where e.inventory_id = s.inventory_id))
            or (v_f = 'tracked' and s.track_stock) or (v_f = 'untracked' and not s.track_stock))), '[]'),
    'summary', jsonb_build_object(
      'tracked_items', (select count(*) from public.inventory where track_stock),
      'stock_value', (select coalesce(sum(stock_value), 0) from public.stock_items where track_stock),
      'low_stock', (select count(*) from public.low_stock),
      'expired_batches', (select count(*) from public.expiring_batches where state = 'expired'),
      'expiring_batches', (select count(*) from public.expiring_batches where state <> 'expired'),
      'value_at_risk', (select coalesce(sum(value_at_risk), 0) from public.expiring_batches)));
end $$;

create function public.admin_inventory_item(p_id uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare r jsonb;
begin
  perform public.require_access(public.is_team());
  select to_jsonb(i) || jsonb_build_object(
    'name_en', s.name_en, 'name_ar', s.name_ar, 'sku', s.sku, 'sellable', s.sellable_quantity, 'stock_value', s.stock_value,
    'batches', coalesce((select jsonb_agg(to_jsonb(b) || jsonb_build_object(
                   'days_left', b.expiry_date - public.local_today(),
                   'state', case when b.quantity = 0 then 'empty'
                                 when b.is_blocked then 'blocked'
                                 when b.expiry_date is not null and b.expiry_date < public.local_today() then 'expired'
                                 when b.expiry_date is not null and b.expiry_date < public.local_today() + i.min_sale_shelf_days then 'unsellable'
                                 when b.expiry_date is not null and b.expiry_date <= public.local_today()
                                      + coalesce(i.expiry_alert_days, public.expiry_alert_days()) then 'expiring'
                                 else 'ok' end,
                   'supplier', (select name from public.suppliers sp where sp.id = b.supplier_id),
                   -- Position in the FEFO queue among batches that can still be sold (expired / too-short shelf life excluded).
                   'fefo_rank', case when b.quantity > 0 and not b.is_blocked
                                      and (b.expiry_date is null or b.expiry_date >= public.local_today() + i.min_sale_shelf_days) then
                       (select count(*) + 1 from public.inventory_batches b2
                         where b2.inventory_id = b.inventory_id and b2.quantity > 0 and not b2.is_blocked
                           and (b2.expiry_date is null or b2.expiry_date >= public.local_today() + i.min_sale_shelf_days)
                           and (b2.expiry_date, b2.production_date, b2.received_at) < (b.expiry_date, b.production_date, b.received_at)) end)
                 order by (b.quantity > 0) desc, b.expiry_date nulls last, b.production_date nulls last, b.received_at)
               from public.inventory_batches b where b.inventory_id = i.id), '[]'),
    'movements', coalesce((select jsonb_agg(jsonb_build_object('id', t.id, 'type', t.type, 'quantity', t.quantity,
                     'balance_after', t.balance_after, 'reason', t.reason, 'created_at', t.created_at, 'source', t.source,
                     'lot_number', b.lot_number, 'order_reference', o.reference, 'by', coalesce(pr.full_name, u.email)) order by t.id desc)
                   from (select * from public.inventory_transactions where inventory_id = i.id order by id desc limit 60) t
                   left join public.inventory_batches b on b.id = t.batch_id
                   left join public.orders o on o.id = t.order_id
                   left join public.profiles pr on pr.id = t.created_by
                   left join auth.users u on u.id = t.created_by), '[]'),
    'suppliers', coalesce((select jsonb_agg(jsonb_build_object('supplier_id', sp.id, 'name', sp.name, 'default_cost', si.default_cost,
                                  'is_preferred', si.is_preferred))
                             from public.supplier_items si join public.suppliers sp on sp.id = si.supplier_id
                            where si.inventory_id = i.id), '[]'))
  into r
  from public.inventory i join public.stock_items s on s.inventory_id = i.id
  where i.id = p_id;
  if r is null then raise exception 'invalid_inventory'; end if;
  return r;
end $$;

create function public.update_inventory_settings(p_id uuid, payload jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare v_track boolean := coalesce((payload ->> 'track_stock')::boolean, false);
begin
  perform public.require_access(public.is_warehouse());
  update public.inventory set
    track_stock = v_track,
    track_batches = v_track and coalesce((payload ->> 'track_batches')::boolean, false),
    unit = coalesce(nullif(payload ->> 'unit', ''), unit),
    low_stock_threshold = coalesce((payload ->> 'low_stock_threshold')::numeric, low_stock_threshold),
    default_shelf_life_days = nullif(payload ->> 'default_shelf_life_days', '')::int,
    min_sale_shelf_days = coalesce((payload ->> 'min_sale_shelf_days')::int, 0),
    expiry_alert_days = nullif(payload ->> 'expiry_alert_days', '')::int
  where id = p_id;
  if not found then raise exception 'invalid_inventory'; end if;
end $$;

-- Ledger. p: {inventory_id, type, from, to, limit, offset}
create function public.admin_stock_movements(p jsonb default '{}') returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_inv uuid := public.try_uuid(p ->> 'inventory_id'); v_type text := nullif(p ->> 'type', '');
  v_from date := nullif(p ->> 'from', '')::date; v_to date := nullif(p ->> 'to', '')::date;
  v_limit int := least(greatest(coalesce((p ->> 'limit')::int, 50), 1), 200); v_offset int := greatest(coalesce((p ->> 'offset')::int, 0), 0);
begin
  perform public.require_access(public.is_team());
  return jsonb_build_object(
    'total', (select count(*) from public.inventory_transactions t
               where (v_inv is null or t.inventory_id = v_inv) and (v_type is null or t.type::text = v_type)
                 and (v_from is null or internal.local_date(t.created_at) >= v_from)
                 and (v_to is null or internal.local_date(t.created_at) <= v_to)),
    'items', coalesce((select jsonb_agg(jsonb_build_object('id', t.id, 'type', t.type, 'quantity', t.quantity, 'unit_cost', t.unit_cost,
                 'balance_after', t.balance_after, 'reason', t.reason, 'created_at', t.created_at, 'source', t.source,
                 'name_en', s.name_en, 'name_ar', s.name_ar, 'unit', s.unit, 'inventory_id', t.inventory_id,
                 'lot_number', b.lot_number, 'expiry_date', b.expiry_date, 'order_reference', o.reference,
                 'receipt_reference', rc.reference, 'return_reference', rt.reference,
                 'by', coalesce(pr.full_name, u.email)) order by t.id desc)
               from (select * from public.inventory_transactions t
                      where (v_inv is null or t.inventory_id = v_inv) and (v_type is null or t.type::text = v_type)
                        and (v_from is null or internal.local_date(t.created_at) >= v_from)
                        and (v_to is null or internal.local_date(t.created_at) <= v_to)
                      order by t.id desc limit v_limit offset v_offset) t
               join public.stock_items s on s.inventory_id = t.inventory_id
               left join public.inventory_batches b on b.id = t.batch_id
               left join public.orders o on o.id = t.order_id
               left join public.purchase_receipts rc on rc.id = t.purchase_receipt_id
               left join public.order_returns rt on rt.id = t.order_return_id
               left join public.profiles pr on pr.id = t.created_by
               left join auth.users u on u.id = t.created_by), '[]'));
end $$;

-- Inventory report for a period: valuation now, movements by type, waste, receipts.
create function public.inventory_report(p_from date, p_to date) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.require_access(public.is_team());
  return jsonb_build_object(
    'valuation', (select coalesce(sum(stock_value), 0) from public.stock_items where track_stock),
    'by_type', coalesce((select jsonb_agg(jsonb_build_object('type', type, 'quantity', q, 'value', v) order by type)
                           from (select type, sum(quantity) q, round(sum(quantity * coalesce(unit_cost, 0)), 3) v
                                   from public.inventory_transactions
                                  where internal.local_date(created_at) between p_from and p_to group by type) x), '[]'),
    'waste', coalesce((select jsonb_agg(jsonb_build_object('name_en', s.name_en, 'name_ar', s.name_ar, 'type', x.type,
                              'quantity', -x.q, 'value', -x.v) order by x.v)
                         from (select inventory_id, type, sum(quantity) q, round(sum(quantity * coalesce(unit_cost, 0)), 3) v
                                 from public.inventory_transactions
                                where type in ('waste_expired', 'waste_damaged') and internal.local_date(created_at) between p_from and p_to
                                group by inventory_id, type) x
                         join public.stock_items s on s.inventory_id = x.inventory_id), '[]'),
    'expiry', coalesce((select jsonb_agg(to_jsonb(e) order by e.expiry_date) from public.expiring_batches e), '[]'));
end $$;

-- ============ Suppliers & purchasing ============
create function public.admin_suppliers() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.require_access(public.is_warehouse());
  return coalesce((select jsonb_agg(to_jsonb(s) || jsonb_build_object(
            'items', (select count(*) from public.supplier_items si where si.supplier_id = s.id),
            'open_orders', (select count(*) from public.purchase_orders po where po.supplier_id = s.id and po.status in ('draft', 'ordered', 'partially_received')),
            'received_total', (select coalesce(sum(total_cost), 0) from public.purchase_receipts r where r.supplier_id = s.id),
            'last_receipt', (select max(received_at) from public.purchase_receipts r where r.supplier_id = s.id))
          order by s.is_active desc, s.name) from public.suppliers s), '[]');
end $$;

create function public.admin_supplier(p_id uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare r jsonb;
begin
  perform public.require_access(public.is_warehouse());
  select to_jsonb(s) || jsonb_build_object(
    'items', coalesce((select jsonb_agg(jsonb_build_object('inventory_id', si.inventory_id, 'name_en', st.name_en, 'name_ar', st.name_ar,
                              'supplier_sku', si.supplier_sku, 'default_cost', si.default_cost, 'is_preferred', si.is_preferred, 'unit', st.unit))
                         from public.supplier_items si join public.stock_items st on st.inventory_id = si.inventory_id where si.supplier_id = s.id), '[]'),
    'purchase_orders', coalesce((select jsonb_agg(jsonb_build_object('id', po.id, 'reference', po.reference, 'status', po.status,
                              'order_date', po.order_date, 'total', po.total) order by po.created_at desc)
                         from public.purchase_orders po where po.supplier_id = s.id), '[]'),
    'receipts', coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'reference', r.reference, 'received_at', r.received_at,
                              'total_cost', r.total_cost, 'invoice_number', r.invoice_number,
                              'po_reference', (select reference from public.purchase_orders where id = r.purchase_order_id)) order by r.received_at desc)
                         from public.purchase_receipts r where r.supplier_id = s.id), '[]'))
  into r from public.suppliers s where s.id = p_id;
  if r is null then raise exception 'invalid_supplier'; end if;
  return r;
end $$;

create function public.save_supplier(payload jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_id uuid := public.try_uuid(payload ->> 'id'); it jsonb;
begin
  perform public.require_access(public.is_warehouse());
  if v_id is null then
    insert into public.suppliers (name, contact_name, phone, email, address, tax_number, payment_terms_days, notes, is_active)
    values (btrim(payload ->> 'name'), nullif(btrim(coalesce(payload ->> 'contact_name', '')), ''), nullif(btrim(coalesce(payload ->> 'phone', '')), ''),
            nullif(btrim(coalesce(payload ->> 'email', '')), ''), nullif(btrim(coalesce(payload ->> 'address', '')), ''),
            nullif(btrim(coalesce(payload ->> 'tax_number', '')), ''), nullif(payload ->> 'payment_terms_days', '')::int,
            nullif(btrim(coalesce(payload ->> 'notes', '')), ''), coalesce((payload ->> 'is_active')::boolean, true))
    returning id into v_id;
  else
    update public.suppliers set name = btrim(payload ->> 'name'), contact_name = nullif(btrim(coalesce(payload ->> 'contact_name', '')), ''),
           phone = nullif(btrim(coalesce(payload ->> 'phone', '')), ''), email = nullif(btrim(coalesce(payload ->> 'email', '')), ''),
           address = nullif(btrim(coalesce(payload ->> 'address', '')), ''), tax_number = nullif(btrim(coalesce(payload ->> 'tax_number', '')), ''),
           payment_terms_days = nullif(payload ->> 'payment_terms_days', '')::int, notes = nullif(btrim(coalesce(payload ->> 'notes', '')), ''),
           is_active = coalesce((payload ->> 'is_active')::boolean, true)
     where id = v_id;
    if not found then raise exception 'invalid_supplier'; end if;
  end if;
  if jsonb_typeof(payload -> 'items') = 'array' then
    delete from public.supplier_items where supplier_id = v_id
       and not (inventory_id = any (select public.try_uuid(x ->> 'inventory_id') from jsonb_array_elements(payload -> 'items') x));
    for it in select value from jsonb_array_elements(payload -> 'items') loop
      insert into public.supplier_items (supplier_id, inventory_id, supplier_sku, default_cost, is_preferred)
      values (v_id, (it ->> 'inventory_id')::uuid, nullif(it ->> 'supplier_sku', ''), nullif(it ->> 'default_cost', '')::numeric,
              coalesce((it ->> 'is_preferred')::boolean, false))
      on conflict (supplier_id, inventory_id) do update
        set supplier_sku = excluded.supplier_sku, default_cost = excluded.default_cost, is_preferred = excluded.is_preferred;
    end loop;
  end if;
  return v_id;
end $$;

create function public.admin_purchase_orders(p jsonb default '{}') returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_status text := nullif(p ->> 'status', '');
begin
  perform public.require_access(public.is_warehouse());
  return jsonb_build_object(
    'purchase_orders', coalesce((select jsonb_agg(jsonb_build_object('id', po.id, 'reference', po.reference, 'status', po.status,
                         'supplier', s.name, 'supplier_id', s.id, 'order_date', po.order_date, 'expected_date', po.expected_date,
                         'total', po.total, 'currency', po.currency,
                         'lines', (select count(*) from public.purchase_order_items i where i.purchase_order_id = po.id),
                         'progress', (select coalesce(round(100 * sum(least(quantity_received, quantity_ordered)) / nullif(sum(quantity_ordered), 0)), 0)
                                        from public.purchase_order_items i where i.purchase_order_id = po.id)) order by po.created_at desc)
                        from public.purchase_orders po join public.suppliers s on s.id = po.supplier_id
                       where v_status is null or po.status = v_status), '[]'),
    'receipts', coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'reference', r.reference, 'supplier', s.name,
                         'received_at', r.received_at, 'total_cost', r.total_cost, 'invoice_number', r.invoice_number,
                         'po_reference', po.reference,
                         'accepted', (select coalesce(sum(quantity), 0) from public.purchase_receipt_items ri where ri.receipt_id = r.id),
                         'rejected', (select coalesce(sum(quantity_rejected), 0) from public.purchase_receipt_items ri where ri.receipt_id = r.id))
                         order by r.received_at desc)
                        from (select * from public.purchase_receipts order by received_at desc limit 50) r
                        join public.suppliers s on s.id = r.supplier_id
                        left join public.purchase_orders po on po.id = r.purchase_order_id), '[]'));
end $$;

create function public.admin_purchase_order(p_id uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare r jsonb;
begin
  perform public.require_access(public.is_warehouse());
  select to_jsonb(po) || jsonb_build_object(
    'supplier', jsonb_build_object('id', s.id, 'name', s.name, 'phone', s.phone),
    'items', coalesce((select jsonb_agg(to_jsonb(i) || jsonb_build_object('name_en', st.name_en, 'name_ar', st.name_ar, 'unit', st.unit,
                                       'track_batches', st.track_batches,
                                       'default_shelf_life_days', (select default_shelf_life_days from public.inventory where id = i.inventory_id))
                         order by st.name_en)
                         from public.purchase_order_items i join public.stock_items st on st.inventory_id = i.inventory_id
                        where i.purchase_order_id = po.id), '[]'),
    'receipts', coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'reference', r.reference, 'received_at', r.received_at,
                         'total_cost', r.total_cost, 'invoice_number', r.invoice_number,
                         'items', (select jsonb_agg(jsonb_build_object('name_en', st.name_en, 'name_ar', st.name_ar, 'quantity', ri.quantity,
                                          'quantity_rejected', ri.quantity_rejected, 'rejection_reason', ri.rejection_reason,
                                          'lot_number', b.lot_number, 'expiry_date', b.expiry_date))
                                     from public.purchase_receipt_items ri join public.stock_items st on st.inventory_id = ri.inventory_id
                                     left join public.inventory_batches b on b.id = ri.batch_id where ri.receipt_id = r.id))
                         order by r.received_at)
                        from public.purchase_receipts r where r.purchase_order_id = po.id), '[]'))
  into r from public.purchase_orders po join public.suppliers s on s.id = po.supplier_id where po.id = p_id;
  if r is null then raise exception 'invalid_purchase_order'; end if;
  return r;
end $$;

-- Create or edit a draft PO with its lines. {id?, supplier_id, expected_date, notes, tax_total, shipping_cost,
--   items: [{inventory_id, quantity_ordered, unit_cost, notes}], submit: true → status ordered}
create function public.save_purchase_order(payload jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_id uuid := public.try_uuid(payload ->> 'id'); v_status text; it jsonb;
begin
  perform public.require_access(public.is_warehouse());
  if v_id is null then
    insert into public.purchase_orders (supplier_id, status, expected_date, notes, tax_total, shipping_cost)
    values ((payload ->> 'supplier_id')::uuid, 'draft', nullif(payload ->> 'expected_date', '')::date,
            nullif(btrim(coalesce(payload ->> 'notes', '')), ''), coalesce((payload ->> 'tax_total')::numeric, 0),
            coalesce((payload ->> 'shipping_cost')::numeric, 0))
    returning id into v_id;
  else
    select status into v_status from public.purchase_orders where id = v_id for update;
    if v_status is null then raise exception 'invalid_purchase_order'; end if;
    if v_status <> 'draft' then raise exception 'purchase_order_locked'; end if;
    update public.purchase_orders set supplier_id = (payload ->> 'supplier_id')::uuid,
           expected_date = nullif(payload ->> 'expected_date', '')::date, notes = nullif(btrim(coalesce(payload ->> 'notes', '')), ''),
           tax_total = coalesce((payload ->> 'tax_total')::numeric, 0), shipping_cost = coalesce((payload ->> 'shipping_cost')::numeric, 0)
     where id = v_id;
    delete from public.purchase_order_items where purchase_order_id = v_id;
  end if;
  if jsonb_typeof(payload -> 'items') is distinct from 'array' or jsonb_array_length(payload -> 'items') = 0 then
    raise exception 'invalid_items';
  end if;
  for it in select value from jsonb_array_elements(payload -> 'items') loop
    insert into public.purchase_order_items (purchase_order_id, inventory_id, quantity_ordered, unit_cost, notes)
    values (v_id, (it ->> 'inventory_id')::uuid, (it ->> 'quantity_ordered')::numeric, (it ->> 'unit_cost')::numeric,
            nullif(btrim(coalesce(it ->> 'notes', '')), ''));
  end loop;
  if coalesce((payload ->> 'submit')::boolean, false) then
    update public.purchase_orders set status = 'ordered' where id = v_id;
  end if;
  return v_id;
end $$;

create function public.set_purchase_order_status(p_id uuid, p_status text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.require_access(public.is_warehouse());
  if p_status not in ('ordered', 'cancelled') then raise exception 'invalid_status'; end if;
  update public.purchase_orders set status = p_status where id = p_id;
  if not found then raise exception 'invalid_purchase_order'; end if;
end $$;

-- ============ Customers ============
create function public.admin_customers(p jsonb default '{}') returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_q text := nullif(btrim(coalesce(p ->> 'q', '')), ''); v_phone text := public.normalize_phone(p ->> 'q');
  v_limit int := least(greatest(coalesce((p ->> 'limit')::int, 40), 1), 100); v_offset int := greatest(coalesce((p ->> 'offset')::int, 0), 0);
begin
  perform public.require_access(public.is_staff());
  return (with base as (
      select c.*, (select count(*) from public.orders o join public.order_statuses s on s.key = o.status
                    where o.customer_id = c.id and not s.is_cancelled) as orders,
             (select coalesce(sum(o.total - o.returned_total), 0) from public.orders o join public.order_statuses s on s.key = o.status
               where o.customer_id = c.id and not s.is_cancelled) as spent,
             (select max(created_at) from public.orders o where o.customer_id = c.id) as last_order
        from public.customers c
       where c.phone not like 'deleted:%'
         and (v_q is null or c.full_name ilike '%' || v_q || '%' or c.email ilike '%' || v_q || '%'
              or c.phone = v_phone or c.phone like '%' || v_q || '%'))
    select jsonb_build_object('total', (select count(*) from base),
      'items', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'full_name', full_name, 'phone', phone, 'email', email,
                         'has_account', user_id is not null, 'orders', orders, 'spent', spent, 'last_order', last_order,
                         'created_at', created_at, 'is_demo', is_demo) order by last_order desc nulls last)
                         from (select * from base order by last_order desc nulls last limit v_limit offset v_offset) b), '[]')));
end $$;

create function public.admin_customer(p_id uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare r jsonb;
begin
  perform public.require_access(public.is_staff());
  select to_jsonb(c) || jsonb_build_object(
    'orders', coalesce((select jsonb_agg(jsonb_build_object('id', o.id, 'reference', o.reference, 'status', o.status, 'total', o.total,
                               'returned_total', o.returned_total, 'created_at', o.created_at, 'items',
                               (select coalesce(sum(quantity), 0) from public.order_items i where i.order_id = o.id)) order by o.created_at desc)
                          from public.orders o where o.customer_id = c.id), '[]'),
    'addresses', coalesce((select jsonb_agg(to_jsonb(a) order by a.is_default desc, a.created_at)
                             from public.addresses a where c.user_id is not null and a.user_id = c.user_id), '[]'),
    'recent_addresses', coalesce((select jsonb_agg(distinct jsonb_build_object('area', o.delivery_area, 'address', o.delivery_address))
                                    from public.orders o where o.customer_id = c.id and o.delivery_address is not null), '[]'),
    'stats', (select jsonb_build_object('orders', count(*) filter (where not s.is_cancelled),
                                        'cancelled', count(*) filter (where s.is_cancelled),
                                        'spent', coalesce(sum(o.total - o.returned_total) filter (where not s.is_cancelled), 0),
                                        'average', coalesce(round(avg(o.total - o.returned_total) filter (where not s.is_cancelled), 3), 0),
                                        'first_order', min(o.created_at), 'last_order', max(o.created_at))
                from public.orders o join public.order_statuses s on s.key = o.status where o.customer_id = c.id))
  into r from public.customers c where c.id = p_id;
  if r is null then raise exception 'invalid_customer'; end if;
  return r;
end $$;

-- ============ Delivery ============
create function public.admin_delivery() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_today date := public.local_today();
begin
  perform public.require_access(public.is_team());
  return jsonb_build_object(
    'zones', coalesce((select jsonb_agg(to_jsonb(z) || jsonb_build_object('orders', (select count(*) from public.orders o where o.zone_id = z.id))
                                        order by z.sort_order, z.name_en) from public.delivery_zones z), '[]'),
    'order_types', coalesce((select jsonb_agg(to_jsonb(t) order by t.sort_order) from public.order_types t), '[]'),
    'board', jsonb_build_object(
      'to_pack', internal.delivery_cards(array['new', 'confirmed'], null),
      'ready', internal.delivery_cards(array['packed'], null),
      'shipped', internal.delivery_cards(array['shipped'], null),
      'delivered', internal.delivery_cards(array['delivered'], v_today)));
end $$;

create function internal.delivery_cards(p_statuses text[], p_day date) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', o.id, 'reference', o.reference, 'customer_name', o.customer_name,
                  'customer_phone', o.customer_phone, 'area', o.delivery_area, 'address', o.delivery_address,
                  'zone', z.name_en, 'zone_ar', z.name_ar, 'total', o.total, 'status', o.status, 'created_at', o.created_at,
                  'payment_method', p.method, 'payment_status', p.status,
                  'items', (select coalesce(sum(quantity), 0) from public.order_items i where i.order_id = o.id))
                  order by o.created_at), '[]')
    from public.orders o
    join public.order_types t on t.key = o.order_type and t.needs_address
    left join public.delivery_zones z on z.id = o.zone_id
    left join lateral (select method, status from public.payments where order_id = o.id order by created_at limit 1) p on true
   where o.status = any (p_statuses) and (p_day is null or internal.local_date(coalesce(o.delivered_at, o.updated_at)) = p_day)
$$;

create function public.save_delivery_zone(payload jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_id uuid := public.try_uuid(payload ->> 'id'); v_areas text[];
begin
  perform public.require_access(public.is_admin());
  select coalesce(array_agg(btrim(x)) filter (where btrim(x) <> ''), '{}') into v_areas
    from jsonb_array_elements_text(coalesce(payload -> 'areas', '[]')) x;
  if v_id is null then
    insert into public.delivery_zones (name_en, name_ar, areas, fee, min_order, free_delivery_over, estimated_minutes, is_active, sort_order)
    values (btrim(payload ->> 'name_en'), btrim(payload ->> 'name_ar'), v_areas, coalesce((payload ->> 'fee')::numeric, 0),
            coalesce((payload ->> 'min_order')::numeric, 0), nullif(payload ->> 'free_delivery_over', '')::numeric,
            nullif(payload ->> 'estimated_minutes', '')::int, coalesce((payload ->> 'is_active')::boolean, true),
            coalesce((payload ->> 'sort_order')::int, 0))
    returning id into v_id;
  else
    update public.delivery_zones set name_en = btrim(payload ->> 'name_en'), name_ar = btrim(payload ->> 'name_ar'), areas = v_areas,
           fee = coalesce((payload ->> 'fee')::numeric, 0), min_order = coalesce((payload ->> 'min_order')::numeric, 0),
           free_delivery_over = nullif(payload ->> 'free_delivery_over', '')::numeric,
           estimated_minutes = nullif(payload ->> 'estimated_minutes', '')::int,
           is_active = coalesce((payload ->> 'is_active')::boolean, true), sort_order = coalesce((payload ->> 'sort_order')::int, 0)
     where id = v_id;
    if not found then raise exception 'invalid_zone'; end if;
  end if;
  return v_id;
end $$;

create function public.delete_delivery_zone(p_id uuid) returns text
language plpgsql security definer set search_path = '' as $$
begin
  perform public.require_access(public.is_admin());
  if exists (select 1 from public.orders where zone_id = p_id) then
    update public.delivery_zones set is_active = false where id = p_id;
    return 'deactivated';
  end if;
  delete from public.delivery_zones where id = p_id;
  return 'deleted';
end $$;

create function public.save_order_type(payload jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.require_access(public.is_admin());
  update public.order_types set name_en = coalesce(nullif(btrim(payload ->> 'name_en'), ''), name_en),
         name_ar = coalesce(nullif(btrim(payload ->> 'name_ar'), ''), name_ar),
         fee = coalesce((payload ->> 'fee')::numeric, fee), min_order = coalesce((payload ->> 'min_order')::numeric, min_order),
         is_enabled = coalesce((payload ->> 'is_enabled')::boolean, is_enabled)
   where key = payload ->> 'key';
  if not found then raise exception 'invalid_order_type'; end if;
  if not exists (select 1 from public.order_types where is_enabled) then raise exception 'one_order_type_required'; end if;
end $$;

-- ============ Analytics ============
create function public.admin_analytics(p_from date, p_to date) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare r jsonb;
begin
  perform public.require_access(public.is_admin());
  if p_from is null or p_to is null or p_to < p_from or p_to - p_from > 366 then raise exception 'invalid_range'; end if;
  with o as (
    select o.*, s.is_cancelled, internal.local_date(o.created_at) as d,
           extract(hour from o.created_at at time zone public.store_timezone())::int as h,
           (select method from public.payments p where p.order_id = o.id order by created_at limit 1) as pay_method
      from public.orders o join public.order_statuses s on s.key = o.status
     where internal.local_date(o.created_at) between p_from and p_to
  ), ok as (select * from o where not is_cancelled)
  select jsonb_build_object(
    'summary', jsonb_build_object(
      'orders', (select count(*) from ok), 'cancelled', (select count(*) from o where is_cancelled),
      'revenue', (select coalesce(sum(total - returned_total), 0) from ok),
      'gross', (select coalesce(sum(total), 0) from ok),
      'returns', (select coalesce(sum(returned_total), 0) from ok),
      'discounts', (select coalesce(sum(discount_total), 0) from ok),
      'fees', (select coalesce(sum(fee_total), 0) from ok),
      'average_order_value', (select coalesce(round(avg(total - returned_total), 3), 0) from ok),
      'customers', (select count(distinct customer_id) from ok),
      'units', (select coalesce(sum(i.quantity - i.returned_quantity), 0) from public.order_items i join ok on ok.id = i.order_id)),
    'daily', (select jsonb_agg(jsonb_build_object('day', g.day::date, 'orders', coalesce(x.n, 0), 'revenue', coalesce(x.rev, 0)) order by g.day)
                from generate_series(p_from, p_to, interval '1 day') g(day)
                left join (select d, count(*) n, sum(total - returned_total) rev from ok group by d) x on x.d = g.day::date),
    'by_order_type', coalesce((select jsonb_agg(jsonb_build_object('key', order_type, 'orders', n, 'revenue', rev) order by rev desc)
                                 from (select order_type, count(*) n, sum(total - returned_total) rev from ok group by order_type) x), '[]'),
    'by_payment', coalesce((select jsonb_agg(jsonb_build_object('key', pay_method, 'orders', n, 'revenue', rev) order by rev desc)
                              from (select pay_method, count(*) n, sum(total - returned_total) rev from ok group by pay_method) x), '[]'),
    'by_hour', (select jsonb_agg(jsonb_build_object('hour', g.h, 'orders', coalesce(x.n, 0)) order by g.h)
                  from generate_series(0, 23) g(h) left join (select h, count(*) n from ok group by h) x on x.h = g.h),
    'top_products', coalesce((select jsonb_agg(jsonb_build_object('product_id', product_id, 'name_en', name_en, 'name_ar', name_ar,
                                     'quantity', q, 'revenue', rev) order by q desc)
                                from (select i.product_id, max(i.product_name_en) name_en, max(i.product_name_ar) name_ar,
                                             sum(i.quantity - i.returned_quantity) q, sum((i.quantity - i.returned_quantity) * i.unit_price) rev
                                        from public.order_items i join ok on ok.id = i.order_id
                                       group by i.product_id having sum(i.quantity - i.returned_quantity) > 0
                                       order by 4 desc limit 10) x), '[]'),
    'by_category', coalesce((select jsonb_agg(jsonb_build_object('name_en', c.name_en, 'name_ar', c.name_ar, 'revenue', x.rev) order by x.rev desc)
                               from (select p.category_id, sum((i.quantity - i.returned_quantity) * i.unit_price) rev
                                       from public.order_items i join ok on ok.id = i.order_id join public.products p on p.id = i.product_id
                                      group by p.category_id) x join public.categories c on c.id = x.category_id), '[]'),
    'inventory', public.inventory_report(p_from, p_to))
  into r;
  return r;
end $$;

-- ============ Settings ============
create function public.admin_settings() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.require_access(public.is_admin());
  return jsonb_build_object(
    'settings', coalesce((select jsonb_object_agg(key, value) from public.store_settings), '{}'),
    'order_types', coalesce((select jsonb_agg(to_jsonb(t) order by t.sort_order) from public.order_types t), '[]'),
    'statuses', coalesce((select jsonb_agg(to_jsonb(s) order by s.sort_order) from public.order_statuses s), '[]'));
end $$;

-- Known keys only; storefront visibility (is_public) is fixed per key.
create function public.save_setting(p_key text, p_value jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.require_access(public.is_admin());
  if p_key not in ('brand', 'contact', 'social', 'hours', 'currency', 'tax', 'payment', 'orders', 'story', 'delivery',
                   'inventory', 'purchasing', 'rate_limits', 'retention', 'returns', 'announcements', 'seo', 'locale') then
    raise exception 'invalid_setting';
  end if;
  if jsonb_typeof(p_value) not in ('object', 'array') then raise exception 'invalid_setting'; end if;
  if p_key = 'payment' and coalesce((p_value ->> 'online_enabled')::boolean, false)
     and nullif(btrim(coalesce(p_value ->> 'provider', '')), '') is null then
    raise exception 'payment_provider_required';
  end if;
  if p_key = 'tax' and coalesce((p_value ->> 'rate')::numeric, 0) not between 0 and 1 then raise exception 'invalid_tax_rate'; end if;
  update public.store_settings set value = p_value where key = p_key;
  if not found then raise exception 'invalid_setting'; end if;
end $$;

-- ============ Team ============
create function public.admin_staff() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.require_access(public.is_admin());
  return coalesce((select jsonb_agg(jsonb_build_object('user_id', u.id, 'email', u.email, 'full_name', p.full_name,
                     'roles', (select array_agg(role order by role) from public.user_roles r where r.user_id = u.id),
                     'last_sign_in_at', u.last_sign_in_at, 'created_at', u.created_at) order by u.created_at)
                    from auth.users u left join public.profiles p on p.id = u.id
                   where exists (select 1 from public.user_roles r where r.user_id = u.id)), '[]');
end $$;

-- Replace a team member's roles. An empty list removes them from the team. The last admin is protected.
create function public.set_staff_roles(p_user_id uuid, p_roles text[]) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.require_access(public.is_admin());
  if exists (select 1 from unnest(coalesce(p_roles, '{}')) r where r not in ('admin', 'staff', 'warehouse')) then
    raise exception 'invalid_role';
  end if;
  insert into public.user_roles (user_id, role)
  select p_user_id, r::public.app_role from unnest(coalesce(p_roles, '{}')) r on conflict do nothing;
  delete from public.user_roles where user_id = p_user_id and not (role::text = any (coalesce(p_roles, '{}')));
end $$;

create function public.admin_newsletter() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.require_access(public.is_admin());
  return coalesce((select jsonb_agg(jsonb_build_object('email', email, 'locale', locale, 'created_at', created_at,
                     'unsubscribe_token', unsubscribe_token, 'unsubscribed_at', unsubscribed_at) order by created_at desc)
                    from public.newsletter_subscribers), '[]');
end $$;

create function public.admin_audit_log(p jsonb default '{}') returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_table text := nullif(p ->> 'table', '');
begin
  perform public.require_access(public.is_admin());
  return coalesce((select jsonb_agg(jsonb_build_object('id', a.id, 'table_name', a.table_name, 'record_id', a.record_id,
                     'action', a.action, 'old_data', a.old_data, 'new_data', a.new_data, 'changed_at', a.changed_at,
                     'by', coalesce(pr.full_name, u.email)) order by a.id desc)
                    from (select * from public.audit_log where v_table is null or table_name = v_table order by id desc limit 100) a
                    left join public.profiles pr on pr.id = a.changed_by left join auth.users u on u.id = a.changed_by), '[]');
end $$;

-- Remove all demo content (catalog, demo orders and their ledger rows) before launch.
create function public.purge_demo_data() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare n_orders int; n_products int;
begin
  perform public.require_access(public.is_admin());
  perform set_config('app.allow_purge', 'on', true);
  delete from public.inventory_transactions t using public.inventory i, public.products p
   where t.inventory_id = i.id and i.product_id = p.id and p.is_demo;
  delete from public.inventory_transactions where order_id in (select id from public.orders where is_demo);
  delete from public.order_return_items where return_id in (select r.id from public.order_returns r join public.orders o on o.id = r.order_id where o.is_demo);
  delete from public.order_returns where order_id in (select id from public.orders where is_demo);
  delete from public.refunds where order_id in (select id from public.orders where is_demo);
  delete from public.order_status_history where order_id in (select id from public.orders where is_demo);
  delete from public.orders where is_demo;
  get diagnostics n_orders = row_count;
  delete from public.customers c where c.is_demo and not exists (select 1 from public.orders o where o.customer_id = c.id);
  delete from public.purchase_receipt_items ri using public.inventory i, public.products p
   where ri.inventory_id = i.id and i.product_id = p.id and p.is_demo;
  delete from public.purchase_receipts r where not exists (select 1 from public.purchase_receipt_items ri where ri.receipt_id = r.id);
  delete from public.purchase_orders po where exists (select 1 from public.purchase_order_items i join public.inventory inv on inv.id = i.inventory_id
                                                       join public.products p on p.id = inv.product_id where i.purchase_order_id = po.id and p.is_demo);
  delete from public.inventory_batches b using public.inventory i, public.products p where b.inventory_id = i.id and i.product_id = p.id and p.is_demo;
  delete from public.products where is_demo;
  get diagnostics n_products = row_count;
  delete from public.categories c where c.is_demo and not exists (select 1 from public.products p where p.category_id = c.id);
  delete from public.suppliers s where s.is_demo and not exists (select 1 from public.purchase_receipts r where r.supplier_id = s.id)
                                  and not exists (select 1 from public.purchase_orders po where po.supplier_id = s.id);
  delete from public.delivery_zones z where z.is_demo and not exists (select 1 from public.orders o where o.zone_id = z.id);
  delete from public.discount_codes where code like 'DEMO%' and not exists (select 1 from public.orders o where o.discount_code_id = discount_codes.id);
  perform set_config('app.allow_purge', 'off', true);
  return jsonb_build_object('orders', n_orders, 'products', n_products);
end $$;

-- =====================================================================
-- 0700 jobs — secure internal execution for scheduled maintenance
--
-- Template problem (08_jobs.sql + assert_allowed): write_off_expired() and purge_old_data()
-- relied on "no auth.uid() means trusted caller". Scheduled jobs therefore depended on the
-- absence of a user context, and the same rule opened those functions to any non-user caller.
--
-- Now:
--   • The work lives in schema "internal" (not exposed by the API, no grants to API roles).
--   • pg_cron calls internal.run_job(...) as the database owner — no JWT, no auth.uid().
--   • Users trigger the same work through public wrappers that strictly require a role.
--   • Every run is recorded in public.job_runs (source cron/manual, result, error).
--   • Each expired batch is written off in its own sub-transaction: one failure is logged
--     and never blocks the others, and every write-off is an independent ledger row.
-- =====================================================================

create function internal.write_off_expired(p_source text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare b record; v_qty numeric; n int := 0; v_value numeric := 0; v_errors jsonb := '[]';
begin
  for b in select id, inventory_id, unit_cost, lot_number from public.inventory_batches
            where quantity > 0 and expiry_date < public.local_today()
            order by expiry_date, id
  loop
    begin
      -- Same lock order as sales (item row, then batch); re-read the balance under the lock so a
      -- concurrent adjustment can never make the write-off larger than what is left.
      perform 1 from public.inventory where id = b.inventory_id for update;
      select quantity into v_qty from public.inventory_batches where id = b.id for update;
      continue when coalesce(v_qty, 0) <= 0;
      insert into public.inventory_transactions (inventory_id, batch_id, type, quantity, reason, source)
      values (b.inventory_id, b.id, 'waste_expired', -v_qty,
              'expired · lot ' || b.lot_number || ' · ' || p_source, case when p_source = 'cron' then 'job' else 'user' end);
      n := n + 1;
      v_value := v_value + v_qty * coalesce(b.unit_cost, 0);
    exception when others then
      v_errors := v_errors || jsonb_build_object('batch_id', b.id, 'error', sqlerrm);
    end;
  end loop;
  return jsonb_build_object('batches', n, 'value', round(v_value, 3), 'errors', v_errors);
end $$;

create function internal.purge_old_data() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  cfg jsonb := coalesce(public.setting('retention'), '{}');
  n_rl int := 0; n_pay int := 0; n_audit int := 0; n_news int := 0; n_cust int := 0; c record;
begin
  delete from public.rate_limits
   where window_start < now() - make_interval(hours => coalesce((cfg ->> 'rate_limits_hours')::int, 24));
  get diagnostics n_rl = row_count;

  if (cfg ->> 'payment_payload_days') is not null then
    update public.payments set provider_payload = null
     where provider_payload is not null
       and created_at < now() - make_interval(days => (cfg ->> 'payment_payload_days')::int);
    get diagnostics n_pay = row_count;
  end if;

  if (cfg ->> 'unsubscribed_newsletter_days') is not null then
    delete from public.newsletter_subscribers
     where unsubscribed_at < now() - make_interval(days => (cfg ->> 'unsubscribed_newsletter_days')::int);
    get diagnostics n_news = row_count;
  end if;

  if (cfg ->> 'audit_log_days') is not null then
    perform set_config('app.allow_purge', 'on', true);
    delete from public.audit_log where changed_at < now() - make_interval(days => (cfg ->> 'audit_log_days')::int);
    get diagnostics n_audit = row_count;
    perform set_config('app.allow_purge', 'off', true);
  end if;

  if (cfg ->> 'anonymize_inactive_customers_days') is not null then
    for c in
      select cu.id from public.customers cu
       where cu.phone not like 'deleted:%' and not cu.is_demo
         and cu.created_at < now() - make_interval(days => (cfg ->> 'anonymize_inactive_customers_days')::int)
         and not exists (select 1 from public.orders o where o.customer_id = cu.id
                          and o.created_at >= now() - make_interval(days => (cfg ->> 'anonymize_inactive_customers_days')::int))
    loop
      perform internal.anonymize_customer(c.id);
      n_cust := n_cust + 1;
    end loop;
  end if;

  return jsonb_build_object('rate_limits', n_rl, 'payment_payloads', n_pay, 'audit_log', n_audit,
                            'newsletter', n_news, 'customers_anonymized', n_cust);
end $$;

-- Runs a job, records the outcome, never raises (so cron keeps a clean log).
create function internal.run_job(p_job text, p_source text default 'cron') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_run bigint; v_result jsonb;
begin
  insert into public.job_runs (job, source, run_by) values (p_job, p_source, (select auth.uid())) returning id into v_run;
  begin
    v_result := case p_job
      when 'write_off_expired' then internal.write_off_expired(p_source)
      when 'purge_old_data' then internal.purge_old_data()
      else null end;
    if v_result is null then raise exception 'unknown_job'; end if;
    update public.job_runs set finished_at = clock_timestamp(), ok = true, result = v_result where id = v_run;
  exception when others then
    update public.job_runs set finished_at = clock_timestamp(), ok = false, error = sqlerrm where id = v_run;
    v_result := jsonb_build_object('error', sqlerrm);
  end;
  return v_result;
end $$;

-- Manual triggers from the dashboard (strict role checks).
create function public.write_off_expired() returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  perform public.require_access(public.is_warehouse());
  return internal.run_job('write_off_expired', 'manual');
end $$;

create function public.purge_old_data() returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  perform public.require_access(public.is_admin());
  return internal.run_job('purge_old_data', 'manual');
end $$;

-- =====================================================================
-- 0800 security — Row Level Security, privilege whitelist, storage, realtime
-- Adapted from template 05_security.sql and audited (see docs/DATABASE.md §RLS audit).
--
-- Two walls:
--   1. Grants: whitelist of tables / columns / functions each API role may touch at all.
--   2. RLS: which rows each person sees or changes.
-- Roles: anon (visitor) · authenticated customer · staff · warehouse · admin · service_role (server)
-- =====================================================================

-- ============ Enable RLS everywhere ============
do $$ declare t text; begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table public.%I enable row level security', t);
  end loop;
end $$;

-- ============ Admin: full control of configuration & catalog ============
do $$ declare t text; begin
  foreach t in array array['categories', 'products', 'product_variants', 'option_groups', 'product_options',
                           'store_settings', 'order_types', 'order_statuses', 'order_status_transitions',
                           'discount_codes', 'inventory', 'user_roles', 'delivery_zones', 'suppliers', 'supplier_items',
                           'inventory_batches', 'purchase_orders', 'purchase_order_items'] loop
    execute format('create policy admin_all on public.%I for all to authenticated using (public.is_admin()) with check (public.is_admin())', t);
  end loop;
end $$;

-- ============ Public catalog (only active, published content) ============
create policy read_active on public.categories for select to anon, authenticated using (is_active or public.is_team());
create policy read_active on public.products   for select to anon, authenticated
  using ((is_active and exists (select 1 from public.categories c where c.id = category_id and c.is_active)) or public.is_team());
create policy read_visible on public.product_variants for select to anon, authenticated
  using (exists (select 1 from public.products p where p.id = product_id));
create policy read_visible on public.option_groups    for select to anon, authenticated
  using (exists (select 1 from public.products p where p.id = product_id));
create policy read_visible on public.product_options  for select to anon, authenticated
  using (exists (select 1 from public.option_groups g where g.id = group_id));
create policy read_public  on public.store_settings   for select to anon, authenticated using (is_public or public.is_team());
create policy read_enabled on public.order_types      for select to anon, authenticated using (is_enabled or public.is_team());
create policy read_all     on public.order_statuses   for select to anon, authenticated using (true);
create policy read_active  on public.delivery_zones   for select to anon, authenticated using (is_active or public.is_team());
create policy team_read    on public.order_status_transitions for select to authenticated using (public.is_team());

-- ============ Accounts ============
create policy own_read     on public.user_roles for select to authenticated using (user_id = (select auth.uid()));
create policy own_read     on public.profiles   for select to authenticated using (id = (select auth.uid()) or public.is_admin());
create policy own_update   on public.profiles   for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));
create policy own_or_staff on public.customers  for select to authenticated using (user_id = (select auth.uid()) or public.is_staff());
create policy own_update   on public.customers  for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy own_all      on public.addresses  for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy staff_read   on public.addresses  for select to authenticated using (public.is_staff());

-- ============ Orders ============
-- Customer: own orders. Team: all. Writes only through functions (no direct UPDATE grant).
create policy read_orders on public.orders for select to authenticated
  using (user_id = (select auth.uid()) or public.is_team());
create policy via_order on public.order_items          for select to authenticated
  using (exists (select 1 from public.orders o where o.id = order_id));
create policy via_item  on public.order_item_options   for select to authenticated
  using (exists (select 1 from public.order_items i where i.id = order_item_id));
create policy via_order on public.order_status_history for select to authenticated
  using (exists (select 1 from public.orders o where o.id = order_id));
create policy via_order on public.payments             for select to authenticated
  using (exists (select 1 from public.orders o where o.id = order_id));
-- Internal notes, returns and refunds: team only — never customers.
create policy team_read on public.order_notes        for select to authenticated using (public.is_team());
create policy team_read on public.order_returns      for select to authenticated using (public.is_team());
create policy team_read on public.order_return_items for select to authenticated using (public.is_team());
create policy team_read on public.refunds            for select to authenticated using (public.is_team());

-- ============ Inventory & purchasing ============
-- Read: whole team. Write: warehouse + admin. Quantities never via direct writes (column grants below).
do $$ declare t text; begin
  foreach t in array array['inventory', 'inventory_batches', 'suppliers', 'supplier_items',
                           'purchase_orders', 'purchase_order_items', 'purchase_receipts', 'purchase_receipt_items',
                           'inventory_transactions'] loop
    execute format('create policy team_read on public.%I for select to authenticated using (public.is_team())', t);
  end loop;
  foreach t in array array['inventory', 'inventory_batches', 'suppliers', 'supplier_items',
                           'purchase_orders', 'purchase_order_items'] loop
    execute format('create policy warehouse_write on public.%I for all to authenticated using (public.is_warehouse()) with check (public.is_warehouse())', t);
  end loop;
end $$;

-- ============ System ============
create policy admin_read   on public.newsletter_subscribers for select to authenticated using (public.is_admin());
create policy admin_delete on public.newsletter_subscribers for delete to authenticated using (public.is_admin());
create policy admin_read   on public.audit_log for select to authenticated using (public.is_admin());
create policy team_read    on public.job_runs  for select to authenticated using (public.is_team());
-- rate_limits: no policy at all → only security-definer functions reach it.

-- ============ Privilege whitelist ============
revoke all on all tables    in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
revoke execute on all functions in schema public from public, anon, authenticated;
revoke all on all functions in schema internal from public;
-- IMPORTANT: Supabase grants new public objects to API roles by default. Any migration that
-- adds a table or function must end with its own explicit grants/revokes (see docs/DATABASE.md).

grant select on public.categories, public.products, public.product_variants, public.option_groups,
                public.product_options, public.store_settings, public.order_types, public.order_statuses,
                public.delivery_zones
             to anon, authenticated;
grant select on public.user_roles, public.discount_codes, public.inventory, public.profiles,
                public.customers, public.addresses, public.orders, public.order_items, public.order_item_options,
                public.order_status_history, public.order_notes, public.order_status_transitions,
                public.order_returns, public.order_return_items, public.refunds,
                public.newsletter_subscribers, public.audit_log, public.job_runs,
                public.suppliers, public.supplier_items, public.inventory_batches,
                public.inventory_transactions, public.purchase_orders, public.purchase_order_items,
                public.purchase_receipts, public.purchase_receipt_items,
                public.stock_items, public.low_stock, public.expiring_batches, public.batch_trace,
                public.stock_movement_summary
             to authenticated;
-- Payments: gateway payloads are never readable through the API (column whitelist).
grant select (id, order_id, method, provider, status, amount, currency, transaction_ref, failure_reason, paid_at, created_at, updated_at)
  on public.payments to authenticated;

-- Configuration & catalog (RLS restricts to admin; warehouse for suppliers / PO lines)
grant insert, update, delete on public.categories, public.products, public.product_variants, public.option_groups,
                public.product_options, public.order_types, public.order_statuses,
                public.order_status_transitions, public.discount_codes, public.user_roles, public.delivery_zones,
                public.suppliers, public.supplier_items, public.purchase_order_items
             to authenticated;
grant update (value) on public.store_settings to authenticated;
grant insert, delete on public.purchase_orders to authenticated;
grant update (supplier_id, status, order_date, expected_date, tax_total, shipping_cost, notes)
  on public.purchase_orders to authenticated;
-- Stock settings only — never quantities.
grant update (unit, track_stock, track_batches, low_stock_threshold, expiry_alert_days, min_sale_shelf_days,
              default_shelf_life_days, last_cost)
  on public.inventory to authenticated;
grant update (production_date, expiry_date, is_blocked, blocked_reason, notes) on public.inventory_batches to authenticated;

grant insert, update, delete on public.addresses to authenticated;
grant delete on public.newsletter_subscribers to authenticated;
grant update (full_name, phone, preferred_language) on public.profiles  to authenticated;
grant update (full_name, email)                     on public.customers to authenticated;

-- Views read sellable stock through this helper.
grant usage on schema internal to authenticated;
grant execute on function internal.sellable_qty(uuid) to authenticated;

-- ============ Function whitelist ============
-- Visitors & customers: storefront reads and role probes.
grant execute on function public.store_config(), public.catalog_categories(), public.catalog_products(jsonb),
                          public.catalog_product(text), public.catalog_home(), public.catalog_sitemap(),
                          public.is_open_now(), public.is_admin(), public.is_staff(), public.is_warehouse(),
                          public.is_team(), public.has_role(public.app_role), public.my_roles(),
                          public.local_today(), public.store_timezone(), public.expiry_alert_days()
             to anon, authenticated;

-- Signed-in users. Every function checks the role it needs (require_access).
grant execute on function public.my_orders(), public.my_order(text), public.set_default_address(uuid),
                          public.admin_session(), public.admin_overview(), public.admin_orders(jsonb), public.admin_order(uuid),
                          public.allowed_next_statuses(uuid), public.change_order_status(uuid, text, text),
                          public.add_order_note(uuid, text), public.mark_cash_paid(uuid),
                          public.process_return(jsonb), public.complete_refund(uuid, text, text),
                          public.admin_products(jsonb), public.admin_product(uuid), public.save_product(jsonb),
                          public.archive_product(uuid, boolean), public.delete_product(uuid),
                          public.admin_categories(), public.save_category(jsonb), public.reorder_categories(uuid[]),
                          public.delete_category(uuid), public.admin_discounts(), public.save_discount(jsonb),
                          public.admin_inventory(jsonb), public.admin_inventory_item(uuid),
                          public.update_inventory_settings(uuid, jsonb), public.admin_stock_movements(jsonb),
                          public.inventory_report(date, date),
                          public.add_stock_batch(uuid, numeric, text, date, date, numeric, text, public.stock_txn_type),
                          public.adjust_stock(uuid, numeric, public.stock_txn_type, text, uuid, numeric),
                          public.count_stock(uuid, numeric, uuid, text), public.set_batch_block(uuid, boolean, text),
                          public.write_off_expired(), public.receive_purchase(jsonb),
                          public.admin_suppliers(), public.admin_supplier(uuid), public.save_supplier(jsonb),
                          public.admin_purchase_orders(jsonb), public.admin_purchase_order(uuid),
                          public.save_purchase_order(jsonb), public.set_purchase_order_status(uuid, text),
                          public.admin_customers(jsonb), public.admin_customer(uuid),
                          public.admin_delivery(), public.save_delivery_zone(jsonb), public.delete_delivery_zone(uuid),
                          public.save_order_type(jsonb), public.admin_analytics(date, date),
                          public.admin_settings(), public.save_setting(text, jsonb),
                          public.admin_staff(), public.set_staff_roles(uuid, text[]),
                          public.admin_newsletter(), public.admin_audit_log(jsonb),
                          public.anonymize_customer(uuid), public.purge_old_data(), public.purge_demo_data()
             to authenticated;

-- Application server only (service_role): customer-facing writes, tracking, payments, throttling.
grant execute on function public.quote_order(jsonb), public.place_order(jsonb, uuid, text),
                          public.track_order(text, text, text),
                          public.settle_payment(text, text, text, numeric, text, jsonb),
                          public.reset_failed_payment(text, text),
                          public.subscribe_newsletter(text, text, text), public.unsubscribe_newsletter(uuid),
                          public.rate_limit_hit(text, text, int, int), public.normalize_phone(text)
             to service_role;

-- ============ Storage: catalog & brand media ============


drop policy if exists media_read   on storage.objects;
drop policy if exists media_insert on storage.objects;
drop policy if exists media_update on storage.objects;
drop policy if exists media_delete on storage.objects;
create policy media_read   on storage.objects for select using (bucket_id = 'media');
create policy media_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'media' and public.is_admin());
create policy media_update on storage.objects for update to authenticated
  using (bucket_id = 'media' and public.is_admin()) with check (bucket_id = 'media' and public.is_admin());
create policy media_delete on storage.objects for delete to authenticated
  using (bucket_id = 'media' and public.is_admin());

-- ============ First admin (bootstrap) ============
-- The dashboard can only grant roles to someone who is already an admin. The very first admin is
-- granted once by the project owner from the SQL editor / psql (database owner only — this
-- function lives in the non-exposed "internal" schema and is not executable by API roles):
--   select internal.bootstrap_admin('owner@example.com');
create function internal.bootstrap_admin(p_email text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  select id into v_id from auth.users where lower(email) = lower(btrim(p_email));
  if v_id is null then raise exception 'user_not_found: create the account first (sign up or dashboard invite)'; end if;
  insert into public.user_roles (user_id, role) values (v_id, 'admin') on conflict do nothing;
  return v_id;
end $$;
revoke all on function internal.bootstrap_admin(text) from public, anon, authenticated;

-- =====================================================================
-- 0900 config — Marj Alhamam Dairy business configuration
-- Adapted from template 06_config.sql.
--
-- Mandatory corrections applied here:
--   • preset := 'store'   (was 'restaurant')
--   • one canonical lifecycle: new → confirmed → packed → shipped → delivered (+ cancelled, returned).
--     out_for_delivery / completed no longer exist anywhere; delivery settings point to shipped/delivered.
--   • currency JOD with 3 decimals, timezone Asia/Amman, country code 962.
--   • template defaults are NOT treated as business facts. Unconfirmed values are safe and neutral:
--       tax rate 0 (confirmed=false) · no opening hours (store treated as open) · contact details empty ·
--       delivery fee 0 / minimum 0 until zones are configured · pickup disabled until confirmed.
--     The dashboard's launch checklist (internal.setup_checklist) lists every one of them.
-- Re-running never overwrites existing settings (on conflict do nothing).
-- =====================================================================

insert into public.store_settings (key, value, is_public) values
  ('brand', '{
     "name_en": "Marj Alhamam Dairy",
     "name_ar": "ألبان مرج الحمام",
     "since": 1987,
     "tagline_en": "A dairy name since 1987",
     "tagline_ar": "اسمٌ في الألبان منذ 1987",
     "schema_type": "Store",
     "logo_path": "/brand/logo.webp",
     "colors": {"primary": "#005C28", "accent": "#C9963F"}
   }', true),

  ('contact', '{"phone": null, "whatsapp": null, "email": null, "address_en": null, "address_ar": null, "map_url": null}', true),
  ('social', '{"instagram": null, "facebook": null, "tiktok": null, "x": null}', true),
  ('phone', '{"country_code": "962", "trunk_prefix": "0"}', true),

  -- Opening hours not confirmed yet: no "days" → always open, enforce_hours stays off.
  -- Format once confirmed: {"days": {"sat": {"open": "08:00", "close": "22:00"}, "fri": {"closed": true}, ...}}
  ('hours', '{"timezone": "Asia/Amman"}', true),

  ('currency', '{"code": "JOD", "decimals": 3, "symbol_en": "JD", "symbol_ar": "د.أ"}', true),

  -- Tax rules for these products are not confirmed: rate 0 until the business sets it.
  ('tax', '{"rate": 0, "inclusive": true, "apply_to_fee": false, "confirmed": false}', true),

  -- Only cash on delivery is operational. Online payment requires a real gateway integration.
  ('payment', '{"cash_enabled": true, "online_enabled": false, "provider": null, "cash_paid_on_delivery": true}', true),

  ('orders', '{
     "accepting": true,
     "enforce_hours": false,
     "prep_minutes": null,
     "paused_message_en": "We are not taking orders right now. Please check back soon.",
     "paused_message_ar": "استقبال الطلبات متوقف مؤقتًا. يرجى العودة قريبًا.",
     "reference_prefix": "MAD",
     "max_items": 40, "max_quantity": 50,
     "schedule_min_minutes": 60, "schedule_max_days": 7,
     "status_on_paid": "confirmed"
   }', true),

  -- Brand story copy: deliberately limited to supplied facts (name, since 1987). confirmed=false until approved.
  ('story', '{
     "confirmed": false,
     "title_en": "A name that has been on the table since 1987",
     "title_ar": "اسمٌ حاضر على المائدة منذ 1987",
     "body_en": "Marj Alhamam Dairy has carried its name since 1987. This store brings our dairy closer to you: order online, we prepare your order with care and bring it to your door.",
     "body_ar": "تحمل ألبان مرج الحمام اسمها منذ عام 1987. هذا المتجر يقرّب منتجاتنا إليك: اطلب أونلاين، ونحضّر طلبك بعناية ونوصله إلى باب بيتك."
   }', true),

  ('announcements', '[
     {"id": "cod", "active": true, "text_en": "Order online · Cash on delivery", "text_ar": "اطلب أونلاين · الدفع عند الاستلام", "href": "/shop"},
     {"id": "since", "active": true, "text_en": "Marj Alhamam Dairy — since 1987", "text_ar": "ألبان مرج الحمام — منذ 1987", "href": "/about"}
   ]', true),

  ('seo', '{
     "title_en": "Marj Alhamam Dairy — Order dairy online",
     "title_ar": "ألبان مرج الحمام — اطلب منتجات الألبان أونلاين",
     "description_en": "Shop Marj Alhamam Dairy online. A dairy name since 1987 — order and pay cash on delivery.",
     "description_ar": "تسوّق منتجات ألبان مرج الحمام أونلاين. اسمٌ في الألبان منذ 1987 — اطلب وادفع عند الاستلام."
   }', true),

  ('locale', '{"default": "ar"}', true),

  -- Canonical lifecycle keys used by delivery operations (no more out_for_delivery / completed).
  ('delivery', '{"require_zone": true, "status_on_dispatch": "shipped", "status_on_delivered": "delivered"}', false),

  ('returns', '{"prefix": "RET", "returnable_statuses": ["shipped", "delivered"], "status_on_full_return": "returned"}', false),

  ('inventory', '{"expiry_alert_days": 3}', false),
  ('purchasing', '{"po_prefix": "PO", "receipt_prefix": "GRN", "over_receipt_percent": 5}', false),

  -- Rate limits. IPs are supplied by the application server (real visitor IPs).
  -- Tracking counts FAILED lookups only.
  ('rate_limits', '{
     "track_window_minutes": 15,
     "track_per_reference": 8,
     "track_per_ip": 40,
     "orders_per_phone_hour": 8,
     "orders_per_ip_hour": 20
   }', false),

  ('retention', '{
     "payment_payload_days": 90,
     "audit_log_days": 730,
     "unsubscribed_newsletter_days": 30,
     "anonymize_inactive_customers_days": null,
     "rate_limits_hours": 24
   }', false)
on conflict (key) do nothing;

-- =====================================================================
-- Order types and statuses — preset "store" (was "restaurant")
-- =====================================================================
do $$
declare
  preset text := 'store';
begin
  if exists (select 1 from public.order_statuses) then
    raise notice 'Statuses already exist, nothing changed.';
    return;
  end if;

  if preset = 'store' then
    -- Delivery fee / minimum are 0 until confirmed; real values come from delivery zones.
    insert into public.order_types (key, name_en, name_ar, needs_address, fee, min_order, allows_schedule, requires_schedule, is_enabled, sort_order) values
      ('delivery', 'Home delivery', 'توصيل للمنزل',  true,  0, 0, false, false, true,  1),
      ('pickup',   'Store pickup',  'استلام من المحل', false, 0, 0, false, false, false, 2);

    insert into public.order_statuses (key, name_en, name_ar, sort_order, is_initial, is_final, is_cancelled, set_by_system) values
      ('new',       'New',       'جديد',         1, true,  false, false, false),
      ('confirmed', 'Confirmed', 'مؤكد',         2, false, false, false, false),
      ('packed',    'Packed',    'تم التجهيز',   3, false, false, false, false),
      ('shipped',   'Shipped',   'في الطريق',    4, false, false, false, false),
      ('delivered', 'Delivered', 'تم التسليم',   5, false, true,  false, false),
      ('returned',  'Returned',  'مرتجع',        6, false, true,  false, true),
      ('cancelled', 'Cancelled', 'ملغي',         7, false, true,  true,  false);

    -- Forward only. Cancellation is possible until shipped; after that it is a return
    -- (process_return), which also moves shipped/delivered orders to "returned" when complete.
    insert into public.order_status_transitions (from_status, to_status) values
      ('new', 'confirmed'), ('new', 'cancelled'),
      ('confirmed', 'packed'), ('confirmed', 'cancelled'),
      ('packed', 'shipped'), ('packed', 'cancelled'),
      ('shipped', 'delivered'), ('shipped', 'returned'),
      ('delivered', 'returned');
  else
    raise exception 'unknown preset: %', preset;
  end if;
end $$;

-- =====================================================================
-- First admin (no passwords in this file):
-- 1. Create the user: Supabase dashboard → Authentication → Users → Add user
--    (or: node scripts/create-admin.mjs you@example.com 'StrongPassword' — uses the service role key)
-- 2. Run once:  insert into public.user_roles (user_id, role) select id, 'admin' from auth.users where email = 'you@example.com';
-- Other team members: 'staff' or 'warehouse' (or invite them from Dashboard → Settings → Team).
-- =====================================================================

-- Customer accounts, order history, per-variant images and selling by weight.
-- Backward compatible: every changed function accepts the payloads the previous release sends.

-- ============ Schema ============
alter table public.product_variants add column if not exists image_path text;
alter table public.order_items add column if not exists weight_grams int
  check (weight_grams is null or weight_grams between 50 and 20000);
comment on column public.order_items.weight_grams is 'Grams per unit for products sold by weight (unit_price is for this weight).';

-- "250 غرام" / "1.5 كيلو" — used in the line snapshot so every screen shows the weight.
create or replace function internal.weight_label(p_grams int, p_lang text) returns text
language sql immutable set search_path = '' as $$
  select case
    when p_grams is null then null
    when p_grams % 1000 = 0 or p_grams > 1000 then
      trim(trailing '.' from trim(trailing '0' from to_char(p_grams / 1000.0, 'FM99990.000')))
        || case when p_lang = 'ar' then ' كيلو' else ' kg' end
    else p_grams::text || case when p_lang = 'ar' then ' غرام' else ' g' end
  end
$$;
revoke all on function internal.weight_label(int, text) from public;

-- ============ Pricing engine ============
create or replace function internal.price_item(it jsonb, p_max_qty int) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  pr public.products; vr public.product_variants; grp record;
  v_ids uuid[]; v_qty int; v_unit numeric; v_inv uuid; v_opts jsonb; v_w int;
begin
  if jsonb_typeof(it) is distinct from 'object' then raise exception 'invalid_items'; end if;
  if coalesce(it ->> 'quantity', '') !~ '^[0-9]{1,4}$' then raise exception 'invalid_quantity'; end if;
  v_qty := (it ->> 'quantity')::int;
  if v_qty not between 1 and p_max_qty then raise exception 'invalid_quantity'; end if;

  select p.* into pr from public.products p join public.categories c on c.id = p.category_id
   where p.id = public.try_uuid(it ->> 'product_id') and p.is_active and p.is_available and c.is_active;
  if not found then raise exception 'product_unavailable'; end if;

  if nullif(it ->> 'variant_id', '') is null then
    select * into vr from public.product_variants where product_id = pr.id and is_default and is_available;
  else
    select * into vr from public.product_variants where id = public.try_uuid(it ->> 'variant_id') and product_id = pr.id;
    if not found then raise exception 'invalid_variant'; end if;
    if not vr.is_available then raise exception 'product_unavailable'; end if;
  end if;
  if vr.id is null and exists (select 1 from public.product_variants where product_id = pr.id) then
    raise exception 'variant_required';
  end if;

  if it ? 'option_ids' and jsonb_typeof(it -> 'option_ids') <> 'array' then raise exception 'invalid_option'; end if;
  select coalesce(array_agg(distinct public.try_uuid(x)), '{}') into v_ids
    from jsonb_array_elements_text(coalesce(it -> 'option_ids', '[]'::jsonb)) x;
  if array_position(v_ids, null) is not null then raise exception 'invalid_option'; end if;
  if (select count(*) from public.product_options o join public.option_groups g on g.id = o.group_id
       where g.product_id = pr.id and o.is_available and o.id = any (v_ids)) <> cardinality(v_ids) then
    raise exception 'invalid_option';
  end if;
  -- Required group left empty: fall back to its default option.
  v_ids := v_ids || coalesce((
    select array_agg(o.id) from public.option_groups g
      join public.product_options o on o.group_id = g.id and o.is_default and o.is_available
     where g.product_id = pr.id and g.min_select > 0
       and not exists (select 1 from public.product_options o2 where o2.group_id = g.id and o2.id = any (v_ids))
  ), '{}');
  for grp in
    select g.min_select, g.max_select,
           (select count(*) from public.product_options o where o.group_id = g.id and o.id = any (v_ids)) as n
      from public.option_groups g where g.product_id = pr.id
  loop
    if grp.n < grp.min_select then raise exception 'option_required'; end if;
    if grp.max_select is not null and grp.n > grp.max_select then raise exception 'option_conflict'; end if;
  end loop;

  v_unit := pr.base_price + coalesce(vr.price_delta, 0)
            + coalesce((select sum(price_delta) from public.product_options where id = any (v_ids)), 0);
  if v_unit < 0 then raise exception 'invalid_price'; end if;
  -- Sold by weight: the catalog price is per kilo; the line carries the grams asked for
  -- (a line without grams is one kilo, so carts saved before this change still price the same).
  if coalesce((pr.attributes ->> 'sell_by_weight')::boolean, false) then
    if nullif(it ->> 'weight_grams', '') is null then v_w := 1000;
    elsif (it ->> 'weight_grams') !~ '^[0-9]{1,5}$' then raise exception 'invalid_weight';
    else v_w := (it ->> 'weight_grams')::int;
    end if;
    if v_w not between 50 and 20000 then raise exception 'invalid_weight'; end if;
    v_unit := v_unit * v_w / 1000.0;
  end if;
  v_unit := public.money_round(v_unit);
  v_inv := internal.inventory_for(pr.id, vr.id);

  select coalesce(jsonb_agg(jsonb_build_object('id', o.id, 'group_name_en', g.name_en, 'group_name_ar', g.name_ar,
                                               'name_en', o.name_en, 'name_ar', o.name_ar, 'price_delta', o.price_delta)
                            order by g.sort_order, o.sort_order), '[]')
    into v_opts
    from public.product_options o join public.option_groups g on g.id = o.group_id where o.id = any (v_ids);

  return jsonb_build_object(
    'product_id', pr.id, 'variant_id', vr.id, 'inventory_id', v_inv, 'quantity', v_qty,
    'weight_grams', v_w, 'stock_quantity', case when v_w is null then v_qty else v_qty * v_w / 1000.0 end,
    'unit_price', v_unit, 'line_total', v_unit * v_qty,
    'slug', pr.slug, 'image_path', pr.image_path, 'visual', pr.attributes -> 'visual',
    'name_en', pr.name_en, 'name_ar', pr.name_ar, 'variant_name_en', nullif(concat_ws(' · ', vr.name_en, internal.weight_label(v_w, 'en')), ''),
    'variant_name_ar', nullif(concat_ws(' · ', vr.name_ar, internal.weight_label(v_w, 'ar')), ''),
    'option_ids', to_jsonb(v_ids), 'options', v_opts);
end $$;

create or replace function public.quote_order(payload jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_ord   jsonb := coalesce(public.setting('orders'), '{}');
  v_taxs  jsonb := coalesce(public.setting('tax'), '{}');
  v_maxq  int   := coalesce((v_ord ->> 'max_quantity')::int, 50);
  v_maxit int   := coalesce((v_ord ->> 'max_items')::int, 50);
  v_code  text  := nullif(upper(btrim(coalesce(payload ->> 'discount_code', ''))), '');
  v_phone text  := public.normalize_phone(payload #>> '{customer,phone}');
  it jsonb; v_line jsonb; v_lines jsonb := '[]'; i int := 0;
  v_sub numeric := 0; v_disc numeric := 0; v_fee numeric := 0; v_tax numeric := 0; v_total numeric;
  v_ful jsonb; v_ful_err text; v_disc_err text; v_ok boolean := true; v_avail numeric; inv_need jsonb := '{}';
  k text; v_need numeric;
begin
  if jsonb_typeof(payload -> 'items') is distinct from 'array' then raise exception 'invalid_items'; end if;
  if jsonb_array_length(payload -> 'items') > v_maxit then raise exception 'invalid_items'; end if;

  for it in select value from jsonb_array_elements(payload -> 'items') loop
    i := i + 1;
    begin
      v_line := internal.price_item(it, v_maxq) || jsonb_build_object('index', i - 1, 'ok', true);
      if v_line ->> 'inventory_id' is not null then
        inv_need := jsonb_set(inv_need, array[v_line ->> 'inventory_id'],
                              to_jsonb(coalesce((inv_need ->> (v_line ->> 'inventory_id'))::numeric, 0) + coalesce(v_line ->> 'stock_quantity', v_line ->> 'quantity')::numeric));
      end if;
    exception when others then
      v_line := jsonb_build_object('index', i - 1, 'ok', false, 'error', sqlerrm,
                                   'product_id', it ->> 'product_id', 'variant_id', it ->> 'variant_id',
                                   'quantity', it -> 'quantity', 'line_total', 0);
    end;
    v_lines := v_lines || jsonb_build_array(v_line);
  end loop;

  -- Stock: total requested per inventory item (several lines can share one item).
  for k, v_need in select key, value::numeric from jsonb_each_text(inv_need) loop
    v_avail := internal.sellable_qty(k::uuid);
    if v_avail is not null and v_avail < v_need then
      select coalesce(jsonb_agg(case when l ->> 'inventory_id' = k
                                     then l || jsonb_build_object('ok', false, 'error', 'out_of_stock', 'available', floor(v_avail))
                                     else l end order by (l ->> 'index')::int), '[]')
        into v_lines from jsonb_array_elements(v_lines) l;
    end if;
  end loop;

  select coalesce(sum((l ->> 'line_total')::numeric) filter (where (l ->> 'ok')::boolean), 0),
         bool_and((l ->> 'ok')::boolean)
    into v_sub, v_ok from jsonb_array_elements(v_lines) l;
  v_ok := coalesce(v_ok, false) and i > 0;

  begin
    v_ful := internal.resolve_fulfilment(payload, false);
  exception when others then
    v_ful_err := sqlerrm; v_ok := false;
    v_ful := jsonb_build_object('fee', 0, 'min_order', 0);
  end;
  v_fee := coalesce((v_ful ->> 'fee')::numeric, 0);
  if (v_ful ->> 'free_delivery_over') is not null and v_sub >= (v_ful ->> 'free_delivery_over')::numeric then v_fee := 0; end if;

  if v_code is not null then
    begin
      select d.amount into v_disc from internal.discount_for(v_code, v_sub, v_ful ->> 'order_type', v_phone) d;
    exception when others then
      v_disc_err := sqlerrm; v_disc := 0;
    end;
  end if;

  v_tax := internal.compute_tax(greatest(v_sub - v_disc, 0)
             + case when coalesce((v_taxs ->> 'apply_to_fee')::boolean, false) then v_fee else 0 end);
  v_total := greatest(v_sub - v_disc, 0) + v_fee
             + case when coalesce((v_taxs ->> 'inclusive')::boolean, true) then 0 else v_tax end;

  return jsonb_build_object(
    'lines', v_lines,
    'subtotal', v_sub,
    'discount', jsonb_build_object('code', v_code, 'amount', v_disc, 'error', v_disc_err),
    'fee', v_fee,
    'fulfilment', v_ful, 'fulfilment_error', v_ful_err,
    'below_min_order', v_sub < coalesce((v_ful ->> 'min_order')::numeric, 0),
    'tax', jsonb_build_object('rate', coalesce((v_taxs ->> 'rate')::numeric, 0),
                              'inclusive', coalesce((v_taxs ->> 'inclusive')::boolean, true), 'amount', v_tax),
    'total', v_total,
    'currency', coalesce(public.setting('currency') ->> 'code', 'JOD'),
    'accepting', coalesce((v_ord ->> 'accepting')::boolean, true)
                 and (not coalesce((v_ord ->> 'enforce_hours')::boolean, false) or public.is_open_now()),
    'can_checkout', v_ok and v_sub >= coalesce((v_ful ->> 'min_order')::numeric, 0)
                    and coalesce((v_ord ->> 'accepting')::boolean, true));
end $$;

create or replace function public.place_order(payload jsonb, p_user_id uuid default null, p_client_ip text default null)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_name   text := btrim(coalesce(payload #>> '{customer,name}', ''));
  v_phone  text := public.normalize_phone(payload #>> '{customer,phone}');
  v_email  text := nullif(lower(btrim(coalesce(payload #>> '{customer,email}', ''))), '');
  v_area   text := nullif(btrim(coalesce(payload #>> '{address,area}', '')), '');
  v_addr   text := nullif(btrim(coalesce(payload #>> '{address,line1}', '')), '');
  v_dir    text := left(nullif(btrim(coalesce(payload #>> '{address,directions}', '')), ''), 300);
  v_notes  text := left(nullif(btrim(coalesce(payload ->> 'notes', '')), ''), 500);
  v_req    uuid := public.try_uuid(payload ->> 'client_request_id');
  v_ord    jsonb := coalesce(public.setting('orders'), '{}');
  v_pay    jsonb := coalesce(public.setting('payment'), '{}');
  v_taxs   jsonb := coalesce(public.setting('tax'), '{}');
  v_cur    text  := coalesce(public.setting('currency') ->> 'code', 'JOD');
  v_maxit  int   := coalesce((v_ord ->> 'max_items')::int, 50);
  v_maxq   int   := coalesce((v_ord ->> 'max_quantity')::int, 50);
  v_rl     jsonb := coalesce(public.setting('rate_limits'), '{}');
  v_code   text  := nullif(upper(btrim(coalesce(payload ->> 'discount_code', ''))), '');
  v_method public.payment_method;
  v_ful    jsonb; v_when timestamptz;
  v_cust uuid; v_order uuid; v_ref text; v_status text; v_item uuid; v_did uuid; v_line jsonb; it jsonb;
  v_sub numeric := 0; v_disc numeric := 0; v_fee numeric := 0; v_tax numeric := 0; v_total numeric;
  v_existing public.orders; v_priced jsonb := '[]';
begin
  -- 0. Idempotency: the same checkout submitted twice returns the first order.
  if v_req is not null then
    select * into v_existing from public.orders where client_request_id = v_req;
    if found then
      if v_existing.customer_phone is distinct from v_phone then raise exception 'invalid_request'; end if;
      return jsonb_build_object('reference', v_existing.reference, 'status', v_existing.status, 'total', v_existing.total,
                                'currency', v_existing.currency, 'duplicate', true);
    end if;
  end if;

  -- 1. Customer & request
  if v_name = '' or length(v_name) > 100 then raise exception 'invalid_name'; end if;
  if v_phone is null then raise exception 'invalid_phone'; end if;
  if v_email is not null and (length(v_email) > 254 or v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$') then
    raise exception 'invalid_email';
  end if;
  if jsonb_typeof(payload -> 'items') is distinct from 'array'
     or jsonb_array_length(payload -> 'items') not between 1 and v_maxit then raise exception 'invalid_items'; end if;
  if coalesce(payload ->> 'payment_method', 'cash') not in ('cash', 'online') then raise exception 'invalid_payment_method'; end if;
  v_method := coalesce(payload ->> 'payment_method', 'cash')::public.payment_method;

  perform public.rate_limit_hit('order_phone', v_phone, (v_rl ->> 'orders_per_phone_hour')::int, 3600);
  perform public.rate_limit_hit('order_ip', p_client_ip, (v_rl ->> 'orders_per_ip_hour')::int, 3600);

  -- 2. Store rules (enforced here, not just in the UI)
  if not coalesce((v_ord ->> 'accepting')::boolean, true) then raise exception 'orders_paused'; end if;
  v_ful := internal.resolve_fulfilment(payload, true);
  if (v_method = 'cash' and not coalesce((v_pay ->> 'cash_enabled')::boolean, true))
     or (v_method = 'online' and not coalesce((v_pay ->> 'online_enabled')::boolean, false)) then
    raise exception 'payment_method_unavailable';
  end if;
  if (v_ful ->> 'needs_address')::boolean then
    if v_addr is null or length(v_addr) < 3 or length(v_addr) > 300 then raise exception 'address_required'; end if;
    if v_area is null then v_area := coalesce(v_ful ->> 'zone_name_ar', v_ful ->> 'zone_name_en'); end if;
  else
    v_addr := null; v_area := null; v_dir := null;
  end if;
  v_fee := (v_ful ->> 'fee')::numeric;

  if nullif(btrim(coalesce(payload ->> 'scheduled_for', '')), '') is not null then
    if not (v_ful ->> 'allows_schedule')::boolean then raise exception 'schedule_unavailable'; end if;
    begin v_when := (payload ->> 'scheduled_for')::timestamptz;
    exception when others then raise exception 'invalid_schedule'; end;
    if v_when < now() + make_interval(mins => coalesce((v_ord ->> 'schedule_min_minutes')::int, 30))
       or v_when > now() + make_interval(days => coalesce((v_ord ->> 'schedule_max_days')::int, 14)) then
      raise exception 'invalid_schedule';
    end if;
    if coalesce((v_ord ->> 'enforce_hours')::boolean, false) and not public.is_open_at(v_when) then raise exception 'store_closed'; end if;
  else
    if (v_ful ->> 'requires_schedule')::boolean then raise exception 'schedule_required'; end if;
    if coalesce((v_ord ->> 'enforce_hours')::boolean, false) and not public.is_open_now() then raise exception 'store_closed'; end if;
  end if;

  -- 3. Price every line from the database, then lock the stock rows they draw from, all at once and
  --    in one fixed order (by id). Concurrent orders for the same items queue here instead of
  --    deadlocking (the order-line foreign keys would otherwise take shared locks first).
  for it in select value from jsonb_array_elements(payload -> 'items') loop
    v_priced := v_priced || jsonb_build_array(internal.price_item(it, v_maxq));
  end loop;
  perform 1 from public.inventory
   where id in (select (l ->> 'inventory_id')::uuid from jsonb_array_elements(v_priced) l where l ->> 'inventory_id' is not null)
   order by id for update;

  -- Customer (phone identifies). An existing customer's record is never overwritten from a new order.
  insert into public.customers (user_id, full_name, phone, email)
  values (p_user_id, v_name, v_phone, v_email)
  on conflict (phone) do update set phone = excluded.phone
  returning id into v_cust;

  insert into public.orders (user_id, customer_id, customer_name, customer_phone, customer_email, order_type,
                             delivery_area, delivery_address, delivery_directions, zone_id, scheduled_for, notes,
                             currency, client_request_id)
  values (p_user_id, v_cust, v_name, v_phone, v_email, v_ful ->> 'order_type',
          v_area, v_addr, v_dir, public.try_uuid(v_ful ->> 'zone_id'), v_when, v_notes, v_cur, v_req)
  returning id, reference, status into v_order, v_ref, v_status;

  -- 4. Lines (already priced), stock taken FEFO under the locks taken above
  for v_line in select value from jsonb_array_elements(v_priced) loop
    insert into public.order_items (order_id, product_id, variant_id, inventory_id, product_name_en, product_name_ar,
                                    variant_name_en, variant_name_ar, unit_price, quantity, weight_grams)
    values (v_order, (v_line ->> 'product_id')::uuid, public.try_uuid(v_line ->> 'variant_id'),
            public.try_uuid(v_line ->> 'inventory_id'), v_line ->> 'name_en', v_line ->> 'name_ar',
            v_line ->> 'variant_name_en', v_line ->> 'variant_name_ar',
            (v_line ->> 'unit_price')::numeric, (v_line ->> 'quantity')::int, (v_line ->> 'weight_grams')::int)
    returning id into v_item;
    if v_line ->> 'inventory_id' is not null then
      perform internal.consume_stock((v_line ->> 'inventory_id')::uuid,
                coalesce(v_line ->> 'stock_quantity', v_line ->> 'quantity')::numeric, 'sale',
                jsonb_build_object('order_id', v_order, 'order_item_id', v_item, 'reason', v_ref, 'source', 'system'),
                null,
                public.local_today() + (select min_sale_shelf_days from public.inventory where id = (v_line ->> 'inventory_id')::uuid));
    end if;
    insert into public.order_item_options (order_item_id, option_id, group_name_en, group_name_ar, name_en, name_ar, price_delta)
    select v_item, (o ->> 'id')::uuid, o ->> 'group_name_en', o ->> 'group_name_ar', o ->> 'name_en', o ->> 'name_ar',
           (o ->> 'price_delta')::numeric
      from jsonb_array_elements(v_line -> 'options') o;
    v_sub := v_sub + (v_line ->> 'line_total')::numeric;
  end loop;

  -- 5. Minimum, delivery fee, discount (locked), tax, total
  if v_sub < (v_ful ->> 'min_order')::numeric then raise exception 'below_min_order'; end if;
  if (v_ful ->> 'free_delivery_over') is not null and v_sub >= (v_ful ->> 'free_delivery_over')::numeric then v_fee := 0; end if;

  if v_code is not null then
    -- Concurrent orders on one code run one after another: global and per-customer limits hold.
    perform 1 from public.discount_codes where code = v_code for update;
    select d.discount_id, d.amount into v_did, v_disc
      from internal.discount_for(v_code, v_sub, v_ful ->> 'order_type', v_phone) d;
    update public.discount_codes set used_count = used_count + 1
     where id = v_did and (max_uses is null or used_count < max_uses);
    if not found then raise exception 'invalid_discount'; end if;
  end if;

  v_tax := internal.compute_tax(greatest(v_sub - v_disc, 0)
             + case when coalesce((v_taxs ->> 'apply_to_fee')::boolean, false) then v_fee else 0 end);
  v_total := greatest(v_sub - v_disc, 0) + v_fee
             + case when coalesce((v_taxs ->> 'inclusive')::boolean, true) then 0 else v_tax end;

  update public.orders set subtotal = v_sub, discount_total = v_disc, fee_total = v_fee,
         tax_total = v_tax, total = v_total, discount_code_id = v_did
   where id = v_order;
  insert into public.payments (order_id, method, provider, amount, currency)
  values (v_order, v_method, case when v_method = 'cash' then 'cash' end, v_total, v_cur);

  return jsonb_build_object('reference', v_ref, 'status', v_status, 'total', v_total, 'currency', v_cur,
                            'prep_minutes', (v_ord ->> 'prep_minutes')::int,
                            'estimated_minutes', (v_ful ->> 'estimated_minutes')::int,
                            'scheduled_for', v_when, 'payment_method', v_method);
end $$;

-- ============ Order JSON ============
create or replace function internal.order_public_json(p_order_id uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'reference', o.reference, 'created_at', o.created_at, 'updated_at', o.updated_at,
    'status', o.status, 'status_name_en', s.name_en, 'status_name_ar', s.name_ar,
    'is_final', s.is_final, 'is_cancelled', s.is_cancelled,
    'order_type', o.order_type, 'order_type_name_en', t.name_en, 'order_type_name_ar', t.name_ar,
    'customer_name', o.customer_name,
    'delivery', jsonb_build_object('area', o.delivery_area, 'address', o.delivery_address,
                                   'directions', o.delivery_directions, 'notes', o.notes,
                                   'zone_name_en', z.name_en, 'zone_name_ar', z.name_ar,
                                   'estimated_minutes', z.estimated_minutes),
    'totals', jsonb_build_object('subtotal', o.subtotal, 'discount', o.discount_total, 'fee', o.fee_total,
                                 'tax', o.tax_total, 'total', o.total, 'returned', o.returned_total),
    'tax_inclusive', coalesce((public.setting('tax') ->> 'inclusive')::boolean, true),
    'currency', o.currency, 'scheduled_for', o.scheduled_for, 'delivered_at', o.delivered_at,
    'cancelled_at', o.cancelled_at,
    'payment', (select jsonb_build_object('method', p.method, 'status', p.status)
                  from public.payments p where p.order_id = o.id order by p.created_at limit 1),
    'items', coalesce((select jsonb_agg(jsonb_build_object(
                'name_en', i.product_name_en, 'name_ar', i.product_name_ar,
                'variant_name_en', i.variant_name_en, 'variant_name_ar', i.variant_name_ar,
                'quantity', i.quantity, 'weight_grams', i.weight_grams, 'returned_quantity', i.returned_quantity,
                'unit_price', i.unit_price, 'line_total', i.line_total,
                'slug', pr.slug, 'image_path', pr.image_path, 'visual', pr.attributes -> 'visual',
                'options', coalesce((select jsonb_agg(jsonb_build_object('name_en', io.name_en, 'name_ar', io.name_ar))
                                       from public.order_item_options io where io.order_item_id = i.id), '[]'))
              order by i.product_name_en)
              from public.order_items i left join public.products pr on pr.id = i.product_id
             where i.order_id = o.id), '[]'),
    'timeline', coalesce((select jsonb_agg(jsonb_build_object('status', h.status, 'name_en', hs.name_en,
                                                              'name_ar', hs.name_ar, 'at', h.changed_at) order by h.id)
                            from public.order_status_history h join public.order_statuses hs on hs.key = h.status
                           where h.order_id = o.id), '[]'),
    'steps', coalesce((select jsonb_agg(jsonb_build_object('key', st.key, 'name_en', st.name_en, 'name_ar', st.name_ar)
                                        order by st.sort_order)
                         from public.order_statuses st where not st.is_cancelled and not st.set_by_system), '[]'))
  from public.orders o
  join public.order_statuses s on s.key = o.status
  join public.order_types t on t.key = o.order_type
  left join public.delivery_zones z on z.id = o.zone_id
 where o.id = p_order_id
$$;

-- ============ Catalog ============
create or replace function internal.product_card(p_id uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', p.id, 'slug', p.slug, 'name_en', p.name_en, 'name_ar', p.name_ar,
    'description_en', left(p.description_en, 220), 'description_ar', left(p.description_ar, 220),
    'image_path', p.image_path, 'visual', p.attributes -> 'visual',
    'size_en', p.attributes ->> 'size_en', 'size_ar', p.attributes ->> 'size_ar',
    'sell_by_weight', coalesce((p.attributes ->> 'sell_by_weight')::boolean, false),
    'price', p.base_price + coalesce(dv.price_delta, 0),
    'price_from', p.base_price + coalesce((select min(v.price_delta) from public.product_variants v
                                            where v.product_id = p.id and v.is_available), 0),
    'compare_at_price', p.compare_at_price,
    'has_variants', exists (select 1 from public.product_variants v where v.product_id = p.id),
    'has_options', exists (select 1 from public.option_groups g where g.product_id = p.id),
    'default_variant_id', dv.id,
    'is_featured', p.is_featured, 'is_available', p.is_available, 'created_at', p.created_at,
    'category', jsonb_build_object('slug', c.slug, 'name_en', c.name_en, 'name_ar', c.name_ar),
    'stock', case when p.is_available then internal.stock_state(p.id)
                  else jsonb_build_object('in_stock', false, 'low_stock', false) end)
  from public.products p
  join public.categories c on c.id = p.category_id
  left join lateral (select v.id, v.price_delta from public.product_variants v
                      where v.product_id = p.id and v.is_default and v.is_available limit 1) dv on true
 where p.id = p_id
$$;

create or replace function public.catalog_product(p_slug text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select internal.product_card(p.id) || jsonb_build_object(
    'description_en', p.description_en, 'description_ar', p.description_ar,
    'gallery', to_jsonb(p.gallery), 'attributes', p.attributes, 'sku', p.sku, 'updated_at', p.updated_at,
    'variants', coalesce((select jsonb_agg(jsonb_build_object(
                    'id', v.id, 'name_en', v.name_en, 'name_ar', v.name_ar, 'price', p.base_price + v.price_delta,
                    'is_default', v.is_default, 'image_path', v.image_path,
                    'in_stock', v.is_available and coalesce(internal.sellable_qty(internal.inventory_for(p.id, v.id)) > 0, true))
                  order by v.sort_order, v.name_en) from public.product_variants v where v.product_id = p.id), '[]'),
    'option_groups', coalesce((select jsonb_agg(jsonb_build_object(
                    'id', g.id, 'key', g.key, 'name_en', g.name_en, 'name_ar', g.name_ar,
                    'min_select', g.min_select, 'max_select', g.max_select,
                    'options', coalesce((select jsonb_agg(jsonb_build_object('id', o.id, 'name_en', o.name_en, 'name_ar', o.name_ar,
                                            'price_delta', o.price_delta, 'is_default', o.is_default) order by o.sort_order)
                                         from public.product_options o where o.group_id = g.id and o.is_available), '[]'))
                  order by g.sort_order) from public.option_groups g where g.product_id = p.id), '[]'),
    'related', coalesce((select jsonb_agg(internal.product_card(r.id) order by r.is_featured desc, r.sort_order)
                           from (select r.id, r.is_featured, r.sort_order from public.products r
                                  where r.category_id = p.category_id and r.id <> p.id and r.is_active
                                  order by r.is_featured desc, r.sort_order limit 4) r), '[]'))
  from public.products p join public.categories c on c.id = p.category_id
 where p.slug = p_slug and p.is_active and c.is_active
$$;

-- ============ Customer order history (signed-in customers, own orders, full detail) ============
create or replace function public.my_order_history(p_limit int default 30) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(internal.order_public_json(x.id) order by x.created_at desc), '[]')
    from (select o.id, o.created_at from public.orders o
           where (select auth.uid()) is not null and o.user_id = (select auth.uid())
           order by o.created_at desc
           limit least(greatest(coalesce(p_limit, 30), 1), 100)) x
$$;
revoke execute on function public.my_order_history(int) from public, anon;
grant execute on function public.my_order_history(int) to authenticated;

-- Order lines show the photo of the chosen variant (e.g. the yellow Indomie pack, the 800 g
-- luncheon tin) instead of the product's main photo: in quotes / cart repricing and in the
-- order JSON customers see on the tracking page. Product photo stays the fallback.
-- Patches the two functions from 20261207000100 in place; grants and owners are kept.
do $$
declare d text;
begin
  d := pg_get_functiondef('internal.price_item(jsonb, integer)'::regprocedure);
  if position('''image_path'', pr.image_path,' in d) > 0 then
    execute replace(d, '''image_path'', pr.image_path,', '''image_path'', coalesce(vr.image_path, pr.image_path),');
  elsif position('coalesce(vr.image_path, pr.image_path)' in d) = 0 then
    raise exception 'price_item: image_path line not found';
  end if;

  d := pg_get_functiondef('internal.order_public_json(uuid)'::regprocedure);
  if position('left join public.product_variants pv' in d) = 0 then
    if position('from public.order_items i left join public.products pr on pr.id = i.product_id' in d) = 0 then
      raise exception 'order_public_json: order_items join not found';
    end if;
    d := replace(d, '''image_path'', pr.image_path,', '''image_path'', coalesce(pv.image_path, pr.image_path),');
    d := replace(d, 'from public.order_items i left join public.products pr on pr.id = i.product_id',
                    'from public.order_items i left join public.products pr on pr.id = i.product_id'
                    || ' left join public.product_variants pv on pv.id = i.variant_id');
    execute d;
  end if;
end $$;

-- Customers could not save a phone on their profile: the phone-normalising trigger ran with the
-- caller's rights and `authenticated` may not execute public.normalize_phone (revoked in
-- 20261204000800_security). Run the trigger with its owner's rights instead; it only rewrites
-- NEW.phone of the row being written.
alter function public.normalize_phone_column() security definer;
revoke all on function public.normalize_phone_column() from public, anon, authenticated;

insert into public.store_settings(key,value,is_public) values ('location', '{"url":"https://maps.app.goo.gl/WdHwRDGYVAdhZ8GN7","display_name":"Marj Al-Hamam Dairy","address":"","coordinates":"31.9752645, 35.9507701"}', true) on conflict do nothing;
