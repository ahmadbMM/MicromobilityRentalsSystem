-- ============================================================================
-- 20261210000100_bh9_r2: database fixes from the 2026-12-09 bug hunt, round two (package r2db): the findings round one
-- could only fix on the client. Applied to staging, then production, AFTER 20261209210000_bh9_db1,
-- 20261209220000_bh9_db2 and 20261209230000_bh9_db3 (it patches text those files write).
--
-- app29-1   Deleting a survey wiped its riders' answers (survey_responses cascades; the "refused while it holds answers"
--           rule was only in the browser, on a list read up to a minute old). New BEFORE DELETE trigger on surveys
--           (_survey_keep_answers): SURVEY_HAS_ANSWERS (P0001) while any answer sheet exists. Staff clear answers on
--           purpose first with staff_survey_clear. The page already says that error as svsDelHas.
-- app12-1   staff_blood_donated / staff_blood_role asked only is_staff(): now Bookings' edit right
--           (_staff_mod('queue', true)), as staff_checkin. The page already hides the buttons without it.
-- app43-1   NOTHING here: staff_close_out, staff_bulk_return and staff_return already ask Bookings' edit right since
--           20261119000300_bh18_db3 (in place, mark (20261119000300)); _desk_return_one is internal (no client grant).
-- app46-1   staff_id_badge_edit renamed a staff account without the Team rename's checks. db2 (sql13-2) added NAME_TAKEN and
--           the team-list move through _staff_rename_acct; this adds the name rule staff_team_set_info has (letters and
--           spaces, 2 to 40: BAD_NAME, 22023): in staff_id_badge_edit before the 40-letter cut, and in _staff_rename_acct
--           itself, so staff_id_badge_link (a card's name given to an account) keeps it too. Only a CHANGED name is held to it.
-- app24-1   staff_locker_sweep ("End of night") freed and refunded tonight's reservations whose time had not ended yet:
--           the loop now takes only rows whose period is over (_lk_ended(p_day, period)). Evenings gone: every row, as before.
-- app56-1   The service log saved a parts cost of 0 when the staffer may not see costs (the browser priced the parts).
--           New BEFORE INSERT OR UPDATE OF parts trigger on bike_service_log (_svc_parts_cost): every part's cost is set
--           from inventory.cost (2 places; null when the item is unknown or has no cost) and parts_cost recomputed from
--           them. What the browser sends for cost is ignored.
-- app62-2   staff_refund_receipt's manager limit counted MM Team lines (they charge nothing): the _mgr_ok sum now leaves
--           out pay = 'team' as it leaves out 'house'. The till's _salesRefund sizes the approval the same way (client
--           change in the same commit).
-- mod11-1   customer_survey_save: a late autosave (another tab, or one in flight when Send got there first) could turn a
--           sent sheet back to 'partial'. After the row is locked (FOR UPDATE) a sent sheet answers state 'done' to any
--           non-final save and is left as it is.
-- mod11-2   customer_survey_save: autosaves used up the hour's 60 saves and the final Send was refused ('rate'). Autosaves
--           keep the limit of 60; a Send (or an edit of a sent sheet) is refused only past 120 in the hour.
-- web-components9-1  club_rides (/club, LIMIT 6) dropped the members-only kinds after taking six rows: it now leaves out
--           'paint', 'wed', 'ktbus' and 'fri' too (the website's MEMBERS_EYES, lib/farm.ts) before the six are counted.
-- web-lib0-2  customer_set_about let a live Community member (tag_saturday) clear a profession or company/school the
--           database then asks for again: clearing one that is on file is now BAD_INPUT (22023) with detail 'profession'
--           or 'workplace' (the website and the booking app already say those in words). A member with none on file can
--           still save gender / how they heard (the forced pop-up asks for the two).
-- dbstg (PRODUCTION TOO)  staff_store_stock(uuid, int) asked only is_staff(): now also the Store's edit right
--           (_staff_mod('store', true)), as db1 (app27-1) gated staff_store_stock_move / _stock_count / staff_store_receive.
--           Its text differs per database (staging: 20261110150000; production: 20261119400000's DO block), so the gate
--           goes on the same line as the staff check, whatever the indent. NOTE: the store's own migrations re-create
--           this function from 20261110150000 if they are ever run again (store launch): re-run this block after them.
--
-- Every existing function is patched IN PLACE (pg_get_functiondef + exact-count text replace, as db1 does): the header
-- pg_get_functiondef writes keeps SECURITY DEFINER, the search_path and volatility, CREATE OR REPLACE keeps the grants,
-- and every earlier in-place patch stays. Each patch is marked (20261210000100) and skipped where the mark is already there.
-- Texts the patches were written against (newest full text + in-place patches):
--   staff_blood_donated  20261105090000_blood_volunteer_role.sql
--   staff_blood_role     20261105140000_blood_visitors.sql
--   staff_id_badge_edit, _staff_rename_acct  20261209220000_bh9_db2.sql
--   staff_locker_sweep   20261109233000_locker_round_two.sql (+ in place 20261209210000_bh9_db1)
--   staff_refund_receipt 20261004150000_outbox_idempotency.sql (+ in place 20261009163000_approvals and later)
--   customer_survey_save 20261208100000_surveys.sql (+ in place 20261209220000_bh9_db2)
--   club_rides           20261119000600_bh18_r2a.sql
--   customer_set_about   20260929110000_workplace.sql
--   staff_store_stock    20261110150000_online_payments.sql (staging) / 20261119400000_store_catalog_base.sql (production)
-- New: _survey_keep_answers() + trigger surveys_keep_answers; _svc_parts_cost() + trigger bike_service_log_parts_cost
-- (both definer, no client may run them).
--
-- Data: none changed (past service log rows keep the parts cost they were saved with).
-- Rollback: remove the lines / text marked (20261210000100) from the patched functions (pg_get_functiondef + replace);
--   drop trigger surveys_keep_answers on public.surveys; drop trigger bike_service_log_parts_cost on public.bike_service_log;
--   drop function public._survey_keep_answers(), public._svc_parts_cost(); delete the ledger row.
-- Idempotent: run twice, the second run changes nothing.
-- ============================================================================

begin;
set local lock_timeout = '5s';

-- an earlier file run in the same session may have left its own pg_temp._once (3 arguments): drop both shapes first
drop function if exists pg_temp._once(text, text, text);
drop function if exists pg_temp._once(text, text, text, integer);
create or replace function pg_temp._once(src text, a text, b text, n integer default 1) returns text
language plpgsql as $f$
declare c integer := (length(src) - length(replace(src, a, ''))) / greatest(length(a), 1);
begin
  if c <> n then raise exception 'bh9_r2: expected % of [%], found %', n, left(a, 90), c; end if;
  return replace(src, a, b);
end $f$;

-- ── 1. app12-1 the blood donation marks: Bookings' edit right, one line after the staff check ──────────────────────
do $blood$
declare f text; d text; old text;
begin
  foreach f in array array['public.staff_blood_donated(text,boolean)', 'public.staff_blood_role(text,text)'] loop
    d := pg_get_functiondef(f::regprocedure);
    if position('(20261210000100)' in d) > 0 then raise notice '% already asks Bookings'' edit right', f; continue; end if;
    old := $o$  if not (select is_staff()) then raise exception 'FORBIDDEN' using errcode = '42501'; end if;$o$ || E'\n';
    d := pg_temp._once(d, old, old ||
      $g$  if not _staff_mod('queue', true) then raise exception 'FORBIDDEN' using errcode = '42501'; end if;   -- Bookings' edit right (bh9 app12-1) (20261210000100)$g$ || E'\n');
    execute d;
  end loop;
end $blood$;

-- ── 2. app46-1 an account's name from the ID badge tools: letters and spaces, 2 to 40 (as staff_team_set_info) ─────
do $badge$
declare d text;
begin
  d := pg_get_functiondef('public.staff_id_badge_edit(text,jsonb)'::regprocedure);
  if position('(20261210000100)' in d) > 0 then
    raise notice 'staff_id_badge_edit already checks the name';
  else
    d := pg_temp._once(d,
$a$        v_name := left(v_name, 40);  -- the length Settings allows an account's name
$a$,
$b$        -- a new name for the account: letters and spaces, 2 to 40, as staff_team_set_info (bh9 app46-1) (20261210000100)
        if v_was is distinct from v_name and v_name !~ '^[[:alpha:] ]{2,40}$' then
          raise exception 'BAD_NAME' using errcode = '22023';
        end if;
        v_name := left(v_name, 40);  -- the length Settings allows an account's name
$b$);
    execute d;
  end if;

  d := pg_get_functiondef('public._staff_rename_acct(uuid,text,text)'::regprocedure);
  if position('(20261210000100)' in d) > 0 then
    raise notice '_staff_rename_acct already checks the name';
  else
    d := pg_temp._once(d,
$a$  if p_new is not null and p_new is distinct from p_old then
$a$,
$b$  if p_new is not null and p_new is distinct from p_old then
    -- letters and spaces, 2 to 40, as staff_team_set_info (bh9 app46-1) (20261210000100)
    if p_new !~ '^[[:alpha:] ]{2,40}$' then raise exception 'BAD_NAME' using errcode = '22023'; end if;
$b$);
    execute d;
  end if;
end $badge$;

-- ── 3. app24-1 End of night frees only reservations whose time is over ───────────────────────────────────────────
do $sweep$
declare d text;
begin
  d := pg_get_functiondef('public.staff_locker_sweep(date)'::regprocedure);
  if position('(20261210000100)' in d) > 0 then raise notice 'staff_locker_sweep already keeps reservations still ahead'; return; end if;
  d := pg_temp._once(d,
$a$  for r in select id from locker_rentals where day = p_day and status = 'reserved' and booking_id is null for update loop
$a$,
$b$  -- only a reservation whose period is over: one still ahead tonight is never freed or refunded (bh9 app24-1) (20261210000100)
  for r in select id from locker_rentals where day = p_day and status = 'reserved' and booking_id is null
                                           and _lk_ended(p_day, period) for update loop
$b$);
  execute d;
end $sweep$;

-- ── 4. app62-2 the refund's manager limit leaves out MM Team lines (they charge nothing), as house lines ─────────
do $refund$
declare d text;
begin
  d := pg_get_functiondef('public.staff_refund_receipt(text,text,text,text,uuid)'::regprocedure);
  if position('(20261210000100)' in d) > 0 then raise notice 'staff_refund_receipt already leaves out team lines'; return; end if;
  d := pg_temp._once(d,
    $a$and c.pay is distinct from 'house' and c.pay is distinct from 'refunded'$a$,
    $b$and c.pay is distinct from 'house' and c.pay is distinct from 'team' /* MM Team lines charge nothing (bh9 app62-2) (20261210000100) */ and c.pay is distinct from 'refunded'$b$);
  execute d;
end $refund$;

-- ── 5. mod11-1 / mod11-2 customer_survey_save: a sent sheet stays sent; a Send is not refused for autosaves ─────────
do $survey$
declare d text;
begin
  d := pg_get_functiondef('public.customer_survey_save(text,text,bigint,jsonb,boolean,text,integer,text)'::regprocedure);
  if position('(20261210000100)' in d) > 0 then raise notice 'customer_survey_save already patched'; return; end if;
  d := pg_temp._once(d,
$a$  if r.id is not null then
    if r.saves_from > now() - interval '1 hour' and r.saves >= 60 then
$a$,
$b$  -- sent meanwhile (another tab, or a Send that got here first): a late autosave never turns it back (bh9 mod11-1) (20261210000100)
  if r.id is not null and r.status = 'done' and not v_done then
    return jsonb_build_object('ok', true, 'state', 'done');
  end if;
  if r.id is not null then
    -- autosaves keep the hour's 60; a Send (or an edit of a sent sheet) is refused only past 120 (bh9 mod11-2) (20261210000100)
    if r.saves_from > now() - interval '1 hour' and r.saves >= (case when v_done then 120 else 60 end) then
$b$);
  execute d;
end $survey$;

-- ── 6. web-components9-1 club_rides: the members-only kinds are left out before the six are counted ───────────────
do $club$
declare d text;
begin
  d := pg_get_functiondef('public.club_rides()'::regprocedure);
  if position('(20261210000100)' in d) > 0 then raise notice 'club_rides already leaves out the members-only kinds'; return; end if;
  d := pg_temp._once(d,
    $a$coalesce(s.ride_kind, '') not in ('petromin', 'blood', 'farm')$a$,
    $b$coalesce(s.ride_kind, '') not in ('petromin', 'blood', 'farm', 'paint', 'wed', 'ktbus', 'fri')  /* and the kinds only members see, the website's MEMBERS_EYES (bh9 web-components9-1) (20261210000100) */$b$);
  execute d;
end $club$;

-- ── 7. web-lib0-2 customer_set_about: a Community member's profession / company on file is never cleared ─────────
do $about$
declare d text; old text;
begin
  d := pg_get_functiondef('public.customer_set_about(text,text,text,text,text,text)'::regprocedure);
  if position('(20261210000100)' in d) > 0 then raise notice 'customer_set_about already keeps a member''s answers'; return; end if;
  old := $o$  if not _cust_token_ok(p_id, p_token) then return false; end if;$o$ || E'\n';
  d := pg_temp._once(d, old, old ||
$b$  -- a live Community member's profession and company or school are required: one on file is never cleared (bh9 web-lib0-2) (20261210000100)
  if (v_prof is null or v_wp is null)
     and exists (select 1 from customer_tags ct
                  where ct.customer_id = p_id and ct.tag_id = 'tag_saturday' and _ctag_active(ct.starts_at, ct.expires_at)) then
    if v_prof is null and exists (select 1 from customers c where c.id = p_id and nullif(btrim(c.profession), '') is not null) then
      raise exception 'BAD_INPUT' using errcode = '22023', detail = 'profession';
    end if;
    if v_wp is null and exists (select 1 from customers c where c.id = p_id and nullif(btrim(c.workplace), '') is not null) then
      raise exception 'BAD_INPUT' using errcode = '22023', detail = 'workplace';
    end if;
  end if;
$b$);
  execute d;
end $about$;

-- ── 8. dbstg PRODUCTION TOO staff_store_stock: the Store's edit right, on the staff check's own line ──────────────
do $stock$
declare d text;
begin
  if to_regprocedure('public.staff_store_stock(uuid,integer)') is null then raise notice 'staff_store_stock is not here'; return; end if;
  d := pg_get_functiondef('public.staff_store_stock(uuid,integer)'::regprocedure);
  if position('(20261210000100)' in d) > 0 then raise notice 'staff_store_stock already asks the Store''s right'; return; end if;
  d := pg_temp._once(d,
    $a$if not is_staff() then raise exception 'STAFF_ONLY' using errcode = '42501'; end if;$a$,
    $b$if not is_staff() then raise exception 'STAFF_ONLY' using errcode = '42501'; end if; if not _staff_mod('store', true) then raise exception 'STAFF_ONLY' using errcode = '42501'; end if;   -- the Store's edit right (bh9 dbstg, as app27-1) (20261210000100)$b$);
  execute d;
end $stock$;

-- ── 9. app29-1 a survey with answers is never deleted (staff clear them first: staff_survey_clear) ───────────────
create or replace function public._survey_keep_answers()
returns trigger
language plpgsql security definer set search_path to 'public'
as $$
begin
  -- answers sent or started are the riders': deleting the survey would cascade them away (bh9 app29-1) (20261210000100)
  if exists (select 1 from survey_responses r where r.survey_id = old.id) then
    raise exception 'SURVEY_HAS_ANSWERS' using errcode = 'P0001';
  end if;
  return old;
end $$;
revoke all on function public._survey_keep_answers() from public, anon, authenticated;
drop trigger if exists surveys_keep_answers on public.surveys;
create trigger surveys_keep_answers before delete on public.surveys
  for each row execute function public._survey_keep_answers();

-- ── 10. app56-1 the service log's parts are priced by the database, from the stock list ───────────────────────────
create or replace function public._svc_parts_cost()
returns trigger
language plpgsql security definer set search_path to 'public'
as $$
declare e jsonb; v_out jsonb := '[]'::jsonb; v_cost numeric; v_qty numeric; v_tot numeric := 0;
begin
  -- every part's cost from inventory.cost, whoever saves (a staffer who may not see costs sent none): the total
  -- follows (bh9 app56-1) (20261210000100)
  if jsonb_typeof(new.parts) is distinct from 'array' then return new; end if;  -- the table's own check refuses it
  for e in select x from jsonb_array_elements(new.parts) with ordinality as t(x, n) order by n loop
    if jsonb_typeof(e) = 'object' then
      v_cost := null;
      if nullif(btrim(coalesce(e ->> 'id', '')), '') is not null then
        select round(i.cost, 2) into v_cost from inventory i where i.id::text = e ->> 'id' limit 1;
      end if;
      v_qty := case when coalesce(e ->> 'qty', '') ~ '^\s*[0-9]{1,6}(\.[0-9]+)?\s*$' then (e ->> 'qty')::numeric else 0 end;
      e := e - 'cost';  -- the unit cost is not kept on the row: every staffer can read parts, costs are can_see_costs only (preflight)
      v_tot := v_tot + coalesce(v_cost, 0) * v_qty;
    end if;
    v_out := v_out || jsonb_build_array(e);
  end loop;
  new.parts := v_out;
  new.parts_cost := round(v_tot, 2);
  return new;
end $$;
revoke all on function public._svc_parts_cost() from public, anon, authenticated;
drop trigger if exists bike_service_log_parts_cost on public.bike_service_log;
create trigger bike_service_log_parts_cost before insert or update of parts on public.bike_service_log
  for each row execute function public._svc_parts_cost();

insert into supabase_migrations.schema_migrations (version, name) values ('20261210000100', 'bh9_r2') on conflict do nothing;

-- ── 11. Checks: every function this file wrote keeps SECURITY DEFINER and a search_path and carries the mark; the
--    client grants are as before; the two new ones are closed to clients; the triggers are there. ────────────────────
do $chk$
declare f text;
begin
  foreach f in array array['public.staff_blood_donated(text,boolean)', 'public.staff_blood_role(text,text)',
                           'public.staff_id_badge_edit(text,jsonb)', 'public._staff_rename_acct(uuid,text,text)',
                           'public.staff_locker_sweep(date)', 'public.staff_refund_receipt(text,text,text,text,uuid)',
                           'public.customer_survey_save(text,text,bigint,jsonb,boolean,text,integer,text)',
                           'public.club_rides()', 'public.customer_set_about(text,text,text,text,text,text)',
                           'public.staff_store_stock(uuid,integer)',
                           'public._survey_keep_answers()', 'public._svc_parts_cost()'] loop
    if f = 'public.staff_store_stock(uuid,integer)' and to_regprocedure(f) is null then continue; end if;
    if not exists (select 1 from pg_proc p where p.oid = to_regprocedure(f) and p.prosecdef
                     and exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c like 'search_path=%')) then
      raise exception '% is missing, or lost SECURITY DEFINER or its search_path', f;
    end if;
    if position('(20261210000100)' in (select prosrc from pg_proc where oid = to_regprocedure(f))) = 0 then
      raise exception '% does not carry this file''s change', f;
    end if;
    if f in ('public._staff_rename_acct(uuid,text,text)', 'public._survey_keep_answers()', 'public._svc_parts_cost()') then
      if has_function_privilege('authenticated', f, 'execute') or has_function_privilege('anon', f, 'execute') then
        raise exception '% is open to a client role', f;
      end if;
    elsif f in ('public.customer_survey_save(text,text,bigint,jsonb,boolean,text,integer,text)', 'public.club_rides()',
                'public.customer_set_about(text,text,text,text,text,text)') then
      if not has_function_privilege('anon', f, 'execute') then raise exception '% lost anon''s execute', f; end if;
    elsif not has_function_privilege('authenticated', f, 'execute') or has_function_privilege('anon', f, 'execute') then
      raise exception '% grants are wrong', f;
    end if;
  end loop;
  if not exists (select 1 from pg_trigger where tgrelid = 'public.surveys'::regclass and tgname = 'surveys_keep_answers')
     or not exists (select 1 from pg_trigger where tgrelid = 'public.bike_service_log'::regclass and tgname = 'bike_service_log_parts_cost') then
    raise exception 'a trigger of this file is missing';
  end if;
end $chk$;

drop function if exists pg_temp._once(text, text, text, integer);
commit;

-- check (read only): the functions with this file's mark (12 with the store's, 11 where it is absent), the triggers, the ledger row.
-- select (select array_agg(proname order by proname) from pg_proc where pronamespace = 'public'::regnamespace
--          and position('(20261210000100)' in prosrc) > 0) as patched_fns,
--        (select array_agg(tgname order by tgname) from pg_trigger where tgname in ('surveys_keep_answers', 'bike_service_log_parts_cost')) as triggers,
--        (select name from supabase_migrations.schema_migrations where version = '20261210000100') as ledger;
