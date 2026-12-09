-- ============================================================================
-- 20261210010100_bh9_r3stg: bug hunt 2026-12-09, round three (package r3db), STAGING ONLY: the store functions whose
-- newest text is in a staging-only migration. Applied after 20261210010000_bh9_r3. It stops unless
-- 20261119300000_sx_do_all is in the ledger (payments, the store, quotes, after-sales).
--
-- app25-1  The store's staff functions below asked is_staff() alone, so the view-only Owner, the door and any staffer
--          without the Sales/Store section could move orders, issue / void / extend gift cards, decide returns, cancel
--          orders, save or void quotes, file builds and claims, and read the after-sales queue, quotes, returns and
--          stock requests (names, phones, addresses). Each now also asks the Store's right (_staff_mod('store', ...):
--          the cashier section, edit refused to the Owner role), on the line of its staff check:
--            edit: staff_store_after_build, staff_store_after_build_clear, staff_store_after_claim_set,
--                  staff_store_after_seen, staff_store_gift_card_issue, staff_store_gift_card_void,
--                  staff_store_gift_card_extend, staff_store_order_gift_refund, staff_store_order_cancel,
--                  staff_store_return_decide, staff_store_quote_save, staff_store_quote_void
--            view: staff_store_after_order, staff_store_after_queue, staff_store_quotes, staff_store_returns,
--                  staff_store_stock_requests
--            staff_store_session_handovers: the Store's view right OR Bookings' view right (the check-in drawer names a
--                  rider's order to hand over; Handed over itself is staff_store_order_set, which already lets Bookings'
--                  edit right mark a handover order delivered, 20261209235000).
--          The money ones keep their own checks too (can_refund / admin, the manager approval).
--          Left as they are: staff_store_ready() (every staffer's rail asks whether the store exists), the admin-only
--          staff_store_review_set (is_admin() is already stricter), the ones db1 / dbstg / r2 / r3 gated already.
--          Texts: 20261119300000_sx_do_all (after_*, quote_void, quotes, session_handovers), 20261115235500_store_build
--          (gift cards, order_gift_refund, returns, stock_requests), 20261119000500_bh18_dbstg_staging (order_cancel,
--          return_decide), 20261119400100_store_catalog_plus's staging-only part (quote_save). Patched in place
--          (pg_get_functiondef + exact-count replace), so SECURITY DEFINER, the search_path and the grants stay.
--          NOTE: the store's own migrations re-create some of these if they are ever run again (store launch on
--          production): run this file again after them.
--
-- Data: none. Rollback: remove the text marked (20261210010100) from these functions (pg_get_functiondef + replace);
-- delete the ledger row. Idempotent.
-- ============================================================================

begin;
set local lock_timeout = '5s';

do $pre$
begin
  if not exists (select 1 from supabase_migrations.schema_migrations where version = '20261119300000') then
    raise exception '20261210010100 is for staging, after 20261119300000_sx_do_all.sql (payments, the store): that file is not in the ledger here';
  end if;
end $pre$;

-- an earlier file run in the same SQL editor session may have left a pg_temp helper: drop every shape of this one first
drop function if exists pg_temp._r3once(text, text, text);
drop function if exists pg_temp._r3once(text, text, text, integer);
create or replace function pg_temp._r3once(src text, a text, b text, n integer default 1) returns text
language plpgsql as $f$
declare c integer := (length(src) - length(replace(src, a, ''))) / greatest(length(a), 1);
begin
  if c <> n then raise exception 'bh9_r3stg: expected % of [%], found %', n, left(a, 90), c; end if;
  return replace(src, a, b);
end $f$;

do $store$
declare f record; d text; v_gate text;
  v_old constant text := $o$if not is_staff() then raise exception 'STAFF_ONLY' using errcode = '42501'; end if;$o$;
