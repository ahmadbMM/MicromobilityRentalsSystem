#!/usr/bin/env bash
# Puts a backup of scripts/db-backup.sh into an EMPTY database and says how long it took and how many rows came back: the
# drill (once now, then twice a year) and the real thing. It never touches production: a database that holds bookings is refused.
#
#   scripts/db-restore.sh <file.dump.age> <private key file> <address of an empty database>
#
# Needs age and pg_restore 17 or newer. The private key file is age-keygen's, kept in the password manager.
set -euo pipefail
[ $# -eq 3 ] || { sed -n '2,8p' "$0"; exit 2; }
file=$1 key=$2 url=$3 t0=$(date +%s)
case "$url" in *qpffkzmsfyilicwcsszz*) echo "db-restore: that is production" >&2; exit 2 ;; esac
run() { psql "$url" -X -q -At -v ON_ERROR_STOP=1 "$@"; }
if [ "$(run -c "select count(*) from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r'")" != 0 ]; then
  echo "db-restore: that database is not empty" >&2; exit 2
fi
list=$(mktemp); trap 'rm -f "$list"' EXIT
# On a new Supabase project auth and storage already have their tables: their rows are added, their structure is left alone.
have=$(run -c "select count(*) from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'auth' and c.relname = 'users'")
if [ "$have" = 0 ]; then
  run -c 'create schema if not exists extensions' -c 'create extension if not exists pgcrypto with schema extensions' -c 'drop schema public'
  for r in anon authenticated service_role; do run -c "do \$\$ begin if not exists (select 1 from pg_roles where rolname = '$r') then create role $r nologin; end if; end \$\$"; done
  age --decrypt --identity "$key" "$file" | pg_restore --no-owner --exit-on-error --dbname "$url"
else
  age --decrypt --identity "$key" "$file" | pg_restore --no-owner --data-only --disable-triggers --schema=auth --table=users --table=identities --dbname "$url" || echo "db-restore: some sign-ins did not come back, see above"
  age --decrypt --identity "$key" "$file" | pg_restore --no-owner --schema=public --schema=supabase_migrations --dbname "$url" 2>&1 | grep -v 'already exists' | cut -c1-300 | head -60 || true
fi
echo "rows now in it:"
run -F ' ' -c "select c.relname, (xpath('/row/n/text()', query_to_xml(format('select count(*) as n from public.%I', c.relname), false, true, '')))[1]::text::bigint as n
  from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind = 'r' order by 2 desc limit 12"
echo "db-restore: $(( $(date +%s) - t0 )) seconds"
