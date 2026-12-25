# Staff round s10

## Staff round s10: the desk's writes (2026-11-10, migration 20261111180000)

- **No bulk write fans out.** A desk action that writes one row per rider goes through ONE server call that answers per
  row, or through `_saveLane(xs, fn)` (at most `SAVE_LANE` = 3 on the wire), never `Promise.all` over the rows: the web
  layer has ten connections for every device, and a select-all at the rush sent 40 writes at once.
  - `staff_bulk_checkin(p_ids, p_ops, p_at)`, `staff_bulk_return(p_rows, p_at)` and `staff_close_out(p_session_id,
    p_returns, p_done, p_noshow)` run the single-row function for each row (staff_checkin, staff_return through
    `_desk_return_one`, which also writes the return's payment and ride minutes) in its own savepoint and answer
    `[{id, ok, r | code, message}]` (the close-out's rows carry `k`: return / done / noshow, and `lost` for a row another
    desk moved). A guard added to staff_checkin or staff_return therefore covers the bulk calls too: never copy their
    bodies into the bulk functions.
  - Client: `_bwMany(fn, args, ids)` turns the answer into a Map id -> `{data}` / `{error}`, handed to each row's own
    path as a ready answer (`_dqTry(id, ()=>answer, op)`), so a network error keeps that row in the desk outbox with the
    op id it was sent with (a lost answer replays from its receipt). A database without the function (PGRST202) sets
    `S._bwOff` and the rows go one by one in the lane. `_returnWrite(id, markPaid, cond, notes, photo, x)`: `x.prev` the
    row before the caller's paint (what a Discard puts back), `x.op` the op id, `x.pre` a bulk call's answer (the
    payment and minutes were in it, so no second write).
  - The close-out is one `staff_close_out` (one transaction); every rider it could not settle is named in one error bar
    (`coNotSettled`), not only the first. `closeOutSession` and `confirmNoShow` now live in the `desk` staff part.
  - `tests/helpers/supabase.ts` answers the three functions as absent unless a spec stubs them (`tests/s10-writes.spec.ts`).
- **Waitlist numbers are the server's.** `_wl_num_assign` (a BEFORE trigger since 20260922122000) takes max+1 per
  session under an advisory lock and bumps a number another waitlisted row holds. A rider going to the END of the line
  is sent `waitlist_num: null`; send a number only when staff mean that place (the one a row kept, an Undo's).
  `nextWlNum` is a paint-time guess, never sent in an update. Prod held no duplicate (session_id, waitlist_num) among
  waitlisted rows on 2026-11-10; no unique index exists because `_wlApplyOrder` renumbers the line one update per row
  (a reorder RPC would have to come first).
- **One-row actions read one row again.** `_reloadRows(ids, dw)` (dw: also the Staff List rows linked to those
  bookings) after walk-in, To waitlist, Move to main list, park a request, Customer showed, No-show (the rider and the
  one it promoted), payment, approve / unapprove / reject, restore a cancel and Edit price. `loadDataLight` (two months
  of sales on every call) stays for actions that move other rows.
- **Status moves paint first and wait offline**: `_deskMove(e, was, patch, lk, direct)` paints the row, sends the write
  guarded on the status it left (or queues it: outbox kind `move`, its words in `op.lk`), puts the row back and says
  why on it when refused, and resolves 'sent' / 'kept' / null. What the move does after it lands (stock, Staff List
  rows, the log) runs in the caller when sent and in `_dqAfter` when kept. `direct` is for the outbox's own way back
  from a no-show (`_n6bDqBack`): queued behind the check-in it rescues, it would deadlock.
- **A walk-in waits in the outbox too** (kind `walkin`: `op.ids`, `op.rows` as inserted, `op.ents` as painted). Its
  riders stay on the roster through any reload (`_dqOverlay` adds them back), `_dqHas` / `_dqMark` / `_dqRun` treat every
  id of it as the op's, and a second send that hits its own ids (23505) counts as landed.
- **A walk-in for one rider is one dialog**: the form shows Payment (Not paid / Paid / On the house, Paid first) and
  Check In (`saveWalkinOne` -> `_wiCiOne`, which runs the drawer's own `_confirmCheckinRun` without drawing it). What still
  needs asking (a deposit, a refusal) opens the drawer on that rider. Two or more riders keep Add & check in.
- The walk-in's stock hint is empty when the fleet holds no bike of the type (the fleet was emptied in September).
- No-show from the menu asks (a centred confirm, `n6cNsAsk` plus `nsAskWl` / `nsAskLk`) only when it moves the next
  rider up from the waitlist (auto mode, a place freed) or frees a reserved locker; otherwise it is one tap. The X key
  always asks (`confirmNoShow(id, true)`).

## Staff round s10: paint (2026-11-10)
- **One roster paint per frame.** `_qPaintSoon()` (beside `renderStaffQueue`) asks for a repaint in the next animation
  frame; every ask in that frame is one paint, and a direct `renderStaffQueue()` takes any paint still waiting with it
  (it cancels the frame). An action keeps its FIRST paint direct (the row answers at the tap: "paint first, reconcile
  after"); every repaint after an await goes through `_qPaintSoon()`: the check-in drawer's answer and its end, the bike
  picker's check-in, the queued (outbox) check-in, Express, bulk check-in, the row error running out (`_rowTimer`). A
  background repaint of Bookings or the Waitlist (`_renderStaffTab(true)`: `_reloadRows`, the poll, realtime through
  `_rtPaint`) goes through it too, so `_reloadRows`' repaint and the caller's own one after it are one paint. A spec that
  awaits a reload and then reads the roster must use an auto-waiting `expect`, not a one-off DOM read.
- **A realtime echo of a row the device already holds as it reads is not painted**: `_rtMergeRow` answers `'same'` when
  `entryFromDB(row)` stringifies like the held entry (it is still noted for `_rtReplaySince`).
- **A tick redraws what a tick changes** (`_qSelPaint`): `#q-bulk` (built by `_qBulkHtml`, shared with the full paint),
  every `input.rq-chki` (each names its booking in `data-sel`) and the header's box; `_lcStick()` re-measures. Only the
  first tick and the last untick (the filter row and the actions swap places) paint the roster. `toggleSfSelect(id)` is
  still the API; the box itself calls `_qSelClick` on CLICK (it carries Shift): Shift-click ticks or clears every box
  shown from the last one clicked (`S._selAt`). Space on the J/K-marked row ticks its box (`_kbDesk`; a focused button
  keeps its own Space). Waitlisted riders have a box (`_bulkChk`, `_dkYSelOk`): they count for Check in, not No-show.
- **No row Undo after a check-in (the owner's D1).** Every check-in's Log line carries `kind 'checkin'`, `entity
  'booking'`, `entity_id` = ONE booking id (staff_actions columns, via `_saMeta`): the drawer's (pushUndo meta), the bike
  picker's, the outbox replay's, the Petromin page's, and for several riders at once (bulk, a Staff List party, Express
  with a party) ONE LINE PER RIDER through `_ciLogEach(entries)`, "Check In: #n Name", sent in one insert. The group's
  topbar Undo line ("Undo Check-in · N", or Express's "Check In: #1 A, #2 B") carries no meta, so the Log offers no
  second undo for it. An id list in one `entity_id` is never written for check-ins (the column holds 200 characters).
  The count line `logBulkCheckin` is gone. The topbar Undo and the Log's local Undo (`_undoableFor`) are unchanged.
- **"Updated h:mm" in the figures bar** while `_rtLive()` is false (`_lcUpdHtml`, `.q-lc-upd`, small inline text right
  after the numbers, never a bar): the time of `_lastRefresh`. `_tickRefreshLabel` (every 5 s) repaints Bookings when
  the channel's state and the bar disagree; `_autoRefresh` moves the time in place when a poll changed nothing.
- **The "?" list** has one Enter row (`kbEnterRow`), one X row (`kbXRow`), Space (`kbSpaceRow`) and Shift-click
  (`kbShiftRange`); `kbOpenRow`, `n6cKbReturn`, `n6cKbNsRow` and `kbNoShow` are gone.
- `tests/s10-paint.spec.ts`. A throttled-desktop proxy of a phone (Chromium, CPU 4x, 390x844, 40 riders) measured
  Confirm to painted row, a tick and a filter change before and after (numbers in the round's report).

## Staff round s10: desk flows (2026-11-10)

Builder "flows" of the s10 round (items 6, 10, D2, D4 of `reports/Staff website design and function.md`).

- **Saturday check-in (item 6):** Check in and Waiting in `_ciSatRender` are never greyed out for a missing group (the
  staff rule "a Submit is never greyed out in advance"); `_ciConfirmBlocked` no longer looks at the group. Tapped without
  one, `_confirmCheckinRun` says `errPickGroup` in the dialog's `#ci-error`; the first paint focuses the first group
  button when none is picked. The rider side keeps its own choice (Confirm greyed until the waiver tick).
  The Saturday Confirm carries `aria-busy` while its run is out, like the full drawer's, so `_ciRun` repaints after a
  refusal (without it the drawer stayed on "Sending..." with Waiting greyed).
- **A locker paid at the desk (item 10):** the Hand the keys sheet (a rider's show-at-desk QR) takes the fee itself.
  It shows `Payment · SAR n` and a Cash / Card radiogroup when a row is `_lkTillDue`. Nothing is preselected; a Give
  without a pick says `lkPickPay` in the sheet and gives nothing. The keys go through `_lkGive(..., quiet, taken)`
  (`taken`: the fee is not put in the Sales cart). Their fees become ONE receipt of the account through the till's
  own write: `_ctBook(cart, o)` + `_ctBooked(b)` in the cashier part, which `_ctRecord` uses too. That write covers the
  rows, the discount line, the wallet first, the `__cardmeta__` card line, customer_id and the seller, then
  `_salesApply`, stock, the log and `staff_locker_paid`. The session is the rental's ride, else the till's own
  (`_ctCtxNow`, also renderCashier's default now). The desk stays on Bookings. The sheet closes once the last key is
  handed with its fee taken. A refused sale (read-only, storage full) falls back to the old path: the fee goes into the
  Sales cart, `lkGivenTill` warns, and closing the sheet opens the till. The Lockers section's own Give key still puts
  the fee in the cart.
  - The sheet moved out of the core into the **lockers part** (`_lkHandOpen`, `_lkHandDraw` are entries; the core keeps
    stand-ins for the QR read and `_lkRepaint`). `_ctBook`/`_ctBooked` are **cashier** entries. Locker line building is
    `_lkLines(items, pay)` / `_lkLineOf(r)` in the core (`_lkTill` uses them). Call the till's write through
    `_ctBook`. Never write `cashier_sales` rows by hand for a sale.
- **Check in all paid (N) (D2, owner yes):** `_ciAllPaidHtml` under the party steps of the check-in drawer, counting
  `_ciPaidReady(e)`: the party's (or Scan several list's) riders still expected with `paid`. It leaves out a request
  not approved, the waitlist, a deposit to take, a free or ride-group ride, a rider in `_ciBusy`, and a rider whose
  drawer or draft holds a change (type, bike, Pending). It shows for 2 or more, or for 1 who is not the rider open.
  `_ciAllPaid` (desk part) runs Express's one-rider write `_expressCheckinOne` for each, inside `_ciRun`. Each landed
  check-in gets its own `pushUndo('Check In: #n Name', …, {k:'checkin',e:'booking',id})`, as a single check-in does,
  so History > Log can undo it. Riders who owe keep their own drawer: the drawer stays on them, or, when the open
  rider went in, `_ciCloseForNext` + `_ciAfterConfirm` open the party's next rider. Paid stays preselected (D3,
  unchanged).
- **The check-in is one centred pop-up (bkx 15, the owner, 2026-12-08; this replaces the docked panel described below):**
  no side panel at 1024px, no dock at 1280px, `_ciDock()` is gone and the page under it never moves; `body.ci-dock` only
  says a check-in is open (`_wakeSync`). Essentials first: title (marks on one line, `_ciChipsHtml`), height/type, the Bike
  field, "About this rider" (`_ciAboutHtml`), the notes, the waiver line, party steps, Payment (the amount is said ONCE, on
  `#ci-money`; the primary button follows the outcome, see the sc round below), a deposit to
  take, the bike type, the collection area, a locker booked for the rider. `_ciMoreHtml` folds the rest under **More
  details** (`#ci-more-btn`, `S._ciMore`): the Previous/Next chain, Change bike…, the add-a-locker offer, the Status
  radios, Emergency contact, then "Other actions": To staff list / Add a booking. The fold is closed for every rider opened, stands open
  while Status is not Check in, and closing it takes Status back to Check in. A spec that uses a folded block opens it
  first (`S._ciMore=true;renderCheckinModal()`). The desk keys `[` `]` `X` (`_kbDesk`) open the fold when what they press is
  in it. The Saturday ride keeps its three buttons (`_ciSatRender`).
- **The check-in drawer, sc round (2026-12-22, `tests/sc-panel.spec.ts`):** `_ciConfirmLabel` follows the outcome: "Check
  in · Paid" / "Check in · Pending SAR 50" / "Check in · On the house" / "Check in" (free), "Save for later", "Mark no-show",
  "Cancel booking…". An unpaid rider still opens on Paid; while that Paid is untouched an amber `.ci-notcol` line says "Not
  yet collected" (C01). Close / backdrop / Escape go through `_ciUserClose`: with changes against `S._ciSnap0` (`_ciDirty`)
  the draft is kept (type, payment, bike, group, deposit, area); a finger on the backdrop asks first (`ciCloseQ`). Confirm
  is never greyed out for the bike: `_ciLookWait` cuts the debounce, waits for `_ciLookP`, and says a bike that is out or a
  number no bike answers to in `#ci-error`. The deposit is awaited before the drawer closes; refused, `_ciDepFailPaint`
  keeps it (rider in) with Try again (`_ciDepRetry`). Saturday drawer: #number, `#ci-close`, a More with Mark no-show /
  Cancel booking…, and "Check in all with a group (N)" (`_ciRgReady`, `_ciAllPaid('rg')`). Status radios rove with the
  arrows (`_ciOutKey`); payment and type groups are `role=group` with a label. While a phone keyboard is up `_ciVvFit` fits
  the backdrop to the visual viewport. The no-fleet return sheet (`showReturnPayModal`) puts Paid with first and focuses
  Mark paid & return.
- **How a rental was paid is optional (bkx 17, 2026-12-08):** `_PAY_HOW` = cash / card / bank, offered as one tap in the
  pay menu (`showPayMenu` → `_payMenuOpen`, a centred pop-up, no inline position), the check-in (`S._ciHow`,
  `_payHowChips`), both return sheets (`S._retHow`) and beside the bulk Mark paid (`_bulkPayHow`). Plain Paid is still one
  tap and still writes `card` (or keeps a method already said). A transfer to MicroMobility's account is **`bank`**, never
  `transfer`: `transfer` is the organiser's money (`_paidToOrg`), which no total counts, here or in `_mt_core`. `bank` is
  revenue and neither card nor drawer cash (`_mnySplit`). Bulk return and the party / group / History Mark paid still
  write `card`. The pay pill says the method beside Paid (`.pay-how-t`) for cash and bank only: card is what plain Paid
  writes, so every older paid row would say it.
- **The scanner's find box (bkx 16, 2026-12-08):** `#scan-find-q` under the camera (`_scanFindHtml`, not while a check-in
  is open, not for volunteers or the Door): the roster's `_searchHit` over today's bookings; a pick goes through
  `_scanTicket` as a scan of that ticket would, and Check in on a line runs `_expressCheckin` for that rider. Express
  says "No waiver yet" in amber when it lets such a rider in.
- **Docked check-in (D4, owner yes; SUPERSEDED 2026-12-08, see above):** at `min-width:1280px` the check-in drawer sits under the top bar with no scrim.
  The backdrop is `pointer-events:none` and the panel `auto`, so the roster beside it takes taps. `body.ci-dock`
  (set in `_ciPaint`, cleared in `closeCheckinModal`) gives `#staff-main` an end padding of `--ci-dock-w`. `_ciDock()`
  makes the dialog `aria-modal="false"`, and the global Tab handler does not trap it. The focus manager still moves
  focus in, Escape still closes (backdrop `.click()`), and Enter still confirms. Below 1280px nothing changed: the
  drawer over its light scrim (1024+), the sheet on phones.
  - A check-in spec at the default Desktop Chrome size (1280x720) now runs DOCKED: nothing catches a click on the
    backdrop. To test "click outside closes", use a narrower viewport.
- Specs: `tests/s10-flows.spec.ts` (D2, D4), `tests/lockers.spec.ts` (the sheet's payment), `tests/ride-groups.spec.ts`
  (item 6), `tests/checkin-chain.spec.ts` (the panel's height under the top bar).

## Staff round s10: headers (2026-11-10)

Report "Staff website design and function", items 14-17, 28, D5 and D9. `tests/s10-headers.spec.ts`.
- **One section header** (`_shTools(id,o)` beside `_rowMenu` in the core): `o.pri` at most ONE solid primary (and what
  must stay in sight, like a running location share), `o.vis` up to four outline buttons staff use every night, `o.grp`
  `[[heading key, markup], ...]` for More actions (⋯). More opens the booking menu's grouped tiles (`_shOpen` ->
  `showRowMenu`/`_rsBody`, which now takes `items._heads`); the dangerous ones (`btn-red`, `ss-c-red`, `sh-danger`) sit
  at the sheet's foot, a `disabled` button is a disabled tile. The tiles are made from the buttons' OWN markup when More
  opens (`_shItems`), and a tile runs its button by clicking a hidden copy (`_shRun`), so the dispatcher, the handler and
  its arguments are the button's: a new action is just a button in a group's markup, no registry. Rare actions go last in
  their heading's markup. A button whose handler needs to stay on the page (a file field's change) keeps that field on the
  page and the tile clicks it (`#bk-csv-in`, `_bkCsvOpen`).
- **Where**: Bookings (`sh:queue`: + Walk-in solid; Session settings, the Saturday messages, waitlist offers and Close out
  in sight; Add group, Add rider, Reminders, Print report / Day sheet, Bike prep, First-timers, My shift,
  Share my location as leader or sweeper (`_liveAs`) in More - since 2026-12-08 Reset customer password is at the foot of
  Team > Access (`_tmPwdToolHtml`, the same `_scYPwdOk` roles) and Comfortable / Compact is only Settings > Display's switch; the second and third rows are gone,
  a running share stays in the header with its Stop), Sessions detail (`sh:sess`: Edit solid, Open in Bookings), the
  account window (`sh:acct`, in `_n6pAhBar`: Call, WhatsApp, Edit, the wallet, a correction already asked for; Tags,
  Badges, New booking, Ask to correct, Merge, Copy link, Changes in More; `.ah-actions` is only its stand-in until
  People's part is in), a sales receipt (`rc:<id>`: Mark paid while pending, Print; Edit, Share, Changes, Refund, Void),
  Inventory (`sh:inv`) and Analytics (`sh:an`). A new busy header uses `_shTools`, not a wall of equal buttons.
- **Phones (<=767px)**: `o.fold` (a section's header: Bookings, Inventory, Analytics) folds the outline ones into ONE
  "Desk tools" button whose sheet starts with them under `o.visH`; a button with `hide-mobile` stays off a phone's sheet.
  Bookings' title and Desk tools share a row. Bookings' and Sessions' search is a full-width field (`_srchCls` gives
  `srch-wide` for 'q' and 'sess'; the others still fold to an icon). The figures bar puts Owing right after Not arrived
  (CSS `order`, the dots hidden) and fades its scrolling edge. `#tab-queue` ends a floating pair's height above the foot
  (`--fab-h`). Full view stays the default; the floating pair stays.
- **D9**: `_fabKbInit` (from `renderStaffQueue`): `body.fab-kb` hides the floating pair while a search field
  (`input.search-input`, `input[type=search]`) has focus on a phone; it comes back on blur, or when the visual viewport
  grows back to its height while the field keeps focus (the keyboard closed without a blur).
- **Summary sub-views (item 16)**: People's figures and stage tiles are `/people/summary` (`S.communityTab='summary'`,
  `_pplOverview(1)`); the overview opens on the find box and the lists of people. Sessions' figures are
  `/sessions/summary` (`S.sessView='sum'`, a fourth layout; a figure opens the list it names). Both are in `SUB_PATHS`;
  the four route lists are per section, so they needed nothing. A repaint that served "the overview counts" also serves
  'summary'.
- **Account address (item 28)**: `_navSearch` WRITES `?acct=<id>` while the account window is open on People and removes
  it otherwise; `openAccountHistory` and `closeCustomerProfile` call `_pushNav()` on People (a replace, no history
  entry). Copy link copies `/people?acct=<id>`; `/people/a/<id>` still opens.
- **D5**: from 1280px the account window is a side panel under the top bar with no scrim (`#cust-modal>.modal-backdrop`
  narrowed to the end edge), and `body.ah-side` moves the page over so the list stays in view; below 1280 it is the
  centred dialog. `ah-side` is set by `_ahRender` and cleared by `closeCustomerProfile`.
- **Fold budgets at 390x844** (`tests/s10-headers.spec.ts`): Bookings' first roster card at y <= 400 (385-391 measured;
  582 before; 250 would need the search, the saved views or the figures off the first screen), People's first person row
  and Sessions' first session above the tab bar (<= 768; 553 and 513-516 measured). A change that pushes them down fails.

## Staff round s10: lists, filters, saved views, People groups, Team, History log (2026-11-10, migration 20261111180100)

Builder "lists" of the staff website round s10 (report "Staff website design and function", items 30-32, 35, 37-39 and the
owner's D1). Spec: `tests/s10-lists.spec.ts`.

- **Filters are declared, not read off the markup.** `_fPanel(key, main, adv, spec, r)` takes the panel's filters as a spec,
  one `{key, kind, isOn, clear}` each; `_fS(o, 'a b=x', adv)` declares keys of an object (a getter, or S): a key is on while
  it holds anything but its off value (after `=`; without one, empty or `all`), false or an empty list. **Declare `=all`
  for a key whose off value is `all`**: without it Clear writes `''`, which a filter testing `!=='all'` reads as a pick.
  A date range, a typed box or a pill that is one filter is a hand-written entry (`{key, kind, isOn, clear}`). The count is
  `_fOn(spec)`; the regex over the HTML (`_fOnN`, `_F_NOCOUNT`) is gone, and `_fAdv(key, adv, cls, spec)` takes the spec too
  (the report dialogs pass theirs). **A new filter panel must pass its spec**, or its button counts nothing. The closed
  Filters button shows the count and a Clear (x, `.f-clr`, `_fClear(key)`) that clears every filter and redraws with `r`
  (default `_renderStaffTab`; a panel in a dialog passes its own repaint).
- **One toolbar for an office list:** `listToolbar({key, q:{v,fn,ph,id}, pills, f:[main,adv,spec,r], views, sel:{ids,acts},
  csv, extra})` in the core draws search, pills, Filters, saved views, Select and Export (Export only with `_can('export')`).
  With Select on (`S._ls[key]`, a Set; `_lsMode`, `_lsTog`, `_lsAll`, `_lsBox` for the row's tick) the SAME row carries the
  selection: "Selected: n", the actions (verb + count + noun: "Close 3 jobs"), "Select all N matching" (`sel.ids` = every
  row the search and filters let through, not only those drawn) and Done. Never a bar at the foot. Workshop (Close N jobs,
  Assign N jobs), Messages (Close N messages: the inbox has no read mark), Badge requests (Give N badges, Decline N
  requests; each goes the one-request way, with its own log line and undo), Ambassadors, Vendors (requests and venues),
  Team and the Bikes catalog use it. CSV: `_wsCsv`, `_smCsv`, `_ambCsv`, `_bdrCsv`, `_vendorBkCsv`, `_apCsv` (applications,
  both lists). Accounts' select-all always took every match; its button now says so ("Select all N matching", `lsAllN`).
- **Private saved views follow the account:** `staff.prefs` key `views.<section>` through `_prefSet` / `staff_my_prefs`
  (`PREF_SYNC` takes `views.`; the function has accepted that key since 20261009190000), not `cq_views`. The first `_svBar`
  after sign-in moves this browser's `cq_views` up to that account and removes it (`_svMove`). A section keeps
  `SV_MAX` (12) views and under 7800 characters (the function's 8000 a key; a refused key would hold every pref back): a view
  is saved slim (`_svSlim`: only what differs from `_svDef`, the default `_n6pSvZero` puts back). Inventory, Analytics and
  Ambassadors are `SV_SECS` too. Shared views stay in `staff_options` 'views'.
- **People in five groups** (`PPL_GROUPS`): Overview, then Accounts (accounts, flagged, wallets), Membership (applications,
  birthdays), Recognition (badges, titles, the members' page), Activity (activity, referrals), More (tags, duplicates);
  the open group's views in a second row (`.ppl-sub`). Paths are unchanged. "Activities" reads "Members' page" (`acTab`).
- **Team:** a search (name and email) and Filters (role, a section the account can open); each card is headed by
  `staff.display_name` (from `staff_team_more`) with the email under it (`.tm-mail`).
- **History > Log merges on client ids:** `logAction` gives every line a client id (returned; `meta.cid` names it), kept in
  `S.fullLog` and written to `staff_actions.client_id` (dropped after the first refusal on a database before the column). A
  device line is dropped only when the table holds its id; a line from before the ids keeps the old words-and-a-minute match
  against shared lines without one. `pushUndo` keeps the id, so `_undoableFor` finds a line's undo by it.
- **An admin undoes a check-in from the Log on any device (D1):** a shared line with kind `checkin`, entity `booking` and an
  entity_id shows Undo to `_can('undo')`; `_logUndoCi` asks yes/no, reads the booking's status, undoes only a booking still
  `active` (through `_undoCheckinWrite`, guarded on the bike) and else says why ("Already returned", "Already undone", "No
  longer checked in"). The undo is its own line, client id `u:<the line's key>` (its client id, or `id:<id>`), which marks
  the line "Already undone" on every device; the unique index on `client_id` takes one such line. The payment the check-in
  recorded and its deposit go back through `staff_undo_checkin` (below); on a database without it the payment stays.
- **Workshop, Messages and Ambassadors** no longer read their whole list on a repaint a minute on: they ask the head-count
  probe (`_wsPoll` / `_smPoll` / `_ambPoll`, at most once a minute, `W.pAt`), which reads the list only when something changed.
- Migration 20261111180100: `staff_actions.client_id` (text, at most 60), a unique partial index on it. No new table, policy
  or function: the table keeps its `is_staff()` insert/read policies.

## Staff round s10: the shell (2026-11-10)

The rail, Ctrl K, the bell, the Dashboard, unsaved-work guards and confirm buttons (items 26, 29, 33, 34, 36, 40, 41, D7).

- **The rail has six groups** (owner, D7): Today (Dashboard, Bookings, Waitlist, Sessions, Lockers, Volunteers), Fleet
  (Inventory, Workshop, Bikes catalog), Money (Sales, Payments, Store), People (People, Badge requests), Partners & web
  (Vendors, Ambassadors, micromobility.sa, Messages), Admin (Analytics, History, Team, Settings). Markup only: the
  section ids, paths, G-chords and ROLE_TABS did not change. Group keys `snavToday/Fleet/Money/People/Partners/Admin`;
  the old `snavRides/Commerce/Insights/System/Website` (and `dashPplWait`) are unreferenced now and can be pruned.
  `_railShow()` (called by `renderStaffTabs`) scrolls the rail so the open section is in view, once per section and rail
  height, so a rail the staffer scrolled is not pulled back by later repaints.
- **Ctrl K and the Dashboard left the desk's core**: `_gsOpen` and `renderDashboard` start Settings' staff part (every
  account fetches it; a part of their own cost ~0.75 KB gzipped each in lost compression). Commands carry `sc` (their shortcut, drawn as `<kbd class="gs-kbd">` unless the device
  turned shortcuts off) and `a` (aliases matched with the name: the Arabic name from `GS_AKA`, the English name from
  `LANG.en`). Every `SUB_PATHS` view named in `GS_SUBS` is a "Section › View" command (`sub:1`, typed
  for only, not in the empty list), offered where `_gsSubOk` allows (admins' views, History's money views by role).
  A new sub-view: add `key:labelKey` to `GS_SUBS`, and its rule to `_gsSubOk` if not everyone may open it.
- **Office records in Ctrl K** (`_gsOffHits`): badge requests, venues, ambassadors, tags, titles, team accounts, website
  messages, catalogue models, store orders, payments and locker rentals, ONLY from lists already on the device. A list
  not read yet is never read for the search: its section's Go to is listed under "Look in" instead. Records open through
  `_gsGoOff`, calling section code by split names (`'_sto'+'Open'`) so the palette part does not pull it into the core.
  A volunteer hit opens their account window; the volunteer record dialog has an Account button (`_vmAcct`).
- **The bell's office queues** (`NT_KINDS_OFF`, `_ntOffice`): `bdr` (badge requests waiting, `S._bdrRows`), `stoord`
  (store orders paid, `S._stoPaid`), `refowed` (refunds due or failed, `S._payDue`), `flags` (accounts asked to fix their
  details, `S._flags`). `_stoCounts` now reads the waiting orders' and refunds' ids (`id,no,name,paid_at` /
  `id,amount,created_at`, at most 50, with the count) in place of its two head requests. **Applications** are counted
  live by `_appsProbe` (two head requests in `_secPolls`, only while the lists are unread): `S._caWaitN/_laWaitN`; until
  the lists are read the bell shows one count line (`_ntCnt`) when the count rose above the page's first count. Settings
  groups the switches by `NT_GROUPS` (Desk, People, Fleet, Volunteers, Office for any other section). A new kind's
  section decides its group; add its section to `NT_GROUPS` only for a new group.
- **Dashboard**: "Waiting on the office" (`data-dash="office"`, was People waiting) counts applications (list or probe),
  learn sign-ups, birthdays, flagged accounts, badge requests, store orders, refunds owed and open workshop jobs, each a
  link. `_dashWeek()` draws the next seven days that have sessions (booked/places, a fill bar, opens that night's
  Bookings or its Sessions card). A figure the account cannot open gives its place to `_dashRole()` (workshop queue,
  bikes due for service, badge requests, store orders), and without Bookings and Sessions the
  hero is the first of those: a mechanic sees no greyed tiles. Paired cards keep their own height (`align-items:start`).
- **Unsaved work** (`_draftReg(key, tab, dirty, drop)`, `_draftsOn(tab)`, `_draftAsk(tab, go)`): a page with typing not
  yet saved registers itself as it draws (Website texts and sections, the catalogue model editor, Team access drafts,
  Payments settings; the part-timers' hours dialog with tab `''`, i.e. over any section). `setStaffTab` (unless
  `o.lv`) and `_applyNav` (Back/Forward: the address comes back, Leave goes back again) ask in the centred pop-up "Leave
  without saving?" (Keep editing / Leave without saving, red), which drops the drafts. The first registration adds a
  `beforeunload` that asks while any draft is dirty. Volunteer settings save each field on change, so they hold no
  draft. **Rule:** a new staff form with its own Save and a Discard registers with `_draftReg` where it draws.
- **Confirm buttons**: `confirmDialog`'s confirm button is `btn-primary` unless the call says otherwise, and every
  `confirmDialog`/`askConfirm` call must pass `confirmClass` (`scripts/check-confirm-class.mjs`, run by the build):
  `'btn-red'` only for a destructive ask (delete, remove, cancel, no-show, close-out, leave without saving).
- `tests/s10-shell.spec.ts`.

## Staff round s10: trust (permissions, accessibility, targets, Arabic) (2026-11-10)
- **Section rights at the database** (migration `20261111180200_section_checks.sql`). `_staff_mod(mod, edit)` no longer
  passes every section for a NULL list: a NULL view list is the role's sections (`_staff_role_mods(role)`, the page's
  `ROLE_TABS` in the database's ids, derived sections as their parent), a NULL edit list is the view list (or the role's
  map). Ids are read with their aliases (`customers`=`community`=`badgereq`, `vendors`=`fnb`, `sessions`/`lockers`/
  `waitlist`=`queue`, `store`/`payments`=`cashier`). Admins pass, the Owner never edits, disabled/Volunteer fail: unchanged.
  **When you add a section to `ROLE_TABS`, add its id to `_staff_role_mods` in a migration** (tests/s10-trust.spec.ts
  compares the two). Accounts saved since this round hold explicit lists, so a new section also has to be ticked for them
  on the Team page (or given by a migration).
- **Team's Save writes explicit lists** for every role but admin and volunteer (`_tmLists`): the draft's null ("every
  section the role allows") goes out as the role's sections, a null edit list as the view list, the Owner's as `[]`.
  `_modSend` still strips the derived ids (prod `staff_set_access` refuses them).
- **Writes checked by section**: `workshop_jobs` insert = Workshop change, update = Workshop or Sales change (a till void
  takes the payment off its job, `_wsUnpay`); `site_messages` read/update = Messages or the website section;
  `staff_options` insert/update/delete go through `_staff_opt_ok(key)` (biz, dup_ok, acc_report_default,
  community.app_rules, community.wa_group, service_every(_days) admin; session_templates Bookings; birthday_wishes and
  accounts_look_fine People; bike_* lists Inventory or Workshop; inventory lists Inventory; any other key is_staff()).
  **A new shared `staff_options` key gets its section in `_staff_opt_ok`.** The shared saved views (`views`) are checked
  per view by the trigger `staff_options_views_guard`: a view added, changed or removed needs change on its section
  (`sessions`->queue, `logs`->history, `accounts`->community; a section the database does not know is left to is_staff).
  `_devOptSync` (old per-device lists) runs only for an account that may change Inventory.
- **Accessibility gate** (`tests/a11y.spec.ts`, any violation fails): 23 staff tabs in EN and AR (Waitlist, Sessions,
  Lockers, Badge requests, Volunteers, Store, Payments added), `officeFixtures()` with ~20 rows per office list, and the
  account window, Team access card, palette (with results) and bell as dialogs. Contrast fixed: the picked session card's
  green and muted inks, the Sessions layout button, the Inventory out-of-service line, the out-of-service locker's line.
- **A control's name says the words on it** (WCAG 2.5.3, `label-content-name-mismatch`, on by default since axe-core 4.14,
  2026-12-25): an `aria-label` starts with the visible text and adds to it ("Change · Bike and height: Lina"), or the extra words
  are an `.sr-only` span inside the button, or a `title` (read as its description; the roster's Owing chip). An amount in a label is
  `_money(n,_NOISO)`: without it the `<bdi>` tag is read out.
- **24px hit areas** (WCAG 2.5.8): grow a small text button's hit area with padding and give the room back with the same
  negative margin (inline boxes: padding alone), so nothing moves: `.q-sort-btn`, `.ss-th-btn`, `.ss-link`,
  `.bk-attn-link`, `.bdr-who`, `.ca-link`, `.hist-name`. Table checkboxes (16-22px) are left to the spacing exception.
- **Focus not hidden** (WCAG 2.4.11): `_lcStick` writes `--q-stack` on `<html>` (figures bar + selection actions + the
  table's sticky header, 0 when Bookings is hidden; written only when it changes) and the page's `scroll-padding-top`
  adds it to the top bar.
- **Pending rows are said** (WCAG 4.1.3): `_rowPending` says "Sending: #n Name" and, 400 ms after the answer, "Saved:
  ..." for rows not refused, through `_srSay` (the `#toast-live` status region; nothing drawn).
- **Arabic**: the rail names Lockers and Volunteers (they had no line in the label loop; Store and Payments are named by
  `_stoTabLabelSync`); the Store's spec placeholders are translated; `_bdiRuns(text)` = `esc` plus `<bdi>` around phone
  numbers, booking codes and amounts, used for History log lines and workshop prices (roster phones, money via `_money`,
  the account window and the bell were already isolated). Arabic letter-spacing is already 0 for every element
  (`:is(html[lang="ar"],...) *{letter-spacing:0!important}`). Physical properties converted: `.color-del`,
  `.sess-list-scroll`; the rest are symmetric, safe-area, centred or have a `[dir=rtl]` override. Clock formats unchanged (D8).

## Staff round s10: handover notes, incidents, places left per type (2026-11-10, migration 20261111180300)

Items 48-50 of `reports/Staff website design and function.md` (builder "features").
- **Handover notes** (`session_notes`: staff read; `_staff_mod('queue', true)` writes; the author or an admin edits or
  deletes; the database stamps author and time, an edit stamps `edited_at`). Bookings' figures bar ends with
  `_s10Figs()` (one call, inside `#q-live-count`, and after the approval ride's strip): the places left per type, then
  `Notes (N)` (`.snt-chip`), which opens the centred desk sheet (`_sntOpen`, desk part) with the night's notes, newest
  first, and an add box; no toast, no bar. Reads are narrow (`session_id=in.(...)`) and once a page per night
  (`_sntNeed`: the roster's night, today's nights for the bell and the Dashboard); the pop-up reads its night again.
  Another desk's note arrives on the private topic **staff-ref**, event `session_notes`, sent by the table's trigger
  (`_session_notes_broadcast`): `setupRefRealtime` hands it to `_sntRt` by a built name. Never add a poll or a whole read.
  The bell kind `snote` (NT_KINDS, its Settings switch, queue accounts) lists notes others wrote on today's nights; the
  Dashboard card shows today's latest five (no card when there are none).
- **Incidents** (`booking_incidents`: staff read; queue editors write; admins delete; no edits; the database copies the
  booking's session, account and name and stamps who recorded it; `happened_at` never in the future). "Record incident"
  is a ⋯ menu entry (`_incMenu`, RS_ITEM `_incOpen:['ac','warn','ad']`, right after Emergency contact on on-bike and
  done bookings since 2026-12-08), never the row's slot; its label and the sheet's chips carry the count. The sheet (desk part) asks what
  happened with six named buttons, when (now, Riyadh) and a note. The account window's Stats part lists the account's
  incidents (`_incAhSec`); admins have **History > Incidents** (`/history/incidents`, the latest 200; RLS lets an admin delete a row, the page
  offers no button yet).
  A session's incidents are read once a page with its roster (the menu counts), an account's with its window (again
  after two minutes), a booking's when the sheet opens.
- **Places left per type** (`_tylN`): the server holds every booking to the session's places (`_capacity_guard`,
  `spotsLeft`) but a type to its own count ONLY while bikes of it are out of service (`_out_bikes_guard` /
  `_out_bikes_room`); `bike_slots` by type (or the fleet picked) is otherwise not enforced, so "Road 0 left" can still
  be booked online while the session has room. The figure uses the server's counting (`_n6rTypePlaces`, `_n6rHeld`:
  rows not cancelled, removed or no-show, waitlisted too, less bikes out), capped by the session's places left; a type
  staff closed (`closed_types`) shows "closed"; none on an approval ride. The walk-in form's type buttons say it too
  (`_tylWi`). **Since 2026-11-11 the database holds every type to that count** (see "each bike type capped on its own" below).
- Rules: the desk part carries the dialogs and the drawing helpers the core names by a built name (`_s10W`: the bell's
  `_sntBell`, the Dashboard's `_sntDash`, the account window's `_incAhSec`); keep new code there. Language keys for
  booking incidents start with `incd` (a `'b'+` prefix in the People part names every key starting with "b"; `inc*`
  keys are the fleet's bike incidents). `tests/s10-notes-incidents.spec.ts`.

## Staff round s10: the merge (2026-11-11)
- **People's nav is one row of groups.** `PPL_GROUPS` starts with an Overview group whose second row is Overview and
  Summary (`/people/summary`, the figures); Summary is in the nav once, and every old sub-path still opens.
- **Every check-in line in the Log has a client id.** `_logCid()` makes one; `logAction` and `_ciLogEach` (bulk, party
  and Check in all paid lines, one insert) both use it, so the Log's merge and an admin's Undo (`_logUndoCi`, the
  undone mark 'u:<cid>') work for each rider. A new writer of `staff_actions` lines gives each line one the same way.
- **Two side panels at 1280px and up** (the docked check-in, D4, and the account window, D5) share the inline-end edge:
  the one opened last is on top (`body.ci-top` lifts the check-in when it opens over the account window), and the page
  keeps the account window's wider room (`body.ah-side` outranks `body.ci-dock`).
- Budgets after the merge: customer 323.8 / 326, staff half 943.7 / 947 (raised from 931, the round's 51 items), desk
  core 338.8 / 346 (not raised). The `community` part (132 KB) was not split: the core is inside its budget and a split
  does not change the staff half; People's sub-views are drawn synchronously by `renderCommunity`, so a part of their
  own needs their callers made async first.
- Merged with main again on 2026-11-11 (main's Community tab rebuild, volunteer enhancements, the "You're booked" ticket,
  pay hold): the round's four migrations are renumbered 20261111180000-180300 (main's 20261111100000_community_tab took
  the first number); section_checks (180200) now writes its own ledger row. Staff half budget 936 -> 956 (952.3 measured).

## Staff round s10: the look pass (2026-11-11, items 18-25, 27 and D6)

- **Type scale in rem.** `--sf-fs-xs/sm/md/lg/xl/2xl` = 12 / 13 / 15 / 17 / 22 / 28px as rem (the root stays at the
  browser's size, so a phone's text-size setting reaches the staff screens); `--sf-fs-tick` 11px for chart ticks only,
  `--sf-fs-input` 16px for a phone's selects and fields (iOS zooms below 16). `--staff-fs-sm` is `--sf-fs-xs` (13px in
  ar/ur/hi/ne/bn). `body.view-staff` is 15px (was the page's 14px); bare buttons inherit their row's size; b/strong 600.
  Weights 400 / 500 / 600 only; the booth's status words and the waitlist pill are the owner's two 700s.
- **Radius ladder** 4 / 8 / 12 / 14 / 16 / pill (`--sf-r-*`); staff `--r-sm` is 8px (was 6).
- **The build check** `scripts/check-staff-css.mjs` (run by `npm run build:html`; `node scripts/check-staff-css.mjs
  --stats` for a census) fails on a raw px font-size, a weight above 600 or a radius off the ladder in any staff rule:
  a rule `staffSelTest` (split-staff.mjs) keeps out of app.css, or one that needs a staff host (`STAFF_HOSTS`: the
  section panels and the staff dialogs' hosts, whose markup ships hidden in index.html). Exceptions go in
  `scripts/staff-css-allow.json` with a reason; an entry that matches nothing fails too. New staff CSS: use the tokens.
- **Sentence case** in English labels (the en strings, never CSS text-transform; no uppercase or tracking on labels);
  other languages untouched; proper nouns kept. Codes (promo, booking numbers) may stay uppercase.
- **Green** is a primary action or success only: heights, sort headers, the Sessions "today" heading, session-card names
  are ink; the roster's one action slot is a tonal button (booth keeps solid). Payment pills are round.
- **D6 (taken back 2026-12-08, the Bookings round):** D6 reset every state but a no-show to a plain white row with a 3px
  edge. The owner's rule stands again: the WHOLE row or phone card is its state's colour (waiting white, checked in
  yellow, completed green, no-show/cancelled red, waitlist orange, to be reserved fuchsia, reserved violet);
  `row-overdue` (`_rowOverdue(e)`, past `OVERDUE_RIDE_MIN`) is a deeper amber. The start edge has ONE meaning, a
  community member's 3px green (`.cm-row-mark`): no state edge, no partner/tag/blood-donor bands, no party-frame start line.
- **Bookings rows (2026-12-08):** `_rowBtn` picks the button's weight by its action (`_ROW_BACK`: Re-open, Customer
  showed, Restore are `.rq-back`, a quiet outline; forward steps keep the green). The name is the largest text
  (`--sf-fs-lg`; height `--sf-fs-md`). After the name only `_rowMarks` (member, special needs, blacklist, VIP/VVIP,
  blood-donor ride, first ride, still coming, low rating, the Saturday ride-count marks) beside the partner chip, kiosk/invite chips and the
  no-show/late flags; the other tags (`_rowMore`: influencer, food, work tags, IMC, lead, walk-in) are
  in the ⋯ menu's summary (`_rsChips`, with the desk note whole) and the check-in pop-up. A NEW tag's mark goes in
  `_rowMore` unless staff act on it at the desk. Status line 2 wraps to two lines. A folded party shows `_partyProg`
  ("3 of 5 checked in", `partyProgIn`). A refusal (`_rowErrs`) has no timer: it stays until `_rowPending`, a landed
  write (`_rowOk` from `_landed` / the check-in) or the row's dismiss button (`_rowErrX`). Icons `more`, `check`,
  `chev` (`.art-up` turns it) replace the glyphs ⋯ ✓ ▾ ▴ in Bookings: no text glyphs as icons.
- **Bookings' session cards:** the circuit and the National Day ride render `th-plain` (Soft Solid card) with
  `ss-<status>` for the 3px edge; the light event themes stay. Analytics' insight cards are neutral with a state edge;
  its Today band is the Dashboard's `.dash-kpi` tiles; Sessions' detail tiles are an equal grid that wraps.
- **One style each:** section sub-navigation (Analytics views, Sessions layouts, People groups, History, Inventory,
  Volunteers, account window) is underline tabs, never chips; count badges are one spaced pill (`> .num`, `.ah-n`,
  `.vx-tab-n`); selects carry one stroke chevron; `_emptyState(msg,{icon,act})` draws an `_artIcon` + the line + the
  section's next action on staff screens (riders keep the plain line); top-bar icons one size and ink (Lock not red).
- **Dark:** colour dots carry a 1px ring; staff checkboxes are drawn (appearance none, a visible edge); field edges
  (`--sf-ctl`) are .38 white (3:1).

## Staff round s10: People in parts (2026-11-11, item 47)
- **Parts inside a part.** `STAFF_PART_UP` in `scripts/split-staff.mjs` names a part that only ever runs after another
  (one level): its loader fetches the outer part first (`_loadStaffPart`, the generated `STAFF_PART_UP` map in the core),
  so what the two reach - or two parts inside one - stays in the OUTER part instead of going back to the core, and so do
  the strings both name (`partLangKeys`). Cut as plain parts, People's views shared ~36 KB gzipped of helpers with
  Accounts that would all have gone to the core.
- **People's rarely opened views are two such parts, fetched the first time one is opened** (`STAFF_PART_TABS`: none):
  `peopleapps` (Applications: community and learning to ride) and `peoplemore` (Badges, Titles, the members' page,
  Birthdays and its printed week, Referrals, Tags, Duplicates, the customers' activity log, the account report's builder
  and default print, the actions on a group of accounts). The `community` part went from 474 KB raw / 135 KB gzipped to
  189 KB / 57 KB (its Arabic pack 61 KB -> 22 KB): that is what opening People > Accounts fetches now.
- **A view's renderer is a stand-in until its part has come**, answering a promise, not markup. `_renderPeople` passes each
  moved renderer through `_pplPartHtml`: a loading line (`#ppl-part-wait`) in its place, one repaint when the part is here
  (only for the latest ask), and "This view did not load" with Try again when it did not. A NEW People view whose code
  should stay out of Accounts' part: add its renderer to `peoplemore` and wrap the call the same way. Calling a moved
  renderer anywhere else for its markup is a bug (it gives a promise until the part is here); calling it for its effect
  (`renderCustActivity`, `showAccountReportOptions`, `openSegmentActions`, `printDefaultAccountReport`) is fine.
- **A session's report is a part (`sessreport`)**: Print report's options dialog and the sheets it prints or saves (the
  report, its CSV, the breakfast report, the Saturday roster), ~10 KB gzipped out of the desk's core; the desk fetches it
  with its own parts after the first paint (tabs: queue). The day sheet and the close-out stay in the core.
- **Every part stand-in hands over through `_partGo(name, part, args)`** (it reads `window[name]`, a script's top-level
  function): ~100 stand-ins each wrote their body out, 2.5 KB gzipped of the core. A spec that asks whether a function is
  still a stand-in tests `String(fn)` for `_partGo`.
- Budgets after this: staff half 952.9 / 956 (was 952.3), desk core 327.3 / 346 (was 338.9). `tests/people-parts.spec.ts`.

## Staff round s10: night checklists (2026-11-11, migration 20261111180400)

Owner decision D10 ("do it all"), builder "checklist" of the second batch. `tests/s10b-checklist.spec.ts`.
- **Close-night list.** `closeOutSession` (desk part) opens `_ckOpen('close',sid,1)` BEFORE its own question, after the
  outbox block (BK04, kept) and the "nothing to settle" return. The list's Close out (all done) or Close out anyway (items
  open) sets `S._ckPass` and calls `closeOutSession` again, which takes it ONCE; the close-out's confirm then logs
  "Close checklist done" or "Close checklist: closed with N open (...)" after its own line. A new way into the close-out
  needs nothing: every caller goes through `closeOutSession`. A spec that drives a close-out clicks `#desk-sheet .ck-go`
  first (the existing close-out specs do).
- **Automatic items** (`_ckAuto`, the close list only, each with its reason): no one on a bike (bike nights only), everyone
  who owes (`_brOwes`: on a bike, done, or checked in) paid or knowingly left owing (Leave owing per rider, a tick
  `owe:<booking id>`), every locker key back (`_lkSweepCounts(day).out`, the lockers' end-of-night data; "No lockers
  tonight" when the night has none), no unsent changes on this phone (`_n6bCoPending`), the drawer counted (a narrow read
  when the list opens: the day's till closed, or one `till_counts` row). Their words are `ckAuto<k>` (a built key prefix).
- **Staff-ticked items**: `staff_options` key `night_checklists` = `{v, must, open:[{k, lk|l}], close:[...]}`; a built-in
  item keeps its language key (`lk`) until renamed; `CK_DEF` holds the built-in lists. Built-in keys carry behaviour:
  `note` ticks itself when the night has a handover note and links to Notes, `incident` shows tonight's count and links
  admins to History > Incidents, `prep` (Bike prep), `float` (the till), `scanner` (the scanner), `lockers` (Lockers).
  `CK_BIKE` items stay off a night without bikes (no cycling words there). Admins edit both lists (add, rename, remove,
  reorder) and the switch **"The checklist must be complete before Close out"** (off unless set) in Settings > Business
  (`_ckSetHtml`, drawn through `_s10W`); `_staff_opt_ok` makes the key admin-only (re-created from 20261111180200).
  The switch is enforced on the page only (no Close out button while an item is open; `_ckGo` refuses too);
  `staff_close_out` does not read it.
- **Opening list**: "Open the night" in Bookings' More / Desk tools (`shGrpSession`, a night not yet ended) and a Dashboard
  card while today's open night has not finished it (`_ckDash` through `_s10W`, first in the grid).
- **Ticks** are `session_checks` rows (session, list 'open'|'close', item key; unique per night, list and item; stamped
  by the database: `done_by`, `done_by_name` from staff.display_name, `done_at`); staff read, `_staff_mod('queue', true)`
  ticks and unticks (insert / delete; no updates); anon nothing. Every change is broadcast on **staff-ref**, event
  `session_checks` (`setupRefRealtime` hands it to `_ckRt` by a built name). Reads are narrow: the night when its list
  opens, today's nights for the Dashboard, once a page. Never add a poll. Before the table exists a tick stays on the
  device and the list says "Waiting for the database update".
- All the code is in the desk part (`_ckOpen` is its entry; `_ckLoad` names `_ckDash`, `_ckRt`, `_ckSetHtml` so they ride
  there); the core holds only the header button, the realtime line and the two `_s10W` calls (`_s10W` now redraws
  Settings > Business too when the part arrives). Pop-ups are the centred desk sheet; no toast after a tick or a save.
- Budget: the feature costs about 4.9 KB gzipped on the staff half (957.2 against 956 at the time; 952.3 before it) and
  0.1 on the core (339.0 / 346). The budget was not raised here.

## Staff round s10: each bike type capped on its own (2026-11-11, migration 20261111180600)

The owner said yes ("do it all") to holding each bike type to its own places. Builder "caps", second batch.
- **The rule lives in the database** (`_type_full_guard`, trigger `trg_type_full_guard`, BEFORE INSERT OR UPDATE OF
  type_preference, session_id on queue_entries). A booking that takes a place (waiting or active) of a type whose places on
  its session are all taken is refused **TYPE_FULL** (detail: the type; hint: "taken/places"). The count is the desk's
  "places left" figure: `_type_places` (bike_slots by type, sizes summed, or the fleet picked `_bikes`) less the type's
  bikes out, against the bookings of the type that are not cancelled, removed or a no-show, **the waitlist too**. A type
  given no places and none out, 'Any', an own bike, the waitlist and approval rides are never held; a session that counts
  only a total (every session since August) is unchanged.
  - **Riders** are always refused (new booking, move to another session, change of type). One with no other type to
    pick on that ride (every type they are offered full, closed, hidden from them, or Road Carbon for a VIP:
    `_type_room_else`) joins the **waitlist** instead on a new booking or a move, as on a full night; a seat_only booking
    then gets PLACE_GONE as before.
  - **Staff** are refused too unless they said **Add anyway**: the request header `x-mm-type-cap: ok` on the insert
    (supabase-js `.setHeader`), or `set_config('mm.type_cap_ok','1',true)` in a staff function. A staff change of type or
    session on an existing booking passes (the bike handed over at the booth).
  - `_out_bikes_room` now counts the type's places with no bike out too, so promotion (`_promote_next_waitlist`),
    claim-mode offers (`_wl_offer_fill`), `staff_offer_spot`, `customer_claim_spot` and `_session_has_room` never move a
    waitlisted rider into a full type (the next one of another type moves up). `_out_bikes_guard` keeps only the session's
    places less the bikes out; the per-type half is `_type_full_guard`'s. Claim mode may still offer two places of one
    type in a pass (the second claim is answered FULL), as it could with bikes out.
- **Since 2026-12-15 a full type is its own waitlist** (the user: "show on the bike type that it is waitlist and whatever
  is available make it available"; migration 20261215150000). It replaces what this section says of riders below and above:
  - A rider's NEW booking of a full type joins the waitlist (`_type_full_guard`, INSERT only, never the Petromin night);
    a move, a change of type and staff without Add anyway are still refused TYPE_FULL.
  - Riders waiting for a full type take nothing from the session's total (`_wl_type_over`; the app's `_wlTyOver` in
    `spotsLeft`): count places through these, or a Hybrid waitlist closes Road.
  - `seat_only` is asked rider by rider: a party may hold one seated and one waiting rider (`_regPlan`: `tw`, `need`, `all`).
  - The pill says **Waitlist** and can be picked (`_regPillWl`, `_regTyWaits`). It stays shut and Full for a rider already
    on a booking being changed, with several dates ticked, and on the Petromin night. The review marks the rider who waits.
  - The sessions list, the event cards and the info sheet say Waitlist only when Hybrid, Mountain and Road are ALL full, or
    the ride itself is (`_sessWl`; the user, same day). Kids or Road Carbon may still be free inside.
  - A new circuit session opens with the standing places (`JCC_TYPE_CAPS`, total `JCC_TOTAL`, in `_nsFill`; the user, same
    day), not the last night's; clones and templates keep their own. The fleet grows: change them there.
  - A rider who changes type frees the old type's place; a waitlisted one who changes to a type with room moves up.
- **Staff inserts go through `_qIns(rows, c)`** (walk-in `_wiInsertRiders`, group `_saveJccGroup`, community add
  `_commBook`, riders added in the booking editor, the Staff List's `_giveDeskBike`). It asks first when this desk already
  counts the type full (`_capOver`, the riders being added counted too) and again when the server refuses one it did not
  see coming: the centred "Road is full (12 of 12). Add anyway?" (`_capAsk`, askConfirm) with **Add anyway** / **Pick
  another type**. Add anyway sends the header and logs "Added over the Road limit: <names>" (kind `typecap`); Pick another
  type returns `{error:{code:'READONLY'}}`, which `_writeErr` says nothing about, and the form stays open. `c` keeps the
  answer across a retry (a booking number another desk took). A new staff insert of bookings uses `_qIns`, never a bare
  `sb.from('queue_entries').insert`. The desk outbox keeps the answer (`op.cap`) for a walk-in queued offline; a later
  TYPE_FULL there needs attention (Discard and add again; Retry does not override). The kiosk leaves a full type out
  (`_koTypes`): a rider at the kiosk is never asked Add anyway.
- **Add to waitlist, the question's third answer** (the user, 2026-12-24: "yes add the waitlist option to the staff
  prompt"; `capAddWl`, the middle button: `askConfirm`/`confirmDialog` take `altLabel` and answer `'alt'`, and a question
  with three answers stacks them, `.chrome-dact3`). Offered wherever staff add riders (walk-in, group, Add rider, an
  invitation, the booking editor's added riders), never on `_giveDeskBike` (`cap.noWl`: that rider waits on the Waitlist
  already). The riders past their type's places (`_capWlIdx`, counted as `_capOver` counts) are sent `status:'waitlist'`
  with no W number (the server gives the next) and no override header; the others are booked as usual. Staff answer the
  bike pop-up for each of them first (`_capWlAsk` -> `_wlAsk`, prefilled with the form's type and height; closing it
  adds nobody), and once the insert has landed each goes on the Waitlist's bike pages with those choices
  (`_capWlPark` -> `_mwPark`, quietly) and the Log says "Add to waitlist: <name> (<types>)". Pass the caller's own
  entries as `_qIns(rows, c, ents)`: the ones that wait read `'waitlist'` there too, so the form's toast adds
  " · Waitlist" (`_capWlSay`, "2/5" when only some wait) and add-and-check-in skips them. `c.wl` is the answers by row
  place, kept for a retry and spent on success; the booking editor moves it onto its riders (`r.wl`, `r.wla`) and its
  Undo takes their Waitlist rows off. A walk-in queued offline keeps them as `op.wl` and parks on landing (`_dqAfter`).
  A refusal the desk did not see coming offers it too (counted again from a fresh read, else every rider of the type
  the server named). The bike pop-up sits above the forms now (`#wl-ask-modal .modal-backdrop`, `--z-stack`): its host
  comes before theirs in the page. No database change: a staff insert already waitlisted passes every guard.
  `tests/s10b-caps.spec.ts`.
- **Rider screens.** `_capLeft(s, ty)` is the same count on the rider's device; a full type is shut on the picker like a
  closed one and labelled **Full** (`_regTyFull` in `_regTypeShut`; the riders before this one on the form who picked it
  count). When every type the rider is offered is full (`_capAll`) the ride is its waitlist (`_regWlNow`: the Waitlist
  chip, Join waitlist) and every type is a preference again; so is a ride with no place left. A TYPE_FULL race is said on
  the review (`S._capErr`, `.cu-cap-err`, role=alert, above the riders and their Change) and the data is read again, so
  the riders step shows the type Full; picking a type clears it. A reschedule refuses a date where the type is full
  (`rsTypeFull`) before moving anyone. `_errMessage` and `RPC_DESK` name TYPE_FULL (`errTypeFull`).
- **Website: no counterpart.** micromobility.sa/saturday books Saturday rides, which are approval rides (exempt); the
  Experiences page lists prices and links into the booking app; neither has a picker that books a counted ride.
- **Places per bike type on the session form** (no session since September had type keys: the form wrote `_time` and
  `_total` only). In the bike-count mode (`total`) of the add and edit forms, an optional box per bike type the session
  offers (`_tcapHtml`; a closed type is not asked and its number is kept; Own and Any never), saved as a plain number
  beside `_total` (`bike_slots.Road = 2`, `_tcapSlot`): the shape `_type_places` and `_n6rTypePlaces` read. Empty is
  no limit of its own; **0 is 0 places: the type waits** (the user, 2026-12-22, migration 20261222234000: a rider's booking
  of it joins the waitlist, the waitlist never offers it a place, staff are asked Add anyway; the hint under the boxes
  says "Empty: no limit. 0: waitlist only.", the detail line says "Road waitlist"). A fleet picked with none of a type, or
  sizes adding up to none, still says nothing (null) in both `_type_places` and `_n6rTypePlaces`; the website's
  `typePlacesOf` / `typeLeftOf` / `waitingByType` (mm-platform lib/rides.ts) read the same. A sum over the total is said under the boxes (`_tcapOver`, role=status, kept true as either is
  typed); the total still caps the session. State `newSessTypeCaps` / `editSessTypeCaps` (strings as typed); a clone and a
  template carry them (`_nsCopy`, `NS_TPL_KEYS`, `NS_FILL_BIKES`; `NS_TPL_BLANK` clears them for an older template), and
  Copy week copies bike_slots whole. `slotsFormat` still reads such a session as `total` (it checks `_total` first), so
  the check-in picker and the labels are unchanged. The Sessions detail says them (`_tcapLine`: "Places per bike type:
  Road 2 · Hybrid 4").
- The custom header was checked on the production gateway: its CORS preflight echoes `x-mm-type-cap` back.
- Not done: the session list does not say "Waitlist" when every type is full (the step-1 bar, the review and Confirm
  do); the "from" price still counts a full type. `tests/s10b-caps.spec.ts`.

## Staff round s10, second batch: follow-ups, the WhatsApp log, search operators (2026-11-11, migration 20261111180700)

Builder "extras" (the report's three lower-priority ideas; the owner: "do it all"). Spec: `tests/s10b-extras.spec.ts`.
- **Follow-ups** (`account_followups`: id, customer_id (FK to customers, cascade), due_on, note, created_by/_name, created_at,
  done_at, done_by/_name). RLS: People view (`_staff_mod('community', false)`) reads, People change inserts and updates,
  admins delete, anon nothing; `_account_followups_stamp` stamps the maker and, when done_at goes from empty to set, who
  marked it done and now() (the page sends only `{customer_id, due_on, note}` and `{done_at}`). Client (People's part,
  `_fup*`): Follow up is a More action on the account window (`_n6pAhBar`, People change only) and opens a centred
  pop-up in `#confirm-modal` (due date, tomorrow by default; note; "Save follow-up"); the window's Account part lists
  the account's open ones (`_fupAhSec`, nothing when none); People > Activity > Follow-ups (`/people/followups`,
  `S._fupV` open / done) has Mark done and, for admins, Delete. The bell kind `fup` (NT_KINDS_OFF, section community;
  `_ntOffice` calls `_fupBell` by a built name) has one line per follow-up due today or overdue, its id carrying the
  day, so an overdue one comes back each morning until done. The Dashboard's "Waiting on the office" counts them
  (`_fupDue` by a built name). Reads are narrow and scoped (`_fupNeed(scope, ttl)`: 'due' every five minutes from the
  bell, 'c:<id>' with the window, 'open' / 'done' with the list); a read replaces only the rows of its scope (`_fupIn`).
  No poll of its own. Strings start with `afu` (not `fup`: the customer half's `'f'+` prefix would ship every `f…` key
  to riders).
- **WhatsApp sent log**: `_waTap` (core, a capture click listener set once by `renderStaffTabs`) hears every tap on a
  `wa.me/<number>` link on the staff site and calls `_waLog(url, el)` (a Settings part entry). It writes ONE
  `logAction` line (client id, kind `whatsapp`, entity `booking` when it knows the booking, else `account`), labelled
  "WhatsApp: <template or message> · <name>". It reads, in order: `data-wa-t` (a TPL template id, or a language key) /
  `data-wa-c` / `data-wa-b` on the link or around it, the link's `_piiUse` arguments (single or multi-step handler),
  the roster row it sits in (`[data-id]`), else the account holding the number. Helpers that open the chat with
  `window.open` call `_waLog(url, {t, c, b})` themselves (reminders, the run, waitlist offers, the volunteers' team
  message, a selection's message). A share with no number (`wa.me/?text=`) is not logged. **Rule: a new staff wa.me
  link gets `data-wa-t` (and `data-wa-b`/`data-wa-c` when no `_piiAttrs` names the rider); a new `window.open` of a
  chat calls `_waLog`.** The account window's "Messages sent" (`_walAhSec`, People's part) reads `staff_actions`
  kind whatsapp on the account or its bookings (newest 30, again after two minutes) and adds this device's lines not in
  the table yet by client id. History > Log has a WhatsApp pill (`_logCatOf(label, m)` -> 'wa'). Nothing is sent: no
  email, no SMS, WhatsApp still by hand.
- **How a staff search box reads what is typed (`_sxHit`, 2026-12-11).** The user: "when i search for example for amer
  hayan tulimat and i type amer tulimat show him consider the middle name the last name and the opposite and vice
  versa". One matcher answers every staff box (it sits beside `_dkXF` in the desk's core, never in the customer half:
  no customer-half function may call it, the size budget has no room). `_sxHit(value or [values], typed)`: what is typed
  is cut into words (`_sxT`) and EVERY word must be found, in any order, in any of the values, so a middle name may be
  left out and "amer 0555" finds a rider by name and mobile. A word is found (`_sx1`) as written anywhere in the value
  (the `_dkXF` fold); with spaces and marks out (alghamdi / Al-Ghamdi / Al Ghamdi, عبدالله / عبد الله); as another
  spelling of the name (`_sxL`: doubled letters, o/u, e/i/y, ph/f, q/k, a closing h: mohamed / muhammad, amer / ameer,
  yousef / yusuf); with a slip (`_sxD`: one edit from 5 letters, two from 9, never the first letter); and across the
  two scripts by consonants (`_sxK`: عامر / Amer, تليمات / Tulimat, علي / Ali). The loose rules are for words of 4
  letters and more (the two scripts from 2), and never for a word with a digit or an @: a number, an email or a code is
  not guessed. `_searchHit` (Bookings, Waitlist) and `_dkXAcctHit` (every account box) try the whole text, then each
  word by its own field (`_searchOne`). A box that offers a few rows ranks them with `_sxTop(rows, typed, n)` (the name
  itself, whole words, word starts, letters anywhere, a guess). **A new search box calls `_sxHit`, never
  `.toLowerCase().includes(q)`.** The race results search is the database's (`_rr_find`: every word, any order) and is
  untouched. `tests/search-words.spec.ts`.
- **Search operators** (`_sqParse` in Settings' part; the core asks through `_sqOf(q)`, a built name, so a query is
  plain text until the part is in, and null off the staff view): `tag:` (name or id, held now), `type:`,
  `status:waiting|onbike|done|noshow|waitlist|cancelled`, `paid:yes|no` (no = owes, `_brOwes`), `size:`,
  `session:<date part, today, or title>`, `phone:`, `email:`; quoted values; an operator still empty asks nothing; an
  unknown word before a colon stays text; Arabic names and values (وسم نوع حالة مدفوع مقاس جلسة هاتف/جوال بريد; ينتظر
  راكب انتهى غائب احتياط; نعم/لا). `P = {q, ops, b(booking), a(account), r({ph, em, cid, st})}`: an account answers a
  booking's operator through its own bookings. Hooked into `_searchHit` (Bookings, Waitlist) and `_dkXAcctHit` (People,
  its find box, every account picker), Ctrl K (`_gsHits`: bookings and accounts only while operators are in the bar),
  and the office lists' matchers (`_wsHit`, `_smHit`, `_ambHit`, Team's `_tmShown` filter, `_bdrShown`). An operator
  search in Bookings pulls in no party mates. The `?` sheet and the empty palette (`#gs-tips`, outside the listbox) show
  "Search tips". A new list search that should take them: `const P=_sqOf(q); if(P) return P.r({...}) && hit(row, P.q);`.

## Staff round s10: the Door role (2026-11-11, migration 20261111180500)
The owner's D11 ("do it all"): a staff role `door` for people whose only job is checking riders in at the entrance
(helpers at runs, blood drives, the Corniche gate). Label "Door" (`roleDoor`, Arabic البوابة); Team invites one
(`staff_invite`) or switches an account to it (`staff_set_access`).
- **The page.** `goStaff` sends a Door account to `_doorEnter` (part `staff-parts/door.js`, entries `_doorEnter`,
  `_doorPaint`, `_doorScanned`; `STAFF_PART_TABS.door=[]`, so nobody else fetches it). One screen, `#door-page`, made
  after `#view-staff` (which `body.door-mode` hides, with `#topbar-right`; the topbar's language stays): the session
  picker (today's sessions, `_doorSessions`), Arrived / Still to come / Expected, Scan ticket (the desk's scanner;
  `_onScanPayload` hands a Door account's codes to `_doorScanned`), a search (code, booking number, mobile, name, today
  only), the card (the rider and the rest of the party: number, name, marks, staff note, height and size, bike type)
  with Check in or the line that sends them to the desk, and who has arrived. Keys start with `zg` (not `zd`, the
  volunteers'; no core code builds a `'z'+` key). Check-in never opens the next rider: focus goes back to Scan. A card
  opened by the camera keeps it parked and gives it back (`_doorCamBack`) once every ready rider on it is in or the card is
  closed (2026-12-22, S12).
- **Locked.** No rail, menu, sections, ⋯ menu, G-chords or Ctrl K (both key listeners return for a Door account).
  `setStaffTab`, `renderStaffQueue` and `_renderStaffTab` paint the Door screen instead (`_doorShow`); `_navUrl` gives
  `/`; the popstate listener calls `goStaff` (never a staff-half name: the popstate listener is customer-half code, and
  a reference to a part function pulled the whole Door chain into every rider's page); `_doorEnter` replaces the entry
  and pushes one, so Back lands on it again; `goLanding` goes through `_staffHostGate`. Sign out asks first
  (`_doorOut` -> `lockStaff`); another account signing in is the unlock.
- **Who may be checked in here** (`_doorWhy`): waiting, today, approved, a waiver, nothing owed (paid, a free ride, own
  bike, or a price the wallet covered), no deposit to take; a Saturday rider without a group picks one on the card.
  Everything else says why and "send them to the desk". The write is the desk's: one `staff_checkin` with no bike and no
  payment (the outbox when offline), the ride group when picked, a Log line with a client id.
- **The database (enforced, not only the page).** `_staff_is_door()`; trigger `a_door_guard` (named to run before every
  other BEFORE trigger) on `queue_entries` (`_door_queue_guard`: the one write a Door account may make is waiting ->
  active changing only status, checked_in_at, checked_in_by, assigned_bike_id and ride_group, of a rider who owes nothing;
  else `DOOR_UNPAID` / `DOOR_ONLY_CHECKIN`) and on cashier_sales, wallet_ledger, locker_rentals, lockers, locker_items,
  staff_options, customers and sessions (`_door_write_guard`: no write of its own). Both act only at
  `pg_trigger_depth() = 1`, so what other triggers do in a check-in's wake runs as for anyone. NOT on bikes or
  bike_assignments: staff_checkin claims the booking's reserved bike itself. `_staff_cap` gives a Door account no
  capability; `staff_invite` / `staff_set_access` write its lists as the database's own ({queue} / {}) whatever the page
  sends (the page sends null: `_tmLists`), so `_staff_mod` gives it Bookings to read and nothing to change, and the
  section allow-list trap does not arise. `_staff_role_mods('door')` is {queue}.
- **Only the page**: bikes and bike_assignments, bookings' other tables, reading anything staff read (a Door account is
  `is_staff()`), and the waiver, deposit and other-day rules (the server's check is "paid or owes nothing").
- **Not the Volunteer role**, which is unchanged: blood donation only, `is_staff()` false, `staff_volunteer_*`, one donor
  from a ticket or a whole number, never the list. A new role gets an entry in `STAFF_ROLES`, `_roleLabel`, `ROLE_TABS`,
  `_staff_role_mods`, `staff_invite` and `staff_set_access`.
- Size: the door part is 4.5 KB gzipped (its code alone; the core grew 0.4 KB for the hooks). Built locally on 343e558a
  the staff half went 952.3 -> 957.4 KB against a 956 budget, which was NOT raised (the merge step decides).
- Spec: `tests/s10b-door.spec.ts`.

## Staff round s10: the second batch merged (2026-11-11)
- Merged in order split, checklist, caps, extras, door, then main (sports in the account report builder, the community
  form rework, the Back button on Reserve's first step). Migrations 20261111180400 night_checklists, 180500 door_role,
  180600 type_caps, 180700 account_followups follow 180000-180300; each re-creation starts from the one before it
  (180400's `_staff_opt_ok` = 180200's + `night_checklists`; 180500's `_staff_role_mods` = 180200's + door -> {queue};
  only 180500 re-creates `staff_invite` / `staff_set_access` / `_staff_cap`; only 180600 touches `_out_bikes_room`,
  `_out_bikes_guard`, `_promote_next_waitlist`, `_wl_offer_fill`, `staff_offer_spot`). On queue_entries `a_door_guard`
  runs before `trg_type_full_guard` (name order); the type guard fires on insert or a type/session change only, which a
  Door check-in never makes. A Door account has modules_edit {} so `_staff_mod('queue', true)` refuses it the ticks,
  handover notes, incidents and follow-ups.
- People > Activity > Follow-ups stays in the `community` part (not peoplemore): `_renderPeople` calls `_fupList()`
  directly, and the Dashboard / bell read `_fupDue` from it. Its Open / Done switch is the shared underline tabs
  (`cmy-nav`); its empty states and the Door screen's carry `_emptyState(..., {icon})`; the Door's arrived count is the
  shared spaced badge (`.ah-n`).
- `_qIns` (caps) sends one booking as it came (an object), not a list of one: specs read `postDataJSON()` as an object.
- The roster's Code column: under a tight table (Arabic, the booth theme) the code itself is never cut short
  (`.code-cell .code-full` tracks `auto minmax(min-content,1fr)`, the kind's name `width:0;min-width:100%` ellipsizes).
- Budgets: customer 326.1 / 328 (main's), staff half 974.5 / 978 (956 -> 978), desk core 329.1 / 346.
