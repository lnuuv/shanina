-- =====================================================================
-- 0300 inventory — items, batches (lots), FEFO, warehouse operations, purchasing
-- Adapted from template 03_functions_inventory.sql (materials/recipes/production deferred).
--
-- Golden rule: quantities are NEVER edited directly. Every change is a row in
-- inventory_transactions, and that row updates the batch and item balances.
-- =====================================================================

-- ============ Inventory items ============
-- Every product and variant gets an inventory row automatically (tracking off until enabled).
create function public.add_inventory_row() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_table_name = 'products' then
    insert into public.inventory (product_id) values (new.id) on conflict do nothing;
  else
    insert into public.inventory (product_id, variant_id) values (new.product_id, new.id) on conflict do nothing;
  end if;
  return null;
end $$;
create trigger products_inventory after insert on public.products         for each row execute function public.add_inventory_row();
create trigger variants_inventory after insert on public.product_variants for each row execute function public.add_inventory_row();

-- Switching tracking modes requires a zero balance so no quantity is ever left without a batch.
create function public.guard_inventory_settings() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.track_batches is distinct from old.track_batches and old.quantity <> 0 then
    raise exception 'stock_must_be_zero';
  end if;
  if not new.track_stock and old.track_stock and old.quantity <> 0 then
    raise exception 'stock_must_be_zero';
  end if;
  return new;
end $$;
create trigger inventory_settings_guard before update of track_batches, track_stock on public.inventory
  for each row execute function public.guard_inventory_settings();

-- NOTE (MODIFY vs template): the template flipped products.is_available to false when stock hit
-- zero. Availability is now DERIVED from sellable stock (see internal.sellable_qty), so a product
-- returns to "in stock" as soon as fresh batches arrive, and is_available stays a purely
-- editorial switch that the system never overrides.

-- ============ Applying a movement ============
create function public.apply_stock_txn() returns trigger
language plpgsql security definer set search_path = '' as $$
declare inv public.inventory; b public.inventory_batches;
begin
  select * into inv from public.inventory where id = new.inventory_id for update;
  if not found then raise exception 'invalid_inventory'; end if;
  if not inv.track_stock then raise exception 'stock_not_tracked'; end if;
  if inv.track_batches and new.batch_id is null then raise exception 'batch_required'; end if;
  if not inv.track_batches and new.batch_id is not null then raise exception 'batch_not_tracked'; end if;

  if new.batch_id is not null then
    select * into b from public.inventory_batches where id = new.batch_id for update;
    if b.inventory_id <> new.inventory_id then raise exception 'batch_mismatch'; end if;
    if b.quantity + new.quantity < 0 then raise exception 'insufficient_stock'; end if;
    update public.inventory_batches set quantity = quantity + new.quantity where id = b.id;
    new.unit_cost := coalesce(new.unit_cost, b.unit_cost);
  end if;

  if inv.quantity + new.quantity < 0 then raise exception 'insufficient_stock'; end if;
  update public.inventory set quantity = quantity + new.quantity where id = inv.id;
  new.balance_after := inv.quantity + new.quantity;
  new.unit_cost := coalesce(new.unit_cost, inv.last_cost);
  new.created_by := coalesce(new.created_by, (select auth.uid()));
  new.created_at := now();
  return new;
end $$;
create trigger apply_stock_txn before insert on public.inventory_transactions
  for each row execute function public.apply_stock_txn();

-- ============ Sellable stock ============
-- What can actually be sold today: excludes blocked batches, expired batches and batches
-- closer to expiry than min_sale_shelf_days. null = stock not tracked (unlimited).
create function internal.sellable_qty(p_inventory_id uuid) returns numeric
language sql stable security definer set search_path = '' as $$
  select case
    when not i.track_stock then null
    when not i.track_batches then i.quantity
    else coalesce((select sum(b.quantity) from public.inventory_batches b
                    where b.inventory_id = i.id and b.quantity > 0 and not b.is_blocked
                      and (b.expiry_date is null or b.expiry_date >= public.local_today() + i.min_sale_shelf_days)), 0)
  end
  from public.inventory i where i.id = p_inventory_id
