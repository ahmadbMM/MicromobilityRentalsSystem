-- ============================================================================
-- KAUST Triathlon Transport: the driver's and the bus's documents for everyone on the bus (the user, 2026-12-02 night:
-- "show these for people reserving the bus — اكتب لهم ان لازم يقدموا على قيت باس بمعلوماتهم ومعلومات السواق عن طريق
-- الفندق"). Riders apply for their KAUST gate pass through their hotel with their own details and the driver's, so a
-- rider holding a live bus seat (kt_trans 'bus' or 'both' on the bus session) sees the full pictures staff uploaded.
-- PRIVACY: the pictures are personal data (an Iqama, a licence, a registration). They live only in this table, never in
-- the repository, the app's files or any cache: readable by staff and, through a token-checked call, by a rider holding a
-- live bus seat on that session; deleted two days after the session's date (a daily job).
--   1. public.kt_bus_docs (id, session_id -> sessions on delete cascade, sort, label, img data URL <= 3,000,000 chars,
--      created_at). RLS on, no policies, nothing granted to anon or authenticated: functions only.
--   2. staff_kt_bus_docs_put(p_session, p_label, p_img) -> id; staff_kt_bus_docs_del(p_id); staff_kt_bus_docs(p_session)
--      -> (id, label, img, sort). Staff who may edit Sessions (_staff_mod('sessions', true)) write; any staff who may see
--      Sessions read. A ktbus bus session only.
--   3. customer_kt_bus_docs(p_id, p_token) -> jsonb [{label, img}] for the rider's live bus seat on a ktbus bus session
--      whose date is no more than one day past; else []. Never a cached answer (the app keeps it in memory only).
--   4. _kt_bus_docs_purge(): deletes the pictures of sessions dated more than two days ago; cron 'mm-kt-bus-docs' daily.
-- Built on 20261202230000_ktbus_two_sessions (_kt_veh). Undo: select cron.unschedule('mm-kt-bus-docs'); drop table
--   public.kt_bus_docs cascade; drop function public.staff_kt_bus_docs_put(text,text,text), public.staff_kt_bus_docs_del(text),
--   public.staff_kt_bus_docs(text), public.customer_kt_bus_docs(text,text), public._kt_bus_docs_purge().
-- ============================================================================
begin;
set local lock_timeout = '5s';

-- ── 1. The table ──────────────────────────────────────────────────────────────
create table if not exists public.kt_bus_docs (
  id         text primary key default gen_random_uuid()::text,
  session_id text not null references public.sessions(id) on delete cascade,
  sort       int not null default 0,
  label      text,
  img        text not null check (img ~ '^data:image/(jpeg|png|webp);base64,' and length(img) <= 3000000),
  created_at timestamptz not null default now()
);
create index if not exists kt_bus_docs_session on public.kt_bus_docs (session_id, sort);
alter table public.kt_bus_docs enable row level security;
revoke all on table public.kt_bus_docs from public, anon, authenticated;
comment on table public.kt_bus_docs is
  'KAUST Triathlon Transport: the driver''s ID / licence and the bus registration pictures for a bus session. Personal data: functions only, deleted two days after the session (20261202235000).';

-- ── 2. Staff ──────────────────────────────────────────────────────────────────
create or replace function public.staff_kt_bus_docs_put(p_session text, p_label text, p_img text)
 returns text
 language plpgsql
 security definer
 set search_path to 'public', 'extensions'
as $function$
declare v_id text; v_img text := nullif(btrim(coalesce(p_img, '')), '');
begin
  if not coalesce((select public._staff_mod('sessions', true)), false) then
    raise exception 'STAFF_ONLY: staff only' using errcode = '42501';
  end if;
  if not exists (select 1 from sessions s where s.id = p_session and coalesce(s.ride_kind, '') = 'ktbus')
     or _kt_veh(p_session) <> 'bus' then
    raise exception 'NOT_KTBUS' using errcode = 'P0001', detail = 'NOT_KTBUS';
  end if;
  if v_img is null or v_img !~ '^data:image/(jpeg|png|webp);base64,' or length(v_img) > 3000000 then
    raise exception 'BAD_INPUT' using errcode = '22023', detail = 'img';
  end if;
  insert into kt_bus_docs (session_id, sort, label, img)
  values (p_session, coalesce((select max(sort) + 1 from kt_bus_docs where session_id = p_session), 0),
          left(nullif(btrim(coalesce(p_label, '')), ''), 80), v_img)
  returning id into v_id;
  return v_id;
end $function$;
revoke all on function public.staff_kt_bus_docs_put(text, text, text) from public, anon;
grant execute on function public.staff_kt_bus_docs_put(text, text, text) to authenticated;

create or replace function public.staff_kt_bus_docs_del(p_id text)
 returns boolean
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
begin
  if not coalesce((select public._staff_mod('sessions', true)), false) then
    raise exception 'STAFF_ONLY: staff only' using errcode = '42501';
  end if;
  delete from kt_bus_docs where id = p_id;
  return found;
end $function$;
revoke all on function public.staff_kt_bus_docs_del(text) from public, anon;
grant execute on function public.staff_kt_bus_docs_del(text) to authenticated;

create or replace function public.staff_kt_bus_docs(p_session text)
 returns table(id text, label text, img text, sort integer)
 language plpgsql
 stable
 security definer
 set search_path to 'public'
as $function$
begin
  if not coalesce((select public._staff_mod('sessions')), false) then
    raise exception 'STAFF_ONLY: staff only' using errcode = '42501';
  end if;
  return query select d.id, d.label, d.img, d.sort from kt_bus_docs d where d.session_id = p_session order by d.sort, d.created_at;
end $function$;
revoke all on function public.staff_kt_bus_docs(text) from public, anon;
grant execute on function public.staff_kt_bus_docs(text) to authenticated;

-- ── 3. The rider holding a bus seat ───────────────────────────────────────────
create or replace function public.customer_kt_bus_docs(p_id text, p_token text)
 returns jsonb
 language plpgsql
 stable
 security definer
 set search_path to 'public', 'extensions'
as $function$
begin
  if p_id is null or p_token is null or not _cust_token_ok(p_id, p_token) then return '[]'::jsonb; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object('label', d.label, 'img', d.img) order by d.session_id, d.sort, d.created_at)
      from kt_bus_docs d
     where d.session_id in (
       select q.session_id from queue_entries q join sessions s on s.id = q.session_id
        where q.customer_id = p_id
          and q.kt_trans in ('bus', 'both')
          and coalesce(q.status, '') not in ('cancelled', 'removed', 'noshow')
          and coalesce(s.ride_kind, '') = 'ktbus' and _kt_veh(s.id) = 'bus'
          and coalesce(s.session_date, '0000-00-00') >= to_char((now() at time zone 'Asia/Riyadh')::date - 1, 'YYYY-MM-DD'))
  ), '[]'::jsonb);
