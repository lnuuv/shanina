-- =====================================================================
-- 0200 core — roles, settings, phone numbers, rate limits, audit, immutability
-- Adapted from template 02_functions_core.sql.
--
-- SECURITY CHANGE vs template: the template's assert_allowed() let any caller WITHOUT
-- a user (auth.uid() is null) through, assuming it was the server or a cron job. That made
-- every privileged function fully open to anyone the function was ever granted to by mistake.
-- Here every privileged entry point checks the caller's role strictly (require_access), and
-- scheduled jobs run through the non-exposed "internal" schema instead (see 0700).
-- Error messages are stable English keys (e.g. out_of_stock) that the UI translates.
-- =====================================================================

-- Non-exposed schema for engine code and jobs. PostgREST only exposes "public".
create schema if not exists internal;
revoke all on schema internal from public;
-- Functions created here later are never executable by API roles unless granted explicitly.
alter default privileges in schema internal revoke execute on functions from public;

-- ============ Generic helpers ============
create function public.set_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin new.updated_at := now(); return new; end $$;

create function public.has_role(p_role public.app_role) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.user_roles where user_id = (select auth.uid()) and role = p_role)
$$;

create function public.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$ select public.has_role('admin'::public.app_role) $$;

-- Order desk: admin + staff
create function public.is_staff() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.user_roles where user_id = (select auth.uid()) and role in ('admin', 'staff'))
$$;

-- Stock & purchasing: admin + warehouse
create function public.is_warehouse() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.user_roles where user_id = (select auth.uid()) and role in ('admin', 'warehouse'))
$$;

-- Anyone on the team
create function public.is_team() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.user_roles where user_id = (select auth.uid()))
$$;

create function public.my_roles() returns text[]
language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(role::text order by role), '{}') from public.user_roles where user_id = (select auth.uid())
$$;

-- Strict guard: a signed-in user with the right role, nothing else.
create function public.require_access(p_ok boolean) returns void
language plpgsql stable set search_path = '' as $$
begin
  if (select auth.uid()) is null or not coalesce(p_ok, false) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
end $$;

