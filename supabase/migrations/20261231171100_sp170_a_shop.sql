-- ============================================================================
-- Shop round (30 December 2026): who has paid in a merch release, and stock that was ordered and has not arrived.
--
-- 1. merch_release_takes.pay: 'due' (to pay), 'card', 'cash' or 'transfer', with paid_at / paid_by. Empty on every line
--    made before this: not marked, never read as unpaid. staff_merch_release_give is staff_merch_release_take and the mark
--    in one go; staff_merch_release_pay changes the mark alone, also on a closed release (money is collected later).
--    Nothing is written to the till and no session's takings count it.
--    staff_merch_person: what one account took, for the staff's account window.
--    customer_purchases: the rider's own purchases also list what they took from a release; one still to pay carries due.
-- 2. stock_orders: a line for each item a supplier was asked for, how many, how many came, and closed when the rest will
--    not come. staff_stock_orders lists the open ones, staff_stock_order_add keeps a list staff say they sent,
--    staff_stock_order_receive puts what came on the shelf through staff_inventory_receive, staff_stock_order_close.
--
-- New: _merch_takes_of, staff_merch_release_pay, staff_merch_release_give, staff_merch_person, staff_stock_orders,
--      staff_stock_order_add, staff_stock_order_receive, staff_stock_order_close.
-- Changed in place: staff_merch_releases (three keys more a line, one a release), customer_purchases (rows more).
-- Safe before or after the app: until this runs, the page shows none of it.
--
-- Undo:
--   take "|| _merch_takes_of(p_id)" out of customer_purchases and the pay keys out of staff_merch_releases;
--   drop the eight functions above; the table and the three columns can stay: nothing else reads them.
-- ============================================================================
-- number below main: applied on staging on 2026-12-31 before 20261231180000 (friend_links) reached main

begin;
set local lock_timeout = '5s';

-- 1. Merch releases: paid or to pay ----------------------------------------------------------------------------------
alter table public.merch_release_takes add column if not exists pay text;
alter table public.merch_release_takes add column if not exists paid_at timestamptz;
alter table public.merch_release_takes add column if not exists paid_by text;
do $c$ begin
  if not exists (select 1 from pg_constraint where conname = 'merch_release_takes_pay_check') then
    alter table public.merch_release_takes add constraint merch_release_takes_pay_check
      check (pay is null or pay in ('due', 'card', 'cash', 'transfer'));
  end if;
end $c$;

create or replace function public.staff_merch_release_pay(p_id bigint, p_pay text)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
begin
  if not coalesce(_staff_mod('merch', true), false) then raise exception 'NOT_STAFF' using errcode = '42501'; end if;
  if p_pay is null or p_pay not in ('due', 'card', 'cash', 'transfer') then return jsonb_build_object('ok', false, 'error', 'bad'); end if;
  update merch_release_takes
     set pay = p_pay,
         paid_at = case when p_pay = 'due' then null when pay = p_pay then paid_at else now() end,
         paid_by = case when p_pay = 'due' then null when pay = p_pay then paid_by else _ask_who() end
   where id = p_id and void_at is null;
  if not found then return jsonb_build_object('ok', false, 'error', 'gone'); end if;
  return jsonb_build_object('ok', true, 'id', p_id);
end $function$;
revoke all on function public.staff_merch_release_pay(bigint, text) from public, anon, authenticated;
grant execute on function public.staff_merch_release_pay(bigint, text) to authenticated;

create or replace function public.staff_merch_release_give(p_release bigint, p_item bigint, p_customer text, p_qty integer,
                                                           p_price numeric, p_note text, p_id bigint, p_pay text)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare v jsonb;
begin
  if not coalesce(_staff_mod('merch', true), false) then raise exception 'NOT_STAFF' using errcode = '42501'; end if;
  if p_pay is not null and p_pay not in ('due', 'card', 'cash', 'transfer') then return jsonb_build_object('ok', false, 'error', 'bad'); end if;
  v := staff_merch_release_take(p_release, p_item, p_customer, p_qty, p_price, p_note, p_id);
  if coalesce((v ->> 'ok')::boolean, false) and p_pay is not null then
    perform staff_merch_release_pay((v ->> 'id')::bigint, p_pay);
  end if;
  return v;
end $function$;
revoke all on function public.staff_merch_release_give(bigint, bigint, text, integer, numeric, text, bigint, text) from public, anon, authenticated;
grant execute on function public.staff_merch_release_give(bigint, bigint, text, integer, numeric, text, bigint, text) to authenticated;

create or replace function public.staff_merch_person(p_customer text)
 returns jsonb
 language plpgsql
 stable
 security definer
 set search_path to 'public'
as $function$
begin
  if not coalesce(_staff_mod('merch') or _staff_mod('queue') or _staff_mod('customers'), false) or _staff_pii_min() then
    raise exception 'NOT_STAFF' using errcode = '42501';
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object('id', k.id, 'release', r.name, 'item', concat_ws(' · ', i.item, nullif(i.color, ''), nullif(i.size, '')),
             'qty', k.qty, 'price', k.price, 'pay', k.pay, 'taken_at', k.taken_at) order by k.taken_at desc, k.id desc)
      from merch_release_takes k
      join merch_release_items i on i.id = k.item_id
      join merch_releases r on r.id = k.release_id
      join customers c on c.id = k.customer_id
     where k.void_at is null and coalesce(c.merged_into, c.id) = p_customer), '[]'::jsonb);
