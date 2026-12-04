-- RLS, grants, roles, privileged functions, last-admin protection, ledger immutability.
begin;
set local search_path = public, tests;
select plan(46);

-- ---------- Every public table has RLS ----------
select is((select count(*)::int from pg_tables t join pg_class c on c.relname = t.tablename and c.relnamespace = 'public'::regnamespace
            where t.schemaname = 'public' and not c.relrowsecurity), 0, 'RLS is enabled on every public table');

-- ---------- Public catalog: only active products in active categories ----------
select is(tests.exec_as('anon', null, $$select string_agg(slug, ',' order by slug) from public.products where slug like 'tst-%'$$),
          'ok:tst-butter,tst-cheese,tst-milk', 'anon sees only active products in active categories');
select is(tests.exec_as('anon', null, $$select count(*) from public.categories where slug = 'tst-hidden'$$), 'ok:0',
          'anon cannot see hidden categories');
select is(tests.exec_as('authenticated', tests.uid('staff'), $$select count(*) from public.products where slug like 'tst-%'$$), 'ok:5',
          'team sees archived/hidden products');
select is(tests.exec_as('anon', null, $$select public.catalog_product('tst-archived')$$), 'ok:null',
          'catalog API hides archived products');
select is(tests.exec_as('anon', null, $$select count(*) from public.store_settings where key in ('rate_limits', 'delivery', 'retention')$$),
          'ok:0', 'anon cannot read private settings');

-- ---------- Sensitive tables are closed to visitors ----------
select matches(tests.exec_as('anon', null, $$select count(*) from public.orders$$), '^error:permission denied', 'anon: no orders');
select matches(tests.exec_as('anon', null, $$select count(*) from public.customers$$), '^error:permission denied', 'anon: no customers');
select matches(tests.exec_as('anon', null, $$select count(*) from public.inventory_batches$$), '^error:permission denied', 'anon: no batches');
select matches(tests.exec_as('anon', null, $$select count(*) from public.payments$$), '^error:permission denied', 'anon: no payments');
select matches(tests.exec_as('anon', null, $$select count(*) from public.discount_codes$$), '^error:permission denied', 'anon: no discount codes');
select matches(tests.exec_as('anon', null, $$select count(*) from public.rate_limits$$), '^error:permission denied', 'anon: no rate limits');

-- ---------- Privileged functions are not exposed ----------
select ok(not has_function_privilege('anon', 'public.place_order(jsonb, uuid, text)', 'execute'), 'anon cannot place orders directly');
select ok(not has_function_privilege('authenticated', 'public.place_order(jsonb, uuid, text)', 'execute'),
          'authenticated cannot place orders directly (server passes user id + IP)');
select ok(has_function_privilege('service_role', 'public.place_order(jsonb, uuid, text)', 'execute'), 'server can place orders');
select ok(not has_function_privilege('anon', 'public.track_order(text, text, text)', 'execute'), 'anon cannot bypass server tracking');
select ok(not has_function_privilege('authenticated', 'public.settle_payment(text, text, text, numeric, text, jsonb)', 'execute'),
          'users cannot settle payments');
select ok(not has_function_privilege('anon', 'public.admin_overview()', 'execute'), 'anon cannot call admin functions');
select ok(not has_function_privilege('authenticated', 'internal.run_job(text, text)', 'execute'), 'users cannot run internal jobs');
select ok(not has_function_privilege('service_role', 'internal.run_job(text, text)', 'execute'), 'server cannot run internal jobs');
select ok(not has_function_privilege('anon', 'internal.consume_stock(uuid, numeric, public.stock_txn_type, jsonb, uuid, date)', 'execute'),
          'stock engine is not callable by visitors');
select ok(not has_schema_privilege('anon', 'internal', 'usage'), 'anon has no access to the internal schema');
select is((select count(*)::int from pg_proc p where p.pronamespace = 'public'::regnamespace and p.prosecdef
            and not exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c like 'search_path=%')), 0,
          'every security definer function pins search_path');

-- ---------- Role checks inside functions (not just hidden buttons) ----------
select is(tests.exec_as('authenticated', tests.uid('customer'), $$select public.admin_overview()$$), 'error:forbidden',
          'customer cannot read the dashboard');
select is(tests.exec_as('authenticated', null, $$select public.admin_orders('{}')$$), 'error:forbidden',
          'an authenticated role without a user is refused (no uid-null bypass)');
