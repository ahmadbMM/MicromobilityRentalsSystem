-- ============================================================================
-- 20270101120000_session_water.sql   (both databases: staging, then production; before the app that calls it)
-- The water of a session (the user, 2027-01-01: "add the amount of water bottles and cartons to each session ... number
-- of cartons and the brand ... if the cartons were the same or have different sizes and amounts, for example 2 cartons
-- 1 40 pieces 330ml 1 20 pieces 500ml ... allow there to be presets"; and, asked: what came back is counted too, the
-- totals are in Reports, and the bottles are taken from Inventory's stock).
--
--   water_brands       the list staff pick from: a name (English, Arabic) and a picture. Never deleted, only hidden.
--   water_presets      a named set of lines, laid onto a session in one tap.
--   session_water      one row a session: lines = [{b: brand, c: cartons, p: pieces a carton, ml: a bottle's size,
--                      left: bottles that came back, absent until counted}], a note, and what the stock has been moved
--                      by for it (applied = {inventory item: bottles}, stock_at = when; null = not yet).
--   water_stock_items  which Inventory item holds a brand's bottles of one size, and since which day. Only a water with a
--                      row here moves stock, and only for the sessions of that day and later.
--   Nobody reaches the four tables through the API: everything goes through the functions below.
--
--   staff_water_book(from)                          every staff account: brands, presets, each session's water from a date
--                                                   (45 days back when none is given), the stock of the waters counted in
--                                                   Inventory, and what the caller may do. Also settles the stock of the
--                                                   sessions whose day has come (below).
--   staff_session_water_save(session, lines, note, by)   Bookings' / Sessions' edit right. Empty lines and no note clears it.
--   staff_session_water_move(from, to)              a session that took a new id (its date moved) keeps its water.
--   staff_water_brand_save(id, name, name_ar, image, active)   admins. id null = a new brand.
--   staff_water_preset_save(id, name, lines) / staff_water_preset_delete(id)   admins.
--   staff_water_stock_item(brand, ml, by)           Inventory's edit right: this brand and size is counted in Inventory from
--                                                   today on, on the item that already holds it (a Drinks item called Water
--                                                   of that brand and size) or on a new one. Earlier sessions move nothing.
--
-- Stock. Inventory counts bottles. A session's water moves the stock once the session's day has come (Riyadh), never for a
-- date still ahead: a ride copied twelve weeks on would otherwise empty the shelf today. The move is the bottles taken
-- less the bottles that came back, as one inventory_moves row with the new reason 'session_water' and the session as its
-- ref; every later edit moves the difference only. A cancelled or deleted session holds nothing. A date still ahead is
-- settled by the first staff_water_book on or after its day.
--
-- Rollback:
--   begin;
--   drop function if exists public.staff_water_stock_item(uuid, integer, text);
--   drop function if exists public.staff_water_preset_delete(uuid);
--   drop function if exists public.staff_water_preset_save(uuid, text, jsonb);
--   drop function if exists public.staff_water_brand_save(uuid, text, text, text, boolean);
--   drop function if exists public.staff_session_water_move(text, text);
--   drop function if exists public.staff_session_water_save(text, jsonb, text, text);
--   drop function if exists public.staff_water_book(date);
--   drop function if exists public._water_stock_sync(text, text);
--   drop function if exists public._water_stock_json();
--   drop function if exists public._water_lines_clean(jsonb, boolean);
--   drop table if exists public.water_stock_items, public.session_water, public.water_presets, public.water_brands;
--   -- inventory_moves keeps its 'session_water' rows and the wider reason check; neither harms the older app.
--   delete from supabase_migrations.schema_migrations where version = '20270101120000';
--   commit;
--
-- number below main: applied to staging and production on 2027-01-01, before 20270101130000 reached main
-- Runs twice without harm. Run supabase/checks/security-attributes.sql after.
-- ============================================================================
begin;
set local lock_timeout = '5s';

create table if not exists public.water_brands (
  id         uuid primary key default gen_random_uuid(),
  name       text not null check (length(btrim(name)) between 1 and 60),
  name_ar    text check (name_ar is null or length(name_ar) <= 60),
  image      text check (image is null or length(image) <= 400),
  active     boolean not null default true,
  sort       integer not null default 0,
  created_at timestamptz not null default now()
);
create unique index if not exists water_brands_name_key on public.water_brands (lower(btrim(name)));
alter table public.water_brands enable row level security;
revoke all on public.water_brands from public, anon, authenticated;

create table if not exists public.water_presets (
  id         uuid primary key default gen_random_uuid(),
  name       text not null check (length(btrim(name)) between 1 and 60),
  lines      jsonb not null check (jsonb_typeof(lines) = 'array'),
  created_at timestamptz not null default now(),
  created_by uuid
);
alter table public.water_presets enable row level security;
revoke all on public.water_presets from public, anon, authenticated;

create table if not exists public.session_water (
  session_id text primary key,
  lines      jsonb not null default '[]'::jsonb check (jsonb_typeof(lines) = 'array'),
  note       text check (note is null or length(note) <= 300),
  applied    jsonb not null default '{}'::jsonb,
  stock_at   timestamptz,
  updated_at timestamptz not null default now(),
  updated_by uuid,
  by_name    text check (by_name is null or length(by_name) <= 120)
);
create index if not exists session_water_unsettled on public.session_water (session_id) where stock_at is null;
alter table public.session_water enable row level security;
revoke all on public.session_water from public, anon, authenticated;

create table if not exists public.water_stock_items (
  brand_id uuid not null references public.water_brands (id) on delete cascade,
  ml       integer not null check (ml between 50 and 20000),
  item_id  text not null references public.inventory (id) on update cascade on delete cascade,
  since    date not null default ((now() at time zone 'Asia/Riyadh')::date),
  primary key (brand_id, ml)
);
alter table public.water_stock_items enable row level security;
revoke all on public.water_stock_items from public, anon, authenticated;

-- A stock movement's reasons gain 'session_water' (the check is found by what it says, whatever it is called).
do $$
declare c record;
begin
  for c in select conname from pg_constraint
            where conrelid = 'public.inventory_moves'::regclass and contype = 'c'
              and pg_get_constraintdef(oid) like '%maintenance_part%' and pg_get_constraintdef(oid) not like '%session_water%' loop
    execute format('alter table public.inventory_moves drop constraint %I', c.conname);
    alter table public.inventory_moves add constraint inventory_moves_reason_check
      check (reason = any (array['received', 'sold', 'damaged', 'expired', 'team_use', 'stock_take', 'correction',
                                 'workshop_part', 'maintenance_part', 'session_water']));
  end loop;
end $$;

-- The lines as they are kept: every one whole and within bounds, or the lot is refused. p_left: a session's lines keep
-- what came back; a preset's never do.
create or replace function public._water_lines_clean(p_lines jsonb, p_left boolean)
returns jsonb
language plpgsql stable security definer set search_path to 'public'
as $$
declare v jsonb; o jsonb := '[]'::jsonb; b uuid; c int; p int; ml int; lf int;
begin
  if p_lines is null or jsonb_typeof(p_lines) <> 'array' or jsonb_array_length(p_lines) > 20 then
    raise exception 'BAD_LINES' using errcode = '22023';
  end if;
  for v in select * from jsonb_array_elements(p_lines) loop
    begin
      b := (v ->> 'b')::uuid; c := (v ->> 'c')::int; p := (v ->> 'p')::int; ml := (v ->> 'ml')::int;
      lf := case when p_left and jsonb_typeof(v -> 'left') = 'number' then (v ->> 'left')::int end;
    exception when others then
      raise exception 'BAD_LINES' using errcode = '22023';
    end;
    if b is null or c is null or p is null or ml is null
       or c not between 1 and 500 or p not between 1 and 200 or ml not between 50 and 20000
       or (lf is not null and lf not between 0 and c * p)
       or not exists (select 1 from water_brands w where w.id = b) then
      raise exception 'BAD_LINES' using errcode = '22023';
    end if;
    o := o || jsonb_build_array(jsonb_strip_nulls(jsonb_build_object('b', b, 'c', c, 'p', p, 'ml', ml, 'left', lf)));
  end loop;
  return o;
end $$;
revoke execute on function public._water_lines_clean(jsonb, boolean) from public, anon, authenticated;

create or replace function public._water_stock_json()
returns jsonb
language sql stable security definer set search_path to 'public'
as $$
  select coalesce(jsonb_agg(jsonb_build_object('b', m.brand_id, 'ml', m.ml, 'item', m.item_id, 'qty', coalesce(i.qty, 0))), '[]'::jsonb)
    from water_stock_items m join inventory i on i.id = m.item_id;
$$;
revoke execute on function public._water_stock_json() from public, anon, authenticated;

-- One session's water against the stock: what it should hold now, less what it already moved.
create or replace function public._water_stock_sync(p_session text, p_by text)
returns void
language plpgsql security definer set search_path to 'public'
as $$
declare r session_water%rowtype; v_date text; v_due boolean; v_want jsonb := '{}'::jsonb; k text; v_d int; v_qty int;
        v_today text := to_char(now() at time zone 'Asia/Riyadh', 'YYYY-MM-DD');
begin
  select * into r from session_water where session_id = p_session for update;
  if not found then return; end if;
  select s.session_date into v_date from sessions s
   where s.id = p_session and coalesce(s.status, '') <> 'deleted' and s.cancelled_at is null;
  v_due := v_date is not null and v_date <= v_today;
  if v_due then
    select coalesce(jsonb_object_agg(x.item, x.n), '{}'::jsonb) into v_want from (
      select m.item_id as item, sum((l ->> 'c')::int * (l ->> 'p')::int - coalesce((l ->> 'left')::int, 0))::int as n
        from jsonb_array_elements(r.lines) l
        join water_stock_items m on m.brand_id = (l ->> 'b')::uuid and m.ml = (l ->> 'ml')::int
                                and v_date >= to_char(m.since, 'YYYY-MM-DD')   -- counted from the day it was linked
       group by m.item_id) x
     where x.n <> 0;
  end if;
  for k in select jsonb_object_keys(r.applied || v_want) loop
    v_d := coalesce((r.applied ->> k)::int, 0) - coalesce((v_want ->> k)::int, 0);
    if v_d <> 0 then
      update inventory set qty = coalesce(qty, 0) + v_d, updated_at = _iso_now() where id = k returning qty into v_qty;
      if found then
        insert into inventory_moves (item_id, delta, reason, ref, qty_after, by_name)
        values (k, v_d, 'session_water', left(p_session, 80), v_qty, nullif(left(btrim(coalesce(p_by, '')), 120), ''));
      end if;
    end if;
  end loop;
  update session_water set applied = v_want, stock_at = case when v_due then now() end where session_id = p_session;
end $$;
revoke execute on function public._water_stock_sync(text, text) from public, anon, authenticated;

create or replace function public.staff_water_book(p_from date default null)
returns jsonb
language plpgsql security definer set search_path to 'public'
as $$
declare v_today date := (now() at time zone 'Asia/Riyadh')::date; v_from text; r record;
begin
  if not coalesce(is_staff(), false) then raise exception 'STAFF_ONLY' using errcode = '42501'; end if;
  v_from := to_char(coalesce(p_from, v_today - 45), 'YYYY-MM-DD');
  -- The sessions whose day has come since their water was saved. An account the stock refuses (a Door account:
  -- _door_write_guard) settles nothing and still reads; the next desk's read settles them.
  begin
    for r in select w.session_id from session_water w join sessions s on s.id = w.session_id
              where w.stock_at is null and s.session_date <= to_char(v_today, 'YYYY-MM-DD')
                and coalesce(s.status, '') <> 'deleted' and s.cancelled_at is null
              limit 200 loop
      perform _water_stock_sync(r.session_id, null);
    end loop;
  exception when others then
    null;
  end;
  return jsonb_build_object(
    'brands', (select coalesce(jsonb_agg(jsonb_build_object('id', b.id, 'name', b.name, 'name_ar', b.name_ar, 'image', b.image, 'active', b.active)
                                         order by b.sort, b.name), '[]'::jsonb) from water_brands b),
    'presets', (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'name', p.name, 'lines', p.lines) order by p.created_at), '[]'::jsonb)
                  from water_presets p),
    'rows', (select coalesce(jsonb_agg(jsonb_build_object('s', w.session_id, 'lines', w.lines, 'note', w.note, 'at', w.updated_at, 'by', w.by_name)), '[]'::jsonb)
               from session_water w join sessions s on s.id = w.session_id
              where s.session_date >= v_from and coalesce(s.status, '') <> 'deleted'),
    'stock', _water_stock_json(),
    'can', jsonb_build_object('edit', _staff_mod('queue', true), 'admin', is_admin(), 'inv', _staff_mod('inventory', true)));
