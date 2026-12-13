-- Delivery is switched off for now: orders are collected from the store. Everything delivery-related
-- (zones, the "delivery" order type, its settings) stays in the database untouched, ready to be switched back on.
-- Meanwhile every customer records where they live when they register (governorate → area → street), so the
-- business can plan a delivery service later. The dashboard shows these locations on the Delivery page.

-- 1. Where the customer lives (own row editable by the customer, readable by staff)
alter table public.profiles
  add column if not exists governorate text check (governorate is null or length(governorate) <= 40),
  add column if not exists area        text check (area is null or length(area) <= 80),
  add column if not exists street      text check (street is null or length(street) <= 120),
  add column if not exists location_updated_at timestamptz;

grant update (governorate, area, street, location_updated_at) on public.profiles to authenticated;

-- New accounts: copy the location given at sign-up (trimmed and cut to the column limits, never failing a sign-up).
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  m jsonb := coalesce(new.raw_user_meta_data, '{}');
  v_gov text := nullif(left(btrim(coalesce(m ->> 'governorate', '')), 40), '');
  v_area text := nullif(left(btrim(coalesce(m ->> 'area', '')), 80), '');
  v_street text := nullif(left(btrim(coalesce(m ->> 'street', '')), 120), '');
begin
  insert into public.profiles (id, full_name, phone, governorate, area, street, location_updated_at)
  values (new.id, m ->> 'full_name', m ->> 'phone', v_gov, v_area, v_street,
          case when v_gov is not null then now() end)
  on conflict do nothing;
  return new;
end $$;

-- 2. Pickup only: the store takes orders for collection; home delivery is kept but disabled.
update public.order_types set is_enabled = (key = 'pickup') where key in ('delivery', 'pickup');
-- "Shipped" is the hand-over step of a pickup order.
update public.order_statuses set name_en = 'Ready for pickup', name_ar = 'جاهز للاستلام' where key = 'shipped';

-- 3. Customer locations for the dashboard's Delivery page (team accounts excluded).
create or replace function public.admin_customer_locations() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.require_access(public.is_staff());
  return coalesce((
    select jsonb_agg(jsonb_build_object(
             'id', p.id, 'full_name', p.full_name, 'phone', p.phone,
             'governorate', p.governorate, 'area', p.area, 'street', p.street,
             'updated_at', coalesce(p.location_updated_at, p.created_at))
           order by coalesce(p.location_updated_at, p.created_at) desc)
      from public.profiles p
     where p.governorate is not null
       and not exists (select 1 from public.user_roles r where r.user_id = p.id)), '[]');
end $$;
revoke all on function public.admin_customer_locations() from public, anon;
grant execute on function public.admin_customer_locations() to authenticated;
