# Breakfast

## The breakfast stop by name (2026-10-05)

The owner: "add the restaurant's name in the session whenever it's added and in the reports and ratings and when
asking the customers to rate". `_bfName(s)` is the breakfast venue in the reader's language (`breakfast_name`,
or `breakfast_name_ar` on the Arabic page when a venue booked on the vendor portal brought one), '' on a ride
without a breakfast or until staff or a venue set one; `_bfAt(s)` says "Breakfast at {0}" (`infoBreakfastAt`,
the rating form's own word for breakfast in every language). It shows on the rider's date card
(`.sess-card-bf`), the single-date view and Details (After), the staff ride chip (`.sess-chip-bf`), the Sessions
card and detail, the reports (the Saturday roster, the session report, close-out, the day sheet; the breakfast
report already named the day's venues), each rating in Analytics (meta line and the breakfast row) and its
picture, and the rating form's breakfast question (`_rgLabel(k,bf)`, `g.bf`). `tests/breakfast-venue.spec.ts`.
- **The breakfast report is by ride, not by date** (the owner, 2026-10-06: "let the breakfast report make me choose
  the session not the date"): Analytics > Ratings > A restaurant picks a Ride (`_rrBfRides`, newest first, each
  "day · restaurant"; `o.sess` '' = the newest, 'all' = every ride with the restaurant filter) instead of a date
  range, and one ride's sheet leaves out the parts that compare rides (`RR_BF_MANY`). The Bookings sheet
  (`printBreakfastReport`) prints the roster's ride alone, no longer every Saturday ride that day.

## The breakfast spot, told at a time staff choose (2026-10-06)

The owner: "add an option for saturday social ride to announce/make the spot and location visible at the time the
staff chooses", then, the same day, "show the meeting point immediately only hide the breakfast spot and location".
- **The database** (migrations 20261006150000, 20261006170000): `sessions.reveal_at` (timestamptz; null = shown as
  soon as staff set it, as before). While it is ahead of `now()`, `list_sessions` - riders' one read of the rides
  (this app, the website, the wallet pass) - returns the ride with the breakfast stop (`breakfast_name`, `_url`,
  `_name_ar`, `_offer_en`, `_offer_ar`), `location` and `route_slug` blank; `meet_url` comes as it is (170000). The
  table's read policy hides the row from everyone but staff until then: the public key can read the table itself and
  the live channel goes by the same policy, and RLS hides rows, not columns. The values are written where they always
  were (the editor, the vendor portal, a template) and staff read the table whole. Nothing runs at the time: the next
  read carries them.
- **Staff** set it under the breakfast picker of the Saturday ride's new-session form and editor ("Announce breakfast
  spot at", `_revealFieldHtml`; `S.newSessReveal` / `S.editSessReveal` hold the box's own `YYYY-MM-DDTHH:MM`, Riyadh
  time, `_revealIso` / `_revealLocal`). Any time is taken, even one after the ride gathers (the owner, 2026-10-06:
  "make me able to choose anytime i want"); a repeat tells each week as long before or after its own day as the first;
  the editor writes it on its own and only when it changed. The Sessions card and its detail say "Breakfast spot hidden
  until ..." (`_revealStaffHtml`).
- **Riders** (`_spotHeld(s)`: the row came without the breakfast stop while the time is ahead, or was read before the
  time and is drawn less than `REVEAL_GRACE_MS` after it; a row that came with it has been told, whatever the phone's
  clock says; on a staff device the clock decides) read "Breakfast spot: announced <when>" (`_revealLine`,
  `_revealWhen`: Today / Tomorrow or the day and date, then the Riyadh time) on the date card, the one-ride card,
  Details (under After) and the ticket, where it stands in for the breakfast block. The meeting point, its button and
  the calendar file's LOCATION are there as on any ride; `_rideRoute` draws nothing while held. `_meetHeld(s)` (held
  and no `meet_url` in the row: a database before 170000, or none set yet) names a meeting point without a link and
  leaves the calendar's LOCATION out, never the circuit. A page holding a ride whose time is still ahead reads again
  when it comes (`_revealArm`, within a day, spread over twenty seconds, through `_rtApply`): no row changes at that
  moment, so no live event would tell it.
- The wallet pass carries the meeting point as usual (it names no breakfast); a held row without one leaves the
  directions and the place out (`_revealAhead`, scripts/wallet). The website mirrors the rider side (mm-platform
  `spotHeld` / `revealWhen` in lib/tickets.ts: Experiences' card and Details, the My Account ticket and its calendar
  file) and reads signed-out visitors' rides through `list_sessions(null, null)` too, since the table hides the held
  row. `tests/spot-reveal.spec.ts`.
