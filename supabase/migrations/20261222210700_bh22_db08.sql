-- ============================================================================
-- Full review 2026-12-22, package db08: database fixes (20261222210700_bh22_db08)
-- Applied to staging and then production. Idempotent: safe to run twice.
--
-- What and why, by finding:
--  sql13-2  staff_care_set: a staff account with Bookings edit and no Care right could send an empty patch {} and get
--           the whole care case back (bool_and over no keys is NULL, and IF NULL does not refuse). Now an empty patch
--           is BAD_INPUT, the gate cannot be NULL, and the Bookings-only path (the two check-in ticks) answers
--           {id, looked_after_at, promise_kept_at} and never the case. Rebuilt from 20261203160000_care.sql.
--  sql13-6  staff_answer_name: "who named it" was a name the browser sent (p_by). It is now read on the server
--           (_ask_who()), and answer_names.by_id (new column, uuid) keeps the staff account. p_by stays in the
--           signature and is ignored. Rebuilt from 20261206200000_answer_tidy.sql.
--  sql17-1  calendar_feed: after two accounts are merged, the calendar address of the account merged away answered
--           an empty calendar for good (its bookings had moved to the kept account). The feed now follows merged_into
--           to the kept account (bookings, the archived check, the club part). Nothing is moved, so an unmerge needs
--           no step. Patched in place (its live text carries the regexp patches of 20261210120000 and 20261214120000).
--  fn1-1    calendar_feed: a test-ride date was taken for a Saturday ride and sent to every member's club calendar.
--           'testride' is its own kind now, as in the app's _rideKind and ics.js FEED_KINDS, so it is in neither club
--           branch. (t100r and tyouth were already their own kinds on the live text.) Patched in place.
--  perf-db-1, sql14-8  list_sessions gains p_since date default null. Null answers as before (every session the
--           caller may see), so the website and the form pages keep working unchanged. With a date it answers the
--           sessions from that day on plus every session the signed-in caller has a booking on (My Rides, tickets,
--           the rating gate). The 2-argument function is replaced by the 3-argument one (a call with p_id, p_token
--           alone resolves to it). Patched in place from its live text (20261206230000 + 20261211210000).
--           sat_ride_dates(p_from) is new: the dates of the Saturday rides since 18 Jul 2026, for the app's ride
--           number once it no longer holds every past session.
--           CLIENT (app.src.html _sessionsFetch, riders only): pass p_since = yesterday in Saudi time; on a database
--           without the argument (PGRST202) call again without it. _satRideNo: count the earlier dates from
--           sat_ride_dates() (read once per load) together with the sessions held.
--  sql14-4  A race badge stayed on an account after its result link was removed, replaced or declined. New trigger
--           race_result_links_badge_back takes back the badge the link gave (note 'Race result: ...'), unless the
--           account still holds another linked row of a result with the same badge. An account merged away is skipped
--           (the merge moves its badges).
--  sql14-6  result_claim: one claim at a time for an account (advisory lock) and the insert no longer raises a
--           duplicate key error. Rebuilt from 20261207003000_race_result_links.sql.
--  mod1-2   distance_board: no week arrows from a snapshot taken before the month (or year) board restarted.
--  mod1-7   distance_board: "near" only once the account itself is past place 10.
--  sql14-9, perf-db-2  The seven boards are stored (lr_board_cache, rebuilt every 5 minutes by pg_cron job
--           mm-lr-cache from _lr_board2, the one place a board is worked out). distance_board and my_board_places read
--           the stored copy when it is under 12 minutes old and of today (Saudi date); otherwise they work the board
--           out live, as before. distance_board looks up names, last week's places and medals only for the rows it
--           answers. A board can be up to 5 minutes behind a close-out or an approved distance.
--           distance_board and my_board_places rebuilt from 20261208160000_results_section.sql. Same return shapes.
--  Indexes  sessions (session_date) and queue_entries (customer_id, session_id), each only where no index already
--           leads with that column.
--
-- Rollback idea:
--   re-run staff_care_set from 20261203160000, staff_answer_name from 20261206200000, result_claim from 20261207003000,
--   distance_board and my_board_places from 20261208160000;
--   drop trigger race_result_links_badge_back on public.race_result_links; drop function public._rr_link_badge_back();
--   select cron.unschedule('mm-lr-cache'); drop function public._lr_cache_build(), public._lr_board_cached(text);
--   drop table public.lr_board_cache, public.lr_board_built; drop function public.sat_ride_dates(date);
--   calendar_feed / list_sessions: remove the blocks marked "bh22 db08" from their definitions and run them again
--   (list_sessions back to (p_id text, p_token text), dropping the 3-argument one, with the anon/authenticated grants);
--   delete from supabase_migrations.schema_migrations where version = '20261222210700';
-- ============================================================================

begin;
set local lock_timeout = '5s';

