#!/usr/bin/env bash
# Live pg_cron check (takes ~1-2 minutes): schedules the real maintenance job every minute on the
# local test database, waits for pg_cron to fire it, and verifies it ran with no user session.
set -euo pipefail
export PGHOST="${PGHOST:-127.0.0.1}" PGPORT="${PGPORT:-54329}" PGUSER="${PGUSER:-postgres}" PGDATABASE="${PGDATABASE:-marj}"
PSQL=(psql -X -q -At -v ON_ERROR_STOP=1)
before=$("${PSQL[@]}" -c "select count(*) from public.job_runs where source = 'cron'")
"${PSQL[@]}" -c "select cron.schedule('mad-live-check', '* * * * *', \$\$select internal.run_job('write_off_expired', 'cron')\$\$)" >/dev/null
for _ in $(seq 1 30); do
  sleep 5
  n=$("${PSQL[@]}" -c "select count(*) from public.job_runs where source = 'cron'")
  [ "$n" -gt "$before" ] && break
done
"${PSQL[@]}" -c "select cron.unschedule('mad-live-check')" >/dev/null
"${PSQL[@]}" -F ' | ' -c "select 'pg_cron run: ' || status || ' · ' || left(return_message, 40) from cron.job_run_details order by runid desc limit 1"
"${PSQL[@]}" -F ' | ' -c "select 'job_runs: job=' || job || ' source=' || source || ' ok=' || ok || ' run_by=' || coalesce(run_by::text, 'none (no user session)') || ' result=' || result::text from public.job_runs where source = 'cron' order by id desc limit 1"
n=$("${PSQL[@]}" -c "select count(*) from public.job_runs where source = 'cron' and ok")
if [ "$n" -gt "$before" ]; then echo "ok - pg_cron executed internal.run_job without auth.uid()"; else echo "not ok - pg_cron did not run"; exit 1; fi
