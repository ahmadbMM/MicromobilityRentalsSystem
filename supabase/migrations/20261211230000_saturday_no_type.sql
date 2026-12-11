-- ============================================================================
-- 20261211230000_saturday_no_type
--
-- The Saturday Social Ride no longer asks a rider for a bike type (the owner, 2026-12-11: "dont ask them for the bike
-- type, change it to a question that asks do you own a bike? yes or no, if no just show them a message under it that says
-- come early to get the bike to your preference"). Yes books the type Own; No books Any, and staff give the bike at the
-- check-in. customer_create_booking refused Any from every rider (PICK_TYPE, 20261002160000): it now takes it on a
-- ride of kind 'saturday' and nowhere else. One line, patched in place from the live definition, so the header
-- (SECURITY DEFINER, search_path) and every other line stay.
--
-- Rollback: run the same replace the other way (remove " and coalesce(s.ride_kind, '') <> 'saturday'" from that line).
-- Idempotent: safe to re-run. Run supabase/checks/security-attributes.sql after.
-- ============================================================================

begin;
set local lock_timeout = '5s';

do $mig$
declare d text; c integer;
  a text := $a$    if _type = 'Any' then   -- Any is staff's to give (20261002160000)$a$;
  b text := $b$    if _type = 'Any' and coalesce(s.ride_kind, '') <> 'saturday' then   -- Any is staff's to give (20261002160000); the Saturday ride's "no bike of my own" (20261211230000)$b$;
begin
  if to_regprocedure('public.customer_create_booking(text,text,jsonb)') is null then
    raise exception 'saturday_no_type: customer_create_booking is missing on this database';
  end if;
  d := pg_get_functiondef('public.customer_create_booking(text,text,jsonb)'::regprocedure);
  if position(b in d) > 0 then
    raise notice 'customer_create_booking already takes Any on a Saturday ride';
  else
    c := (length(d) - length(replace(d, a, ''))) / length(a);
    if c <> 1 then
      raise exception 'saturday_no_type: customer_create_booking is not as expected (found % of the PICK_TYPE line); change it by hand', c;
    end if;
    execute replace(d, a, b);
  end if;
end $mig$;

do $chk$
declare d text := pg_get_functiondef('public.customer_create_booking(text,text,jsonb)'::regprocedure);
begin
  if position($x$<> 'saturday' then   -- Any is staff's to give$x$ in d) = 0 or position('SECURITY DEFINER' in d) = 0 then
    raise exception 'customer_create_booking is not patched or lost SECURITY DEFINER';
  end if;
  if not has_function_privilege('anon', 'public.customer_create_booking(text,text,jsonb)', 'execute')
     or not has_function_privilege('authenticated', 'public.customer_create_booking(text,text,jsonb)', 'execute') then
    raise exception 'customer_create_booking lost the riders'' grant';
  end if;
end $chk$;

insert into supabase_migrations.schema_migrations (version, name)
values ('20261211230000', 'saturday_no_type')
on conflict (version) do nothing;

notify pgrst, 'reload schema';

commit;

-- Check (read only):
-- select (select prosecdef from pg_proc where oid = 'public.customer_create_booking(text,text,jsonb)'::regprocedure) as definer,
--        position('<> ''saturday'' then   -- Any is staff''s to give' in pg_get_functiondef('public.customer_create_booking(text,text,jsonb)'::regprocedure)) > 0 as patched,
--        (select name from supabase_migrations.schema_migrations where version = '20261211230000') as ledger;
