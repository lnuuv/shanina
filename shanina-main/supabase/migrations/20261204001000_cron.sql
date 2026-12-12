-- =====================================================================
-- 1000 cron — scheduled maintenance through pg_cron (Supabase: Database → Extensions → pg_cron)
-- Jobs call internal.run_job() as the database owner: no user session, no JWT, no auth.uid().
-- Times are UTC. Amman is UTC+3 → 21:05 UTC = 00:05 in Amman.
-- If pg_cron is unavailable this migration does nothing; run the jobs from the dashboard instead.
-- =====================================================================
do $outer$
begin
  if not exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    raise notice 'pg_cron not available: scheduled jobs not installed.';
    return;
  end if;
  create extension if not exists pg_cron;
  perform cron.unschedule(jobid) from cron.job where jobname in ('mad-write-off-expired', 'mad-purge-old-data');
  -- Daily just after midnight Amman: write off expired batches (each one its own ledger row).
  perform cron.schedule('mad-write-off-expired', '5 21 * * *', $job$select internal.run_job('write_off_expired', 'cron')$job$);
  -- Weekly (Friday early morning): retention purge.
  perform cron.schedule('mad-purge-old-data', '30 0 * * 5', $job$select internal.run_job('purge_old_data', 'cron')$job$);
end
$outer$;
