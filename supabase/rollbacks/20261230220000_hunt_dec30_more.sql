-- Rollback of 20261230220000_hunt_dec30_more: the four functions back to the text they had, the two column rights and the new
-- function taken away. Reports already filed without a bike number stay (20261227160000 lets them).
begin;
set local lock_timeout = '5s';
do $patch$
declare p record; d text; n int;
begin
  for p in select * from (values
    ('public.vendor_calendar(bigint,text,date,date)', $a$'day', d.day, 'state', d.state, 'reason', case when d.state = 'closed' then d.reason else '' end,$a$,
     $b$'day', d.day, 'state', case when o.gone then 'closed' else d.state end,
      'reason', case when o.gone then 'ride_off' when d.state = 'closed' then d.reason else '' end,$b$),
    ('public.vendor_calendar(bigint,text,date,date)', $a$    from vendor_dates d
    left join lateral (
      select b.status, b.status in ('pending','confirmed') as live,
             jsonb_build_object('id', b.id, 'status', b.status, 'kind', b.kind, 'series_id', b.series_id,
                                'note', b.note, 'staff_note', b.staff_note,
                                'cancelled_by', b.cancelled_by, 'cancel_reason', b.cancel_reason, 'late_cancel', b.late_cancel,$a$,
     $b$    from vendor_dates d
    /* the day's Saturday ride is called off (20261230220000): the date reads as closed and the venue's live request or
       booking as cancelled by MicroMobility for it; the rows stay, so a ride put back puts the booking back */
    cross join lateral (select _vendor_ride_off(d.day) as gone) o
    left join lateral (
      select case when x.off then 'cancelled' else b.status end as status, b.status in ('pending','confirmed') and not x.off as live,
             jsonb_build_object('id', b.id, 'status', case when x.off then 'cancelled' else b.status end, 'kind', b.kind, 'series_id', b.series_id,
                                'note', b.note, 'staff_note', b.staff_note,
                                'cancelled_by', case when x.off then 'mm' else b.cancelled_by end,
                                'cancel_reason', case when x.off then 'ride_off' else b.cancel_reason end, 'late_cancel', b.late_cancel,$b$),
    ('public.vendor_calendar(bigint,text,date,date)', $a$'feedback_open', b.status = 'confirmed' and today between b.day and b.day + 14) as j
        from vendor_bookings b where b.day = d.day and b.venue_id = u.venue_id$a$,
     $b$'feedback_open', b.status = 'confirmed' and not x.off and today between b.day and b.day + 14) as j
        from vendor_bookings b cross join lateral (select o.gone and b.status in ('pending','confirmed') as off) x
       where b.day = d.day and b.venue_id = u.venue_id$b$),
    ('public._vendor_check(bigint,text,date[],integer,integer,date,date)', $a$    elsif r.state = 'closed' then verdict := 'closed'; reason := r.reason;$a$,
     $b$    elsif r.state = 'closed' then verdict := 'closed'; reason := r.reason;
    elsif _vendor_ride_off(d) then verdict := 'closed'; reason := 'ride_off'; /* no ride to have breakfast after (20261230220000) */$b$),
    ('public.bikecrew_return(text,text,text,text)', $a$      v_rep := v_rep || v_id;
    end loop;
  end if;$a$,
     $b$      v_rep := v_rep || v_id;
    end loop;
  end if;
  /* no bike number on the booking (20261230220000): one report with the bike's type and size, as the desk's return files it */
  if p_condition <> 'ok' and cardinality(v_bikes) = 0 then
    insert into bike_reports (booking_id, customer_id, session_id, fault, note, photo, bike_type, bike_size)
      values (q.id, q.customer_id, q.session_id, 'other',
              left('Return: ' || case p_condition when 'damaged' then 'damaged' else 'needs a check' end || coalesce(' · ' || v_note, ''), 300), p_photo,
              case when q.type_preference in ('None', 'Own', 'Any') then null else nullif(q.type_preference, '') end,
              case when q.type_preference in ('None', 'Own', 'Any') then null else nullif(q.size, '') end)
      returning id into v_id;
    v_rep := v_rep || v_id;
  end if;$b$),
    ('public.staff_unreturn(text,uuid,boolean,boolean)', $a$       and r.note like 'Return: damaged%' and r.created_at >= v_since - interval '2 minutes';
    get diagnostics v_n = row_count;
  end if;$a$,
     $b$       and r.note like 'Return: damaged%' and r.created_at >= v_since - interval '2 minutes';
    get diagnostics v_n = row_count;
  elsif not coalesce(p_reopen, false) and cardinality(v_want) = 0 and v_out is not null then
    /* a booking with no bike number: the report its return made (20261230220000) */
    delete from public.bike_reports r
     where r.booking_id = q.id and r.bike_id is null and r.status = 'open'
       and r.note like 'Return: %' and r.created_at >= v_out - interval '2 minutes';
    get diagnostics v_n = row_count;
  end if;$b$)
  ) v(fn, a, b) loop
    d := pg_get_functiondef(p.fn::regprocedure);
    n := (length(d) - length(replace(d, p.b, ''))) / length(p.b);
    if n = 0 then raise notice '%: not changed', p.fn; continue; end if;
    if n <> 1 then raise exception '%: the changed text was found % times', p.fn, n; end if;
    execute replace(d, p.b, p.a);
  end loop;
end $patch$;
drop function if exists public._vendor_ride_off(date);
revoke insert (bike_type, bike_size) on public.bike_reports from authenticated;
delete from supabase_migrations.schema_migrations where version = '20261230220000';
commit;
notify pgrst, 'reload schema';
