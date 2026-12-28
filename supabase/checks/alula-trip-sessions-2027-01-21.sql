-- AlUla Trail Race Trip (the user, 2026-12-28): two nights in villas at AlUla for the AlUla Trail Race (21-22 January
-- 2027), check-in Thursday 21 January 2027, check-out Saturday 23 January 2027. Two dates inside MicroMobility
-- Experiences for community members, the men's villas and the women's villas (gender_only), each place approved by
-- staff and paid by bank transfer after the approval.
-- Both are made CLOSED (the user: "close the session don't open it until i do so"): riders see neither until staff open
-- them in Sessions. The places (20 each) and the price (none yet) are placeholders: the user sets both in Sessions
-- before opening ("Closed until I set it", "I'll set it in Sessions"); a price above 0 makes the date a paid one.
-- Run this ONLY after the booking app that knows the alula kind is live (and after migration 20261228160000): an
-- older page shows an unknown community kind as the Saturday ride.
begin;
insert into public.sessions (id, day, session_date, capacity, status, bike_slots, created_at,
  event_kind, required_tag_id, title, title_ar, needs_approval, hide_queue, spots, ride_kind, paid_ride, price, open_to_all,
  location, gender_only)
values
  ('2027-01-21-al', 'Thursday', '2027-01-21', 20, 'closed', '{"_time":"15:00 - 15:00","_out":"2027-01-23"}',
   to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
   'community', null, null, null, true, true, 20, 'alula', false, 0, false, 'AlUla', 'male'),
  ('2027-01-21-al-2', 'Thursday', '2027-01-21', 20, 'closed', '{"_time":"15:00 - 15:00","_out":"2027-01-23"}',
   to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
   'community', null, null, null, true, true, 20, 'alula', false, 0, false, 'AlUla', 'female')
on conflict (id) do nothing;
commit;

-- Check (expect two rows: alula, community, closed, 20 places, members only, approval, AlUla, male / female, _out 2027-01-23):
select id, ride_kind, event_kind, status, capacity, spots, open_to_all, paid_ride, price, needs_approval, hide_queue, location,
       gender_only, bike_slots
  from public.sessions where id in ('2027-01-21-al', '2027-01-21-al-2') order by id;
