-- Victory Lap 2nd Edition, Saturday 2 January 2027, the Jeddah Corniche Circuit, run by Kamin Sports (the user,
-- 2026-12-27). The same kind as the first (vlap); vl.ed 2 marks the edition (its divisions: 4K Sprint, 6K Open, 6K Elite
-- on the codes so, op, el; its badge victory_lap_2; migration 20261228140000). The user's answers: created CLOSED (staff
-- open it in Sessions), the price not decided (150 is the first edition's, a placeholder: Race settings), the times to
-- come ("16:00" is the one time Kamin Sports' page gives; nothing of a closed date shows to riders), payment as the
-- first edition (the ticket question, the bank transfer, the receipt staff confirm), Community members and Victory Lap
-- tag holders, 16 and over, 500 places.
-- 2026-12-28, the user: paid on Kamin Sports' website as the last step, so the row holds their link and no price of ours
-- (run once on production, the date still closed; the members' code is in session_member_codes, written by hand):
--   update public.sessions set paid_ride = false, price = null,
--          vl = vl || jsonb_build_object('pay_url', 'https://www.kaminsports.sa/events/victory-lap-2nd-edition/register')
--    where id = '2027-01-02-vl';
begin;
insert into public.sessions (id, day, session_date, capacity, status, bike_slots, created_at,
  event_kind, required_tag_id, title, title_ar, needs_approval, hide_queue, spots, ride_kind, paid_ride, price, open_to_all,
  location, meet_url, vl)
values ('2027-01-02-vl', 'Saturday', '2027-01-02', 500, 'closed', '{"_time":"16:00"}',
  to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
  'community', null, 'Victory Lap 2nd Edition', 'فيكتوري لاب النسخة الثانية', false, true, 500, 'vlap', true, 150, false,
  'JCC', 'https://maps.app.goo.gl/aWjWgoxHX1W28JB26',
  '{"races":["ws","ms","wd","md","xd"],"divs":["so","op","el"],"pair":true,"ed":2}'::jsonb)
on conflict (id) do nothing;
commit;

-- Check (expect one row: vlap, community, closed, 500 places, 150, ed 2, so/op/el):
select id, ride_kind, event_kind, status, capacity, spots, open_to_all, paid_ride, price, needs_approval, location, title, title_ar, bike_slots, vl
  from public.sessions where id = '2027-01-02-vl';
