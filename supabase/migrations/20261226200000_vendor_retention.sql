-- ============================================================================
-- 20261226200000_vendor_retention.sql   (both databases: staging, then production)
-- The vendors' privacy notice (approved 2026-12-25): a venue's logins, contact details and booking records are kept
-- while it works with MicroMobility, "then for up to 2 years". Nothing deleted them.
--
--  1. vendor_venues.ended_at: when the venue was set to Ended. A trigger writes it, and clears it when the venue is
--     active or paused again. A venue already Ended counts from its last change.
--  2. _vendor_purge(p_dry): a venue Ended for 2 years goes with everything of its own: logins, signed-in devices,
--     booking requests, repeating bookings, feedback, shared ratings, the record of who changed what, failed sign-in
--     counts. true only counts; false deletes and leaves one line in the staff activity log (numbers, no names).
--  3. Every night at 03:55 Riyadh time (mm-vendor-purge). A venue that is active or paused is never touched.
--
-- Running this file deletes nothing. Roll back: cron.unschedule('mm-vendor-purge'), drop the two functions, the trigger
-- and the column. Idempotent.
-- ============================================================================
begin;
set local lock_timeout = '5s';

alter table public.vendor_venues add column if not exists ended_at timestamptz;
comment on column public.vendor_venues.ended_at is
  'When the venue was set to Ended (trigger vendor_venues_ended); its records are deleted 2 years later (20261226200000).';

create or replace function public._vendor_ended_at()
returns trigger language plpgsql security definer set search_path to 'public'
as $function$
begin
  if new.status is distinct from 'ended' then new.ended_at := null;
  elsif tg_op = 'INSERT' then new.ended_at := now();
  elsif old.status is distinct from 'ended' then new.ended_at := now();
  else new.ended_at := coalesce(old.ended_at, new.ended_at, now());   -- a later edit does not start the 2 years again
  end if;
  return new;
end $function$;
revoke all on function public._vendor_ended_at() from public, anon, authenticated;

update public.vendor_venues set ended_at = updated_at where status = 'ended' and ended_at is null;

drop trigger if exists vendor_venues_ended on public.vendor_venues;
create trigger vendor_venues_ended before insert or update on public.vendor_venues
  for each row execute function public._vendor_ended_at();

create or replace function public._vendor_purge(p_dry boolean default true)
returns jsonb language plpgsql security definer set search_path to 'public'
as $function$
declare
  ids bigint[]; n_v int; n_u int; n_b int; n_a int;
begin
  select coalesce(array_agg(x.id), '{}') into ids
    from (select v.id from vendor_venues v
           where v.status = 'ended' and v.ended_at < now() - interval '2 years'
           for update) x;
  n_v := cardinality(ids);
  select count(*) into n_u from vendor_users where venue_id = any(ids);
  select count(*) into n_b from vendor_bookings where venue_id = any(ids);
  select count(*) into n_a from vendor_audit where venue_id = any(ids);
  if not coalesce(p_dry, true) and n_v > 0 then
    delete from login_throttle t using vendor_users u
     where u.venue_id = any(ids) and t.identifier in ('vendor:' || u.login, 'vendorpwd:' || u.id::text);
    -- The bookings before the logins: a deleted login blanks its bookings' requested_by, and that change would write
    -- the booking into vendor_audit again. The record itself last.
    delete from vendor_bookings where venue_id = any(ids);   -- feedback and shared ratings go with them
    delete from vendor_venues where id = any(ids);           -- logins, devices and repeating bookings go with it
    delete from vendor_audit where venue_id = any(ids);
    insert into staff_actions (at, action, who, device, view)
    values (to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
            format('Vendor retention: %s venues ended 2 years ago deleted, with %s logins, %s bookings, %s records', n_v, n_u, n_b, n_a),
            'server', 'server', 'vendors');
  end if;
  return jsonb_build_object('venues', n_v, 'logins', n_u, 'bookings', n_b, 'records', n_a);
end $function$;
revoke all on function public._vendor_purge(boolean) from public, anon, authenticated;
grant execute on function public._vendor_purge(boolean) to service_role;

do $cron$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'mm-vendor-purge';
    perform cron.schedule('mm-vendor-purge', '55 0 * * *', $j$select public._vendor_purge(false)$j$);
  end if;
end $cron$;

do $chk$
begin
  if has_function_privilege('anon', 'public._vendor_purge(boolean)', 'execute')
     or has_function_privilege('authenticated', 'public._vendor_purge(boolean)', 'execute') then
    raise exception '_vendor_purge: wrong grants';
  end if;
  if exists (select 1 from vendor_venues where (status = 'ended') <> (ended_at is not null)) then
    raise exception 'vendor_venues: ended_at does not follow the status';
  end if;
end $chk$;

insert into supabase_migrations.schema_migrations (version, name) values ('20261226200000', 'vendor_retention') on conflict (version) do nothing;
commit;
notify pgrst, 'reload schema';

-- What it would delete today (deletes nothing):
select public._vendor_purge(true) as would_delete;
