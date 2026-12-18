-- ============================================================================
-- 20261217100000_ppl17_data
--
-- People round (2026-12-17), the data slice. Both databases (staging, then production).
--
--  1. staff_customer_stats: each account's row gains, after its ten figures,
--       [10] the bike type it rode most (done rides; an Any booking counts the type of the bike it was given),
--       [11] its average rating out of 10 (the experience rating, else the bike's), one decimal, null when never rated,
--       [12] how many of its bookings were rated,
--       [13] its first booking's stamp (registered_at, the ISO text the app writes).
--     The account window's Stats read them for the whole record; a device that holds only its window of bookings
--     read the favourite type, the average rating and the first seen from that window alone. The app reads a row of
--     ten (an older database) as before.
--  2. _staff_opt_ok: 'natnew_ok' (People > New nationalities' "Got it", one list for every desk, was this device's
--     alone) is written by those who may change People, as 'birthday_wishes' and 'accounts_look_fine'.
-- ============================================================================
begin;

-- ── 1. staff_customer_stats ──────────────────────────────────────────────────────────────────────────────────────
create or replace function public.staff_customer_stats()
 returns jsonb
 language plpgsql
 stable
 security definer
 set search_path = public
as $function$
begin
  if not coalesce((select is_staff()), false) then
    raise exception 'STAFF_ONLY' using errcode = '42501';
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_array(x.cid, x.b, x.r, x.cr, x.f, x.l, x.ns, x.cx, x.mi, x.sp,
                                       ft.ty, x.ar, x.rn, x.fs))
    from (
      select q.customer_id::text as cid,
             count(*)::int as b,
             (count(*) filter (where q.status = 'done'))::int as r,
             (count(*) filter (where q.status = 'done' and s.event_kind = 'community'
                                 and coalesce(s.ride_kind, '') <> 'snd96'))::int as cr,
             min(left(q.session_date::text, 10)) filter (where q.status = 'done') as f,
             max(left(q.session_date::text, 10)) filter (where q.status = 'done') as l,
             (count(*) filter (where q.status = 'noshow'))::int as ns,
             (count(*) filter (where q.status = 'cancelled'))::int as cx,
             coalesce(sum(coalesce(q.ride_duration, 0)) filter (where q.status = 'done'), 0)::int as mi,
             /* spent as the app's _bookingRevenue and the server's _mt_core count it (bug hunt 2026-11-18, app35-5)
                (20261119000700): the price (57.5 when none) and the add-ons, every transfer to an organiser left out */
             round(coalesce(sum(coalesce(q.price, 57.5) + coalesce((
                 select sum(coalesce(case when jsonb_typeof(a) = 'object' and (a->>'p') ~ '^-?[0-9]+(\.[0-9]+)?$' then (a->>'p')::numeric end, i.price, 0)
                            * greatest(coalesce(case when jsonb_typeof(a) = 'object' and (a->>'qty') ~ '^[0-9]+$' then (a->>'qty')::numeric end, 1), 1))
                   from jsonb_array_elements(_mt_json(q.addons)) a
                   left join inventory i on i.id = case when jsonb_typeof(a) = 'object' then a->>'id' else a #>> '{}' end), 0)) filter (
               where q.paid and q.status not in ('cancelled', 'removed') and q.pay_method is distinct from 'transfer'), 0)::numeric, 2) as sp,
             /* the average rating as the account window counts it: the experience rating, else the bike's (20261217100000) */
             round(avg(coalesce(nullif(q.rating_exp, 0), nullif(q.rating_bike, 0)))
                     filter (where coalesce(nullif(q.rating_exp, 0), nullif(q.rating_bike, 0)) is not null)::numeric, 1) as ar,
             (count(*) filter (where coalesce(nullif(q.rating_exp, 0), nullif(q.rating_bike, 0)) is not null))::int as rn,
             min(q.registered_at) filter (where q.registered_at ~ '^\d{4}-\d{2}-\d{2}') as fs
      from queue_entries q
      left join sessions s on s.id = q.session_id
      where q.customer_id is not null and q.status <> 'removed'
      group by q.customer_id
    ) x
    /* the type ridden most: a booking for Any counts the type of its (first) bike; ties go to the latest ride */
    left join lateral (
      select coalesce(nullif(case when q2.type_preference = 'Any' then nullif(bk.type, 'Any') else q2.type_preference end, ''), 'Any') as ty
        from queue_entries q2
        left join bikes bk on bk.id = case when q2.assigned_bike_id ~ '^\[\s*"' then substring(q2.assigned_bike_id from '^\[\s*"([^"]+)"')
                                           else q2.assigned_bike_id end
       where q2.customer_id::text = x.cid and q2.status = 'done'
       group by 1
       order by count(*) desc, max(q2.session_date::text) desc
       limit 1
    ) ft on true), '[]'::jsonb);
end $function$;
revoke all on function public.staff_customer_stats() from public, anon;
grant execute on function public.staff_customer_stats() to authenticated;

-- ── 2. _staff_opt_ok: natnew_ok ───────────────────────────────────────────────────────────────────────────────────
create or replace function public._staff_opt_ok(p_key text)
 returns boolean
 language sql
 stable security definer
 set search_path = public
as $function$
  select case
    when p_key = 'biz' or p_key like 'biz.%' then is_admin()
    when p_key in ('dup_ok', 'acc_report_default', 'community.app_rules', 'community.wa_group', 'service_every', 'service_every_days', 'night_checklists') then is_admin()
    when p_key = 'session_templates' then _staff_mod('queue', true)
    when p_key in ('birthday_wishes', 'accounts_look_fine', 'natnew_ok') then _staff_mod('community', true)
    when p_key in ('bike_brands', 'bike_groupsets', 'bike_wheels', 'bike_brakes', 'bike_frames', 'bike_locations') then _staff_mod('inventory', true) or _staff_mod('workshop', true)
    when p_key in ('inv_cats_eq', 'inv_cats_supp', 'inv_brands_eq', 'inv_brands_supp', 'protein_subtypes_own', 'inv_flavs_by_brand') then _staff_mod('inventory', true)
    else is_staff()  -- 'views' (checked per view by staff_options_views_guard) and any key not named here
  end
$function$;
revoke all on function public._staff_opt_ok(text) from public, anon;
grant execute on function public._staff_opt_ok(text) to authenticated;

-- ── Checks ───────────────────────────────────────────────────────────────────────────────────────────────────────
do $chk$
declare f text;
begin
  foreach f in array array['public.staff_customer_stats()', 'public._staff_opt_ok(text)'] loop
    if not exists (select 1 from pg_proc p where p.oid = f::regprocedure and p.prosecdef
                     and exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c like 'search_path=%')) then
      raise exception '% lost SECURITY DEFINER or its search_path', f;
    end if;
  end loop;
  if has_function_privilege('anon', 'public.staff_customer_stats()', 'execute') then
    raise exception 'anon can run staff_customer_stats';
  end if;
end $chk$;

insert into supabase_migrations.schema_migrations (version, name)
values ('20261217100000', 'ppl17_data')
on conflict (version) do nothing;

commit;
