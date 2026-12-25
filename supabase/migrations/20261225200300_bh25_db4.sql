-- ============================================================================
-- Full review 2026-12-25, package db4: the Store and the Marketplace on the staff side (20261225200300_bh25_db4)
-- One file for both databases. Idempotent: safe to run twice. A part whose function is not on the database (the Store's
-- order side is on staging only) is skipped with a notice.
--
-- What and why, by finding:
--  app28-8  staff_store_bulk, action 'schedule' (both databases): it wrote both times on every ticked product, so giving
--           only a publish time erased the end time each product had (and the other way round). A key p_value does not
--           carry now leaves its column as it is; a key that is there, null too, is written as before (the app of today
--           sends both, so nothing changes for it). Neither key: STORE_BULK (nothing sends that). A new end that would come
--           before a kept start, on any of the products, is refused whole as STORE_SCHEDULE. The action answers to
--           'schedule_part' too: the app sends that name when a kept time is at stake, because a database without this file
--           refuses it (STORE_BULK) where it would erase the time under 'schedule'.
--  app28-1  staff_store_quote_save (staging): every edit of an open quote set its end to now + days. It keeps its end when
--           p_quote carries keep_end: true (the app sends it when the days field was not touched, with days beside it for a
--           database without this file) or no days at all. A quote whose end has passed, or whose days were changed, is
--           given now + days as before. A new quote: as before.
--  app27-1  _store_return_json (staging): the Returns list's rows carry the photos sent with the return ('photos', a new
--           key, [] for none), so the decision opened from the list has them without the order's own read.
--  app26-6  staff_store_orders_page(p) (staging, NEW): the orders past the 500 newest, by status, way and search, a page
--           at a time, with the total. staff_store_orders is not touched.
--  app27-4  staff_store_returns(p_status), staff_store_quotes(p_limit), staff_store_stock_requests(p_status) (staging)
--           stopped at the newest 500: each gains p_limit / p_offset (quotes: p_offset), last, with defaults that answer
--           what it answered. Stock requests had the same cut and are read by the same code.
--  app31-5  staff_market_reports(p_status) (both databases) stopped at the newest 500 though it gave the total: it gains
--           p_limit (500, 1-500) and p_offset (0), last, with defaults that answer what it answered.
--
-- How, and which live text each patch expects:
--   Patched in place (pg_get_functiondef + replace; each old text must occur exactly once, all of them code, no comment;
--   skipped when this file's mark is there):
--     staff_store_bulk(uuid[],text,jsonb)   20261119400100_store_catalog_plus (no later file patches it)
--     staff_store_quote_save(jsonb)         20261119400100's staging part + the gate line of 20261210010100 / 20261222210500
--     _store_return_json(store_return_requests)   20261115235500_store_build (no later file)
--   Derived from the live text the same way, the new signature made and the old one dropped in this transaction, the
--   grants said again (PostgREST must never see two that fit one call):
--     staff_store_returns(text), staff_store_stock_requests(text)   20261115235500 + the gate line of 20261210010100
--     staff_store_quotes(integer)           20261119300000_sx_do_all + the gate line of 20261210010100
--     staff_market_reports(text)            20261121300100_marketplace_staff (no later file)
--   New: staff_store_orders_page(jsonb).
--   NOTE: 20261115235500, 20261119300000 and 20261121300100 make the old signatures again if they are ever run again (the
--   Store's launch on production): run this file after them; it then drops the old ones.
--
-- Data: none changed.
-- Rollback: staff_store_bulk, staff_store_quote_save, _store_return_json: replace the texts marked "bh25 db4" back
--   (pg_get_functiondef + replace). The four derived ones: create the old signature from its file above (with the gate line),
--   drop the new one, grant execute to authenticated and revoke it from public, anon. drop function
--   public.staff_store_orders_page(jsonb). delete from supabase_migrations.schema_migrations where version = '20261225200300';
--   notify pgrst, 'reload schema';
-- ============================================================================

begin;
set local lock_timeout = '5s';

-- an earlier file run in the same SQL editor session may have left a helper of this name
drop function if exists pg_temp._bh25d4(text, text, text);
create function pg_temp._bh25d4(src text, a text, b text) returns text
language plpgsql as $f$
declare c integer := (length(src) - length(replace(src, a, ''))) / greatest(length(a), 1);
begin
  if c <> 1 then raise exception 'bh25_db4: expected 1 of [%], found %', left(a, 120), c; end if;
  return replace(src, a, b);
end $f$;

-- ── 1. app28-8: a bulk schedule writes the times it was given ─────────────────────────────────────────────────────
do $bulk$
declare f regprocedure := to_regprocedure('public.staff_store_bulk(uuid[],text,jsonb)'); d text;
begin
  if f is null then raise notice 'bh25_db4: no staff_store_bulk here, app28-8 is skipped'; return; end if;
  d := pg_get_functiondef(f);
  if position('(bh25 db4, app28-8)' in d) > 0 then raise notice 'staff_store_bulk already keeps the time it is not given'; return; end if;
  d := pg_temp._bh25d4(d, $a$elsif p_action = 'schedule' then$a$, $b$elsif p_action in ('schedule', 'schedule_part') then$b$);
  d := pg_temp._bh25d4(d, $a$update store_products set publish_at = ts1, unpublish_at = ts2 where id = any(ids);$a$,
$b$/* only the times p_value carries are written; a kept one still comes after / before the new one (bh25 db4, app28-8) */
    if not (v ? 'publish_at') and not (v ? 'unpublish_at') then raise exception 'STORE_BULK' using errcode = 'P0001'; end if;
    if exists (select 1 from store_products x
                where x.id = any(ids) and (case when v ? 'unpublish_at' then ts2 else x.unpublish_at end)
                                       <= (case when v ? 'publish_at' then ts1 else x.publish_at end)) then
      raise exception 'STORE_SCHEDULE' using errcode = 'P0001';
    end if;
    update store_products set publish_at = case when v ? 'publish_at' then ts1 else publish_at end,
                              unpublish_at = case when v ? 'unpublish_at' then ts2 else unpublish_at end
     where id = any(ids);$b$);
  execute d;
end $bulk$;

-- ── 2. app28-1 (staging): an edited quote keeps its end ───────────────────────────────────────────────────────────
do $quote$
declare f regprocedure := to_regprocedure('public.staff_store_quote_save(jsonb)'); d text;
begin
  if f is null then raise notice 'bh25_db4: no staff_store_quote_save here, app28-1 is skipped'; return; end if;
  d := pg_get_functiondef(f);
  if position('(bh25 db4, app28-1)' in d) > 0 then raise notice 'staff_store_quote_save already keeps an edited quote''s end'; return; end if;
  execute pg_temp._bh25d4(d, $a$expires_at = now() + make_interval(days => days), updated_at = now()$a$,
$b$/* its own end stays unless new days were given or it has passed (bh25 db4, app28-1) */
           expires_at = case when q.expires_at > now() and (not (p_quote ? 'days') or (p_quote -> 'keep_end') = 'true'::jsonb)
                             then q.expires_at else now() + make_interval(days => days) end, updated_at = now()$b$);
end $quote$;

-- ── 3. app27-1 (staging): a return's photos in the list's row ─────────────────────────────────────────────────────
do $ret$
declare f regprocedure; d text;
begin
  if to_regclass('public.store_return_requests') is not null then
    f := to_regprocedure('public._store_return_json(public.store_return_requests)');
  end if;
  if f is null or not exists (select 1 from information_schema.columns c where c.table_schema = 'public'
                                 and c.table_name = 'store_return_requests' and c.column_name = 'photos') then
    raise notice 'bh25_db4: no store returns with photos here, app27-1 is skipped'; return;
  end if;
  d := pg_get_functiondef(f);
  if position($s$'photos', to_jsonb(r.photos)$s$ in d) > 0 then raise notice '_store_return_json already carries the photos'; return; end if;
  execute pg_temp._bh25d4(d, $a$'decided_by', r.decided_by)$a$, $b$'decided_by', r.decided_by, 'photos', to_jsonb(r.photos))$b$);
