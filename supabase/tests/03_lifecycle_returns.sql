-- Canonical lifecycle, cancellation (restock to exact batches), partial/full returns, refunds.
begin;
set local search_path = public, tests;
select plan(46);

-- Order A: 4 milk (A:3, B:1) — will be cancelled
create temp table oa as
select tests.order_id(public.place_order(tests.order_payload(
  '[{"product_id": "20000000-0000-4000-8000-000000000001", "quantity": 4}]', '0792000001')) ->> 'reference') as id;

-- ---------- Lifecycle rules ----------
select is((select status from public.orders where id = (select id from oa)), 'new', 'orders start as new');
select is((select count(*)::int from public.order_status_history where order_id = (select id from oa)), 1, 'creation is in the history');
select throws_ok($$select tests.as_user(tests.uid('staff')); select public.change_order_status((select id from oa), 'delivered')$$,
                 'invalid_transition', 'cannot skip from new to delivered');
select throws_ok($$select tests.as_user(tests.uid('staff')); select public.change_order_status((select id from oa), 'returned', 'x')$$,
                 'status_set_by_system', '"returned" is only set by the returns engine');
select throws_ok($$select tests.as_user(tests.uid('staff')); select public.change_order_status((select id from oa), 'cancelled')$$,
                 'reason_required', 'cancelling needs a reason');
select is((select jsonb_agg(x ->> 'key' order by x ->> 'key') from (
            select jsonb_array_elements((select public.allowed_next_statuses((select id from oa))
                                           from (select tests.as_user(tests.uid('staff'))) s)) x) q),
          '["cancelled", "confirmed"]'::jsonb, 'next statuses offered to staff');

-- ---------- Cancellation: stock back to the exact batches, discount released, payment voided ----------
select lives_ok($$select tests.as_user(tests.uid('staff')); select public.change_order_status((select id from oa), 'confirmed');
                 select public.change_order_status((select id from oa), 'cancelled', 'customer asked to cancel')$$, 'staff cancels a confirmed order');
select is(tests.batch_qty('A'), 3::numeric, 'batch A restored');
select is(tests.batch_qty('B'), 5::numeric, 'batch B restored');
select is((select count(*)::int from public.inventory_transactions where order_id = (select id from oa) and type = 'sale_cancel'), 2,
          'one reversal per sold batch');
select is((select status::text from public.payments where order_id = (select id from oa)), 'voided', 'unpaid payment voided');
select is((select note from public.order_status_history where order_id = (select id from oa) and status = 'cancelled'),
          'customer asked to cancel', 'reason kept in the history');
select is((select cancelled_at is not null from public.orders where id = (select id from oa)), true, 'cancelled_at stamped');
select throws_ok($$select tests.as_user(tests.uid('staff')); select public.change_order_status((select id from oa), 'confirmed')$$,
                 'order_closed', 'cancelled orders are locked');
select throws_ok($$select tests.as_user(tests.uid('staff'));
                   select public.process_return(jsonb_build_object('order_id', (select id from oa), 'reason', 'x y',
                     'items', jsonb_build_array(jsonb_build_object('order_item_id', (select id from public.order_items where order_id = (select id from oa)), 'quantity', 1))))$$,
                 'order_not_returnable', 'a cancelled order cannot also be returned');

