-- Order lines show the photo of the chosen variant (e.g. the yellow Indomie pack, the 800 g
-- luncheon tin) instead of the product's main photo: in quotes / cart repricing and in the
-- order JSON customers see on the tracking page. Product photo stays the fallback.
-- Patches the two functions from 20261207000100 in place; grants and owners are kept.
do $$
declare d text;
begin
  d := pg_get_functiondef('internal.price_item(jsonb, integer)'::regprocedure);
  if position('''image_path'', pr.image_path,' in d) > 0 then
    execute replace(d, '''image_path'', pr.image_path,', '''image_path'', coalesce(vr.image_path, pr.image_path),');
  elsif position('coalesce(vr.image_path, pr.image_path)' in d) = 0 then
    raise exception 'price_item: image_path line not found';
  end if;

  d := pg_get_functiondef('internal.order_public_json(uuid)'::regprocedure);
  if position('left join public.product_variants pv' in d) = 0 then
    if position('from public.order_items i left join public.products pr on pr.id = i.product_id' in d) = 0 then
      raise exception 'order_public_json: order_items join not found';
    end if;
    d := replace(d, '''image_path'', pr.image_path,', '''image_path'', coalesce(pv.image_path, pr.image_path),');
    d := replace(d, 'from public.order_items i left join public.products pr on pr.id = i.product_id',
                    'from public.order_items i left join public.products pr on pr.id = i.product_id'
                    || ' left join public.product_variants pv on pv.id = i.variant_id');
    execute d;
  end if;
end $$;
