-- The live setup: orders are collected from the store, home delivery is switched off (kept, not deleted).
begin;
set local search_path = public, tests;
select plan(17);

-- ---------- What the migrations leave behind (recorded before the fixtures changed it) ----------
select is((select string_agg(key, ',' order by key) from tests.order_types_as_migrated where is_enabled), 'pickup',
          'after the migrations only pickup is enabled');
select is((select count(*)::int from tests.order_types_as_migrated where key = 'delivery'), 1, 'delivery is kept, only switched off');

update public.order_types set is_enabled = (key = 'pickup') where key in ('delivery', 'pickup');

select is((select string_agg(t ->> 'key', ',') from jsonb_array_elements(public.store_config() -> 'order_types') t), 'pickup',
          'the storefront is offered pickup only');
select is((select name_en || '|' || name_ar from public.order_statuses where key = 'shipped'), 'Ready for pickup|جاهز للاستلام',
          'the hand-over step is named for pickup in both languages');

-- ---------- Pricing ----------
create temp table q as
select public.quote_order(tests.order_payload('[{"product_id": "20000000-0000-4000-8000-000000000002", "quantity": 2}]', '0796100001')
                          - 'order_type' - 'zone_id' - 'address') as r;
select is((select r #>> '{fulfilment,order_type}' from q), 'pickup', 'a quote without an order type falls back to pickup');
select is((select (r ->> 'fee')::numeric from q), 0::numeric, 'pickup has no delivery fee');
select is((select (r #>> '{fulfilment,zone_required}')::boolean from q), false, 'no delivery zone is asked for');
select is((select (r ->> 'can_checkout')::boolean from q), true, 'the cart can be checked out');

-- ---------- Ordering ----------
select throws_ok($$select public.place_order(tests.order_payload('[{"product_id": "20000000-0000-4000-8000-000000000002", "quantity": 1}]', '0796100001'))$$,
                 'order_type_unavailable', 'a delivery order is refused while delivery is off');

-- One milk (1.000) is below the delivery zone's minimum of 2.000: zone rules must not touch pickup orders.
create temp table po as
select tests.order_id(public.place_order(tests.order_payload('[{"product_id": "20000000-0000-4000-8000-000000000001", "quantity": 1}]', '0796100002',
                      '{"order_type": "pickup"}')) ->> 'reference') as id;
select is((select total from public.orders where id = (select id from po)), 1.000, 'pickup order: total = goods only, no zone minimum');
select is((select order_type || '/' || coalesce(zone_id::text, '-') || '/' || coalesce(delivery_address, '-') || '/' || coalesce(delivery_area, '-')
             from public.orders where id = (select id from po)), 'pickup/-/-/-', 'an address or zone sent with a pickup order is not stored');

-- ---------- Lifecycle ----------
select tests.advance((select id from po), 'shipped');
select is((select status::text from public.payments where order_id = (select id from po)), 'pending', 'ready for pickup: cash not collected yet');
select tests.as_user(tests.uid('staff'));
select public.change_order_status((select id from po), 'delivered');
select tests.as_nobody();
select is((select status::text from public.payments where order_id = (select id from po)), 'paid', 'handing the order over marks the cash as paid');

-- ---------- Switches ----------
select matches(tests.exec_as('authenticated', tests.uid('admin'), $$select public.save_order_type('{"key": "pickup", "is_enabled": false}')$$),
               '^error:one_order_type_required', 'the last way of ordering cannot be switched off');
select matches(tests.exec_as('authenticated', tests.uid('staff'), $$select public.save_order_type('{"key": "delivery", "is_enabled": true}')$$),
               '^error:forbidden', 'only an admin can switch delivery back on');
select matches(tests.exec_as('authenticated', tests.uid('admin'), $$select public.save_order_type('{"key": "delivery", "is_enabled": true}')$$),
               '^ok:', 'an admin can switch delivery back on');
select lives_ok($$select public.place_order(tests.order_payload('[{"product_id": "20000000-0000-4000-8000-000000000002", "quantity": 1}]', '0796100003'))$$,
                'delivery orders are accepted again once it is on');

select * from finish();
rollback;
