-- ============================================================================
-- The Friday Ride and its tag (the user, 2026-12-06: "create a new friday ride under micromobility experiences only make
-- it visible for accounts that hold the new Friday badge i want you to create, i will give you more details later", then
-- their picks: name Friday Ride / جولة الجمعة, a bike and the word FRI outlined in coral #c2410c, staff give it by hand,
-- staff-only; seen by accounts that hold the tag AND are community members).
--
-- ride_kind 'fri', event_kind 'community', open_to_all false (members only: _community_booking_gate), required_tag_id
-- 'tag_friday' (the app's new-session form and editor write both), session id suffix -fr. Until the ride's details come
-- it is the Wednesday Community Ride's shape (20261125170000): paid_ride true with sessions.price null (the ride_prices
-- fare per type at the desk, own bike free), no approval, 500 places, a party of two (_group_ride_cap), the ride waiver,
-- gathering then start in bike_slots._time. No session is made here.
--
--   1. tags row tag_friday (slug friday, locked, never auto-granted; customer_tags is staff-only, so riders never see it).
--   2. The kind where the server names kinds: the promo kind list and _session_kind (from 20261202160000),
--      _vol_sess_name (20261202160000), booking_late (20261125170000: it gathers, as the Wednesday ride),
--      calendar_feed (20261125170000 with the three ktbus patches of 20261202160000 written in; fri its own kind,
--      featurable by the switch, never featured by default; a club event only to a holder of its tag, as before).
--   3. Who may know of it:
--      - list_sessions (20261028100000): a fri session only to a holder of tag_friday who is a community member
--        (_member_active), or to someone already booked on it. The table's RLS ("read ungated or staff") already hides
--        every required_tag_id row from anyone but staff.
--      - rider_sessions (20261111030000): anon could list any kind's open sessions by name (rider_sessions('fri'));
--        it now never lists a session with required_tag_id. Its only caller is the Petromin form.
--      - queue_public (the view of 20261028120100): anon read every booking's session id, date and count; it now
--        leaves out the Friday Ride's rows. Same columns and order, so the owner and grants stay (CREATE OR REPLACE).
--      - volunteer_opportunities (20261111140000): anon's list of sessions staff open volunteering on named any session;
--        it now never names one with required_tag_id (it knows no viewer, so not even a holder sees it there).
--        volunteer_me's open_count and hub_feed's volunteer id still count / name such a session if staff open
--        volunteering on it (left as they are: staff's own choice, no title or time given).
--      Already closed, nothing restated: customer_create_booking and customer_booking_update refuse a session with
--      required_tag_id to a non-holder (SESSION_CLOSED / false); club_rides, saturday_rides, badge_weeks, _hub_going
--      and member_area skip it; session_opening / open reminders check the tag; calendar_feed's club events check it.
--   4. push_words 'kind:fri': the kind's name in the evening-before reminder (a booked rider's), eleven languages.
-- Nothing else needs the kind: _fare_now / _booking_fare answer ride_prices for it as for wed; _updates_key, the
-- waiver (staff_record_waiver: the ride waiver), _group_ride_cap and _capacity_guard treat it as any community ride.
-- Functions are restated from their latest text in this folder (the files named above) with the one change; SECURITY
-- DEFINER and the search_path are kept.
--
-- Safe before the app: nothing reads 'fri' until a session of that kind exists.
-- Undo: delete from public.push_words where key = 'kind:fri'; delete from public.customer_tags where tag_id =
--       'tag_friday'; delete from public.tags where id = 'tag_friday'; re-run the restated functions and the view from
--       the files named above (with the ktbus patches of 20261202160000 for calendar_feed).
-- ============================================================================
begin;
set local lock_timeout = '5s';

-- ── 1. The tag ─────────────────────────────────────────────────────────────────
insert into public.tags (id, slug, name, color, description, auto_grant, locked, created_at)
values
  ('tag_friday', 'friday', 'Friday Ride', '#c2410c',
   'Sees and books the Friday Ride (with the Community tag). Given by staff, seen only by staff.',
   false, true, (extract(epoch from now()) * 1000)::bigint)