create function public.setting(p_key text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select value from public.store_settings where key = p_key
$$;

create function public.money_round(n numeric) returns numeric
language sql stable security definer set search_path = '' as $$
  select round(n, coalesce((public.setting('currency') ->> 'decimals')::int, 3))
$$;

create function public.try_uuid(p text) returns uuid
language plpgsql immutable set search_path = '' as $$
begin return p::uuid; exception when others then return null; end $$;

create function public.store_timezone() returns text
language sql stable security definer set search_path = '' as $$
  select coalesce(public.setting('hours') ->> 'timezone', 'Asia/Amman')
$$;

-- "Today" in the store's timezone (expiry dates are local dates).
create function public.local_today() returns date
language sql stable security definer set search_path = '' as $$
  select (now() at time zone public.store_timezone())::date
$$;

create function public.new_reference(p_prefix text) returns text
language sql volatile set search_path = '' as $$
  select upper(p_prefix) || '-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8))
$$;

-- ============ Phone normalisation ============
-- 0791234567, 00962791234567, +962 79 123 4567, ٠٧٩١٢٣٤٥٦٧ → +962791234567. null if invalid.
create function public.normalize_phone(p text) returns text
language plpgsql stable security definer set search_path = '' as $$
declare
  cfg   jsonb := coalesce(public.setting('phone'), '{}');
  cc    text  := nullif(regexp_replace(coalesce(cfg ->> 'country_code', ''), '[^0-9]', '', 'g'), '');
  trunk text  := coalesce(cfg ->> 'trunk_prefix', '0');
  s     text;
begin
  s := translate(coalesce(p, ''), '٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹', '01234567890123456789');
  s := regexp_replace(s, '[^0-9+]', '', 'g');
  if s = '' then return null; end if;
  if s like '00%' then
    s := '+' || substr(s, 3);
  elsif s not like '+%' then
    if cc is null then
      s := '+' || s;
    elsif s like cc || '%' and length(s) >= length(cc) + 8 then
      s := '+' || s;
    elsif trunk <> '' and s like trunk || '%' then
      s := '+' || cc || substr(s, length(trunk) + 1);
    else
      s := '+' || cc || s;
    end if;
  end if;
  if cc is not null and trunk <> '' and s like '+' || cc || trunk || '%' then
    s := '+' || cc || substr(s, length(cc) + length(trunk) + 2);
  end if;
  if s !~ '^\+[1-9][0-9]{7,14}$' then return null; end if;
  return s;
end $$;

create function public.normalize_phone_column() returns trigger
language plpgsql set search_path = '' as $$
declare v text;
begin
  if new.phone is null or new.phone like 'deleted:%' then return new; end if;
  v := public.normalize_phone(new.phone);
  if v is null then
    if tg_argv[0] = 'strict' then raise exception 'invalid_phone'; end if;
    return new;
  end if;
  new.phone := v;
  return new;
end $$;
create trigger customers_phone before insert or update of phone on public.customers
  for each row execute function public.normalize_phone_column('strict');
create trigger suppliers_phone before insert or update of phone on public.suppliers
  for each row execute function public.normalize_phone_column('lenient');
create trigger profiles_phone before insert or update of phone on public.profiles
  for each row execute function public.normalize_phone_column('lenient');

-- ============ Rate limiting ============
-- Records one hit; raises rate_limited past p_max within the window. p_max null/0 = no limit.
-- The client IP is passed in by the application server (the only caller of the public
-- order/track endpoints), so limits apply to real visitors, not to the server's own IP.
create function public.rate_limit_hit(p_bucket text, p_key text, p_max int, p_window_seconds int) returns void
language plpgsql security definer set search_path = '' as $$
declare v_hits int;
begin
  if p_key is null or btrim(p_key) = '' or coalesce(p_max, 0) <= 0 then return; end if;
  insert into public.rate_limits as r (bucket, key, window_start, hits) values (p_bucket, p_key, now(), 1)
  on conflict (bucket, key) do update
    set hits = case when r.window_start < now() - make_interval(secs => p_window_seconds) then 1 else r.hits + 1 end,
        window_start = case when r.window_start < now() - make_interval(secs => p_window_seconds) then now() else r.window_start end
  returning hits into v_hits;
  if v_hits > p_max then raise exception 'rate_limited'; end if;
end $$;

-- Peek without counting: true when the key is currently over its limit.
create function public.rate_limit_blocked(p_bucket text, p_key text, p_max int, p_window_seconds int) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(p_max, 0) > 0 and p_key is not null and exists (
    select 1 from public.rate_limits
     where bucket = p_bucket and key = p_key and hits >= p_max
       and window_start >= now() - make_interval(secs => p_window_seconds))
$$;

-- ============ Opening hours ============
-- No "days" object configured = always open (hours not yet confirmed by the business).
create function public.is_open_at(p_at timestamptz) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare
  h jsonb := public.setting('hours');
  loc timestamp; t time; d jsonb; y jsonb; o time; c time;
begin
  if h is null or jsonb_typeof(h -> 'days') is distinct from 'object' or h -> 'days' = '{}'::jsonb then return true; end if;
  loc := p_at at time zone coalesce(h ->> 'timezone', 'Asia/Amman');
  t := loc::time;
  d := h -> 'days' -> lower(to_char(loc, 'dy'));
  y := h -> 'days' -> lower(to_char(loc - interval '1 day', 'dy'));
  if d ? 'open' and d ? 'close' and not coalesce((d ->> 'closed')::boolean, false) then
    o := (d ->> 'open')::time; c := (d ->> 'close')::time;
    if c > o then
      if t >= o and t < c then return true; end if;
    elsif t >= o then
      return true;
    end if;
  end if;
  if y ? 'open' and y ? 'close' and not coalesce((y ->> 'closed')::boolean, false) then
    o := (y ->> 'open')::time; c := (y ->> 'close')::time;
    if c <= o and t < c then return true; end if;
  end if;
  return false;
end $$;

create function public.is_open_now() returns boolean
language sql stable security definer set search_path = '' as $$ select public.is_open_at(now()) $$;

create function public.can_transition(p_from text, p_to text) returns boolean
language sql stable security definer set search_path = '' as $$
  select p_from is not distinct from p_to
      or (not exists (select 1 from public.order_status_transitions where from_status = p_from)
          or exists (select 1 from public.order_status_transitions where from_status = p_from and to_status = p_to))
$$;

-- ============ Accounts ============
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, full_name, phone)
  values (new.id, new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'phone')
  on conflict do nothing;
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

-- The last admin can never be removed or demoted (also blocks deleting that auth user).
create function public.protect_last_admin() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if old.role = 'admin' and (tg_op = 'DELETE' or new.role <> 'admin' or new.user_id <> old.user_id)
     and not exists (select 1 from public.user_roles where role = 'admin' and user_id <> old.user_id) then
    raise exception 'last_admin';
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end $$;
create trigger user_roles_last_admin before update or delete on public.user_roles
  for each row execute function public.protect_last_admin();

-- ============ updated_at ============
do $$ declare t text; begin
  foreach t in array array['profiles', 'products', 'customers', 'orders', 'payments', 'inventory', 'store_settings',
                           'suppliers', 'purchase_orders'] loop
    execute format('create trigger set_updated_at before update on public.%I for each row execute function public.set_updated_at()', t);
  end loop;
