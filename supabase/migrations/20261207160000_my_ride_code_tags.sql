-- ============================================================================
-- A ride code's tag on the rider's ticket (the user, 2026-12-07: "show the tag on the rider's ticket too").
--
-- saturday_codes is staff only (a code is a secret), so the ticket asks my_ride_code_tags(id, token): the tag picture of
-- each code that one of the signed-in rider's own bookings came with, and only codes that have a picture. Never a
-- code the rider has not booked with, never a code's name or places. The booking app's ticket and the website's
-- (/account) draw it beside the code.
--
-- Rollback: drop function public.my_ride_code_tags(text, text). Idempotent.
-- ============================================================================

begin;

create or replace function public.my_ride_code_tags(p_id text, p_token text)
 returns table(code text, logo text)
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
begin
  if not _cust_token_ok(p_id, p_token) then
    raise exception 'STALE_SESSION' using errcode = 'P0001';
  end if;
  return query
    select c.code, c.logo
      from saturday_codes c
     where c.logo is not null
       and exists (select 1 from queue_entries q where q.customer_id = p_id and q.ride_code = c.code);
end $function$;
revoke all on function public.my_ride_code_tags(text, text) from public;
grant execute on function public.my_ride_code_tags(text, text) to anon, authenticated;

insert into supabase_migrations.schema_migrations (version, name)
values ('20261207160000', 'my_ride_code_tags') on conflict (version) do nothing;

commit;

-- Check (one row, every value true):
-- select
--   (select p.prosecdef and p.proconfig::text like '%search_path%' from pg_proc p where p.proname = 'my_ride_code_tags') as definer,
--   has_function_privilege('anon', 'public.my_ride_code_tags(text,text)', 'execute') as anon_on,
--   exists (select 1 from supabase_migrations.schema_migrations
--            where version = '20261207160000' and name = 'my_ride_code_tags') as ledger;
