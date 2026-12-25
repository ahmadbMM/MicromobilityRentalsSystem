# Supabase migrations — workflow

All schema changes from now on live here as timestamped SQL files managed by the
[Supabase CLI](https://supabase.com/docs/guides/local-development/overview). One-time setup:

```bash
npm i -g supabase          # or: brew install supabase/tap/supabase
supabase login
supabase link --project-ref qpffkzmsfyilicwcsszz
```

## Capture the baseline (do this once, before the first new migration)

Production already has a schema built up from hand-run scripts (see `sql/applied/`).
Snapshot it so the database can be rebuilt from this repository. With `pg_dump` 17 and the Session pooler address
(Supabase > Connect), from the repository's root:

```bash
DB_URL='postgres://...' scripts/db-baseline.sh      # writes supabase/baseline/schema.sql (no rows) and applied.txt
```

Read the diff (the repository is public; the script stops at anything that looks like a key, a number or an address), then
commit `supabase/baseline/`. From then on `.github/workflows/database.yml` builds an empty Postgres from the baseline and every
newer migration whenever a migration is pushed (`scripts/db-replay.sh`, which runs on a Mac too) and checks what came out. It is
a record, never something to run on production. Take a new one now and then: the replay gets shorter.

## Making a change

```bash
supabase migration new add_thing        # creates supabase/migrations/<timestamp>_add_thing.sql
# write the SQL in that file (additive-only house rule: new tables/columns/policies,
# no destructive rewrites of live tables)
supabase db push                        # applies pending migrations to the linked project
```

Test on the staging project first (`ariyvnxeywozmwxmylhb`): `supabase link` to staging,
`db push`, verify the app, then re-link and push to prod. Commit the migration file in the
same PR as the app change that needs it.

## What is checked without a database (`npm run lint`)

- `check:migrations`: every file has its own 14-digit version, a new file is numbered after the newest one on main (one that is
  already applied somewhere says so in it: `-- number below main: <reason>`), and a function that takes `p_token` checks it.
- `check:functions`: a function's last definition keeps the `security definer`, `set search_path` and `revoke` it had.
- Deliberate exceptions, with the reason: `scripts/migration-checks-allow.json`.

`database.yml` also runs squawk on new files (locks on live tables; warnings) and Supabase's advisors on staging
(`scripts/db-advisors.mjs`, accepted findings in `scripts/db-advisors-allow.json`).

## Rules

1. Never edit an applied migration — write a new one.
2. Additive-only against live tables (matches the platform house rule).
3. Anything touching RLS/policies follows the SECURITY-RUNBOOK staging-first procedure.
4. The dashboard SQL editor is for reading, not schema changes.