end $function$;
revoke all on function public.customer_kt_bus_docs(text, text) from public;
grant execute on function public.customer_kt_bus_docs(text, text) to anon, authenticated;

-- ── 4. Gone two days after the session ────────────────────────────────────────
create or replace function public._kt_bus_docs_purge()
 returns integer
 language sql
 security definer
 set search_path to 'public'
as $function$
  with x as (delete from kt_bus_docs d using sessions s
              where s.id = d.session_id
                and coalesce(s.session_date, '9999-12-31') < to_char((now() at time zone 'Asia/Riyadh')::date - 2, 'YYYY-MM-DD')
             returning 1)
  select count(*)::integer from x;
$function$;
revoke all on function public._kt_bus_docs_purge() from public, anon, authenticated;

do $cron$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'mm-kt-bus-docs';
    perform cron.schedule('mm-kt-bus-docs', '50 0 * * *', $j$select public._kt_bus_docs_purge()$j$);
  end if;
end $cron$;

-- ── checks ─────────────────────────────────────────────────────────────────────
do $chk$
declare f text;
begin
  if not (select relrowsecurity from pg_class where oid = 'public.kt_bus_docs'::regclass) then
    raise exception 'kt_bus_docs has no row level security';
  end if;
  if exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'kt_bus_docs') then
    raise exception 'kt_bus_docs has a policy: it is to be read through functions only';
  end if;
  if has_table_privilege('anon', 'public.kt_bus_docs', 'select') or has_table_privilege('authenticated', 'public.kt_bus_docs', 'select') then
    raise exception 'kt_bus_docs is readable by a client role';
  end if;
  foreach f in array array['staff_kt_bus_docs_put','staff_kt_bus_docs_del','staff_kt_bus_docs','customer_kt_bus_docs','_kt_bus_docs_purge'] loop
    if not exists (select 1 from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = f and p.prosecdef
                     and exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c like 'search_path=%')) then
      raise exception '% is missing, or lost SECURITY DEFINER or its search_path', f;
    end if;
  end loop;
  if has_function_privilege('anon', 'public.staff_kt_bus_docs(text)', 'execute')
     or has_function_privilege('anon', 'public.staff_kt_bus_docs_put(text,text,text)', 'execute')
     or has_function_privilege('anon', 'public.staff_kt_bus_docs_del(text)', 'execute')
     or has_function_privilege('anon', 'public._kt_bus_docs_purge()', 'execute') then
    raise exception 'a staff function is callable without a staff sign-in';
  end if;
  if not has_function_privilege('anon', 'public.customer_kt_bus_docs(text,text)', 'execute') then
    raise exception 'customer_kt_bus_docs is not callable by the app';
  end if;
end $chk$;

insert into supabase_migrations.schema_migrations (version, name)
values ('20261202235000', 'ktbus_bus_docs')
on conflict (version) do nothing;

notify pgrst, 'reload schema';
commit;