$$;

-- The inventory row an order line draws from: the variant's if it tracks stock, else the product's.
create function internal.inventory_for(p_product_id uuid, p_variant_id uuid) returns uuid
language sql stable security definer set search_path = '' as $$
  select coalesce(
    (select id from public.inventory where p_variant_id is not null and variant_id = p_variant_id and track_stock),
    (select id from public.inventory where product_id = p_product_id and variant_id is null and track_stock))
$$;

-- ============ Internal helpers ============
create function internal.create_batch(p_inventory_id uuid, p_lot text, p_production_date date, p_expiry_date date,
                                      p_unit_cost numeric, p_supplier_id uuid, p_initial numeric)
returns public.inventory_batches
language plpgsql security definer set search_path = '' as $$
declare inv public.inventory; b public.inventory_batches; v_lot text := nullif(btrim(coalesce(p_lot, '')), '');
begin
  select * into inv from public.inventory where id = p_inventory_id;
  if v_lot is null then
    v_lot := to_char(public.local_today(), 'YYYYMMDD') || '-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 4));
  end if;
  if exists (select 1 from public.inventory_batches where inventory_id = p_inventory_id and lot_number = v_lot) then
    raise exception 'duplicate_lot';
  end if;
  if p_expiry_date is not null and p_production_date is not null and p_expiry_date < p_production_date then
    raise exception 'invalid_dates';
  end if;
  insert into public.inventory_batches (inventory_id, lot_number, production_date, expiry_date, initial_quantity, unit_cost, supplier_id)
  values (p_inventory_id, v_lot, p_production_date,
          coalesce(p_expiry_date, coalesce(p_production_date, public.local_today()) + inv.default_shelf_life_days),
          p_initial, p_unit_cost, p_supplier_id)
  returning * into b;
  return b;
end $$;

-- Take stock out. Batch-tracked items: First-Expired-First-Out unless a batch is given.
-- Order: earliest expiry, then oldest production, then oldest receipt. Never-expiring last.
--   p_ref: {"order_id", "order_item_id", "reason", "source"}
--   p_min_expiry: skip batches that expire before this date (sales use today + min_sale_shelf_days)
-- Returns the cost of what was taken.
create function internal.consume_stock(p_inventory_id uuid, p_qty numeric, p_type public.stock_txn_type,
                                       p_ref jsonb default '{}', p_batch_id uuid default null, p_min_expiry date default null)
returns numeric
language plpgsql security definer set search_path = '' as $$
declare
  inv public.inventory; b record; v_left numeric := p_qty; v_take numeric; v_cost numeric := 0;
  v_allow_blocked boolean := p_type in ('waste_expired', 'waste_damaged', 'adjustment', 'count_correction', 'purchase_return');
  v_source text := coalesce(p_ref ->> 'source', 'user');
