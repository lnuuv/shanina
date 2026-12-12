-- Discounts, tracking privacy & rate limiting, warehouse operations, purchasing, scheduled jobs, catalog.
begin;
set local search_path = public, tests;
select plan(40);

-- ---------- Discounts ----------
insert into public.discount_codes (code, type, value, min_order, max_uses) values ('ONCE', 'percent', 10, 4, 1);
insert into public.discount_codes (code, type, value, max_uses_per_customer) values ('PERCUST', 'fixed', 1, 1);
insert into public.discount_codes (code, type, value, expires_at, starts_at) values ('OLD', 'fixed', 1, now() - interval '1 day', now() - interval '9 days');
insert into public.discount_codes (code, type, value, is_active) values ('OFF', 'fixed', 1, false);
insert into public.discount_codes (code, type, value) values ('BIG', 'fixed', 500);

create temp table d1 as
select public.place_order(tests.order_payload('[{"product_id": "20000000-0000-4000-8000-000000000002", "quantity": 2}]', '0793000001',
                          '{"discount_code": "once"}')) as r;
select is((select discount_total from public.orders where reference = (select r ->> 'reference' from d1)), 0.500,
          '10% of the server subtotal (5.000)');
select is((select total from public.orders where reference = (select r ->> 'reference' from d1)), 5.500, 'total = 5.000 − 0.500 + 1.000 fee');
select throws_ok($$select public.place_order(tests.order_payload('[{"product_id": "20000000-0000-4000-8000-000000000002", "quantity": 2}]', '0793000002', '{"discount_code": "ONCE"}'))$$,
                 'invalid_discount', 'global usage limit enforced');
select lives_ok($$select tests.as_user(tests.uid('staff'));
                  select public.change_order_status(tests.order_id((select r ->> 'reference' from d1)), 'cancelled', 'test cancel')$$,
                'cancel the discounted order');
select is((select used_count from public.discount_codes where code = 'ONCE'), 0, 'cancellation releases the code use');
select lives_ok($$select public.place_order(tests.order_payload('[{"product_id": "20000000-0000-4000-8000-000000000002", "quantity": 2}]', '0793000002', '{"discount_code": "ONCE"}'))$$,
                'released code can be used again');
select throws_ok($$select public.place_order(tests.order_payload('[{"product_id": "20000000-0000-4000-8000-000000000002", "quantity": 1}]', '0793000003', '{"discount_code": "ONCE"}'))$$,
                 'invalid_discount', 'limit reached again');
select lives_ok($$select public.place_order(tests.order_payload('[{"product_id": "20000000-0000-4000-8000-000000000002", "quantity": 1}]', '0793000004', '{"discount_code": "PERCUST"}'))$$,
                'per-customer code: first use');
select throws_ok($$select public.place_order(tests.order_payload('[{"product_id": "20000000-0000-4000-8000-000000000002", "quantity": 1}]', '0793000004', '{"discount_code": "PERCUST"}'))$$,
                 'discount_limit_reached', 'per-customer limit enforced by phone');
select throws_ok($$select public.place_order(tests.order_payload('[{"product_id": "20000000-0000-4000-8000-000000000002", "quantity": 1}]', '0793000005', '{"discount_code": "OLD"}'))$$,
                 'invalid_discount', 'expired code refused');
select throws_ok($$select public.place_order(tests.order_payload('[{"product_id": "20000000-0000-4000-8000-000000000002", "quantity": 1}]', '0793000005', '{"discount_code": "OFF"}'))$$,
                 'invalid_discount', 'inactive code refused');
select is((public.place_order(tests.order_payload(
            '[{"product_id": "20000000-0000-4000-8000-000000000002", "quantity": 1}]', '0793000006', '{"discount_code": "BIG"}')) ->> 'total')::numeric,
          1.000, 'discount never exceeds the subtotal (only the fee remains)');
