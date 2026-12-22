-- ============================================================================
-- Full review 2026-12-22, package db03: database fixes (20261222210200, bh22_db03)
-- Applied to staging and then production.
--
-- sql16-1 / app72-5  customer_titles carried one policy, "staff full" (for all, is_staff()), so any staff account,
--          the view-only Owner included, could give or take a member's title or helper-path step by calling the API
--          directly. Its twin customer_badges asks People's edit right since bh18. Now the same four policies:
--          "staff read" (is_staff()), "people insert" / "people update" / "people delete"
--          (_staff_mod('community', true)). customer_ig_followers, which sql16-1 also names, is NOT touched here:
--          package bh22_db10 (20261222210900, sql16-4) replaces its "staff full" policy in the same round.
-- app70-1  staff_wallet_pay_booking asked only is_staff(): a view-only account could move a rider's wallet money onto
--          a booking. Now Bookings' or Sales' edit right, as its twin staff_set_price asks (bh9 sql02-1). The undo
--          (staff_wallet_undo_pay) is left as documented: any staffer may undo a wallet payment.
-- sql05-4  staff_sport_option_add asked only is_staff(): now People's edit right (_staff_mod('customers', true)).
-- sql05-2  staff_locker_sweep voided only the wallet receipt of an uncollected reservation and left a fee paid at the
--          Sales till on a cancelled rental. Now it gives the money back as the rider's own Remove does
--          (_lk_money_back: receipt voided, till lines refunded to the account's wallet), before the cancel, and the
--          answer gains two keys: till_back (what the till lines gave to wallets) and till_left (how many freed
--          reservations still hold a paid till line: no account or a wallet that refused; staff settle those in Sales).
-- sql04-3  hub_squad_create checked the name for a duplicate with nothing behind the check. Now the check runs under
--          a lock on the name, a unique index on lower(name) backs it (made only when no duplicates exist today), and
--          a loser of the race is answered 'taken' (or 'already' / 'retry') instead of a raw error.
-- app24-3  customer_badge_request: one account could hold 11 waiting proofs of 3 MB each. Now the waiting proofs of
--          one account hold 8,000,000 characters together at most (about 6 MB of files); over that the answer is
--          'limit', which the app already says in words. The one-proof limit stays 3,000,000: the app sends a PDF
--          of up to 2 MB.
-- sql06-3  reserve_funnel_add had only the shared 20,000-an-hour budget. Now also 200 calls per address per ten
--          minutes (_ip_gate('rfnl', ...)), as community_form_log has; the shared budget stays as a backstop.
-- sql05-3  badge_weeks() gains an optional p_since date: only the weeks from that date's week on. With no argument
--          the answer is exactly as before (the website and the form pages keep working). badge_weeks() is dropped
--          and badge_weeks(date default null) made in its place, so a call with no argument still resolves.
--          The client should keep the weeks it has and pass p_since = the Sunday two weeks before this week.
-- Not changed here (see the package's report): sql05-1 (the three locker functions already ask Lockers' edit right
--          since 20261209210000), sql04-1 (_wallet_amount's 57.5 for no price is what the desk and three other
--          functions read too), sql06-5 (volunteer_me totals: the owner's call).
--
-- How: every function except badge_weeks is patched in place (pg_get_functiondef + replace, the old text asserted to
--   occur exactly once), so each keeps every earlier change, its SECURITY DEFINER, search_path and grants. Sources of
--   the patched texts: staff_wallet_pay_booking 20261103140000; staff_sport_option_add 20261110233000;
--   staff_locker_sweep 20261109233000 + 20261209210000 + 20261210000100; hub_squad_create 20261103120500;
--   customer_badge_request 20261108230000; reserve_funnel_add 20261111050000. badge_weeks is copied whole from
--   20261110235100_bh10_live_b.
-- Rollback: remove the lines marked (20261222210200) from the patched functions; put perform _lk_unpay(r.id, who)
--   back after the sweep's cancel; drop index squads_name_lower_uq; drop function badge_weeks(date) and re-create
--   badge_weeks() from 20261110235100; drop the four policies on customer_titles and re-create "staff full"
--   (for all to authenticated using ((select is_staff())) with check ((select is_staff()))).
-- Data: none changed. Idempotent.
-- ============================================================================

begin;
set local lock_timeout = '5s';

drop function if exists pg_temp._bh22db03_once(text, text, text);
create function pg_temp._bh22db03_once(src text, a text, b text) returns text
language plpgsql as $f$
declare c integer := (length(src) - length(replace(src, a, ''))) / greatest(length(a), 1);
begin
  if c <> 1 then raise exception 'bh22_db03: expected 1 of [%], found %', left(a, 90), c; end if;
  return replace(src, a, b);
end $f$;

-- ── 1. sql16-1 / app72-5: titles are written with People's edit right ───────────────────────
drop policy if exists "staff full"     on public.customer_titles;
drop policy if exists "staff read"     on public.customer_titles;
drop policy if exists "people insert"  on public.customer_titles;
drop policy if exists "people update"  on public.customer_titles;
drop policy if exists "people delete"  on public.customer_titles;
create policy "staff read"    on public.customer_titles for select to authenticated using ((select public.is_staff()));
create policy "people insert" on public.customer_titles for insert to authenticated with check ((select public._staff_mod('community', true)));
create policy "people update" on public.customer_titles for update to authenticated
  using ((select public._staff_mod('community', true))) with check ((select public._staff_mod('community', true)));
create policy "people delete" on public.customer_titles for delete to authenticated using ((select public._staff_mod('community', true)));

-- ── 2. app70-1 / sql05-4: the section's edit right, one line after the staff check ──────────────────────────────
do $gate$
declare f record; d text;
begin
  for f in select * from (values
    ('public.staff_wallet_pay_booking(text[],text)',
     $o$  if not is_staff() then raise exception 'STAFF_ONLY' using errcode = '42501'; end if;$o$,
     $g$  if not (_staff_mod('queue', true) or _staff_mod('cashier', true)) then raise exception 'STAFF_ONLY' using errcode = '42501'; end if;   -- Bookings' or Sales' edit right (bh22 app70-1) (20261222210200)$g$),
    ('public.staff_sport_option_add(text,text,text)',
     $o$  if not coalesce(is_staff(), false) then raise exception 'STAFF_ONLY' using errcode = '42501'; end if;$o$,
     $g$  if not _staff_mod('customers', true) then raise exception 'STAFF_ONLY' using errcode = '42501'; end if;   -- People's edit right (bh22 sql05-4) (20261222210200)$g$)
  ) v(fn, old, gate) loop
    d := pg_get_functiondef(f.fn::regprocedure);
    if position('(20261222210200)' in d) > 0 then raise notice '% already asks the section''s right', f.fn; continue; end if;
    d := pg_temp._bh22db03_once(d, f.old || E'\n', f.old || E'\n' || f.gate || E'\n');
    execute d;
  end loop;
end $gate$;

-- ── 3. sql05-2: the sweep gives an uncollected reservation its money back as the rider's own Remove does ─────────
do $sweep$
declare d text;
begin
  d := pg_get_functiondef('public.staff_locker_sweep(date)'::regprocedure);
  if position('(20261222210200)' in d) > 0 then raise notice 'staff_locker_sweep already gives the till lines back'; return; end if;
  d := pg_temp._bh22db03_once(d,
$a$declare r record; n int := 0; who text;
$a$,
$b$declare r record; n int := 0; who text; back numeric := 0; kept int := 0;
$b$);
  d := pg_temp._bh22db03_once(d,
$a$    update locker_rentals set status = 'cancelled', cancelled_at = now(), cancelled_by = who, cancel_reason = 'not collected'
     where id = r.id;
    perform _lk_unpay(r.id, who);
$a$,
$b$    /* its money back first, as customer_locker_drop gives it: its receipt voided (the wallet's part back) and its
       till lines paid at the desk refunded to the account's wallet; before, only the receipt was voided and desk
       cash stayed on a cancelled rental that staff_locker_refund refuses (bh22 sql05-2) (20261222210200) */
    back := back + coalesce(_lk_money_back(r.id, who, 'not collected'), 0);
    update locker_rentals set status = 'cancelled', cancelled_at = now(), cancelled_by = who, cancel_reason = 'not collected'
     where id = r.id;
    -- a till line still paid (no account, or a wallet that refused it): counted, for staff to settle in Sales
    if exists (select 1 from locker_rentals x join cashier_sales c on c.id = any(x.till_lines)
                where x.id = r.id and c.pay = 'paid' and c.voided_at is null and c.refunded_at is null) then
      kept := kept + 1;
    end if;
$b$);
  d := pg_temp._bh22db03_once(d,
$a$  return jsonb_build_object('ok', true, 'freed', n,
$a$,
$b$  return jsonb_build_object('ok', true, 'freed', n, 'till_back', round(back, 2), 'till_left', kept,
$b$);
  execute d;
end $sweep$;

-- ── 4. sql04-3: a squad's name is taken once ─────────────────────────────────────────────────────────────────────
do $ix$
begin
  if exists (select 1 from public.squads group by lower(name) having count(*) > 1) then
    raise notice 'bh22_db03: squads hold duplicate names today: squads_name_lower_uq is NOT made (the lock in hub_squad_create still stops new ones)';
  else
    create unique index if not exists squads_name_lower_uq on public.squads (lower(name));
  end if;
end $ix$;

do $squad$
declare d text;
begin
  d := pg_get_functiondef('public.hub_squad_create(text,text,text)'::regprocedure);
  if position('(20261222210200)' in d) > 0 then raise notice 'hub_squad_create already locks the name'; return; end if;
  d := pg_temp._bh22db03_once(d,
$a$  if exists (select 1 from squads s where lower(s.name) = lower(v_name)) then return jsonb_build_object('ok', false, 'error', 'taken'); end if;
$a$,
$b$  -- one maker per name at a time: two calls with the same name both passed the check below (bh22 sql04-3) (20261222210200)
  perform pg_advisory_xact_lock(hashtextextended('squad_name:' || lower(v_name), 0));
  if exists (select 1 from squads s where lower(s.name) = lower(v_name)) then return jsonb_build_object('ok', false, 'error', 'taken'); end if;
$b$);
  d := pg_temp._bh22db03_once(d,
$a$  insert into squads (name, code, created_by) values (v_name, v_code, p_id) returning id into v_id;
  insert into squad_members (customer_id, squad_id) values (p_id, v_id);
$a$,
$b$  begin
    insert into squads (name, code, created_by) values (v_name, v_code, p_id) returning id into v_id;
    insert into squad_members (customer_id, squad_id) values (p_id, v_id);
  exception when unique_violation then
    -- the loser of a race is answered as the checks above answer, not with a raw error
    get stacked diagnostics v_code = constraint_name;
    return jsonb_build_object('ok', false, 'error',
      case when v_code = 'squads_name_lower_uq' then 'taken' when v_code like 'squad_members%' then 'already' else 'retry' end);
  end;
$b$);
  execute d;
end $squad$;

-- ── 5. app24-3: the waiting proofs of one account, together ──────────────────────────────────────────────────────
do $bdr$
declare d text;
begin
  d := pg_get_functiondef('public.customer_badge_request(text,text,text,text,text,text)'::regprocedure);
  if position('(20261222210200)' in d) > 0 then raise notice 'customer_badge_request already caps the proofs together'; return; end if;
  d := pg_temp._bh22db03_once(d,
$a$  insert into badge_requests (customer_id, badge_id, comment, proof, proof_kind, proof_name)
$a$,
$b$  -- all the proofs one account has waiting: 8,000,000 characters together (bh22 app24-3) (20261222210200)
  if v_p is not null and octet_length(v_p) + coalesce((select sum(octet_length(br.proof)) from badge_requests br
        where br.customer_id = p_id and br.status = 'pending' and br.badge_id <> v_b.id and br.proof is not null), 0) > 8000000 then
    return jsonb_build_object('ok', false, 'error', 'limit');
  end if;
  insert into badge_requests (customer_id, badge_id, comment, proof, proof_kind, proof_name)
$b$);
  execute d;
end $bdr$;

-- ── 6. sql06-3: the funnel's per-address gate ────────────────────────────────────────────────────────────────────
do $fnl$
declare d text;
begin
  d := pg_get_functiondef('public.reserve_funnel_add(text,text,jsonb)'::regprocedure);
  if position('(20261222210200)' in d) > 0 then raise notice 'reserve_funnel_add already has its per-address gate'; return; end if;
  d := pg_temp._bh22db03_once(d,
$a$  if (select count(*) from reserve_funnel f where f.at > now() - interval '1 hour') >= 20000 then return; end if;
$a$,
$b$  -- one address: 200 calls in ten minutes (a visit sends ten at most), so one caller cannot fill the hour (bh22 sql06-3) (20261222210200)
  if not _ip_gate('rfnl', 200, interval '10 minutes') then return; end if;
  if (select count(*) from reserve_funnel f where f.at > now() - interval '1 hour') >= 20000 then return; end if;
$b$);
  execute d;
end $fnl$;

-- ── 7. sql05-3: badge_weeks from a date on (copied from 20261110235100_bh10_live_b; only p_since is new) ─────────
drop function if exists public.badge_weeks();
create or replace function public.badge_weeks(p_since date default null)
 returns jsonb
 language sql
 stable security definer
 set search_path to 'public'
as $function$
  with today as (select (now() at time zone 'Asia/Riyadh')::date as d),
  s as (
    select id, _safe_date(session_date) as d
      from sessions
     where coalesce(status, '') <> 'deleted'
       and required_tag_id is null          -- private events are nobody else's business (20261004100000)
       and gender_only is null              -- nor is one for men only or women only, which half could never attend (20261027150000)
       and cancelled_at is null             /* nor one called off (bh10) */
  )
  select coalesce(jsonb_agg(jsonb_build_object('w', w, 'ids', ids) order by w), '[]'::jsonb)
    from (select to_char(s.d - extract(dow from s.d)::int, 'YYYY-MM-DD') as w,
                 jsonb_agg(s.id order by s.d, s.id) as ids
            from s, today
           where s.d is not null
             and s.d <= today.d + (6 - extract(dow from today.d)::int)
             /* only the weeks from p_since's week (its Sunday) on, whole weeks; none given = every week, as before
                (bh22 sql05-3) (20261222210200) */
             and (p_since is null or s.d >= p_since - extract(dow from p_since)::int)
             /* A day gone by keeps a session only if someone was checked in on it: a night staff called off
                (Cancel night cancels its bookings and closes it) or one nobody came to was not held, and no
                rider could ride it to complete the week (bh10). Today and the days ahead are listed as before. */
             and (s.d >= today.d
                  or exists (select 1 from queue_entries q where q.session_id = s.id and q.status in ('active', 'done')))
           group by 1) x
$function$;
revoke execute on function public.badge_weeks(date) from public;
grant  execute on function public.badge_weeks(date) to anon, authenticated;

-- ── checks ───────────────────────────────────────────────────────────────────────────────────────────────────────
do $chk$
declare n int;
begin
  if exists (select 1 from pg_proc p where p.oid in (
               'public.staff_wallet_pay_booking(text[],text)'::regprocedure, 'public.staff_sport_option_add(text,text,text)'::regprocedure,
               'public.staff_locker_sweep(date)'::regprocedure, 'public.hub_squad_create(text,text,text)'::regprocedure,
               'public.customer_badge_request(text,text,text,text,text,text)'::regprocedure,
               'public.reserve_funnel_add(text,text,jsonb)'::regprocedure, 'public.badge_weeks(date)'::regprocedure)
               and not (p.prosecdef and exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c like 'search_path=%'))) then
    raise exception 'bh22_db03: a function lost SECURITY DEFINER or its search_path';
  end if;
  select count(*) into n from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = 'badge_weeks';
  if n <> 1 then raise exception 'bh22_db03: % functions named badge_weeks (one expected)', n; end if;
  if not has_function_privilege('anon', 'public.badge_weeks(date)', 'execute') then raise exception 'bh22_db03: anon cannot call badge_weeks'; end if;
  if position('_lk_unpay' in pg_get_functiondef('public.staff_locker_sweep(date)'::regprocedure)) > 0
     or position('_staff_mod(''lockers'', true)' in pg_get_functiondef('public.staff_locker_sweep(date)'::regprocedure)) = 0 then
    raise exception 'bh22_db03: staff_locker_sweep is not as expected (still _lk_unpay, or the Lockers gate is gone)';
  end if;
  select count(*) into n from pg_policies where schemaname = 'public' and tablename = 'customer_titles';
  if n <> 4 or exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'customer_titles'
                        and (cmd = 'ALL' or (cmd <> 'SELECT' and coalesce(qual, '') || coalesce(with_check, '') !~ '_staff_mod'))) then
    raise exception 'bh22_db03: the policies on customer_titles are not the four expected';
  end if;
end $chk$;

-- check: select policyname, cmd, qual, with_check from pg_policies where tablename = 'customer_titles' order by 1;
-- check: select p.proname, p.prosecdef, p.proconfig, position('(20261222210200)' in pg_get_functiondef(p.oid)) > 0 as patched
--          from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('staff_wallet_pay_booking',
--          'staff_sport_option_add', 'staff_locker_sweep', 'hub_squad_create', 'customer_badge_request', 'reserve_funnel_add', 'badge_weeks');
-- check: select indexname from pg_indexes where tablename = 'squads';
-- check: select jsonb_array_length(badge_weeks()), jsonb_array_length(badge_weeks(current_date - 14));

insert into supabase_migrations.schema_migrations (version, name) values ('20261222210200', 'bh22_db03') on conflict do nothing;
commit;

-- badge_weeks changed its arguments: the API re-reads the functions
notify pgrst, 'reload schema';
