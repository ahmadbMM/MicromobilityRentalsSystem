-- The Friday Ride: a holder of its tag books it, member or not; anyone else is refused, a non-member as a members' ride
-- (the app's and the website's pop-up with the community application) and a member by the tag.
--
-- The user, 2026-12-13, an hour after 20261213150000 made the ride a members' one again: "allow the friday tag even if no
-- community tag to enter the friday ride and book it". So _community_booking_gate's Friday Ride block, on a rider's own
-- new booking or a move onto a Friday Ride date only (staff never refused):
--   holds tag_friday                 -> booked, member or not;
--   no tag, not a member             -> MEMBERS_ONLY (the members pop-up with Apply for MicroMobility's Community Membership);
--   no tag, a member                 -> FRI_TAG (only Friday Ride tag holders register).
--
-- Undo: re-run 20261213150000.

begin;
set local lock_timeout = '5s';

do $do$
declare d text; n text;
begin
  d := pg_get_functiondef('public._community_booking_gate()'::regprocedure);
  n := replace(d,
    E'  -- The Friday Ride (20261213150000): seen by everyone, booked by a Community member who holds its tag.\n'
    || E'  if s.id is not null and coalesce(s.ride_kind, '''') = ''fri'' and not is_staff()\n'
    || E'     and (tg_op = ''INSERT'' or old.session_id is distinct from new.session_id) then\n'
    || E'    if new.customer_id is null or not _member_active(new.customer_id) then\n'
    || E'      raise exception ''This ride is for community members only.'' using detail = ''MEMBERS_ONLY'';\n'
    || E'    end if;\n'
    || E'    if not _fri_holder(new.customer_id) then\n'
    || E'      raise exception ''The Friday Ride is for Friday Ride tag holders.'' using detail = ''FRI_TAG'';\n'
    || E'    end if;\n'
    || E'  end if;\n',
    E'  -- The Friday Ride (20261213190000): seen by everyone, booked by a holder of its tag, member or not; anyone else is\n'
    || E'  -- told what they lack: a non-member the membership, a member the tag.\n'
    || E'  if s.id is not null and coalesce(s.ride_kind, '''') = ''fri'' and not is_staff()\n'
    || E'     and (tg_op = ''INSERT'' or old.session_id is distinct from new.session_id)\n'
    || E'     and (new.customer_id is null or not _fri_holder(new.customer_id)) then\n'
    || E'    if new.customer_id is null or not _member_active(new.customer_id) then\n'
    || E'      raise exception ''This ride is for community members only.'' using detail = ''MEMBERS_ONLY'';\n'
    || E'    end if;\n'
    || E'    raise exception ''The Friday Ride is for Friday Ride tag holders.'' using detail = ''FRI_TAG'';\n'
    || E'  end if;\n');
  if n = d then raise exception 'gate: the Friday Ride block was not found'; end if;
  execute n;
end $do$;

insert into supabase_migrations.schema_migrations (version, name)
values ('20261213190000', 'fri_tag_or_apply')
on conflict (version) do nothing;

commit;
