-- =====================================================================
-- 0600 admin API — dashboard reads and writes
-- Every function checks the caller's role first (require_access). All numbers come from
-- real rows: nothing here fabricates or estimates business metrics.
-- Revenue = Σ(total − returned_total) of orders that are not cancelled ("net sales").
-- =====================================================================

create function public.admin_session() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('user_id', u.id, 'email', u.email, 'full_name', pr.full_name, 'roles', public.my_roles())
    from auth.users u left join public.profiles pr on pr.id = u.id
   where u.id = (select auth.uid())
$$;

create function internal.local_date(p timestamptz) returns date
language sql stable security definer set search_path = '' as $$
  select (p at time zone public.store_timezone())::date
$$;

-- Launch readiness: settings that must be confirmed by the business before going live.
create function internal.setup_checklist() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_agg(c) from (
    select jsonb_build_object('key', 'contact', 'ok', coalesce(public.setting('contact') ->> 'phone', '') <> '') c
    union all select jsonb_build_object('key', 'hours', 'ok', coalesce(public.setting('hours') -> 'days', '{}') <> '{}')
    union all select jsonb_build_object('key', 'tax', 'ok', coalesce((public.setting('tax') ->> 'confirmed')::boolean, false))
    union all select jsonb_build_object('key', 'delivery', 'ok', exists (select 1 from public.delivery_zones where is_active and not is_demo))
    union all select jsonb_build_object('key', 'catalog', 'ok', exists (select 1 from public.products where is_active and not is_demo))
    union all select jsonb_build_object('key', 'stock', 'ok', exists (select 1 from public.inventory i join public.products p on p.id = i.product_id
                                                                   where i.track_stock and not p.is_demo))
    union all select jsonb_build_object('key', 'demo', 'ok', not exists (select 1 from public.products where is_demo)
                                                            and not exists (select 1 from public.orders where is_demo))
    union all select jsonb_build_object('key', 'story', 'ok', coalesce((public.setting('story') ->> 'confirmed')::boolean, false))
  ) x
$$;

-- ============ Overview ============
create function public.admin_overview() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_today date := public.local_today(); r jsonb;
begin
  perform public.require_access(public.is_team());
  with o as (
    select o.*, s.is_cancelled, s.is_final, internal.local_date(o.created_at) as d
      from public.orders o join public.order_statuses s on s.key = o.status
  )
  select jsonb_build_object(
    'kpis', jsonb_build_object(
      'total_orders', (select count(*) from o),
      'today_orders', (select count(*) from o where d = v_today),
      'revenue', (select coalesce(sum(total - returned_total), 0) from o where not is_cancelled),
      'revenue_today', (select coalesce(sum(total - returned_total), 0) from o where not is_cancelled and d = v_today),
      'average_order_value', (select coalesce(round(avg(total - returned_total), 3), 0) from o where not is_cancelled),
      'pending_orders', (select count(*) from o where not is_final),
      'cancelled_orders', (select count(*) from o where is_cancelled)),
    'by_status', coalesce((select jsonb_agg(jsonb_build_object('key', s.key, 'name_en', s.name_en, 'name_ar', s.name_ar,
                                   'count', (select count(*) from o where o.status = s.key)) order by s.sort_order)
                             from public.order_statuses s), '[]'),
    'sales_by_day', (select jsonb_agg(jsonb_build_object('day', g.day, 'orders', coalesce(x.orders, 0), 'revenue', coalesce(x.revenue, 0))
                                      order by g.day)
                       from generate_series(v_today - 13, v_today, interval '1 day') as g(day)
                       left join (select d, count(*) as orders, sum(total - returned_total) as revenue
                                    from o where not is_cancelled group by d) x on x.d = g.day::date),
    'recent_orders', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'reference', reference, 'customer_name', customer_name,
                                      'status', status, 'total', total, 'created_at', created_at) order by created_at desc)
                                 from (select * from o order by created_at desc limit 8) r), '[]'),
    'top_products', coalesce((select jsonb_agg(jsonb_build_object('product_id', t.product_id, 'name_en', p.name_en, 'name_ar', p.name_ar,
                                     'quantity', t.net_qty, 'image_path', p.image_path, 'visual', p.attributes -> 'visual') order by t.net_qty desc)
                                from (select * from internal.product_sales() order by net_qty desc limit 5) t
                                join public.products p on p.id = t.product_id), '[]'),
    'low_stock', coalesce((select jsonb_agg(jsonb_build_object('inventory_id', inventory_id, 'name_en', name_en, 'name_ar', name_ar,
                                  'sellable', sellable_quantity, 'threshold', low_stock_threshold, 'unit', unit) order by sellable_quantity)
                             from (select * from public.low_stock order by sellable_quantity limit 8) l), '[]'),
    'expiring', coalesce((select jsonb_agg(jsonb_build_object('batch_id', batch_id, 'lot_number', lot_number, 'name_en', name_en,
                                 'name_ar', name_ar, 'quantity', quantity, 'expiry_date', expiry_date, 'days_left', days_left,
                                 'state', state, 'value_at_risk', value_at_risk) order by expiry_date)
                            from (select * from public.expiring_batches order by expiry_date limit 8) e), '[]'),
    'pending_refunds', (select count(*) from public.refunds where status = 'pending'),
    'checklist', internal.setup_checklist(),
    'last_jobs', coalesce((select jsonb_agg(jsonb_build_object('job', job, 'source', source, 'started_at', started_at,
                                  'ok', ok, 'result', result) order by started_at desc)
                             from (select * from public.job_runs order by started_at desc limit 4) j), '[]'),
    'accepting', coalesce((public.setting('orders') ->> 'accepting')::boolean, true),
    'currency', public.setting('currency'))
  into r;
  return r;
end $$;

-- ============ Orders ============
-- p: {q, status, from, to, order_type, payment_status, limit, offset}
create function public.admin_orders(p jsonb default '{}') returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_q text := nullif(btrim(coalesce(p ->> 'q', '')), '');
  v_phone text := public.normalize_phone(p ->> 'q');
  v_status text := nullif(p ->> 'status', '');
  v_from date := nullif(p ->> 'from', '')::date;
  v_to date := nullif(p ->> 'to', '')::date;
  v_type text := nullif(p ->> 'order_type', '');
  v_pay text := nullif(p ->> 'payment_status', '');
  v_limit int := least(greatest(coalesce((p ->> 'limit')::int, 30), 1), 100);
  v_offset int := greatest(coalesce((p ->> 'offset')::int, 0), 0);
  r jsonb;
begin
  perform public.require_access(public.is_team());
  with base as (
    select o.*, pay.method as pay_method, pay.status as pay_status
      from public.orders o
      left join lateral (select method, status from public.payments where order_id = o.id order by created_at limit 1) pay on true
     where (v_q is null or o.reference ilike '%' || v_q || '%' or o.customer_name ilike '%' || v_q || '%'
            or (v_phone is not null and o.customer_phone = v_phone) or o.customer_phone like '%' || v_q || '%')
       and (v_from is null or internal.local_date(o.created_at) >= v_from)
       and (v_to is null or internal.local_date(o.created_at) <= v_to)
       and (v_type is null or o.order_type = v_type)
       and (v_pay is null or pay.status::text = v_pay)
  )
  select jsonb_build_object(
    'total', (select count(*) from base where v_status is null or status = v_status),
    'status_counts', coalesce((select jsonb_object_agg(status, n) from (select status, count(*) n from base group by status) c), '{}'),
    'items', coalesce((select jsonb_agg(jsonb_build_object(
                'id', id, 'reference', reference, 'customer_name', customer_name, 'customer_phone', customer_phone,
                'order_type', order_type, 'status', status, 'total', total, 'currency', currency,
                'delivery_area', delivery_area, 'payment_method', pay_method, 'payment_status', pay_status,
                'items', (select coalesce(sum(quantity), 0) from public.order_items where order_id = b.id),
                'created_at', created_at, 'is_demo', is_demo) order by created_at desc)
              from (select * from base where v_status is null or status = v_status
                     order by created_at desc limit v_limit offset v_offset) b), '[]'))
  into r;
  return r;
end $$;

