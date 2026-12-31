# Events

## The Ramadan season (2026-11-18)

The user picked, 2026-11-18: "Ramadan season (about 8 Feb to 8 Mar 2027): a Ramadan challenge from the existing template, a
season badge, an Eid ride and a Ramadan look for the tab". Migration `20261118210900_ramadan_season.sql`; spec
`tests/ramadan-season.spec.ts`.

- **Seeded once** (`on conflict do nothing`): `goal_ramadan_2027`, the staff template "Ramadan Rhythm: 2 Sessions"
  (`AC_TEMPLATES` 'ramadan': community scope, target 2, its words) dated from `hub_ramadan`'s 2027 row (projected 8 February
  to 9 March 2027), `ramadan_any` on (any session in Ramadan counts, `_hub_goal_n`); and `goal_eid_2027`, "Eid Ride" /
  "رحلة العيد", target 1, community sessions from Eid al-Fitr day (`hub_ramadan.ends_on` + 1) to the following Saturday (a
  Saturday Eid runs to the next one). Each has its own held-only badge the database gives: `bd_ramadan_2027` "Ramadan 2027"
  (glyph `crescent`, new in `BDG_GLYPH`: a thin crescent with its star, blue) and `bd_eid_2027` "Eid 2027" (the existing
  `lantern`, gold). `created_at` is each one's first day at midnight in Riyadh, so the tab's dot (`hub_pulse`) lights when it
  starts. No session is made: staff make the Eid ride in the session editor.
- **They keep their dates.** If staff move `hub_ramadan` after the moon sighting, the two challenges do not follow: staff move
  them in Community > Activities > Challenges with **Edit** on the row (`_acGoalEdit`, new: the same form, an update of the
  same row; `ramadan_any` is not on the form and stays). `hub_feed`/`hub_pulse` show a staff challenge only between its first
  and last day and `_hub_award` looks only at started ones, so neither appears before Ramadan (no "starts on" state).
- **The look** (`member-hub.js`, `_ssn*`): the tab reads the dates with `hub_season(p_id, p_token)` (definer, token, members
  only: the Ramadan running now or the next one, kept until its third Eid day; `hub_ramadan` itself is staff-only and
  `hub_feed` was not rebuilt), kept on the phone for six hours (`cq_hub_ssn_<id>`). On Ramadan's days (Riyadh's date,
  `todayStr`, as the birthday week) the feed opens with a "Ramadan Kareem" / "رمضان كريم" card (`.hub-ssn`, a crescent and two
  lanterns drawn in `_ssnArt`) and `#hub-body.hub-ssn-on` re-points the next session card's night and neon tokens to night
  blue and gold; on Eid al-Fitr's first three days the card says "Eid Mubarak" / "عيد مبارك" (same accent). Words `ssnRam`,
  `ssnEid` in `HUB_T`. No Hijri dates anywhere (the owner declined them). A database without `hub_season`, a refusal or a
  failed read: no card, nothing said. The rider side has one light look, so the accent has one set of tokens (`--ssn-*`).

## Run for Her (2026-10-05)

