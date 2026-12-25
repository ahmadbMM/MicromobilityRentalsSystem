# More

## New features build (2026-11-13/14)

Sixteen items the owner marked "Build now" on 2026-11-13, released together. Specs (`tests/`, `.spec.ts`): first-five-rides, still-coming,
updates-list, saturday-roster-marks, plan-saturdays, route-page, badge-share, my-month, bike-report, personal-landmarks,
going-counts, learn-ladder, helper-path, circuit-challenge, company-challenge, calendar-feed.
Fourteen migrations, `20261114080100` to `20261114082700` (`2026111408xx00` below as `08xx00`), run in number order after
main's `20261114070000`; F11 and F16 have none. `still_coming` and `updates_list` stop with a plain message without the
Community reach pair, `updates_list` without `still_coming`, `plan_saturdays` without `updates_list`; `hub_going` needs
community_reach's `hub_feed`. The Privacy Notice has the build's rows (`PRIVACY_VERSION` 2026-11-14, nobody asked again); the
website's copy follows through its `sync-privacy-notice.mjs`.

**Nine hand-written lazy rider modules**, each as `member-hub.js` (classic script on the page's globals, in `FILES` and eslint's
ignores, its `?v=` stamped by `scripts/build-html.mjs`, its own words in ten languages, not read by the build's handler, style
and emoji checks, so they must hold none of those): `route-page.js` (`RT_V`), `calendar-feed.js` (`CALF_V`), `learn-ladder.js`
(`LL_V`), `lap-page.js` (`LAP_V`), `bike-report.js` (`BRP_V`), `rider-updates.js` (`INB_V`), `badge-share.js` (`SHR_V`),
`helper-path.js` (`HP_V`), `company-challenge.js` (`COCH_V`). `tests/helpers/supabase.ts` answers `learn_ladder`,
`calendar_link` and `circuit_mine` with null unless a spec stubs them (their 404 failed the smoke specs).

- **F1 First five rides** (`P5`, `_p5Read`, `_p5Fin`, `_p5Tab`, `_rgFinBook`; `_p5Html` in member-hub.js; `080100`
  `saturday_ladder_2_3`, two badge rows). A rider with 1 to 4 bike rides (counted from their own bookings read in this page
  load) sees five marks on the rating pop-up's last screen in place of the month's challenge, with Book when nothing is
  booked ahead; a fresh badge still comes first. A member under five sees the path in the tab's challenge slot. The Saturday
  ladder is 1, 2, 3, 5, 10, 25, 50, 100: the owner's new steps **Tailwind** (`bd_tailwind`, 2) and **Momentum**
  (`bd_momentum`, 3), also in `N6Q_SAT_LADDER` and F4's milestones. Left for the owner: "You're booked" still shows a member
  under five the month's challenge.
- **F2 "Still coming?"** (`_stc*`, `_readStcTk`; `_hubStill`; `080200` `still_coming`: `queue_entries.coming_at`,
  `booking_coming(p_id, p_token, p_session)`, trigger `_coming_guard`). From 24 h before the time to turn up until the start a
  held place (never waitlisted; an approval ride only once published) shows I'm coming / Can't come on the ticket and the hub
  card; the first answer stands for the whole party; a move or cancel clears it. Roster: a green tick. The evening-before
  reminder asks to cancel so another rider takes the bike and opens `/my-bookings?tk=<booking>`; a session with no bike says
  `remind:nc`.
- **F3 Updates list** (`_inb*` in app.src.html, `rider-updates.js`; `080300` `updates_list`). Account > Notifications >
  Updates (`ACC_PAGES` `updates`), and a button on the Community tab for members; unread rows light the tab's dot and the app
  icon's badge (`_inbBadge`), opening the page marks them read. `push_outbox` is now written for **every** rider addressed,
  push on or off: `_push_outbox_gate` keeps every row and marks one it must not push `sent_at = now(), result = 'inapp'`;
  `push_outbox.key` / `args` let `customer_updates(p_id, p_token, p_lang)` say it in the page's language
  (`customer_updates_unread`). New writers: `_updates_wl_in`, `_updates_wl_offer`, `_updates_note` (a staff line on a
  Community post; hiding it removes the rows, showing it again writes them anew). `_updates_sweep` (`mm-updates-sweep`,
  daily) drops rows after 90 days. Anything queued into `push_outbox` from now on lands in riders' lists.
