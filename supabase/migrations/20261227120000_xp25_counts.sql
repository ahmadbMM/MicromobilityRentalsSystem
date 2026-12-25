-- ============================================================================
-- 20261227120000_xp25_counts.sql   (applies to BOTH databases: staging, then production)
-- Nameless counts from the sign-in page to the ticket, and the card in Analytics that reads them.
--
-- What and why (card 43): the booking steps are counted since 2026-11-11 (reserve_funnel), but only from the list of dates on.
-- Nobody could say how many people meet the sign-in page and leave, what refuses them, or what is tapped on Home. The same
-- table, the same call and the same limits now take these words too. One random number per visit ties them together; there is
-- no name, phone, email, account, address or typed text in any of them, and rows go after 180 days as before.
--
--   word                    d (nothing else is stored; a word whose d does not fit is dropped)
--   v_open                  the page's language, where it opened (instagram snapchat tiktok app web) and, when the link had one,
--                           its ?from= word: 'ar instagram poster1'
--   v_door, v_new, v_home   sign-in page met, Create account opened, Home seen: no d
--   v_in                    how they got in: pwd, new (account made), keep (kept by our server), link (?signin=), here (already in)
--   v_no_<message>          refused, and the message shown: none pwd nopwd shared locked cc bad net taken many form
--   v_card                  the first card tapped on Home, and its kind of ride when it has one: 'row swim'
--   bikes                   at the bikes: first, back or unk (not known), riders, wl or ok (the type said Waitlist): 'first 2 wl'
--   hop_found, hop_empty    what the trip by the old address brought back: ios or other (sent since 20261227110000, dropped till now)
--
-- _visit_word_ok(ev, d)     those shapes; internal
-- reserve_funnel_add        same signature, answer, grants and limits; the words above besides the ten of before.
--                           A k or a d with six digits or more, a phone number put into a link or a call, is not stored. Changed in place
--                           from its live text, the same in both databases (md5 of prosrc 03024b6393854967d4b329cf09712111).
-- staff_visit_counts(kind)  for the Analytics section: the last 7 days beside up to four whole weeks before them
--                           {"ok":true,"weeks":0-4,"bars":{"now":{door,in,pick,book},"was":{...}},"kinds":[...],
--                            "rows":[{"g":group,"x":word,"n":visits,"b":of them booked,"n0":before,"b0":before}]}
--                           door/in/pick/book are nested: of the visits that met the sign-in page. "was" and n0, b0 are totals of
--                           the weeks before: divide by "weeks". p_kind narrows picked and booked to one kind of ride.
--                           groups: no, way, app, lang, from, card, who, qty, wl, hop.
-- staff_reserve_funnel      not touched: today's card reads its own ten words.
--
-- Order: any time; the page sends the words before the file too, and they are dropped. After 20261227100000 the card also shows
-- the passwords let in with a small slip (staff_login_rescues); without it that line is missing.
-- No row is changed or removed.
-- Roll back: take the two pieces marked (20261227120000) out of reserve_funnel_add; drop function public.staff_visit_counts(text),
-- public._visit_word_ok(text, text).
-- ============================================================================

begin;
set local lock_timeout = '5s';

create or replace function public._visit_word_ok(p_ev text, p_d text)
returns boolean
language sql
immutable
set search_path = public
as $fn$
  select coalesce(case
    when length(regexp_replace(coalesce(p_d, ''), '[^0-9]', '', 'g')) >= 6 then false   -- a phone number is no word
    when p_ev = 'v_open' then p_d ~ '^[a-z]{2} (instagram|snapchat|tiktok|app|web)( [a-z0-9]{1,16})?$'
    when p_ev in ('v_door', 'v_new', 'v_home') then coalesce(p_d, '') = ''
    when p_ev = 'v_in' then p_d in ('pwd', 'new', 'keep', 'link', 'here')
    when p_ev in ('v_no_none', 'v_no_pwd', 'v_no_nopwd', 'v_no_shared', 'v_no_locked', 'v_no_cc', 'v_no_bad', 'v_no_net',
                  'v_no_taken', 'v_no_many', 'v_no_form') then coalesce(p_d, '') = ''
    when p_ev = 'v_card' then p_d ~ '^(ticket|info|night|soon|row|survey|race|t100|shop|free|feat|event)( [a-z0-9]{1,16})?$'
    when p_ev = 'bikes' then p_d ~ '^(first|back|unk) [1-9][0-9]? (wl|ok)$'
    when p_ev in ('hop_found', 'hop_empty') then p_d in ('ios', 'other')
    else false end, false)
