-- Dashboard reports: money received vs. still due, and sales of products that were deleted afterwards.
begin;
set local search_path = public, tests;
select plan(37);

-- Two products without stock tracking, sold and then deleted (like the first catalogue of the live store).
insert into public.products (id, category_id, slug, name_en, name_ar, base_price) values
  ('27000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', 'tst-gone-a', 'Gone A', 'محذوف أ', 2.000),
  ('27000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000001', 'tst-gone-b', 'Gone B', 'محذوف ب', 3.000);

create function pg_temp.place(p_items jsonb, p_phone text) returns uuid language sql as $$
  select tests.order_id(public.place_order(tests.order_payload(p_items, p_phone)) ->> 'reference') $$;
create function pg_temp.customers() returns jsonb language plpgsql as $$
declare r jsonb; begin perform tests.as_user(tests.uid('staff')); r := public.admin_customers(); perform tests.as_nobody(); return r; end $$;
create function pg_temp.paid(p_phone text) returns numeric language sql as $$
  select (c ->> 'spent')::numeric from jsonb_array_elements(pg_temp.customers() -> 'items') c where c ->> 'phone' = public.normalize_phone(p_phone) $$;
create function pg_temp.overview() returns jsonb language plpgsql as $$
declare r jsonb; begin perform tests.as_user(tests.uid('staff')); r := public.admin_overview(); perform tests.as_nobody(); return r; end $$;
create function pg_temp.analytics() returns jsonb language plpgsql as $$
declare r jsonb; begin perform tests.as_user(tests.uid('admin')); r := public.admin_analytics(public.local_today() - 6, public.local_today()); perform tests.as_nobody(); return r; end $$;
create function pg_temp.kpi(p_key text) returns numeric language sql as $$ select (pg_temp.overview() #>> array['kpis', p_key])::numeric $$;
create function pg_temp.butter(p_n int) returns jsonb language sql as $$
  select jsonb_build_array(jsonb_build_object('product_id', '20000000-0000-4000-8000-000000000002', 'quantity', p_n)) $$;

-- =====================================================================
-- 1. "Paid" = money received, net of refunds and returns
-- =====================================================================
-- Every order below: butter at 2.500 + delivery fee 1.000
create temp table o1 as select pg_temp.place(pg_temp.butter(2), '0797000001') as id;   -- 6.000, stays unpaid
select is(pg_temp.paid('0797000001'), 0::numeric, 'an order that is not paid yet adds nothing to "Paid"');
select is(pg_temp.kpi('unpaid'), 6.000, 'overview: it is pending payment');
select is(pg_temp.kpi('paid'), 0::numeric, 'overview: nothing received yet');

create temp table o2 as select pg_temp.place(pg_temp.butter(4), '0797000001') as id;   -- 11.000, delivered = paid in cash
select tests.advance((select id from o2), 'delivered');
select is(pg_temp.paid('0797000001'), 11.000, 'only the delivered, paid order counts (11.000, not 17.000)');

-- Partial return of a paid order: 1 × 2.500 goes back
select tests.as_user(tests.uid('staff'));
create temp table rt as select public.process_return(jsonb_build_object('order_id', (select id from o2), 'reason', 'not needed',
  'items', jsonb_build_array(jsonb_build_object('order_item_id', (select id from public.order_items where order_id = (select id from o2)), 'quantity', 1)))) as r;
select tests.as_nobody();
select is(pg_temp.paid('0797000001'), 8.500, 'a return with its refund is deducted as soon as it is recorded');
select tests.as_user(tests.uid('staff'));
select public.complete_refund(((select r from rt) ->> 'refund_id')::uuid, 'completed', 'cash');
select tests.as_nobody();
select is(pg_temp.paid('0797000001'), 8.500, 'completing the refund does not deduct it twice');

-- Return on an order that was never paid: less is due, nothing was received
create temp table o3 as select pg_temp.place(pg_temp.butter(2), '0797000002') as id;   -- 6.000
select tests.advance((select id from o3), 'shipped');
select tests.as_user(tests.uid('staff'));
select public.process_return(jsonb_build_object('order_id', (select id from o3), 'reason', 'refused one',
  'items', jsonb_build_array(jsonb_build_object('order_item_id', (select id from public.order_items where order_id = (select id from o3)), 'quantity', 1))));
select tests.as_nobody();
select is(pg_temp.paid('0797000002'), 0::numeric, 'a return on an unpaid order does not make "Paid" negative');
select is(pg_temp.kpi('unpaid'), 9.500, 'pending payment drops by the returned goods (6.000 + 3.500)');

-- Paid, then cancelled: the money is owed back
create temp table o4 as select pg_temp.place(pg_temp.butter(2), '0797000003') as id;   -- 6.000
select tests.as_user(tests.uid('staff'));
select public.mark_cash_paid((select id from o4));
select tests.as_nobody();
select is(pg_temp.paid('0797000003'), 6.000, 'cash marked as paid counts before delivery');
select tests.as_user(tests.uid('staff'));
select public.change_order_status((select id from o4), 'cancelled', 'customer asked');
select tests.as_nobody();
select is(pg_temp.paid('0797000003'), 0::numeric, 'cancelling a paid order takes its amount out of "Paid"');
select tests.as_user(tests.uid('staff'));
select public.complete_refund((select id from public.refunds where order_id = (select id from o4)), 'failed');
select tests.as_nobody();
select is(pg_temp.paid('0797000003'), 6.000, 'if that refund fails the store still holds the money, so it shows again');

-- Unpaid, then cancelled: nothing received and nothing due
create temp table o5 as select pg_temp.place(pg_temp.butter(2), '0797000004') as id;
select tests.as_user(tests.uid('staff'));
select public.change_order_status((select id from o5), 'cancelled', 'customer asked');
select tests.as_nobody();
select is(pg_temp.paid('0797000004'), 0::numeric, 'a cancelled unpaid order is not paid');
select is(pg_temp.kpi('unpaid'), 9.500, '... and nothing is due for it');

-- An online payment that failed can be retried: still due
update public.payments set method = 'online', status = 'failed' where order_id = (select id from o1);
select is(pg_temp.kpi('unpaid'), 9.500, 'a failed online payment is still pending, not paid');

-- The customer page and the reports agree with the list
select tests.as_user(tests.uid('staff'));
create temp table c1 as select public.admin_customer((select customer_id from public.orders where id = (select id from o1))) -> 'stats' as s;
select tests.as_nobody();
select is((select (s ->> 'spent')::numeric from c1), 8.500, 'customer page: same paid amount as the list');
select is((select (s ->> 'unpaid')::numeric from c1), 6.000, 'customer page: the amount still due');
select is(pg_temp.kpi('paid'), 14.500, 'overview: paid = 8.500 + 6.000 (failed refund)');
select is((pg_temp.analytics() #>> '{summary,paid}')::numeric, pg_temp.kpi('paid'), 'analytics and overview agree on paid');
select is((pg_temp.analytics() #>> '{summary,unpaid}')::numeric, pg_temp.kpi('unpaid'), 'analytics and overview agree on pending');
select is(pg_temp.kpi('paid') + pg_temp.kpi('unpaid') - 6.000, pg_temp.kpi('revenue'), 'paid + pending = net sales (apart from the failed refund of a cancelled order)');
select is(pg_temp.kpi('paid_today') + pg_temp.kpi('unpaid_today'), pg_temp.kpi('paid') + pg_temp.kpi('unpaid'), 'today has its own paid / pending figures');

-- =====================================================================
-- 2–4. Sales of products deleted afterwards
-- =====================================================================
create temp table d1 as select pg_temp.place('[{"product_id": "27000000-0000-4000-8000-000000000001", "quantity": 5}, {"product_id": "27000000-0000-4000-8000-000000000002", "quantity": 4}]', '0797000005') as id;
create temp table d2 as select pg_temp.place('[{"product_id": "27000000-0000-4000-8000-000000000001", "quantity": 2}]', '0797000006') as id;
select tests.advance((select id from d1), 'delivered');
select tests.advance((select id from d2), 'delivered');
create temp table total_before as select sum((c ->> 'revenue')::numeric) as v from jsonb_array_elements(pg_temp.analytics() -> 'by_category') c;
delete from public.products where slug in ('tst-gone-a', 'tst-gone-b');
select is((select count(*)::int from public.order_items where product_id is null), 3, 'fixture: the order lines outlive their product');

create temp table a as select pg_temp.analytics() as r;
select is((select string_agg((t ->> 'name_en') || '=' || (t ->> 'quantity'), ',' order by t ->> 'name_en')
             from a, jsonb_array_elements(r -> 'top_products') t where (t ->> 'is_deleted')::boolean),
          'Gone A=7,Gone B=4', 'analytics: one row per deleted product, the same name in two orders is added up');
select is((select string_agg(t ->> 'name_ar', ',' order by t ->> 'name_ar') from a, jsonb_array_elements(r -> 'top_products') t where (t ->> 'is_deleted')::boolean),
          'محذوف أ,محذوف ب', 'analytics: with the matching Arabic names');
select is((select (t ->> 'revenue')::numeric from a, jsonb_array_elements(r -> 'top_products') t where t ->> 'name_en' = 'Gone B'), 12.000,
          'analytics: each with its own revenue');
select is((select (t ->> 'quantity')::int from a, jsonb_array_elements(r -> 'top_products') t where t ->> 'product_id' = '20000000-0000-4000-8000-000000000002'),
          6, 'analytics: products that still exist are counted as before (2 + 3 + 1 butter)');
select is((select (c ->> 'revenue')::numeric from a, jsonb_array_elements(r -> 'by_category') c where (c ->> 'is_other')::boolean), 26.000,
          'by category: deleted products are shown as "Other"');
select is((select (c ->> 'name_en') || '|' || (c ->> 'name_ar') from a, jsonb_array_elements(r -> 'by_category') c where (c ->> 'is_other')::boolean),
          'Other (deleted products)|أخرى (منتجات محذوفة)', 'by category: "Other" is named in both languages');
select is((select sum((c ->> 'revenue')::numeric) from a, jsonb_array_elements(r -> 'by_category') c), (select v from total_before),
          'by category: deleting a product does not change the total');

select is((select string_agg((t ->> 'name_en') || '=' || (t ->> 'quantity'), ',') from jsonb_array_elements(pg_temp.overview() -> 'top_products') t),
          'Gone A=7,Gone B=4,Test Butter=3', 'overview: deleted products stay in the ranking of delivered orders');
select is((select count(*)::int from jsonb_array_elements(public.catalog_home() -> 'best_sellers') b where b ->> 'id' is null), 0,
          'storefront best sellers still list only products that exist');

-- =====================================================================
-- Order type names, batch claim, privileges
-- =====================================================================
update public.order_types set is_enabled = (key = 'pickup') where key in ('delivery', 'pickup');
select is((select (t ->> 'name_en') || '|' || (t ->> 'name_ar') from jsonb_array_elements(pg_temp.analytics() -> 'by_order_type') t where t ->> 'key' = 'delivery'),
          (select name_en || '|' || name_ar from public.order_types where key = 'delivery'),
          'analytics: an order type that is switched off still has its name in both languages');

select is((public.catalog_home() ->> 'batch_tracking')::boolean, true, 'home page: batch tracking is reported while a tracked product has a batch with an expiry date');
update public.products set is_active = false where id = '20000000-0000-4000-8000-000000000001';
select is((public.catalog_home() ->> 'batch_tracking')::boolean, false, 'home page: not once no active product is tracked that way');

select ok(not has_table_privilege('anon', 'internal.order_money', 'select') and not has_table_privilege('authenticated', 'internal.order_money', 'select'),
          'API roles cannot read internal.order_money');
select ok(not has_table_privilege('anon', 'internal.sold_lines', 'select') and not has_table_privilege('authenticated', 'internal.sold_lines', 'select'),
          'API roles cannot read internal.sold_lines');
select ok(not has_function_privilege('authenticated', 'internal.batch_tracking_in_use()', 'execute'), 'API roles cannot call the batch helper directly');

select * from finish();
rollback;
