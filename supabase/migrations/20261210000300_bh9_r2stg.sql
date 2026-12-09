-- ============================================================================
-- Bug hunt 2026-12-09 (bh9), package r2stg: the custom bike designer, the Marketplace and the staff Custom bikes list.
-- STAGING ONLY, applied after 20261209235000_bh9_dbstg: this file stops unless 20261119300000 is in the ledger.
-- The functions it rebuilds came from files that are on BOTH databases (20261121300000_marketplace,
-- 20261201235000_market_store_round2, 20261201235500_custom_bike_requests); production runs their older text, with
-- the website features that call them switched off or not on main. Nothing here needs a staging-only object, so the
-- file can go to production as it is (remove the guard) when the Marketplace and the designer go live.
--
-- stg4-2. custom_bike_request stored the order lines and the two totals the browser sent (only their shape and a
--    0..500000 range were checked), so anyone with the public key could file a real design with a made-up quote and
--    staff's Custom bikes list showed it. The server now prices the design itself from its code (the share code the
--    request already carries; the design object must agree with it), with _cbk_prices(), a SQL copy of the website's
--    apps/web/src/lib/designer/config.ts: BASE_PRICE, GROUPSETS and ACCESSORIES are the only priced choices there
--    (every other price is 0 or null, "priced in the quote", which counts as 0 in a total, as the page does).
--    factory_total and shop_total sent are ignored; the factory lines keep their words but take the server's prices
--    (Model = the base price, Groupset = the chosen groupset's, its words from the catalogue; every other line 0), and
--    the shop lines (accessories) are built by the server. A factory order without its Model or Groupset line, or a
--    design that disagrees with its code, is refused with 'design' (the website never sends one). The website's test
--    pins config.ts to these numbers (lib/__tests__/designer.test.ts): a price changed there must be changed here too.
--    Rebuilt from 20261201235500_custom_bike_requests.sql (security definer, search_path public, extensions).
-- stg6-1. market_threads(p_id, p_token, p_listing) - new optional p_listing: with it, every thread of that listing in
--    which the account is the seller (up to 1000, newest first), instead of the newest 200 of the whole inbox; the
--    website's Mark sold asks with it. Without it, as before. The two-argument version is dropped (a call without
--    p_listing reaches the new one). Rebuilt from 20261121300000_marketplace.sql.
-- stg7-1. market_my_listings(p_id, p_token, p_before) - pages of 300: the listings still open (draft, live, reserved,
--    held, hidden) first, then sold and expired ones, each the newest change first; 'next' is the cursor of the next
--    page (null on the last). The two-argument version is dropped. New market_my_listing(p_id, p_token, p_listing):
--    one of the account's own listings (not deleted), else MKT_GONE, for the selling form's edit page. Rebuilt from
--    20261121300000_marketplace.sql.
-- stg17-1. "Fits my height": market_browse and the saved searches' counts (_mkt_search_count) matched any listing,
--    any category, whose frame size equalled one of p.sizes as typed ('56 cm' never matched '56'), with the road and
--    hybrid charts mixed in one list. Now a size is matched without its unit (_mkt_size_key, as the website's
--    w1SizeKey), only on bikes that have a chart (road, gravel, tt read the road chart; mountain, city, electric the
--    hybrid chart; _mkt_size_fits, as w1ChartOf), and p.sizes_by_chart {road: [...], hybrid: [...]} gives each chart
--    its own list (p.sizes, the one list, is still read for both). _mkt_filters and _mkt_search_q keep
--    sizes_by_chart. Rebuilt from 20261201235000_market_store_round2.sql.
-- app29-3. staff_custom_bike_list(p_status, p_before) - p_before is the id of the last request of the page before:
--    the requests older than it, 300 at a time, so the staff app reads every page. The one-argument version is
--    dropped (a call without p_before reaches the new one). Rebuilt from 20261201235500_custom_bike_requests.sql.
--
-- Rollback: run again the function texts of 20261201235500 (custom_bike_request, staff_custom_bike_list(text)),
-- 20261121300000 (market_threads(text,text), market_my_listings(text,text)) and 20261201235000 (_mkt_filters,
-- _mkt_search_q, _mkt_search_count, market_browse), after dropping the new signatures and market_my_listing,
-- _mkt_size_key, _mkt_size_list, _mkt_size_fits and _cbk_prices; delete the ledger row 20261210000300.
-- ============================================================================

begin;
set local lock_timeout = '5s';

do $pre$
begin
  if not exists (select 1 from supabase_migrations.schema_migrations where version = '20261119300000') then
    raise exception '20261210000300 is for staging, after 20261119300000_sx_do_all.sql: that file is not in the ledger here';
  end if;
end $pre$;

-- ── stg4-2: the designer's prices, and the request priced by the server ─────────────────────────────────────────
-- A copy of apps/web/src/lib/designer/config.ts (the website's lib/__tests__/designer.test.ts holds the same
-- numbers): the base bike, the groupsets (with their names), the accessories in the catalogue's order (with the
-- English names staff read; price null = priced in the quote). Every other choice there costs 0 or is not priced yet.
create or replace function public._cbk_prices() returns jsonb
language sql immutable set search_path = public as $$
  select '{"base": 8435,
           "groupsets": {"105": {"name": "Shimano 105 R7100, 2×12", "price": 0},
                         "rival": {"name": "SRAM Rival, 2×12", "price": 6869}},
           "accessories": [{"id": "lights", "name": "Light set", "price": 240},
                           {"id": "edge", "name": "Garmin Edge 850", "price": 2208},
                           {"id": "varia", "name": "Garmin Varia RTL515", "price": 799},
                           {"id": "helmet", "name": "Aero helmet", "price": 520},
                           {"id": "cage", "name": "Bottle cage", "price": null},
                           {"id": "bottle", "name": "ALVAS bottle", "price": null}]}'::jsonb
