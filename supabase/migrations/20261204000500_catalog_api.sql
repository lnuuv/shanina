-- =====================================================================
-- 0500 catalog API — storefront reads (anon + authenticated)
-- Explicit field lists: only public data leaves the database. Stock is reported as a state
-- (in stock / low / sold out), derived from SELLABLE batches (never expired or blocked).
-- =====================================================================

-- Arabic-aware search normalisation: alef forms, taa marbuta, alef maqsura, diacritics, tatweel.
create function internal.search_norm(p text) returns text
language sql immutable set search_path = '' as $$
  select lower(regexp_replace(translate(coalesce(p, ''), 'أإآٱةى', 'ااااهي'), '[ًٌٍَُِّْـ]', '', 'g'))
$$;
-- translate() maps position by position: أ→ا إ→ا آ→ا ٱ→ا ة→ه ى→ي

-- Net units sold per product from COMPLETED orders (delivered / returned), minus returns.
create function internal.product_sales() returns table (product_id uuid, net_qty bigint)
language sql stable security definer set search_path = '' as $$
  select i.product_id, sum(i.quantity - i.returned_quantity)::bigint
    from public.order_items i
    join public.orders o on o.id = i.order_id
    join public.order_statuses s on s.key = o.status
   where s.is_final and not s.is_cancelled and i.product_id is not null
   group by i.product_id
  having sum(i.quantity - i.returned_quantity) > 0
$$;

create function internal.stock_state(p_product_id uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_has_variants boolean; v_min numeric; v_any boolean := false; v_low boolean := false; r record;
  v_qty numeric; v_threshold numeric; v_tracked boolean := false;
begin
  select exists (select 1 from public.product_variants where product_id = p_product_id) into v_has_variants;
  for r in
    select v.id as variant_id, v.is_available
      from public.product_variants v where v.product_id = p_product_id
    union all
    select null, true where not v_has_variants
  loop
    if not r.is_available then continue; end if;
    v_qty := internal.sellable_qty(internal.inventory_for(p_product_id, r.variant_id));
    if v_qty is null then v_any := true; continue; end if;
    v_tracked := true;
    select low_stock_threshold into v_threshold from public.inventory where id = internal.inventory_for(p_product_id, r.variant_id);
    if v_qty > 0 then
      v_any := true;
      if v_qty <= v_threshold then v_low := true; end if;
      v_min := least(coalesce(v_min, v_qty), v_qty);
    end if;
  end loop;
  return jsonb_build_object('in_stock', v_any, 'low_stock', v_any and v_low,
                            'available', case when v_tracked and not v_has_variants then floor(least(coalesce(v_min, 0), 99)) end);
end $$;

-- Compact product representation for grids and rails.
create function internal.product_card(p_id uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', p.id, 'slug', p.slug, 'name_en', p.name_en, 'name_ar', p.name_ar,
    'description_en', left(p.description_en, 220), 'description_ar', left(p.description_ar, 220),
    'image_path', p.image_path, 'visual', p.attributes -> 'visual',
    'size_en', p.attributes ->> 'size_en', 'size_ar', p.attributes ->> 'size_ar',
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

-- Everything the storefront shell needs in one call.
create function public.store_config() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'settings', coalesce((select jsonb_object_agg(key, value) from public.store_settings where is_public), '{}'),
    'order_types', coalesce((select jsonb_agg(jsonb_build_object('key', key, 'name_en', name_en, 'name_ar', name_ar,
                                    'needs_address', needs_address, 'fee', fee, 'min_order', min_order,
                                    'allows_schedule', allows_schedule) order by sort_order)
                               from public.order_types where is_enabled), '[]'),
    'zones', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'name_en', name_en, 'name_ar', name_ar, 'areas', areas,
                              'fee', fee, 'min_order', min_order, 'free_delivery_over', free_delivery_over,
                              'estimated_minutes', estimated_minutes) order by sort_order)
                         from public.delivery_zones where is_active), '[]'),
    'open_now', public.is_open_now())
$$;

create function public.catalog_categories() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
           'id', c.id, 'slug', c.slug, 'name_en', c.name_en, 'name_ar', c.name_ar,
           'description_en', c.description_en, 'description_ar', c.description_ar,
           'image_path', c.image_path, 'visual', c.visual,
           'product_count', (select count(*) from public.products p where p.category_id = c.id and p.is_active))
         order by c.sort_order, c.name_en), '[]')
    from public.categories c where c.is_active
$$;

-- Shop listing. p: {q, category, availability: 'in_stock', price_min, price_max, sort, limit, offset}
-- sort: featured (default) | best_selling | newest | price_asc | price_desc
create function public.catalog_products(p jsonb default '{}') returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_q text := nullif(internal.search_norm(btrim(coalesce(p ->> 'q', ''))), '');
  v_cat text := nullif(p ->> 'category', '');
  v_in_stock boolean := coalesce(p ->> 'availability', '') = 'in_stock';
  v_min numeric; v_max numeric;
  v_sort text := coalesce(nullif(p ->> 'sort', ''), 'featured');
  v_limit int := least(greatest(coalesce((p ->> 'limit')::int, 24), 1), 60);
  v_offset int := greatest(coalesce((p ->> 'offset')::int, 0), 0);
  v_items jsonb; v_total int; v_range jsonb;
