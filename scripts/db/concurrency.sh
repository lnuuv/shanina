#!/usr/bin/env bash
# Real concurrency tests: separate database sessions racing for the same stock / discount.
# Requires the fixtures from supabase/tests/00_setup.sql (run through scripts/db/test.sh).
set -uo pipefail
export PGHOST="${PGHOST:-127.0.0.1}" PGPORT="${PGPORT:-54329}" PGUSER="${PGUSER:-postgres}" PGDATABASE="${PGDATABASE:-marj}"
PSQL=(psql -X -q -At -v ON_ERROR_STOP=1)
fail=0
T="$(mktemp -d)"; trap 'rm -rf "$T"' EXIT
check() { if [ "$2" = "$3" ]; then echo "ok - $1"; else echo "not ok - $1 (have: $2, want: $3)"; fail=1; fi; }

"${PSQL[@]}" <<'SQL'
insert into public.products (id, category_id, slug, name_en, name_ar, base_price) values
  ('2c000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', 'tst-last', 'Last unit', 'آخر قطعة', 3.000),
  ('2c000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000001', 'tst-five', 'Five units', 'خمس قطع', 3.000);
update public.inventory set track_stock = true where product_id = '2c000000-0000-4000-8000-000000000001';
insert into public.inventory_transactions (inventory_id, type, quantity, reason)
select id, 'opening', 1, 'race fixture' from public.inventory where product_id = '2c000000-0000-4000-8000-000000000001';
update public.inventory set track_stock = true, track_batches = true where product_id = '2c000000-0000-4000-8000-000000000002';
insert into public.inventory_batches (id, inventory_id, lot_number, expiry_date, initial_quantity)
select '4c000000-0000-4000-8000-000000000001', id, 'R5', public.local_today() + 5, 5 from public.inventory where product_id = '2c000000-0000-4000-8000-000000000002';
insert into public.inventory_transactions (inventory_id, batch_id, type, quantity, reason)
select id, '4c000000-0000-4000-8000-000000000001', 'opening', 5, 'race fixture' from public.inventory where product_id = '2c000000-0000-4000-8000-000000000002';
insert into public.discount_codes (code, type, value, max_uses) values ('RACE', 'fixed', 0.5, 1);
SQL

order_sql() { # $1 product, $2 phone, $3 extra json, $4 hold seconds
  cat <<SQL
begin;
select 'placed ' || (public.place_order(tests.order_payload('[{"product_id": "$1", "quantity": 1}]', '$2', '$3'::jsonb)) ->> 'reference');
select pg_sleep($4);
commit;
SQL
}
run() { order_sql "$@" | "${PSQL[@]}" 2>&1 | grep -oE "placed MAD-[0-9A-F]+|ERROR: +[a-z_]+" | sed 's/ERROR: */error /'; }

echo "# concurrency: last unit, two sessions"
run 2c000000-0000-4000-8000-000000000001 0795000001 '{}' 1.5 > $T/race_a.txt &
sleep 0.4
run 2c000000-0000-4000-8000-000000000001 0795000002 '{}' 0 > $T/race_b.txt
wait
check "first session gets the last unit" "$(cut -c1-6 $T/race_a.txt)" "placed"
check "second session waits for the lock, then sees no stock" "$(cat $T/race_b.txt)" "error out_of_stock"
check "stock never negative" "$("${PSQL[@]}" -c "select quantity::int from public.inventory where product_id = '2c000000-0000-4000-8000-000000000001'")" "0"

echo "# concurrency: single-use discount, two sessions"
run 20000000-0000-4000-8000-000000000002 0795000003 '{"discount_code": "RACE"}' 1.5 > $T/race_c.txt &
sleep 0.4
run 20000000-0000-4000-8000-000000000002 0795000004 '{"discount_code": "RACE"}' 0 > $T/race_d.txt
wait
check "first session uses the code" "$(cut -c1-6 $T/race_c.txt)" "placed"
check "second session is refused" "$(cat $T/race_d.txt)" "error invalid_discount"
check "code used exactly once" "$("${PSQL[@]}" -c "select used_count from public.discount_codes where code = 'RACE'")" "1"

echo "# concurrency: 10 parallel buyers, 5 units (batch-tracked)"
for i in $(seq 10 19); do
  ( run 2c000000-0000-4000-8000-000000000002 07950000$i '{}' 0.2 > "$T/race_p$i.txt" ) &
done
wait
placed=$(cat $T/race_p1*.txt | grep -c placed)
refused=$(cat $T/race_p1*.txt | grep -c "error out_of_stock")
check "exactly 5 orders succeed" "$placed" "5"
check "the other 5 are refused as out of stock" "$refused" "5"
check "batch emptied, never below zero" "$("${PSQL[@]}" -c "select quantity::int from public.inventory_batches where id = '4c000000-0000-4000-8000-000000000001'")" "0"
check "ledger matches: 5 sale rows" "$("${PSQL[@]}" -c "select count(*) from public.inventory_transactions where batch_id = '4c000000-0000-4000-8000-000000000001' and type = 'sale'")" "5"
echo "# concurrency: same two items in opposite line order (deadlock pattern), 8 sessions"
M=20000000-0000-4000-8000-000000000001; B=20000000-0000-4000-8000-000000000002
for i in $(seq 20 27); do
  if [ $((i % 2)) -eq 0 ]; then items="[{\"product_id\": \"$M\", \"quantity\": 1}, {\"product_id\": \"$B\", \"quantity\": 1}]"
  else items="[{\"product_id\": \"$B\", \"quantity\": 1}, {\"product_id\": \"$M\", \"quantity\": 1}]"; fi
  ( printf "begin;\nselect 'placed ' || (public.place_order(tests.order_payload('%s', '07950000%s')) ->> 'reference');\nselect pg_sleep(0.2);\ncommit;\n" "$items" "$i" \
      | "${PSQL[@]}" 2>&1 | grep -oE "placed MAD-[0-9A-F]+|ERROR: +[a-z_ ]+" > "$T/mix$i.txt" ) &
done
wait
check "all 8 mixed orders succeed (no deadlock)" "$(cat "$T"/mix*.txt | grep -c placed)" "8"
check "no deadlocks reported" "$(cat "$T"/mix*.txt | grep -c deadlock)" "0"
exit $fail