$$;

create or replace function public.custom_bike_request(p jsonb)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public', 'extensions'
as $function$
declare
  v_name    text := regexp_replace(trim(coalesce(p->>'name','')), '\s+', ' ', 'g');
  v_phone   text := trim(coalesce(p->>'phone',''));
  v_notes   text := nullif(trim(coalesce(p->>'notes','')), '');
  v_lang    text := coalesce(nullif(p->>'lang',''), 'en');
  v_model   text := coalesce(p->>'model','');
  v_code    text := coalesce(p->>'code','');
  v_design  jsonb := p->'design';
  v_factory jsonb;
  v_shop    jsonb;
  v_ft      numeric;
  v_st      numeric;
  v_cust    text;
  v_prev    bigint;
  v_id      bigint;
  -- the server's price (bh9 stg4-2)
  v_cfg     jsonb := _cbk_prices();
  v_parts   text[];
  v_gs      text;
  v_acc     text[];
  v_dacc    text[];
  v_fl      jsonb := '[]'::jsonb;
  e         jsonb;
  n_model   integer := 0;
  n_gs      integer := 0;
begin
  if not _ip_gate('custombike', 8, interval '10 minutes') then
    return jsonb_build_object('ok', false, 'error', 'throttled');
  end if;
  /* name and phone exactly as workshop_request reads them (20261111235300) */
  if v_name = '' or length(v_name) > 120 or not _name_chars_ok(v_name) then return jsonb_build_object('ok', false, 'error', 'name'); end if;
  if v_phone !~ '^\+[1-9][0-9]{7,14}$' or (v_phone like '+966%' and v_phone !~ '^\+9665[0-9]{8}$') then
    return jsonb_build_object('ok', false, 'error', 'phone'); end if;
  if v_notes is not null and length(v_notes) > 600 then return jsonb_build_object('ok', false, 'error', 'notes'); end if;
  if v_lang !~ '^[a-z]{2}$' then v_lang := 'en'; end if;
  if v_model !~ '^[a-z0-9_-]{1,30}$' then return jsonb_build_object('ok', false, 'error', 'model'); end if;
  if length(v_code) not between 1 and 600 or v_code !~ '^[A-Za-z0-9._~-]+$' then return jsonb_build_object('ok', false, 'error', 'design'); end if;
  if v_design is null or jsonb_typeof(v_design) <> 'object' or octet_length(v_design::text) > 6000 then
    return jsonb_build_object('ok', false, 'error', 'design'); end if;
  v_factory := _cbk_lines(p->'factory', 1, 40);
  if v_factory is null or _cbk_lines(coalesce(p->'shop', '[]'::jsonb), 0, 30) is null then
    return jsonb_build_object('ok', false, 'error', 'design'); end if;

  /* The price is the server's (bh9 stg4-2): the design's code as the website writes it (lib/designer/design.ts
     encode: "1.<model>.<preset>...", 25 fields; the 18th is the groupset, the 25th the accessories joined by "_" or
     "0"), read as its decode/sanitize reads it (an unknown groupset is the stock one; accessories in the catalogue's
     order, each once, unknown ones dropped). factory_total, shop_total and the prices of the lines sent are not read. */
  v_parts := string_to_array(v_code, '.');
  if v_parts[1] is distinct from '1' or coalesce(array_length(v_parts, 1), 0) < 25 then
    return jsonb_build_object('ok', false, 'error', 'design'); end if;
  v_gs := case when v_cfg->'groupsets' ? v_parts[18] then v_parts[18] else '105' end;
  select coalesce(array_agg(a->>'id' order by o), '{}') into v_acc
    from jsonb_array_elements(v_cfg->'accessories') with ordinality as x(a, o)
   where v_parts[25] <> '0' and (a->>'id') = any (string_to_array(v_parts[25], '_'));
  /* the design object must say the same (the website sends the design it encoded) */
  if jsonb_typeof(v_design->'acc') = 'array' then
    select coalesce(array_agg(a->>'id' order by o), '{}') into v_dacc
      from jsonb_array_elements(v_cfg->'accessories') with ordinality as x(a, o)
     where exists (select 1 from jsonb_array_elements_text(v_design->'acc') d where d = a->>'id');
  else
    v_dacc := '{}';
  end if;
  if coalesce(v_design->>'groupset', '') <> v_gs or v_dacc <> v_acc then
    return jsonb_build_object('ok', false, 'error', 'design'); end if;
  /* the factory lines: the words as sent, the prices the server's */
  for e in select * from jsonb_array_elements(v_factory) loop
    if e->>'k' = 'Model' then
      n_model := n_model + 1;
      e := e || jsonb_build_object('p', (v_cfg->>'base')::numeric);
    elsif e->>'k' = 'Groupset' then
      n_gs := n_gs + 1;
      e := e || jsonb_build_object('v', v_cfg->'groupsets'->v_gs->>'name', 'p', (v_cfg->'groupsets'->v_gs->>'price')::numeric);
    else
      e := e || jsonb_build_object('p', 0);
    end if;
    v_fl := v_fl || jsonb_build_array(e);
  end loop;
  if n_model <> 1 or n_gs <> 1 then return jsonb_build_object('ok', false, 'error', 'design'); end if;
  v_factory := v_fl;
  /* the shop lines (accessories): built here, as the website's requestPayload builds them */
  select coalesce(jsonb_agg(jsonb_build_object('k', a->>'name',
                                               'v', case when a->'price' = 'null'::jsonb then '(price in quote)' else '' end,
                                               'p', coalesce((a->>'price')::numeric, 0)) order by o), '[]'::jsonb)
    into v_shop
    from jsonb_array_elements(v_cfg->'accessories') with ordinality as x(a, o)
   where (a->>'id') = any (v_acc);
  v_ft := (select coalesce(sum((l->>'p')::numeric), 0) from jsonb_array_elements(v_factory) l);
  v_st := (select coalesce(sum((l->>'p')::numeric), 0) from jsonb_array_elements(v_shop) l);

  if coalesce(p->>'customer_id','') <> '' and coalesce(p->>'token','') <> '' and _cust_token_ok(p->>'customer_id', p->>'token') then
    v_cust := p->>'customer_id';
  end if;

  perform pg_advisory_xact_lock(hashtext('custombike:' || v_phone));
  /* The same design from the same phone again (a double tap, a lost answer) gets its reference back. */
  select id into v_prev from custom_bike_requests
   where phone = v_phone and code = v_code and created_at > now() - interval '10 minutes'
   order by id desc limit 1;
  if v_prev is not null then
    return jsonb_build_object('ok', true, 'id', v_prev, 'ref', 'CB-' || lpad(v_prev::text, 4, '0'), 'repeat', true);
  end if;

  insert into custom_bike_requests(customer_id, name, phone, notes, lang, model, code, design, factory, shop,
                                   factory_total, shop_total, updated_by)
  values (v_cust, v_name, v_phone, v_notes, v_lang, v_model, v_code, v_design, v_factory, v_shop, v_ft, v_st, 'website')
  returning id into v_id;
  return jsonb_build_object('ok', true, 'id', v_id, 'ref', 'CB-' || lpad(v_id::text, 4, '0'));
