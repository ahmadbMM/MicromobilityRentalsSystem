-- ============================================================================
-- 20261211210000_breakfast_pass
--
-- The Saturday Social Ride's breakfast is for the riders who rode (the owner, 2026-12-11: MicroMobility pays for it,
-- "people who booked but skipped the ride" come to it, no guests, a rider refused at the door can be let in by staff).
-- Additive only.
--
--  1. queue_entries.bf_pass_at / bf_pass_by: staff let this booking in to the breakfast without a check-in on the ride
--     (the booking's ⋯ menu, or "Let in anyway" at the door scan). bf_at / bf_by: the booking's card was scanned at the
--     restaurant's door. Staff write them; a rider's own write keeps or blanks them (_bf_marks_guard). my_bookings hands
--     the rider the two times and never who.
--  2. list_sessions: a Saturday ride's breakfast stop (name, link, Arabic name, offers) goes only to an account with a
--     booking on that ride that is checked in (checked_in_at, active or done) or was let in by staff (bf_pass_at, not
--     cancelled or removed). Everyone else gets the ride without them, as before the announce time. The announce time
--     (reveal_at) still holds for the riders who do get it.
--  3. sessions' read policy: a Saturday ride that names a breakfast stop is no longer readable from the table by riders
--     at all (it was readable once reveal_at had passed, breakfast columns included: RLS hides rows, not columns).
--     Riders read rides through list_sessions; staff read the table as before.
--
-- Rollback:
--   begin;
--   drop policy if exists "read ungated or staff" on public.sessions;
--   create policy "read ungated or staff" on public.sessions for select to public
--     using (((required_tag_id is null) and ((reveal_at is null) or (reveal_at <= now()))) or (select is_staff()));
--   -- list_sessions / my_bookings: remove the blocks marked 20261211210000 from their definitions and run them again.
--   drop trigger if exists queue_entries_bf_marks_guard on public.queue_entries;
--   drop function if exists public._bf_marks_guard();
--   commit;
--
-- Idempotent: safe to re-run. Run supabase/checks/security-attributes.sql after (list_sessions and my_bookings must stay
-- SECURITY DEFINER).
-- ============================================================================

begin;
set local lock_timeout = '5s';

do $pre$
begin
  if to_regprocedure('public.is_staff()') is null or to_regprocedure('public.my_bookings(text,text)') is null
     or to_regprocedure('public.list_sessions(text,text)') is null then
    raise exception 'breakfast_pass: is_staff, my_bookings or list_sessions is missing on this database';
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'sessions'
                   and policyname = 'read ungated or staff') then
    raise exception 'breakfast_pass: the sessions policy "read ungated or staff" is missing on this database';
  end if;
end $pre$;

-- ── 1. the marks on the booking ────────────────────────────────────────────────────────────────
alter table public.queue_entries add column if not exists bf_pass_at timestamptz;
alter table public.queue_entries add column if not exists bf_pass_by text;
alter table public.queue_entries add column if not exists bf_at timestamptz;
alter table public.queue_entries add column if not exists bf_by text;
comment on column public.queue_entries.bf_pass_at is
  'Breakfast pass given by staff: this booking may come to the Saturday ride''s breakfast without a check-in on the ride (20261211210000). The rider reads the time.';
comment on column public.queue_entries.bf_pass_by is
  'The staff member who gave the breakfast pass (20261211210000). Staff only: my_bookings nulls it.';
comment on column public.queue_entries.bf_at is
  'When this booking''s card was scanned at the breakfast door (20261211210000).';
comment on column public.queue_entries.bf_by is
  'The staff member who scanned the card at the breakfast door (20261211210000). Staff only: my_bookings nulls it.';

-- A rider's direct write keeps or blanks them (invoker, as _bkx_marks_guard).
create or replace function public._bf_marks_guard()
 returns trigger
 language plpgsql
 set search_path to 'public'
as $function$
begin
  if tg_op = 'INSERT' then
    if new.bf_pass_at is not null or new.bf_pass_by is not null or new.bf_at is not null or new.bf_by is not null then
      if current_user in ('anon', 'authenticated') and not coalesce((select is_staff()), false) then
        new.bf_pass_at := null; new.bf_pass_by := null; new.bf_at := null; new.bf_by := null;
      end if;
    end if;
  elsif new.bf_pass_at is distinct from old.bf_pass_at or new.bf_pass_by is distinct from old.bf_pass_by
     or new.bf_at is distinct from old.bf_at or new.bf_by is distinct from old.bf_by then
    if current_user in ('anon', 'authenticated') and not coalesce((select is_staff()), false) then
      new.bf_pass_at := old.bf_pass_at; new.bf_pass_by := old.bf_pass_by; new.bf_at := old.bf_at; new.bf_by := old.bf_by;
    end if;
  end if;
  return new;
end $function$;
revoke execute on function public._bf_marks_guard() from public, anon, authenticated;

drop trigger if exists queue_entries_bf_marks_guard on public.queue_entries;
create trigger queue_entries_bf_marks_guard
  before insert or update of bf_pass_at, bf_pass_by, bf_at, bf_by on public.queue_entries
  for each row execute function public._bf_marks_guard();

