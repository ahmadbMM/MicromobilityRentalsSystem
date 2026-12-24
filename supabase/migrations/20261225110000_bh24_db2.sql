-- ============================================================================
-- 20261225110000_bh24_db2.sql   (applies to BOTH databases: staging, then production)
-- Full review 2026-12-24, package db2: the server changes the website, form and portal fix workers asked for.
-- The staging-only store / marketplace / payments items of this package are in 20261225110100_bh24_db2_staging.sql.
--
-- What and why, per finding:
-- web-app-api1-1, web-app-api1-2, web-security-3
--            The meters (_ip_gate, customer_login's 'loginip:' lock) count _client_ip(), which reads cf-connecting-ip
--            only: for a call made by the website's or a portal's Worker that is Cloudflare's own address, so every
--            rider of the site shared one meter (60 wrong passwords locked every website sign-in for 15 minutes).
--            _client_ip() now answers the header x-mm-visitor-ip (an IP by its shape) when the request's
--            x-mm-site-key is a key this database knows: its SHA-256 is a row of the new table public.site_keys
--            (no client access at all). With no row, or a wrong key, nothing changes. THE KEY IS NOT IN THIS FILE
--            (the repo is public): after applying, the lead stores each Worker's key once, see "After applying".
-- portals-4  volunteer_opportunities() answers anyone holding the public anon key. New
--            volunteer_opportunities(p_id, p_token): the same list behind the account's token (VOL_TOKEN, 42501).
--            The no-argument one is NOT closed here, because the Worker live today calls it: see "After applying".
-- web-app-api1-10  New customer_rating_bf(p_id, p_token, p_entry_id, p_bf): the restaurant's answers are put beside
--            the ride's under the row lock (the website merged them from an earlier read and wrote the whole back).
-- web-app-api2-1  promo_lookup answered 'invalid' when its meter was full: it answers reason 'busy'.
-- web-components15-2  results_search / _rr_find take an optional p_rids bigint[] (null or empty: every race), applied
--            BEFORE the row cap and the 'more' flag, so a search inside the chosen races is not cut by other races.
-- form-petromin-3-2  _name_parts_ok called a one-character word an initial: a one-character word written in Han,
--            kana or Hangul is a whole name part (a Chinese surname). Shared by every name check (accounts, riders,
--            emergency contacts): the rule changes everywhere, for those scripts only.
-- web-lib0-1  customer_set_about judged the profession and company again when the rider had not touched them: a value
--            equal to the one on file (after the same whitespace tidy) is no longer judged.
-- web-lib16-3  xp_kind_ratings() hard-coded 20 ratings before a kind's average shows: xp_kind_ratings(p_min integer
--            default 20), held between 5 and 1000. Still only kind, avg and enough (never the count).
-- web-components16-2, web-lib14-1  customer_survey_save kept the booking app's 11 languages and stored null for the
--            website's other five: de, id, ja, ru and zh are kept.
-- volunteers0-1  _vol_sess_name named every kind outside its list "Jeddah Corniche Circuit" (and stamped that on the
--            certificate): only the circuit's own nights (no kind, or 'jcc') take that name; any other kind takes its
--            title, then its kind's name. tyouth and t100r keep their names; rm10k is added.
-- web-perf-7  New customer_account_menu(p_id, p_token): the 17 reads of the website's account menu in one call, each
--            under the name of its own function and in the shape that function answers (a table function as an array
--            of rows, as PostgREST sends it); a read that failed is named in 'failed' and left out.
-- form-lockers-1-1  customer_locker_book sold "6 PM - 11 PM" at its price after 8 PM: refused (LOCKER_NOT_OPEN) once
--            the early time has ended. customer_locker_change refuses a change TO both then; a locker already held
--            for both keeps changing its door.
-- form-lockers-1-6  customer_locker_book took any text as a locker's name: dashes become spaces and a name that is
--            not letters and spaces is refused (name_chars, 22023), as an account's name.
-- web-lib1-1  An open Ask page never saw an edited question: _ask_public_q and _ask_live send the same stamp `rev`
--            per question (new _ask_rev: what the page prints, without open / reveal / started_at / the answer keys).
-- web-lib3-6  customer_booking_update takes an optional patch key 'addons_expected' (the list the step was computed
--            from): when the row's add-ons are no longer that list, STALE_EDIT (P0001). Without the key nothing changes.
-- web-parity-2, web-lib12-3  New session_type_places(p_session_id): each bike type's places as _type_places counts
--            them (a fleet picked bike by bike included), for the website, which cannot read the bikes.
-- web-cost-4  New session_type_counts(p_session): the bookings holding a place by bike type (n, w = waiting) and the
--            totals, counted in SQL from queue_public (so a session behind a tag stays unseen, as in the view).
-- web-app-api0-9  New my_bookings_slim(p_id, p_token): the few columns the page-load checks read, not whole rows.
--
-- How: functions that only gain a line are patched IN PLACE from the live definition (pg_get_functiondef + replace;
-- the old text must occur exactly once or the file stops; a re-run finds the new text and does nothing), so every
-- earlier patch, SECURITY DEFINER, search_path, volatility and grants are kept:
--   promo_lookup(text,text,text)                       20261107111000_sessions_review2
--   customer_set_about(text,text,text,text,text,text)  20260929110000_workplace (+ 20261210000100_bh9_r2)
--   customer_survey_save(...)                          20261208100000_surveys
--   customer_locker_book(...), customer_locker_change(...)   20261110150000_online_payments / 20261110235200_bh10_payments
--                                                      and their later live / staging texts (the lines are in both)
--   _ask_public_q(ask_questions), _ask_live(ask_pages) 20261113010000_ask
--   customer_booking_update(text,text,text,jsonb)      20261119000200_bh18_db2
-- Rebuilt whole (text copied from, attributes kept):
--   _client_ip()                 20261005210100_audit_accounts   (plpgsql, stable, search_path public; revoked)
--   _name_parts_ok(text)         20260925190000_names_allow_periods
--   xp_kind_ratings(integer)     20261222210600_bh22_db07   (the no-argument one is dropped: one name, one function)
--   results_search(text,text,text,integer,bigint[]), _rr_find(text,boolean,boolean,integer,bigint[])
--                                20261210220000_results_rework   (the shorter signatures are dropped)
--   _vol_sess_name(text)         20261206230000_friday_ride + t100_race + triathlon_youth
-- No data is rewritten. New table: public.site_keys (empty).
--
-- After applying (the lead):
--   1. One row per Worker key (the value of its MM_SITE_KEY secret; never commit the value):
--        insert into public.site_keys (name, sha256)
--        values ('web', encode(sha256(convert_to('<MM_SITE_KEY of the website Worker>', 'UTF8')), 'hex'))
--        on conflict (name) do update set sha256 = excluded.sha256;
--      The portals count per visitor only once their Workers send x-mm-visitor-ip + x-mm-site-key as well.
--   2. Once the volunteers Worker that calls volunteer_opportunities(p_id, p_token) is live (and 10 minutes passed):
--        revoke execute on function public.volunteer_opportunities() from public, anon, authenticated;
--
-- Clients (none is needed for this file to be safe; each is what turns a fix on):
--   website /api/account/rate part 'bf'  -> customer_rating_bf(p_id, p_token, p_entry_id, p_bf = {s, why, skip_bf})
--   website results search               -> p_rids = the kept race ids; ask again when a menu changes
--   website account menu                 -> customer_account_menu, per-function reads as the fallback
--   website addonChange                  -> p_patch.addons_expected = the list the step was computed from
--   website rides.ts                     -> session_type_places / session_type_counts; my_bookings_slim in the gates
--   booking app applyPromoCode           -> a 'busy' reason gets its try-again words (today it reads as invalid)
--   booking app staff Surveys            -> _svsGLabel('lang') names de, id, ja, ru, zh
--
-- Rollback idea: re-run the files named above (then their later patches); drop the new functions and site_keys.
-- Idempotent.
-- ============================================================================
begin;
set local lock_timeout = '5s';

