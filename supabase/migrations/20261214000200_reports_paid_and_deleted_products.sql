-- =====================================================================
-- Dashboard reports: money actually received, and sold items whose product was deleted.
--
-- 1. "Paid" for a customer counted every order that was not cancelled, paid or not.
-- 2. Deleting a product sets order_items.product_id to null. The reports grouped by that id, so in
--    analytics all deleted products became one row under a single name; in "by category" and in the
--    overview's top products they disappeared.
-- 3. "Net sales" mixes paid and unpaid orders: both reports now also return the two parts.
-- 4. The home page learns whether batch (expiry) tracking is really in use before it says so.
--
-- Reads only: no table, row or order is changed. New keys are added to the JSON; none is removed or renamed,
-- so a site version from before this migration keeps working.
-- =====================================================================

-- Money per order.
--   paid   = received, minus refunds. A refund counts as soon as it is recorded (pending or completed),
--            because that money is owed back; a failed refund does not, because the store still holds it.
--            Returning goods from a paid order records such a refund, so returns are covered as well.
--   unpaid = still to be collected (cash not handed over yet, or an online payment that failed and can be
--            retried). Nothing is due on a cancelled order. A return on an unpaid order already lowers
--            payments.amount (process_return).
create view internal.order_money as
select o.id as order_id,
       greatest(coalesce(p.received, 0) - coalesce(r.refunded, 0), 0) as paid,
       case when s.is_cancelled then 0 else coalesce(p.due, 0) end as unpaid
  from public.orders o
  join public.order_statuses s on s.key = o.status
  left join lateral (select sum(amount) filter (where status in ('paid', 'partially_refunded', 'refunded')) as received,
                            sum(amount) filter (where status in ('pending', 'failed')) as due
                       from public.payments where order_id = o.id) p on true
  left join lateral (select sum(amount) as refunded
                       from public.refunds where order_id = o.id and status <> 'failed') r on true;

-- Order lines for reports, net of returned units. A product that still exists is shown under its current
-- name; a deleted one (product_id is null) keeps the name stored on the order line, so grouping by
-- (product_id, name_en, name_ar) gives one row per product in both cases.
create view internal.sold_lines as
select i.order_id, i.product_id, p.category_id,
       coalesce(p.name_en, i.product_name_en) as name_en, coalesce(p.name_ar, i.product_name_ar) as name_ar,
       i.quantity - i.returned_quantity as net_qty,
       (i.quantity - i.returned_quantity) * i.unit_price as net_value
  from public.order_items i
  left join public.products p on p.id = i.product_id;

-- True once an active product with batch tracking switched on has received a batch with an expiry date.
create function internal.batch_tracking_in_use() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1
                   from public.inventory_batches b
                   join public.inventory i on i.id = b.inventory_id and i.track_stock and i.track_batches
                   join public.products p on p.id = i.product_id and p.is_active
                  where b.expiry_date is not null)
$$;

revoke all on internal.order_money, internal.sold_lines from public, anon, authenticated;
revoke all on function internal.batch_tracking_in_use() from public, anon, authenticated;

