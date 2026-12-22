-- ============================================================================
-- T-shirt collected (the user, 2026-12-22: "when checking in saturday ride of 26/12 add a t shirt collection option
-- for staff to choose if a customer collected a shirt or not and make it visible on his card and row and modifiable
-- easily").
--
--  1. queue_entries.shirt_got_at / shirt_got_by: when, and by which staff account, the rider of this booking took
--     their T-shirt (null = not yet). Read and written only through the two functions below (no column grants).
--  2. staff_shirt_sizes(p_session) (replaced) returns {c, s, g} per booked account: g is true when one of the
--     account's live bookings on the session is marked collected. Apps that do not know g ignore it.
--  3. staff_set_shirt_got(p_session, p_customer, p_got) marks (true) or unmarks (false) every live booking of the
--     account on a session that asks the size (ask_shirt); returns the new state. Staff only; on the first-names-only
--     desk allow-list (a collected mark is not personal contact data).
--
-- Rollback: drop function if exists public.staff_set_shirt_got(text, text, boolean);
--   restore staff_shirt_sizes from 20261218160000; remove 'staff_set_shirt_got' from _pii_min_rpcs;
--   alter table public.queue_entries drop column if exists shirt_got_at, drop column if exists shirt_got_by;
-- Idempotent.
-- ============================================================================

begin;

alter table public.queue_entries add column if not exists shirt_got_at timestamptz;
alter table public.queue_entries add column if not exists shirt_got_by text;
comment on column public.queue_entries.shirt_got_at is
  'When the rider of this booking collected the ride''s T-shirt (staff_set_shirt_got, 20261222120000); null = not yet.';
comment on column public.queue_entries.shirt_got_by is
  'The staff account (auth uid) that marked the T-shirt collected (20261222120000).';

create or replace function public.staff_shirt_sizes(p_session text)
 returns jsonb
 language sql
 stable
 security definer
 set search_path to 'public'
as $function$
  -- (20261222120000) g: the T-shirt is collected on one of the account's live bookings
  select coalesce(jsonb_agg(jsonb_build_object('c', x.cid, 's', x.sz, 'g', x.got) order by x.cid), '[]'::jsonb)
    from (select q.customer_id as cid, max(c.shirt_size) as sz, bool_or(q.shirt_got_at is not null) as got
            from queue_entries q join customers c on c.id = q.customer_id
           where q.session_id = p_session and coalesce(is_staff(), false)
             and coalesce(q.status, '') not in ('cancelled', 'removed')
           group by q.customer_id) x
$function$;
revoke execute on function public.staff_shirt_sizes(text) from public, anon;
grant  execute on function public.staff_shirt_sizes(text) to authenticated;

create or replace function public.staff_set_shirt_got(p_session text, p_customer text, p_got boolean)
 returns boolean
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
-- (20261222120000)
begin
  if not coalesce(is_staff(), false) then raise exception 'STAFF_ONLY' using errcode = '42501'; end if;
  if p_got is null then raise exception 'BAD_INPUT' using errcode = '22023', detail = 'got'; end if;
  if not exists (select 1 from sessions where id = p_session and ask_shirt) then
    raise exception 'NOT_FOUND' using errcode = 'P0002', detail = 'session';
  end if;
  update queue_entries
     set shirt_got_at = case when p_got then coalesce(shirt_got_at, now()) end,
         shirt_got_by = case when p_got then coalesce(shirt_got_by, auth.uid()::text) end
   where session_id = p_session and customer_id = p_customer
     and coalesce(status, '') not in ('cancelled', 'removed');
  if not found then raise exception 'NOT_FOUND' using errcode = 'P0002', detail = 'booking'; end if;
  return p_got;
end $function$;
revoke execute on function public.staff_set_shirt_got(text, text, boolean) from public, anon;
grant  execute on function public.staff_set_shirt_got(text, text, boolean) to authenticated;

do $do$
declare d text;
begin
  d := pg_get_functiondef('public._pii_min_rpcs()'::regprocedure);
  if position('staff_set_shirt_got' in d) > 0 then return; end if;
  if (length(d) - length(replace(d, $a$'staff_set_shirt',$a$, ''))) / length($a$'staff_set_shirt',$a$) <> 1 then
    raise exception 'anchor not found exactly once in _pii_min_rpcs';
  end if;
  d := replace(d, $a$'staff_set_shirt',$a$, $b$'staff_set_shirt', 'staff_set_shirt_got',$b$);
  execute d;
end $do$;

insert into supabase_migrations.schema_migrations (version, name)
values ('20261222120000', 'shirt_collected') on conflict (version) do nothing;

commit;

-- Check (one row, every value true):
-- select
--   exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'queue_entries' and column_name = 'shirt_got_at') as col_at,
--   exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'queue_entries' and column_name = 'shirt_got_by') as col_by,
--   position('(20261222120000)' in pg_get_functiondef('public.staff_shirt_sizes(text)'::regprocedure)) > 0 as sizes,
--   (select prosecdef from pg_proc where oid = 'public.staff_set_shirt_got(text,text,boolean)'::regprocedure) as setter_definer,
--   not has_function_privilege('anon', 'public.staff_set_shirt_got(text,text,boolean)', 'execute') as no_anon,
--   'staff_set_shirt_got' = any(public._pii_min_rpcs()) as desk,
--   exists (select 1 from supabase_migrations.schema_migrations where version = '20261222120000') as ledger;