on conflict (id) do update set color = excluded.color;

-- ── 2. The kind where the server names kinds ──────────────────────────────────
alter table public.promo_codes drop constraint if exists promo_codes_ride_kind_known;
alter table public.promo_codes add constraint promo_codes_ride_kind_known
  check (ride_kind is null or ride_kind in ('jcc','saturday','petromin','swim','workshop','snd96','event','runher','vlap','arena','defe5k','blood','yoga','farm','ktri','paint','wed','ktbus','fri'));

create or replace function public._session_kind(p_session text)
 returns text
 language sql
 stable security definer
 set search_path to 'public'
as $function$
  select case
           when s.ride_kind = 'snd96' then 'snd96'
           when coalesce(s.event_kind, '') <> 'community' then 'jcc'
           when s.ride_kind in ('event','petromin','swim','workshop','runher','vlap','arena','defe5k','blood','yoga','farm','ktri','paint','wed','ktbus','fri') then s.ride_kind
           else 'saturday'
         end
    from sessions s where s.id = p_session
$function$;
revoke execute on function public._session_kind(text) from public, anon, authenticated;

create or replace function public._vol_sess_name(p_session text)
 returns text
 language sql
 stable security definer
 set search_path to 'public'
as $function$
  select case when s.ride_kind in ('saturday', 'petromin', 'swim', 'workshop', 'snd96', 'event', 'runher', 'vlap', 'arena', 'defe5k', 'blood', 'yoga', 'farm', 'ktri', 'paint', 'wed', 'ktbus', 'fri')
              then coalesce(nullif(btrim(s.title), ''),
                            case s.ride_kind when 'saturday' then 'Saturday Social Ride' when 'petromin' then 'Petromin night' /* the user's pick, 2026-11-10 (20261110235400) */
                              when 'swim' then 'Triathlon Pool Session' when 'workshop' then 'T100 Triathlon Prep'
                              when 'snd96' then 'Saudi National Day 96 Ride' when 'event' then 'Event' when 'runher' then 'Run for Her'
                              when 'vlap' then 'Victory Lap' when 'arena' then 'Arena Heros Hybrid Race' when 'defe5k' then 'DEFE 5KM Run'
                              when 'yoga' then 'Hatha Yoga for Cyclists' /* 20261112120000 */
                              when 'farm' then 'Farm House Night' /* 20261114130000 */
                              when 'ktri' then 'KAUST Triathlon' /* 20261122150000 */
                              when 'paint' then 'Tee Painting Workshop' /* 20261123150000 */
                              when 'wed' then 'Wednesday Community Ride' /* 20261125170000 */
                              when 'ktbus' then 'KAUST Triathlon Transport' /* 20261202160000 */
                              when 'fri' then 'Friday Ride' /* 20261206230000 */
                              else 'MicroMobility Blood Donation' end) /* 20261122120000 */
              else 'Jeddah Corniche Circuit' end
    from sessions s where s.id = p_session
$function$;
revoke all on function public._vol_sess_name(text) from public, anon, authenticated;

