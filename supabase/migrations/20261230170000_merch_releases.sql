-- ============================================================================
-- 20261230170000_merch_releases
--
-- Merch > Releases (the user, 2026-12-30: "add a new feature in merch to add something to a session for a release and in
-- that release is specific sizes and if there were quantities for each size and colors and prices and then staff can add
-- people to it with the amount and price for each customer and it gets linked to the customer and so we know who took
-- what and when and create visualizations and reports for it"). Staff only. Additive only.
--
--  1. merch_releases: a release staff name, tied to one session or to none, open or closed.
--     merch_release_items: what the release holds: an item in a colour and a size (either may be empty), how many there
--     are (null = not counted) and its price.
--     merch_release_takes: a person's take: the account, the item, how many, the price of one for this person, a note,
--     when and by whom. Taken back = void_at / void_by (the row stays, no figure counts it).
--     None of the three is granted to the app: everything goes through the functions below.
--  2. staff_merch_releases(): every release with its items and takes (the name and mobile of the account as it is now; an
--     account merged into another reads as its keeper). Merch's read right.
--     staff_merch_release_save(id, name, session, note, closed, items): a new release (id null) or a changed one, with
--     its items [{id, item, color, size, qty, price}] in the order sent (items null = left as they are). Refused whole (an exception, nothing written):
--     MRL_BAD a value out of range, MRL_DUP the same item, colour and size twice, MRL_USED an item left out that someone
--     took, MRL_BELOW a count under what was already given, MRL_GONE the release is not there.
--     staff_merch_release_take(release, item, customer, qty, price, note, id): a take (id null) or a changed one. The
--     item's row is locked and the count checked: {ok:false, error:'stock', left}. Also 'closed', 'item', 'customer',
--     'bad', 'gone'.
--     staff_merch_release_void(id, back): taken back, or put back (the count checked again).
--     staff_merch_release_delete(id): a release nobody took from ('used' otherwise).
--     Each write needs Merch's edit right.
--
-- Rollback:
--   begin;
--   drop function if exists public.staff_merch_release_delete(bigint);
--   drop function if exists public.staff_merch_release_void(bigint, boolean);
--   drop function if exists public.staff_merch_release_take(bigint, bigint, text, integer, numeric, text, bigint);
--   drop function if exists public.staff_merch_release_save(bigint, text, text, text, boolean, jsonb);
--   drop function if exists public.staff_merch_releases();
--   drop table if exists public.merch_release_takes;
--   drop table if exists public.merch_release_items;
--   drop table if exists public.merch_releases;
--   delete from supabase_migrations.schema_migrations where version = '20261230170000';
--   commit;
--
-- number below main: applied to staging and production on 2026-12-30, before 20261230190000_badge_times reached main
-- Idempotent: safe to re-run. Needs _staff_mod (20261121300000) and _ask_who (20261113010000).
-- Run supabase/checks/security-attributes.sql after.
-- ============================================================================

begin;
set local lock_timeout = '5s';

create table if not exists public.merch_releases (
  id          bigint generated always as identity primary key,
  name        text not null check (char_length(name) between 1 and 80),
  session_id  text references public.sessions (id) on update cascade on delete set null,
  note        text check (note is null or char_length(note) <= 300),
  closed      boolean not null default false,
  created_by  text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
alter table public.merch_releases enable row level security;
revoke all on public.merch_releases from public, anon, authenticated;

create table if not exists public.merch_release_items (
  id          bigint generated always as identity primary key,
  release_id  bigint not null references public.merch_releases (id) on delete cascade,
  item        text not null check (char_length(item) between 1 and 60),
  color       text not null default '' check (char_length(color) <= 30),
  size        text not null default '' check (char_length(size) <= 12),
  qty         integer check (qty is null or qty between 0 and 100000),
  price       numeric(10, 2) not null default 0 check (price between 0 and 100000),
  sort        integer not null default 0,
  constraint merch_release_items_one unique (release_id, item, color, size)
);
alter table public.merch_release_items enable row level security;
revoke all on public.merch_release_items from public, anon, authenticated;

create table if not exists public.merch_release_takes (
  id           bigint generated always as identity primary key,
  release_id   bigint not null references public.merch_releases (id) on delete cascade,
  item_id      bigint not null references public.merch_release_items (id) on delete cascade,
  customer_id  text references public.customers (id) on delete set null,
  qty          integer not null check (qty between 1 and 1000),
  price        numeric(10, 2) not null check (price between 0 and 100000),
  note         text check (note is null or char_length(note) <= 200),
  taken_at     timestamptz not null default now(),
  taken_by     text,
  void_at      timestamptz,
  void_by      text
);
alter table public.merch_release_takes enable row level security;
revoke all on public.merch_release_takes from public, anon, authenticated;
create index if not exists merch_release_takes_release_idx on public.merch_release_takes (release_id);
create index if not exists merch_release_takes_item_idx on public.merch_release_takes (item_id);
create index if not exists merch_release_takes_customer_idx on public.merch_release_takes (customer_id) where customer_id is not null;

create or replace function public.staff_merch_releases()
 returns jsonb
 language plpgsql
 stable
 security definer
 set search_path to 'public'
as $function$
begin
  if not _staff_mod('merch') then raise exception 'NOT_STAFF' using errcode = '42501'; end if;
  return coalesce((
    select jsonb_agg(x.j order by x.created_at desc, x.id desc) from (
      select r.id, r.created_at, jsonb_build_object(
        'id', r.id, 'name', r.name, 'session_id', r.session_id, 'session_date', s.session_date, 'session_title', s.title,
        'note', r.note, 'closed', r.closed, 'created_by', r.created_by, 'created_at', r.created_at,
        'items', (select coalesce(jsonb_agg(jsonb_build_object('id', i.id, 'item', i.item, 'color', i.color, 'size', i.size,
                           'qty', i.qty, 'price', i.price) order by i.sort, i.id), '[]'::jsonb)
                    from merch_release_items i where i.release_id = r.id),
        'takes', (select coalesce(jsonb_agg(jsonb_build_object('id', k.id, 'item_id', k.item_id,
                           'customer_id', coalesce(c0.merged_into, c0.id), 'name', c.name, 'phone', c.phone,
                           'qty', k.qty, 'price', k.price, 'note', k.note, 'taken_at', k.taken_at, 'taken_by', k.taken_by,
                           'void_at', k.void_at, 'void_by', k.void_by) order by k.taken_at desc, k.id desc), '[]'::jsonb)
                    from merch_release_takes k
                    left join customers c0 on c0.id = k.customer_id
                    left join customers c on c.id = coalesce(c0.merged_into, c0.id)
                   where k.release_id = r.id)) as j
        from merch_releases r left join sessions s on s.id = r.session_id) x), '[]'::jsonb);
end $function$;
revoke all on function public.staff_merch_releases() from public, anon;
grant execute on function public.staff_merch_releases() to authenticated;

create or replace function public.staff_merch_release_save(p_id bigint, p_name text, p_session text, p_note text,
                                                           p_closed boolean, p_items jsonb)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare
  v_id bigint := p_id;
  v_name text := left(btrim(regexp_replace(coalesce(p_name, ''), '[[:cntrl:]]', ' ', 'g')), 80);
  v_note text := left(nullif(btrim(regexp_replace(coalesce(p_note, ''), '[[:cntrl:]]', ' ', 'g')), ''), 300);
  v_sess text := nullif(btrim(coalesce(p_session, '')), '');
  r jsonb; n integer := 0; v_iid bigint; v_keep bigint[] := '{}';
  v_item text; v_color text; v_size text; v_qty integer; v_price numeric;
begin
  if not _staff_mod('merch', true) then raise exception 'NOT_STAFF' using errcode = '42501'; end if;
  if v_name = '' or jsonb_typeof(coalesce(p_items, '[]'::jsonb)) <> 'array' or jsonb_array_length(coalesce(p_items, '[]'::jsonb)) > 400
     or (v_sess is not null and not exists (select 1 from sessions s where s.id = v_sess)) then
    raise exception 'MRL_BAD' using errcode = '22023';
  end if;
  if v_id is null then
    insert into merch_releases (name, session_id, note, closed, created_by)
    values (v_name, v_sess, v_note, coalesce(p_closed, false), _ask_who()) returning id into v_id;
  else
    update merch_releases set name = v_name, session_id = v_sess, note = v_note, closed = coalesce(p_closed, closed), updated_at = now()
     where id = v_id;
    if not found then raise exception 'MRL_GONE' using errcode = '22023'; end if;
  end if;
  if p_items is null then return jsonb_build_object('ok', true, 'id', v_id); end if;  -- the items are left as they are
  for r in select * from jsonb_array_elements(coalesce(p_items, '[]'::jsonb)) loop
    n := n + 1;
    v_iid := nullif(r->>'id', '')::bigint;
    v_item := left(btrim(regexp_replace(coalesce(r->>'item', ''), '[[:cntrl:]]', ' ', 'g')), 60);
    v_color := left(btrim(regexp_replace(coalesce(r->>'color', ''), '[[:cntrl:]]', ' ', 'g')), 30);
    v_size := left(btrim(regexp_replace(coalesce(r->>'size', ''), '[[:cntrl:]]', ' ', 'g')), 12);
    v_qty := nullif(btrim(coalesce(r->>'qty', '')), '')::integer;
    v_price := coalesce(nullif(btrim(coalesce(r->>'price', '')), '')::numeric, 0);
    if v_item = '' or v_qty < 0 or v_qty > 100000 or v_price < 0 or v_price > 100000 then
      raise exception 'MRL_BAD' using errcode = '22023';
    end if;
    begin
      if v_iid is null then
        insert into merch_release_items (release_id, item, color, size, qty, price, sort)
        values (v_id, v_item, v_color, v_size, v_qty, v_price, n) returning id into v_iid;
      else
        if v_qty is not null and v_qty < (select coalesce(sum(k.qty), 0) from merch_release_takes k where k.item_id = v_iid and k.void_at is null) then
          raise exception 'MRL_BELOW' using errcode = '22023';
        end if;
        update merch_release_items set item = v_item, color = v_color, size = v_size, qty = v_qty, price = v_price, sort = n
         where id = v_iid and release_id = v_id;
        if not found then raise exception 'MRL_BAD' using errcode = '22023'; end if;
      end if;
    exception when unique_violation then
      raise exception 'MRL_DUP' using errcode = '22023';
    end;
    v_keep := v_keep || v_iid;
  end loop;
  if exists (select 1 from merch_release_items i join merch_release_takes k on k.item_id = i.id
              where i.release_id = v_id and not (i.id = any (v_keep))) then
    raise exception 'MRL_USED' using errcode = '22023';
  end if;
  delete from merch_release_items i where i.release_id = v_id and not (i.id = any (v_keep));
  return jsonb_build_object('ok', true, 'id', v_id);
end $function$;
revoke all on function public.staff_merch_release_save(bigint, text, text, text, boolean, jsonb) from public, anon;
grant execute on function public.staff_merch_release_save(bigint, text, text, text, boolean, jsonb) to authenticated;

create or replace function public.staff_merch_release_take(p_release bigint, p_item bigint, p_customer text, p_qty integer,
                                                           p_price numeric, p_note text default null, p_id bigint default null)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare
  v_rel merch_releases; v_it merch_release_items; v_cust text; v_used integer; v_id bigint := p_id;
  v_note text := left(nullif(btrim(regexp_replace(coalesce(p_note, ''), '[[:cntrl:]]', ' ', 'g')), ''), 200);
begin
  if not _staff_mod('merch', true) then raise exception 'NOT_STAFF' using errcode = '42501'; end if;
  select * into v_rel from merch_releases where id = p_release;
  if not found then return jsonb_build_object('ok', false, 'error', 'gone'); end if;
  if v_rel.closed then return jsonb_build_object('ok', false, 'error', 'closed'); end if;
  select * into v_it from merch_release_items where id = p_item and release_id = p_release for update;
  if not found then return jsonb_build_object('ok', false, 'error', 'item'); end if;
  select coalesce(c.merged_into, c.id) into v_cust from customers c where c.id = p_customer;
  if v_cust is null then return jsonb_build_object('ok', false, 'error', 'customer'); end if;
  if p_qty is null or p_qty < 1 or p_qty > 1000 or p_price is null or p_price < 0 or p_price > 100000 then
    return jsonb_build_object('ok', false, 'error', 'bad');
  end if;
  if v_it.qty is not null then
    select coalesce(sum(k.qty), 0) into v_used from merch_release_takes k
     where k.item_id = p_item and k.void_at is null and k.id is distinct from p_id;
    if v_used + p_qty > v_it.qty then
      return jsonb_build_object('ok', false, 'error', 'stock', 'left', greatest(v_it.qty - v_used, 0));
    end if;
  end if;
  if v_id is null then
    insert into merch_release_takes (release_id, item_id, customer_id, qty, price, note, taken_by)
    values (p_release, p_item, v_cust, p_qty, round(p_price, 2), v_note, _ask_who()) returning id into v_id;
  else
    update merch_release_takes set item_id = p_item, customer_id = v_cust, qty = p_qty, price = round(p_price, 2), note = v_note
     where id = v_id and release_id = p_release and void_at is null;
    if not found then return jsonb_build_object('ok', false, 'error', 'gone'); end if;
  end if;
  return jsonb_build_object('ok', true, 'id', v_id);
end $function$;
revoke all on function public.staff_merch_release_take(bigint, bigint, text, integer, numeric, text, bigint) from public, anon;
grant execute on function public.staff_merch_release_take(bigint, bigint, text, integer, numeric, text, bigint) to authenticated;

create or replace function public.staff_merch_release_void(p_id bigint, p_back boolean default false)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare v merch_release_takes; v_it merch_release_items; v_used integer;
begin
  if not _staff_mod('merch', true) then raise exception 'NOT_STAFF' using errcode = '42501'; end if;
  select * into v from merch_release_takes where id = p_id;
  if not found then return jsonb_build_object('ok', false, 'error', 'gone'); end if;
  select * into v_it from merch_release_items where id = v.item_id for update;
  select * into v from merch_release_takes where id = p_id for update;
  if not coalesce(p_back, false) then
    update merch_release_takes set void_at = now(), void_by = _ask_who() where id = p_id and void_at is null;
  elsif v.void_at is not null then
    if v_it.qty is not null then
      select coalesce(sum(k.qty), 0) into v_used from merch_release_takes k where k.item_id = v.item_id and k.void_at is null;
      if v_used + v.qty > v_it.qty then
        return jsonb_build_object('ok', false, 'error', 'stock', 'left', greatest(v_it.qty - v_used, 0));
      end if;
    end if;
    update merch_release_takes set void_at = null, void_by = null where id = p_id;
  end if;
  return jsonb_build_object('ok', true);
end $function$;
revoke all on function public.staff_merch_release_void(bigint, boolean) from public, anon;
grant execute on function public.staff_merch_release_void(bigint, boolean) to authenticated;

create or replace function public.staff_merch_release_delete(p_id bigint)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
begin
  if not _staff_mod('merch', true) then raise exception 'NOT_STAFF' using errcode = '42501'; end if;
  if exists (select 1 from merch_release_takes k where k.release_id = p_id) then
    return jsonb_build_object('ok', false, 'error', 'used');
  end if;
  delete from merch_releases where id = p_id;
  return jsonb_build_object('ok', true);
end $function$;
revoke all on function public.staff_merch_release_delete(bigint) from public, anon;
grant execute on function public.staff_merch_release_delete(bigint) to authenticated;

do $chk$
declare f text;
begin
  foreach f in array array['public.staff_merch_releases()', 'public.staff_merch_release_save(bigint,text,text,text,boolean,jsonb)',
                           'public.staff_merch_release_take(bigint,bigint,text,integer,numeric,text,bigint)',
                           'public.staff_merch_release_void(bigint,boolean)', 'public.staff_merch_release_delete(bigint)'] loop
    if not exists (select 1 from pg_proc p where p.oid = f::regprocedure and p.prosecdef
                     and exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c like 'search_path=%')) then
      raise exception '% is missing, or lost SECURITY DEFINER or its search_path', f;
    end if;
    if has_function_privilege('anon', f, 'execute') then raise exception '% is open to anon', f; end if;
    if not has_function_privilege('authenticated', f, 'execute') then raise exception '% is not granted to staff', f; end if;
  end loop;
  foreach f in array array['public.merch_releases', 'public.merch_release_items', 'public.merch_release_takes'] loop
    if has_table_privilege('anon', f, 'select') or has_table_privilege('authenticated', f, 'select')
       or has_table_privilege('authenticated', f, 'insert') then
      raise exception '% is open to a client', f;
    end if;
    if not (select relrowsecurity from pg_class where oid = f::regclass) then raise exception '% has no RLS', f; end if;
  end loop;
end $chk$;

insert into supabase_migrations.schema_migrations (version, name)
values ('20261230170000', 'merch_releases')
on conflict (version) do nothing;

notify pgrst, 'reload schema';

commit;

-- Check (read-only), after:
-- select (select count(*) from pg_proc where proname like 'staff\_merch\_release%' and pronamespace = 'public'::regnamespace) as fns,
--        (select count(*) from information_schema.tables where table_schema = 'public' and table_name like 'merch\_release%') as tables,
--        (select count(*) from supabase_migrations.schema_migrations where version = '20261230170000') as ledger;
-- 5, 3, 1.