-- An exact-text replacement in a function's live definition. Already there: nothing. Not the expected count: stop.
create or replace function pg_temp._bh24_sub(p_fn regprocedure, p_old text, p_new text, p_times int default 1)
returns void language plpgsql as $h$
declare d text := pg_get_functiondef(p_fn); n int;
begin
  if position(p_new in d) > 0 then
    raise notice 'bh24_db2: % already has: %', p_fn, left(btrim(p_new), 60);
    return;
  end if;
  n := (length(d) - length(replace(d, p_old, ''))) / length(p_old);
  if n <> p_times then
    raise exception 'bh24_db2: % holds the old text % times, expected %: %', p_fn, n, p_times, left(btrim(p_old), 90);
  end if;
  execute replace(d, p_old, p_new);
end $h$;

-- ── 1. The visitor's address behind a Worker (web-app-api1-1, web-app-api1-2, web-security-3) ─────────────────
create table if not exists public.site_keys (
  name       text primary key,
  sha256     text not null check (sha256 ~ '^[0-9a-f]{64}$'),
  created_at timestamptz not null default now()
);
comment on table public.site_keys is
  'SHA-256 of each Worker key (x-mm-site-key) whose x-mm-visitor-ip header _client_ip() believes. No client access.';
alter table public.site_keys enable row level security;
revoke all on public.site_keys from public, anon, authenticated;

create or replace function public._client_ip()
 returns text
 language plpgsql
 stable
 set search_path to 'public'
