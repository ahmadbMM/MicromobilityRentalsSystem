#!/usr/bin/env bash
# One encrypted copy of the whole database, rows included, in private storage: .github/workflows/backup.yml runs it every
# night, and it runs from a Mac the same way. It only reads the database. What leaves the machine is encrypted for one age
# key whose private half is with the owner, so neither GitHub nor the storage can read it. scripts/db-restore.sh is the way back.
#
#   BACKUP_DB_URL          a login that may only read (OPERATIONS-TODO.md, section 6b)
#   BACKUP_AGE_RECIPIENT   age1...  (age-keygen's public key)
#   BACKUP_S3_ENDPOINT, BACKUP_S3_BUCKET, AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY   the private bucket (Cloudflare R2)
#   BACKUP_DIR             instead of the bucket: a folder outside this repository
#   BACKUP_NOTES           an empty private folder for scripts/db-backup-check.sh, which opens the copy and counts it: the copy
#                          is then encrypted for a second key made here for this one run, and the rows of every table are counted
#                          in the very moment the copy is of. That key is deleted with the folder; the storage never sees it.
#
# Pictures and proofs (Supabase Storage files) are not in it, only their names.
set -euo pipefail
: "${BACKUP_DB_URL:?}" "${BACKUP_AGE_RECIPIENT:?}"
repo=$(cd "$(dirname "$0")/.." && pwd -P)
name="micromobility-$(date -u +%Y-%m-%dT%H%M%S)Z.dump.age"
if [ -n "${BACKUP_DIR:-}" ]; then
  dir=$(cd "$BACKUP_DIR" && pwd -P)
  case "$dir/" in "$repo"/*) echo "db-backup: $dir is inside the repository, which is public" >&2; exit 2 ;; esac
else
  : "${BACKUP_S3_ENDPOINT:?}" "${BACKUP_S3_BUCKET:?}" "${AWS_ACCESS_KEY_ID:?}" "${AWS_SECRET_ACCESS_KEY:?}"
  dir=$(mktemp -d)
  trap 'rm -f "$dir/$name" "$part" "$part.err"; rmdir "$dir"' EXIT
fi
umask 077
part="$dir/.$name.$$" # its name only once it is whole
to=(--recipient "$BACKUP_AGE_RECIPIENT") as=() hold=''
if [ -n "${BACKUP_NOTES:-}" ]; then
  notes=$(cd "$BACKUP_NOTES" && pwd -P)
  case "$notes/" in "$repo"/*) echo "db-backup: $notes is inside the repository, which is public" >&2; exit 2 ;; esac
  age-keygen -o "$notes/key" 2>/dev/null
  to+=(--recipient "$(age-keygen -y "$notes/key")")
  mkfifo "$notes/ask"
  exec 9<>"$notes/ask"
  psql "$BACKUP_DB_URL" -X -q -At -F ' ' -v ON_ERROR_STOP=1 <"$notes/ask" >"$notes/said" 2>/dev/null 9>&- & hold=$!
  cat >&9 <<'SQL'
set idle_in_transaction_session_timeout = 0;
set statement_timeout = 0;
begin isolation level repeatable read read only;
select 'at', pg_export_snapshot();
SQL
  for _ in $(seq 60); do grep -q '^at ' "$notes/said" && break; kill -0 "$hold" 2>/dev/null || break; sleep 1; done
  at=$(sed -n 's/^at //p' "$notes/said")
  [ -n "$at" ] || { echo "db-backup: the database did not say which moment the copy is of" >&2; exit 1; }
  as=(--snapshot="$at")
  cat >&9 <<'SQL'
select 'role', r.rolname from pg_roles r where r.oid in (select unnest(polroles) from pg_policy) order by 2;
select 'rows', n.nspname || '.' || c.relname, (xpath('/row/n/text()', query_to_xml(format('select count(*) as n from only %I.%I', n.nspname, c.relname), false, true, '')))[1]::text
  from pg_class c join pg_namespace n on n.oid = c.relnamespace
 where n.nspname in ('public', 'auth', 'storage', 'supabase_migrations') and c.relkind = 'r'
   and not exists (select 1 from pg_depend d where d.classid = 'pg_class'::regclass and d.objid = c.oid and d.deptype = 'e') order by 2;
select 'end';
SQL
fi
# Encrypted on the way to the disk: the readable dump is never a file. pg_dump's own words can hold names of rows: kept off a public log.
if ! pg_dump "$BACKUP_DB_URL" --format=custom --no-owner ${as[@]+"${as[@]}"} --schema=public --schema=auth --schema=storage --schema=supabase_migrations 2>"$part.err" \
    | age --encrypt "${to[@]}" --output "$part"; then
  why=$(grep -oE 'server version mismatch|does not exist|permission denied for [a-z]+|password authentication failed|could not translate host name|timeout expired|Connection refused' "$part.err" | head -1 || true)
  rm -f "$part" "$part.err"
  echo "db-backup: pg_dump failed (${why:-run it from a Mac to see why})" >&2; exit 1
fi
rm -f "$part.err"
size=$(wc -c < "$part" | tr -d ' ')
[ "$size" -gt "${BACKUP_MIN_BYTES:-1000000}" ] || { rm -f "$part"; echo "db-backup: only $size bytes: not a whole database" >&2; exit 1; }
mv "$part" "$dir/$name"
if [ -z "${BACKUP_DIR:-}" ]; then
  aws s3 cp "$dir/$name" "s3://$BACKUP_S3_BUCKET/db/$name" --endpoint-url "$BACKUP_S3_ENDPOINT" --region auto --only-show-errors
fi
if [ -n "$hold" ]; then
  printf 'commit;\n\\q\n' >&9 # the counting ends before the line is hung up
  wait "$hold" || { echo "db-backup: the rows could not be counted" >&2; exit 1; }
  exec 9>&-
  sum=$(openssl dgst -sha256 -r "$dir/$name"); printf '%s %s\n' "$name" "${sum%% *}" > "$notes/copy"
fi
echo "db-backup: $name, $((size / 1024 / 1024)) MB, encrypted"
