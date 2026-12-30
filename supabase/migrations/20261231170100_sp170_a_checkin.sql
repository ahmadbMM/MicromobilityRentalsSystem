-- ============================================================================
-- Check-in and the bike crew, the round of 2026-12-30 (options 4, 8 and 16)
--
--   1. staff_rider_height(p_booking, p_height, p_size): the height corrected inside the check-in, on the booking and, when
--      the booking is the account holder's own, on the account, in one step.
--   2. rider_fit: the size that fit a rider when a bike was changed for its size, one row for each chart (Road, or Hybrid with
--      Mountain) of a rider of an account. It counts only while the rider's height is the one it was tapped at. Nobody
--      reads the table directly: staff_rider_fits answers the staff site by booking, bikecrew_board the bike crew's screen,
--      and riders never see it.
--   3. staff_rider_fit(p_booking, p_size, p_type) and bikecrew_fit (the same, for the crew's sessions): one tap keeps the
--      size, an empty size forgets it.
--   4. bikecrew_board: each row also says whether the booking has an account and the sizes kept for its rider.
--      bikecrew_fleet: each bike also names its last rider (first name, number, session, when).
--   5. The two lists of what a restricted desk account and a bike crew account may call take the new functions.
--
-- Everything is additive: the site before this change works on it, and the site after it works before it.
-- Rollback: drop function staff_rider_height, staff_rider_fits, staff_rider_fit, bikecrew_fit, _rider_fit_set, _rider_fit_of
-- after taking their calls out of bikecrew_board, _pii_min_rpcs and _bikecrew_rpcs; the table can stay.
-- ============================================================================
-- number below main: applied on staging on 2026-12-31 before 20261231180000 (friend_links) reached main
begin;
set local lock_timeout = '5s';

create table if not exists public.rider_fit (
  customer_id text not null references public.customers(id) on update cascade on delete cascade,
  who         text not null check (char_length(who) = 32),
  base        text not null check (base in ('Road', 'Hybrid')),
  size        text not null check (size in ('XS', 'S', 'M', 'L', 'XL')),
  height      integer,
  booking_id  text,
  by_name     text check (char_length(by_name) <= 60),
  at          timestamptz not null default now(),
  primary key (customer_id, who, base)
);
comment on table public.rider_fit is 'The size that fit a rider when a bike was changed for its size (staff only); who is a fingerprint of the rider''s name, never the name, as an account books for several riders';
alter table public.rider_fit enable row level security;
revoke all on public.rider_fit from public, anon, authenticated;
grant all on public.rider_fit to service_role;

-- The sizes kept for a rider at this height: {"Road": {"z": "L", "h": 178}}, or null
create or replace function public._rider_fit_of(p_customer text, p_name text, p_height integer)
returns jsonb
language sql stable security definer
set search_path = public
as $function$
  select jsonb_object_agg(f.base, jsonb_build_object('z', f.size, 'h', f.height))
    from rider_fit f
   where f.customer_id = p_customer and f.who = md5(lower(btrim(p_name))) and f.height is not distinct from p_height
$function$;
revoke all on function public._rider_fit_of(text, text, integer) from public, anon, authenticated;
grant execute on function public._rider_fit_of(text, text, integer) to service_role;

create or replace function public._rider_fit_set(p_booking text, p_size text, p_type text)
returns jsonb
language plpgsql security definer
set search_path = public
as $function$
declare q queue_entries%rowtype; v_size text := upper(btrim(coalesce(p_size, ''))); v_type text := btrim(coalesce(p_type, '')); v_base text; v_who text;
begin
  select * into q from queue_entries where id = p_booking;
  if not found then return jsonb_build_object('ok', false, 'error', 'gone'); end if;
  v_who := md5(lower(btrim(q.name)));
  if q.customer_id is null or coalesce(btrim(q.name), '') = '' then return jsonb_build_object('ok', false, 'error', 'no_account'); end if;
  if v_type in ('', 'Any') then v_type := coalesce(q.type_preference, ''); end if;
  if v_type not in ('Road', 'Road Carbon', 'Hybrid', 'Mountain', 'Gravel') then return jsonb_build_object('ok', false, 'error', 'type'); end if;
  if v_size not in ('', 'XS', 'S', 'M', 'L', 'XL') or _bike_fit(q.height, 'Road') = 'Kids' then return jsonb_build_object('ok', false, 'error', 'size'); end if;
  v_base := case when v_type in ('Hybrid', 'Mountain') then 'Hybrid' else 'Road' end;
  if v_size = '' then
    delete from rider_fit where customer_id = q.customer_id and who = v_who and base = v_base;
  else
    insert into rider_fit (customer_id, who, base, size, height, booking_id, by_name, at)
    values (q.customer_id, v_who, v_base, v_size, q.height, q.id,
            (select left(nullif(btrim(s.display_name), ''), 60) from staff s where s.user_id = auth.uid()), now())
    on conflict (customer_id, who, base) do update
      set size = excluded.size, height = excluded.height, booking_id = excluded.booking_id, by_name = excluded.by_name, at = excluded.at;
  end if;
  return jsonb_build_object('ok', true, 'base', v_base, 'size', v_size, 'height', q.height);
end $function$;
revoke all on function public._rider_fit_set(text, text, text) from public, anon, authenticated;
grant execute on function public._rider_fit_set(text, text, text) to service_role;

create or replace function public.staff_rider_fit(p_booking text, p_size text, p_type text default null)
returns jsonb
language plpgsql security definer
set search_path = public
as $function$
begin
  if not public._staff_mod('queue', true) then raise exception 'STAFF_ONLY' using errcode = '42501'; end if;
  return public._rider_fit_set(p_booking, p_size, p_type);
end $function$;
revoke all on function public.staff_rider_fit(text, text, text) from public, anon, authenticated;
grant execute on function public.staff_rider_fit(text, text, text) to authenticated, service_role;

create or replace function public.bikecrew_fit(p_booking text, p_size text, p_type text default null)
returns jsonb
language plpgsql security definer
set search_path = public
as $function$
declare q queue_entries%rowtype;
begin
  perform public._bikecrew_gate();
  select * into q from queue_entries where id = p_booking;
  if not found then raise exception 'BOOKING_NOT_FOUND: no booking %', p_booking; end if;
  if not public._bikecrew_session_ok(q.session_id) then raise exception 'BIKE_CREW_SESSION' using errcode = '42501'; end if;
  if q.status <> 'active' then
    raise exception 'BAD_BOOKING_STATE: #% is %, not checked in', coalesce(q.queue_num::text, q.id), q.status;
  end if;
  return public._rider_fit_set(p_booking, p_size, p_type);
end $function$;
revoke all on function public.bikecrew_fit(text, text, text) from public, anon, authenticated;
grant execute on function public.bikecrew_fit(text, text, text) to authenticated, service_role;

-- Every live booking from yesterday on whose rider has a size kept: {"<booking>": {"Road": {"z": "L", "h": 178}}}
create or replace function public.staff_rider_fits()
returns jsonb
language plpgsql stable security definer
set search_path = public
as $function$
begin
  if not (public._staff_mod('queue', false) or public._staff_is_door()) then return '{}'::jsonb; end if;
  return coalesce((
    select jsonb_object_agg(x.id, x.fit)
      from (select e.id, jsonb_object_agg(f.base, jsonb_build_object('z', f.size, 'h', f.height)) as fit
              from rider_fit f
              join queue_entries e on e.customer_id = f.customer_id and md5(lower(btrim(e.name))) = f.who and e.height is not distinct from f.height
             where e.status in ('waiting', 'waitlist', 'active')
               and e.session_date >= to_char((now() at time zone 'Asia/Riyadh')::date - 1, 'YYYY-MM-DD')
             group by e.id) x), '{}'::jsonb);
end $function$;
revoke all on function public.staff_rider_fits() from public, anon, authenticated;
grant execute on function public.staff_rider_fits() to authenticated, service_role;

create or replace function public.staff_rider_height(p_booking text, p_height integer, p_size text default null)
returns jsonb
language plpgsql security definer
set search_path = public
as $function$
declare q queue_entries%rowtype; v_size text := upper(btrim(coalesce(p_size, ''))); v_own boolean := false;
begin
  if not public._staff_mod('queue', true) then raise exception 'STAFF_ONLY' using errcode = '42501'; end if;
  if p_height is null or p_height not between 80 and 230 then raise exception 'BAD_HEIGHT: % cm', p_height using errcode = '22023'; end if;
  if v_size not in ('', 'XS', 'S', 'M', 'L', 'XL') then v_size := ''; end if;
  select * into q from queue_entries where id = p_booking for update;
  if not found then raise exception 'BOOKING_NOT_FOUND: no booking %', p_booking; end if;
  update queue_entries set height = p_height, size = v_size
   where id = q.id and (height is distinct from p_height or size is distinct from v_size);
  -- the account's own rider only: an account books for others too
  if q.customer_id is not null then
    update customers c set height = p_height
     where c.id = q.customer_id and lower(btrim(c.name)) = lower(btrim(q.name)) and c.height is distinct from p_height;
    v_own := found;
  end if;
  return jsonb_build_object('ok', true, 'account', v_own);
end $function$;
revoke all on function public.staff_rider_height(text, integer, text) from public, anon, authenticated;
grant execute on function public.staff_rider_height(text, integer, text) to authenticated, service_role;

-- The live functions, patched where they stand: each text is looked for, and found exactly once, or the step is skipped when
-- the new text is already there.
do $patch$
declare p record; d text; n int;
begin
  for p in select * from (values
    ('public.bikecrew_board(text)', $o$'bikes', public._bikecrew_open_bikes(e.id),$o$,
     $n$'bikes', public._bikecrew_open_bikes(e.id),
             'acct', e.customer_id is not null, 'fit', public._rider_fit_of(e.customer_id, e.name, e.height),$n$, '_rider_fit_of('),
    ('public.bikecrew_fleet()', $o$'reports', (select count(*) from bike_reports r$o$,
     $n$'last', (select jsonb_build_object('num', e.queue_num, 'name', public._first_name(e.name), 'session', e.session_id, 'at', a.assigned_at)
                        from bike_assignments a join queue_entries e on e.id = a.booking_id
                       where a.bike_id = b.id and a.returned_at is not null order by a.assigned_at desc limit 1),
             'reports', (select count(*) from bike_reports r$n$, $m$'last', ($m$),
    ('public._pii_min_rpcs()', $o$'staff_bike_check_clear',$o$,
     $n$'staff_bike_check_clear', 'staff_rider_height', 'staff_rider_fit', 'staff_rider_fits',$n$, $m$'staff_rider_fits'$m$),
    ('public._bikecrew_rpcs()', $o$'bikecrew_swap_done'$o$, $n$'bikecrew_swap_done', 'bikecrew_fit'$n$, $m$'bikecrew_fit'$m$)
  ) v(fn, old, new, mark) loop
    d := pg_get_functiondef(p.fn::regprocedure);
    if position(p.mark in d) > 0 then raise notice '% has it already', p.fn; continue; end if;
    n := (length(d) - length(replace(d, p.old, ''))) / length(p.old);
    if n <> 1 then raise exception '%: the text to change stands % times', p.fn, n; end if;
    execute replace(d, p.old, p.new);
  end loop;
end $patch$;

insert into supabase_migrations.schema_migrations (version, name)
values ('20261231170100', 'sp170_a_checkin') on conflict do nothing;
commit;
notify pgrst, 'reload schema';