as $function$
declare h json; v text; k text;
begin
  begin h := nullif(current_setting('request.headers', true), '')::json;
  exception when others then h := null;
  end;
  -- A Worker of ours (the website, a portal) calls for its visitor: cf-connecting-ip is then Cloudflare's own
  -- address, one meter for everyone. The visitor's address it names is believed only beside a key this database
  -- knows (site_keys holds the key's SHA-256; no key stored: nothing changes) (bh24 db2, web-app-api1-1).
  begin
    v := btrim(coalesce(h->>'x-mm-visitor-ip', ''));
    k := coalesce(h->>'x-mm-site-key', '');
    if v ~ '^[0-9A-Fa-f:.]{2,45}$' and length(k) between 16 and 200
       and exists (select 1 from site_keys s where s.sha256 = encode(sha256(convert_to(k, 'UTF8')), 'hex')) then
      return left(v, 60);
    end if;
  exception when others then null;
  end;
  -- cf-connecting-ip only: Cloudflare sets it on every request and overwrites a caller's own.
  -- X-Forwarded-For is the caller's to write - a new value each request was a new meter - so a
  -- request without the header shares the one '?' meter (20261005210100).
  return left(coalesce(nullif(btrim(h->>'cf-connecting-ip'), ''), '?'), 60);
end $function$;
revoke all on function public._client_ip() from public, anon, authenticated;

-- ── 2. portals-4: the volunteer list behind the account's token ────────────────────────────────────────────────
create or replace function public.volunteer_opportunities(p_id text, p_token text)
 returns jsonb
 language plpgsql
 stable security definer
 set search_path to 'public'
as $function$
begin
  if p_id is null or p_token is null or not _cust_token_ok(p_id, p_token) then
    raise exception 'VOL_TOKEN' using errcode = '42501';
  end if;
  return public.volunteer_opportunities();   -- the one list, whatever is patched into it later
end $function$;
revoke all on function public.volunteer_opportunities(text, text) from public;
grant execute on function public.volunteer_opportunities(text, text) to anon, authenticated;

-- ── 3. web-app-api1-10: the restaurant's answers, merged under the row lock ────────────────────────────────────
create or replace function public.customer_rating_bf(p_id text, p_token text, p_entry_id text, p_bf jsonb)
 returns boolean
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
/* A Saturday ride's rating whose restaurant is still to ask (form 'social', no s.breakfast, no skip_bf) takes the
   restaurant's scores and reasons beside the ride's, or skip_bf. Keys the rating already holds are never replaced.
   Cleaned as customer_booking_update cleans rating_detail. False: not signed in, not their booking, or nothing open. */
declare q queue_entries%rowtype; d jsonb; s jsonb; w jsonb; skip boolean;
begin
  if p_id is null or p_token is null or not _cust_token_ok(p_id, p_token) then return false; end if;
  if p_bf is null or jsonb_typeof(p_bf) <> 'object' then return false; end if;
  select * into q from queue_entries x where x.id = p_entry_id and x.customer_id = p_id for update;
  if not found then return false; end if;
  d := q.rating_detail;
  if d is null or jsonb_typeof(d) <> 'object' or (d->>'form') is distinct from 'social'
     or jsonb_typeof(d->'s') is distinct from 'object'
     or coalesce(jsonb_typeof(d->'s'->'breakfast'), 'null') <> 'null'
     or (d->>'skip_bf') = 'true' then
    return false;
  end if;
  skip := (p_bf->>'skip_bf') = 'true';
  if skip then
    update queue_entries x set rating_detail = d || jsonb_build_object('skip_bf', true) where x.id = q.id;
    return true;
  end if;
  select coalesce(jsonb_object_agg(k, v::int), '{}'::jsonb) into s
    from (select k, v from jsonb_each_text(case when jsonb_typeof(p_bf->'s') = 'object' then p_bf->'s' else '{}'::jsonb end) e(k, v)
           where k ~ '^[a-z_]{1,24}$' and not (d->'s') ? k
             and (case when v ~ '^[0-9]{1,2}$' then v::int end) between 1 and 10
           limit 20) s1;
  if not s ? 'breakfast' then return false; end if;
  select coalesce(jsonb_object_agg(k, left(btrim(v), 300)), '{}'::jsonb) into w
    from (select k, v from jsonb_each_text(case when jsonb_typeof(p_bf->'why') = 'object' then p_bf->'why' else '{}'::jsonb end) e(k, v)
           where k ~ '^[a-z_]{1,24}$' and btrim(v) <> '' and s ? k
           limit 20) w1;
  update queue_entries x
     set rating_detail = d || jsonb_build_object(
           's', (d->'s') || s,
           'why', (case when jsonb_typeof(d->'why') = 'object' then d->'why' else '{}'::jsonb end) || w)
   where x.id = q.id;
  return true;
end $function$;
revoke all on function public.customer_rating_bf(text, text, text, jsonb) from public;
grant execute on function public.customer_rating_bf(text, text, text, jsonb) to anon, authenticated;

-- ── 4. web-app-api2-1: a full meter is 'busy', not an invalid code ─────────────────────────────────────────────
select pg_temp._bh24_sub('public.promo_lookup(text,text,text)',
$o$  if not _ip_gate('promo', 60, interval '10 minutes') then return jsonb_build_object('ok', false, 'reason', 'invalid'); end if;$o$,
$n$  if not _ip_gate('promo', 60, interval '10 minutes') then return jsonb_build_object('ok', false, 'reason', 'busy'); end if;  -- (bh24 db2, web-app-api2-1)$n$);

-- ── 5. web-components15-2: the finisher search inside the chosen races ─────────────────────────────────────────
drop function if exists public._rr_find(text, boolean, boolean, integer);
create or replace function public._rr_find(p_q text, p_all boolean, p_member boolean, p_lim integer, p_rids bigint[] default null)
 returns table (rid bigint, id text, k text, pos integer, b text, n text, t text, kn text, kn_ar text, o bigint)
 language sql
 stable
 set search_path to 'public'
as $function$
  with q as (select _rr_fold(left(coalesce(p_q, ''), 60)) f, btrim(left(coalesce(p_q, ''), 12)) bib),
       pats as (select array(select '%' || w || '%' from unnest(string_to_array((select f from q), ' ')) w where w <> '') a),
       ok as (select r.id, r.event_date from race_results r
               where (p_all or (r.status = 'published' and (not r.members_only or p_member)))
                 -- only the races asked for, before the cap (null or empty: every race) (bh24 db2, web-components15-2)
                 and (coalesce(cardinality(p_rids), 0) = 0 or r.id = any(p_rids[1:500]))),
       h as (
         select i.rid, i.id, i.k, i.pos, i.b, i.n, i.t, i.ts, i.f, i.kn, i.kn_ar
           from race_result_idx i, q, pats
          where (char_length(q.f) >= 2 or q.bib ~ '^[0-9]+$') and (i.b = q.bib or i.f like all (pats.a))
         union all
         select t.rid, t.id, t.k, t.pos, t.b, t."row"->>'n', coalesce(t."row"->>'t', ''), t.ts, t.f, null, null
           from race_result_rows t, q, pats
          where (char_length(q.f) >= 2 or q.bib ~ '^[0-9]+$') and (t.b = q.bib or t.f like all (pats.a)))
  select h.rid, h.id, h.k, h.pos, h.b, h.n, h.t, h.kn, h.kn_ar,
         row_number() over (order by (h.b = q.bib) desc, (h.f = q.f) desc, (h.f like q.f || '%') desc,
                                     ok.event_date desc nulls last, h.rid desc, h.ts nulls last, h.id) o
    from h join ok on ok.id = h.rid, q
   order by o
   limit greatest(1, least(coalesce(p_lim, 50), 201));
$function$;
revoke all on function public._rr_find(text, boolean, boolean, integer, bigint[]) from public, anon, authenticated;

drop function if exists public.results_search(text, text, text, integer);
create or replace function public.results_search(p_id text default null, p_token text default null, p_q text default '',
  p_limit integer default 40, p_rids bigint[] default null)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v jsonb := _rr_viewer(p_id, p_token); v_lim integer := greatest(1, least(coalesce(p_limit, 40), 100)); v_rows jsonb; v_n integer;
begin
  if v->>'id' is null then return jsonb_build_object('ok', false, 'error', 'signin'); end if;
  select count(*), coalesce(jsonb_agg(jsonb_build_object('rid', h.rid, 'title', r.title, 'title_ar', r.title_ar, 'event', r.event,
             'event_ar', r.event_ar, 'date', r.event_date, 'row', h.id, 'k', h.k,
             'kn', coalesce(h.kn, case when h.kn is null and _rr_big(r.detail) is not null then _rr_contest(r.detail, h.k)->>'name' end),
             'kn_ar', coalesce(h.kn_ar, case when h.kn is null and _rr_big(r.detail) is not null then _rr_contest(r.detail, h.k)->>'name_ar' end),
             'pos', h.pos, 'b', h.b, 'n', h.n, 't', h.t) order by h.o) filter (where h.o <= v_lim), '[]'::jsonb)
    into v_n, v_rows
    from _rr_find(p_q, false, (v->>'member')::boolean, v_lim + 1, p_rids) h join race_results r on r.id = h.rid;
  return jsonb_build_object('ok', true, 'rows', v_rows, 'more', v_n > v_lim);
end $$;
revoke all on function public.results_search(text, text, text, integer, bigint[]) from public;
grant execute on function public.results_search(text, text, text, integer, bigint[]) to anon, authenticated;

-- ── 6. form-petromin-3-2: a one-character Han, kana or Hangul word is a name part, not an initial ──────────────
create or replace function public._name_parts_ok(v text)
 returns boolean
 language sql
 immutable
 set search_path to 'public', 'pg_temp'
as $function$
  select not exists (
    select 1 from regexp_split_to_table(btrim(coalesce(v, '')), '[\s.]+') w
     where w <> '' and char_length(w) < 2
       and w !~ '[\u3040-\u30FF\u3400-\u4DBF\u4E00-\u9FFF\uF900-\uFAFF\uAC00-\uD7AF]')   -- (bh24 db2, form-petromin-3-2)
$function$;

-- ── 7. web-lib0-1: an answer on file, sent back untouched, is not judged again ─────────────────────────────────
select pg_temp._bh24_sub('public.customer_set_about(text,text,text,text,text,text)',
$o$  if v_prof is not null and (length(v_prof) < 2$o$,
$n$  if v_prof is not null
     and v_prof is distinct from (select nullif(regexp_replace(btrim(coalesce(c.profession, '')), '\s+', ' ', 'g'), '')
                                    from customers c where c.id = p_id)   -- the one on file: not judged again (bh24 db2, web-lib0-1)
     and (length(v_prof) < 2$n$);
select pg_temp._bh24_sub('public.customer_set_about(text,text,text,text,text,text)',
$o$  if v_wp is not null and (length(v_wp) < 2$o$,
$n$  if v_wp is not null
     and v_wp is distinct from (select nullif(regexp_replace(btrim(coalesce(c.workplace, '')), '\s+', ' ', 'g'), '')
                                  from customers c where c.id = p_id)   -- (bh24 db2, web-lib0-1)
     and (length(v_wp) < 2$n$);

-- ── 8. web-lib16-3: staff's "fewest ratings" setting ──────────────────────────────────────────────────────────
drop function if exists public.xp_kind_ratings();
create or replace function public.xp_kind_ratings(p_min integer default 20)
 returns jsonb
 language sql
 stable
 security definer
 set search_path to 'public'
as $function$
  with kinds(kind) as (
    select unnest(array['jcc', 'saturday', 'wed', 'petromin', 'swim', 'workshop', 'snd96', 'event', 'runher', 'vlap', 'arena',
                        'defe5k', 'rm10k', 'blood', 'yoga', 'farm', 'ktri', 't100r', 'paint', 'testride', 'fri'])  /* rm10k: 20261224200000_riyadh_buildup_race added it to the live function; kept here (review 2026-12-24) */
  ), r as (
    select case when s.ride_kind = 'snd96' then 'snd96'
                when coalesce(s.event_kind, '') <> 'community' then 'jcc'
                when s.ride_kind in ('wed', 'petromin', 'swim', 'workshop', 'event', 'runher', 'vlap', 'arena', 'defe5k', 'rm10k', 'blood',
                                     'yoga', 'farm', 'ktri', 't100r', 'paint', 'testride') then s.ride_kind
                -- only the Saturday ride (and the old community rows with no kind) is the Saturday ride: any other
                -- kind keeps its own name, so the Friday Ride, the Triathlon Youth Session, the KAUST transport or a
                -- kind added later never count as Saturday's rating (bh22 db07, sql13-1)
                when coalesce(s.ride_kind, 'saturday') = 'saturday' then 'saturday'
                else s.ride_kind end as kind,
           e.rating_exp::numeric / 2 as stars
      from queue_entries e
      join sessions s on s.id = e.session_id
     where e.status = 'done'
       and e.rating_exp between 1 and 10
       and e.session_date >= to_char((now() at time zone 'Asia/Riyadh')::date - 730, 'YYYY-MM-DD')
  ), a as (
    select r.kind, count(*) as n, round(avg(r.stars), 1) as avg from r group by r.kind
  ), m as (
    -- the fewest ratings before an average shows: staff's setting, 5 to 1000, 20 when none is sent (bh24 db2, web-lib16-3)
    select greatest(5, least(1000, coalesce(p_min, 20))) as n
  )
  select jsonb_agg(jsonb_build_object(
           'kind', k.kind,
           'avg', case when coalesce(a.n, 0) >= m.n then a.avg::numeric(2, 1) end,
           'enough', coalesce(a.n, 0) >= m.n) order by k.kind)
    from kinds k cross join m left join a on a.kind = k.kind
$function$;
revoke all on function public.xp_kind_ratings(integer) from public;
grant execute on function public.xp_kind_ratings(integer) to anon, authenticated;

-- ── 9. web-components16-2, web-lib14-1: the website's other five languages ─────────────────────────────────────
select pg_temp._bh24_sub('public.customer_survey_save(text,text,bigint,jsonb,boolean,text,integer,text)',
$o$'hi', 'tl', 'ne', 'bn', 'ms')$o$,
$n$'hi', 'tl', 'ne', 'bn', 'ms', 'de', 'id', 'ja', 'ru', 'zh')$n$);

-- ── 10. volunteers0-1: a session's name on the portal and the certificate ─────────────────────────────────────
create or replace function public._vol_sess_name(p_session text)
 returns text
 language sql
 stable security definer
 set search_path to 'public'
as $function$
  -- only the circuit's own nights (no kind, or 'jcc') are named for the circuit; any other kind, one added later
  -- among them, takes its title, then its kind's name (bh24 db2, volunteers0-1)
  select case when coalesce(s.ride_kind, '') in ('', 'jcc') then 'Jeddah Corniche Circuit'
              else coalesce(nullif(btrim(s.title), ''),
                            case s.ride_kind when 'saturday' then 'Saturday Social Ride' when 'petromin' then 'Petromin night' /* the user's pick, 2026-11-10 (20261110235400) */
                              when 'swim' then 'Triathlon Pool Session' when 'workshop' then 'T100 Triathlon Prep'
                              when 'snd96' then 'Saudi National Day 96 Ride' when 'event' then 'Event' when 'runher' then 'Run for Her'
                              when 'vlap' then 'Victory Lap' when 'arena' then 'Arena Heros Hybrid Race' when 'defe5k' then 'DEFE 5KM Run'
                              when 'yoga' then 'Hatha Yoga for Cyclists' /* 20261112120000 */
                              when 'farm' then 'Farm House Night' /* 20261114130000 */
                              when 't100r' then 'Saudi Arabia T100' /* 20261210120000 */
                              when 'ktri' then 'KAUST Triathlon' /* 20261122150000 */
                              when 'paint' then 'Tee Painting Workshop' /* 20261123150000 */
                              when 'wed' then 'Wednesday Community Ride' /* 20261125170000 */
                              when 'ktbus' then 'KAUST Triathlon Transport' /* 20261202160000 */
                              when 'fri' then 'Friday Ride' /* 20261206230000 */
                              when 'tyouth' then 'Triathlon Youth Session' /* 20261214120000 */
                              when 'rm10k' then 'Riyadh Marathon Build Up Race'
                              when 'blood' then 'MicroMobility Blood Donation' /* 20261122120000 */ end,
                            'Jeddah Corniche Circuit') end
    from sessions s where s.id = p_session
$function$;
revoke all on function public._vol_sess_name(text) from public, anon, authenticated;

-- ── 11. web-perf-7: the account menu's reads in one call ──────────────────────────────────────────────────────
create or replace function public.customer_account_menu(p_id text, p_token text)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
/* What the website's account menu reads, each under the name of its own function and in the shape that function
   answers through PostgREST (a table function: an array of rows). Each function checks the token itself as before.
   One that raised is named in 'failed' and left out, so the caller reads that one alone. Nothing here is new data. */
declare o jsonb := '{}'::jsonb; v jsonb; bad text[] := '{}';
begin
  if p_id is null or p_token is null or not _cust_token_ok(p_id, p_token) then
    return jsonb_build_object('ok', false, 'error', 'signin');
  end if;
  begin v := coalesce((select jsonb_agg(to_jsonb(x)) from customer_about(p_id, p_token) x), '[]'::jsonb); o := o || jsonb_build_object('customer_about', v);
  exception when others then bad := bad || 'customer_about'::text; end;
  begin v := coalesce((select jsonb_agg(to_jsonb(x)) from customer_emergency(p_id, p_token) x), '[]'::jsonb); o := o || jsonb_build_object('customer_emergency', v);
  exception when others then bad := bad || 'customer_emergency'::text; end;
  begin v := coalesce((select jsonb_agg(to_jsonb(x)) from customer_sport(p_id, p_token) x), '[]'::jsonb); o := o || jsonb_build_object('customer_sport', v);
  exception when others then bad := bad || 'customer_sport'::text; end;
  begin v := coalesce((select jsonb_agg(to_jsonb(x)) from customer_shirt(p_id, p_token) x), '[]'::jsonb); o := o || jsonb_build_object('customer_shirt', v);
  exception when others then bad := bad || 'customer_shirt'::text; end;
  begin v := coalesce((select jsonb_agg(to_jsonb(x)) from customer_cake(p_id, p_token) x), '[]'::jsonb); o := o || jsonb_build_object('customer_cake', v);
  exception when others then bad := bad || 'customer_cake'::text; end;
  begin v := customer_wallet(p_id, p_token); o := o || jsonb_build_object('customer_wallet', v);
  exception when others then bad := bad || 'customer_wallet'::text; end;
  begin v := customer_referral(p_id, p_token, true); o := o || jsonb_build_object('customer_referral', v);
  exception when others then bad := bad || 'customer_referral'::text; end;
  begin v := ambassador_mine(p_id, p_token); o := o || jsonb_build_object('ambassador_mine', v);
  exception when others then bad := bad || 'ambassador_mine'::text; end;
  begin v := volunteer_me(p_id, p_token); o := o || jsonb_build_object('volunteer_me', v);
  exception when others then bad := bad || 'volunteer_me'::text; end;
  begin v := customer_purchases(p_id, p_token); o := o || jsonb_build_object('customer_purchases', v);
  exception when others then bad := bad || 'customer_purchases'::text; end;
  begin v := customer_workshop_jobs(p_id, p_token); o := o || jsonb_build_object('customer_workshop_jobs', v);
  exception when others then bad := bad || 'customer_workshop_jobs'::text; end;
  begin v := company_challenge_mine(p_id, p_token); o := o || jsonb_build_object('company_challenge_mine', v);
  exception when others then bad := bad || 'company_challenge_mine'::text; end;
  begin v := calendar_link(p_id, p_token, null, 'peek'); o := o || jsonb_build_object('calendar_link', v);
  exception when others then bad := bad || 'calendar_link'::text; end;
  begin v := customer_deletion_request(p_id, p_token, null); o := o || jsonb_build_object('customer_deletion_request', v);
  exception when others then bad := bad || 'customer_deletion_request'::text; end;
  begin v := customer_consents(p_id, p_token, null, null); o := o || jsonb_build_object('customer_consents', v);
  exception when others then bad := bad || 'customer_consents'::text; end;
  begin v := customer_updates_unread(p_id, p_token); o := o || jsonb_build_object('customer_updates_unread', v);
  exception when others then bad := bad || 'customer_updates_unread'::text; end;
  begin v := learn_ladder(p_id, p_token); o := o || jsonb_build_object('learn_ladder', v);
  exception when others then bad := bad || 'learn_ladder'::text; end;
  return jsonb_build_object('ok', true, 'data', o, 'failed', to_jsonb(bad));
end $function$;
revoke all on function public.customer_account_menu(text, text) from public;
grant execute on function public.customer_account_menu(text, text) to anon, authenticated;

-- ── 12. form-lockers-1-1, form-lockers-1-6: both times after 8 PM, and the name on a locker ───────────────────
select pg_temp._bh24_sub('public.customer_locker_book(text,text,date,text,text[],text,text[])',
$o$  if ev.session_id is null or not _lk_period_ok(ev.kind, p_period) or _lk_ended(p_day, p_period) then$o$,
$n$  if ev.session_id is null or not _lk_period_ok(ev.kind, p_period) or _lk_ended(p_day, p_period)
     -- both times are sold only while the early one is still to come (bh24 db2, form-lockers-1-1)
     or (p_period = 'both' and _lk_ended(p_day, 'early')) then$n$);
select pg_temp._bh24_sub('public.customer_locker_book(text,text,date,text,text[],text,text[])',
$o$left(nullif(btrim(regexp_replace(coalesce(p_names[u.o::int], ''), '\s+', ' ', 'g')), ''), 60) as nm$o$,
$n$left(nullif(btrim(regexp_replace(translate(coalesce(p_names[u.o::int], ''), '-‐‑‒–—―', '       '), '\s+', ' ', 'g')), ''), 60) as nm$n$);
select pg_temp._bh24_sub('public.customer_locker_book(text,text,date,text,text[],text,text[])',
$o$  n := coalesce(array_length(codes, 1), 0);$o$,
$n$  n := coalesce(array_length(codes, 1), 0);
  -- a locker's name is letters and spaces, as an account's; a dash was made a space above (bh24 db2, form-lockers-1-6)
  if exists (select 1 from unnest(names) x(v) where x.v is not null and not _name_chars_ok(x.v)) then
    raise exception 'name_chars' using errcode = '22023';
  end if;$n$);
select pg_temp._bh24_sub('public.customer_locker_change(text,text,uuid,text,text)',
$o$  if not _lk_period_ok(k, p_period) or _lk_ended(r.day, p_period) then raise exception 'LOCKER_NOT_OPEN' using errcode = 'P0001'; end if;$o$,
$n$  if not _lk_period_ok(k, p_period) or _lk_ended(r.day, p_period) then raise exception 'LOCKER_NOT_OPEN' using errcode = 'P0001'; end if;
  -- a change TO both times only while the early one is still to come; a locker already held for both keeps
  -- changing its door (bh24 db2, form-lockers-1-1)
  if p_period = 'both' and r.period is distinct from 'both' and _lk_ended(r.day, 'early') then
    raise exception 'LOCKER_NOT_OPEN' using errcode = 'P0001';
  end if;$n$);

-- ── 13. web-lib1-1: a stamp per question, the same on the page and in the poll ────────────────────────────────
create or replace function public._ask_rev(q public.ask_questions)
 returns text
 language sql
 stable
 set search_path to 'public'
as $function$
  -- what the page prints of a question; never open / reveal / started_at nor the answer keys, so a reveal keeps it
  select md5(jsonb_build_array(q.pos, q.kind, q.title_en, q.title_ar, q.help_en, q.help_ar, q.image, q.look,
                               q.config - 'correct' - 'accept', q.moderated, q.results)::text)
$function$;
revoke all on function public._ask_rev(public.ask_questions) from public, anon, authenticated;

select pg_temp._bh24_sub('public._ask_public_q(public.ask_questions)',
$o$'open', q.open, 'reveal', q.reveal, 'started_at', q.started_at)$o$,
$n$'open', q.open, 'reveal', q.reveal, 'started_at', q.started_at, 'rev', _ask_rev(q))$n$);
select pg_temp._bh24_sub('public._ask_live(public.ask_pages)',
$o$'open', q.open, 'reveal', q.reveal, 'started_at', q.started_at)$o$,
$n$'open', q.open, 'reveal', q.reveal, 'started_at', q.started_at, 'rev', _ask_rev(q))$n$);

