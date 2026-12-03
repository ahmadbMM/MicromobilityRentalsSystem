-- ============================================================================
-- The riders' merch page, set by staff (the user, 2026-12-03: "include customizationn as much as possible in the report
-- builder and in the merch page too"; the merch page = the booking app's and micromobility.sa's).
--
--  1. merch_settings.look jsonb (an object, 30,000 bytes at most) and merch_items.look jsonb (an object, 8,000 bytes at
--     most), both not null default '{}'. '{}' = today's page exactly. Shape:
--       settings.look = { text: {<key>: {<lang>: text}}  (keys: title, intro, card_title, card_text, popup_title,
--                                                         popup_text, returns, collect_note, badge),
--                         show: {home_card, popup, size_chart, returns, vat, seller: bool},
--                         accent: green | black | orange | blue | red | purple,
--                         hero: <https url> | null,
--                         pickups: {ktri, branch, jcc: bool}  (false = not offered),
--                         pickup_text: {ktri|branch|jcc: {<lang>: text}} }
--       item.look = { text: {name, desc, badge: {<lang>: text}}, photos: {<colour>: [<https url>, ...]},
--                     colors: {<colour>: {<lang>: text}} }
--     The readers (booking app, website) keep only pictures on the photos bucket's public URL or on micromobility.sa /
--     experiences.micromobility.sa. Staff write both columns through the existing update policies
--     (_staff_mod('merch', true)) and the table-level update grant, which covers a new column.
--  2. _merch_public_core() gives 'look' (the settings') and each item's 'look'; nothing else changes (merch_public and
--     customer_merch call it as they are).
--  3. customer_merch_order refuses a collection place turned off in look.pickups with 'pickup' (an anchored patch; the
--     migration stops if the anchor is gone).
--
-- Safe before or after the app: the app reads a missing look as '{}', and saving a look before this runs is refused
-- (an unknown column) and says so.
--
-- Rollback:
--   (re-run 20261202120000's _merch_public_core and customer_merch_order sections, then)
--   alter table public.merch_settings drop column if exists look;
--   alter table public.merch_items drop column if exists look;
--   delete from supabase_migrations.schema_migrations where version = '20261203120000';
-- Idempotent. Needs 20261202120000_merch_kaust.
-- ============================================================================

begin;
set local lock_timeout = '5s';

-- A patch: an anchor to its new text (as 20261202120000). Run again, the new text is there and nothing changes.
create or replace function pg_temp._swap(def text, a text, b text) returns text language plpgsql as $f$
begin
  if b <> '' and position(b in def) > 0 then return def; end if;
  if position(a in def) = 0 then raise exception 'anchor not found: %', left(a, 90); end if;
  if (length(def) - length(replace(def, a, ''))) / length(a) <> 1 then
    raise exception 'anchor found more than once: %', left(a, 90);
  end if;
  return replace(def, a, b);
end $f$;


/* -- 1. the columns ------------------------------------------------------------------------------------------------- */
alter table public.merch_settings add column if not exists look jsonb not null default '{}'::jsonb;
alter table public.merch_items add column if not exists look jsonb not null default '{}'::jsonb;
alter table public.merch_settings drop constraint if exists merch_settings_look_check;
alter table public.merch_settings add constraint merch_settings_look_check
  check (jsonb_typeof(look) = 'object' and octet_length(look::text) <= 30000);
alter table public.merch_items drop constraint if exists merch_items_look_check;
alter table public.merch_items add constraint merch_items_look_check
  check (jsonb_typeof(look) = 'object' and octet_length(look::text) <= 8000);
comment on column public.merch_settings.look is 'The riders'' merch page as staff set it: text overrides per language, show switches, accent, hero picture, collection places on/off and their text. {} = the built-in page (20261203120000).';
comment on column public.merch_items.look is 'An item''s look on the riders'' page: name/desc/badge per language, pictures per colour, colour labels. {} = built in (20261203120000).';


/* -- 2. what anyone may see: + look ----------------------------------------------------------------------------------- */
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
    'look', coalesce(st.look, '{}'::jsonb),
    'items', coalesce((
      select jsonb_agg(jsonb_build_object('id', i.id, 'name', i.name, 'name_ar', i.name_ar,
               'price_full', i.price_full, 'price_member', i.price_member,
               'look', coalesce(i.look, '{}'::jsonb),
               'sizes', (select jsonb_object_agg(c.color, (select jsonb_object_agg(s.size, s.qty > 0)
                                                               from merch_stock s where s.item_id = i.id and s.color = c.color))
                           from (select distinct color from merch_stock where item_id = i.id) c))
             order by i.sort, i.id)
        from merch_items i where i.active), '[]'::jsonb))
    from (select 1) one left join merch_settings st on st.id = 1
$function$;
revoke all on function public._merch_public_core() from public, anon, authenticated;


/* -- 3. a collection place turned off is refused ----------------------------------------------------------------------- */
do $do$
declare v text;
begin
  v := pg_get_functiondef('public.customer_merch_order(text,text,jsonb,text,text,text,text)'::regprocedure);
  v := pg_temp._swap(v,
    $a$     or (v_pick = 'ktri' and (now() at time zone 'Asia/Riyadh')::date > v_set.ktri_until) then$a$,
    $b$     or (v_pick = 'ktri' and (now() at time zone 'Asia/Riyadh')::date > v_set.ktri_until)
     or coalesce(v_set.look->'pickups'->>v_pick, 'true') = 'false' then$b$);
  execute v;
end $do$;


/* -- checks ------------------------------------------------------------------------------------------------------------- */
do $chk$
declare f text;
begin
  foreach f in array array['public._merch_public_core()', 'public.customer_merch_order(text,text,jsonb,text,text,text,text)'] loop
    if not exists (select 1 from pg_proc p where p.oid = f::regprocedure and p.prosecdef
                     and exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c like 'search_path=%')) then
      raise exception '% is missing, or lost SECURITY DEFINER or its search_path', f;
    end if;
  end loop;
  if pg_get_functiondef('public.customer_merch_order(text,text,jsonb,text,text,text,text)'::regprocedure)
       not like '%v_set.look->''pickups''->>v_pick%' then
    raise exception 'customer_merch_order lacks the pickups check';
  end if;
  if pg_get_functiondef('public._merch_public_core()'::regprocedure) not like '%''look'', coalesce(i.look%' then
    raise exception '_merch_public_core lacks the item look';
  end if;
  if has_function_privilege('anon', 'public._merch_public_core()', 'execute')
     or has_function_privilege('authenticated', 'public._merch_public_core()', 'execute') then
    raise exception '_merch_public_core is open to a client';
  end if;
  if not has_function_privilege('anon', 'public.customer_merch_order(text,text,jsonb,text,text,text,text)', 'execute') then
    raise exception 'customer_merch_order lost its anon grant';
  end if;
  if not has_column_privilege('authenticated', 'public.merch_settings', 'look', 'update')
     or not has_column_privilege('authenticated', 'public.merch_items', 'look', 'update')
     or not has_column_privilege('authenticated', 'public.merch_items', 'price_full', 'update')
     or not has_column_privilege('authenticated', 'public.merch_items', 'active', 'update')
     or not has_column_privilege('authenticated', 'public.merch_items', 'sort', 'update') then
    raise exception 'staff cannot update look / prices / active / sort';
  end if;
  if has_column_privilege('anon', 'public.merch_settings', 'look', 'select') then
    raise exception 'merch_settings.look is open to anon';
  end if;
end $chk$;

insert into supabase_migrations.schema_migrations (version, name)
values ('20261203120000', 'merch_look')
on conflict (version) do nothing;

commit;

notify pgrst, 'reload schema';

-- check (read only): the columns, the public look, the pickups check, the ledger row.
-- select (select json_agg(json_build_object('t', table_name, 'c', column_name, 'default', column_default))
--           from information_schema.columns where table_schema = 'public' and column_name = 'look'
--            and table_name in ('merch_settings', 'merch_items')) as cols,
--        public.merch_public()->'look' as look,
--        (select jsonb_agg(i->'look') from jsonb_array_elements(public.merch_public()->'items') i) as item_looks,
--        pg_get_functiondef('public.customer_merch_order(text,text,jsonb,text,text,text,text)'::regprocedure)
--          like '%look->''pickups''%' as pickups_check,
--        (select name from supabase_migrations.schema_migrations where version = '20261203120000') as ledger;