-- ── sql13-2: staff_care_set ───────────────────────────────────────────────────
create or replace function public.staff_care_set(p_id bigint, p_patch jsonb)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare
  p jsonb := coalesce(p_patch, '{}'::jsonb); c care_cases%rowtype; k text; v_who text := _ask_who(); v_uid uuid := auth.uid();
  v_txt text; v_owner uuid; v_oname text; v_st text; v_reply_new boolean := false;
  v_care boolean := coalesce(_staff_mod('care', true), false);   -- bh22 db08 (sql13-2)
begin
  -- an empty patch changes nothing and was a way to read a case (sql13-2)
  if jsonb_typeof(p) <> 'object' or p = '{}'::jsonb then raise exception 'BAD_INPUT' using errcode = '22023'; end if;
  for k in select jsonb_object_keys(p) loop
    if k not in ('status', 'owner_id', 'note', 'cause', 'promise', 'reply', 'contacted', 'resolved', 'looked_after', 'promise_kept', 'unclear') then
      raise exception 'BAD_INPUT' using errcode = '22023';
    end if;
  end loop;
  if not (v_care
          or (coalesce((select bool_and(x in ('looked_after', 'promise_kept')) from jsonb_object_keys(p) x), false)
              and coalesce(_staff_mod('queue', true), false))) then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;
  select * into c from care_cases where id = p_id for update;
  if c.id is null then raise exception 'NOT_FOUND' using errcode = 'P0002'; end if;

  v_st := case when p ? 'status' then p ->> 'status' when (p ->> 'resolved') = 'true' then 'resolved'
               when (p ->> 'contacted') = 'true' and c.status = 'new' then 'contacted' end;
  if v_st is not null and v_st not in ('new', 'contacted', 'resolved') then raise exception 'BAD_INPUT' using errcode = '22023'; end if;
  if v_st is not null and v_st <> c.status then
    c.status := v_st;
    if v_st in ('contacted', 'resolved') and c.contacted_at is null then
      c.contacted_at := now(); c.contacted_by := v_uid; c.contacted_by_name := v_who;
    end if;
    if v_st = 'resolved' then c.resolved_at := now(); c.resolved_by := v_uid; c.resolved_by_name := v_who;
    else c.resolved_at := null; c.resolved_by := null; c.resolved_by_name := null; end if;
  end if;
  if (p ->> 'contacted') = 'true' and c.contacted_at is null then
    c.contacted_at := now(); c.contacted_by := v_uid; c.contacted_by_name := v_who;
  end if;
  if p ? 'owner_id' then
    if nullif(p ->> 'owner_id', '') is null then c.owner_id := null; c.owner_name := null;
    else
      begin v_owner := (p ->> 'owner_id')::uuid; exception when others then raise exception 'BAD_INPUT' using errcode = '22023'; end;
      select left(coalesce(nullif(btrim(s.display_name), ''), u.email::text), 120) into v_oname
        from staff s left join auth.users u on u.id = s.user_id where s.user_id = v_owner and s.disabled_at is null;
      if v_oname is null then raise exception 'BAD_INPUT' using errcode = '22023'; end if;
      c.owner_id := v_owner; c.owner_name := v_oname;
    end if;
  end if;
  if p ? 'note' then c.note := nullif(left(_ask_text(coalesce(p ->> 'note', '')), 2000), ''); end if;
  if p ? 'cause' then
    v_txt := nullif(p ->> 'cause', '');
    if v_txt is not null and v_txt not in ('bike_fault', 'size', 'not_booked', 'seat', 'waiting', 'staff', 'other') then
      raise exception 'BAD_INPUT' using errcode = '22023';
    end if;
    c.cause := v_txt;
    if v_txt in ('not_booked', 'size') and c.hold_entry is null then c.hold_armed := true; end if;
  end if;
  if p ? 'promise' then c.promise := nullif(left(_ask_text(coalesce(p ->> 'promise', '')), 200), ''); end if;
  if p ? 'reply' then
    v_txt := nullif(left(_ask_text(coalesce(p ->> 'reply', '')), 1000), '');
    if v_txt is distinct from c.reply then
      c.reply := v_txt; c.replied_at := case when v_txt is null then null else now() end;
      v_reply_new := v_txt is not null;
    end if;
  end if;
  if p ? 'looked_after' then
    if (p ->> 'looked_after') = 'true' then
      if c.looked_after_at is null then c.looked_after_at := now(); c.looked_after_by := v_uid; c.looked_after_by_name := v_who; end if;
    else c.looked_after_at := null; c.looked_after_by := null; c.looked_after_by_name := null; end if;
  end if;
  if p ? 'promise_kept' then
    if (p ->> 'promise_kept') = 'true' then
      if c.promise_kept_at is null then c.promise_kept_at := now(); c.promise_kept_by := v_uid; c.promise_kept_by_name := v_who; end if;
    else c.promise_kept_at := null; c.promise_kept_by := null; c.promise_kept_by_name := null; end if;
  end if;
  if p ? 'unclear' then c.unclear := (p ->> 'unclear') = 'true'; end if;

  update care_cases set status = c.status, contacted_at = c.contacted_at, contacted_by = c.contacted_by, contacted_by_name = c.contacted_by_name,
         resolved_at = c.resolved_at, resolved_by = c.resolved_by, resolved_by_name = c.resolved_by_name,
         owner_id = c.owner_id, owner_name = c.owner_name, note = c.note, cause = c.cause, hold_armed = c.hold_armed,
         promise = c.promise, reply = c.reply, replied_at = c.replied_at,
         looked_after_at = c.looked_after_at, looked_after_by = c.looked_after_by, looked_after_by_name = c.looked_after_by_name,
         promise_kept_at = c.promise_kept_at, promise_kept_by = c.promise_kept_by, promise_kept_by_name = c.promise_kept_by_name,
         unclear = c.unclear
   where id = c.id;
  if v_reply_new then perform _care_reply_note(c.id); end if;
  -- Bookings edit without Care edit: the two ticks it may set, never the case (sql13-2). The check-in box that sends a
  -- tick does not read the answer.
  if not v_care then
    return jsonb_build_object('id', c.id, 'looked_after_at', c.looked_after_at, 'promise_kept_at', c.promise_kept_at);
  end if;
  return _care_row(c.id);