-- ── 14. web-lib3-6: an add-on step computed from a list that is no longer the row's ───────────────────────────
select pg_temp._bh24_sub('public.customer_booking_update(text,text,text,jsonb)',
$o$  if _p ? 'addons' and q.status in ('waiting','waitlist','active') and coalesce(_new_status,'') <> 'cancelled' then
    _addons := nullif(_p->>'addons','');$o$,
$n$  /* an add-on step computed from a list that is no longer the row's (two tabs, two devices) is refused: the row is
     locked since it was read above. Only a caller that sends addons_expected is checked (bh24 db2, web-lib3-6). */
  if _p ? 'addons' and _p ? 'addons_expected'
     and _addon_map(nullif(_p->>'addons_expected', '')) is distinct from _addon_map(q.addons) then
    raise exception 'STALE_EDIT' using errcode = 'P0001';
  end if;
  if _p ? 'addons' and q.status in ('waiting','waitlist','active') and coalesce(_new_status,'') <> 'cancelled' then
    _addons := nullif(_p->>'addons','');$n$);

-- ── 15. web-parity-2, web-lib12-3, web-cost-4: a session's places and bookings by bike type ───────────────────
create or replace function public.session_type_places(p_session_id text)
 returns jsonb
 language sql
 stable security definer
 set search_path to 'public'
