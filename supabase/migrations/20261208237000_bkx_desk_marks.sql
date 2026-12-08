-- ============================================================================
-- 20261208237000_bkx_desk_marks
--
-- The Bookings round of 2026-12-08 (the owner marked all 26 proposals Build), items 22, 25 and 26. Additive only.
--
--  1. queue_entries.wa_by / wa_at (item 22, "WhatsApp mark on the row: who messaged and when"): the staff member who last
--     opened this booking's rider in WhatsApp from the staff site, and when. The app writes both from _waLog (every wa.me
--     tap and every helper that opens a chat); the row's icon and the ⋯ pop-up say it, so two desks do not message the
--     same rider.
--  2. queue_entries.srl_by / srl_at (item 26, "'Running late' mark set by staff"): staff marked the rider running late
--     from the booking's ⋯ menu, who and when. Apart from late_min / late_at (what the RIDER said on the ticket,
--     20261119600100) and late_msg_at (when staff sent "Running late?", 20261107101000). The mark belongs to a waiting
--     rider: the guard below clears it whenever the row is written with any other status (a check-in, a no-show, a
--     cancel), so it never outlives the wait.
--     All four: no column grants exist on queue_entries, staff read whole rows (their own reads, staff_sync's
--     to_jsonb(q), the live channel), so they reach every staff device with no other change. queue_public names its
--     columns, so no other rider sees them. A rider's direct write can set none of them (_bkx_marks_guard, as
--     _desk_marks_guard keeps staff_state / late_msg_at), and my_bookings nulls them on the rider's own rows as it nulls
--     staff_state, late_msg_at and checked_in_by (patched in place on its live text, as 20261117120000 did: its
--     SECURITY DEFINER and search_path come from pg_get_functiondef and are checked after).
--  3. bike_reports.photo and staff inserts (item 25, "Return outcome: fine / damaged (to Workshop, with photo) / out of
--     service"): a bike returned Damaged is filed by the desk as an open report in Workshop > Bike reports (fault
--     'other', note "Return: damaged · <the note>", the return's picture). Until now only bike_report (the rider's own,
--     definer) and Care's trigger wrote the table. Staff may now insert (any staff: the desk returns the bikes), named
--     columns only; status and the resolved stamps stay the Workshop's (the update policy is unchanged). Out of service
--     uses staff_return's own 'damaged' rule (the bike goes to maintenance): no database change.
--
-- Safe before or after the app: before this runs the app writes no mark (it reads the columns' absence), shows "database
-- update pending" for Running late, and a damaged return's report is refused without a word (the condition, note and
-- picture stay on the bike's assignment as before).
--
-- Rollback:
--   drop policy if exists "bike reports staff insert" on public.bike_reports;
--   revoke insert on public.bike_reports from authenticated;
--   alter table public.bike_reports drop constraint if exists bike_reports_photo_chk, drop column if exists photo;
--   remove the four lines marked 20261208237000 from my_bookings;
--   drop trigger if exists queue_entries_bkx_marks_guard on public.queue_entries; drop function if exists public._bkx_marks_guard();
--   alter table public.queue_entries drop constraint if exists queue_entries_bkx_by_len,
--     drop column if exists wa_by, drop column if exists wa_at, drop column if exists srl_by, drop column if exists srl_at;
-- Idempotent: safe to re-run. Run supabase/checks/security-attributes.sql after (my_bookings must stay SECURITY DEFINER).
-- ============================================================================

begin;
set local lock_timeout = '5s';

do $pre$
begin
  if to_regprocedure('public.is_staff()') is null or to_regprocedure('public.my_bookings(text,text)') is null
     or to_regclass('public.bike_reports') is null then
    raise exception 'bkx_desk_marks: is_staff, my_bookings or bike_reports (20261114081500) is missing on this database';
  end if;
end $pre$;

-- ── 1, 2. the marks on the booking ─────────────────────────────────────────────────────────────
alter table public.queue_entries add column if not exists wa_by text;
alter table public.queue_entries add column if not exists wa_at timestamptz;
alter table public.queue_entries add column if not exists srl_by text;
alter table public.queue_entries add column if not exists srl_at timestamptz;
alter table public.queue_entries drop constraint if exists queue_entries_bkx_by_len;
alter table public.queue_entries add constraint queue_entries_bkx_by_len
  check ((wa_by is null or char_length(wa_by) <= 120) and (srl_by is null or char_length(srl_by) <= 120)) not valid;
alter table public.queue_entries validate constraint queue_entries_bkx_by_len;
comment on column public.queue_entries.wa_by is
  'The staff member who last opened this booking''s rider in WhatsApp from the staff site (the app''s operator name; 20261208237000). Staff only: my_bookings nulls it.';
comment on column public.queue_entries.wa_at is
  'When staff last opened this booking''s rider in WhatsApp (20261208237000). Staff only.';
comment on column public.queue_entries.srl_by is
  'The staff member who marked this rider running late (20261208237000). Staff only.';
comment on column public.queue_entries.srl_at is
  'Running late, set by staff: when the desk marked a waiting rider as running late; cleared with any status but waiting (_bkx_marks_guard, 20261208237000). Staff only.';

-- A rider's direct write keeps or blanks them (invoker, as _desk_marks_guard); the running-late mark ends with the wait.
create or replace function public._bkx_marks_guard()
 returns trigger
 language plpgsql
 set search_path to 'public'
as $function$
begin
  if tg_op = 'INSERT' then
    if new.wa_by is not null or new.wa_at is not null or new.srl_by is not null or new.srl_at is not null then
      if current_user in ('anon', 'authenticated') and not coalesce((select is_staff()), false) then
        new.wa_by := null; new.wa_at := null; new.srl_by := null; new.srl_at := null;
      end if;
    end if;
  elsif new.wa_by is distinct from old.wa_by or new.wa_at is distinct from old.wa_at
     or new.srl_by is distinct from old.srl_by or new.srl_at is distinct from old.srl_at then
    if current_user in ('anon', 'authenticated') and not coalesce((select is_staff()), false) then
      new.wa_by := old.wa_by; new.wa_at := old.wa_at; new.srl_by := old.srl_by; new.srl_at := old.srl_at;
    end if;
  end if;
  if new.status is distinct from 'waiting' then
    new.srl_by := null; new.srl_at := null;
  end if;
  return new;
end $function$;
revoke execute on function public._bkx_marks_guard() from public, anon, authenticated;

drop trigger if exists queue_entries_bkx_marks_guard on public.queue_entries;
create trigger queue_entries_bkx_marks_guard
  before insert or update of wa_by, wa_at, srl_by, srl_at, status on public.queue_entries
  for each row execute function public._bkx_marks_guard();

-- my_bookings: the rider's own rows never carry them (patched in place; the anchor is 20261119000300's last staff line).
do $mig$
declare d text; a text := $a$    r.checked_out_by := null;$a$; c integer;
begin
  d := pg_get_functiondef('public.my_bookings(text,text)'::regprocedure);
  if position('r.srl_at := null' in d) > 0 then
    raise notice 'my_bookings already hides the desk marks';
  else
    c := (length(d) - length(replace(d, a, ''))) / length(a);
    if c <> 1 then
      raise exception 'bkx_desk_marks: my_bookings is not as 20261119000300 left it (found % of [%]); add the four lines by hand', c, a;
    end if;
    d := replace(d, a, a || $b$
    r.wa_by := null; r.wa_at := null;     /* who messaged the rider, and when: staff's (20261208237000) */
    r.srl_by := null; r.srl_at := null;   /* staff's own running-late mark (20261208237000) */$b$);
    execute d;
  end if;
