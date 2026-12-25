# Lockers

## Lockers (2026-11-09, migration 20261109120000)

The owner: a locker renting system linked to accounts from the staff page, by scanning the locker's NFC or typing its
number. One set of lockers (1 to 18, plain numbers; the owner, 2026-11-09, who first said L1, L2... the same day) travels between JCC and Petromin; each carries a label with its number, a QR
and an on-metal NFC chip holding `micromobility.sa/lockers/<code>`. The key stays with staff. Code prefix `lk`,
tables `lockers` and `locker_rentals`.

- **A locker is rented for an evening's period, never longer.** `early` 18-20 (the Open Sports Day run) and `late`
  21-23 (the ride), or `both`, on a JCC night; `pm` 19-21 on a Petromin night (`LK_TIMES`, `_lk_slots`: `pm` and `both`
  take the whole evening). One period costs `lk_price_one` (10 SAR), both `lk_price_both` (15): Settings > Business >
  Lockers, read by the database (`_lk_price`). A session offers lockers when its `lockers` switch is on (the session
  form's "Lockers offered", on by default for a JCC ride and a Petromin night; the migration turned it on for the open
  Sunday/Tuesday rides and Petromin nights) and it is not a free ride (`_lkKind`, `_lk_kind`).
- **The fee is on the booking's bill as an add-on line the database writes**: `{"id":"locker","qty":1,"p":<fee>}`
  (`LK_LINE`), by `zy_locker_line` (BEFORE INSERT OR UPDATE on queue_entries, after `queue_entries_addons_price`
  strips any price a rider's page wrote and before `zz_wallet_follow` reads the amount). It sums the booking's
  rentals that are `on_bill` and reserved, in use or handed back; a rental that changes touches its booking
  (`locker_rentals_follow*`). So Due, the wallet, `_mt_core`, the close-out and every report count it with nothing
  else changed. The page reads the line (`_lkFeeOf`) and never writes it; the stock paths leave it alone.
  `addonLineItems` names it Locker; a ticket lists it in its own lines (`_lkTkHtml`), not with the add-ons.
- **Riders** pick a period (and, for a party, how many, at most one per rider) on the review (`_lkReviewHtml`,
  from `customer_locker_offer`: the kind, the prices, what is left per period). After the booking,
  `_lkAfterBook` reserves them on the first riders' rows through `customer_locker_reserve` (the rider's own,
  waiting or waitlisted, not paid, not a Petromin form registration - `rider_registrations.matched_entry_id`),
  before the Wallet switch so the wallet can pay it too. The summary card beside the review counts it as well (`_regGrandStr`). The ticket says the period and, once staff gave one, the
  number (`customer_lockers`), with Remove until a number is given (`customer_locker_cancel`).
- **Capacity**: the units in service less the live rentals (reserved or in use) taking each slot (`_lk_left`).
  Waitlisted bookings hold a locker too (the owner). Every write locks the evening (`_lk_lock`), so two phones
  cannot give one locker twice; `staff_locker_assign` refuses a unit taken for an overlapping slot or out of service.
- **The booking leads** (`queue_entries_lockers`): cancelled, removed or an unpaid no-show frees a reserved locker
  (the fee comes off); a paid no-show keeps the fee (handed back). A locker in use is never freed by itself: things
  are inside and the key is with staff, so it shows Overdue past its period until staff tap Hand back.
- **Staff**: Lockers is a section of its own (`/lockers`, `renderLockers` in the `lockers` part): tonight's board
  (a tile per unit), `/lockers/reservations`, `/lockers/units` (add L1-Ln, out of service, retire, each tag's link and
  QR label, all labels on one sheet) and `/lockers/history` (60 days). Any evening can be looked at. The check-in has
  a Locker line (`_lkCiHtml`): the number typed or a tag tapped gives it, and a booking with none can be given one
  (on its bill while unpaid, else into the Sales cart). Every booking's menu has Assign a locker (`_lkAssignOpen`, the owner
  2026-11-09): its locker, or one to give; a booking whose night offers none rents it the walk-up way for its account and
  that evening, fee into the Sales cart. Both periods read as one span, 6 PM - 11 PM. A locker's sheet (`_lkSheetOpen`: a tag, a QR, a tile) says who
  has it and gives it to a rider waiting for a number, hands it back or moves it. A walk-up (no booking that night)
  rents from the sheet or the section (`_lkRentOpen`, `staff_locker_walkup`) and pays at the Sales till: the line goes
  into the cart with the account linked. Front desk, managers, owners and leaders have the section.
