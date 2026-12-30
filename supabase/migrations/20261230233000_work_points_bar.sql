-- The work points as a bar of progress to the next discount, wherever a part-timer or a volunteer looks (the user, 2026-12-30:
-- "make the points visible to part timers and volunteers as a bar of their progress to the next promo code/discount").
--
--   * _wpt_bar(rider, staff account): {points, levels, linked}, or null while the rule is off or for an account that neither
--     volunteers nor works part time. The points are _wpt_left's, so every page says the number the rider can redeem.
--   * volunteer_me sends it as 'points' (the volunteer portal's Home, the website's My Account), staff_clock_me as 'wp' (the
--     work check-in's pop-up on the staff site). A part-timer whose staff account has no rider account linked yet sees the
--     hours counted so far, with linked = false: the pop-up then offers the link, for there is nowhere to redeem before it.
--
-- To undo: take 'points' out of volunteer_me and 'wp' out of staff_clock_me; drop function public._wpt_bar(text, uuid);
begin;

create or replace function public._wpt_bar(p_cust text, p_uid uuid default null)
 returns jsonb
 language plpgsql
 stable security definer
 set search_path to 'public'
as $function$
declare cf record; _td date := (now() at time zone 'Asia/Riyadh')::date; _c text := p_cust; _n numeric;
begin
  select * into cf from _wpt_conf();
  if not cf.on_ then return null; end if;
  if p_uid is not null then
    select _cust_root(s.customer_id) into _c from staff s where s.user_id = p_uid and s.customer_id is not null;
  elsif not (exists (select 1 from volunteer_hours h where h.customer_id = _c and h.voided_at is null)
             or exists (select 1 from volunteers v where v.customer_id = _c and v.status = 'active')
             or exists (select 1 from staff s join part_timers p on p.user_id = s.user_id
                         where s.customer_id is not null and _cust_root(s.customer_id) = _c and p.active)) then
    return null;
  end if;
  if _c is not null then
    _n := _wpt_left(_c, cf.from_, _td);
  else
    -- no rider account yet: the part-time hours, a volunteer's checked-out hours still waiting for one, less the codes these
    -- hours paid for on an account linked before
    _n := coalesce((select sum(w.hours) from part_timer_shifts w where w.part_timer_id = p_uid and w.work_date >= cf.from_), 0)
        + coalesce((select sum(k.hours) from part_timer_clock k
                     where k.part_timer_id = p_uid and k.category = 'volunteer' and k.vh_id is null and k.voided_at is null
                       and k.out_at is not null and (k.in_at at time zone 'Asia/Riyadh')::date >= cf.from_), 0)
        - coalesce((select sum(c.work_hours) from promo_codes c
                     where c.work_uid = p_uid and c.work_hours is not null
                       and coalesce((_ts_safe(c.created_at) at time zone 'Asia/Riyadh')::date, cf.from_) >= cf.from_
                       and (coalesce(c.uses, 0) > 0 or (c.active and c.expires_at >= _td))), 0);
  end if;
  return jsonb_build_object('points', greatest(_n, 0), 'linked', _c is not null,
    'levels', jsonb_build_array(jsonb_build_object('points', cf.h1, 'pct', cf.p1), jsonb_build_object('points', cf.h2, 'pct', cf.p2)));
end $function$;
revoke all on function public._wpt_bar(text, uuid) from public, anon, authenticated;

-- The two answers, on their live text: one line each, and nothing changes when the line is already there.
do $patch$
declare r record; d text;
begin
  for r in select * from (values
    ('public.volunteer_me(text,text)', $a$'team', _team, 'extra_hours', _extra,$a$, $b$'team', _team, 'points', _wpt_bar(p_id), 'extra_hours', _extra,$b$),
    ('public.staff_clock_me()', $a$    'rows', v_rows);$a$, $b$    'wp', _wpt_bar(null, p.user_id), 'rows', v_rows);$b$)) x(f, a, b)
  loop
    d := pg_get_functiondef(r.f::regprocedure);
    if position('_wpt_bar(' in d) > 0 then continue; end if;
    if (length(d) - length(replace(d, r.a, ''))) <> length(r.a) then raise exception 'work_points_bar: % has not its one anchor; nothing changed', r.f; end if;
    execute replace(d, r.a, r.b);
  end loop;
end $patch$;

do $chk$
begin
  if exists (select 1 from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('_wpt_bar', 'volunteer_me', 'staff_clock_me')
               and (not p.prosecdef or p.proconfig is null)) then
    raise exception 'work_points_bar: a function lost SECURITY DEFINER or its search_path';
  end if;
  if has_function_privilege('anon', 'public._wpt_bar(text,uuid)', 'execute') or has_function_privilege('authenticated', 'public._wpt_bar(text,uuid)', 'execute') then
    raise exception '_wpt_bar is open to clients';
  end if;
  if not has_function_privilege('anon', 'public.volunteer_me(text,text)', 'execute')
     or not has_function_privilege('authenticated', 'public.staff_clock_me()', 'execute')
     or has_function_privilege('anon', 'public.staff_clock_me()', 'execute') then
    raise exception 'work_points_bar: a grant changed';
  end if;
  if public._wpt_bar('nobody') is not null then raise exception '_wpt_bar answered for an account that never volunteered'; end if;
end $chk$;

insert into supabase_migrations.schema_migrations (version, name) values ('20261230233000', 'work_points_bar') on conflict (version) do nothing;
notify pgrst, 'reload schema';
commit;

-- Check (read-only; expect true, true, true):
-- select position('_wpt_bar(' in pg_get_functiondef('public.volunteer_me(text,text)'::regprocedure)) > 0 as portal,
--        position('_wpt_bar(' in pg_get_functiondef('public.staff_clock_me()'::regprocedure)) > 0 as staff,
--        exists (select 1 from supabase_migrations.schema_migrations where version = '20261230233000') as ledger;
