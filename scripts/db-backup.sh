#!/usr/bin/env bash
# One encrypted copy of the whole database, rows included, in private storage: .github/workflows/backup.yml runs it every
# night, and it runs from a Mac the same way. It only reads the database. What leaves the machine is encrypted for one age
# key whose private half is with the owner, so neither GitHub nor the storage can read it. scripts/db-restore.sh is the way back.
#
#   BACKUP_DB_URL          a login that may only read (OPERATIONS-TODO.md, section 6b)
#   BACKUP_AGE_RECIPIENT   age1...  (age-keygen's public key)
#   BACKUP_S3_ENDPOINT, BACKUP_S3_BUCKET, AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY   the private bucket (Cloudflare R2)
#   BACKUP_DIR             instead of the bucket: a folder outside this repository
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
# Encrypted on the way to the disk: the readable dump is never a file. pg_dump's own words can hold names of rows: kept off a public log.
if ! pg_dump "$BACKUP_DB_URL" --format=custom --no-owner --schema=public --schema=auth --schema=storage --schema=supabase_migrations 2>"$part.err" \
    | age --encrypt --recipient "$BACKUP_AGE_RECIPIENT" --output "$part"; then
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
echo "db-backup: $name, $((size / 1024 / 1024)) MB, encrypted"