-- "Running late?" from the meet-up time, as the Wednesday ride
create or replace function public.booking_late(p_id text, p_token text, p_session text, p_min integer)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare s sessions%rowtype; v_kind text; v_from timestamptz; v_to timestamptz; v_start timestamptz; v_n int; v_at timestamptz;
begin
  if p_id is null or p_token is null or not _cust_token_ok(p_id, p_token) then return jsonb_build_object('ok', false, 'error', 'denied'); end if;
  if p_min is not null and p_min not in (10, 20, 30) then return jsonb_build_object('ok', false, 'error', 'bad'); end if;
  select * into s from sessions where id = p_session;
  if not found or s.status = 'deleted' or s.cancelled_at is not null or s.ride_status is not distinct from 'cancelled' then
    return jsonb_build_object('ok', false, 'error', 'closed');
  end if;
  -- a time to turn up: the kinds that gather (their times are "gathering, then start") and the ones that start together
  v_kind := _session_kind(s.id);
  if coalesce(s.ride_kind, '') = 'testride'
     or v_kind not in ('saturday', 'snd96', 'runher', 'vlap', 'farm', 'wed', 'fri', 'workshop', 'event', 'yoga', 'defe5k', 'ktri', 'paint') then
    return jsonb_build_object('ok', false, 'error', 'closed');
  end if;
  select w.starts_at, w.ends_at into v_from, v_to from _session_window(s) w;
  if v_to < v_from then v_to := v_to + interval '1 day'; end if; -- a session that runs past midnight
  v_start := case when v_kind in ('saturday', 'snd96', 'runher', 'vlap', 'farm', 'wed', 'fri') then v_to else v_from end;
  if v_from is null or now() < v_from - interval '3 hours' or now() >= v_start + interval '2 hours' then
    return jsonb_build_object('ok', false, 'error', 'closed');
  end if;
  -- a party partly (or wholly) checked in is past asking: the desk sees them (review fix)
  if exists (select 1 from queue_entries q where q.session_id = p_session and q.customer_id = p_id and q.status in ('active', 'done')) then
    return jsonb_build_object('ok', false, 'error', 'closed');
  end if;
  v_at := case when p_min is null then null else now() end;
  -- the rider's own seated rows, all of them: one answer for the party; a late rider is a coming one
  update queue_entries q
     set late_min = p_min, late_at = v_at,
         coming_at = case when p_min is not null and (q.coming_at is null or q.coming_at < v_from - interval '48 hours')
                          then now() else q.coming_at end
   where q.session_id = p_session and q.customer_id = p_id and q.status = 'waiting'
     and coalesce(q.approval, 'approved') = 'approved';
  get diagnostics v_n = row_count;
  if v_n = 0 then return jsonb_build_object('ok', false, 'error', 'none'); end if;
  return jsonb_build_object('ok', true, 'late_min', p_min, 'late_at', v_at, 'n', v_n,
    'coming_at', (select min(q.coming_at) from queue_entries q
                   where q.session_id = p_session and q.customer_id = p_id and q.status = 'waiting' and q.coming_at is not null));
end $function$;

-- The club's calendar: the kind is its own, never featured by default
create or replace function public.calendar_feed(p_key text)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare
  f       calendar_feeds%rowtype;
  v       jsonb;
  vc      jsonb := '[]'::jsonb;
  v_from  text := to_char((now() at time zone 'Asia/Riyadh')::date - 1, 'YYYY-MM-DD');
  v_today date := (now() at time zone 'Asia/Riyadh')::date;
  v_cid   text;
  v_g     text;
  v_mem   boolean;
