# Staff bookings

## Bookings in colour (2026-10-05)

The owner: "make the session cards in the bookings page in staff website themed the same way they are themed in
customer event picker cards, make the bookings rows be colored matching the status of it for instance completed
green no show or cancelled red, make reserved colored make to be reserved colored make paid colored".
- **Ride chips and Sessions cards** take a theme class from `_sfTheme(s)`: `th-jcc` (the circuit's navy and
  chevrons, the white JCC mark), `th-comm` (MicroMobility Experiences' pattern for Saturday, Petromin, the pool and
  T100, the MM mark; the ride's name keeps its own colour), `th-runher` (pink wash, partners lockup, Marcellus),
  `th-snd96` (the National Day weave and logo), `th-event` (violet). The mark is `_sfMark` (`SF_MARK`). The look sits in
  `--sf-chip-bg` so hover and the selected ring (`--sf-ring`) keep it. CSS: "BOOKINGS IN COLOUR" at the end of styles.css.
- **Rows** (and phone cards) carry one state class each, now including `row-waiting` and `row-waitlist`: waiting
  white, waitlist orange, to be reserved fuchsia, reserved violet, checked in (`row-active`: on a bike, or "Needs
  bike") yellow, completed green (paid or not), no-show and cancelled red. Solid colours (the pinned first cell must
  mask what scrolls under it) and a 4px edge. 2026-10-07, the owner: "i want the pending bookings to be colored white
  not yellow, make the checked in bookings yellow instead" (waiting was amber and checked in blue until then).
- **Status badges** of a booking carry `st-<state>` (statusBadge / statusBadgeFor) and become pills in their row's
  colour; `badge-active` alone also dresses the Membership column and Petromin booking numbers, which keep their look.
  Payment buttons: paid green, pending amber, on the house teal. The roster's figures (`_statChip`, `sc-<status>`)
  wear the same colours, so the strip is the key. Booth mode keeps its 7:1 inks. `tests/staff-colours.spec.ts`.

## On the house is approved on the server (2026-10-09)
- `staff_set_house(booking, on, op, approval)` (20261009205000) is the desk's door for a hand-chosen ride on
  the house: `_pin_ok` + `_mgr_ok('house', fare, approval)`. `_houseSet` calls it from the pay menu, the booking
  modal, the check-in (before `staff_checkin`, which then carries no payment) and an Undo that puts a house
  ride back; `S._houseNoDb` keeps the old direct write until the function exists.
- `trg_house_guard` (BEFORE UPDATE on queue_entries) refuses MANAGER_REQUIRED when a signed-in non-admin
  staff write turns a row into paid + price 0 over Settings' manager limit without that RPC's
  transaction-local flag `mm.house_ok`. Earned free rides pass on purpose (VIP, default payment on the house
  for the holder's own row: `_house_earned`; type Own; a free community ride; a promo's 0), as do inserts,
  admins, customers and the service role. The walk-in waitlist (desk_waitlist) and the till's house lines
  (cashier_sales) are still the page's PIN alone.

## Staff comments (2026-10-23)

The owner: "add the ability for staff to add comments on customers bookings and applications that are visible only to
staff themselves". A thread per booking (`kind 'booking'`, queue_entries.id), community application (`community_app`)
or learn-to-ride sign-up (`learn_app`) in **`staff_comments`** (migration 20261023230000): a table of its own, staff-only
under RLS, so no customer read (queue_public, my_bookings, staff_sync's whole rows) can carry it. The database stamps the
author (`_staff_comments_stamp`: auth.uid(), staff.display_name else the email); a staffer deletes their own, an admin
any; no edits. Client: `_scLoad` reads the whole table (`SC_COLS`, `_pagedAll`) when Bookings or Applications paints, at
most once a minute (`_scEnsure`), indexed by `_scOf(kind,id)`; `_scOpen` is the thread (`#sc-sheet`), `_scChip` the
roster's mark (in `statusCellHtml`), `_scMenuItem` the ⋯ menu's row on every booking status, `_scCardHtml` the line on
each application card. Until the table exists `S._scMissing` and the thread says "Waiting for the database update".
`tests/staff-comments.spec.ts`.
- **Applications with comments (2026-11-10;** the user: "add a way to show comments on applications on the phone website
  screen and add a way to filter and show only applications that contain a comment"). A card lists its newest three
  comments (`SC_CARD_N`, `.sc-card-list`), then "Comments (N)" for the whole thread. Under 767px a card holding any
  (`.sc-card-has`) shows them right under its name, before the answers: the row turns a flex column and the block
  takes `order:-1` (styles.css, scoped to `#ca-list`/`#la-list`), so a turned phone needs no repaint. The Filters
  panel's first main filter on both lists is Staff comments (`_apDefs` key `cmt`: With comments / No comments), which
  narrows the pill counts and goes into saved views like any other. The account window's community part
  (`_ahCommHtml`, all the simple phone view reaches of an applicant) shows the application's comments too; its
  repaint signature (`_n6pAhSig`) carries their count.

## Undo check-in on the server and the outbox's new kinds (scanning and check-in round, 2026-12-22, migration 20261222230000)

- **Undo check-in is one server step** (F08): `staff_undo_checkin(p_booking_id, p_op_id, p_bike, p_to)` puts back the status
  (waiting, or the waitlist with its W number), closes the assignments as `undo` and frees the bikes, clears the arrival and
  who, re-holds a bike the rider had held before, puts back the type / Saturday group and the payment the check-in recorded
  (read from the check-in's `audit_log` line plus the same staffer's changes within 3 minutes; a payment changed since by
  anyone else, or refused (paid online), stays: `pay_kept`), and hands back a deposit taken with it. `_undoCheckinWrite`
  calls it (`_scuUndoRpc`) whenever the caller names where the rider was, so the topbar Undo, the row's / party's Undo
  check-in, History > Log, Express, the bike picker and a Petromin registration all use it; the booking editor's move
  (no `from`) keeps its own writes. `p_bike` is the bike link the device saw: another one now answers `lost`. The redo
  puts back `pay_was`. A database without it (`_rpcAbsent`, `S._scuOff`): the three writes as before. Spec
  `tests/sc-undo.spec.ts`.
- **Outbox parity** (F10): Save, check in later (kind `later`, guarded on waiting/waitlist), the collection area (`area`,
  `staff_collect_set`), the waiver agreed at the desk (`waiver`, `staff_record_waiver`, the party's riders painted from
  `op.wids`) and On the house at a check-in kept offline (`house`, `_scuHouseQ`: queued after its check-in, so it is sent
  once that lands, through `staff_set_house`; a refused PIN / manager approval needs attention and its Retry asks for it
  with `_gatedRpc`; discarding the check-in discards it too) go through `_dqTry` and count in the header's chip.

## Bookings from the 2026-11-06 staff review (BK01-BK09, migration 20261107100000)

- **The desk's own time** (BK01): the outbox sends a check-in or a return with `p_at` = the time the change was made
  (`op.at`, `_dqSend`); `staff_checkin` / `staff_return` clamp it with `_desk_at` (not after now, not more than 12 hours ago,
  not before the ride's day, a return not before its check-in). `_rpcOp` asks again without `p_at` on a database without it.
- **Who** (BK09): `queue_entries.checked_in_by` / `checked_out_by` (`checkedInBy` / `checkedOutBy`) are stamped by those two
  functions from `staff.display_name`; the status cell's `.rq-by` line and the scan banner say them (`_n6bByLine`).
- **Guarded saves** (BK02): the edit form remembers the state it opened with (`S._beFrom`) and its update is `.eq('status',…)`;
  nothing matched is `_lostRace()`. (BK05) bulk Paid goes through the desk outbox as a single payment does, guarded.
- **Check-in drawer** (BK03): a rider checked in (or back) on another desk while the drawer is open reads "Checked in on another
  desk at 21:04 by Sara" with Close / Open booking / Record payment (`_n6bCiElsewhere`; not while this drawer's own Confirm is
  out, `_ciBusy`). On the house chosen in the check-in is given only after the check-in landed (`_n6bHouseAfter`).
- **Close out** (BK04) is refused while this device holds unsent changes for the session (`_n6bCoPending`: Send now, or the list);
  a queued check-in refused because the rider was made a no-show offers "Bring back and check in" in the list (`_n6bDqBack`).
- **Return from the scan and from Enter** (BK06): a scanned rider on a bike gets Return in the scanner's exception slot; Enter in
  the roster search on a rider on a bike (ticket, number, or a name leaving one) returns them (`_n6bEnterReturn`).
- **Owing** (BK07; the sc round C04, 2026-12-22): the live bar's chip, every rider of the night still to pay and the SAR
  (`_rscOwed`: on a bike or back, `_n6bOwing`, plus riders still expected on a ride dated today; not the waitlist or a request
  not approved); its tip splits the two. Its filter is `S.sfStatus='owing'`. Notices and the dashboard still count `_n6bOwing`.
- **Who has a rider open** (BK08): presence on the private topic `staff-desk` (policies on realtime.messages, is_staff() only),
  joined beside staff-ref (`_n6bPresStart` from `setupRefRealtime`, stopped with `_refLiveStop`). Each tab tracks the booking
  its check-in / edit form / return sheet has open (`_n6bPresSet`); others show `.n6b-pres` in the drawer (`_ciPaint`) and,
  since the sc round (C10), a small mark on the row, "Open on Sara's phone" (`.rsc-pres`, `_rscPresTxt`; a folded party for
  any of its riders, `_rscPresGrp`). No table, no reads. Before the migration the join is refused and retried slowly. Specs set `S._n6bPres`.
- `tests/n6-bookings-review.spec.ts`.

## Scanning and check-in round: the roster (2026-12-22)
- **Bulk Check in holds what Express holds** (F09): `_checkinMany` leaves out a waitlisted rider, a ride-group ride's rider
  with no group and a premium bike's deposit still to take (`_rscHeldWhy`: 'wl' / 'grp' / 'dep'), returns them as `.held`;
  `bulkSfCheckin` keeps them ticked, says "3 in · 2 held (deposit, group) · 1 still to pay" on the bar (`S._rscSaid`,
  `_rscBulkNote`, which says the forecast before the tap too) and opens the first held rider's drawer as a batch walk
  (`_rscHeldGo`, `S._ciBatch`).
- **A waitlisted rider's drawer** says it gives them a place (and on a full ride that it goes over) under the title
  (`_rscWlNote`, `.rsc-wlnote`, C07). The drawer and return titles keep "#3 Name" in one `<bdi class="rsc-who">` (C12).
- **Rows** (C05): the action button is solid (the primary's fill), louder than the payment pill; on a bike (yellow) and waitlist (orange) tints are
  apart; the place under the status reads "1 of 6 to come" (`rscPos`, with a tip): the place among riders not here yet.
- **The row's 10 s Undo** stays removed (the owner's D1); the header's Undo keeps its word on a phone down to 360px and its
  name says what it undoes (C06).
- **Week grid** (C08): on a ride dated today it is folded even when the device keeps it open for other nights
  (`_rscTonight`, `_wkGridOn`), until staff open Week on a night (kept as `cq_wk_night`; folding it there forgets both keys).
  The spec helper's `unlockStaff` sets both keys, as the specs read the grid's cards. **Pace line** (M03): "0.4 a minute now", check-ins in the last 10 min / 10.
- `tests/sc-roster.spec.ts`.

## The calling screen (2026-11-18, migration 20261118220500)
The user's pick of the staff Bookings features: "Now-calling screen. A big-screen mode on a staff device, like Ask's big
screen. It shows booking numbers only ('Desk 1: #23'), so the crowd waits without asking."
- **A call** is a broadcast `qcl` `{sid, id, num, desk, at}` on the private topic `staff-desk`, sent over the presence
  channel (`_n6bPresCh`, now with `broadcast:{ack:true}`). 20261107100000 let staff write only presence there; the
  migration adds the policy "staff call on staff-desk" (INSERT, extension broadcast, is_staff()). No table: each device
  keeps the night's calls in memory (`S._qclL`, the latest per booking in `S._qcl`); a refused or unanswered send says
  `qclNotSent` (the call stays on this desk). `num` is what the rider knows (`_qclNum`: I-001, a registration's PM-/PL-/D-,
  else #n).
- **Who can be called** (`_qclOk`): waiting (to be reserved and reserved included), a number, approved where the ride
  approves (an approval ride only once its list is out), the night not over. Call to the desk on the booking's menu
  (`_qclCall`, RS_ITEM 'bk'); Call next in the header's Session group (`_qclNext`: the lowest number no desk has called on
  this device's memory; nobody left says `qclNone` as info). A called waiting row shows `.qcl-pill` "Called 21:04" in
  its status cell (`_qclPill`). Desk number: Settings > This device (`cq_desk_no`, 1-9, default 1).
- **The screen** is `/bookings/screen?s=<sid>` (`SUB_PATHS.queue.screen`, `S.queueView='screen'`): Calling screen opens it
  with `window.open` (a blocked window opens it in this tab). `renderStaffQueue` hands it to `_qclScreen`; `body.qcl-mode`
  hides `#view-staff` and `#topbar`; `_qclOff` puts the panel back (any other queue view, `setStaffTab` to another
  section, Exit). It keeps the screen awake whatever the desk's switch says (`_wakeWant`), starts empty, shows each desk's
  latest number large (the newest marked `.qcl-new`) and the eight before under Called, headings in English and Arabic
  together (constants in `_qclBi`, not keys), numbers only, a WebAudio chime (`cq_qcl_snd`) and Exit.
- Code: the core keeps the pill, the menu entry, the header buttons, the address and the channel hook; the rest is in the
  desk part (`_qclCall`, `_qclNext`, `_qclOpen`, `_qclScreen`, `_qclRx` are entries). `tests/calling-screen.spec.ts`.

## Move N: the ticked riders to another session (2026-11-18, no migration)
Item 2 of the staff Bookings round ("do 2 4 6 7 9 10"). Spec: `tests/bulk-move.spec.ts`.
- The selection row's **Move {0}** (`#bulk-move`, `_bmvOk`): the ticked riders still in line (waiting in any form,
  waitlisted; never on a bike, done, no-show, cancelled, removed, nor a Blood Donation booking); Bookings editors only.
- `_bmvOpen` (desk part entry) opens a centred `_dkSheet`: the session picker (`_bmvTo`: live, not over, not called off,
  not a draft, not an approval ride or Blood Donation, not their own), the target's places left and each moving type's
  (`_bmvFigs`), "Move their whole party" (on, `_partyOf` on that night), "Move N riders" / participants (`_bmvGoLbl`).
- Each row moves exactly as Edit Booking's session change: that code is three shared functions, `_bkRideCols`,
  `_bkMoveCols`, `_bkMoveWrite` (guarded on the status, 23505 renumbered after a fresh read, PAID_MOVE). **Both the single
  and the bulk move now let go of a bike reserved for the old night.** One write per rider through `_saveLane` (never a
  Promise.all, no server function); numbers counted up from this desk's copy so two riders never share one.
- A full session or type asks first (Move anyway / Pick another session). Offline refuses (`_offlineStop`). Moved rows
  leave at once; a refused one comes back ticked, named in the sheet with why (the sheet stays open only then). One Log
  line per rider (kind 'move') and one topbar Undo (`pushUndo`, `_bmvUndo`, guarded). Words: prefix `bmv`.

## New since you last looked (2026-11-18, no migration)
Item 7 of the staff Bookings round. Spec: `tests/new-since.spec.ts`.
- Per device and night: `cq_nwx` {session: when} is the last look, written when the night is left (another night or
  section, page hidden or closed; newest 60 kept); `cq_nwx_ty` {session: {booking: type}} what the night held then
  (newest 12), so a type change or a booking moved onto the night can be told (updated_at cannot: a check-in moves it).
  A visit counts from the PREVIOUS look; a night never opened on the device shows no figure.
- New = registered_at after the look; Cancelled = cancelled_at after it; Changed = another bike type, or on the night now
  and not then. This device's own writes after the look are left out (`_writeErr` landed rows, inserts, the outbox).
- "New N" chip beside Owing (`--nwx-c`); tapping sets the status filter `nwx` (cancelled rows show in it), rows marked
  New / Cancelled / Changed (`_nwxTag`); Seen in the result line resets the look. No bar, no toast.
- The figure, mark and filter are in the core; the look, count and Seen in the desk part (`_nwxBoot`, called through
  `_nwxW`). Also fixed: the Bookings Filters panel was handed a stray '' in place of its spec, so its button never counted
  a filter nor offered Clear.

## Late arrivals (2026-11-18, no migration)
Item 9 of the staff Bookings round. Spec: `tests/late-arrivals.spec.ts`.
- The time to turn up (`_ltrAt`): a gathering ride's gathering time, else the start for `LTR_KINDS` (workshop, event,
  yoga, Defe 5K); never circuit, Petromin or other open-window nights, the pool, blood or the Arena race.
- Late (`_ltrMin`): checked_in_at more than `LTR_GRACE_MIN` = 10 whole minutes after it, Riyadh time, same day; on a
  bike or back only. "Late {0} min" sits in the status cell's second line before `.rq-by` (no new line).
- `lateFlag` beside `noShowFlag` wherever that shows: per account (else phone) over the last five check-ins on sessions
  with a time to turn up, from the second late one, "{0}/{1} late".
- "Late" in the Filters panel's status list and `status:late` / `حالة:متأخر` in the search operators. Core only. Prefix `ltr`.

## Lost and found (2026-11-18, migration 20261118221000)
Item 10 of the staff Bookings round. Spec: `tests/lost-found.spec.ts`.
- Table `found_items` (one row per thing found at a session: what, place, note, photo as a small data: URL, booking or
  account, state kept / collected / disposed, keep_until). Trigger `_found_items_fill` (SECURITY DEFINER) copies the
  owner and name from the booking (always the item's own night) or the account, defaults keep_until to the night + 14
  days, refuses more than a year away, stamps who/when (`_lk_who`). Staff read; `_staff_mod('queue', true)` writes
  (Lockers editors too); admins delete; no anon. `_found_items_broadcast` sends each change on `staff-ref` (event
  `found_items`, photo left out, `has_photo` instead). No foreign keys: a session moves by insert and delete.
- Bookings header Session tools: "Lost and found" (`_lnfOpen`, desk part entry): this session's items, then every item
  still kept (others' and the lockers' items), Add found item (What required, Where, Note, Photo through `_photoSmall`,
  Belongs to, Keep until). Mark collected / donated (painted at once, written guarded on kept), WhatsApp the owner (en+ar),
  Edit. A booking's menu: "Record found item" after Record incident, the booking filled in.
- Lockers > Items lists found items beside the lockers' items; `_lkItemOpen` became a Lockers entry. Before the table
  exists, both say "Waiting for the database update". Prefix `lnf`.

## The code a booking used (2026-11-08)

The owner: "when a code is used show it besides the booking and what type of code it is with a logo". The answer: staff
Bookings rows, the booking and check-in windows, reports and their files, and the rider's ticket.
- **Kinds.** `_codeKindOf(code)`: `rw` the friend's referral discount, `rf` the referrer's free ride, `rb` the bonus,
  `bd` the blood donation free ride, `vl` a volunteer's free ride for an event worked (2026-11-09: `volunteer_session_id` on a
  staff device, the `VL-` prefix on a rider's; the Volunteer badge's raised hand and blue; the free ride cards say it is the
  volunteer's, `_frVl`), `promo` any code staff made - read off the promo_codes row a staff device holds,
  else the prefix; `sat` a Saturday ride code (`ride_code`). `CODE_KINDS` names them (`sat` is `satcF`, "Ride code");
  `_CODE_IC` draws each mark in the rider icons' monoline, `.code-k-<kind>` gives its colour (lighter on dark screens
  and the dark live ticket). `_codeOne(code)`: rw/rf/rb/bd/vl pay for rider 1 alone, on a staff device's booking too.
- **Showing.** `_entryCodes(es)` lists a booking's or a party's codes; `_codeTag(x, full)` is the chip: the mark and the
  code with the kind in its title, or (full) the kind's name too. Staff: `_bkCodes` gives a Saturday code its name,
  `_codeChips(e)` rides in `_ptnChip` (so every place that shows a partner shows the codes: phone cards, the booking and
  check-in windows, the waitlist, History, the hand-over), `_codeCell` is the Bookings table's column (`_listCols.rc`;
  "Ride code" with names alone while every code in view is a Saturday ride's, `rcSat`, else "Code" with each kind
  named), `_codeTxt` the words for a file. The session report has a `code` column (on by default, left out of a sheet
  with no code; the name cell then drops its chips), the roster CSV and History's CSV a Code column. The rider's ticket:
  `_codeRowHtml(e)` on the row that used it, with what it took off the fare.
- **The split trap.** `_entryCodes` keeps two sets: a key built as `'p'+code` read to `scripts/split-staff.mjs` as a
  translation-key prefix (any short literal before a `+`), and kept 847 staff keys starting with p or s in the customer
  half (+14 KB). Build a lookup key without a short literal before `+`.
- `tests/booking-codes.spec.ts`; `tests/saturday-codes.spec.ts` keeps the Saturday case.

## Staff round two outside the roster (2026-11-08)

The user's picks on the round-two mockup (the sidebar of s_bookings, s_dash, the dialog half of s_dialog_speed, s_fixes).
CSS: "ROUND TWO SHELL" near the end of styles.css, staff-scoped, so app.css does not change. Spec: tests/round2-shell.spec.ts.

- **Plum, not violet.** The brand's plum #8C3B6E replaced the framework violet (#7c3aed and its washes) on staff screens:
  `--sf-plum` (edge, ring, event ink), `--sf-plum-ink` (words on a wash), `--sf-plum-wash` (pill), `--sf-plum-row` (row),
  `--sf-plum-line`, `--sf-plum-rgb`, each with dark and booth values (text 7:1 and up). The roster's reserved row and pill,
  the event chips and dots and the roster's event mark read these tokens; never write the violet again. The rider side has
  its own plum (`.ev-event` under `body:not(.view-staff)`); the unscoped `.ev-event` violet is the landing tiles' and stays.
- **The sidebar is quieter than the page** (it replaces the owner's white rail of 2026-10-11, at the user's pick): `--sf-side`
  #EDEDE8 (booth #F2F2F2, dark #0B0D10, a step darker than the content), icons at 62%, the current section the one white card
  with `--sf-sh-1` (a 2px ring in booth), ink words and a green icon. Group headings stay sentence case.
- **The phone shell**: the sections button sits in the top bar's start slot (`position:fixed`, 44px wide), so `--staff-stick`
  no longer adds 48px under 1024px; the bottom bar follows the light and booth themes; only More is lit while the menu is open
  (`_tbRender`: the current tab keeps `aria-current`, not the pill).
- **The Dashboard** leads with one figure (`.dash-hero`: riders today of today's places, a bar of on bikes / done / waiting in
  the roster's status colours through `data-cssv --w`, and its key) and three in a `.dash-kpis` grid (`_figFit` lays it out):
  Collected (the same weekday a week ago only when that session's bookings are on the device, else tonight's Owing), Available
  bikes of the fleet (retired bikes out), Open sessions with the next start. Alerts are `.dash-alert` rows: an `_artIcon` by
  bell kind (`DASH_AL_IC`), the bell's words without their ": {0}", and a `.dash-n` count in the kind's tone.
- **Dialogs name their action.** `confirmDialog` / `askConfirm` take `cancelLabel` for the way out where "Cancel" would read as
  the action (Keep booking); a new dialog's buttons say what they do, never OK, Confirm or Yes. A Submit is never greyed out in
  advance: tapped short it says what is missing (the void and refund reason, the desk waiver), and a field is judged when it is
  left (`data-on-blur`), not per key. Widths: `--sf-dlg-s/m/l` (320 / 480 / 640); a new dialog takes one of them.
- **Printed reports** (report.css, receipt.css) wear the Soft Solid look: IBM Plex Sans and Plex Arabic, sentence case without
  tracking, light table heads, a #16191D banner, 8px screen controls. The report-look rules stand: the title line, `_rpSar`,
  the page-1 zero-margin trick and the light print style.
- **"#n" in a title** is `<bdi dir="ltr">#n</bdi>` (check-in, Return, Edit Booking), or wrapped in FSI/PDI where the title is
  plain text (`confirmDialog` escapes it): in Arabic it read "2#".

## Booking card: a booking's ticket as its rider sees it (2026-11-10)

The user: "add an option on bookings to make staff able to preview it or share as a booking card the same way it
appears on customers account add it to the 3 dots list on each booking".
- **Booking card** is a tile under Booking in every booking's ⋯ menu (every state, and the party row's and party card's
  menus; `RS_ITEM._tcOpen`). `_tcOpen` (in the `desk` part) draws the ticket My Bookings shows for that account:
  `_tcGroup` takes the account's bookings on that night (`_wlKey`, as `_myRideGroups` does; a walk-in party by its
  `_partyKey`), the rides ahead or the rides done, or the booking alone when it is neither (cancelled, a no-show).
