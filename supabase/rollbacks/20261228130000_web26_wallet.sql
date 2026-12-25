-- ============================================================================
-- Rollback of 20261228130000_web26_wallet.sql
-- Stops the two jobs and the triggers, takes the line back out of _pii_min_rpcs and drops the functions. Passes already on
-- phones stay as they are and are no longer updated (the site answers 503 to them); new passes are made as before the file.
-- The two tables stay, closed to everybody: dropping them (last lines) forgets every pass's secret, so passes made until
-- then could never be updated again, whatever is applied later.
-- ============================================================================
begin;
set local lock_timeout = '5s';
do $cron$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then perform cron.unschedule(jobid) from cron.job where jobname in ('mm-wpass', 'mm-wpass-day'); end if;
end $cron$;
drop trigger if exists zz_wpass_ins on public.queue_entries;
drop trigger if exists zz_wpass_upd on public.queue_entries;
drop trigger if exists zz_wpass_upd on public.sessions;
drop trigger if exists zz_wpass on public.locker_rentals;
drop trigger if exists zz_wpass on public.rider_registrations;
drop trigger if exists zz_wpass on public.customers;
drop trigger if exists zz_wpass on public.customer_tags;
drop trigger if exists zz_wpass on public.customer_titles;
drop trigger if exists zz_wpass on public.member_prefs;
do $store$ begin if to_regclass('public.store_orders') is not null then execute 'drop trigger if exists zz_wpass on public.store_orders'; end if; end $store$;
do $patch$
declare d text; b text := $b$ 'staff_member_card',$b$;
begin
  d := pg_get_functiondef('public._pii_min_rpcs()'::regprocedure);
  if position(b in d) = 0 then raise notice '_pii_min_rpcs does not hold the change'; else execute replace(d, b, ''); end if;
end $patch$;
drop function if exists public.staff_member_card(text), public.customer_member_card(text, text), public.wpass_issue(text, text, text, text, text, jsonb, text),
  public.wpass_open(text, text), public.wpass_register(text, text, text, text), public.wpass_unregister(text, text, text), public.wpass_changed(text, text),
  public.wpass_batch(text, integer), public.wpass_done(text, jsonb, jsonb, jsonb), public._wpass_tick(), public._wpass_day(),
  public._wpass_on_booking(), public._wpass_on_session(), public._wpass_on_locker(), public._wpass_on_registration(), public._wpass_on_account(), public._wpass_on_order(),
  public._wpass_touch_members(text), public._wpass_place(jsonb), public._wpass_data(public.wpass), public._wpass_rides(text),
  public._wpass_confirmed(public.queue_entries, public.sessions), public._wpass_sess(text), public._wpass_accounts(text), public._wpass_root(text), public._wpass_now();
delete from supabase_migrations.schema_migrations where version = '20261228130000';
commit;
notify pgrst, 'reload schema';
-- drop table public.wpass_devices; drop table public.wpass;
