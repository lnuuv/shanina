-- Dashboard API: role boundaries per function, FEFO queue as shown to the team, valuation, bootstrap safety.
begin;
set local search_path = public, tests;
select plan(16);

-- ---------- The first-admin bootstrap is never callable through the API ----------
select ok(not has_function_privilege('anon', 'internal.bootstrap_admin(text)', 'execute'), 'anon cannot run bootstrap_admin');
select ok(not has_function_privilege('authenticated', 'internal.bootstrap_admin(text)', 'execute'), 'signed-in users cannot run bootstrap_admin');
select is((select string_agg(p.proname, ',') from pg_proc p where p.pronamespace = 'internal'::regnamespace
             and (has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute'))),
          'sellable_qty', 'API roles can execute only the internal.sellable_qty helper (used by stock views)');

-- ---------- Role boundaries (checked in the database, not by hiding buttons) ----------
select matches(tests.exec_as('authenticated', tests.uid('customer'), $$select public.admin_overview()$$), '^error:forbidden', 'customers cannot read the overview');
select matches(tests.exec_as('authenticated', tests.uid('warehouse'), $$select public.admin_customers()$$), '^error:forbidden', 'warehouse cannot read customers');
select matches(tests.exec_as('authenticated', tests.uid('staff'), $$select public.admin_analytics(public.local_today() - 7, public.local_today())$$),
          '^error:forbidden', 'staff cannot read analytics (admin only)');
select matches(tests.exec_as('authenticated', tests.uid('staff'), $$select public.admin_inventory()$$), '^ok:', 'staff can read inventory');
select matches(tests.exec_as('authenticated', tests.uid('staff'), format($$select public.adjust_stock(%L, 1, 'adjustment', 'try')$$, tests.milk_inv())),
          '^error:forbidden', 'staff cannot move stock (warehouse only)');
select matches(tests.exec_as('authenticated', tests.uid('warehouse'), $$select public.save_setting('tax', '{"rate": 0}')$$),
          '^error:forbidden', 'warehouse cannot change settings');
select matches(tests.exec_as('authenticated', tests.uid('staff'), $$select public.admin_staff()$$), '^error:forbidden', 'staff cannot list the team');

-- ---------- Payment settings cannot claim an online provider that does not exist ----------
select matches(tests.exec_as('authenticated', tests.uid('admin'),
          $$select public.save_setting('payment', '{"cash_enabled": true, "online_enabled": true, "provider": null}')$$),
          '^error:payment_provider_required', 'online payment cannot be enabled without a provider');

-- ---------- FEFO queue shown in the dashboard matches what sales draw from ----------
select tests.as_user(tests.uid('warehouse'));
select is((select string_agg((b ->> 'lot_number') || '=' || coalesce(b ->> 'fefo_rank', '-'), ',' order by b ->> 'lot_number')
             from jsonb_array_elements(public.admin_inventory_item(tests.milk_inv()) -> 'batches') b),
          'A=1,B=2,K=-,N=-,X=-', 'FEFO rank skips expired, too-short-shelf-life and blocked batches');
select is((public.admin_inventory_item(tests.milk_inv()) ->> 'sellable')::numeric, 8.000, 'sellable = A + B');

-- ---------- Valuation uses each batch''s own cost ----------
select is((select stock_value from public.stock_items where inventory_id = tests.milk_inv()), 13.500,
          'stock value = Σ batch quantity × batch unit cost (27 × 0.500)');
update public.inventory_batches set unit_cost = 1.000 where lot_number = 'B' and inventory_id = tests.milk_inv();
select is((select stock_value from public.stock_items where inventory_id = tests.milk_inv()), 16.000,
          'a batch with a different cost changes the valuation by its own quantity (5 × +0.500)');
select is((select (public.admin_inventory() -> 'summary' ->> 'value_at_risk')::numeric), 11.000,
          'value at risk = batches inside the expiry-alert window (X, N, K, A: 22 × 0.500); B is outside it');

select * from finish();
rollback;
