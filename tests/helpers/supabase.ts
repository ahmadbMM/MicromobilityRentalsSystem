import type { Page, WebSocketRoute } from '@playwright/test';

// Table rows are arrays; 'rpc:<name>' is the RPC's return; 'auth:token' is a
// Supabase Auth session object — so values are broader than arrays.
export type Fixtures = Record<string, unknown>;

/** A write failure the stub should inject, so specs can reach the error branches.
 *  `table` limits it to one table (default: every write); `methods` to POST/PATCH/DELETE.
 *  `once` fails the first matching write only, which is how you test a retry succeeding. */
export type FailWrite = {
  table?: string;
  methods?: string[];
  once?: boolean;
  status?: number;
  code?: string;
  message?: string;
};

/** RPCs a spec must opt into: see the stub's answer for them below. */
const NOT_YET_IN_DB = new Set(['customer_set_height', 'customer_set_birth_nat',
  // the rider round of 2026-12-25 (20261228110000, 20261228120000): tests/web26-*.spec.ts answer these by name
  'sessions_public', 'my_gated_sessions', 'calendar_opens_set', 'staff_session_album',
  'customer_waiver_link', 'waiver_open', 'waiver_accept', 'staff_waiver_accepts', 'customer_give_place', 'customer_given_places', 'customer_take_place',
  // a waitlist reorder in one call (full review 2026-12-22): the page writes row by row without these
  'staff_desk_wl_reorder', 'staff_wl_reorder',
  // the waiver's code at the desk, an incident with its place, the bike crew's ticks (20261231170200): tests/prep-*.spec.ts answer them by name
  'staff_waiver_code', 'staff_incident_save', 'bikecrew_incident_save', 'bikecrew_prep',
  // The learn-to-ride ladder (20261114082100): without it the staff can tick nothing; tests/learn-ladder.spec.ts stubs
  // it by name (learn_ladder, read on every Account open, is answered null below instead: no 404 in the console).
  'staff_learn_progress_set',
  'bikecrew_sync', 'bikecrew_conf', 'staff_locker_key', // the crew's taps and a locker's key by the outbox (20261231171000): tests/offline-crew-lockers.spec.ts answers them by name
  'bike_report', // Report a bike problem (20261114081500): tests/bike-report.spec.ts answers it by name
  'staff_wallet_fee', 'staff_wallet_fees', // wallet fees (20261107121000): tests/people-review2.spec.ts stubs them
  'staff_sat_marks', // the Saturday roster's marks (20261114080400): tests/saturday-roster-marks.spec.ts stubs it
  // the desk's bulk writes in one call (20261111180000): the page sends them two or three at a time without these;
  // tests/s10-writes.spec.ts stubs them by name
  'staff_bulk_checkin', 'staff_bulk_return', 'staff_close_out',
  // Undo check-in as one server step (20261222230000): without it the page writes the row and the bikes itself, which the
  // older undo specs cover; tests/sc-undo.spec.ts stubs it by name.
  'staff_undo_checkin',
  // The undo of a return as one server step (20261225200100): without it the page writes the booking and the bikes itself,
  // which the older undo specs cover; tests/desk-races-and-undo.spec.ts and tests/petromin-checkin-booking.spec.ts stub it.
  'staff_unreturn',
  // Staff's Race and team under the team's lock (20261225200100): tests/t100-race.spec.ts stubs it.
  'staff_tri_save',
  // The staff guardrails of 20260928200000: the page takes the plain writes when these are absent,
  // which is what most specs exercise; tests/staff-guardrails.spec.ts stubs them by name.
  'staff_pin_approve', 'staff_void_receipt', 'staff_refund_receipt', 'staff_set_price', 'staff_delete_session', 'staff_delete_bike',
  // Cancel session with its money and codes (20261111010000): without it the page cancels the bookings itself, as
  // Cancel the night did; tests/cancel-night.spec.ts stubs it by name.
  'staff_cancel_session',
  // One number on several accounts (20260930180000): without it the account editor refuses a
  // number another account has, as it used to; tests/shared-phone.spec.ts stubs it by name.
  'staff_phone_accounts',
  // Business settings, pricing, team accounts and retention (20261009160000-20261009165000): the page
  // runs as before without them; the tests/s1009-settings-*.spec.ts specs stub them by name.
  'staff_set_biz', 'staff_set_ride_price', 'staff_team_more', 'staff_set_caps', 'staff_set_disabled', 'staff_invite',
  'staff_reset_password', 'staff_purge_preview', 'staff_purge_old',
  // Stock movements (20261009170000): without them the desk moves the count alone, as before;
  // tests/s1009-fleet-*.spec.ts stub them by name.
  'staff_inventory_move', 'staff_inventory_receive', 'staff_inventory_set_count', 'staff_inventory_extras',
  // A staff account's own preferences (20261009190000): without it they stay on the device, as production
  // runs until the migration is applied; tests/s1009-custom-*.spec.ts stub it by name.
  'staff_my_prefs',
  // The scheduled close-out made by hand and the employee-list import (20261009181000/182000): the page reads as
  // before without them; tests/s1009-analytics-*.spec.ts stub them by name. (staff_monthly_totals is not here: Analytics
  // asks for it on every paint, and a stub's [] is a database with no months yet.)
  'report_snapshot_make', 'staff_roster_import',
  // Money controls (20261009150000): account names for the logs, audit and Team report; tests/s1009-money-*.spec.ts stub it.
  'staff_people',
  // On the house through the server, the audit trail's text search, the read-back after an invite
  // (20261009205000/206000/208000): the page runs as before without them; tests/s1010-gaps-*.spec.ts stub them.
  'staff_set_house', 'staff_audit_search', 'staff_invite_check',
  // Ride reminders and waitlist offers (20261009225000): without them the desk offers Automatic / Staff only and the
  // rider's claim page says the link holds no offer; tests/s1010-remind-*.spec.ts stub them by name.
  'staff_offer_spot', 'customer_claim_get', 'customer_claim_spot',
  // Partner places (20261017120000): without it every member may take one of our bikes, as before;
  // tests/partner-places.spec.ts stubs it by name.
  'member_bikes_open',
  // VIP and a default payment on the house through the on-the-house approval (20261029150000): the page writes the
  // tables as before without them; tests/b2-d-security.spec.ts stubs them by name.
  'staff_set_vip', 'staff_set_default_pay',
  // VVIP's own door (20261206120000), as staff_set_vip.
  'staff_set_vvip',
  // The Staff tag's (20261231160000), as staff_set_vip.
  'staff_set_staff_tag',
  // BBG's (20261231220000), admins only.
  'staff_set_bbg',
  // The "My month" card's own read (20261114081300): without it the Community tab shows no card;
  // tests/my-month.spec.ts stubs it by name.
  'hub_month',
  // Volunteers, the staff review part 2 (20261107131000): without them bulk goes one by one, reminders stay on the device and
  // the certificate prints as before; tests/volunteers-review2.spec.ts stubs them by name.
  'staff_volunteer_shift_times_many', 'staff_volunteer_hours_add_many', 'staff_volunteer_reminded', 'staff_volunteer_profile_save',
  'staff_volunteer_cert_issue', 'staff_volunteer_cert_revoke', 'volunteer_cert_check',
  // The circuit challenge (20261114082500, F25): the lap page says nothing and Community > Activities > Circuit laps keeps its
  // list without the counts; tests/circuit-challenge.spec.ts stubs them by name.
  'circuit_lap', 'staff_circuit_totals',
  // "Still coming?" (20261114080200): a ticket shows its two buttons only once a booking row carries coming_at, and a
  // database without the function hides them; tests/still-coming.spec.ts stubs it by name.
  'booking_coming',
  // Give the place and the till's close on the server (20261119000700): without them the page writes the row itself, as
  // before; tests/s1010-remind-waitlist.spec.ts and tests/s1009-money-cashier.spec.ts stub them by name.
  'staff_give_spot', 'till_close',
  // Where a freed place goes (20261227130000): without it the desk picks the next in line itself, which the older specs
  // cover; tests/xp25-waitlist-db.spec.ts stubs it by name.
  'staff_wl_freed',
  // A rider's change said first (20261230200000): without it a move and an edit are saved row by row, as the older specs
  // cover (a full night cannot be picked, nothing asks first); tests/booking-change.spec.ts answers it by name.
  'customer_booking_change']);