$fn$;
revoke all on function public._visit_word_ok(text, text) from public, anon, authenticated;
comment on function public._visit_word_ok(text, text) is
  'Whether a visit''s word and its detail have the fixed shape reserve_funnel_add stores (20261227120000)';

-- ── the counting call takes the new words ───────────────────────────────────────────────────────────────────────────────
do $mig$
declare
  d text; a text; b text; r record;
begin
  d := pg_get_functiondef('public.reserve_funnel_add(text,text,jsonb)'::regprocedure);
  if position('(20261227120000)' in d) > 0 then raise notice 'reserve_funnel_add already takes the visit''s words'; return; end if;
  for r in select * from (values
    (1, $a$'refused', 'place_gone') then$a$,
        $b$'refused', 'place_gone')
       and not _visit_word_ok(e->>'ev', e->>'d') then  -- the visit's own words, each in its fixed shape (20261227120000)$b$),
    (2, $a$    insert into reserve_funnel (src, visit, ev, k, d)$a$,
        $b$    if e->>'ev' ~ '^(v|hop)_' then e := e - 'k'; end if;  -- no kind of ride on those (20261227120000)
    if length(regexp_replace(coalesce(e->>'k', '') || coalesce(e->>'d', ''), '[^0-9]', '', 'g')) >= 6 then e := e - 'k' - 'd'; end if;  -- nor a phone number in any
    insert into reserve_funnel (src, visit, ev, k, d)$b$)) v(i, was, new) order by i loop
    a := r.was; b := r.new;
    if (length(d) - length(replace(d, a, ''))) / length(a) <> 1 then
      raise exception 'reserve_funnel_add: piece % is not there exactly once; its live text has changed', r.i;
    end if;
    d := replace(d, a, b);
  end loop;
  execute d;
end $mig$;