as $function$
  -- {type: places} for the types the session counts (_type_places: a number, sizes summed, or the bikes picked);
  -- a type it does not count is left out. A session behind a tag answers nothing, as queue_public shows none of it.
  select coalesce((
    select jsonb_object_agg(t.ty, t.n)
      from (select ty, _type_places(p_session_id, ty) as n
              from unnest(array['Hybrid', 'Mountain', 'Road', 'Kids', 'Road Carbon', 'Gravel']) ty) t
     where t.n is not null
       and exists (select 1 from sessions s where s.id = p_session_id
                    and not (coalesce(s.ride_kind, '') = 'fri' or s.required_tag_id is not null))), '{}'::jsonb)
$function$;
revoke all on function public.session_type_places(text) from public;
grant execute on function public.session_type_places(text) to anon, authenticated;

create or replace function public.session_type_counts(p_session text)
 returns jsonb
 language sql
 stable security definer
 set search_path to 'public'
as $function$
  -- what the website counted from one row per booking (queue_public: the same rows, so nothing new is told):
  -- by = {type: {n, w}} for the bookings holding a place of a bike type (w of them waiting), taken = all but
  -- own-bike rows, taken_all = own-bike rows too
  select jsonb_build_object(
    'by', coalesce((select jsonb_object_agg(g.ty, jsonb_build_object('n', g.n, 'w', g.w))
                      from (select q.type_preference as ty, count(*) as n, count(*) filter (where q.status = 'waitlist') as w
                              from queue_public q
                             where q.session_id = p_session and q.status not in ('cancelled', 'removed', 'noshow')
                               and coalesce(q.type_preference, '') not in ('', 'Any', 'Own')
                             group by q.type_preference) g), '{}'::jsonb),
    'taken', (select count(*) from queue_public q
               where q.session_id = p_session and q.status not in ('cancelled', 'removed', 'noshow')
                 and coalesce(q.type_preference, '') <> 'Own'),
    'taken_all', (select count(*) from queue_public q
                   where q.session_id = p_session and q.status not in ('cancelled', 'removed', 'noshow')))