- **F4 Saturday roster marks** (`_srm*`, `TAG_NOCALL`, staff only; `080400` `saturday_roster_marks`:
  `staff_sat_marks(p_session)`, the locked tag `tag_no_callout`). First and second Saturday, back after three or more missed,
  a ladder step today; "Milestones this Saturday" above the roster leaves out pending approvals and riders given "No call-out
  at the briefing" on the account window (`_srmNoCallTog`).
- **F10 Plan my Saturdays** (`_plan*` in member-hub.js; `081000` `plan_saturdays`: `hub_plans`, `hub_plan`, `hub_plan_set`,
  `_hub_plan_tick` as `mm-hub-plan` every 10 minutes). The month's Saturdays as ticks beside the challenge; a tick books
  nothing, only its member reads it, rows go when the month ends, and booking opening sends one "booking is open" row
  (push with Community on), never twice, never when already booked.
- **F11 Routes** (no migration; `route-page.js`, `_rtBtn`, `_rtOpen(slug)`, `_rtLoad`; staff `_nsRouteHtml` in both session
  forms, admins' `_rtLineOpen` -> `_rtpEdit`). A ride tied to a route (`sessions.route_slug`) opens the route's page from the
  ticket and Details: line from stored points (own SVG, north up, no base map), distance, surface, level, turn points, Save
  GPX file. No elevation (the owner dropped it; nothing outside the app is called). Stored in `site_content`
  `route.track.<key>` = `{v:1, pts, turns:[{km,en,ar}]}`, admins write, history kept. **Always make the key with
  `_rtpKey(slug)`** (dashes are not allowed in keys: `obhur-coast` is `obhur_2d_coast`), and never write the website's
  `routes.routes.items`. `tests/route-page.spec.ts` stubs `site_content` by key.
- **F12 Share** (`badge-share.js`, `_shrBadge`, `_shrTitle`; `_hubShare` in member-hub.js; `081200` `title_earned_date`
  redefines `customer_my_titles` with `at`). Share in the badge pop-up, under the title on Account > Badges and on a finished
  challenge draws a picture on the phone and hands it alone to the share menu, else saves it.
- **F13 My month** (`_mon*` in member-hub.js; `081300` `hub_month(p_id, p_token)`). From the 26th to the month's end a member
  with two or more finished sessions that month sees their own month (Saturdays, sessions by kind, badges, one comparison
  with their month before), private, with Share. Its first day is `site_content` `hub.month.from`, seeded `"2026-12-26"`;
  an admin moves it there.
- **F15 Report a bike problem** (`bike-report.js`, `_brpOpen`; staff `_br*` in the Workshop list behind "Bike reports", `_brLoad`
  in `STAFF_ENTRY`; `081500` `bike_reports`, `queue_entries.bike_report_at`, `bike_report(p_id, p_token, p_booking, p_fault,
  p_note, p_bike)`). Checked in with a fleet bike, until 3 h after the session: a fault and an optional note of 300. Limits
  (one per booking per 10 minutes, 5 per booking, 8 per account a day) refuse without a word. Staff mark resolved.
- **F16 Personal landmarks** (no migration; `_lmAnniv`, `_lmKindsHtml`, `LM_KINDS`). On Stats, for the seven days from the
  first bike ride's anniversary, a card with the years and a line from the team (`site_content` `msg.templates` `lm_anniv`,
  edited with the message templates; default `LM_LINE_DEF`); under By event a checklist of the kinds tried.
- **F19 Going counts: OFF the page since 2026-11-13** (the user: "dont mention this to customers 216 going · 48
  first-timers", together with the "club in numbers" card: riders last Saturday, Saturday rides this month, since the
  start). `_hubGoing` and `_numsHtml` are gone from member-hub.js; `081900` `hub_going` stays applied, so hub_feed still
  sends `going` and `numbers` and no page reads them. Never show a head count of who is going, first-timers or the club's
  ride totals to customers again without asking.
- **F21 Learn-to-ride ladder** (`learn-ladder.js`, `_llMineLoad`, `_llOpen`; staff `_lls*` on People > Applications > Learn to
  ride; `082100` `learn_ladder`: `learn_skills` seeded in ten languages, `learn_progress`, `learn_ladder(p_id, p_token)`,
  `staff_learn_progress_set`). Four levels of four skills, the instructor's line, a certificate per level, then the way to a
  Saturday ride. Nothing is "failed": a skill not ticked reads Practising. Owner decision open: an adult the account holder
  signed up (`who = 'other'`) is shown to the account holder too.