- The rider's look is written for a page without `view-staff` (`body:not(.view-staff)`, `#tab-myrides`), so the card is
  drawn in a frame of its own (`_tcDoc`: the panel's own stylesheets, the language and direction on screen, a rider page's
  boxes, `html.tc-still` so nothing moves). The frame is the preview. The page's observers don't reach into it, so
  `_tcReady` paints the code's canvas (`_qrPaint`) and the `data-cssv` values itself.
- `renderBookingTicket(g, {card: true, lk})` leaves out what a rider presses (calendar, directions, Wallet buttons, edit
  and cancel, rate and book again, the wallet pay switch) and the signed-in account's own blood type; `lk` are the
  locker rows staff read (`_tcLockers`, with `lockers(code)`) in place of the rider's `customer_lockers`.
- **The picture** (`_tcShot`): the card's boxes copied with their computed styles (only those a bare page would not give
  them and their parent does not pass down, compared in a blank `.tc-sandbox` frame), `::before`/`::after` as rules,
  pictures and the needed `@font-face` files as `data:` addresses, the code's canvas as a picture, into an svg
  `foreignObject` drawn on a canvas at 3x (less for a very tall card: iOS stops at ~16.7 M pixels). The svg must go
  as a `data:` address: a `blob:` one taints the canvas in both Chrome and WebKit. No library, nothing the page's
  policy refuses. Share (where the browser shares files), Save to device and Copy picture; each is logged.
