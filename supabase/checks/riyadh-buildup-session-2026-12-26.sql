-- The Riyadh Marathon Build Up Race - Jeddah, Saturday 26 December 2026 (the user, 2026-12-24): the Saudi Sports for
-- All Federation's 10 km race at Jeddah Promenade, waves from 6:00 to 6:40 AM; the MicroMobility group meets at 5:30
-- (the user's pick). A date inside MicroMobility Experiences for community members: free, 10 km, one place per
-- account, 200 places (the user's pick), then the waitlist, first come first served. The breakfast after the race is
-- the saved spot "Eataly - Jeddah Vibes", held until staff show it (reveal_at 'infinity': Sessions > the date >
-- Show now). Staff change any of it in the app.
-- Run this ONLY after the booking app that knows the race is live (and after migration 20261224200000): an older
-- page shows an unknown community kind as the Saturday ride.
begin;
insert into public.sessions (id, day, session_date, capacity, status, bike_slots, created_at,
  event_kind, required_tag_id, title, title_ar, needs_approval, hide_queue, spots, ride_kind, paid_ride, price, open_to_all,
  location, meet_url, meet_name, meet_name_ar, breakfast_name, breakfast_url, reveal_at)
values ('2026-12-26-rm', 'Saturday', '2026-12-26', 200, 'open', '{"_time":"05:30 - 06:00"}',
  to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
  'community', null, null, null, false, true, 200, 'rm10k', false, null, false,
  'Jeddah Promenade', 'https://maps.app.goo.gl/csxRZ45CaBJQ7X1a9', 'Jeddah Promenade', 'بروميناد جدة',
  'Eataly - Jeddah Vibes', 'https://www.google.com/maps/place/Eataly/data=!4m2!3m1!1s0x0:0x75d279c96a24eb6e?sa=X&ved=1t:2428&ictx=111',
  'infinity')
on conflict (id) do nothing;
commit;

-- Check (expect one row: rm10k, community, open, 200 places, members only, free, no approval, Jeddah Promenade,
-- 05:30 - 06:00, Eataly held: reveal_at infinity):
select id, ride_kind, event_kind, status, capacity, spots, open_to_all, paid_ride, price, needs_approval, location, meet_name,
       bike_slots, breakfast_name, reveal_at::text as reveal_at
  from public.sessions where id = '2026-12-26-rm';