-- Order B: 3 butter (2.500) + 2 milk (1.000, from batch A) → subtotal 9.500, fee 1.000, total 10.500
create temp table ob as
select tests.order_id(public.place_order(tests.order_payload(
  '[{"product_id": "20000000-0000-4000-8000-000000000002", "quantity": 3},
    {"product_id": "20000000-0000-4000-8000-000000000001", "quantity": 2}]', '0792000002')) ->> 'reference') as id;
create temp table ob_items as
select (select id from public.order_items where order_id = (select id from ob) and product_id = '20000000-0000-4000-8000-000000000002') as butter,
       (select id from public.order_items where order_id = (select id from ob) and product_id = '20000000-0000-4000-8000-000000000001') as milk;

select throws_ok($$select tests.as_user(tests.uid('staff'));
                   select public.process_return(jsonb_build_object('order_id', (select id from ob), 'reason', 'x y',
                     'items', jsonb_build_array(jsonb_build_object('order_item_id', (select butter from ob_items), 'quantity', 1))))$$,
                 'order_not_returnable', 'no returns before the order ships');
select lives_ok($$select tests.advance((select id from ob), 'delivered')$$, 'order moves new → confirmed → packed → shipped → delivered');
select is((select string_agg(status, '>' order by id) from public.order_status_history where order_id = (select id from ob)),
          'new>confirmed>packed>shipped>delivered', 'full history recorded');
select is((select status::text from public.payments where order_id = (select id from ob)), 'paid', 'cash marked paid on delivery');
select is((select delivered_at is not null from public.orders where id = (select id from ob)), true, 'delivered_at stamped');

-- ---------- Partial return (resellable) ----------
create temp table rt1 as
select (select public.process_return(jsonb_build_object('order_id', (select id from ob), 'reason', 'not needed',
          'client_request_id', '70000000-0000-4000-8000-000000000001',
          'items', jsonb_build_array(jsonb_build_object('order_item_id', (select butter from ob_items), 'quantity', 1, 'condition', 'resellable'))))
          from (select tests.as_user(tests.uid('staff'))) s) as r;
select is(((select r from rt1) ->> 'value')::numeric, 2.500, 'return value = 1 × 2.500 (fee not refunded on partial return)');
select is(((select r from rt1) ->> 'refund_amount')::numeric, 2.500, 'refund created for the returned value');
select is((select quantity from public.inventory where id = tests.butter_inv()), 18::numeric, 'resellable unit back in stock (20 − 3 + 1)');
select is((select returned_quantity from public.order_items where id = (select butter from ob_items)), 1, 'returned quantity tracked per line');
select is((select status from public.orders where id = (select id from ob)), 'delivered', 'partial return keeps the order delivered');

-- Duplicate submit
select is((select (public.process_return(jsonb_build_object('order_id', (select id from ob), 'reason', 'not needed',
          'client_request_id', '70000000-0000-4000-8000-000000000001',
          'items', jsonb_build_array(jsonb_build_object('order_item_id', (select butter from ob_items), 'quantity', 1)))) ->> 'duplicate')
          from (select tests.as_user(tests.uid('staff'))) s), 'true', 'same return submitted twice is not processed twice');
select is((select count(*)::int from public.order_returns where order_id = (select id from ob)), 1, 'still one return');
select is((select quantity from public.inventory where id = tests.butter_inv()), 18::numeric, 'no double restock');

-- Over-return
select throws_ok($$select tests.as_user(tests.uid('staff'));
                   select public.process_return(jsonb_build_object('order_id', (select id from ob), 'reason', 'x y',
                     'items', jsonb_build_array(jsonb_build_object('order_item_id', (select butter from ob_items), 'quantity', 3))))$$,
                 'return_exceeds_purchased', 'cannot return more than purchased minus already returned');
select throws_ok($$select tests.as_user(tests.uid('staff'));
                   select public.process_return(jsonb_build_object('order_id', (select id from ob), 'reason', 'x y', 'refund_amount', 50,
                     'items', jsonb_build_array(jsonb_build_object('order_item_id', (select butter from ob_items), 'quantity', 1))))$$,
                 'invalid_refund', 'refund cannot exceed the value of the returned goods');
select throws_ok($$select tests.as_user(tests.uid('warehouse'));
                   select public.process_return(jsonb_build_object('order_id', (select id from ob), 'reason', 'x y',
                     'items', jsonb_build_array(jsonb_build_object('order_item_id', (select butter from ob_items), 'quantity', 1))))$$,
                 'forbidden', 'warehouse cannot process customer returns');

-- ---------- Damaged return: in and written off, batch traced ----------
create temp table rt2 as
select (select public.process_return(jsonb_build_object('order_id', (select id from ob), 'reason', 'leaking bottle',
          'items', jsonb_build_array(jsonb_build_object('order_item_id', (select milk from ob_items), 'quantity', 1, 'condition', 'damaged'))))
          from (select tests.as_user(tests.uid('staff'))) s) as r;
select is((select string_agg(t.type::text || ':' || t.quantity::int || '@' || b.lot_number, ',' order by t.id)
             from public.inventory_transactions t join public.inventory_batches b on b.id = t.batch_id
            where t.order_return_id = ((select r from rt2) ->> 'return_id')::uuid),
          'customer_return:1@A,waste_damaged:-1@A', 'damaged unit returns to its batch and is written off in the ledger');
select is(tests.batch_qty('A'), 1::numeric, 'damaged unit not resold (A: 3 − 2 sold, net 0 from return)');
select is((select restocked_quantity from public.order_return_items where return_id = ((select r from rt2) ->> 'return_id')::uuid), 0,
          'damaged units are not counted as restocked');

-- ---------- Full return: remaining units → order "returned", refunds never exceed payment ----------
create temp table rt3 as
select (select public.process_return(jsonb_build_object('order_id', (select id from ob), 'reason', 'whole order unwanted',
          'items', jsonb_build_array(jsonb_build_object('order_item_id', (select butter from ob_items), 'quantity', 2),
                                     jsonb_build_object('order_item_id', (select milk from ob_items), 'quantity', 1))))
          from (select tests.as_user(tests.uid('staff'))) s) as r;
select is(((select r from rt3) ->> 'full_return')::boolean, true, 'last units complete a full return');
select is((select status from public.orders where id = (select id from ob)), 'returned', 'order moved to returned by the system');
select is((select note from public.order_status_history where order_id = (select id from ob) and status = 'returned'),
          ((select r from rt3) ->> 'reference'), 'history references the return');
select is((select returned_total from public.orders where id = (select id from ob)), 10.500, 'returned total = order total');
select is((select sum(amount) from public.refunds where order_id = (select id from ob)), 10.500, 'refunds total = amount paid, never more');
select is(tests.batch_qty('A'), 2::numeric, 'resellable milk back to batch A');
select is((select quantity from public.inventory where id = tests.butter_inv()), 20::numeric, 'all butter back in stock');
select throws_ok($$select tests.as_user(tests.uid('staff'));
                   select public.process_return(jsonb_build_object('order_id', (select id from ob), 'reason', 'x y',
                     'items', jsonb_build_array(jsonb_build_object('order_item_id', (select butter from ob_items), 'quantity', 1))))$$,
                 'order_not_returnable', 'returned orders cannot be returned again');

-- ---------- Refund completion updates the payment ----------
select lives_ok($$select tests.as_user(tests.uid('staff'));
                  select public.complete_refund(id, 'completed', 'cash voucher') from public.refunds where order_id = (select id from ob)$$,
                'staff completes refunds');
select is((select status::text from public.payments where order_id = (select id from ob)), 'refunded', 'payment fully refunded');

-- ---------- Return of an unpaid (shipped, COD) order reduces the amount due instead of refunding ----------
create temp table oc as
select tests.order_id(public.place_order(tests.order_payload(
  '[{"product_id": "20000000-0000-4000-8000-000000000002", "quantity": 2}]', '0792000003')) ->> 'reference') as id;
select tests.advance((select id from oc), 'shipped');
select is((select (public.process_return(jsonb_build_object('order_id', (select id from oc), 'reason', 'refused one at the door',
          'items', jsonb_build_array(jsonb_build_object('order_item_id', (select id from public.order_items where order_id = (select id from oc)), 'quantity', 1)))) ->> 'refund_amount')::numeric
          from (select tests.as_user(tests.uid('staff'))) s), 0::numeric, 'no refund for money never collected');
select is((select amount from public.payments where order_id = (select id from oc)), 3.500, 'cash due reduced (6.000 − 2.500)');

select * from finish();
rollback;
