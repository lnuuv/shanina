-- =====================================================================
-- 0700 jobs — secure internal execution for scheduled maintenance
--
-- Template problem (08_jobs.sql + assert_allowed): write_off_expired() and purge_old_data()
-- relied on "no auth.uid() means trusted caller". Scheduled jobs therefore depended on the
-- absence of a user context, and the same rule opened those functions to any non-user caller.
--
-- Now:
--   • The work lives in schema "internal" (not exposed by the API, no grants to API roles).
--   • pg_cron calls internal.run_job(...) as the database owner — no JWT, no auth.uid().
--   • Users trigger the same work through public wrappers that strictly require a role.
--   • Every run is recorded in public.job_runs (source cron/manual, result, error).
--   • Each expired batch is written off in its own sub-transaction: one failure is logged
--     and never blocks the others, and every write-off is an independent ledger row.
-- =====================================================================

create function internal.write_off_expired(p_source text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare b record; v_qty numeric; n int := 0; v_value numeric := 0; v_errors jsonb := '[]';
begin
  for b in select id, inventory_id, unit_cost, lot_number from public.inventory_batches
            where quantity > 0 and expiry_date < public.local_today()
            order by expiry_date, id
  loop
    begin
      -- Same lock order as sales (item row, then batch); re-read the balance under the lock so a
      -- concurrent adjustment can never make the write-off larger than what is left.
      perform 1 from public.inventory where id = b.inventory_id for update;
      select quantity into v_qty from public.inventory_batches where id = b.id for update;
      continue when coalesce(v_qty, 0) <= 0;
      insert into public.inventory_transactions (inventory_id, batch_id, type, quantity, reason, source)
      values (b.inventory_id, b.id, 'waste_expired', -v_qty,
              'expired · lot ' || b.lot_number || ' · ' || p_source, case when p_source = 'cron' then 'job' else 'user' end);
      n := n + 1;
      v_value := v_value + v_qty * coalesce(b.unit_cost, 0);
    exception when others then
      v_errors := v_errors || jsonb_build_object('batch_id', b.id, 'error', sqlerrm);
    end;
  end loop;
  return jsonb_build_object('batches', n, 'value', round(v_value, 3), 'errors', v_errors);
end $$;

create function internal.purge_old_data() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  cfg jsonb := coalesce(public.setting('retention'), '{}');
  n_rl int := 0; n_pay int := 0; n_audit int := 0; n_news int := 0; n_cust int := 0; c record;
begin
  delete from public.rate_limits
   where window_start < now() - make_interval(hours => coalesce((cfg ->> 'rate_limits_hours')::int, 24));
  get diagnostics n_rl = row_count;

  if (cfg ->> 'payment_payload_days') is not null then
    update public.payments set provider_payload = null
     where provider_payload is not null
       and created_at < now() - make_interval(days => (cfg ->> 'payment_payload_days')::int);
    get diagnostics n_pay = row_count;
  end if;

  if (cfg ->> 'unsubscribed_newsletter_days') is not null then
    delete from public.newsletter_subscribers
     where unsubscribed_at < now() - make_interval(days => (cfg ->> 'unsubscribed_newsletter_days')::int);
    get diagnostics n_news = row_count;
  end if;

  if (cfg ->> 'audit_log_days') is not null then
    perform set_config('app.allow_purge', 'on', true);
    delete from public.audit_log where changed_at < now() - make_interval(days => (cfg ->> 'audit_log_days')::int);
    get diagnostics n_audit = row_count;
    perform set_config('app.allow_purge', 'off', true);
  end if;

  if (cfg ->> 'anonymize_inactive_customers_days') is not null then
    for c in
      select cu.id from public.customers cu
       where cu.phone not like 'deleted:%' and not cu.is_demo
         and cu.created_at < now() - make_interval(days => (cfg ->> 'anonymize_inactive_customers_days')::int)
         and not exists (select 1 from public.orders o where o.customer_id = cu.id
                          and o.created_at >= now() - make_interval(days => (cfg ->> 'anonymize_inactive_customers_days')::int))
    loop
      perform internal.anonymize_customer(c.id);
      n_cust := n_cust + 1;
    end loop;
  end if;

  return jsonb_build_object('rate_limits', n_rl, 'payment_payloads', n_pay, 'audit_log', n_audit,
                            'newsletter', n_news, 'customers_anonymized', n_cust);
end $$;

-- Runs a job, records the outcome, never raises (so cron keeps a clean log).
create function internal.run_job(p_job text, p_source text default 'cron') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_run bigint; v_result jsonb;
begin
  insert into public.job_runs (job, source, run_by) values (p_job, p_source, (select auth.uid())) returning id into v_run;
  begin
    v_result := case p_job
      when 'write_off_expired' then internal.write_off_expired(p_source)
      when 'purge_old_data' then internal.purge_old_data()
      else null end;
    if v_result is null then raise exception 'unknown_job'; end if;
    update public.job_runs set finished_at = clock_timestamp(), ok = true, result = v_result where id = v_run;
  exception when others then
    update public.job_runs set finished_at = clock_timestamp(), ok = false, error = sqlerrm where id = v_run;
    v_result := jsonb_build_object('error', sqlerrm);
  end;
  return v_result;
end $$;

-- Manual triggers from the dashboard (strict role checks).
create function public.write_off_expired() returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  perform public.require_access(public.is_warehouse());
  return internal.run_job('write_off_expired', 'manual');
end $$;

create function public.purge_old_data() returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  perform public.require_access(public.is_admin());
  return internal.run_job('purge_old_data', 'manual');
end $$;