begin
  -- A key nobody holds answers exactly as a rider with no bookings does.
  if p_key is null or p_key !~ '^[0-9a-f]{64}$' then
    return jsonb_build_object('ok', true, 'items', '[]'::jsonb);
  end if;
  select c.* into f from calendar_feeds c where c.feed_key = p_key;
  if not found then
    return jsonb_build_object('ok', true, 'items', '[]'::jsonb);
  end if;
  -- The address's own meter: 60 reads in an hour, then nothing more until the hour is out. Kept on the row, so the
  -- key is never an identifier in a log or throttle table.
  if f.hits_from is null or f.hits_from < now() - interval '1 hour' then
    update calendar_feeds c set hits = 1, hits_from = now(), read_at = now() where c.customer_id = f.customer_id;
  elsif f.hits >= 60 then
    return jsonb_build_object('ok', false, 'error', 'busy');
  else
    update calendar_feeds c set hits = c.hits + 1, read_at = now() where c.customer_id = f.customer_id;
  end if;
  -- One row per session the rider still holds a place on. to_jsonb reads the columns later migrations added
  -- (title_ar, archived_at), so a database without one of them answers null for it instead of failing.
  select coalesce(jsonb_agg(t.x order by t.x->>'date', t.x->>'time', t.x->>'id'), '[]'::jsonb) into v from (
    select distinct on (s.id) jsonb_build_object(
             'id', q.id,
             'date', s.session_date,
             'time', substring(coalesce(s.bike_slots, '') from '"_time"\s*:\s*"([^"]*)"'),
             'ek', a.sj->>'event_kind',
             'rk', a.sj->>'ride_kind',
             'appr', a.sj->'needs_approval',
             'title', nullif(btrim(a.sj->>'title'), ''),
             'title_ar', nullif(btrim(a.sj->>'title_ar'), ''),
             'meet', nullif(btrim(a.sj->>'meet_url'), ''),
             -- the breakfast spot's location stays unsaid until staff's time; the meeting point shows at once
             'loc', case when b.held then null else nullif(btrim(s.location), '') end,
             'held', b.held) as x
      from queue_entries q
      join sessions s on s.id = q.session_id
      cross join lateral (select to_jsonb(s) as sj) a
      cross join lateral (select (s.reveal_at is not null and s.reveal_at > now()) as held) b
     where q.customer_id = f.customer_id
       and q.status in ('waiting', 'active')
       and s.session_date >= v_from
       and exists (select 1 from customers cu where cu.id = f.customer_id and (to_jsonb(cu)->>'archived_at') is null)
     order by s.id, q.queue_num, q.id
     limit 100
  ) t;
  -- The club's sessions (20261118211000), only when the rider turned them on: the Saturday rides for a member and the
  -- featured dates, as the app shows them to this rider, less what they hold. No breakfast spot ever; while the spot is
  -- held (reveal_at ahead) no place and no meeting point either.
  if f.club then
    select cu.id, cu.gender, coalesce(_member_active(cu.id), false) into v_cid, v_g, v_mem
      from customers cu where cu.id = f.customer_id and (to_jsonb(cu)->>'archived_at') is null;
    if v_cid is not null then
      select coalesce(jsonb_agg(t.x order by t.x->>'date', t.x->>'time', t.x->>'id'), '[]'::jsonb) into vc from (
        select jsonb_build_object(
                 'id', s.id,
                 'club', true,
                 'date', s.session_date,
                 'time', substring(coalesce(s.bike_slots, '') from '"_time"\s*:\s*"([^"]*)"'),
                 'ek', a.sj->>'event_kind',
                 'rk', a.sj->>'ride_kind',
                 'appr', a.sj->'needs_approval',
                 'title', nullif(btrim(a.sj->>'title'), ''),
                 'title_ar', nullif(btrim(a.sj->>'title_ar'), ''),
                 'meet', case when b.held then null else nullif(btrim(a.sj->>'meet_url'), '') end,
                 'loc', case when b.held then null else nullif(btrim(s.location), '') end,
                 'held', b.held) as x
          from sessions s
          cross join lateral (select to_jsonb(s) as sj) a
          cross join lateral (select (s.reveal_at is not null and s.reveal_at > now()) as held,
                                     (coalesce(s.event_kind, '') = 'community' and coalesce(s.ride_kind, '') <> 'snd96') as comm,
                                     substring(coalesce(s.bike_slots, '') from '"_feat"\s*:\s*("[^"]*"|[^,}\s]+)') as feat,
                                     substring(coalesce(s.bike_slots, '') from '"_fbk"\s*:\s*("[^"]*"|[^,}\s]+)') as fbk) b
          -- the app's _rideKind: a community session by its kind (a Saturday ride when it names none), anything else the circuit
          cross join lateral (select case when not b.comm then 'jcc'
                                          when s.ride_kind in ('petromin', 'swim', 'workshop', 'runher', 'vlap', 'arena', 'defe5k',
                                                               'blood', 'yoga', 'farm', 'event', 'ktri', 'paint', 'wed', 'ktbus', 'fri') then s.ride_kind
                                          else 'saturday' end as kind) k
         where s.session_date >= to_char(v_today, 'YYYY-MM-DD')
           and s.session_date <= to_char(v_today + 60, 'YYYY-MM-DD')
           -- shown to riders: live, or closed as Full, no waitlist (_sessShown)
           and (s.status in ('open', 'full')
                or (s.status = 'closed' and b.fbk is not null and b.fbk not in ('0', 'false', 'null', '""')
                    and (a.sj->>'cancelled_at') is null and coalesce((a.sj->>'draft')::boolean, false) = false
                    and (a.sj->>'opens_at') is null))
           -- a private event only to a holder of its tag (list_sessions); the Friday Ride's tag is checked here as any
           -- private event's, so it never reaches a calendar without the tag (20261206230000)
           and (s.required_tag_id is null
                or exists (select 1 from customer_tags ct where ct.customer_id = v_cid and ct.tag_id = s.required_tag_id
                             and _ctag_active(ct.starts_at, ct.expires_at)))
           -- men only or women only: that gender alone
           and (a.sj->>'gender_only' is null or a.sj->>'gender_only' = v_g)
           -- the members' gate of a community session
           and (not b.comm or coalesce((a.sj->>'open_to_all')::boolean, false) or v_mem)
           -- (a) the Saturday ride for a member, (b) a featured date (_featured)
           and ((k.kind = 'saturday' and v_mem)
                or (k.kind in ('saturday', 'petromin', 'swim', 'defe5k', 'yoga', 'farm', 'ktri', 'paint', 'wed', 'ktbus', 'fri')
                    and case when b.feat is null or b.feat = 'null' then k.kind in ('yoga', 'defe5k', 'farm', 'ktri', 'paint', 'ktbus')
                             else b.feat not in ('0', 'false', '""') end))
           -- what the rider holds is in the feed already, as their booking
           and not exists (select 1 from queue_entries q where q.session_id = s.id and q.customer_id = v_cid
                              and q.status in ('waiting', 'active'))
         order by s.session_date, s.id
         limit 60
      ) t;
    end if;
  end if;
  v := v || vc;
  -- Nothing ahead: the same answer a key nobody holds gets, without the language.
  if v = '[]'::jsonb then return jsonb_build_object('ok', true, 'items', v); end if;
  return jsonb_build_object('ok', true, 'lang', f.lang, 'items', v);