end $$;
revoke execute on function public.staff_water_book(date) from public, anon;
grant  execute on function public.staff_water_book(date) to authenticated;

create or replace function public.staff_session_water_save(p_session text, p_lines jsonb, p_note text default null, p_by text default null)
returns jsonb
language plpgsql security definer set search_path to 'public'
as $$
declare v_lines jsonb; v_note text := nullif(left(btrim(coalesce(p_note, '')), 300), '');
        v_by text := nullif(left(btrim(coalesce(p_by, '')), 120), '');
begin
  if not coalesce(is_staff(), false) or not _staff_mod('queue', true) then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
  if not exists (select 1 from sessions s where s.id = p_session and coalesce(s.status, '') <> 'deleted') then
    raise exception 'SESSION_NOT_FOUND' using errcode = 'P0002';
  end if;
  v_lines := _water_lines_clean(p_lines, true);
  insert into session_water (session_id, lines, note, stock_at, updated_at, updated_by, by_name)
  values (p_session, v_lines, v_note, null, now(), auth.uid(), v_by)
  on conflict (session_id) do update
    set lines = excluded.lines, note = excluded.note, stock_at = null, updated_at = now(), updated_by = auth.uid(), by_name = excluded.by_name;
  perform _water_stock_sync(p_session, v_by);
  if jsonb_array_length(v_lines) = 0 and v_note is null then
    delete from session_water where session_id = p_session and applied = '{}'::jsonb;
  end if;
  return jsonb_build_object('ok', true, 'lines', v_lines, 'note', v_note, 'stock', _water_stock_json());
