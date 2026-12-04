-- =====================================================================
-- 0400 orders — pricing engine, quote, place_order, lifecycle, cancellation,
--               tracking, payments, returns & refunds, newsletter
-- Adapted from template 04_functions_orders.sql.
--
-- Customer-facing entry points (quote_order, place_order, track_order, newsletter) are
-- granted to service_role ONLY: the Next.js server is the single gateway. It passes the
-- verified user id and the real client IP, which makes IP rate limits meaningful.
-- Every price, discount, fee, tax and total is computed here from the database.
-- =====================================================================

-- ============ Order defaults & lifecycle guards ============
create function public.set_order_defaults() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.reference is null then
    new.reference := upper(coalesce(nullif(btrim(public.setting('orders') ->> 'reference_prefix'), ''), 'MAD'))
                     || '-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8));
  end if;
  if new.status is null then
    select key into new.status from public.order_statuses where is_initial;
    if new.status is null then raise exception 'no_initial_status'; end if;
  end if;
  if new.currency is null then
    new.currency := coalesce(public.setting('currency') ->> 'code', 'JOD');
  end if;
  return new;
end $$;
create trigger orders_defaults before insert on public.orders for each row execute function public.set_order_defaults();

-- Final orders are locked; transitions must be allowed; system statuses (returned) can only be
-- set by the returns engine (app.system_status = on).
create function public.guard_order_status() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_system boolean := coalesce(current_setting('app.system_status', true), '') = 'on';
begin
  if not exists (select 1 from public.order_statuses where key = old.status) then return new; end if;  -- key rename
  if not exists (select 1 from public.order_statuses where key = new.status) then raise exception 'invalid_status'; end if;
  if exists (select 1 from public.order_statuses where key = old.status and is_final) and not v_system then
    raise exception 'order_closed';
  end if;
  if exists (select 1 from public.order_statuses where key = new.status and set_by_system) and not v_system then
    raise exception 'status_set_by_system';
  end if;
  if not public.can_transition(old.status, new.status) then raise exception 'invalid_transition'; end if;
  if exists (select 1 from public.order_statuses where key = new.status and is_cancelled) then
    new.cancelled_at := now();
  end if;
  if new.status = coalesce(public.setting('delivery') ->> 'status_on_delivered', 'delivered') then
    new.delivered_at := now();
  end if;
  return new;
end $$;
create trigger orders_guard before update of status on public.orders
  for each row when (old.status is distinct from new.status) execute function public.guard_order_status();

-- Status history + cancellation side effects (restock, discount release, payment void/refund)
-- + cash-on-delivery settlement when delivered.
create function public.on_order_status() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_old text := case when tg_op = 'UPDATE' then old.status end;
  t record; pay public.payments; inv public.inventory;
begin
  if tg_op = 'UPDATE' and not exists (select 1 from public.order_statuses where key = old.status) then
    return null;
  end if;
  insert into public.order_status_history (order_id, from_status, status, note, changed_by)
  values (new.id, v_old, new.status, nullif(current_setting('app.status_note', true), ''), (select auth.uid()));

  if tg_op = 'UPDATE'
     and exists (select 1 from public.order_statuses where key = new.status and is_cancelled)
     and not exists (select 1 from public.order_statuses where key = old.status and is_cancelled) then
    -- Every sale movement is reversed into the very batch it came from.
    -- Stock rows are locked in the same fixed order as place_order (no deadlocks with new orders).
    perform 1 from public.inventory
     where id in (select inventory_id from public.inventory_transactions where order_id = new.id and type = 'sale')
     order by id for update;
    for t in select * from public.inventory_transactions where order_id = new.id and type = 'sale' order by id loop
      select * into inv from public.inventory where id = t.inventory_id;
      if inv.track_stock and (t.batch_id is not null) = inv.track_batches then
        insert into public.inventory_transactions (inventory_id, batch_id, type, quantity, unit_cost, order_id, order_item_id, reason, source)
        values (t.inventory_id, t.batch_id, 'sale_cancel', -t.quantity, t.unit_cost, t.order_id, t.order_item_id, 'order cancelled', 'system');
      end if;
    end loop;
    if new.discount_code_id is not null then
      update public.discount_codes set used_count = greatest(used_count - 1, 0) where id = new.discount_code_id;
    end if;
    for pay in select * from public.payments where order_id = new.id for update loop
      if pay.status in ('pending', 'failed') then
        update public.payments set status = 'voided' where id = pay.id;
      elsif pay.status = 'paid' then
        insert into public.refunds (order_id, amount, method, reason, created_by)
        values (new.id, pay.amount, pay.method, 'order cancelled', (select auth.uid()));
      end if;
    end loop;
  end if;

  if tg_op = 'UPDATE' and new.status = coalesce(public.setting('delivery') ->> 'status_on_delivered', 'delivered')
     and coalesce((public.setting('payment') ->> 'cash_paid_on_delivery')::boolean, true) then
    update public.payments set status = 'paid'
     where order_id = new.id and method = 'cash' and status = 'pending' and amount > 0;
  end if;
  return null;
end $$;
create trigger orders_status_insert after insert on public.orders for each row execute function public.on_order_status();
create trigger orders_status_update after update of status on public.orders
  for each row when (old.status is distinct from new.status) execute function public.on_order_status();

create function public.set_paid_at() returns trigger
language plpgsql set search_path = '' as $$
begin if new.status = 'paid' and old.status <> 'paid' then new.paid_at := now(); end if; return new; end $$;
create trigger payments_paid_at before update of status on public.payments for each row execute function public.set_paid_at();

-- ============ Discounts ============
create function internal.discount_for(p_code text, p_subtotal numeric, p_order_type text default null, p_phone text default null)
returns table (discount_id uuid, amount numeric)
language plpgsql stable security definer set search_path = '' as $$
declare d public.discount_codes;
begin
  select * into d from public.discount_codes where code = upper(btrim(p_code)) and is_active;
  if not found
     or (d.starts_at is not null and d.starts_at > now())
     or (d.expires_at is not null and d.expires_at <= now())
     or (d.max_uses is not null and d.used_count >= d.max_uses)
     or (p_order_type is not null and d.order_types is not null and not (p_order_type = any (d.order_types))) then
    raise exception 'invalid_discount';
  end if;
  if d.max_uses_per_customer is not null and p_phone is not null
     and (select count(*) from public.orders o join public.order_statuses s on s.key = o.status
           where o.discount_code_id = d.id and o.customer_phone = p_phone and not s.is_cancelled) >= d.max_uses_per_customer then
    raise exception 'discount_limit_reached';
  end if;
  if p_subtotal < d.min_order then raise exception 'discount_min_order'; end if;
  discount_id := d.id;
  amount := least(p_subtotal, case d.type when 'percent' then public.money_round(p_subtotal * d.value / 100) else d.value end);
  return next;