-- ── what staff read ─────────────────────────────────────────────────────────────────────────────────────────────────────
create or replace function public.staff_visit_counts(p_kind text default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $fn$
declare
  kd text := nullif(p_kind, '');
  w0 timestamptz := now() - interval '7 days';
  t1 timestamptz;
  wk integer;
  t0 timestamptz;
  res jsonb;
begin
  if not coalesce((select is_staff()), false) or not coalesce((select _staff_mod('analytics', false)), false) then
    raise exception 'STAFF_ONLY: staff only' using errcode = '42501';
  end if;
  -- whole weeks counted before the last seven days, four at most: a week half counted would read as a bad one
  select f.at into t1 from reserve_funnel f where f.ev = 'v_open' and f.at >= now() - interval '36 days' order by f.at limit 1;
  wk := greatest(0, least(4, coalesce(floor(extract(epoch from w0 - t1) / 604800), 0)))::integer;
  t0 := w0 - wk * interval '7 days';

  with v as materialized (
    select f.visit, min(f.at) >= w0 as nw,
           bool_or(f.ev = 'v_door') as door,
           bool_or(f.ev = 'v_in') as got,
           bool_or(f.ev in ('pick', 'step2', 'step3', 'waiver', 'confirm', 'booked', 'waitlisted', 'refused', 'place_gone')
                   and (kd is null or f.k = kd)) as pick,
           bool_or(f.ev in ('booked', 'waitlisted') and (kd is null or f.k = kd)) as book,
           max(f.d) filter (where f.ev = 'v_in') as way,
           max(f.d) filter (where f.ev = 'v_open') as opened,
           max(f.d) filter (where f.ev = 'v_card') as card,
           max(f.d) filter (where f.ev = 'bikes' and (kd is null or f.k = kd)) as bikes
      from reserve_funnel f where f.at >= t0 group by f.visit
  ), bars as (
    select nw, count(*) filter (where door) as d, count(*) filter (where door and got) as i,
           count(*) filter (where door and got and pick) as p, count(*) filter (where door and got and book) as b
      from v group by nw
  ), marks as (
    select v.nw, v.book, s.g, s.x from v cross join lateral (values
      ('way', v.way),
      ('app', split_part(v.opened, ' ', 2)),
      ('lang', split_part(v.opened, ' ', 1)),
      ('from', split_part(v.opened, ' ', 3)),
      ('card', v.card),
      ('who', split_part(v.bikes, ' ', 1)),
      ('qty', case when v.bikes is null then null when split_part(v.bikes, ' ', 2) in ('1', '2') then split_part(v.bikes, ' ', 2) else '3' end),
      ('wl', nullif(split_part(v.bikes, ' ', 3), 'ok'))) s(g, x)
     where s.x <> ''
    union all
    select v.nw, v.book, case when f.ev like 'hop%' then 'hop' else 'no' end,
           case when f.ev like 'hop%' then substr(f.ev, 5) || ' ' || f.d else substr(f.ev, 6) end
      from reserve_funnel f join v on v.visit = f.visit
     where f.at >= t0 and (f.ev like 'v\_no\_%' or f.ev like 'hop\_%')
  ), sums as (
    select g, x, count(*) filter (where nw) as n, count(*) filter (where nw and book) as b,
           count(*) filter (where not nw) as n0, count(*) filter (where not nw and book) as b0
      from marks group by g, x
  ), top as (
    select *, row_number() over (partition by g order by n desc, n0 desc, x) as rn from sums
  )
  select jsonb_build_object(
    'ok', true,
    'weeks', wk,
    'bars', jsonb_build_object(
      'now', coalesce((select jsonb_build_object('door', d, 'in', i, 'pick', p, 'book', b) from bars where nw),
                      '{"door":0,"in":0,"pick":0,"book":0}'::jsonb),
      'was', coalesce((select jsonb_build_object('door', d, 'in', i, 'pick', p, 'book', b) from bars where not nw),
                      '{"door":0,"in":0,"pick":0,"book":0}'::jsonb)),
    'kinds', coalesce((select jsonb_agg(k order by k) from (select distinct f.k from reserve_funnel f
                        where f.at >= t0 and f.ev in ('pick', 'step2', 'booked', 'waitlisted') and f.k is not null) q), '[]'::jsonb),
    'rows', coalesce((select jsonb_agg(jsonb_build_object('g', g, 'x', x, 'n', n, 'b', b, 'n0', n0, 'b0', b0) order by g, rn)
                        from top where rn <= 15), '[]'::jsonb))
    into res;
  return res;
end $fn$;
revoke all on function public.staff_visit_counts(text) from public, anon, authenticated;
grant execute on function public.staff_visit_counts(text) to authenticated, service_role;
comment on function public.staff_visit_counts(text) is
  'Nameless visits from the sign-in page to the booking: the last 7 days and up to four weeks before, for Analytics (20261227120000)';

comment on table public.reserve_funnel is
  'One row per step a visit reached, from the sign-in page to the ticket: a random number per visit, no name, account or typed text; 180 days. Written by reserve_funnel_add, read by staff_reserve_funnel and staff_visit_counts (20261111050000, 20261227120000)';

-- ── checks ──────────────────────────────────────────────────────────────────────────────────────────────────────────────
do $chk$
declare r record;
begin
  for r in select * from (values
      ('public.reserve_funnel_add(text,text,jsonb)', '_visit_word_ok(e->>''ev'', e->>''d'')', true),
      ('public.staff_visit_counts(text)', '_staff_mod(''analytics''', false)) v(fn, mark, page) loop
    if not exists (select 1 from pg_proc p where p.oid = r.fn::regprocedure and p.prosecdef
                     and exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c like 'search_path=%')) then
      raise exception '% lost SECURITY DEFINER or its search_path', r.fn;
    end if;
    if position(r.mark in pg_get_functiondef(r.fn::regprocedure)) = 0 then raise exception '% does not carry this file''s change', r.fn; end if;
    if not has_function_privilege('authenticated', r.fn, 'execute') then raise exception 'authenticated lost %', r.fn; end if;
    if has_function_privilege('anon', r.fn, 'execute') is distinct from r.page then raise exception 'anon and %: % expected', r.fn, r.page; end if;
  end loop;
  if position('_ip_gate(''rfnl'', 200' in pg_get_functiondef('public.reserve_funnel_add(text,text,jsonb)'::regprocedure)) = 0 then
    raise exception 'reserve_funnel_add lost its limit per address';
  end if;
  if has_function_privilege('anon', 'public._visit_word_ok(text,text)', 'execute')
     or has_table_privilege('anon', 'public.reserve_funnel', 'select')
     or has_table_privilege('authenticated', 'public.reserve_funnel', 'select') then
    raise exception 'the counts are open to a page';
  end if;
end $chk$;

insert into supabase_migrations.schema_migrations(version, name)
values ('20261227120000', 'xp25_counts') on conflict do nothing;
commit;
notify pgrst, 'reload schema';
