# Saturday ride

## The Saturday ride asks "Do you own a bike?" (2026-12-11)

The owner: "in the saturday social ride registration dont ask them for the bike type, change it to a question that asks
do you own a bike? yes or no, if no just show them a message under it that says come early to get the bike to your
preference". Migration 20261211230000.
- `_ownQ(s)` = a ride of kind `saturday`. Its bike step (`renderRegister`, `_oq`) draws the label `ownQ` and two radios,
  Yes (`data-type="Own"`) and No (`data-type="Any"`), in place of the type pills, and under a No the note `ownNoMsg`
  (`.own-no-note`). Yes books `Own`; No books `Any`, and staff give the bike at the check-in, which already asks the type.
- **Any stays staff's everywhere else.** The guards that clear or refuse a rider's `Any` (`setBikeType`, the step's seed,
  both validations, `_tyOk`) let it through only on `_ownQ`, and only an Any the rider tapped on that ride (`S._ownNo` =
  the session's id): one carried from the profile, an old booking or another ride is asked again, as is any real type
  carried onto the Saturday ride. `customer_create_booking` raises PICK_TYPE for Any on every kind but `saturday`.
- The review and the ticket show no type chip for a Saturday booking with Any (never the word to a rider); staff lists say
  Any. The "our bikes are taken, own bike only" state (`_mbOnlyOwn`) keeps its own picker. A booking being changed
  (`isModifyMode`) keeps the old picker too. `tests/saturday-own-bike.spec.ts`.

## The Saturday ride: a section of its own (2026-12-12)

The owner: "do a full rework on the saturday social ride bookings page in the staff app, put it in a separate section
instead of in the bookings page and do a full redesign ... make sure to perfect the phone screen design and layout as the
phone is the device used mostly and the ipad". Migration 20261212010000 (the section's name in `staff_set_access`, and
`staff_sat_records`). The ride stays on Bookings exactly as it was ("They stay in both places").
- **Where.** `data-stab="satride"` on the rail under Bookings, `#tab-satride`, `/saturday-ride` with the stages as its
  sub-views (`SUB_PATHS.satride`: `/requests`, `/list`, `/morning`, `/after`; `S._sr2Sub`, empty = the stage the ride is
  in), G then Y, the `sunrise` icon, the part `staff-parts/satride.js` (`STAFF_PARTS.satride=['renderSatRide']`), and the
  usual lists (`_staffSections`, `SECTION_KEY`, `STAFF_PATHS`, `GS_AKA`, `GS_SUBS`, `_bootStaffTab`, `SIMPLE_TABS`, the
  three route lists, `tab-satride` in check-staff-css, `STAFF_TABS` in tests/a11y.spec.ts). Names `_sr2*`, keys `sr2*`,
  classes `.sr2-*`, state `S._sr2` (`_sr2S()`).
- **Who opens it**: admins, and an account whose own list names `satride`. It is in `ROLE_TABS` for manager, front desk,
  leader and owner only so the Team page has its chip; `_deskTabOk('satride')` also wants an explicit list for anyone
  but an admin, so no role has it by itself and it is NOT derived from `queue`. Read-only without `_editOk('satride')`
  (no row actions, no stage action; the read-only guard is the section on screen, as everywhere). The Team page reads a
  null list ("every section the role allows") as everything BUT this section (`_tmSees`, except for an admin), never
  folds a list that names it back to null (`_tmNorm`) and never writes it for a role's "everything" (`_tmLists`), so the
  chip is off until an admin ticks it. The database's role lists (`_staff_role_mods`) leave it out on purpose; the
  section's name is allowed in `staff_set_access` by the migration. The simple phone view keeps it (`SIMPLE_TABS`).