select is((public.quote_order(tests.order_payload('[{"product_id": "20000000-0000-4000-8000-000000000002", "quantity": 1}]', '0793000007', '{"discount_code": "ONCE"}'))
            #>> '{discount,error}'), 'invalid_discount', 'quote explains why a code does not apply');

-- ---------- Tracking: reference + phone, no internal data, throttled guessing ----------
create temp table t1 as
select public.place_order(tests.order_payload('[{"product_id": "20000000-0000-4000-8000-000000000002", "quantity": 1}]', '0794000001')) as r;
select lives_ok($$select tests.as_user(tests.uid('staff'));
                  select public.add_order_note(tests.order_id((select r ->> 'reference' from t1)), 'INTERNAL-SECRET-NOTE')$$, 'staff adds an internal note');
select is((public.track_order(lower((select r ->> 'reference' from t1)), '+962 79 400 0001', '1.1.1.1') ->> 'status'), 'new',
          'tracking works with reference + phone in any format');
select ok(public.track_order((select r ->> 'reference' from t1), '0794000001', '1.1.1.1')::text not like '%INTERNAL-SECRET-NOTE%',
          'tracking never exposes internal notes');
select ok(not (public.track_order((select r ->> 'reference' from t1), '0794000001', '1.1.1.1') ? 'customer_phone'),
          'tracking does not echo the phone number');
select is(public.track_order((select r ->> 'reference' from t1), '0790000000', '2.2.2.2'), null, 'wrong phone → nothing');
select lives_ok($$select public.track_order((select r ->> 'reference' from t1), '0790000000', '2.2.2.2') from generate_series(1, 7)$$,
                'more wrong guesses');
select throws_ok($$select public.track_order((select r ->> 'reference' from t1), '0794000001', '3.3.3.3')$$, 'rate_limited',
                 'after 8 failed guesses the reference is locked for the window');
select is((select count(*)::int from public.rate_limits where bucket = 'track_ip' and key = '1.1.1.1'), 0,
          'successful lookups are never counted');

-- ---------- Warehouse operations ----------
select is((select public.adjust_stock(tests.butter_inv(), 2, 'waste_damaged', 'dropped crate')
             from (select tests.as_user(tests.uid('warehouse'))) s), 13::numeric, 'damaged write-off reduces stock (15 − 2)');
select throws_ok($$select tests.as_user(tests.uid('warehouse')); select public.adjust_stock(tests.butter_inv(), 5, 'adjustment', '')$$,
                 'reason_required', 'every adjustment needs a reason');
select throws_ok($$select tests.as_user(tests.uid('warehouse')); select public.adjust_stock(tests.milk_inv(), 5, 'adjustment', 'found')$$,
                 'batch_required', 'batch-tracked stock cannot increase without a batch');
select is((select public.count_stock(tests.milk_inv(), 4, (select id from public.inventory_batches where lot_number = 'B'), 'weekly count')
             from (select tests.as_user(tests.uid('warehouse'))) s), -1::numeric, 'stock count records the difference');
select throws_ok($$select tests.as_user(tests.uid('warehouse')); select public.set_batch_block((select id from public.inventory_batches where lot_number = 'A'), true, '')$$,
                 'reason_required', 'blocking a batch needs a reason');

-- ---------- Purchasing: receive with accepted / rejected quantities ----------
insert into public.suppliers (id, name) values ('80000000-0000-4000-8000-000000000001', 'Test Supplier');
insert into public.purchase_orders (id, supplier_id, status) values ('80000000-0000-4000-8000-000000000002', '80000000-0000-4000-8000-000000000001', 'ordered');
insert into public.purchase_order_items (id, purchase_order_id, inventory_id, quantity_ordered, unit_cost)
values ('80000000-0000-4000-8000-000000000003', '80000000-0000-4000-8000-000000000002', tests.milk_inv(), 10, 0.400);
select throws_ok($$select tests.as_user(tests.uid('warehouse')); select public.receive_purchase(jsonb_build_object(
                   'purchase_order_id', '80000000-0000-4000-8000-000000000002',
                   'items', jsonb_build_array(jsonb_build_object('po_item_id', '80000000-0000-4000-8000-000000000003', 'quantity', 5,
                                                                 'expiry_date', public.local_today() - 1))))$$,
                 'already_expired', 'expired goods are refused at receiving');
select lives_ok($$select tests.as_user(tests.uid('warehouse')); select public.receive_purchase(jsonb_build_object(
                   'purchase_order_id', '80000000-0000-4000-8000-000000000002', 'invoice_number', 'INV-1',
                   'items', jsonb_build_array(jsonb_build_object('po_item_id', '80000000-0000-4000-8000-000000000003', 'quantity', 6,
                       'quantity_rejected', 1, 'rejection_reason', 'broken seal', 'lot_number', 'R1', 'expiry_date', public.local_today() + 7))))$$,
                'warehouse receives 6, rejects 1');
select is(tests.batch_qty('R1'), 6::numeric, 'accepted quantity becomes a new batch');
select is((select status from public.purchase_orders where id = '80000000-0000-4000-8000-000000000002'), 'partially_received',
          'purchase order partially received');
select throws_ok($$select tests.as_user(tests.uid('warehouse')); select public.receive_purchase(jsonb_build_object(
                   'purchase_order_id', '80000000-0000-4000-8000-000000000002',
                   'items', jsonb_build_array(jsonb_build_object('po_item_id', '80000000-0000-4000-8000-000000000003', 'quantity', 9))))$$,
                 'over_receipt', 'cannot receive far more than ordered');
select throws_ok($$update public.purchase_orders set status = 'received' where id = '80000000-0000-4000-8000-000000000002'$$,
                 'status_set_by_receiving', 'received status only comes from actual receipts');

-- ---------- Scheduled jobs: no user context, independent write-offs, logged ----------
select tests.as_nobody();
select is((internal.run_job('write_off_expired', 'cron') ->> 'batches')::int, 1, 'cron job writes off the expired batch without a user');
select is(tests.batch_qty('X'), 0::numeric, 'expired batch emptied');
select is((select reason like 'expired · lot X%' from public.inventory_transactions where type = 'waste_expired' and batch_id = '40000000-0000-4000-8000-00000000000a'),
          true, 'write-off is its own traceable ledger row');
select is((select ok::text || ':' || source || ':' || coalesce(run_by::text, 'system') from public.job_runs order by id desc limit 1),
          'true:cron:system', 'run recorded in job_runs');
select is((internal.run_job('nope', 'cron') ->> 'error'), 'unknown_job', 'job runner never raises; failures are logged');
select is((select count(*)::int from cron.job where command like '%internal.run_job%'), 2, 'pg_cron schedules both maintenance jobs');
select lives_ok($$select tests.as_user(tests.uid('warehouse')); select public.write_off_expired()$$,
                'warehouse can run the write-off manually');

-- ---------- Best sellers come from real completed orders ----------
select is((select count(*)::int from jsonb_array_elements(public.catalog_home() -> 'best_sellers')), 0,
          'no best sellers without delivered orders (no invented rankings)');

select * from finish();
rollback;
