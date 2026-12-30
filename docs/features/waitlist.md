# Waitlist

## Full, no waitlist (2026-11-13)
The user: "add an option to show that a session is fully booked see you on the next session/saturday without hiding
the session so people don't think it has cancelled". Mark Full keeps taking riders onto the waitlist and Close hides the
date from riders; this state stops bookings and keeps the date in sight.
- **Stored**: status `closed` plus `bike_slots._fbk` 1 (beside `_time`; no column, no migration). The database refuses
  a booking on a closed session already, and an old cached app hides the date as any closed one, so nothing can book it.
  `_sessFb(s)` is true only for a closed, marked session that is not called off (`cancelled_at`), not a draft and not
  waiting on its timer (`opens_at`); `_sessShown(s)` = `_sessLive(s)` or that.
- **Riders**: `renderRegister` lists it (`_sessShown`) as a `div.sess-card.sess-card-fbk` (aria-disabled, no radio, at
  full strength so it does not read as called off): "Fully booked" (`sessFbk`) where places are said and "See you next
  Saturday" (`sessFbkSat`, ride kind `saturday`) or "See you at the next session" (`sessFbkNext`) under it; a rider
  holding a place on it sees their own mark instead (`_heldHtml`). It never holds the tab stop, a picked date that turns
  full is un-picked, and a list of full dates alone has no Continue (`_pickable`). The Experiences card keeps the kind's
  mark (`_commMarks`), a featured date keeps its card (Fully booked on it), and Details says Places: Fully booked.
  Not covered: the one-off event cards on the picker (Run for Her, Victory Lap, Arena, blood, National Day, Events) still
  show only while a date is live.
- **Staff**: "Full, no waitlist" (`ssFbkLbl`) among the status tiles of an open or full session, and of a closed one
  still ahead (not called off, not a draft or timed); its own badge in the list and the agenda (`_ssStatusBadge`), and
  Re-open / Close on it (both take the mark off: Close is the plain, hidden close). `toggleSession(id,'fbk')` writes the
  status and the slots in one update, its undo both back. The edit form has it as a fourth status (`S.editSessStatus`
  `'fbk'`). The mark never lingers or spreads: every other status write takes it off (bulk too), Restore brings a
  deleted session back plain closed, a copied week starts without it, a pushed template leaves each night's own.
- Tests: `tests/full-no-waitlist.spec.ts`. Website: the same on micromobility.sa (mm-platform 32504b7e: `lib/rides.ts`
  `fbkOf`, Experiences and Events).

## A rider may move onto a full date's waitlist, asked first (2026-12-30)

The user, 2026-12-30: a change that would move a rider to the waitlist is confirmed first, "telling them clearly what will
happen especially the waitlist and that they would need to wait". This reverses the owner's No of 2026-12-25 to a rider
moving their booking onto a full date.
- A rider may now reschedule onto a full circuit night, change to a bike type with no place left, or add a rider on a
  full night, once they have read that they give up the place they hold, that it goes to the next person waiting, and
  that they have to wait and may get no place. Nothing is changed until the yes; Keep booking leaves it all as it was.
- The database decides who waits (`customer_booking_change`, 20261230200000), not the phone: a place that went while the
  question was open asks again. A rider who takes a wait gets the next W number of the session (`_wl_num_assign`), and
  the place given up is offered or given to the line as a cancel's is.
- Still never shown to a rider: their place in the line, or how many wait. A full type on a Petromin night stays shut.
- The whole of it: docs/features/rider-pages.md, "My Bookings: a change that costs more or waits is said first".

## The Waitlist section is gone; bookings take a W number (2026-12-29)

The user: "remove the whole staff list thing from the staff website, and add a way to assign a new booking card thst is
only visible to staff that starts W1 W2 W3", then "make the w number editable". Their picks: the whole Waitlist section
goes, and the W number is given to an existing booking.
- **Removed**: the section (2026-11-09), its bike pages (2026-12-08), "To staff list", the walk-up rows and every read,
  write and live channel of `desk_waitlist`. The table and its rows stay in the database, unread. `/waitlist`,
  `/waitlist/<bike>` and `/bookings/waitlist` open Bookings, as does a saved `queueView` of `managed` or `waitlist`.
  Waitlisted riders are handled in Bookings, under its Waitlist filter.