-- ============ Overview ============
-- internal.product_sales() is left as it is: the storefront's best sellers must only rank products that exist.
create or replace function public.admin_overview() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_today date := public.local_today(); r jsonb;
begin
  perform public.require_access(public.is_team());
  with o as (
    select o.*, s.is_cancelled, s.is_final, internal.local_date(o.created_at) as d, m.paid, m.unpaid
      from public.orders o join public.order_statuses s on s.key = o.status
      join internal.order_money m on m.order_id = o.id
  )
  select jsonb_build_object(
    'kpis', jsonb_build_object(
      'total_orders', (select count(*) from o),
      'today_orders', (select count(*) from o where d = v_today),
      'revenue', (select coalesce(sum(total - returned_total), 0) from o where not is_cancelled),
      'revenue_today', (select coalesce(sum(total - returned_total), 0) from o where not is_cancelled and d = v_today),
      'paid', (select coalesce(sum(paid), 0) from o),
      'unpaid', (select coalesce(sum(unpaid), 0) from o),
      'paid_today', (select coalesce(sum(paid), 0) from o where d = v_today),
      'unpaid_today', (select coalesce(sum(unpaid), 0) from o where d = v_today),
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
    'top_products', coalesce((select jsonb_agg(jsonb_build_object('product_id', t.product_id, 'name_en', t.name_en, 'name_ar', t.name_ar,
                                     'is_deleted', t.product_id is null, 'quantity', t.net_qty,
                                     'image_path', p.image_path, 'visual', p.attributes -> 'visual') order by t.net_qty desc, t.name_en)
                                from (select l.product_id, l.name_en, l.name_ar, sum(l.net_qty)::bigint as net_qty
                                        from internal.sold_lines l join o on o.id = l.order_id
                                       where o.is_final and not o.is_cancelled
                                       group by l.product_id, l.name_en, l.name_ar having sum(l.net_qty) > 0
                                       order by sum(l.net_qty) desc, l.name_en limit 5) t
                                left join public.products p on p.id = t.product_id), '[]'),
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

-- ============ Customers ============
-- 'spent' (shown as "Paid") = money received from the customer, net of refunds.
create or replace function public.admin_customers(p jsonb default '{}') returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_q text := nullif(btrim(coalesce(p ->> 'q', '')), ''); v_phone text := public.normalize_phone(p ->> 'q');
  v_limit int := least(greatest(coalesce((p ->> 'limit')::int, 40), 1), 100); v_offset int := greatest(coalesce((p ->> 'offset')::int, 0), 0);
begin
  perform public.require_access(public.is_staff());
  return (with base as (
      select c.*, (select count(*) from public.orders o join public.order_statuses s on s.key = o.status
                    where o.customer_id = c.id and not s.is_cancelled) as orders,
             (select coalesce(sum(m.paid), 0) from public.orders o join internal.order_money m on m.order_id = o.id
               where o.customer_id = c.id) as spent,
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

create or replace function public.admin_customer(p_id uuid) returns jsonb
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
                                        'spent', coalesce(sum(m.paid), 0),
                                        'unpaid', coalesce(sum(m.unpaid), 0),
                                        'average', coalesce(round(avg(o.total - o.returned_total) filter (where not s.is_cancelled), 3), 0),
                                        'first_order', min(o.created_at), 'last_order', max(o.created_at))
                from public.orders o join public.order_statuses s on s.key = o.status
                join internal.order_money m on m.order_id = o.id where o.customer_id = c.id))
  into r from public.customers c where c.id = p_id;
  if r is null then raise exception 'invalid_customer'; end if;
  return r;
end $$;

-- ============ Analytics ============
-- paid / unpaid belong to the orders PLACED in the period, like every other figure here.
create or replace function public.admin_analytics(p_from date, p_to date) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare r jsonb;
begin
  perform public.require_access(public.is_admin());
  if p_from is null or p_to is null or p_to < p_from or p_to - p_from > 366 then raise exception 'invalid_range'; end if;
  with o as (
    select o.*, s.is_cancelled, internal.local_date(o.created_at) as d, m.paid, m.unpaid,
           extract(hour from o.created_at at time zone public.store_timezone())::int as h,
           (select method from public.payments p where p.order_id = o.id order by created_at limit 1) as pay_method
      from public.orders o join public.order_statuses s on s.key = o.status
      join internal.order_money m on m.order_id = o.id
     where internal.local_date(o.created_at) between p_from and p_to
  ), ok as (select * from o where not is_cancelled)
  select jsonb_build_object(
    'summary', jsonb_build_object(
      'orders', (select count(*) from ok), 'cancelled', (select count(*) from o where is_cancelled),
      'revenue', (select coalesce(sum(total - returned_total), 0) from ok),
      'paid', (select coalesce(sum(paid), 0) from o),
      'unpaid', (select coalesce(sum(unpaid), 0) from o),
      'gross', (select coalesce(sum(total), 0) from ok),
      'returns', (select coalesce(sum(returned_total), 0) from ok),
      'discounts', (select coalesce(sum(discount_total), 0) from ok),
      'fees', (select coalesce(sum(fee_total), 0) from ok),
      'average_order_value', (select coalesce(round(avg(total - returned_total), 3), 0) from ok),
      'customers', (select count(distinct customer_id) from ok),
      'units', (select coalesce(sum(l.net_qty), 0) from internal.sold_lines l join ok on ok.id = l.order_id)),
    'daily', (select jsonb_agg(jsonb_build_object('day', g.day::date, 'orders', coalesce(x.n, 0), 'revenue', coalesce(x.rev, 0)) order by g.day)
                from generate_series(p_from, p_to, interval '1 day') g(day)
                left join (select d, count(*) n, sum(total - returned_total) rev from ok group by d) x on x.d = g.day::date),
    -- Names come from the table, not from the storefront configuration: that one lists only the order types
    -- that are switched on, so older orders of a type that is now off had no name to show.
    'by_order_type', coalesce((select jsonb_agg(jsonb_build_object('key', x.order_type, 'name_en', t.name_en, 'name_ar', t.name_ar,
                                      'orders', x.n, 'revenue', x.rev) order by x.rev desc)
                                 from (select order_type, count(*) n, sum(total - returned_total) rev from ok group by order_type) x
                                 join public.order_types t on t.key = x.order_type), '[]'),
    'by_payment', coalesce((select jsonb_agg(jsonb_build_object('key', pay_method, 'orders', n, 'revenue', rev) order by rev desc)
                              from (select pay_method, count(*) n, sum(total - returned_total) rev from ok group by pay_method) x), '[]'),
    'by_hour', (select jsonb_agg(jsonb_build_object('hour', g.h, 'orders', coalesce(x.n, 0)) order by g.h)
                  from generate_series(0, 23) g(h) left join (select h, count(*) n from ok group by h) x on x.h = g.h),
    'top_products', coalesce((select jsonb_agg(jsonb_build_object('product_id', product_id, 'name_en', name_en, 'name_ar', name_ar,
                                     'is_deleted', product_id is null, 'quantity', q, 'revenue', rev) order by q desc, name_en)
                                from (select l.product_id, l.name_en, l.name_ar, sum(l.net_qty) q, sum(l.net_value) rev
                                        from internal.sold_lines l join ok on ok.id = l.order_id
                                       group by l.product_id, l.name_en, l.name_ar having sum(l.net_qty) > 0
                                       order by sum(l.net_qty) desc, l.name_en limit 10) x), '[]'),
    -- A deleted product has no category any more: those sales are one row (is_other) so the rows add up.
    'by_category', coalesce((select jsonb_agg(jsonb_build_object('name_en', coalesce(c.name_en, 'Other (deleted products)'),
                                     'name_ar', coalesce(c.name_ar, 'أخرى (منتجات محذوفة)'),
                                     'is_other', c.id is null, 'revenue', x.rev) order by x.rev desc)
                               from (select l.category_id, sum(l.net_value) rev
                                       from internal.sold_lines l join ok on ok.id = l.order_id
                                      group by l.category_id having sum(l.net_qty) > 0) x
                               left join public.categories c on c.id = x.category_id), '[]'),
    'inventory', public.inventory_report(p_from, p_to))
  into r;
  return r;
end $$;

-- ============ Home page ============
create or replace function public.catalog_home() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'categories', public.catalog_categories(),
    'featured', coalesce((select jsonb_agg(internal.product_card(x.id) order by x.sort_order)
                            from (select p.id, p.sort_order from public.products p join public.categories c on c.id = p.category_id
                                   where p.is_active and c.is_active and p.is_featured order by p.sort_order limit 8) x), '[]'),
    'best_sellers', coalesce((select jsonb_agg(internal.product_card(x.product_id) || jsonb_build_object('rank', x.rn) order by x.rn)
                                from (select s.product_id, row_number() over (order by s.net_qty desc, p.sort_order) as rn
                                        from internal.product_sales() s
                                        join public.products p on p.id = s.product_id and p.is_active
                                        join public.categories c on c.id = p.category_id and c.is_active
                                       order by s.net_qty desc, p.sort_order limit 8) x), '[]'),
    'on_sale', coalesce((select jsonb_agg(internal.product_card(x.id) order by x.sort_order)
                           from (select p.id, p.sort_order from public.products p join public.categories c on c.id = p.category_id
                                  where p.is_active and c.is_active and p.compare_at_price is not null
                                  order by p.sort_order limit 8) x), '[]'),
    'new_arrivals', coalesce((select jsonb_agg(internal.product_card(x.id) order by x.created_at desc)
                                from (select p.id, p.created_at from public.products p join public.categories c on c.id = p.category_id
                                       where p.is_active and c.is_active order by p.created_at desc limit 6) x), '[]'),
    'promotions', internal.active_promotions(),
    'batch_tracking', internal.batch_tracking_in_use())
$$;