begin
  begin
    v_min := nullif(p ->> 'price_min', '')::numeric;
    v_max := nullif(p ->> 'price_max', '')::numeric;
  exception when others then v_min := null; v_max := null; end;

  with base as (
    select pr.id, pr.base_price, pr.created_at, pr.sort_order, pr.is_featured, coalesce(s.net_qty, 0) as sold,
           internal.product_card(pr.id) as card
      from public.products pr
      join public.categories c on c.id = pr.category_id and c.is_active
      left join internal.product_sales() s on s.product_id = pr.id
     where pr.is_active
       and (v_cat is null or c.slug = v_cat)
       and (v_q is null or internal.search_norm(pr.name_en || ' ' || pr.name_ar || ' ' || pr.description_en || ' '
                                                || pr.description_ar || ' ' || c.name_en || ' ' || c.name_ar
                                                || ' ' || coalesce(pr.sku, '')) like '%' || v_q || '%')
  ), filtered as (
    select * from base
     where (not v_in_stock or (card #>> '{stock,in_stock}')::boolean)
       and (v_min is null or (card ->> 'price')::numeric >= v_min)
       and (v_max is null or (card ->> 'price')::numeric <= v_max)
  )
  select (select count(*) from filtered),
         (select jsonb_build_object('min', min((card ->> 'price')::numeric), 'max', max((card ->> 'price')::numeric)) from base),
         coalesce((select jsonb_agg(card order by
                     case when v_sort = 'best_selling' then -sold end nulls last,
                     case when v_sort = 'newest' then extract(epoch from created_at) end desc nulls last,
                     case when v_sort = 'price_asc' then (card ->> 'price')::numeric end asc nulls last,
                     case when v_sort = 'price_desc' then (card ->> 'price')::numeric end desc nulls last,
                     case when v_sort = 'featured' then is_featured end desc nulls last,
                     (card #>> '{stock,in_stock}')::boolean desc, sort_order, id)
                   from (select * from filtered
                          order by case when v_sort = 'best_selling' then -sold end nulls last,
                                   case when v_sort = 'newest' then extract(epoch from created_at) end desc nulls last,
                                   case when v_sort = 'price_asc' then (card ->> 'price')::numeric end asc nulls last,
                                   case when v_sort = 'price_desc' then (card ->> 'price')::numeric end desc nulls last,
                                   case when v_sort = 'featured' then is_featured end desc nulls last,
                                   (card #>> '{stock,in_stock}')::boolean desc, sort_order, id
                          limit v_limit offset v_offset) page), '[]')
    into v_total, v_range, v_items;

  return jsonb_build_object('items', v_items, 'total', v_total, 'limit', v_limit, 'offset', v_offset,
                            'price_range', v_range);
end $$;

create function public.catalog_product(p_slug text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select internal.product_card(p.id) || jsonb_build_object(
    'description_en', p.description_en, 'description_ar', p.description_ar,
    'gallery', to_jsonb(p.gallery), 'attributes', p.attributes, 'sku', p.sku, 'updated_at', p.updated_at,
    'variants', coalesce((select jsonb_agg(jsonb_build_object(
                    'id', v.id, 'name_en', v.name_en, 'name_ar', v.name_ar, 'price', p.base_price + v.price_delta,
                    'is_default', v.is_default,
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

-- Promotions that are live right now and announced publicly.
create function internal.active_promotions() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
           'code', d.code, 'type', d.type, 'value', d.value, 'min_order', d.min_order,
           'title_en', d.promo_title_en, 'title_ar', d.promo_title_ar, 'expires_at', d.expires_at)
         order by d.expires_at nulls last, d.created_at desc), '[]')
    from public.discount_codes d
   where d.is_active and d.is_public
     and (d.starts_at is null or d.starts_at <= now())
     and (d.expires_at is null or d.expires_at > now())
     and (d.max_uses is null or d.used_count < d.max_uses)
$$;

-- Homepage in one call. Rails are empty (and hidden by the UI) when there is no real data.
create function public.catalog_home() returns jsonb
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
    'promotions', internal.active_promotions())
$$;

create function public.catalog_sitemap() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'products', coalesce((select jsonb_agg(jsonb_build_object('slug', p.slug, 'updated_at', p.updated_at))
                            from public.products p join public.categories c on c.id = p.category_id
                           where p.is_active and c.is_active), '[]'),
    'categories', coalesce((select jsonb_agg(jsonb_build_object('slug', slug)) from public.categories where is_active), '[]'))
$$;
