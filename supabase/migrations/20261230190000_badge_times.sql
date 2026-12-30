-- ============================================================================
-- A race badge knows its time (2026-12-30, the user: "allow customers to add their time when sharing their badge or
-- achievement ... when a result is uploaded allow them to put their time in it in the badge and if they didnt have a time
-- linked ask them that they have to link first and link all badges to their races if there were any so times are
-- automatically shown in badges").
--
-- A results post names the badge its finishers get (race_results.badge_id, 20261207003000), so a badge leads to its
-- race and, through the account's linked result (race_result_links), to the account's own time.
--
--  1. my_badge_times(p_id, p_token): for every published post with a whole race and a badge that this account may read,
--     {slug, rid, event, event_ar, date, status, t}. status: linked (staff confirmed the account's result; t is its
--     time), claimed (the account asked "This is me" and waits for staff; no time yet) or none (no result of theirs on
--     the post: the app asks them to link it first). t: the row's finish time; in a team's row where the account ran
--     one leg, that leg's time. Only the caller's own rows are read, and nothing about anyone else comes back.
--     {ok: false, error: 'signin'} without a valid account token.
--
--  2. Every linked result gets its post's badge. Linking gives it (_rr_link_put), but a post whose badge was set after
--     its results were linked gave none: Summer Splash Jeddah 2026 was linked on 2026-12-08 and got its badge on
--     2026-12-09, so its linked finishers hold no badge to show a time in. Given here once, worded as linking words it.
--
-- Safe before or after the app: the app asks for my_badge_times and shows no time where it is absent.
--
-- Undo:
--   drop function if exists public.my_badge_times(text, text);
--   (the badges given in 2 stay: they are what linking was meant to give)
-- ============================================================================

begin;

create or replace function public.my_badge_times(p_id text, p_token text)
 returns jsonb
 language plpgsql
 stable security definer
 set search_path to 'public'
as $function$
declare v jsonb; v_member boolean;
begin
  if p_id is null or p_token is null or not _cust_token_ok(p_id, p_token) then return jsonb_build_object('ok', false, 'error', 'signin'); end if;
  v_member := _member_active(p_id);
  select coalesce(jsonb_agg(jsonb_build_object('slug', b.slug, 'rid', r.id, 'event', r.event, 'event_ar', r.event_ar, 'date', r.event_date,
             'status', coalesce(k.status, 'none'), 't', case when k.status = 'linked' and k.t ~ '^[0-9]' then left(k.t, 20) end)
           order by r.event_date desc nulls last, r.id desc), '[]'::jsonb) into v
    from race_results r
    join badges b on b.id = r.badge_id
    left join lateral (
      select l.status,
             case when c.c->'team' = 'true'::jsonb and cardinality(l.legs) = 1 and jsonb_typeof(w.w->'legs'->l.legs[1]) = 'array'
                  then w.w->'legs'->l.legs[1]->>0 else w.w->>'t' end as t
        from race_result_links l
        cross join lateral (select _rr_row(r.detail, l.row_id) as w) w
        cross join lateral (select _rr_contest(r.detail, w.w->>'k') as c) c
       where l.result_id = r.id and l.customer_id = p_id and l.status in ('linked', 'claimed') and w.w is not null
       order by (l.status = 'linked') desc, l.id desc
       limit 1) k on true
   where r.status = 'published' and r.detail is not null and (not r.members_only or v_member);
  return jsonb_build_object('ok', true, 'items', v);
end $function$;

revoke all on function public.my_badge_times(text, text) from public;
grant execute on function public.my_badge_times(text, text) to anon, authenticated;

-- 2. the badge of every result already linked
insert into public.customer_badges (customer_id, badge_id, note, awarded_by)
select distinct on (l.customer_id, r.badge_id) l.customer_id, r.badge_id, left('Race result: ' || r.event, 140), 'Results'
  from public.race_result_links l
  join public.race_results r on r.id = l.result_id
  join public.customers c on c.id = l.customer_id and c.merged_into is null
 where l.status = 'linked' and r.badge_id is not null and r.status = 'published'
 order by l.customer_id, r.badge_id, l.id
on conflict (customer_id, badge_id) do nothing;

do $chk$
declare f record;
begin
  select p.oid, p.prosecdef, p.proconfig into f from pg_proc p
   where p.pronamespace = 'public'::regnamespace and p.proname = 'my_badge_times';
  if not found then raise exception 'my_badge_times is missing'; end if;
  if not f.prosecdef then raise exception 'my_badge_times is not SECURITY DEFINER'; end if;
  if not exists (select 1 from unnest(coalesce(f.proconfig, '{}')) c where c like 'search_path=%') then raise exception 'my_badge_times has no search_path'; end if;
  if not has_function_privilege('anon', f.oid, 'execute') then raise exception 'the pages cannot reach my_badge_times'; end if;
  if exists (select 1 from race_result_links l join race_results r on r.id = l.result_id join customers c on c.id = l.customer_id and c.merged_into is null
              where l.status = 'linked' and r.badge_id is not null and r.status = 'published'
                and not exists (select 1 from customer_badges cb where cb.customer_id = l.customer_id and cb.badge_id = r.badge_id)) then
    raise exception 'a linked result is still without its badge';
  end if;
end $chk$;

insert into supabase_migrations.schema_migrations (version, name)
values ('20261230190000', 'badge_times')
on conflict (version) do nothing;

commit;

notify pgrst, 'reload schema';

-- check (read-only): expect 1 function, and no linked result without its badge
-- select (select count(*) from pg_proc where pronamespace = 'public'::regnamespace and proname = 'my_badge_times') fn,
--        (select count(*) from race_result_links l join race_results r on r.id = l.result_id
--          where l.status = 'linked' and r.badge_id is not null and r.status = 'published'
--            and not exists (select 1 from customer_badges cb where cb.customer_id = l.customer_id and cb.badge_id = r.badge_id)) missing;
