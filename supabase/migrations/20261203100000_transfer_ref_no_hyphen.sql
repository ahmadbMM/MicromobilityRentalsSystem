-- ============================================================================
-- A transfer reference without a hyphen (the user, 2026-12-03: "the reference number when transferring money cant include
-- a hyphen"). A bank's transfer note refuses the hyphen in MK-XXXX.
--
--  1. merch_orders.ref: new orders are MK and four characters (MK7QX2). The check takes both, so the orders made before
--     (MK-XXXX) stay as they are; staff search finds either way.
--  2. customer_merch_order: makes new references in the new form, and still keeps one a page proposes in either form (a
--     page loaded before this showed its rider MK-XXXX). Two lines changed by an anchored swap; nothing else moves.
-- The KAUST Triathlon Transport reference (KB + six) is made on the page from the booking's id: no database change.
--
-- Rollback:
--   (the two lines back: swap 'MK' || and '^MK-?[2-9A-HJ-NP-Z]{4}$' back to 'MK-' || and '^MK-[2-9A-HJ-NP-Z]{4}$' in
--   customer_merch_order; the check back to '^MK-[2-9A-HJ-NP-Z]{4}$' only once no order holds a new reference)
--   delete from supabase_migrations.schema_migrations where version = '20261203100000';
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

-- 1. both forms allowed
alter table public.merch_orders drop constraint if exists merch_orders_ref_check;
alter table public.merch_orders add constraint merch_orders_ref_check check (ref ~ '^MK-?[2-9A-HJ-NP-Z]{4}$');

-- 2. the function makes and keeps the new form
do $do$
declare
  d text := pg_get_functiondef('public.customer_merch_order(text,text,jsonb,text,text,text,text)'::regprocedure);
begin
  d := pg_temp._swap(d, $a$if v_ref ~ '^MK-[2-9A-HJ-NP-Z]{4}$' and$a$, $b$if v_ref ~ '^MK-?[2-9A-HJ-NP-Z]{4}$' and$b$);
  d := pg_temp._swap(d, $a$v_ref := 'MK-' ||$a$, $b$v_ref := 'MK' ||$b$);
  execute d;
end $do$;

do $chk$
declare d text := pg_get_functiondef('public.customer_merch_order(text,text,jsonb,text,text,text,text)'::regprocedure);
begin
  if position($x$v_ref := 'MK' ||$x$ in d) = 0 then raise exception 'customer_merch_order still makes MK- references'; end if;
  if not (select p.prosecdef from pg_proc p where p.oid = 'public.customer_merch_order(text,text,jsonb,text,text,text,text)'::regprocedure) then
    raise exception 'customer_merch_order lost SECURITY DEFINER';
  end if;
  if not has_function_privilege('anon', 'public.customer_merch_order(text,text,jsonb,text,text,text,text)', 'execute') then
    raise exception 'customer_merch_order is not callable by riders';
  end if;
end $chk$;

insert into supabase_migrations.schema_migrations (version, name)
values ('20261203100000', 'transfer_ref_no_hyphen')
on conflict (version) do nothing;

commit;

notify pgrst, 'reload schema';

-- check (read only):
-- select (select pg_get_constraintdef(oid) from pg_constraint where conname = 'merch_orders_ref_check') as ref_check,
--        position('''MK'' ||' in pg_get_functiondef('public.customer_merch_order(text,text,jsonb,text,text,text,text)'::regprocedure)) > 0 as makes_mk,
--        position('''MK-'' ||' in pg_get_functiondef('public.customer_merch_order(text,text,jsonb,text,text,text,text)'::regprocedure)) = 0 as no_hyphen,
--        (select name from supabase_migrations.schema_migrations where version = '20261203100000') as ledger;