- **It draws; the desk writes.** Every write is one Bookings already makes: `approveEntry`, `rejectEntry` (Not this week:
  `approval='rejected'`, `status='cancelled'`), `unapproveEntry`, `_execRestoreCancelled` (a Not this week request back to
  waiting), `bulkApprovePending`, `publishCommResults`, the check-in drawer's Confirm, `_saveCommAdd`, `_bfpToggle`,
  `_noShowMany`, `closeOutSession`, `toggleSession`. While the section is open `S.sfSession` is its ride, so those
  "open session" helpers, the ride marks (`_srmOf`) and the reports act on it; leaving puts Bookings back on the current
  session. `renderStaffQueue` draws the section while it is the one open (as the Waitlist), so every desk repaint
  reaches it; `_satcRepaint` too. A new action here must call a desk function, never write `queue_entries` itself.
- **Another part's function is called by a built name** (`_sr2Far(part, 'print'+'CommunityRoster', ...)`): the roster
  and the breakfast report (sessreport), the three Saturday reports (reports), `toggleSession` (sessions). Named
  outright they and all they reach moved into the desk core (+7 KB, over its budget). Part roots (`closeOutSession`,
  `openRemindSheet`, `_annOpen`, `_satcRepOpen`, `_scbOpen`) are called as they are.
- **The ride**: Saturday rides only (`_rideKind==='saturday'`), `_sr2Rides()` upcoming first then past; it opens on the
  next ride not finished (`_sr2Default`; finished = the day has passed, or today's session is closed with nobody left
  to settle, `_sr2Fin`). The header: date, gathering and start (`sessionTime`), places given of `spots`, the meeting
  point, the breakfast stop. Tools (`_shTools('sh:sr2')`): Scan ticket, Ride messages, Session settings, Add rider
  (admins), Approve all, Announcements, the reports, Refresh. No week strip, no Collection tab.
- **Stages** (`_sr2Auto`): Requests while the list is not published, List once it is and before the day, Morning on the
  day, After once finished or past. A tapped tab stays until the staffer leaves or changes the ride.
- **A rider's row** (`_sr2RowHtml`, one design): membership is the colour of the row's leading edge (`.sr2-mem` green,
  `.sr2-non` grey, named for a screen reader; no Membership column). A phone (up to 640px): two lines, one action and
  the ⋯ menu (`_sr2Menu`: `_entryMenu` less the waitlist moves and the till), 44px targets, the row's second line on a
  tap (`_sr2RowTap`: the two check-in choices, the second answer, the record in words, the breakfast pass, call and
  WhatsApp); the tabs, the figures and the toolbar stick. From 641px the list sits beside a panel (`.sr2-side`) and the
  row carries its chips; past 1180px a table whose heading sorts (`_sr2Sort`; 1181 to 1399px leaves the height out).
  No prices, paid / owed, add-ons, Return bike, overdue timers or waitlist anywhere in it.
- **Requests**: pending, then approved, then Not this week. The record in numbers (`staff_sat_records`, read once per
  ride and on Refresh, `_sr2RecLoad`; without the function no numbers and no error): rides, missed of the last five
  places, the last ride, First ride. Approve / Not this week / leave waiting; an approved request's button is the word
  Approved and takes it back. A, N, J / K and the arrows on a computer (`_sr2Key`, a capture listener: the desk's own A
  and N never fire from this stage). The bike meter (`_sr2Meter`: approved riders not on their own bike against
  `_sr2Fleet`, the adult types' places on the session, else the fleet's adult bikes): past the fleet it turns to the
  warning colour and says how many, and never blocks. Expected turnout (`_sr2Expected`): each approved rider's own rate
  over their last five places (`_sr2Rate`: no record 0.53, a member 0.72, kept in 0.2 to 0.98). Publish closes the stage.
- **List**: Coming (`comingAt`, as `_stcAt` reads it) / No answer / Cancelled pills; "Message the silent ones" opens the
  reminders sheet for those riders alone (`openRemindSheet(sid, kind, only)`); late cancellations (no publish time is
  stored: cancelled within 72 hours of the gathering) each with Give the place (`_sr2GiveOpen`: a centred list of the
  waiting and Not this week requests with their record; the pick is approved); the bike prep sheet (`_sr2PrepData`: own
  against ours, ours by fitted size through `bikeFit`, by group; printable, report id `satprep`); the briefing's names
  (first-timers, and riders on a badge step from `_srmOf`, never an account tagged No call-out).
