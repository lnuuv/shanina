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
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('media', 'media', true, 3145728, array['image/jpeg', 'image/png', 'image/webp', 'image/avif'])
on conflict (id) do update set public = excluded.public, file_size_limit = excluded.file_size_limit,
                               allowed_mime_types = excluded.allowed_mime_types;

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

-- ============ Realtime (orders board) ============
do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (select 1 from pg_publication_tables
                      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'orders') then
    alter publication supabase_realtime add table public.orders;
  end if;
end $$;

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
