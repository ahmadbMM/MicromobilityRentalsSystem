-- ============================================================================
-- KAUST Triathlon Transport: the bus seat and the bike on the van together cost 120 SAR (was 135) (the user,
-- 2026-12-02: "make both for 120 sar"). Bus 100 and van 50 stay. _kt_trans_price is the one place the server keeps
-- the three prices (20261202160000); the price trigger and _fare_now read it, so an unpaid 'both' row is re-priced
-- the next time it is written. No ktbus session existed when this ran, so no booking carries the old price.
-- Undo: re-run section 2 of 20261202160000_ktri_transport.sql.
-- ============================================================================
begin;

create or replace function public._kt_trans_price(p_opt text)
 returns numeric
 language sql
 immutable
 set search_path to 'public'
as $function$
  select case p_opt when 'bus' then 100::numeric when 'van' then 50::numeric when 'both' then 120::numeric end
$function$;
revoke all on function public._kt_trans_price(text) from public, anon, authenticated;

do $chk$
begin
  if public._kt_trans_price('both') <> 120 or public._kt_trans_price('bus') <> 100 or public._kt_trans_price('van') <> 50 then
    raise exception 'the transport prices are not 100 / 50 / 120';
  end if;
  if has_function_privilege('anon', 'public._kt_trans_price(text)', 'execute') then
    raise exception '_kt_trans_price is executable by a client';
  end if;
end $chk$;

insert into supabase_migrations.schema_migrations (version, name)
values ('20261202210000', 'ktbus_both_120')
on conflict (version) do nothing;

commit;
