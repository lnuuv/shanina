-- =====================================================================
-- seed.sql — DEMO CONTENT for local development and previews ONLY.
--
-- ⚠ Every product, price, batch, supplier, zone and order below is placeholder data,
--   flagged is_demo (or code DEMO*). None of it is Marj Alhamam business information.
--   Before launch: Dashboard → Settings → "Remove demo content" (public.purge_demo_data()),
--   or simply never run this file against production.
--
-- Demo orders are created through the real public.place_order() engine (pricing, FEFO stock
-- allocation, discounts) and moved through the real lifecycle; only their dates are spread
-- over the last 14 days so the dashboard charts have something to show.
-- =====================================================================
do $$
declare
  c_milk uuid; c_laban uuid; c_labneh uuid; c_cheese uuid; c_butter uuid;
  p uuid; inv uuid; v1 uuid; v2 uuid; sup uuid; po uuid; z1 uuid; z2 uuid;
  i int; k int; r jsonb; o uuid; ord record; st text; items jsonb; pr record; n int; v_at timestamptz;
  steps text[] := array['confirmed', 'packed', 'shipped', 'delivered'];
  names text[] := array['ليث العمري', 'Sara Haddad', 'رنا الخطيب', 'Omar Nasser', 'هبة سليمان', 'Yazan Qasem', 'دانة الزعبي', 'Kareem Saleh'];
