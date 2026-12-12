#!/usr/bin/env bash
# Local PostgreSQL 16 for development & tests (NOT used in production).
# Starts a throwaway cluster, applies the Supabase stub + every migration, and optionally the demo seed.
#   bash scripts/db/local-up.sh            # fresh database with migrations
#   bash scripts/db/local-up.sh --seed     # ... plus supabase/seed.sql (demo content)
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
PGBIN="${PGBIN:-/usr/lib/postgresql/16/bin}"
DATA="${PGDATA_DIR:-$ROOT/.local/pgdata}"
PORT="${PGPORT:-54329}"
DB="${PGDATABASE:-marj}"
SOCK="$ROOT/.local/pgsock"

as_pg() { if [ "$(id -u)" = "0" ]; then runuser -u postgres -- "$@"; else "$@"; fi; }

mkdir -p "$ROOT/.local" "$SOCK"
if [ "$(id -u)" = "0" ]; then chown postgres "$ROOT/.local" "$SOCK"; fi

if [ ! -s "$DATA/PG_VERSION" ]; then
  as_pg "$PGBIN/initdb" -D "$DATA" -U postgres --auth=trust -E UTF8 --locale=C.UTF-8 >/dev/null
  cat >> "$DATA/postgresql.conf" <<CONF
listen_addresses = '127.0.0.1'
port = $PORT
unix_socket_directories = '$SOCK'
shared_preload_libraries = 'pg_cron'
cron.database_name = '$DB'
timezone = 'UTC'
CONF
fi
# pg_cron runs jobs in background workers (no network login needed locally).
grep -q "cron.use_background_workers" "$DATA/postgresql.conf" || cat >> "$DATA/postgresql.conf" <<CONF
cron.use_background_workers = on
max_worker_processes = 20
CONF

if ! as_pg "$PGBIN/pg_ctl" -D "$DATA" status >/dev/null 2>&1; then
  as_pg "$PGBIN/pg_ctl" -D "$DATA" -l "$ROOT/.local/postgres.log" -w start >/dev/null
elif ! psql -X -At -h 127.0.0.1 -p "$PORT" -U postgres -d postgres -c "show cron.use_background_workers" 2>/dev/null | grep -q on; then
  as_pg "$PGBIN/pg_ctl" -D "$DATA" -l "$ROOT/.local/postgres.log" -w restart >/dev/null
fi

PSQL=(psql -X -q -v ON_ERROR_STOP=1 -h 127.0.0.1 -p "$PORT" -U postgres)
"${PSQL[@]}" -d postgres -c "drop database if exists $DB with (force)" -c "create database $DB"
"${PSQL[@]}" -d "$DB" -f "$ROOT/scripts/db/supabase-stub.sql"
for f in "$ROOT"/supabase/migrations/*.sql; do
  "${PSQL[@]}" -d "$DB" -f "$f"
done
if [ "${1:-}" = "--seed" ]; then
  "${PSQL[@]}" -d "$DB" -f "$ROOT/supabase/seed.sql"
fi
echo "postgres://postgres@127.0.0.1:$PORT/$DB ready"