$function$;
revoke all on function public.session_type_counts(text) from public;
grant execute on function public.session_type_counts(text) to anon, authenticated;

-- ── 16. web-app-api0-9: the page-load checks' few columns ─────────────────────────────────────────────────────
create or replace function public.my_bookings_slim(p_id text, p_token text)
 returns jsonb
 language plpgsql
 stable security definer
 set search_path to 'public'
as $function$
/* The account's bookings as my_bookings lists them (customer_id = p_id), with only what the website's page-load
   checks read. Every key is always there (null when empty), as in a whole row. */
begin
  if p_id is null or p_token is null or not _cust_token_ok(p_id, p_token) then return '[]'::jsonb; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
             'id', j->'id', 'customer_id', j->'customer_id', 'session_id', j->'session_id',
             'session_date', j->'session_date', 'session_day', j->'session_day', 'status', j->'status',
             'type_preference', j->'type_preference', 'donated_at', j->'donated_at', 'blood_club', j->'blood_club',
             'created_at', j->'created_at'))
      from (select to_jsonb(q) as j from queue_entries q where q.customer_id = p_id) x), '[]'::jsonb);
end $function$;
revoke all on function public.my_bookings_slim(text, text) from public;
grant execute on function public.my_bookings_slim(text, text) to anon, authenticated;