- **F23 Helper path**: see "Helper path (2026-11-13, new features F23)". Do not delete or retire its three titles in
  Community > Titles: nothing in the database stops it, and the staff section then disappears.
- **F25 Circuit challenge** (`lap-page.js`, `_readLapParam`, `_lapLoad`, `_lapStatsHtml`; staff `_acLap*` in Community >
  Activities; `082500` `circuit_challenge`: `circuit_challenges` (staff write it directly), `circuit_laps`,
  `circuit_lap(p_id, p_token, p_code, …)`, `circuit_mine`, `staff_circuit_totals`). Staff name a lap target for a season
  and print the start-line poster, whose address is **`/?lap=<code>`** (an NFC tag may hold it). A lap counts only for a
  rider checked in on a circuit session running then, outside the challenge's gap; the lap page keeps a refused scan for a
  retry. Each challenge makes its own held-only badge (`lap_<hex>`, icon `lapring`), English and Arabic names only.
- **F26 Company challenge** (`company-challenge.js`, `_coch*` on Account > Company challenge; staff People > Recognition >
  Company challenges, `_commCompanies` / `_cochs*` in `peoplemore`; `082600` `company_challenge`: `company_challenges`,
  `company_challenge_members`, `badges.held_only`, `company_challenge_mine`, `company_challenge_join`,
  `staff_company_challenge*`, `mm-company-challenge` gives `bd_company_challenge` after the last day). A rider joins with the
  code or a link `/?company=CODE` (kept on the device until sign-in; Log out drops it). **Totals reach a rider only from 10
  taking part**, `greatest(min_team, 10)` in SQL, whatever the staff's minimum team size (10 to 500, default 10).