- **Held until staff show it (2026-12-24)**, the user on the Riyadh Marathon Build Up Race: "don't show it directly let
  staff show it manually". `reveal_at` 'infinity' (timestamptz): a time that never comes, so `list_sessions` and the read
  policy keep the stop back exactly as for any time ahead and no migration was needed. `_revealManual(s)` is that; it is
  no moment, so `_revealMs` stays 0 (riders read no "announced at" line) and `_bfOff` hides the stop on the rider's page,
  a staff device's too. Staff: the toggle "Hide until I show it" under the announce box (`_revealManSet`,
  `S.newSessRevealMan` / `S.editSessRevealMan`; it empties and locks the box), the Sessions detail's Show now
  (`_revealShowNow`, asked once, writes `reveal_at` null), the editor's own Show now, and the card's line (`revealManualNote`).
  An edit that leaves it alone writes nothing (an older staff page too: 'infinity' reads as no time there and compares
  equal); Clone and Copy a week carry the hold. The website must read it the same way (a time that does not parse is no
  time). `tests/riyadh-buildup.spec.ts`.

## The breakfast spot for members only (2026-11-13)

The owner: "add a switch on the breakfast spot to choose to show it to all booking cards or only members booking cards".
- **Staff**: under the breakfast picker and the "announce at" box of the Saturday ride's (and Run for Her's) new-session
  form and editor, "Who sees the breakfast spot": All bookings / Members only (`_bfMemFieldHtml`, `S.newSessBfMem` /
  `S.editSessBfMem`; a tap sets the buttons in place, no repaint). Stored as `bike_slots._bfm` 1 (`_bfMemSlot`), beside
  `_time`, so no column and no migration. The new form takes the last ride of its kind's choice (`_nsFillBlank`/`_nsCopy`)
  and a template remembers it (`NS_TPL_KEYS`); a template pushed to the nights leaves each night its own (`_nsTplPush`), and
  Copy week carries it. The Sessions card and its detail say "Breakfast at X · Members only".
- **Riders**: `_bfOff(s)` = the mark is on, the ride has a breakfast, the page is not staff's (`S.view`, `_rtStaffDevice`)
  and the rider is not a community member (`_infoMember`, the members gate's own answer; signed out is not one). Then
  `_bfName` is '' (so `_bfAt`: the date card, Details, the rating form's breakfast question), `_commInfoHtml` (the ticket's
  breakfast block) draws nothing, and `_spotSaid(s)` (`_spotHeld` and not `_bfOff`) keeps the "announced at" line off the
  date card, Details, the ticket and the calendar file. The meeting point, the route and `_meetHeld` still go by `_spotHeld`.
  `_infoRepaint` repaints My Bookings too, so a member's ticket shows the spot once the answer comes.
- It is what the page shows, not a secret: `list_sessions` and the table still carry the breakfast columns to anyone who
  can read the row. Making it one would need the columns blanked server-side for non-members (and the live channel).
- The website mirrors it (mm-platform `bfMembersOf` in lib/rides.ts, `bfFor` in lib/tickets.ts: Experiences' card and
  Details, the account ticket and its calendar file, the rating pop-up's restaurant). `tests/breakfast-members.spec.ts`.

## The breakfast pass: the Saturday breakfast is for the riders who rode (2026-12-11)

The owner, after the Saturday ride study (33% of the places given never showed, and "people who booked but skipped the
ride" came to the breakfast MicroMobility pays for; no guests; a rider refused at the door can be let in by staff; Saturday
only). Migration 20261211210000.
- **The database decides.** `list_sessions` hands a `saturday` ride's breakfast stop (name, link, Arabic name, offers) only
  to an account with a booking on that ride that is checked in (`checked_in_at`, active or done) or that staff let in
  (`queue_entries.bf_pass_at`, not cancelled or removed); the announce time (`reveal_at`) still holds for them. The
  `sessions` read policy no longer shows riders a Saturday ride that names a breakfast stop at all (it showed the whole
  row once `reveal_at` had passed), so riders have it only through `list_sessions`. A new rider-side read of sessions must
  not return the breakfast columns.
- **Riders**: `_bfIn(e)` is such a booking, `_bfMine(s)` the signed-in rider holding one on the ride; `_bfOff(s)` is also true
  on a Saturday ride for everyone else, so `_bfName` / `_bfAt` / `_spotSaid` say nothing on the date card, Details, the
  calendar file and the rating form. The ticket (`_commInfoHtml(sess,g)`): a published place not checked in yet reads
  "Breakfast spot: shown here after you check in at the ride" (`.bfp-wait`, `bfAfterCi`); a rider who rode sees the stop
  framed as the Breakfast pass with their name (`.bfp`, `bfPassLbl`) for the restaurant's door.
- **Staff**: the booking's ⋯ menu gives or removes the pass on a Saturday ride's booking that was not checked in
  (`_bfpItem`, `_bfpToggle`: `bf_pass_at` / `bf_pass_by`); the status cell says "Breakfast pass"
  (`_bfpMark`). There is no scan at the restaurant (the owner, the same day: "no need for a breakfast scan step"): the
  door reads the card. `bf_at` / `bf_by`, made for that scan, exist and are not written.
  `my_bookings` gives the rider the time and never who. `tests/breakfast-pass.spec.ts`.