-- ── Checks ────────────────────────────────────────────────────────────────────────────────────────────────────
do $chk$
declare r record; f text;
begin
  for r in select * from (values
      ('public.volunteer_opportunities(text,text)', 'VOL_TOKEN'),
      ('public.customer_rating_bf(text,text,text,jsonb)', 'skip_bf'),
      ('public.promo_lookup(text,text,text)', '''busy'''),
      ('public.results_search(text,text,text,integer,bigint[])', 'p_rids'),
      ('public.customer_set_about(text,text,text,text,text,text)', 'web-lib0-1'),
      ('public.xp_kind_ratings(integer)', 'p_min'),
      ('public.customer_survey_save(text,text,bigint,jsonb,boolean,text,integer,text)', '''zh'''),
      ('public._vol_sess_name(text)', 'volunteers0-1'),
      ('public.customer_account_menu(text,text)', 'learn_ladder'),
      ('public.customer_locker_book(text,text,date,text,text[],text,text[])', 'form-lockers-1-6'),
      ('public.customer_locker_change(text,text,uuid,text,text)', 'form-lockers-1-1'),
      ('public._ask_live(public.ask_pages)', '_ask_rev(q)'),
      ('public.customer_booking_update(text,text,text,jsonb)', 'addons_expected'),
      ('public.session_type_places(text)', '_type_places'),
      ('public.session_type_counts(text)', 'queue_public'),
      ('public.my_bookings_slim(text,text)', 'blood_club')) v(fn, mark) loop
    if not exists (select 1 from pg_proc p where p.oid = r.fn::regprocedure and p.prosecdef
                     and exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c like 'search_path=%')) then
      raise exception '% lost SECURITY DEFINER or its search_path', r.fn;
    end if;
    if position(r.mark in pg_get_functiondef(r.fn::regprocedure)) = 0 then
      raise exception '% does not carry this file''s change (%)', r.fn, r.mark;
    end if;
  end loop;
  -- helpers that are not definer keep their search_path
  foreach f in array array['public._client_ip()', 'public._name_parts_ok(text)',
                           'public._rr_find(text,boolean,boolean,integer,bigint[])',
                           'public._ask_public_q(public.ask_questions)', 'public._ask_rev(public.ask_questions)'] loop
    if not exists (select 1 from pg_proc p where p.oid = f::regprocedure
                     and exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c like 'search_path=%')) then
      raise exception '% lost its search_path', f;
    end if;
  end loop;
  if position('_ask_rev(q)' in pg_get_functiondef('public._ask_public_q(public.ask_questions)'::regprocedure)) = 0 then
    raise exception '_ask_public_q does not send rev';
  end if;
  -- one name, one function
  if (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
       where n.nspname = 'public' and p.proname in ('xp_kind_ratings', 'results_search', '_rr_find')) <> 3 then
    raise exception 'xp_kind_ratings, results_search or _rr_find has more than one signature';
  end if;
  -- internal ones are not the public's; the table is nobody's
  foreach f in array array['public._client_ip()', 'public._rr_find(text,boolean,boolean,integer,bigint[])',
                           'public._vol_sess_name(text)', 'public._ask_rev(public.ask_questions)'] loop
    if has_function_privilege('anon', f, 'execute') or has_function_privilege('authenticated', f, 'execute') then
      raise exception 'a client role may run %', f;
    end if;
  end loop;
  if has_table_privilege('anon', 'public.site_keys', 'select') or has_table_privilege('authenticated', 'public.site_keys', 'select') then
    raise exception 'site_keys is readable by a client role';
  end if;
  foreach f in array array['public.volunteer_opportunities(text,text)', 'public.customer_rating_bf(text,text,text,jsonb)',
                           'public.results_search(text,text,text,integer,bigint[])', 'public.xp_kind_ratings(integer)',
                           'public.customer_account_menu(text,text)', 'public.session_type_places(text)',
                           'public.session_type_counts(text)', 'public.my_bookings_slim(text,text)',
                           'public.promo_lookup(text,text,text)'] loop
    if not has_function_privilege('anon', f, 'execute') then raise exception 'anon cannot run %', f; end if;
  end loop;
end $chk$;

insert into supabase_migrations.schema_migrations (version, name)
values ('20261225110000', 'bh24_db2')
on conflict do nothing;

commit;

-- review 2026-12-24: a function was added or changed its arguments: the API re-reads the functions
notify pgrst, 'reload schema';

-- check: select position('''busy''' in pg_get_functiondef('public.promo_lookup(text,text,text)'::regprocedure)) > 0 as promo_busy,
--               to_regprocedure('public.xp_kind_ratings()') is null as one_xp,
--               to_regprocedure('public.volunteer_opportunities(text,text)') is not null as vol_token,
--               public._name_parts_ok('王 小明') as han_name, not public._name_parts_ok('A Rahman') as initial_refused,
--               (select count(*) from public.site_keys) as site_keys,
--               (select version from supabase_migrations.schema_migrations where version = '20261225110000') as ledger;