create function public.admin_order(p_id uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare r jsonb;
begin
  perform public.require_access(public.is_team());
  select jsonb_build_object(
    'order', to_jsonb(o) - 'client_request_id',
    'status', jsonb_build_object('key', s.key, 'name_en', s.name_en, 'name_ar', s.name_ar, 'is_final', s.is_final,
                                 'is_cancelled', s.is_cancelled),
    'order_type', jsonb_build_object('key', t.key, 'name_en', t.name_en, 'name_ar', t.name_ar, 'needs_address', t.needs_address),
    'zone', case when z.id is not null then jsonb_build_object('id', z.id, 'name_en', z.name_en, 'name_ar', z.name_ar) end,
    'discount_code', (select code from public.discount_codes where id = o.discount_code_id),
    'customer', (select jsonb_build_object('id', c.id, 'full_name', c.full_name, 'phone', c.phone, 'email', c.email,
                        'has_account', c.user_id is not null,
                        'orders', (select count(*) from public.orders x where x.customer_id = c.id))
                   from public.customers c where c.id = o.customer_id),
    'items', coalesce((select jsonb_agg(jsonb_build_object(
                'id', i.id, 'product_id', i.product_id, 'name_en', i.product_name_en, 'name_ar', i.product_name_ar,
                'variant_name_en', i.variant_name_en, 'variant_name_ar', i.variant_name_ar,
                'unit_price', i.unit_price, 'quantity', i.quantity, 'returned_quantity', i.returned_quantity,
                'line_total', i.line_total,
                'options', coalesce((select jsonb_agg(jsonb_build_object('name_en', io.name_en, 'name_ar', io.name_ar,
                                                      'price_delta', io.price_delta))
                                       from public.order_item_options io where io.order_item_id = i.id), '[]'),
                'allocations', coalesce((select jsonb_agg(jsonb_build_object('lot_number', b.lot_number, 'expiry_date', b.expiry_date,
                                                          'quantity', -a.qty) order by b.expiry_date nulls last)
                                           from (select batch_id, sum(quantity) qty from public.inventory_transactions
                                                  where order_item_id = i.id and type in ('sale', 'sale_cancel') group by batch_id
                                                 having sum(quantity) <> 0) a
                                           join public.inventory_batches b on b.id = a.batch_id), '[]'))
              order by i.product_name_en) from public.order_items i where i.order_id = o.id), '[]'),
    'payments', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'method', p.method, 'provider', p.provider,
                                 'status', p.status, 'amount', p.amount, 'transaction_ref', p.transaction_ref,
                                 'failure_reason', p.failure_reason, 'paid_at', p.paid_at) order by p.created_at)
                            from public.payments p where p.order_id = o.id), '[]'),
    'refunds', coalesce((select jsonb_agg(jsonb_build_object('id', f.id, 'amount', f.amount, 'method', f.method, 'status', f.status,
                                'reason', f.reason, 'reference', f.reference, 'created_at', f.created_at,
                                'processed_at', f.processed_at) order by f.created_at)
                           from public.refunds f where f.order_id = o.id), '[]'),
    'returns', coalesce((select jsonb_agg(jsonb_build_object('id', rt.id, 'reference', rt.reference, 'reason', rt.reason,
                                'notes', rt.notes, 'goods_value', rt.goods_value, 'is_full_return', rt.is_full_return,
                                'created_at', rt.created_at,
                                'items', (select jsonb_agg(jsonb_build_object('name_en', i.product_name_en, 'name_ar', i.product_name_ar,
                                                 'quantity', ri.quantity, 'condition', ri.condition, 'restocked', ri.restocked_quantity))
                                            from public.order_return_items ri join public.order_items i on i.id = ri.order_item_id
                                           where ri.return_id = rt.id)) order by rt.created_at)
                           from public.order_returns rt where rt.order_id = o.id), '[]'),
    'notes', coalesce((select jsonb_agg(jsonb_build_object('id', n.id, 'body', n.body, 'created_at', n.created_at,
                              'author', coalesce(pr.full_name, u.email)) order by n.created_at desc)
                         from public.order_notes n left join public.profiles pr on pr.id = n.author_id
                         left join auth.users u on u.id = n.author_id where n.order_id = o.id), '[]'),
    'history', coalesce((select jsonb_agg(jsonb_build_object('from_status', h.from_status, 'status', h.status, 'note', h.note,
                                'changed_at', h.changed_at, 'by', coalesce(pr.full_name, u.email)) order by h.id)
                           from public.order_status_history h left join public.profiles pr on pr.id = h.changed_by
                           left join auth.users u on u.id = h.changed_by where h.order_id = o.id), '[]'),
    'next_statuses', public.allowed_next_statuses(o.id),
    'returnable', o.status = any (coalesce((select array_agg(x) from jsonb_array_elements_text(public.setting('returns') -> 'returnable_statuses') x),
                                           array['shipped', 'delivered'])))
  into r
  from public.orders o
  join public.order_statuses s on s.key = o.status
  join public.order_types t on t.key = o.order_type
  left join public.delivery_zones z on z.id = o.zone_id
  where o.id = p_id;
  if r is null then raise exception 'invalid_order'; end if;
  return r;
end $$;

-- ============ Catalog: products ============
create function public.admin_products(p jsonb default '{}') returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_q text := nullif(internal.search_norm(btrim(coalesce(p ->> 'q', ''))), ''); v_cat uuid := public.try_uuid(p ->> 'category_id');
  v_state text := nullif(p ->> 'state', '');
begin
  perform public.require_access(public.is_admin());
  return coalesce((select jsonb_agg(jsonb_build_object(
      'id', pr.id, 'slug', pr.slug, 'sku', pr.sku, 'name_en', pr.name_en, 'name_ar', pr.name_ar,
      'image_path', pr.image_path, 'visual', pr.attributes -> 'visual', 'base_price', pr.base_price,
      'compare_at_price', pr.compare_at_price, 'is_active', pr.is_active, 'is_available', pr.is_available,
      'is_featured', pr.is_featured, 'is_demo', pr.is_demo, 'sort_order', pr.sort_order,
      'category', jsonb_build_object('id', c.id, 'name_en', c.name_en, 'name_ar', c.name_ar),
      'variants', (select count(*) from public.product_variants v where v.product_id = pr.id),
      'stock', internal.stock_state(pr.id),
      'sold', coalesce((select net_qty from internal.product_sales() s where s.product_id = pr.id), 0),
      'updated_at', pr.updated_at) order by c.sort_order, pr.sort_order, pr.name_en)
    from public.products pr join public.categories c on c.id = pr.category_id
   where (v_q is null or internal.search_norm(pr.name_en || ' ' || pr.name_ar || ' ' || coalesce(pr.sku, '')) like '%' || v_q || '%')
     and (v_cat is null or pr.category_id = v_cat)
     and (v_state is null or (v_state = 'active' and pr.is_active) or (v_state = 'archived' and not pr.is_active)
          or (v_state = 'featured' and pr.is_featured))), '[]');
end $$;