- **Morning**: the figures (checked in, still expected, ours / own, beginners / intermediates, breakfast = checked in
  plus passes, minutes to the start from `_stcTm`, ticking); the lane (All / Members / Non-members, `cq_sr2_lane` on the
  device); Not here yet (the riders who said they are coming first, call and WhatsApp in sight). **Check in from the
  row** (`_sr2CheckIn`): the bike (Own or an adult type) and the group picked on the row (`S._sr2.ch`), then the
  drawer's own state set as `showCheckinModal` sets it and `confirmCheckinModal()` run with the drawer kept out of sight
  (`body.sr2-quiet`), so the outbox, the logs and the Undo are the drawer's; a rider not approved, with no waiver on
  record or with no group gets the drawer. Walk-in (see below). The breakfast pass on the
  row. After the start, "Mark everyone not checked in as no-show" (`_noShowMany`, after a confirm with the count).
- **After**: checked in, no-shows, the show rate with its change in points against the previous Saturday ride, the
  first-timers who rode, members / non-members; Finish the ride (`closeOutSession`, with its checklist and its confirm
  that says how many, then the session closed by `toggleSession` once nobody is left, `_sr2FinWatch`; it needs the edit
  right on Bookings too); the ratings (`_sr2RateData`: the ride's and the breakfast's average, `_rgAvgOk`, and what the
  scores of `RG_LOW` or under said); the reports, each only for an account the Reports section would show it to.
- **An account with `satride` and not `queue`**: the page opens and reads; the database still decides each write by
  its own section rules (`_staff_mod`), which know `queue_entries` as Bookings'.
- **Round two, leads and bikes (sr3p, 2026-12-13, migration 20261213210000)**: `sat_ride_leads` (RLS on, no policy, no
  grant; riders never read it) through `staff_sr3p_leads` (the ride's leads, the staff accounts to pick from by Team name,
  the caller's id) and `staff_sr3p_set_leads` (a group's whole list: `{u}` staff, `{c}` rider, `{n}` typed name). The card
  "Ride leads" on Requests and List (`_sr3pCardHtml`): each group's leads and its balance, approved riders against leads,
  warned (never blocked) past Settings > Business `sat_riders_per_lead` (default 15; a biz key, so no digits). The pick
  (`_sr3pPickOpen`): Staff / Rider (riders this ride marked as ride lead, `ledAt`, first) / Name, saved at each tap. A staff
  account that leads a group opens List and Morning on it (`_sr3pMine`, the "My group / All" pills, per ride on the
  device). "Set aside bikes" on List (`_sr3pPlan`, `staff_sr3p_set_aside`): each approved waiting rider not on their own
  bike and holding none gets the lowest-numbered free bike of their type (Any: an adult bike) and fitted size (`_bikeFits`;
  free = available, no service that day, not held that day), hardest to fit first; held as Reserve bike holds one
  (`assigned_bike_id`, the bike stays available) so the Morning row reads "Bike 23" (`_sr2BikeTxt` -> `_sr3pRowBike`) and
  `staff_checkin` claims it with no bike sent. Those left are listed as "No bike set aside"; Change picks one by hand
  (fitting sizes, then all sizes, or No bike). The prep sheet's print adds the leads and the bikes in number order.
  Without `staff_sr3p_leads` none of it shows. Spec: tests/sr3p-satride.spec.ts.
