-- Customer accounts, order history, per-variant images and selling by weight.
-- Backward compatible: every changed function accepts the payloads the previous release sends.

-- ============ Schema ============
alter table public.product_variants add column if not exists image_path text;
alter table public.order_items add column if not exists weight_grams int
  check (weight_grams is null or weight_grams between 50 and 20000);
comment on column public.order_items.weight_grams is 'Grams per unit for products sold by weight (unit_price is for this weight).';

-- "250 غرام" / "1.5 كيلو" — used in the line snapshot so every screen shows the weight.
create or replace function internal.weight_label(p_grams int, p_lang text) returns text
language sql immutable set search_path = '' as $$
  select case
    when p_grams is null then null
    when p_grams % 1000 = 0 or p_grams > 1000 then
      trim(trailing '.' from trim(trailing '0' from to_char(p_grams / 1000.0, 'FM99990.000')))
        || case when p_lang = 'ar' then ' كيلو' else ' kg' end
    else p_grams::text || case when p_lang = 'ar' then ' غرام' else ' g' end
  end
$$;
revoke all on function internal.weight_label(int, text) from public;

-- ============ Pricing engine ============
create or replace function internal.price_item(it jsonb, p_max_qty int) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  pr public.products; vr public.product_variants; grp record;
  v_ids uuid[]; v_qty int; v_unit numeric; v_inv uuid; v_opts jsonb; v_w int;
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
  -- Sold by weight: the catalog price is per kilo; the line carries the grams asked for
  -- (a line without grams is one kilo, so carts saved before this change still price the same).
  if coalesce((pr.attributes ->> 'sell_by_weight')::boolean, false) then
    if nullif(it ->> 'weight_grams', '') is null then v_w := 1000;
    elsif (it ->> 'weight_grams') !~ '^[0-9]{1,5}$' then raise exception 'invalid_weight';
    else v_w := (it ->> 'weight_grams')::int;
    end if;
    if v_w not between 50 and 20000 then raise exception 'invalid_weight'; end if;
    v_unit := v_unit * v_w / 1000.0;
  end if;
  v_unit := public.money_round(v_unit);
  v_inv := internal.inventory_for(pr.id, vr.id);

  select coalesce(jsonb_agg(jsonb_build_object('id', o.id, 'group_name_en', g.name_en, 'group_name_ar', g.name_ar,
                                               'name_en', o.name_en, 'name_ar', o.name_ar, 'price_delta', o.price_delta)
                            order by g.sort_order, o.sort_order), '[]')
    into v_opts
    from public.product_options o join public.option_groups g on g.id = o.group_id where o.id = any (v_ids);

  return jsonb_build_object(
    'product_id', pr.id, 'variant_id', vr.id, 'inventory_id', v_inv, 'quantity', v_qty,
    'weight_grams', v_w, 'stock_quantity', case when v_w is null then v_qty else v_qty * v_w / 1000.0 end,
    'unit_price', v_unit, 'line_total', v_unit * v_qty,
    'slug', pr.slug, 'image_path', pr.image_path, 'visual', pr.attributes -> 'visual',
    'name_en', pr.name_en, 'name_ar', pr.name_ar, 'variant_name_en', nullif(concat_ws(' · ', vr.name_en, internal.weight_label(v_w, 'en')), ''),
    'variant_name_ar', nullif(concat_ws(' · ', vr.name_ar, internal.weight_label(v_w, 'ar')), ''),
    'option_ids', to_jsonb(v_ids), 'options', v_opts);
end $$;

create or replace function public.quote_order(payload jsonb) returns jsonb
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
                              to_jsonb(coalesce((inv_need ->> (v_line ->> 'inventory_id'))::numeric, 0) + coalesce(v_line ->> 'stock_quantity', v_line ->> 'quantity')::numeric));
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

