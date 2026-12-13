-- The Friday Ride is a Community members' ride again: a booking on it needs the Community tag AND the Friday Ride tag.
--
-- The user, 2026-12-13, after a rider whose Community tag was taken off still booked the Friday Ride with the Friday tag
-- alone: "whenever a non communtiy members when he clicks a community session to register show the him the community
-- application button as we used to do". 20261210180000 let a holder of the tag book it member or not.
--
-- _community_booking_gate, the Friday Ride block only (a rider's own booking, or one moved onto a Friday Ride date):
--   not a member (_member_active)  -> MEMBERS_ONLY, the app's and the website's members pop-up with the application;
--   a member without the tag       -> FRI_TAG, as before.
-- Staff are never refused. Like the block it replaces, it asks only on a new booking or a move, so a rider whose tag
-- comes off keeps the booking they have and can still cancel it (the general members check below still skips fri).
--
-- Undo: re-run 20261210180000's second replace (the FRI_TAG block without the members line).

begin;
set local lock_timeout = '5s';

do $do$
declare d text; n text;
begin
  d := pg_get_functiondef('public._community_booking_gate()'::regprocedure);
  n := replace(d,
    E'  -- The Friday Ride (20261210180000): seen by everyone, booked by a holder of its tag alone, member or not.\n'
    || E'  if s.id is not null and coalesce(s.ride_kind, '''') = ''fri'' and not is_staff()\n'
    || E'     and (tg_op = ''INSERT'' or old.session_id is distinct from new.session_id)\n'
    || E'     and not _fri_holder(new.customer_id) then\n'
    || E'    raise exception ''The Friday Ride is for Friday Ride tag holders.'' using detail = ''FRI_TAG'';\n'
    || E'  end if;\n',
    E'  -- The Friday Ride (20261213150000): seen by everyone, booked by a Community member who holds its tag.\n'
    || E'  if s.id is not null and coalesce(s.ride_kind, '''') = ''fri'' and not is_staff()\n'
    || E'     and (tg_op = ''INSERT'' or old.session_id is distinct from new.session_id) then\n'
    || E'    if new.customer_id is null or not _member_active(new.customer_id) then\n'
    || E'      raise exception ''This ride is for community members only.'' using detail = ''MEMBERS_ONLY'';\n'
    || E'    end if;\n'
    || E'    if not _fri_holder(new.customer_id) then\n'
    || E'      raise exception ''The Friday Ride is for Friday Ride tag holders.'' using detail = ''FRI_TAG'';\n'
    || E'    end if;\n'
    || E'  end if;\n');
  if n = d then raise exception 'gate: the Friday Ride block was not found'; end if;
  execute n;
end $do$;

insert into supabase_migrations.schema_migrations (version, name)
values ('20261213150000', 'fri_members_again')
on conflict (version) do nothing;

commit;
