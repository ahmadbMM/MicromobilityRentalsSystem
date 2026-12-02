-- KAUST Triathlon Transport in two sessions (the user, 2026-12-02: "the bus can hold 15 and van can hold 15, add them as
-- sessions in the staff panel"): the bus (2026-12-03-kb) and the bike van (2026-12-03-kv), 15 places each, both leaving
-- Thursday 3 December 2026 at 5:00 PM ("put that the bus moves at 5 p.m. thursday 3 december"), to KAUST Urban Beach and
-- back. Community members only, featured (riders see one transport card, the bus session's), nobody approves, no
-- waitlist for riders. Bus seat 100, bike on the van 50, both 120 SAR (set by the server: _kt_row_price, migration
-- 20261202230000); paid by bank transfer with a proof staff approve. The meeting point is the Saturday Social Ride's
-- (meet_url null: the app reads the latest Saturday ride's). bike_slots: _veh tells the two apart; _time's first time is
-- the departure; _tba false (staff may turn "Departure time to be announced" on in the session editor).
-- Run this ONLY after the booking app that knows both vehicles is live and after migration 20261202230000.
begin;
insert into public.sessions (id, day, session_date, capacity, status, bike_slots, created_at,
  event_kind, required_tag_id, title, title_ar, needs_approval, hide_queue, spots, ride_kind, paid_ride, price, open_to_all,
  location, meet_url)
values
  ('2026-12-03-kb', 'Thursday', '2026-12-03', 15, 'open', '{"_time":"17:00 - 17:00","_tba":false,"_veh":"bus"}',
   to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
   'community', null, 'KAUST Triathlon Bus', 'حافلة ترايثلون كاوست', false, true, 15, 'ktbus', true, 0, false, null, null),
  ('2026-12-03-kv', 'Thursday', '2026-12-03', 15, 'open', '{"_time":"17:00 - 17:00","_tba":false,"_veh":"van"}',
   to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
   'community', null, 'KAUST Triathlon Bike Van', 'شاحنة الدراجات لترايثلون كاوست', false, true, 15, 'ktbus', true, 0, false, null, null)
on conflict (id) do nothing;
commit;

-- Check (expect two rows: ktbus, community, open, 15 places, members only, paid, price 0, no approval, 17:00, _veh bus / van):
select id, day, session_date, ride_kind, event_kind, status, capacity, spots, open_to_all, paid_ride, price, needs_approval,
       title, title_ar, bike_slots
  from public.sessions where id in ('2026-12-03-kb', '2026-12-03-kv') order by id;