end $$;
revoke execute on function public.staff_session_water_save(text, jsonb, text, text) from public, anon;
grant  execute on function public.staff_session_water_save(text, jsonb, text, text) to authenticated;

create or replace function public.staff_session_water_move(p_from text, p_to text)
returns jsonb
language plpgsql security definer set search_path to 'public'
as $$
begin
  if not coalesce(is_staff(), false) or not _staff_mod('queue', true) then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
  if p_from is null or p_to is null or p_from = p_to or not exists (select 1 from sessions s where s.id = p_to)
     or exists (select 1 from session_water w where w.session_id = p_to) then
    return jsonb_build_object('ok', false);
  end if;
  update session_water set session_id = p_to, stock_at = null where session_id = p_from;
  if not found then return jsonb_build_object('ok', false); end if;
  perform _water_stock_sync(p_to, null);
  return jsonb_build_object('ok', true);
end $$;
revoke execute on function public.staff_session_water_move(text, text) from public, anon;
grant  execute on function public.staff_session_water_move(text, text) to authenticated;

-- A brand's picture is one the app holds (/assets/water/) or one uploaded to the photos bucket, nothing else.
create or replace function public.staff_water_brand_save(p_id uuid, p_name text, p_name_ar text default null, p_image text default null, p_active boolean default true)
returns jsonb
language plpgsql security definer set search_path to 'public'
as $$
declare v_name text := regexp_replace(btrim(coalesce(p_name, '')), '\s+', ' ', 'g');
        v_ar text := nullif(left(regexp_replace(btrim(coalesce(p_name_ar, '')), '\s+', ' ', 'g'), 60), '');
        v_img text := nullif(btrim(coalesce(p_image, '')), ''); v_id uuid := p_id;
