-- ============================================================================
-- Bug hunt 2026-12-09 (bh9), database fixes, package db1 (staging, then production).
--
-- One theme: staff writes that asked only is_staff(). is_staff() is true for every non-volunteer staff account,
-- the view-only Owner role included, and whatever sections the account has. _staff_mod('<section>', true) is the
-- rule the rest of the database uses: that section's edit right, never for the Owner (who only looks).
--
-- app38-1 / sql00-1  staff_community_approve / _decide / _ask_changes / _new_password and staff_learn_new_password:
--          NOTHING in this file. 20261119000300_bh18_db3 (bh18 sql09-1) already patched them in place (the
--          Community section's edit right; a temporary password: an admin, or a manager or front desk account with
--          that right); the hunt's extract missed the in-place patch. The check query at the end shows the mark.
-- sql02-2  staff_flag_customer (forced fix-your-details pop-up): People's edit right (_staff_mod('customers', true),
--          the same right as Community's) or Bookings' (the desk opens the same account form from a booking).
-- sql03-1  staff_inventory_move / _receive / _set_count: the Inventory or the Workshop section's edit right (the
--          workshop and the bike service log take parts through staff_inventory_move).
-- sql03-3  inventory_moves "moves staff reason" (relabelling a past move): the same Inventory-or-Workshop edit
--          right; and the relabel is recorded now (inventory_moves_audit, _audit_row, as inventory has).
-- sql10-3 / sql05-2  staff_locker_edit, _return, _assign, _sweep, _reserve, _walkup, _cancel: the Lockers edit
--          right (_staff_mod('lockers', true), which is Bookings' edit right).
-- sql05-1  staff_locker_paid let any staff account link any till line to any locker rental; the rental's Remove
--          (customer_locker_drop -> _lk_money_back -> _lk_give_back) then refunded that line into the rider's
--          wallet. Now: the Lockers or the Sales edit right (the till links the locker lines it sells); a line that is
--          already stored is linked only when it is a live paid sale line (not a card/discount line, no stock item),
--          of the rental's own account when both name one (merged accounts followed), and the rental's linked lines
--          stay within its fee. A line not stored yet (the outbox has not sent it) is linked as before. And
--          _lk_give_back never gives back more than the rental's fee less what it already gave (second guard).
-- sql10-2  staff_move_session: the Sessions edit right (_staff_mod('sessions', true)).
-- sql03-4  staff_offer_spot: the Waitlist edit right (_staff_mod('waitlist', true)).
-- sql15-2  waitlist_offers direct update (sent_at, status): the Waitlist edit right, open offers only, and the
--          status can only stay open or become cancelled (what the page writes); claimed/expired stay the
--          functions' (they are definer and not held to the policy).
-- sql13-3  staff_record_waiver: Bookings' edit right (_staff_mod('queue', true)).
-- sql02-1  staff_set_price: Bookings' or Sales' edit right; the PIN and manager checks stay as they are.
-- app27-1  staff_store_stock_move / _stock_count / staff_store_receive: the Store edit right (_staff_mod('store',
--          true), which is Sales' edit right; the page's _stoCan is the same).
-- sql04-1  staff_wallet_pay_sale / staff_wallet_unpay_sale (the till's wallet part): Sales' edit right.
-- app44-1  "staff write" on saturday_settings, saturday_codes, saturday_code_rides, session_partners,
--          session_partner_codes: Bookings' edit right (admins pass). Reading stays is_staff().
-- sql16-1  account_suggestion_dismissals insert: an admin dismisses any suggestion; others need Community's edit
--          right and cannot dismiss a duplicate-account suggestion (the page shows those to admins only).
-- sql15-1  vl_receipts: no direct DELETE for staff any more (the grant and the policy are gone); a receipt is removed
--          only through staff_vl_receipt, which already asks Bookings' edit right. The page never deleted directly.
--
-- Every function is patched IN PLACE (pg_get_functiondef + exact-count text replace; the header pg_get_functiondef
-- writes keeps SECURITY DEFINER, search_path and volatility; CREATE OR REPLACE keeps the grants), one extra line
-- after the existing is_staff() line, marked (20261209210000), so every earlier in-place patch stays. Each block
-- skips a function that already carries the mark. Texts the patches were written against:
--   staff_flag_customer 20261006021500 (+ in-place 20261007150000, 20261007200000)
--   staff_inventory_move / _receive / _set_count 20261009170000
--   staff_locker_edit 20261119000700_bh18_r2b; _return 20261109120000; _assign 20261109220000; _sweep 20261109233000;
--   _reserve, _walkup 20261111002000; staff_locker_cancel(6 args) 20261119000300
--   _lk_give_back 20261110200000
--   staff_move_session 20261119000700_bh18_r2b; staff_offer_spot 20261009225000 (+ in-place 20261110235300, 20261111180600)
--   staff_record_waiver 20261202160000; staff_set_price 20261005210000 (+ in-place 20261009163000 and later)
--   staff_store_stock_move / _stock_count / staff_store_receive 20261119400100
--   staff_wallet_pay_sale / _unpay_sale 20261103170000
-- Rebuilt whole: staff_locker_paid (20261110200000; its body md5 is checked first, or this file's mark).
--
-- Client follow-ups (optional; the server is the gate, each refusal is the function's existing word or a 42501):
--   * hide Ask for waiver (_dkYWvLine) without Bookings edit; hide Flag/fix-details without People or Bookings edit; the till's
--     wallet toggle without Sales edit. Nothing breaks without them: the call is refused and said.
--
-- Rollback: remove the lines marked (20261209210000) from the patched functions (pg_get_functiondef + replace);
--   staff_locker_paid from 20261110200000; re-create the policies with (select is_staff()) as in 20261108120000,
--   20261017120000, 20261023120000, 20261009170000, 20261201160000, 20261009225000, 20261023160000 (and
--   grant delete on public.vl_receipts to authenticated); drop trigger inventory_moves_audit.
-- Data: none changed. Idempotent.
-- ============================================================================

begin;
set local lock_timeout = '5s';

create or replace function pg_temp._once(src text, a text, b text, n integer default 1) returns text
language plpgsql as $f$
declare c integer := (length(src) - length(replace(src, a, ''))) / greatest(length(a), 1);
begin
  if c <> n then raise exception 'bh9_db1: expected % of [%], found %', n, left(a, 90), c; end if;
  return replace(src, a, b);
end $f$;

-- ── 1. The section's edit right, one line after the staff check ─────────────────────────────────────────────────
do $gate$
declare f record; d text; old text;
begin
  for f in select * from (values
    ('public.staff_flag_customer(text,text[],text)', 'not_staff',
     $g$  if not (_staff_mod('customers', true) or _staff_mod('queue', true)) then raise exception 'not_staff' using errcode = '42501'; end if;   -- People's or Bookings' edit right (bh9 sql02-2) (20261209210000)$g$),
    ('public.staff_inventory_move(text,integer,text,text,text,text)', 'FORBIDDEN',
     $g$  if not (_staff_mod('inventory', true) or _staff_mod('workshop', true)) then raise exception 'FORBIDDEN' using errcode = '42501'; end if;   -- Inventory's or Workshop's edit right (bh9 sql03-1) (20261209210000)$g$),
    ('public.staff_inventory_receive(text,integer,numeric,text,date,text,text)', 'FORBIDDEN',
     $g$  if not (_staff_mod('inventory', true) or _staff_mod('workshop', true)) then raise exception 'FORBIDDEN' using errcode = '42501'; end if;   -- Inventory's or Workshop's edit right (bh9 sql03-1) (20261209210000)$g$),
    ('public.staff_inventory_set_count(text,integer,text)', 'FORBIDDEN',
     $g$  if not (_staff_mod('inventory', true) or _staff_mod('workshop', true)) then raise exception 'FORBIDDEN' using errcode = '42501'; end if;   -- Inventory's or Workshop's edit right (bh9 sql03-1) (20261209210000)$g$),
    ('public.staff_locker_edit(uuid,date,text,text,text,text,text,text)', 'FORBIDDEN',
     $g$  if not _staff_mod('lockers', true) then raise exception 'FORBIDDEN' using errcode = '42501'; end if;   -- Lockers' edit right (bh9 sql10-3) (20261209210000)$g$),
    ('public.staff_locker_return(uuid)', 'FORBIDDEN',
     $g$  if not _staff_mod('lockers', true) then raise exception 'FORBIDDEN' using errcode = '42501'; end if;   -- Lockers' edit right (bh9 sql05-2) (20261209210000)$g$),
    ('public.staff_locker_assign(uuid,text)', 'FORBIDDEN',
     $g$  if not _staff_mod('lockers', true) then raise exception 'FORBIDDEN' using errcode = '42501'; end if;   -- Lockers' edit right (bh9 sql05-2) (20261209210000)$g$),
    ('public.staff_locker_sweep(date)', 'FORBIDDEN',
     $g$  if not _staff_mod('lockers', true) then raise exception 'FORBIDDEN' using errcode = '42501'; end if;   -- Lockers' edit right (bh9 sql05-2) (20261209210000)$g$),
    ('public.staff_locker_reserve(text,text,boolean)', 'FORBIDDEN',
     $g$  if not _staff_mod('lockers', true) then raise exception 'FORBIDDEN' using errcode = '42501'; end if;   -- Lockers' edit right (bh9 sql05-2) (20261209210000)$g$),
    ('public.staff_locker_walkup(text,text,text,date)', 'FORBIDDEN',
     $g$  if not _staff_mod('lockers', true) then raise exception 'FORBIDDEN' using errcode = '42501'; end if;   -- Lockers' edit right (bh9 sql05-2) (20261209210000)$g$),
    ('public.staff_locker_cancel(uuid,text,boolean,boolean,text,text)', 'FORBIDDEN',
     $g$  if not _staff_mod('lockers', true) then raise exception 'FORBIDDEN' using errcode = '42501'; end if;   -- Lockers' edit right (bh9 sql05-2) (20261209210000)$g$),
    ('public.staff_move_session(text,text,text,boolean)', 'STAFF_ONLY',
     $g$  if not _staff_mod('sessions', true) then raise exception 'STAFF_ONLY' using errcode = '42501'; end if;   -- Sessions' edit right (bh9 sql10-2) (20261209210000)$g$),
    ('public.staff_offer_spot(text,text)', 'STAFF_ONLY',
     $g$  if not _staff_mod('waitlist', true) then raise exception 'STAFF_ONLY' using errcode = '42501'; end if;   -- the Waitlist's edit right (bh9 sql03-4) (20261209210000)$g$),
    ('public.staff_record_waiver(text[],text,text)', 'FORBIDDEN',
     $g$  if not _staff_mod('queue', true) then raise exception 'FORBIDDEN' using errcode = '42501'; end if;   -- Bookings' edit right (bh9 sql13-3) (20261209210000)$g$),
    ('public.staff_set_price(text,numeric,text,text)', 'STAFF_ONLY',
     $g$  if not (_staff_mod('queue', true) or _staff_mod('cashier', true)) then raise exception 'STAFF_ONLY' using errcode = '42501'; end if;   -- Bookings' or Sales' edit right (bh9 sql02-1) (20261209210000)$g$),
    ('public.staff_store_stock_move(uuid,integer,text,text)', 'STAFF_ONLY',
     $g$  if not _staff_mod('store', true) then raise exception 'STAFF_ONLY' using errcode = '42501'; end if;   -- the Store's edit right (bh9 app27-1) (20261209210000)$g$),
    ('public.staff_store_stock_count(uuid,integer,text)', 'STAFF_ONLY',
     $g$  if not _staff_mod('store', true) then raise exception 'STAFF_ONLY' using errcode = '42501'; end if;   -- the Store's edit right (bh9 app27-1) (20261209210000)$g$),
    ('public.staff_store_receive(jsonb,bigint,text,text,boolean)', 'STAFF_ONLY',
     $g$  if not _staff_mod('store', true) then raise exception 'STAFF_ONLY' using errcode = '42501'; end if;   -- the Store's edit right (bh9 app27-1) (20261209210000)$g$),
    ('public.staff_wallet_pay_sale(text,text,text,numeric,text,text,text)', 'STAFF_ONLY',
     $g$  if not _staff_mod('cashier', true) then raise exception 'STAFF_ONLY' using errcode = '42501'; end if;   -- Sales' edit right (bh9 sql04-1) (20261209210000)$g$),
    ('public.staff_wallet_unpay_sale(text)', 'STAFF_ONLY',
     $g$  if not _staff_mod('cashier', true) then raise exception 'STAFF_ONLY' using errcode = '42501'; end if;   -- Sales' edit right (bh9 sql04-1) (20261209210000)$g$)
  ) v(fn, word, gate) loop
    d := pg_get_functiondef(f.fn::regprocedure);
    if position('(20261209210000)' in d) > 0 then raise notice '% already asks the section''s right', f.fn; continue; end if;
    old := format($o$  if not is_staff() then raise exception '%s' using errcode = '42501'; end if;$o$, f.word) || E'\n';
    d := pg_temp._once(d, old, old || f.gate || E'\n');
    execute d;
  end loop;
end $gate$;

-- ── 2. sql05-1 _lk_give_back: never more back than the rental's fee less what it already gave ───────────────────
do $gb$
declare d text;
begin
  d := pg_get_functiondef('public._lk_give_back(uuid,text,text,numeric,numeric)'::regprocedure);
  if position('(20261209210000)' in d) > 0 then raise notice '_lk_give_back already capped'; return; end if;
  d := pg_temp._once(d,
$a$    if took > 0 then
      select least(coalesce(sum(m.price), 0), took) into card from cashier_sales m
$a$,
$b$    took := least(took, greatest(coalesce(r.price, 0) - gave, 0));  /* a rental never gives back more than its fee (bh9 sql05-1) (20261209210000) */
    if took > 0 then
      select least(coalesce(sum(m.price), 0), took) into card from cashier_sales m
$b$);
  execute d;
end $gb$;

-- ── 3. sql05-1 / sql05-2 staff_locker_paid: the right, and only a line that can be this rental's ────────────────
do $pre$
declare m text;
begin
  select md5(p.prosrc) into m from pg_proc p where p.oid = to_regprocedure('public.staff_locker_paid(jsonb)');
  if m is distinct from 'de583d580abb04e349f520566a28535f'
     and position('(20261209210000)' in coalesce((select prosrc from pg_proc where oid = to_regprocedure('public.staff_locker_paid(jsonb)')), '')) = 0 then
    raise exception 'staff_locker_paid changed since this file was written (md5 %): rebuild it from the live definition', m;
  end if;
end $pre$;

create or replace function public.staff_locker_paid(p_links jsonb)
returns jsonb
language plpgsql volatile security definer set search_path to 'public'
as $$
declare x jsonb; rid uuid; line text; n int := 0; r locker_rentals%rowtype; c cashier_sales%rowtype; acct text; linked numeric;
begin
  if not is_staff() then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
  -- Lockers' edit right, or Sales' (the till links the locker lines it sells) (bh9 sql05-2) (20261209210000)
  if not (_staff_mod('lockers', true) or _staff_mod('cashier', true)) then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
  for x in select value from jsonb_array_elements(case when jsonb_typeof(p_links) = 'array' then p_links else '[]'::jsonb end) loop
    begin rid := (x ->> 'r')::uuid; exception when invalid_text_representation then continue; end;
    line := left(nullif(btrim(coalesce(x ->> 'l', '')), ''), 64);
    if rid is null or line is null then continue; end if;
    -- a line is one rental's (never linked twice), and a rental keeps at most twenty
    if exists (select 1 from locker_rentals y where line = any(y.till_lines)) then continue; end if;
    select * into r from locker_rentals where id = rid for update;
    if r.id is null or r.status = 'cancelled' or coalesce(array_length(r.till_lines, 1), 0) >= 20 then continue; end if;
    /* A line already stored is linked only when it can be this rental's fee (bh9 sql05-1) (20261209210000): a live paid
       sale line (no card or discount line, no stock item), of the rental's account when both name one, and the
       rental's linked lines stay within its fee. One the outbox has not sent yet is linked as before. */
    c := null;
    select * into c from cashier_sales s where s.id = line;
    if c.id is not null then
      if c.pay is distinct from 'paid' or c.voided_at is not null or c.refunded_at is not null
         or coalesce(c.category, '') in ('__cardmeta__', '__discount__') or c.item_id is not null then
        continue;
      end if;
      acct := coalesce(r.customer_id, (select e.customer_id from queue_entries e where e.id = r.booking_id));
      if c.customer_id is not null and acct is not null
         and coalesce(_wallet_owner(c.customer_id), c.customer_id) is distinct from coalesce(_wallet_owner(acct), acct) then
        continue;
      end if;
      select coalesce(sum(coalesce(s.qty, 0) * coalesce(s.price, 0)), 0) into linked from cashier_sales s
       where s.id = any(r.till_lines) and s.pay = 'paid' and s.voided_at is null and s.refunded_at is null;
      if linked + coalesce(c.qty, 0) * coalesce(c.price, 0) > greatest(coalesce(r.price, 0), 0) then continue; end if;
    end if;
    update locker_rentals set till_lines = array_append(till_lines, line),
           pay = case when pay is null and not on_bill then 'desk' else pay end
     where id = rid and status <> 'cancelled' and coalesce(array_length(till_lines, 1), 0) < 20;
    if found then n := n + 1; end if;
  end loop;
  return jsonb_build_object('ok', true, 'linked', n);
end $$;
revoke execute on function public.staff_locker_paid(jsonb) from public, anon;
grant execute on function public.staff_locker_paid(jsonb) to authenticated;

-- ── 4. Policies: the section's edit right on direct writes ──────────────────────────────────────────────────────
-- sql03-3 relabelling a stock move: Inventory's or Workshop's edit right, and recorded
drop policy if exists "moves staff reason" on public.inventory_moves;
create policy "moves staff reason" on public.inventory_moves for update to authenticated
  using ((select public._staff_mod('inventory', true)) or (select public._staff_mod('workshop', true)))
  with check ((select public._staff_mod('inventory', true)) or (select public._staff_mod('workshop', true)));
drop trigger if exists inventory_moves_audit on public.inventory_moves;
create trigger inventory_moves_audit after update on public.inventory_moves
  for each row execute function public._audit_row();

-- app44-1 ride codes and partner places: Bookings' edit right (admins pass _staff_mod)
drop policy if exists "staff write" on public.saturday_settings;
create policy "staff write" on public.saturday_settings for update
  using ((select public._staff_mod('queue', true))) with check ((select public._staff_mod('queue', true)));
drop policy if exists "staff write" on public.saturday_codes;
create policy "staff write" on public.saturday_codes for all
  using ((select public._staff_mod('queue', true))) with check ((select public._staff_mod('queue', true)));
drop policy if exists "staff write" on public.saturday_code_rides;
create policy "staff write" on public.saturday_code_rides for all
  using ((select public._staff_mod('queue', true))) with check ((select public._staff_mod('queue', true)));
drop policy if exists "staff write" on public.session_partners;
create policy "staff write" on public.session_partners for all
  using ((select public._staff_mod('queue', true))) with check ((select public._staff_mod('queue', true)));
drop policy if exists "staff write" on public.session_partner_codes;
create policy "staff write" on public.session_partner_codes for all
  using ((select public._staff_mod('queue', true))) with check ((select public._staff_mod('queue', true)));

-- sql16-1 dismissing a suggestion: an admin any; Community's edit right the height and tag ones
drop policy if exists "suggestion dismissals staff insert" on public.account_suggestion_dismissals;
create policy "suggestion dismissals staff insert" on public.account_suggestion_dismissals for insert to authenticated
  with check ((select public.is_admin()) or (kind <> 'dup' and (select public._staff_mod('community', true))));

-- sql15-1 a transfer receipt is removed only through staff_vl_receipt (Bookings' edit right)
drop policy if exists vl_receipts_staff_delete on public.vl_receipts;
revoke delete on public.vl_receipts from authenticated;

-- sql15-2 an offer by hand: the Waitlist's edit right, open offers only, left open (sent_at) or cancelled
drop policy if exists waitlist_offers_staff_upd on public.waitlist_offers;
create policy waitlist_offers_staff_upd on public.waitlist_offers for update to authenticated
  using ((select public._staff_mod('waitlist', true)) and status = 'open')
  with check ((select public._staff_mod('waitlist', true)) and status in ('open', 'cancelled'));

insert into supabase_migrations.schema_migrations (version, name) values ('20261209210000', 'bh9_db1') on conflict do nothing;

-- ── 5. Checks: every function this file wrote keeps SECURITY DEFINER and its search_path, carries the mark, and
--    keeps authenticated's execute (and not anon's); the policies and the trigger are there. ─────────────────────
do $chk$
declare f text;
begin
  foreach f in array array['public.staff_flag_customer(text,text[],text)',
                           'public.staff_inventory_move(text,integer,text,text,text,text)',
                           'public.staff_inventory_receive(text,integer,numeric,text,date,text,text)',
                           'public.staff_inventory_set_count(text,integer,text)',
                           'public.staff_locker_edit(uuid,date,text,text,text,text,text,text)', 'public.staff_locker_return(uuid)',
                           'public.staff_locker_assign(uuid,text)', 'public.staff_locker_sweep(date)',
                           'public.staff_locker_reserve(text,text,boolean)', 'public.staff_locker_walkup(text,text,text,date)',
                           'public.staff_locker_cancel(uuid,text,boolean,boolean,text,text)', 'public.staff_locker_paid(jsonb)',
                           'public.staff_move_session(text,text,text,boolean)', 'public.staff_offer_spot(text,text)',
                           'public.staff_record_waiver(text[],text,text)', 'public.staff_set_price(text,numeric,text,text)',
                           'public.staff_store_stock_move(uuid,integer,text,text)', 'public.staff_store_stock_count(uuid,integer,text)',
                           'public.staff_store_receive(jsonb,bigint,text,text,boolean)',
                           'public.staff_wallet_pay_sale(text,text,text,numeric,text,text,text)', 'public.staff_wallet_unpay_sale(text)',
                           'public._lk_give_back(uuid,text,text,numeric,numeric)'] loop
    if not exists (select 1 from pg_proc p where p.oid = to_regprocedure(f) and p.prosecdef
                     and exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c like 'search_path=%')) then
      raise exception '% is missing, or lost SECURITY DEFINER or its search_path', f;
    end if;
    if position('(20261209210000)' in (select prosrc from pg_proc where oid = to_regprocedure(f))) = 0 then
      raise exception '% does not carry this file''s change', f;
    end if;
    if f <> 'public._lk_give_back(uuid,text,text,numeric,numeric)' then
      if not has_function_privilege('authenticated', f, 'execute') or has_function_privilege('anon', f, 'execute') then
        raise exception '% grants are wrong', f;
      end if;
    elsif has_function_privilege('authenticated', f, 'execute') or has_function_privilege('anon', f, 'execute') then
      raise exception '_lk_give_back is open to a client role';
    end if;
  end loop;
  if (select count(*) from pg_policy p
       where (p.polrelid, p.polname) in (('public.inventory_moves'::regclass, 'moves staff reason'),
                                         ('public.saturday_settings'::regclass, 'staff write'),
                                         ('public.saturday_codes'::regclass, 'staff write'),
                                         ('public.saturday_code_rides'::regclass, 'staff write'),
                                         ('public.session_partners'::regclass, 'staff write'),
                                         ('public.session_partner_codes'::regclass, 'staff write'),
                                         ('public.account_suggestion_dismissals'::regclass, 'suggestion dismissals staff insert'),
                                         ('public.waitlist_offers'::regclass, 'waitlist_offers_staff_upd'))
         and coalesce(pg_get_expr(p.polqual, p.polrelid), '') || coalesce(pg_get_expr(p.polwithcheck, p.polrelid), '') like '%_staff_mod%') <> 8 then
    raise exception 'a policy of this file is missing or does not ask the section''s right';
  end if;
  if exists (select 1 from pg_policy where polrelid = 'public.vl_receipts'::regclass and polcmd = 'd')
     or has_table_privilege('authenticated', 'public.vl_receipts', 'delete') then
    raise exception 'vl_receipts can still be deleted directly';
  end if;
  if not exists (select 1 from pg_trigger where tgrelid = 'public.inventory_moves'::regclass and tgname = 'inventory_moves_audit') then
    raise exception 'inventory_moves_audit is missing';
  end if;
end $chk$;

drop function if exists pg_temp._once(text, text, text, integer);
commit;

-- check (read only): the functions with this file's mark (22), bh18's community mark, the policies, the ledger row.
-- select (select count(*) from pg_proc where pronamespace = 'public'::regnamespace and position('(20261209210000)' in prosrc) > 0) as patched_fns,
--        (select array_agg(proname order by proname) from pg_proc where pronamespace = 'public'::regnamespace
--          and proname in ('staff_community_approve', 'staff_community_decide', 'staff_community_ask_changes',
--                          'staff_community_new_password', 'staff_learn_new_password')
--          and position('(20261119000300)' in prosrc) > 0) as community_gated_by_bh18,
--        (select array_agg(polrelid::regclass::text || ': ' || polname order by 1) from pg_policy
--          where coalesce(pg_get_expr(polqual, polrelid), '') || coalesce(pg_get_expr(polwithcheck, polrelid), '') like '%_staff_mod%'
--            and polrelid in ('public.inventory_moves'::regclass, 'public.saturday_settings'::regclass, 'public.saturday_codes'::regclass,
--                             'public.saturday_code_rides'::regclass, 'public.session_partners'::regclass,
--                             'public.session_partner_codes'::regclass, 'public.account_suggestion_dismissals'::regclass,
--                             'public.waitlist_offers'::regclass)) as policies,
--        has_table_privilege('authenticated', 'public.vl_receipts', 'delete') as vl_delete_left,
--        (select name from supabase_migrations.schema_migrations where version = '20261209210000') as ledger;
