-- Security events: suspicious or sensitive activity seen by the web server (failed sign-ins, rate-limit hits,
-- refused dashboard access, rejected uploads, team password changes...). Written only by the server with the
-- service-role key; read only by admins through admin_security_events(). Kept 180 days.

create table public.security_events (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  kind text not null check (kind ~ '^[a-z_]{3,40}$'),
  severity text not null default 'warn' check (severity in ('info', 'warn', 'high')),
  ip text check (char_length(ip) <= 64),
  user_id uuid references auth.users (id) on delete set null,
  email text check (char_length(email) <= 254),
  detail jsonb not null default '{}'
);
create index security_events_created_idx on public.security_events (created_at desc);
create index security_events_kind_idx on public.security_events (kind, created_at desc);
create index security_events_user_idx on public.security_events (user_id);

alter table public.security_events enable row level security;
revoke all on public.security_events from public, anon, authenticated;

create function public.log_security_event(
  p_kind text, p_severity text default 'warn', p_ip text default null, p_user_id uuid default null,
  p_email text default null, p_detail jsonb default '{}'
) returns void
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.security_events (kind, severity, ip, user_id, email, detail)
  values (left(p_kind, 40), case when p_severity in ('info', 'warn', 'high') then p_severity else 'warn' end,
          left(p_ip, 64), p_user_id, left(lower(btrim(p_email)), 254),
          case when octet_length(coalesce(p_detail, '{}')::text) <= 2000 then coalesce(p_detail, '{}') else '{}' end);
  -- retention: 180 days
  delete from public.security_events where created_at < now() - interval '180 days';
end $$;
revoke execute on function public.log_security_event(text, text, text, uuid, text, jsonb) from public, anon, authenticated;
grant execute on function public.log_security_event(text, text, text, uuid, text, jsonb) to service_role;

-- Dashboard view (admins only): the latest events, a 24-hour summary per kind, and the busiest addresses.
create function public.admin_security_events(p jsonb default '{}') returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.require_access(public.is_admin());
  return jsonb_build_object(
    'events', coalesce((select jsonb_agg(jsonb_build_object('id', e.id, 'created_at', e.created_at, 'kind', e.kind,
                         'severity', e.severity, 'ip', e.ip, 'email', e.email, 'detail', e.detail,
                         'user', coalesce(pr.full_name, u.email)) order by e.id desc)
                       from (select * from public.security_events order by id desc limit 150) e
                       left join public.profiles pr on pr.id = e.user_id left join auth.users u on u.id = e.user_id), '[]'),
    'last24h', coalesce((select jsonb_object_agg(kind, n) from (
                          select kind, count(*) n from public.security_events
                           where created_at > now() - interval '24 hours' group by kind) s), '{}'),
    'high24h', (select count(*) from public.security_events where severity = 'high' and created_at > now() - interval '24 hours'),
    'top_ips', coalesce((select jsonb_agg(jsonb_build_object('ip', ip, 'n', n) order by n desc) from (
                          select ip, count(*) n from public.security_events
                           where ip is not null and severity <> 'info' and created_at > now() - interval '24 hours'
                           group by ip order by count(*) desc limit 5) t), '[]')
  );
end $$;
revoke execute on function public.admin_security_events(jsonb) from public, anon;
grant execute on function public.admin_security_events(jsonb) to authenticated;

-- rate_limits is only ever touched by SECURITY DEFINER functions; say so explicitly (silences the "RLS without policy" notice).
create policy rate_limits_no_direct_access on public.rate_limits for all to anon, authenticated using (false) with check (false);

-- Ends every session of a user (their refresh tokens stop working; an access token already issued lasts until it
-- expires, one hour at most). Used after an admin sets a team member's password. Server (service role) only.
create function public.revoke_user_sessions(p_user_id uuid) returns integer
language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  delete from auth.sessions where user_id = p_user_id;
  get diagnostics n = row_count;
  return n;
end $$;
revoke execute on function public.revoke_user_sessions(uuid) from public, anon, authenticated;
grant execute on function public.revoke_user_sessions(uuid) to service_role;