create or replace function public.place_order(payload jsonb, p_user_id uuid default null, p_client_ip text default null)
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
                                    variant_name_en, variant_name_ar, unit_price, quantity, weight_grams)
    values (v_order, (v_line ->> 'product_id')::uuid, public.try_uuid(v_line ->> 'variant_id'),
            public.try_uuid(v_line ->> 'inventory_id'), v_line ->> 'name_en', v_line ->> 'name_ar',
            v_line ->> 'variant_name_en', v_line ->> 'variant_name_ar',
            (v_line ->> 'unit_price')::numeric, (v_line ->> 'quantity')::int, (v_line ->> 'weight_grams')::int)
    returning id into v_item;
    if v_line ->> 'inventory_id' is not null then
      perform internal.consume_stock((v_line ->> 'inventory_id')::uuid,
                coalesce(v_line ->> 'stock_quantity', v_line ->> 'quantity')::numeric, 'sale',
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

-- ============ Order JSON ============
create or replace function internal.order_public_json(p_order_id uuid) returns jsonb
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
                'quantity', i.quantity, 'weight_grams', i.weight_grams, 'returned_quantity', i.returned_quantity,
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

-- ============ Catalog ============
create or replace function internal.product_card(p_id uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', p.id, 'slug', p.slug, 'name_en', p.name_en, 'name_ar', p.name_ar,
    'description_en', left(p.description_en, 220), 'description_ar', left(p.description_ar, 220),
    'image_path', p.image_path, 'visual', p.attributes -> 'visual',
    'size_en', p.attributes ->> 'size_en', 'size_ar', p.attributes ->> 'size_ar',
    'sell_by_weight', coalesce((p.attributes ->> 'sell_by_weight')::boolean, false),
    'price', p.base_price + coalesce(dv.price_delta, 0),
    'price_from', p.base_price + coalesce((select min(v.price_delta) from public.product_variants v
                                            where v.product_id = p.id and v.is_available), 0),
    'compare_at_price', p.compare_at_price,
    'has_variants', exists (select 1 from public.product_variants v where v.product_id = p.id),
    'has_options', exists (select 1 from public.option_groups g where g.product_id = p.id),
    'default_variant_id', dv.id,
    'is_featured', p.is_featured, 'is_available', p.is_available, 'created_at', p.created_at,
    'category', jsonb_build_object('slug', c.slug, 'name_en', c.name_en, 'name_ar', c.name_ar),
    'stock', case when p.is_available then internal.stock_state(p.id)
                  else jsonb_build_object('in_stock', false, 'low_stock', false) end)
  from public.products p
  join public.categories c on c.id = p.category_id
  left join lateral (select v.id, v.price_delta from public.product_variants v
                      where v.product_id = p.id and v.is_default and v.is_available limit 1) dv on true
 where p.id = p_id
$$;

create or replace function public.catalog_product(p_slug text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select internal.product_card(p.id) || jsonb_build_object(
    'description_en', p.description_en, 'description_ar', p.description_ar,
    'gallery', to_jsonb(p.gallery), 'attributes', p.attributes, 'sku', p.sku, 'updated_at', p.updated_at,
    'variants', coalesce((select jsonb_agg(jsonb_build_object(
                    'id', v.id, 'name_en', v.name_en, 'name_ar', v.name_ar, 'price', p.base_price + v.price_delta,
                    'is_default', v.is_default, 'image_path', v.image_path,
                    'in_stock', v.is_available and coalesce(internal.sellable_qty(internal.inventory_for(p.id, v.id)) > 0, true))
                  order by v.sort_order, v.name_en) from public.product_variants v where v.product_id = p.id), '[]'),
    'option_groups', coalesce((select jsonb_agg(jsonb_build_object(
                    'id', g.id, 'key', g.key, 'name_en', g.name_en, 'name_ar', g.name_ar,
                    'min_select', g.min_select, 'max_select', g.max_select,
                    'options', coalesce((select jsonb_agg(jsonb_build_object('id', o.id, 'name_en', o.name_en, 'name_ar', o.name_ar,
                                            'price_delta', o.price_delta, 'is_default', o.is_default) order by o.sort_order)
                                         from public.product_options o where o.group_id = g.id and o.is_available), '[]'))
                  order by g.sort_order) from public.option_groups g where g.product_id = p.id), '[]'),
    'related', coalesce((select jsonb_agg(internal.product_card(r.id) order by r.is_featured desc, r.sort_order)
                           from (select r.id, r.is_featured, r.sort_order from public.products r
                                  where r.category_id = p.category_id and r.id <> p.id and r.is_active
                                  order by r.is_featured desc, r.sort_order limit 4) r), '[]'))
  from public.products p join public.categories c on c.id = p.category_id
 where p.slug = p_slug and p.is_active and c.is_active
$$;

-- ============ Customer order history (signed-in customers, own orders, full detail) ============
create or replace function public.my_order_history(p_limit int default 30) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(internal.order_public_json(x.id) order by x.created_at desc), '[]')
    from (select o.id, o.created_at from public.orders o
           where (select auth.uid()) is not null and o.user_id = (select auth.uid())
           order by o.created_at desc
           limit least(greatest(coalesce(p_limit, 30), 1), 100)) x
$$;
revoke execute on function public.my_order_history(int) from public, anon;
grant execute on function public.my_order_history(int) to authenticated;