A running event for community members (the owner: "a ride that is exclusive to community members only ... a running
race not cycling"): free, 18 and over, first come first served to its places (80), one place per account, each
runner picks 3 km or 5 km, an emergency contact on the account, the pink ribbon badge for finishing it.
- **The kind** is `ride_kind 'runher'` with `event_kind 'community'` (members gate as on every community ride;
  `open_to_all` false, `needs_approval` false, `paid_ride` false, `location 'JYC'` = `venueJyc`, `meet_url` the
  meeting point, `bike_slots._time` "gather - start"). `KIND_TRAITS.runher` = no bike, no breakfast; it gathers.
  Its session id carries `-rh`; the new-session form has a "Run for Her" button (80 places by default). An older page
  reads an unknown community kind as the Saturday ride, so a run session goes in only once a page that knows it is live.
- **Report for Sela** (2026-10-08, the staff part `sela`): the run's export dialog has a line of its own, Print
  (`printSelaReport`) and Excel (`exportSelaXlsx`, a real .xlsx built in the page: a stored zip, no library). Every
  live booking, numbered 1..N in a first column, booked by runner number then the waitlist in its order, shaded (`tr.rp-wl` in report.css, fill
  FEF3C7 in the file), with full name, email, birth date, distance, the FIRST emergency contact (no "Agreed to share" column: the owner removed it 2026-10-08).
  The accounts are read at each tap (`_selaRows`), and the builder's filters do not apply: Sela gets the whole list.
- **The card** (`_runCardHtml`, styles under `RUN FOR HER` in styles.css) shows while a run is on the books
  (`_runHerLive`) and answers the tap like MicroMobility Experiences (`selectEvent('runher')` -> `_commGate`). The owner
  picked "C, Blush" from the mockups: white, the poster's pink, the partners' marks as ONE picture
  (`assets/runher-partners.webp`, in the worker's SHELL) so it shrinks as one, the title in Marcellus
  (`fonts/Marcellus-400-latin.woff2`, OFL) and the poster's route drawn by `_runRouteSvg` (mirrored in RTL). The owner
  asked that nothing ever leave the card at any width: keep every part in flow, `max-width:100%`.
- **The runner step** is step 2 (`_regSteps`): `_runPanelHtml` asks the distance (`S.regRunKm`) and only what the
  account lacks (`_runNeeds`: a two-word name, an email, a birth date, the emergency contact), read fresh by
  `_runAccLoad` (customer_profile + customer_emergency); `_runNext` saves through `customer_update_profile` (every other
  field as it is now) and `customer_set_emergency`. Under 18 on the run's day (`_runUnder18`, `_runAgeOn`) gets
  `_runAgeModal` at the card, the session card, the step and the submit. A run booking is never "modified" (cancel only).
- **The database** (migration 20261005230000): `queue_entries.run_km` (3 | 5, copied by `customer_create_booking`);
  `customers.emergency_name/phone/relation` (relation codes `EM_RELS`; column grants to authenticated only; riders read
  and save them through `customer_emergency` / `customer_set_emergency`, staff under RLS); `_run_entry_guard` refuses a
  customer's live row on a run without a distance (RUN_KM), under 18 (RUN_AGE), without the details (RUN_DETAILS) or a
  second live row (ONE_PER_SESSION); staff are exempt (the desk's dialogs check the age and ask the distance).
  `_bookRefused` says each in the rider's words.
- **Staff**: the roster's Distance column (`_qc.km`, `_runKmCell`), the Membership column with its filter and sort (`_memv`:
  the Saturday ride's, kept apart from `_cqv` so Approve / Publish stay off the run; 2026-10-06), the 3 km / 5 km / No distance split that filters
  (`_runSplitHtml`, `S.sfKm`), Finished instead of Return Bike, "Emergency contact" in the row menu (`_runEmShow`, read
  when asked: the sync does not carry the columns), the distance in Add rider / the walk-in / the booking editor
  (`_runKmField`), the account editor's emergency contact (`_cfEmHtml`, written only once read).
- **The report builder** (the owner: "print a report for each distance in separate"): on a run, a line per distance
  (`_repKmList`: 3 km, 5 km, No distance while a runner has none) with its runner count after the filters
  (`_repKmPaint`) and its own Print / CSV (`printSessionReport(km)` / `exportSessionExcel(km)`: that distance alone,
  counted from 1, the distance in the title and the file name; the dialog stays open for the next one). The full
  report gets a Distance column (`_REP_COLS.km`) and a tile per distance; a run's sheet has no bike, height, money
  tiles or VAT line (`_repColFits`), "Checked in" for a runner on the course, and a saved bike-type filter is ignored
  where nobody rides. `tests/run-report-per-distance.spec.ts`.
  2026-10-06 ("fix them"): the run's sheet and CSV print Membership when ticked (`_repColFits` offers it only where a
  sheet prints it: the Saturday roster and the run); an **Emergency contact** column (run only, OFF by default: personal
  data) read in one go for the session's accounts when ticked or when the builder opens with it ticked (`_repEmLoad`;
  the sync does not carry the columns), a print before the read is in waits for it (`_repEmWait`) and a report the
  browser then blocks says "tap again" (`repPopupBlocked`); the day sheet gives a run a Distance column, no bike
  column on any no-bike session, "Runners: N", and "Checked in" for a runner on the course.
- **The badge** `run_for_her`: `BDG_GLYPH.ribbon` on the `pink` special (`BDG_SPECIAL.pink`, `.sp-pink`), earned by a
  `done` row on a run, hidden until earned, popped once (`BDG_CHEER`). The badges table holds it as 'red'.
- Privacy Notice 2026-10-05: the emergency contact row (en/ar); PRIVACY_ASK_FROM unchanged (nobody is asked again).
  `tests/run-for-her.spec.ts`.
- **Sharing with Sela and JYC** (the owner, 2026-10-06: "force them to approve it, that we will share the following
  info about them with Sela/JYC in order to participate in the race"; run participants only): full name, email,
  birth date, distance, emergency contact. Kept on the row as `queue_entries.data_share_at` (migration
  20261006180000; entry `shareAt`, a known null asks, undefined never). Booking: `_runNext` saves the details, then
  `_shareAsk` puts up `#share-gate` with Back; agreeing sets `S.regShare` (the run's id, `_shareAgreed`) and moves on
  (`_runGo`); the booking sends `share_ok:true` (`_createBookings`, `_outboxRow`) and `customer_create_booking` stamps
  the time. `_run_entry_guard` refuses a customer's new live run row without it (`RUN_SHARE`; `_bookRefused` asks
  again); a page that skipped the step is asked in `validateRegInputs`. Booked before, or added at the desk:
  `_pendingShare` / `_forceSharePrompt`, the waiver gate's unskippable page (Log out only), after the waiver and
  before the rating (`_forceRatingPrompt`), live rows (waiting / waitlist / active) from today on;
  `customer_accept_share`. Staff: the run report's "Agreed to share" column (`_REP_COLS.share`, Yes / Not yet).
  Privacy Notice 2026-10-06: a Sela/JYC row, a consent bullet, the emergency contact row; nobody is asked again.
  The website mirrors the page (`/api/account/pending-share`). `tests/run-share-gate.spec.ts`.

## Victory Lap by Fitness Empire (2026-10-17)

A hybrid fitness race at the Jeddah Corniche Circuit (26 Oct 2026, doors 16:30, first heat 17:15), run by Kamin Sports and
booked here. The owner's answers: the card (D, white, the logo, a checkered flag down the end edge, NO price) shows to every
signed-in rider; Community members and Victory Lap tag holders book it; 150 SAR per athlete VAT included, Doubles 150 for each
partner; the way to pay "announced later" (staff's words); 16 and over; every athlete agrees to share their details with Kamin
Sports (the exact list comes later); one Singles and one Doubles place per account; Doubles teams join by a code; a rider may
ask staff for a partner; an unjoined team stays open; the starter changes the division until a partner joins; the finisher's
badge (B3, the lap ring) comes with a booking checked out or a session closed out; tag chip T1 (the logo in white on black);
staff manage everything.
- **The kind** `ride_kind 'vlap'`, `event_kind 'community'`, `paid_ride` true, `price` 150 (`_fare_now` prices it like an event),
  `needs_approval` false, `open_to_all` false, `location 'JCC'`, `-vl` on the session id, `bike_slots._time` "doors - first heat"
  (`sessionTime` says "Doors open · First heat"). `KIND_TRAITS.vlap` = no bike, no breakfast. No wallet pass (`_walletOk`).
  It is booked outside the booking window (`_bwOpensOn`, `_booking_window_guard`).
- **Who books**: `vlap_member` (Community tag or `tag_vlap`), `_vlMember`/`_vlHeld`/`_vlGate` (as Petromin's), `_sessGate` asks
  it for a vlap date; `showVlNoModal` says who it is for. `_community_booking_gate` and `customer_booking_update`'s re-book let a
  tag holder on. `tag_vlap` and the Community tag never sit on one account (`_tag_one_of_two` keeps two pairs now;
  `_tagRivals`, `_tagOneOfTwoKey` words the warning: `tagOneOfTwoVl`). `TAG_BRANDS.vlap` draws assets/victory-lap-white.webp.
- **The athlete step** (step 2, `_vlPanelHtml`/`_vlStepNext`, state `S.regVl`): race (women's/men's races by the account's
  gender, asked once and saved with `customer_set_gender`), the team for Doubles (`new` / `join` with a code, checked by
  `vl_team_peek` / `pair`), the division (with each station's work, `VL_WORK`), T-shirt, optional 5 km time, and what the account
  lacks (Run for Her's fields and draft). Then the share gate with Kamin Sports' words (`_vlShareItems`: staff's list from
  `sessions.vl.share`, else ours with "the exact list is coming"). The booking sends `vl` (`_vlEntryVl`) and `share_ok`.
- **The database** (migration 20261017210000): `queue_entries.vl` {race, div, shirt, t5k, team, pair}, `sessions.vl` (the
  race's settings: races, divs, pair, pay, share), `_vl_entry_guard` (VL_RACE, VL_DIV, VL_SHIRT, VL_DETAILS, VL_AGE,
  VL_GENDER, VL_SHARE, VL_ONE_EACH, VL_NO_TEAM, VL_TEAM_FULL, VL_TEAM_SELF, VL_TEAM_LOCKED; staff are free, `team:'*'` makes a
  code), `customer_vl_teams` (the partner's first name), `customer_vl_update` (division while alone, T-shirt, 5 km time).
  `_bookRefused` says each code. A starter who cancels leaves the code with the partner; a new partner can join it.
- **Tickets**: Singles and Doubles are two tickets (`renderMyRides` groups by session and kind), "Athlete number", the race chip,
  `_vlTkHtml` (team code, partner or "waiting", Send the code with a ?ev=vlap link, T-shirt, 5 km, how to pay), Change details
  (`_vlEditOpen`). Theme `th-vlap` (white, checkered strip). No "pay at the booth" anywhere.
- **Staff**: the roster's Race column (`_qc.vl`, `_vlCell`), the split that filters it (`_vlSplitHtml`, `S.sfVl`: races, wants a
  partner, waiting for partner, no race), Finished for return, Race details / Pair / Emergency contact in the row menu; the staff
  part `vlap`: Athletes and teams (`_vlStaffOpen`: athletes, teams, partner requests), an athlete's race (`_vlAthleteEdit`),
  pairing (`_vlPairOpen`), Race settings (`_vlCfgOpen`: races, divisions, partner requests, price, payment line and Kamin's
  list in English and Arabic), and the reports.
- **The report builder** (the owner, 2026-10-23: "make a report builder ... group doubles together in pdf and excel",
  `_vrbOpen`, in #print-opts-modal, from the roster bar, Athletes and teams and the export dialog): 25 columns with five
  starting sets (`VRB_SETS`: Kamin Sports, start list, T-shirts, contacts, payments), six sections (summary, races by
  division, T-shirts by race, teams one line each, still need a partner, the athlete list), 12 filters, 12 sorts, 7
  groupings; kept per device (`cq_vl_rep_opts`). A Doubles team (by code) is ONE unit (`_vrbUnits`): sorted by its first
  partner, its rows together under an `rp-grp rp-team` heading in the PDF (so the sheet’s live sort stays inside the
  team) and on neighbouring rows in Excel, every other team in a second tint, plus Teams / Still need a partner /
  Summary sheets (`_vrbXlsx`, several sheets). Inside a group: Singles, then wants-a-partner, then teams. A filter that
  keeps one partner brings the other (`flags.withMate`, untickable). Accounts read fresh at each tap (`_vrbLoad`).
  `printKaminReport` / `exportKaminXlsx` are the Kamin set at defaults (`printVlReport` / `exportVlXlsx`).
- **The partner (Defe) report builder** (the owner, 2026-10-23, `_prbOpen`, also in the `vlap` part because it shares
  `_vrbXlsx`): for a ride with partner bookings, from the Bookings partner panel (`.ptn-rep`) and the export dialog.
  Groups = each code of `session_partner_codes` (+ codes only bookings hold), "No code", and MicroMobility members
  (off by default; kept as `gOff`, what is left out, so a new code starts ticked). 30 columns, six sets (`PRB_SETS`:
  everything, sign-in sheet with a Signature column, T-shirts, contacts, bikes, Instagram), sections (summary, bookings
  per code, shirts by code, the list), 12 filters, 15 sorts, 11 groupings (code by default); `cq_ptn_rep_opts`.
  Accounts read fresh (`_prbLoad`, `_emFetch` for both emergency contacts). PDF `printPtnReport`, Excel `exportPtnXlsx`.
  String keys are `prb*`, not `drb*`: the customer half builds keys from a bare `'d'+` prefix, which would have kept
  every `d…` staff string on the customer's page (`staffOnlyLangKeys`).
  The new-session form has a Victory Lap kind (price 150, 500 places, the circuit's map).
- **Badge** `victory_lap`: `BDG_GLYPH.lapring` on the `vlap` special, earned by a `done` row on a vlap session, hidden until
  earned, popped once. Privacy Notice 2026-10-17 (Kamin Sports row, race details row, consent bullet; nobody asked again).
  `tests/victory-lap.spec.ts`.
- **A ticket, or buy one** (the owner, 2026-10-23, migration 20261023160000): right after a Victory Lap place is booked (not
  waitlisted) `#vl-ticket-gate` (`renderVtGate`, `S._vt`) asks "Do you already have a ticket, or would you like to buy one?"
  with no close. Have one: `vl_ticket 'have'`, nothing more asked. Buy one: the organiser's bank details (`VL_BANK`: Sports
  Fitness Unit Company, Riyad Bank, IBAN, account; amount = the session's price) and their bank letter
  (assets/victory-lap-bank-letter.pdf), then a receipt picture (resized to a JPEG data: URL, `_vtPick`) sent by
  `customer_vl_ticket`, which stores it in `vl_receipts` (staff-read only, never synced) and stamps `vl_receipt_at`.
  **Staff confirm each receipt** (the owner, 2026-10-24, migration 20261024150000): the place is not paid until staff tap
  Confirm in the receipt viewer (`_vtRcptAct` -> `staff_vl_receipt(id, true)`: paid, `pay_method 'transfer'`); Not valid,
  asked twice, sends it back (`staff_vl_receipt(id, false)`: `vl_receipt_at` cleared, picture deleted, the athlete asked
  again); a place paid at the desk is left alone ('desk'). The athlete's ticket reads Receipt sent (`_vtSent`) until then,
  Receipt confirmed (`_vtPaid` = paid and a receipt) after; a new picture puts a confirmed transfer back to be checked.
  Staff see `vtColSent` "Receipt to check" on the roster chip, the race report (`VRB_TK.sent`) and the check-in panel
  (`_vtCiHtml`), which says to look at the receipt before taking any payment. "I'll send it later" leaves `vl_ticket 'buy'`; the ticket
  (`_vtTkHtml`) keeps the question, the upload or the answer. Places booked before it are asked on the ticket only; a place
  staff marked paid asks nothing; a database without the RPC makes the question step aside (`S._vtOff`). Staff: the
  roster's Race cell carries `_vtStaffChip` (Paid by transfer opens the receipt, `_vtRcptOpen`), Race details sets the
  ticket answer. The default payment line (`vlPayLater`) now points at this question.
- **Staff upload a receipt** (the owner, 2026-10-25, migration 20261025150000): the roster's ticket chip opens the receipt
  viewer in every state; Upload receipt / Replace receipt (`_vtStaffPick`, resized like the athlete's by `_vtStaffImg`)
  sends `staff_vl_receipt_put(id, img)`: the picture goes to `vl_receipts`, `vl_ticket 'buy'`, and the place is paid by
  transfer at once ('confirmed', staff looked at it) unless the desk was paid already ('desk', the payment stays). Also
  from Race details.
- **PDF with receipts** (`printVlReceipts`, in the part; the roster bar and the report builder): the builder's filters,
  sort, grouping and columns, one card per athlete with the details, payment, ticket answer and the receipt picture
  (`vl_receipts` read 20 at a time); a Doubles team is one framed block headed "Doubles team <code>", partners side by side.
- **Doubles read as one everywhere** (the owner, 2026-10-25): `_vlTeamOrder` (called from `buildQueueGroups` and Athletes
  and teams) moves a partner's row under the first one's whatever the sort, and `_vlDblCls` frames and tints a team's rows
  (`vl-dbl`, `-t`/`-b`, every other team `-alt`); the Race cell and the athletes table say "Doubles team" (`vlDblTeam`)
  with the code; the report's team heading and the Excel athletes sheet (a Doubles team column) say it too.

## Victory Lap 2nd Edition (2026-12-27, migration 20261228140000)

The user: "create a new session for the 2nd edition of victory lap ... theme it the same way and create a badge for it". Kamin
Sports' second race at the Jeddah Corniche Circuit, Saturday 2 January 2027 (their page gives one time, 4 PM). It is **the same
kind** (`ride_kind 'vlap'`), the same card, ticket, colours and machinery as the first; nothing of the first was copied.
- **The edition is a mark on the date**: `sessions.vl.ed` 2 (`_vlEdOf(session, id)`; `_vlEd(x)` reads it off a session, a booking
  or `{id}`; `VL_ED2_IDS` names `2027-01-02-vl` for a device that no longer holds the row). Race settings keep the mark when
  they save. A Victory Lap date made in the session form has no mark and is the first edition's: add `ed` by hand for a later one.
- **Its name** is the row's own `title` / `title_ar` ("Victory Lap 2nd Edition"), which `_evName` already reads.
- **Divisions**: Kamin Sports' 4K Sprint, 6K Open and 6K Elite ride on the entry's codes `so`, `op`, `el` (`VL_DIVS2`,
  `RACE_KIND.vlap2`, `_rk`), so `_vl_entry_guard` is unchanged. `so` reads "Sprint" (`vlDiv_sp`), the distances are 4 / 6 / 6
  (`VL_DIV_KM2`) and the stations their own, Wall Balls last (`VL_WORK2`). `_vlDivTxt(d, x)`, `_vlKmTxt(d, x)` and
  `_vlWorkTxt(d, g, x)` take the session or the booking; without one they answer as the first edition.
- **One time**: a date whose `_time` is one time says it alone, and its Details read `infoDtVl1` ("The event starts at ...").
  The session form keeps it as one time (`_esOneTime`): the second box may stay empty, and nothing writes an end nobody gave.
  Such a date is over with its day, not at its doors (`_endOr`, `_session_window`; the website's `sessionEnded`).
- **Badge** `victory_lap_2`: `BDG_GLYPH.lapring2` (the lap ring with a 2) on the same black and white medal, earned by a `done`
  row on a date with the mark, hidden until earned, popped once (`cq_bdg_vl2_`); `victory_lap` is now the unmarked dates' alone.
  `customer_race_news` gives the edition's own medal after the race (the migration rebuilds it and `customer_race_seen` from
  their live text). The session row: `supabase/checks/victory-lap-2-session-2027-01-02.sql`. `tests/victory-lap.spec.ts`.
- **Paid on the organiser's website** (the user, 2026-12-28, migration 20261228150000): a Victory Lap date whose settings hold an
  https link (`sessions.vl.pay_url`, `_vlPayUrl`, `_vlKamin`) asks for no ticket, transfer or receipt. Right after the booking
  `#vl-ticket-gate` is the last step (`_vkGateHtml`, step `kamin`): the link, "I have registered and paid" (`vl_ticket 'have'`) or
  "I'll do it later" (`'buy'`; the ticket keeps the step, `_vkTkHtml`). The row is `paid_ride` false with no price, and no price,
  "Free" or total of ours is said (`_sessFromPrice`, the review, the pay line `vkPay`); Race settings keep the link and save no
  price. **The members' discount code is in no file of this repository, no page and no session row**: `session_member_codes`
  (staff only) holds it and `customer_vl_code` answers it to a signed-in Community member alone (`_vkLoad`, `_vkCodeHtml`); a
  Victory Lap tag holder who is not a member gets none. The code's row is written by hand in the database. The pop-up's bank
  rows (`_vtBankHtml`) moved to the race part to keep app.js inside its budget; `_riderPartPaint` draws the pop-up again.
- **Teams** (the user, 2026-12-28: "find a way for teamfinding and group joining the same way as first edition") are the first
  edition's, unchanged: a starter's code, the partner joining with it, "Find me a partner" and staff pairing (`vl.pair` true).
  What differs is the last step, because Kamin Sports' Doubles form is ONE registration and payment for both: a Doubles place
  with a team says one of the two registers the team (`_vkCase` 'd': `vkSubDbl`, `vkDoneDbl`, `vkNeedDbl`), and one still to be
  paired ('p') is told to wait, with no link and no code (`vkPairFirst`). Each partner ticks their own place done.

## About this event and Details (2026-10-05)

The owner picked 1B, 2B, 3B: an "About this event" link under each event card on the picker and a "Details" link under
each date's time, both opening ONE sheet (`_infoPaint`, in `#bike-info-modal`): a short description, the live facts
(`_infoFacts`: who may book, price, when, where with its map, the distance or the ride groups, the places left - never
on a ride staff approve - and the breakfast stop) and a book button (`_infoBook`: the event, or that date).
- **Who sees them** (the owner: "only show the i buttons in community events for community members only"): public
  events and dates show them to everyone; members-only ones (`community` and `runher` cards, any date where
  `_isCommunity(s)&&!_openToAll(s)`) only to members (`_infoMember`: the members gate's own `community_member` answer,
  asked once per account, again a minute after a failed check; hidden until it answers).
- **The words**: `INFO_EV` / `INFO_DT` pair this page's key with the site's field (`experiences.events.*About`,
  `experiences.dates.about*` in site_content, edited in the staff Website editor, which builds its form from the
  website's schema). `_infoText`: staff's version for the language, else (English/Arabic) this page's own; any other
  language takes this page's translation while staff left the English as shipped, else staff's English. Date texts
  fill `{gather} {start} {end} {collect}` from the date (`_infoFill`). An event date says its own `sessions.description`.
- **A date's own line**: the session forms' Description box is there for every kind now (`ns-desc`, and `es-desc` on
  the edit form, saved only when changed); outside events it is an extra line under the words (`.ev-info-extra`).
- The links are siblings of the card buttons (`.lec-wrap`, `.sess-wrap`), never inside them. `tests/event-info.spec.ts`.

## DEFE 5KM Run (2026-10-18)
Defe's breast-cancer 5 km race at the Jeddah Corniche Circuit, Thu 22 Oct 2026 19:00 (kits at Jeddah Park, 21 Oct
16:00-22:00). `ride_kind 'defe5k'` (event_kind community, open_to_all false, free, no approval), session id suffix `-df`,
location JCC. It is a date INSIDE MicroMobility Experiences (`_evMatch` community takes it; no landing card of its own).
- Shares Run for Her's machinery through `_isRun(s)` (runher | defe5k): no bike, the runner step (`_runPanelHtml` /
  `_runNext`), Runner number, the run rating (`_rgRun`, ids `-rh`/`-df`), report Distance/Emergency/Membership columns,
  walk-in/group bans. Defe-only through `_isDefe(s)`: 5 km fixed (`S.regRunKm=5`, the DB sets run_km 5), no age rule, no
  share gate, and the runner step shows EVERY detail (`_runNeedsFor`: name, email, birth date filled in and editable;
  emergency contact as a card with Change, or fields when missing) - only what changed is saved.
- After booking (booked first: riders may follow the link and never come back) `_defeRegHtml` asks "Have you registered
  for the race?" on the booked page and the My Bookings ticket: Yes / No, No shows `DEFE_RACE_URL` (Defe’s registration, in.njuko.com).
  No also says the members' race code (`DEFE_RACE_CODE` MICRO50, 50% off for the first 50 members, 2026-10-18).
  `_defeRegSet` -> `customer_set_race_reg` -> `queue_entries.race_reg` yes|no. Staff: Bookings column + `_raceRegCell`,
  report column `rr` ("Registered for the race").
- Theme: `_defeSessCard` (date card), `body.defe5k` from the runner step on and on the booked page (`_syncDefeTheme`,
  `--go` berry), `_defeHeadHtml`, ticket `th-defe5k` with `assets/defe-logo.svg`. Wallet passes hidden (`_walletOk`).
- Badge `defe_5k` (glyph `defe`, colour `defe` in BDG_SPECIAL), earned by a done row on a defe5k session.
- Migration `20261018150000_defe_run` (race_reg, `customer_set_race_reg`, `_defe_run_guard` RUN_DETAILS /
  ONE_PER_SESSION, badge row). Session: `supabase/checks/defe-run-session-2026-10-22.sql`, run after the app is live.
  Tests: `tests/defe-run.spec.ts`.

## Riyadh Marathon Build Up Race - Jeddah (2026-12-24)
The user: "create a new session based and themed on this [the race's registration page] make sure as one of the steps to ask
the registrants if they signed through the link above or not and if not let them sign through it, open it only for community
members"; then "add a restaurant after the race feature the same one as in saturday social ride and make it eataly but don't
show it directly let staff show it manually", "add the location for race kit collection and time on friday 25 dec from 2 pm
until 10 pm", "create a badge for this run". Their picks: No on the step still books (asked again on every visit until Yes),
200 places, meet 5:30 AM.
The race (read from the organiser's page and Instagram, 2026-12-24): the Saudi Sports for All Federation's 10 km build-up race
ahead of the Riyadh Marathon 2027, Sat 26 Dec 2026 at Jeddah Promenade, waves 6:00 to 6:40 AM, cut-off 2 hours after the last
wave, 17 and over, free; the race pack at the Race Village there, Fri 25 Dec, 2 to 10 PM.
`ride_kind 'rm10k'` (event_kind community, open_to_all false, free, no approval, hide_queue), session id suffix `-rm`, location
'Jeddah Promenade' (`VENUE_KEY` -> `venueProm`; `_sessLoc` answers it while the row comes without its location). A date INSIDE
MicroMobility Experiences (`_evMatch` community), featured as it is made (FEAT_KINDS).
- On the home it has its own large card, under the survey's and above the T100 countdown (`_buLandHtml(s)`, `.bu-hero`; the user,
  2026-12-24: "feature the build up race under the survey"): the soonest date (`_buLandSess`), shown to members while it is
  featured (the Featured switch), shown and not over. That one date is said there alone: it leaves Coming up, the Experiences
  rows and For you (`_hxUpHtml`, `_hxRows` and `_featLand` take it as `bu`); a second race date stays in all three. Featured off:
  no card, and the date is back in Coming up and the rows. The button says Book, or Waitlist, only while the date takes
  bookings (a member under 17 is told on the tap, `_runAgeModal`); otherwise the date's state in a word (`_featStHtml`, the For
  you card's too: Booked, On the waitlist, Fully booked, when it opens; Few spots left beside Book), white on the red, never a
  filled pill. The booking window rides in the boot's settings read (`_bizPubBoot`), so the home knows it from the first view.
  The round "i" (`.hx-i`) opens Details (the bib and the kit, the way to register). The website has the same card on its Home and on
  its Experiences home (`components/rm10k/BuildUpHome.tsx`).
- On the runs' machinery through `_isRun(s)` (runher | defe5k | rm10k) and, with the Defe run, `_runAll(s)`: the runner step
  shows every detail filled in, one distance (`_runFixedKm`: 10, `BU_KM`; `_runKmOk` takes 10; the database sets run_km 10).
  Its own through `_isBu(s)`: 17 and over on race day (`BU_MIN_AGE`, `_buUnderAge`: the card, the runner step, the submit,
  `_runAgeModal(sess)` in its words; staff adds are staff's), a breakfast (KIND_TRAITS: it gathers and has one, as Run for
  Her), no share gate, no Wallet pass (`_walletOk`).
- **The race registration step** (`BU_STEP` 2.4, between the runner step and the T-shirt step or the review; `_regSteps`):
  `_buRegPanelHtml` asks "Have you registered for the race on its official page?", Yes / No (`S.regRaceReg`, `_buRegPick`);
  No shows `BU_RACE_URL` (the organiser's njuko page, without the tracking the link was shared with) and Continue goes on
  either way (`_buRegNext`; an answer is required, and `_buRegOk` sends a page that skipped the step back to it). Right after
  the booking `_buRegSave` writes the answer with `customer_set_race_reg` (queue_entries.race_reg; the booking call is the
  same for every kind) and lets a No through this visit's pop-up (`S._rrLater`); from the next visit the Defe run's pop-up
  asks until Yes (`_isRaceRegSess` takes the kind; `renderRaceGate` and `_defeRegHtml` say it in the race's words,
  `_buRegNoHtml`). Staff: the Bookings "Registered for the race" column and report column `rr`, as the Defe run's.
- **Bib and kit collection** (the user, 2026-12-25: "in the build up race booking card add bib collection point and time";
  the organisers say "race kit", and the bib comes in it): `_buBibHtml` says what (`buKitLabel`), when, with Today on the day
  itself, and where, from `buKitTxt` ("place · date · hours" in every language, the three parts `_buKitParts` splits). On the
  ticket and the runner step in `_buKitHtml` with a Map link to `BU_MAP_URL` and `buRaceTxt` (no Map on staff's Booking card,
  a picture), on the home's booking card (`.land-today-bib`) until it closes (`BU_KIT_END`), and in Details (`_infoFacts`:
  Distance, Bib and kit collection, Race, Race registration). `ann_rm10k` says it under a heading of its own. The date and the
  hours are the kind's words, as the Defe run's: a later race needs them and `BU_KIT_DAY` / `BU_KIT_END` changed.
- **Look** (the race's own: its orange and charcoal, the heat of its poster): tokens `--k-rmb*`, the runners' blur `--art2-rmb`
  over the heat (`--bu-heat`, red into orange into yellow) and, over a veil, **the race's real course** (the user, 2026-12-25:
  "put the exact route of the race instead of a random route"): traced from the organisers' map, `COURSE` in
  `scripts/session-themes-art.mjs`, written as `--rt-rmb` (along a band, north to the left) and `--rt-rmb-n` (north up, on the
  home's card at a phone's width). It is shown whole and never turned round for Arabic: `--bu-side` / `--bu-turn` turn the heat
  and the veils instead. `.ev-rm10k`, the band on its list row (the countdown posts since 2026-12-30; the course stays on the large card and the flow head), `body.bu-skin` from the runner step on and on the booked page (`_syncBuTheme`,
  `_buHeadHtml`), ticket `th-rm10k` with MicroMobility's mark (the organiser's logos are not used: none were given), the
  pop-up `bu-gate`. styles.css "RIYADH MARATHON BUILD UP RACE". Staff: mark `run`, short name `snBu`, the new-session
  picker (meet 05:30, start 06:00, 200 places, the race's map link), `wk_rm10k` / `ann_rm10k` (EN, AR).
- **Badge** `rm_buildup`: the finisher stamp `_bdgStamp` (the user's pick of six drawings, 2026-12-25: the race's name round an orange ring, 10K over FINISHER; before that a medal in `BDG_RACE`), earned by a
  `done` row on the race (the session's kind, else the id's `-rm`), hidden until earned, popped once (`BDG_CHEER`).
- The rider part is `ktri` (the race registration's home): `_buHeadHtml`, `_buKitHtml`, `_buRegPanelHtml`, `_buRegNoHtml`,
  `_buRegNext`, `_buRegSave`, skin `bu-skin`. The calendar feed (`functions/api/ics.js`) and member-hub (`INT_KIND` runs)
  know the kind; the Wallet functions do not (no pass is offered).
- Migration `20261224200000_riyadh_buildup_race` (run_km takes 10, the kind after 'defe5k' in twelve functions' lists,
  `booking_late`'s gathering list, `club_rides` leaves it out, `_rm10k_run_guard` RUN_AGE / RUN_DETAILS / ONE_PER_SESSION,
  badge row, push words). Session: `supabase/checks/riyadh-buildup-session-2026-12-26.sql`, run after the app is live.
  Tests: `tests/riyadh-buildup.spec.ts`.

## AlUla Trail Race Trip (2026-12-28, migration 20261228160000)
The user: "create me a new session for a alula trip to participate in alula trail race it's gonna only contain the villas the
members ae gonna sleep in the night of the race, check in 21 january and check out 23 january, theme it based on
[experiencealula.com] ... this is the registration website for the race put it as the last step"; then "close the session
don't open it until i do so". Their picks: a member books a place and staff assign the villa; villas for men and villas for
women, as two sessions; a fixed price by bank transfer, paid after the approval; community members, each booking approved;
the race's page as a link with a reminder until Yes; the booking asks the distance; a badge; the name "AlUla Trail Race
Trip"; the look B, "Sandstone", of four (canvas SjtUFeNaD5HmEZdCo57rNq).
The race (read from experiencealula.com, 2026-12-28): AlUla Trail Race, 21-22 January 2027, 100 km and 50 km (18+), 23 km
(16+, from Elephant Rock), 10 km and the 3 km Sunset Run (13+), a 1.6 km kids run (5-12, not offered here); its "Book now"
button holds no link of its own, so the race's page itself is the link (`AL_RACE_URL`, the /ar/ page in Arabic).
`ride_kind 'alula'` (event_kind community, open_to_all false, needs_approval TRUE, hide_queue, `gender_only` male or female),
id suffix `-al` (NC_ID). KIND_TRAITS: no bike, no breakfast, no gathering, one place per account (`_alula_entry_guard`
ONE_PER_SESSION), ownPrice. `_isAl(s)`, `_alRow(e)` (by the id). Featured as made (FEAT_KINDS), members only (HX_MEM).
- **A stay, not a time of day**: `session_date` is the check-in; the check-out is `bike_slots._out`, else `AL_NIGHTS` (2)
  nights later (`_alIn`, `_alOut`; the editor carries `_out`). `sessionTime` says "Check-in 21 Jan · Check-out 23 Jan"
  (`_alTimeTxt`), the home's Experiences card the two days (`_hxWhen`), and a booking is ahead until its check-out
  (`_bookingAhead`). The calendar feed and "Add to calendar" write the whole days, check-in to check-out (`calendar_feed` gives
  the check-out as `out` and keeps the booking until it, 20261230210000).
- **Men's villas, women's villas**: two dates, the pool sessions' rule (`SG_KINDS` takes the kind; `_gender_entry_guard`
  refuses the other gender, both dates show to everyone with their chip). `_alVillaWord(s)` names whose villas. Staff put
  each member in a villa by name: the row menu's Villa (`_alStEdit`, `staff_set_al_villa`, queue_entries.villa; the villas
  already given on the date are offered); the ticket says it, until then "Our team will assign your villa."
- **Step 2, the distance** (`_alPanelHtml`, S.regAlRace, `AL_RACES` with the race's age floors, or Not racing): saved right
  after the booking (`_alSave` -> `customer_set_al_race`, queue_entries.al_race). The step also says the stay, whose
  villas, the price and that the transfer comes after the approval.
- **Approved, then paid**: the Saturday ride's approval (pending until staff approve and Publish). A place approved and
  published (`_alOk`) shows the transfer on its ticket (`_vtTkHtml`, `_vtAsk`: `KTB_BANK`, MicroMobility's own account,
  the reference `_ktbRef` with AL in front, `alBuySub`); the receipt and staff's Confirm are the KAUST transport's
  (`customer_vl_ticket` refuses an alula row not yet approved; `vl_receipts`, `staff_vl_receipt`). Until the transfer is
  confirmed the code is held (`_arHold`) and the ticket does not say "confirmed"; a community ticket says no money, this
  one says its price (`_noMoney`). The transfer is our revenue (`_paidToOrg` false; `_mt_core`, `_report_snapshot_data`).
  A date is paid once its price is above 0 (the editor: `_alEd`, which also keeps the approval and the places).
- **The last step, the race's page**: the Build Up Race's pop-up and ticket line (`_isRaceRegSess` takes the kind,
  `customer_set_race_reg`): asked right after the booking and on every visit until Yes; No shows the way there
  (`_alRegNoHtml`). A member who is not racing (`_alNoRace`) is never asked. Staff: the "Registered for the race" column.
- **Look "Sandstone"**: tokens `--k-alu*`, the drawing `--art2-alu` (sandstone layers, a pale sun, Elephant Rock;
  `alu` in `scripts/session-themes-art.mjs`), the `--al-*` set and `body.alula-skin` from the distance step on
  (`_syncAlTheme`), ticket `th-alula` with MicroMobility's mark, the pop-up `al-gate`. styles.css "ALULA TRAIL RACE TRIP".
  AlUla's own faces (ProximaSera) and logo are not used: licensed, and none were given.
- **Staff**: the roster's Race cell (`_alStCell`: distance, villa, reference, receipt chip), mark `flag`, short name
  `snAl`. No entry in the new-session picker: the dates are made by SQL (copy one for a later trip); the editor sets the
  price, the places, the gender and the dates. No Wallet pass. Its announcement texts came on 2026-12-31 (`wk_alula`, `ann_alula`).
- **Badge** `alula_trip`: Elephant Rock under the sun (glyph `alula`) on its own medal, sand into clay into rock
  (`BDG_SPECIAL.alula`, `.sp-alula`), earned by a place checked in or finished on the trip, hidden until earned, popped
  once (`cq_bdg_alu_`).
- The rider part is `alula` (`_alPanelHtml`, `_alTkHtml`, `_alRegNoHtml`, `_alNext`, `_alSave`, skin `alula-skin`); the
  rider budget went 640 -> 643 for it.
- Migration `20261228160000_alula_trip` (the two columns, the three functions, 'alula' after 'paint' in seventeen
  functions' lists, the receipt functions, the revenue reads, the badge row, push words). Sessions:
  `supabase/checks/alula-trip-sessions-2027-01-21.sql`, both CLOSED with 20 places and no price until the user sets them
  and opens the dates. Tests: `tests/alula-trip.spec.ts`.

## Yoga (2026-11-12)
Hatha Yoga for Cyclists with Jassim Alsaady (a collaboration), Sat 21 Nov 2026 16:00-17:30 at SILKDEER, 15 places.
`ride_kind 'yoga'` (event_kind community, open_to_all false, free, no approval, hide_queue), session id suffix `-yg`
(NC_ID knows it). A date INSIDE MicroMobility Experiences (`_evMatch` community takes it). KIND_TRAITS: no bike, no
breakfast, no gathering (start and end, like the pool); activity waiver; one place per account (`_noGroupAdd`, and the
database's `_yoga_entry_guard` ONE_PER_SESSION). Walk-ins allowed. `_isYoga(s)`.
- Look "Sunset Hatha" (hatha = ha, the sun + tha, the moon; it ends just before the sun sets): `assets/yoga-mark.svg`
  (a sun setting on the horizon, a sage crescent moon), tokens `--yg-*` in styles.css (clay #B4532F actions and title,
  sage #6E8266, cream #FFFBF5, deep earth ink), Marcellus title. `_ygSessCard` (date card with `_ygScene`, the sun and
  three rings drawn in its far corner), `body.yoga-skin` from the review on and on the booked page (`_syncYgTheme`, also
  synced in showView and the tab switch), `_ygHeadHtml`, ticket `th-yoga` + `_ygKnowHtml` (Led by / Level / Bring; a free
  place says Free, `_ygFree`), Details facts in `_infoFacts` and the about text `infoDtYoga` / site key
  `experiences.dates.aboutYoga`. Staff: mark `lotus` (`_CU.lotus`), short name `snYoga`, chips `th-yoga`, row `rq-ev-yoga`,
  the new-session picker (15 places by default).
- Wallet: Apple pass `RIDES.yoga` (cream, clay labels), ENDS time, BRING Yoga mat, strip art `YOGA_IMAGES`
  (render-art.mjs `yoga`); Google pass knows the kind.
- Words that name the instructor (`ygWith`, `ygLeadV`) are the kind's, so a later yoga date with someone else needs them
  changed (or a per-session field).
- Migration `20261112120000_yoga_kind` (promo kind list, `_session_kind`, `_vol_sess_name`, `staff_record_waiver`
  activity, `_yoga_entry_guard`). Session: `supabase/checks/yoga-session-2026-11-21.sql`, run after the app is live.
  Tests: `tests/yoga-session.spec.ts`.

## KAUST Triathlon (2026-11-22)

ride_kind `ktri`, id suffix `-kt`, first date 2026-12-04-kt (Coastline Recreation's race at KAUST Urban Beach; the race is
entered and paid at `KTRI_REG_URL`, rec.coastline-fm.com). Featured (FEAT_KINDS) and shown to EVERY rider (`_infoShowSess`
lets it through like Victory Lap); only community members book (open_to_all false, the members gate in the database).
- A non-member's tap on the date card or the featured card goes to the registration website (`_ktGate` at the top of
  `selectSessCard` and `_featOpen`): `window.open` in the tap when the members answer is known, else after it; a refused tab
  shows `_ktOutModal` with the link. The Experiences list itself stays members only; non-members meet it on the event picker.
- Booking: step 2 is the race (`_ktPanelHtml`, `S.regTriRace`, KTRI_RACES); the race is written AFTER the booking with
  `customer_set_tri_race` (queue_entries.tri_race) so customer_create_booking is untouched. A failed write leaves it null and
  the ticket's box (`_ktKnowHtml`) asks for it.
- Then the Defe run's race gate, generalised (`_isRaceRegSess`): "Have you registered through the KAUST Triathlon registration
  website?" at once and on every visit until Yes (race_reg, customer_set_race_reg now takes ktri too).
- Look "Red Sea Dawn" (styles.css KAUST TRIATHLON, assets/ktri-mark.svg, `_ktScene`), ticket th-ktri, Apple pass KTRI_IMAGES
  + REPORT BY / RACE STARTS / YOUR RACE, Google pass and ics know the kind. Staff: Bookings "Race" column (`_qc.kt`, report
  col `kt`), the kind in the new session form (50 places), badge `kaust_triathlon` (staff give it, held only, BDG_RACE medal).
- DB: migration 20261122150000_kaust_triathlon; the session row is supabase/checks/kaust-triathlon-session-2026-12-04.sql,
  run only once the app is live. tests/kaust-triathlon.spec.ts.
- Visitor badge (2026-12-01, the user: "one for participants who finish the race and one for visitors"):
  `kaust_triathlon_visitor`, staff give it (visitors book nothing), held only; BDG_RACE `kaust_tri_vis` = the KAUST medal in
  teal on a sand ribbon. Migration 20261201120000_kaust_triathlon_visitor. Website mirrors it (Medal.tsx, ride-record.ts).
- Visitors and relay teams (2026-12-01, the user: "add an option for people to book as visitors, add staff a way to join relay
  team members and let anyone participating in a relay join his team members"; picks: visitors members only, free, no cap;
  team code like Victory Lap doubles; each teammate one or two legs, each leg once; visitor badge on check-in):
  - Visitor = `tri_race 'visitor'`, booked with type 'Own' so it takes no racer's place (every place count leaves Own out but on
    Petromin). The race step offers it to members only (`_ktVisOptHtml`, `_infoMember`); no bike, no "I will register" tick,
    no race-registration pop-up (`_pendingRaceReg`, `_defeRegHtml` skip `_ktVis`). customer_create_booking now stores
    `tri_race` with a KAUST booking; `_ktri_entry_guard` refuses a non-member's visitor place (NOT_MEMBER) or one with a bike.
  - Relay (`oly_team`/`spr_team`): `tri_team` 'KT-XXXX' + `tri_legs` ('swim', 'bike,run'...). Race step: Start a new team /
    Join a team (code read with `tri_team_peek`: no team, full, leg taken; the race follows the team's), legs `_ktLegsPick`
    (two at most, `_ktLegsToggle`); the bike is asked only for the bike leg (`_ktBikeAsk`). After booking `_ktTeamAfter` ->
    `customer_tri_team` (new/join/legs/leave). Ticket `_ktTeamTkHtml`: code + Copy, teammates' first names and legs
    (`customer_tri_teams`), "Still needed", Change legs, Leave, or the start/join form.
  - Staff: booking menu "Race and team" (`_ktStEdit`): race incl. Visitor, team of the date / New team / none, legs; writes the
    row directly, checking three at most and each leg once. The Race column shows Visitor, the team code, legs and teammates.
  - Badge `kaust_triathlon_visitor` computed in `_mrBadges` (visitor checked in or out), `gv` so staff's gift stays.
  - DB: migration 20261201170000_ktri_visitors_relay (applied staging + prod 2026-12-01).

## Tee Painting Workshop (2026-11-23)
The user: "create a session that is exclusively for community members and put it under micromobility experiences only as
featured, it is a micromobility t shirt coloring and painting", 130 SAR per person; first date Sat 28 Nov 2026 15:00-18:00 at
Red Mug Caffe (map in meet_url), 20 places. Their answers: title "Tee Painting Workshop" (Arabic ورشة الرسم على التيشيرت),
the way to pay "will be announced later", no T-shirt size question, first come first served, one place per account.
`ride_kind 'paint'` (event_kind community, open_to_all false, no approval, hide_queue), id suffix `-tp` (NC_ID knows it).
Members only (`_infoShowSess` does NOT let it through; the Experiences card's mark is a member's, as the farm's). Featured
as made (FEAT_KINDS) inside MicroMobility Experiences (`_evMatch` community). KIND_TRAITS: no bike, no breakfast, no
gathering (start and end, like yoga); activity waiver; one place per account (`_noGroupAdd`, the database's
`_paint_entry_guard` ONE_PER_SESSION). Walk-ins allowed. `_isPaint(s)`.
- **Several people on one booking, staff only (2026-11-28, "add a way to include multiple people under one booking in tee
  workshop but only staff can do that")**: the booking editor's Add participant takes people on a paint booking
  (`_deskParty(s)`, `_beNoGroup(s)` = `_noGroupAdd` less the desk party, used only by the editor). Each added person is a row
  on the holder's account and group at the seat price (`_evSeatPrice`, 130), no height asked. Riders still book one place
  (`_noGroupAdd` and `_maxRiders` unchanged); the database already lets staff past `_paint_entry_guard`. The walk-in form
  (which already took a party) now prices each place at the seat price too, as for events and races.
- **Price**: `paid_ride` true, `sessions.price` 130; `_evSeatPrice` prices it like an event's seat (review box, card foot,
  Details' Price, the booking row), `_fare_now` on the server (migration). The way to pay is told later, so nothing says how
  or where: the ticket's unpaid badge says Pending (as a race's), no `tkPayAmount` line, no Wallet-credit switch
  (the review's, `_cwAfterBook`, `_cwPaySlot`), the Apple pass has no Payment field. Staff mark places paid as on any paid booking. The new
  session form and the editor ask the price (`tpPerPerson`, 130 by default); the editor keeps paid_ride and the seats.
- Look "Paint Splash": `assets/paint-mark.svg` (a white tee with a red brush stroke and paint drops), tokens `--tp-*` in
  styles.css (red #C7362B title and actions, sunflower, teal, blue, navy ink, canvas #FFFDF7), Rubik 800 title.
  `_tpSessCard` (date card with `_tpScene`: splashes and a brush stroke in the far corner, the price in its foot),
  `body.paint-skin` from the review on and on the booked page (`_syncTpTheme`), `_tpHeadHtml`, ticket `th-paint` +
  `_tpKnowHtml` (Where / When / What), Details fact `tpWhatK`/`tpWhatV` and about text `infoDtPaint` / site key
  `experiences.dates.aboutPaint`, featured card `.feat-tp`. Staff: mark `brush` (`_CU.brush`, KIND_IC, SESS_MK_IC), short
  name `snPaint`, chips `th-paint`, row `rq-ev-paint`, the new-session picker (20 places, 15:00 / 18:00 when no earlier
  date of the kind, 130), Announcements type `paint` with `ann_paint` (EN and AR; the price written in the text).
- Wallet: Apple pass `RIDES.paint` (canvas, navy, red labels), ENDS time, strip `PAINT_IMAGES` (render-art.mjs `paint`);
  Google pass and the calendar feed know the kind (the venue's map from meet_url); push word `kind:paint`.
- Migration `20261123150000_tee_painting` (promo kind list, `_session_kind`, `_updates_key`, `_vol_sess_name`,
  `staff_record_waiver` activity, `booking_late`, `calendar_feed` featured kinds, `_fare_now`, `_paint_entry_guard`,
  push words). Session: `supabase/checks/tee-painting-session-2026-11-28.sql`, run after the app AND the migration are
  live. Tests: `tests/tee-painting.spec.ts`.
- **Badge (2026-11-24, "create a badge for it")**: `tee_painting`, the workshop's tee with a brush stroke and three paint
  drops cut out of it and a drop by its shoulder (glyph `tee`) on the workshop's own special medal, sunflower into red into
  navy (`BDG_SPECIAL.paint`, `.sp-paint`; the catalogue row says red, its colour check holding only the eight plain
  colours). Earned in `_mrBadges` by any row of the account checked in on a paint session, on site (active) or checked
  out (done): the session's `ride_kind`, else the id's `-tp`, as the farm night's. Shown only once held (`hide`,
  `BDG_HELD_ONLY`, `held_only` true), pops up once (`BDG_CHEER` `cq_bdg_tpw_`); staff can still give it by hand. Arabic
  name = the session's own title, ورشة الرسم على التيشيرت. Catalogue row: migration `20261124100000_tee_painting_badge`
  (sort 94). Tests: `tests/tee-painting.spec.ts`.

## KAUST Triathlon Transport (2026-12-02, migration 20261202160000)
The user: "add a new service to be reserved that allows community members to book a seat on the bus heading to kaust triathlon,
the meeting point is the same as saturday social ride the gathering time will be announced later add 2 types of services, one is
the bus heading to kaust for 100 sar the second is the van taking their bike to kaust for 50 sar, and if both together it costs
135 sar". Picks: bank transfer + proof, staff approve (as the Arena race); no place limit; featured AND offered inside the KAUST
Triathlon booking; round trip.
`ride_kind 'ktbus'` (event_kind community, open_to_all false, paid_ride true, price 0, no approval, hide_queue, 500 places),
id suffix `-kb` (NC_ID). `_isKtbus(s)`. KIND_TRAITS: no bike, no breakfast, no gathering pair, one place per account
(`_ktbus_entry_guard` ONE_PER_SESSION), editSeats. Featured (FEAT_KINDS), members only (lock mark via `_moMark`).
- **Options** `KTB_OPTS` (bus 100, van 50, both 120; short names Bus / Van / Bus + van). Step 2 `_ktbPanelHtml` (S.regKtbOpt);
  after the booking `_ktbSave` -> `customer_set_kt_trans(p_id,p_token,p_entry,p_opt)` (queue_entries.kt_trans); the server prices
  the row from the option (`_kt_trans_price`, trigger `trg_enforce_booking_price_kb`, `_fare_now`). `_evSeatPrice(s,e)` reads the
  option (the booking's, or the step's). No promo box, no Wallet credit, no lockers, no Apple pass (`_walletOk`).
- **Where and when**: the Saturday ride's meeting point (`_ownMapUrl` falls back to `_wcMeetUrl()`; `_venueName` = Meeting
  point); the gathering time is To be announced while `bike_slots._tba` is on (`_ktbTba`, `_ktbTimeTxt`, sessionTime); staff
  untick "Gathering time to be announced" in the editor / new form (`_ktbTbaSwitch`) and set the time. Round trip to KAUST Urban Beach.
- **Paying**: the Arena race's transfer flow: `_vtAsk` opens on the bank details at once (`KTB_BANK`, Alinma, MicroMobility's own
  account) with the reference `_ktbRef` (KBXXXXXX from the booking id: no hyphen since 2026-12-03, a bank's transfer note refuses one), `customer_vl_ticket` / `vl_receipts` / `staff_vl_receipt`
  take ktbus rows; `_arHold` holds the number and QR while unpaid. Staff Confirm = paid, pay_method transfer, which is OUR money
  (`_paidToOrg` false on ktbus; `_mnySplit` puts it in a `transfer` share, never drawer cash or card; `_mt_core` patched).
- **Ticket** `_ktbTkHtml` (option with "To change, cancel and book again", departure, map, round trip, the gate box, then `_vtTkHtml`).
  The KAUST Triathlon ticket and booked page show `_ktbOfferHtml` ("Need a ride to KAUST?") while the account holds no live ktbus place.
- Look: the KAUST Triathlon's (`ktri-skin` via `_ktOn`, `_ktbSessCard` with kt classes, featured `.feat-kt`, tickets `th-ktri`).
- **Staff**: Bookings' Race column becomes Transport (`_ktbStCell`: option, reference, `_vtStaffChip`), `_ktbSumHtml` "Bus seats N ·
  Bikes on van N", row menu Transport (`_ktbStEdit`, writes kt_trans; the server reprices unless paid), new-session kind
  (`_on_renderSessions_kb`: 500 places, 05:00, TBA on). Desk adds work as for any kind; set the option from the row menu.
- **The bus leaves Thursday 3 Dec 2026 at 5 PM** (the user, 2026-12-02: "put that the bus moves at 5 p.m. thursday 3 december"):
  session 2026-12-03-kb, `_time` "17:00 - 17:00", `_tba` false. For ktbus the first time of `_time` is the departure:
  sessionTime says "Bus leaves 5 PM" (`ktbGatherK`), the ticket / step / Details row "Bus leaves: 5 PM · Thursday 3 Dec"
  (`_ktbWhen`); `_tba` on says "Bus departure time to be announced". The return is "and back", no time. The KAUST Triathlon's
  "Need a ride to KAUST?" card (`_ktbOfferHtml`) finds the open ktbus session by kind (`_ktbSess`) while it has not left
  (`_ktbAhead`, KSA) and shows to Community members only (`_infoMember`); the kind itself stays members only.
- **KAUST gate access** (the user, 2026-12-02; migration 20261202230000_ktbus_two_sessions): the review (last step) asks a required
  Yes / No "Do you have KAUST gate access?" (`_ktbGateStepHtml`, S.regKtbGate); No shows the booking link at once
  (`KTB_GATE_URL`, `_ktbGateLinkHtml`) and does not block. Sent with the booking (`p_gate`) and changed from the ticket with `customer_set_kt_gate(p_id,p_token,p_entry,
  p_yes)` (queue_entries.kt_gate on both rows of a pair, row field `ktGate`). The ticket shows the box with the link and "I have it now" until the answer
  is Yes (`_ktbGateTkHtml`); staff's Transport cell says "Gate: Yes / No / —" (`_ktbGateSt`).
- **Two sessions, a bus and a bike van, 15 places each** (the user, 2026-12-02 evening: "the bus can hold 15 and van can hold 15,
  add them as sessions in the staff panel and allow admins to modify on them and add manually and do as they can do in other
  sessions"; migration 20261202230000_ktbus_two_sessions, which supersedes the single-session bus cap of 20261202190000 and
  the option change of customer_set_kt_trans, now NO_CHANGE). Both ride_kind ktbus, told apart by `bike_slots._veh` ('bus' |
  'van'; `_ktbVeh`, `_ktbVan`, `_ktbPairSess` = the same day's other one); ids -kb / -kv; each its own capacity, run by staff
  like any session (the new-session form asks Bus / Bike van, `_ktbVehSet`, S.newSessVeh; the editor keeps `_veh`). Riders
  see the bus session alone (`_evMatch` community and `_featLand` leave the van out; its card is named for the service).
  - Booking: one call `customer_book_kt_trans(p_id,p_token,p_bus,p_van,p_opt,p_gate,p_waiver,p_bike)` from `_ktbBook` (it
    replaces customer_create_booking for the kind, `_submitReg`): bus -> a bus row, van -> a van row, both -> one each linked
    by `kt_pair` (bus row 120, van row 0; `_ktbRowPrice` = the server's `_kt_row_price`). Full is `kt_trans_full(p_bus,p_van)`
    -> {bus, van} (`_ktbFullLoad`, `_ktbOff`: a full bus greys Bus seat and Bus + van, a full van Van and Bus + van; never a
    count); BUS_FULL / VAN_FULL from the server send the rider back to the options. One transport booking per account.
  - Whose bike goes on the van (the user: "when choosing the van make sure to ask the customer if he owns a bike or was it
    rented from micromobility"): own / rented, asked for van and both (`_ktbBikeStepHtml`, S.regKtbBike, `kt_bike`,
    BIKE_REQUIRED); the ticket's "Your bike" line and staff's cell say it.
  - A pair moves together (`_kt_pair_follow`): the bus row paid marks the van row paid at 0; either cancelled cancels the
    other. The van row's ticket says it is paid with the bus seat (`ktbPairNote`); staff's cell marks "with van" / "with bus"
    and shows no receipt chip on it. No change of option after booking ("To change, cancel and book again").
  - The booked page shows both tickets of a pair (`_mdtDone` does not fold ktbus dates into the multi-date summary).
  - Staff summary `_ktbSumHtml`: "Bus: N of 15 · Bike van: N of 15" from each session's own places.
  - **Driver and bus documents** (the user, 2026-12-02 night: "show these for people reserving the bus"; migration
    20261202235000_ktbus_bus_docs). PERSONAL DATA, the repos are public: the pictures live only in `kt_bus_docs` (RLS, no
    policies, functions only), never in the repo, assets, tests (specs use a generated 1 px PNG) or the device's cache.
    Staff upload / view / delete them in the bus session's editor (`_ktbDocsStaffHtml`: staff_kt_bus_docs,
    staff_kt_bus_docs_put, staff_kt_bus_docs_del; labels are keys 'reg' / 'driver'). A rider with a live bus seat (bus or
    both) sees the "KAUST gate pass" box (apply through the hotel with your details and the driver's) and the pictures on
    the ticket and booked page (`_ktbDocsHtml`, customer_kt_bus_docs, memory only, `_photoZoom` to view). Deleted two days
    after the session (`_kt_bus_docs_purge`, cron mm-kt-bus-docs).
  - Sessions: `supabase/checks/ktri-transport-sessions-2026-12-03.sql` (2026-12-03-kb and -kv, 15 each, 17:00, _tba false).

## Wednesday Community Ride (2026-11-25)
The user: "create a new session called Wednesday Community Ride, a hybrid between Petromin Wednesday and Saturday Social
Ride, starting point is the same as the Saturday social ride but bikes are not complimentary, it is paid the same way
Petromin sessions are, community exclusive event, put it under MicroMobility Experiences but don't feature it, no specific
distance or route, it starts at 7:00 PM, meeting at 6:30 PM". Their answers: every Wednesday from 2026-11-25, first come
first served, the standard fare (no 50 SAR employee fare), no place limit for now, no ride groups / distance / route, Arabic
name جولة الأربعاء المجتمعية, no badge.
`ride_kind 'wed'` (event_kind community, open_to_all false, paid_ride true, sessions.price null, no approval, hide_queue),
id suffix `-wc`. `_isWed(s)`. A bike ride: KIND_TRAITS `wed:{breakfast:false}` (bike yes, gathering yes). A date inside
MicroMobility Experiences (`_evMatch` community), NOT in FEAT_KINDS (staff can still switch `_feat` on a date); members only
(`_infoShowSess` does not let it through; its Experiences mark is a member's, as the farm's and the tee painting's).
- **Times**: as the Saturday ride, `_time` is "meet up - start" ("18:30 - 19:00"): `sessionTime` says "Gathering 6:30 PM ·
  Start 7 PM" (commGatherShort / commStartShort), the pass GATHERING TIME / RIDE STARTS, the feed and the hub card the same,
  `booking_late` counts from the meet-up. The house words stay Gathering / Start (not "Meeting"), so every surface agrees.
- **Where**: the Saturday ride's meeting point: `_meetsAt` takes it, so `_venueName` says "Meeting point" (meetPointLbl) and
  the ticket's button and Details' Map open `meet_url` (the Saturday rows' https://maps.app.goo.gl/pdcMn1mGcCdabia7A?g_st=ic,
  WC_MEET_URL; the new-session form fills it from the latest Saturday ride's, `_wcMeetUrl`). No route: `_rideRoute` answers
  null (it drew the circuit for a bike ride with no location), the forms show no Route picker and no distance (`_rideKmField`,
  `_rgKmSlot`); `_hasRideGroups` stays Saturday's.
- **Money**: paid like a Petromin night's website booker: the ride_prices fare per type (57.5 Hybrid / Mountain / Kids, 75
  Road), own bike free, no carbon (`_noCarbon`), pay at the desk (the ticket's booth line, the pass's Payment). No Wallet
  credit switch, as on Petromin (`_cwReviewSlot`, `_cwPaySlot`, `_cwAfterBook`). Referral codes stay JCC / Petromin
  (`_ref_code_guard` not extended). Server: `_fare_now` → `_booking_fare(entry,'wed',type)` finds no registration of source
  'wed', so ride_prices; nothing keys a price on the kind.
- **Places**: no limit = 500 places (WC_SPOTS, capacity and spots; the seats form, `_nsSeats` / `_editSeats`). Riders are
  never told a count (`_wcNoCount`: the card never says "N left", Details' Places says Available, or Waitlist when full).
  Own bikes take no place (only Petromin's do). A party of two per account (`_isGroupRide` takes it; the server's
  `_group_ride_cap` group_ride_max). Walk-ins and Add rider allowed. The ride waiver.
- **Look**: no theme of its own: the Saturday ride's (`.ev-wed` shares `.ev-saturday`'s tokens and art, KIND_ART; ticket
  `th-saturday`, `_tkTheme`). Staff: short name `snWed` (Wednesday), mark `bike` (KIND_IC, SESS_MK_IC), row `rq-ev-comm`,
  chips `ev-wed`; the new-session picker (meet 18:30, start 19:00, 500 places, the Saturday map, the hint
  `sessEventWedHint`); the editor keeps paid_ride, no approval, the places. Announcements type `wed`: `wk_wed` and `ann_wed`
  (EN, AR; the booking link before the map).
- Wallet: Apple pass `RIDES.wed` (the Experiences white, the Saturday strip, `GATHERS.wed`); Google pass and the calendar
  feed (FEED_WORDS.wed = evWedName in the eleven languages, a gathering kind meeting at its link) know the kind; member-hub
  `INT_KIND.wed` = saturday.
- Migration `20261125170000_wednesday_community_ride` (promo kind list, `_session_kind`, `_vol_sess_name`, `booking_late`,
  `calendar_feed`, push words `kind:wed`). Sessions: `supabase/checks/wednesday-community-ride-sessions.sql` (every Wednesday
  2026-11-25 to 2027-02-24), run after the app AND the migration are live; read-only check
  `supabase/checks/wednesday-community-ride-check.sql`. Tests: `tests/wednesday-ride.spec.ts`.

## Friday Ride and the Friday Ride tag (2026-12-06, migration 20261206230000)
The user: "create a new friday ride under micromobility experiences only make it visible for accounts that hold the new
Friday badge i want you to create, i will give you more details later". Their picks: name Friday Ride (جولة الجمعة), a
bike and the word FRI outlined in coral #c2410c, staff give it by hand, staff-only; seen by accounts that hold the tag AND
are community members ("both"). The ride's own details are owed.
- **The tag** `tag_friday` (slug `friday`, locked, never auto-granted, staff-only): a `PRO_TAGS` row (`k` fri, `sf`
  `sfFri`, `am` `amFri`, `rk` `proFri`, `acct`, `nt`, `np`, `wd:'FRI'` with `_PRO_SVG.fri`, a bike) shown where Doctor /
  PIF / Banker show. Outlined: `.fri-mk` and the chip are white with the mark and a 1px inset edge in coral
  (`TAG_BRANDS.friday` `fill:'#fff'`; `.am-chip.tag-brand:has(.tag-svg-fri)`), white on the dark theme too; band `.fri-row`.
  Words `friLabel` in eleven languages.
- **The ride** `ride_kind 'fri'`, id suffix `-fr`, `_isFri(s)`, `TAG_FRIDAY`. Until its details come it is the Wednesday
  Community Ride in everything (see that section: paid at the desk, FCFS, party of two, no groups / distance / route,
  gathers at the Saturday ride's point, 500 places never counted out, Saturday look, ticket th-saturday, short name
  `snFri` Friday, bike mark); the new-session form starts at 05:30 / 06:00 (gather 5:30 AM, start 6:00 AM), meets at `FRI_MEET_URL` and rides `FRI_KM` 60 km (its distance field is shown, unlike the Wednesday ride; the user, 2026-12-07). Not in FEAT_KINDS. Words `evFriName`,
  `snFri`, `infoDtFri`, `sessEventFriHint`; pass `RIDES.fri`, Google pass, ICS `FEED_WORDS.fri`, hub `INT_KIND.fri`.
- **Who sees it.** `addSession` and the editor (`_ce`) save every fri row with `required_tag_id = TAG_FRIDAY` and
  `open_to_all false` (every other kind still writes null). Server: the table's RLS hides tag-gated rows from all but
  staff; `list_sessions` sends a fri row only to a holder who is `_member_active` (or someone booked on it);
  `customer_create_booking` / `customer_booking_update` refuse a non-holder (SESSION_CLOSED) and `_community_booking_gate`
  a non-member; `calendar_feed` club events check the tag; `rider_sessions` and `volunteer_opportunities` (anon lists)
  never name a `required_tag_id` session; the anon `queue_public` view leaves out fri rows (so no ids or counts leak).
  Client: `_evMatch(s,'community')` drops a fri row for a non-member (not on the staff view), `_commMarks` shows its
  mark to members only. **Never in the announcements** (`_annWeekSess` drops it: a WhatsApp message goes to a group, not
  only to holders; no `ann_fri` / `wk_fri`), and the invite (`_ivtListHtml`) offers it only for a tag holder.
  Not closed (staff-made, venue-side): the collection-area TV (`screen_feed`) lists every session of the day,
  `volunteer_me`'s open_count and `hub_feed`'s volunteer id would count / name a fri session if staff open volunteering on it.
- Migration `20261206230000_friday_ride` (tag row, promo kind list, `_session_kind`, `_vol_sess_name`, `booking_late`,
  `calendar_feed`, `list_sessions`, `rider_sessions`, `volunteer_opportunities`, `queue_public`, push words `kind:fri`).
  Read-only check `supabase/checks/friday-ride-check.sql`. No sessions are made. Tests: `tests/friday-ride.spec.ts`.

## Farm House Night (2026-11-13)
The Farmhouse Night (title_ar ليلة فارم هاوس; first named Nawar Farm House Night, renamed by the user
2026-11-13 to The Little Farmhouse Night, then 2026-11-14 "remove little from the name of the farmhouse"), Thu 19 Nov 2026 at Farmhouse, Dhahban (map link in meet_url, the name in meet_name / meet_name_ar): arrival from 16:30, dinner 20:30. The user: approval like the Saturday Social Ride, inside MicroMobility
Experiences and not public, every member brings family members on their own booking, themed from the venue's Instagram
(@thefarmhouse.jed).
`ride_kind 'farm'` (event_kind community, open_to_all false, free, needs_approval TRUE, hide_queue), id suffix `-fh` (NC_ID
knows it). KIND_TRAITS: no bike, no breakfast, but it GATHERS: `_time` is "arrival - dinner" (`sessionTime` says
"Arrival 4:30 PM · Dinner 8:30 PM"; `{gather}` / `{start}` in `infoDtFarm`). `_isFarm(s)`. Featured by default (FEAT_KINDS).
- **Family**: `_partyRide` takes farm, so the riders step asks how many (`fhPeople`) and a name each (`fhYou`, then
  `fhFam`); `_maxRiders` = FARM_SEAT_MAX (4: the account holder and three with them, the user 2026-11-13; not a setting, an
  event keeps event_seat_max) less what the account holds. The
  ticket keeps Edit (approval rides otherwise have none) so a member adds or drops family later. Each family member is
  their own queue_entries row (approval pending) sharing the booking's group_id.
- **Approval**: the Saturday ride's (Approve, Approve all, Publish, hidden numbers); parties never fold on an approval
  roster. A party's menu adds `✓ Approve (N)` (`_apprPartyIds`, `approveParty`): every place still waiting on a
  decision, guarded as Approve all is. Staff party rows count people, not bikes, on any bike-free session.
- **Look "Harvest Supper"** (from the venue's profile picture: rust ground, peach lettering, a fanned turkey tail):
  logo `assets/farm-logo.jpg` (the account's own Instagram picture, 150 px, the largest Instagram serves; shown round
  with a peach edge: `_fhMarkImg`, TK_MARK.farm; the user 2026-11-13: "the logo ... the same of the insta account"), tokens `--fh-*` (rust #8A3F27, ember,
  maroon, peach #F3C7A9, cream #FBF3EA), title in Rubik 800. `_fhSessCard` (rust tile, `_fhScene` feathers in its far
  corner, never a count of places), `body.farm-skin` from the family step on (`_syncFhTheme`), `_fhHeadHtml`, ticket
  `th-farm` (cream and rust), featured card `.feat-fh`. Staff: mark `barn` (`_CU.barn`), short `snFarm`, chips `th-farm`,
  row `rq-ev-farm`, new-session picker (Arrival / Dinner labels, 16:30 / 20:30, 60 places), no walk-ins.
- Community tab card (member-hub.js `_hubTimes`): Arrival and Dinner. Calendar feed (functions/api/ics.js): its name,
  a gathering kind (ends two hours after dinner), the farm's map link. Apple pass `RIDES.farm` (cream, rust labels),
  ARRIVAL / DINNER; Google pass knows the kind.
- Migration `20261114130000_farm_kind` (promo kind list, `_session_kind`, `_vol_sess_name`, `staff_record_waiver`
  activity, `_updates_key`, `_solo_ride_cap` leaves farm alone, `_group_ride_cap` caps it at event_seat_max, push words);
  `20261114150000_farm_cap_four` (`_group_ride_cap` caps it at 4, an event keeps event_seat_max).
  Session: `supabase/checks/farm-night-2026-11-19.sql`, run after the app is live. Tests: `tests/farm-night.spec.ts`.
- **Waivers (2026-11-13, "update all waivers especially the nawar farm house session")**: ride, swim and activity bodies end
  with the sentence for everyone on a booking (the booker accepts for each, may do so, is the parent/guardian of every
  child or has the guardian's permission, supervises them): versions `2026-11-v4`, `swim-2026-11-v4`, `activity-2026-11-v4`.
  The farm night has its own, `farm-2026-11-v1` (`_waiverKind` 'farm', `fhWaiverTitle/Body/Agree`: the farm, its animals,
  food and allergies, damage, the family). Migration `20261114160000_waivers_for_everyone` (`_waiver_min`, `_waiver_outdated`
  farm prefix, `staff_record_waiver`, `_farm_waiver_guard`) runs only after this app AND the website's waivers and forms
  are live. Blood donation agreements unchanged.
- **Staff**: walk-ins allowed on the farm night; the booking editor's Add riders works on it (the save's solo rule skips
  farm; an added family member takes the booking's own approval, pending until approved).
- **Instagram**: `bike_slots._ig` (handle, `IG_HANDLE`, `_igClean`), `_sessIg` / `_sessIgLink`: a row on Details and a link
  on both tickets; the session editor's Instagram box (`es-ig`, `S.editSessIg`) keeps or changes it (the editor rebuilds
  slots, so it must be carried there). The first night carries @thefarmhouse.jed.
- **Badge (2026-11-14, "create a badge for attending the farmhouse night")**: `farmhouse_night`, a barn under a crescent
  moon (glyph `barn`) on the night's own special medal, peach into ember into maroon (`BDG_SPECIAL.farm`, `.sp-farm`;
  the catalogue row says orange, its colour check holding only the eight plain colours). Earned in `_mrBadges` by any row
  of the account checked in on a farm night, on site (active) or checked out (done): the session's `ride_kind`, else the
  id's `-fh` (a night over is not always in the device's sessions). The member who booked holds it; family on the booking
  are names, not accounts. Shown only once held (`hide`, `BDG_HELD_ONLY`, `held_only` true), pops up once (`BDG_CHEER`
  `cq_bdg_fhn_`). Arabic name = the night's own title, ليلة فارم هاوس. Catalogue row: migration
  `20261114200000_farmhouse_night_badge`. Website: mm-platform `lib/ride-record.ts`, its words server-side in
  `content/farm-words.ts` as the rest of the farm's.
- **micromobility.sa/farmhouse (2026-11-15, migration `20261115210000_farmhouse_page`)**. The user: "create a webpage for
  booking the farmhouse session ... ask if they have an account or not ... only allow reservations through a code ... as i
  am willing to close the session and only accept bookings through the webpage". Their answers: anyone with the code
  books (no Community tag); still waits for approval; closing the session stops the APP only, the page books the closed
  night until its capacity is full; the code has no limit of its own; a ticket made before drops family, never adds.
  - Page: mm-platform `forms/farmhouse` (a fork of `forms/saturday`: code first, "Do you have a MicroMobility account?",
    sign in or create one, missing details, people, the farm waiver, sent, then the app signed in at My Bookings).
  - Database: `farm_codes` (staff only; the code is written by hand on each database and is NEVER in this public repo or
    a page's code), `farm_night(code[,id,token])` (state open/full/over, never a count; `held` names when signed in),
    `farm_book(id,token,night,code,family,waiver)` (the holder unless already booked, plus up to three family names;
    four per account; the night's capacity counted here, as an approval ride has no capacity guard; every refusal a row:
    throttled/signin/code/session/waiver/input/name/fix/nothing/cap/full/room), wrong codes metered (`_ip_gate`
    'farmcode', 30 in 10 minutes). `customer_create_booking` takes a CLOSED night only under `mm.farmcode`
    (`_farm_code_on`), and `_community_booking_gate` lets that booking in with no tag (both patched in place from their
    live text). A night marked Full, no waitlist, called off or ended stops the page too.
  - App: `queue_entries.farm_code` reads as a ride code (`rideCode`: chip, Ride code column, CSV). `?handoff=farmhouse`
    comes back to `/farmhouse`. The farm ticket's Edit is `_fhDropOpen`: who is on the booking (`_fhPartyRows`), the
    holder marked You (`_fhHolderId`), each family member taken off one at a time (`_fhDrop`, customer_booking_update
    cancel, which a closed night allows); no add, no number; no Edit when the holder is alone. An approval ride never
    enters the Reserve tab's modify mode (it would show the hidden numbers), so Edit no longer opens the booking flow.

## Saudi Arabia T100 race registration (`t100r`)

- **Lettering (2026-12-09, the user: "use the t100 fonts and styles in all related designs"):** T100 sets names in
  Transducer Extended and text in Aktiv Grotesk, both Adobe Fonts licensed to T100 alone, so neither is in this (public)
  repo. Archivo (OFL, `fonts/Archivo-var-latin*.woff2`, one variable file with a width axis) stands in: `--t1-ff`, the
  wide cut (`font-stretch:125%`), upright, capitals, `-.03em` for every T100 name; plain width for text, labels and
  buttons; corners of `--r-sm`. The rider pages' sentence-case rule weighs as an id, so the T100 capitals are restated
  under `:is(#cu,*)`. Arabic and Urdu keep their own faces. The countdown's pop-up names the bikes with no price.
- **Relay teams (2026-12-10, the user: "add a way to make relay teams group with each other in our website"):** the KAUST **Staff on a race date** (2026-12-10): the walk-in form (`_wiKtHtml`, `S._wiKt`) asks the race, and on a relay the team (one there or a new one) and the legs; the bike is asked only of someone who rides (`_ktBikeFor`, `_wiBikeOn`: the kind is `bike:false`, yet a racer's Own or rented type is kept by `entryToDB`), from `_ktTypes()` and Own. A party gets the race on every rider, the team and legs on the first. The Race and team tool (`_ktStEdit`) also sets the bike type and height, and drops the bike (`None`) off the bike. `_noCarbon` lets Road Carbon through on `t100r`. The session report's Race column carries the team and legs.
  Triathlon's relay teams, opened to `t100_relay` and `sprint_relay` (`_ktIsTeam` reads `_t1Rel`): the race step's Start
  a team / Join with a code and the legs (`_ktTeamHtml`), the ticket's team box (`_ktTeamTkHtml` in `_t1KnowHtml`), staff's
  "Race and team". The bike is asked of the teammate who takes the bike leg, so the relay's "No bike needed" option is gone.
  Codes stay `KT-XXXX`. DB: 20261210150000_t100_relay_teams patches customer_tri_team, tri_team_peek, customer_tri_teams.
- **No prices for riders (2026-12-10, the user: "hide the bike rental prices from the registration tell them that prices
  and payment are going to be announced later"):** the bike step, the review line, the ticket, Details and the pop-up name
  the bikes with no price and say `t1BikeV`. Staff's `t100.prices` stay saved (Sessions > T100 race) for when they are announced;
  showing them again means restoring `_t1Price` in `_ktBikeHtml`, `_ktBikeTxt` and `_infoFacts`.
- **Logo and cut (2026-12-09, the user: "use this logo instead of the one you made up ... make it more themed like
  t100"):** T100's own logo, from the file the user gave: `assets/t100-logo.svg` is the whole lockup (white, with TRIATHLON
  WORLD TOUR; the timer and the pop-up's head, `_t1LogoImg`), `assets/t100-mark.svg` the T100 alone (`_t1MarkHtml`, a
  mask in the text's colour; the ticket; an `<image>` on the T100 medal, T50/T25 keep lettering). Files, not a string in
  app.js (the customer half's size budget; CI measures about 2 KB over a local build). Never redraw it.
  The logo's forward slant is taken by the timer's cells, the buttons and the headings' bars (`--t1-cut`, a clip-path).

The user, 2026-12-09. The T100 Triathlon World Tour's Jeddah race, 23-24 April 2027 (moved a week from 16-17 April; the
user, 2026-12-24: "now it's on 23 april 24 april"). Ride kind `t100r` (id suffix `-t1`),
`event_kind` community, `open_to_all` false, no `required_tag_id`. Migration `20261210120000_t100_race`; spec
`tests/t100-race.spec.ts`.

- **A sibling of the KAUST Triathlon.** `_isKtri(s)` answers yes to both kinds, so the race step, the bike question, the
  race stored on the booking (`tri_race`), the race-registration pop-up (`race_reg`) and staff's Race column and editor
  are shared. `_isKaust(s)` and `_isT1(s)` tell them apart where they differ. `_ktRaces(s)` gives the date's own races:
  `T1_RACES` is `t100`, `t100_relay`, `sprint`, `sprint_relay`, `run5k`, `run1k`, as the T100 page describes them. No
  start time or fee is published, so none is shown (a tuple's empty start hides the line). No visitor. A run asks for
  no bike; a relay's teammates group by a team code (below).
- **Who registers.** A community member OR a holder of the T100 tag (`tag_t100`, locked, staff give it; `PRO_TAGS` row
  `t1t`). `_t1Gate()` asks `t100_member` afresh at every way in (`_ktGate`, `_sessGate`); the database decides
  (`_community_booking_gate` lets `_t100_holder` onto a `t100r` date). A holder who is not a member is let into
  Experiences for that date alone (`S._evPass`, `_evOpenOnly`). Everyone sees the date and its Details.
- **The switch.** Nothing shows to a rider until an admin turns it on: Sessions > T100 race (`_t1SwOpen`), which also
  sets the moment the timer counts to and this race's bike prices. `site_content` keys `t100.on`, `t100.at`,
  `t100.prices`, read with the public settings (`_bizPubBoot`, `_t1PubSet`, cached in `cq_biz_pub`). Off: no timer, no
  card, the date left out of Experiences (`_evMatch`), `_t1Gate` false, and the database refuses a rider's own booking
  (`T100_OFF`, `_ktri_entry_guard`). Staff always see the date.
- **The home page.** `_t1LandHtml` comes under the greeting in `#land-events` (the user, 2026-12-11: "return good
  evening to be at the top of the page as it used to be"), after a survey still to answer and the Build Up Race's card
  (2026-12-24): the timer (`_t1CdHtml`, ticked each second by `_t1Tick` while
  it is on the page) and the card. The whole card is in the logo's wide lettering (Archivo 125%), and the timer sizes
  from its own width (`cqi`): the days cell is the widest (three digits), the number leans right and the label left
  along the cell's slant, so nothing is cut. A tap opens `_t1Info` (the races, the course, the bikes and prices, the code, T100's
  refund rule); Register goes through `_featOpen`. The date has no Featured card of its own (`_featLand` skips it).
- **Bikes.** Rented at the circuit's prices or staff's own for this race (`_t1Price`), or the rider's own. The booking's
  price stays 0; payment and collection are told later (the user's pick). Road Carbon says "subject to availability"
  in a pop-up, under the type and on the ticket (`ktCbMsg`).
- **After the booking.** The pop-up (`renderRaceGate`, `.t1-gate`) shows the code `MICROMOBILITY15` first, then the
  way to T100's registration (`T1_REG_URL`), then "Have you registered?". No lets the rider through with Done for
  that visit, as on the Defe run. The ticket keeps the code and the link (`_t1KnowHtml`, `_t1RegBox`). No Wallet pass.
- **The look.** T100's own colours read from its site: navy `#02162d`, aqua `#00ffca`, cyan `#00ffff`. The name is set
  in the page's type (T100's typeface is licensed, its logo file is not ours); the row of fine lines (`_t1LinesSvg`)
  is our drawing of the identity's heart-rate graphic. `body.t100-skin` from the race step on, `th-t100r` on the
  ticket and staff chips; the `--kt-*` colours are set again wherever the T100 race shows.
- **Announcements.** `wk_t100r` and `ann_t100r` (English and Arabic).
- **Badges.** The T100 / T50 / T25 finisher medals are drawn by `_bdgT1` (`BDG_T1`) in the same look.
- **The dates (2026-12-24).** The race moved a week, to 23-24 April 2027. They are said in `T1_DAY` and `T1_AT` (the
  new-date form's default and the timer's fallback), `t1LandDates`, `infoDtT1`, `wk_t100r` and `ann_t100r` (every language),
  and they live in `site_content` `t100.at` (migration `20261224210000_t100_new_dates`) and in the race's own date (a
  `sessions` row, id `<date>-t1`). A change of dates is all of them: the texts, the timer's row, and the date moved with
  its registrations by `staff_move_session` (the session editor's date field, or a drag on the calendar). The website
  says them again (`T100Home.words.ts`, `content/t100-words.ts`, `lib/t100.ts`).
- **Website.** See the mm-platform notes: the Experiences list shows the date; members register in the app.

## Featured (2026-11-13)
The user: "create a new featured section under micromobility experiences in the booking app to put featured sessions
and special events such as hatha yoga class", then "even created one in the main event card picker page".
- **What is featured** (`_featured(s)`): a date inside MicroMobility Experiences (`_featOk` = `_evMatch(s,'community')`:
  the Saturday ride, a Petromin night, the pool, the Defe run, yoga) whose `bike_slots._feat` is 1; with no `_feat` the
  kind answers (`FEAT_KINDS`: yoga and the Defe run are featured as made); `_feat` 0 switches a special event off. It
  lives beside `_time` in the settings blob, so there is no column and no migration, and the database's own writers
  (`_ac`) keep it. A date with a card of its own on the picker (Run for Her, the races, events, blood) is never featured.
  **Since 2026-12-01 the switch is on every form but a test ride's**, and a circuit night or a one-off event is featured
  by `_feat` 1 alone: see "Experiences rebuild, the app's half" at the end of this file.
- **Inside Experiences** (`renderRegister`): the featured dates lead the list in `section.sess-feat` under an `h2`
  "Featured" (`featTitle`, the star on a neon disc), each under its day heading as every date is (`_sessDays`); the
  rest follow under "Upcoming" (`featRest`), each date once. One radio group: the tab stop (`_first`) is the first card
  on the page. Nothing featured: the list as before, no headings.
- **The event picker** (`_featLandHtml`, above "Pick your event", after today's card): up to `FEAT_LAND_MAX` (4) cards
  (`_featCardHtml`: the day as a tile in the kind's colour, the name, the time, where, the price or who leads it, and
  Waitlist / places left / when it opens as a date's card says them). Only dates the rider may see (`_infoShowSess`: a
  members' date to members, as its Details are), live and still ahead, soonest first. A tap (`_featOpen`) goes through
  `selectEvent` and `selectSessCard`, so every gate answers as a tap on the event card and the date would. Two or more
  on a phone are one row that scrolls sideways (`.feat-rail`, the next card showing at the edge); yoga's card keeps its
  own colours (`.feat-yg`). A line's rules are drawn before each part and cut where a line wraps (`.feat-meta`).
- **Staff**: a "Featured" switch on both session forms for those kinds (`_featSessSwitch`, `ns-feat` / `es-feat`, the
  toggle "Open to volunteers" wears, with one line of what it does, `ssFeatHint`). The
  new form's follows the kind until staff touch it (`S.newSessFeat` null, reset by `_n6sFormReset`); the edit form's
  opens on what riders see. `_featSlot` stores nothing while the switch agrees with the kind, else 1 or 0. A clone
  keeps its original's answer; a template pushed to its nights leaves each night's own (`_feat` beside `_inv`). The
  Sessions agenda marks a featured date (`.ssx-feat`, `_sessExtraBits` with `feat`; the Bookings cards and the pickers
  do not ask for it).
- Found on the way: the yoga title's Marcellus never applied on a rider's page (the customer system's one-family rule
  outranks a plain class); `.yg-card-title` and `.yg-flow-name` now name it under `body:not(.view-staff)`.
  And the session forms' "Lockers offered" switch drew nothing (a bare checkbox has no look of its own on the staff
  forms; its spec read the markup, never the page): it is a `web-toggle` now, like its neighbours.
- Styles under `FEATURED` in styles.css, after `YOGA` and outside the customer system's banners (the kind's `--ev-rgb`).
  Tests: `tests/featured.spec.ts`. Customer half 331.2 -> 332.2 KB locally (about 334.4 on the runner); budget 334 -> 337.
- **A date the rider holds, and the day headings (the user's picks 4, 6 and 7 from the follow-ups, 2026-11-13: "do 4 6 7").**
  `_heldSt(s)` reads the signed-in rider's own live rows on a date (waiting, waitlist, active): `ok` Booked (a tick, the
  good state's green), `wl` On the waitlist when every rider of theirs waits, `rsv` Reserved on a ride staff approve
  until its list is out and every rider of theirs approved. That is the ticket's own cue (`renderBookingTicket`), so a
  row never tells a verdict before the list does; a partner's place and a checked-in one are Booked. `_heldHtml(s)`
  draws it where a date's places are said, in their place (Waitlist, places left): on every list's rows (`_row`, the
  circuit's too), on yoga's and Defe's own cards (`o.held`) and on a Featured card. A turned-down rider keeps that note;
  a date not open to book yet says both. The words are the app's own (`tkStBooked`, `wlOnList`, `statusReserved`), so
  no new string. The tap is unchanged: the date is picked as before, and Confirm still answers "already booked".
  The list's day headings (`_sessDays`) say this year's dates without the year (`_dayNoYear`), another year's with it.
  The kind switch (6) was already on the list (`_regKindsHtml`, the theming picks' B5): nothing built, a spec beside the
  mark. Tests: `tests/booked-mark.spec.ts`.

## Build-up plan (2026-11-18)
The user, 2026-11-18 (the community features round): "When a member books a big event (T100, Victory Lap and the like),
the tab counts down the Saturdays left and suggests which ones to book. It ticks each one off once they've ridden it. It
builds on Plan my Saturdays." No database change.
- **Stored**: `bike_slots._bup` 1 beside `_time` (no column, no migration), the same lifecycle as Few spots left: a
  "Build-up plan" switch on both session forms (`_bupSessSwitch`, `#es-bup` / `#ns-bup`, `ssBupLbl`) on every kind but
  `saturday`; the edit form opens on what the date has and its save keeps or drops it (`_bupSlot`; the editor rebuilds
  `bike_slots`), a template push keeps each night's own, a copied week (`_n6sCopyRow`), a fast clone and a clone start
  without it (`_n6sFormReset`). The Sessions agenda marks such a date (`.ssx-bup`, `_sessExtraBits` with `feat`).
- **Riders** (`member-hub.js`, `_bupHtml`, right after the hero; Plan my Saturdays stays where it was): the member's
  nearest place held (`waiting`/`active`, never waitlisted or cancelled) on a marked, not called off date still to come
  (after today), while at least one Saturday is left before it: the card stays until the last Saturday before the event
  has passed (the first build hid it a week before, which lost the Saturday that matters most; fixed the same day), and
  no Saturday left means no card, never a count of 0. The card: the event's title (`_evName`, as its ticket names it), its date, "N Saturdays to go" (calendar
  Saturdays from today, today included, to the day before), and one row per Saturday from the later of the booking's day
  (`registered_at` in Riyadh, the member's first row on that session) and 8 weeks before, at most 8: Done with a tick (a
  `saturday`-kind booking `done`, or `active` on a day gone), the date alone and dimmed (gone, not ridden), Booked,
  On the waitlist, Book (`_hubBook`: the hero's checks, open, booking window open, members-first window or not
  (`_bwOpen(s, 1)`, Members book first), not full, `_sgOk`), Fully booked (full,
  or closed with `_fbk`), Cancelled (every ride that day called off), else Not open yet. The card's own words never say
  ride or bike about the event; the list's name is "Saturday rides". Words `bup*` in `HUB_T`; Done, Book, On the
  waitlist and Cancelled are the hub's own; Booked and Fully booked are the app's (`tkStBooked`, `sessFbk`) lent in
  `_hubDeps.words`. No read of its own: the member's bookings and the sessions Reserve reads (`list_sessions` sends
  every session).
- Tests: `tests/buildup-plan.spec.ts`. Website: not mirrored yet (the `/club` members' area would need the same card).

## Blood Donation event (2026-11-03)
- **Blood Donor badge (2026-11-05):** `blood_donor`, the drop on the red medal, earned from staff's Donated mark (`donatedAt`), so taking the mark back takes the badge; shown only once held. **Volunteer badge:** `volunteer`, the raised hand on its own blue special medal (`BDG_SPECIAL.volunteer`, `.sp-volunteer`), given by staff from Community > Badges. Catalogue rows: migration 20261105100000. Mirrored in the website's `lib/ride-record.ts`.
- **Blood Donation Visitor badge (2026-11-06):** `blood_visitor`, the drop's outline with a heart inside on the teal medal (glyph `dropo`), earned by everyone who came, donors and visitors alike: any booking on a `blood` session that staff checked out (status done), or one marked Donated (the owner, 2026-11-06: "the blood donation visitor badge give it to donors and visitors"); Blood Donor stays with those marked Donated only. Shown only once held. Catalogue row in migration 20261106100000.
MoD Health Services and the Ministry of Sport at the Jeddah Corniche Circuit, Thu 5 Nov 2026 17:00-23:00 (moved from 15 Oct), open to
everyone, free, no bikes. `ride_kind 'blood'` (event_kind community, open_to_all true, no approval), session id suffix `-bd`, location JCC, capacity
100000 (no real cap; the staff form's 500 limit exempts it). Names use `_bld` / `bld` / `bld-`: `_bd*` is taken by the birthday helpers.
- **One look, the whole way**: `body.bld-skin` (`_bldOn`, `_syncBldTheme`) from the event's first step to the page after booking, and the waiver, agreement
  and rating pop-ups wherever they open; My Bookings' ticket wears `th-blood`. Everything reads the `--bld-*` tokens at the top of the block at the end of styles.css.
- **Look**: "Types", the owner's pick of four (2026-11-04), replacing Clinic: the `--bld-*` tokens at the top of the block, deep green ink #0B1F16 and neon #03FE8A from the campaign poster. Neon is a fill, never text on white. The card is a short teaser (the rules are on About, the donor step and the ticket) and takes the whole row from 600px. `.landing-events-grid` has no `grid-auto-rows:1fr`: it stretched every card to the tallest one's height. The eight blood types are tiles on the card (`.bld-ti`) and the donor step's picker (`.bld-pick`, `_bldPickBt`, a hidden #bld-bt), and the booking card shows the donor's own type (`_bldTkType`).
- **Card**: the owner's picture of a donor's arm (`assets/blood-card.webp`, background levelled to pure white so it melts into the white card) sits at the card's far corner and runs off its edges, mirrored in Arabic and Urdu; no words over the arm. Plain `<img>`, not a CSS `url()`, and not in the service worker's list, so the file is named only while a session exists (the owner, 2026-11-04).
- **Logos**: `_bldPlateHtml`, one image on a white plate (`assets/blood-partners.webp`, `-rtl` in Arabic and Urdu; five logos cut from the campaign poster: MicroMobility alone above a hairline, the four partners in one row, each sized to read as equal weight (one row of five is illegible on a phone); bump the `?v=` with any change, `/assets/*` caches for a week).. The Ministry of
  Sport's guide wants its colour logo on white, never on a dark, patterned or foreign-coloured ground, min 1.8 cm: never put a decoration under the plate.
- **Poster**: the short rules (`_bldSumHtml`) on the card, details step and tickets; the whole poster, retyped from the hospital's PDF in Arabic and English, is
  `assets/blood-info.json` (allow-listed in functions/_middleware.js, which refuses other .json; bump `BLD_INFO`'s ?v= with any edit), read when the pop-up opens
  (`showBloodInfo`), which must be confirmed before booking. `assets/blood-donation-poster.pdf` is the original. Other languages read the English.
- **Registration**: `_bldPanelHtml` / `_bldNext`: name, mobile, email, blood type, birth date, nationality, all required, filled in from the account, only changes saved.
  Then the poster, then the share gate (`data_share_at`), which says "partners and third parties" and names nobody: no party, no logo, no venue (the owner, 2026-11-04). The Privacy Notice says the same, by role. The event's name is "MicroMobility Blood Donation" (`evBloodName`). Under 18s stop at
  `_bldAgeModal`. No ID or Iqama number, ever: donors show theirs in person. Donors register themselves: `_noWalkin` and `_noAddRider` hold for it, and its row has no Reschedule. Its Edit is its own (`_bldEditOpen`, the owner, 2026-11-05): the person's details are read fresh from the account and saved to it, with the booking's copy following; donor or visitor and the club are the booking's.
- **Agreement, not a waiver**: its own kind in `_waiverKind`, `BLD_WAIVER_VERSION` `blood-2026-11-v1` (the owner, 2026-11-03: "there is no activity involved"). It releases MicroMobility and
  its staff only, never "partners": the hosts' medical team does the donation. Bump the version with any edit to `bldWaiverBody`. `_waiver_outdated` never refuses a kind it does not
  know, so a rewording that must refuse the old one adds `blood` there and to `_waiver_min`. The activity waiver's words must not come back here.
- **No price, anywhere**: `_sessFromPrice`, the review, the side summary, both tickets, the report's Payment column and tiles, the phone card's add-ons and the row's till item all skip it.
  "Free" appears only in the reward's own words.
- **Staff**: Blood type and Donated columns on Bookings and the phone card (`_bldBtEnsure` reads the list's accounts together, never in the sync; `_bldBtCell`, `_pii('bt')`), Donor and Checked in
  in place of Rider and On Bike (`_bldQ`), Finished in place of Return Bike.
- **Donor or visitor** (`20261105140000`; the owner, 2026-11-05): `queue_entries.blood_role`, 'donor' or 'visitor', null = booked before the question, a donor (`_bldVis`, `_bldWho`). The donor step asks first (`_bldPanelHtml`, `S.regBldRole`) and shows the rest once answered. A visitor gives a name, mobile, gender, birth date and nationality, filled in from the account and saved to it, with no email and no blood type (`_blood_entry_guard`, 20261105160000), and is 18 or over, agrees to the share gate (its list says those five, `S._sg.vis`) and their own Visitor agreement (`bldVisWaiver*`, `BLD_VIS_WAIVER_VERSION` blood-2026-11-v2, chosen by `_waiverCopy(s,e)` and `_waiverVersionFor(s,e)`), with no poster to confirm, and only the age rule: a visitor brings no ID or Iqama (the owner, 2026-11-05). Changing the answer on the step asks the sharing and the agreement again, as they name what the other one gives. **Free ride**: a visitor's comes at check-in, by any route, from the trigger `_blood_visitor_code`: the same code as a donor's, retired if the check-in is undone, unless used. No Mark donated on a visitor, and `_blood_donated_apply` refuses it (`BLOOD_VISITOR`), so no Blood Donor badge. The booking card's stripe (`_bldTkType`, `.bld-tk-vis`) says VISITOR in ink where a donor's neon stripe says the blood type. Staff see a chip (`_bldRoleChip`, the same two colours), Donors and Visitors figures that filter (`setSfRole`, `S.sfRole`), a filter, a sort, a report column and filter, the chip on the scan banner and check-in title. Staff and volunteers switch someone with one tap (`_bldSwitch`, `staff_blood_role`, `volunteer_blood_role`, logged as action `role`), refused once the donation is marked (`BLOOD_DONATED`). A rider cannot switch: they tell the team, or cancel and register again.
- **Club or community** (`20261105150000`; the owner, 2026-11-05): `queue_entries.blood_club`: the name, '' = they tapped "I don't have one", null = not answered. Asked on the donor step of donors and visitors (`S.regBldClub`, `S.regBldClubNone`), and everyone registered before it answers a forced pop-up (`_pendingClub`, `renderClubGate`, `customer_set_blood_club`), after the agreement and the sharing, before any rating; only a known null asks, as `shareAt`. Staff: a column, filter and sort, a report column. Not on the share gate's list and not given to volunteers, so it stays with staff.
- **The Apple pass** knows this event (`_rideOf`; until 2026-11-05 it fell through to a Saturday ride's words): a donor's is the campaign's dark green with DONOR on the strip and the blood type, a visitor's white with VISITOR on the strip and no blood type, the role in the header so it shows collapsed, and the number alone on the strip so the name never runs over the word. A pass does not update itself: someone switched at the desk keeps the old one until they add it again.
- **Added by hand** (the owner, 2026-11-05): `_bldAddOpen` on a blood session's Bookings: find an account or make one (`customer_signup`, as the kiosk), save the details to it, then insert the booking with `blood_role` and `blood_club`. The agreement (`waiver_*`, `data_share_at`) is stamped only when staff tick that the person agreed in person; otherwise they are asked as anyone added at the desk, and volunteers send them to the desk.
- **Volunteer role** (`20261105090000`): a staff row with role `volunteer`, for which `is_staff()`, `_staff_mod()` and `_staff_cap()` are false, so no policy or staff function lets it in. Add a volunteer on Team. Its only reach is `staff_volunteer_find`, `staff_volunteer_checkin` and `staff_volunteer_donated`, each starting at `_volunteer_session()`: the one session in `staff.volunteer_session`, inside its `volunteer_sessions` window. A later event needs its own window row and new accounts. A new function that reads `staff` directly must refuse this role. The page is `_volEnter` / `_volPaint` (`body.vol-mode`), and `loadData` and `setStaffTab` stop for the role. `volunteer_log` records every search and mark (admins read it).
- **Free ride**: staff tap Mark donated on a checked-in row (`_bldCell`, `staff_blood_donated`), which sets `donated_at` and makes one personal promo code `BD-...` (`promo_codes.blood_entry_id`):
  100% off, one use, one calendar month. The ticket shows it (`_bldTkHtml`, `customer_blood_rewards`). `_blood_code_guard` refuses it on Carbon and off circuit rides, except Petromin nights for
  Community or Petromin accounts. Taking it back retires the code unless it was used. The ticket says to ride another day: the poster says no hard exercise for 5 hours after donating.
- **The database**: migration `20261103180000_blood_donation` (`_blood_entry_guard`: BLOOD_DETAILS, BLOOD_AGE, BLOOD_SHARE, ONE_PER_SESSION). Session:
  `supabase/checks/blood-donation-session-2026-11-05.sql`, the moment the event becomes visible: nothing names it before that row exists, the Privacy Notice's row included. Tests: `tests/blood-donation.spec.ts`.

## Arena Heros Hybrid Race (2026-10-28)
The owner: "create a session for this event and make it exclusive for community members Arena Heros Hybrid Race": Fri 6 Nov
2026, 06:00-20:00 with a prayer break, teams of two only (two men or two women), Gymnation on Tahlia Street, 140 SAR per athlete
with the medals, 7 stations, Open or Elite; asked (prefilled from the account): first and last name, email, mobile, gender, Open
or Elite, and the consent to share them with the organisers, WeSportify, Mile and Gymnation. Payment is announced later (staff
mark places paid); heat times come from the organiser.
- **The kind** `ride_kind 'arena'` (event_kind community, open_to_all false, paid_ride, price 140, no approval), id suffix `-ah`,
  location `AR_LOC` ('Gymnation, Tahlia Street', named in every language through `VENUE_KEY` -> `venueGymnation`), meet_url the
  Gymnation map (`_meetsAt`). `KIND_TRAITS.arena` = no bike, no breakfast, no gathering (times are a start-end window).
- **Shares Victory Lap's machinery through `_isRace(s)`** (vlap | arena), as `_isRun` shares Run for Her's: the athlete step
  (step 2), Doubles team codes (`vl_team_peek`, join / start / "Find me a partner"), the share gate, `queue_entries.vl`, the
  ticket's team block and Change details, the staff part `vlap` (Athletes and teams, an athlete's race, pairing, Race settings,
  the roster's Race column and split, the report builder), Finished for return, the booking window exemption, no wallet pass.
  `RACE_KIND` / `_rk(s)` hold what differs: races (arena `wd`/`md`), divisions (`op`/`el`), the code prefix (`AH`), the default
  price; `_vlCfg(s)` defaults to them. `_vlDivKm(d,s)` says a division without Victory Lap's distance on the Arena race.
- **Arena only** (`_isArena(s)`): the organisers' poster since 2026-10-29 ("add the image to the card", "put the whole theme of
  the post on the event card and registration pages"): the card `_arCardHtml` (`AR_LOGO` = assets/arena-heros-logo.webp, cut
  from the poster, over arena-heros-hall.webp; the name in Barlow Condensed 800 italic capitals, upright in ar/ur/hi/ne/bn;
  `_arWhenHtml` = date | hours | venue, whose `.ar-mi` row clips the rule a wrapped line would start with - the rule sits on a
  `<span>`, never the `<bdi>`, which takes its text's direction); the flow skin `body.ar-skin` (`_arOn` / `_syncArTheme`,
  synced in showView, setCustTab and renderRegister: the race's date, the athlete step, the review, the booked page; it
  re-points the customer system's tokens at a selector heavier than `body:not(.view-staff)`, darkens the header and the
  sections bar) with the banner `_arHeadHtml` (arena-heros-partners.webp, the logo, the name, when and where); the ticket
  `th-arena` (`TK_MARK.arena` = the logo, the hall's lamps across its top, a dark team box); the members gate is the ordinary Community one
  (`_commGate`, `_infoMembersOnlyEv`); the step `_arPanelHtml` / `_arStepNext` asks first / last name (the account's one `name`
  split by `_splitName3`), email, mobile with its country code, gender (prefilled; saved on the account with
  `customer_set_gender` when missing or changed; the race follows it: women `wd`, men `md`), Open or Elite with the organisers'
  guide (`arLvl_*`, `arGuide_*`, `arGuideNote`, the race details link `AR_INFO_URL`) and the team; the details go on the entry
  as typed (`vl.first/last/email/phone`), never onto the account. The share gate lists `arShTeam` and names the three
  organisers (`arShSub`, `arShAgree`). The ticket's payment line is `_vlPayLine` (staff's `sessions.vl.pay`, else `arPayLater`);
  no ticket question, bank details or receipts (`_vtAsk`, `_vtTkHtml`, `_vtStaffChip` stay Victory Lap's). No 16+ rule, no
  T-shirt, no 5 km time, no badge. Change details edits the details any time and the division while alone (`customer_vl_update`).
- **Staff**: the new-session form's "Arena Heros Hybrid Race" kind (`_on_renderSessions_ah`: 140, 100 places, Gymnation's map);
  clone and edit carry it (`_editSeats`). The report builder hides Victory Lap's columns, sets, filters and sorts on it
  (`VRB_AR_OFF`, `_vrbAr`) and opens on "Report for the organisers" (`VRB_SETS.org`: first / last name, email and mobile as
  entered, gender, race, division, team, partner, consent); the export dialog's race block prints that set
  (`printKaminReport` / `exportKaminXlsx` pick it by kind); the Excel file is `arena-heros_<date>_<set>.xlsx`.
- **The database** (migration `20261028200000_arena_race`, built on 20261028120100's customer_create_booking): `_race_code_norm`,
  `_vl_code_new` by the session's kind, `_vl_entry_guard` with the Arena rules (wd/md by gender, op/el, the entry's details as
  VL_DETAILS, VL_SHARE naming the organisers, one place per account), `vl_team_peek` / `customer_vl_teams` (both kinds; the
  partner's entered first name), `customer_vl_update` (the details), `_fare_now`, `customer_create_booking`,
  `customer_accept_share`, `_booking_window_guard`; it inserts the session `2026-11-06-ah` (apply once the app is live).
  Privacy Notice 2026-10-28: the race's details row, the organisers' row and the consent bullet (en/ar); nobody asked again.
  `tests/arena-race.spec.ts`.
- **Open to everyone, a partner required, paid by transfer** (the owner, 2026-11-02, migration `20261102190000_arena_open_and_pay`,
  which supersedes "Community members" and "payment announced later" above): the session's `open_to_all` true (the gate in
  `selectEvent` and `_infoMembersOnlyEv` follow it, so staff could close it again) and `vl.pair` false (no "Find me a partner";
  Race settings' switch). `arMustPartner` / `arTeamsNote` in `.ar-must` on the card, the athlete step and the review;
  `arTeamNewSub`, `arWaitPartner` on the step and the ticket. Payment is Victory Lap's: `_vtAsk` opens on the bank details
  (`AR_BANK`, no bank letter, no question, no "I have a ticket"; `customer_vl_ticket` refuses 'have' here), the receipt waits
  for staff (`staff_vl_receipt`), the roster chip, check-in note, report's Ticket column and receipts PDF work on it.
  `_arHold(s,g)`: while unpaid the booked page, My Bookings, the day's card, the toast and the confirmation email show no
  number and no QR code. Paid means staff confirmed (or took it at the desk); a receipt alone does not unlock. The team code
  stays visible: the partner books with it. A new Arena session from the staff form is still members only until edited.

## The birthday week (2026-11-15)

The user: "in birthday week of the customer make the screen throw confetti from the top to the bottom of the page
everytime he opens the website". Their picks: the week is the 3 days before the birthday, the day and the 3 after
(Saudi dates, `todayStr()`; 29 February is kept on 28 February in a common year), with a "Happy birthday, {name}!"
line (`bdfxHi`), on micromobility.sa too (mm-platform `components/account/BirthdayConfetti.tsx`, `lib/birthday.ts`,
`GET /api/account/birthday`, which reads the account on the server and sends only on/off and the first name).
- `_bdfx()` plays it for a signed-in rider whose birth date is saved: at the boot (not on a staff view, the PIN screen or a
  staff device), after a sign-in on the page, and when the app comes back after 30 minutes away. Once per open per account.
- `_bdfxRain()` is a full-screen canvas (`.bdfx-cv`, pointer-events none) whose pieces fall from above the top edge out
  past the bottom and remove it; `_bdfxHi()` is the centred line (`.bdfx-hi`, the rider set's monoline `cake`). With
  reduced motion the line comes alone and stands still (the page-wide rule cuts animations to 1e-5s, so it carries
  `animation:none!important` and a timer takes it).
- Under webdriver it plays only when `window.__bdfx` is set, so the suite's fixed test birth dates never put confetti on
  another spec's page. `tests/birthday-confetti.spec.ts`.

## The bike collection areas and their TVs (2026-11-21, migration 20261121120000)
The user: "put tv screens in both bike collection areas, we have 2 bike collection areas, hybrid/mountain bikes area and
road bikes area, that in realtime shows checked in bookings, shows their booking number height bike type and bike size".
Their picks: an Android/Fire TV stick per TV running our own small app (they declined paying for Fully Kiosk Browser);
each row shows the booking number, first name, the party's "1 of 3", height, type and size, with a chime; staff pick each
TV's session; pairing by code; English + Arabic. A row was to leave when a bike is assigned, but the Give bike step is gone
(the owner 2026-10-12; removed 2026-12-08) and production's `bikes` table is empty, so it leaves on **Handed** instead (and
after 30 minutes on the TV); a bike on the booking also clears it, for when the fleet comes back.
- **Database.** `queue_entries.collect_area` ('road' | 'hm', null = by type: Road/Road Carbon/Gravel road, Hybrid/Mountain
  hm, Kids/Any on both TVs), `handed_at`, `handed_by`; `staff_collect_set(id, area, handed, by)` is the one write (Bookings
  editors, `_staff_mod('queue', true)`). `collection_screens` (one row per TV, closed to clients; only the secret's sha256
  kept): `screen_pair_start()` and `screen_feed(token, etag)` for the TV (anon), `staff_screens`, `staff_screen_pair`,
  `staff_screen_set`, `staff_screen_unpair` for staff. The feed answers `{state:'same'}` while its etag (md5 of the body)
  is unchanged, so a TV polling every 3 s moves a few bytes; it carries Settings' `size_chart` and `kids_max_cm`.
- **The TV page** is `display.html` + `display.js` + `display.css` at the root (in `FILES` of assemble-dist, served at
  `/display` on either host; the service worker leaves it alone). Plain ES2017, no app boot. `npm run build:html` stamps
  `SUPABASE_URL` / `SUPABASE_KEY` from app.src.html into display.js (CI's freshness step diffs it), so the staging copy
  names its own database. It keeps its secret in `localStorage.mm_tv_token`; `unknown` starts pairing again. Sizes as
  `bikeFit`; an Any rider with no area shows Road's and Hybrid's sizes; a new card is marked for 25 s with a WebAudio chime.
- **The board (2026-11-28, migration 20261128120000).** The user picked a departure board from four layouts (cards, size
  racks, board, next-up; the canvas https://claude.ai/artifact/DDmd7RgZaCC7DDRz9tkcAo), for staff only, dark, with every
  extra: one row per rider, oldest first (Booking, Rider, Height, Bike, Size, Waiting, EN + AR heads); the minutes since
  `at` by the database's clock, amber from `LATE_MIN` (10); a yellow NEW tag and the chime for 25 s; a party's rows kept
  together at its first check-in under one area-coloured bar (`order()`, the feed's `g`: 8 hex of md5 of the group, else
  the account, only for a party of 2+; a feed without it shows rows alone); lost connection dims the list under a fixed
  amber banner with the time of the last list (`#tv-off-at`). 10 rows fill the screen; 11-26 two columns (`tv-d2`),
  27-42 three without height and type (`tv-d3`), then "+N more". The page repaints each new minute so the waits move.
- **Staff.** Bookings > **Collection** (`S.queueView='collect'`, `/bookings/collection`): the pill counts `_coWaitRows()`
  (core: `_coWaits`, `_coAreaOf`, `_coSids` = the strip's session or all of today's). The page (`renderCollect`, desk part)
  lists by this device's area (`cq_co_area`), Handed / Undo (Handed recently), and To Road / To Hybrid/Mountain for a Kids,
  Any or unsorted rider. **TV screens** (`_tvOpen`, desk part, `_dkSheet`): the paired TVs (online within 3 min), Edit,
  Unpair, and Pair a TV (code, area, session or "All of today's", name). The check-in window asks **Collection area** for a
  Kids or Any rider, or one whose height fits a Kids bike (`_ciAreaHtml`, `_ciAreaPick`, core), held in `S._ciArea` (and the
  draft) and written by `_ciAreaCommit` only after the check-in or Save for later landed (sc round F07), through the desk
  outbox (kind `area`, so it is kept offline).
- **The app** is `android-tv/` (Kotlin, one full-screen WebView of `https://staff.micromobility.sa/display`; staging flavor
  the staging copy), built by `.github/workflows/android-tv.yml` into a GitHub release `tv-v1.0.<run>`. Signing needs the
  four `TV_*` secrets, else each build is debug-signed and will not install over the last. `android-tv/README.md` has the
  install steps for staff. Start on boot works on Fire OS 7 (Android 9); newer Android may need the app opened by hand.
- Spec: `tests/collection.spec.ts`.

## Distance leaderboards (2026-11-27, migration 20261127180000)

The user: "create a new leaderboard badge that has the longest distance in one ride ... put a leaderboard in the website and
app for it and allow people to share them on social media apps ... change the badge if someone surpassed the account badge
holder so its dynamic", then "add a leaderboard for distance lifetime and distance year to date and let customers apply to it
manually by add image or pdf that proves it and staff approves it". Their picks: staff enter a rider's distance and riders
claim one (any ride anywhere, a proof required) for staff to approve; men and women apart; members only; a name only after
the rider switches it on; Gold / Silver / Bronze to each gender's top three; a share picture with the board's link.

- **Four boards** (`distance_board(p_board, p_gender, p_id, p_token)`, anon may read): `longest` (longest single ride ever),
  `month` (longest single ride this month), `lifetime` and `year` (every km added up; Riyadh's calendar). What counts
  (`_lr_rides`): every finished bike session once (paid, free or own bike; Saturday = its group's `_km`, else 20 / 40; any
  other bike ride = `_km.all`, none without one: the same count as `_rideKm`), plus every approved `ride_distances` row:
  kind `ride` (all four boards) or `total` over `date_from..ride_date` (lifetime; year when it starts this year). Members
  only, not merged / archived / deletion asked, male or female (`_lr_board`). **Equal figures share a rank** (`rank()`).
  Rows carry r, km, name (every rider's full name since 20261128150000, the user 2026-11-28: "show all full names on the
  leaderboard"; `customers.board_public` and its switch are gone from the page), medal, mine. No count of riders.
  Every distance shows in kilometres and miles, "90 km · 55.9 mi" (`_dbdKm`, 1 km = 0.621371 mi, one decimal; the user,
  2026-11-28: "show the mileage in miles and km in the leaderboard"): rows, own place, own distances, the picture, staff.
- **Podium**: `lr_gold` / `lr_silver` / `lr_bronze` (held only, automatic; medals `lr1`-`lr3` in `BDG_RACE`, "#1" on the
  green ribbon) go to each gender's three longest **measured** single rides (staff entered or approved: the session
  distances tie dozens at 40 km, the user's pick), the earlier ride first on a tie (`_lr_podium`). `_lr_podium_sync()`
  moves them (customer_badges, awarded_by `record`) with an Updates row (push_words `lrtop` / `lrpassed`) after every
  write here and every 15 minutes (cron `mm-long-ride`). `_bdgCanGive` refuses them: staff never give them by hand.
  A measured ride also brings the 20-100 km Clubs it reaches (`_lr_clubs`, awarded_by `distance`, taken back with it).
- **Riders**: `distance-board.js` (`DBD_V`, lazy, its own words in 11 languages), opened by `_dbdPage(o)` from the Community
  tab's 4th part **Leaderboard** (member-hub.js `HUB_SECS` `board`, `_hubBoard`, `_hubDeps.board`) and from **/leaderboard**
  (`BOARD_PATH`, `{root:true,board:true}`: the start page with the boards over it; in APP_ROUTE of the middleware, the
  service worker and serve.mjs). Own place, Show my name (`customer_board_public`), Share (badge-share.js kind `dist`,
  `sub.foot` = the board's address), Add a distance (`customer_distance_claim`: one ride 1-300 km or a total up to 50,000,
  dates up to today in the last five years, a picture or PDF required, three waiting at most), Your distances with Take
  back (`customer_distance_withdraw`). The page sits at z-index 190, under every pop-up (the claim form is #confirm-modal).
- **Staff**: Analytics > Leaderboard, section `#an-dist-host` filled by `_dbdStaffMount` -> `_dbdStaff(host, dep)`: claims
  waiting (View proof, km to count, reply, Approve / Decline: `staff_distance_answer`), the board with full names
  (`staff_distance_board`, members only or everyone), Add a distance for an account (`staff_distance_add`), entries with
  Remove (`staff_distance_remove`). People / Community editors only (`_staff_mod('community', true)`).
- **Privacy**: notice 2026-11-27 rows (no re-ask); the proof is dropped the moment staff answer (`_ride_dist_drop_proof`).
- `tests/distance-leaderboards.spec.ts`; the suite's stub answers `distance_board`, `customer_distances` and
  `staff_distance_board` empty by default.
- **2026-11-28 (migration 20261128150000, the user)**: full names for everyone; no km maximum (one ride or a total; 99,999 is
  only the column's room); a distance staff enter needs no date (it counts on Longest ride and Lifetime, not This month /
  This year). Its own Analytics view **Distances** (`/analytics/distances`, `S.anView='distances'`, mounted from
  `_applyAnView`), and **Add distance** in every account window's bar for People / Community editors (`_dbdAddFor` ->
  `_dbdStAddFor`, the account already picked; `_dbdStaffDeps` lends the same things to both ways in).
- **All genders (migration 20261128170000, the user 2026-11-28)**: `distance_board` / `staff_distance_board` take `p_gender
  'all'`: everyone ranked together. The switch reads All / Men / Women; a signed-out visitor starts on All, a signed-in
  rider on their own gender. The podium stays per gender (a row's medal is the rider's own).
- **The Results section's leaderboard (2026-12-08, migration 20261208160000, the user: "search for the best way to visualize and
  display community leaderboard i want it to have a page the same way results have").** The page over the screen
  (`#dbd-page`, `_dbdOpen` / `_dbdClose`) is gone: the boards are the Results tab's **Leaderboards** part, drawn by
  `_dbdMount(host, {board})` into `#rsec-host`; `_dbdPage(o)` (the Community card, old callers) is `_rsecBoard(o.board)`, and
  /leaderboard parses to `{view:'customer', ctab:'rsec', sub:'leaderboards'}` (parked as `rsec/leaderboards` until signed in).
  Signed-in accounts only: `distance_board(p_board, p_gender, p_id, p_token, p_age, p_q)` answers `{ok:false, error:'signin'}`
  otherwise (said with a Sign in button, `_dbdSignIn` -> `_dbdDeps.signin` = `_rsecSignIn`). Seven boards in three groups
  (`DBD_ALL`, `DBD_RB`: Distance longest/month/year/lifetime, Rides rides_month/rides_year, Streak streak; the staff half keeps
  `DBD_BOARDS`, the four km boards), All / Men / Women, age pills (`DBD_AGES`, `p_age` u30/30s/40s/50p). State `S._dbd` {b, g,
  age, q, cache by `b:g:age`, hits by `key|q`}. Layout: the account's place pinned (`_dbdMeHtml`, `.dbd-me.on` green: #r, the
  figure, `me.next` as "N more to pass #R" (`_dbdNextR`: the row holding the next higher figure, else r-1), the arrow, Share,
  Add a distance on the km boards); not on the board: how to get on it (`offKm` / `offRides` / `offSat`, or members only);
  the podium (`_dbdPodHtml`, `ol.dbd-pod`, ranks 1-3 with the number on the medal, 2-1-3 from 520 px), places 4-10, "Around
  you" (`near`), then **Find a rider** (`_dbdQ`: 300 ms, two letters, `p_q`; `hits` replace the list in `#dbd-hits` until
  cleared; only `#dbd-lst` / `#dbd-hits` redraw). Figures `_dbdFig(unit, v, km)`: km and miles, "17 rides" / "1 ride", "9
  Saturdays" / "1 Saturday". Arrows `_dbdArrow` (pr - r, a drawn chevron and the number, sr-only words), none with an age band
  or All. Rows 11-50 the server still sends are not drawn. `window._dbdWords` lends names and figures to My results.
  `_dbdLoad(run, fail)` queues every ask while the file loads. `tests/distance-leaderboards.spec.ts` (the stub answers
  `my_board_places` empty and `distance_board` with `near` / `hits` / `me`).