- **Walk-in** (2026-12-13, the owner: "return the walk in button in the saturday social ride bookings page and tailor it
  to the saturday social ride add it in both saturday social ride page and bookings page"; `_sr3k*`, `.sr3k-*`): one
  dialog (`_sr3kWalkOpen(sid)`, a root of the satride part) from Bookings on a Saturday ride (the head's Walk-in, the
  empty state's, the phone's floating one, W and the command palette: `_sr3kWiFn(s)` picks the handler, `_sr3kWalk`) and
  from the section's Morning (the stage button; on a phone the floating one, `_sr3kFab`). The ride keeps `walkin:false`,
  so the general dialog never lists it. Admins only, decided in `_sr3kWho()` alone. An account found by name or phone
  (`_commBook`, the Add rider dialog's insert, Final list, with the type and height said here) or a new person (full
  name, no dashes, two words; a mobile of 8 digits; the general walk-in's insert `_wiInsertRiders`, approved), then "Do
  you own a bike?" (`ownQ`: Yes = Own, No = Any or a type, with the height), the group, "Check in now" (on: the row's
  check-in `_sr2CheckIn`, so no waiver on record opens the drawer). No price, payment, add-ons, party, km or waitlist.
  Someone already on the ride (the account's live booking, or a booking with that mobile) is said so with their number,
  and "Open their booking" opens the row (the section: its number in the search; Bookings: `_gsGo`).
- **Booking numbers** (2026-12-13, the owner: "add the bookings' numbers in the saturday social ride page"; `_sr3kNo`):
  `#12` (`queueNum`) beside the name on a phone and a tablet, the table's first column (sorts, `no`), the decision card,
  the late cancellations, Give the place and the walk-in's list; the search already finds `#12` or `12`; the Saturday
  roster's # column is the booking number. Staff-only: riders still see theirs after Publish (`_satNumOk`).
- **Round two, sr3a (the owner's picks of 2026-12-13; `_sr3a*`, `.sr3a-*`, keys `sr3a*`; one-line hooks in renderSatRide,
  `_sr2SideHtml`, `_sr2RatingsHtml`, `_sr2ToolbarHtml` and the core's `_incPaint`; no migration).** The **Board** (Morning
  toolbar, from 641px; a phone's Morning is its own board): `#sr3a-board` on `body` (z `--z-float`, under the dialogs), the
  figures in large type and Not here yet, repainted by every section paint (`_sr3aSync`) and every 20 s; Close or Escape.
  **On the ride** (`_sr3aRideHtml`, top of Morning and After, today between the start and `_sr2Fin`): started at, minutes
  riding (ticking, stopped at Everyone back), each group's checked-in riders and leads (`_sr3aLeads(s)`: [] until the
  ride-leads list is wired, then the per-booking ride-lead mark `ledAt`), Record incident (a centred list of the
  checked-in riders, then the desk's own `_incOpen` by a built name), Everyone back (asked once; staff_options row
  `sr3a_back` = [{sid, at, by}], the last 60). A phone draws it as one line (title, minutes, two icon buttons; the groups
  open from the title, `S._sr3aRO`). **After**: the ride's incidents (`_incNeed('session_id')`, each opens `_incOpen`);
  Send to Care on each low score (`staff_care_open(customer, entry, 'manual', what they said)`; Sent to Care from
  `_crMkOf`, `S._crRows` or this device; hidden without `_editOk('care')` or the function); Last 12 Saturday rides (HTML
  bars: checked in, show rate, first-timers, members; from the device's year of bookings, `_sr3aSeen`); First-timers to
  invite and Regulars who are not members (3+ checked-in Saturday rides: `staff_sat_records` + this one, else the
  device's count), each with WhatsApp's join-the-community message (`SR3A_JOIN`, a copy of People > New nationalities'
  `NN_INV_MSG`, kept out of the desk core: change both) and the team's shared Invited mark (`natnew_inv`); last month's
  first-timers who are members now; Share the day (`_sr3aDraw`: a 1080 PNG, no names; the share sheet with a file, else a
  download). iPad (n25): from 641 to 1180px the panel is 256px, List and After leave the height out (the size is on the
  bike chip) and After's tick-and-time pill drops its word, so a row's menu stays on its first line; a touch screen from
  641px makes every control in the section 44px. Spec: tests/sr3a-after.spec.ts.
- The rating in two (2026-12-15): until the session's restaurant time (`bike_slots._bfr` 'HH:MM', `BFR_DEF` 10:30; the field
  `_bfrFieldHtml` in both session forms) a Saturday rating asks about the ride alone (`g.part` 'ride'); from then on a rider
  who rated the ride is asked about the restaurant alone ('bf', `_bfrDue`, closed by staff or not), and one who did not gets
  the whole form (''). All one `rating_detail`: no breakfast score and no `skip_bf` means the restaurant is still to ask.
  The website does the same (lib/rating.ts).
- The posters' links (2026-12-15), read by the phone's own camera: `/my-bookings?satci=<poster code>` checks a member in as the
  ticket's Check in does (window and code decided by `customer_sat_selfci`; the code alone is enough, no position asked), sends a non-member to the staff, and
  signed out says both with Sign in. A place not approved yet and no booking today each say so, a lost connection has Try
  again, and every message says to head to the staff, never to a table (the owner, 2027-01-01); `/my-bookings?rate=saturday` opens the rating of the account's latest Saturday ride of
  the last 7 days from the check-in on, the ride closed or not, once per ride. `_readSatLink` (boot) -> `_satLink` (rider part
  selfci). `/my-bookings?route=saturday` opens the Saturday ride's standing route for anyone (route-page.js, slug `SAT_RT`:
  the Google Maps link in the track's `map`, the GPX file for Garmin, "added soon" until the section's editors set it (`staff_sat_poster_route_save`, 20261215120000) under Poster route in
  the section's menu; kept for every Saturday until changed). The posters print the website's short addresses, which
  pass on to these (mm-platform proxy.ts `rideTarget`): micromobility.sa/ride/check-in?satci=, /ride/route, /ride/feedback. All are PRINTED on A3 posters: never change or drop them.
- Self check-in by the place OR the code (2026-12-24, the owner: "check themselves in using the location ... within 500
  meters", "a button on their booking card that checks them in based on location or by using camera and scanning the qr
  code"; migration 20261224235000): the ticket's Check in (members, approved place, inside the window) opens a pop-up
  with two ways, `_sr3mWays`: Use my location (`_sr3mByLoc`: the position alone, `p_code` null) and Scan the QR code
  (`_sr3mByCam`: the poster's code alone, no position). `customer_sat_selfci` accepts either; the radius is 500 m by
  default (admins: 50 to 2,000 in the section's Self check-in tool). `sat_selfci_window().pt` false (no meeting point)
  hides the location way. A way that fails (far, no position, no camera, a wrong code) offers both again. The website
  does the same.
- A ride's own self check-in window (2026-12-25; migrations 20261225130000, 20261225140000): both session forms carry
  "Self check-in opens at / closes at" for a Saturday ride (`_ciwFieldHtml`), showing the setting's window until staff type
  their own (`_ciwDef` reads the setting again after ten minutes, `_ciwPaint` fills it in when it arrives after the form is
  drawn). A time left empty, and a window that closes before it opens, are refused on save (`_ciwBad`). Stored as
  `bike_slots._ciw` "HH:MM-HH:MM" only when it is not the setting's (`_ciwSlot`: a window the edit did not touch stays, and
  a setting the device could not read is not compared with). `_ciwOf` reads it; `_sr3mWin` and `customer_sat_selfci` use it
  first and the setting's window otherwise, so the setting changes nothing for a ride with its own (its dialog says so,
  `ciwOwn`).
  - It goes with the times: a clone (the editor's own too, `ES_COPY_KEYS`), Copy a week, a move to another date and the
    next Saturday's draft take it along. "Also apply to the following nights" gives them this ride's; with none here, a
    later night keeps its own unless this ride's was taken off or that night now gathers at another time. A template laid
    over its rides (`_nsTplPush`) gives them its own; one that says nothing leaves a ride's own while its gathering time
    stays the same. The group edit takes it off a ride it gives another gathering time (`_ciwMoved`: the first time of
    `_time` alone; the second is when the ride sets off).
  - The rider: a page already showing Check in keeps it past the closing time and the server decides (staff may have moved
    it); the app reads once more when the closing time in hand has passed. With two rides in a day the poster's link takes
    the one open now (`_satLink`). The poster prints the open ride's own times with its date. The website reads the same
    (lib/sat-selfci.ts `ciwOf`). Spec: tests/sat-checkin-window.spec.ts.
- Spec: tests/satride-section.spec.ts (`@staff:satride`), tests/sr3k-walk.spec.ts, tests/sr3a-after.spec.ts, tests/sr3r-requests.spec.ts, tests/sr3p-satride.spec.ts, tests/sr3m-morning.spec.ts, tests/sr3w-satride-round2.spec.ts.

## The week on Bookings and its WhatsApp announcements (2026-11-16)

The user: "create a weekly view for the session cards on top of the page of bookings and add a weekly announcement
template that fills automatically depending on the sessions of the week starting from sunday until saturday, dont
extract the announcement if there was a new session ask the staff to update it if this happens, and create a template
for each session for whatsapp annoucement". Their picks (all the recommended ones): seven day columns that REPLACE the
row of every open session; a type with no block stops the week's message; one message per type; English with Arabic on
a switch; admins write the texts; the circuit's running hours are fixed text in its block.
- **The week** (`_sessStripHtml`, desk core): `#sess-strip` is a head (`‹ week ›`, This week when another week shows,
  Announcements) and seven `.wk-day` columns, Sunday to Saturday, each holding its sessions' cards (`_sessChipHtml`,
  the row's card; its time line no longer starts with the day, the column's heading says it, with Today and Tomorrow
  in words). Every non-deleted session of the week shows, closed ones grey; a non-admin still sees no ride staff
  approve, as the row hid them. On a phone (`.wk-list`, under 768px) the days with sessions are rows (`.wk-row`), today
  first and the days already gone under "Earlier this week"; the phone's session picker stays below them.
- **Which week**: `S._wkSun` once staff use the arrows (`_wkGo(-1|1)`, `_wkGo(0)` = this week); otherwise the week of
  the picked session (`S.sfSession`, or `S.ridersSession` on the Petromin page), else today's - so the page still opens
  on the current session's week (`_currentSessId`). `setSfSession` with a session of another week clears `S._wkSun`, so
  the phone's picker brings its week. Specs that look for a card of another week set `S._wkSun=_wkSunOf(day)` first.
- **The announce part** (`staff-parts/announce.js`, entries `_annOpen` and `_annDef`; fetched with Bookings or
  Settings): the dialog lists the week's message, then each session of the week (not cancelled, not a draft). A
  session's TYPE is `_annType`: its kind, the pool split into `swim_m` / `swim_f` / `swim` by `gender_only`.
  - The week's message is `wk_head` + one `wk_<type>` block per session (day order, then start time) + `wk_foot`
    (`{jcc_days}` = the days with a circuit or Petromin night). A type with no text in the language shown
    (`_annSrc`: the admins' `_tplOver`, else the built-in) makes it `{miss:[types]}`: an admin gets Write it per type
    (the templates editor; closing it comes back through `S._afterConfirm`), anyone else "Ask an admin". An extra
    Petromin night on a Monday is just another Petromin block. A language is missing on its own: an English-only
    block the admins wrote leaves the Arabic message asking.
  - **Skip (2026-11-20).** The user: "in the weekly schedule message allow staff to skip creating a message for the new
    session type". Every staffer, admin or not, gets Skip beside each missing type of the WEEK's message (`_annSkip`; a
    session's own announcement has none, it is that one session): `_annWeek(sun, L, skip)` leaves that type's sessions
    out, and the circuit days at the foot are counted without them. The skips last while the pop-up is open
    (`S._ann.skip`, both languages); "Left out: <types>" (`.ann-skipped`) stands above the message with Put back
    (`_annUnskip`), which asks for the blocks again. Nothing is saved: next week asks again until an admin writes the
    block.
  - Each session's own message is `ann_<type>`; the Saturday ride's is its ride details (`_rmRideText`, rm_ride).
  - Fill-ins (`ANN_FILLS`, `_annVars`): title (title_ar in Arabic, else the type's name), day, date ("16th of November" /
    "16 نوفمبر"), time ("7:00 PM – 9:00 PM"), start_time, end_time, meet_time (a ride that gathers stores "gathering -
    start": meet_time / start_time; the farm's arrival / dinner), bikes_from (`sessionCollectTime`, bike kinds only),
    place, place_link (`_annLink`: meet_url, the pin, the circuit's, the Saturday ride's start for wed / ktbus, else a map
    search of the place's name; empty while the meeting point is held), instagram (`bike_slots._ig`),
    booking_link. A line whose fill-in is empty is left out (`_tplFill`).
  - The built-in texts are `ANN_TPL` in the part (en + ar): wk_ head, foot, jcc, petromin, saturday, swim_m, swim_f
    (the user's "option A" schedule of 2026-11-16) and ann_ jcc, petromin (micromobility.sa/petromin), swim_m (the
    owner's pool message of 2026-11-12), swim_f, yoga, farm, event. **`ANN_HAS` in the core lists the same ids** (Settings
    shows those, and any type the admins wrote: `_tplListed`); a spec fails when they differ. No emoji in them, and the
    booking link stays just above the place (as the Saturday ride's, 2026-11-14): `_tplDefault` leaves wk_/ann_ out
    of `_bkFirst`. `_tplDefault` and `_tplOpen` reach the texts through `_annDef`, the part's stand-in, so `_tplOpen`
    fetches the part before the editor opens.
  - `TPL` gains `tplgWk` and `tplgAnn` (ANN_TYPES, one row per type), so the templates editor, Customized and the
    saved texts (site_content 'msg.templates') work for them as for every message.
- `tests/week-announce.spec.ts`; specs that read cards of several weeks move the week (session-strip, staff-colours,
  session-marks, session-gender-staff, staff-a11y-names, queue-pass2).

- **Every type has its texts built in (2026-11-25, the user: "create a whatsapp message for all sessions in the weekly
  announcement and session announcement that doesnt have one yet")**: `wk_` and `ann_` in English and Arabic for every
  ANN_TYPES entry (the Saturday ride's own message stays `_rmRideText`); KAUST Triathlon joined ANN_TYPES and ANN_NAME, and
  ANN_NAME's Arabic names are the app's own (evRunHerName and the rest). A new session kind must add both blocks:
  week-announce.spec.ts "every session type has its weekly block..." fails otherwise. Tests of the missing-block path take a
  type's texts away in the page (`boot(page, { bare: [...] })`).
- **The picture above the text (2026-12-30)**, the user: "for the announcement images i want them to be headline only and
  make it thin and rectangular as the details will be written as text under them". Every announcement opens with one, 1500 x
  500: MicroMobility's mark and the session's name over its drawing, in the message's language; the week's says "This week"
  on the brand's green. **Save picture** downloads it, or opens the share sheet on a phone. **Headline pictures**, the last row of the
  Announcements list, shows every kind's picture in English and Arabic (`_annPicList`): a tap saves one, Download all is
  one .zip. `_annPicDraw` (announce.js) draws
  it on a canvas from the riders' `--art2-*`, `--kb` and `--ko`, so a new theme needs nothing here; `ANN_NAME` holds the names.
- **Copy announcement (2026-12-31)**, the user: "besides each session card in staff website put a copy button that copies the
  announcement message of the session". `_annCpBtn` (core): under each card of the week's columns, beside each row of a phone's
  week and of the Sessions list; only a session still to come, never a draft, one called off or one behind a tag (`_annCpOk`).
  `_annQuick` (announce part) copies `_annOne` in the language the announcements' switch was left on and says which; a type with
  no text, or a refused copy, opens the pop-up on that session. The AlUla trip got its texts with it (`wk_alula`, `ann_alula`,
  fill-in `{check_out}`). `tests/announce-copy.spec.ts`.
- **The texts of 2026-12-31**, the user, from a page of four styles: "a combination of a and c". Every `ann_<type>` and the
  Saturday ride's `rm_ride` (English and Arabic): the name in bold, one opening line, the day and times, then all the details the
  text had before, and "See you there, MicroMobility Team". The Saturday ride's lost its bike emoji (no emojis). `rm_ride` is one
  text for the announcement and a rider's own ride details; `_rmRideText` fills it, with no second copy in the code.

## When a Saturday ride code closes (2026-12-24, migration 20261224190000)
The user: "for saturday social ride codes add a date and time to close certain codes add a lot of customizability for
them, i want imc code to close every thursday on 11:59 p.m."
- **What closing means.** A closed code is still a right code: it books nothing more on that ride at
  micromobility.sa/saturday, which says so. Bookings already made stay, and staff adds are untouched (staff may write a
  ride code at any time). It closes per ride: "every Thursday at 23:59" closes this Saturday's ride on its Thursday and
  leaves the Saturday after open until its own Thursday.
- **The list's rule** (`saturday_codes`): `close_mode` null = never; `weekly` = the last `close_dow` (0 Sunday .. 6
  Saturday) at `close_time`, Riyadh's clock, at or before the ride starts; `before` = `close_mins` minutes before the
  ride starts (1 minute to 30 days); `at` = `close_at`, on every ride. `close_show` (on by default) tells riders the
  time; `close_note` / `close_note_ar` are staff's own words the page adds once the code has closed. The check
  `saturday_codes_close` keeps a kind with its own fields.
- **A ride's own time** (`saturday_code_rides`): `own_close` true and `close_at` (null = the code never closes on this
  ride), as `own_places` / `own_fee`; `staff_move_session` carries the row with the ride.
- **The database decides.** `_satcode_closes(ride, code)` (definer, no client execute) reads the ride's own time, else
  the rule through `_satcode_close_at(mode, dow, time, mins, at, starts)` (the arithmetic alone; the start is
  `_session_window`'s). `saturday_rides` gives `code_closed`, `code_closes_at` (null when it never closes or staff hid
  the time), `code_close_note`, `code_close_note_ar` (once closed), and `code_open` is false on a closed ride;
  `saturday_book` answers `refused = 'CODE_CLOSED'` as a row, as `CODE_USED_UP` is, so the meter of wrong codes never
  counts a right code. Closed wins over used up.
- **Staff** (Bookings and the Saturday ride section, the Ride codes panel): each code's line says "Closes Thu 24 Dec,
  23:59" or, in red, "Closed ..." (`_satcCutAt`, `_satcCutTxt`, `.satc-cut.is-shut`). `_satcCutRule` is the same
  arithmetic as the database's, on Riyadh's clock (UTC+3), and `_satcStart` reads a ride's start as `_session_window`
  does (the first hour of `bike_slots._time`, 09:00 without one): change one side and the other with it;
  `tests/saturday-codes.spec.ts` runs the cases the migration's function was run on.
- **Edit codes.** All rides: Closes (Never / Every week: day and hour / Before each ride: a number and minutes, hours
  or days / On a date), then, for a code that closes, "Show riders the closing time" and the two notes; the line under
  them says what the rule gives on the ride the dialog was opened from. This ride: "Closes on this ride" (As the list,
  with the list's time on this ride / Never / At its own time / Close it now, which writes this minute). Times are
  typed and shown in Saudi time (`_satcLocal`, `_satcIso`). Every code row sent carries all eight `close_*` columns, so
  the rows of one upsert have the same columns (`_satcCutRow`; a kind keeps only its own fields); a code whose rule did
  not change is not written. A new code can be given its rule as it is added (Thursday 23:59 and 24 hours are only the
  fields' starting values).
- **The dialog is a part** (`STAFF_PARTS.ridecodes=['_satcOpen']`, `staff-parts/ridecodes.js`, words `satcCut*` and the
  dialog's in `lang/staff-ridecodes-<code>.json`): `_satcOpen`, `_satcPaint`, `_satcSave` and what only they reach left
  the desk core (429.5 -> 426.1 KB locally); the panel, `_satcOn`, the names and the closing arithmetic stay in it.
  Never call one of the dialog's functions from core code (it would bring the whole dialog back).
- **No code in the repo.** A ride code is a ticket and both repos are public: IMC's rule was set by hand on production,
  and the migration names no code.
- **Website.** mm-platform `forms/saturday`: the closed words under the code box, the two lines under the steps' title
  ("This code has closed for {closed}. You are booking {ride}.", "Booking with this code closes {when}."),
  `CODE_CLOSED` at the last step, in its sixteen languages (its README).