begin
  if not coalesce(is_admin(), false) then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
  if length(v_name) not between 1 and 60 then raise exception 'BAD_NAME' using errcode = '22023'; end if;
  if v_img is not null and v_img !~ '^(/assets/water/[a-z0-9-]{1,40}\.(webp|jpg|png)|https://[a-z0-9-]{1,40}\.supabase\.co/storage/v1/object/public/photos/p/[A-Za-z0-9_-]{1,64}\.(jpg|jpeg|png|webp))$' then
    raise exception 'BAD_IMAGE' using errcode = '22023';
  end if;
  begin
    if v_id is null then
      insert into water_brands (name, name_ar, image, active, sort)
      values (v_name, v_ar, v_img, coalesce(p_active, true), (select coalesce(max(sort), 0) + 1 from water_brands))
      returning id into v_id;
    else
      update water_brands set name = v_name, name_ar = v_ar, image = v_img, active = coalesce(p_active, true) where id = v_id;
      if not found then raise exception 'NOT_FOUND' using errcode = 'P0002'; end if;
    end if;
  exception when unique_violation then
    raise exception 'NAME_TAKEN' using errcode = '23505';
  end;
  return jsonb_build_object('ok', true, 'id', v_id);
end $$;
revoke execute on function public.staff_water_brand_save(uuid, text, text, text, boolean) from public, anon;
grant  execute on function public.staff_water_brand_save(uuid, text, text, text, boolean) to authenticated;

