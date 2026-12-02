-- ============================================================================
-- The MMC x KAUST collection: T-shirts and hoodies sold on the booking app and the website (the owner, 2026-12-02:
-- "create a new featured t-shirts and hoodies selling page on both website and booking app i want it to be pinned in
-- the home page on loading ... put the micromobility bank account details and ask them to transfer the money to it in
-- order to purchase it and ask them to attach the payment proof and let staff approve it later in order to reserve
-- them a t-shirt, dont mark anyone that they are participant or attendee unless staff marks them as one").
--
-- A rider picks items (T-shirt or Hoodie, Black or White, S to 2XL), transfers the total to MicroMobility's bank
-- account, attaches the proof (a picture or a PDF, required) and sends the order. The stock is taken at once. Staff
-- check the credit in the bank app and approve (the item is reserved), reject (the stock goes back) or mark it handed
-- over at collection. The price is the person's best tier, worked out HERE, never taken from the client:
--   attendee / participant (a staff-given tag, 50% off) > member (an active Community tag, 20% off) > full.
-- Nothing gives the two new tags by itself: not a KAUST Triathlon booking, not tri_race, not a check-in.
--
--  1. tags tag_event_attendee and tag_event_participant: locked, staff give them by hand, staff see them.
--  2. merch_items (prices), merch_stock (20 rows, qty), merch_settings (one row: open, bank, VAT, CR, ktri_until,
--     size_chart). Staff with the Merch section read them and, with its edit right, update them (RLS).
--  3. merch_orders: one row per order. Staff with Merch read it (RLS); riders only through the functions below.
--  4. merch_public()                          anon: the page without an account. Stock is in stock / sold out only.
--  5. customer_merch(p_id, p_token)           the page for a signed-in rider: + tier, own unit prices, bank, orders.
--  6. customer_merch_order(p_id, p_token, p_lines, p_pickup, p_proof, p_proof_name, p_ref): p_ref is the reference the
--     page showed before the transfer (MK-XXXX); kept when free, else a new one is made and returned.
--     Refused with 'limit' when the person already has 3 orders waiting (pending), counting merged accounts.
--  7. customer_merch_cancel(p_id, p_token, p_ref)        a pending order only; the stock goes back.
--  8. staff_merch_orders(p_status)            staff list (no proof), with the buyer's name, phone and email.
--     staff_merch_proof(p_id)                 one order's proof.
--     staff_merch_decide(p_id, p_action, p_reply)   approve | reject | handed. Reject puts the stock back.
--  9. _merch_proof_purge(), daily (pg_cron mm-merch-proofs): a proof goes 30 days after staff decide (or the rider
--     cancels). The Privacy Notice says so.
-- 10. staff_set_access learns the section 'merch'; _staff_role_mods gives it to admin, manager and owner.
--
-- Rollback:
--   select cron.unschedule(jobid) from cron.job where jobname = 'mm-merch-proofs';
--   drop function if exists public._merch_proof_purge(), public.staff_merch_decide(bigint, text, text),
--     public.staff_merch_proof(bigint), public.staff_merch_orders(text), public.customer_merch_cancel(text, text, text),
--     public.customer_merch_order(text, text, jsonb, text, text, text, text), public.customer_merch(text, text),
--     public.merch_public(), public._merch_public_core(), public._merch_tier(text), public._merch_restock(jsonb);
--   drop table if exists public.merch_orders, public.merch_stock, public.merch_items, public.merch_settings;
--   delete from public.customer_tags where tag_id in ('tag_event_attendee', 'tag_event_participant');
--   delete from public.tags where id in ('tag_event_attendee', 'tag_event_participant');
--   (staff_set_access / _staff_role_mods: remove 'merch' from their lists by hand; an extra id is harmless.)
--   delete from supabase_migrations.schema_migrations where version = '20261202120000';
-- Idempotent. Needs _cust_token_ok, _ctag_active, _staff_mod (20261121300000), _ask_who (20261113010000).
-- Run supabase/checks/security-attributes.sql after.
-- ============================================================================

begin;
set local lock_timeout = '5s';

-- A patch: an anchor to its new text (as 20261105120000). Run again, the new text is there and nothing changes.
create or replace function pg_temp._swap(def text, a text, b text) returns text language plpgsql as $f$
begin
  if b <> '' and position(b in def) > 0 then return def; end if;
  if position(a in def) = 0 then return def; end if;
  if (length(def) - length(replace(def, a, ''))) / length(a) <> 1 then
    raise exception 'anchor found more than once: %', left(a, 90);
  end if;
  return replace(def, a, b);
end $f$;


/* -- 1. the two tags ------------------------------------------------------------------------------------------ */
insert into public.tags (id, slug, name, color, description, auto_grant, locked, created_at)
values
  ('tag_event_attendee', 'event_attendee', 'Event attendee', '#0f766e',
   'Came to one of our events (حضور فعالية). Given by staff only, never by itself. Gets the event price (50% off) on the MMC x KAUST collection.',
   false, true, (extract(epoch from now()) * 1000)::bigint),
  ('tag_event_participant', 'event_participant', 'Event participant', '#b45309',
   'Took part in one of our events (مشارك في فعالية). Given by staff only, never by itself. Gets the event price (50% off) on the MMC x KAUST collection.',
   false, true, (extract(epoch from now()) * 1000)::bigint)
on conflict (id) do update set color = excluded.color;


/* -- 2. items, stock, settings -------------------------------------------------------------------------------- */
create table if not exists public.merch_items (
  id           text primary key check (id ~ '^[a-z0-9_]{1,20}$'),
  name         text not null check (char_length(name) between 1 and 60),
  name_ar      text not null check (char_length(name_ar) between 1 and 60),
  price_full   numeric(8, 2) not null check (price_full >= 0),
  price_member numeric(8, 2) not null check (price_member >= 0),
  price_event  numeric(8, 2) not null check (price_event >= 0),
  active       boolean not null default true,
  sort         integer not null default 0
);
comment on table public.merch_items is 'The MMC x KAUST collection: the items and their three prices, SAR incl. VAT (20261202120000).';
insert into public.merch_items (id, name, name_ar, price_full, price_member, price_event, sort) values
  ('tee', 'T-shirt', 'تي شيرت', 165, 132, 82.5, 1),
  ('hoodie', 'Hoodie', 'هودي', 275, 220, 137.5, 2)
on conflict (id) do nothing;

create table if not exists public.merch_stock (
  item_id text not null references public.merch_items (id) on delete cascade,
  color   text not null check (color in ('black', 'white')),
  size    text not null check (size in ('S', 'M', 'L', 'XL', '2XL')),
  qty     integer not null default 0 check (qty >= 0),
  primary key (item_id, color, size)
);
comment on table public.merch_stock is 'Units left per item, colour and size; taken when an order is sent, given back on reject or cancel (20261202120000).';
insert into public.merch_stock (item_id, color, size, qty)
select i, c, s, 0
  from unnest(array['tee', 'hoodie']) i, unnest(array['black', 'white']) c, unnest(array['S', 'M', 'L', 'XL', '2XL']) s
on conflict do nothing;

create table if not exists public.merch_settings (
  id             integer primary key default 1 check (id = 1),
  open           boolean not null default false,
  bank_name      text check (bank_name is null or char_length(bank_name) <= 80),
  bank_name_ar   text check (bank_name_ar is null or char_length(bank_name_ar) <= 80),
  beneficiary    text check (beneficiary is null or char_length(beneficiary) <= 120),
  beneficiary_ar text check (beneficiary_ar is null or char_length(beneficiary_ar) <= 120),
  iban           text check (iban is null or iban ~ '^[A-Z]{2}[0-9]{2}[A-Z0-9]{10,30}$'),
  account_no     text check (account_no is null or account_no ~ '^[0-9]{6,30}$'),
  vat_no         text check (vat_no is null or char_length(vat_no) <= 30),
  cr_no          text check (cr_no is null or char_length(cr_no) <= 30),
  ktri_until     date not null default '2026-12-04',
  size_chart     jsonb check (size_chart is null or (jsonb_typeof(size_chart) = 'object' and octet_length(size_chart::text) <= 4000)),
  updated_at     timestamptz not null default now()
);
comment on table public.merch_settings is 'The MMC x KAUST collection: open switch, bank details, VAT and CR numbers (hidden until set), the KAUST Triathlon collection''s last day (Riyadh), the size chart {item:{size:text}} (20261202120000).';
insert into public.merch_settings (id, open, bank_name, bank_name_ar, beneficiary, beneficiary_ar, iban, account_no, vat_no, cr_no)
values (1, true, 'Alinma Bank', 'مصرف الإنماء', 'Altnql Aldqyq Almhdwdt Company', 'شركة التنقل الدقيق المحدودة',
        'SA8205000068206200175000', '68206200175000', '312555068900003', '1009107240')
on conflict (id) do nothing;
-- the VAT and CR numbers (the owner, 2026-12-02: the numbers on micromobility.sa's footer), on a row from an earlier run too
update public.merch_settings set vat_no = coalesce(vat_no, '312555068900003'), cr_no = coalesce(cr_no, '1009107240') where id = 1;

alter table public.merch_items enable row level security;
alter table public.merch_stock enable row level security;
alter table public.merch_settings enable row level security;
revoke all on public.merch_items, public.merch_stock, public.merch_settings from public, anon, authenticated;
grant select, update on public.merch_items, public.merch_stock, public.merch_settings to authenticated;
drop policy if exists merch_items_staff_read on public.merch_items;
create policy merch_items_staff_read on public.merch_items for select to authenticated using ((select _staff_mod('merch')));
drop policy if exists merch_items_staff_update on public.merch_items;
create policy merch_items_staff_update on public.merch_items for update to authenticated
  using ((select _staff_mod('merch', true))) with check ((select _staff_mod('merch', true)));
drop policy if exists merch_stock_staff_read on public.merch_stock;
create policy merch_stock_staff_read on public.merch_stock for select to authenticated using ((select _staff_mod('merch')));
drop policy if exists merch_stock_staff_update on public.merch_stock;
create policy merch_stock_staff_update on public.merch_stock for update to authenticated
  using ((select _staff_mod('merch', true))) with check ((select _staff_mod('merch', true)));
drop policy if exists merch_settings_staff_read on public.merch_settings;
create policy merch_settings_staff_read on public.merch_settings for select to authenticated using ((select _staff_mod('merch')));
drop policy if exists merch_settings_staff_update on public.merch_settings;
create policy merch_settings_staff_update on public.merch_settings for update to authenticated
  using ((select _staff_mod('merch', true))) with check ((select _staff_mod('merch', true)));


/* -- 3. the orders ---------------------------------------------------------------------------------------------- */
create table if not exists public.merch_orders (
  id          bigint generated always as identity primary key,
  ref         text not null unique check (ref ~ '^MK-[2-9A-HJ-NP-Z]{4}$'),
  customer_id text references public.customers (id) on delete set null,
  lines       jsonb not null check (jsonb_typeof(lines) = 'array' and jsonb_array_length(lines) between 1 and 20),
  tier        text not null check (tier in ('full', 'member', 'attendee', 'participant')),
  total       numeric(10, 2) not null check (total >= 0),
  pickup      text not null check (pickup in ('ktri', 'branch', 'jcc')),
  proof       text check (proof is null
                or (proof ~ '^data:(image/(jpeg|png|webp)|application/pdf);base64,' and length(proof) <= 3000000)),
  proof_kind  text check (proof_kind is null or proof_kind in ('image', 'pdf')),
  proof_name  text check (proof_name is null or char_length(proof_name) <= 120),
  proof_sha   text check (proof_sha is null or proof_sha ~ '^[0-9a-f]{64}$'),
  status      text not null default 'pending' check (status in ('pending', 'approved', 'rejected', 'handed', 'cancelled')),
  created_at  timestamptz not null default now(),
  decided_at  timestamptz,
  decided_by  text check (decided_by is null or char_length(decided_by) <= 60),
  reply       text check (reply is null or char_length(reply) <= 140),
  handed_at   timestamptz,
  handed_by   text check (handed_by is null or char_length(handed_by) <= 60)
);
comment on table public.merch_orders is 'MMC x KAUST orders: lines [{item,color,size,qty,unit}], the tier and total worked out by customer_merch_order, the bank transfer proof (a data: URL, deleted 30 days after the decision) (20261202120000).';
create index if not exists merch_orders_status_idx on public.merch_orders (status, created_at desc);
create index if not exists merch_orders_customer_idx on public.merch_orders (customer_id);
create index if not exists merch_orders_sha_idx on public.merch_orders (proof_sha) where proof_sha is not null;

alter table public.merch_orders enable row level security;
revoke all on public.merch_orders from public, anon, authenticated;
grant select on public.merch_orders to authenticated;
drop policy if exists merch_orders_staff_read on public.merch_orders;
create policy merch_orders_staff_read on public.merch_orders for select to authenticated using ((select _staff_mod('merch')));


/* -- helpers ------------------------------------------------------------------------------------------------------- */
-- The person's best tier: their account and every account merged into it.
create or replace function public._merch_tier(p_id text)
 returns text
 language sql
 stable
 security definer
 set search_path to 'public'
as $function$
  with t as (
    select ct.tag_id from customer_tags ct join customers c on c.id = ct.customer_id
     where (c.id = p_id or c.merged_into = p_id)
       and ct.tag_id in ('tag_event_participant', 'tag_event_attendee', 'tag_saturday')
       and _ctag_active(ct.starts_at, ct.expires_at))
  select case when exists (select 1 from t where tag_id = 'tag_event_participant') then 'participant'
              when exists (select 1 from t where tag_id = 'tag_event_attendee') then 'attendee'
              when exists (select 1 from t where tag_id = 'tag_saturday') then 'member'
              else 'full' end
$function$;
revoke all on function public._merch_tier(text) from public, anon, authenticated;

-- Give back the units of an order's lines.
create or replace function public._merch_restock(p_lines jsonb)
 returns void
 language sql
 security definer
 set search_path to 'public'
as $function$
  update merch_stock s set qty = s.qty + x.n
    from (select l->>'item' as item, l->>'color' as color, l->>'size' as size, sum((l->>'qty')::integer) as n
            from jsonb_array_elements(coalesce(p_lines, '[]'::jsonb)) l group by 1, 2, 3) x
   where s.item_id = x.item and s.color = x.color and s.size = x.size;
$function$;
revoke all on function public._merch_restock(jsonb) from public, anon, authenticated;

-- What anyone may see. sizes: {black:{S:true,...},white:{...}} - true = in stock, false = sold out. Never a count.
create or replace function public._merch_public_core()
 returns jsonb
 language sql
 stable
 security definer
 set search_path to 'public'
as $function$
  select jsonb_build_object(
    'open', coalesce(st.open, false),
    'ktri_open', coalesce((now() at time zone 'Asia/Riyadh')::date <= st.ktri_until, false),
    'ktri_until', st.ktri_until,
    'vat_no', nullif(btrim(coalesce(st.vat_no, '')), ''),
    'cr_no', nullif(btrim(coalesce(st.cr_no, '')), ''),
    'size_chart', st.size_chart,
    'items', coalesce((
      select jsonb_agg(jsonb_build_object('id', i.id, 'name', i.name, 'name_ar', i.name_ar,
               'price_full', i.price_full, 'price_member', i.price_member,
               'sizes', (select jsonb_object_agg(c.color, (select jsonb_object_agg(s.size, s.qty > 0)
                                                               from merch_stock s where s.item_id = i.id and s.color = c.color))
                           from (select distinct color from merch_stock where item_id = i.id) c))
             order by i.sort, i.id)
        from merch_items i where i.active), '[]'::jsonb))
    from (select 1) one left join merch_settings st on st.id = 1
$function$;
revoke all on function public._merch_public_core() from public, anon, authenticated;


/* -- 4. the page without an account ---------------------------------------------------------------------------------- */
create or replace function public.merch_public()
 returns jsonb
 language sql
 stable
 security definer
 set search_path to 'public'
as $function$ select _merch_public_core() $function$;
revoke all on function public.merch_public() from public;
grant execute on function public.merch_public() to anon, authenticated;


/* -- 5. the page for a signed-in rider ------------------------------------------------------------------------------- */
create or replace function public.customer_merch(p_id text, p_token text)
 returns jsonb
 language plpgsql
 stable
 security definer
 set search_path to 'public'
as $function$
declare
  v jsonb;
  v_tier text;
begin
  if not _cust_token_ok(p_id, p_token) then return null; end if;
  v_tier := _merch_tier(p_id);
  v := _merch_public_core();
  v := jsonb_set(v, '{items}', coalesce((
         select jsonb_agg(e || jsonb_build_object('unit',
                  case v_tier when 'full' then i.price_full when 'member' then i.price_member else i.price_event end)
                  order by o)
           from jsonb_array_elements(v->'items') with ordinality as a(e, o)
           join merch_items i on i.id = e->>'id'), '[]'::jsonb));
  return v || jsonb_build_object(
    'tier', v_tier,
    'bank', (select jsonb_build_object('bank_name', bank_name, 'bank_name_ar', bank_name_ar, 'beneficiary', beneficiary,
                                       'beneficiary_ar', beneficiary_ar, 'iban', iban, 'account_no', account_no)
               from merch_settings where id = 1),
    'orders', coalesce((
      select jsonb_agg(jsonb_build_object('ref', o.ref, 'lines', o.lines, 'total', o.total, 'pickup', o.pickup,
               'status', o.status, 'created_at', o.created_at, 'reply', o.reply) order by o.created_at desc)
        from merch_orders o join customers c on c.id = o.customer_id
       where (c.id = p_id or c.merged_into = p_id)), '[]'::jsonb));
end $function$;
revoke all on function public.customer_merch(text, text) from public;
grant execute on function public.customer_merch(text, text) to anon, authenticated;


/* -- 6. a rider sends an order ---------------------------------------------------------------------------------------- */
create or replace function public.customer_merch_order(p_id text, p_token text, p_lines jsonb, p_pickup text,
  p_proof text, p_proof_name text default null, p_ref text default null)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare
  v_set merch_settings;
  v_pick text := lower(btrim(coalesce(p_pickup, '')));
  v_p text := nullif(btrim(coalesce(p_proof, '')), '');
  v_n text := left(nullif(btrim(regexp_replace(coalesce(p_proof_name, ''), '[[:cntrl:]]', '', 'g')), ''), 120);
  v_k text;
  v_sha text;
  v_agg jsonb;
  v_short jsonb;
  v_tier text;
  v_lines jsonb;
  v_total numeric;
  v_ref text;
  v_abc constant text := '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
  v_try integer := 0;
begin
  if not _cust_token_ok(p_id, p_token) then return jsonb_build_object('ok', false, 'error', 'token'); end if;
  select * into v_set from merch_settings where id = 1;
  if not found or not v_set.open then return jsonb_build_object('ok', false, 'error', 'closed'); end if;

  -- at most 3 orders waiting for a check per person (their account and those merged into it): a picture alone passes as a
  -- proof, so one account could otherwise hold the whole stock until staff reject its orders (lead review, 2026-12-02)
  if (select count(*) from merch_orders o join customers c on c.id = o.customer_id
       where (c.id = p_id or c.merged_into = p_id) and o.status = 'pending') >= 3 then
    return jsonb_build_object('ok', false, 'error', 'limit');
  end if;

  if v_pick not in ('ktri', 'branch', 'jcc')
     or (v_pick = 'ktri' and (now() at time zone 'Asia/Riyadh')::date > v_set.ktri_until) then
    return jsonb_build_object('ok', false, 'error', 'pickup');
  end if;

  -- 1 to 20 lines, each a known item, colour and size, 1 to 10 of it
  if p_lines is null or jsonb_typeof(p_lines) <> 'array' or jsonb_array_length(p_lines) not between 1 and 20
     or exists (select 1 from jsonb_array_elements(p_lines) l
                 where jsonb_typeof(l) <> 'object'
                    or coalesce(l->>'qty', '') !~ '^[0-9]{1,2}$' or (l->>'qty')::integer not between 1 and 10
                    or not exists (select 1 from merch_stock s join merch_items i on i.id = s.item_id and i.active
                                    where s.item_id = l->>'item' and s.color = l->>'color' and s.size = l->>'size')) then
    return jsonb_build_object('ok', false, 'error', 'lines');
  end if;

  -- the proof: required, a picture or a PDF, 3 MB at most, its bytes not on another live order
  if v_p is null or length(v_p) > 3000000 then return jsonb_build_object('ok', false, 'error', 'proof'); end if;
  if v_p ~ '^data:image/(jpeg|png|webp);base64,' then v_k := 'image';
  elsif v_p ~ '^data:application/pdf;base64,' then v_k := 'pdf';
  else return jsonb_build_object('ok', false, 'error', 'proof');
  end if;
  begin
    v_sha := encode(sha256(decode(substr(v_p, position(',' in v_p) + 1), 'base64')), 'hex');
  exception when others then
    return jsonb_build_object('ok', false, 'error', 'proof');
  end;
  if exists (select 1 from merch_orders where proof_sha = v_sha and status in ('pending', 'approved', 'handed')) then
    return jsonb_build_object('ok', false, 'error', 'reused');
  end if;

  -- the same item, colour and size sent twice is one line
  select jsonb_agg(jsonb_build_object('item', item, 'color', color, 'size', size, 'qty', n) order by item, color, size)
    into v_agg
    from (select l->>'item' as item, l->>'color' as color, l->>'size' as size, sum((l->>'qty')::integer) as n
            from jsonb_array_elements(p_lines) l group by 1, 2, 3) x;

  -- the stock: locked, checked and taken in this one transaction
  perform 1 from merch_stock s
    where exists (select 1 from jsonb_array_elements(v_agg) a
                   where s.item_id = a->>'item' and s.color = a->>'color' and s.size = a->>'size')
    order by s.item_id, s.color, s.size
    for update;
  select jsonb_agg(jsonb_build_object('item', a->>'item', 'color', a->>'color', 'size', a->>'size'))
    into v_short
    from jsonb_array_elements(v_agg) a
    join merch_stock s on s.item_id = a->>'item' and s.color = a->>'color' and s.size = a->>'size'
   where s.qty < (a->>'qty')::integer;
  if v_short is not null then return jsonb_build_object('ok', false, 'error', 'stock', 'lines', v_short); end if;
  update merch_stock s set qty = s.qty - (a->>'qty')::integer
    from jsonb_array_elements(v_agg) a
   where s.item_id = a->>'item' and s.color = a->>'color' and s.size = a->>'size';

  -- the price is the server's
  v_tier := _merch_tier(p_id);
  select jsonb_agg(a || jsonb_build_object('unit',
           case v_tier when 'full' then i.price_full when 'member' then i.price_member else i.price_event end)
           order by a->>'item' desc, a->>'color', a->>'size'),
         sum((a->>'qty')::integer
             * case v_tier when 'full' then i.price_full when 'member' then i.price_member else i.price_event end)
    into v_lines, v_total
    from jsonb_array_elements(v_agg) a join merch_items i on i.id = a->>'item';

  -- the reference the rider was shown before the transfer (and wrote in its note), when it is well formed and free
  v_ref := upper(btrim(coalesce(p_ref, '')));
  if v_ref ~ '^MK-[2-9A-HJ-NP-Z]{4}$' and not exists (select 1 from merch_orders where ref = v_ref) then
    v_try := -1;
  end if;
  while v_try >= 0 loop
    v_try := v_try + 1;
    v_ref := 'MK-' || (select string_agg(substr(v_abc, 1 + floor(random() * length(v_abc))::integer, 1), '')
                         from generate_series(1, 4));
    exit when not exists (select 1 from merch_orders where ref = v_ref);
    if v_try > 50 then raise exception 'no free order reference'; end if;
  end loop;

  insert into merch_orders (ref, customer_id, lines, tier, total, pickup, proof, proof_kind, proof_name, proof_sha)
  values (v_ref, p_id, v_lines, v_tier, v_total, v_pick, v_p, v_k, v_n, v_sha);
  return jsonb_build_object('ok', true, 'ref', v_ref, 'total', v_total);
end $function$;
revoke all on function public.customer_merch_order(text, text, jsonb, text, text, text, text) from public;
grant execute on function public.customer_merch_order(text, text, jsonb, text, text, text, text) to anon, authenticated;


/* -- 7. a rider cancels a pending order -------------------------------------------------------------------------------- */
create or replace function public.customer_merch_cancel(p_id text, p_token text, p_ref text)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare
  v merch_orders;
begin
  if not _cust_token_ok(p_id, p_token) then return jsonb_build_object('ok', false, 'error', 'token'); end if;
  select o.* into v from merch_orders o join customers c on c.id = o.customer_id
   where o.ref = upper(btrim(coalesce(p_ref, ''))) and (c.id = p_id or c.merged_into = p_id)
   for update of o;
  if not found then return jsonb_build_object('ok', false, 'error', 'gone'); end if;
  if v.status <> 'pending' then return jsonb_build_object('ok', false, 'error', 'state', 'status', v.status); end if;
  update merch_orders set status = 'cancelled', decided_at = now(), decided_by = 'customer' where id = v.id;
  perform _merch_restock(v.lines);
  return jsonb_build_object('ok', true);
end $function$;
revoke all on function public.customer_merch_cancel(text, text, text) from public;
grant execute on function public.customer_merch_cancel(text, text, text) to anon, authenticated;


/* -- 8. staff ------------------------------------------------------------------------------------------------------------ */
-- The orders, newest first (1,000 at most), without the proof, with the buyer's name and contact.
create or replace function public.staff_merch_orders(p_status text default null)
 returns jsonb
 language plpgsql
 stable
 security definer
 set search_path to 'public'
as $function$
begin
  if not _staff_mod('merch') then raise exception 'NOT_STAFF' using errcode = '42501'; end if;
  return coalesce((
    select jsonb_agg(x order by x.created_at desc) from (
      select o.id, o.ref, o.customer_id, o.lines, o.tier, o.total, o.pickup, o.proof_kind, o.proof_name,
             (o.proof is not null) as has_proof, o.status, o.created_at, o.decided_at, o.decided_by, o.reply,
             o.handed_at, o.handed_by, c.name, c.phone, c.email
        from merch_orders o left join customers c on c.id = o.customer_id
       where p_status is null or o.status = p_status
       order by o.created_at desc
       limit 1000) x), '[]'::jsonb);
end $function$;
revoke all on function public.staff_merch_orders(text) from public, anon;
grant execute on function public.staff_merch_orders(text) to authenticated;

create or replace function public.staff_merch_proof(p_id bigint)
 returns jsonb
 language plpgsql
 stable
 security definer
 set search_path to 'public'
as $function$
begin
  if not _staff_mod('merch') then raise exception 'NOT_STAFF' using errcode = '42501'; end if;
  return (select jsonb_build_object('proof', proof, 'proof_kind', proof_kind, 'proof_name', proof_name)
            from merch_orders where id = p_id);
end $function$;
revoke all on function public.staff_merch_proof(bigint) from public, anon;
grant execute on function public.staff_merch_proof(bigint) to authenticated;

-- approve: pending -> approved. reject: pending or approved -> rejected, the stock back. handed: approved -> handed.
create or replace function public.staff_merch_decide(p_id bigint, p_action text, p_reply text default null)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare
  v merch_orders;
  v_who text := _ask_who();
  v_r text := left(nullif(btrim(regexp_replace(coalesce(p_reply, ''), '[[:cntrl:]]', ' ', 'g')), ''), 140);
begin
  if not _staff_mod('merch', true) then raise exception 'NOT_STAFF' using errcode = '42501'; end if;
  select * into v from merch_orders where id = p_id for update;
  if not found then return jsonb_build_object('ok', false, 'error', 'gone'); end if;
  if p_action = 'approve' then
    if v.status <> 'pending' then return jsonb_build_object('ok', false, 'error', 'state', 'status', v.status); end if;
    update merch_orders set status = 'approved', decided_at = now(), decided_by = v_who, reply = coalesce(v_r, reply) where id = p_id;
  elsif p_action = 'reject' then
    if v.status not in ('pending', 'approved') then return jsonb_build_object('ok', false, 'error', 'state', 'status', v.status); end if;
    update merch_orders set status = 'rejected', decided_at = now(), decided_by = v_who, reply = v_r where id = p_id;
    perform _merch_restock(v.lines);
  elsif p_action = 'handed' then
    if v.status <> 'approved' then return jsonb_build_object('ok', false, 'error', 'state', 'status', v.status); end if;
    update merch_orders set status = 'handed', handed_at = now(), handed_by = v_who where id = p_id;
  else
    return jsonb_build_object('ok', false, 'error', 'action');
  end if;
  return jsonb_build_object('ok', true, 'status', (select status from merch_orders where id = p_id), 'by', v_who);
end $function$;
revoke all on function public.staff_merch_decide(bigint, text, text) from public, anon;
grant execute on function public.staff_merch_decide(bigint, text, text) to authenticated;


/* -- 9. a proof goes 30 days after the decision ------------------------------------------------------------------------- */
create or replace function public._merch_proof_purge()
 returns integer
 language sql
 security definer
 set search_path to 'public'
as $function$
  with x as (update merch_orders set proof = null
              where proof is not null and status <> 'pending' and decided_at < now() - interval '30 days'
             returning 1)
  select count(*)::integer from x;
$function$;
revoke all on function public._merch_proof_purge() from public, anon, authenticated;

do $cron$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'mm-merch-proofs';
    perform cron.schedule('mm-merch-proofs', '45 0 * * *', $j$select public._merch_proof_purge()$j$);
  end if;
end $cron$;


/* -- 10. the section 'merch' ---------------------------------------------------------------------------------------------- */
do $do$
declare v text;
begin
  v := pg_get_functiondef('public.staff_set_access(uuid,text,text[],text[])'::regprocedure);
  if v !~ 'allowed text\[\] := array\[[^]]*''merch''' then
    v := pg_temp._swap(v, 'allowed text[] := array[', 'allowed text[] := array[''merch'',');
    execute v;
  end if;
  v := pg_get_functiondef('public._staff_role_mods(text)'::regprocedure);
  v := pg_temp._swap(v, $a$when 'admin' then array[$a$, $b$when 'admin' then array['merch',$b$);
  v := pg_temp._swap(v, $a$when 'manager' then array[$a$, $b$when 'manager' then array['merch',$b$);
  v := pg_temp._swap(v, $a$when 'owner' then array[$a$, $b$when 'owner' then array['merch',$b$);
  execute v;
end $do$;


/* -- checks ---------------------------------------------------------------------------------------------------------------- */
do $chk$
declare f text;
begin
  foreach f in array array['public._merch_tier(text)', 'public._merch_restock(jsonb)', 'public._merch_public_core()',
                           'public.merch_public()', 'public.customer_merch(text,text)',
                           'public.customer_merch_order(text,text,jsonb,text,text,text,text)',
                           'public.customer_merch_cancel(text,text,text)', 'public.staff_merch_orders(text)',
                           'public.staff_merch_proof(bigint)', 'public.staff_merch_decide(bigint,text,text)',
                           'public._merch_proof_purge()'] loop
    if not exists (select 1 from pg_proc p where p.oid = f::regprocedure and p.prosecdef
                     and exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c like 'search_path=%')) then
      raise exception '% is missing, or lost SECURITY DEFINER or its search_path', f;
    end if;
  end loop;
  if not has_function_privilege('anon', 'public.merch_public()', 'execute')
     or not has_function_privilege('anon', 'public.customer_merch(text,text)', 'execute')
     or not has_function_privilege('anon', 'public.customer_merch_order(text,text,jsonb,text,text,text,text)', 'execute')
     or not has_function_privilege('anon', 'public.customer_merch_cancel(text,text,text)', 'execute') then
    raise exception 'a client grant is missing';
  end if;
  foreach f in array array['public._merch_tier(text)', 'public._merch_restock(jsonb)', 'public._merch_public_core()',
                           'public._merch_proof_purge()'] loop
    if has_function_privilege('anon', f, 'execute') or has_function_privilege('authenticated', f, 'execute') then
      raise exception '% is open to a client', f;
    end if;
  end loop;
  foreach f in array array['public.staff_merch_orders(text)', 'public.staff_merch_proof(bigint)',
                           'public.staff_merch_decide(bigint,text,text)'] loop
    if has_function_privilege('anon', f, 'execute') then raise exception '% is open to anon', f; end if;
  end loop;
  foreach f in array array['public.merch_orders', 'public.merch_items', 'public.merch_stock', 'public.merch_settings'] loop
    if has_table_privilege('anon', f, 'select') or has_table_privilege('anon', f, 'insert')
       or has_table_privilege('authenticated', f, 'insert') or has_table_privilege('authenticated', f, 'delete') then
      raise exception '% is open to a client', f;
    end if;
    if not (select relrowsecurity from pg_class where oid = f::regclass) then raise exception '% has no RLS', f; end if;
  end loop;
  if has_table_privilege('authenticated', 'public.merch_orders', 'update') then raise exception 'merch_orders is writable'; end if;
  if pg_get_functiondef('public.staff_set_access(uuid,text,text[],text[])'::regprocedure) !~ '''merch''' then
    raise exception 'staff_set_access does not know the section merch';
  end if;
  if not ('merch' = any(_staff_role_mods('admin'))) then raise exception '_staff_role_mods(admin) lacks merch'; end if;
  if (select count(*) from merch_stock) <> 20 then raise exception 'merch_stock is not 20 rows'; end if;
end $chk$;

insert into supabase_migrations.schema_migrations (version, name)
values ('20261202120000', 'merch_kaust')
on conflict (version) do nothing;

notify pgrst, 'reload schema';

commit;

-- Check (read only):
select id, name, locked, auto_grant from public.tags where id in ('tag_event_attendee', 'tag_event_participant');
select public.merch_public();