end $$;

-- ============ Audit log ============
-- Stores only changed fields (before/after), who and when. Counters with their own ledgers are skipped.
create function public.audit_row() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  ignored text[] := array['updated_at', 'quantity', 'used_count', 'quantity_received', 'subtotal', 'total'];
  o jsonb := case when tg_op <> 'INSERT' then to_jsonb(old) end;
  n jsonb := case when tg_op <> 'DELETE' then to_jsonb(new) end;
  r jsonb := coalesce(n, o);
  d_old jsonb; d_new jsonb;
begin
  if tg_op = 'UPDATE' then
    select jsonb_object_agg(k, o -> k), jsonb_object_agg(k, n -> k) into d_old, d_new
      from jsonb_object_keys(n) k
     where k <> all (ignored) and (n -> k) is distinct from (o -> k);
    if d_new is null then return null; end if;
  else
    d_old := o; d_new := n;
  end if;
  insert into public.audit_log (table_name, record_id, action, old_data, new_data, changed_by)
  values (tg_table_name, coalesce(r ->> 'id', r ->> 'key', r ->> 'user_id', r ->> 'code'), tg_op, d_old, d_new, (select auth.uid()));
  return null;
end $$;

do $$ declare t text; begin
  foreach t in array array['products', 'product_variants', 'product_options', 'option_groups', 'categories',
                           'store_settings', 'discount_codes', 'user_roles', 'order_types', 'order_statuses',
                           'inventory', 'inventory_batches', 'suppliers', 'supplier_items', 'purchase_orders',
                           'purchase_order_items', 'delivery_zones', 'refunds'] loop
    execute format('create trigger audit after insert or update or delete on public.%I for each row execute function public.audit_row()', t);
  end loop;
end $$;

-- Ledgers are append-only. Corrections are new rows.
create function public.forbid_change() returns trigger
language plpgsql set search_path = '' as $$
begin
  if current_setting('app.allow_purge', true) = 'on' then
    return case when tg_op = 'DELETE' then old else new end;   -- retention purge / demo purge only
  end if;
  raise exception 'immutable_record';
end $$;
do $$ declare t text; begin
  foreach t in array array['inventory_transactions', 'audit_log', 'order_status_history', 'order_return_items'] loop
    execute format('create trigger immutable before update or delete on public.%I for each row execute function public.forbid_change()', t);
  end loop;
end $$;

-- ============ Payment data protection ============
create function public.strip_sensitive(j jsonb) returns jsonb
language plpgsql immutable set search_path = '' as $$
declare k text; v jsonb; out jsonb;
  pat constant text := '(card|pan$|cvv|cvc|csc|expiry|exp_month|exp_year|expiration|security_code|account_number|iban|password|secret|pin$)';
begin
  if j is null then return null; end if;
  if jsonb_typeof(j) = 'object' then
    out := '{}';
    for k, v in select * from jsonb_each(j) loop
      if lower(k) !~ pat then out := out || jsonb_build_object(k, public.strip_sensitive(v)); end if;
    end loop;
    return out;
  elsif jsonb_typeof(j) = 'array' then
    select coalesce(jsonb_agg(public.strip_sensitive(e)), '[]') into out from jsonb_array_elements(j) e;
    return out;
  end if;
  return j;
end $$;

create function public.sanitize_payment() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.provider_payload := public.strip_sensitive(new.provider_payload);
  return new;
end $$;
create trigger payments_sanitize before insert or update of provider_payload on public.payments
  for each row execute function public.sanitize_payment();

-- ============ Small rules ============
create function public.check_option_defaults() returns trigger
language plpgsql set search_path = '' as $$
declare v_max int; v_n int;
begin
  select max_select into v_max from public.option_groups where id = new.group_id;
  select count(*) into v_n from public.product_options where group_id = new.group_id and is_default and id <> new.id;
  if v_max is not null and v_n + 1 > v_max then raise exception 'too_many_defaults'; end if;
  return new;
end $$;
create trigger product_options_defaults before insert or update of is_default, group_id on public.product_options
  for each row when (new.is_default) execute function public.check_option_defaults();

create function public.single_default_address() returns trigger
language plpgsql set search_path = '' as $$
begin
  update public.addresses set is_default = false where user_id = new.user_id and id <> new.id and is_default;
  return new;
end $$;
create trigger addresses_single_default before insert or update of is_default on public.addresses
  for each row when (new.is_default) execute function public.single_default_address();

create function public.set_default_address(p_id uuid) returns void
language sql security invoker set search_path = '' as $$
  update public.addresses set is_default = true where id = p_id and user_id = (select auth.uid());
$$;