create or replace function public.staff_water_preset_save(p_id uuid, p_name text, p_lines jsonb)
returns jsonb
language plpgsql security definer set search_path to 'public'
as $$
declare v_name text := regexp_replace(btrim(coalesce(p_name, '')), '\s+', ' ', 'g'); v_lines jsonb; v_id uuid := p_id;
begin
  if not coalesce(is_admin(), false) then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
  if length(v_name) not between 1 and 60 then raise exception 'BAD_NAME' using errcode = '22023'; end if;
  v_lines := _water_lines_clean(p_lines, false);
  if jsonb_array_length(v_lines) = 0 then raise exception 'BAD_LINES' using errcode = '22023'; end if;
  if v_id is null then
    if (select count(*) from water_presets) >= 40 then raise exception 'TOO_MANY' using errcode = '22023'; end if;
    insert into water_presets (name, lines, created_by) values (v_name, v_lines, auth.uid()) returning id into v_id;
  else
    update water_presets set name = v_name, lines = v_lines where id = v_id;
    if not found then raise exception 'NOT_FOUND' using errcode = 'P0002'; end if;
  end if;
  return jsonb_build_object('ok', true, 'id', v_id);
end $$;
revoke execute on function public.staff_water_preset_save(uuid, text, jsonb) from public, anon;
grant  execute on function public.staff_water_preset_save(uuid, text, jsonb) to authenticated;

create or replace function public.staff_water_preset_delete(p_id uuid)
returns jsonb
language plpgsql security definer set search_path to 'public'
as $$
begin
  if not coalesce(is_admin(), false) then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
  delete from water_presets where id = p_id;
  return jsonb_build_object('ok', true);
end $$;
revoke execute on function public.staff_water_preset_delete(uuid) from public, anon;
grant  execute on function public.staff_water_preset_delete(uuid) to authenticated;