end $$;

-- ============ Pricing engine (shared by quote_order and place_order) ============
-- Prices ONE cart line from the database. Raises a stable error key when the line is invalid.
-- Input: {"product_id", "variant_id"?, "quantity", "option_ids"?: [...]}
create function internal.price_item(it jsonb, p_max_qty int) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  pr public.products; vr public.product_variants; grp record;
  v_ids uuid[]; v_qty int; v_unit numeric; v_inv uuid; v_opts jsonb;
begin
  if jsonb_typeof(it) is distinct from 'object' then raise exception 'invalid_items'; end if;
  if coalesce(it ->> 'quantity', '') !~ '^[0-9]{1,4}$' then raise exception 'invalid_quantity'; end if;
  v_qty := (it ->> 'quantity')::int;
  if v_qty not between 1 and p_max_qty then raise exception 'invalid_quantity'; end if;

  select p.* into pr from public.products p join public.categories c on c.id = p.category_id
   where p.id = public.try_uuid(it ->> 'product_id') and p.is_active and p.is_available and c.is_active;
  if not found then raise exception 'product_unavailable'; end if;

  if nullif(it ->> 'variant_id', '') is null then
    select * into vr from public.product_variants where product_id = pr.id and is_default and is_available;
  else
    select * into vr from public.product_variants where id = public.try_uuid(it ->> 'variant_id') and product_id = pr.id;
    if not found then raise exception 'invalid_variant'; end if;
    if not vr.is_available then raise exception 'product_unavailable'; end if;
  end if;
  if vr.id is null and exists (select 1 from public.product_variants where product_id = pr.id) then
    raise exception 'variant_required';
  end if;

  if it ? 'option_ids' and jsonb_typeof(it -> 'option_ids') <> 'array' then raise exception 'invalid_option'; end if;
  select coalesce(array_agg(distinct public.try_uuid(x)), '{}') into v_ids
    from jsonb_array_elements_text(coalesce(it -> 'option_ids', '[]'::jsonb)) x;
  if array_position(v_ids, null) is not null then raise exception 'invalid_option'; end if;
  if (select count(*) from public.product_options o join public.option_groups g on g.id = o.group_id
       where g.product_id = pr.id and o.is_available and o.id = any (v_ids)) <> cardinality(v_ids) then
    raise exception 'invalid_option';
  end if;
  -- Required group left empty: fall back to its default option.
  v_ids := v_ids || coalesce((
    select array_agg(o.id) from public.option_groups g
      join public.product_options o on o.group_id = g.id and o.is_default and o.is_available
     where g.product_id = pr.id and g.min_select > 0
       and not exists (select 1 from public.product_options o2 where o2.group_id = g.id and o2.id = any (v_ids))
  ), '{}');
  for grp in
    select g.min_select, g.max_select,
           (select count(*) from public.product_options o where o.group_id = g.id and o.id = any (v_ids)) as n
      from public.option_groups g where g.product_id = pr.id
  loop
    if grp.n < grp.min_select then raise exception 'option_required'; end if;
    if grp.max_select is not null and grp.n > grp.max_select then raise exception 'option_conflict'; end if;
  end loop;

  v_unit := pr.base_price + coalesce(vr.price_delta, 0)
            + coalesce((select sum(price_delta) from public.product_options where id = any (v_ids)), 0);
  if v_unit < 0 then raise exception 'invalid_price'; end if;
  v_unit := public.money_round(v_unit);
  v_inv := internal.inventory_for(pr.id, vr.id);

  select coalesce(jsonb_agg(jsonb_build_object('id', o.id, 'group_name_en', g.name_en, 'group_name_ar', g.name_ar,
                                               'name_en', o.name_en, 'name_ar', o.name_ar, 'price_delta', o.price_delta)
                            order by g.sort_order, o.sort_order), '[]')
    into v_opts
    from public.product_options o join public.option_groups g on g.id = o.group_id where o.id = any (v_ids);

  return jsonb_build_object(
    'product_id', pr.id, 'variant_id', vr.id, 'inventory_id', v_inv, 'quantity', v_qty,
    'unit_price', v_unit, 'line_total', v_unit * v_qty,
    'slug', pr.slug, 'image_path', pr.image_path, 'visual', pr.attributes -> 'visual',
    'name_en', pr.name_en, 'name_ar', pr.name_ar, 'variant_name_en', vr.name_en, 'variant_name_ar', vr.name_ar,
    'option_ids', to_jsonb(v_ids), 'options', v_opts);
end $$;

-- Resolves order type + delivery zone into fee / minimum. Raises on invalid input.
create function internal.resolve_fulfilment(payload jsonb, p_strict boolean)
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  ot public.order_types; zn public.delivery_zones;
  v_dlv jsonb := coalesce(public.setting('delivery'), '{}');
  v_key text := nullif(payload ->> 'order_type', '');
  v_zone_required boolean := false;
begin
  if v_key is null and not p_strict then
    select * into ot from public.order_types where is_enabled order by sort_order limit 1;
  else
    select * into ot from public.order_types where key = v_key and is_enabled;
  end if;
  if ot.key is null then raise exception 'order_type_unavailable'; end if;

  if ot.needs_address then
    if nullif(payload ->> 'zone_id', '') is not null then
      select * into zn from public.delivery_zones where id = public.try_uuid(payload ->> 'zone_id') and is_active;
      if not found then raise exception 'invalid_zone'; end if;
    elsif coalesce((v_dlv ->> 'require_zone')::boolean, true)
          and exists (select 1 from public.delivery_zones where is_active) then
      v_zone_required := true;
      if p_strict then raise exception 'zone_required'; end if;
    end if;
  end if;

  return jsonb_build_object(
    'order_type', ot.key, 'order_type_name_en', ot.name_en, 'order_type_name_ar', ot.name_ar,
    'needs_address', ot.needs_address, 'allows_schedule', ot.allows_schedule, 'requires_schedule', ot.requires_schedule,
    'zone_id', zn.id, 'zone_name_en', zn.name_en, 'zone_name_ar', zn.name_ar, 'zone_required', v_zone_required,
    'estimated_minutes', zn.estimated_minutes,
    'fee', case when zn.id is not null then zn.fee else ot.fee end,
    'min_order', greatest(ot.min_order, coalesce(zn.min_order, 0)),
    'free_delivery_over', zn.free_delivery_over);