select is(tests.exec_as('authenticated', tests.uid('staff'), $$select public.save_setting('tax', '{"rate":0.16}')$$), 'error:forbidden',
          'staff cannot change settings');
select is(tests.exec_as('authenticated', tests.uid('staff'), format($$select public.adjust_stock(%L, 5, 'adjustment', 'x')$$, tests.butter_inv())),
          'error:forbidden', 'staff cannot adjust stock');
select is(tests.exec_as('authenticated', tests.uid('warehouse'), $$select public.change_order_status(gen_random_uuid(), 'confirmed')$$),
          'error:forbidden', 'warehouse cannot change orders');
select is(tests.exec_as('authenticated', tests.uid('staff'), $$select public.write_off_expired()$$), 'error:forbidden',
          'staff cannot trigger write-offs');

-- ---------- Admin permissions ----------
select is(tests.exec_as('authenticated', tests.uid('staff'),
          format($$select public.set_staff_roles(%L, array['admin'])$$, tests.uid('staff'))), 'error:forbidden',
          'staff cannot grant themselves admin (function)');
select matches(tests.exec_as('authenticated', tests.uid('staff'),
          format($$insert into public.user_roles (user_id, role) values (%L, 'admin') returning role$$, tests.uid('staff'))),
          '^error:new row violates row-level security', 'staff cannot grant themselves admin (table)');
select is(tests.exec_as('authenticated', tests.uid('staff'),
          format($$with d as (delete from public.user_roles where user_id = %L returning 1) select count(*) from d$$, tests.uid('admin'))),
          'ok:0', 'staff cannot remove an admin');
select is(tests.exec_as('authenticated', tests.uid('admin'),
          format($$select public.set_staff_roles(%L, array[]::text[])$$, tests.uid('admin'))), 'error:last_admin',
          'the last admin cannot demote themselves');
select throws_ok(format($$delete from public.user_roles where user_id = %L$$, tests.uid('admin')), 'last_admin',
          'the last admin role cannot be deleted even by the owner');

-- ---------- Inventory writes: settings only, never quantities ----------
select matches(tests.exec_as('authenticated', tests.uid('warehouse'),
          format($$update public.inventory set quantity = 999 where id = %L returning quantity$$, tests.butter_inv())),
          '^error:permission denied', 'nobody edits stock quantities directly');
select matches(tests.exec_as('authenticated', tests.uid('admin'),
          $$update public.inventory_batches set quantity = 999 where lot_number = 'A' returning quantity$$),
          '^error:permission denied', 'batch quantities are not editable, even by admin');
select matches(tests.exec_as('authenticated', tests.uid('warehouse'),
          format($$insert into public.inventory_transactions (inventory_id, type, quantity) values (%L, 'adjustment', 5) returning id$$, tests.butter_inv())),
          '^error:permission denied', 'ledger rows only come from engine functions');
select is(tests.exec_as('authenticated', tests.uid('customer'), $$select count(*) from public.inventory$$), 'ok:0',
          'customers cannot read inventory');
select is(tests.exec_as('authenticated', tests.uid('warehouse'), $$select (count(*) > 0)::text from public.inventory$$), 'ok:true',
          'warehouse can read inventory');

-- ---------- Ledgers are append-only ----------
select throws_ok($$update public.inventory_transactions set quantity = 0$$, 'immutable_record', 'stock ledger cannot be edited');
select throws_ok($$delete from public.inventory_transactions$$, 'immutable_record', 'stock ledger cannot be deleted');
select throws_ok($$delete from public.audit_log$$, 'immutable_record', 'audit log cannot be deleted');

-- ---------- Payments: gateway payloads never readable ----------
select matches(tests.exec_as('authenticated', tests.uid('admin'), $$select count(provider_payload) from public.payments$$),
          '^error:permission denied', 'payment payloads are not readable through the API');
select is(public.strip_sensitive('{"card_number": "4111", "nested": {"cvv": "123", "ok": 1}, "status": "paid"}'),
          '{"nested": {"ok": 1}, "status": "paid"}'::jsonb, 'card data is stripped before storage');

-- ---------- Audit trail records who changed configuration ----------
select lives_ok($$select tests.as_user(tests.uid('admin')); select public.save_setting('tax', '{"rate": 0, "inclusive": true, "apply_to_fee": false, "confirmed": true}')$$,
          'admin can save settings');
select is((select changed_by from public.audit_log where table_name = 'store_settings' and record_id = 'tax' order by id desc limit 1),
          tests.uid('admin'), 'setting change is attributed in the audit log');

select * from finish();
rollback;