create or replace function public.staff_water_stock_item(p_brand uuid, p_ml integer, p_by text default null)
returns jsonb
language plpgsql security definer set search_path to 'public'
as $$
declare b water_brands%rowtype; v_item text;
begin
  if not coalesce(is_staff(), false) or not _staff_mod('inventory', true) then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
  if p_ml is null or p_ml not between 50 and 20000 then raise exception 'BAD_SIZE' using errcode = '22023'; end if;
  select * into b from water_brands where id = p_brand;
  if not found then raise exception 'NOT_FOUND' using errcode = 'P0002'; end if;
  select m.item_id into v_item from water_stock_items m where m.brand_id = p_brand and m.ml = p_ml;
  if v_item is null then
    select i.id into v_item from inventory i
     where lower(btrim(coalesce(i.brand, ''))) = lower(btrim(b.name)) and i.volume_ml = p_ml
       and i.category = 'Drinks' and lower(btrim(i.name)) = 'water'
     order by i.id limit 1;
    if v_item is null then
      v_item := substr(replace(gen_random_uuid()::text, '-', ''), 1, 15);
      insert into inventory (id, name, category, qty, low_threshold, updated_at, brand, photo, volume_ml)
      values (v_item, 'Water', 'Drinks', 0, 0, _iso_now(), b.name,
              case when b.image like '/%' then 'https://experiences.micromobility.sa' || b.image else b.image end, p_ml);
    end if;
    insert into water_stock_items (brand_id, ml, item_id) values (p_brand, p_ml, v_item);
  end if;
  return jsonb_build_object('ok', true, 'item', v_item, 'stock', _water_stock_json());
end $$;
revoke execute on function public.staff_water_stock_item(uuid, integer, text) from public, anon;
grant  execute on function public.staff_water_stock_item(uuid, integer, text) to authenticated;

-- The list starts with the water the desk already holds and the brands most sold in the Kingdom; each picture is a file
-- of the app (assets/water/). Only into an empty list.
insert into public.water_brands (name, name_ar, image, sort)
select v.name, v.name_ar, '/assets/water/' || v.slug || '.webp', v.sort
  from (values ('VOSS', 'فوس', 'voss', 1), ('Nova', 'نوفا', 'nova', 2), ('Berain', 'بيرين', 'berain', 3),
               ('Aquafina', 'أكوافينا', 'aquafina', 4), ('Nestle Pure Life', 'نستله بيور لايف', 'nestle-pure-life', 5),
               ('Hana', 'هنا', 'hana', 6), ('Tania', 'تانيا', 'tania', 7)) as v (name, name_ar, slug, sort)
 where not exists (select 1 from public.water_brands);

-- The VOSS water Inventory already counts (Drinks, 250 ml) is the stock of that brand and size.
insert into public.water_stock_items (brand_id, ml, item_id)
select b.id, 250, (select i.id from public.inventory i
                    where lower(btrim(coalesce(i.brand, ''))) = 'voss' and i.volume_ml = 250 and i.category = 'Drinks' and lower(btrim(i.name)) = 'water'
                    order by i.id limit 1)
  from public.water_brands b
 where b.name = 'VOSS'
   and exists (select 1 from public.inventory i
                where lower(btrim(coalesce(i.brand, ''))) = 'voss' and i.volume_ml = 250 and i.category = 'Drinks' and lower(btrim(i.name)) = 'water')
on conflict do nothing;

insert into supabase_migrations.schema_migrations (version, name)
values ('20270101120000', 'session_water')
on conflict (version) do nothing;

commit;

-- Check (read-only), after the run:
--   select (select count(*) from public.water_brands) as brands, (select count(*) from public.water_stock_items) as stock_items,
--          (select count(*) from pg_proc where proname like 'staff%water%') as functions,
--          (select name from supabase_migrations.schema_migrations where version = '20270101120000') as ledger;
--   -- brands 7, stock_items 1 on production (0 where Inventory has no VOSS water), functions 7, ledger session_water