end $ret$;

-- ── 4. app27-4 (staging) and app31-5 (both): the lists that stopped at 500 take an offset ─────────────────────────
do $page$
declare r record; o regprocedure; n regprocedure; d text;
begin
  for r in select * from (values
      ('public.staff_store_returns(text)', 'public.staff_store_returns(text,integer,integer)',
       $a$staff_store_returns(p_status text DEFAULT 'open'::text)$a$,
       $b$staff_store_returns(p_status text DEFAULT 'open'::text, p_limit integer DEFAULT 500, p_offset integer DEFAULT 0)$b$,
       $a$order by created_at desc limit 500) r$a$,
       $b$order by created_at desc, id desc limit greatest(1, least(coalesce(p_limit, 500), 500)) offset greatest(0, coalesce(p_offset, 0))) r$b$),
      ('public.staff_store_stock_requests(text)', 'public.staff_store_stock_requests(text,integer,integer)',
       $a$staff_store_stock_requests(p_status text DEFAULT 'open'::text)$a$,
       $b$staff_store_stock_requests(p_status text DEFAULT 'open'::text, p_limit integer DEFAULT 500, p_offset integer DEFAULT 0)$b$,
       $a$order by created_at desc limit 500) r$a$,
       $b$order by created_at desc, id desc limit greatest(1, least(coalesce(p_limit, 500), 500)) offset greatest(0, coalesce(p_offset, 0))) r$b$),
      ('public.staff_store_quotes(integer)', 'public.staff_store_quotes(integer,integer)',
       $a$staff_store_quotes(p_limit integer DEFAULT 100)$a$,
       $b$staff_store_quotes(p_limit integer DEFAULT 100, p_offset integer DEFAULT 0)$b$,
       $a$order by created_at desc limit greatest(1, least(coalesce(p_limit, 100), 500))) q$a$,
       $b$order by created_at desc, id desc limit greatest(1, least(coalesce(p_limit, 100), 500)) offset greatest(0, coalesce(p_offset, 0))) q$b$),
      ('public.staff_market_reports(text)', 'public.staff_market_reports(text,integer,integer)',
       $a$staff_market_reports(p_status text DEFAULT 'open'::text)$a$,
       $b$staff_market_reports(p_status text DEFAULT 'open'::text, p_limit integer DEFAULT 500, p_offset integer DEFAULT 0)$b$,
       $a$order by r.created_at desc, r.id desc limit 500) x$a$,
       $b$order by r.created_at desc, r.id desc limit greatest(1, least(coalesce(p_limit, 500), 500)) offset greatest(0, coalesce(p_offset, 0))) x$b$)
    ) v(old_fn, new_fn, h_old, h_new, l_old, l_new) loop
    o := to_regprocedure(r.old_fn); n := to_regprocedure(r.new_fn);
    if o is null and n is null then raise notice 'bh25_db4: no % here, skipped', r.old_fn; continue; end if;
    if n is null then
      d := pg_get_functiondef(o);
      d := pg_temp._bh25d4(d, r.h_old, r.h_new);
      d := pg_temp._bh25d4(d, r.l_old, r.l_new);
      execute d;
    else
      raise notice '% is there already', r.new_fn;
    end if;
    if o is not null then execute format('drop function %s', o); end if;
    execute format('revoke all on function %s from public, anon', r.new_fn);
    execute format('grant execute on function %s to authenticated', r.new_fn);
  end loop;
