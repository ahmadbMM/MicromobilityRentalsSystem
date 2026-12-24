-- ============================================================================
-- Riyadh Marathon Build Up Race - Jeddah (the user, 2026-12-24: "create a new session based and themed on this
-- [the race's registration page] ... open it only for community members"; then "create a badge for this run").
--
-- The Saudi Sports for All Federation's 10 km build-up race ahead of the Riyadh Marathon 2027, Saturday 26 December
-- 2026 at Jeddah Promenade, waves from 6:00 to 6:40 AM, 17 and over, free. A date inside MicroMobility Experiences:
-- ride_kind 'rm10k', event_kind 'community', open_to_all false (the members gate of every community ride), free,
-- no approval, one place per account, 10 km only. The app's new-session form and editor write that shape; the first
-- date is supabase/checks/riyadh-buildup-session-2026-12-26.sql, run once the app that knows the kind is live (an
-- older page reads an unknown community kind as the Saturday ride).
--
--   1. queue_entries.run_km takes 10 beside Run for Her's 3 and 5.
--   2. The kind wherever a server function lists 'defe5k' in a kind list: 'rm10k' after it, patched on the LIVE
--      definition (_session_kind, _vol_sess_name and its stock name, calendar_feed, _lr_board2 and _lr_rides - a run is
--      no ride on the boards -, _svc_out_for, _tag_house, _updates_key, booking_late, staff_record_waiver - the
--      activity waiver -, xp_kind_ratings, and customer_set_race_reg: the rider's "registered on the race's page"
--      answer). booking_late's gathering list too: it meets, then starts. club_rides leaves it out with the other
--      kinds only members see. The promo kind constraint knows it; push_words 'kind:rm10k'.
--   3. _rm10k_run_guard (BEFORE INSERT OR UPDATE OF status, session_id, run_km on queue_entries), a trigger of its
--      own so the Defe run's and Run for Her's guards stay exactly as they are: every live row runs 10 km (staff's
--      too); a customer's live row needs 17 or over on the race's day (RUN_AGE, the race's own rule), a full name of
--      two words or more, an email and the emergency contact on the account (RUN_DETAILS), and no other live row of
--      the same account on that session (ONE_PER_SESSION). Staff are free, as on every run.
--   4. The finisher's badge, rm_buildup: earned by a finished (done) row on the race (the app and the website compute
--      it, as the Defe run's), shown only to those who hold it; staff can give it too. The app draws it (a medal in
--      the race's orange, 10K struck on it); the table's colour check holds the eight plain colours, so the row says
--      orange.
--
-- The breakfast spot held "until staff show it" (the user, the same day) needs nothing here: reveal_at is
-- timestamptz and takes 'infinity', which list_sessions and the sessions read policy already treat as any time
-- ahead (reveal_at > now()).
--
-- Safe before the app: nothing reads 'rm10k' until a session of that kind exists.
-- Idempotent: every patch skips a definition that already carries it.
--
-- Undo: drop trigger if exists queue_entries_rm10k_guard on public.queue_entries; drop function if exists
--       public._rm10k_run_guard(); delete from public.push_words where key = 'kind:rm10k'; delete from
--       public.customer_badges where badge_id = 'bd_rm_buildup'; delete from public.badges where id = 'bd_rm_buildup';
--       restore promo_codes_ride_kind_known without 'rm10k' and queue_entries_run_km_chk as (3, 5) (once no row holds
--       10); in each patched function replace "'defe5k', 'rm10k'" with "'defe5k'", take 'rm10k' out of booking_late's
--       gathering list and club_rides' list, and the rm10k line out of _vol_sess_name.
-- Run supabase/checks/security-attributes.sql after.
-- ============================================================================
begin;
set local lock_timeout = '5s';

create or replace function pg_temp._once(def text, a text, b text) returns text language plpgsql as $f$
begin
  if position(b in def) > 0 then return def; end if;
  if (length(def) - length(replace(def, a, ''))) / length(a) <> 1 then
    raise exception 'anchor not found exactly once: %', left(a, 90);
  end if;
  return replace(def, a, b);
end $f$;

-- ── 1. the distance ────────────────────────────────────────────────────────────
alter table public.queue_entries drop constraint if exists queue_entries_run_km_chk;
alter table public.queue_entries add constraint queue_entries_run_km_chk
  check (run_km is null or run_km in (3, 5, 10));
comment on column public.queue_entries.run_km is
  'A run''s distance in km: Run for Her 3 or 5 (the runner''s pick), the Defe run 5, the Riyadh Marathon Build Up Race 10 (their guards set it).';

-- ── 2. the kind ────────────────────────────────────────────────────────────────
alter table public.promo_codes drop constraint if exists promo_codes_ride_kind_known;
alter table public.promo_codes add constraint promo_codes_ride_kind_known
  check (ride_kind is null or ride_kind in ('jcc','saturday','petromin','swim','workshop','snd96','event','runher','vlap','arena','defe5k','blood','yoga','farm','ktri','paint','wed','ktbus','fri','t100r','tyouth','rm10k'));

-- 'rm10k' after 'defe5k' in every kind list of these functions (a list item: 'defe5k' after a comma or an opening
-- bracket, never the "when 'defe5k' then" of a name)
do $do$
declare
  names text[] := array['_session_kind', '_vol_sess_name', 'calendar_feed', '_lr_board2', '_lr_rides', '_svc_out_for',
                        '_tag_house', '_updates_key', 'booking_late', 'staff_record_waiver', 'xp_kind_ratings',
                        'customer_set_race_reg'];
  n text; r record; v text; w text; hit int;
begin
  foreach n in array names loop
    hit := 0;
    for r in select p.oid from pg_proc p join pg_namespace ns on ns.oid = p.pronamespace
              where ns.nspname = 'public' and p.proname = n and p.prokind = 'f' loop
      hit := hit + 1;
      v := pg_get_functiondef(r.oid);
      w := regexp_replace(v, $re$([,(]\s*)'defe5k'(?!\s*,\s*'rm10k')$re$, $rp$\1'defe5k', 'rm10k'$rp$, 'g');
      if w <> v then execute w; end if;
      if position($s$'defe5k', 'rm10k'$s$ in pg_get_functiondef(r.oid)) = 0 then
        raise exception 'no kind list was found in %', n;
      end if;
    end loop;
    if hit = 0 then raise exception 'function % is missing', n; end if;
  end loop;
end $do$;

do $do$
declare v text;
begin
  -- its stock name where a session is named
  select pg_get_functiondef('public._vol_sess_name'::regproc) into v;
  v := pg_temp._once(v,
    $a$when 'defe5k' then 'DEFE 5KM Run'$a$,
    $b$when 'defe5k' then 'DEFE 5KM Run' when 'rm10k' then 'Riyadh Marathon Build Up Race' /* 20261224200000 */$b$);
  execute v;

  -- "running late": it gathers, then starts, so the window runs to its second time
  select pg_get_functiondef('public.booking_late'::regproc) into v;
  v := pg_temp._once(v,
    $a$v_kind in ('saturday', 'snd96', 'runher', 'vlap', 'farm', 'wed', 'fri') then v_to else v_from end$a$,
    $b$v_kind in ('saturday', 'snd96', 'runher', 'vlap', 'farm', 'wed', 'fri', 'rm10k') then v_to else v_from end$b$);
  execute v;

  -- the website's /club list: never a kind only members see
  select pg_get_functiondef('public.club_rides'::regproc) into v;
  v := pg_temp._once(v,
    $a$not in ('petromin', 'blood', 'farm', 'paint', 'wed', 'ktbus', 'fri', 'tyouth')$a$,
    $b$not in ('petromin', 'blood', 'farm', 'paint', 'wed', 'ktbus', 'fri', 'tyouth', 'rm10k')$b$);
  execute v;
end $do$;

-- _updates_key stated whole, as the patch above leaves it (the same text the two databases hold: the list a session
-- with no bike is told by, which tests/updates-list.spec.ts reads from the newest file that states the function)
create or replace function public._updates_key(p_key text, p_session text)
returns text
language sql stable security definer set search_path to 'public'
as $$
  select case when _session_kind(p_session) in ('swim', 'workshop', 'event', 'runher', 'vlap', 'arena', 'defe5k', 'rm10k', 'blood', 'yoga', 'farm', 'ktri', 't100r', 'paint', 'ktbus')
              then p_key || '_s' else p_key end;
$$;
revoke all on function public._updates_key(text, text) from public, anon, authenticated;

insert into public.push_words (key, lang, title, body) values
  ('kind:rm10k', 'en', 'Riyadh Marathon Build Up Race', ''),
  ('kind:rm10k', 'ar', 'السباق التحضيري لماراثون الرياض', ''),
  ('kind:rm10k', 'fr', 'Riyadh Marathon Build Up Race', ''),
  ('kind:rm10k', 'es', 'Riyadh Marathon Build Up Race', ''),
  ('kind:rm10k', 'pt', 'Riyadh Marathon Build Up Race', ''),
  ('kind:rm10k', 'ur', 'Riyadh Marathon Build Up Race', ''),
  ('kind:rm10k', 'hi', 'Riyadh Marathon Build Up Race', ''),
  ('kind:rm10k', 'tl', 'Riyadh Marathon Build Up Race', ''),
  ('kind:rm10k', 'ne', 'Riyadh Marathon Build Up Race', ''),
  ('kind:rm10k', 'bn', 'Riyadh Marathon Build Up Race', ''),
  ('kind:rm10k', 'ms', 'Riyadh Marathon Build Up Race', '')
on conflict (key, lang) do update set title = excluded.title, body = excluded.body;

-- ── 3. a runner's row on the race ──────────────────────────────────────────────
create or replace function public._rm10k_run_guard()
 returns trigger
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare
  s record;
  c record;
  _day date;
  _live int;
begin
  select x.ride_kind, x.session_date into s from sessions x where x.id = new.session_id;
  if not found or coalesce(s.ride_kind, '') <> 'rm10k' then return new; end if;
  -- one distance: everyone on the race runs 10 km, whoever writes the row
  new.run_km := 10;
  if new.customer_id is null or (select is_staff()) then return new; end if;
  -- leaving the race, finishing it or being marked a no-show is never refused
  if coalesce(new.status, '') in ('cancelled', 'removed', 'noshow', 'done') then return new; end if;
  -- a live row that stays where it is is not judged again
  if tg_op = 'UPDATE' and old.session_id is not distinct from new.session_id
     and coalesce(old.status, '') not in ('cancelled', 'removed', 'noshow') then
    return new;
  end if;

  select x.name, x.email, x.birth_date, x.emergency_name, x.emergency_phone, x.emergency_relation
    into c from customers x where x.id = new.customer_id;
  if not found then
    raise exception 'Runner details are missing.' using errcode = 'P0001', detail = 'RUN_DETAILS';
  end if;
  -- the race's own rule: 17 or over on the day of the race
  begin _day := nullif(s.session_date, '')::date; exception when others then _day := null; end;
  if c.birth_date is null or not _ymd_ok(c.birth_date)
     or (c.birth_date::date + interval '17 years')::date > coalesce(_day, (now() at time zone 'Asia/Riyadh')::date) then
    raise exception 'Runners must be 17 or over.' using errcode = 'P0001', detail = 'RUN_AGE';
  end if;
  if coalesce(array_length(array_remove(regexp_split_to_array(btrim(coalesce(c.name, '')), '\s+'), ''), 1), 0) < 2
     or nullif(btrim(coalesce(c.email, '')), '') is null
     or nullif(btrim(coalesce(c.emergency_name, '')), '') is null
     or nullif(btrim(coalesce(c.emergency_phone, '')), '') is null
     or nullif(btrim(coalesce(c.emergency_relation, '')), '') is null then
    raise exception 'Runner details are missing.' using errcode = 'P0001', detail = 'RUN_DETAILS';
  end if;

  -- one place per account: the same lock _solo_ride_cap takes, so two bookings sent at once take turns
  perform pg_advisory_xact_lock(hashtext('ridecap:' || coalesce(new.session_id, '') || ':' || new.customer_id));
  select count(*) into _live
    from queue_entries q
   where q.session_id = new.session_id
     and q.customer_id = new.customer_id
     and coalesce(q.status, '') not in ('cancelled', 'removed', 'noshow')
     and q.id <> new.id;
  if _live >= 1 then
    raise exception 'One place per person on this session.' using detail = 'ONE_PER_SESSION';
  end if;
  return new;
end $function$;
revoke execute on function public._rm10k_run_guard() from public, anon, authenticated;

drop trigger if exists queue_entries_rm10k_guard on public.queue_entries;
create trigger queue_entries_rm10k_guard
  before insert or update of status, session_id, run_km on public.queue_entries
  for each row execute function public._rm10k_run_guard();

-- ── 4. the finisher's badge ────────────────────────────────────────────────────
insert into public.badges (id, slug, icon, color, name, name_ar, description, description_ar, system, auto, sort, held_only) values
  ('bd_rm_buildup', 'rm_buildup', 'rm10k', 'orange', 'Build Up 10K', 'التحضيري 10 كم',
   'Finish the Riyadh Marathon Build Up Race.', 'أكمل السباق التحضيري لماراثون الرياض.', true, true, 95, true)
on conflict (slug) do update set icon = excluded.icon, color = excluded.color, name = excluded.name, name_ar = excluded.name_ar,
  description = excluded.description, description_ar = excluded.description_ar, system = true, auto = true, retired = false,
  sort = excluded.sort, held_only = true;

-- ── checks ─────────────────────────────────────────────────────────────────────
do $chk$
declare n text;
begin
  if exists (select 1 from pg_proc p join pg_namespace ns on ns.oid = p.pronamespace
              where ns.nspname = 'public'
                and p.proname in ('_session_kind', '_vol_sess_name', 'calendar_feed', '_lr_board2', '_lr_rides', '_svc_out_for',
                                  '_tag_house', '_updates_key', 'booking_late', 'staff_record_waiver', 'xp_kind_ratings',
                                  'customer_set_race_reg', 'club_rides', '_rm10k_run_guard')
                and (not p.prosecdef or p.proconfig is null)) then
    raise exception 'a definer function lost SECURITY DEFINER or its search_path';
  end if;
  foreach n in array array['_session_kind(text)', '_vol_sess_name(text)', '_rm10k_run_guard()'] loop
    if has_function_privilege('anon', 'public.' || n, 'execute') or has_function_privilege('authenticated', 'public.' || n, 'execute') then
      raise exception 'an internal function is executable by a client: %', n;
    end if;
  end loop;
  if not has_function_privilege('anon', 'public.customer_set_race_reg(text,text,text,text)', 'execute')
     or not has_function_privilege('authenticated', 'public.customer_set_race_reg(text,text,text,text)', 'execute') then
    raise exception 'customer_set_race_reg lost a client grant';
  end if;
  if position($s$'fri', 'rm10k')$s$ in pg_get_functiondef('public.booking_late'::regproc)) = 0 then
    raise exception 'booking_late does not gather the race';
  end if;
  if position($s$'tyouth', 'rm10k')$s$ in pg_get_functiondef('public.club_rides'::regproc)) = 0 then
    raise exception 'club_rides still lists the race';
  end if;
  if position($s$when 'rm10k' then 'Riyadh Marathon Build Up Race'$s$ in pg_get_functiondef('public._vol_sess_name'::regproc)) = 0 then
    raise exception '_vol_sess_name does not name the race';
  end if;
  if not exists (select 1 from pg_trigger where tgname = 'queue_entries_rm10k_guard'
                   and tgrelid = 'public.queue_entries'::regclass and not tgisinternal) then
    raise exception 'queue_entries_rm10k_guard is missing';
  end if;
  if not exists (select 1 from public.badges where slug = 'rm_buildup' and icon = 'rm10k' and system and auto and not retired and held_only) then
    raise exception 'the rm_buildup badge is missing';
  end if;
  if (select count(*) from public.push_words where key = 'kind:rm10k') <> 11 then
    raise exception 'the kind:rm10k push words are not all there';
  end if;
  if position('10' in pg_get_constraintdef((select oid from pg_constraint where conname = 'queue_entries_run_km_chk'))) = 0 then
    raise exception 'run_km does not take 10';
  end if;
end $chk$;

insert into supabase_migrations.schema_migrations (version, name)
values ('20261224200000', 'riyadh_buildup_race')
on conflict (version) do nothing;

notify pgrst, 'reload schema';
commit;

-- Read-only check (run after):
-- select p.proname, position($s$'defe5k', 'rm10k'$s$ in pg_get_functiondef(p.oid)) > 0 as has_rm10k
--   from pg_proc p join pg_namespace ns on ns.oid = p.pronamespace
--  where ns.nspname = 'public'
--    and p.proname in ('_session_kind', '_vol_sess_name', 'calendar_feed', '_lr_board2', '_lr_rides', '_svc_out_for', '_tag_house',
--                      '_updates_key', 'booking_late', 'staff_record_waiver', 'xp_kind_ratings', 'customer_set_race_reg');
-- select tgname from pg_trigger where tgname = 'queue_entries_rm10k_guard';
-- select id, slug, icon, color, sort, system, auto, retired, held_only from public.badges where slug = 'rm_buildup';
-- select count(*) as push_words from public.push_words where key = 'kind:rm10k';
-- select conname, pg_get_constraintdef(oid) from pg_constraint where conname in ('queue_entries_run_km_chk', 'promo_codes_ride_kind_known');
-- select version, name from supabase_migrations.schema_migrations where version = '20261224200000';