- **F27 Calendar feed** (`calendar-feed.js`, `_calfPeek`, `_calfLoad`; `082700` `calendar_feed`: `calendar_feeds`,
  `calendar_link(p_id, p_token, p_lang, p_op)` with `peek` / `get` / `new`, `calendar_feed(p_key)`). The address is
  `/api/ics?k=<key>` (`onRequestGet` in `functions/api/ics.js`, beside the per-booking file, sharing `icsEvent`): the
  bookings held ahead, `waiting` or `active`. The Account row shows only once `peek` answers. **Never log or store the key
  elsewhere** (no `console.*` there; a spec checks). An unknown key answers as an empty calendar, a database failure a 503,
  never an empty calendar (it would wipe the rider's events). Limits: 60 per 5 minutes per caller in memory, 60 an hour per
  key in SQL. `FEED_WORDS` must equal the app's strings (spec); a new ride kind needs rows in `FEED_WORDS` / `FEED_KINDS`.
  Needs `SUPABASE_ANON_KEY` in Cloudflare Pages.

**Traps.**
- Functions redefined whole: `_hub_push_tick` (push_consent, then `still_coming`, then `updates_list`, which keeps
  `still_coming`'s reminder), `_push_outbox_gate` and `_session_change_push` (`updates_list`), `hub_feed` (`hub_going` from
  community_reach's text: keep `'going', _hub_going()`), `customer_my_titles` (`title_earned_date`). Copy the next change
  from these files.
- `queue_entries.reminded_kind` takes `'push'` from `still_coming` (`updates_list` repeats it): the reach build's reminder
  write was refused under the 2026-10-09 check and stopped the whole run. `supabase/seeds/push_words_more.sql` no longer
  re-seeds `remind`.
- The section "Community reaches members" above predates this: the gate no longer drops a switched-off row.
- Website, still owed (`/Users/malik/dev/mm-platform`): the ladder's 2 and 3 steps (`lib/ride-record.ts`, its texts); the
  ticket card on `/account` for F2's buttons, F15's report and F11's route; `/club` for F1's path, F10, F13, F19, F23;
  Share (F12); the badges `company_challenge` and `lap_*` (glyph `lapring`); a Calendar row (F27); F16 on its Stats.
- For the owner: VAPID keys (push is still dormant), approval of the Privacy Notice words and of the names Tailwind and
  Momentum.

## The 2026-09-27 feature round (blocks 1-13)

Built from the owner's answers on 2026-09-27/28; the source of each is in the commit messages.

- **Express.** The scanner's Express switch (`_scanExpress`, `cq_scan_express`) checks a
  paid rider in on the scan, the party with them, one Undo (`_expressCheckin`). A tag on a bike that is out
  offers its return (`_rtTapSheet`).
- **Hand-over is REMOVED (2026-12-08, the owner).** The Bookings > Hand-over page, the Give bike step behind
  `GIVE_BIKE_STEP` (off since 2026-10-12: a checked-in rider is on a bike), `_awaitsBike`, the "Needs bike" badge, the
  desk outbox's `swap` kind and every `ho*` string and `.ho-*` rule are gone from the source. `/bookings/handover`
  (and a saved `handover` tab or view) opens Bookings. A bike is given in the check-in's Bike field or from ⋯ >
  Change bike; "Give bike" remains only as the check-in button's word for a rider with a bike held (`_isReserved`).
  Do not bring the page back: Bookings > Collection (`renderCollect`, Handed) is the bikes side of the desk.
- **Fleet.** `_bkOut(b)` is the one predicate for a bike out of the pool (retired, maintenance,
  missing); `setMissing` toggles missing. CSV import: `_bkCsvRows` checks every row, `_bkCsvPreview`
  shows them, `_bkCsvImport` inserts in chunks with one Undo; `BK_CSV_COLS` is the template.
- **Roles.** `STAFF_ROLES` (admin, frontdesk, leader, mechanic, cashier, owner), `ROLE_TABS`,
  `_roleTabs`, `_roleNorm`; `isAdmin()` is `role==='admin'`. `_pinApprove(what)` asks the operator's
  PIN (the gate's keypad, `staff_check_operator_pin`) before refunds, voids, deletes, price changes
  and merges; a right answer holds five minutes (`_pinOk`).
- **Duplicates.** Customers > Duplicates (`/customers/duplicates`, admins): `_dupGroups`
  (same phone, or same name + birth date), `_mgOpen`/`_mgRun` → `staff_merge_customers`,
  `_mgUndoWrite` → `staff_unmerge_customers` (30 days). A row with `merged_into` is off every list
  (`_custLiveRows`); `customer_login`/`customer_oauth_login` follow it to the keeper. A merged row keeps
  its email for that sign-in, until its keeper is given the address: `_customer_email_alias` then blanks
  it on the merged row and, if the keeper's password is `oauth:*`, copies the merged row's hash
  (20261102180000). An address on a row merged into another account stays refused (23505).
- **Templates and the booking window.** A template keeps its id on re-save and `_nsTplPush`
  rewrites its future rides (`sessions.template_id`); `_nsSlots` is the form's capacity builder.
  `site_content booking.window` = {days, at}: `_bwOpensOn(s)`; a ride not open yet is greyed for
  riders; `_booking_window_guard` refuses the insert server-side.
- **Ratings.** The post-ride rating is an unskippable page (2026-10-03, `#rate-modal`,
  `renderRateModal`, state `S._rg`): `_forceRatingPrompt` opens it for the oldest `done` ride since
  `RATE_FROM` that has no rating (`_rgRated`), on any customer tab, after the profile / correction /
  password pages close; Log out is the only way off. `RG_FORMS`: `rental` (service, bike; 2026-11-03, the
  experience it lists is no longer asked, `_rgTree`, and stays for older ratings' display)
  for every kind but the Saturday ride, `social` (the ride + 4 parts, breakfast + 4 parts, overall).
  Scores 1-10, all required; `RG_LOW` (8) or under needs a reason. Saved whole in
  `queue_entries.rating_detail` ({form, s, why, skip_bf}, cleaned by customer_booking_update,
  20261003150001) with `rating_bike` / `rating_exp` / `feedback` still written: `rating_exp` is the
  ride's headline score, the overall on a Saturday and the service on a rental (`_rgHeadLabel`). Older ratings may carry
  `rating_tags` (the rider no longer picks them). Analytics > Ratings (`anView 'ratings'`,
  `bikeHealthSection`, `_anRgCatCard`, `_anRgDetail`); the bell's `lowrate` kind (`_rgLowest`: a session's
  lower of service and bike since 2026-11-04, any other rating its `rating_exp`).
- **Events.** `ride_kind 'event'` (community, seats, `sessions.description`, `sessions.price`,
  `open_to_all` per event); `_evSeatPrice`, `_eventsLive`, the landing card, `?ev=event`.
- **Routes, live, ambassador, Google Wallet.** `_routes()` reads `site_content routes.routes.items`
  (`sessions.route_slug`); `_liveToggle` shares the leader's position (`staff_live_position`);
  `_ambMineEnsure` paints the ambassador's card on Account (`ambassador_mine`);
  `functions/api/google-wallet.js` answers a save link (`_hasGWallet`, `addBookingToGWallet`),
  501 until `GOOGLE_WALLET_*` are set. `member_area` feeds the website's members' area.
- **Staging.** `STAGING.md` and `scripts/seed-staging.mjs` (generated data only).
- Migrations 20260928120000 … 20260928170000 (six) carry the schema; each was dry-run against
  production inside a `DO … EXECUTE … RAISE` block before it was committed. 20260928190000 fixes
  the merge's `filled` list: in PL/pgSQL, `arr || 'literal'` reads the untyped literal as an ARRAY
  literal (`malformed array literal: "photo"`) - append a name with `array_append(arr, 'name')`, or
  give the literal a type; `arr || some_text_variable` is fine.

## Bug hunt fixes (2026-10-28)

The line-by-line hunt of d0e27984 (the owner: "fix them all"). Behaviour that changed on purpose:
- **`_mgr_ok` is null-safe** (migration 20261028120000): no `mgr_over`, a non-number, or 0 needs no manager; only a
  kind ticked `true` in `mgr_for` needs one over the limit. A 'biz' row without `mgr_over` had refused every refund,
  price change and on-the-house since 2026-10-25 20:42.
- **A session's date move takes its partner places, part-timer shifts and tills along** (`_sessMoveRefs` returns false
  when one is refused, and the old row is then kept): `session_partners` cascades on delete, the other two go NULL.
  Since 2026-11-04 `staff_move_session` does the whole move in one transaction (also deposits, waitlist offers, wallet
  ledger, kudos, live positions, Petromin counters); only `ok===true` counts as moved, and the old writes remain for a
  database without the function. A new table naming a session belongs in that function. `customer_badges` and
  `customer_ig_followers` are on the staff-ref broadcast, so `_rrTtl()` re-reads them every 30 minutes while it is joined.
  **The editor asks before a date move (2026-11-15, `_esMoveAsk`):** Save with a new date opens "Move X from A to B?"
  (the booking count when it has any) with Cancel / Clone / Move (`#es-mv-copy`, `#es-mv-move`); nothing is written
  until Move. Clone (`_esCopyToNew`) opens the new-session form as `cloneSession` fills it, then the editor's values of
  the same name (`ES_COPY_KEYS`, editSess<X> -> newSess<X>), the waitlist cap, the announce time moved to the new date,
  and that date; the ride is untouched. Two rides were moved by mistake this way when a copy was meant. A spec that
  saves the editor on a new date clicks `#es-mv-move`, and must not await the save inside `page.evaluate` (it waits on
  the question). The calendar's drag still moves after its own confirm (`_n6rMove`).
- **The kiosk's confirm step asks what Find never shows**: the last 4 of the account's first emergency contact, else
  its birth year, else (neither on file) the phone's last 4 as before. Tries count for the whole visit.
- **A Saturday ride's check-in takes no premium-bike deposit** (`_ciSatRender` has no deposit field).
- **A void asks what a refund asks**: the `can_refund` capability and the manager limit (client `_salesVoid`, server
  `staff_void_receipt`, migration 20261028120200).
- **`queue_public` holds rides from two days back on** (migration 20261028120100): the app reads it from yesterday
  (`_pubCut`) and the website for upcoming rides only. A customer photo link is this project's photos bucket or a
  Google picture; ambassador cards found by phone alone show points, not the code; staff_vendor_* writes need the
  Vendors edit right and an admin or manager role.
- **Reads that could pass 1,000 rows are paged** (`_pagedAll`, or `_pagedCap` with a "may be short" note): workshop,
  messages, ambassadors, part-timers, the fleet report, the Exceptions and Team reports, `staff_last_seen`.
- **A save sent while another is in flight waits for it** (workshop, messages, ambassadors: `W._wp` is resolved by
  the save in flight); it used to be dropped after its dialog had closed. Write it as `res=await sb.from(...)` with a
  separate done-promise, so the build's write check still sees it.
