-- ============================================================================
-- The MMC x KAUST collection's sizes (the owner, 2026-12-02: "there are no white hoodies remove them", "add an xs size for
-- t shirts", "the 3xl size is only for hoodies not tshirt"). After this:
--   T-shirt: black and white, XS, S, M, L, XL, 2XL.
--   Hoodie:  black only,      S, M, L, XL, 2XL, 3XL.
-- merch_public / customer_merch already build each item's colours and sizes from the merch_stock rows that exist, and
-- customer_merch_order refuses a line with no row, so no function changes:
--  1. merch_stock's size check also allows 'XS' and '3XL' (the constraint found by its real name in pg_constraint).
--  2. New rows at qty 0: XS for tee/black and tee/white, 3XL for hoodie/black. Staff fill in the counts.
--  3. The five hoodie/white rows are deleted. Refused if any order holds a hoodie in white.
--
-- Rollback:
--   delete from public.merch_stock where (item_id = 'tee' and size = 'XS') or (item_id = 'hoodie' and size = '3XL');
--   insert into public.merch_stock (item_id, color, size, qty)
--     select 'hoodie', 'white', s, 0 from unnest(array['S','M','L','XL','2XL']) s on conflict do nothing;
--   (the wider size check may stay: an allowed value with no row is never offered)
--   delete from supabase_migrations.schema_migrations where version = '20261202220000';
-- Idempotent. Needs 20261202120000_merch_kaust.
-- ============================================================================

begin;
set local lock_timeout = '5s';

/* -- 1. the sizes allowed --------------------------------------------------------------------------------------------- */
do $do$
declare c record;
begin
  for c in select con.conname, pg_get_constraintdef(con.oid) as def
             from pg_constraint con
            where con.conrelid = 'public.merch_stock'::regclass and con.contype = 'c'
              and pg_get_constraintdef(con.oid) ~ '\msize\M' loop
    if c.def !~ '3XL' or c.def !~ '''XS''' then
      execute format('alter table public.merch_stock drop constraint %I', c.conname);
    end if;
  end loop;
  if not exists (select 1 from pg_constraint con
                  where con.conrelid = 'public.merch_stock'::regclass and con.contype = 'c'
                    and pg_get_constraintdef(con.oid) ~ '3XL' and pg_get_constraintdef(con.oid) ~ '''XS''') then
    alter table public.merch_stock add constraint merch_stock_size_check
      check (size in ('XS', 'S', 'M', 'L', 'XL', '2XL', '3XL'));
  end if;
end $do$;

/* -- 2. the new sizes ------------------------------------------------------------------------------------------------- */
insert into public.merch_stock (item_id, color, size, qty) values
  ('tee', 'black', 'XS', 0), ('tee', 'white', 'XS', 0), ('hoodie', 'black', '3XL', 0)
on conflict do nothing;

/* -- 3. no white hoodies ---------------------------------------------------------------------------------------------- */
do $do$
begin
  if exists (select 1 from public.merch_orders o, jsonb_array_elements(o.lines) l
              where l->>'item' = 'hoodie' and l->>'color' = 'white') then
    raise exception 'an order holds a white hoodie: answer it before the hoodie/white rows go';
  end if;
end $do$;
delete from public.merch_stock where item_id = 'hoodie' and color = 'white';

/* -- checks ------------------------------------------------------------------------------------------------------------ */
do $chk$
begin
  if (select string_agg(color || ':' || size, ',' order by color, size) from public.merch_stock where item_id = 'tee')
     <> 'black:2XL,black:L,black:M,black:S,black:XL,black:XS,white:2XL,white:L,white:M,white:S,white:XL,white:XS' then
    raise exception 'the T-shirt rows are not black and white, XS to 2XL';
  end if;
  if (select string_agg(color || ':' || size, ',' order by color, size) from public.merch_stock where item_id = 'hoodie')
     <> 'black:2XL,black:3XL,black:L,black:M,black:S,black:XL' then
    raise exception 'the hoodie rows are not black only, S to 3XL';
  end if;
end $chk$;

insert into supabase_migrations.schema_migrations (version, name)
values ('20261202220000', 'merch_sizes_no_white_hoodie')
on conflict (version) do nothing;

notify pgrst, 'reload schema';

commit;

-- Check (read only): each item's colours and sizes, and what riders are sent.
select item_id, color, string_agg(size, ' ' order by array_position(array['XS','S','M','L','XL','2XL','3XL'], size)) as sizes
  from public.merch_stock group by item_id, color order by item_id, color;
select jsonb_path_query(public.merch_public(), '$.items[*].sizes');
