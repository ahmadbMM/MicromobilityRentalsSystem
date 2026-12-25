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

## The Waitlist is a section of its own (2026-11-09)

The owner: "make the waitlist as a separate section not under the bookings page". The staff list that was Bookings'
`managed` view (`renderManagedWl`, the desk's `desk_waitlist` rows and the waitlisted bookings) is the section
`waitlist`: `data-stab="waitlist"` on the rail under Bookings, `#tab-waitlist`, `/waitlist` (STAFF_PATHS, and the
route lists in functions/_middleware.js, service-worker.js, scripts/serve.mjs), G then Q, the `promote` mark.
- **Who opens it**: whoever opens Bookings - `DESK_TABS`, `ROLE_TABS` (manager, leader, owner), admins through
  `_staffSections()`, and `_modIds` adds it to an account list that names `queue` (view and edit), so an older list
  keeps it. The simple phone view leaves it off (`SIMPLE_TABS`), as it left the view off.
- **Drawing**: `renderWaitlist()` calls `renderStaffQueue()`, which draws the section (`_wlSecPaint`) while it is the
  one open, after the work every queue repaint does (the open check-in window, the address, the outbox's overlay), so
  every desk action that repaints the queue repaints the list. The list's title has no Bookings pills under it; the
  roster's pills lost the Waitlist one.
- **Old ways in**: `/bookings/waitlist` opens the section (`_parsePath`), a `queueView` of `managed` or `waitlist` (a
  device that has not reloaded, a spec) sends `renderStaffQueue` there, and `_restoreQueueView` no longer restores it.
  A walk-up handed a bike from the list goes to the list's picked ride while the section is open (`_aimedMw`).
- `tests/desk-waitlist.spec.ts`, `tests/paths.spec.ts`, `tests/queue-view-memory.spec.ts`.

## The Waitlist by bike (2026-12-08)

The user: "divide it into hybrid mountain road pages, when staff adds a booking to waitlist ask him what type of bike do
the customer want allow to select one or more selections and if more than one selection was chosen put them in all
sections in order and make sure all bookings in waitlist show the bike size and customer height".
- **Pages**: All, Hybrid, Mountain, Road, and Other (Kids, a rider's own bike, a ride with no bike; its pill shows only
  while it holds someone or is open). `S._wlPage`, `_wlSetPage`, `SUB_PATHS.waitlist` (`/waitlist/hybrid`, `/mountain`,
  `/road`, `/other`), the pills `_wlPagesHtml` (counts) in `#wl-pg-host`, which a list-only repaint redraws too. A bike
  page has a summary under the pills (`_wlPageSumHtml`): riders waiting, bikes free, and per fitted size waiting vs free.
- **Choices**: `desk_waitlist.bike_types` (text[], first choice first) and `desk_waitlist.height` (migration
  20261209130000, both DBs 2026-12-08). `bike_type` keeps the first choice for every older reader. `_wlChoices(w)` falls
  back to the parked booking's type, else `bike_type`. Road Carbon waits on Road (PREMIUM_TIERS); Any waits on every
  bike page. `_mwGroups` filters by page (`_wlPageMatch`) after the session filter, so a rider keeps their list place
  among the others on every page of theirs, and a position typed on a page moves them among that page's riders only.
- **Every row** (`_wlBikeCell`): height (`_wlHeight`: the booking's, else the row's) or a "No height" button, the choices
  numbered in order with the fitted size on each (`_wlFitTxt`, bikeFit; staff only), the page's choice underlined, bikes
  free of that type and of that size (`_wlFreeBikes`; `_wlFree(sid)` is another, older function), and Change (`mwEditChoice`). The old one-type select is gone.
- **The bike pop-up** (`_wlAsk`, `#wl-ask-modal`, resolves answers or null): one block per rider, type tiles in tap order
  (Any and Own stand alone, `_wlaClean`), height 100-250 cm required unless Own, sizes shown live, Same for everyone on a
  party. Asked by: Move to waitlist (`staffToWaitlist(id, ans)`: the booking then goes on the section too, quietly;
  its undo takes the row off), the picker / ⋯ "To staff list" / check-in window (`mwFromBooking` asks, `_mwPark(id,
  ansBy, quiet)` parks; with answers only the bookings answered for), a typed walk-up (`addManagedWl(ans)`), a saved
  account (`mwPickCustomer(id, ans)`), and Add to waitlist (the form keeps names and phone; Add opens the pop-up, closing
  it returns to the form). A parked booking takes the first choice (`_mwBookingType`, the roster's repricing rule) and
  the height with its size (`_wlBookingTake`). A ride with no bike asks nothing. Passing `null` as the answer skips it.
- **Hand-over** (`_giveDeskBike`): on a bike page the walk-up is booked on that page's choice (`_wlTypeOn`), else the
  first; height from the row, else the account; an unpaid row at its first choice's fare takes the new type's fare
  (`_wlGivePrice`).
- Not folded in: bookings the capacity rule waitlisted stay on Bookings until staff park them (the 2026-09-16 rule).
- `tests/waitlist-by-bike.spec.ts`; `tests/helpers/waitlist.ts` `answerWlAsk` answers the pop-up in specs.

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