end $function$;

-- ── 3. Who may know of it ─────────────────────────────────────────────────────
-- the sessions a rider is sent: a Friday Ride to its tag's holders who are members
create or replace function public.list_sessions(p_id text, p_token text)
 returns setof sessions
 language plpgsql
 security definer
 set search_path to 'public', 'extensions'
as $function$
declare
  s sessions%rowtype;
  mine boolean := p_id is not null and p_token is not null and _cust_token_ok(p_id, p_token);
begin
  for s in
    select x.* from sessions x
     where (x.required_tag_id is null
        or (mine and (
             (exists (select 1 from customer_tags ct
                       where ct.customer_id = p_id and ct.tag_id = x.required_tag_id
                         and _ctag_active(ct.starts_at, ct.expires_at))
              -- the Friday Ride: its tag's holders who are community members, no one else (20261206230000)
              and (coalesce(x.ride_kind, '') <> 'fri' or coalesce(_member_active(p_id), false)))
             -- a booking the rider still holds, or a night they rode, keeps it visible after the tag lapses
             or exists (select 1 from queue_entries q
                         where q.session_id = x.id and q.customer_id = p_id
                           and q.status in ('waiting','waitlist','active','done')))))
       -- men only or women only is shown to everyone; booking it is held to that gender (_gender_entry_guard,
       -- 20261028100000)
     order by x.session_date
  loop
    -- the breakfast stop and where the ride goes stay unsaid until staff's time (sessions.reveal_at); the
    -- meeting point shows at once (2026-10-06)
    if s.reveal_at is not null and s.reveal_at > now() then
      s.location := null; s.route_slug := null;
      s.breakfast_name := null; s.breakfast_url := null; s.breakfast_name_ar := null;
      s.breakfast_offer_en := null; s.breakfast_offer_ar := null;
    end if;
    return next s;
  end loop;
end $function$;

