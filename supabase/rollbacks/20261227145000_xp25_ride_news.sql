-- ============================================================================
-- Rollback of 20261227145000_xp25_ride_news.sql: the live functions back to the text they had (each change undone on the live
-- text, found exactly once; staff_cancel_session without its last argument), the trigger of a changed session as it was, the new
-- functions, triggers and texts dropped, the ledger row deleted. The columns stay (queue_entries.come_time,
-- sessions.off_reason) with what they hold, and so does the view with its last column. The two tables go: they hold only what changed and who
-- read it. Lines already written to Updates stay as the words they were sent with; 'on' becomes no status.
-- ============================================================================
begin;
set local lock_timeout = '5s';

drop trigger if exists sessions_off_reason on public.sessions;
drop trigger if exists sessions_answers_out on public.sessions;
drop trigger if exists queue_entries_news_moved on public.queue_entries;
drop trigger if exists queue_entries_news_new on public.queue_entries;
drop trigger if exists queue_entries_come_guard on public.queue_entries;
drop trigger if exists queue_entries_answer on public.queue_entries;
drop trigger if exists session_change_push on public.sessions;
CREATE OR REPLACE FUNCTION public._session_change_push()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_key text;
begin
  begin
    if new.session_date < to_char(_ksa_today(), 'YYYY-MM-DD') or new.session_date > to_char(_ksa_today() + 7, 'YYYY-MM-DD')
       or new.status = 'deleted' then
      return null;
    end if;
    if (case when new.bike_slots ~ '^\s*\{' then (new.bike_slots::jsonb ->> '_time') end)
         is distinct from (case when old.bike_slots ~ '^\s*\{' then (old.bike_slots::jsonb ->> '_time') end)
       or new.meet_url is distinct from old.meet_url
       or new.meet_lat is distinct from old.meet_lat or new.meet_lng is distinct from old.meet_lng
       or new.ride_status is distinct from old.ride_status then
      v_key := _updates_key('change', new.id); -- a session with no bike is not a ride
      -- everyone booked, with push or without (the gate decides the push)
      insert into push_outbox (customer_id, tag, title, body, url, cat, key, args)
      select q.customer_id, left('chg-' || new.id || '-' || to_char(now() at time zone 'Asia/Riyadh', 'YYYYMMDDHH24MI'), 64),
             left(t.title, 120), left(t.body, 300), '/my-bookings', 'rides',
             v_key, array[coalesce(nullif(trim(new.title), ''), 'kind:' || coalesce(new.ride_kind, 'jcc'))]
        from (select distinct x.customer_id from queue_entries x
               where x.session_id = new.id and x.status = 'waiting' and x.customer_id is not null
                 and coalesce(x.approval, 'approved') = 'approved') q
        cross join lateral _push_text(q.customer_id, v_key,
                     array[_push_sess_name(q.customer_id, new.title, new.ride_kind)]) t
      on conflict (customer_id, tag) do nothing;
    end if;
  exception when others then
    null; -- a staff edit is never refused for a notification
  end;
  return null;
end $function$;
create trigger session_change_push after update of bike_slots, meet_url, meet_lat, meet_lng, ride_status on public.sessions
  for each row execute function public._session_change_push();

update public.sessions set ride_status = null where ride_status = 'on';
alter table public.sessions drop constraint if exists sessions_ride_status_check;
alter table public.sessions add constraint sessions_ride_status_check check (ride_status in ('moved', 'shortened', 'cancelled'));

do $patch$
declare p record; d text; n int;
begin
  for p in select * from (values
    ('public.staff_move_session(text,text,text,boolean)', 'mm.news_move',
     $a$  update queue_entries set session_id = v_to, session_date = to_char(d, 'YYYY-MM-DD'), session_day = v_day where session_id = p_from;$a$,
     $b$  perform set_config('mm.news_move', '1', true);   -- the bookings stay on the same session (20261227145000)
  update queue_entries set session_id = v_to, session_date = to_char(d, 'YYYY-MM-DD'), session_day = v_day where session_id = p_from;
  perform set_config('mm.news_move', '', true);$b$),
    ('public.staff_move_session(text,text,text,boolean)', '_session_news_moved',
     $a$  delete from sessions where id = p_from;
  return jsonb_build_object('ok', true, 'id', v_to, 'day', v_day);$a$,
     $b$  perform _session_news_moved(p_from, v_to, _sess_news_state(s));   -- the riders hear of the new date (20261227145000)
  delete from sessions where id = p_from;
  return jsonb_build_object('ok', true, 'id', v_to, 'day', v_day);$b$),
    ('public.staff_sat_notice(text,text,text,text,text)', 'calloff',
     $a$  insert into push_outbox (customer_id, tag, title, body, url, cat, key, args)$a$,
     $b$  -- staff's own words take the place of the line the cancel or the move wrote (20261227145000)
  delete from push_outbox o where o.customer_id in (select q.customer_id from queue_entries q where q.session_id = p_id)
     and o.tag = left('chg-' || p_id, 64) and o.read_at is null
     and case when p_kind = 'cancel' then o.key like 'calloff%' else o.key = 'newdate' end;
  insert into push_outbox (customer_id, tag, title, body, url, cat, key, args)$b$),
    ('public.staff_sat_next_draft()', 'off_reason',
     $a$    'series_id', null, 'moved_from', null,$a$,
     $b$    'series_id', null, 'moved_from', null, 'off_reason', null, 'wl_closed_at', null,$b$),
    ('public.staff_community_approve(uuid,text,boolean)', '_updates_application',
     $a$  return jsonb_build_object('ok', true, 'existing', v_pwd is null,$a$,
     $b$  perform _updates_application(v_id, a.id, true);   -- a line in Updates (20261227145000)
  return jsonb_build_object('ok', true, 'existing', v_pwd is null,$b$),
    ('public.staff_community_decide(uuid,text,text)', '_updates_application',
     $a$  return jsonb_build_object('ok', true, 'status', p_status);$a$,
     $b$  perform _updates_application(a.customer_id, a.id, case when p_status = 'rejected' then false end);   -- a line in Updates (20261227145000)
  return jsonb_build_object('ok', true, 'status', p_status);$b$),
    ('public.staff_set_biz(jsonb)', 'ask_min',
     $a$'addr','hours','vat_no'];$a$,
     $b$'addr','hours','vat_no','ask_min','come_last','saved_riders'];$b$),
    ('public._pii_min_rpcs()', 'staff_session_news_left',
     $a$'staff_wl_freed',$a$,
     $b$'staff_wl_freed', 'staff_session_news_left',$b$)
  ) v(fn, mark, a, b) loop
    d := pg_get_functiondef(p.fn::regprocedure);
    if position(p.mark in d) = 0 then raise notice '% is without its change already (%)', p.fn, p.mark; continue; end if;
    n := (length(d) - length(replace(d, p.b, ''))) / length(p.b);
    if n <> 1 then raise exception '%: the change was found % times, not once', p.fn, n; end if;
    execute replace(d, p.b, p.a);
  end loop;
