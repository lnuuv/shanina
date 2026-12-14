-- =====================================================================
-- Test fixtures (LOCAL TEST DATABASE ONLY — scripts/db/test.sh). Committed once, then every
-- test file runs inside its own transaction and rolls back.
-- =====================================================================
create schema if not exists tests;
-- pgTAP lives in its own schema: it defines functions such as has_role() that would otherwise
-- overload the application's own functions in public.
create extension if not exists pgtap schema tests;

-- Runs a statement as an API role with an optional user (JWT "sub") and returns
--   'ok:<first column>'  or  'error:<message>'
-- The role switch happens inside the sub-block, so an error rolls it back to the owner.
create or replace function tests.exec_as(p_role text, p_uid uuid, p_sql text) returns text
language plpgsql as $$
declare r text;
begin
  perform set_config('request.jwt.claims',
                     case when p_uid is null then json_build_object('role', p_role)::text
                          else json_build_object('sub', p_uid, 'role', p_role)::text end, true);
  begin
    perform set_config('role', p_role, true);
    execute p_sql into r;
    perform set_config('role', 'postgres', true);
  exception when others then
    perform set_config('request.jwt.claims', '', true);
    return 'error:' || sqlerrm;
  end;
  perform set_config('request.jwt.claims', '', true);
  return 'ok:' || coalesce(r, 'null');
end $$;

