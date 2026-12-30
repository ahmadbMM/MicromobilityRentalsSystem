-- ============================================================================
-- The full hunt of 2026-12-30, what its second reading found. For PROD and STAGING.
--
--  1. A Saturday ride that staff call off. The breakfast venue's own page went on saying Confirmed, with the riders to
--     expect and the hour, and asked afterwards how the breakfast went. vendor_calendar now answers that day as closed and
--     the venue's request or booking as cancelled by MicroMobility, with the reason 'ride_off', and _vendor_check takes no
--     request for it. The rows themselves are not touched: with the ride put back (Undo) the booking stands as it was.
--     New: _vendor_ride_off(date), true when the day has a Saturday social ride and every one of them is called off.
--  2. A damaged bike with no number on the booking. bike_reports takes such a report since 20261227160000, but staff could
--     not say the bike's type and size (columns bike_type, bike_size: insert), the bike crew's return filed nothing
--     (bikecrew_return), and taking the return back left the report (staff_unreturn).
--
-- Every function is changed in place on its live text: each text to change has to be found exactly once, the rest of the
-- function stays as it is, and its owner, rights and attributes are compared before and after.
-- Rows: none are changed. Runs twice without harm.
-- Rollback: supabase/rollbacks/20261230220000_hunt_dec30_more.sql
-- ============================================================================

begin;
set local lock_timeout = '5s';

do $pre$
declare x text;
begin
  foreach x in array array['public.vendor_calendar(bigint,text,date,date)', 'public._vendor_check(bigint,text,date[],integer,integer,date,date)',
                           'public.bikecrew_return(text,text,text,text)', 'public.staff_unreturn(text,uuid,boolean,boolean)'] loop
    if to_regprocedure(x) is null then raise exception 'hunt_dec30_more needs %', x; end if;
  end loop;
  if (select count(*) from information_schema.columns where table_schema = 'public' and table_name = 'bike_reports' and column_name in ('bike_type', 'bike_size')) <> 2 then
    raise exception 'hunt_dec30_more needs bike_reports.bike_type and bike_size (20261227160000)';
  end if;
end $pre$;

create temp table _h30b_before on commit drop as
select p.oid::regprocedure::text as sig, p.proowner, p.prosecdef, p.provolatile, coalesce(p.proconfig, '{}')::text as cfg,
       coalesce(p.proacl::text, '') as acl
  from pg_proc p
 where p.pronamespace = 'public'::regnamespace and p.proname in ('vendor_calendar', '_vendor_check', 'bikecrew_return', 'staff_unreturn');

-- ── 1. The day's Saturday ride is called off ────────────────────────────────────────────────────────────────────────
create or replace function public._vendor_ride_off(p_day date) returns boolean
 language sql
 stable
 security definer
 set search_path = public
as $function$
  select coalesce(bool_and(s.cancelled_at is not null), false)
    from sessions s
   where s.session_date = p_day::text and s.event_kind = 'community'
     and coalesce(s.ride_kind, 'saturday') = 'saturday' and s.status <> 'deleted'
$function$;
revoke all on function public._vendor_ride_off(date) from public, anon, authenticated;
grant execute on function public._vendor_ride_off(date) to service_role;

-- ── 2. A report names its bike by type and size when it has no number ───────────────────────────────────────────────
grant insert (bike_type, bike_size) on public.bike_reports to authenticated;

-- ── 3. The functions ────────────────────────────────────────────────────────────────────────────────────────────────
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
    if position(p.b in d) > 0 then raise notice '%: already changed', p.fn; continue; end if;
    n := (length(d) - length(replace(d, p.a, ''))) / length(p.a);
    if n <> 1 then raise exception '%: the text to change was found % times, not once: %', p.fn, n, left(btrim(p.a), 80); end if;
    execute replace(d, p.a, p.b);
  end loop;
end $patch$;

-- ── checks ──────────────────────────────────────────────────────────────────────────────────────────────────────────
do $chk$
declare b record;
begin
  for b in select * from _h30b_before loop
    if not exists (select 1 from pg_proc p where p.oid = b.sig::regprocedure and p.proowner = b.proowner and p.prosecdef = b.prosecdef
                     and p.provolatile = b.provolatile and coalesce(p.proconfig, '{}')::text = b.cfg and coalesce(p.proacl::text, '') = b.acl) then
      raise exception '% changed its owner, its rights or its attributes', b.sig;
    end if;
  end loop;
  if (select count(*) from _h30b_before) <> 4 then raise exception 'four functions were to be read before the change'; end if;
  if has_function_privilege('anon', 'public._vendor_ride_off(date)', 'execute') or has_function_privilege('authenticated', 'public._vendor_ride_off(date)', 'execute') then
    raise exception '_vendor_ride_off is open to callers';
  end if;
  if not has_column_privilege('authenticated', 'public.bike_reports', 'bike_type', 'insert') or not has_column_privilege('authenticated', 'public.bike_reports', 'bike_size', 'insert')
     or has_column_privilege('authenticated', 'public.bike_reports', 'status', 'insert') or has_table_privilege('anon', 'public.bike_reports', 'insert') then
    raise exception 'the insert rights on bike_reports are not as written';
  end if;
  if _vendor_ride_off('1999-01-02') then raise exception 'a day with no ride reads as called off'; end if;
end $chk$;

insert into supabase_migrations.schema_migrations (version, name)
values ('20261230220000', 'hunt_dec30_more')
on conflict (version) do nothing;

commit;

notify pgrst, 'reload schema';