end $function$;
revoke all on function public.staff_merch_person(text) from public, anon, authenticated;
grant execute on function public.staff_merch_person(text) to authenticated;

-- The rows customer_purchases adds, in its own shape. No pay word for a line that costs nothing or that nobody marked.
create or replace function public._merch_takes_of(p_customer text)
 returns jsonb
 language sql
 stable
 security definer
 set search_path to 'public'
as $function$
  select coalesce(jsonb_agg(jsonb_build_object(
           'id', 'mrl' || k.id, 'at', to_char(k.taken_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
           'name', concat_ws(' · ', i.item, nullif(i.color, ''), nullif(i.size, '')), 'category', 'merch', 'qty', k.qty,
           'price', k.price, 'pay', case when k.price = 0 or k.pay is null then null when k.pay = 'due' then 'pending' else 'paid' end,
           'receipt_id', null, 'session_date', s.session_date, 'session_title', s.title,
           'voided', false, 'refunded', false, 'due', k.pay = 'due' and k.price > 0)), '[]'::jsonb)
    from merch_release_takes k
    join merch_release_items i on i.id = k.item_id
    join merch_releases r on r.id = k.release_id
    left join sessions s on s.id = r.session_id
    join customers c on c.id = k.customer_id
   where k.void_at is null and coalesce(c.merged_into, c.id) = p_customer;
$function$;
revoke all on function public._merch_takes_of(text) from public, anon, authenticated;

-- The live text of the two readers, changed in place.
do $p$
declare src text; f regprocedure; o text; w text; n integer; pair text[];
begin
  f := 'public.staff_merch_releases()'::regprocedure; src := pg_get_functiondef(f);
  if position('''pay_marks''' in src) > 0 then raise notice 'staff_merch_releases: already done';
  else
    foreach pair slice 1 in array array[
      ['''note'', r.note, ''closed'', r.closed,', '''note'', r.note, ''closed'', r.closed, ''pay_marks'', true,'],
      ['''void_at'', k.void_at, ''void_by'', k.void_by)', '''void_at'', k.void_at, ''void_by'', k.void_by, ''pay'', k.pay, ''paid_at'', k.paid_at, ''paid_by'', k.paid_by)']] loop
      o := pair[1]; w := pair[2];
      n := (length(src) - length(replace(src, o, ''))) / length(o);
      if n <> 1 then raise exception 'staff_merch_releases: "%" found % times, expected 1', o, n; end if;
      src := replace(src, o, w);
    end loop;
    execute src;
  end if;

  f := 'public.customer_purchases(text,text)'::regprocedure; src := pg_get_functiondef(f);
  if position('_merch_takes_of(' in src) > 0 then raise notice 'customer_purchases: already done';
  else
    foreach pair slice 1 in array array[
      ['return coalesce((', 'return (select coalesce(jsonb_agg(x order by x ->> ''at'' desc nulls last), ''[]''::jsonb) from jsonb_array_elements(coalesce(('],
      ['where s.customer_id = p_id), ''[]''::jsonb);', 'where s.customer_id = p_id), ''[]''::jsonb) || _merch_takes_of(p_id)) x);']] loop
      o := pair[1]; w := pair[2];
      n := (length(src) - length(replace(src, o, ''))) / length(o);
      if n <> 1 then raise exception 'customer_purchases: "%" found % times, expected 1', o, n; end if;
      src := replace(src, o, w);
    end loop;
    execute src;
  end if;
end $p$;

-- 2. Stock ordered and not arrived -----------------------------------------------------------------------------------
create table if not exists public.stock_orders (
  id          bigint generated always as identity primary key,
  batch       uuid not null,                       -- one list sent to one supplier
  item_id     text not null references public.inventory (id) on delete cascade,
  qty         integer not null check (qty between 1 and 100000),
  got         integer not null default 0 check (got between 0 and 1000000),
  supplier    text check (supplier is null or length(supplier) <= 120),
  ordered_at  timestamptz not null default now(),
  ordered_by  text,
  closed_at   timestamptz,                         -- all of it came, or the rest will not
  closed_by   text,
  constraint stock_orders_one unique (batch, item_id)
);
create index if not exists stock_orders_open_idx on public.stock_orders (item_id) where closed_at is null;
create index if not exists stock_orders_item_idx on public.stock_orders (item_id);
alter table public.stock_orders enable row level security;
revoke all on public.stock_orders from public, anon, authenticated;

create or replace function public.staff_stock_orders()
 returns jsonb
 language plpgsql
 stable
 security definer
 set search_path to 'public'
as $function$
begin
  if not coalesce(_staff_mod('inventory'), false) then raise exception 'NOT_STAFF' using errcode = '42501'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('batch', o.batch, 'item', o.item_id, 'qty', o.qty, 'got', o.got, 'supplier', o.supplier,
                            'at', o.ordered_at, 'by', o.ordered_by) order by o.ordered_at, o.id)
                     from stock_orders o where o.closed_at is null), '[]'::jsonb);