end $function$;

-- ── app29-3: the staff list, a page of 300 at a time ──────────────────────────────────────────────────────────────
drop function if exists public.staff_custom_bike_list(text);
create or replace function public.staff_custom_bike_list(p_status text default null, p_before bigint default null)
 returns jsonb
 language plpgsql
 stable security definer
 set search_path to 'public', 'extensions'
as $function$
declare b_at timestamptz;
begin
  if not _staff_mod('cashier', false) then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
  if p_status is not null and p_status not in ('new', 'contacted', 'quoted', 'ordered', 'delivered', 'cancelled') then
    raise exception 'BAD_INPUT' using errcode = '22023';
  end if;
  if p_before is not null then
    select c.created_at into b_at from custom_bike_requests c where c.id = p_before;
    if b_at is null then return '[]'::jsonb; end if;
  end if;
  return coalesce((
    select jsonb_agg(to_jsonb(x) order by x.created_at desc, x.id desc)
      from (select r.*, 'CB-' || lpad(r.id::text, 4, '0') as ref
              from custom_bike_requests r
             where (p_status is null or r.status = p_status)
               and (p_before is null or (r.created_at, r.id) < (b_at, p_before))
             order by r.created_at desc, r.id desc
             limit 300) x), '[]'::jsonb);
end $function$;

-- ── stg6-1: one listing's threads for Mark sold ───────────────────────────────────────────────────────────────────
drop function if exists public.market_threads(text, text);
create or replace function public.market_threads(p_id text, p_token text, p_listing bigint default null) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  perform _mkt_enter(p_id, p_token);
  if p_listing is not null then
    -- bh9 stg6-1: that listing's threads in which the account is the seller, all of them (1000 at most), newest first
    return jsonb_build_object('items', coalesce((
      select jsonb_agg(_mkt_thread_base(x.t, p_id) || jsonb_build_object(
               'last_at', (x.t).last_at, 'last_body', (x.t).last_body,
               'last_mine', (x.t).last_side = 'seller',
               'unread', (x.t).seller_unread,
               'blocked_by_me', exists (select 1 from market_blocks b where b.blocker_id = p_id and b.blocked_id = (x.t).buyer_id))
             order by (x.t).last_at desc, (x.t).id desc)
        from (select t from market_threads t
               where t.listing_id = p_listing and t.seller_id = p_id
               order by t.last_at desc, t.id desc limit 1000) x), '[]'::jsonb));
  end if;
  return jsonb_build_object('items', coalesce((
    select jsonb_agg(_mkt_thread_base(x.t, p_id) || jsonb_build_object(
             'last_at', (x.t).last_at, 'last_body', (x.t).last_body,
             'last_mine', (x.t).last_side = case when (x.t).buyer_id = p_id then 'buyer' else 'seller' end,
             'unread', case when (x.t).buyer_id = p_id then (x.t).buyer_unread else (x.t).seller_unread end,
             'blocked_by_me', exists (select 1 from market_blocks b
                                       where b.blocker_id = p_id
                                         and b.blocked_id = case when (x.t).buyer_id = p_id then (x.t).seller_id else (x.t).buyer_id end))
           order by (x.t).last_at desc, (x.t).id desc)
      -- the newest 200 of each side through its own index (buyer_id / seller_id, last_at desc), then the newest 200
      -- of the two: an account is never both sides of one thread, and nothing sorts every thread it ever had
      from (select u.t from ((select t from market_threads t where t.buyer_id = p_id order by t.last_at desc, t.id desc limit 200)
                             union all
                             (select t from market_threads t where t.seller_id = p_id order by t.last_at desc, t.id desc limit 200)) u
             order by (u.t).last_at desc, (u.t).id desc limit 200) x), '[]'::jsonb));
