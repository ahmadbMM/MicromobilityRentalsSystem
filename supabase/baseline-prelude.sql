-- What a Supabase project has before our own schema, for scripts/db-replay.sh on a plain or a supabase/postgres database.
-- Never run on a real project: it already has all of this.
set client_min_messages = warning;
do $$
declare r text;
begin
  foreach r in array array['anon', 'authenticated', 'service_role', 'authenticator', 'supabase_auth_admin', 'supabase_storage_admin'] loop
    if not exists (select 1 from pg_roles where rolname = r) then execute format('create role %I nologin', r); end if;
  end loop;
end $$;
create schema if not exists auth;
create schema if not exists storage;
create schema if not exists extensions;
create schema if not exists realtime;
create schema if not exists supabase_migrations;
create table if not exists supabase_migrations.schema_migrations (version text primary key, statements text[], name text);

create table if not exists auth.users (id uuid primary key, email text, phone text, raw_user_meta_data jsonb, raw_app_meta_data jsonb,
  encrypted_password text, created_at timestamptz default now(), updated_at timestamptz default now(), last_sign_in_at timestamptz);
create table if not exists auth.identities (id uuid primary key default gen_random_uuid(), provider_id text, user_id uuid references auth.users(id) on delete cascade,
  identity_data jsonb, provider text, created_at timestamptz default now(), updated_at timestamptz default now(), last_sign_in_at timestamptz);
create table if not exists storage.buckets (id text primary key, name text, public boolean default false, file_size_limit bigint, allowed_mime_types text[]);
create table if not exists storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text references storage.buckets(id), name text, owner uuid,
  metadata jsonb, created_at timestamptz default now(), updated_at timestamptz default now());

do $$
begin
  if to_regprocedure('auth.uid()') is null then
    execute $f$create function auth.uid() returns uuid language sql stable as $b$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $b$ $f$;
  end if;
  if to_regprocedure('auth.role()') is null then
    execute $f$create function auth.role() returns text language sql stable as $b$ select nullif(current_setting('request.jwt.claim.role', true), '') $b$ $f$;
  end if;
  if to_regprocedure('auth.jwt()') is null then
    execute $f$create function auth.jwt() returns jsonb language sql stable as $b$ select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb $b$ $f$;
  end if;
end $$;

-- Each only where the server has it (a plain Postgres has pgcrypto alone).
do $$
declare e text;
begin
  foreach e in array array['pgcrypto', 'uuid-ossp', 'pg_trgm', 'unaccent', 'btree_gist'] loop
    if exists (select 1 from pg_available_extensions where name = e) and not exists (select 1 from pg_extension where extname = e) then
      execute format('create extension %I with schema extensions', e);
    end if;
  end loop;
  foreach e in array array['pg_cron', 'pg_net'] loop
    begin
      if exists (select 1 from pg_available_extensions where name = e) then execute format('create extension if not exists %I', e); end if;
    exception when others then raise notice '%: %', e, sqlerrm;
    end;
  end loop;
  if not exists (select 1 from pg_publication where pubname = 'supabase_realtime') then create publication supabase_realtime; end if;
end $$;
grant usage on schema public, extensions to anon, authenticated, service_role;