-- the Petromin form's list, open to anyone: never a private event
create or replace function public.rider_sessions(p_source text DEFAULT 'petromin'::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_kind text := lower(regexp_replace(coalesce(p_source,''), '[^a-zA-Z0-9_-]', '', 'g'));
        v_today text := to_char(now() at time zone 'Asia/Riyadh', 'YYYY-MM-DD');
begin
  return coalesce((
    select jsonb_agg(jsonb_build_object(
             'id', s.id, 'title', s.title,
             'start', to_char(w.starts_at at time zone 'Asia/Riyadh', 'YYYY-MM-DD"T"HH24:MI:SS') || '+03:00',
             'end',   to_char(w.ends_at   at time zone 'Asia/Riyadh', 'YYYY-MM-DD"T"HH24:MI:SS') || '+03:00',
             -- when bikes are handed out, and where (20261111030000)
             'collect', _rider_collect(s),
             'place', nullif(trim(coalesce(s.location, '')), '')
           ) order by s.session_date)
    from sessions s cross join lateral _session_window(s) w
    where s.ride_kind = v_kind and _rider_session_open(s) and s.session_date >= v_today and w.ends_at > now()
      and s.gender_only is null   -- one for men only or women only is never listed to everyone (20261027150000)
      and s.required_tag_id is null   -- nor a private event: its tag's holders alone may know of it (20261206230000)
  ), '[]'::jsonb);
end $function$;

-- the no-PII bookings view anon reads: never a Friday Ride's rows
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
    -- never a Friday Ride's places: the view is anon's, and its session ids and counts would tell anyone it exists
    -- (20261206230000). Its riders read their own rows through my_bookings; the server counts its places.
    AND NOT EXISTS (SELECT 1 FROM sessions s WHERE s.id = queue_entries.session_id AND s.ride_kind = 'fri');

-- the volunteers' open list, read by anyone: never a private event
create or replace function public.volunteer_opportunities()
 returns jsonb
 language sql
 stable security definer
 set search_path to 'public'
as $function$
  select coalesce(jsonb_agg(jsonb_build_object(
           'id', s.id, 'title', s.title, 'ride_kind', s.ride_kind, 'event_kind', s.event_kind, 'date', s.session_date,
           'day', s.day, 'time', _vol_time(s.bike_slots),
           'location', case when s.reveal_at is null or s.reveal_at <= now() then s.location end, -- as list_sessions
           'about', w.about, 'needed', w.needed, 'roles', w.roles, 'min_age', w.min_age,
           'hours_mode', w.hours_mode, 'fixed_hours', w.fixed_hours, 'signup_open', w.signup_open,
           'opens_at', w.opens_at, 'closes_at', w.closes_at,
           'accepted', (select count(*) from volunteer_shifts x where x.session_id = w.session_id and x.status in ('accepted', 'done')),
           'role_needs', (select coalesce(jsonb_agg(jsonb_build_object('name', e ->> 'name', 'needed', (e ->> 'needed')::int,
                            'filled', (select count(*) from volunteer_shifts x where x.session_id = w.session_id and x.status in ('accepted', 'done') and x.role = e ->> 'name'))), '[]'::jsonb)
                            from jsonb_array_elements(w.role_needs) e),
           'meet_point', case when s.reveal_at is null or s.reveal_at <= now() then w.meet_point end, -- as the location
           'meet_map', case when s.reveal_at is null or s.reveal_at <= now() then w.meet_map end,
           'bring', w.bring, 'provided', w.provided, 'shirt_pickup', w.shirt_pickup, 'demands', w.demands,
           'partner', w.partner, 'partner_ar', w.partner_ar, 'skills', w.skills, 'skills_ar', w.skills_ar, 'gender', w.gender
         ) order by s.session_date, s.id), '[]'::jsonb)
    from volunteer_sessions w join sessions s on s.id = w.session_id
   where w.enabled and now() < w.closes_at and s.cancelled_at is null
     and s.required_tag_id is null; -- never a private event (the Friday Ride): anyone may read this list (20261206230000)
$function$;

-- ── 4. The kind's name for the evening-before reminder ───────────────────────
insert into public.push_words (key, lang, title, body) values
  ('kind:fri', 'en', 'Friday Ride', ''),             ('kind:fri', 'ar', 'جولة الجمعة', ''),
  ('kind:fri', 'fr', 'Sortie du vendredi', ''),      ('kind:fri', 'es', 'Recorrido del viernes', ''),
  ('kind:fri', 'pt', 'Passeio de sexta-feira', ''),  ('kind:fri', 'ur', 'جمعہ کی رائیڈ', ''),
  ('kind:fri', 'hi', 'शुक्रवार राइड', ''),            ('kind:fri', 'tl', 'Ride tuwing Biyernes', ''),
  ('kind:fri', 'ne', 'शुक्रबार राइड', ''),            ('kind:fri', 'bn', 'শুক্রবারের রাইড', ''),
  ('kind:fri', 'ms', 'Kayuhan Jumaat', '')
on conflict (key, lang) do update set title = excluded.title, body = excluded.body;

-- ── checks ─────────────────────────────────────────────────────────────────────
do $chk$
declare f text;
begin
  foreach f in array array['_session_kind','_vol_sess_name','booking_late','calendar_feed','list_sessions','rider_sessions','volunteer_opportunities'] loop
    if not exists (select 1 from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = f and p.prosecdef
                     and exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c like 'search_path=%')) then
      raise exception '% is missing, or lost SECURITY DEFINER or its search_path', f;
    end if;
  end loop;
  foreach f in array array['_session_kind','_vol_sess_name','booking_late','calendar_feed','list_sessions'] loop
    if not exists (select 1 from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = f
                     and p.prosrc like '%''fri''%') then
      raise exception '% does not know the fri kind', f;
    end if;
  end loop;
  if not exists (select 1 from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = 'calendar_feed'
                   and p.prosrc like '%''ktbus''%') then
    raise exception 'calendar_feed lost the ktbus kind';
  end if;
  if not exists (select 1 from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = 'rider_sessions'
                   and p.prosrc like '%required_tag_id is null%') then
    raise exception 'rider_sessions still lists a private event';
  end if;
  if not exists (select 1 from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = 'volunteer_opportunities'
                   and p.prosrc like '%required_tag_id is null%') then
    raise exception 'volunteer_opportunities still lists a private event';
  end if;
  if pg_get_viewdef('public.queue_public'::regclass) not like '%fri%' then
    raise exception 'queue_public still shows the Friday Ride';
  end if;
  if not has_table_privilege('anon', 'public.queue_public', 'SELECT') then
    raise exception 'queue_public lost its anon SELECT';
  end if;
  if not has_function_privilege('anon', 'public.list_sessions(text,text)', 'execute')
     or not has_function_privilege('anon', 'public.rider_sessions(text)', 'execute') then
    raise exception 'list_sessions or rider_sessions is no longer callable by the app';
  end if;
  if has_function_privilege('anon', 'public._session_kind(text)', 'execute')
     or has_function_privilege('anon', 'public._vol_sess_name(text)', 'execute') then
    raise exception 'an internal function is executable by a client';
  end if;
  if not exists (select 1 from public.tags where id = 'tag_friday' and locked and not auto_grant) then
    raise exception 'the Friday Ride tag is missing or not locked';
  end if;
  if (select count(*) from public.push_words where key = 'kind:fri') <> 11 then
    raise exception 'the kind:fri push words are not all there';
  end if;
  -- rider_sessions now skips private events: a Petromin night made tag-gated by hand would leave the Petromin form
  if exists (select 1 from public.sessions s where s.ride_kind = 'petromin' and s.required_tag_id is not null
               and s.session_date >= to_char((now() at time zone 'Asia/Riyadh')::date, 'YYYY-MM-DD')) then
    raise notice 'a coming Petromin night has required_tag_id set: the Petromin form no longer lists it';
  end if;
end $chk$;

insert into supabase_migrations.schema_migrations (version, name)
values ('20261206230000', 'friday_ride')
on conflict (version) do nothing;

notify pgrst, 'reload schema';
commit;
