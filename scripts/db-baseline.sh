#!/usr/bin/env bash
# Writes the structure of a database (production) into supabase/baseline/: schema.sql, no rows, and applied.txt, the
# migrations it already holds. With it scripts/db-replay.sh can build the database from the repository. Run it once, and again
# whenever a fresh starting point is wanted. It only reads.
#
#   DB_URL='postgres://...' scripts/db-baseline.sh        (Supabase > Connect > Session pooler; needs pg_dump 17 or newer)
#
# The repository is public: the address stays in the environment, and the script stops when the dump holds anything that
# looks like a key, a phone number or an email address outside the company's own.
set -euo pipefail
cd "$(dirname "$0")/.."
: "${DB_URL:?DB_URL is not set}"
out="${BASELINE_DIR:-supabase/baseline}"
tmp=$(mktemp -d)
trap 'rm -f "$tmp/schema.sql" "$tmp/applied.txt"; rmdir "$tmp"' EXIT

pg_dump "$DB_URL" --schema=public --schema-only --no-owner --no-publications --no-subscriptions > "$tmp/schema.sql"
psql "$DB_URL" -X -q -At -c 'select version from supabase_migrations.schema_migrations order by version' > "$tmp/applied.txt"
# The empty database already has the schema and pg_dump's random \restrict keys would change every time.
sed -i.bak -E -e '/^CREATE SCHEMA public;$/d' -e '/^\\(un)?restrict /d' "$tmp/schema.sql" && rm -f "$tmp/schema.sql.bak"

look='eyJ[A-Za-z0-9_-]{20,}|sk_(live|test)_[A-Za-z0-9]{8,}|sb_secret_[A-Za-z0-9_]{8,}|-----BEGIN [A-Z ]*PRIVATE KEY|postgres(ql)?://[^ ]*:[^ ]*@|discord(app)?\.com/api/webhooks/|(\+966|00966)5[0-9]{8}|[A-Za-z0-9._%+-]+@(gmail|hotmail|outlook|yahoo|icloud)\.[a-z]+'
if hits=$(grep -nE "$look" "$tmp/schema.sql"); then
  echo "db-baseline: not written, these lines may hold something private (their numbers only):" >&2
  printf '%s\n' "$hits" | cut -d: -f1 | head -40 | tr '\n' ' ' >&2; echo >&2
  exit 1
fi
[ -s "$tmp/applied.txt" ] || { echo "db-baseline: the migration ledger is empty" >&2; exit 1; }
mkdir -p "$out"
cp "$tmp/schema.sql" "$out/schema.sql"; cp "$tmp/applied.txt" "$out/applied.txt"
echo "db-baseline: $(wc -l < "$out/schema.sql" | tr -d ' ') lines, $(wc -l < "$out/applied.txt" | tr -d ' ') migrations. Read the diff, then commit $out."
