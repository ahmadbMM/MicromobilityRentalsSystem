-- ============================================================================
-- The Saturday Social Ride as a merch collection place (the user, 2026-12-03: "add saturday social ride as an option for
-- collection point").
--
--  1. merch_orders.pickup takes 'saturday' beside 'ktri', 'branch' and 'jcc'.
--  2. customer_merch_order offers it to riders (staff can still turn it off in the page look: look.pickups.saturday = false,
--     20261203120000), and staff_merch_pickup lets staff move an order to it. One anchored swap in each; nothing else moves.
--
-- Safe before the apps: nothing sends 'saturday' until they offer it.
--
-- Rollback (only once no order holds 'saturday'):
--   the two swaps back (('ktri', 'branch', 'jcc', 'saturday') -> ('ktri', 'branch', 'jcc')) and the check back to the three;
--   delete from supabase_migrations.schema_migrations where version = '20261203140000';
-- Idempotent: a second run changes nothing.
-- ============================================================================

begin;
set local lock_timeout = '5s';

create or replace function pg_temp._swap(def text, a text, b text) returns text language plpgsql as $f$
begin
  if b <> '' and position(b in def) > 0 then return def; end if;
  if position(a in def) = 0 then raise exception 'anchor not found: %', left(a, 90); end if;
  if (length(def) - length(replace(def, a, ''))) / length(a) <> 1 then
    raise exception 'anchor found more than once: %', left(a, 90);
  end if;
  return replace(def, a, b);
end $f$;

alter table public.merch_orders drop constraint if exists merch_orders_pickup_check;
alter table public.merch_orders add constraint merch_orders_pickup_check check (pickup in ('ktri', 'branch', 'jcc', 'saturday'));

do $do$
declare d text;
begin
  d := pg_get_functiondef('public.customer_merch_order(text,text,jsonb,text,text,text,text)'::regprocedure);
  execute pg_temp._swap(d, $a$if v_pick not in ('ktri', 'branch', 'jcc')$a$, $b$if v_pick not in ('ktri', 'branch', 'jcc', 'saturday')$b$);
  d := pg_get_functiondef('public.staff_merch_pickup(bigint,text)'::regprocedure);
  execute pg_temp._swap(d, $a$if v_pick not in ('ktri', 'branch', 'jcc')$a$, $b$if v_pick not in ('ktri', 'branch', 'jcc', 'saturday')$b$);
end $do$;

do $chk$
declare f text;
begin
  foreach f in array array['public.customer_merch_order(text,text,jsonb,text,text,text,text)', 'public.staff_merch_pickup(bigint,text)'] loop
    if position($x$'jcc', 'saturday')$x$ in pg_get_functiondef(f::regprocedure)) = 0 then raise exception '% lacks saturday', f; end if;
    if not exists (select 1 from pg_proc p where p.oid = f::regprocedure and p.prosecdef
                     and exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c like 'search_path=%')) then
      raise exception '% lost SECURITY DEFINER or its search_path', f;
    end if;
  end loop;
  if not has_function_privilege('anon', 'public.customer_merch_order(text,text,jsonb,text,text,text,text)', 'execute') then
    raise exception 'customer_merch_order lost its anon grant';
  end if;
  if has_function_privilege('anon', 'public.staff_merch_pickup(bigint,text)', 'execute') then
    raise exception 'staff_merch_pickup is open to anon';
  end if;
end $chk$;

insert into supabase_migrations.schema_migrations (version, name)
values ('20261203140000', 'merch_pickup_saturday')
on conflict (version) do nothing;

commit;

notify pgrst, 'reload schema';

-- check (read only):
-- select (select pg_get_constraintdef(oid) from pg_constraint where conname = 'merch_orders_pickup_check') as pickup_check,
--        position('''jcc'', ''saturday'')' in pg_get_functiondef('public.customer_merch_order(text,text,jsonb,text,text,text,text)'::regprocedure)) > 0 as order_fn,
--        position('''jcc'', ''saturday'')' in pg_get_functiondef('public.staff_merch_pickup(bigint,text)'::regprocedure)) > 0 as staff_fn,
--        (select name from supabase_migrations.schema_migrations where version = '20261203140000') as ledger;
