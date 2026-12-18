-- ============================================================================
-- T-shirt size (the user, 2026-12-18: "ask all saturday social ride that is held on 26/12/2026 for their t shirt
-- sizes XS S M L XL 2XL add it as a step in registration for that specific saturday social ride and ask all already
-- registered riders for it and show it in the staff panel and for everyone who answers add it in their account info
-- and add it as a field in account page but optional for now"; then: "force them to add the size it's not optional").
--
--  1. customers.shirt_size: XS, S, M, L, XL or 2XL (null = not given). Staff read and edit it under the table's RLS
--     (column grants as the sport answer's); a rider through the functions below.
--  2. sessions.ask_shirt: a session whose riders must give a size. Set on the Saturday Social Ride of 26 December 2026
--     (2026-12-26-2) only. list_sessions returns whole rows, so the apps see it with no other change.
--  3. customer_shirt(p_id, p_token) -> (size, asked): the rider's own size, and whether it is owed (a booking that is not
--     cancelled or removed on an ask_shirt session that has not happened yet). customer_set_shirt(p_id, p_token, p_size)
--     saves it; '' or null clears it, except while it is owed (BAD_INPUT detail 'shirt').
--  4. _customer_asks (patched in place) asks 'shirt' while it is owed: riders already booked meet the unskippable
--     check-up at their next open or sign-in, and customer_create_booking refuses their other bookings meanwhile
--     (FIX_FIRST). customer_fix_save (patched in place) takes {"shirt": "M"}.
--  5. customer_create_booking and saturday_book (patched in place) refuses a booking on an ask_shirt session while the account has no
--     size (SHIRT_SIZE): the booking step saves the size with customer_set_shirt first. Staff adds are not refused.
--  6. staff_shirt_sizes(p_session) -> [{c, s}] (each booked account's size, s null when none) and
--     staff_set_shirt(p_customer, p_size) for the staff panel; both on the first-names-only desk allow-list
--     (a size is not personal contact data).
--  7. _purge_old (retention) clears it with the other personal fields.
--
-- Ship the booking app that knows the 'shirt' ask and SHIRT_SIZE before, or in the same hour as, this runs: an app
-- that cannot draw the ask leaves a booked rider with a bare FIX_FIRST.
--
-- Rollback (in this order): run the five patches backwards (each carries '(20261218160000)');
--   drop function if exists public.staff_set_shirt(text, text); drop function if exists public.staff_shirt_sizes(text);
--   drop function if exists public.customer_set_shirt(text, text, text); drop function if exists public.customer_shirt(text, text);
--   drop function if exists public._shirt_owed(text);
--   alter table public.sessions drop column if exists ask_shirt;
--   alter table public.customers drop constraint if exists customers_shirt_size, drop column if exists shirt_size;
-- Idempotent (each patch is skipped when its function already carries '(20261218160000)').
-- Run supabase/checks/security-attributes.sql after.
-- ============================================================================

begin;

create or replace function pg_temp._once(def text, a text, b text) returns text language plpgsql as $f$
begin
  if (length(def) - length(replace(def, a, ''))) / length(a) <> 1 then
    raise exception 'anchor not found exactly once: %', left(a, 90);
  end if;
  return replace(def, a, b);
end $f$;


-- ── 1-2. the columns ─────────────────────────────────────────────────────────────────────────
alter table public.customers add column if not exists shirt_size text;
alter table public.customers drop constraint if exists customers_shirt_size;
alter table public.customers add constraint customers_shirt_size
  check (shirt_size is null or shirt_size in ('XS', 'S', 'M', 'L', 'XL', '2XL'));
grant select (shirt_size) on public.customers to authenticated;
grant update (shirt_size) on public.customers to authenticated;

alter table public.sessions add column if not exists ask_shirt boolean not null default false;
update public.sessions set ask_shirt = true where id = '2026-12-26-2';


-- ── 3. reading and saving ────────────────────────────────────────────────────────────────────
-- Owed: a booking that still stands on an ask_shirt session that is today or later (Riyadh), and no size.
create or replace function public._shirt_owed(p_id text)
 returns boolean
 language sql
 stable
 security definer
 set search_path to 'public'
as $function$
  select exists (select 1 from customers c where c.id = p_id and c.shirt_size is null)
     and exists (select 1 from queue_entries q join sessions s on s.id = q.session_id
                  where q.customer_id = p_id and coalesce(q.status, '') not in ('cancelled', 'removed')
                    and s.ask_shirt and coalesce(s.status, '') <> 'deleted'
                    and s.session_date >= to_char(now() at time zone 'Asia/Riyadh', 'YYYY-MM-DD'))
$function$;
revoke execute on function public._shirt_owed(text) from public, anon, authenticated;

create or replace function public._shirt_clean(p text)
 returns text
 language sql
 immutable
 set search_path to 'public'
as $function$
  select case upper(btrim(coalesce(p, '')))
           when 'XS' then 'XS' when 'S' then 'S' when 'M' then 'M' when 'L' then 'L' when 'XL' then 'XL'
           when '2XL' then '2XL' when 'XXL' then '2XL' end
$function$;

create or replace function public.customer_shirt(p_id text, p_token text)
 returns table(size text, asked boolean)
 language plpgsql
 stable
 security definer
 set search_path to 'public', 'extensions'
as $function$
begin
  -- My Account's field, the check-up and the booking step (20261218160000).
  if not _cust_token_ok(p_id, p_token) then return; end if;
  return query select c.shirt_size, _shirt_owed(c.id) from customers c where c.id = p_id;
end $function$;
revoke execute on function public.customer_shirt(text, text) from public;
grant  execute on function public.customer_shirt(text, text) to anon, authenticated;

create or replace function public.customer_set_shirt(p_id text, p_token text, p_size text)
 returns boolean
 language plpgsql
 security definer
 set search_path to 'public', 'extensions'
as $function$
declare v text := _shirt_clean(p_size);
begin
  if not _cust_token_ok(p_id, p_token) then return false; end if;
  if v is null and btrim(coalesce(p_size, '')) <> '' then
    raise exception 'BAD_INPUT' using errcode = '22023', detail = 'shirt';
  end if;
  -- optional on the account, but never cleared while a booked ride asks for it
  if v is null and exists (select 1 from queue_entries q join sessions s on s.id = q.session_id
                            where q.customer_id = p_id and coalesce(q.status, '') not in ('cancelled', 'removed')
                              and s.ask_shirt and coalesce(s.status, '') <> 'deleted'
                              and s.session_date >= to_char(now() at time zone 'Asia/Riyadh', 'YYYY-MM-DD')) then
    raise exception 'BAD_INPUT' using errcode = '22023', detail = 'shirt';
  end if;
  update customers set shirt_size = v where id = p_id;
  return found;
end $function$;
revoke execute on function public.customer_set_shirt(text, text, text) from public;
grant  execute on function public.customer_set_shirt(text, text, text) to anon, authenticated;


-- ── 6. the staff panel ───────────────────────────────────────────────────────────────────────
create or replace function public.staff_shirt_sizes(p_session text)
 returns jsonb
 language sql
 stable
 security definer
 set search_path to 'public'
as $function$
  select coalesce(jsonb_agg(jsonb_build_object('c', x.cid, 's', x.sz) order by x.cid), '[]'::jsonb)
    from (select distinct q.customer_id as cid, c.shirt_size as sz
            from queue_entries q join customers c on c.id = q.customer_id
           where q.session_id = p_session and coalesce(is_staff(), false)
             and coalesce(q.status, '') not in ('cancelled', 'removed')) x
$function$;
revoke execute on function public.staff_shirt_sizes(text) from public, anon;
grant  execute on function public.staff_shirt_sizes(text) to authenticated;

create or replace function public.staff_set_shirt(p_customer text, p_size text)
 returns text
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare v text := _shirt_clean(p_size);
begin
  if not coalesce(is_staff(), false) then raise exception 'STAFF_ONLY' using errcode = '42501'; end if;
  if v is null and btrim(coalesce(p_size, '')) <> '' then
    raise exception 'BAD_INPUT' using errcode = '22023', detail = 'shirt';
  end if;
  update customers set shirt_size = v where id = p_customer;
  if not found then raise exception 'NOT_FOUND' using errcode = 'P0002'; end if;
  return v;
end $function$;
revoke execute on function public.staff_set_shirt(text, text) from public, anon;
grant  execute on function public.staff_set_shirt(text, text) to authenticated;


-- ── 4. the check-up asks it and saves it ─────────────────────────────────────────────────────
do $do$
declare d text;
begin
  d := pg_get_functiondef('public._customer_asks(text)'::regprocedure);
  if position('(20261218160000)' in d) > 0 then return; end if;
  d := pg_temp._once(d,
$a$  -- The first emergency contact, of every account (20261007235800).$a$,
$b$  -- A T-shirt size, while a booked ride asks for one (20261218160000).
  if c.shirt_size is null and not ('shirt' = any(f)) and _shirt_owed(p_id) then
    f := f || 'shirt'::text;
  end if;
  -- The first emergency contact, of every account (20261007235800).$b$);
  execute d;
end $do$;

do $do$
declare d text;
begin
  d := pg_get_functiondef('public.customer_fix_save(text,text,jsonb)'::regprocedure);
  if position('(20261218160000)' in d) > 0 then return; end if;
  d := pg_temp._once(d,
$a$      when 'heard_from' then$a$,
$b$      when 'shirt' then  -- a T-shirt size (20261218160000)
        v := _shirt_clean(v);
        if v is null then continue; end if;
        update customers set shirt_size = v where id = p_id;
      when 'heard_from' then$b$);
  execute d;
end $do$;


-- ── 5. a booking on the ride needs the size first ────────────────────────────────────────────
do $do$
declare d text;
begin
  d := pg_get_functiondef('public.customer_create_booking(text,text,jsonb)'::regprocedure);
  if position('(20261218160000)' in d) > 0 then return; end if;
  d := pg_temp._once(d,
$a$    if coalesce(it->>'waiver_version', '') !~ '^[A-Za-z0-9._-]{1,40}$' then$a$,
$b$    if coalesce(s.ask_shirt, false) and cust.shirt_size is null
       and not exists (select 1 from customers x where x.id = p_id and x.shirt_size is not null) then
      raise exception 'SHIRT_SIZE' using errcode = 'P0001';   -- the ride asks a T-shirt size (20261218160000)
    end if;
    if coalesce(it->>'waiver_version', '') !~ '^[A-Za-z0-9._-]{1,40}$' then$b$);
  execute d;
end $do$;

-- and the /saturday page's booking (saturday_book), which the page saves the size before
do $do$
declare d text;
begin
  d := pg_get_functiondef('public.saturday_book(text,text,text,text,jsonb)'::regprocedure);
  if position('(20261218160000)' in d) > 0 then return; end if;
  d := pg_temp._once(d,
$a$    raise exception 'SESSION_CLOSED' using errcode = 'P0001';
  end if;
  -- Every Saturday rider rides with a group$a$,
$b$    raise exception 'SESSION_CLOSED' using errcode = 'P0001';
  end if;
  if coalesce(s.ask_shirt, false) and exists (select 1 from customers x where x.id = p_id and x.shirt_size is null) then
    raise exception 'SHIRT_SIZE' using errcode = 'P0001';   -- the ride asks a T-shirt size (20261218160000)
  end if;
  -- Every Saturday rider rides with a group$b$);
  execute d;
end $do$;


-- ── 7. retention clears it; the first-names-only desk may read and set sizes ─────────────────
do $do$
declare d text;
begin
  select pg_get_functiondef(p.oid) into d from pg_proc p
   where p.pronamespace = 'public'::regnamespace and p.proname = '_purge_old';
  if d is null or position('(20261218160000)' in d) > 0 then return; end if;
  d := pg_temp._once(d,
    'sport_answered_at = null /* (20261110233000) */,',
    'sport_answered_at = null /* (20261110233000) */, shirt_size = null /* (20261218160000) */,');
  execute d;
end $do$;

do $do$
declare d text;
begin
  d := pg_get_functiondef('public._pii_min_rpcs()'::regprocedure);
  if position('staff_shirt_sizes' in d) > 0 then return; end if;
  d := pg_temp._once(d, $a$'staff_sat_groups',$a$, $b$'staff_sat_groups', 'staff_shirt_sizes', 'staff_set_shirt',$b$);
  execute d;
end $do$;

insert into supabase_migrations.schema_migrations (version, name)
values ('20261218160000', 'tshirt_size') on conflict (version) do nothing;

commit;

-- Check (one row, every value true):
-- select
--   exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'customers' and column_name = 'shirt_size') as cust_col,
--   (select ask_shirt from public.sessions where id = '2026-12-26-2') as ride_asks,
--   (select count(*) = 1 from public.sessions where ask_shirt) as only_that_ride,
--   position('(20261218160000)' in pg_get_functiondef('public._customer_asks(text)'::regprocedure)) > 0 as asks,
--   position('(20261218160000)' in pg_get_functiondef('public.customer_fix_save(text,text,jsonb)'::regprocedure)) > 0 as fix_save,
--   position('(20261218160000)' in pg_get_functiondef('public.customer_create_booking(text,text,jsonb)'::regprocedure)) > 0 as booking,
--   position('(20261218160000)' in pg_get_functiondef('public.saturday_book(text,text,text,text,jsonb)'::regprocedure)) > 0 as sat_book,
--   position('(20261218160000)' in (select pg_get_functiondef(oid) from pg_proc where proname = '_purge_old' and pronamespace = 'public'::regnamespace)) > 0 as purge,
--   'staff_shirt_sizes' = any(public._pii_min_rpcs()) as desk,
--   (select bool_and(prosecdef) from pg_proc where pronamespace = 'public'::regnamespace
--      and proname in ('customer_shirt', 'customer_set_shirt', 'staff_shirt_sizes', 'staff_set_shirt', '_shirt_owed',
--                      '_customer_asks', 'customer_fix_save', 'customer_create_booking')) as definer,
--   exists (select 1 from supabase_migrations.schema_migrations where version = '20261218160000') as ledger;