begin
  if p_qty is null or p_qty <= 0 then raise exception 'invalid_quantity'; end if;
  -- Locking the item row serialises concurrent orders for the same item: the second
  -- order waits, then sees the reduced balance (no overselling of the last unit).
  select * into inv from public.inventory where id = p_inventory_id for update;
  if not found then raise exception 'invalid_inventory'; end if;

  if not inv.track_batches then
    if p_batch_id is not null then raise exception 'batch_not_tracked'; end if;
    if inv.quantity < p_qty then raise exception 'out_of_stock'; end if;
    insert into public.inventory_transactions (inventory_id, type, quantity, unit_cost, reason, order_id, order_item_id, source)
    values (p_inventory_id, p_type, -p_qty, inv.last_cost, p_ref ->> 'reason',
            public.try_uuid(p_ref ->> 'order_id'), public.try_uuid(p_ref ->> 'order_item_id'), v_source);
    return p_qty * coalesce(inv.last_cost, 0);
  end if;

  for b in
    select * from public.inventory_batches
     where inventory_id = p_inventory_id and quantity > 0
       and (p_batch_id is null or id = p_batch_id)
       and (v_allow_blocked or not is_blocked)
       and (p_min_expiry is null or expiry_date is null or expiry_date >= p_min_expiry)
     order by expiry_date nulls last, production_date nulls last, received_at, id
     for update
  loop
    v_take := least(v_left, b.quantity);
    insert into public.inventory_transactions (inventory_id, batch_id, type, quantity, unit_cost, reason,
                                               order_id, order_item_id, source)
    values (p_inventory_id, b.id, p_type, -v_take, b.unit_cost, p_ref ->> 'reason',
            public.try_uuid(p_ref ->> 'order_id'), public.try_uuid(p_ref ->> 'order_item_id'), v_source);
    v_cost := v_cost + v_take * coalesce(b.unit_cost, inv.last_cost, 0);
    v_left := v_left - v_take;
    exit when v_left = 0;
  end loop;
  if v_left > 0 then raise exception 'out_of_stock'; end if;
  return v_cost;
end $$;

-- ============ Warehouse operations (warehouse role) ============
-- New batch as opening stock or positive adjustment. (Suppliers: use receive_purchase.)
create function public.add_stock_batch(p_inventory_id uuid, p_quantity numeric, p_lot_number text default null,
                                       p_production_date date default null, p_expiry_date date default null,
                                       p_unit_cost numeric default null, p_reason text default null,
                                       p_type public.stock_txn_type default 'opening')
returns uuid
language plpgsql security definer set search_path = '' as $$
declare inv public.inventory; b public.inventory_batches;
begin
  perform public.require_access(public.is_warehouse());
  if p_type not in ('opening', 'adjustment') then raise exception 'invalid_type'; end if;
  if p_quantity is null or p_quantity <= 0 then raise exception 'invalid_quantity'; end if;
  select * into inv from public.inventory where id = p_inventory_id;
  if not found then raise exception 'invalid_inventory'; end if;
  if not inv.track_batches then raise exception 'batch_not_tracked'; end if;
  b := internal.create_batch(p_inventory_id, p_lot_number, p_production_date, p_expiry_date, p_unit_cost, null, p_quantity);
  insert into public.inventory_transactions (inventory_id, batch_id, type, quantity, unit_cost, reason)
  values (p_inventory_id, b.id, p_type, p_quantity, p_unit_cost, coalesce(nullif(btrim(p_reason), ''), 'opening stock'));
  if p_unit_cost is not null then update public.inventory set last_cost = p_unit_cost where id = p_inventory_id; end if;
  return b.id;
end $$;

-- Manual adjustment, damage / expiry write-off, or return to supplier. Reason required.
-- Outgoing movements on batch-tracked items without a batch are allocated FEFO.
create function public.adjust_stock(p_inventory_id uuid, p_quantity numeric, p_type public.stock_txn_type,
                                    p_reason text, p_batch_id uuid default null, p_unit_cost numeric default null)
returns numeric
language plpgsql security definer set search_path = '' as $$
declare v_qty numeric := p_quantity; v_bal numeric; inv public.inventory;
begin
  perform public.require_access(public.is_warehouse());
  if p_type not in ('opening', 'adjustment', 'waste_expired', 'waste_damaged', 'purchase_return') then
    raise exception 'invalid_type';
  end if;
  if coalesce(length(btrim(p_reason)), 0) < 2 then raise exception 'reason_required'; end if;
  if v_qty is null or v_qty = 0 then raise exception 'invalid_quantity'; end if;
  if p_type in ('waste_expired', 'waste_damaged', 'purchase_return') then v_qty := -abs(v_qty); end if;
  if p_type = 'opening' and v_qty < 0 then raise exception 'invalid_quantity'; end if;
  select * into inv from public.inventory where id = p_inventory_id;
  if not found then raise exception 'invalid_inventory'; end if;

  if v_qty < 0 and inv.track_batches and p_batch_id is null then
    perform internal.consume_stock(p_inventory_id, -v_qty, p_type, jsonb_build_object('reason', btrim(p_reason)));
  else
    insert into public.inventory_transactions (inventory_id, batch_id, type, quantity, unit_cost, reason)
    values (p_inventory_id, p_batch_id, p_type, v_qty, p_unit_cost, btrim(p_reason));
  end if;
  select quantity into v_bal from public.inventory where id = p_inventory_id;
  return v_bal;