end $function$;
revoke all on function public.staff_stock_orders() from public, anon, authenticated;
grant execute on function public.staff_stock_orders() to authenticated;

-- p_lines [{item, qty}]. The page names the batch, so a second tap keeps one list.
create or replace function public.staff_stock_order_add(p_batch uuid, p_lines jsonb, p_supplier text default null)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare r jsonb; n integer := 0; q integer;
begin
  if not coalesce(_staff_mod('inventory', true), false) then raise exception 'NOT_STAFF' using errcode = '42501'; end if;
  if p_batch is null or p_lines is null or jsonb_typeof(p_lines) <> 'array' or jsonb_array_length(p_lines) not between 1 and 500 then
    return jsonb_build_object('ok', false, 'error', 'bad');
  end if;
  if exists (select 1 from jsonb_array_elements(p_lines) x where coalesce(x ->> 'qty', '') !~ '^[1-9][0-9]{0,4}$') then
    return jsonb_build_object('ok', false, 'error', 'bad');
  end if;
  for r in select * from jsonb_array_elements(p_lines) loop
    insert into stock_orders (batch, item_id, qty, supplier, ordered_by)
    select p_batch, i.id, (r ->> 'qty')::integer, left(nullif(btrim(coalesce(p_supplier, '')), ''), 120), _ask_who()
      from inventory i where i.id = r ->> 'item'
    on conflict (batch, item_id) do nothing;
    get diagnostics q = row_count; n := n + q;
  end loop;
  return jsonb_build_object('ok', true, 'n', n);
end $function$;
revoke all on function public.staff_stock_order_add(uuid, jsonb, text) from public, anon, authenticated;
grant execute on function public.staff_stock_order_add(uuid, jsonb, text) to authenticated;

-- p_lines [{item, qty, seen, cost, expires}]: seen is how many the page believed had come. Another device's delivery, or
-- the same tap sent twice, answers 'changed' and nothing is put on the shelf a second time.
create or replace function public.staff_stock_order_receive(p_batch uuid, p_lines jsonb, p_supplier text default null)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare r jsonb; o stock_orders; n integer := 0; q integer; v_sup text := left(nullif(btrim(coalesce(p_supplier, '')), ''), 120);
begin
  if not coalesce(_staff_mod('inventory', true), false) then raise exception 'NOT_STAFF' using errcode = '42501'; end if;
  if p_lines is null or jsonb_typeof(p_lines) <> 'array' or jsonb_array_length(p_lines) not between 1 and 500
     or exists (select 1 from jsonb_array_elements(p_lines) x where coalesce(x ->> 'qty', '') !~ '^[1-9][0-9]{0,4}$')
     or (select count(*) <> count(distinct x ->> 'item') from jsonb_array_elements(p_lines) x) then
    return jsonb_build_object('ok', false, 'error', 'bad');
  end if;
  perform 1 from stock_orders where batch = p_batch order by id for update;
  if exists (select 1 from jsonb_array_elements(p_lines) x
              where not exists (select 1 from stock_orders k where k.batch = p_batch and k.item_id = x ->> 'item' and k.closed_at is null
                                   and k.got = coalesce(nullif(x ->> 'seen', '')::integer, 0))) then
    return jsonb_build_object('ok', false, 'error', 'changed');
  end if;
  for r in select * from jsonb_array_elements(p_lines) loop
    q := (r ->> 'qty')::integer;
    select * into o from stock_orders where batch = p_batch and item_id = r ->> 'item';
    perform staff_inventory_receive(o.item_id, q, nullif(r ->> 'cost', '')::numeric, coalesce(v_sup, o.supplier), nullif(r ->> 'expires', '')::date, null, _ask_who());
    update stock_orders set got = got + q, closed_at = case when got + q >= qty then now() end,
                            closed_by = case when got + q >= qty then _ask_who() end
     where id = o.id;
    n := n + q;
  end loop;
  return jsonb_build_object('ok', true, 'n', n);
end $function$;
revoke all on function public.staff_stock_order_receive(uuid, jsonb, text) from public, anon, authenticated;
grant execute on function public.staff_stock_order_receive(uuid, jsonb, text) to authenticated;

-- The rest of a line will not come: it is no longer on its way. The row stays.
create or replace function public.staff_stock_order_close(p_batch uuid, p_item text)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
begin
  if not coalesce(_staff_mod('inventory', true), false) then raise exception 'NOT_STAFF' using errcode = '42501'; end if;
  update stock_orders set closed_at = now(), closed_by = _ask_who() where batch = p_batch and item_id = p_item and closed_at is null;
  return jsonb_build_object('ok', true);
end $function$;
revoke all on function public.staff_stock_order_close(uuid, text) from public, anon, authenticated;
grant execute on function public.staff_stock_order_close(uuid, text) to authenticated;

insert into supabase_migrations.schema_migrations (version, name)
values ('20261231171100', 'sp170_a_shop')
on conflict (version) do nothing;

commit;

notify pgrst, 'reload schema';
