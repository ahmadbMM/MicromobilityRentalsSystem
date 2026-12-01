-- ============================================================================
-- Store + Marketplace round 2: the database (the owner's picks, 2026-12-01). One file for BOTH databases: production
-- (the store's catalogue only, no orders or payments; the Marketplace switched off) and staging (everything).
-- Nothing here switches anything on: marketplace.on, marketplace.company_on and the store stay as staff left them.
--
-- What and why (the build brief's "database contract", items 1 to 13):
--  1. market_listings.condition takes 'very_good' (K14-A: New, Excellent, Very good, Good, Fair, For parts):
--     the column's check, _mkt_apply and the grid's filter.
--  2. market_listings.ships ("Can ship within KSA", K19): the form key 'ships'; market_browse p.ships = true lists
--     the listings that ship OR are in p.city ("Ships to my city"); 'ships' on the card, the page and the seller's own.
--  3. market_listings.sort_at (K11 "Refresh to top"): set when a listing is published or renewed (the trigger
--     market_listings_sort: published_at set, or expires_at moved later) and by the new action 'bump' of
--     market_listing_state (live or reserved, once in 7 days: MKT_LIMIT: bump). The grid's "newest" order and its
--     cursor read sort_at (index market_listings_sort); backfilled from published_at. Editing never moves a listing.
--     _mkt_mine answers 'bump_next_at' (null: may bump now).
--  4. market_listing_state(p_id, p_token, p_listing, p_action, p_price, p_thread): with 'sold', p_thread is the
--     buyer's thread (one of this listing's, else MKT_INPUT: thread; null = "Someone else"), kept in
--     market_listings.sold_thread_id (cleared when the sale falls through). The 5-argument version is dropped.
--  5. Saved listings (hearts): market_saves; market_save, market_saved.
--  6. Offers (K07-A): market_messages.kind 'offer' with amount, offer_status, offer_expires (24 h);
--     market_offer_make (the buyer; opens the thread when there is none), market_offer_answer (the other side:
--     accept | decline | counter). Nothing is reserved or sold by an offer. market_thread_get's messages say kind,
--     amount, offer_status (open | accepted | declined | countered | expired), offer_expires, offer_mine.
--  7. The seller card's signals (K09-A) in market_listing_get().seller: since (the account's year), sold,
--     reply_hours (median of the last 90 days' first replies; null under 3), and a shop's cr_no.
--  8. Saved searches (K12): market_searches (20 per account); market_search_save, market_searches_list (new_count:
--     on sale and put on top after seen_at, at most 99), market_search_seen, market_search_delete. NO push: the
--     booking app's push consent has two categories only ("My rides", "Community": push_prefs, 20261114000200) and
--     neither is a Marketplace alert, so no consent category fits and none is added (the brief's rule). The new
--     matches show as the dot in the account; last_alert_at stays for a later push with its own consent.
--  9. Paid workshop checks (B06): market_check_requests; setting marketplace.check_price (JSON null = off);
--     market_check_request; market_my_listings' items gain 'check'; market_listing_get gains 'checklist' while the
--     listing's "Checked by our team" is the one the last done check set. Staff: staff_market_checks,
--     staff_market_check_set (booked | done | cancelled; done sets the listing's checked_at / checked_by).
-- 10. marketplace.company_on (false): while false the grid, the index, a listing's page, the saved lists and the
--     search counts leave out seller_kind 'company' (ex-rental bikes are sold in the Store only, G02 + B03-A);
--     market_me answers 'company_on' (and 'check_price').
-- 11. market_browse p.sizes: up to 10 sizes, matched on lower(frame_size or size).
-- 13. The store (store_products, where the table exists: both databases have it): ex_rental, grade, rentals_count,
--     serviced_on, checklist ([{en, ar}], _store_checklist_ok), rental_type, kit (warranty_months is already there,
--     20261119400000). The website reads store_products itself (row security: live and preview products), so the
--     columns are there for it as they are added; the staff editor writes the table under its admin policies.
--     Setting store.tabby_line (false). The Store's "free delivery over" lines read the existing store.delivery.freeOver
--     (what the database charges by), so there is no new key for it (the lead, 2026-12-01).
-- Also: staff_market_counts answers 'checks' (requests waiting) and 'company_on'; market_events takes the actions
-- 'bump', 'check_request' and 'check_set'.
--
-- Beyond the letter of the contract (each written in the builder's result file, r2/results/R.md):
--   * an offer from either side counters EVERY open offer of the thread (so one is open at a time in a thread);
--   * market_check_request takes a live listing only, a preferred date from today to 60 days on, one open request
--     (requested or booked) per listing (MKT_DUP: check), 3 requests an account a day (MKT_LIMIT: checks), and
--     MKT_STATE while marketplace.check_price is not set; the price is the setting's at the time of the request;
--   * market_check_requests.staff_note keeps the note staff_market_check_set is sent;
--   * a saved listing must be one the account may see and not its own (MKT_GONE / MKT_OWN); 500 saves at most
--     (MKT_LIMIT: saves); a saved search with the same filters as one the account has replaces its label;
--   * _mkt_card answers 'ships', 'sort_at' and 'wheel_size' (facts->>'wheel_size', for the website card's "M · 700c · Very good");
--     _mkt_mine 'ships', 'sort_at', 'bump_next_at', 'sold_thread_id', 'check'.
--
-- Rebuilt from the text in this repo (20261121300000_marketplace.sql, 20261121300100_marketplace_staff.sql), each
-- keeping SECURITY DEFINER, its search_path and its grants: _mkt_apply, _mkt_store, _mkt_card, _mkt_mine,
-- market_me, market_browse, market_listing_get, market_index, market_thread_get, market_listing_state (now 6
-- arguments), staff_market_counts.
--
-- Rollback:
--   drop function public.market_save(text,text,bigint,boolean), public.market_saved(text,text),
--     public.market_offer_make(text,text,bigint,integer,text), public.market_offer_answer(text,text,bigint,text,integer),
--     public.market_search_save(text,text,jsonb,text), public.market_searches_list(text,text),
--     public.market_search_seen(text,text,bigint), public.market_search_delete(text,text,bigint),
--     public.market_check_request(text,text,bigint,date,text), public.staff_market_checks(text),
--     public.staff_market_check_set(bigint,text,jsonb), public._mkt_company_on(), public._mkt_check_price(),
--     public._mkt_filters(jsonb), public._mkt_search_count(jsonb,timestamptz), public._mkt_search_q(jsonb),
--     public._mkt_visible(public.market_listings), public._mkt_seller_signals(public.market_listings),
--     public._mkt_msg(public.market_messages,text), public._mkt_offer_say(text,public.market_threads,integer),
--     public._mkt_sort_stamp(), public.market_listing_state(text,text,bigint,text,integer,bigint);
--   then re-run 20261121300000_marketplace.sql and 20261121300100_marketplace_staff.sql (they put back every function
--   rebuilt here, the 5-argument market_listing_state, the condition and event checks; with 'very_good' listings
--   present set them to 'good' first, and offers deleted first: delete from market_messages where kind = 'offer');
--   drop table public.market_check_requests, public.market_searches, public.market_saves;
--   alter table public.market_messages drop column kind, drop column amount, drop column offer_status, drop column offer_expires;
--   alter table public.market_listings drop column ships, drop column sort_at, drop column sold_thread_id;
--   drop index if exists market_listings_sort;
--   delete from site_content where key in ('marketplace.company_on', 'marketplace.check_price', 'store.tabby_line');
--   alter table public.store_products drop column ex_rental, drop column grade, drop column rentals_count, drop column serviced_on,
--     drop column checklist, drop column rental_type, drop column kit; drop function public._store_checklist_ok(jsonb);
--   delete from supabase_migrations.schema_migrations where version = '20261201230000';
-- Note: 20261121300100's own checks count 17 staff_market_* functions; after this file there are 19, so that file
-- cannot be re-run as it stands without its count raised.
-- Idempotent: run twice, the second run changes nothing (settings staff changed are left as they are).
-- Tested on a local Postgres only (stub + tests in the session's scratch folder r2/db), never a remote database.
-- Run supabase/checks/security-attributes.sql after.
-- ============================================================================

begin;
set local lock_timeout = '5s';

do $need$
begin
  if to_regclass('public.market_listings') is null or to_regprocedure('public._mkt_account_lock(text)') is null
     or to_regprocedure('public.staff_market_mode()') is null then
    raise exception 'apply 20261121300000_marketplace.sql and 20261121300100_marketplace_staff.sql first';
  end if;
end $need$;

-- ── 1-4. Listing columns ─────────────────────────────────────────────────────────────────────────────────────────
alter table public.market_listings drop constraint if exists market_listings_condition_check;
alter table public.market_listings add constraint market_listings_condition_check
  check (condition is null or condition in ('new', 'excellent', 'very_good', 'good', 'fair', 'parts'));
alter table public.market_listings add column if not exists ships boolean not null default false;
alter table public.market_listings add column if not exists sort_at timestamptz;
alter table public.market_listings add column if not exists sold_thread_id bigint
  references public.market_threads(id) on delete set null;
-- the backfill must not touch updated_at ("My listings" is ordered by it): the stamp trigger is off for it alone
alter table public.market_listings disable trigger market_listings_stamp;
update public.market_listings set sort_at = published_at where sort_at is null and published_at is not null;
alter table public.market_listings enable trigger market_listings_stamp;
create index if not exists market_listings_sort on public.market_listings (status, sort_at desc, id desc);

-- sort_at: the time a listing went (back) to the top. Published (published_at set) or renewed (expires_at moved
-- later): now. Nothing else moves it but the seller's bump (market_listing_state 'bump').
create or replace function public._mkt_sort_stamp() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    new.sort_at := coalesce(new.sort_at, new.published_at);
  elsif new.published_at is not null and new.published_at is distinct from old.published_at then
    new.sort_at := new.published_at;
  elsif new.expires_at is not null and new.expires_at > coalesce(old.expires_at, '-infinity'::timestamptz) then
    new.sort_at := now();
  end if;
  return new;
end $$;
drop trigger if exists market_listings_sort on public.market_listings;
create trigger market_listings_sort before insert or update on public.market_listings
  for each row execute function public._mkt_sort_stamp();

alter table public.market_events drop constraint if exists market_events_action_check;
alter table public.market_events add constraint market_events_action_check check (action in (
  'publish', 'hold', 'release', 'hide', 'restore', 'check', 'uncheck', 'edit', 'reserve', 'unreserve', 'sold',
  'unsold', 'renew', 'expire', 'delete', 'report', 'report_set', 'thread_read', 'wa_share', 'block', 'unblock',
  'note', 'strike', 'unstrike', 'suspend', 'unsuspend', 'met', 'unmet', 'shop_apply', 'shop_approve',
  'shop_reject', 'shop_suspend', 'shop_restore', 'shop_edit', 'shop_contact', 'commission', 'category_save',
  'company_save', 'bump', 'check_request', 'check_set'));

-- ── 6. Offers: market_messages ───────────────────────────────────────────────────────────────────────────────────
alter table public.market_messages add column if not exists kind text not null default 'text';
alter table public.market_messages add column if not exists amount integer;
alter table public.market_messages add column if not exists offer_status text;
alter table public.market_messages add column if not exists offer_expires timestamptz;
alter table public.market_messages drop constraint if exists market_messages_kind_check;
alter table public.market_messages add constraint market_messages_kind_check check (kind in ('text', 'offer'));
alter table public.market_messages drop constraint if exists market_messages_offer_check;
alter table public.market_messages add constraint market_messages_offer_check check (
     (kind = 'text' and amount is null and offer_status is null and offer_expires is null)
  or (kind = 'offer' and amount between 1 and 500000 and offer_status in ('open', 'accepted', 'declined', 'countered')
      and offer_expires is not null));

-- ── 5, 8, 9. New tables ──────────────────────────────────────────────────────────────────────────────────────────
create table if not exists public.market_saves (
  customer_id text not null references public.customers(id) on delete cascade,
  listing_id  bigint not null references public.market_listings(id) on delete cascade,
  created_at  timestamptz not null default now(),
  primary key (customer_id, listing_id)
);
create index if not exists market_saves_listing on public.market_saves (listing_id);
alter table public.market_saves enable row level security;
revoke all on public.market_saves from public, anon, authenticated;

create table if not exists public.market_searches (
  id            bigint generated always as identity primary key,
  customer_id   text not null references public.customers(id) on delete cascade,
  query         jsonb not null default '{}'::jsonb check (jsonb_typeof(query) = 'object' and pg_column_size(query) < 2000),
  label         text check (label is null or char_length(label) between 1 and 80),
  created_at    timestamptz not null default now(),
  seen_at       timestamptz not null default now(),
  last_alert_at timestamptz
);
create index if not exists market_searches_customer on public.market_searches (customer_id, created_at desc);
alter table public.market_searches enable row level security;
revoke all on public.market_searches from public, anon, authenticated;

create table if not exists public.market_check_requests (
  id             bigint generated always as identity primary key,
  listing_id     bigint not null references public.market_listings(id) on delete cascade,
  customer_id    text references public.customers(id) on delete set null,
  status         text not null default 'requested' check (status in ('requested', 'booked', 'done', 'cancelled')),
  price          integer not null check (price between 1 and 100000),
  preferred_date date not null,
  note           text check (note is null or char_length(note) <= 300),
  booked_for     date,
  checklist      jsonb not null default '[]'::jsonb check (jsonb_typeof(checklist) = 'array' and pg_column_size(checklist) < 8000),
  done_at        timestamptz,
  done_by        text check (done_by is null or char_length(done_by) <= 120),
  staff_note     text check (staff_note is null or char_length(staff_note) <= 300),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);
create index if not exists market_check_requests_listing on public.market_check_requests (listing_id, created_at desc);
create index if not exists market_check_requests_status on public.market_check_requests (status, created_at desc);
create unique index if not exists market_check_requests_one_open on public.market_check_requests (listing_id)
  where status in ('requested', 'booked');
alter table public.market_check_requests enable row level security;
revoke all on public.market_check_requests from public, anon, authenticated;
drop trigger if exists market_check_requests_touch on public.market_check_requests;
create trigger market_check_requests_touch before update on public.market_check_requests
  for each row execute function public._mkt_touch();

-- ── Settings ─────────────────────────────────────────────────────────────────────────────────────────────────────
insert into public.site_content (key, value, updated_by) values
  ('marketplace.company_on', 'false'::jsonb, 'migration 20261201230000'),
  ('marketplace.check_price', 'null'::jsonb, 'migration 20261201230000'),
  ('store.tabby_line', 'false'::jsonb, 'migration 20261201230000')
on conflict (key) do nothing;

-- ── Helpers ──────────────────────────────────────────────────────────────────────────────────────────────────────
-- Our own listings are shown: anything but an explicit true is off.
create or replace function public._mkt_company_on() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(_mkt_setting('company_on') = 'true'::jsonb, false)
$$;
-- The workshop check's price, or null while it is not set (the feature is off).
create or replace function public._mkt_check_price() returns integer
language sql stable security definer set search_path = public as $$
  select _mkt_num(_mkt_setting('check_price'), null, 1, 100000)::integer
$$;
-- A listing anyone may open: on sale, or sold in the last 14 days; ours only while they are shown.
create or replace function public._mkt_visible(l public.market_listings) returns boolean
language sql stable security definer set search_path = public as $$
  select (l.status in ('live', 'reserved') or (l.status = 'sold' and l.sold_at > now() - interval '14 days'))
     and (l.seller_kind <> 'company' or _mkt_company_on())
$$;

-- The grid's filters, read once (market_browse and the saved searches' counts read the same): each key that is not
-- of its shape is ignored. cats: the product types asked for (a sport's, or one; [] lists nothing), null for all.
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
  if jsonb_typeof(p->'sizes') = 'array' then
    select array_agg(z.s) into v_sizes
      from (select lower(btrim(e.val #>> '{}')) as s from jsonb_array_elements(p->'sizes') with ordinality as e(val, ord)
             where jsonb_typeof(e.val) = 'string' and btrim(e.val #>> '{}') <> '' and char_length(e.val #>> '{}') <= 20
             order by e.ord limit 10) z;
    if v_sizes is not null then o := o || jsonb_build_object('sizes', to_jsonb(v_sizes)); end if;
  end if;
  return o;
end $$;

-- A saved search's filters as kept: the grid's keys only, each of its shape.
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
  return o;
end $$;

-- How many listings on sale match a saved search and went to the top after p_since; at most 99.
create or replace function public._mkt_search_count(p jsonb, p_since timestamptz) returns integer
language plpgsql stable security definer set search_path = public set plan_cache_mode = force_custom_plan as $$
declare f jsonb := _mkt_filters(p); v_cats text[]; v_kind text := f->>'kind'; v_city text := f->>'city';
        v_cond text := f->>'condition'; v_min integer := (f->>'min')::integer; v_max integer := (f->>'max')::integer;
        v_likes text[]; v_shop bigint := (f->>'shop')::bigint; v_ships boolean := (f->>'ships')::boolean; v_sizes text[];
        v_company boolean := _mkt_company_on(); n integer;
begin
  if f ? 'cats' then v_cats := coalesce((select array_agg(x) from jsonb_array_elements_text(f->'cats') x), '{}'); end if;
  if f ? 'likes' then v_likes := (select array_agg(x) from jsonb_array_elements_text(f->'likes') x); end if;
  if f ? 'sizes' then v_sizes := (select array_agg(x) from jsonb_array_elements_text(f->'sizes') x); end if;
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
       and (v_sizes is null or lower(coalesce(l.facts->>'frame_size', l.facts->>'size')) = any (v_sizes))
     limit 99) x;
  return n;
end $$;

-- What a seller card says about the person behind a private or shop listing (K09-A), and nothing more: the year the
-- account was made, how many of its listings sold, and how fast it first answers a buyer (the median over the last
-- 90 days' threads; null with fewer than 3 answered). A shop adds its CR number (it is on its page already).
create or replace function public._mkt_seller_signals(l public.market_listings) returns jsonb
language sql stable security definer set search_path = public as $$
  select case when l.seller_kind in ('private', 'shop') and l.customer_id is not null then
    jsonb_build_object(
      'since', (select case when c.created_at ~ '^[0-9]{4}-' then left(c.created_at, 4) end from customers c where c.id = l.customer_id),
      'sold', (select count(*) from market_listings m where m.customer_id = l.customer_id and m.sold_at is not null)::integer,
      'reply_hours', (select case when count(*) >= 3 then round(percentile_cont(0.5) within group (order by z.h))::integer end
                        from (select extract(epoch from (min(m.created_at) - t.created_at)) / 3600.0 as h
                                from market_threads t join market_messages m on m.thread_id = t.id and m.side = 'seller'
                               where t.seller_id = l.customer_id and t.created_at > now() - interval '90 days'
                               group by t.id, t.created_at) z))
    || case when l.seller_kind = 'shop' then jsonb_build_object('cr_no', (select h.cr_no from market_shops h where h.id = l.shop_id))
            else '{}'::jsonb end
  else '{}'::jsonb end
$$;

-- One message as the person reading it sees it (thread_get, send, offers).
create or replace function public._mkt_msg(m public.market_messages, p_side text) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id', m.id, 'mine', m.side = p_side, 'body', m.body, 'at', m.created_at,
    'kind', m.kind, 'amount', m.amount,
    'offer_status', case when m.kind = 'offer' and m.offer_status = 'open' and m.offer_expires <= now() then 'expired'
                         else m.offer_status end,
    'offer_expires', m.offer_expires, 'offer_mine', m.kind = 'offer' and m.side = p_side)
$$;

-- An offer written in a thread the caller is in (the row locked by the caller): _mkt_say's rules, the listing on
-- sale, then every open offer of the thread is countered and the new one is open for 24 hours.
create or replace function public._mkt_offer_say(p_id text, t public.market_threads, p_amount integer) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_side text := case when t.buyer_id = p_id then 'buyer' else 'seller' end; lim jsonb; v_status text;
        m market_messages%rowtype; v_body text;
begin
  if _mkt_suspended(p_id) then raise exception 'MKT_SUSPENDED'; end if;
  perform _mkt_need_adult(p_id);
  if _mkt_blocked(t.buyer_id, t.seller_id) then raise exception 'MKT_BLOCKED'; end if;
  select l.status into v_status from market_listings l where l.id = t.listing_id;
  if v_status is null or v_status not in ('live', 'reserved') then raise exception 'MKT_STATE'; end if;
  if p_amount is null or p_amount not between 1 and 500000 then raise exception 'MKT_INPUT: amount'; end if;
  lim := _mkt_limits(p_id);
  if (lim->>'messages_used')::integer >= (lim->>'messages_day')::integer then raise exception 'MKT_LIMIT: messages'; end if;
  if v_side = 'buyer' and t.seller_msgs = 0 and t.buyer_msgs >= 3 then raise exception 'MKT_LIMIT: wait'; end if;
  update market_messages x set offer_status = 'countered'
   where x.thread_id = t.id and x.kind = 'offer' and x.offer_status = 'open' and x.offer_expires > now();
  v_body := 'Offer SAR ' || p_amount;
  insert into market_messages (thread_id, side, body, kind, amount, offer_status, offer_expires)
  values (t.id, v_side, v_body, 'offer', p_amount, 'open', now() + interval '24 hours') returning * into m;
  update market_threads x
     set last_at = m.created_at, last_side = v_side, last_body = left(v_body, 120),
         buyer_unread = case when v_side = 'buyer' then 0 else x.buyer_unread + 1 end,
         seller_unread = case when v_side = 'seller' then 0 else x.seller_unread + 1 end,
         buyer_msgs = x.buyer_msgs + case when v_side = 'buyer' then 1 else 0 end,
         seller_msgs = x.seller_msgs + case when v_side = 'seller' then 1 else 0 end
   where x.id = t.id;
  return _mkt_msg(m, v_side);
end $$;

-- ── Rebuilt: the form, the row, the card, the seller's own ───────────────────────────────────────────────────────
-- (20261121300000, with 'very_good' and 'ships')
create or replace function public._mkt_apply(l public.market_listings, p jsonb, p_staff boolean) returns public.market_listings
language plpgsql stable security definer set search_path = public as $$
declare v jsonb; s text; n numeric; v_allowed jsonb; v_cat_changed boolean := false; d jsonb; k text;
begin
  if p is null or jsonb_typeof(p) <> 'object' then return l; end if;
  if p ? 'category' then
    v := p->'category';
    if jsonb_typeof(v) = 'null' then
      v_cat_changed := l.category is not null; l.category := null;
    elsif jsonb_typeof(v) = 'string' and exists (
            select 1 from market_categories c join market_categories sp on sp.slug = c.parent
             where c.slug = (v #>> '{}') and c.visible and sp.visible) then
      v_cat_changed := l.category is distinct from (v #>> '{}'); l.category := v #>> '{}';
    else
      raise exception 'MKT_INPUT: category';
    end if;
  end if;
  if p ? 'title' then l.title := _mkt_text(p->'title', 'title', 80, not p_staff); end if;
  if p ? 'description' then l.description := _mkt_text(p->'description', 'description', 2000, not p_staff); end if;
  if p ? 'faults' then l.faults := _mkt_text(p->'faults', 'faults', 500, not p_staff); end if;
  if p ? 'condition' then
    v := p->'condition';
    if jsonb_typeof(v) = 'null' then l.condition := null;
    elsif jsonb_typeof(v) = 'string' and (v #>> '{}') in ('new', 'excellent', 'very_good', 'good', 'fair', 'parts') then
      l.condition := v #>> '{}';
    else raise exception 'MKT_INPUT: condition';
    end if;
  end if;
  if p ? 'price' then
    v := p->'price';
    if jsonb_typeof(v) = 'null' then l.price := null;
    else
      n := _mkt_num(v, null, 1, 500000);
      if n is null then raise exception 'MKT_INPUT: price'; end if;
      l.price := n::integer;
    end if;
  end if;
  if p ? 'negotiable' then
    v := p->'negotiable';
    if jsonb_typeof(v) = 'null' then l.negotiable := false;
    elsif jsonb_typeof(v) = 'boolean' then l.negotiable := (v #>> '{}')::boolean;
    else raise exception 'MKT_INPUT: negotiable';
    end if;
  end if;
  if p ? 'ships' then
    v := p->'ships';
    if jsonb_typeof(v) = 'null' then l.ships := false;
    elsif jsonb_typeof(v) = 'boolean' then l.ships := (v #>> '{}')::boolean;
    else raise exception 'MKT_INPUT: ships';
    end if;
  end if;
  if p ? 'city' then
    v := p->'city';
    if jsonb_typeof(v) = 'null' then l.city := null;
    elsif jsonb_typeof(v) = 'string' and (v #>> '{}') = any (_mkt_cities()) then l.city := v #>> '{}';
    else raise exception 'MKT_INPUT: city';
    end if;
  end if;
  if p ? 'serial' then
    v := p->'serial';
    if jsonb_typeof(v) = 'null' then l.serial := null;
    elsif jsonb_typeof(v) = 'string' then
      s := upper(regexp_replace(_ask_text(v #>> '{}'), '[[:space:]]+', '', 'g'));
      if s = '' then l.serial := null;
      elsif s ~ '^[A-Z0-9-]{4,40}$' then l.serial := s;
      else raise exception 'MKT_INPUT: serial';
      end if;
    else raise exception 'MKT_INPUT: serial';
    end if;
  end if;
  if p ? 'declarations' then
    v := p->'declarations';
    if jsonb_typeof(v) = 'null' then l.declarations := '{}'::jsonb;
    elsif jsonb_typeof(v) = 'object' then
      d := '{}'::jsonb;
      for k, v in select e.key, e.value from jsonb_each(p->'declarations') e loop
        if k not in ('complete', 'unmodified', 'speed_25', 'charger') or jsonb_typeof(v) not in ('boolean', 'null') then
          raise exception 'MKT_INPUT: declarations';
        end if;
        if v = 'true'::jsonb then d := d || jsonb_build_object(k, true); end if;
      end loop;
      l.declarations := d;
    else raise exception 'MKT_INPUT: declarations';
    end if;
  end if;
  -- the facts the category asks for (any of the seven while there is no category yet)
  select c.facts into v_allowed from market_categories c where c.slug = l.category;
  v_allowed := coalesce(v_allowed, '["brand", "model", "year", "frame_size", "wheel_size", "size", "for_whom"]'::jsonb);
  if p ? 'facts' then
    l.facts := _mkt_facts(p->'facts', v_allowed, not p_staff);
  elsif v_cat_changed then
    -- the category changed and the form sent no facts: the ones the new category does not ask for are dropped
    l.facts := coalesce((select jsonb_object_agg(e.key, e.value) from jsonb_each(l.facts) e where v_allowed ? e.key), '{}'::jsonb);
  end if;
  return l;
end $$;

-- (20261121300000, with ships; sort_at is the trigger's and the bump's)
create or replace function public._mkt_store(l public.market_listings) returns public.market_listings
language plpgsql security definer set search_path = public as $$
declare o market_listings%rowtype;
begin
  if l.id is null then
    insert into market_listings (seller_kind, customer_id, shop_id, category, title, description, condition, faults, price,
                                 negotiable, ships, city, facts, serial, declarations, photos, status)
    values (l.seller_kind, l.customer_id, l.shop_id, l.category, l.title, l.description, l.condition, l.faults, l.price,
            coalesce(l.negotiable, false), coalesce(l.ships, false), l.city, coalesce(l.facts, '{}'::jsonb), l.serial,
            coalesce(l.declarations, '{}'::jsonb), coalesce(l.photos, '[]'::jsonb), 'draft')
    returning * into o;
  else
    update market_listings m
       set seller_kind = l.seller_kind, shop_id = l.shop_id, category = l.category, title = l.title,
           description = l.description, condition = l.condition, faults = l.faults, price = l.price,
           negotiable = l.negotiable, ships = coalesce(l.ships, false), city = l.city, facts = l.facts, serial = l.serial,
           declarations = l.declarations, photos = l.photos, name_mode = l.name_mode, display_name = l.display_name,
           consent_at = l.consent_at, status = l.status, hold_reason = l.hold_reason, published_at = l.published_at,
           expires_at = l.expires_at, sold_at = l.sold_at, sold_price = l.sold_price, commission_pct = l.commission_pct,
           commission_due = l.commission_due, deleted_at = l.deleted_at
     where m.id = l.id
    returning * into o;
  end if;
  return o;
end $$;

-- (20261121300000, with ships, sort_at and wheel_size)
create or replace function public._mkt_card(l public.market_listings) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'id', l.id, 'title', l.title, 'price', l.price, 'negotiable', l.negotiable, 'condition', l.condition, 'city', l.city,
    'category', l.category, 'sport', (select c.parent from market_categories c where c.slug = l.category),
    'size', coalesce(l.facts->>'frame_size', l.facts->>'size'), 'wheel_size', l.facts->>'wheel_size', 'photo', l.photos->>0, 'status', l.status,
    'seller_kind', l.seller_kind, 'shop', case when l.seller_kind = 'shop' then _mkt_shop_ref(l.shop_id) end,
    'checked', l.checked_at is not null, 'published_at', l.published_at,
    'ships', l.ships, 'sort_at', l.sort_at)
$$;

-- (20261121300000, with ships, sort_at, bump_next_at, sold_thread_id and the workshop check)
create or replace function public._mkt_mine(l public.market_listings) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'id', l.id, 'status', l.status, 'seller_kind', l.seller_kind, 'category', l.category,
    'sport', (select c.parent from market_categories c where c.slug = l.category),
    'title', l.title, 'description', l.description, 'condition', l.condition, 'faults', l.faults, 'price', l.price,
    'negotiable', l.negotiable, 'city', l.city, 'facts', l.facts, 'serial', l.serial, 'declarations', l.declarations,
    'photos', l.photos, 'name_mode', l.name_mode, 'display_name', l.display_name,
    'hold_reason', case when l.status = 'held' then l.hold_reason end,
    'hidden_reason', case when l.status = 'hidden' then l.hidden_reason end,
    'published_at', l.published_at, 'expires_at', l.expires_at, 'sold_at', l.sold_at, 'sold_price', l.sold_price,
    'commission_pct', trim_scale(l.commission_pct), 'commission_due', l.commission_due, 'commission_received', l.commission_received,
    'checked_at', l.checked_at, 'renewable', _mkt_renewable(l),
    'threads', (select count(*) from market_threads t where t.listing_id = l.id),
    'unread', (select coalesce(sum(t.seller_unread), 0) from market_threads t
                where t.listing_id = l.id
                  and not exists (select 1 from market_blocks b where b.blocker_id = t.seller_id and b.blocked_id = t.buyer_id)),
    'created_at', l.created_at, 'updated_at', l.updated_at,
    'ships', l.ships, 'sort_at', l.sort_at, 'sold_thread_id', l.sold_thread_id,
    'bump_next_at', case when l.sort_at > now() - interval '7 days' then l.sort_at + interval '7 days' end,
    'check', (select jsonb_build_object('id', r.id, 'status', r.status, 'price', r.price, 'preferred_date', r.preferred_date,
                                        'booked_for', r.booked_for)
                from market_check_requests r where r.listing_id = l.id
               order by (r.status in ('requested', 'booked')) desc, r.created_at desc, r.id desc limit 1))
$$;

-- (20261121300000, with company_on and check_price)
create or replace function public.market_me(p_id text, p_token text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare s market_sellers%rowtype; h market_shops%rowtype; v_terms text := _mkt_terms();
begin
  perform _mkt_enter(p_id, p_token);
  select * into s from market_sellers where customer_id = p_id;
  select * into h from market_shops where owner_id = p_id;
  return jsonb_build_object(
    'on', _mkt_on(),
    'adult', _mkt_adult(p_id),
    'established', _mkt_established(p_id),
    'seller', jsonb_build_object('status', coalesce(s.status, 'ok'), 'terms_ok', coalesce(s.terms_version = v_terms, false)),
    'terms_version', v_terms,
    'names', jsonb_build_object('short', _mkt_short_name(p_id)),
    'has_whatsapp', _mkt_wa_of(p_id) is not null,
    'shop', case when h.id is not null then jsonb_build_object('id', h.id, 'slug', h.slug, 'status', h.status,
                                                               'name_en', h.name_en, 'name_ar', h.name_ar) end,
    'limits', _mkt_limits(p_id),
    'unread', _mkt_unread(p_id),
    'commission_pct', _mkt_pct(),
    'listing_days', _mkt_days(),
    'company_on', _mkt_company_on(),
    'check_price', _mkt_check_price());
end $$;

-- ── Rebuilt: the grid (20261121300000; the filters read by _mkt_filters; ships, sizes, very_good, company_on; the
--    "newest" order and its cursor by sort_at through market_listings_sort) ───────────────────────────────────────
create or replace function public.market_browse(p jsonb default '{}'::jsonb) returns jsonb
language plpgsql stable security definer set search_path = public set plan_cache_mode = force_custom_plan as $$
declare
  f jsonb; v_sport text; v_kind text; v_city text; v_cond text; v_min integer; v_max integer; v_likes text[];
  v_sort text := 'new'; v_limit integer; v_shop bigint; v_after text; v_cats text[]; v_on text[]; v_ships boolean;
  v_sizes text[]; v_company boolean := _mkt_company_on();
  a_ts timestamptz := 'infinity'; a_price integer; a_id bigint := 0; v_ids bigint[]; v_next text; v_last market_listings%rowtype;
begin
  if p is null or jsonb_typeof(p) <> 'object' then p := '{}'::jsonb; end if;
  f := _mkt_filters(p);
  if jsonb_typeof(p->'sport') = 'string' then v_sport := p->>'sport'; end if;
  if f ? 'cats' then v_cats := coalesce((select array_agg(x) from jsonb_array_elements_text(f->'cats') x), '{}'); end if;
  v_kind := f->>'kind'; v_city := f->>'city'; v_cond := f->>'condition';
  v_min := (f->>'min')::integer; v_max := (f->>'max')::integer; v_ships := (f->>'ships')::boolean;
  if f ? 'likes' then v_likes := (select array_agg(x) from jsonb_array_elements_text(f->'likes') x); end if;
  if f ? 'sizes' then v_sizes := (select array_agg(x) from jsonb_array_elements_text(f->'sizes') x); end if;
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
                       and (v_sizes is null or lower(coalesce(l.facts->>'frame_size', l.facts->>'size')) = any (v_sizes))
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
                       and (v_sizes is null or lower(coalesce(l.facts->>'frame_size', l.facts->>'size')) = any (v_sizes))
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
                       and (v_sizes is null or lower(coalesce(l.facts->>'frame_size', l.facts->>'size')) = any (v_sizes))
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

-- (20261121300000, with company_on, ships, the seller's signals and the checklist)
create or replace function public.market_listing_get(p_listing bigint, p_id text default null, p_token text default null) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare l market_listings%rowtype; v_me text; v_mine boolean := false; v_list jsonb;
begin
  if p_listing is null then return null; end if;
  if p_id is not null and p_token is not null and _cust_token_ok(p_id, p_token) then v_me := p_id; end if;
  select * into l from market_listings where id = p_listing;
  if not found then return null; end if;
  if l.seller_kind = 'company' and not _mkt_company_on() then return null; end if;
  v_mine := v_me is not null and l.customer_id is not null and l.customer_id = v_me;
  if v_mine then
    if l.status in ('draft', 'deleted') then return null; end if;
  elsif not (l.status in ('live', 'reserved') or (l.status = 'sold' and l.sold_at > now() - interval '14 days')) then
    return null;
  end if;
  -- the checklist of the last check done, while "Checked by our team" is still the one it set
  if l.checked_at is not null then
    select r.checklist into v_list from market_check_requests r
     where r.listing_id = l.id and r.status = 'done' and r.done_at = l.checked_at
     order by r.done_at desc, r.id desc limit 1;
  end if;
  return jsonb_build_object(
    'id', l.id, 'status', l.status, 'title', l.title, 'description', l.description, 'condition', l.condition,
    'faults', l.faults, 'price', l.price, 'negotiable', l.negotiable, 'city', l.city, 'category', l.category,
    'sport', (select c.parent from market_categories c where c.slug = l.category),
    'facts', l.facts,
    'serial_masked', case when l.serial is not null then repeat(chr(8226), 3) || right(l.serial, 3) end,
    'declarations', coalesce((select jsonb_object_agg(e.key, true) from jsonb_each(l.declarations) e where e.value = 'true'::jsonb), '{}'::jsonb),
    'photos', l.photos,
    'seller', _mkt_seller_view(l) || _mkt_seller_signals(l),
    'checked_at', l.checked_at, 'published_at', l.published_at, 'sold_at', l.sold_at,
    'ships', l.ships, 'sort_at', l.sort_at,
    'checklist', coalesce(v_list, '[]'::jsonb),
    'mine', v_mine,
    'own', case when v_mine then _mkt_mine(l) end,
    'thread_id', (select t.id from market_threads t where v_me is not null and t.listing_id = l.id and t.buyer_id = v_me),
    'reported', v_me is not null and exists (select 1 from market_reports r
                                              where r.target = 'listing' and r.listing_id = l.id and r.reporter_id = v_me),
    'saved', v_me is not null and exists (select 1 from market_saves s where s.customer_id = v_me and s.listing_id = l.id),
    'can_message', l.status in ('live', 'reserved') and l.seller_kind <> 'company' and not v_mine
                   and not (v_me is not null and _mkt_blocked(v_me, l.customer_id)));
end $$;

-- (20261121300000, with company_on)
create or replace function public.market_index() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'listings', coalesce((select jsonb_agg(jsonb_build_object('id', x.id, 'title', x.title) order by x.published_at desc, x.id desc)
                            from (select u.id, u.title, u.published_at
                                    from unnest(array['live', 'reserved']) as st(status)
                                   cross join lateral (select l.id, l.title, l.published_at from market_listings l
                                                        where l.status = st.status
                                                          and (l.seller_kind <> 'company' or _mkt_company_on())
                                                        order by l.published_at desc, l.id desc limit 2000) u
                                   order by u.published_at desc, u.id desc limit 2000) x), '[]'::jsonb),
    'shops', coalesce((select jsonb_agg(jsonb_build_object('slug', h.slug, 'name_en', h.name_en, 'name_ar', h.name_ar)
                                        order by h.name_en, h.id)
                         from market_shops h where h.status = 'approved'), '[]'::jsonb))
$$;

-- (20261121300000, the messages through _mkt_msg: kind, amount, offer_status, offer_expires, offer_mine)
create or replace function public.market_thread_get(p_id text, p_token text, p_thread bigint, p_before bigint default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare t market_threads%rowtype; v_buyer boolean; v_other text; v_blocked boolean; v_status text; v_city text;
        v_msgs jsonb; v_n integer; v_mine_wa text; v_other_wa text;
begin
  perform _mkt_enter(p_id, p_token);
  select * into t from market_threads where id = p_thread and (buyer_id = p_id or seller_id = p_id);
  if not found then raise exception 'MKT_GONE'; end if;
  v_buyer := t.buyer_id = p_id;
  v_other := case when v_buyer then t.seller_id else t.buyer_id end;
  if v_buyer and t.buyer_unread > 0 then update market_threads set buyer_unread = 0 where id = t.id;
  elsif not v_buyer and t.seller_unread > 0 then update market_threads set seller_unread = 0 where id = t.id;
  end if;
  v_blocked := _mkt_blocked(t.buyer_id, t.seller_id);
  select l.status, l.city into v_status, v_city from market_listings l where l.id = t.listing_id;
  v_mine_wa := case when v_buyer then t.buyer_wa else t.seller_wa end;
  v_other_wa := case when v_buyer then t.seller_wa else t.buyer_wa end;
  select count(*), coalesce(jsonb_agg(_mkt_msg(z.m, case when v_buyer then 'buyer' else 'seller' end) order by (z.m).id)
                              filter (where z.rn <= 100), '[]'::jsonb)
    into v_n, v_msgs
    from (select m, row_number() over (order by m.id desc) as rn
            from market_messages m
           where m.thread_id = t.id and (p_before is null or m.id < p_before)
           order by m.id desc limit 101) z;
  return jsonb_build_object(
    'thread', _mkt_thread_base(t, p_id) || jsonb_build_object(
      'can_send', not v_blocked and v_status is not null and v_status not in ('held', 'hidden', 'deleted') and not _mkt_suspended(p_id),
      'blocked_by_me', exists (select 1 from market_blocks b where b.blocker_id = p_id and b.blocked_id = v_other),
      'reported', exists (select 1 from market_reports r where r.target = 'thread' and r.thread_id = t.id and r.reporter_id = p_id),
      'can_share_wa', v_mine_wa is null and _mkt_wa_why(p_id, t) is null,
      'my_wa_shared', v_mine_wa is not null,
      'other_wa', case when not v_blocked then v_other_wa end,
      'hub', coalesce(v_city = 'jeddah', false)),
    'messages', v_msgs,
    'more', v_n > 100);
end $$;

-- ── 3, 4. The seller's moves: bump, and "sold to" (the 5-argument version is replaced) ───────────────────────────
drop function if exists public.market_listing_state(text, text, bigint, text, integer);
create or replace function public.market_listing_state(p_id text, p_token text, p_listing bigint, p_action text,
                                                       p_price integer default null, p_thread bigint default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare l market_listings%rowtype; r jsonb;
begin
  perform _mkt_enter(p_id, p_token, true);
  select * into l from market_listings where id = p_listing and customer_id = p_id for update;
  if not found then raise exception 'MKT_GONE'; end if;
  if p_action = 'bump' then
    -- back to the top of "newest", free, once in 7 days (from the last time it went to the top)
    if l.status not in ('live', 'reserved') then raise exception 'MKT_STATE'; end if;
    if _mkt_sell_stopped(p_id) then raise exception 'MKT_SUSPENDED'; end if;
    if l.sort_at is not null and l.sort_at > now() - interval '7 days' then raise exception 'MKT_LIMIT: bump'; end if;
    update market_listings set sort_at = now() where id = l.id;
    perform _mkt_event('customer', p_id, 'listing', 'bump', l.id, l.shop_id, null, null, p_id, _mkt_snap(l));
    r := jsonb_build_object('commission', null, 'purge', 0);
  else
    if p_action = 'sold' and p_thread is not null
       and not exists (select 1 from market_threads t where t.id = p_thread and t.listing_id = l.id) then
      raise exception 'MKT_INPUT: thread';
    end if;
    r := _mkt_move(l, p_action, p_price, 'customer', p_id);
    if p_action = 'sold' then
      update market_listings set sold_thread_id = p_thread where id = l.id;
    elsif p_action = 'live' then
      update market_listings set sold_thread_id = null where id = l.id and status <> 'sold' and sold_thread_id is not null;
    end if;
  end if;
  select * into l from market_listings where id = p_listing;
  return jsonb_build_object('listing', _mkt_mine(l), 'commission', r->'commission', 'purge', (r->>'purge')::integer);
end $$;

-- ── 5. Saved listings ────────────────────────────────────────────────────────────────────────────────────────────
create or replace function public.market_save(p_id text, p_token text, p_listing bigint, p_on boolean) returns jsonb
language plpgsql security definer set search_path = public as $$
declare l market_listings%rowtype;
begin
  perform _mkt_enter(p_id, p_token, true);
  if p_on is null then raise exception 'MKT_INPUT: action'; end if;
  if p_on then
    select * into l from market_listings where id = p_listing;
    if not found or not _mkt_visible(l) then raise exception 'MKT_GONE'; end if;
    if l.customer_id = p_id then raise exception 'MKT_OWN'; end if;
    if not exists (select 1 from market_saves s where s.customer_id = p_id and s.listing_id = l.id) then
      if (select count(*) from market_saves s where s.customer_id = p_id) >= 500 then raise exception 'MKT_LIMIT: saves'; end if;
      insert into market_saves (customer_id, listing_id) values (p_id, l.id) on conflict do nothing;
    end if;
  else
    delete from market_saves where customer_id = p_id and listing_id = p_listing;
  end if;
  return jsonb_build_object('saved', p_on);
end $$;

-- The account's saved listings that anyone may still open, the last saved first (items: 200 cards at most; ids: all).
create or replace function public.market_saved(p_id text, p_token text) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  perform _mkt_enter(p_id, p_token);
  return (with v as (select l, s.created_at as saved_at from market_saves s join market_listings l on l.id = s.listing_id
                      where s.customer_id = p_id and _mkt_visible(l))
          select jsonb_build_object(
            'items', coalesce((select jsonb_agg(_mkt_card(x.l) || jsonb_build_object('saved_at', x.saved_at)
                                                order by x.saved_at desc, (x.l).id desc)
                                 from (select * from v order by v.saved_at desc, (v.l).id desc limit 200) x), '[]'::jsonb),
            'ids', coalesce((select jsonb_agg((v.l).id order by (v.l).id) from v), '[]'::jsonb)));
end $$;

-- ── 6. Offers ────────────────────────────────────────────────────────────────────────────────────────────────────
-- The buyer's offer: in their thread on the listing, or a new thread opened as market_thread_open opens one.
create or replace function public.market_offer_make(p_id text, p_token text, p_listing bigint, p_amount integer,
                                                    p_name_mode text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare l market_listings%rowtype; t market_threads%rowtype; v_name text; lim jsonb; v_msg jsonb;
begin
  perform _mkt_enter(p_id, p_token, true);
  if _mkt_suspended(p_id) then raise exception 'MKT_SUSPENDED'; end if;
  perform _mkt_need_adult(p_id);
  select * into l from market_listings where id = p_listing;
  if not found then raise exception 'MKT_GONE'; end if;
  if l.customer_id = p_id then raise exception 'MKT_OWN'; end if;
  if p_amount is null or p_amount not between 1 and 500000 then raise exception 'MKT_INPUT: amount'; end if;
  select * into t from market_threads where listing_id = l.id and buyer_id = p_id for update;
  if not found then
    if l.status not in ('live', 'reserved') then raise exception 'MKT_GONE'; end if;
    if l.seller_kind = 'company' or l.customer_id is null then raise exception 'MKT_STATE'; end if;
    if not exists (select 1 from customers c where c.id = l.customer_id and c.archived_at is null and c.merged_into is null) then
      raise exception 'MKT_GONE';
    end if;
    if _mkt_blocked(p_id, l.customer_id) then raise exception 'MKT_BLOCKED'; end if;
    if p_name_mode is null or p_name_mode not in ('short', 'none') then raise exception 'MKT_INPUT: name_mode'; end if;
    if p_name_mode = 'short' then
      v_name := _mkt_short_name(p_id);
      if v_name is null then raise exception 'MKT_INPUT: name_mode'; end if;
    end if;
    lim := _mkt_limits(p_id);
    if (lim->>'threads_used')::integer >= (lim->>'threads_day')::integer then raise exception 'MKT_LIMIT: threads'; end if;
    insert into market_threads (listing_id, buyer_id, seller_id, buyer_name_mode, buyer_name, last_at, last_side, last_body)
    values (l.id, p_id, l.customer_id, p_name_mode, v_name, now(), 'buyer', '')
    returning * into t;
  end if;
  v_msg := _mkt_offer_say(p_id, t, p_amount);
  return jsonb_build_object('thread_id', t.id, 'message', v_msg);
end $$;

-- The other side's answer to an open offer: accept | decline | counter (a new open offer of p_amount from the one
-- answering; the old one is countered). Accepting reserves and sells nothing: the deal is still the two people's.
create or replace function public.market_offer_answer(p_id text, p_token text, p_message bigint, p_action text,
                                                      p_amount integer default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare m market_messages%rowtype; t market_threads%rowtype; v_side text; v_status text;
begin
  perform _mkt_enter(p_id, p_token, true);
  select x.* into m from market_messages x where x.id = p_message;
  if not found then raise exception 'MKT_GONE'; end if;
  select * into t from market_threads where id = m.thread_id and (buyer_id = p_id or seller_id = p_id) for update;
  if not found then raise exception 'MKT_GONE'; end if;
  select x.* into m from market_messages x where x.id = p_message for update;
  if m.kind <> 'offer' then raise exception 'MKT_INPUT: message'; end if;
  v_side := case when t.buyer_id = p_id then 'buyer' else 'seller' end;
  if m.side = v_side then raise exception 'MKT_OWN'; end if;
  if p_action is null or p_action not in ('accept', 'decline', 'counter') then raise exception 'MKT_INPUT: action'; end if;
  if m.offer_status <> 'open' or m.offer_expires <= now() then raise exception 'MKT_STATE'; end if;
  if p_action = 'counter' then
    return jsonb_build_object('message', _mkt_offer_say(p_id, t, p_amount));
  end if;
  if _mkt_suspended(p_id) then raise exception 'MKT_SUSPENDED'; end if;
  if _mkt_blocked(t.buyer_id, t.seller_id) then raise exception 'MKT_BLOCKED'; end if;
  select l.status into v_status from market_listings l where l.id = t.listing_id;
  if p_action = 'accept' and (v_status is null or v_status not in ('live', 'reserved')) then raise exception 'MKT_STATE'; end if;
  update market_messages x set offer_status = case when p_action = 'accept' then 'accepted' else 'declined' end
   where x.id = m.id returning * into m;
  -- the one who made it is told (their unread count)
  update market_threads x
     set last_at = now(),
         buyer_unread = case when v_side = 'seller' then x.buyer_unread + 1 else x.buyer_unread end,
         seller_unread = case when v_side = 'buyer' then x.seller_unread + 1 else x.seller_unread end
   where x.id = t.id;
  return jsonb_build_object('message', _mkt_msg(m, v_side));
end $$;

-- ── 8. Saved searches ────────────────────────────────────────────────────────────────────────────────────────────
create or replace function public.market_search_save(p_id text, p_token text, p jsonb, p_label text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare q jsonb := _mkt_search_q(p); v_label text := nullif(_ask_text(p_label), ''); s market_searches%rowtype;
begin
  perform _mkt_enter(p_id, p_token, true);
  if v_label is not null and char_length(v_label) > 80 then raise exception 'MKT_INPUT: label'; end if;
  select * into s from market_searches x where x.customer_id = p_id and x.query = q order by x.id limit 1 for update;
  if found then
    update market_searches x set label = coalesce(v_label, x.label) where x.id = s.id returning * into s;
  else
    if (select count(*) from market_searches x where x.customer_id = p_id) >= 20 then raise exception 'MKT_LIMIT: searches'; end if;
    insert into market_searches (customer_id, query, label) values (p_id, q, v_label) returning * into s;
  end if;
  return jsonb_build_object('search', jsonb_build_object('id', s.id, 'label', s.label, 'query', s.query,
                                                         'new_count', _mkt_search_count(s.query, s.seen_at),
                                                         'created_at', s.created_at, 'seen_at', s.seen_at));
end $$;

create or replace function public.market_searches_list(p_id text, p_token text) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  perform _mkt_enter(p_id, p_token);
  return jsonb_build_object('items', coalesce((select jsonb_agg(jsonb_build_object(
             'id', s.id, 'label', s.label, 'query', s.query, 'new_count', _mkt_search_count(s.query, s.seen_at),
             'created_at', s.created_at, 'seen_at', s.seen_at) order by s.created_at desc, s.id desc)
           from market_searches s where s.customer_id = p_id), '[]'::jsonb));
end $$;

create or replace function public.market_search_seen(p_id text, p_token text, p_search bigint) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  perform _mkt_enter(p_id, p_token);
  update market_searches set seen_at = now() where id = p_search and customer_id = p_id;
  if not found then raise exception 'MKT_GONE'; end if;
  return jsonb_build_object('seen', true);
end $$;

create or replace function public.market_search_delete(p_id text, p_token text, p_search bigint) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  perform _mkt_enter(p_id, p_token);
  delete from market_searches where id = p_search and customer_id = p_id;
  return jsonb_build_object('deleted', found);
end $$;

-- ── 9. Workshop checks ───────────────────────────────────────────────────────────────────────────────────────────
-- The seller asks for a paid check of their live listing at our workshop (paid there; nothing about the sale changes).
create or replace function public.market_check_request(p_id text, p_token text, p_listing bigint, p_date date, p_note text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare l market_listings%rowtype; v_price integer := _mkt_check_price(); v_note text := nullif(_ask_text(p_note), '');
        v_today date := (now() at time zone 'Asia/Riyadh')::date; r market_check_requests%rowtype;
begin
  perform _mkt_enter(p_id, p_token, true);
  if v_price is null then raise exception 'MKT_STATE'; end if;
  if _mkt_sell_stopped(p_id) then raise exception 'MKT_SUSPENDED'; end if;
  select * into l from market_listings where id = p_listing and customer_id = p_id for update;
  if not found then raise exception 'MKT_GONE'; end if;
  if l.status <> 'live' then raise exception 'MKT_STATE'; end if;
  if p_date is null or p_date < v_today or p_date > v_today + 60 then raise exception 'MKT_INPUT: date'; end if;
  if v_note is not null and char_length(v_note) > 300 then raise exception 'MKT_INPUT: note'; end if;
  if exists (select 1 from market_check_requests x where x.listing_id = l.id and x.status in ('requested', 'booked')) then
    raise exception 'MKT_DUP: check';
  end if;
  if (select count(*) from market_check_requests x where x.customer_id = p_id and x.created_at > now() - interval '24 hours') >= 3 then
    raise exception 'MKT_LIMIT: checks';
  end if;
  insert into market_check_requests (listing_id, customer_id, price, preferred_date, note)
  values (l.id, p_id, v_price, p_date, v_note) returning * into r;
  perform _mkt_event('customer', p_id, 'listing', 'check_request', l.id, l.shop_id, null, null, p_id,
                     jsonb_build_object('request', r.id, 'price', r.price, 'preferred_date', r.preferred_date));
  return jsonb_build_object('request', jsonb_build_object('id', r.id, 'status', r.status, 'price', r.price,
                                                          'preferred_date', r.preferred_date, 'booked_for', r.booked_for));
end $$;

-- A request as staff see one.
create or replace function public._mkt_staff_check(r public.market_check_requests) returns jsonb
language sql stable security definer set search_path = public as $$
  select to_jsonb(r) || jsonb_build_object(
    'listing_title', l.title, 'listing_status', l.status, 'listing_photo', l.photos->>0, 'listing_city', l.city,
    'listing_category', l.category, 'listing_checked_at', l.checked_at,
    'customer_name', (select c.name from customers c where c.id = r.customer_id),
    'customer_phone', (select c.phone from customers c where c.id = r.customer_id))
    from market_listings l where l.id = r.listing_id
$$;

create or replace function public.staff_market_checks(p_status text default null) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not _staff_mod('market', false) then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
  if p_status is not null and p_status not in ('requested', 'booked', 'done', 'cancelled', 'open') then
    raise exception 'BAD_INPUT' using errcode = '22023';
  end if;
  return jsonb_build_object(
    'items', coalesce((select jsonb_agg(_mkt_staff_check(x.r) order by (x.r).created_at desc, (x.r).id desc)
                         from (select r from market_check_requests r
                                where p_status is null or r.status = p_status
                                   or (p_status = 'open' and r.status in ('requested', 'booked'))
                                order by r.created_at desc, r.id desc limit 500) x), '[]'::jsonb),
    'total', (select count(*) from market_check_requests r
               where p_status is null or r.status = p_status or (p_status = 'open' and r.status in ('requested', 'booked'))),
    'check_price', _mkt_check_price());
end $$;

-- booked (p.booked_for, a date) | done (p.checklist: 1-30 rows of {item, ok}; sets "Checked by our team" with the
-- time) | cancelled. p.note, when sent, is kept as the request's staff note.
create or replace function public.staff_market_check_set(p_request bigint, p_action text, p jsonb default '{}'::jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare r market_check_requests%rowtype; l market_listings%rowtype; v_who text; v_note text; v_date date; v_list jsonb;
        v_now timestamptz := now(); e jsonb;
begin
  if not _staff_mod('market', true) then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
  if p_action is null or p_action not in ('booked', 'done', 'cancelled') then raise exception 'BAD_INPUT' using errcode = '22023'; end if;
  if p is null or jsonb_typeof(p) <> 'object' then p := '{}'::jsonb; end if;
  v_note := nullif(_ask_text(p->>'note'), '');
  if char_length(coalesce(v_note, '')) > 300 then raise exception 'BAD_INPUT' using errcode = '22023'; end if;
  v_who := _ask_who();
  select * into r from market_check_requests where id = p_request for update;
  if not found then raise exception 'MKT_GONE'; end if;
  if p_action = 'booked' then
    if r.status not in ('requested', 'booked') then raise exception 'MKT_STATE'; end if;
    if jsonb_typeof(p->'booked_for') is distinct from 'string' or not _ymd_ok(p->>'booked_for') then
      raise exception 'BAD_INPUT' using errcode = '22023';
    end if;
    v_date := (p->>'booked_for')::date;
    update market_check_requests set status = 'booked', booked_for = v_date, staff_note = coalesce(v_note, staff_note)
     where id = r.id returning * into r;
  elsif p_action = 'done' then
    if r.status not in ('requested', 'booked') then raise exception 'MKT_STATE'; end if;
    v_list := '[]'::jsonb;
    if jsonb_typeof(p->'checklist') is distinct from 'array' or jsonb_array_length(p->'checklist') not between 1 and 30 then
      raise exception 'BAD_INPUT' using errcode = '22023';
    end if;
    for e in select x from jsonb_array_elements(p->'checklist') x loop
      if jsonb_typeof(e) <> 'object' or jsonb_typeof(e->'item') is distinct from 'string'
         or jsonb_typeof(e->'ok') is distinct from 'boolean'
         or char_length(_ask_text(e->>'item')) not between 1 and 80 then
        raise exception 'BAD_INPUT' using errcode = '22023';
      end if;
      v_list := v_list || jsonb_build_array(jsonb_build_object('item', _ask_text(e->>'item'), 'ok', (e->>'ok')::boolean));
    end loop;
    update market_check_requests set status = 'done', checklist = v_list, done_at = v_now, done_by = v_who,
                                     booked_for = coalesce(booked_for, (v_now at time zone 'Asia/Riyadh')::date),
                                     staff_note = coalesce(v_note, staff_note)
     where id = r.id returning * into r;
    select * into l from market_listings where id = r.listing_id for update;
    if found and l.status not in ('draft', 'deleted') then
      update market_listings set checked_at = v_now, checked_by = v_who where id = l.id;
      perform _mkt_event('staff', v_who, 'listing', 'check', l.id, l.shop_id, null, null, l.customer_id,
                         _mkt_snap(l) || jsonb_build_object('request', r.id));
    end if;
  else
    if r.status not in ('requested', 'booked') then raise exception 'MKT_STATE'; end if;
    update market_check_requests set status = 'cancelled', staff_note = coalesce(v_note, staff_note)
     where id = r.id returning * into r;
  end if;
  perform _mkt_event('staff', v_who, 'listing', 'check_set', r.listing_id, null, null, null, r.customer_id,
                     jsonb_build_object('request', r.id, 'status', r.status, 'booked_for', r.booked_for, 'note', v_note));
  return jsonb_build_object('request', _mkt_staff_check(r));
end $$;

-- (20261121300100, with the checks waiting and whether our listings are shown)
create or replace function public.staff_market_counts() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not _staff_mod('market', false) then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
  return jsonb_build_object(
    'on', _mkt_on(),
    'held', (select count(*) from market_listings l where l.status = 'held'),
    'reports', (select count(*) from market_reports r where r.status = 'open'),
    'shops_pending', (select count(*) from market_shops h where h.status = 'pending'),
    'commission_due', (select count(*) from market_listings l
                        where l.sold_at is not null and l.commission_due > 0 and not l.commission_received),
    'live', (select count(*) from market_listings l where l.status in ('live', 'reserved')),
    'checks', (select count(*) from market_check_requests r where r.status = 'requested'),
    'company_on', _mkt_company_on());
end $$;

-- ── 13. The store's product fields (both databases have store_products) ──────────────────────────────────────────
do $store$
begin
  if to_regclass('public.store_products') is null then
    raise notice 'market_store_round2: no public.store_products here, the store part is skipped';
    return;
  end if;
  -- the inspection checklist of an ex-rental bike: up to 30 rows {en, ar}, each 1-120 characters (ar may be left out)
  create or replace function public._store_checklist_ok(p jsonb) returns boolean
  language sql immutable security definer set search_path = public as $fn$
    select p is not null and jsonb_typeof(p) = 'array' and jsonb_array_length(p) <= 30 and pg_column_size(p) < 12000
       and not exists (select 1 from jsonb_array_elements(p) e
                        where jsonb_typeof(e) <> 'object'
                           or exists (select 1 from jsonb_object_keys(e) k where k not in ('en', 'ar'))
                           or jsonb_typeof(e->'en') is distinct from 'string' or char_length(e->>'en') not between 1 and 120
                           or (e ? 'ar' and jsonb_typeof(e->'ar') <> 'null'
                               and (jsonb_typeof(e->'ar') <> 'string' or char_length(e->>'ar') > 120)))
  $fn$;
  revoke all on function public._store_checklist_ok(jsonb) from public, anon;
  grant execute on function public._store_checklist_ok(jsonb) to authenticated;   -- the check runs as the writer
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function public._store_checklist_ok(jsonb) to service_role;    -- the hourly live-to-staging copy
  end if;

  alter table public.store_products add column if not exists ex_rental boolean not null default false;
  alter table public.store_products add column if not exists grade text;
  alter table public.store_products add column if not exists rentals_count integer;
  alter table public.store_products add column if not exists serviced_on date;
  alter table public.store_products add column if not exists checklist jsonb not null default '[]'::jsonb;
  alter table public.store_products add column if not exists rental_type text;
  alter table public.store_products add column if not exists kit boolean not null default false;
  alter table public.store_products add column if not exists warranty_months integer;

  alter table public.store_products drop constraint if exists store_products_grade_check;
  alter table public.store_products add constraint store_products_grade_check
    check (grade is null or grade in ('excellent', 'good', 'fair'));
  alter table public.store_products drop constraint if exists store_products_rentals_count_check;
  alter table public.store_products add constraint store_products_rentals_count_check
    check (rentals_count is null or rentals_count between 0 and 100000);
  alter table public.store_products drop constraint if exists store_products_checklist_check;
  alter table public.store_products add constraint store_products_checklist_check check (_store_checklist_ok(checklist));
  alter table public.store_products drop constraint if exists store_products_rental_type_check;
  alter table public.store_products add constraint store_products_rental_type_check
    check (rental_type is null or rental_type ~ '^[A-Za-z][A-Za-z0-9 /+-]{0,39}$');
end $store$;

-- ── Who may run what ─────────────────────────────────────────────────────────────────────────────────────────────
do $grants$
declare f text; r record;
begin
  foreach f in array array[
    'public.market_me(text,text)', 'public.market_browse(jsonb)', 'public.market_listing_get(bigint,text,text)',
    'public.market_index()', 'public.market_thread_get(text,text,bigint,bigint)',
    'public.market_listing_state(text,text,bigint,text,integer,bigint)',
    'public.market_save(text,text,bigint,boolean)', 'public.market_saved(text,text)',
    'public.market_offer_make(text,text,bigint,integer,text)', 'public.market_offer_answer(text,text,bigint,text,integer)',
    'public.market_search_save(text,text,jsonb,text)', 'public.market_searches_list(text,text)',
    'public.market_search_seen(text,text,bigint)', 'public.market_search_delete(text,text,bigint)',
    'public.market_check_request(text,text,bigint,date,text)'] loop
    execute format('revoke all on function %s from public', f);
    execute format('grant execute on function %s to anon, authenticated', f);
  end loop;
  foreach f in array array['public.staff_market_counts()', 'public.staff_market_checks(text)',
                           'public.staff_market_check_set(bigint,text,jsonb)'] loop
    execute format('revoke all on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
  for r in select p.oid::regprocedure::text as sig from pg_proc p
            where p.pronamespace = 'public'::regnamespace and p.proname like '\_mkt\_%' loop
    execute format('revoke all on function %s from public, anon, authenticated', r.sig);
  end loop;
  for r in select c.oid::regclass::text as seq from pg_class c
            where c.relnamespace = 'public'::regnamespace and c.relkind = 'S' and c.relname like 'market\_%' loop
    execute format('revoke all on sequence %s from public, anon, authenticated', r.seq);
  end loop;
end $grants$;

-- ── Checks ───────────────────────────────────────────────────────────────────────────────────────────────────────
do $chk$
declare f text; tb text; r record;
begin
  foreach f in array array[
    'public.market_me(text,text)', 'public.market_browse(jsonb)', 'public.market_listing_get(bigint,text,text)',
    'public.market_index()', 'public.market_thread_get(text,text,bigint,bigint)',
    'public.market_listing_state(text,text,bigint,text,integer,bigint)',
    'public.market_save(text,text,bigint,boolean)', 'public.market_saved(text,text)',
    'public.market_offer_make(text,text,bigint,integer,text)', 'public.market_offer_answer(text,text,bigint,text,integer)',
    'public.market_search_save(text,text,jsonb,text)', 'public.market_searches_list(text,text)',
    'public.market_search_seen(text,text,bigint)', 'public.market_search_delete(text,text,bigint)',
    'public.market_check_request(text,text,bigint,date,text)',
    'public.staff_market_counts()', 'public.staff_market_checks(text)', 'public.staff_market_check_set(bigint,text,jsonb)',
    'public._mkt_apply(public.market_listings,jsonb,boolean)', 'public._mkt_store(public.market_listings)',
    'public._mkt_card(public.market_listings)', 'public._mkt_mine(public.market_listings)',
    'public._mkt_sort_stamp()', 'public._mkt_company_on()', 'public._mkt_check_price()', 'public._mkt_visible(public.market_listings)',
    'public._mkt_filters(jsonb)', 'public._mkt_search_q(jsonb)', 'public._mkt_search_count(jsonb,timestamptz)',
    'public._mkt_seller_signals(public.market_listings)', 'public._mkt_msg(public.market_messages,text)',
    'public._mkt_offer_say(text,public.market_threads,integer)', 'public._mkt_staff_check(public.market_check_requests)'] loop
    if not exists (select 1 from pg_proc p where p.oid = f::regprocedure and p.prosecdef
                     and exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c like 'search_path=%')) then
      raise exception '% is missing, or lost SECURITY DEFINER or its search_path', f;
    end if;
  end loop;
  if to_regprocedure('public.market_listing_state(text,text,bigint,text,integer)') is not null then
    raise exception 'the 5-argument market_listing_state is still there';
  end if;
  for r in select p.oid, p.oid::regprocedure::text as sig, p.proname from pg_proc p
            where p.pronamespace = 'public'::regnamespace
              and (p.proname like '\_mkt\_%' or p.proname like 'market\_%' or p.proname like 'staff\_market\_%') loop
    if r.proname like '\_mkt\_%' and (has_function_privilege('anon', r.oid, 'execute') or has_function_privilege('authenticated', r.oid, 'execute')) then
      raise exception '% is executable by a client', r.sig;
    end if;
    if r.proname like 'market\_%' and r.proname <> 'market_purge_take' and not has_function_privilege('anon', r.oid, 'execute') then
      raise exception 'the website cannot reach %', r.sig;
    end if;
    if r.proname like 'staff\_market\_%' and (has_function_privilege('anon', r.oid, 'execute')
                                              or not has_function_privilege('authenticated', r.oid, 'execute')) then
      raise exception '% is executable by anon, or not by staff', r.sig;
    end if;
  end loop;
  foreach tb in array array['market_saves', 'market_searches', 'market_check_requests'] loop
    if not (select relrowsecurity from pg_class where oid = ('public.' || tb)::regclass) then
      raise exception '% has no row level security', tb;
    end if;
    if has_table_privilege('anon', 'public.' || tb, 'select') or has_table_privilege('authenticated', 'public.' || tb, 'select')
       or has_table_privilege('anon', 'public.' || tb, 'insert') or has_table_privilege('authenticated', 'public.' || tb, 'insert')
       or has_table_privilege('authenticated', 'public.' || tb, 'update') or has_table_privilege('authenticated', 'public.' || tb, 'delete') then
      raise exception '% is open to a client', tb;
    end if;
  end loop;
  for r in select c.oid, c.relname from pg_class c
            where c.relnamespace = 'public'::regnamespace and c.relkind = 'S' and c.relname like 'market\_%' loop
    if has_sequence_privilege('anon', r.oid, 'usage') or has_sequence_privilege('authenticated', r.oid, 'usage') then
      raise exception 'the counter % is open to a client', r.relname;
    end if;
  end loop;
  if to_regclass('public.market_listings_sort') is null then raise exception 'market_listings_sort is missing'; end if;
  if exists (select 1 from market_listings where published_at is not null and sort_at is null) then
    raise exception 'a published listing has no sort_at';
  end if;
  if not exists (select 1 from pg_trigger where tgname = 'market_listings_sort' and tgrelid = 'public.market_listings'::regclass) then
    raise exception 'the trigger market_listings_sort is missing';
  end if;
  if (select count(*) from site_content where key in ('marketplace.company_on', 'marketplace.check_price',
                                                       'store.tabby_line')) <> 3 then
    raise exception 'a setting is missing';
  end if;
  if to_regclass('public.store_products') is not null then
    if (select count(*) from information_schema.columns where table_schema = 'public' and table_name = 'store_products'
          and column_name in ('ex_rental', 'grade', 'rentals_count', 'serviced_on', 'checklist', 'rental_type', 'kit', 'warranty_months')) <> 8 then
      raise exception 'a store_products column is missing';
    end if;
    if not has_function_privilege('authenticated', 'public._store_checklist_ok(jsonb)', 'execute')
       or has_function_privilege('anon', 'public._store_checklist_ok(jsonb)', 'execute') then
      raise exception '_store_checklist_ok: staff cannot run it, or anon can';
    end if;
  end if;
end $chk$;

insert into supabase_migrations.schema_migrations (version, name)
values ('20261201230000', 'market_store_round2')
on conflict (version) do nothing;

commit;

notify pgrst, 'reload schema';