end $$;

-- Stock count: enter what was physically counted; the difference is recorded as a correction.
create function public.count_stock(p_inventory_id uuid, p_counted numeric, p_batch_id uuid default null,
                                   p_reason text default 'stock count')
returns numeric
language plpgsql security definer set search_path = '' as $$
declare v_now numeric; v_diff numeric; inv public.inventory;
begin
  perform public.require_access(public.is_warehouse());
  if p_counted is null or p_counted < 0 then raise exception 'invalid_quantity'; end if;
  select * into inv from public.inventory where id = p_inventory_id for update;
  if not found then raise exception 'invalid_inventory'; end if;
  if inv.track_batches and p_batch_id is null then raise exception 'batch_required'; end if;
  if p_batch_id is not null then
    select quantity into v_now from public.inventory_batches where id = p_batch_id and inventory_id = p_inventory_id for update;
    if not found then raise exception 'batch_mismatch'; end if;
  else
    v_now := inv.quantity;
  end if;
  v_diff := p_counted - v_now;
  if v_diff <> 0 then
    insert into public.inventory_transactions (inventory_id, batch_id, type, quantity, reason)
    values (p_inventory_id, p_batch_id, 'count_correction', v_diff, coalesce(nullif(btrim(p_reason), ''), 'stock count'));
  end if;
  return v_diff;
end $$;

-- Quality hold / recall. A blocked batch is never sold; a reason is mandatory.
create function public.set_batch_block(p_batch_id uuid, p_blocked boolean, p_reason text default null) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.require_access(public.is_warehouse());
  if p_blocked and coalesce(length(btrim(p_reason)), 0) < 2 then raise exception 'reason_required'; end if;
  update public.inventory_batches
     set is_blocked = p_blocked, blocked_reason = case when p_blocked then btrim(p_reason) end
   where id = p_batch_id;
  if not found then raise exception 'invalid_batch'; end if;
end $$;

-- ============ Purchasing ============
create function public.purchase_order_defaults() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    new.reference := coalesce(new.reference,
      public.new_reference(coalesce(nullif(btrim(public.setting('purchasing') ->> 'po_prefix'), ''), 'PO')));
    new.currency := coalesce(new.currency, public.setting('currency') ->> 'code', 'JOD');
    if new.status not in ('draft', 'ordered') then raise exception 'invalid_status'; end if;
  elsif new.status is distinct from old.status then
    if old.status in ('received', 'cancelled') then raise exception 'purchase_order_locked'; end if;
    if new.status in ('partially_received', 'received') and coalesce(current_setting('app.receiving', true), '') <> 'on' then
      raise exception 'status_set_by_receiving';
    end if;
    if new.status = 'cancelled' and exists (select 1 from public.purchase_order_items
                                            where purchase_order_id = new.id and quantity_received > 0) then
      raise exception 'cannot_cancel_received';
    end if;
    if new.status = 'draft' and old.status <> 'draft' then raise exception 'invalid_status'; end if;
  end if;
  new.total := new.subtotal + new.tax_total + new.shipping_cost;
  return new;
end $$;
create trigger purchase_orders_defaults before insert or update on public.purchase_orders
  for each row execute function public.purchase_order_defaults();

