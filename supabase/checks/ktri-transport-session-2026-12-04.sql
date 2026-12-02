-- KAUST Triathlon Transport (النقل إلى ترايثلون كاوست): the bus to the KAUST Triathlon and back, and the van that takes
-- riders' own bikes there and back, Friday 4 December 2026. Community members only, featured inside MicroMobility
-- Experiences, one place per account, no place limit (500 places), nobody approves. Bus seat 100 SAR, bike on the van
-- 50 SAR, both 135 SAR (the option's price is set by the server, migration 20261202160000); paid by bank transfer with a
-- proof picture staff approve. The meeting point is the Saturday Social Ride's: meet_url stays null and the app reads
-- the latest Saturday ride's. The gathering time is to be announced: bike_slots._tba true (the app says "To be
-- announced" until staff untick it in the session editor and set the time). The bus has 15 seats (bike_slots._bus; the
-- van has no cap). Staff change any of it in the app.
-- Run this ONLY after the booking app that knows the ktbus kind is live (and after migration 20261202160000).
begin;
insert into public.sessions (id, day, session_date, capacity, status, bike_slots, created_at,
  event_kind, required_tag_id, title, title_ar, needs_approval, hide_queue, spots, ride_kind, paid_ride, price, open_to_all,
  location, meet_url)
values ('2026-12-04-kb', 'Friday', '2026-12-04', 500, 'open', '{"_time":"05:00 - 05:30","_tba":true,"_bus":15}',
  to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
  'community', null, 'KAUST Triathlon Transport', 'النقل إلى ترايثلون كاوست', false, true, 500, 'ktbus', true, 0, false,
  null, null)
on conflict (id) do nothing;
commit;

-- Check (expect one row: ktbus, community, open, 500 places, members only, paid, price 0, no approval, _tba true, _bus 15):
select id, ride_kind, event_kind, status, capacity, spots, open_to_all, paid_ride, price, needs_approval, title, title_ar,
       location, meet_url, bike_slots
  from public.sessions where id = '2026-12-04-kb';