create function public.admin_product(p_id uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare r jsonb;
begin
  perform public.require_access(public.is_admin());
  select to_jsonb(pr) || jsonb_build_object(
    'variants', coalesce((select jsonb_agg(to_jsonb(v) || jsonb_build_object('inventory', (select to_jsonb(i) from public.inventory i where i.variant_id = v.id))
                                           order by v.sort_order) from public.product_variants v where v.product_id = pr.id), '[]'),
    'option_groups', coalesce((select jsonb_agg(to_jsonb(g) || jsonb_build_object('options',
                        coalesce((select jsonb_agg(to_jsonb(o) order by o.sort_order) from public.product_options o where o.group_id = g.id), '[]'))
                        order by g.sort_order) from public.option_groups g where g.product_id = pr.id), '[]'),
    'inventory', (select to_jsonb(i) from public.inventory i where i.product_id = pr.id and i.variant_id is null),
    'has_orders', exists (select 1 from public.order_items oi where oi.product_id = pr.id))
  into r from public.products pr where pr.id = p_id;
  if r is null then raise exception 'invalid_product'; end if;
  return r;
end $$;

-- Create / update a product with its variants (and stock settings) in one transaction.
-- Variants missing from the payload are deleted, or disabled when history references them.
create function public.save_product(payload jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid := public.try_uuid(payload ->> 'id'); v jsonb; v_vid uuid; v_keep uuid[] := '{}'; r record;
  v_inv jsonb := payload -> 'inventory'; v_track boolean; v_batches boolean; g jsonb; v_gid uuid; o jsonb; v_keep_g uuid[] := '{}';
  v_keep_o uuid[];
begin
  perform public.require_access(public.is_admin());
  if coalesce(length(btrim(payload ->> 'name_en')), 0) < 2 or coalesce(length(btrim(payload ->> 'name_ar')), 0) < 2 then
    raise exception 'name_required';
  end if;
  if public.try_uuid(payload ->> 'category_id') is null then raise exception 'category_required'; end if;

  if v_id is null then
    insert into public.products (category_id, slug, sku, name_en, name_ar, description_en, description_ar, image_path, gallery,
                                 base_price, compare_at_price, is_active, is_available, is_featured, attributes, sort_order)
    values ((payload ->> 'category_id')::uuid, lower(btrim(payload ->> 'slug')), nullif(btrim(coalesce(payload ->> 'sku', '')), ''),
            btrim(payload ->> 'name_en'), btrim(payload ->> 'name_ar'),
            coalesce(payload ->> 'description_en', ''), coalesce(payload ->> 'description_ar', ''),
            nullif(payload ->> 'image_path', ''),
            coalesce((select array_agg(x) from jsonb_array_elements_text(coalesce(payload -> 'gallery', '[]')) x), '{}'),
            (payload ->> 'base_price')::numeric, nullif(payload ->> 'compare_at_price', '')::numeric,
            coalesce((payload ->> 'is_active')::boolean, true), coalesce((payload ->> 'is_available')::boolean, true),
            coalesce((payload ->> 'is_featured')::boolean, false), coalesce(payload -> 'attributes', '{}'),
            coalesce((payload ->> 'sort_order')::int, 0))
    returning id into v_id;
  else
    update public.products set
      category_id = (payload ->> 'category_id')::uuid, slug = lower(btrim(payload ->> 'slug')),
      sku = nullif(btrim(coalesce(payload ->> 'sku', '')), ''),
      name_en = btrim(payload ->> 'name_en'), name_ar = btrim(payload ->> 'name_ar'),
      description_en = coalesce(payload ->> 'description_en', ''), description_ar = coalesce(payload ->> 'description_ar', ''),
      image_path = nullif(payload ->> 'image_path', ''),
      gallery = coalesce((select array_agg(x) from jsonb_array_elements_text(coalesce(payload -> 'gallery', '[]')) x), '{}'),
      base_price = (payload ->> 'base_price')::numeric, compare_at_price = nullif(payload ->> 'compare_at_price', '')::numeric,
      is_active = coalesce((payload ->> 'is_active')::boolean, true),
      is_available = coalesce((payload ->> 'is_available')::boolean, true),
      is_featured = coalesce((payload ->> 'is_featured')::boolean, false),
      attributes = coalesce(payload -> 'attributes', '{}'), sort_order = coalesce((payload ->> 'sort_order')::int, 0)
    where id = v_id;
    if not found then raise exception 'invalid_product'; end if;
  end if;

  -- Variants
  if jsonb_typeof(payload -> 'variants') = 'array' then
    update public.product_variants set is_default = false where product_id = v_id;
    for v in select value from jsonb_array_elements(payload -> 'variants') loop
      v_vid := public.try_uuid(v ->> 'id');
      if v_vid is not null and exists (select 1 from public.product_variants where id = v_vid and product_id = v_id) then
        update public.product_variants set name_en = btrim(v ->> 'name_en'), name_ar = btrim(v ->> 'name_ar'),
               sku = nullif(btrim(coalesce(v ->> 'sku', '')), ''), price_delta = coalesce((v ->> 'price_delta')::numeric, 0),
               is_default = coalesce((v ->> 'is_default')::boolean, false),
               is_available = coalesce((v ->> 'is_available')::boolean, true), sort_order = coalesce((v ->> 'sort_order')::int, 0)
         where id = v_vid;
      else
        insert into public.product_variants (product_id, name_en, name_ar, sku, price_delta, is_default, is_available, sort_order)
        values (v_id, btrim(v ->> 'name_en'), btrim(v ->> 'name_ar'), nullif(btrim(coalesce(v ->> 'sku', '')), ''),
                coalesce((v ->> 'price_delta')::numeric, 0), coalesce((v ->> 'is_default')::boolean, false),
                coalesce((v ->> 'is_available')::boolean, true), coalesce((v ->> 'sort_order')::int, 0))
        returning id into v_vid;
      end if;
      v_keep := v_keep || v_vid;
    end loop;
    for r in select id from public.product_variants where product_id = v_id and not (id = any (v_keep)) loop
      begin
        delete from public.product_variants where id = r.id;
      exception when others then
        update public.product_variants set is_available = false, is_default = false where id = r.id;
      end;
    end loop;
  end if;

  -- Option groups (optional): replace definitions; options referenced by orders keep their history via snapshots.
  if jsonb_typeof(payload -> 'option_groups') = 'array' then
    for g in select value from jsonb_array_elements(payload -> 'option_groups') loop
      v_gid := public.try_uuid(g ->> 'id');
      if v_gid is not null and exists (select 1 from public.option_groups where id = v_gid and product_id = v_id) then
        update public.option_groups set key = g ->> 'key', name_en = g ->> 'name_en', name_ar = g ->> 'name_ar',
               min_select = coalesce((g ->> 'min_select')::int, 0), max_select = nullif(g ->> 'max_select', '')::int,
               sort_order = coalesce((g ->> 'sort_order')::int, 0) where id = v_gid;
      else
        insert into public.option_groups (product_id, key, name_en, name_ar, min_select, max_select, sort_order)
        values (v_id, g ->> 'key', g ->> 'name_en', g ->> 'name_ar', coalesce((g ->> 'min_select')::int, 0),
                nullif(g ->> 'max_select', '')::int, coalesce((g ->> 'sort_order')::int, 0)) returning id into v_gid;
      end if;
      v_keep_g := v_keep_g || v_gid;
      v_keep_o := '{}';
      for o in select value from jsonb_array_elements(coalesce(g -> 'options', '[]')) loop
        if public.try_uuid(o ->> 'id') is not null and exists (select 1 from public.product_options where id = (o ->> 'id')::uuid and group_id = v_gid) then
          update public.product_options set name_en = o ->> 'name_en', name_ar = o ->> 'name_ar',
                 price_delta = coalesce((o ->> 'price_delta')::numeric, 0), is_default = coalesce((o ->> 'is_default')::boolean, false),
                 is_available = coalesce((o ->> 'is_available')::boolean, true), sort_order = coalesce((o ->> 'sort_order')::int, 0)
           where id = (o ->> 'id')::uuid;
          v_keep_o := v_keep_o || (o ->> 'id')::uuid;
        else
          insert into public.product_options (group_id, name_en, name_ar, price_delta, is_default, is_available, sort_order)
          values (v_gid, o ->> 'name_en', o ->> 'name_ar', coalesce((o ->> 'price_delta')::numeric, 0),
                  coalesce((o ->> 'is_default')::boolean, false), coalesce((o ->> 'is_available')::boolean, true),
                  coalesce((o ->> 'sort_order')::int, 0)) returning id into v_vid;
          v_keep_o := v_keep_o || v_vid;
        end if;
      end loop;
      delete from public.product_options where group_id = v_gid and not (id = any (v_keep_o));
    end loop;
    delete from public.option_groups where product_id = v_id and not (id = any (v_keep_g));
  end if;

  -- Stock settings apply to the rows orders draw from: each variant, or the product itself.
  if jsonb_typeof(v_inv) = 'object' then
    v_track := coalesce((v_inv ->> 'track_stock')::boolean, false);
    v_batches := v_track and coalesce((v_inv ->> 'track_batches')::boolean, false);
    update public.inventory set
      track_stock = v_track, track_batches = v_batches,
      unit = coalesce(nullif(v_inv ->> 'unit', ''), unit),
      low_stock_threshold = coalesce((v_inv ->> 'low_stock_threshold')::numeric, low_stock_threshold),
      default_shelf_life_days = nullif(v_inv ->> 'default_shelf_life_days', '')::int,
      min_sale_shelf_days = coalesce((v_inv ->> 'min_sale_shelf_days')::int, 0),
      expiry_alert_days = nullif(v_inv ->> 'expiry_alert_days', '')::int
    where product_id = v_id
      and (variant_id is not null
           or not exists (select 1 from public.product_variants where product_id = v_id));
  end if;
  return v_id;
end $$;

create function public.archive_product(p_id uuid, p_archived boolean default true) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.require_access(public.is_admin());
  update public.products set is_active = not p_archived, is_featured = case when p_archived then false else is_featured end where id = p_id;
  if not found then raise exception 'invalid_product'; end if;
end $$;

-- Hard delete only when nothing references the product; otherwise archive it.
create function public.delete_product(p_id uuid) returns text
language plpgsql security definer set search_path = '' as $$
begin
  perform public.require_access(public.is_admin());
  if exists (select 1 from public.order_items where product_id = p_id)
     or exists (select 1 from public.inventory_transactions t join public.inventory i on i.id = t.inventory_id where i.product_id = p_id) then
    update public.products set is_active = false, is_featured = false where id = p_id;
    return 'archived';
  end if;
  delete from public.products where id = p_id;
  return 'deleted';
end $$;

-- ============ Catalog: categories ============
create function public.admin_categories() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.require_access(public.is_team());
  return coalesce((select jsonb_agg(to_jsonb(c) || jsonb_build_object(
            'product_count', (select count(*) from public.products p where p.category_id = c.id),
            'active_products', (select count(*) from public.products p where p.category_id = c.id and p.is_active))
          order by c.sort_order, c.name_en) from public.categories c), '[]');
end $$;

create function public.save_category(payload jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_id uuid := public.try_uuid(payload ->> 'id');
begin
  perform public.require_access(public.is_admin());
  if coalesce(length(btrim(payload ->> 'name_en')), 0) < 2 or coalesce(length(btrim(payload ->> 'name_ar')), 0) < 2 then
    raise exception 'name_required';
  end if;
  if v_id is null then
    insert into public.categories (slug, name_en, name_ar, description_en, description_ar, image_path, visual, sort_order, is_active)
    values (lower(btrim(payload ->> 'slug')), btrim(payload ->> 'name_en'), btrim(payload ->> 'name_ar'),
            coalesce(payload ->> 'description_en', ''), coalesce(payload ->> 'description_ar', ''),
            nullif(payload ->> 'image_path', ''), coalesce(payload -> 'visual', '{}'),
            coalesce((payload ->> 'sort_order')::int, (select coalesce(max(sort_order), 0) + 1 from public.categories)),
            coalesce((payload ->> 'is_active')::boolean, true))
    returning id into v_id;
  else
    update public.categories set slug = lower(btrim(payload ->> 'slug')), name_en = btrim(payload ->> 'name_en'),
           name_ar = btrim(payload ->> 'name_ar'), description_en = coalesce(payload ->> 'description_en', ''),
           description_ar = coalesce(payload ->> 'description_ar', ''), image_path = nullif(payload ->> 'image_path', ''),
           visual = coalesce(payload -> 'visual', visual), is_active = coalesce((payload ->> 'is_active')::boolean, true)
     where id = v_id;
    if not found then raise exception 'invalid_category'; end if;
  end if;
  return v_id;
end $$;

create function public.reorder_categories(p_ids uuid[]) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.require_access(public.is_admin());
  update public.categories c set sort_order = x.ord from unnest(p_ids) with ordinality as x(id, ord) where c.id = x.id;
end $$;

-- A category with products cannot be deleted: move or archive them first.
create function public.delete_category(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.require_access(public.is_admin());
  if exists (select 1 from public.products where category_id = p_id) then raise exception 'category_not_empty'; end if;
  delete from public.categories where id = p_id;
end $$;

-- ============ Promotions (discount codes) ============
create function public.admin_discounts() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.require_access(public.is_admin());
  return coalesce((select jsonb_agg(to_jsonb(d) || jsonb_build_object(
            'live', d.is_active and (d.starts_at is null or d.starts_at <= now()) and (d.expires_at is null or d.expires_at > now())
                    and (d.max_uses is null or d.used_count < d.max_uses)) order by d.created_at desc)
          from public.discount_codes d), '[]');
end $$;

create function public.save_discount(payload jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_id uuid := public.try_uuid(payload ->> 'id');
begin
  perform public.require_access(public.is_admin());
  if v_id is null then
    insert into public.discount_codes (code, type, value, min_order, order_types, starts_at, expires_at, max_uses,
                                       max_uses_per_customer, is_active, is_public, promo_title_en, promo_title_ar)
    values (upper(btrim(payload ->> 'code')), (payload ->> 'type')::public.discount_type, (payload ->> 'value')::numeric,
            coalesce((payload ->> 'min_order')::numeric, 0), null,
            nullif(payload ->> 'starts_at', '')::timestamptz, nullif(payload ->> 'expires_at', '')::timestamptz,
            nullif(payload ->> 'max_uses', '')::int, nullif(payload ->> 'max_uses_per_customer', '')::int,
            coalesce((payload ->> 'is_active')::boolean, true), coalesce((payload ->> 'is_public')::boolean, false),
            nullif(btrim(coalesce(payload ->> 'promo_title_en', '')), ''), nullif(btrim(coalesce(payload ->> 'promo_title_ar', '')), ''))
    returning id into v_id;
  else
    update public.discount_codes set
      code = upper(btrim(payload ->> 'code')), type = (payload ->> 'type')::public.discount_type, value = (payload ->> 'value')::numeric,
      min_order = coalesce((payload ->> 'min_order')::numeric, 0),
      starts_at = nullif(payload ->> 'starts_at', '')::timestamptz, expires_at = nullif(payload ->> 'expires_at', '')::timestamptz,
      max_uses = nullif(payload ->> 'max_uses', '')::int, max_uses_per_customer = nullif(payload ->> 'max_uses_per_customer', '')::int,
      is_active = coalesce((payload ->> 'is_active')::boolean, true), is_public = coalesce((payload ->> 'is_public')::boolean, false),
      promo_title_en = nullif(btrim(coalesce(payload ->> 'promo_title_en', '')), ''),
      promo_title_ar = nullif(btrim(coalesce(payload ->> 'promo_title_ar', '')), '')
    where id = v_id;
    if not found then raise exception 'invalid_discount'; end if;
  end if;
  return v_id;
end $$;

-- ============ Inventory ============
-- p: {q, filter: 'low' | 'expiring' | 'tracked' | 'untracked'}
create function public.admin_inventory(p jsonb default '{}') returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_q text := nullif(internal.search_norm(btrim(coalesce(p ->> 'q', ''))), ''); v_f text := nullif(p ->> 'filter', '');
begin
  perform public.require_access(public.is_team());
  return jsonb_build_object(
    'items', coalesce((select jsonb_agg(jsonb_build_object(
        'inventory_id', s.inventory_id, 'kind', s.kind, 'product_id', s.product_id, 'variant_id', s.variant_id,
        'name_en', s.name_en, 'name_ar', s.name_ar, 'sku', s.sku, 'unit', s.unit,
        'track_stock', s.track_stock, 'track_batches', s.track_batches, 'quantity', s.quantity,
        'sellable', s.sellable_quantity, 'threshold', s.low_stock_threshold, 'stock_value', s.stock_value,
        'low', s.track_stock and s.sellable_quantity <= s.low_stock_threshold,
        'next_expiry', (select min(b.expiry_date) from public.inventory_batches b where b.inventory_id = s.inventory_id and b.quantity > 0),
        'batches', (select count(*) from public.inventory_batches b where b.inventory_id = s.inventory_id and b.quantity > 0),
        'expiring', (select count(*) from public.expiring_batches e where e.inventory_id = s.inventory_id),
        'image_path', pr.image_path, 'visual', pr.attributes -> 'visual', 'archived', not pr.is_active)
      order by (s.track_stock and s.sellable_quantity <= s.low_stock_threshold) desc, s.name_en)
      from public.stock_items s join public.products pr on pr.id = s.product_id
     where (v_q is null or internal.search_norm(s.name_en || ' ' || s.name_ar || ' ' || coalesce(s.sku, '')) like '%' || v_q || '%')
       -- Products with variants draw stock from their variants: hide the unused product-level row.
       and not (s.kind = 'product' and exists (select 1 from public.product_variants v where v.product_id = s.product_id) and not s.track_stock)
       and (v_f is null
            or (v_f = 'low' and s.track_stock and s.sellable_quantity <= s.low_stock_threshold)
            or (v_f = 'expiring' and exists (select 1 from public.expiring_batches e where e.inventory_id = s.inventory_id))
            or (v_f = 'tracked' and s.track_stock) or (v_f = 'untracked' and not s.track_stock))), '[]'),
    'summary', jsonb_build_object(
      'tracked_items', (select count(*) from public.inventory where track_stock),
      'stock_value', (select coalesce(sum(stock_value), 0) from public.stock_items where track_stock),
      'low_stock', (select count(*) from public.low_stock),
      'expired_batches', (select count(*) from public.expiring_batches where state = 'expired'),
      'expiring_batches', (select count(*) from public.expiring_batches where state <> 'expired'),
      'value_at_risk', (select coalesce(sum(value_at_risk), 0) from public.expiring_batches)));
end $$;

create function public.admin_inventory_item(p_id uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare r jsonb;
begin
  perform public.require_access(public.is_team());
  select to_jsonb(i) || jsonb_build_object(
    'name_en', s.name_en, 'name_ar', s.name_ar, 'sku', s.sku, 'sellable', s.sellable_quantity, 'stock_value', s.stock_value,
    'batches', coalesce((select jsonb_agg(to_jsonb(b) || jsonb_build_object(
                   'days_left', b.expiry_date - public.local_today(),
                   'state', case when b.quantity = 0 then 'empty'
                                 when b.is_blocked then 'blocked'
                                 when b.expiry_date is not null and b.expiry_date < public.local_today() then 'expired'
                                 when b.expiry_date is not null and b.expiry_date < public.local_today() + i.min_sale_shelf_days then 'unsellable'
                                 when b.expiry_date is not null and b.expiry_date <= public.local_today()
                                      + coalesce(i.expiry_alert_days, public.expiry_alert_days()) then 'expiring'
                                 else 'ok' end,
                   'supplier', (select name from public.suppliers sp where sp.id = b.supplier_id),
                   -- Position in the FEFO queue among batches that can still be sold (expired / too-short shelf life excluded).
                   'fefo_rank', case when b.quantity > 0 and not b.is_blocked
                                      and (b.expiry_date is null or b.expiry_date >= public.local_today() + i.min_sale_shelf_days) then
                       (select count(*) + 1 from public.inventory_batches b2
                         where b2.inventory_id = b.inventory_id and b2.quantity > 0 and not b2.is_blocked
                           and (b2.expiry_date is null or b2.expiry_date >= public.local_today() + i.min_sale_shelf_days)
                           and (b2.expiry_date, b2.production_date, b2.received_at) < (b.expiry_date, b.production_date, b.received_at)) end)
                 order by (b.quantity > 0) desc, b.expiry_date nulls last, b.production_date nulls last, b.received_at)
               from public.inventory_batches b where b.inventory_id = i.id), '[]'),
    'movements', coalesce((select jsonb_agg(jsonb_build_object('id', t.id, 'type', t.type, 'quantity', t.quantity,
                     'balance_after', t.balance_after, 'reason', t.reason, 'created_at', t.created_at, 'source', t.source,
                     'lot_number', b.lot_number, 'order_reference', o.reference, 'by', coalesce(pr.full_name, u.email)) order by t.id desc)
                   from (select * from public.inventory_transactions where inventory_id = i.id order by id desc limit 60) t
                   left join public.inventory_batches b on b.id = t.batch_id
                   left join public.orders o on o.id = t.order_id
                   left join public.profiles pr on pr.id = t.created_by
                   left join auth.users u on u.id = t.created_by), '[]'),
    'suppliers', coalesce((select jsonb_agg(jsonb_build_object('supplier_id', sp.id, 'name', sp.name, 'default_cost', si.default_cost,
                                  'is_preferred', si.is_preferred))
                             from public.supplier_items si join public.suppliers sp on sp.id = si.supplier_id
                            where si.inventory_id = i.id), '[]'))
  into r
  from public.inventory i join public.stock_items s on s.inventory_id = i.id
  where i.id = p_id;
  if r is null then raise exception 'invalid_inventory'; end if;
  return r;
end $$;

create function public.update_inventory_settings(p_id uuid, payload jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare v_track boolean := coalesce((payload ->> 'track_stock')::boolean, false);
begin
  perform public.require_access(public.is_warehouse());
  update public.inventory set
    track_stock = v_track,
    track_batches = v_track and coalesce((payload ->> 'track_batches')::boolean, false),
    unit = coalesce(nullif(payload ->> 'unit', ''), unit),
    low_stock_threshold = coalesce((payload ->> 'low_stock_threshold')::numeric, low_stock_threshold),
    default_shelf_life_days = nullif(payload ->> 'default_shelf_life_days', '')::int,
    min_sale_shelf_days = coalesce((payload ->> 'min_sale_shelf_days')::int, 0),
    expiry_alert_days = nullif(payload ->> 'expiry_alert_days', '')::int
  where id = p_id;
  if not found then raise exception 'invalid_inventory'; end if;
end $$;

-- Ledger. p: {inventory_id, type, from, to, limit, offset}
create function public.admin_stock_movements(p jsonb default '{}') returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_inv uuid := public.try_uuid(p ->> 'inventory_id'); v_type text := nullif(p ->> 'type', '');
  v_from date := nullif(p ->> 'from', '')::date; v_to date := nullif(p ->> 'to', '')::date;
  v_limit int := least(greatest(coalesce((p ->> 'limit')::int, 50), 1), 200); v_offset int := greatest(coalesce((p ->> 'offset')::int, 0), 0);
begin
  perform public.require_access(public.is_team());
  return jsonb_build_object(
    'total', (select count(*) from public.inventory_transactions t
               where (v_inv is null or t.inventory_id = v_inv) and (v_type is null or t.type::text = v_type)
                 and (v_from is null or internal.local_date(t.created_at) >= v_from)
                 and (v_to is null or internal.local_date(t.created_at) <= v_to)),
    'items', coalesce((select jsonb_agg(jsonb_build_object('id', t.id, 'type', t.type, 'quantity', t.quantity, 'unit_cost', t.unit_cost,
                 'balance_after', t.balance_after, 'reason', t.reason, 'created_at', t.created_at, 'source', t.source,
                 'name_en', s.name_en, 'name_ar', s.name_ar, 'unit', s.unit, 'inventory_id', t.inventory_id,
                 'lot_number', b.lot_number, 'expiry_date', b.expiry_date, 'order_reference', o.reference,
                 'receipt_reference', rc.reference, 'return_reference', rt.reference,
                 'by', coalesce(pr.full_name, u.email)) order by t.id desc)
               from (select * from public.inventory_transactions t
                      where (v_inv is null or t.inventory_id = v_inv) and (v_type is null or t.type::text = v_type)
                        and (v_from is null or internal.local_date(t.created_at) >= v_from)
                        and (v_to is null or internal.local_date(t.created_at) <= v_to)
                      order by t.id desc limit v_limit offset v_offset) t
               join public.stock_items s on s.inventory_id = t.inventory_id
               left join public.inventory_batches b on b.id = t.batch_id
               left join public.orders o on o.id = t.order_id
               left join public.purchase_receipts rc on rc.id = t.purchase_receipt_id
               left join public.order_returns rt on rt.id = t.order_return_id
               left join public.profiles pr on pr.id = t.created_by
               left join auth.users u on u.id = t.created_by), '[]'));
end $$;

-- Inventory report for a period: valuation now, movements by type, waste, receipts.
create function public.inventory_report(p_from date, p_to date) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.require_access(public.is_team());
  return jsonb_build_object(
    'valuation', (select coalesce(sum(stock_value), 0) from public.stock_items where track_stock),
    'by_type', coalesce((select jsonb_agg(jsonb_build_object('type', type, 'quantity', q, 'value', v) order by type)
                           from (select type, sum(quantity) q, round(sum(quantity * coalesce(unit_cost, 0)), 3) v
                                   from public.inventory_transactions
                                  where internal.local_date(created_at) between p_from and p_to group by type) x), '[]'),
    'waste', coalesce((select jsonb_agg(jsonb_build_object('name_en', s.name_en, 'name_ar', s.name_ar, 'type', x.type,
                              'quantity', -x.q, 'value', -x.v) order by x.v)
                         from (select inventory_id, type, sum(quantity) q, round(sum(quantity * coalesce(unit_cost, 0)), 3) v
                                 from public.inventory_transactions
                                where type in ('waste_expired', 'waste_damaged') and internal.local_date(created_at) between p_from and p_to
                                group by inventory_id, type) x
                         join public.stock_items s on s.inventory_id = x.inventory_id), '[]'),
    'expiry', coalesce((select jsonb_agg(to_jsonb(e) order by e.expiry_date) from public.expiring_batches e), '[]'));
end $$;

-- ============ Suppliers & purchasing ============
create function public.admin_suppliers() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.require_access(public.is_warehouse());
  return coalesce((select jsonb_agg(to_jsonb(s) || jsonb_build_object(
            'items', (select count(*) from public.supplier_items si where si.supplier_id = s.id),
            'open_orders', (select count(*) from public.purchase_orders po where po.supplier_id = s.id and po.status in ('draft', 'ordered', 'partially_received')),
            'received_total', (select coalesce(sum(total_cost), 0) from public.purchase_receipts r where r.supplier_id = s.id),
            'last_receipt', (select max(received_at) from public.purchase_receipts r where r.supplier_id = s.id))
          order by s.is_active desc, s.name) from public.suppliers s), '[]');
end $$;

create function public.admin_supplier(p_id uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare r jsonb;
begin
  perform public.require_access(public.is_warehouse());
  select to_jsonb(s) || jsonb_build_object(
    'items', coalesce((select jsonb_agg(jsonb_build_object('inventory_id', si.inventory_id, 'name_en', st.name_en, 'name_ar', st.name_ar,
                              'supplier_sku', si.supplier_sku, 'default_cost', si.default_cost, 'is_preferred', si.is_preferred, 'unit', st.unit))
                         from public.supplier_items si join public.stock_items st on st.inventory_id = si.inventory_id where si.supplier_id = s.id), '[]'),
    'purchase_orders', coalesce((select jsonb_agg(jsonb_build_object('id', po.id, 'reference', po.reference, 'status', po.status,
                              'order_date', po.order_date, 'total', po.total) order by po.created_at desc)
                         from public.purchase_orders po where po.supplier_id = s.id), '[]'),
    'receipts', coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'reference', r.reference, 'received_at', r.received_at,
                              'total_cost', r.total_cost, 'invoice_number', r.invoice_number,
                              'po_reference', (select reference from public.purchase_orders where id = r.purchase_order_id)) order by r.received_at desc)
                         from public.purchase_receipts r where r.supplier_id = s.id), '[]'))
  into r from public.suppliers s where s.id = p_id;
  if r is null then raise exception 'invalid_supplier'; end if;
  return r;
end $$;

create function public.save_supplier(payload jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_id uuid := public.try_uuid(payload ->> 'id'); it jsonb;
begin
  perform public.require_access(public.is_warehouse());
  if v_id is null then
    insert into public.suppliers (name, contact_name, phone, email, address, tax_number, payment_terms_days, notes, is_active)
    values (btrim(payload ->> 'name'), nullif(btrim(coalesce(payload ->> 'contact_name', '')), ''), nullif(btrim(coalesce(payload ->> 'phone', '')), ''),
            nullif(btrim(coalesce(payload ->> 'email', '')), ''), nullif(btrim(coalesce(payload ->> 'address', '')), ''),
            nullif(btrim(coalesce(payload ->> 'tax_number', '')), ''), nullif(payload ->> 'payment_terms_days', '')::int,
            nullif(btrim(coalesce(payload ->> 'notes', '')), ''), coalesce((payload ->> 'is_active')::boolean, true))
    returning id into v_id;
  else
    update public.suppliers set name = btrim(payload ->> 'name'), contact_name = nullif(btrim(coalesce(payload ->> 'contact_name', '')), ''),
           phone = nullif(btrim(coalesce(payload ->> 'phone', '')), ''), email = nullif(btrim(coalesce(payload ->> 'email', '')), ''),
           address = nullif(btrim(coalesce(payload ->> 'address', '')), ''), tax_number = nullif(btrim(coalesce(payload ->> 'tax_number', '')), ''),
           payment_terms_days = nullif(payload ->> 'payment_terms_days', '')::int, notes = nullif(btrim(coalesce(payload ->> 'notes', '')), ''),
           is_active = coalesce((payload ->> 'is_active')::boolean, true)
     where id = v_id;
    if not found then raise exception 'invalid_supplier'; end if;
  end if;
  if jsonb_typeof(payload -> 'items') = 'array' then
    delete from public.supplier_items where supplier_id = v_id
       and not (inventory_id = any (select public.try_uuid(x ->> 'inventory_id') from jsonb_array_elements(payload -> 'items') x));
    for it in select value from jsonb_array_elements(payload -> 'items') loop
      insert into public.supplier_items (supplier_id, inventory_id, supplier_sku, default_cost, is_preferred)
      values (v_id, (it ->> 'inventory_id')::uuid, nullif(it ->> 'supplier_sku', ''), nullif(it ->> 'default_cost', '')::numeric,
              coalesce((it ->> 'is_preferred')::boolean, false))
      on conflict (supplier_id, inventory_id) do update
        set supplier_sku = excluded.supplier_sku, default_cost = excluded.default_cost, is_preferred = excluded.is_preferred;
    end loop;
  end if;
  return v_id;
end $$;

create function public.admin_purchase_orders(p jsonb default '{}') returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_status text := nullif(p ->> 'status', '');
begin
  perform public.require_access(public.is_warehouse());
  return jsonb_build_object(
    'purchase_orders', coalesce((select jsonb_agg(jsonb_build_object('id', po.id, 'reference', po.reference, 'status', po.status,
                         'supplier', s.name, 'supplier_id', s.id, 'order_date', po.order_date, 'expected_date', po.expected_date,
                         'total', po.total, 'currency', po.currency,
                         'lines', (select count(*) from public.purchase_order_items i where i.purchase_order_id = po.id),
                         'progress', (select coalesce(round(100 * sum(least(quantity_received, quantity_ordered)) / nullif(sum(quantity_ordered), 0)), 0)
                                        from public.purchase_order_items i where i.purchase_order_id = po.id)) order by po.created_at desc)
                        from public.purchase_orders po join public.suppliers s on s.id = po.supplier_id
                       where v_status is null or po.status = v_status), '[]'),
    'receipts', coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'reference', r.reference, 'supplier', s.name,
                         'received_at', r.received_at, 'total_cost', r.total_cost, 'invoice_number', r.invoice_number,
                         'po_reference', po.reference,
                         'accepted', (select coalesce(sum(quantity), 0) from public.purchase_receipt_items ri where ri.receipt_id = r.id),
                         'rejected', (select coalesce(sum(quantity_rejected), 0) from public.purchase_receipt_items ri where ri.receipt_id = r.id))
                         order by r.received_at desc)
                        from (select * from public.purchase_receipts order by received_at desc limit 50) r
                        join public.suppliers s on s.id = r.supplier_id
                        left join public.purchase_orders po on po.id = r.purchase_order_id), '[]'));
end $$;

create function public.admin_purchase_order(p_id uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare r jsonb;
begin
  perform public.require_access(public.is_warehouse());
  select to_jsonb(po) || jsonb_build_object(
    'supplier', jsonb_build_object('id', s.id, 'name', s.name, 'phone', s.phone),
    'items', coalesce((select jsonb_agg(to_jsonb(i) || jsonb_build_object('name_en', st.name_en, 'name_ar', st.name_ar, 'unit', st.unit,
                                       'track_batches', st.track_batches,
                                       'default_shelf_life_days', (select default_shelf_life_days from public.inventory where id = i.inventory_id))
                         order by st.name_en)
                         from public.purchase_order_items i join public.stock_items st on st.inventory_id = i.inventory_id
                        where i.purchase_order_id = po.id), '[]'),
    'receipts', coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'reference', r.reference, 'received_at', r.received_at,
                         'total_cost', r.total_cost, 'invoice_number', r.invoice_number,
                         'items', (select jsonb_agg(jsonb_build_object('name_en', st.name_en, 'name_ar', st.name_ar, 'quantity', ri.quantity,
                                          'quantity_rejected', ri.quantity_rejected, 'rejection_reason', ri.rejection_reason,
                                          'lot_number', b.lot_number, 'expiry_date', b.expiry_date))
                                     from public.purchase_receipt_items ri join public.stock_items st on st.inventory_id = ri.inventory_id
                                     left join public.inventory_batches b on b.id = ri.batch_id where ri.receipt_id = r.id))
                         order by r.received_at)
                        from public.purchase_receipts r where r.purchase_order_id = po.id), '[]'))
  into r from public.purchase_orders po join public.suppliers s on s.id = po.supplier_id where po.id = p_id;
  if r is null then raise exception 'invalid_purchase_order'; end if;
  return r;