// (staff_pii_reveal and staff_access_reviewed, 20261009220000, are NOT listed: every look at personal data calls the
// first, so the generic [] answers it; tests/s1010-pii-*.spec.ts give the missing function's answer by name.)
/** Tables a migration adds that production may not have yet (20261009150000: the till and the receipt
 *  numbers). Every request to one answers as a database without it does (PGRST205), unless the spec
 *  gives a fixture for it (an empty array is enough), so the rest of the suite runs the page's fallback. */
const TABLES_NOT_YET_IN_DB = new Set(['till_sessions', 'till_counts', 'receipt_numbers', 'deposits', 'waitlist_offers', 'pii_reveals',
  'learn_skills', 'learn_progress', // the learn-to-ride ladder (20261114082100): tests/learn-ladder.spec.ts gives them rows
  'bike_reports', // Report a bike problem (20261114081500): tests/bike-report.spec.ts gives it rows
  'session_partners', 'session_partner_codes',
  'customer_contacts', 'volunteer_certs',
  'saturday_codes', 'saturday_code_rides', 'saturday_settings',
  'circuit_challenges',
  'volunteer_ratings']); // staff's ratings of volunteers (20261115230000): tests/volunteer-ratings.spec.ts gives it rows; // the Saturday ride codes (20261108120000): tests/saturday-codes.spec.ts gives them rows; last contacted (20261107121000): tests/people-review2.spec.ts gives it rows; volunteer_certs (20261107131000): tests/volunteers-review2.spec.ts // partner places (20261017120000) and codes (20261023120000): tests/partner-places.spec.ts gives them rows