end $$;

-- ── stg7-1: the account's listings, a page at a time, and one of them ─────────────────────────────────────────────
drop function if exists public.market_my_listings(text, text);
create or replace function public.market_my_listings(p_id text, p_token text, p_before text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare a_closed integer := -1; a_ts timestamptz := 'infinity'; a_id bigint := 0; v_ids bigint[]; v_next text;
        v_last market_listings%rowtype;
begin
  perform _mkt_enter(p_id, p_token);
  -- the cursor (bh9 stg7-1): "<0 open | 1 sold or expired>.<updated_at in microseconds>.<id>" of the last row sent
  if p_before ~ '^[01]\.[0-9]{1,18}\.[0-9]{1,18}$' then
    a_closed := split_part(p_before, '.', 1)::integer;
    a_ts := 'epoch'::timestamptz + split_part(p_before, '.', 2)::bigint * interval '1 microsecond';
    a_id := split_part(p_before, '.', 3)::bigint;
  end if;
  select array_agg(z.id order by z.closed, z.updated_at desc, z.id desc) into v_ids
    from (select m.id, m.updated_at, (m.status in ('sold', 'expired'))::integer as closed
            from market_listings m
           where m.customer_id = p_id and m.status <> 'deleted'
             and (a_closed < 0
                  or (m.status in ('sold', 'expired'))::integer > a_closed
                  or ((m.status in ('sold', 'expired'))::integer = a_closed and (m.updated_at, m.id) < (a_ts, a_id)))
           order by (m.status in ('sold', 'expired'))::integer, m.updated_at desc, m.id desc
           limit 301) z;
  if coalesce(array_length(v_ids, 1), 0) > 300 then
    select * into v_last from market_listings where id = v_ids[300];
    v_next := (v_last.status in ('sold', 'expired'))::integer::text || '.'
              || floor(extract(epoch from v_last.updated_at) * 1000000)::bigint::text || '.' || v_last.id;
    v_ids := v_ids[1:300];
  end if;
  return jsonb_build_object(
    'items', coalesce((select jsonb_agg(_mkt_mine(l) order by o.ord)
                         from unnest(v_ids) with ordinality as o(id, ord) join market_listings l on l.id = o.id), '[]'::jsonb),
    'next', v_next,
    'limits', _mkt_limits(p_id));
end $$;

create or replace function public.market_my_listing(p_id text, p_token text, p_listing bigint) returns jsonb
language plpgsql security definer set search_path = public as $$
declare l market_listings%rowtype;
begin
  perform _mkt_enter(p_id, p_token);
  select * into l from market_listings where id = p_listing and customer_id = p_id and status <> 'deleted';
  if not found then raise exception 'MKT_GONE'; end if;
  return jsonb_build_object('listing', _mkt_mine(l));
end $$;

-- ── stg17-1: "Fits my height" matched as the website's badge matches ─────────────────────────────────────────────
-- A frame size as it is matched (the website's w1SizeKey): lower case, trimmed, without a unit at its end.
create or replace function public._mkt_size_key(p text) returns text
language sql immutable set search_path = public as $$
  select nullif(regexp_replace(regexp_replace(lower(regexp_replace(coalesce(p, ''), '^\s+|\s+$', '', 'g')),
                                              '\s*(cm|in|inch|inches|"|”)$', ''), '^\s+|\s+$', '', 'g'), '')
$$;
-- A list of sizes as sent (a JSON array of strings): up to 10, each as _mkt_size_key keeps it; null when none.
create or replace function public._mkt_size_list(p jsonb) returns text[]
language sql immutable set search_path = public as $$
  select case when jsonb_typeof(p) = 'array' then
    (select array_agg(z.s order by z.ord)
       from (select _mkt_size_key(e.val #>> '{}') as s, e.ord from jsonb_array_elements(p) with ordinality as e(val, ord)
              where jsonb_typeof(e.val) = 'string' and char_length(e.val #>> '{}') <= 20
                and _mkt_size_key(e.val #>> '{}') is not null
              order by e.ord limit 10) z)
  end
$$;
-- Whether a listing's frame size is in its chart's list (the website's w1ChartOf + w1Fits): road, gravel and
-- time-trial bikes read the road list, mountain, city and electric bikes the hybrid list, anything else never fits.
create or replace function public._mkt_size_fits(p_cat text, p_facts jsonb, p_road text[], p_hybrid text[]) returns boolean
language sql immutable set search_path = public as $$
  select coalesce(case
    when p_cat in ('cycling-bike-road', 'cycling-bike-gravel', 'cycling-bike-tt')
      then _mkt_size_key(coalesce(p_facts->>'frame_size', p_facts->>'size')) = any (p_road)
    when p_cat in ('cycling-bike-mountain', 'cycling-bike-city', 'cycling-bike-electric')
      then _mkt_size_key(coalesce(p_facts->>'frame_size', p_facts->>'size')) = any (p_hybrid)
  end, false)
$$;

-- (20261201235000, with sizes_by_chart and the sizes kept without their unit)
create or replace function public._mkt_filters(p jsonb) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_sport text; v_cat text; o jsonb := '{}'::jsonb; v_shop bigint; v_likes text[]; v_sizes text[];
begin
  if p is null or jsonb_typeof(p) <> 'object' then p := '{}'::jsonb; end if;
  if jsonb_typeof(p->'sport') = 'string' then v_sport := p->>'sport'; end if;
  if jsonb_typeof(p->'category') = 'string' then v_cat := p->>'category'; end if;
  if v_sport is not null or v_cat is not null then
    o := o || jsonb_build_object('cats', coalesce((select jsonb_agg(c.slug) from market_categories c
                                                   where (v_sport is null or c.parent = v_sport) and (v_cat is null or c.slug = v_cat)), '[]'::jsonb));
  end if;
  if jsonb_typeof(p->'kind') = 'string' and p->>'kind' in ('private', 'shop', 'company') then o := o || jsonb_build_object('kind', p->>'kind'); end if;
  if jsonb_typeof(p->'city') = 'string' and p->>'city' = any (_mkt_cities()) then o := o || jsonb_build_object('city', p->>'city'); end if;
  if jsonb_typeof(p->'condition') = 'string' and p->>'condition' in ('new', 'excellent', 'very_good', 'good', 'fair', 'parts') then
    o := o || jsonb_build_object('condition', p->>'condition');
  end if;
  o := o || jsonb_build_object('min', _mkt_num(p->'price_min', 0, 0, 500000)::integer,
                               'max', _mkt_num(p->'price_max', 500000, 0, 500000)::integer,
                               'ships', coalesce(p->'ships' = 'true'::jsonb, false));
  if jsonb_typeof(p->'q') = 'string' then
    -- up to five words, each as the search text keeps words (_ask_norm); only the start of a long text is read
    select array_agg('%' || z.w || '%') into v_likes
      from (select _ask_norm(e.w) as w
              from regexp_split_to_table(left(_ask_text(left(p->>'q', 400)), 80), ' ') with ordinality as e(w, ord)
             where _ask_norm(e.w) <> '' order by e.ord limit 5) z;
    if v_likes is not null then o := o || jsonb_build_object('likes', to_jsonb(v_likes)); end if;
  end if;
  if jsonb_typeof(p->'shop') = 'string' then
    select h.id into v_shop from market_shops h where h.slug = p->>'shop' and h.status = 'approved';
    o := o || jsonb_build_object('shop', coalesce(v_shop, -1));   -- no such shop: nothing to list
  end if;
  -- a size is kept as it is matched: lower case, without its unit (_mkt_size_key; bh9 stg17-1)
  if jsonb_typeof(p->'sizes') = 'array' then
    v_sizes := _mkt_size_list(p->'sizes');
    if v_sizes is not null then o := o || jsonb_build_object('sizes', to_jsonb(v_sizes)); end if;
  end if;
  -- {road: [...], hybrid: [...]}: each chart's own sizes (the website's "Fits my height" with no bike type chosen)
  if jsonb_typeof(p->'sizes_by_chart') = 'object'
     and (_mkt_size_list(p->'sizes_by_chart'->'road') is not null or _mkt_size_list(p->'sizes_by_chart'->'hybrid') is not null) then
    o := o || jsonb_build_object('sizes_by_chart', jsonb_build_object(
                'road', coalesce(to_jsonb(_mkt_size_list(p->'sizes_by_chart'->'road')), '[]'::jsonb),
                'hybrid', coalesce(to_jsonb(_mkt_size_list(p->'sizes_by_chart'->'hybrid')), '[]'::jsonb)));
  end if;
  return o;
end $$;

-- (20261201235000, keeping sizes_by_chart)
create or replace function public._mkt_search_q(p jsonb) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare o jsonb := '{}'::jsonb; k text;
begin
  if p is null or jsonb_typeof(p) <> 'object' then return o; end if;
  foreach k in array array['q', 'sport', 'category', 'kind', 'city', 'condition', 'shop', 'sort'] loop
    if jsonb_typeof(p->k) = 'string' and btrim(p->>k) <> '' then o := o || jsonb_build_object(k, left(p->>k, 80)); end if;
  end loop;
  foreach k in array array['price_min', 'price_max'] loop
    if _mkt_num(p->k, null, 0, 500000) is not null then o := o || jsonb_build_object(k, _mkt_num(p->k, null, 0, 500000)::integer); end if;
  end loop;
  if p->'ships' = 'true'::jsonb then o := o || '{"ships": true}'::jsonb; end if;
  if jsonb_typeof(p->'sizes') = 'array' and _mkt_filters(p) ? 'sizes' then o := o || jsonb_build_object('sizes', _mkt_filters(p)->'sizes'); end if;
  if _mkt_filters(p) ? 'sizes_by_chart' then o := o || jsonb_build_object('sizes_by_chart', _mkt_filters(p)->'sizes_by_chart'); end if;
  return o;
end $$;

-- (20261201235000, the sizes by chart through _mkt_size_fits)
create or replace function public._mkt_search_count(p jsonb, p_since timestamptz) returns integer
language plpgsql stable security definer set search_path = public set plan_cache_mode = force_custom_plan as $$
declare f jsonb := _mkt_filters(p); v_cats text[]; v_kind text := f->>'kind'; v_city text := f->>'city';
        v_cond text := f->>'condition'; v_min integer := (f->>'min')::integer; v_max integer := (f->>'max')::integer;
        v_likes text[]; v_shop bigint := (f->>'shop')::bigint; v_ships boolean := (f->>'ships')::boolean; v_sizes text[]; v_sizes_h text[];
        v_company boolean := _mkt_company_on(); n integer;
begin
  if f ? 'cats' then v_cats := coalesce((select array_agg(x) from jsonb_array_elements_text(f->'cats') x), '{}'); end if;
  if f ? 'likes' then v_likes := (select array_agg(x) from jsonb_array_elements_text(f->'likes') x); end if;
  -- the sizes by chart (bh9 stg17-1): a road bike reads the road list, a mountain, city or electric bike the hybrid list;
  -- the older one list (p.sizes) is read for both charts
  if f ? 'sizes_by_chart' then
    v_sizes := coalesce((select array_agg(x) from jsonb_array_elements_text(f->'sizes_by_chart'->'road') x), '{}');
    v_sizes_h := coalesce((select array_agg(x) from jsonb_array_elements_text(f->'sizes_by_chart'->'hybrid') x), '{}');
  elsif f ? 'sizes' then
    v_sizes := (select array_agg(x) from jsonb_array_elements_text(f->'sizes') x); v_sizes_h := v_sizes;
  end if;
  select count(*) into n from (
    select 1 from market_listings l
     where l.status in ('live', 'reserved') and l.sort_at > coalesce(p_since, '-infinity'::timestamptz)
       and (v_company or l.seller_kind <> 'company')
       and (v_cats is null or l.category = any (v_cats))
       and (v_kind is null or l.seller_kind = v_kind)
       and ((not v_ships and (v_city is null or l.city = v_city)) or (v_ships and (l.ships or l.city is not distinct from v_city)))
       and (v_cond is null or l.condition = v_cond)
       and l.price >= v_min and l.price <= v_max
       and (v_shop is null or l.shop_id = v_shop)
       and (v_likes is null or l.search_text like all (v_likes))
       and (v_sizes is null or _mkt_size_fits(l.category, l.facts, v_sizes, v_sizes_h))
     limit 99) x;
  return n;
end $$;

-- (20261201235000, the sizes by chart through _mkt_size_fits)
create or replace function public.market_browse(p jsonb default '{}'::jsonb) returns jsonb
language plpgsql stable security definer set search_path = public set plan_cache_mode = force_custom_plan as $$
declare
  f jsonb; v_sport text; v_kind text; v_city text; v_cond text; v_min integer; v_max integer; v_likes text[];
  v_sort text := 'new'; v_limit integer; v_shop bigint; v_after text; v_cats text[]; v_on text[]; v_ships boolean;
  v_sizes text[]; v_sizes_h text[]; v_company boolean := _mkt_company_on();
  a_ts timestamptz := 'infinity'; a_price integer; a_id bigint := 0; v_ids bigint[]; v_next text; v_last market_listings%rowtype;
begin
  if p is null or jsonb_typeof(p) <> 'object' then p := '{}'::jsonb; end if;
  f := _mkt_filters(p);
  if jsonb_typeof(p->'sport') = 'string' then v_sport := p->>'sport'; end if;
  if f ? 'cats' then v_cats := coalesce((select array_agg(x) from jsonb_array_elements_text(f->'cats') x), '{}'); end if;
  v_kind := f->>'kind'; v_city := f->>'city'; v_cond := f->>'condition';
  v_min := (f->>'min')::integer; v_max := (f->>'max')::integer; v_ships := (f->>'ships')::boolean;
  if f ? 'likes' then v_likes := (select array_agg(x) from jsonb_array_elements_text(f->'likes') x); end if;
  -- the sizes by chart (bh9 stg17-1): a road bike reads the road list, a mountain, city or electric bike the hybrid list;
  -- the older one list (p.sizes) is read for both charts
  if f ? 'sizes_by_chart' then
    v_sizes := coalesce((select array_agg(x) from jsonb_array_elements_text(f->'sizes_by_chart'->'road') x), '{}');
    v_sizes_h := coalesce((select array_agg(x) from jsonb_array_elements_text(f->'sizes_by_chart'->'hybrid') x), '{}');
  elsif f ? 'sizes' then
    v_sizes := (select array_agg(x) from jsonb_array_elements_text(f->'sizes') x); v_sizes_h := v_sizes;
  end if;
  v_shop := (f->>'shop')::bigint;
  if jsonb_typeof(p->'sort') = 'string' and p->>'sort' in ('new', 'price_asc', 'price_desc') then v_sort := p->>'sort'; end if;
  v_limit := _mkt_num(p->'limit', 24, 1, 24)::integer;
  -- the cursor: "<sort_at in microseconds>.<id>" by date, "<price>.<id>" by price (see 20261121300000)
  a_price := case when v_sort = 'price_asc' then -1 else 500001 end;
  if jsonb_typeof(p->'after') = 'string' then
    v_after := p->>'after';
    if v_sort = 'new' and v_after ~ '^[0-9]{1,18}\.[0-9]{1,18}$' then
      a_ts := 'epoch'::timestamptz + split_part(v_after, '.', 1)::bigint * interval '1 microsecond';
      a_id := split_part(v_after, '.', 2)::bigint;
    elsif v_sort <> 'new' and v_after ~ '^[0-9]{1,6}\.[0-9]{1,18}$' then
      a_price := split_part(v_after, '.', 1)::integer;
      a_id := split_part(v_after, '.', 2)::bigint;
    end if;
  end if;

  if v_sort = 'new' then
    select array_agg(x.id order by x.sort_at desc, x.id desc) into v_ids
      from (select u.id, u.sort_at
              from unnest(array['live', 'reserved']) as st(status)
             cross join lateral (
                    select l.id, l.sort_at from market_listings l
                     where l.status = st.status
                       and (v_company or l.seller_kind <> 'company')
                       and (v_cats is null or l.category = any (v_cats))
                       and (v_kind is null or l.seller_kind = v_kind)
                       and ((not v_ships and (v_city is null or l.city = v_city)) or (v_ships and (l.ships or l.city is not distinct from v_city)))
                       and (v_cond is null or l.condition = v_cond)
                       and l.price >= v_min and l.price <= v_max
                       and (v_shop is null or l.shop_id = v_shop)
                       and (v_likes is null or l.search_text like all (v_likes))
                       and (v_sizes is null or _mkt_size_fits(l.category, l.facts, v_sizes, v_sizes_h))
                       and (l.sort_at, l.id) < (a_ts, a_id)
                     order by l.sort_at desc, l.id desc limit v_limit + 1) u
             order by u.sort_at desc, u.id desc limit v_limit + 1) x;
  elsif v_sort = 'price_asc' then
    select array_agg(x.id order by x.price asc, x.id desc) into v_ids
      from (select u.id, u.price
              from unnest(array['live', 'reserved']) as st(status)
             cross join lateral (
                    select l.id, l.price from market_listings l
                     where l.status = st.status
                       and (v_company or l.seller_kind <> 'company')
                       and (v_cats is null or l.category = any (v_cats))
                       and (v_kind is null or l.seller_kind = v_kind)
                       and ((not v_ships and (v_city is null or l.city = v_city)) or (v_ships and (l.ships or l.city is not distinct from v_city)))
                       and (v_cond is null or l.condition = v_cond)
                       and l.price >= v_min and l.price <= v_max
                       and (v_shop is null or l.shop_id = v_shop)
                       and (v_likes is null or l.search_text like all (v_likes))
                       and (v_sizes is null or _mkt_size_fits(l.category, l.facts, v_sizes, v_sizes_h))
                       and l.price >= a_price and (l.price > a_price or l.id < a_id)
                     order by l.price asc, l.id desc limit v_limit + 1) u
             order by u.price asc, u.id desc limit v_limit + 1) x;
  else
    select array_agg(x.id order by x.price desc, x.id desc) into v_ids
      from (select u.id, u.price
              from unnest(array['live', 'reserved']) as st(status)
             cross join lateral (
                    select l.id, l.price from market_listings l
                     where l.status = st.status
                       and (v_company or l.seller_kind <> 'company')
                       and (v_cats is null or l.category = any (v_cats))
                       and (v_kind is null or l.seller_kind = v_kind)
                       and ((not v_ships and (v_city is null or l.city = v_city)) or (v_ships and (l.ships or l.city is not distinct from v_city)))
                       and (v_cond is null or l.condition = v_cond)
                       and l.price >= v_min and l.price <= v_max
                       and (v_shop is null or l.shop_id = v_shop)
                       and (v_likes is null or l.search_text like all (v_likes))
                       and (v_sizes is null or _mkt_size_fits(l.category, l.facts, v_sizes, v_sizes_h))
                       and l.price <= a_price and (l.price < a_price or l.id < a_id)
                     order by l.price desc, l.id desc limit v_limit + 1) u
             order by u.price desc, u.id desc limit v_limit + 1) x;
  end if;

  if coalesce(array_length(v_ids, 1), 0) > v_limit then
    select * into v_last from market_listings where id = v_ids[v_limit];
    v_next := case when v_sort = 'new' then floor(extract(epoch from v_last.sort_at) * 1000000)::bigint::text
                   else v_last.price::text end || '.' || v_last.id;
    v_ids := v_ids[1:v_limit];
  end if;

  -- the product types with something on sale (see 20261121300000): one probe each; ours only while shown
  select coalesce(array_agg(c.slug), '{}') into v_on
    from market_categories c join market_categories sp on sp.slug = c.parent
   where c.visible and sp.visible
     and (select 1 from market_listings l
           where l.category = c.slug and l.status in ('live', 'reserved') and (v_shop is null or l.shop_id = v_shop)
             and (v_company or l.seller_kind <> 'company')
           order by l.status limit 1) is not null;

  return jsonb_build_object(
    'items', coalesce((select jsonb_agg(_mkt_card(l) order by o.ord)
                         from unnest(v_ids) with ordinality as o(id, ord) join market_listings l on l.id = o.id), '[]'::jsonb),
    'next', v_next,
    'sports', coalesce((select jsonb_agg(s.slug order by s.sort, s.slug) from market_categories s
                         where s.parent is null
                           and exists (select 1 from market_categories c where c.parent = s.slug and c.slug = any (v_on))), '[]'::jsonb),
    'categories', case when v_sport is null then '[]'::jsonb else
                  coalesce((select jsonb_agg(c.slug order by c.sort, c.slug) from market_categories c
                             where c.parent = v_sport and c.slug = any (v_on)), '[]'::jsonb) end);
end $$;

-- ── Who may run what ─────────────────────────────────────────────────────────────────────────────────────────────
revoke all on function public._cbk_prices() from public, anon, authenticated;
revoke all on function public.custom_bike_request(jsonb) from public;
grant execute on function public.custom_bike_request(jsonb) to anon, authenticated;
revoke all on function public.staff_custom_bike_list(text, bigint) from public, anon;
grant execute on function public.staff_custom_bike_list(text, bigint) to authenticated;
do $grants$
declare f text;
begin
  foreach f in array array['public.market_threads(text,text,bigint)', 'public.market_my_listings(text,text,text)',
                           'public.market_my_listing(text,text,bigint)', 'public.market_browse(jsonb)'] loop
    execute format('revoke all on function %s from public', f);
    execute format('grant execute on function %s to anon, authenticated', f);
  end loop;
  foreach f in array array['public._mkt_size_key(text)', 'public._mkt_size_list(jsonb)',
                           'public._mkt_size_fits(text,jsonb,text[],text[])', 'public._mkt_filters(jsonb)',
                           'public._mkt_search_q(jsonb)', 'public._mkt_search_count(jsonb,timestamptz)'] loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
  end loop;
end $grants$;

insert into supabase_migrations.schema_migrations (version, name)
values ('20261210000300', 'bh9_r2stg')
on conflict do nothing;

-- ── Checks ───────────────────────────────────────────────────────────────────────────────────────────────────────
do $chk$
declare f text;
begin
  foreach f in array array[
      'public.custom_bike_request(jsonb)', 'public.staff_custom_bike_list(text,bigint)',
      'public.market_threads(text,text,bigint)', 'public.market_my_listings(text,text,text)',
      'public.market_my_listing(text,text,bigint)', 'public.market_browse(jsonb)', 'public._mkt_filters(jsonb)',
      'public._mkt_search_q(jsonb)', 'public._mkt_search_count(jsonb,timestamptz)'] loop
    if not exists (select 1 from pg_proc p where p.oid = f::regprocedure and p.prosecdef
                     and exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c like 'search_path=%')) then
      raise exception '% is missing, or lost SECURITY DEFINER or its search_path', f;
    end if;
  end loop;
  foreach f in array array['public._cbk_prices()', 'public._mkt_size_key(text)', 'public._mkt_size_list(jsonb)',
                           'public._mkt_size_fits(text,jsonb,text[],text[])'] loop
    if not exists (select 1 from pg_proc p where p.oid = f::regprocedure
                     and exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c like 'search_path=%')) then
      raise exception '% is missing, or has no search_path', f;
    end if;
  end loop;
  foreach f in array array['public._cbk_prices()', 'public._mkt_size_key(text)', 'public._mkt_size_list(jsonb)',
                           'public._mkt_size_fits(text,jsonb,text[],text[])', 'public._mkt_filters(jsonb)',
                           'public._mkt_search_q(jsonb)', 'public._mkt_search_count(jsonb,timestamptz)'] loop
    if has_function_privilege('anon', f, 'execute') or has_function_privilege('authenticated', f, 'execute') then
      raise exception '% is executable by a client', f;
    end if;
  end loop;
  foreach f in array array['public.custom_bike_request(jsonb)', 'public.market_threads(text,text,bigint)',
                           'public.market_my_listings(text,text,text)', 'public.market_my_listing(text,text,bigint)',
                           'public.market_browse(jsonb)'] loop
    if not has_function_privilege('anon', f, 'execute') then raise exception 'the website cannot reach %', f; end if;
  end loop;
  if has_function_privilege('anon', 'public.staff_custom_bike_list(text,bigint)', 'execute')
     or not has_function_privilege('authenticated', 'public.staff_custom_bike_list(text,bigint)', 'execute') then
    raise exception 'staff_custom_bike_list is open to anon, or closed to staff';
  end if;
  if to_regprocedure('public.market_threads(text,text)') is not null
     or to_regprocedure('public.market_my_listings(text,text)') is not null
     or to_regprocedure('public.staff_custom_bike_list(text)') is not null then
    raise exception 'an old signature is still there';
  end if;
end $chk$;

commit;

notify pgrst, 'reload schema';

-- check: select proname, pg_get_function_identity_arguments(oid) from pg_proc where proname in ('market_threads',
--   'market_my_listings', 'market_my_listing', 'staff_custom_bike_list', '_cbk_prices', '_mkt_size_fits') order by 1;
