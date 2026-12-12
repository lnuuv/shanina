-- Server-authoritative pricing, validation, FEFO allocation, sellable stock, idempotency, customer isolation.
begin;
set local search_path = public, tests;
select plan(38);

-- ---------- Sellable stock ----------
select is(internal.sellable_qty(tests.milk_inv()), 8::numeric, 'sellable = A + B (expired, near-expiry and blocked excluded)');
select is(internal.sellable_qty(tests.butter_inv()), 20::numeric, 'untracked-batch item: plain quantity');

-- ---------- Price validation: client prices are ignored ----------
select is((public.quote_order(tests.order_payload(
            '[{"product_id": "20000000-0000-4000-8000-000000000002", "quantity": 2, "unit_price": 0.001, "line_total": 0.002}]',
            '0791000001')) ->> 'subtotal')::numeric, 5.000, 'quote ignores client prices (2 × 2.500)');

create temp table r1 as
select public.place_order(tests.order_payload(
  '[{"product_id": "20000000-0000-4000-8000-000000000002", "quantity": 2, "unit_price": 0.001},
    {"product_id": "20000000-0000-4000-8000-000000000003", "variant_id": "30000000-0000-4000-8000-000000000002", "quantity": 1, "price": 0}]',
  '0791000001', '{"total": 0.5, "subtotal": 0.5, "discount_total": 99}'), tests.uid('customer'), '10.0.0.1') as r;
select is(((select r from r1) ->> 'total')::numeric, 10.500, 'order total from the database: 5.000 + 4.500 + 1.000 fee');
select is((select unit_price from public.order_items i join public.orders o on o.id = i.order_id
            where o.reference = (select r ->> 'reference' from r1) and i.variant_id = '30000000-0000-4000-8000-000000000002'),
          4.500, 'variant price = base 3.000 + delta 1.500');
select is((select discount_total from public.orders where reference = (select r ->> 'reference' from r1)), 0.000,
          'client-supplied discount ignored');
select is((select amount from public.payments p join public.orders o on o.id = p.order_id
            where o.reference = (select r ->> 'reference' from r1)), 10.500, 'payment amount equals server total');
select is((select customer_phone from public.orders where reference = (select r ->> 'reference' from r1)), '+962791000001',
          'phone normalized to +962');
select is((select currency from public.orders where reference = (select r ->> 'reference' from r1)), 'JOD', 'currency JOD');
select is(public.money_round(1.23456), 1.235, 'money rounds to 3 decimals (fils)');

-- ---------- Invalid input is rejected server-side ----------
select throws_ok($$select public.place_order(tests.order_payload('[{"product_id": "20000000-0000-4000-8000-000000000004", "quantity": 1}]', '0791000002'))$$,
                 'product_unavailable', 'archived product cannot be ordered');
select throws_ok($$select public.place_order(tests.order_payload('[{"product_id": "20000000-0000-4000-8000-000000000005", "quantity": 1}]', '0791000002'))$$,
                 'product_unavailable', 'product in hidden category cannot be ordered');
select throws_ok($$select public.place_order(tests.order_payload('[{"product_id": "20000000-0000-4000-8000-000000000002", "variant_id": "30000000-0000-4000-8000-000000000001", "quantity": 1}]', '0791000002'))$$,
                 'invalid_variant', 'variant of another product is rejected');
select throws_ok($$select public.place_order(tests.order_payload('[{"product_id": "20000000-0000-4000-8000-000000000002", "quantity": 1.5}]', '0791000002'))$$,
                 'invalid_quantity', 'fractional quantity rejected');
select throws_ok($$select public.place_order(tests.order_payload('[{"product_id": "20000000-0000-4000-8000-000000000002", "quantity": 0}]', '0791000002'))$$,
                 'invalid_quantity', 'zero quantity rejected');
select throws_ok($$select public.place_order(tests.order_payload('[{"product_id": "20000000-0000-4000-8000-000000000002", "quantity": 51}]', '0791000002'))$$,
                 'invalid_quantity', 'quantity above the store maximum rejected');
select throws_ok($$select public.place_order(tests.order_payload('[{"product_id": "20000000-0000-4000-8000-000000000002", "quantity": 1}]', '12'))$$,
                 'invalid_phone', 'invalid phone rejected');
select throws_ok($$select public.place_order(tests.order_payload('[{"product_id": "20000000-0000-4000-8000-000000000002", "quantity": 1}]', '0791000002', '{"zone_id": null}'))$$,
                 'zone_required', 'delivery zone required when zones exist');