- **The W number**: `queue_entries.waitlist_num` plus `w_given` (migration 20261229200000). `_wNo(e)` is the number to
  show: a waitlisted booking's, or one staff gave (`w_given`) whatever the status. One series per session. On a
  waitlisted booking it is also the place in line: W1 is promoted first, so editing it reorders the promotion.
- **Giving and editing**: Give W number / Edit W number in a booking's menu, or a tap on the chip beside the name
  (`_wChip`, `.rq-wnum`): `showWNumModal` offers the next free number, `saveWNum` writes it through
  `staff_w_number(p_id, p_num)` (null = next, 0 = take it off, else that number; `W_TAKEN` when another live booking of
  the session holds it), with a Log line and Undo. Remove is offered on a given number, not on a place in line.
- **Riders never see it**: `my_bookings` leaves a given number out.
- **The bike pop-up stays** (`_wlAsk`, `#wl-ask-modal`): Move to waitlist and an add over a type's places still ask for
  type and height. `_wlTakeAns(id, ans)` puts the first choice and the height on the booking, and an unpaid rider's other
  types in `wl_also` ("or Road").
- `tests/w-number.spec.ts`; `tests/helpers/waitlist.ts` `answerWlAsk` answers the pop-up in specs.

## A circuit night's waitlist collects later (2026-11-03)

The owner: "show jcc waitlisted bookings that they collect their bikes on 9:15 and make it clear that they are
waitlisted". `_wlCollectTime(sess)` is the start plus `WL_COLLECT_AFTER_MIN` (15): 9:15 PM on a 9 PM night, and '' on
every other ride, which keeps its one time. `sessionCollectTime` stays the time for riders with a place. A waitlisted
ticket (My Bookings, the card after booking) says it in `.wl-collect` under a solid amber `.wl-loud` band, a mixed
party on the waitlisted rider's own row, and the landing's card on the night says it too. A session card before
booking still says the ordinary time. The website mirrors it (`wlCollectTime` in lib/tickets.ts, TicketCard.tsx).
`tests/jcc-waitlist-collect.spec.ts`.

**Staff set it per session (2026-11-10).** The owner: "add the bike collection time for waitlist as a field staff can
change from session's settings". The add and edit forms carry "Waitlist bike collection" (`#ns-wlcollect`,
`#es-wlcollect`) beside the bike collection time, on the rides that have one (the circuit and Petromin, not
`_twoTimesSess`). It is stored as `bike_slots._wlCollect`: absent = the default (a circuit night's start + 15, else
none), `''` = a box staff emptied (no time of its own), `HH:MM` = typed. State is `S.newSessWlCollect` /
`S.editSessWlCollect`, null while untouched so the box follows the start (`_wlCollectFollow`, like `_collectFollow`);
`_wlCollectSlot` decides what is written and `_wlCollectEarly` refuses a time before the bike collection time
(`errWlCollectEarly`). Templates (`NS_TPL_KEYS`), a clone (`_nsCopy`) and the form's fill from the last ride carry it.
The website reads it too (`wlCollectSlot` in lib/rides.ts, `TicketSession.wlCollect`). `tests/wl-collect-setting.spec.ts`.

**Never the place in line (2026-11-10).** The owner: "don't tell customers how much is their number in line in waiting
list or anywhere else". A waitlisted ticket says "On the waitlist" and `wlPosNoNumMsg` ("in line for a place"), never
"number N in line"; the party row says "Waitlist". The rank (`customer_waitlist_ranks`, `_wlRanksLoad`) is no longer
asked for, and `wlPosMsg` / `wlLinePos` / `wlRowPos` are gone. The website printed the W serial as the place; it no
longer does. The booking number on the ticket stays (staff quote it at the desk).

**Add-ons folded on the session forms (2026-11-10).** The owner: "hide add on on sessions addition or modification of a
session and clickable makes it open and show the add ons so it doesn't take space". `_sessAddonsFoldHtml` draws one
`.ss-ad-tog` button ("Add-ons offered", how many are offered, a chevron) over `#ns-ad-body` / `#es-ad-body`, hidden
until clicked; `_sessAddonsFold` flips `S.nsAddonsOpen` / `S.editSessAddonsOpen` without a repaint. Opening either
form folds it again.