end $function$;
revoke all on function public.staff_care_set(bigint, jsonb) from public, anon;
grant execute on function public.staff_care_set(bigint, jsonb) to authenticated;

-- ── sql13-6: staff_answer_name ────────────────────────────────────────────────
alter table public.answer_names add column if not exists by_id uuid;
comment on column public.answer_names.by_id is 'The staff account that gave the name (auth.uid(), set by staff_answer_name; 20261222210700).';

create or replace function public.staff_answer_name(p_field text, p_from text[], p_to text,
                                                    p_remember boolean default true, p_by text default null)
 returns integer
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare v_to text; v_from text[]; n integer := 0;
  v_by text := left(_ask_who(), 120);   -- bh22 db08 (sql13-6): who did it is read on the server; p_by is ignored
begin
  if not _staff_mod('community', true) then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
  if p_field not in ('profession', 'workplace') then raise exception 'FIELD' using errcode = '22023'; end if;
  v_to := _cap_words(p_to, false);
  if v_to is null or char_length(v_to) < 2 or char_length(v_to) > (case when p_field = 'profession' then 80 else 120 end)
     or v_to ~ '[<>"`{}]' then
    raise exception 'NAME' using errcode = '22023';
  end if;
  v_from := array(select distinct btrim(regexp_replace(f, '\s+', ' ', 'g')) from unnest(coalesce(p_from, '{}'::text[])) f
                   where f is not null and btrim(f) <> '');
  if cardinality(v_from) = 0 then raise exception 'FROM' using errcode = '22023'; end if;
  if cardinality(v_from) > 500 then raise exception 'FROM' using errcode = '22023'; end if;

  if p_remember then
    update answer_names set name = v_to, by_name = v_by, by_id = auth.uid(), at = now()
     where field = p_field and name = any(v_from);
    insert into answer_names (field, akey, variant, name, by_name, by_id)
    select distinct on (_answer_key(f)) p_field, _answer_key(f), left(f, 120), v_to, v_by, auth.uid()
      from unnest(v_from || v_to) f where _answer_key(f) <> '' order by _answer_key(f), f
    on conflict (field, akey) do update set name = excluded.name, by_name = excluded.by_name, by_id = excluded.by_id, at = now();
  end if;

  if p_field = 'profession' then
    update customers set profession = v_to
     where btrim(regexp_replace(profession, '\s+', ' ', 'g')) = any(v_from) and profession is distinct from v_to;
    get diagnostics n = row_count;
    update community_applications set profession = v_to
     where btrim(regexp_replace(profession, '\s+', ' ', 'g')) = any(v_from) and profession is distinct from v_to;
    update learn_applications set profession = v_to
     where btrim(regexp_replace(profession, '\s+', ' ', 'g')) = any(v_from) and profession is distinct from v_to
       and char_length(v_to) <= 80;
  else
    update customers set workplace = v_to
     where btrim(regexp_replace(workplace, '\s+', ' ', 'g')) = any(v_from) and workplace is distinct from v_to;
    get diagnostics n = row_count;
    update community_applications set workplace = v_to
     where btrim(regexp_replace(workplace, '\s+', ' ', 'g')) = any(v_from) and workplace is distinct from v_to;
    update learn_applications set workplace = v_to
     where btrim(regexp_replace(workplace, '\s+', ' ', 'g')) = any(v_from) and workplace is distinct from v_to;
  end if;
  return n;
end $function$;
revoke all on function public.staff_answer_name(text, text[], text, boolean, text) from public, anon;
grant execute on function public.staff_answer_name(text, text[], text, boolean, text) to authenticated;