end $$;

-- Tax: inclusive (part of the price, shown for information) or exclusive (added on top).
create function internal.compute_tax(p_taxable numeric) returns numeric
language sql stable security definer set search_path = '' as $$
  select case when coalesce((public.setting('tax') ->> 'rate')::numeric, 0) <= 0 then 0
              when coalesce((public.setting('tax') ->> 'inclusive')::boolean, true)
                then public.money_round(p_taxable - p_taxable / (1 + (public.setting('tax') ->> 'rate')::numeric))
              else public.money_round(p_taxable * (public.setting('tax') ->> 'rate')::numeric) end
$$;

-- ============ Quote (read-only, no side effects) ============
-- Validates a cart against live catalog, stock, fulfilment and discount rules and returns the
-- authoritative numbers. Never raises for line problems: each line reports its own status so the
-- cart can self-heal (remove unavailable items, cap quantities, refresh prices).
create function public.quote_order(payload jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_ord   jsonb := coalesce(public.setting('orders'), '{}');
  v_taxs  jsonb := coalesce(public.setting('tax'), '{}');
  v_maxq  int   := coalesce((v_ord ->> 'max_quantity')::int, 50);
  v_maxit int   := coalesce((v_ord ->> 'max_items')::int, 50);
  v_code  text  := nullif(upper(btrim(coalesce(payload ->> 'discount_code', ''))), '');
  v_phone text  := public.normalize_phone(payload #>> '{customer,phone}');
  it jsonb; v_line jsonb; v_lines jsonb := '[]'; i int := 0;
  v_sub numeric := 0; v_disc numeric := 0; v_fee numeric := 0; v_tax numeric := 0; v_total numeric;
  v_ful jsonb; v_ful_err text; v_disc_err text; v_ok boolean := true; v_avail numeric; inv_need jsonb := '{}';
  k text; v_need numeric;
begin
  if jsonb_typeof(payload -> 'items') is distinct from 'array' then raise exception 'invalid_items'; end if;
  if jsonb_array_length(payload -> 'items') > v_maxit then raise exception 'invalid_items'; end if;

  for it in select value from jsonb_array_elements(payload -> 'items') loop
    i := i + 1;
    begin
      v_line := internal.price_item(it, v_maxq) || jsonb_build_object('index', i - 1, 'ok', true);
      if v_line ->> 'inventory_id' is not null then
        inv_need := jsonb_set(inv_need, array[v_line ->> 'inventory_id'],
                              to_jsonb(coalesce((inv_need ->> (v_line ->> 'inventory_id'))::numeric, 0) + (v_line ->> 'quantity')::numeric));
      end if;
    exception when others then
      v_line := jsonb_build_object('index', i - 1, 'ok', false, 'error', sqlerrm,
                                   'product_id', it ->> 'product_id', 'variant_id', it ->> 'variant_id',
                                   'quantity', it -> 'quantity', 'line_total', 0);
    end;
    v_lines := v_lines || jsonb_build_array(v_line);
  end loop;

  -- Stock: total requested per inventory item (several lines can share one item).
  for k, v_need in select key, value::numeric from jsonb_each_text(inv_need) loop
    v_avail := internal.sellable_qty(k::uuid);
    if v_avail is not null and v_avail < v_need then
      select coalesce(jsonb_agg(case when l ->> 'inventory_id' = k
                                     then l || jsonb_build_object('ok', false, 'error', 'out_of_stock', 'available', floor(v_avail))
                                     else l end order by (l ->> 'index')::int), '[]')
        into v_lines from jsonb_array_elements(v_lines) l;
    end if;
  end loop;

  select coalesce(sum((l ->> 'line_total')::numeric) filter (where (l ->> 'ok')::boolean), 0),
         bool_and((l ->> 'ok')::boolean)
    into v_sub, v_ok from jsonb_array_elements(v_lines) l;
  v_ok := coalesce(v_ok, false) and i > 0;

  begin
    v_ful := internal.resolve_fulfilment(payload, false);
  exception when others then
    v_ful_err := sqlerrm; v_ok := false;
    v_ful := jsonb_build_object('fee', 0, 'min_order', 0);
  end;
  v_fee := coalesce((v_ful ->> 'fee')::numeric, 0);
  if (v_ful ->> 'free_delivery_over') is not null and v_sub >= (v_ful ->> 'free_delivery_over')::numeric then v_fee := 0; end if;

  if v_code is not null then
    begin
      select d.amount into v_disc from internal.discount_for(v_code, v_sub, v_ful ->> 'order_type', v_phone) d;
    exception when others then
      v_disc_err := sqlerrm; v_disc := 0;
    end;
  end if;

  v_tax := internal.compute_tax(greatest(v_sub - v_disc, 0)
             + case when coalesce((v_taxs ->> 'apply_to_fee')::boolean, false) then v_fee else 0 end);
  v_total := greatest(v_sub - v_disc, 0) + v_fee
             + case when coalesce((v_taxs ->> 'inclusive')::boolean, true) then 0 else v_tax end;

  return jsonb_build_object(
    'lines', v_lines,
    'subtotal', v_sub,
    'discount', jsonb_build_object('code', v_code, 'amount', v_disc, 'error', v_disc_err),
    'fee', v_fee,
    'fulfilment', v_ful, 'fulfilment_error', v_ful_err,
    'below_min_order', v_sub < coalesce((v_ful ->> 'min_order')::numeric, 0),
    'tax', jsonb_build_object('rate', coalesce((v_taxs ->> 'rate')::numeric, 0),
                              'inclusive', coalesce((v_taxs ->> 'inclusive')::boolean, true), 'amount', v_tax),
    'total', v_total,
    'currency', coalesce(public.setting('currency') ->> 'code', 'JOD'),
    'accepting', coalesce((v_ord ->> 'accepting')::boolean, true)
                 and (not coalesce((v_ord ->> 'enforce_hours')::boolean, false) or public.is_open_now()),
    'can_checkout', v_ok and v_sub >= coalesce((v_ful ->> 'min_order')::numeric, 0)
                    and coalesce((v_ord ->> 'accepting')::boolean, true));
end $$;

-- ============ Place order (atomic) ============
-- {
--   "client_request_id": "uuid",              idempotency key (double submit returns the same order)
--   "customer": {"name", "phone", "email"?},
--   "order_type": "delivery",
--   "zone_id": "...", "address": {"area", "line1", "directions"},
--   "notes": "...", "payment_method": "cash", "discount_code": "...",
--   "items": [ {"product_id", "variant_id"?, "quantity", "option_ids"?} ]
-- }
-- p_user_id / p_client_ip are supplied by the application server (service_role only).
create function public.place_order(payload jsonb, p_user_id uuid default null, p_client_ip text default null)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_name   text := btrim(coalesce(payload #>> '{customer,name}', ''));
  v_phone  text := public.normalize_phone(payload #>> '{customer,phone}');
  v_email  text := nullif(lower(btrim(coalesce(payload #>> '{customer,email}', ''))), '');
  v_area   text := nullif(btrim(coalesce(payload #>> '{address,area}', '')), '');
  v_addr   text := nullif(btrim(coalesce(payload #>> '{address,line1}', '')), '');
  v_dir    text := left(nullif(btrim(coalesce(payload #>> '{address,directions}', '')), ''), 300);
  v_notes  text := left(nullif(btrim(coalesce(payload ->> 'notes', '')), ''), 500);
  v_req    uuid := public.try_uuid(payload ->> 'client_request_id');
  v_ord    jsonb := coalesce(public.setting('orders'), '{}');
  v_pay    jsonb := coalesce(public.setting('payment'), '{}');
  v_taxs   jsonb := coalesce(public.setting('tax'), '{}');
  v_cur    text  := coalesce(public.setting('currency') ->> 'code', 'JOD');
  v_maxit  int   := coalesce((v_ord ->> 'max_items')::int, 50);
  v_maxq   int   := coalesce((v_ord ->> 'max_quantity')::int, 50);
  v_rl     jsonb := coalesce(public.setting('rate_limits'), '{}');
  v_code   text  := nullif(upper(btrim(coalesce(payload ->> 'discount_code', ''))), '');
  v_method public.payment_method;
  v_ful    jsonb; v_when timestamptz;
  v_cust uuid; v_order uuid; v_ref text; v_status text; v_item uuid; v_did uuid; v_line jsonb; it jsonb;
  v_sub numeric := 0; v_disc numeric := 0; v_fee numeric := 0; v_tax numeric := 0; v_total numeric;
  v_existing public.orders; v_priced jsonb := '[]';
begin
  -- 0. Idempotency: the same checkout submitted twice returns the first order.
  if v_req is not null then
    select * into v_existing from public.orders where client_request_id = v_req;
    if found then
      if v_existing.customer_phone is distinct from v_phone then raise exception 'invalid_request'; end if;
      return jsonb_build_object('reference', v_existing.reference, 'status', v_existing.status, 'total', v_existing.total,
                                'currency', v_existing.currency, 'duplicate', true);
    end if;
  end if;

  -- 1. Customer & request
  if v_name = '' or length(v_name) > 100 then raise exception 'invalid_name'; end if;
  if v_phone is null then raise exception 'invalid_phone'; end if;
  if v_email is not null and (length(v_email) > 254 or v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$') then
    raise exception 'invalid_email';
  end if;
  if jsonb_typeof(payload -> 'items') is distinct from 'array'
     or jsonb_array_length(payload -> 'items') not between 1 and v_maxit then raise exception 'invalid_items'; end if;
  if coalesce(payload ->> 'payment_method', 'cash') not in ('cash', 'online') then raise exception 'invalid_payment_method'; end if;
  v_method := coalesce(payload ->> 'payment_method', 'cash')::public.payment_method;

  perform public.rate_limit_hit('order_phone', v_phone, (v_rl ->> 'orders_per_phone_hour')::int, 3600);
  perform public.rate_limit_hit('order_ip', p_client_ip, (v_rl ->> 'orders_per_ip_hour')::int, 3600);

  -- 2. Store rules (enforced here, not just in the UI)
  if not coalesce((v_ord ->> 'accepting')::boolean, true) then raise exception 'orders_paused'; end if;
  v_ful := internal.resolve_fulfilment(payload, true);
  if (v_method = 'cash' and not coalesce((v_pay ->> 'cash_enabled')::boolean, true))
     or (v_method = 'online' and not coalesce((v_pay ->> 'online_enabled')::boolean, false)) then
    raise exception 'payment_method_unavailable';
  end if;
  if (v_ful ->> 'needs_address')::boolean then
    if v_addr is null or length(v_addr) < 3 or length(v_addr) > 300 then raise exception 'address_required'; end if;
    if v_area is null then v_area := coalesce(v_ful ->> 'zone_name_ar', v_ful ->> 'zone_name_en'); end if;
  else
    v_addr := null; v_area := null; v_dir := null;
  end if;
  v_fee := (v_ful ->> 'fee')::numeric;

  if nullif(btrim(coalesce(payload ->> 'scheduled_for', '')), '') is not null then
    if not (v_ful ->> 'allows_schedule')::boolean then raise exception 'schedule_unavailable'; end if;
    begin v_when := (payload ->> 'scheduled_for')::timestamptz;
    exception when others then raise exception 'invalid_schedule'; end;
    if v_when < now() + make_interval(mins => coalesce((v_ord ->> 'schedule_min_minutes')::int, 30))
       or v_when > now() + make_interval(days => coalesce((v_ord ->> 'schedule_max_days')::int, 14)) then
      raise exception 'invalid_schedule';
    end if;
    if coalesce((v_ord ->> 'enforce_hours')::boolean, false) and not public.is_open_at(v_when) then raise exception 'store_closed'; end if;
  else
    if (v_ful ->> 'requires_schedule')::boolean then raise exception 'schedule_required'; end if;
    if coalesce((v_ord ->> 'enforce_hours')::boolean, false) and not public.is_open_now() then raise exception 'store_closed'; end if;
  end if;

  -- 3. Price every line from the database, then lock the stock rows they draw from, all at once and
  --    in one fixed order (by id). Concurrent orders for the same items queue here instead of
  --    deadlocking (the order-line foreign keys would otherwise take shared locks first).
  for it in select value from jsonb_array_elements(payload -> 'items') loop
    v_priced := v_priced || jsonb_build_array(internal.price_item(it, v_maxq));
  end loop;
  perform 1 from public.inventory
   where id in (select (l ->> 'inventory_id')::uuid from jsonb_array_elements(v_priced) l where l ->> 'inventory_id' is not null)
   order by id for update;

  -- Customer (phone identifies). An existing customer's record is never overwritten from a new order.
  insert into public.customers (user_id, full_name, phone, email)
  values (p_user_id, v_name, v_phone, v_email)
  on conflict (phone) do update set phone = excluded.phone
  returning id into v_cust;

  insert into public.orders (user_id, customer_id, customer_name, customer_phone, customer_email, order_type,
                             delivery_area, delivery_address, delivery_directions, zone_id, scheduled_for, notes,
                             currency, client_request_id)
  values (p_user_id, v_cust, v_name, v_phone, v_email, v_ful ->> 'order_type',
          v_area, v_addr, v_dir, public.try_uuid(v_ful ->> 'zone_id'), v_when, v_notes, v_cur, v_req)
  returning id, reference, status into v_order, v_ref, v_status;

  -- 4. Lines (already priced), stock taken FEFO under the locks taken above
  for v_line in select value from jsonb_array_elements(v_priced) loop
    insert into public.order_items (order_id, product_id, variant_id, inventory_id, product_name_en, product_name_ar,
                                    variant_name_en, variant_name_ar, unit_price, quantity)
    values (v_order, (v_line ->> 'product_id')::uuid, public.try_uuid(v_line ->> 'variant_id'),
            public.try_uuid(v_line ->> 'inventory_id'), v_line ->> 'name_en', v_line ->> 'name_ar',
            v_line ->> 'variant_name_en', v_line ->> 'variant_name_ar',
            (v_line ->> 'unit_price')::numeric, (v_line ->> 'quantity')::int)
    returning id into v_item;
    if v_line ->> 'inventory_id' is not null then
      perform internal.consume_stock((v_line ->> 'inventory_id')::uuid, (v_line ->> 'quantity')::numeric, 'sale',
                jsonb_build_object('order_id', v_order, 'order_item_id', v_item, 'reason', v_ref, 'source', 'system'),
                null,
                public.local_today() + (select min_sale_shelf_days from public.inventory where id = (v_line ->> 'inventory_id')::uuid));
    end if;
    insert into public.order_item_options (order_item_id, option_id, group_name_en, group_name_ar, name_en, name_ar, price_delta)
    select v_item, (o ->> 'id')::uuid, o ->> 'group_name_en', o ->> 'group_name_ar', o ->> 'name_en', o ->> 'name_ar',
           (o ->> 'price_delta')::numeric
      from jsonb_array_elements(v_line -> 'options') o;
    v_sub := v_sub + (v_line ->> 'line_total')::numeric;
  end loop;

  -- 5. Minimum, delivery fee, discount (locked), tax, total
  if v_sub < (v_ful ->> 'min_order')::numeric then raise exception 'below_min_order'; end if;
  if (v_ful ->> 'free_delivery_over') is not null and v_sub >= (v_ful ->> 'free_delivery_over')::numeric then v_fee := 0; end if;

  if v_code is not null then
    -- Concurrent orders on one code run one after another: global and per-customer limits hold.
    perform 1 from public.discount_codes where code = v_code for update;
    select d.discount_id, d.amount into v_did, v_disc
      from internal.discount_for(v_code, v_sub, v_ful ->> 'order_type', v_phone) d;
    update public.discount_codes set used_count = used_count + 1
     where id = v_did and (max_uses is null or used_count < max_uses);
    if not found then raise exception 'invalid_discount'; end if;
  end if;

  v_tax := internal.compute_tax(greatest(v_sub - v_disc, 0)
             + case when coalesce((v_taxs ->> 'apply_to_fee')::boolean, false) then v_fee else 0 end);
  v_total := greatest(v_sub - v_disc, 0) + v_fee
             + case when coalesce((v_taxs ->> 'inclusive')::boolean, true) then 0 else v_tax end;

  update public.orders set subtotal = v_sub, discount_total = v_disc, fee_total = v_fee,
         tax_total = v_tax, total = v_total, discount_code_id = v_did
   where id = v_order;
  insert into public.payments (order_id, method, provider, amount, currency)
  values (v_order, v_method, case when v_method = 'cash' then 'cash' end, v_total, v_cur);

  return jsonb_build_object('reference', v_ref, 'status', v_status, 'total', v_total, 'currency', v_cur,
                            'prep_minutes', (v_ord ->> 'prep_minutes')::int,
                            'estimated_minutes', (v_ful ->> 'estimated_minutes')::int,
                            'scheduled_for', v_when, 'payment_method', v_method);
end $$;

-- ============ Staff: lifecycle operations ============
create function public.allowed_next_statuses(p_order_id uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_status text;
begin
  perform public.require_access(public.is_team());
  select status into v_status from public.orders where id = p_order_id;
  if v_status is null or exists (select 1 from public.order_statuses where key = v_status and is_final) then
    return '[]';
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object('key', s.key, 'name_en', s.name_en, 'name_ar', s.name_ar,
                                        'is_cancelled', s.is_cancelled, 'is_final', s.is_final) order by s.sort_order)
      from public.order_statuses s
     where s.key <> v_status and not s.set_by_system and public.can_transition(v_status, s.key)), '[]');
end $$;

-- Change an order's status. Cancelling requires a reason. Locked once final.
create function public.change_order_status(p_order_id uuid, p_status text, p_note text default null) returns text
language plpgsql security definer set search_path = '' as $$
declare v_cancel boolean;
begin
  perform public.require_access(public.is_staff());
  select is_cancelled into v_cancel from public.order_statuses where key = p_status;
  if not found then raise exception 'invalid_status'; end if;
  if v_cancel and coalesce(length(btrim(p_note)), 0) < 2 then raise exception 'reason_required'; end if;
  perform set_config('app.status_note', coalesce(left(btrim(p_note), 500), ''), true);
  update public.orders
     set status = p_status,
         cancel_reason = case when v_cancel then left(btrim(p_note), 500) else cancel_reason end
   where id = p_order_id;
  if not found then raise exception 'invalid_order'; end if;
  perform set_config('app.status_note', '', true);
  return p_status;
end $$;

create function public.add_order_note(p_order_id uuid, p_body text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  perform public.require_access(public.is_team());
  if coalesce(length(btrim(p_body)), 0) < 1 then raise exception 'note_required'; end if;
  insert into public.order_notes (order_id, author_id, body) values (p_order_id, (select auth.uid()), left(btrim(p_body), 2000))
  returning id into v_id;
  return v_id;
end $$;

-- Staff can only settle CASH payments. Online payments change only through the gateway webhook.
create function public.mark_cash_paid(p_order_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.require_access(public.is_staff());
  update public.payments set status = 'paid'
   where order_id = p_order_id and method = 'cash' and status = 'pending';
  if not found then raise exception 'payment_not_pending'; end if;
end $$;

-- ============ Returns (after shipping) — separate from cancellation ============
-- {
--   "order_id": "...", "client_request_id": "uuid", "reason": "...", "notes": "...",
--   "items": [ {"order_item_id": "...", "quantity": 1, "condition": "resellable" | "damaged"} ],
--   "refund_amount": 1.250        (optional; defaults to the maximum refundable)
-- }
-- • Never more than purchased (per line, cumulative — enforced by a table constraint too).
-- • Idempotent per client_request_id (no duplicate returns from double submits).
-- • Stock goes back to the exact batches it was sold from. Damaged goods enter and are
--   immediately written off (customer_return + waste_damaged), so every unit stays traceable.
-- • Refund ≤ net value of the returned goods (order discount pro-rated) and ≤ amount paid − refunded.
-- • Unpaid (cash) orders: the amount due is reduced instead of creating a refund.
-- • When every unit is returned the order moves to "returned" (system status).
create function public.process_return(payload jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  o public.orders; pay public.payments; oi public.order_items; inv public.inventory; it jsonb; s record;
  v_req uuid := public.try_uuid(payload ->> 'client_request_id');
  v_reason text := btrim(coalesce(payload ->> 'reason', ''));
  v_ret uuid; v_ref text; v_qty int; v_cond public.return_condition; v_left numeric; v_take numeric;
  v_restocked int; v_goods numeric := 0; v_full boolean; v_value numeric; v_refund numeric; v_max numeric;
  v_rid uuid; v_returnable text[];
begin
  perform public.require_access(public.is_staff());
  if v_req is not null then
    select id, reference into v_ret, v_ref from public.order_returns where client_request_id = v_req;
    if found then return jsonb_build_object('return_id', v_ret, 'reference', v_ref, 'duplicate', true); end if;
  end if;

  select * into o from public.orders where id = public.try_uuid(payload ->> 'order_id') for update;
  if not found then raise exception 'invalid_order'; end if;
  perform 1 from public.inventory
   where id in (select inventory_id from public.order_items where order_id = o.id and inventory_id is not null)
   order by id for update;
  select coalesce(array_agg(x), array['shipped', 'delivered'])
    into v_returnable from jsonb_array_elements_text(coalesce(public.setting('returns') -> 'returnable_statuses', '[]')) x;
  if not (o.status = any (v_returnable)) then raise exception 'order_not_returnable'; end if;
  if length(v_reason) < 2 then raise exception 'reason_required'; end if;
  if jsonb_typeof(payload -> 'items') is distinct from 'array' or jsonb_array_length(payload -> 'items') = 0 then
    raise exception 'invalid_items';
  end if;

  v_ref := public.new_reference(coalesce(nullif(btrim(public.setting('returns') ->> 'prefix'), ''), 'RET'));
  insert into public.order_returns (reference, order_id, client_request_id, reason, notes)
  values (v_ref, o.id, v_req, v_reason, nullif(btrim(coalesce(payload ->> 'notes', '')), ''))
  returning id into v_ret;

  for it in select value from jsonb_array_elements(payload -> 'items') loop
    if coalesce(it ->> 'quantity', '') !~ '^[0-9]{1,4}$' or (it ->> 'quantity')::int <= 0 then
      raise exception 'invalid_quantity';
    end if;
    v_qty := (it ->> 'quantity')::int;
    begin v_cond := coalesce(nullif(it ->> 'condition', ''), 'resellable')::public.return_condition;
    exception when others then raise exception 'invalid_condition'; end;

    select * into oi from public.order_items where id = public.try_uuid(it ->> 'order_item_id') and order_id = o.id for update;
    if not found then raise exception 'invalid_order_item'; end if;
    if oi.returned_quantity + v_qty > oi.quantity then raise exception 'return_exceeds_purchased'; end if;
    update public.order_items set returned_quantity = returned_quantity + v_qty where id = oi.id;

    v_restocked := 0;
    select * into inv from public.inventory where id = oi.inventory_id;
    if oi.inventory_id is not null and inv.track_stock then
      v_left := v_qty;
      for s in
        select t.batch_id, -sum(t.quantity) as net, max(t.unit_cost) as unit_cost
          from public.inventory_transactions t
          left join public.inventory_batches b on b.id = t.batch_id
         where t.order_item_id = oi.id and t.type in ('sale', 'sale_cancel', 'customer_return')
         group by t.batch_id, b.expiry_date
        having -sum(t.quantity) > 0
         order by b.expiry_date desc nulls first
      loop
        if (s.batch_id is not null) <> inv.track_batches then raise exception 'inventory_settings_changed'; end if;
        v_take := least(v_left, s.net);
        insert into public.inventory_transactions (inventory_id, batch_id, type, quantity, unit_cost, order_id,
                                                   order_item_id, order_return_id, reason)
        values (oi.inventory_id, s.batch_id, 'customer_return', v_take, s.unit_cost, o.id, oi.id, v_ret,
                v_ref || ' · ' || v_cond::text || ' · ' || v_reason);
        if v_cond = 'damaged' then
          insert into public.inventory_transactions (inventory_id, batch_id, type, quantity, unit_cost, order_id,
                                                     order_item_id, order_return_id, reason)
          values (oi.inventory_id, s.batch_id, 'waste_damaged', -v_take, s.unit_cost, o.id, oi.id, v_ret,
                  v_ref || ' · returned damaged');
        end if;
        v_left := v_left - v_take;
        exit when v_left = 0;
      end loop;
      if v_cond = 'resellable' then v_restocked := v_qty - v_left; end if;
    end if;

    insert into public.order_return_items (return_id, order_item_id, quantity, condition, restocked_quantity, unit_price)
    values (v_ret, oi.id, v_qty, v_cond, v_restocked, oi.unit_price);
    v_goods := v_goods + v_qty * oi.unit_price;
  end loop;

  -- Value of the return, net of the order discount and including any exclusive tax share.
  v_full := not exists (select 1 from public.order_items where order_id = o.id and returned_quantity < quantity);
  if v_full then
    v_value := o.total - o.returned_total;
  else
    v_value := least(public.money_round(v_goods / nullif(o.subtotal, 0) * (o.total - o.fee_total)), o.total - o.returned_total);
  end if;
  v_value := greatest(coalesce(v_value, 0), 0);
  update public.orders set returned_total = returned_total + v_value where id = o.id;
  update public.order_returns set goods_value = v_value, is_full_return = v_full where id = v_ret;

  select * into pay from public.payments where order_id = o.id order by created_at limit 1 for update;
  if pay.status in ('paid', 'partially_refunded') then
    v_max := least(v_value, pay.amount - coalesce((select sum(amount) from public.refunds
                                                   where order_id = o.id and status <> 'failed'), 0));
    v_max := greatest(v_max, 0);
    if nullif(payload ->> 'refund_amount', '') is not null then
      begin v_refund := public.money_round((payload ->> 'refund_amount')::numeric);
      exception when others then raise exception 'invalid_refund'; end;
      if v_refund < 0 or v_refund > v_max then raise exception 'invalid_refund'; end if;
    else
      v_refund := v_max;
    end if;
    if v_refund > 0 then
      insert into public.refunds (order_id, return_id, amount, method, reason)
      values (o.id, v_ret, v_refund, pay.method, v_ref || ' · ' || v_reason) returning id into v_rid;
    end if;
  elsif pay.status = 'pending' then
    if nullif(payload ->> 'refund_amount', '') is not null and (payload ->> 'refund_amount')::numeric > 0 then
      raise exception 'nothing_to_refund';
    end if;
    if v_full then
      update public.payments set status = 'voided' where id = pay.id;
    else
      update public.payments set amount = greatest(amount - v_value, 0) where id = pay.id;
    end if;
  end if;

  if v_full then
    perform set_config('app.system_status', 'on', true);
    perform set_config('app.status_note', v_ref, true);
    update public.orders set status = coalesce(public.setting('returns') ->> 'status_on_full_return', 'returned') where id = o.id;
    perform set_config('app.system_status', 'off', true);
    perform set_config('app.status_note', '', true);
  end if;

  return jsonb_build_object('return_id', v_ret, 'reference', v_ref, 'value', v_value, 'full_return', v_full,
                            'refund_id', v_rid, 'refund_amount', coalesce(v_refund, 0));
end $$;

-- Close a pending refund once the money has actually moved (cash voucher or gateway refund id).
create function public.complete_refund(p_refund_id uuid, p_status text, p_reference text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare r public.refunds; pay public.payments; v_done numeric;
begin
  perform public.require_access(public.is_staff());
  if p_status not in ('completed', 'failed') then raise exception 'invalid_status'; end if;
  select * into r from public.refunds where id = p_refund_id for update;
  if not found then raise exception 'invalid_refund'; end if;
  if r.status <> 'pending' then raise exception 'refund_closed'; end if;
  update public.refunds
     set status = p_status::public.refund_status, reference = nullif(btrim(coalesce(p_reference, '')), ''),
         processed_by = (select auth.uid()), processed_at = now()
   where id = r.id;
  if p_status = 'completed' then
    select * into pay from public.payments where order_id = r.order_id order by created_at limit 1 for update;
    select coalesce(sum(amount), 0) into v_done from public.refunds where order_id = r.order_id and status = 'completed';
    update public.payments
       set status = case when v_done >= pay.amount then 'refunded' else 'partially_refunded' end::public.payment_status
     where id = pay.id and status in ('paid', 'partially_refunded');
  end if;
end $$;

-- ============ Order JSON (shared by tracking and the customer account) ============
-- Customer-safe view of an order: no internal notes, no staff ids, no gateway payloads.
create function internal.order_public_json(p_order_id uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'reference', o.reference, 'created_at', o.created_at, 'updated_at', o.updated_at,
    'status', o.status, 'status_name_en', s.name_en, 'status_name_ar', s.name_ar,
    'is_final', s.is_final, 'is_cancelled', s.is_cancelled,
    'order_type', o.order_type, 'order_type_name_en', t.name_en, 'order_type_name_ar', t.name_ar,
    'customer_name', o.customer_name,
    'delivery', jsonb_build_object('area', o.delivery_area, 'address', o.delivery_address,
                                   'directions', o.delivery_directions, 'notes', o.notes,
                                   'zone_name_en', z.name_en, 'zone_name_ar', z.name_ar,
                                   'estimated_minutes', z.estimated_minutes),
    'totals', jsonb_build_object('subtotal', o.subtotal, 'discount', o.discount_total, 'fee', o.fee_total,
                                 'tax', o.tax_total, 'total', o.total, 'returned', o.returned_total),
    'tax_inclusive', coalesce((public.setting('tax') ->> 'inclusive')::boolean, true),
    'currency', o.currency, 'scheduled_for', o.scheduled_for, 'delivered_at', o.delivered_at,
    'cancelled_at', o.cancelled_at,
    'payment', (select jsonb_build_object('method', p.method, 'status', p.status)
                  from public.payments p where p.order_id = o.id order by p.created_at limit 1),
    'items', coalesce((select jsonb_agg(jsonb_build_object(
                'name_en', i.product_name_en, 'name_ar', i.product_name_ar,
                'variant_name_en', i.variant_name_en, 'variant_name_ar', i.variant_name_ar,
                'quantity', i.quantity, 'returned_quantity', i.returned_quantity,
                'unit_price', i.unit_price, 'line_total', i.line_total,
                'slug', pr.slug, 'image_path', pr.image_path, 'visual', pr.attributes -> 'visual',
                'options', coalesce((select jsonb_agg(jsonb_build_object('name_en', io.name_en, 'name_ar', io.name_ar))
                                       from public.order_item_options io where io.order_item_id = i.id), '[]'))
              order by i.product_name_en)
              from public.order_items i left join public.products pr on pr.id = i.product_id
             where i.order_id = o.id), '[]'),
    'timeline', coalesce((select jsonb_agg(jsonb_build_object('status', h.status, 'name_en', hs.name_en,
                                                              'name_ar', hs.name_ar, 'at', h.changed_at) order by h.id)
                            from public.order_status_history h join public.order_statuses hs on hs.key = h.status
                           where h.order_id = o.id), '[]'),
    'steps', coalesce((select jsonb_agg(jsonb_build_object('key', st.key, 'name_en', st.name_en, 'name_ar', st.name_ar)
                                        order by st.sort_order)
                         from public.order_statuses st where not st.is_cancelled and not st.set_by_system), '[]'))
  from public.orders o
  join public.order_statuses s on s.key = o.status
  join public.order_types t on t.key = o.order_type
  left join public.delivery_zones z on z.id = o.zone_id
 where o.id = p_order_id
$$;

-- ============ Tracking (service_role; reference AND phone required) ============
-- Only FAILED lookups are counted: genuine customers never lock themselves out, while guessing
-- phones for a reference (per reference) or references in bulk (per IP) is throttled.
create function public.track_order(p_reference text, p_phone text, p_client_ip text default null)
returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_rl  jsonb := coalesce(public.setting('rate_limits'), '{}');
  v_win int   := coalesce((v_rl ->> 'track_window_minutes')::int, 15) * 60;
  v_ref text  := upper(btrim(coalesce(p_reference, '')));
  v_max_ref int := coalesce((v_rl ->> 'track_per_reference')::int, 10);
  v_max_ip  int := (v_rl ->> 'track_per_ip')::int;
  v_id uuid;
begin
  if public.rate_limit_blocked('track_ref', v_ref, v_max_ref, v_win)
     or public.rate_limit_blocked('track_ip', p_client_ip, v_max_ip, v_win) then
    raise exception 'rate_limited';
  end if;
  select id into v_id from public.orders
   where reference = v_ref and customer_phone = public.normalize_phone(p_phone);
  if v_id is null then
    perform public.rate_limit_hit('track_ref', v_ref, v_max_ref + 1, v_win);
    perform public.rate_limit_hit('track_ip', p_client_ip, case when v_max_ip > 0 then v_max_ip + 1 end, v_win);
    return null;
  end if;
  return internal.order_public_json(v_id);
end $$;

-- Signed-in customers: their own orders.
create function public.my_orders() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
           'reference', o.reference, 'created_at', o.created_at, 'status', o.status,
           'status_name_en', s.name_en, 'status_name_ar', s.name_ar, 'total', o.total, 'currency', o.currency,
           'items', (select count(*) from public.order_items i where i.order_id = o.id))
         order by o.created_at desc), '[]')
    from public.orders o join public.order_statuses s on s.key = o.status
   where (select auth.uid()) is not null and o.user_id = (select auth.uid())
$$;

create function public.my_order(p_reference text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select internal.order_public_json(o.id) from public.orders o
   where (select auth.uid()) is not null and o.user_id = (select auth.uid()) and o.reference = upper(btrim(p_reference))
$$;

-- ============ Online payments (server only, after verifying the gateway signature) ============
create function public.settle_payment(p_reference text, p_transaction_ref text, p_status text,
                                      p_amount numeric, p_reason text default null, p_payload jsonb default null)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare pay public.payments; v_order public.orders; v_next text := public.setting('orders') ->> 'status_on_paid';
begin
  if p_status not in ('paid', 'failed') then raise exception 'invalid_status'; end if;
  select p.* into pay from public.payments p join public.orders o on o.id = p.order_id
   where o.reference = upper(btrim(p_reference)) and p.method = 'online'
   order by p.created_at limit 1 for update of p;
  if not found then raise exception 'payment_not_found'; end if;
  if pay.status = 'paid' then return jsonb_build_object('ok', true, 'already', true); end if;
  if p_status = 'paid' and (p_amount is null or abs(p_amount - pay.amount) > 0.0005) then
    raise exception 'amount_mismatch';
  end if;
  update public.payments
     set status = p_status::public.payment_status,
         provider = coalesce(provider, public.setting('payment') ->> 'provider'),
         transaction_ref = p_transaction_ref,
         failure_reason = case when p_status = 'failed' then left(coalesce(p_reason, 'failed'), 200) end,
         provider_payload = p_payload
   where id = pay.id;
  select * into v_order from public.orders where id = pay.order_id;
  -- Paid after the order was cancelled: the money must go back.
  if p_status = 'paid' and pay.status = 'voided' then
    insert into public.refunds (order_id, amount, method, reason) values (pay.order_id, pay.amount, 'online', 'paid after cancellation');
  elsif p_status = 'paid' and v_next is not null
     and exists (select 1 from public.order_statuses where key = v_order.status and is_initial)
     and exists (select 1 from public.order_statuses where key = v_next)
     and public.can_transition(v_order.status, v_next) then
    update public.orders set status = v_next where id = pay.order_id;
  end if;
  return jsonb_build_object('ok', true, 'status', p_status);
end $$;

create function public.reset_failed_payment(p_reference text, p_phone text) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  update public.payments p set status = 'pending', failure_reason = null
    from public.orders o
   where o.id = p.order_id and p.method = 'online' and p.status = 'failed'
     and o.reference = upper(btrim(p_reference))
     and o.customer_phone = public.normalize_phone(p_phone);
  return found;
end $$;

-- ============ Newsletter (server only) ============
create function public.subscribe_newsletter(p_email text, p_locale text default 'ar', p_client_ip text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare e text := lower(btrim(coalesce(p_email, '')));
begin
  if length(e) > 254 or e !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'invalid_email'; end if;
  perform public.rate_limit_hit('newsletter_ip', p_client_ip, 20, 3600);
  insert into public.newsletter_subscribers (email, locale)
  values (e, case when p_locale = 'en' then 'en' else 'ar' end) on conflict do nothing;
  update public.newsletter_subscribers set unsubscribed_at = null where lower(email) = e and unsubscribed_at is not null;
end $$;

create function public.unsubscribe_newsletter(p_token uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  update public.newsletter_subscribers set unsubscribed_at = now() where unsubscribe_token = p_token and unsubscribed_at is null;
  return found;
end $$;

-- ============ Privacy ============
create function public.anonymize_customer(p_customer_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.require_access(public.is_admin());
  perform internal.anonymize_customer(p_customer_id);
end $$;

create function internal.anonymize_customer(p_customer_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.orders
     set customer_name = 'Deleted customer', customer_phone = 'deleted:' || p_customer_id::text, customer_email = null,
         delivery_address = null, delivery_directions = null, notes = null
   where customer_id = p_customer_id;
  update public.customers
     set full_name = 'Deleted customer', phone = 'deleted:' || id::text, email = null, user_id = null
   where id = p_customer_id;
end $$;