- **Tags**: `/?locker=L7` is read at boot like `?bike=` (`_readLockerParam`, parked until goStaff, `_lockerResume`),
  goes to an open staff tab over the same channel (`_bikeHandoff` with `kind`), and the scanner reads the QR
  (`_scanLockerUrl`). The website (mm-platform `proxy.ts`) sends a staff phone's tap to
  `staff.micromobility.sa/?locker=<code>` and a rider's to `/lockers?locker=<code>` (the page below, that locker picked). `tests/lockers.spec.ts`.
- **The lockers page, micromobility.sa/lockers (the owner, 2026-11-09 evening; migration 20261109220000).** A QR on the cabinet
  opens it; anyone signs up there (the website's account step) and reserves with no booking. The cabinet is drawn as it
  stands: **three across, numbered across the rows** (1-2-3 on top, 16-17-18 at the bottom), a door per number, free, taken
  for the period's slots, out of service, picked. Tonight and the next 30 days that offer lockers (`locker_evenings`, anon; a
  Petromin night only to a signed-in rider booked on it); one evening's cabinet is `locker_board(day)` (anon: units and the
  codes taken per slot, never who). `customer_locker_book(id, token, day, period, codes, pay)`: **up to 3 per account per
  period**, `pay` `'wallet'` (the whole fee now; never on a Petromin night) or `'desk'` (rung up at the Sales till when the key
  is handed: `_lkGive` puts it in the cart). A wallet payment is an ordinary Sales receipt (`lk-<rental>`, a `paid` locker
  line and the qty-0 `wallet` line, `_lk_wallet_sale`), so reports and refunds need nothing new; cancelling the rental (the
  rider before the key, `customer_locker_drop`, or staff) voids it and `wallet_sale_follow` gives the money back; Hand back
  keeps it. **A reservation never collected stays held until staff free it** (Cancel gives the money back, Hand back keeps
  it). Rentals carry `pay` and `receipt_id`; such a rental holds its locker while `reserved` (`_lkKeyDue`: "Key not given"),
  and `staff_locker_assign` on that number (Give key, or its tag tapped at the check-in) makes it `in_use`. The check-in and
  Assign a locker find a rider's locker with no booking that evening (`_lkAsRental`). My bookings lists the rider's lockers
  with no booking from today on (`_lkOwnHtml`, Remove while the key is not given). Units > Page QR downloads the poster.
- **The review picks the exact locker too** (the owner, 2026-11-09): after a time, the same cabinet (`_lkCabHtml` from
  `locker_board`), one door per rider at most; `customer_locker_reserve(..., p_codes)` holds those lockers on the riders' rows
  (`reserved` with the locker, key at the desk). A page cached before it still calls with four arguments and reserves a
  locker with no number. `_lkNorm`, `_lk_code`: 7, 07, L7 and "l 7" all read 7, so tags written before the letter went still work.