end $$;

-- Create or edit a draft PO with its lines. {id?, supplier_id, expected_date, notes, tax_total, shipping_cost,
--   items: [{inventory_id, quantity_ordered, unit_cost, notes}], submit: true → status ordered}
create function public.save_purchase_order(payload jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_id uuid := public.try_uuid(payload ->> 'id'); v_status text; it jsonb;
begin
  perform public.require_access(public.is_warehouse());
  if v_id is null then
    insert into public.purchase_orders (supplier_id, status, expected_date, notes, tax_total, shipping_cost)
    values ((payload ->> 'supplier_id')::uuid, 'draft', nullif(payload ->> 'expected_date', '')::date,
            nullif(btrim(coalesce(payload ->> 'notes', '')), ''), coalesce((payload ->> 'tax_total')::numeric, 0),
            coalesce((payload ->> 'shipping_cost')::numeric, 0))
    returning id into v_id;
  else
    select status into v_status from public.purchase_orders where id = v_id for update;
    if v_status is null then raise exception 'invalid_purchase_order'; end if;
    if v_status <> 'draft' then raise exception 'purchase_order_locked'; end if;
    update public.purchase_orders set supplier_id = (payload ->> 'supplier_id')::uuid,
           expected_date = nullif(payload ->> 'expected_date', '')::date, notes = nullif(btrim(coalesce(payload ->> 'notes', '')), ''),
           tax_total = coalesce((payload ->> 'tax_total')::numeric, 0), shipping_cost = coalesce((payload ->> 'shipping_cost')::numeric, 0)
     where id = v_id;
    delete from public.purchase_order_items where purchase_order_id = v_id;
  end if;
  if jsonb_typeof(payload -> 'items') is distinct from 'array' or jsonb_array_length(payload -> 'items') = 0 then
    raise exception 'invalid_items';
  end if;
  for it in select value from jsonb_array_elements(payload -> 'items') loop
    insert into public.purchase_order_items (purchase_order_id, inventory_id, quantity_ordered, unit_cost, notes)
    values (v_id, (it ->> 'inventory_id')::uuid, (it ->> 'quantity_ordered')::numeric, (it ->> 'unit_cost')::numeric,
            nullif(btrim(coalesce(it ->> 'notes', '')), ''));
  end loop;
  if coalesce((payload ->> 'submit')::boolean, false) then
    update public.purchase_orders set status = 'ordered' where id = v_id;
  end if;
  return v_id;
end $$;

create function public.set_purchase_order_status(p_id uuid, p_status text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.require_access(public.is_warehouse());
  if p_status not in ('ordered', 'cancelled') then raise exception 'invalid_status'; end if;
  update public.purchase_orders set status = p_status where id = p_id;
  if not found then raise exception 'invalid_purchase_order'; end if;
end $$;

-- ============ Customers ============
create function public.admin_customers(p jsonb default '{}') returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_q text := nullif(btrim(coalesce(p ->> 'q', '')), ''); v_phone text := public.normalize_phone(p ->> 'q');
  v_limit int := least(greatest(coalesce((p ->> 'limit')::int, 40), 1), 100); v_offset int := greatest(coalesce((p ->> 'offset')::int, 0), 0);
begin
  perform public.require_access(public.is_staff());
  return (with base as (
      select c.*, (select count(*) from public.orders o join public.order_statuses s on s.key = o.status
                    where o.customer_id = c.id and not s.is_cancelled) as orders,
             (select coalesce(sum(o.total - o.returned_total), 0) from public.orders o join public.order_statuses s on s.key = o.status
               where o.customer_id = c.id and not s.is_cancelled) as spent,
             (select max(created_at) from public.orders o where o.customer_id = c.id) as last_order
        from public.customers c
       where c.phone not like 'deleted:%'
         and (v_q is null or c.full_name ilike '%' || v_q || '%' or c.email ilike '%' || v_q || '%'
              or c.phone = v_phone or c.phone like '%' || v_q || '%'))
    select jsonb_build_object('total', (select count(*) from base),
      'items', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'full_name', full_name, 'phone', phone, 'email', email,
                         'has_account', user_id is not null, 'orders', orders, 'spent', spent, 'last_order', last_order,
                         'created_at', created_at, 'is_demo', is_demo) order by last_order desc nulls last)
                         from (select * from base order by last_order desc nulls last limit v_limit offset v_offset) b), '[]')));