-- ── sql17-1, fn1-1: calendar_feed, patched in place ───────────────────────────
do $do$
declare v text; a text; c integer; n integer := 0;
begin
  if to_regprocedure('public.calendar_feed(text)') is null then
    raise exception 'bh22_db08: calendar_feed(text) is missing on this database';
  end if;
  v := pg_get_functiondef('public.calendar_feed(text)'::regprocedure);
  if position('bh22 db08 (sql17-1)' in v) = 0 then
    a := $a$  -- One row per session the rider still holds a place on.$a$;
    c := (length(v) - length(replace(v, a, ''))) / length(a);
    if c = 0 then
      -- the live text of both databases carries no comments here (an earlier in-place patch rebuilt it without them):
      -- the bookings query's first line, once in the function (the club part reads into vc), is the place instead
      a := $a$  select coalesce(jsonb_agg(t.x order by t.x->>'date', t.x->>'time', t.x->>'id'), '[]'::jsonb) into v from ($a$;
      c := (length(v) - length(replace(v, a, ''))) / length(a);
    end if;
    if c <> 1 then raise exception 'bh22_db08: calendar_feed is not as expected (found % of [%])', c, a; end if;
    v := replace(v, a, $b$  /* bh22 db08 (sql17-1): an account merged away keeps its calendar address; the feed is the kept account's from
     here on (the meter above stays on the address's own row) */
  for v_hop in 1..5 loop
    select cu.merged_into into v_cid from customers cu where cu.id = f.customer_id;
    exit when v_cid is null;
    f.customer_id := v_cid;
  end loop;
  v_cid := null;
$b$ || a);
    n := n + 1;
  end if;
  if position($s$'testride'$s$ in v) = 0 then
    a := $a$) then s.ride_kind$a$;
    c := (length(v) - length(replace(v, a, ''))) / length(a);
    if c <> 1 then raise exception 'bh22_db08: calendar_feed is not as expected (found % of [%])', c, a; end if;
    -- fn1-1: the list is the app's _rideKind and ics.js FEED_KINDS; a kind missing here is taken for a Saturday ride
    v := replace(v, a, $b$, 'testride') then s.ride_kind$b$);
    n := n + 1;
  end if;
  if n > 0 then execute v; else raise notice 'calendar_feed already follows a merge and knows the test ride'; end if;
end $do$;

-- ── perf-db-1, sql14-8: list_sessions(p_id, p_token, p_since), patched in place ──
do $do$
declare
  v text; a text; c integer;
  o2 regprocedure := to_regprocedure('public.list_sessions(text,text)');
  o3 regprocedure := to_regprocedure('public.list_sessions(text,text,date)');
begin
  if o3 is not null and position('bh22 db08' in pg_get_functiondef(o3)) > 0 then
    if o2 is not null then drop function public.list_sessions(text, text); end if;
    raise notice 'list_sessions already takes p_since';
  elsif o2 is null then
    raise exception 'bh22_db08: list_sessions(text,text) is missing on this database';
  else
    v := pg_get_functiondef(o2);
    a := 'public.list_sessions(p_id text, p_token text)';
    c := (length(v) - length(replace(v, a, ''))) / length(a);
    if c <> 1 then raise exception 'bh22_db08: list_sessions is not as expected (found % of [%])', c, a; end if;
    v := replace(v, a, 'public.list_sessions(p_id text, p_token text, p_since date DEFAULT NULL::date)');
    a := E'\n     order by x.session_date\n  loop';
    c := (length(v) - length(replace(v, a, ''))) / length(a);
    if c <> 1 then raise exception 'bh22_db08: list_sessions is not as expected (found % of [%])', c, a; end if;
    v := replace(v, a, $b$
       /* bh22 db08 (perf-db-1, sql14-8): with p_since, the sessions from that day on and the ones the caller has a
          booking on (any status, as my_bookings lists them); without it, every session as before */
       and (p_since is null or x.session_date >= to_char(p_since, 'YYYY-MM-DD')
            or (mine and exists (select 1 from queue_entries q0 where q0.session_id = x.id and q0.customer_id = p_id)))$b$ || a);
    execute v;
    drop function public.list_sessions(text, text);
  end if;
end $do$;
revoke all on function public.list_sessions(text, text, date) from public;
grant execute on function public.list_sessions(text, text, date) to anon, authenticated;

-- the dates of the Saturday rides, for the app's "Ride no." once it holds only the sessions from yesterday on
create or replace function public.sat_ride_dates(p_from date default null)
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(t.d order by t.d), '[]'::jsonb) from (
    select distinct left(s.session_date, 10) as d
      from sessions s
     where coalesce(s.event_kind, '') = 'community'
       and coalesce(s.ride_kind, '') <> 'testride'
       and _session_kind(s.id) = 'saturday'
       and s.required_tag_id is null                 -- a private ride is not in the public count
       and s.status is distinct from 'deleted' and not coalesce(s.draft, false) and s.cancelled_at is null
       and left(s.session_date, 10) ~ '^\d{4}-\d{2}-\d{2}$'
       and left(s.session_date, 10) >= to_char(coalesce(p_from, date '2026-07-18'), 'YYYY-MM-DD')) t
$$;
revoke all on function public.sat_ride_dates(date) from public;
grant execute on function public.sat_ride_dates(date) to anon, authenticated;

