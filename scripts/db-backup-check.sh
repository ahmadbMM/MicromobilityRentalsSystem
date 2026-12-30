#!/usr/bin/env bash
# Opens the copy scripts/db-backup.sh has just stored and counts it: a copy nobody ever opened is a hope, not a backup.
# It brings the stored file back, decrypts it with that run's own key, puts it into an empty Postgres made here for this alone
# and compares the rows of every table with what the database held in the moment the copy was made.
#
#   BACKUP_NOTES=<the same folder> BACKUP_OUT=<file for the result> scripts/db-backup-check.sh   (and the BACKUP_S3_ or BACKUP_DIR of db-backup.sh)
#
# The log says whether it opened and at which step it stopped, never a table's name, a number or a row: it is public. The result
# file holds {"opened":true,"tables":..,"rows":..} or {"opened":false,"why":".."} for the admins' card (scripts/ops-report.mjs).
# The Postgres listens on no network, and it, the copy and the key are deleted at the end, whatever came of it.
# What this cannot prove is that the owner's own key opens the copy: that is the drill (OPERATIONS-TODO.md, section 6b).
# Needs age and the programs of Postgres 17 or newer (initdb, pg_ctl, pg_restore, psql).
set -euo pipefail
: "${BACKUP_NOTES:?}" "${BACKUP_OUT:?}"
umask 077
notes=$(cd "$BACKUP_NOTES" && pwd -P)
box=$(mktemp -d "${TMPDIR:-/tmp}/mmb.XXXXXX")
done_() {
  [ ! -f "$box/data/postmaster.pid" ] || pg_ctl -D "$box/data" -m immediate stop >/dev/null 2>&1 || true
  rm -rf "$box"; rm -f "$notes/key" "$notes/ask" "$notes/said" "$notes/copy"
}
trap done_ EXIT
no() { printf '{"opened":false,"why":"%s"}\n' "$1" > "$BACKUP_OUT"; echo "::error::db-backup-check: the copy did not open ($1)"; exit 1; }

read -r name sum < "$notes/copy" 2>/dev/null || no fetch
if [ -n "${BACKUP_DIR:-}" ]; then
  cp "$BACKUP_DIR/$name" "$box/copy.age" 2>/dev/null || no fetch
else
  aws s3 cp "s3://$BACKUP_S3_BUCKET/db/$name" "$box/copy.age" --endpoint-url "$BACKUP_S3_ENDPOINT" --region auto --only-show-errors 2>/dev/null || no fetch
fi
got=$(openssl dgst -sha256 -r "$box/copy.age"); [ "${got%% *}" = "$sum" ] || no differs

export PGHOST="$box" PGPORT=5432 PGUSER=postgres PGDATABASE=postgres PGOPTIONS='-c client_min_messages=error'
unset PGPASSWORD PGSERVICE
{ initdb -D "$box/data" -U postgres -A trust -E UTF8 --locale=C --no-sync &&
  pg_ctl -D "$box/data" -w -l "$box/log" -o "-c listen_addresses='' -k '$box' -c fsync=off -c full_page_writes=off -c max_wal_size=4GB" start; } >/dev/null 2>&1 || no server
run() { psql -X -q -At -F ' ' -v ON_ERROR_STOP=1 "$@" 2>/dev/null; }
# What a Supabase project has around the copied schemas: its roles and its extensions.
{ printf '%s\n' anon authenticated service_role; sed -n 's/^role //p' "$notes/said"; } | sort -u | while read -r r; do
  [ "$r" = postgres ] || run -v r="$r" <<<'create role :"r" nologin;'
done || no server
run -c 'create schema extensions' -c 'drop schema public' || no server
for e in pgcrypto uuid-ossp pg_trgm unaccent btree_gist citext; do run -c "create extension \"$e\" with schema extensions" || true; done

rc=0; set +e
age --decrypt --identity "$notes/key" "$box/copy.age" 2>"$box/age" | pg_restore --no-owner --no-privileges --exit-on-error --dbname postgres >/dev/null 2>"$box/err"
rc=("${PIPESTATUS[@]}"); set -e
grep -q '^age: error' "$box/age" && no decrypt # its own words: another key, or a file that is cut or changed
[ "${rc[1]}" = 0 ] || no restore

run > "$box/now" <<'SQL' || no count
select 'rows', n.nspname || '.' || c.relname, (xpath('/row/n/text()', query_to_xml(format('select count(*) as n from only %I.%I', n.nspname, c.relname), false, true, '')))[1]::text
  from pg_class c join pg_namespace n on n.oid = c.relnamespace
 where n.nspname in ('public', 'auth', 'storage', 'supabase_migrations') and c.relkind = 'r'
   and not exists (select 1 from pg_depend d where d.classid = 'pg_class'::regclass and d.objid = c.oid and d.deptype = 'e') order by 2;
SQL
grep -q '^end$' "$notes/said" || no count
[ "$(grep '^rows ' "$notes/said" | LC_ALL=C sort)" = "$(LC_ALL=C sort "$box/now")" ] || no count
awk '{ n++; r += $3 } END { if (!n || !r) exit 1; printf "{\"opened\":true,\"tables\":%d,\"rows\":%d}\n", n, r }' "$box/now" > "$BACKUP_OUT" || no count
echo "db-backup-check: the stored copy opened, and every table holds as many rows as the database did"
