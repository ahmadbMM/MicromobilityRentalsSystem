-- ============================================================================
-- Rollback of 20261230210000_hunt_dec30.sql
-- Puts the eleven functions back as they were, text by text, and takes the two new messages out. What stays, on purpose:
-- the column promo_codes.work_uid (nothing reads it any more) and the trip's name in its sixteen languages.
-- ============================================================================
begin;
set local lock_timeout = '5s';
do $patch$
declare p record; d text; n int;
begin
  for p in select * from (values
    ('public._updates_answer()',
     $b$      -- the AlUla trip is paid by transfer once approved: said so, and never "confirmed" before it (20261230210000)
      perform _answer_line(new.customer_id, 'appr-' || s.id,
                           case when s.ride_kind = 'alula' and coalesce(new.price, 0) > 0 and not coalesce(new.paid, false) then 'appr:pay' else 'appr' end,
                           s.title, coalesce(s.ride_kind, 'saturday'), '/my-bookings', true);$b$,
     $a$      perform _answer_line(new.customer_id, 'appr-' || s.id, 'appr', s.title, coalesce(s.ride_kind, 'saturday'), '/my-bookings', true);$a$),
    ('public._updates_published()',
     $b$    perform _answer_line(x.customer_id, x.k || '-' || new.id,
                         case when x.k = 'appr' and x.due and new.ride_kind = 'alula' then 'appr:pay' else x.k end,   -- (20261230210000)
                         new.title, coalesce(new.ride_kind, 'saturday'), '/my-bookings', false)$b$,
     $a$    perform _answer_line(x.customer_id, x.k || '-' || new.id, x.k, new.title, coalesce(new.ride_kind, 'saturday'), '/my-bookings', false)$a$),
    ('public._updates_published()',
     $b$       from (select q.customer_id, case when q.approval = 'approved' then 'appr' else 'apprno' end as k,
                    bool_or(coalesce(q.price, 0) > 0 and not coalesce(q.paid, false)) as due from queue_entries q$b$,
     $a$       from (select distinct q.customer_id, case when q.approval = 'approved' then 'appr' else 'apprno' end as k from queue_entries q$a$),
    ('public._updates_published()',
     $b$ and q.status = 'cancelled' and q.cancelled_by = 'staff')) group by 1, 2) x;$b$,
     $a$ and q.status = 'cancelled' and q.cancelled_by = 'staff'))) x;$a$),
    ('public._hub_push_tick()',
     $b$      if v_key = 'remind_s' then v_key := 'remind:nc'; end if;
      if r.ride_kind = 'alula' then v_key := 'remind:al'; end if;   -- whole days away: check-in tomorrow, no hour to meet at (20261230210000)$b$,
     $a$      if v_key = 'remind_s' then v_key := 'remind:nc'; end if;$a$),
    ('public._remind2_tick(timestamp with time zone)',
     $b$              and g.go is not null and g.go > p_now and g.go <= p_now + interval '2 hours'
              and s.ride_kind is distinct from 'alula'   -- whole days: no hour to meet at (20261230210000)$b$,
     $a$              and g.go is not null and g.go > p_now and g.go <= p_now + interval '2 hours'$a$),
    ('public._wpt_left(text,date,date)',
     $b$                    where c.work_hours is not null
                      /* this account's codes, and those the linked staff account's hours paid for while it was linked to
                         another account (20261230210000) */
                      and (c.customer_id = p_cust
                           or c.work_uid in (select s.user_id from staff s where s.customer_id is not null and _cust_root(s.customer_id) = p_cust))
                      -- the hours before p_from are not counted, so neither are the codes they paid for
                      and coalesce((_ts_safe(c.created_at) at time zone 'Asia/Riyadh')::date, p_from) >= p_from
                      and (coalesce(c.uses, 0) > 0 or (c.active and c.expires_at >= p_today))
                      -- used on a waitlist that never gave a place: the hours come back once the session is over
                      and not (coalesce(c.uses, 0) > 0
                               and exists (select 1 from queue_entries q
                                            where lower(q.promo_code) = lower(c.code) and q.status = 'waitlist')
                               and not exists (select 1 from queue_entries q
                                                where lower(q.promo_code) = lower(c.code)
                                                  and coalesce(q.status, '') not in ('cancelled', 'removed')
                                                  and not (q.status = 'waitlist'
                                                           and left(q.session_date::text, 10) < to_char(p_today, 'YYYY-MM-DD'))))), 0)$b$,
     $a$                    where c.customer_id = p_cust and c.work_hours is not null
                      and (coalesce(c.uses, 0) > 0 or (c.active and c.expires_at >= p_today))), 0)$a$),
    ('public.customer_work_redeem(text,text,integer)',
     $b$applies_to, expires_at, max_uses, uses, customer_id, work_hours, work_uid)$b$,
     $a$applies_to, expires_at, max_uses, uses, customer_id, work_hours)$a$),
    ('public.customer_work_redeem(text,text,integer)',
     $b$          null, _td + cf.days, 1, 0, p_id, p_points,
          -- the staff account linked now: its hours are spent wherever it is linked later (20261230210000)
          (select s.user_id from staff s where s.customer_id is not null and _cust_root(s.customer_id) = p_id order by s.user_id limit 1));$b$,
     $a$          null, _td + cf.days, 1, 0, p_id, p_points);$a$),
    ('public.customer_set_al_race(text,text,text,text)',
     $b$  -- the race's own ages, on the trip's first day: the page greys those distances (AL_RACES, 20261230210000)
  if v_r <> 'none' and exists (
       select 1 from queue_entries x join sessions s on s.id = x.session_id join customers c on c.id = x.customer_id
        where x.id = p_entry and x.customer_id = p_id and coalesce(s.ride_kind, '') = 'alula'
          and _safe_date(c.birth_date) + make_interval(years => case v_r when '100' then 18 when '50' then 18 when '23' then 16 else 13 end)
              > _safe_date(left(s.session_date, 10))) then
    return false;
  end if;
  update queue_entries x
     set al_race = v_r$b$,
     $a$  update queue_entries x
     set al_race = v_r$a$),
    ('public._pii_min_rpcs()',
     $b$    'staff_locker_walkup', 'staff_locker_edit', 'staff_w_number', 'staff_set_al_villa',$b$,
     $a$    'staff_locker_walkup', 'staff_locker_edit',$a$),
    ('public._w_card_guard()',
     $b$      -- a session moved as a whole (staff_move_session): the numbers staff gave go along (20261230210000)
      if coalesce(current_setting('mm.news_move', true), '') <> '1' then new.w_given := false; end if;
      return new;$b$,
     $a$      new.w_given := false;
      return new;$a$),
    ('public.calendar_feed(text)',
     $b$             'id', q.id,
             'date', s.session_date,
             'out', case when s.ride_kind = 'alula' then substring(coalesce(s.bike_slots, '') from '"_out"\s*:\s*"([^"]*)"') end, -- its check-out day (20261230210000)$b$,
     $a$             'id', q.id,
             'date', s.session_date,$a$),
    ('public.calendar_feed(text)',
     $b$                 'club', true,
                 'date', s.session_date,
                 'out', case when s.ride_kind = 'alula' then substring(coalesce(s.bike_slots, '') from '"_out"\s*:\s*"([^"]*)"') end,$b$,
     $a$                 'club', true,
                 'date', s.session_date,$a$),
    ('public.calendar_feed(text)',
     $b$       and (s.session_date >= v_from
            or (s.ride_kind = 'alula'   -- whole days: there until its check-out (20261230210000)
                and coalesce(substring(coalesce(s.bike_slots, '') from '"_out"\s*:\s*"([^"]*)"'),
                             to_char(_safe_date(left(s.session_date, 10)) + 2, 'YYYY-MM-DD')) >= v_from))$b$,
     $a$       and s.session_date >= v_from$a$),
    ('public._session_window(public.sessions)',
     $b$  /* A Victory Lap with one time alone has only its doors, the first heat still to be said: it is over with its day, not as
     the doors open (20261230210000). Any other session with one time is over at it. */
  if b !~ '^\d{1,2}:\d{2}$' then b := case when s.ride_kind = 'vlap' and position('-' in tm) = 0 then '23:59' else a end; end if;$b$,
     $a$  if b !~ '^\d{1,2}:\d{2}$' then b := a; end if;$a$)
  ) v(fn, b, a) loop
    d := pg_get_functiondef(p.fn::regprocedure);
    n := (length(d) - length(replace(d, p.b, ''))) / length(p.b);
    if n = 0 then raise notice '%: does not hold the change', p.fn; continue; end if;
    if n <> 1 then raise exception '%: the changed text was found % times, not once', p.fn, n; end if;
    execute replace(d, p.b, p.a);
  end loop;
end $patch$;
delete from public.push_words where key in ('appr:pay', 'remind:al');
delete from supabase_migrations.schema_migrations where version = '20261230210000';
commit;
notify pgrst, 'reload schema';