end $page$;

-- ── 5. app26-6 (staging): the orders past the 500 newest ──────────────────────────────────────────────────────────
-- p {status: a status, 'open' (paid, preparing, ready, shipped, out), 'cancelled' (refunded too) or 'all' (every one but
-- the unpaid, as staff_store_orders(null)); fulfil?; q?: words that are all in the number, name, email or phone; before?:
-- the created_at of the last one held (that moment included: the page drops what it holds); limit? 1-500 (200)}, or {id}
-- for one order. Answers {items (as staff_store_orders'), total (without before)}.
do $orders$
begin
  if to_regclass('public.store_orders') is null then raise notice 'bh25_db4: no store orders here, app26-6 is skipped'; return; end if;
  if to_regprocedure('public._store_order_json(public.store_orders,boolean)') is null then
    raise exception 'bh25_db4: store_orders is here without _store_order_json(store_orders, boolean)';
  end if;
  execute $x$
create or replace function public.staff_store_orders_page(p jsonb default '{}'::jsonb) returns jsonb
language plpgsql stable security definer set search_path = public as $fn$
declare v_st text; v_way text; v_words text[]; v_before timestamptz; v_limit integer; v_id uuid; v_out jsonb;
begin
  if not is_staff() or not _staff_mod('store', false) then raise exception 'STAFF_ONLY' using errcode = '42501'; end if;
  if p is null or jsonb_typeof(p) <> 'object' then p := '{}'::jsonb; end if;
  begin
    v_id := nullif(p ->> 'id', '')::uuid;
    v_before := nullif(p ->> 'before', '')::timestamptz;
    v_limit := least(greatest(coalesce(nullif(p ->> 'limit', '')::integer, 200), 1), 500);
  exception when others then raise exception 'BAD_INPUT' using errcode = '22023';
  end;
  if v_id is not null then
    return (select jsonb_build_object('items', coalesce(jsonb_agg(_store_order_json(o, true)), '[]'::jsonb), 'total', count(*))
              from store_orders o where o.id = v_id);
  end if;
  v_st := coalesce(nullif(p ->> 'status', ''), 'all');
  if v_st not in ('all', 'open', 'pending', 'paid', 'preparing', 'ready', 'shipped', 'out', 'delivered', 'cancelled', 'refunded') then
    raise exception 'BAD_INPUT' using errcode = '22023';
  end if;
  v_way := nullif(p ->> 'fulfil', '');
  /* the words as the staff app folds them: small letters, one form of alif, ya and ta marbuta, no accents or vowel marks */
  v_words := array(select w from regexp_split_to_table(translate(lower(left(coalesce(p ->> 'q', ''), 120)), 'أإآٱةىئؤ', 'ااااهييو'), '\s+') w where w <> '');
  with f as (
    select o.id, o.created_at
      from store_orders o
      cross join lateral (select lower(regexp_replace(normalize(translate(concat_ws(' ', 'MM-' || o.no, o.name, o.email, o.phone,
                                                   '0' || substr(o.phone, 4)), 'أإآٱةىئؤ', 'ااااهييو'), NFD),
                                                      '[\u0300-\u036f\u064b-\u0655\u0670\u0640]', '', 'g')) as hay) h
     where (case v_st when 'all' then o.status <> 'pending'
                      when 'open' then o.status in ('paid', 'preparing', 'ready', 'shipped', 'out')
                      when 'cancelled' then o.status in ('cancelled', 'refunded') else o.status = v_st end)
       and (v_way is null or o.fulfil = v_way)
       and (cardinality(v_words) = 0 or not exists (select 1 from unnest(v_words) w where strpos(h.hay, w) = 0)))
  select jsonb_build_object(
    'items', coalesce((select jsonb_agg(_store_order_json(o, true) order by o.created_at desc, o.id desc)
                         from (select f.id from f where v_before is null or f.created_at <= v_before
                                order by f.created_at desc, f.id desc limit v_limit) g
                         join store_orders o on o.id = g.id), '[]'::jsonb),
    'total', (select count(*) from f)) into v_out;
  return v_out;
end $fn$
  $x$;
  execute 'revoke all on function public.staff_store_orders_page(jsonb) from public, anon';
  execute 'grant execute on function public.staff_store_orders_page(jsonb) to authenticated';
end $orders$;

insert into supabase_migrations.schema_migrations (version, name) values ('20261225200300', 'bh25_db4') on conflict do nothing;

-- ── Checks ────────────────────────────────────────────────────────────────────────────────────────────────────────
do $chk$
declare r record; o regprocedure;
begin
  -- every function of this file that is here: definer, a search_path, not for anon, for staff where staff call it
  for r in select p.oid, p.oid::regprocedure as fn, p.proname::text as nm, p.prosecdef, p.proconfig, p.prosrc from pg_proc p
            where p.pronamespace = 'public'::regnamespace
              and p.proname in ('staff_store_bulk', 'staff_store_quote_save', '_store_return_json', 'staff_store_returns',
                                'staff_store_stock_requests', 'staff_store_quotes', 'staff_market_reports', 'staff_store_orders_page') loop
    if not r.prosecdef or not exists (select 1 from unnest(coalesce(r.proconfig, '{}')) c where c like 'search_path=%') then
      raise exception '% lost SECURITY DEFINER or its search_path', r.fn;
    end if;
    if has_function_privilege('anon', r.oid, 'execute') then raise exception '% is executable by anon', r.fn; end if;
    if (r.nm <> '_store_return_json') is distinct from has_function_privilege('authenticated', r.oid, 'execute') then
      raise exception '% grants are wrong for staff', r.fn;
    end if;
    if r.nm not in ('_store_return_json') and position('_staff_mod(' in r.prosrc) = 0 and position('is_admin()' in r.prosrc) = 0 then
      raise exception '% does not ask a section''s right', r.fn;
    end if;
  end loop;
  -- one signature each: two that fit one call make it fail
  for r in select p.proname::text as nm, count(*) as n from pg_proc p
            where p.pronamespace = 'public'::regnamespace
              and p.proname in ('staff_store_returns', 'staff_store_stock_requests', 'staff_store_quotes', 'staff_market_reports') group by 1 loop
    if r.n <> 1 then raise exception '% has % signatures', r.nm, r.n; end if;
  end loop;
end $chk$;

drop function if exists pg_temp._bh25d4(text, text, text);
commit;

-- functions were added or changed their arguments: the API reads them again
notify pgrst, 'reload schema';

-- check: select p.oid::regprocedure from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in
--   ('staff_store_returns', 'staff_store_stock_requests', 'staff_store_quotes', 'staff_market_reports', 'staff_store_orders_page');
--   -- production: staff_market_reports(text,integer,integer) alone; staging: all five, each with its p_offset or jsonb