end $patch$;

do $cancel$
declare d text; r record; o regprocedure := to_regprocedure('public.staff_cancel_session(text,text,text[],text,text,text)'); x text;
  a1 text := 'p_approval text DEFAULT NULL::text, p_off text DEFAULT NULL::text)'; a2 text := $b$         cancel_reason = coalesce(why, cancel_reason), opens_at = null,
         /* why, as riders read it (20261227145000): a word this list does not hold is 'other' */
         off_reason = coalesce(case when p_off in ('wind', 'dust', 'rain', 'heat', 'venue', 'other') then p_off when nullif(btrim(p_off), '') is not null then 'other' end, off_reason)$b$;
begin
  if o is null then raise notice 'staff_cancel_session is without p_off already'; return; end if;
  d := pg_get_functiondef(o);
  foreach x in array array[a1, a2] loop
    if (length(d) - length(replace(d, x, ''))) <> length(x) then raise exception 'staff_cancel_session: not found exactly once: %', left(btrim(x), 60); end if;
  end loop;
  d := replace(replace(d, a1, 'p_approval text DEFAULT NULL::text)'), a2, $a$         cancel_reason = coalesce(why, cancel_reason), opens_at = null$a$);
  create temp table _xpn_acl on commit drop as
    select coalesce(nullif(g.grantee, 0)::regrole::text, 'public') as who from pg_proc p, aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) g
     where p.oid = o and g.privilege_type = 'EXECUTE' and g.grantee <> p.proowner;
  execute 'drop function ' || o;
  execute d;
  revoke all on function public.staff_cancel_session(text, text, text[], text, text) from public, anon, authenticated, service_role;
  for r in select who from _xpn_acl loop
    execute format('grant execute on function public.staff_cancel_session(text, text, text[], text, text) to %s', r.who);
  end loop;
end $cancel$;

drop function if exists public.customer_session_news(text, text);
drop function if exists public.customer_session_news_seen(text, text, text[], timestamptz);
drop function if exists public.staff_session_news_left(text[]);
drop function if exists public.booking_come_time(text, text, text, text);
drop function if exists public._come_last(public.sessions);
drop function if exists public._come_guard();
drop function if exists public._sess_off_reason();
drop function if exists public._news_seat_moved();
drop function if exists public._news_seat_new();
drop function if exists public._news_seat_mark(text, text);
drop function if exists public._updates_answer();
drop function if exists public._updates_published();
drop function if exists public._updates_application(text, uuid, boolean);
drop function if exists public._answer_line(text, text, text, text, text, text, boolean);
drop function if exists public._session_news_moved(text, text, jsonb);
drop function if exists public._session_news_put(text, jsonb, jsonb, boolean);
drop function if exists public._session_news_rows(text, text[]);
drop function if exists public._sess_news_diff(jsonb, jsonb);
drop function if exists public._pin_moved(text, text);
drop function if exists public._sess_news_state(public.sessions);
drop table if exists public.session_news_seen;
drop table if exists public.session_news_log;
update public.push_outbox set key = null, args = null
 where key in ('calloff', 'calloff:why', 'calloff:bk', 'newdate', 'changes', 'rideon', 'rideon:n', 'rideon:d', 'appr', 'apprno', 'commyes', 'commno');
delete from public.push_words where key like 'kind:off\_%'
   or key in ('calloff', 'calloff:why', 'calloff:bk', 'newdate', 'changes', 'rideon', 'rideon:n', 'rideon:d', 'appr', 'apprno', 'commyes', 'commno');

delete from supabase_migrations.schema_migrations where version = '20261227145000';
commit;
notify pgrst, 'reload schema';