create function public.guard_po_items() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_status text; v_po uuid := coalesce(new.purchase_order_id, old.purchase_order_id);
begin
  if current_setting('app.allow_purge', true) = 'on' then
    return case when tg_op = 'DELETE' then old else new end;   -- demo purge only
  end if;
  select status into v_status from public.purchase_orders where id = v_po;
  if v_status in ('received', 'cancelled') and coalesce(current_setting('app.receiving', true), '') <> 'on' then
    raise exception 'purchase_order_locked';
  end if;
  if tg_op = 'DELETE' and old.quantity_received > 0 then raise exception 'below_received'; end if;
  if tg_op = 'UPDATE' then
    if new.quantity_ordered < new.quantity_received then raise exception 'below_received'; end if;
    if new.inventory_id <> old.inventory_id and old.quantity_received > 0 then raise exception 'below_received'; end if;
    if new.quantity_received <> old.quantity_received and coalesce(current_setting('app.receiving', true), '') <> 'on' then
      raise exception 'status_set_by_receiving';
    end if;
  end if;
  if tg_op = 'INSERT' and new.quantity_received <> 0 then raise exception 'status_set_by_receiving'; end if;
  return case when tg_op = 'DELETE' then old else new end;
end $$;
create trigger po_items_guard before insert or update or delete on public.purchase_order_items
  for each row execute function public.guard_po_items();

create function public.po_items_totals() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_po uuid := coalesce(new.purchase_order_id, old.purchase_order_id);
begin
  update public.purchase_orders
     set subtotal = coalesce((select sum(line_total) from public.purchase_order_items where purchase_order_id = v_po), 0)
   where id = v_po;
  return null;
end $$;
create trigger po_items_totals after insert or update or delete on public.purchase_order_items
  for each row execute function public.po_items_totals();

