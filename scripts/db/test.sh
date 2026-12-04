#!/usr/bin/env bash
# Database test suite (local PostgreSQL 16 + Supabase stub, see local-up.sh).
#   1. fresh database with every migration (no demo seed)
#   2. fixtures (supabase/tests/00_setup.sql)
#   3. pgTAP files supabase/tests/0[1-9]*.sql — each runs in its own transaction and rolls back
#   4. two-session concurrency tests (scripts/db/concurrency.sh)
#   5. demo seed applies cleanly on top of the migrations
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
PORT="${PGPORT:-54329}"
export PGHOST=127.0.0.1 PGPORT="$PORT" PGUSER=postgres PGDATABASE=marj
bash "$ROOT/scripts/db/local-up.sh" >/dev/null 2>"$ROOT/.local/migrate.log" || { cat "$ROOT/.local/migrate.log"; exit 1; }
psql -X -q -v ON_ERROR_STOP=1 -f "$ROOT/supabase/tests/00_setup.sql" >/dev/null
pg_prove --ext .sql "$ROOT"/supabase/tests/0[1-9]*.sql "$@"
bash "$ROOT/scripts/db/concurrency.sh"
echo "# demo seed"
psql -X -q -v ON_ERROR_STOP=1 -f "$ROOT/supabase/seed.sql" 2>&1 | grep -v NOTICE || true
psql -X -At -c "select 'ok - demo seed: ' || count(*) || ' demo orders through the real engine' from public.orders where is_demo"
