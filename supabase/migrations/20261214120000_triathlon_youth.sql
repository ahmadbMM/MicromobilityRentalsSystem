-- ============================================================================
-- The Triathlon Youth Session and the Triathlon KSA Federation National Team tag (the user, 2026-12-14: a HIDDEN
-- session for the Saudi Triathlon Federation's athletes, all under 18, Sundays 5:15 to 6:30 AM, and a tag for them).
--
-- ride_kind 'tyouth', event_kind 'community', required_tag_id 'tag_tri_nt', open_to_all true (the tag alone admits: the
-- members check in _community_booking_gate only asks of open_to_all false rows, and tyouth is listed beside fri below),
-- needs_approval false, hide_queue true, paid_ride false, price 0, the ride waiver. The app's new-session form and
-- editor write that shape; no session is made here.
--
--   1. tags row tag_tri_nt (slug tri-nt, locked, never auto-granted; customer_tags is staff-only).
--   2. The kind wherever a server function lists 'fri' in a kind list: 'tyouth' after 'fri', patched on the LIVE
--      definition (_session_kind, _vol_sess_name, calendar_feed, club_rides, _community_booking_gate's "no members check"
--      list), plus booking_late's list of kinds that may say "running late" (not its gathering list: tyouth starts at
--      its first time) and _vol_sess_name's stock name. The promo kind constraint knows it; push_words 'kind:tyouth'.
--   3. Who may know of it. Already closed for any required_tag_id session (generic): list_sessions (holders, or someone
--      booked on it), the sessions RLS, customer_create_booking / customer_booking_update (non-holder refused),
--      calendar_feed's tag check, rider_sessions and volunteer_opportunities (never a required_tag_id row), club_rides,
--      saturday_rides, badge_weeks, _hub_going, member_area. Closed here:
--      - queue_public (anon's no-PII bookings view) left out only fri rows; it now leaves out every required_tag_id
--        session too, so no session id, date or count of a hidden session reaches anon. Same columns, same order.
--      - screen_feed (the collection-area TVs): a screen that follows "today" no longer lists a required_tag_id session
--        (its title and riders' first names); a screen staff pin to that one session still shows it.
--
-- Safe before the app: nothing reads 'tyouth' until a session of that kind exists.
-- Idempotent: every patch skips a definition that already carries it.
--
-- Undo: delete from public.push_words where key = 'kind:tyouth'; delete from public.customer_tags where tag_id =
--       'tag_tri_nt'; delete from public.tags where id = 'tag_tri_nt'; restore promo_codes_ride_kind_known without
--       'tyouth'; in each patched function replace "'fri', 'tyouth'" with "'fri'" and take out the tyouth lines; re-run
--       queue_public from 20261206230000 and screen_feed from 20261128120000.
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

-- ── 1. The tag ─────────────────────────────────────────────────────────────────
insert into public.tags (id, slug, name, color, description, auto_grant, locked, created_at)
values
  ('tag_tri_nt', 'tri-nt', 'Triathlon KSA Federation National Team', '#006c35',
   'Sees and books the Triathlon Youth Session (no membership needed). Given by staff, seen only by staff.',
   false, true, (extract(epoch from now()) * 1000)::bigint)
on conflict (id) do update set color = excluded.color;

-- ── 2. The kind ────────────────────────────────────────────────────────────────
alter table public.promo_codes drop constraint if exists promo_codes_ride_kind_known;
alter table public.promo_codes add constraint promo_codes_ride_kind_known
  check (ride_kind is null or ride_kind in ('jcc','saturday','petromin','swim','workshop','snd96','event','runher','vlap','arena','defe5k','blood','yoga','farm','ktri','paint','wed','ktbus','fri','t100r','tyouth'));

do $do$
declare v text;
begin
  -- its stock name where a session is named
  select pg_get_functiondef('public._vol_sess_name'::regproc) into v;
  v := pg_temp._once(v,
    $a$when 'fri' then 'Friday Ride'$a$,
    $b$when 'fri' then 'Friday Ride'
                              when 'tyouth' then 'Triathlon Youth Session' /* 20261214120000 */$b$);
  execute v;

  -- "running late": a kind with a time to turn up (not the gathering list: it starts at its first time)
  select pg_get_functiondef('public.booking_late'::regproc) into v;
  v := pg_temp._once(v, $a$'wed', 'fri', 'workshop'$a$, $b$'wed', 'fri', 'tyouth', 'workshop'$b$);
  execute v;

  -- a collection-area TV following today never lists a tag-gated session
  select pg_get_functiondef('public.screen_feed'::regproc) into v;
  v := pg_temp._once(v,
    $a$where s.session_date = v_today and s.cancelled_at is null and s.draft is not true;$a$,
    $b$where s.session_date = v_today and s.cancelled_at is null and s.draft is not true
       and s.required_tag_id is null;   -- never a hidden session: its tag's holders alone may know of it (20261214120000)$b$);
  execute v;
end $do$;

-- 'tyouth' after 'fri' in every kind list of these functions (a list item: 'fri' after a comma)
do $do$
declare
  names text[] := array['_session_kind', '_vol_sess_name', 'calendar_feed', 'club_rides', '_community_booking_gate'];
  n text; r record; v text; w text; hit int;
begin
  foreach n in array names loop
    hit := 0;
    for r in select p.oid from pg_proc p join pg_namespace ns on ns.oid = p.pronamespace
              where ns.nspname = 'public' and p.proname = n and p.prokind = 'f' loop
      hit := hit + 1;
      v := pg_get_functiondef(r.oid);
      w := regexp_replace(v, $re$(,\s*)'fri'(?!\s*,\s*'tyouth')$re$, $rp$\1'fri', 'tyouth'$rp$, 'g');
      if w <> v then execute w; end if;
      if position($s$'fri', 'tyouth'$s$ in pg_get_functiondef(r.oid)) = 0 then
        raise exception 'no kind list was found in %', n;
      end if;
    end loop;
    if hit = 0 then raise exception 'function % is missing', n; end if;
  end loop;
end $do$;

insert into public.push_words (key, lang, title, body) values
  ('kind:tyouth', 'en', 'Triathlon Youth Session', ''),
  ('kind:tyouth', 'ar', 'جلسة الترايثلون للناشئين', ''),
  ('kind:tyouth', 'fr', 'Séance de triathlon jeunes', ''),
  ('kind:tyouth', 'es', 'Sesión de triatlón juvenil', ''),
  ('kind:tyouth', 'pt', 'Sessão de triatlo jovem', ''),
  ('kind:tyouth', 'ur', 'ٹرائیتھلون یوتھ سیشن', ''),
  ('kind:tyouth', 'hi', 'ट्रायथलॉन युवा सत्र', ''),
  ('kind:tyouth', 'tl', 'Triathlon Youth Session', ''),
  ('kind:tyouth', 'ne', 'ट्रायथलन युवा सत्र', ''),
  ('kind:tyouth', 'bn', 'ট্রায়াথলন যুব সেশন', ''),
  ('kind:tyouth', 'ms', 'Sesi Triatlon Belia', '')
on conflict (key, lang) do update set title = excluded.title, body = excluded.body;

-- ── 3. anon's bookings view: never a hidden session's rows ─────────────────────
CREATE OR REPLACE VIEW public.queue_public AS
 SELECT id,
    session_id,
    session_day,
    session_date,
    queue_num,
    status,
    size,
    type_preference,
    paid,
    price,
    assigned_bike_id,
    walk_in,
    ride_duration
   FROM queue_entries
  WHERE session_date >= to_char((now() AT TIME ZONE 'Asia/Riyadh')::date - 2, 'YYYY-MM-DD')
    -- never a Friday Ride's places (20261206230000), nor any session behind a tag (the Triathlon Youth Session,
    -- 20261214120000): the view is anon's, and its session ids and counts would tell anyone it exists. Its riders read
    -- their own rows through my_bookings; the server counts its places.
    AND NOT EXISTS (SELECT 1 FROM sessions s WHERE s.id = queue_entries.session_id
                     AND (s.ride_kind = 'fri' OR s.required_tag_id IS NOT NULL));

-- ── checks ─────────────────────────────────────────────────────────────────────
do $chk$
begin
  if exists (select 1 from pg_proc p join pg_namespace ns on ns.oid = p.pronamespace
              where ns.nspname = 'public'
                and p.proname in ('_session_kind', '_vol_sess_name', 'calendar_feed', 'club_rides', '_community_booking_gate',
                                  'booking_late', 'screen_feed')
                and (not p.prosecdef or p.proconfig is null)) then
    raise exception 'a definer function lost SECURITY DEFINER or its search_path';
  end if;
  if has_function_privilege('anon', 'public._session_kind(text)', 'execute')
     or has_function_privilege('anon', 'public._vol_sess_name(text)', 'execute') then
    raise exception 'an internal function is executable by a client';
  end if;
  if not exists (select 1 from public.tags where id = 'tag_tri_nt' and locked and not auto_grant) then
    raise exception 'the National Team tag is missing or not locked';
  end if;
  if (select count(*) from public.push_words where key = 'kind:tyouth') <> 11 then
    raise exception 'the kind:tyouth push words are not all there';
  end if;
  if position('REQUIRED_TAG_ID IS NOT NULL' in upper(pg_get_viewdef('public.queue_public'::regclass))) = 0 then
    raise exception 'queue_public still lists hidden sessions';
  end if;
end $chk$;

insert into supabase_migrations.schema_migrations (version, name)
values ('20261214120000', 'triathlon_youth')
on conflict (version) do nothing;

notify pgrst, 'reload schema';
commit;

-- Read-only check (run after):
-- select p.proname, position($s$'fri', 'tyouth'$s$ in pg_get_functiondef(p.oid)) > 0 as has_tyouth
--   from pg_proc p join pg_namespace ns on ns.oid = p.pronamespace
--  where ns.nspname = 'public'
--    and p.proname in ('_session_kind', '_vol_sess_name', 'calendar_feed', 'club_rides', '_community_booking_gate', 'booking_late');
-- select position('required_tag_id is null' in pg_get_functiondef('public.screen_feed'::regproc)) > 0 as tv_hides_tagged;
-- select id, slug, name, color, locked, auto_grant from public.tags where id = 'tag_tri_nt';
-- select count(*) as push_words from public.push_words where key = 'kind:tyouth';
-- select pg_get_constraintdef(oid) from pg_constraint where conname = 'promo_codes_ride_kind_known';