end $mig$;

-- ── 3. a damaged return, filed for Workshop ────────────────────────────────────────────────────
alter table public.bike_reports add column if not exists photo text;
alter table public.bike_reports drop constraint if exists bike_reports_photo_chk;
alter table public.bike_reports add constraint bike_reports_photo_chk
  check (photo is null or (photo ~ '^https://' and char_length(photo) <= 600));
comment on column public.bike_reports.photo is
  'The picture staff took at a damaged return (the photos bucket''s public address; 20261208237000). Null on a rider''s own report.';

drop policy if exists "bike reports staff insert" on public.bike_reports;
create policy "bike reports staff insert" on public.bike_reports for insert to authenticated
  with check ((select public.is_staff()) and status = 'open' and resolved_at is null and resolved_by is null);
grant insert (bike_id, booking_id, customer_id, session_id, fault, note, photo) on public.bike_reports to authenticated;

-- ── checks ─────────────────────────────────────────────────────────────────────────────────────
do $chk$
declare p record;
begin
  if (select count(*) from information_schema.columns
       where table_schema = 'public' and table_name = 'queue_entries'
         and column_name in ('wa_by', 'wa_at', 'srl_by', 'srl_at')) <> 4 then
    raise exception 'queue_entries.wa_by / wa_at / srl_by / srl_at missing';
  end if;
  if not exists (select 1 from pg_trigger where tgname = 'queue_entries_bkx_marks_guard' and not tgisinternal) then
    raise exception 'queue_entries_bkx_marks_guard missing';
  end if;
  if (select prosecdef from pg_proc where oid = 'public._bkx_marks_guard()'::regprocedure) then
    raise exception '_bkx_marks_guard must stay invoker';
  end if;
  select prosecdef, proconfig into p from pg_proc where oid = 'public.my_bookings(text,text)'::regprocedure;
  if not p.prosecdef or not exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c like 'search_path=%') then
    raise exception 'my_bookings lost SECURITY DEFINER or its search_path';
  end if;
  if position('r.srl_at := null' in pg_get_functiondef('public.my_bookings(text,text)'::regprocedure)) = 0 then
    raise exception 'my_bookings does not hide the desk marks';
  end if;
  if not has_function_privilege('anon', 'public.my_bookings(text,text)', 'execute')
     or not has_function_privilege('authenticated', 'public.my_bookings(text,text)', 'execute') then
    raise exception 'my_bookings lost the riders'' grant';
  end if;
  if not has_column_privilege('authenticated', 'public.bike_reports', 'photo', 'insert')
     or has_column_privilege('authenticated', 'public.bike_reports', 'status', 'insert')
     or has_table_privilege('anon', 'public.bike_reports', 'insert') then
    raise exception 'bike_reports insert grant is not as written';
  end if;
end $chk$;

insert into supabase_migrations.schema_migrations (version, name)
values ('20261208237000', 'bkx_desk_marks')
on conflict (version) do nothing;

notify pgrst, 'reload schema';

commit;

-- Check (read only):
-- select (select count(*) from information_schema.columns where table_schema = 'public' and table_name = 'queue_entries'
--           and column_name in ('wa_by', 'wa_at', 'srl_by', 'srl_at')) as cols_4,
--        (select pg_get_triggerdef(oid) from pg_trigger where tgname = 'queue_entries_bkx_marks_guard') as trig,
--        (select prosecdef from pg_proc where oid = 'public.my_bookings(text,text)'::regprocedure) as my_bookings_definer,
--        position('r.srl_at := null' in pg_get_functiondef('public.my_bookings(text,text)'::regprocedure)) > 0 as my_bookings_patched,
--        (select count(*) from pg_policies where tablename = 'bike_reports' and policyname = 'bike reports staff insert') as ins_policy,
--        (select name from supabase_migrations.schema_migrations where version = '20261208237000') as ledger;