-- my_bookings: the rider reads the two times, never who (patched in place; the anchor is 20261119000300's last staff line).
do $mig$
declare d text; a text := $a$    r.checked_out_by := null;$a$; c integer;
begin
  d := pg_get_functiondef('public.my_bookings(text,text)'::regprocedure);
  if position('r.bf_pass_by := null' in d) > 0 then
    raise notice 'my_bookings already hides who gave the breakfast pass';
  else
    c := (length(d) - length(replace(d, a, ''))) / length(a);
    if c <> 1 then
      raise exception 'breakfast_pass: my_bookings is not as 20261119000300 left it (found % of [%]); add the line by hand', c, a;
    end if;
    d := replace(d, a, a || $b$
    r.bf_pass_by := null; r.bf_by := null;   /* who gave the breakfast pass and who scanned it: staff's (20261211210000) */$b$);
    execute d;
  end if;
end $mig$;

-- ── 2. list_sessions: the breakfast stop for the riders who rode ───────────────────────────────
-- Patched in place from the live definition, so its header (SECURITY DEFINER, search_path) and every other line stay.
do $mig$
declare d text; a text := $a$    return next s;$a$; c integer;
begin
  d := pg_get_functiondef('public.list_sessions(text,text)'::regprocedure);
  if position('q.bf_pass_at is not null' in d) > 0 then
    raise notice 'list_sessions already keeps the breakfast stop for the riders who rode';
  else
    c := (length(d) - length(replace(d, a, ''))) / length(a);
    if c <> 1 then
      raise exception 'breakfast_pass: list_sessions is not as 20261210180000 left it (found % of [%]); add the block by hand', c, a;
    end if;
    d := replace(d, a, $b$    /* the breakfast pass (20261211210000): a Saturday ride's breakfast stop goes only to a rider checked in on
       that ride, or one staff let in */
    if coalesce(s.ride_kind, '') = 'saturday' and s.breakfast_name is not null
       and not (mine and exists (select 1 from queue_entries q
                                  where q.session_id = s.id and q.customer_id = p_id
                                    and ((q.checked_in_at is not null and q.status in ('active','done'))
                                      or (q.bf_pass_at is not null and q.status not in ('cancelled','removed'))))) then
      s.breakfast_name := null; s.breakfast_url := null; s.breakfast_name_ar := null;
      s.breakfast_offer_en := null; s.breakfast_offer_ar := null;
    end if;
$b$ || a);
    execute d;
  end if;
end $mig$;

-- ── 3. the table itself: a Saturday ride that names a breakfast stop is staff's to read ────────
drop policy if exists "read ungated or staff" on public.sessions;
create policy "read ungated or staff" on public.sessions for select to public
  using ((required_tag_id is null
          and (reveal_at is null or reveal_at <= now())
          and not (coalesce(ride_kind, '') = 'saturday' and breakfast_name is not null))
         or (select is_staff()));

do $chk$
declare d text;
begin
  if (select count(*) from information_schema.columns where table_schema = 'public' and table_name = 'queue_entries'
        and column_name in ('bf_pass_at', 'bf_pass_by', 'bf_at', 'bf_by')) <> 4 then
    raise exception 'the four breakfast columns are not all there';
  end if;
  d := pg_get_functiondef('public.list_sessions(text,text)'::regprocedure);
  if position('q.bf_pass_at is not null' in d) = 0 or position('SECURITY DEFINER' in d) = 0 then
    raise exception 'list_sessions is not patched or lost SECURITY DEFINER';
  end if;
  d := pg_get_functiondef('public.my_bookings(text,text)'::regprocedure);
  if position('r.bf_pass_by := null' in d) = 0 or position('SECURITY DEFINER' in d) = 0 then
    raise exception 'my_bookings is not patched or lost SECURITY DEFINER';
  end if;
  if not has_function_privilege('anon', 'public.list_sessions(text,text)', 'execute')
     or not has_function_privilege('authenticated', 'public.list_sessions(text,text)', 'execute')
     or not has_function_privilege('anon', 'public.my_bookings(text,text)', 'execute')
     or not has_function_privilege('authenticated', 'public.my_bookings(text,text)', 'execute') then
    raise exception 'list_sessions or my_bookings lost the riders'' grant';
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'sessions'
                   and policyname = 'read ungated or staff' and qual like '%breakfast_name%') then
    raise exception 'the sessions read policy is not as written';
  end if;
end $chk$;

insert into supabase_migrations.schema_migrations (version, name)
values ('20261211210000', 'breakfast_pass')
on conflict (version) do nothing;

notify pgrst, 'reload schema';

commit;

-- Check (read only):
-- select (select count(*) from information_schema.columns where table_schema = 'public' and table_name = 'queue_entries'
--           and column_name in ('bf_pass_at', 'bf_pass_by', 'bf_at', 'bf_by')) as cols_4,
--        (select prosecdef from pg_proc where oid = 'public.list_sessions(text,text)'::regprocedure) as list_sessions_definer,
--        position('q.bf_pass_at is not null' in pg_get_functiondef('public.list_sessions(text,text)'::regprocedure)) > 0 as list_sessions_patched,
--        (select prosecdef from pg_proc where oid = 'public.my_bookings(text,text)'::regprocedure) as my_bookings_definer,
--        position('r.bf_pass_by := null' in pg_get_functiondef('public.my_bookings(text,text)'::regprocedure)) > 0 as my_bookings_patched,
--        (select qual from pg_policies where tablename = 'sessions' and policyname = 'read ungated or staff') as policy,
--        (select count(*) from list_sessions(null, null) where ride_kind = 'saturday' and breakfast_name is not null) as open_breakfasts_0,
--        (select name from supabase_migrations.schema_migrations where version = '20261211210000') as ledger;