- `tests/booking-card.spec.ts` (with a run under the real CSP, and a check that the frame's card computes the same look
  as the rider's own My Bookings).

## Booking details (2026-12-30)

The user: "add the ability to edit all type of details of a booking in all types of sessions, for victory lap allow me to
edit if a customer is registered or not and allow me to add a partner to a group if he wasn't added and allow me to change
the category someone is participating in, apply this to all fields in all sessions".

- **The tile** `_bdxOpen` (staff part `bkdet`, `src/js/staff/bkdet.js`; `RS_ITEM._bdxOpen` names no states) is on every
  booking's menu, a completed, no-show or cancelled one too (Edit booking opens only while the booking is open). It is drawn
  in `#vl-staff-host` with the race pop-ups' frame.
- **Fields** (`_bdxFields(e,s)`, each with `cur`, `put` and, when it has them, `opts` / `clean` / `bad`): name, phone and
  email on the booking (not drawn for a first-names-only account or while the booking's personal details are masked); the
  Saturday or Friday group; Run for Her's distance; registered for the race (`race_reg` + `race_reg_at`: the Defe run, the
  Riyadh Marathon Build Up Race, the KAUST Triathlon, the T100 race, the AlUla trip); the AlUla distance (`al_race`); the KAUST
  transport's bike and gate access (`kt_bike`, `kt_gate`, written to the pair's other row too); a partner booking's shirt
  answer (`partner_ask`); a Petromin guest's company (`invite_company`); the time a circuit rider comes (`come_time`); the
  group's name, contact and phone (every row of the `group_id`).