begin
  if exists (select 1 from public.categories where is_demo) then
    raise notice 'Demo content already present.';
    return;
  end if;

  -- ============ Categories ============
  insert into public.categories (slug, name_en, name_ar, description_en, description_ar, visual, sort_order, is_demo) values
    ('milk', 'Milk', 'الحليب', 'Everyday milk in bottles.', 'حليب لكل يوم بعبوات مختلفة.', '{"form":"bottle","tone":"cream"}', 1, true)
    returning id into c_milk;
  insert into public.categories (slug, name_en, name_ar, description_en, description_ar, visual, sort_order, is_demo) values
    ('laban-yogurt', 'Laban & Yogurt', 'اللبن والزبادي', 'Laban to drink and set yogurt.', 'لبن للشرب ولبن رائب.', '{"form":"tub","tone":"sky"}', 2, true)
    returning id into c_laban;
  insert into public.categories (slug, name_en, name_ar, description_en, description_ar, visual, sort_order, is_demo) values
    ('labneh', 'Labneh', 'اللبنة', 'Spreadable labneh and labneh balls.', 'لبنة للدهن وكرات لبنة.', '{"form":"jar","tone":"green"}', 3, true)
    returning id into c_labneh;
  insert into public.categories (slug, name_en, name_ar, description_en, description_ar, visual, sort_order, is_demo) values
    ('cheese', 'Cheese', 'الأجبان', 'White cheeses for the breakfast table.', 'أجبان بيضاء لمائدة الفطور.', '{"form":"block","tone":"honey"}', 4, true)
    returning id into c_cheese;
  insert into public.categories (slug, name_en, name_ar, description_en, description_ar, visual, sort_order, is_demo) values
    ('butter-ghee', 'Butter & Ghee', 'الزبدة والسمن', 'Butter and ghee.', 'زبدة وسمن.', '{"form":"jar","tone":"honey"}', 5, true)
    returning id into c_butter;

  -- ============ Products (placeholder prices) ============
  -- Milk with two sizes, each size tracked in batches with expiry dates.
  insert into public.products (category_id, slug, sku, name_en, name_ar, description_en, description_ar, base_price, is_featured, sort_order, attributes, is_demo)
  values (c_milk, 'fresh-milk', 'DEMO-MILK', 'Fresh Milk', 'حليب طازج',
          'Full-cream milk. Keep refrigerated and consume soon after opening.', 'حليب كامل الدسم. يحفظ مبرّدًا ويستهلك بعد الفتح بوقت قصير.',
          0.900, true, 1, '{"visual":{"form":"bottle","tone":"cream"},"storage_en":"Keep refrigerated","storage_ar":"يحفظ مبرّدًا"}', true)
  returning id into p;
  insert into public.product_variants (product_id, sku, name_en, name_ar, price_delta, is_default, sort_order) values
    (p, 'DEMO-MILK-1L', '1 L', '1 لتر', 0, true, 1) returning id into v1;
  insert into public.product_variants (product_id, sku, name_en, name_ar, price_delta, is_default, sort_order) values
    (p, 'DEMO-MILK-2L', '2 L', '2 لتر', 0.750, false, 2) returning id into v2;
  update public.inventory set track_stock = true, track_batches = true, default_shelf_life_days = 7, min_sale_shelf_days = 1,
         low_stock_threshold = 12, unit = 'bottle' where variant_id in (v1, v2);
  select id into inv from public.inventory where variant_id = v1;
  perform set_config('request.jwt.claims', '', true);
  insert into public.inventory_batches (inventory_id, lot_number, production_date, expiry_date, initial_quantity, unit_cost)
  values (inv, 'DEMO-M1-A', public.local_today() - 3, public.local_today() + 2, 30, 0.55),
         (inv, 'DEMO-M1-B', public.local_today() - 1, public.local_today() + 5, 40, 0.55),
         (inv, 'DEMO-M1-X', public.local_today() - 8, public.local_today() - 1, 6, 0.55);
  insert into public.inventory_transactions (inventory_id, batch_id, type, quantity, unit_cost, reason)
  select inv, id, 'opening', initial_quantity, unit_cost, 'demo opening stock' from public.inventory_batches where inventory_id = inv;
  select id into inv from public.inventory where variant_id = v2;
  insert into public.inventory_batches (inventory_id, lot_number, production_date, expiry_date, initial_quantity, unit_cost)
  values (inv, 'DEMO-M2-A', public.local_today() - 1, public.local_today() + 6, 24, 0.95);
  insert into public.inventory_transactions (inventory_id, batch_id, type, quantity, unit_cost, reason)
  select inv, id, 'opening', initial_quantity, unit_cost, 'demo opening stock' from public.inventory_batches where inventory_id = inv;

  insert into public.products (category_id, slug, sku, name_en, name_ar, description_en, description_ar, base_price, is_featured, sort_order, attributes, is_demo)
  values (c_laban, 'laban', 'DEMO-LABAN', 'Laban', 'لبن',
          'Drinking laban, served cold.', 'لبن للشرب، يقدّم باردًا.', 1.100, true, 1,
          '{"visual":{"form":"carton","tone":"sky"},"size_en":"1 L","size_ar":"1 لتر","storage_en":"Keep refrigerated","storage_ar":"يحفظ مبرّدًا"}', true)
  returning id into p;
  update public.inventory set track_stock = true, track_batches = true, default_shelf_life_days = 10, min_sale_shelf_days = 1,
         low_stock_threshold = 10, unit = 'carton' where product_id = p and variant_id is null;
  select id into inv from public.inventory where product_id = p and variant_id is null;
  insert into public.inventory_batches (inventory_id, lot_number, production_date, expiry_date, initial_quantity, unit_cost)
  values (inv, 'DEMO-L-A', public.local_today() - 2, public.local_today() + 1, 8, 0.70),
         (inv, 'DEMO-L-B', public.local_today(), public.local_today() + 9, 36, 0.70);
  insert into public.inventory_transactions (inventory_id, batch_id, type, quantity, unit_cost, reason)
  select inv, id, 'opening', initial_quantity, unit_cost, 'demo opening stock' from public.inventory_batches where inventory_id = inv;

  insert into public.products (category_id, slug, sku, name_en, name_ar, description_en, description_ar, base_price, compare_at_price, sort_order, attributes, is_demo)
  values (c_laban, 'set-yogurt', 'DEMO-YOG', 'Set Yogurt', 'لبن رائب',
          'Thick set yogurt in a family tub.', 'لبن رائب كثيف بعبوة عائلية.', 1.450, 1.650, 2,
          '{"visual":{"form":"tub","tone":"cream"},"size_en":"1 kg","size_ar":"1 كغ"}', true)
  returning id into p;
  update public.inventory set track_stock = true, track_batches = true, default_shelf_life_days = 14, low_stock_threshold = 8, unit = 'tub'
   where product_id = p and variant_id is null;
  select id into inv from public.inventory where product_id = p and variant_id is null;
  insert into public.inventory_batches (inventory_id, lot_number, production_date, expiry_date, initial_quantity, unit_cost, is_blocked, blocked_reason)
  values (inv, 'DEMO-Y-A', public.local_today() - 2, public.local_today() + 12, 28, 0.90, false, null),
         (inv, 'DEMO-Y-Q', public.local_today() - 1, public.local_today() + 13, 10, 0.90, true, 'quality check pending (demo)');
  insert into public.inventory_transactions (inventory_id, batch_id, type, quantity, unit_cost, reason)
  select inv, id, 'opening', initial_quantity, unit_cost, 'demo opening stock' from public.inventory_batches where inventory_id = inv;

  insert into public.products (category_id, slug, sku, name_en, name_ar, description_en, description_ar, base_price, is_featured, sort_order, attributes, is_demo)
  values (c_labneh, 'labneh', 'DEMO-LBN', 'Labneh', 'لبنة',
          'Smooth labneh for the breakfast table.', 'لبنة ناعمة لمائدة الفطور.', 1.900, true, 1,
          '{"visual":{"form":"jar","tone":"green"},"size_en":"500 g","size_ar":"500 غ"}', true)
  returning id into p;
  update public.inventory set track_stock = true, track_batches = true, default_shelf_life_days = 21, low_stock_threshold = 6, unit = 'jar'
   where product_id = p and variant_id is null;
  select id into inv from public.inventory where product_id = p and variant_id is null;
  insert into public.inventory_batches (inventory_id, lot_number, production_date, expiry_date, initial_quantity, unit_cost)
  values (inv, 'DEMO-LB-A', public.local_today() - 5, public.local_today() + 16, 30, 1.10);
  insert into public.inventory_transactions (inventory_id, batch_id, type, quantity, unit_cost, reason)
  select inv, id, 'opening', initial_quantity, unit_cost, 'demo opening stock' from public.inventory_batches where inventory_id = inv;

  insert into public.products (category_id, slug, sku, name_en, name_ar, description_en, description_ar, base_price, sort_order, attributes, is_demo)
  values (c_labneh, 'labneh-balls', 'DEMO-LBB', 'Labneh Balls in Oil', 'كرات لبنة بالزيت',
          'Labneh rolled into balls and kept in oil.', 'لبنة مكوّرة محفوظة بالزيت.', 3.250, 2,
          '{"visual":{"form":"jar","tone":"olive"},"size_en":"750 g","size_ar":"750 غ"}', true)
  returning id into p;
  update public.inventory set track_stock = true, low_stock_threshold = 4, unit = 'jar' where product_id = p and variant_id is null;
  insert into public.inventory_transactions (inventory_id, type, quantity, unit_cost, reason)
  select id, 'opening', 3, 2.10, 'demo opening stock' from public.inventory where product_id = p and variant_id is null;

  insert into public.products (category_id, slug, sku, name_en, name_ar, description_en, description_ar, base_price, is_featured, sort_order, attributes, is_demo)
  values (c_cheese, 'akkawi-cheese', 'DEMO-AKK', 'Akkawi Cheese', 'جبنة عكاوي',
          'Mild white cheese, sliced or grilled.', 'جبنة بيضاء خفيفة، للتقطيع أو الشوي.', 2.800, true, 1,
          '{"visual":{"form":"block","tone":"cream"},"size_en":"500 g","size_ar":"500 غ"}', true)
  returning id into p;
  update public.inventory set track_stock = true, track_batches = true, default_shelf_life_days = 30, low_stock_threshold = 5, unit = 'pack'
   where product_id = p and variant_id is null;
  select id into inv from public.inventory where product_id = p and variant_id is null;
  insert into public.inventory_batches (inventory_id, lot_number, production_date, expiry_date, initial_quantity, unit_cost)
  values (inv, 'DEMO-AK-A', public.local_today() - 10, public.local_today() + 20, 18, 1.80);
  insert into public.inventory_transactions (inventory_id, batch_id, type, quantity, unit_cost, reason)
  select inv, id, 'opening', initial_quantity, unit_cost, 'demo opening stock' from public.inventory_batches where inventory_id = inv;

  insert into public.products (category_id, slug, sku, name_en, name_ar, description_en, description_ar, base_price, sort_order, attributes, is_demo)
  values (c_cheese, 'nabulsi-cheese', 'DEMO-NAB', 'Nabulsi Cheese', 'جبنة نابلسية',
          'Brined white cheese.', 'جبنة بيضاء بالمحلول الملحي.', 3.100, 2,
          '{"visual":{"form":"block","tone":"honey"},"size_en":"500 g","size_ar":"500 غ"}', true)
  returning id into p;

  insert into public.products (category_id, slug, sku, name_en, name_ar, description_en, description_ar, base_price, sort_order, attributes, is_demo)
  values (c_butter, 'ghee', 'DEMO-GHEE', 'Ghee', 'سمن',
          'Clarified butter in a glass jar.', 'سمن بعبوة زجاجية.', 6.500, 1,
          '{"visual":{"form":"jar","tone":"honey"},"size_en":"1 kg","size_ar":"1 كغ"}', true)
  returning id into p;
  update public.inventory set track_stock = true, track_batches = true, default_shelf_life_days = 365, low_stock_threshold = 4, unit = 'jar'
   where product_id = p and variant_id is null;

  insert into public.products (category_id, slug, sku, name_en, name_ar, description_en, description_ar, base_price, sort_order, attributes, is_demo)
  values (c_butter, 'butter', 'DEMO-BTR', 'Butter', 'زبدة',
          'Butter block.', 'قالب زبدة.', 1.750, 2,
          '{"visual":{"form":"block","tone":"honey"},"size_en":"250 g","size_ar":"250 غ"}', true)
  returning id into p;
  update public.inventory set track_stock = true, low_stock_threshold = 5, unit = 'block' where product_id = p and variant_id is null;
  insert into public.inventory_transactions (inventory_id, type, quantity, unit_cost, reason)
  select id, 'opening', 20, 1.05, 'demo opening stock' from public.inventory where product_id = p and variant_id is null;

  -- ============ Supplier + purchase order received with batches ============
  insert into public.suppliers (name, contact_name, phone, payment_terms_days, notes, is_demo)
  values ('Demo Supplier Co.', 'Demo contact', '0790000099', 30, 'Demo supplier for previews', true) returning id into sup;
  select i.id into inv from public.inventory i join public.products pp on pp.id = i.product_id where pp.slug = 'ghee';
  insert into public.supplier_items (supplier_id, inventory_id, supplier_sku, default_cost, is_preferred) values (sup, inv, 'GH-1KG', 4.200, true);
  insert into public.purchase_orders (supplier_id, status, notes) values (sup, 'ordered', 'demo') returning id into po;
  insert into public.purchase_order_items (purchase_order_id, inventory_id, quantity_ordered, unit_cost) values (po, inv, 24, 4.200);
  perform set_config('app.receiving', 'on', true);
  -- Received through the same engine the dashboard uses (needs a warehouse user → done as owner here).
  declare v_receipt uuid; b public.inventory_batches; begin
    insert into public.purchase_receipts (reference, purchase_order_id, supplier_id, invoice_number)
    values (public.new_reference('GRN'), po, sup, 'DEMO-INV-1') returning id into v_receipt;
    b := internal.create_batch(inv, 'DEMO-GH-A', public.local_today() - 20, public.local_today() + 345, 4.200, sup, 22);
    insert into public.inventory_transactions (inventory_id, batch_id, type, quantity, unit_cost, purchase_receipt_id, reason)
    values (inv, b.id, 'purchase_receipt', 22, 4.200, v_receipt, 'demo receipt');
    insert into public.purchase_receipt_items (receipt_id, po_item_id, inventory_id, batch_id, quantity, quantity_rejected, rejection_reason, unit_cost)
    select v_receipt, id, inv, b.id, 22, 2, 'broken jar (demo)', 4.200 from public.purchase_order_items where purchase_order_id = po;
    update public.purchase_order_items set quantity_received = 22 where purchase_order_id = po;
    update public.purchase_orders set status = 'partially_received' where id = po;
    update public.purchase_receipts set total_cost = 22 * 4.200 where id = v_receipt;
    update public.inventory set last_cost = 4.200 where id = inv;
  end;
  perform set_config('app.receiving', 'off', true);

  -- ============ Delivery zones (demo values) ============
  insert into public.delivery_zones (name_en, name_ar, areas, fee, min_order, free_delivery_over, estimated_minutes, sort_order, is_demo)
  values ('Zone A (demo)', 'المنطقة أ (تجريبية)', array['Marj Al-Hamam', 'Dabouq', 'Khalda'], 1.500, 5.000, 25.000, 90, 1, true) returning id into z1;
  insert into public.delivery_zones (name_en, name_ar, areas, fee, min_order, free_delivery_over, estimated_minutes, sort_order, is_demo)
  values ('Zone B (demo)', 'المنطقة ب (تجريبية)', array['Abdoun', 'Sweifieh', 'Um Uthaina'], 2.500, 8.000, null, 120, 2, true) returning id into z2;

  insert into public.discount_codes (code, type, value, min_order, is_public, promo_title_en, promo_title_ar)
  values ('DEMO10', 'percent', 10, 10.000, true, 'Demo promotion: 10% off orders over 10 JD', 'عرض تجريبي: خصم 10% على الطلبات فوق 10 دنانير');

  -- ============ Demo orders through the real engine ============
  for i in 1..26 loop
    items := '[]';
    for k in 1..(2 + (i % 3)) loop
      select pp.id as product_id,
             (select v.id from public.product_variants v where v.product_id = pp.id and v.is_available order by v.sort_order
               offset ((i + k) % greatest((select count(*) from public.product_variants v2 where v2.product_id = pp.id), 1)) limit 1) as variant_id
        into pr
        from public.products pp
       where pp.is_demo and pp.is_active and pp.slug in ('fresh-milk', 'laban', 'set-yogurt', 'labneh', 'akkawi-cheese', 'butter', 'ghee')
       order by md5(pp.slug || i || k) limit 1;
      items := items || jsonb_build_array(jsonb_build_object('product_id', pr.product_id, 'variant_id', pr.variant_id, 'quantity', 2 + ((i * k) % 2)));
    end loop;
    begin
      r := public.place_order(jsonb_build_object(
        'customer', jsonb_build_object('name', names[1 + (i % 8)], 'phone', '079' || lpad((1000000 + i % 8)::text, 7, '0')),
        -- whichever way of ordering is switched on (pickup at the moment; it ignores the zone and address)
        'order_type', (select key from public.order_types where is_enabled order by sort_order limit 1), 'zone_id', case when i % 3 = 0 then z2 else z1 end,
        'address', jsonb_build_object('area', 'Demo area', 'line1', 'Demo street ' || i, 'directions', null),
        'payment_method', 'cash', 'items', items,
        'discount_code', case when i % 7 = 0 then 'DEMO10' end));
    exception when others then
      raise notice 'demo order % skipped: %', i, sqlerrm;
      continue;
    end;
    select * into ord from public.orders where reference = r ->> 'reference';
    update public.orders set is_demo = true where id = ord.id;
    update public.customers set is_demo = true where id = ord.customer_id;
    -- Lifecycle: most delivered, a few still in progress, one cancelled.
    n := case when i <= 3 then i - 1 when i = 9 then -1 else 4 end;
    if n = -1 then
      perform set_config('app.status_note', 'customer changed their mind (demo)', true);
      update public.orders set status = 'cancelled', cancel_reason = 'customer changed their mind (demo)' where id = ord.id;
      perform set_config('app.status_note', '', true);
    else
      for k in 1..n loop update public.orders set status = steps[k] where id = ord.id; end loop;
    end if;
    -- Spread over the last 14 days (demo only).
    perform set_config('app.allow_purge', 'on', true);
    -- Timestamps follow the lifecycle: one step per hour after the order was placed, never in the future.
    v_at := now() - make_interval(days => (i * 37) % 14, hours => (i * 5) % 10);
    update public.orders set created_at = v_at,
           delivered_at = case when delivered_at is not null then least(now(), v_at + make_interval(hours => 4)) end,
           cancelled_at = case when cancelled_at is not null then least(now(), v_at + make_interval(hours => 1)) end
     where id = ord.id and i > 3;
    update public.payments set paid_at = least(now(), v_at + make_interval(hours => 4))
     where order_id = ord.id and paid_at is not null and i > 3;
    update public.order_status_history h set changed_at = least(now(), v_at + make_interval(hours => (x.step - 1)::int))
      from (select id, row_number() over (order by id) as step from public.order_status_history where order_id = ord.id) x
     where h.id = x.id and i > 3;
    perform set_config('app.allow_purge', 'off', true);
  end loop;
  perform set_config('app.status_note', '', true);
end $$;