begin
  for f in select p.oid::regprocedure as fn, p.proname::text as nm from pg_proc p
            where p.pronamespace = 'public'::regnamespace
              and p.proname in ('staff_store_after_build', 'staff_store_after_build_clear', 'staff_store_after_claim_set',
                                'staff_store_after_seen', 'staff_store_gift_card_issue', 'staff_store_gift_card_void',
                                'staff_store_gift_card_extend', 'staff_store_order_gift_refund', 'staff_store_order_cancel',
                                'staff_store_return_decide', 'staff_store_quote_save', 'staff_store_quote_void',
                                'staff_store_after_order', 'staff_store_after_queue', 'staff_store_quotes',
                                'staff_store_returns', 'staff_store_stock_requests', 'staff_store_session_handovers')
            order by 2 loop
    d := pg_get_functiondef(f.fn);
    if position('(20261210010100)' in d) > 0 then raise notice '% already asks the Store''s right', f.fn; continue; end if;
    v_gate := case
      when f.nm = 'staff_store_session_handovers'
        then $g$ if not (_staff_mod('store', false) or _staff_mod('queue', false)) then raise exception 'STAFF_ONLY' using errcode = '42501'; end if; /* the Store's or Bookings' view right (bh9 app25-1) (20261210010100) */$g$
      when f.nm in ('staff_store_after_order', 'staff_store_after_queue', 'staff_store_quotes', 'staff_store_returns',
                    'staff_store_stock_requests')
        then $g$ if not _staff_mod('store', false) then raise exception 'STAFF_ONLY' using errcode = '42501'; end if; /* the Store's view right (bh9 app25-1) (20261210010100) */$g$
      else $g$ if not _staff_mod('store', true) then raise exception 'STAFF_ONLY' using errcode = '42501'; end if; /* the Store's edit right (bh9 app25-1) (20261210010100) */$g$
    end;
    d := pg_temp._r3once(d, v_old, v_old || v_gate);
    execute d;
  end loop;
end $store$;

insert into supabase_migrations.schema_migrations (version, name) values ('20261210010100', 'bh9_r3stg') on conflict do nothing;

do $chk$
declare f record; n integer := 0;
begin
  for f in select p.oid::regprocedure as fn, p.prosecdef, p.proconfig, p.prosrc from pg_proc p
            where p.pronamespace = 'public'::regnamespace
              and p.proname in ('staff_store_after_build', 'staff_store_after_build_clear', 'staff_store_after_claim_set',
                                'staff_store_after_seen', 'staff_store_gift_card_issue', 'staff_store_gift_card_void',
                                'staff_store_gift_card_extend', 'staff_store_order_gift_refund', 'staff_store_order_cancel',
                                'staff_store_return_decide', 'staff_store_quote_save', 'staff_store_quote_void',
                                'staff_store_after_order', 'staff_store_after_queue', 'staff_store_quotes',
                                'staff_store_returns', 'staff_store_stock_requests', 'staff_store_session_handovers') loop
    n := n + 1;
    if not f.prosecdef or not exists (select 1 from unnest(coalesce(f.proconfig, '{}')) c where c like 'search_path=%') then
      raise exception '% lost SECURITY DEFINER or its search_path', f.fn;
    end if;
    if position('(20261210010100)' in f.prosrc) = 0 then raise exception '% does not carry this file''s change', f.fn; end if;
    if has_function_privilege('anon', f.fn, 'execute') then raise exception '% is executable by anon', f.fn; end if;
    if not has_function_privilege('authenticated', f.fn, 'execute') then raise exception 'staff cannot reach %', f.fn; end if;
  end loop;
  if n <> 18 then raise exception 'expected 18 store functions, found %', n; end if;
end $chk$;

drop function if exists pg_temp._r3once(text, text, text, integer);
commit;

-- check (read only): select proname from pg_proc where pronamespace = 'public'::regnamespace
--   and position('(20261210010100)' in prosrc) > 0 order by 1;   -- 18 rows
