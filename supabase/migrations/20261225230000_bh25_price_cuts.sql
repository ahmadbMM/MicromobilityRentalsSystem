-- ============================================================================
-- 20261225230000_bh25_price_cuts.sql   (both databases: staging, then production)
-- Full review 2026-12-25, the last open items (the user, 2026-12-25: "fix the four still open").
--
--  1. Several price cuts of one booking, each under the manager limit (Settings > Business), added up to any amount with no
--     manager asked: staff_set_price and trg_price_guard each looked at one cut alone. Both now count from the highest price
--     the booking had since its last approved cut (audit_log), never above what it costs by the rules (_price_by_rules), so a
--     cheaper bike type, a code or a VIP fare is no cut. A cut an approver allowed is noted (price_approvals: booking and
--     time) and the count starts again from there. No limit set: nothing changes.
--  2. staff_ask_live also answers p: the page's and its questions' own versions, so the Results tab of Ask can tell that
--     nothing changed and leaves the whole page unread.
--
-- Touches no stored row. New: table price_approvals (no access from the API), function _price_cut_from(text, numeric).
-- The app works before and after this file.
-- Roll back: the replacements the other way round; drop function public._price_cut_from(text,numeric); drop table public.price_approvals.
-- Idempotent. Run supabase/checks/security-attributes.sql after.
-- ============================================================================
begin;
set local lock_timeout = '5s';

create table if not exists public.price_approvals (
  booking_id text primary key,
  at         timestamptz not null default now(),
  by_uid     uuid default auth.uid()
);
alter table public.price_approvals enable row level security;
revoke all on public.price_approvals from public, anon, authenticated;

-- The highest price this booking was cut from since its last approved cut, at most what it costs by the rules (p_rules);
-- null when it was not cut since (least() alone would leave that null out and answer the rules' price).
create or replace function public._price_cut_from(p_booking text, p_rules numeric)
 returns numeric
 language sql
 stable security definer
 set search_path to 'public'
as $function$
  select case when max(x.was) is not null then least(max(x.was), p_rules) end from (
    select case when jsonb_typeof(a.changed -> 'price' -> 'old') = 'number' then (a.changed -> 'price' ->> 'old')::numeric end as was,
           case when jsonb_typeof(a.changed -> 'price' -> 'new') = 'number' then (a.changed -> 'price' ->> 'new')::numeric end as now_
      from audit_log a
     where a.tbl = 'queue_entries' and a.row_id = p_booking and a.op = 'UPDATE' and a.actor is not null
       and jsonb_typeof(a.changed -> 'price') = 'object'
       and a.at > coalesce((select p.at from price_approvals p where p.booking_id = p_booking), '-infinity'::timestamptz)) x
   where x.now_ < x.was
$function$;
revoke all on function public._price_cut_from(text, numeric) from public, anon, authenticated;

drop function if exists pg_temp._bh25_sub7(regprocedure, text, text, text);
create function pg_temp._bh25_sub7(p_fn regprocedure, p_mark text, p_old text, p_new text)
returns void language plpgsql as $h$
declare d text := pg_get_functiondef(p_fn); n int;
begin
  if position(p_mark in d) > 0 then raise notice 'bh25_price_cuts: % already has it', p_fn; return; end if;
  n := (length(d) - length(replace(d, p_old, ''))) / length(p_old);
  if n <> 1 then raise exception 'bh25_price_cuts: % holds the old text % times, expected 1: %', p_fn, n, left(btrim(p_old), 90); end if;
  execute replace(d, p_old, p_new);
end $h$;

select pg_temp._bh25_sub7('public.staff_set_price(text,numeric,text,text)', '_price_cut_from(',
$o$  if not _mgr_ok('price', coalesce(q.price, 0) - p_price, p_approval) then
    raise exception 'MANAGER_REQUIRED' using errcode = '42501';  -- a cut over Settings' limit (20261009163000)
  end if;$o$,
$n$  -- the cuts since the last approved one count together, never above the price by the rules (20261225230000)
  if p_price < coalesce(q.price, 0) and not _mgr_ok('price', greatest(coalesce(q.price, 0),
       coalesce(_price_cut_from(q.id, _price_by_rules(q, q.promo_code)), 0)) - p_price, p_approval) then
    raise exception 'MANAGER_REQUIRED' using errcode = '42501';  -- a cut over Settings' limit (20261009163000)
  end if;
  if p_price < coalesce(q.price, 0) and _mgr_token(p_approval) then
    insert into price_approvals (booking_id, at, by_uid) values (q.id, now(), auth.uid())
      on conflict (booking_id) do update set at = excluded.at, by_uid = excluded.by_uid;
  end if;$n$);

select pg_temp._bh25_sub7('public._price_guard()', '_price_cut_from(',
$o$  if _mgr_ok('price', base - new.price, null) then return new; end if;$o$,
$n$  if _mgr_ok('price', greatest(base, coalesce(_price_cut_from(new.id, _price_by_rules(new, old.promo_code)), 0)) - new.price, null) then return new; end if;$n$);

select pg_temp._bh25_sub7('public.staff_ask_live(bigint)', $m$'p', ($m$,
$o$  return v || jsonb_build_object('v', ($o$,
$n$  return v || jsonb_build_object('p', (
    select p.xmin::text || ':' || coalesce((select sum(hashtextextended(q.id::text || ':' || q.xmin::text, 0)::numeric)::text
                                              from ask_questions q where q.page_id = p.id), '')
      from ask_pages p where p.id = p_page)) || jsonb_build_object('v', ($n$);

do $chk$
declare f text; q public.queue_entries%rowtype;
begin
  foreach f in array array['public.staff_set_price(text,numeric,text,text)', 'public.staff_ask_live(bigint)', 'public._price_guard()', 'public._price_cut_from(text,numeric)'] loop
    if not exists (select 1 from pg_proc p where p.oid = f::regprocedure and p.prosecdef
                     and exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c like 'search_path=%'))
       or has_function_privilege('anon', f, 'execute') then
      raise exception 'bh25_price_cuts: % lost its attributes or grants', f;
    end if;
  end loop;
  if not has_function_privilege('authenticated', 'public.staff_set_price(text,numeric,text,text)', 'execute')
     or not has_function_privilege('authenticated', 'public.staff_ask_live(bigint)', 'execute') then
    raise exception 'bh25_price_cuts: a grant to authenticated is gone';
  end if;
  -- the new reads run on a real booking
  select * into q from public.queue_entries limit 1;
  if q.id is not null then perform public._price_cut_from(q.id, public._price_by_rules(q, q.promo_code)); end if;
end $chk$;

insert into supabase_migrations.schema_migrations (version, name)
values ('20261225230000', 'bh25_price_cuts') on conflict (version) do nothing;

commit;
notify pgrst, 'reload schema';

-- the answer to look for: three times true
select position('_price_cut_from(' in pg_get_functiondef('public.staff_set_price(text,numeric,text,text)'::regprocedure)) > 0 as set_price,
       position('_price_cut_from(' in pg_get_functiondef('public._price_guard()'::regprocedure)) > 0 as price_guard,
       position('ask_questions q' in pg_get_functiondef('public.staff_ask_live(bigint)'::regprocedure)) > 0 as ask_live;