select throws_ok($$select public.place_order(tests.order_payload('[{"product_id": "20000000-0000-4000-8000-000000000002", "quantity": 1}]', '0791000002', '{"order_type": "pickup"}'))$$,
                 'order_type_unavailable', 'pickup refused while disabled');
select throws_ok($$select public.place_order(tests.order_payload('[{"product_id": "20000000-0000-4000-8000-000000000002", "quantity": 1}]', '0791000002', '{"payment_method": "online"}'))$$,
                 'payment_method_unavailable', 'online payment refused while not configured');
select throws_ok($$select public.place_order(tests.order_payload('[{"product_id": "20000000-0000-4000-8000-000000000001", "quantity": 1}]', '0791000002'))$$,
                 'below_min_order', 'zone minimum enforced (1.000 < 2.000)');

-- ---------- FEFO allocation ----------
create temp table r2 as
select public.place_order(tests.order_payload('[{"product_id": "20000000-0000-4000-8000-000000000001", "quantity": 4}]', '0791000003')) as r;
select is(tests.batch_qty('A'), 0::numeric, 'FEFO: earliest sellable batch A emptied first');
select is(tests.batch_qty('B'), 4::numeric, 'FEFO: remainder from batch B');
select is(tests.batch_qty('X'), 5::numeric, 'expired batch never sold');
select is(tests.batch_qty('N'), 4::numeric, 'batch below minimum shelf life never sold');
select is(tests.batch_qty('K'), 10::numeric, 'blocked batch never sold');
select is((select string_agg(b.lot_number || ':' || (-t.quantity)::int, ',' order by b.lot_number)
             from public.inventory_transactions t join public.inventory_batches b on b.id = t.batch_id
            where t.order_id = tests.order_id((select r ->> 'reference' from r2)) and t.type = 'sale'),
          'A:3,B:1', 'ledger records the exact batch allocation');
select is((select quantity from public.inventory where id = tests.milk_inv()), 23::numeric, 'item total = sum of batches (27 − 4)');
select is((select sum(quantity) from public.inventory_batches where inventory_id = tests.milk_inv()), 23::numeric,
          'batches and item total stay consistent');
select throws_ok($$select public.place_order(tests.order_payload('[{"product_id": "20000000-0000-4000-8000-000000000001", "quantity": 5}]', '0791000004'))$$,
                 'out_of_stock', 'cannot sell more than sellable stock (4 left)');
select is(tests.batch_qty('B'), 4::numeric, 'failed order changed nothing');
select is((public.quote_order(tests.order_payload('[{"product_id": "20000000-0000-4000-8000-000000000001", "quantity": 5}]', '0791000004'))
            -> 'lines' -> 0 ->> 'error'), 'out_of_stock', 'quote reports the stock problem per line');

-- ---------- Idempotency (double submit) ----------
create temp table r3 as
select public.place_order(tests.order_payload('[{"product_id": "20000000-0000-4000-8000-000000000002", "quantity": 1}]', '0791000005',
                          '{"client_request_id": "60000000-0000-4000-8000-000000000001"}')) as r;
select is((public.place_order(tests.order_payload('[{"product_id": "20000000-0000-4000-8000-000000000002", "quantity": 1}]', '0791000005',
                          '{"client_request_id": "60000000-0000-4000-8000-000000000001"}')) ->> 'reference'),
          (select r ->> 'reference' from r3), 'same request id returns the same order');
select is((select count(*)::int from public.orders where client_request_id = '60000000-0000-4000-8000-000000000001'), 1,
          'no duplicate order created');
select throws_ok($$select public.place_order(tests.order_payload('[{"product_id": "20000000-0000-4000-8000-000000000002", "quantity": 1}]', '0791000099',
                          '{"client_request_id": "60000000-0000-4000-8000-000000000001"}'))$$,
                 'invalid_request', 'request id cannot be replayed with another phone');

-- ---------- Customers see only their own orders ----------
select is(tests.exec_as('authenticated', tests.uid('customer'), $$select count(*) from public.orders$$), 'ok:1',
          'customer sees their own order');
select is(tests.exec_as('authenticated', tests.uid('customer2'), $$select count(*) from public.orders$$), 'ok:0',
          'another customer sees nothing');
select is(tests.exec_as('authenticated', tests.uid('customer2'),
          format($$select public.my_order(%L)$$, (select r ->> 'reference' from r1))), 'ok:null',
          'my_order does not leak other customers'' orders');

select * from finish();
rollback;