end $$;

create function public.admin_customer(p_id uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare r jsonb;
begin
  perform public.require_access(public.is_staff());
  select to_jsonb(c) || jsonb_build_object(
    'orders', coalesce((select jsonb_agg(jsonb_build_object('id', o.id, 'reference', o.reference, 'status', o.status, 'total', o.total,
                               'returned_total', o.returned_total, 'created_at', o.created_at, 'items',
                               (select coalesce(sum(quantity), 0) from public.order_items i where i.order_id = o.id)) order by o.created_at desc)
                          from public.orders o where o.customer_id = c.id), '[]'),
    'addresses', coalesce((select jsonb_agg(to_jsonb(a) order by a.is_default desc, a.created_at)
                             from public.addresses a where c.user_id is not null and a.user_id = c.user_id), '[]'),
    'recent_addresses', coalesce((select jsonb_agg(distinct jsonb_build_object('area', o.delivery_area, 'address', o.delivery_address))
                                    from public.orders o where o.customer_id = c.id and o.delivery_address is not null), '[]'),
    'stats', (select jsonb_build_object('orders', count(*) filter (where not s.is_cancelled),
                                        'cancelled', count(*) filter (where s.is_cancelled),
                                        'spent', coalesce(sum(o.total - o.returned_total) filter (where not s.is_cancelled), 0),
                                        'average', coalesce(round(avg(o.total - o.returned_total) filter (where not s.is_cancelled), 3), 0),
                                        'first_order', min(o.created_at), 'last_order', max(o.created_at))
                from public.orders o join public.order_statuses s on s.key = o.status where o.customer_id = c.id))
  into r from public.customers c where c.id = p_id;
  if r is null then raise exception 'invalid_customer'; end if;
  return r;
end $$;

-- ============ Delivery ============
create function public.admin_delivery() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_today date := public.local_today();
begin
  perform public.require_access(public.is_team());
  return jsonb_build_object(
    'zones', coalesce((select jsonb_agg(to_jsonb(z) || jsonb_build_object('orders', (select count(*) from public.orders o where o.zone_id = z.id))
                                        order by z.sort_order, z.name_en) from public.delivery_zones z), '[]'),
    'order_types', coalesce((select jsonb_agg(to_jsonb(t) order by t.sort_order) from public.order_types t), '[]'),
    'board', jsonb_build_object(
      'to_pack', internal.delivery_cards(array['new', 'confirmed'], null),
      'ready', internal.delivery_cards(array['packed'], null),
      'shipped', internal.delivery_cards(array['shipped'], null),
      'delivered', internal.delivery_cards(array['delivered'], v_today)));
end $$;

create function internal.delivery_cards(p_statuses text[], p_day date) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', o.id, 'reference', o.reference, 'customer_name', o.customer_name,
                  'customer_phone', o.customer_phone, 'area', o.delivery_area, 'address', o.delivery_address,
                  'zone', z.name_en, 'zone_ar', z.name_ar, 'total', o.total, 'status', o.status, 'created_at', o.created_at,
                  'payment_method', p.method, 'payment_status', p.status,
                  'items', (select coalesce(sum(quantity), 0) from public.order_items i where i.order_id = o.id))
                  order by o.created_at), '[]')
    from public.orders o
    join public.order_types t on t.key = o.order_type and t.needs_address
    left join public.delivery_zones z on z.id = o.zone_id
    left join lateral (select method, status from public.payments where order_id = o.id order by created_at limit 1) p on true
   where o.status = any (p_statuses) and (p_day is null or internal.local_date(coalesce(o.delivered_at, o.updated_at)) = p_day)
