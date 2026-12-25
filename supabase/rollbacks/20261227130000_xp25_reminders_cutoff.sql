-- ============================================================================
-- Rollback of 20261227130000_xp25_reminders_cutoff.sql (the file of 1 December under its new number): the waitlist and the reminders as they were before it.
--   * _promote_next_waitlist, _wl_offer_tick, _updates_wl_in, _updates_wl_offer, _hub_push_tick: the texts that file was
--     written from (20261110235000 + 20261111180600's line; 20261111235000; 20261119000100; 20261114080300; 20261119000700).
--   * _wl_offer_fill: its five lines back to the one it had, on the live text (so 20261201155000's line stays where it is).
--   * the new functions, the table wl_quiet_hold and the words remind2 / remind2:nc are dropped; the ledger row deleted.
-- Rows already in push_outbox stay (a 'rem-2h-' row keeps showing in Updates under its stored title and body).
-- Whatever waited in wl_quiet_hold is lost: a rider seated in the night before this ran gets no "You have a place" line,
-- and a ride noted in the night is not looked at again (staff see the free place).
-- The settings keys (wl_cutoff_min, quiet_from_h, quiet_to_h) may stay in staff_options: nothing reads them afterwards.
-- It stops, changing nothing, unless the six functions hold that file's texts: where 20261227140000_xp25_waitlist.sql is
-- applied, undo that one first. staff_wl_freed leaves the first-names desk's list. Run supabase/checks/security-attributes.sql after.
-- ============================================================================

begin;
set local lock_timeout = '5s';

do $pre$
declare f record; m text;
begin
  for f in select * from (values
    ('public._promote_next_waitlist(text)', '42770b743cf9164d17f8e6056dcc886e', ''),
    ('public._wl_offer_tick()', 'e58315267e4f5d7d3e083bfd3ebea990', ''),
    ('public._updates_wl_in()', '243d0581fdf57006f5200b630a4a4327', ''),
    ('public._updates_wl_offer()', '15ce8b73a4834cf47c3cfbe3a67299a9', ''),
    ('public._hub_push_tick()', 'cbfa09e8c121783fc713344b86f40051', ''),
    ('public._wl_offer_fill(text)', '07ba345151945f1f79606e5a8b20adcc', 'bf9bf0e07c9b698eebe12a03d62075d8')
  ) v(fn, m1, m2) loop
    select md5(p.prosrc) into m from pg_proc p where p.oid = to_regprocedure(f.fn);
    if m is null or m not in (f.m1, f.m2) then
      raise exception '% does not hold the text of 20261227130000 (md5 %): it changed since, undo it by hand from its live definition', f.fn, m;
    end if;
  end loop;
end $pre$;

CREATE OR REPLACE FUNCTION public._promote_next_waitlist(p_session_id text)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare _s sessions%rowtype; _row queue_entries%rowtype; _n int; _own boolean; _held int; _a jsonb; k text; _mem int := 0;
begin
  select * into _s from sessions where id = p_session_id;
  if not found or coalesce(_s.needs_approval,false) then return null; end if;   -- staff pick riders on an approval ride
  perform pg_advisory_xact_lock(hashtext('promote:'||p_session_id));
  /* Settings > Business wl_offer_mode (20261009225000): staff choose, or the rider claims an offer */
  if _wl_mode() <> 'auto' then
    if _wl_mode() = 'claim' then perform _wl_offer_fill(p_session_id); end if;
    return null;
  end if;
  _own := coalesce(_s.event_kind,'') = 'community' and coalesce(_s.ride_kind,'') = 'petromin';
  select count(*) into _held from queue_entries q
   where q.session_id = p_session_id
     and coalesce(q.status,'') not in ('cancelled','removed','noshow','waitlist')
     and (_own or coalesce(q.type_preference,'') <> 'Own');
  if _held >= coalesce(_s.capacity, 12) then return null; end if;
  -- The members limit, counted as _community_booking_gate counts it: a member's booking moves up
  -- only while the members are under it (bug hunt 2026-10-28).
  if _s.member_cap is not null then
    select count(*) into _mem from queue_entries q
     where q.session_id = p_session_id and q.partner is null
       and coalesce(q.status,'') not in ('cancelled','removed','noshow','waitlist');
  end if;
  select * into _row from queue_entries
   where session_id = p_session_id and status = 'waitlist'
     and (_own or coalesce(type_preference,'') <> 'Own')
     and not (_s.member_cap is not null and _mem >= _s.member_cap
              and partner is null and coalesce(type_preference,'') <> 'Own')
     /* bikes out of service take their places off, the rider's own bike type's too, as _out_bikes_guard
        counts them for a new booking (bug hunt 2026-11-10, 20261110235000) */
     /* ... and the type's own places, with no bike out too (each type capped on its own, 20261111180600) */
     and _out_bikes_room(p_session_id, type_preference, id, true)
   order by coalesce(waitlist_num, 2147483647), registered_at
   limit 1;
  if not found then return null; end if;
  perform set_config('mm.promoting','1',true);
  update queue_entries set status='waiting' where id = _row.id and status='waitlist';
  get diagnostics _n = row_count;
  perform set_config('mm.promoting','',true);
  if _n = 0 then return null; end if;   -- another device got there first
  begin
    _a := _addon_map(_row.addons);
    for k in select jsonb_object_keys(_a) loop
      update inventory i
         set qty = i.qty - greatest((_a->>k)::int - coalesce((coalesce(_row.addons_held, '{}'::jsonb)->>k)::int, 0), 0)
       where i.id = k;
    end loop;
    update queue_entries set addons_held = _a where id = _row.id;
  exception when others then null;
  end;
  return _row.id;
end $function$;

CREATE OR REPLACE FUNCTION public._wl_offer_tick()
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare sid text; _n int := 0;
begin
  for sid in
    with x as (update waitlist_offers set status = 'expired'
                where status = 'open' and expires_at <= now() returning session_id)
    select distinct session_id from x
  loop
    -- one session whose offers cannot be made leaves the others' expiries and offers standing (bug hunt 2026-11-11)
    begin
      _n := _n + _wl_offer_fill(sid);
    exception when others then null;
    end;
  end loop;
  return _n;
end $function$;

CREATE OR REPLACE FUNCTION public._updates_wl_in()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare s sessions%rowtype; t record;
begin
  begin
    if new.customer_id is null then return null; end if;
    if exists (select 1 from waitlist_offers o
                where o.booking_id = new.id and o.status = 'claimed' and o.claimed_at > now() - interval '5 minutes') then
      return null;
    end if;
    select * into s from sessions where id = new.session_id;
    if not found or s.status = 'deleted' or s.session_date < to_char(_ksa_today(), 'YYYY-MM-DD') then return null; end if;
    select * into t from _push_text(new.customer_id, 'wlin', array[_push_sess_name(new.customer_id, s.title, s.ride_kind)]);
    insert into push_outbox (customer_id, tag, title, body, url, cat, key, args)
    values (new.customer_id, left('booking-' || new.id, 64), left(t.title, 120), left(t.body, 300), '/my-bookings', 'rides',
            'wlin', array[coalesce(nullif(trim(s.title), ''), 'kind:' || coalesce(s.ride_kind, 'jcc'))])
    -- A booking given a place a second time (staff put it back on the waitlist) is new again: the row is written
    -- afresh, unread, with what the gate decided for it now (EXCLUDED carries the gate's sent_at / result / lang), and
    -- keeps its tag, so a phone still shows one notification for it (bug hunt 2026-11-18, sql04-2).
    on conflict (customer_id, tag) do update
       set title = excluded.title, body = excluded.body, url = excluded.url, cat = excluded.cat, lang = excluded.lang,
           key = excluded.key, args = excluded.args, sent_at = excluded.sent_at, result = excluded.result,
           created_at = now(), read_at = null;
  exception when others then
    null; -- a booking is never refused for a message
  end;
  return null;
end $function$;

CREATE OR REPLACE FUNCTION public._updates_wl_offer()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare q queue_entries%rowtype; s sessions%rowtype; t record; v_min text;
begin
  begin
    if new.status is distinct from 'open' then return null; end if;
    select * into q from queue_entries where id = new.booking_id;
    if not found or q.customer_id is null then return null; end if;
    select * into s from sessions where id = new.session_id;
    if not found then return null; end if;
    v_min := greatest(1, round(extract(epoch from (new.expires_at - coalesce(new.offered_at, now()))) / 60.0))::int::text;
    select * into t from _push_text(q.customer_id, 'wloffer', array[_push_sess_name(q.customer_id, s.title, s.ride_kind), v_min]);
    insert into push_outbox (customer_id, tag, title, body, url, cat, key, args)
    values (q.customer_id, left('offer-' || new.id, 64), left(t.title, 120), left(t.body, 300), '/?claim=' || new.token, 'rides',
            'wloffer', array[coalesce(nullif(trim(s.title), ''), 'kind:' || coalesce(s.ride_kind, 'jcc')), v_min])
    on conflict (customer_id, tag) do nothing;
  exception when others then
    null; -- an offer is never refused for a message
  end;
  return null;
end $function$;

CREATE OR REPLACE FUNCTION public._hub_push_tick()
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_ksa timestamp := now() at time zone 'Asia/Riyadh'; v_today date := (now() at time zone 'Asia/Riyadh')::date;
  v_month date := date_trunc('month', (now() at time zone 'Asia/Riyadh'))::date; v_n int := 0; r record; t record;
  v_sess text; v_at text; v_sent timestamptz; v_key text;
begin
  -- the evening before, from 21:00: every live booking on tomorrow's sessions, with push or without
  if extract(hour from v_ksa) >= 21 then
    -- One reminder per account and session (bug hunt 2026-11-18, sql01-4): an account holding several places there (a
    -- friend on a group ride, a party on the Farm House night) got one per place, all alike. It opens the account's
    -- first ticket there, and none is written while any of its places there already has one.
    for r in select distinct on (q.customer_id, s.id)
                    q.id, q.customer_id, q.reminded_at, s.id as sid, s.title, s.ride_kind, w.starts_at
               from queue_entries q join sessions s on s.id = q.session_id
               cross join lateral _session_window(s) w
              where s.session_date = to_char(v_today + 1, 'YYYY-MM-DD') and s.status <> 'deleted' and s.cancelled_at is null
                and s.ride_status is distinct from 'cancelled' and not coalesce(s.draft, false)
                and q.status = 'waiting' and q.customer_id is not null
                and coalesce(q.approval, 'approved') = 'approved'
                and not exists (select 1 from queue_entries q2
                                  join push_outbox o on o.customer_id = q2.customer_id and o.tag = 'rem-' || q2.id
                                 where q2.session_id = q.session_id and q2.customer_id = q.customer_id)
              order by q.customer_id, s.id, q.registered_at nulls last, q.id loop
      v_sess := coalesce(nullif(trim(r.title), ''), 'kind:' || coalesce(r.ride_kind, 'jcc'));
      v_at := to_char(r.starts_at at time zone 'Asia/Riyadh', 'HH24:MI');
      v_key := _updates_key('remind', r.sid); -- a session with no bike is not a ride
      -- its reminder has the words 20261114080200_still_coming wrote, with the sentence about cancelling
      if v_key = 'remind_s' then v_key := 'remind:nc'; end if;
      select * into t from _push_text(r.customer_id, v_key, array[_push_sess_name(r.customer_id, r.title, r.ride_kind), v_at]);
      -- staff already reminded this booking by hand: its row is for the list only
      insert into push_outbox (customer_id, tag, title, body, url, cat, key, args, sent_at, result)
      values (r.customer_id, 'rem-' || r.id, left(t.title, 120), left(t.body, 300), '/my-bookings?tk=' || r.id, 'rides', v_key, array[v_sess, v_at],
              case when r.reminded_at is not null then now() end, case when r.reminded_at is not null then 'inapp' end)
      on conflict (customer_id, tag) do nothing
      returning sent_at into v_sent;
      if found then
        -- going out as a push (the gate left it waiting): staff skip that rider
        if v_sent is null then
          begin
            -- every place the account holds there: staff skip them all
            update queue_entries set reminded_at = now(), reminded_kind = 'push'
             where session_id = r.sid and customer_id = r.customer_id and status = 'waiting'
               and coalesce(approval, 'approved') = 'approved' and reminded_at is null;
          exception when others then
            null; -- a mark the table refuses never undoes the run's rows
          end;
        end if;
        v_n := v_n + 1;
      end if;
    end loop;
  end if;

  -- the 1st, from 10:00 to 21:59: the month's challenge is ready, to every active member
  if extract(day from v_ksa) = 1 and extract(hour from v_ksa) between 10 and 21 then
    for r in select h.customer_id from hub_levels h
              where h.month = v_month and _member_active(h.customer_id)
                and not exists (select 1 from push_outbox o
                                 where o.customer_id = h.customer_id and o.tag = 'hub-ch-' || to_char(v_month, 'YYYYMM')) loop
      select * into t from _push_text(r.customer_id, 'challenge', '{}');
      insert into push_outbox (customer_id, tag, title, body, url, cat, key, args)
      values (r.customer_id, 'hub-ch-' || to_char(v_month, 'YYYYMM'), left(t.title, 120), left(t.body, 300), '/members?src=push', 'community',
              'challenge', '{}')
      on conflict (customer_id, tag) do nothing;
      if found then v_n := v_n + 1; end if;
    end loop;
  end if;

  -- the Saturday recap, written in the last 12 hours, to the members who rode it (08:00 to 21:59); its words carry no
  -- head count (members never see the club's numbers: bug hunt 2026-11-18, sql01-2) (20261119000700)
  if extract(hour from v_ksa) between 8 and 21 then
    for r in select distinct p.id as pid, p.riders, q.customer_id
               from hub_posts p join queue_entries q on q.session_id = p.session_id and q.status = 'done'
              where p.auto and not p.hidden and p.created_at > now() - interval '12 hours' and coalesce(p.riders, 0) >= 10
                and q.customer_id is not null and _member_active(q.customer_id)
                and not exists (select 1 from push_outbox o where o.customer_id = q.customer_id and o.tag = 'hub-rc-' || p.id) loop
      select * into t from _push_text(r.customer_id, 'recap', '{}');
      insert into push_outbox (customer_id, tag, title, body, url, cat, key, args)
      values (r.customer_id, 'hub-rc-' || r.pid, left(t.title, 120), left(t.body, 300), '/members?src=push', 'community',
              'recap', '{}')
      on conflict (customer_id, tag) do nothing;
      if found then v_n := v_n + 1; end if;
    end loop;
  end if;
  return v_n;
end $function$;

do $fill$
declare
  d text; m text;
  a text := $a$  if _wl_mode() <> 'claim' then return 0; end if;$a$;
  b text := $b$  /* The cut-off and the quiet hours (20261202100000): offers are made in claim mode and, in Automatic, once the rider can
     no longer be told more than the cut-off before the time to turn up (_wl_plan). During the quiet hours none is made:
     the ride is noted (wl_quiet_hold) and looked at again when they end (_quiet_release) */
  if _wl_plan(p_session_id) = 'wait' then perform _wl_hold(p_session_id); return 0; end if;
  if _wl_plan(p_session_id) <> 'offer' then return 0; end if;$b$;
begin
  select pg_get_functiondef('public._wl_offer_fill(text)'::regprocedure) into d;
  if (length(d) - length(replace(d, b, ''))) <> length(b) then
    raise exception '_wl_offer_fill: the lines of 20261202100000 were not found exactly once';
  end if;
  execute replace(d, b, a);
  select md5(p.prosrc) into m from pg_proc p where p.oid = 'public._wl_offer_fill(text)'::regprocedure;
  if m not in ('e81a4908f61fc2a10a4169fabde58d9f', '81ffdf765342b4cac766be9201b10c57') then
    raise exception '_wl_offer_fill is not the text it was before 20261202100000 (md5 %)', m;
  end if;
end $fill$;

do $min$
declare d text := pg_get_functiondef('public._pii_min_rpcs()'::regprocedure);
begin
  if position($a$ 'staff_wl_freed',$a$ in d) > 0 then execute replace(d, $a$ 'staff_wl_freed',$a$, ''); end if;
end $min$;
drop function if exists public.staff_wl_freed(text, boolean);
drop function if exists public._remind2_tick(timestamptz);
drop function if exists public._quiet_release();
drop function if exists public._wl_hold(text);
drop function if exists public._wl_plan(text, timestamptz);
drop function if exists public._sess_turn_up(public.sessions);
drop function if exists public._ts_safe(text);
drop function if exists public._remind_eve_now(timestamptz);
drop function if exists public._quiet_end(timestamptz);
drop function if exists public._quiet_now(timestamptz);
drop function if exists public._wl_cutoff_min();
drop function if exists public._biz_int_in(text, int, int, int);
drop table if exists public.wl_quiet_hold;
delete from public.push_words where key in ('remind2', 'remind2:nc');

do $chk$
declare f record; m text;
begin
  for f in select * from (values
    ('public._promote_next_waitlist(text)', '98caaf4d1ab469f8d613b2a56c9961fe', ''),
    ('public._wl_offer_tick()', '129abded8ac35082bc13c85b5acf2f95', ''),
    ('public._updates_wl_in()', 'd7b98ec2dac98245fbeb84d43959b8c3', ''),
    ('public._updates_wl_offer()', 'f5964b71993002c56fcdcb2d008b3ee6', ''),
    ('public._hub_push_tick()', '59321b07b8090aec5efd0b523e13401e', ''),
    ('public._wl_offer_fill(text)', 'e81a4908f61fc2a10a4169fabde58d9f', '81ffdf765342b4cac766be9201b10c57')
  ) v(fn, m1, m2) loop
    select md5(p.prosrc) into m from pg_proc p where p.oid = to_regprocedure(f.fn);
    if m is null or m not in (f.m1, f.m2) then raise exception '% is not back to its earlier text (md5 %)', f.fn, m; end if;
    if not exists (select 1 from pg_proc p where p.oid = to_regprocedure(f.fn) and p.prosecdef
                     and exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c like 'search_path=%')) then
      raise exception '% lost SECURITY DEFINER or its search_path', f.fn;
    end if;
    if has_function_privilege('anon', f.fn, 'execute') or has_function_privilege('authenticated', f.fn, 'execute') then
      raise exception '% is open to a client', f.fn;
    end if;
  end loop;
end $chk$;

delete from supabase_migrations.schema_migrations where version = '20261227130000';

commit;

notify pgrst, 'reload schema';