// Intercepts every request to *.supabase.co so tests never touch the real
// database. GETs return the fixture rows for the table (default: empty),
// writes are echoed back as if they succeeded. RPCs answer with the fixture
// under 'rpc:<name>'; Auth password sign-in answers with 'auth:token'.
export async function stubSupabase(page: Page, fixtures: Fixtures = {}, failWrite?: FailWrite) {
  const ciDone = new Map<string, Record<string, unknown>>(); // bookings staff_checkin checked in, by id
  let failsLeft = failWrite ? (failWrite.once ? 1 : Infinity) : 0;
  // SECURE_AUTH defaults ON in production; pin open mode for the stubbed suite
  // unless a spec explicitly opts into secure mode after this (secureOn sets '1').
  await page.addInitScript(() => localStorage.setItem('cq_secure_auth', '0'));
  // Disable the boot's background "widen" refresh so it can't overwrite state a test sets.
  await page.addInitScript(() => { (window as unknown as { __noWiden?: boolean }).__noWiden = true; });
  // The staff half's sections (staff-parts/) load with it, so a spec may call their functions at once;
  // tests/staff-parts.spec.ts covers the way they arrive on a real device (after the first paint).
  await page.addInitScript(() => { (window as unknown as { __staffPartsNow?: boolean }).__staffPartsNow = true; });
  // The rider parts (rider-parts/, the one-off events' steps and skins) the same way; tests/rider-parts.spec.ts
  // covers the way they arrive on a real phone (the first time an event's flow or ticket is drawn).
  await page.addInitScript(() => { const w = window as unknown as { __riderPartsNow?: boolean }; if (w.__riderPartsNow === undefined) w.__riderPartsNow = true; });
  // On a window from 1024 px Bookings is two panes, every booking a row of the list beside the open ticket. The specs of a ticket or
  // of the page's rows look at the one column a phone draws, on both projects; tests/xp25-wide.spec.ts turns the two panes on.
  await page.addInitScript(() => { const w = window as unknown as { __mrOne?: boolean }; if (w.__mrOne === undefined) w.__mrOne = true; });
  // On a phone that holds no sign-in the page draws the sign-in form by itself, before the app's script has come (the script
  // after #auth-modal). Many specs take the form on screen for the script being ready and call its functions next, so the
  // stubbed suite starts as it always did; tests/signin-first-paint.spec.ts sets __noPre = false and covers the page's own
  // form. PW_PRE=1 leaves it on for a whole run, to drive any spec through the form the page drew.
  if (!process.env.PW_PRE) await page.addInitScript(() => { const w = window as unknown as { __noPre?: boolean }; if (w.__noPre === undefined) w.__noPre = true; });
  // The forced post-ride rating page covers everything for a rider with an unrated finished ride from
  // RATE_FROM (2026-10-03) on, and fixtures dated relative to today cross that day one by one (cust-fit and
  // the badges specs went red on 2026-10-06). Off here; the specs about it call rateGateOn.
  await page.addInitScript(() => { (window as unknown as { __noRateGate?: boolean }).__noRateGate = true; });
  // Nothing in the app should FETCH these: wa.me and maps links are places a person is sent,
  // not resources a page loads. Chromium preconnects to them anyway when it renders the
  // links, and wa.me answers 429 once a machine has run the suite enough times in a day —
  // which the console-error specs then report as an app failure. Cut them off so a run says
  // something about this code and nothing about the network it happens to be on.
  // Answered, not aborted: an abort surfaces as net::ERR_FAILED, which the console-error
  // specs report just as loudly as the 429 this is here to prevent.
  // api.open-meteo.com too: the weather chip really does fetch it, and a run that reaches the
  // internet fails the console-error specs the moment that host is slow, down or rate-limited.
  // An empty forecast is a shape the chip already handles (it renders nothing). A spec that
  // wants a REAL forecast registers its own route AFTER this call, and Playwright consults
  // the most recently registered handler first, so that one wins.
  await page.route(/api\.open-meteo\.com/, (r) => r.fulfill({
    status: 200, headers: { 'access-control-allow-origin': '*', 'content-type': 'application/json' },
    body: JSON.stringify({ daily: { time: [], temperature_2m_max: [] } }),
  }));
  await page.route(/(^|\.)wa\.me\/|cloudflareinsights\.com|maps\.app\.goo\.gl/,
    (r) => r.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*' }, body: '' }));
  await stubRealtime(page);
  // The staff page's Website editor reads micromobility.sa/api/site-schema. The suite never
  // depends on the live site: it answers 404 here, and a spec that needs the schema registers
  // its own route after this call (Playwright consults the newest route first).
  await page.route(/^https:\/\/micromobility\.sa\//, (r) => r.fulfill({ status: 404, body: '' }));
  await page.route('**://*.supabase.co/**', async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    const method = req.method();

    if (method === 'OPTIONS') {
      return route.fulfill({ status: 200, headers: cors() });
    }

    const rpc = url.pathname.match(/\/rest\/v1\/rpc\/([^/?]+)/);
    if (rpc) {
      let body = (fixtures as Record<string, unknown>)[`rpc:${rpc[1]}`];
      // Functions that migration 20260922150000 adds. A spec that does not provide one gets
      // the answer a database without it gives (PGRST202), so every other spec runs the
      // client's fallback, which is also what production runs until the migration is applied.
      // A spec that covers the new path stubs `rpc:<name>` itself.
      // a rider's photo links, member card and copy of their data (20261228110000, 20261228130000): none unless a spec gives an answer, and no 404 in the console
      if (body === undefined && ['customer_ride_albums', 'customer_member_card', 'customer_my_export'].includes(rpc[1])) body = null;
      if (body === undefined && NOT_YET_IN_DB.has(rpc[1])) {
        body = { __rpcError: { status: 404, code: 'PGRST202', message: `Could not find the function public.${rpc[1]} in the schema cache` } };
      }
      // An `rpc:<name>` fixture of { __rpcError: {...} } answers with a PostgREST error
      // instead of rows. Needed to cover the two branches a client has to tell apart: a
      // function that is missing (fall back) and one that refused (surface it). `details`
      // is Postgres's DETAIL, where a refusal can carry its code.
      if (body && typeof body === 'object' && '__rpcError' in (body as Record<string, unknown>)) {
        const e = (body as { __rpcError: Record<string, unknown> }).__rpcError;
        return route.fulfill({
          status: Number(e.status) || 404,
          headers: { ...cors(), 'content-type': 'application/json' },
          body: JSON.stringify({ code: e.code, message: e.message, details: e.details ?? null, hint: e.hint ?? null }),
        });
      }
      // list_sessions is how customers read sessions since tag-gated events: the real RPC
      // returns the sessions table (public rows + tagged ones), so default it to the
      // sessions fixture unless a spec overrides it explicitly.
      // the wallet (20261102210000): off unless a spec gives it an answer, and no 404 in the console; tests/wallet.spec.ts
      if (body === undefined && (rpc[1] === 'staff_wallet_balances' || rpc[1] === 'customer_wallet')) body = null;
      // the Saturday ride switch (20261108120000): off unless a spec gives it an answer, and no 404 in the console (the landing asks it); tests/saturday-codes.spec.ts
      if (body === undefined && rpc[1] === 'saturday_link_only') body = false;
      // the Store and Payments (20261110150000): absent, as on production (no section on the rail), and no 404 in the console;
      // tests/store-payments.spec.ts answers true, or the real 404 (PGRST202)
      if (body === undefined && rpc[1] === 'staff_store_ready') body = null;
      // the rider's calendar address (20261114082700): off unless a spec gives it an answer, and no 404 in the console
      // (the Account page asks it once); tests/calendar-feed.spec.ts
      if (body === undefined && rpc[1] === 'calendar_link') body = null;
      // the circuit challenge's laps on Stats (20261114082500, F25): none unless a spec gives an answer, and no 404 in the
      // console (every Stats paint asks it); tests/circuit-challenge.spec.ts
      if (body === undefined && rpc[1] === 'circuit_mine') body = null;
      // My goal on Stats (20261231161000): no card unless a spec gives an answer, and no 404 in the console (Stats asks it
      // when it opens); tests/my-goal.spec.ts
      if (body === undefined && rpc[1] === 'customer_goal') body = null;
      // the learn-to-ride ladder (20261114082100, F21): no Learn to ride row unless a spec gives an answer, and no 404 in the
      // console (every Account open asks it; deep-smoke and modal-smoke count console errors); tests/learn-ladder.spec.ts
      // gives the database without it (PGRST202) by name
      if (body === undefined && rpc[1] === 'learn_ladder') body = null;
      // the distance leaderboards (20261127180000): empty boards unless a spec gives an answer, and no 404 in the console
      // (Analytics > Leaderboard asks the staff board on every paint); tests/distance-leaderboards.spec.ts
      if (body === undefined && rpc[1] === 'staff_distance_board') body = [];
      // the Saturday ride section's turnout target and last-ride notes (20261213200000): none unless a spec gives an answer, and no 404 in the console; tests/sr3r-requests.spec.ts
      if (body === undefined && rpc[1] === 'staff_sat_req_extras') body = null;
      if (body === undefined && rpc[1] === 'distance_board') body = { ok: true, rows: [], near: [], hits: null, me: {} };
      // the Results section (20261208160000): no places on any board unless a spec gives an answer (My results asks it); tests/results-section.spec.ts
      // Ramadan's two dates (20261227210000): none kept unless a spec gives them (Home asks them); tests/season.spec.ts
      if (body === undefined && rpc[1] === 'customer_season') body = { ok: true, starts_on: null, ends_on: null };
      if (body === undefined && rpc[1] === 'my_board_places') body = { ok: true, gender: null, member: false, places: [] };
      if (body === undefined && rpc[1] === 'customer_distances') body = { ok: true, best: null, lifetime: 0, year: 0, public: false, member: true, medal: null, claims: [] };
      // race results (20261201130000): nothing posted unless a spec gives an answer, and no 404 in the console (every
      // signed-in rider's start-up asks customer_race_news); tests/race-results.spec.ts
      if (body === undefined && rpc[1] === 'customer_race_news') body = { ok: true, sessions: {}, latest: null, race: null, dot: false };
      if (body === undefined && rpc[1] === 'results_list') body = { ok: true, items: [], signed_in: false };
      if (body === undefined && rpc[1] === 'staff_results') body = [];
      // the MMC x KAUST collection (20261202120000): closed unless a spec gives it an answer (no home card, no pop-up);
      // tests/merch.spec.ts
      if (body === undefined && (rpc[1] === 'merch_public' || rpc[1] === 'customer_merch')) body = null;
      // surveys (20261208100000): none featured unless a spec gives one (no home card, no pop-up); tests/survey.spec.ts
      if (body === undefined && (rpc[1] === 'survey_public' || rpc[1] === 'customer_survey_mine')) body = null;
      // Care (20261203160000): no cases unless a spec gives an answer, and no 404 in the console (a rider's ticket with a
      // booking ahead asks it once); tests/care-rider.spec.ts
      if (body === undefined && rpc[1] === 'customer_care_mine') body = [];
      // several of a rider's reads in one request (20261212090000): a database without the function unless a spec gives
      // it an answer, so every other spec's page asks each read alone as before; tests/rider-read-batch.spec.ts
      if (body === undefined && rpc[1] === 'rider_read_batch') body = null;
      // the live ticket code's secrets (20261222232000): none unless a spec gives an answer, and no 404 in the console (the
      // scanner asks it when it opens); tests/sc-ticket.spec.ts
      if (body === undefined && rpc[1] === 'staff_ticket_keys') body = {};
      // what each night cost and where new riders come from (20261231170600): nothing written unless a spec gives an answer
      // (every admin's session page asks the first); tests/sp170-nights.spec.ts, tests/sp170-sources.spec.ts
      if (body === undefined && rpc[1] === 'staff_night_costs') body = { ok: true, costs: [], crew: [], loose: { h: 0, pay: 0 } };
      if (body === undefined && rpc[1] === 'staff_source_links') body = { ok: true, links: [], rows: [] };
      // a session's water (20270101120000): a database without it unless a spec gives an answer, so no other spec's page
      // draws the Water button or group; tests/session-water.spec.ts
      if (body === undefined && rpc[1] === 'staff_water_book') body = null;
      if (body === undefined && rpc[1] === 'list_sessions') body = fixtures['sessions'] || [];
      // The desk's one-call functions (production since 2026-09; the page no longer carries the
      // multi-write fallbacks, 2026-10-04): answered as the server would, from the fixtures.
      // staff_checkin with no bike claims the booking's reserved bike(s) when every one is
      // available in the fixture (a bike the fixture lacks counts as available), else drops them.
      if (body === undefined && rpc[1] === 'staff_checkin') {
        let sent: { p_booking_id?: string; p_bike_id?: string | null; p_paid?: boolean | null; p_price?: number | null; p_pay_method?: string | null } = {};
        try { sent = req.postDataJSON(); } catch { /* no body */ }
        // The real function checks the booking in, so a later read of the row says so (2026-10-04: a
        // read after the one-call check-in got the fixture's 'waiting' back and the desk re-offered the rider).
        // Kept per stub (ciDone), never written into the spec's fixtures: those objects are shared by
        // the tests of a file, and a rider checked in by one test must not arrive checked in at the next.
        const ciRow = ((fixtures['queue_entries'] || []) as Record<string, unknown>[]).find((r) => r.id === sent.p_booking_id);
        const ciNow = { ...(ciRow || {}), ...(ciDone.get(String(sent.p_booking_id)) || {}) };
        if (ciRow && (ciNow.status === 'waiting' || ciNow.status === 'waitlist')) {
          const patch: Record<string, unknown> = { status: 'active', checked_in_at: new Date().toISOString() };
          if (sent.p_bike_id) patch.assigned_bike_id = sent.p_bike_id;
          if (sent.p_paid != null) patch.paid = sent.p_paid;
          if (sent.p_price != null) patch.price = sent.p_price;
          if (sent.p_pay_method != null) patch.pay_method = sent.p_pay_method || null;
          ciDone.set(String(sent.p_booking_id), patch);
        }
        if (sent.p_bike_id) body = { ok: true, noop: false, assignment_id: 'a-stub', bikes: [sent.p_bike_id], reservation_dropped: false };
        else {
          const row = ((fixtures['queue_entries'] || []) as Record<string, unknown>[]).find((r) => r.id === sent.p_booking_id) || {};
          const raw = String(row.assigned_bike_id || '').trim();
          let ids: string[] = [];
          if (raw.startsWith('[')) { try { ids = (JSON.parse(raw) as unknown[]).map(String); } catch { ids = [raw]; } } else if (raw) ids = [raw];
          const bikes = (fixtures['bikes'] || []) as Record<string, unknown>[];
          const ok = ids.every((id) => { const b = bikes.find((x) => x.id === id); return !b || b.status === 'available'; });
          body = { ok: true, noop: false, assignment_id: ids.length && ok ? 'a-stub' : null, bikes: ok ? ids : [], reservation_dropped: !ok };
        }
      }
      if (body === undefined && rpc[1] === 'staff_return') body = { ok: true, noop: false, bikes_freed: 1 };
      if (body === undefined && rpc[1] === 'staff_swap_bike') body = { ok: true, noop: false, assignment_id: 'a-stub' };
      if (body === undefined && rpc[1] === 'staff_purge_session') body = { ok: true, purged: true };
      if (body === undefined && rpc[1] === 'staff_delete_customer') body = { ok: true, bookings: 0, sales: 0, tags: 0, push_subscriptions: 0, flags: 0, rider_links: 0 };
      // Customer bookings go through customer_create_booking, which returns one row per
      // rider. Left to the generic `[]` default it would read as a refusal and every spec
      // that books through the UI would fail, so echo the rows back the way the real
      // function does. A spec that cares about the server overriding the client's guess
      // stubs `rpc:customer_create_booking` explicitly.
      if (body === undefined && rpc[1] === 'customer_create_booking') {
        let sent: { p_entries?: Record<string, unknown>[] } = {};
        try { sent = req.postDataJSON(); } catch { /* no body */ }
        body = (sent?.p_entries ?? []).map((r) => ({
          id: r.id, queue_num: r.queue_num, status: r.status,
          waitlist_num: r.waitlist_num ?? null, price: r.price,
        }));
      }
      return route.fulfill({
        status: 200,
        headers: { ...cors(), 'content-type': 'application/json' },
        body: JSON.stringify(body === undefined ? [] : body),
      });
    }

    if (url.pathname.includes('/auth/v1/token')) {
      const session = (fixtures as Record<string, unknown>)['auth:token'];
      return session
        ? route.fulfill({ status: 200, headers: { ...cors(), 'content-type': 'application/json' }, body: JSON.stringify(session) })
        : route.fulfill({ status: 400, headers: { ...cors(), 'content-type': 'application/json' }, body: JSON.stringify({ error: 'invalid_grant', error_description: 'Invalid login credentials' }) });
    }
    if (url.pathname.includes('/auth/v1/')) {
      return route.fulfill({ status: 200, headers: { ...cors(), 'content-type': 'application/json' }, body: '{}' });
    }

    const m = url.pathname.match(/\/rest\/v1\/([^/?]+)/);
    const table = m ? m[1] : null;
    if (table && TABLES_NOT_YET_IN_DB.has(table) && !(table in fixtures)) {
      return route.fulfill({
        status: 404, headers: { ...cors(), 'content-type': 'application/json' },
        body: JSON.stringify({ code: 'PGRST205', message: `Could not find the table 'public.${table}' in the schema cache`, details: null, hint: null }),
      });
    }

    if (method === 'GET' || method === 'HEAD') {
      const rows0 = ((table && fixtures[table]) || []) as unknown[];
      // what staff_checkin did in this stub, read back as the server would show it
      const rows = table === 'queue_entries' && ciDone.size
        ? rows0.map((r) => { const o = r as Record<string, unknown>; const p = ciDone.get(String(o.id)); return p ? { ...o, ...p } : r; })
        : rows0;
      return route.fulfill({
        status: 200,
        headers: { ...cors(), 'content-type': 'application/json', 'content-range': `0-${rows.length}/${rows.length}` },
        body: JSON.stringify(rows),
      });
    }

    // Injected write failure. Without this the stub answers 2xx to every write, so ~60% of
    // the app's save paths — the ones with no error check — look identical to working code
    // in the suite, and RLS denials are unreachable in a test.
    if (
      failWrite && failsLeft > 0 &&
      (!failWrite.table || failWrite.table === table) &&
      (!failWrite.methods || failWrite.methods.includes(method))
    ) {
      failsLeft--;
      return route.fulfill({
        status: failWrite.status ?? 403,
        headers: { ...cors(), 'content-type': 'application/json' },
        body: JSON.stringify({
          code: failWrite.code ?? '42501',
          message: failWrite.message ?? 'new row violates row-level security policy',
        }),
      });
    }

    // POST/PATCH/DELETE: pretend it worked, echo the payload back.
    let body: unknown = [];
    try {
      const sent = req.postDataJSON();
      body = Array.isArray(sent) ? sent : [sent];
    } catch { /* non-JSON body */ }
    return route.fulfill({
      status: method === 'POST' ? 201 : 200,
      headers: { ...cors(), 'content-type': 'application/json' },
      body: JSON.stringify(body),
    });
  });
}

type PhxMsg = { join_ref?: unknown; ref?: unknown; topic?: unknown; event?: unknown; payload?: { config?: { postgres_changes?: Record<string, unknown>[] } } };

/** Answers the realtime websocket here, so no spec ever opens one to the real project.
 *
 *  page.route() never sees a websocket: every spec used to hold a live socket to production
 *  for as long as it ran. That was ~770 connections per CI run and 93,000 in one day, counted
 *  against the project's egress allowance. Every join and heartbeat is acknowledged, so the
 *  channel still reports SUBSCRIBED, and no event ever arrives unless a spec sends one with
 *  the returned broadcast(). Both wire formats are answered: the array one (vsn 2.0.0) and
 *  the object one (1.0.0). A spec that needs broadcast() calls this again after stubSupabase:
 *  the newest route answers the page's socket. */
export async function stubRealtime(page: Page) {
  const joined: { ws: WebSocketRoute; topic: string; joinRef: unknown; asArray: boolean }[] = [];
  await page.routeWebSocket(/\/realtime\/v1\/websocket/, (ws) => {
    ws.onMessage((raw) => {
      let parsed: unknown;
      try { parsed = JSON.parse(String(raw)); } catch { return; }
      const asArray = Array.isArray(parsed);
      const m: PhxMsg = asArray
        ? (() => { const [join_ref, ref, topic, event, payload] = parsed as unknown[]; return { join_ref, ref, topic, event, payload } as PhxMsg; })()
        : parsed as PhxMsg;
      if (m.ref == null) return;
      if (m.event === 'phx_join') joined.push({ ws, topic: String(m.topic), joinRef: m.join_ref, asArray });
      // The client checks that the server echoes each postgres_changes binding, with an id.
      const bindings = m.event === 'phx_join' ? (m.payload?.config?.postgres_changes || []) : [];
      const reply = { status: 'ok', response: m.event === 'phx_join' ? { postgres_changes: bindings.map((b, i) => ({ ...b, id: i + 1 })) } : {} };
      ws.send(JSON.stringify(asArray
        ? [m.join_ref, m.ref, m.topic, 'phx_reply', reply]
        : { join_ref: m.join_ref, ref: m.ref, topic: m.topic, event: 'phx_reply', payload: reply }));
    });
  });
  return {
    /** Pushes a broadcast, as the server would, to every socket that joined `topic`
     *  (the channel name with its prefix, e.g. 'realtime:staff-ref'). */
    broadcast(topic: string, event: string, payload: unknown) {
      for (const j of joined.filter((x) => x.topic === topic)) {
        const body = { type: 'broadcast', event, payload };
        j.ws.send(JSON.stringify(j.asArray
          ? [j.joinRef, null, topic, 'broadcast', body]
          : { join_ref: j.joinRef, ref: null, topic, event: 'broadcast', payload: body }));
      }
    },
  };
}

/** The booking rows the client sent, whichever door it used.
 *
 *  Customer bookings go through the customer_create_booking RPC (so the row can come back
 *  without SELECT on queue_entries); staff paths still insert directly. Specs care about
 *  what was sent, not which transport carried it, so this captures both and answers with
 *  rows shaped the way each caller expects.
 *
 *  Pass `rpcMissing` to simulate a database that predates the RPC, which must make the
 *  client fall back to a direct insert. */
export async function captureBookingRows(page: Page, opts: { rpcMissing?: boolean } = {}) {
  const rows: Record<string, unknown>[] = [];
  const head = { 'access-control-allow-origin': '*', 'content-type': 'application/json' };

  await page.route(/\/rest\/v1\/rpc\/customer_create_booking/, async (route) => {
    if (opts.rpcMissing) {
      return route.fulfill({
        status: 404, headers: head,
        body: JSON.stringify({ code: 'PGRST202', message: 'Could not find the function public.customer_create_booking' }),
      });
    }
    const sent = route.request().postDataJSON() as { p_entries?: Record<string, unknown>[] };
    const entries = sent?.p_entries ?? [];
    entries.forEach((r) => rows.push(r));
    // Echo the shape the real RPC returns, so the client's queue-number sync has something
    // to read back. queue_num is passed through rather than invented, since specs assert it.
    return route.fulfill({
      status: 200, headers: head,
      body: JSON.stringify(entries.map((r) => ({
        id: r.id, queue_num: r.queue_num, status: r.status,
        waitlist_num: r.waitlist_num ?? null, price: r.price,
      }))),
    });
  });

  await page.route(/\/rest\/v1\/queue_entries/, async (route) => {
    // Writes are what this helper is for. A READ has to fall through to stubSupabase and
    // come back with the fixture rows: answering it with [] here told the app the session
    // was empty, so any code that checks the server before writing - the desk walk-in's
    // duplicate check - saw nothing and wrote anyway, and the spec could not tell that
    // apart from a real bug. fallback(), not continue(): continue() goes to the network.
    if (route.request().method() !== 'POST') return route.fallback();
    const b = route.request().postDataJSON();
    (Array.isArray(b) ? b : [b]).forEach((r: Record<string, unknown>) => rows.push(r));
    return route.fulfill({ status: 201, headers: head, body: '[]' });
  });

  return rows;
}

function cors() {
  return {
    'access-control-allow-origin': '*',
    'access-control-allow-headers': '*',
    'access-control-allow-methods': '*',
  };
}

// Unlocks the staff panel locally, exactly like a successful PIN entry does.
// Also names the operator: the op-gate modal blocks the staff view until a name is set
// (every logged action carries who did it), and specs act as "Spec Staff".
/** The forced post-ride rating page, which stubSupabase turns off, back on: call it after stubSupabase. */
export async function rateGateOn(page: Page) {
  await page.addInitScript(() => { (window as unknown as { __noRateGate?: boolean }).__noRateGate = false; });
}

export async function unlockStaff(page: Page) {
  await page.addInitScript(() => {
    localStorage.setItem('cq_staff', '1');
    localStorage.setItem('cq_op_name', 'Spec Staff');
    // The new session form's groups open, as the specs written before they folded reach their fields (sessions-form.spec.ts
    // covers a device that has opened none).
    if (localStorage.getItem('cq_ns_open') == null) localStorage.setItem('cq_ns_open', 'kind,rep,see,bikes,place,wl,ext');
    // Bookings' week grid open, as the specs written before it folded read its cards (bookings round, 2026-12-08: a
    // device comes with the week as one line; bkx-layout.spec.ts covers that and the Week button that opens it).
    // On tonight's ride too (cq_wk_night, the sc round's C08: a device folds it on the night until staff open it there).
    if (localStorage.getItem('cq_wk_open') == null && !sessionStorage.getItem('bkx_once')) { localStorage.setItem('cq_wk_open', '1'); localStorage.setItem('cq_wk_night', '1'); }
  });
}

// Signs a customer in locally, exactly like a remembered login session does.
// session_token is required: customer flows always use the token RPCs (CUST_RPC), and a
// remembered session without a token is dropped at getSession() to force a fresh login.
export async function loginCustomer(page: Page, cust: Record<string, unknown> = {}) {
  const c = { id: 'c1', name: 'Spec Rider', email: 'spec@example.com', phone: '0500000001', session_token: 'tok-spec', ...cust };
  await page.addInitScript((session) => localStorage.setItem('cq_session', session), JSON.stringify(c));
}

// Wait until the app is ready: the Supabase client (sb) is built AND a data load has
// FULLY completed. loadData() flips S.dataLoaded (first paint) before it fetches the
// trailing cashier_sales, so waiting on dataLoaded alone lets a test inject state that the
// late fetch then clobbers. _lastLoadOk is set only after the whole load finishes, so it's
// the race-free signal. (Falls back to dataLoaded if _lastLoadOk isn't defined.)
export async function waitForSb(page: Page) {
  await page.waitForFunction(
    'typeof sb !== "undefined" && !!sb && typeof S !== "undefined" && !!S.dataLoaded' +
      ' && (typeof _lastLoadOk === "undefined" || _lastLoadOk === true)' +
      ' && (typeof _refsLoaded === "undefined" || _refsLoaded === true)', // the lists that stream in behind the first paint
    undefined,
    { timeout: 10000 },
  );
}

/** The staff panel is up and usable.
 *  On a phone the sections live behind a burger, so the rail itself is display:none until it
 *  is opened — waiting on the rail there waits for ever. Wait for whichever of the two this
 *  viewport actually shows. */
export async function staffReady(page: Page) {
  await page.locator('#snav-burger, #staff-tab-nav').filter({ visible: true }).first().waitFor();
}

/** Go to a staff section the way a person would, on either viewport. */
export async function goStaffTab(page: Page, tab: string) {
  await staffReady(page); // straight after goto the burger may not be painted yet, and a phone would skip it
  const burger = page.locator('#snav-burger');
  if (await burger.isVisible()) await burger.click();
  await page.locator(`#staff-tab-nav .tab-btn[data-stab="${tab}"]`).click();
}

/** The staff half of the app (staff.js, split off at build time - scripts/split-staff.mjs) is
 *  fetched only when a staffer enters. A spec that calls a staff-side helper straight from the page
 *  context on a customer's page asks for it first; on a staff device the boot already did. */
export async function loadStaffHalf(page: Page) {
  await page.evaluate(`typeof _loadStaff==='function'?_loadStaff():null`);
}

/** A check-in is one staff_checkin call carrying the payment (2026-10-04). Specs that watch the
 *  booking's PATCHes read that call as the row it writes: status active plus whatever it sets. */
export function checkinAsRow(r: { url(): string; postDataJSON(): unknown }, id?: string): Record<string, unknown> | null {
  if (!r.url().includes('/rest/v1/rpc/staff_checkin')) return null;
  let b: Record<string, unknown>;
  try { b = (r.postDataJSON() || {}) as Record<string, unknown>; } catch { return null; }
  if (id && b.p_booking_id !== id) return null;
  const row: Record<string, unknown> = { status: 'active', id: b.p_booking_id };
  if (b.p_bike_id) row.assigned_bike_id = b.p_bike_id;
  if (b.p_paid !== undefined) row.paid = b.p_paid;
  if (b.p_price !== undefined) row.price = b.p_price;
  if (b.p_type !== undefined) row.type_preference = b.p_type;
  if (b.p_ride_group !== undefined) row.ride_group = b.p_ride_group || null;
  if (b.p_pay_method !== undefined) { row.pay_method = b.p_pay_method || null; row.card_amount = b.p_card_amount ?? null; }
  return row;
}

/** What the server answers for a table from now on: a spec that changes S by hand, as if a save had come back, says it here too,
 *  or a form's check before saving (_staleAsk) finds the old row and asks. */
export async function serverHas(page: Page, table: string, rows: unknown[]) {
  await page.route(new RegExp(`/rest/v1/${table}(\\?|$)`), (r) => (r.request().method() === 'GET' ? r.fulfill({ json: rows }) : r.fallback()));
}