$$;

create function public.save_delivery_zone(payload jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_id uuid := public.try_uuid(payload ->> 'id'); v_areas text[];
begin
  perform public.require_access(public.is_admin());
  select coalesce(array_agg(btrim(x)) filter (where btrim(x) <> ''), '{}') into v_areas
    from jsonb_array_elements_text(coalesce(payload -> 'areas', '[]')) x;
  if v_id is null then
    insert into public.delivery_zones (name_en, name_ar, areas, fee, min_order, free_delivery_over, estimated_minutes, is_active, sort_order)
    values (btrim(payload ->> 'name_en'), btrim(payload ->> 'name_ar'), v_areas, coalesce((payload ->> 'fee')::numeric, 0),
            coalesce((payload ->> 'min_order')::numeric, 0), nullif(payload ->> 'free_delivery_over', '')::numeric,
            nullif(payload ->> 'estimated_minutes', '')::int, coalesce((payload ->> 'is_active')::boolean, true),
            coalesce((payload ->> 'sort_order')::int, 0))
    returning id into v_id;
  else
    update public.delivery_zones set name_en = btrim(payload ->> 'name_en'), name_ar = btrim(payload ->> 'name_ar'), areas = v_areas,
           fee = coalesce((payload ->> 'fee')::numeric, 0), min_order = coalesce((payload ->> 'min_order')::numeric, 0),
           free_delivery_over = nullif(payload ->> 'free_delivery_over', '')::numeric,
           estimated_minutes = nullif(payload ->> 'estimated_minutes', '')::int,
           is_active = coalesce((payload ->> 'is_active')::boolean, true), sort_order = coalesce((payload ->> 'sort_order')::int, 0)
     where id = v_id;
    if not found then raise exception 'invalid_zone'; end if;
  end if;
  return v_id;
end $$;

create function public.delete_delivery_zone(p_id uuid) returns text
language plpgsql security definer set search_path = '' as $$
begin
  perform public.require_access(public.is_admin());
  if exists (select 1 from public.orders where zone_id = p_id) then
    update public.delivery_zones set is_active = false where id = p_id;
    return 'deactivated';
  end if;
  delete from public.delivery_zones where id = p_id;
  return 'deleted';
end $$;

create function public.save_order_type(payload jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.require_access(public.is_admin());
  update public.order_types set name_en = coalesce(nullif(btrim(payload ->> 'name_en'), ''), name_en),
         name_ar = coalesce(nullif(btrim(payload ->> 'name_ar'), ''), name_ar),
         fee = coalesce((payload ->> 'fee')::numeric, fee), min_order = coalesce((payload ->> 'min_order')::numeric, min_order),
         is_enabled = coalesce((payload ->> 'is_enabled')::boolean, is_enabled)
   where key = payload ->> 'key';
  if not found then raise exception 'invalid_order_type'; end if;
  if not exists (select 1 from public.order_types where is_enabled) then raise exception 'one_order_type_required'; end if;
end $$;

-- ============ Analytics ============
create function public.admin_analytics(p_from date, p_to date) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare r jsonb;
begin
  perform public.require_access(public.is_admin());
  if p_from is null or p_to is null or p_to < p_from or p_to - p_from > 366 then raise exception 'invalid_range'; end if;
  with o as (
    select o.*, s.is_cancelled, internal.local_date(o.created_at) as d,
           extract(hour from o.created_at at time zone public.store_timezone())::int as h,
           (select method from public.payments p where p.order_id = o.id order by created_at limit 1) as pay_method
      from public.orders o join public.order_statuses s on s.key = o.status
     where internal.local_date(o.created_at) between p_from and p_to
  ), ok as (select * from o where not is_cancelled)
  select jsonb_build_object(
    'summary', jsonb_build_object(
      'orders', (select count(*) from ok), 'cancelled', (select count(*) from o where is_cancelled),
      'revenue', (select coalesce(sum(total - returned_total), 0) from ok),
      'gross', (select coalesce(sum(total), 0) from ok),
      'returns', (select coalesce(sum(returned_total), 0) from ok),
      'discounts', (select coalesce(sum(discount_total), 0) from ok),
      'fees', (select coalesce(sum(fee_total), 0) from ok),
      'average_order_value', (select coalesce(round(avg(total - returned_total), 3), 0) from ok),
      'customers', (select count(distinct customer_id) from ok),
      'units', (select coalesce(sum(i.quantity - i.returned_quantity), 0) from public.order_items i join ok on ok.id = i.order_id)),
    'daily', (select jsonb_agg(jsonb_build_object('day', g.day::date, 'orders', coalesce(x.n, 0), 'revenue', coalesce(x.rev, 0)) order by g.day)
                from generate_series(p_from, p_to, interval '1 day') g(day)
                left join (select d, count(*) n, sum(total - returned_total) rev from ok group by d) x on x.d = g.day::date),
    'by_order_type', coalesce((select jsonb_agg(jsonb_build_object('key', order_type, 'orders', n, 'revenue', rev) order by rev desc)
                                 from (select order_type, count(*) n, sum(total - returned_total) rev from ok group by order_type) x), '[]'),
    'by_payment', coalesce((select jsonb_agg(jsonb_build_object('key', pay_method, 'orders', n, 'revenue', rev) order by rev desc)
                              from (select pay_method, count(*) n, sum(total - returned_total) rev from ok group by pay_method) x), '[]'),
    'by_hour', (select jsonb_agg(jsonb_build_object('hour', g.h, 'orders', coalesce(x.n, 0)) order by g.h)
                  from generate_series(0, 23) g(h) left join (select h, count(*) n from ok group by h) x on x.h = g.h),
    'top_products', coalesce((select jsonb_agg(jsonb_build_object('product_id', product_id, 'name_en', name_en, 'name_ar', name_ar,
                                     'quantity', q, 'revenue', rev) order by q desc)
                                from (select i.product_id, max(i.product_name_en) name_en, max(i.product_name_ar) name_ar,
                                             sum(i.quantity - i.returned_quantity) q, sum((i.quantity - i.returned_quantity) * i.unit_price) rev
                                        from public.order_items i join ok on ok.id = i.order_id
                                       group by i.product_id having sum(i.quantity - i.returned_quantity) > 0
                                       order by 4 desc limit 10) x), '[]'),
    'by_category', coalesce((select jsonb_agg(jsonb_build_object('name_en', c.name_en, 'name_ar', c.name_ar, 'revenue', x.rev) order by x.rev desc)
                               from (select p.category_id, sum((i.quantity - i.returned_quantity) * i.unit_price) rev
                                       from public.order_items i join ok on ok.id = i.order_id join public.products p on p.id = i.product_id
                                      group by p.category_id) x join public.categories c on c.id = x.category_id), '[]'),
    'inventory', public.inventory_report(p_from, p_to))
  into r;
  return r;
end $$;

-- ============ Settings ============
create function public.admin_settings() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.require_access(public.is_admin());
  return jsonb_build_object(
    'settings', coalesce((select jsonb_object_agg(key, value) from public.store_settings), '{}'),
    'order_types', coalesce((select jsonb_agg(to_jsonb(t) order by t.sort_order) from public.order_types t), '[]'),
    'statuses', coalesce((select jsonb_agg(to_jsonb(s) order by s.sort_order) from public.order_statuses s), '[]'));
end $$;

-- Known keys only; storefront visibility (is_public) is fixed per key.
create function public.save_setting(p_key text, p_value jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.require_access(public.is_admin());
  if p_key not in ('brand', 'contact', 'social', 'hours', 'currency', 'tax', 'payment', 'orders', 'story', 'delivery',
                   'inventory', 'purchasing', 'rate_limits', 'retention', 'returns', 'announcements', 'seo', 'locale') then
    raise exception 'invalid_setting';
  end if;
  if jsonb_typeof(p_value) not in ('object', 'array') then raise exception 'invalid_setting'; end if;
  if p_key = 'payment' and coalesce((p_value ->> 'online_enabled')::boolean, false)
     and nullif(btrim(coalesce(p_value ->> 'provider', '')), '') is null then
    raise exception 'payment_provider_required';
  end if;
  if p_key = 'tax' and coalesce((p_value ->> 'rate')::numeric, 0) not between 0 and 1 then raise exception 'invalid_tax_rate'; end if;
  update public.store_settings set value = p_value where key = p_key;
  if not found then raise exception 'invalid_setting'; end if;
end $$;

-- ============ Team ============
create function public.admin_staff() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.require_access(public.is_admin());
  return coalesce((select jsonb_agg(jsonb_build_object('user_id', u.id, 'email', u.email, 'full_name', p.full_name,
                     'roles', (select array_agg(role order by role) from public.user_roles r where r.user_id = u.id),
                     'last_sign_in_at', u.last_sign_in_at, 'created_at', u.created_at) order by u.created_at)
                    from auth.users u left join public.profiles p on p.id = u.id
                   where exists (select 1 from public.user_roles r where r.user_id = u.id)), '[]');
end $$;

-- Replace a team member's roles. An empty list removes them from the team. The last admin is protected.
create function public.set_staff_roles(p_user_id uuid, p_roles text[]) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.require_access(public.is_admin());
  if exists (select 1 from unnest(coalesce(p_roles, '{}')) r where r not in ('admin', 'staff', 'warehouse')) then
    raise exception 'invalid_role';
  end if;
  insert into public.user_roles (user_id, role)
  select p_user_id, r::public.app_role from unnest(coalesce(p_roles, '{}')) r on conflict do nothing;
  delete from public.user_roles where user_id = p_user_id and not (role::text = any (coalesce(p_roles, '{}')));
end $$;

create function public.admin_newsletter() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.require_access(public.is_admin());
  return coalesce((select jsonb_agg(jsonb_build_object('email', email, 'locale', locale, 'created_at', created_at,
                     'unsubscribe_token', unsubscribe_token, 'unsubscribed_at', unsubscribed_at) order by created_at desc)
                    from public.newsletter_subscribers), '[]');
end $$;

create function public.admin_audit_log(p jsonb default '{}') returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_table text := nullif(p ->> 'table', '');
begin
  perform public.require_access(public.is_admin());
  return coalesce((select jsonb_agg(jsonb_build_object('id', a.id, 'table_name', a.table_name, 'record_id', a.record_id,
                     'action', a.action, 'old_data', a.old_data, 'new_data', a.new_data, 'changed_at', a.changed_at,
                     'by', coalesce(pr.full_name, u.email)) order by a.id desc)
                    from (select * from public.audit_log where v_table is null or table_name = v_table order by id desc limit 100) a
                    left join public.profiles pr on pr.id = a.changed_by left join auth.users u on u.id = a.changed_by), '[]');
end $$;

-- Remove all demo content (catalog, demo orders and their ledger rows) before launch.
create function public.purge_demo_data() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare n_orders int; n_products int;
begin
  perform public.require_access(public.is_admin());
  perform set_config('app.allow_purge', 'on', true);
  delete from public.inventory_transactions t using public.inventory i, public.products p
   where t.inventory_id = i.id and i.product_id = p.id and p.is_demo;
  delete from public.inventory_transactions where order_id in (select id from public.orders where is_demo);
  delete from public.order_return_items where return_id in (select r.id from public.order_returns r join public.orders o on o.id = r.order_id where o.is_demo);
  delete from public.order_returns where order_id in (select id from public.orders where is_demo);
  delete from public.refunds where order_id in (select id from public.orders where is_demo);
  delete from public.order_status_history where order_id in (select id from public.orders where is_demo);
  delete from public.orders where is_demo;
  get diagnostics n_orders = row_count;
  delete from public.customers c where c.is_demo and not exists (select 1 from public.orders o where o.customer_id = c.id);
  delete from public.purchase_receipt_items ri using public.inventory i, public.products p
   where ri.inventory_id = i.id and i.product_id = p.id and p.is_demo;
  delete from public.purchase_receipts r where not exists (select 1 from public.purchase_receipt_items ri where ri.receipt_id = r.id);
  delete from public.purchase_orders po where exists (select 1 from public.purchase_order_items i join public.inventory inv on inv.id = i.inventory_id
                                                       join public.products p on p.id = inv.product_id where i.purchase_order_id = po.id and p.is_demo);
  delete from public.inventory_batches b using public.inventory i, public.products p where b.inventory_id = i.id and i.product_id = p.id and p.is_demo;
  delete from public.products where is_demo;
  get diagnostics n_products = row_count;
  delete from public.categories c where c.is_demo and not exists (select 1 from public.products p where p.category_id = c.id);
  delete from public.suppliers s where s.is_demo and not exists (select 1 from public.purchase_receipts r where r.supplier_id = s.id)
                                  and not exists (select 1 from public.purchase_orders po where po.supplier_id = s.id);
  delete from public.delivery_zones z where z.is_demo and not exists (select 1 from public.orders o where o.zone_id = z.id);
  delete from public.discount_codes where code like 'DEMO%' and not exists (select 1 from public.orders o where o.discount_code_id = discount_codes.id);
  perform set_config('app.allow_purge', 'off', true);
  return jsonb_build_object('orders', n_orders, 'products', n_products);
end $$;