-- Calls an owner-level statement as a given team member (for engine functions that check roles).
create or replace function tests.as_user(p_uid uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated')::text, true)
$$;
create or replace function tests.as_nobody() returns void language sql as $$
  select set_config('request.jwt.claims', '', true)
$$;

create or replace function tests.uid(p_name text) returns uuid language sql immutable as $$
  select case p_name
    when 'admin'     then '00000000-0000-4000-8000-00000000000a'
    when 'staff'     then '00000000-0000-4000-8000-00000000000b'
    when 'warehouse' then '00000000-0000-4000-8000-00000000000c'
    when 'customer'  then '00000000-0000-4000-8000-00000000000d'
    when 'customer2' then '00000000-0000-4000-8000-00000000000e'
  end::uuid
$$;

insert into auth.users (id, email, raw_user_meta_data) values
  (tests.uid('admin'),     'admin@test.local',     '{"full_name": "Test Admin"}'),
  (tests.uid('staff'),     'staff@test.local',     '{"full_name": "Test Staff"}'),
  (tests.uid('warehouse'), 'warehouse@test.local', '{"full_name": "Test Warehouse"}'),
  (tests.uid('customer'),  'customer@test.local',  '{"full_name": "Test Customer"}'),
  (tests.uid('customer2'), 'customer2@test.local', '{"full_name": "Other Customer"}');
insert into public.user_roles (user_id, role) values
  (tests.uid('admin'), 'admin'), (tests.uid('staff'), 'staff'), (tests.uid('warehouse'), 'warehouse');

-- ---------- Catalog fixtures ----------
insert into public.categories (id, slug, name_en, name_ar, sort_order) values
  ('10000000-0000-4000-8000-000000000001', 'tst-dairy', 'Test Dairy', 'ألبان اختبار', 1);
insert into public.categories (id, slug, name_en, name_ar, sort_order, is_active) values
  ('10000000-0000-4000-8000-000000000002', 'tst-hidden', 'Hidden', 'مخفي', 2, false);

-- Batch-tracked product: milk (price 1.000)
insert into public.products (id, category_id, slug, name_en, name_ar, base_price) values
  ('20000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', 'tst-milk', 'Test Milk', 'حليب اختبار', 1.000);
-- Untracked-batches product: butter (price 2.500, plain quantity)
insert into public.products (id, category_id, slug, name_en, name_ar, base_price) values
  ('20000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000001', 'tst-butter', 'Test Butter', 'زبدة اختبار', 2.500);
-- Product with variants (sizes): cheese 3.000 / +1.500
insert into public.products (id, category_id, slug, name_en, name_ar, base_price) values
  ('20000000-0000-4000-8000-000000000003', '10000000-0000-4000-8000-000000000001', 'tst-cheese', 'Test Cheese', 'جبنة اختبار', 3.000);
insert into public.product_variants (id, product_id, name_en, name_ar, price_delta, is_default, sort_order) values
  ('30000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000003', 'Small', 'صغير', 0, true, 1),
  ('30000000-0000-4000-8000-000000000002', '20000000-0000-4000-8000-000000000003', 'Large', 'كبير', 1.500, false, 2);
-- Archived product, and a product inside a hidden category
insert into public.products (id, category_id, slug, name_en, name_ar, base_price, is_active) values
  ('20000000-0000-4000-8000-000000000004', '10000000-0000-4000-8000-000000000001', 'tst-archived', 'Archived', 'مؤرشف', 1.000, false);
insert into public.products (id, category_id, slug, name_en, name_ar, base_price) values
  ('20000000-0000-4000-8000-000000000005', '10000000-0000-4000-8000-000000000002', 'tst-in-hidden', 'In hidden', 'في مخفي', 1.000);

-- Stock
update public.inventory set track_stock = true, track_batches = true, min_sale_shelf_days = 2, default_shelf_life_days = 10
 where product_id = '20000000-0000-4000-8000-000000000001';
update public.inventory set track_stock = true where product_id = '20000000-0000-4000-8000-000000000002';

-- Milk batches (relative to "today" in Asia/Amman):
--   X expired (-1d) 5 · N near expiry (+1d, below min shelf 2d) 4 · K blocked (+2d) 10 · A (+3d) 3 · B (+10d) 5
-- Sellable = A + B = 8. FEFO order for sales: A then B.
insert into public.inventory_batches (id, inventory_id, lot_number, expiry_date, initial_quantity, unit_cost, is_blocked, blocked_reason)
select v.id::uuid, i.id, v.lot, public.local_today() + v.d, v.q, 0.5, v.blocked, case when v.blocked then 'quality hold' end
  from public.inventory i,
       (values ('40000000-0000-4000-8000-00000000000a', 'X', -1, 5, false),
               ('40000000-0000-4000-8000-00000000000b', 'N',  1, 4, false),
               ('40000000-0000-4000-8000-00000000000c', 'K',  2, 10, true),
               ('40000000-0000-4000-8000-00000000000d', 'A',  3, 3, false),
               ('40000000-0000-4000-8000-00000000000e', 'B', 10, 5, false)) v(id, lot, d, q, blocked)
 where i.product_id = '20000000-0000-4000-8000-000000000001';
insert into public.inventory_transactions (inventory_id, batch_id, type, quantity, reason)
select inventory_id, id, 'opening', initial_quantity, 'fixture' from public.inventory_batches
 where inventory_id = (select id from public.inventory where product_id = '20000000-0000-4000-8000-000000000001');
insert into public.inventory_transactions (inventory_id, type, quantity, unit_cost, reason)
select id, 'opening', 20, 1.2, 'fixture' from public.inventory where product_id = '20000000-0000-4000-8000-000000000002';

-- Delivery zone: fee 1.000, minimum 2.000, free over 50
insert into public.delivery_zones (id, name_en, name_ar, areas, fee, min_order, free_delivery_over, estimated_minutes) values
  ('50000000-0000-4000-8000-000000000001', 'Test Zone', 'منطقة اختبار', array['Test'], 1.000, 2.000, 50.000, 60);

-- Payload builder: one delivery order with the given items and phone
create or replace function tests.order_payload(p_items jsonb, p_phone text, p_extra jsonb default '{}') returns jsonb
language sql as $$
  select jsonb_build_object(
    'customer', jsonb_build_object('name', 'Test Buyer', 'phone', p_phone),
    'order_type', 'delivery', 'zone_id', '50000000-0000-4000-8000-000000000001',
    'address', jsonb_build_object('area', 'Test', 'line1', 'Test street 1'),
    'payment_method', 'cash', 'items', p_items) || p_extra
$$;

create or replace function tests.milk_inv() returns uuid language sql stable as $$
  select id from public.inventory where product_id = '20000000-0000-4000-8000-000000000001'
$$;
create or replace function tests.butter_inv() returns uuid language sql stable as $$
  select id from public.inventory where product_id = '20000000-0000-4000-8000-000000000002'
$$;
create or replace function tests.batch_qty(p_lot text) returns numeric language sql stable as $$
  select quantity from public.inventory_batches where inventory_id = tests.milk_inv() and lot_number = p_lot
$$;
create or replace function tests.order_id(p_ref text) returns uuid language sql volatile as $$
  select id from public.orders where reference = p_ref
$$;
-- Moves an order forward as staff through the real function
create or replace function tests.advance(p_order uuid, p_to text) returns void language plpgsql as $$
declare s text;
begin
  perform tests.as_user(tests.uid('staff'));
  foreach s in array array['confirmed', 'packed', 'shipped', 'delivered'] loop
    perform public.change_order_status(p_order, s, null);
    exit when s = p_to;
  end loop;
  perform tests.as_nobody();
end $$;

-- ---------- Ways of ordering ----------
-- The migrations leave the store on pickup only. That state is kept here for 06_pickup_only.sql, then the
-- fixtures switch to delivery, because files 02 to 05 test the delivery engine (zones, fees, minimums).
create table tests.order_types_as_migrated as select key, is_enabled from public.order_types;
update public.order_types set is_enabled = (key = 'delivery')
where key in ('delivery','pickup');
