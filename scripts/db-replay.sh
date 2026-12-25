#!/usr/bin/env bash
# Builds the database from the repository on an EMPTY one: the baseline (supabase/baseline/schema.sql, production's structure
# as scripts/db-baseline.sh wrote it), then every migration the baseline does not hold yet, in order, then the checks.
# A migration that only works because of something made by hand on production stops here, not on the night it is applied.
#
#   DB_URL=postgres://postgres:postgres@127.0.0.1:5432/postgres scripts/db-replay.sh
#
# Run by .github/workflows/database.yml in a throwaway Postgres. It refuses any other machine.
set -euo pipefail
cd "$(dirname "$0")/.."
base="${BASELINE_DIR:-supabase/baseline}" migrations="${MIGRATIONS_DIR:-supabase/migrations}"
: "${DB_URL:?DB_URL is not set}"
case "$DB_URL" in
  *@127.0.0.1[:/]*|*@localhost[:/]*) ;;
  *) echo "db-replay: only a throwaway database on this machine (127.0.0.1)" >&2; exit 2 ;;
esac
[ -s "$base/schema.sql" ] && [ -s "$base/applied.txt" ] || { echo "db-replay: no baseline yet ($base/schema.sql, applied.txt): see supabase/migrations/README.md"; exit 0; }

run() { psql "$DB_URL" -X -q -v ON_ERROR_STOP=1 "$@"; }
if [ "$(run -At -c "select count(*) from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind = 'r'")" != 0 ]; then
  echo "db-replay: this database is not empty" >&2; exit 2
fi

echo "the baseline"
run -f supabase/baseline-prelude.sql
run -f "$base/schema.sql" > /dev/null
while read -r v; do [ -z "$v" ] || echo "insert into supabase_migrations.schema_migrations (version) values ('$v') on conflict do nothing;"; done < "$base/applied.txt" | run

n=0
for f in "$migrations"/[0-9]*.sql; do
  v=$(basename "$f"); v=${v%%_*}
  if grep -qx "$v" "$base/applied.txt"; then continue; fi
  # Files for the staging database alone (online payments, the store) say so in their name or their header.
  if [[ "$f" == *_staging.sql ]] || head -8 "$f" | grep -q 'STAGING ONLY'; then echo "skipped, staging only: $(basename "$f")"; continue; fi
  echo "$(basename "$f")"
  run -f "$f" 2>&1 >/dev/null | cut -c1-300 | tail -20
  n=$((n + 1))
done
echo "db-replay: the baseline and $n migration(s) apply on an empty database"

drift=$(run -At -F ' | ' -f supabase/checks/security-attributes.sql | cut -c1-300)
missing=$(printf '%s\n' "$drift" | grep -c 'MISSING FROM DATABASE' || true) # the staging-only ones, or one the list still names after a drop
wrong=$(printf '%s\n' "$drift" | grep 'expected' | head -40 || true)
echo "db-replay: $missing function(s) of supabase/checks/security-attributes.sql are not in this database"
if [ -n "$wrong" ]; then printf 'db-replay: these lost or gained SECURITY DEFINER:\n%s\n' "$wrong" >&2; exit 1; fi
echo "db-replay: every function there keeps its attributes"