- **Only what staff changed is written**, by staff's own update of `queue_entries` (no migration: none of these columns is
  guarded against staff). A box nobody touched is left alone even when today's cleaning rules would change it. The log line
  says each change, old value to new.
- **More for this booking** (`_bdxMore`): the editors that already existed, opened in its place: Edit booking, Race details,
  the registered question, Pair, Race and team, Transport, Villa, T-shirt size, Desk note, Rider's note, Edit price, Emergency
  contact, Customer. A new per-booking answer belongs in `_bdxFields`, or its editor in `_bdxMore`.
- **Victory Lap** (`src/js/staff/vlap.js`): on a date paid on the organiser's website (`_vlKamin`) the roster chip, the
  check-in panel, Race details and the report say Registered / Not registered (`_vtStaffLbl`; `vl_ticket 'have'`), and the
  chip opens `_vkRegOpen` (the partner's place takes the same answer unless unticked; Not registered writes `'buy'` over a
  `'have'` and leaves an unanswered place alone, `_vkRegCols`). Pair (`_vlPairOpen`) lists the athletes on the date with no
  partner, a booking with no race among them, and finds an account that holds no Doubles place there: that account is booked
  onto the date as a desk add (`_wiInsertRiders`) and put in the team in the same step. The category is Race details' race and
  division, as before. `tests/booking-details.spec.ts`.