- **A reserved locker is nobody else's** (the owner, 2026-11-09), per time: a locker reserved 6-8 PM is still free 9-11 PM the
  same evening (the owner's answer). Every way in refuses an overlapping holder under the evening's lock; a booking moved
  to another evening takes its locker along only when it is free there (`_lk_booking_follow`, migration 20261109230000),
  else the rental stays reserved with no number. The review reads the cabinet again every 15 s, when a door is picked on
  an older read, and right before booking (`_lkPicksFresh`): a pick someone took meanwhile is dropped and said
  (`lkPickGone`) and the booking waits at the cabinet. The website page reads it every 15 s and on Continue.
- **Round two (the owner, 2026-11-09; migration 20261109233000).** Rider: My bookings' Your lockers is a card per evening
  with the show-at-desk QR (`micromobility.sa/lockers/r/<rental id>`, `_lkOwnHtml`), Change (on the lockers page, signed in
  by `_formHandoff('/lockers?change=<id>')`; `customer_locker_change` moves the locker or the time before the key, a wallet
  payment re-taken at the new fee) and Remove; a ride's ticket names the rider's own lockers that evening (`_lkTkHtml`, the
  website's TicketCard `ownLockers`, both Wallet passes via `customer_lockers`); a name per locker on the page
  (`customer_locker_book` `p_names`); the locker terms open in a pop-up (`LK_TERMS`, `_lkTermsOpen`; the website's
  Terms page is off, its Lockers clause waits there). Staff: the QR (scanner, or `/?lkr=` from the website's proxy) opens
  Hand the keys (`_lkHandOpen`): that account's lockers that evening, Give key / Give all keys, desk payments into the
  Sales cart and the till opened once the keys are given; the board lists Waiting for their key (`_lkArrivalsHtml`) and
  End of night (`staff_locker_sweep`: never-collected page lockers freed, wallet refunded, the ones still out named; also
  on the session close-out, `_lkCoHtml`); Lockers > Items left (`locker_items`: note, photo as a data URL read only when
  opened, kept 14 days after the evening by trigger, Kept / Collected / Donated or disposed of, a WhatsApp message in
  English and Arabic) and Lockers > Report (per evening: rentals, lockers used, occupancy, revenue, not collected; CSV);
  Take out of service asks why and Units > History lists `locker_events` (a trigger on lockers).
- **Staff edit a reservation (the user, 2026-11-10; migration 20261110200000).** Edit on a reservation's row and on the locker's
  sheet opens `_lkEdOpen` (a `lockers` part entry, so the core's sheet calls it through its stand-in): the evening (any day
  from today whose ride offers lockers), the time, the door (those taken for the time greyed), the name and, for a locker
  with no ride booking, the account (`staff_locker_edit`; a ride's locker stays its rider's, LOCKER_ON_BOOKING). The owner's
  answers: anything may change at any time, the key given or not (a locker moved to another evening waits for its key there);
  a change that costs more or less is settled the way it was paid - a wallet payment is re-taken at the new fee (a Petromin
  night or a short wallet: paid at the desk instead), unpaid the price follows (a ride's bill changes), paid otherwise the
  price paid stays and the difference is settled apart: more is `due` and goes into the Sales cart linked to the rental, less
  is given back to the wallet by an admin in the same call (ADMIN_REFUND for anyone else), a card in Payments. Refunds go to
  the wallet, admins only, PIN and manager limit (`staff_locker_refund`, keep = stays free, else cancelled); On the house is
  `staff_locker_house` (operator PIN; a paid one is refunded with keep); WhatsApp the rider is a ready message in English and
  Arabic. `_lk_paid` is what was taken and not given back (a paid ride's bill, its own wallet or card receipt, its till lines).
  **The till links its locker lines**: `_lkTill` items carry `lk` (the rental), and `_ctRecord` sends them to
  `staff_locker_paid` once the receipt is booked, so `locker_rentals.till_lines` lets a refund or a change find them; lines
  rung up before 2026-11-10 are not linked (refunded at the till as before). Money toasts are `info` (seen, not only heard).
  The page reads `house`/`refunded` (`LK_COLS_X`) and reads without them on a database before the migration. `tests/locker-edit.spec.ts`.
- **A booking's locker sits in its Add-ons dialog (the user, 2026-11-10: "i want the locker to be shown on add ons in each booking
  if it was added ... allow the staff to undo or to unassign a locker").** The fee line already counted in the row's Add-ons chip
  but the picker listed stock items only. Staff now see a Locker card on top (`_lkAdHtml`: number, time, key state, fee) with
  **Unassign** while it has a number (`_lkUnassignAsk`: `staff_locker_edit` with `p_code ''` takes the number off, the rental stays
  reserved with its time and fee, a key given is taken back) and **Cancel locker** until it is handed back (`_lkCancelAsk`). The
  picker is in the customer half, so it draws an empty `#lk-ad-slot` and calls `_lkAdFill` (a STAFF_ENTRY); the questions are
  lifted above the picker (`_lkAdAsk`: the confirm sits at z-index 300, the picker at 9500). Assign a locker offers Unassign too.
  No database change. `tests/locker-addons.spec.ts`.
- **Staff edit a booking's add-ons there, the locker too (the user, 2026-11-10: "allow the staff to edit add ons of a customer
  such as lockers").** The Locker card carries the evening's next step (Give a number -> Assign a locker, Give key `_lkGive`,
  Hand back `_lkHandBack`), **Edit** (`_lkEdOpen`: evening, time, number, name, account, on the house, refund, WhatsApp),
  Unassign and Cancel locker; a booking with none on a night that offers lockers gets **Add a locker** (a dashed card). Assign a
  locker and the edit dialog sit at z-index 200 under the picker, so `_lkAdGo` takes the picker away (`S._lkAdBack` keeps the
  booking and the Edit price dialog it came from) and `_lkAssignClose` / `_lkEdClose` bring it back through `_lkAdBackGo` on the
  next tick (Edit opened from Assign a locker keeps it away; a confirm asked as they close is lifted above it). The picker also
  lists add-ons the booking holds that its session no longer offers (taken off the session, or the product deleted:
  `_entryAddonMutate` takes such a line off with no stock to move), more of them only by staff and in stock. A booking that is
  over shows its add-ons with the steppers off; a done ride with a locker line opens its Add-ons from the roster (chip and
  phone card) so the locker is handed back or edited there. No database change, no new words.
- **An automatic locker, and Cancel with no refund (the user, 2026-11-10: "add the ability to cancel locker reservation with no
  refund, whenever a customer books a locker online or not on site assign them an automatic locker so it stays reserved for
  them"; migration 20261111002000).** A reservation held with no number only counted against the evening's places; now the
  database holds a free door at once (`_lk_free_unit(day, period, except)`: a door in service nobody holds for any slot of the
  time; doors already taken for the evening's other slot first, so whole doors stay for 6-11 PM and Petromin nights; then by
  number) wherever a reservation is made away from the desk: `customer_locker_reserve` with no door picked (a page cached
  before the cabinet, or the cabinet not read), a booking moved to another evening whose locker is someone else's there or
  that had none (`_lk_booking_follow`), `staff_locker_edit` moving a reservation to another evening or to a time its door is
  taken for, and `staff_locker_reserve` / `staff_locker_walkup` for a LATER evening (tonight the desk gives the door by tag
  or number, as before; both answer the `code` they gave, which the Sales line names). An Unassign, and a rental left with
  no number on the same evening, stay without one. When no single door is free for the whole time (one taken 6-8, another
  9-11), the rental is still held with no number. The review still asks the rider to pick a door; a picked door taken in
  the last moments (`LOCKER_TAKEN`/`LOCKER_OUT`) is reserved again with none picked (`_lkAfterBook`) and the rider is told
  the one held (`lkGotOther`, from the answer's `lockers`). The migration gave a number to the reservations still to come
  that had none (the rider's own, and staff ones for later evenings). **Cancel locker** on one that was paid for
  (`_lkPaidMaybe`: a paid ride's bill, a wallet or card receipt, till lines; a ride not read here counts as maybe) asks where
  the money goes (`_lkCancelAsk`, two radio cards, Give the money back picked first): back as before, or **No refund**:
  `staff_locker_cancel(..., p_no_refund true)` frees the locker and keeps what was paid - the wallet or card receipt is not
  voided (a card's refund owed, written by `_pay_locker_follow` where online payments exist, is declined), the fee stays on
  a paid ride's bill (`locker_rentals.kept`, which `_lk_line` counts), till lines stay. Nothing paid yet is an ordinary
  cancel (the answer's `kept` says which happened). The reason reads `staff (no refund)`, so the history, which reads without
  the column, shows "Cancelled · No refund" (`_lkKept`, `_lkCxTxt`) and the report counts that money. Any staff; the page
  sends `p_no_refund` only when it is picked, so the old three-argument call still works. Customers' own Remove is unchanged
  (wallet money back). `tests/locker-no-refund.spec.ts`.