## Ride reminders and waitlist offers (2026-10-09, R7)

No WhatsApp Business API and no e-mail: every message is a staff-sent wa.me link, and the database keeps what went out.
Migration `20261009225000_reminders_waitlist_offers.sql`; the page works without it (see "Before the migration").

- **Reminders** (Bookings > a ride > Reminders, staff part `remind`: `openRemindSheet(sid, kind)`). Lists the bookings
  `_remTargets` gives (status waiting, not an approval still pending or refused), each with Send (wa.me in the rider's
  language) and a language picker; "Send to the N not reminded" runs Next / Skip / Stop like the segment messages
  (`seg-prog` markup and strings). Kinds `24h` / `2h`; a 24 h one counts as done once any reminder went, a 2 h one only
  after a 2 h one (`_remDone`). Sent = `queue_entries.reminded_at` + `reminded_kind` (`remindedAt` / `remindedKind` in
  `entryFromDB`; `remindedAt` is `undefined` for a row read without the column, which is how `_remColOk` knows to write
  nothing and keep the mark on the device, `S._remLocal`). The rider's language comes from the account's nationality
  (`REM_NAT_LANG`), else English. The message has a "Can't come?" link to `CA_SITE/my-bookings?lang=<code>`.
- **Templates** `remind_24h`, `remind_2h`, `wl_offer` (group `tplgRemind`). Their built-in texts in all ten languages are
  `REM_MSG` in the `remind` part; `_tplDefault` reaches them through `globalThis['_remDef'+'ault']` so the core does not
  pull the dictionary in.
- **Who a freed place goes to**: Settings > Business > The waitlist, `wl_offer_mode` = `auto` (the old
  `_autoPromoteOldestWaitlist`), `staff` or `claim`; **the default is `auto`** (unset = today's behaviour, staff opt in); `wl_claim_min` (5-720, default 30). `_wlMode()`
  reads it (`claim` reads as `staff` while `S._wlNoDb`). In `staff` / `claim` the desk's cancel and no-show paths call
  `_wlAskSoon(sid)`, which opens `openWlOffers(sid)` (a centred dialog: Give the place = the old guarded promotion, by
  hand, with Undo; in `claim` also Offer = `staff_offer_spot`, and the open offers with Send on WhatsApp / Withdraw).
  `_wlLine` / `_wlFree` keep the promotion's rules (no approval ride, no ride that is over, Own bikes only where they take
  a place, `_wlCmp` order). The server's `_promote_next_waitlist` follows the same setting (it promotes only in `auto`;
  in `claim` it calls `_wl_offer_fill`), so a rider's own cancel behaves as the desk does.
- **The bell**: kinds `remind` (from 14:00 KSA the day before a ride with bookings not reminded; `REMIND_FROM_H`) and
  `wlfree` (a ride with a free place and someone eligible waiting, not in `auto`), both in `NT_KINDS` so Settings can turn
  them off; added by `_r7Bell`, which `_ntKindsNow` calls by a built name so the customer half does not carry it.
- **The rider's claim page** `/?claim=<32 hex>` (`_readClaimParam`, `_wlcOpen`, `renderClaim`, host `#wl-claim`): the ride,
  a countdown, Claim my place / I can't come; `customer_claim_get` / `customer_claim_spot(token, decline)`. The token
  waits in sessionStorage `cq_claim` until the page reaches an end state.
- **Database** (20261009225000): `waitlist_offers` (token, status open|claimed|expired|declined|cancelled|closed, staff
  read + update sent_at/status), `_wl_mode()`, `_wl_claim_min()`, `_wl_offer_fill(session)`, `staff_offer_spot`,
  `customer_claim_get`, `customer_claim_spot`, a trigger closing an open offer when its booking leaves the waitlist, and
  pg_cron `mm-wl-offers` every 5 minutes (`_wl_offer_tick`: expired offers pass to the next rider). An expired or declined
  offer is not offered again automatically on that ride; staff may offer it again by hand.
- **Before the migration**: the stub lists the three RPCs in `NOT_YET_IN_DB` and `waitlist_offers` in
  `TABLES_NOT_YET_IN_DB`. Settings shows only Automatic / Staff choose; reminders are marked on the device only.
  Specs: `tests/s1010-remind-*.spec.ts`.