-- ── sql14-4: the race badge follows its link ──────────────────────────────────
create or replace function public._rr_link_badge_back()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_badge text;
begin
  if old.status <> 'linked' then return null; end if;
  if tg_op = 'UPDATE' and new.status = 'linked' then return null; end if;
  -- an account merged away: the merge moves its badges, nothing is taken back here
  if exists (select 1 from customers c where c.id = old.customer_id and c.merged_into is not null) then return null; end if;
  select r.badge_id into v_badge from race_results r where r.id = old.result_id;
  if v_badge is null then return null; end if;
  if exists (select 1 from race_result_links l join race_results r on r.id = l.result_id
              where l.customer_id = old.customer_id and l.status = 'linked' and r.badge_id = v_badge and l.id <> old.id) then
    return null;
  end if;
  -- only the badge a link gave (_rr_link_put's note); one staff gave by hand stays
  delete from customer_badges cb
   where cb.customer_id = old.customer_id and cb.badge_id = v_badge and cb.note like 'Race result: %';
  return null;
end $$;
revoke all on function public._rr_link_badge_back() from public, anon, authenticated;
drop trigger if exists race_result_links_badge_back on public.race_result_links;
create trigger race_result_links_badge_back after delete or update of status on public.race_result_links
  for each row execute function public._rr_link_badge_back();

-- ── sql14-6: result_claim ─────────────────────────────────────────────────────
create or replace function public.result_claim(p_id text, p_token text, p_rid bigint, p_row text, p_legs text[] default '{}')
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare r race_results%rowtype; v_row jsonb; v_team boolean; v_legs text[] := '{}'; l race_result_links%rowtype;
begin
  if p_id is null or p_token is null or not _cust_token_ok(p_id, p_token) then return jsonb_build_object('ok', false, 'error', 'signin'); end if;
  -- one claim at a time for an account (bh22 db08, sql14-6): two calls at once both found no row, the second insert
  -- raised a duplicate key error, and two different rows sent together both passed the count of six
  perform pg_advisory_xact_lock(hashtext('rr_claim:' || p_id));
  select * into r from race_results where id = p_rid and status = 'published';
  if not found or r.detail is null then return jsonb_build_object('ok', false, 'error', 'gone'); end if;
  if r.members_only and not _member_active(p_id) then return jsonb_build_object('ok', false, 'error', 'members'); end if;
  v_row := _rr_row(r.detail, p_row);
  if v_row is null then return jsonb_build_object('ok', false, 'error', 'gone'); end if;
  v_team := coalesce(_rr_contest(r.detail, v_row->>'k')->'team' = 'true'::jsonb, false);
  if v_team then
    select coalesce(array_agg(distinct lower(btrim(x))), '{}') into v_legs
      from unnest(coalesce(p_legs, '{}')) x where (v_row->'legs') ? lower(btrim(x));
    if cardinality(v_legs) = 0 then return jsonb_build_object('ok', false, 'error', 'legs'); end if;
  elsif exists (select 1 from race_result_links o where o.result_id = p_rid and o.row_id = p_row and o.status = 'linked' and o.customer_id <> p_id) then
    return jsonb_build_object('ok', false, 'error', 'taken');
  end if;
  select * into l from race_result_links x where x.result_id = p_rid and x.row_id = p_row and x.customer_id = p_id;
  if found then
    if l.status = 'declined' then return jsonb_build_object('ok', false, 'error', 'declined'); end if;
    if l.status = 'claimed' and v_team then update race_result_links set legs = v_legs where id = l.id; end if;
    return jsonb_build_object('ok', true, 'status', l.status, 'link', l.id);
  end if;
  if (select count(*) from race_result_links x where x.customer_id = p_id and x.status = 'claimed') >= 6 then
    return jsonb_build_object('ok', false, 'error', 'limit');
  end if;
  insert into race_result_links (result_id, row_id, customer_id, legs, status, source, created_by)
  values (p_rid, p_row, p_id, v_legs, 'claimed', 'claim', 'rider')
  on conflict (result_id, row_id, customer_id) do nothing returning * into l;
  if l.id is null then   -- staff linked the row in the same moment: answer with what is there
    select * into l from race_result_links x where x.result_id = p_rid and x.row_id = p_row and x.customer_id = p_id;
    if l.status = 'declined' then return jsonb_build_object('ok', false, 'error', 'declined'); end if;
    return jsonb_build_object('ok', true, 'status', l.status, 'link', l.id);
  end if;
  return jsonb_build_object('ok', true, 'status', 'claimed', 'link', l.id);
end $function$;
revoke all on function public.result_claim(text, text, bigint, text, text[]) from public;
grant execute on function public.result_claim(text, text, bigint, text, text[]) to anon, authenticated;

-- ── sql14-9, perf-db-2: the boards, stored ────────────────────────────────────
create table if not exists public.lr_board_cache (
  board  text not null,
  cid    text not null,
  v      numeric not null,
  d      date,
  gender text,
  bd     text,
  primary key (board, cid)
);
comment on table public.lr_board_cache is
  'The seven distance / rides boards as _lr_board2 works them out, rebuilt every 5 minutes (_lr_cache_build, cron mm-lr-cache; 20261222210700). Read only by definer functions.';
create table if not exists public.lr_board_built (
  board    text primary key,
  built_at timestamptz not null
);
alter table public.lr_board_cache enable row level security;
alter table public.lr_board_built enable row level security;
revoke all on public.lr_board_cache from public, anon, authenticated;
revoke all on public.lr_board_built from public, anon, authenticated;

create or replace function public._lr_cache_build()
returns void language plpgsql security definer set search_path = public as $$
declare b text;
begin
  foreach b in array array['longest', 'month', 'lifetime', 'year', 'rides_month', 'rides_year', 'streak'] loop
    -- only what changed is written: a row that left the board goes, a new or changed one is put
    with n as materialized (select x.cid, x.v, x.d, x.gender, x.bd from _lr_board2(b) x),
    gone as (delete from lr_board_cache k where k.board = b and not exists (select 1 from n where n.cid = k.cid))
    insert into lr_board_cache as k (board, cid, v, d, gender, bd)
    select b, n.cid, n.v, n.d, n.gender, n.bd from n
    on conflict (board, cid) do update set v = excluded.v, d = excluded.d, gender = excluded.gender, bd = excluded.bd
      where (k.v, k.d, k.gender, k.bd) is distinct from (excluded.v, excluded.d, excluded.gender, excluded.bd);
    insert into lr_board_built (board, built_at) values (b, now())
    on conflict (board) do update set built_at = excluded.built_at;
  end loop;
end $$;
revoke all on function public._lr_cache_build() from public, anon, authenticated;

-- A board for a reader: the stored copy while it is fresh (under 12 minutes, built on today's Saudi date, so a month or
-- year board is never last period's), otherwise worked out now as before.
create or replace function public._lr_board_cached(p_board text)
returns table(cid text, v numeric, d date, gender text, bd text)
language plpgsql stable security definer set search_path = public as $$
begin
  if exists (select 1 from lr_board_built t
              where t.board = p_board and t.built_at > now() - interval '12 minutes'
                and (t.built_at at time zone 'Asia/Riyadh')::date = _ksa_today()) then
    return query select k.cid, k.v, k.d, k.gender, k.bd from lr_board_cache k where k.board = p_board;
  else
    return query select x.cid, x.v, x.d, x.gender, x.bd from _lr_board2(p_board) x;
  end if;
end $$;
revoke all on function public._lr_board_cached(text) from public, anon, authenticated;

-- ── mod1-2, mod1-7, sql14-9, perf-db-2: distance_board, my_board_places ───────
create or replace function public.distance_board(p_board text default 'longest', p_gender text default 'male',
                                                 p_id text default null, p_token text default null,
                                                 p_age text default null, p_q text default null)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  v_b text := case when p_board in ('longest', 'month', 'lifetime', 'year', 'rides_month', 'rides_year', 'streak')
                   then p_board else 'longest' end;
  v_g text := case when p_gender in ('female', 'all') then p_gender else 'male' end;
  v_a text := case when p_age in ('u30', '30s', '40s', '50p') then p_age end;
  v_q text := nullif(btrim(regexp_replace(regexp_replace(lower(coalesce(p_q, '')), '[%\\]+', '', 'g'), '[-_\s]+', ' ', 'g')), '');
  v_km boolean := p_board in ('longest', 'month', 'lifetime', 'year') or p_board is null;
  v_me text; v_wk date; v_rows jsonb; v_near jsonb; v_hits jsonb; v_mine jsonb; c record;
begin
  if p_id is null or p_token is null or not _cust_token_ok(p_id, p_token) then
    return jsonb_build_object('ok', false, 'error', 'signin');
  end if;
  v_me := coalesce((select merged_into from customers where id = p_id), p_id);
  if v_a is null and v_g <> 'all' then
    select max(s.wk) into v_wk from lr_board_snap s where s.board = v_b;
    -- a snapshot from before the board restarted is last month's (or last year's) places: no arrows from it (mod1-2)
    if v_b in ('month', 'rides_month') and v_wk < date_trunc('month', _ksa_today())::date then v_wk := null; end if;
    if v_b in ('year', 'rides_year') and v_wk < date_trunc('year', _ksa_today())::date then v_wk := null; end if;
  end if;
  if v_q is not null and length(v_q) < 2 then v_q := null; end if;

  -- bh22 db08 (sql14-9, perf-db-2): the board comes from the stored copy (_lr_board_cached), and the name, last week's
  -- place and the medal are looked up only for the rows that are answered (top 50, around the account, the account,
  -- the search hits), no longer for every ranked row.
  with b as (
    select x.cid, x.v, x.d from _lr_board_cached(v_b) x
     where (v_g = 'all' or x.gender = v_g) and (v_a is null or _lr_age_band(x.bd) = v_a)),
  o as (select b.*, rank() over (order by b.v desc) as r, row_number() over (order by b.v desc, b.d, b.cid) as n from b),
  me as (select o.n, o.r, o.v from o where o.cid = v_me),
  pk as (
    select o.n, o.r, o.v, o.cid,
           o.n <= 50 as top,
           -- "around you" only once the account itself is past place 10 (mod1-7)
           coalesce((select me.n from me) > 10 and o.n > 10 and abs(o.n - (select me.n from me)) <= 5, false) as near
      from o),
  j as (
    select pk.n, pk.r, pk.v, pk.cid, pk.top, pk.near, a.nm,
           (v_q is not null and (' ' || lower(coalesce(a.nm, ''))) like '% ' || v_q || '%') as hit
      from pk join customers cu on cu.id = pk.cid
      cross join lateral (select nullif(btrim(regexp_replace(coalesce(cu.name, ''), '[-_\s]+', ' ', 'g')), '') as nm) a
     where pk.top or pk.near or pk.cid = v_me or v_q is not null),
  z as (
    select j.n, j.cid, j.top, j.near, j.hit, w.pr,
           jsonb_build_object('r', j.r, 'v', j.v, 'km', case when v_km then j.v end, 'name', j.nm, 'mine', j.cid = v_me,
             'pr', w.pr,
             'medal', case when v_b = 'longest' then
                        (select case cb.badge_id when 'bd_lr_gold' then 1 when 'bd_lr_silver' then 2 else 3 end
                           from customer_badges cb
                          where cb.customer_id = j.cid and cb.badge_id in ('bd_lr_gold', 'bd_lr_silver', 'bd_lr_bronze')
                          limit 1) end) as obj
      from j
      cross join lateral (select case when v_wk is not null then
               (select s.r from lr_board_snap s where s.wk = v_wk and s.board = v_b and s.gender = v_g and s.cid = j.cid) end as pr) w
     where j.top or j.near or j.hit or j.cid = v_me)
  select coalesce(jsonb_agg(z.obj order by z.n) filter (where z.top), '[]'::jsonb),
         coalesce(jsonb_agg(z.obj order by z.n) filter (where z.near), '[]'::jsonb),
         coalesce(jsonb_agg(z.obj order by z.n) filter (where z.hit), '[]'::jsonb),
         (select jsonb_build_object('r', me.r, 'v', me.v, 'km', case when v_km then me.v end, 'n', me.n,
                   'next', (select min(o.v) - me.v from o where o.v > me.v),
                   'pr', (select z2.pr from z z2 where z2.cid = v_me))
            from me)
    into v_rows, v_near, v_hits, v_mine
    from z;

  if jsonb_array_length(v_hits) > 20 then
    select jsonb_agg(e) into v_hits from (select e from jsonb_array_elements(v_hits) e limit 20) t;
  end if;

  select * into c from customers where id = v_me;
  return jsonb_build_object('ok', true, 'board', v_b, 'gender', v_g, 'age', v_a,
    'unit', case when v_km then 'km' when v_b = 'streak' then 'sat' else 'rides' end,
    'rows', v_rows, 'near', v_near, 'hits', case when v_q is null then null else v_hits end, 'wk', v_wk,
    'me', coalesce(v_mine, '{}'::jsonb) || jsonb_build_object('public', coalesce(c.board_public, false),
            'member', _member_active(v_me), 'gender', c.gender, 'age', _lr_age_band(c.birth_date)));
end $$;
revoke all on function public.distance_board(text, text, text, text, text, text) from public;
grant execute on function public.distance_board(text, text, text, text, text, text) to anon, authenticated;

create or replace function public.my_board_places(p_id text, p_token text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_me text; v_g text; b text; v_out jsonb := '[]'::jsonb; x record;
begin
  if p_id is null or p_token is null or not _cust_token_ok(p_id, p_token) then
    return jsonb_build_object('ok', false, 'error', 'signin');
  end if;
  v_me := coalesce((select merged_into from customers where id = p_id), p_id);
  select gender into v_g from customers where id = v_me;
  if v_g not in ('male', 'female') or not _member_active(v_me) then
    return jsonb_build_object('ok', true, 'gender', v_g, 'member', _member_active(v_me), 'places', '[]'::jsonb);
  end if;
  foreach b in array array['longest', 'month', 'year', 'lifetime', 'rides_month', 'rides_year', 'streak'] loop
    select o.r, o.v into x
      from (select y.cid, y.v, rank() over (order by y.v desc) as r from _lr_board_cached(b) y where y.gender = v_g) o
     where o.cid = v_me;
    if found then
      v_out := v_out || jsonb_build_array(jsonb_build_object('board', b, 'r', x.r, 'v', x.v,
                 'unit', case when b in ('longest', 'month', 'lifetime', 'year') then 'km' when b = 'streak' then 'sat' else 'rides' end));
    end if;
  end loop;
  return jsonb_build_object('ok', true, 'gender', v_g, 'member', true, 'places', v_out);
end $$;
revoke all on function public.my_board_places(text, text) from public;
grant execute on function public.my_board_places(text, text) to anon, authenticated;

do $cron$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'mm-lr-cache';
    perform cron.schedule('mm-lr-cache', '*/5 * * * *', $j$select public._lr_cache_build()$j$);
  end if;
end $cron$;

-- ── indexes behind the new reads (only where none leads with the column) ──────
do $idx$
begin
  if not exists (select 1 from pg_index i join pg_attribute a on a.attrelid = i.indrelid and a.attnum = i.indkey[0]
                  where i.indrelid = 'public.sessions'::regclass and a.attname = 'session_date' and i.indpred is null) then
    create index if not exists sessions_session_date_idx on public.sessions (session_date);
  end if;
  if not exists (select 1 from pg_index i join pg_attribute a on a.attrelid = i.indrelid and a.attnum = i.indkey[0]
                  where i.indrelid = 'public.queue_entries'::regclass and a.attname = 'customer_id' and i.indpred is null) then
    create index if not exists queue_entries_customer_session_idx on public.queue_entries (customer_id, session_id);
  end if;
end $idx$;

-- ── checks ────────────────────────────────────────────────────────────────────
do $chk$
declare f text; d text;
begin
  foreach f in array array['staff_care_set', 'staff_answer_name', 'calendar_feed', 'list_sessions', 'sat_ride_dates',
                           '_rr_link_badge_back', 'result_claim', '_lr_cache_build', '_lr_board_cached', 'distance_board',
                           'my_board_places'] loop
    if (select count(*) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = f) <> 1 then
      raise exception 'bh22_db08: % is missing or has more than one signature', f;
    end if;
    if not exists (select 1 from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = f and p.prosecdef
                     and exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c like 'search_path=%')) then
      raise exception 'bh22_db08: % lost SECURITY DEFINER or its search_path', f;
    end if;
  end loop;
  d := pg_get_functiondef('public.calendar_feed(text)'::regprocedure);
  if position('bh22 db08 (sql17-1)' in d) = 0 or position($s$'testride'$s$ in d) = 0 or position($s$'ktbus'$s$ in d) = 0
     or position($s$'fri'$s$ in d) = 0 then
    raise exception 'bh22_db08: calendar_feed is not patched, or lost a kind';
  end if;
  d := pg_get_functiondef('public.list_sessions(text,text,date)'::regprocedure);
  if position('p_since is null' in d) = 0 or position('q.bf_pass_at is not null' in d) = 0
     or position('s.breakfast_name := null' in d) = 0 then
    raise exception 'bh22_db08: list_sessions is not patched, or lost the breakfast pass or the reveal';
  end if;
  if not has_function_privilege('anon', 'public.list_sessions(text,text,date)', 'execute')
     or not has_function_privilege('authenticated', 'public.list_sessions(text,text,date)', 'execute')
     or not has_function_privilege('anon', 'public.calendar_feed(text)', 'execute')
     or not has_function_privilege('anon', 'public.sat_ride_dates(date)', 'execute')
     or not has_function_privilege('anon', 'public.distance_board(text,text,text,text,text,text)', 'execute')
     or not has_function_privilege('anon', 'public.my_board_places(text,text)', 'execute')
     or not has_function_privilege('anon', 'public.result_claim(text,text,bigint,text,text[])', 'execute') then
    raise exception 'bh22_db08: a rider function lost its grant';
  end if;
  if has_function_privilege('anon', 'public.staff_care_set(bigint,jsonb)', 'execute')
     or has_function_privilege('anon', 'public.staff_answer_name(text,text[],text,boolean,text)', 'execute')
     or has_function_privilege('anon', 'public._lr_cache_build()', 'execute')
     or has_function_privilege('authenticated', 'public._lr_cache_build()', 'execute')
     or has_function_privilege('authenticated', 'public._lr_board_cached(text)', 'execute')
     or has_function_privilege('authenticated', 'public._rr_link_badge_back()', 'execute')
     or has_table_privilege('authenticated', 'public.lr_board_cache', 'SELECT')
     or has_table_privilege('anon', 'public.lr_board_cache', 'SELECT') then
    raise exception 'bh22_db08: an internal function or table is open';
  end if;
  if not exists (select 1 from pg_trigger t where t.tgrelid = 'public.race_result_links'::regclass
                   and t.tgname = 'race_result_links_badge_back' and not t.tgisinternal) then
    raise exception 'bh22_db08: the badge trigger is missing';
  end if;
end $chk$;

insert into supabase_migrations.schema_migrations (version, name) values ('20261222210700', 'bh22_db08') on conflict do nothing;

commit;

notify pgrst, 'reload schema';

-- check: select (select count(*) from pg_proc where pronamespace = 'public'::regnamespace and proname = 'list_sessions') as list_sessions_1,
--        position('bh22 db08 (sql17-1)' in pg_get_functiondef('public.calendar_feed(text)'::regprocedure)) > 0 as feed_follows_merge,
--        (select count(*) from list_sessions(null, null, (now() at time zone 'Asia/Riyadh')::date - 1)) as sessions_from_yesterday,
--        (select count(*) from list_sessions(null, null)) as sessions_all,
--        jsonb_array_length(sat_ride_dates()) as saturday_rides,
--        (select count(*) from pg_trigger where tgname = 'race_result_links_badge_back') as badge_trigger_1,
--        (select count(*) from cron.job where jobname = 'mm-lr-cache') as cache_timer_1,
--        (select count(*) from lr_board_built where built_at > now() - interval '12 minutes') as boards_fresh_7_after_5_min;