-- Receive goods, with or without a purchase order.
-- {
--   "purchase_order_id": "...",   (optional)        "supplier_id": "..." (required without a PO)
--   "invoice_number": "...", "notes": "...",
--   "items": [ { "po_item_id": "..." | "inventory_id": "...",
--                "quantity": 100, "quantity_rejected": 5, "rejection_reason": "...",
--                "unit_cost": 0.450, "lot_number": "...",
--                "production_date": "2026-12-01", "expiry_date": "2026-12-08" } ]
-- }
create function public.receive_purchase(payload jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  po public.purchase_orders; poi public.purchase_order_items; inv public.inventory; b public.inventory_batches;
  v_receipt uuid; v_ref text; v_supplier uuid; it jsonb;
  v_inv uuid; v_qty numeric; v_rej numeric; v_cost numeric; v_total numeric := 0; v_tol numeric;
  v_batch uuid; v_lines int := 0; v_pdate date; v_edate date;
begin
  perform public.require_access(public.is_warehouse());
  if jsonb_typeof(payload -> 'items') is distinct from 'array' or jsonb_array_length(payload -> 'items') = 0 then
    raise exception 'invalid_items';
  end if;
  v_tol := coalesce((public.setting('purchasing') ->> 'over_receipt_percent')::numeric, 0) / 100;

  if nullif(payload ->> 'purchase_order_id', '') is not null then
    select * into po from public.purchase_orders where id = public.try_uuid(payload ->> 'purchase_order_id') for update;
    if not found then raise exception 'invalid_purchase_order'; end if;
    if po.status not in ('ordered', 'partially_received') then raise exception 'purchase_order_locked'; end if;
    v_supplier := po.supplier_id;
  else
    v_supplier := public.try_uuid(payload ->> 'supplier_id');
    if not exists (select 1 from public.suppliers where id = v_supplier) then raise exception 'invalid_supplier'; end if;
  end if;

  v_ref := public.new_reference(coalesce(nullif(btrim(public.setting('purchasing') ->> 'receipt_prefix'), ''), 'GRN'));
  insert into public.purchase_receipts (reference, purchase_order_id, supplier_id, invoice_number, notes)
  values (v_ref, po.id, v_supplier, nullif(btrim(coalesce(payload ->> 'invoice_number', '')), ''),
          nullif(btrim(coalesce(payload ->> 'notes', '')), ''))
  returning id into v_receipt;

  perform set_config('app.receiving', 'on', true);
  for it in select value from jsonb_array_elements(payload -> 'items') loop
    v_lines := v_lines + 1;
    poi := null;
    if nullif(it ->> 'po_item_id', '') is not null then
      if po.id is null then raise exception 'invalid_purchase_order'; end if;
      select * into poi from public.purchase_order_items
       where id = public.try_uuid(it ->> 'po_item_id') and purchase_order_id = po.id for update;
      if not found then raise exception 'invalid_po_item'; end if;
      v_inv := poi.inventory_id;
    else
      v_inv := public.try_uuid(it ->> 'inventory_id');
    end if;
    select * into inv from public.inventory where id = v_inv;
    if not found then raise exception 'invalid_inventory'; end if;
    if not inv.track_stock then raise exception 'stock_not_tracked'; end if;

    begin
      v_qty   := coalesce((it ->> 'quantity')::numeric, 0);
      v_rej   := coalesce((it ->> 'quantity_rejected')::numeric, 0);
      v_cost  := coalesce((it ->> 'unit_cost')::numeric, poi.unit_cost);
      v_pdate := nullif(it ->> 'production_date', '')::date;
      v_edate := nullif(it ->> 'expiry_date', '')::date;
    exception when others then
      raise exception 'invalid_quantity';
    end;
    if v_qty < 0 or v_rej < 0 or (v_qty = 0 and v_rej = 0) then raise exception 'invalid_quantity'; end if;
    if v_cost is null or v_cost < 0 then raise exception 'cost_required'; end if;
    if v_rej > 0 and coalesce(length(btrim(it ->> 'rejection_reason')), 0) < 2 then raise exception 'reason_required'; end if;
    if poi.id is not null and poi.quantity_received + v_qty > poi.quantity_ordered * (1 + v_tol) then
      raise exception 'over_receipt';
    end if;
    -- Never receive already-expired goods into sellable stock.
    if v_qty > 0 and v_edate is not null and v_edate < public.local_today() then raise exception 'already_expired'; end if;

    v_batch := null;
    if v_qty > 0 then
      if inv.track_batches then
        b := internal.create_batch(v_inv, coalesce(nullif(it ->> 'lot_number', ''), v_ref || '-' || v_lines),
                                   v_pdate, v_edate, v_cost, v_supplier, v_qty);
        v_batch := b.id;
      end if;
      insert into public.inventory_transactions (inventory_id, batch_id, type, quantity, unit_cost, purchase_receipt_id, reason)
      values (v_inv, v_batch, 'purchase_receipt', v_qty, v_cost, v_receipt, v_ref);
      update public.inventory set last_cost = v_cost where id = v_inv;
    end if;

    insert into public.purchase_receipt_items (receipt_id, po_item_id, inventory_id, batch_id, quantity,
                                               quantity_rejected, rejection_reason, unit_cost)
    values (v_receipt, poi.id, v_inv, v_batch, v_qty, v_rej, nullif(btrim(coalesce(it ->> 'rejection_reason', '')), ''), v_cost);
    if poi.id is not null then
      update public.purchase_order_items set quantity_received = quantity_received + v_qty where id = poi.id;
    end if;
    v_total := v_total + v_qty * v_cost;
  end loop;

  update public.purchase_receipts set total_cost = v_total where id = v_receipt;
  if po.id is not null then
    update public.purchase_orders
       set status = case when not exists (select 1 from public.purchase_order_items
                                           where purchase_order_id = po.id and quantity_received < quantity_ordered)
                         then 'received' else 'partially_received' end
     where id = po.id;
  end if;
  perform set_config('app.receiving', 'off', true);
  return jsonb_build_object('reference', v_ref, 'receipt_id', v_receipt, 'total_cost', v_total);
end $$;

-- ============ Reporting views (respect the caller's RLS) ============
create function public.expiry_alert_days() returns int
language sql stable security definer set search_path = '' as $$
  select coalesce((public.setting('inventory') ->> 'expiry_alert_days')::int, 3)
$$;

create view public.stock_items with (security_invoker = true) as
select i.id as inventory_id,
       case when i.variant_id is not null then 'variant' else 'product' end as kind,
       i.product_id, i.variant_id,
       p.name_en || coalesce(' — ' || v.name_en, '') as name_en,
       p.name_ar || coalesce(' — ' || v.name_ar, '') as name_ar,
       coalesce(v.sku, p.sku) as sku,
       i.unit, i.track_stock, i.track_batches, i.quantity,
       internal.sellable_qty(i.id) as sellable_quantity,
       i.low_stock_threshold, i.last_cost,
       -- Batch-tracked stock is valued at each batch's own cost (falling back to the last cost);
       -- other stock at the last purchase cost. Unknown cost counts as 0 (never estimated).
       case when i.track_batches
            then coalesce((select round(sum(b.quantity * coalesce(b.unit_cost, i.last_cost, 0)), 3)
                             from public.inventory_batches b where b.inventory_id = i.id and b.quantity > 0), 0)
            else round(i.quantity * coalesce(i.last_cost, 0), 3) end as stock_value
  from public.inventory i
  join public.products p on p.id = i.product_id
  left join public.product_variants v on v.id = i.variant_id;

-- Low stock is measured on SELLABLE quantity: expired or blocked units do not count.
create view public.low_stock with (security_invoker = true) as
select * from public.stock_items where track_stock and sellable_quantity <= low_stock_threshold;

create view public.expiring_batches with (security_invoker = true) as
select b.id as batch_id, b.lot_number, s.inventory_id, s.kind, s.name_en, s.name_ar, s.unit,
       b.quantity, b.production_date, b.expiry_date,
       b.expiry_date - public.local_today() as days_left,
       case when b.expiry_date < public.local_today() then 'expired'
            when b.expiry_date = public.local_today() then 'expires_today'
            else 'expiring_soon' end as state,
       b.is_blocked, round(b.quantity * coalesce(b.unit_cost, i.last_cost, 0), 3) as value_at_risk
  from public.inventory_batches b
  join public.inventory i on i.id = b.inventory_id
  join public.stock_items s on s.inventory_id = b.inventory_id
 where b.quantity > 0 and b.expiry_date is not null
   and b.expiry_date <= public.local_today() + coalesce(i.expiry_alert_days, public.expiry_alert_days());

-- Recall support: who bought from a given batch.
create view public.batch_trace with (security_invoker = true) as
select b.id as batch_id, b.lot_number, s.name_en, s.name_ar,
       o.id as order_id, o.reference as order_reference, o.customer_name, o.customer_phone, o.created_at as ordered_at,
       -sum(t.quantity) as quantity
  from public.inventory_transactions t
  join public.inventory_batches b on b.id = t.batch_id
  join public.stock_items s on s.inventory_id = b.inventory_id
  join public.orders o on o.id = t.order_id
 where t.type in ('sale', 'sale_cancel', 'customer_return')
 group by b.id, b.lot_number, s.name_en, s.name_ar, o.id, o.reference, o.customer_name, o.customer_phone, o.created_at
having -sum(t.quantity) > 0;

create view public.stock_movement_summary with (security_invoker = true) as
select t.inventory_id, s.name_en, s.name_ar, t.type,
       (t.created_at at time zone public.store_timezone())::date as day,
       sum(t.quantity) as quantity, round(sum(t.quantity * coalesce(t.unit_cost, 0)), 3) as value
  from public.inventory_transactions t
  join public.stock_items s on s.inventory_id = t.inventory_id
 group by 1, 2, 3, 4, 5;
