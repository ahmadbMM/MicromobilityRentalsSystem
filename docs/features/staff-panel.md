# Staff panel

## How the staff panel stays in sync (learned 2026-09-13, performance pass)

- **A realtime event is merged, not fetched.** `_onRt` merges the row a `postgres_changes`
  event carries (`queue_entries`, `sessions`, `bikes`, `inventory`, `desk_waitlist` and, since
  2026-10-09, `cashier_sales`) straight into `S.*` on a staff device and repaints the visible tab.
  Reloading the window per event made every phone re-fetch half a megabyte whenever any other
  phone did anything. Only a row the event could not carry whole takes the debounced reload. A
  `rider_registrations` event is merged by id too (`_onRidersRt`), and ignored on a device that
  never loaded that list. A merge that lands while a reload is on the wire is laid again over its
  answer (`_rtReplaySince`), sales included, so a new table that merges must be replayed after the
  load sets its list.
- **A device's own write re-syncs only the rows it touched.** `_reloadRows(ids)` reads those
  ids plus bike states and merges; it filters the answer to the ids asked for. Use it after a
  single-row write; use `loadDataLight()` only when other rows move too (no-show and cancel
  promote the waitlist and shift numbers).
- **The poll's cadence (`_pollPlan`, a tick every 30 s, paused while the tab is hidden).** With the
  live channel joined as staff (`_rtLive()`): nothing on most ticks, the LIGHT set every tenth
  (five minutes) and the FULL load every thirtieth (fifteen minutes). Without it: light every tick,
  full every tenth. The section lists beside the desk's data (workshop, messages, ambassadors,
  vendors) ride the five-minute tick through their count checks (`_secPolls`), only for sections
  the account can open, and are read whole every fourth full load (an hour).
- **The light reload covers the live nights, merged over what is held.** After the twelve-month
  window has streamed in, `loadDataLight()` asks queue_entries for the last two days (`_qSlice`;
  the whole window every half hour), the sessions from two days ago (`_sessMerge`), the desk list's
  waiting rows plus those settled in two days (`_dwMerge`, paged), and two months of sales, each
  laid over the older rows it holds. The full load reads the sales' year once, then two months
  merged over it, and the whole year again every six hours (`CS_WHOLE_EVERY_MS`), by named
  columns (`CS_COLS`: a column the screens read from cashier_sales must be added there).
- **The staff session's token is renewed only within fifteen minutes of expiry** (`_staffKeepAlive`,
  `TOKEN_RENEW_MS`), checked every ten minutes and on every return to the tab.
- **The boot snapshot leaves the bookings out on a syncing device** (`cq_snapshot` `qIdb`): the boot
  reads them from the IndexedDB copy (`_snapQueue`). Elsewhere it still carries the boot window.
- **A signed-in staff device syncs, it does not re-read (2026-09-24).** `_syncFetch` keeps
  bookings, riders and rider tags in IndexedDB (`mm-sync`) and asks `staff_sync` (migration
  20260924230000) for the rows whose `updated_at` moved since the server clock of its last read,
  less five minutes, plus the keys in `sync_deletions`. Each answer is the WHOLE list as the device
  now holds it (`whole:true`), so callers merge it over nothing. Each list is read whole once a
  day. No function (or a stub's `[]`) turns it off for the page and the old reads carry on. The
  copy is dropped with the unlock (`_syncDrop`). A column the desk reads from `customers` must be
  added to `cust_cols` in `staff_sync` as well as to `CUST_REF_COLS`. Since 2026-10-04 the copy
  is one record per row in `mm-sync-2` (a `meta` record per list plus a store per list keyed by
  `_syncKey`; a change puts and deletes only its rows). The layout is that database's name and
  IndexedDB version; `SYNC_V` still only says what the rows mean. Each answer also names the keys
  it brought (`changed`), and `_qEntries` keeps the entry objects of the bookings that did not move
  (when they still read exactly as their row), while the `S.queue` array is new every time.
- **A short copy must never pass for a whole one (2026-11-10, again 2026-11-15).** Staff devices
  twice showed a fraction of the accounts (105, then 379 of 4,583): the copy held only the rows that
  changed after a whole read began, under a meta that called it whole. Four rules guard it, each
  with a spec in tests/sync-copy-check.spec.ts: `_syncLoad` refuses a meta with neither `fill` nor
  `fullAt` (it never finished a whole read); `_syncSave` writes nothing while `st.fill` is set (a
  whole read writes its own pages and meta); `_syncCheck` counts each list against the server (one
  HEAD request) at the first answer after a load, every ten minutes after (`SYNC_CHECK_EVERY_MS`;
  a check it could not make is retried in a minute) and at Sync now (`_syncRecount`, a
  `STAFF_ENTRY`), reading a short list whole at most once per half hour; and a page IndexedDB
  refused marks the copy for a whole write. Any new path that writes the `meta` record must keep
  these: it writes `fullAt` only for a copy that is whole, and `fill` while one is part-read.
- **A customer's device is cheap to keep open.** It joins only `sessions` and `bikes` on the live
  channel (`_rtTables`), ignores bike events outside My Rides, reloads at most once per
  `RT_CUST_GAP_MS` (`_rtCustWait`), and in secure mode never asks for the staff-only lists
  (`_custOnly`). `goStaff` rebuilds the channel with the staff tables (`_rtEnsureMode`).
- **Paint first, reconcile after.** Check-in, bulk check-in, no-show and return set the local
  row and call `renderStaffQueue()` before awaiting any reload. Keep that order in new actions.
- **Hot helpers are cached.** `shortDate` memoises per language; `_decidedByPerson()`,
  `_qBySession()` and `_qGet(id)` are per-load indexes keyed on the `S.queue` array identity, so
  replace the array (`S.queue=q.slice()`) after an in-place mutation you want them to see.
  `_sessGet(id)` is the same over `S.sessions`, `_ctRowsFor(cid)` over `S.customerTags`: use them
  instead of a `find`/`filter` per row. (2026-10-04)
- **Analytics is built once per state (2026-10-04).** `renderAnalytics` keeps its markup under
  `_anModelKey()` (the lists by identity, a sum over the booking fields desk actions edit in place,
  the bike states, every setting it reads, the language and whether its pack has loaded) and only
  the sub-view on show is in the page; the others are drawn from `_anCache` when picked (Growth and
  Ratings are not even computed until then). A spec that reads a card must open its view first
  (`setAnView('revenue')`). A new input of the page goes into `_anModelKey`, or it will not repaint.
  Inside the build `_cashScope` indexes the sale lines per session.

### Staff queue: what a repaint has to keep (2026-09-15)
- `S._partyOpen` (a Set of party keys) and `S.sfShowFinished` are in-memory UI state: a party
  reads as one row until opened, finished parties fold to one line. `_partyIsOpen(k)` is also
  true while a search is running, and parties never fold on an approval ride (approvals are
  per rider). Specs that drive party members call `_partyOpenAll()` or search first.
- `renderStaffQueue()` repaints the open check-in modal too (its amounts are read from the
  rows), holding off only for 1.5s after a keystroke in `#ci-bike` (`S._ciTypedAt`).
- Removing a shell image means three edits: the markup, `service-worker.js` SHELL, and the
  required list in `scripts/assemble-dist.mjs` — CI's "Assemble dist" fails otherwise.
- `queue_entries.to_reserve` (migration 20260915120000) is a staff mark read straight off the
  table; `entryFromDB` maps it to `toReserve`. `reserveBike()` sends `to_reserve:false` only when
  the rider carries the mark, so a client from before the column never sends the field.
- Reserve bike needs no bike (2026-10-07, migration 20261007160000): `queue_entries.reserved` is a reservation with no
  fleet bike chosen and `reserved_bike_no` the number typed for it when the fleet has no such bike (`reserved`,
  `reservedBikeNo` in `entryFromDB`). `_isReserved` is waiting plus either kind; `_reservedWhat` is what the roster
  shows under the badge. The picker's Bike number field (`_bkmNoInput`, `S.modalBikeNo`) picks a fleet bike by its
  number like tapping its row (a tapped row fills the field); a number the fleet has but cannot hand out is refused
  with the bike's status. `reserveBike()` and `_releaseReserved()` send the two columns only when they change, so a
  fleet bike on a booking that never had the other kind still writes `assigned_bike_id` alone.
  `tests/reserve-no-bike.spec.ts`.

## Addresses: every section and sub-view has its own path (2026-09-27)
- The router lives beside `_pushNav` in `app.src.html`: `STAFF_PATHS` (staff tab → first
  segment: `/bookings`, `/sales`, `/inventory`, `/website/bikes`…), `CUST_PATHS` (`/reserve`,
  `/my-bookings`, `/account` with its parts `/account/stats` and `/account/badges`, `ACC_VIEWS`; the event picker is
  `/`) and `SUB_PATHS` (a sub-view's second
  segment: `/bookings/riders`, `/community/applications`, `/history/log`). `_pathFor`,
  `_parsePath` and `_setSub` are the only places that know the mapping; state ↔ address goes
  through them. Bookings stays date-less; a picked ride travels as `?session=<id>`.
- The same list is repeated, deliberately, in `functions/_middleware.js` (`APP_ROUTE`: a 404 for
  one of these addresses is answered with the app; `STAFF_ROUTE`: the live customer host sends a
  staff address on to `staff.micromobility.sa`), in `service-worker.js` (the shell is served for
  these paths, but only a fetch of `/` is ever stored under the shell key) and in
  `scripts/serve.mjs` (the test server). `tests/paths.spec.ts` fails when the four disagree, so
  a new section is added in all four, then in `tests/paths.spec.ts` if it has sub-views.
- A sub-view needs a branch in `_subOf` (its last `else` reads the catalogue's view) and in `_setSub`, and
  whatever switches it calls `_pushNav()`, itself or through a renderer that does. Since 2026-10-05 Analytics' views
  are `/analytics/<view>` (`SUB_PATHS.analytics`, `S.anView`, `setAnView`). Sessions' three layouts are its
  sub-views since it became a section (2026-11-06): `/sessions` (cards), `/sessions/table`, `/sessions/calendar`
  (`SUB_PATHS.sessions`, `S.sessView`); the old `/bookings/sessions[/calendar]` open them (`_parsePath`). Filters,
  sorts, layouts that keep the same page, form modes and popups have no address.
- **People's Community desk (2026-11-30, the owner: regroup the rail).** Chat, Ask, Badge requests and Testimonials left
  the rail (28 -> 24 entries) and are People's sub-views at `/people/chat`, `/people/ask`, `/people/badge-requests`,
  `/people/testimonials` (`PPL_DESK`, `PPL_DESK_SEG`; `_pathFor` / `_parsePath`). They keep their section ids, so rights
  (`_staff_mod`, staff_set_access's list), G-chords, Ctrl K, the bell and `setStaffTab('chat')` are unchanged, and their old
  addresses open them (the first paint writes the new one). Each draws `_pplDeskHead(tab)` (People's group row with the
  Community desk lit, then the desk's own tabs) under its title; People's rail button is lit on them, shown to an account
  that can open any of them (`_railTabOk`), and its number adds theirs (`_pplTabLabel`, `_pplRailSync`). Every rail number
  goes through `_railBadge` (99+ above 99); a section's rail name and number through `_railCount`.
- **The rail's rule and its second fold (2026-12-08, the owner: "Fold them").** A new feature is a VIEW of an existing
  section unless it has its own daily queue: do not add a rail button for it. The rail went back from 29 to 24: Results and
  Surveys joined People's Community desk (`PPL_DESK`: `/people/race-results`, `/people/surveys`); Custom bikes and Merch
  are views of the Store (`/store/custom-bikes`, `/store/merch`) and Safety feedback a view of Care (`/care/safety`)
  through `SEC_FOLD` / `SEC_FOLD_SEG`. As with the desk, every one keeps its section id: rights (`_deskTabOk` by its own
  id, staff_set_access's list untouched), `setStaffTab`, the bell and Ctrl K (named "Store › Merch") are unchanged, and
  the old addresses (`/race-results`, `/surveys`, `/custom-bikes`, `/merch-orders`, `/safety`) open them, the first paint
  writing the new one; `STAFF_PATHS` and the APP_ROUTE / STAFF_ROUTE lists keep the old segments for that. The parent's
  rail button is lit on its views, is shown to an account that can open any of them and then opens the first
  (`_railTabOk`, `_secFoldTabs`), and its number adds theirs (`_secFoldWaits` in `_stoTabLabel` and `_crRailSync`).
  `_secFoldRow(tab)` draws the row (the section, then its views) under the title of Care and of each view; the Store's
  own page ends its group row with them instead (`_secFoldPills`: no row to spare on a phone). An account with one of
  them alone sees no row. To fold another section: add it to `SEC_FOLD` (or `PPL_DESK`), draw the row
  in its renderer, remove its rail button, and point its rail-sync at the parent's.
- Asset addresses in the app are root-relative (`/styles.css`, `/vendor/…`, `/lang/…`): a page
  at `/bookings/riders` must still find them. Never write `./x` in the source.
- The suite runs on `node scripts/serve.mjs` (Cloudflare Pages + the middleware, stood in for),
  not Python's http.server, which 404s a reload on `/bookings`. `npm run serve` is the same.

## The staff half is a separate file (2026-09-27)
- `npm run build:html` now writes TWO generated files: `index.html` (the customer half, inline)
  and `staff.js` (everything only staff reach, fetched when a staffer enters). Both are committed;
  CI's stale-build check covers both. `scripts/split-staff.mjs` does the cut by walking references
  from what a customer's page can reach; `STAFF_ENTRY` there lists the functions the customer half
  calls into staff through (goStaff, the sign-in, the section renderers) - each gets a stub that
  fetches staff.js and runs the real function, or does nothing on a customer's page.
- The build FAILS when customer code reaches staff code through a name that is not an entry point.
  Add the name to `STAFF_ENTRY` only if the function is called for its effect (a stub answers a
  promise); otherwise move the reference. An entry point must be a plain `function` declaration.
- The boot awaits `_loadStaff()` before the snapshot paint on a staff device, so staff code runs as
  itself. In the source nothing is split: `_loadStaff` exists only in the built page.
- **Staff parts load by role, and carry their own strings (2026-10-09).** After the desk's first paint
  only the parts whose sections the account can open are fetched (`STAFF_PART_TABS` /
  `_staffPartWanted` in app.src.html, `_loadStaffPartsWanted` in the generated loader); any other part
  comes the first time its stand-in is called. A staff string goes with the one part that names it
  (`partLangKeys` in scripts/split-staff.mjs): English inside the part, the other languages in
  `lang/staff-<part>-<code>.json`, fetched with the part. A key the core can name - as a word, a
  prefix/suffix it builds keys from, or one of `DYNAMIC_KEYS` (shared with check-i18n) - or that two
  parts name stays in the core. A NEW way of building keys at run time in core code must be added
  to `DYNAMIC_KEYS`, or its keys may sit in a part the account never loads.
- **A staff device's `<head>` writes styles.css, not app.css (2026-10-09).** The same test as
  `_staffWanted` (cq_staff, the staff entry flag, the staff host, ?staff/?bike, a staff path) runs
  in a head script that `document.write`s the one stylesheet; `_loadStaffCss` finds that link
  (`data-staff-css`) and adds nothing. Customers keep app.css (and a `<noscript>` copy of it).
- Specs run against the built page: a customer-context call of a staff function is a no-op there,
  and `page.evaluate('goStaff()')` waits for the half to load (the stub returns a promise).

## Desk speed (2026-10-04)

Check-in and bike handling at the booth (the owner's first pain). Client only; `tests/desk-speed.spec.ts`.

- **Scanner banner.** Every `say(msg, colour)` in `_onScanPayload` also draws `#scan-banner` through
  `_scanBanner(kind, msg)`: green is OK, amber (and the muted "already done") is Check, red is Stop, each with
  its word and a drawn mark so it reads without colour, a WebAudio tone (`_scanTone`; the scanner's Sound
  switch and Settings, `cq_scan_mute`) and a buzz. OK clears itself after 1.2 s; Check and Stop stay until
  tapped or the next scan. It lies over the foot of the camera view (absolute in `.bkm-svw`), never in the
  flow: in the flow its exit moved the buttons under a tap. Another night is Stop (Check in anyway); a blacklisted rider is never stopped
  or slowed: the scan goes on and the banner only carries the blacklist mark (owner rule 2026-11-09); a rider already in says since when,
  what they owe and whether they need a bike. In Keep scanning, the check-in confirmed from a scan shows as OK
  when the camera comes back (`_scanFlash`). Specs: OK can be gone before a slow machine looks, so record
  the banner with a MutationObserver (see the spec) rather than asserting it once.
- **Booking details** (2026-11-02; always on since 2026-11-22, the user: "i want it to show automatically and always", so the scanner's switch and `cq_scan_details` are gone): a scan
  that keeps the camera up (a rider already in or returned, Express, a Petromin ticket under Express) lists bike type, height and
  size in `#scan-details`, the scanned rider first and then their party (`_scanDetailsOf`, `_scanDetailsOfRider`); every `say`
  clears it. A scan that opens the check-in or the Petromin pop-up shows them there.
- **Flashlight** (2026-11-10): `#scan-torch-btn` in the top corner of the camera view (`.bkm-svw`), so it is there for
  tickets and for a bike's sticker from an open check-in alike. Hidden until the camera's track lists `torch` in
  `getCapabilities()` (`_scanTorchReady` looks again 700 ms later for phones that list it late); a browser that does not
  let a page use the torch gets no button. `toggleScanTorch` sets it with `applyConstraints({advanced:[{torch}]})`;
  `_scanTorch` lasts the page's life (not stored), so Keep scanning and a later open come back lit. The torch goes out
  with the track. Spec: tests/scan-torch.spec.ts (a canvas stream with a stubbed torch).
- **Camera life and reading** (scanning round 2026-12-22). Keep scanning is ON for a device that never chose (`cq_scan_cont`
  unset; `'0'` keeps it off); Express stays off. A scan that opens the check-in drawer parks the camera (`closeScanModal(keep,
  park)` -> `_stopScanStream(true)` -> `_scanParkPut`): the track keeps running with no picture, and the scanner coming back
  takes it (`_scanParkTake` in `_startScanner`), so no restart per rider. `_scanParkStop` ends it on a real close, a drawer
  closed with no scanner to come back, the app in the background, the staff view left, or after 3 min. The ticket this device
  just checked in is never read as "already in": `_scanOk` (its code let go for 10 s), `_scanMine` (another code of that
  booking says OK again, `_scanMineNow`), and `_scanLastTxt` outlives a Keep-scanning reopen (`_scanBackAt`). Reading:
  `getUserMedia` asks for 1280 wide, `_scanFocus` sets continuous focus and zoom 1.5 where `getCapabilities()` lists them,
  only the guide square is read (`_scanRoi`; BarcodeDetector's hits outside it are ignored), BarcodeDetector first; without
  it jsQR runs in `vendor/jsqr-worker-1.js` (`_scanWk`, an ImageBitmap where OffscreenCanvas exists), normal and inverted
  in turn, on the next video frame (`_scanNext`, requestVideoFrameCallback). jsQR and the worker are in the service worker's
  shell on staff hosts and warmed when Bookings paints (`_scanWarm`). Errors: `_scanErrShow` says the reader
  (`scanReaderErr`) apart from the camera (`scanCamDenied`/`scanCamError`), each with Try again (`_scanRetry`). A track that
  ends (iOS in the background) or a page back in front restarts the camera (`_scanWake`); one that wants a tap shows
  `#scan-paused` "Camera paused. Tap to resume." Spec: tests/sc-scan-engine.spec.ts.
- **Scanner sheet** (scanning round 2026-12-22, scan-ui; spec tests/sc-scan-ui.spec.ts). One mode at a time: a segmented bar
  Check in | Express | Group list | Look only (`_scnModeSet`, `_scnMode`; kept in `cq_scan_check` / `cq_scan_multi` /
  `cq_scan_express`, the old ids `#scan-express-btn` etc. on the segments), Keep scanning and Sound as small icon toggles, Close a
  real button; on a phone the foot is sticky, from 900 px the camera is left and the result right. The banner lies in its own
  slot under the camera (`.scan-bslot`), never over the guide square; `_scnHd` set just before a `say` gives it a 2-4 word
  headline ("Not today · Tomorrow", "Owes SAR 50", "Already in · 18:42"), and `#scan-msg` keeps the words but is hidden
  (`.scan-said`) while a banner says them. Check is a solid amber. OK stays 2.5 s for a party or a long line (`_scanBanner`).
  Next steps (`_scanExcept` and its second button `.b`): owes -> Take payment beside Return bike, no-show -> Bring back and check
  in, cancelled / done -> Open booking (the row's sheet), no booking -> Refresh + Search the name (`_scnNf`), camera blocked ->
  how to allow it on iPhone / Android + Search the name. "Not a MicroMobility ticket" is said apart from "No booking for this
  ticket on this phone". A twin ticket's note rides on the banner (`_scnTw`), a toast only when the drawer opened. Express says
  it once (no toast). Recent (`_scnRc`, filled by `_scanOkMark`): this phone's last five check-ins with Undo, which runs the
  topbar's own item (`doUndo(item)`). The Log names every check-in "Check in: #12 Name" whatever the language. This desk
  (Settings > This device, `cq_scan_lane`, `_scnLaneSet`): Express lane opens the scanner in Express and sends a ticket that is not
  ready (owes, waitlist, deposit, no group, not approved, another day) to the Help desk with the reason (`_scnHelp`).
- **Where a scan goes** (scanning round 2026-12-22, scan-route). `_scanSayer()` returns `say(msg, kind)`: kind `'ok'|'warn'|'err'|
  'wait'` (the CSS colours older callers pass still map to those); `'wait'` is a toneless banner that stays (a Petromin scan
  while `loadRiders` runs, `scanRidersWait`; a load that fails says `ridersLoadErr`); with the scanner closed a warn/err is a
  toast. No silent scans: a duplicate on Scan several is amber, an Express run that throws says `scanExErr`. **Scanner gun on
  every staff screen** (S05): `_gunKey`, a window capture keydown listener added by `goStaff`, holds each printable key typed
  outside a text field for 60 ms; a burst under 35 ms apart ending in Enter or Tab (4+ characters) goes to `_onScanPayload`,
  anything else is re-sent as typed (so lone letters stay shortcuts; held keys, `e.repeat`, are never a gun). `_gunCh` reads
  the key's place (`e.code`) when the key is no Latin letter or digit (an Arabic or AZERTY layout), and maps Arabic letters
  back (`_GUN_AR`/`_GUN_LA`) when there is no place. A gun's code with no scanner open never runs Express, Scan several or
  Check only. The Bookings search's Enter (`sfSearchEnter`) also hands locker, badge and `MMO-` codes to `_onScanPayload`.
  **Sheets over the camera** (S06): a bike, locker, badge or store code goes through `_scanAway(go)`: with Keep scanning on
  the camera parks (`closeScanModal(true)`, `_scanResume`), the sheet opens, and once no dialog is on screen
  (`_visibleModals()`) the scanner comes back with its tally; from inside a check-in, or Keep scanning off, it closes as
  before. The volunteers' box (`#vol-q`, maxlength 40) takes a live ticket code (`_tcdBase` in `_volSearch`), and
  `_tcdSplit` reads any case. Spec: tests/sc-scan-route.spec.ts.
- **The next rider (the owner, 2026-10-11 and 2026-12-08):** after a Confirm the next rider opens by itself ONLY inside
  a party or a scanned list (`_ciNextOrDone`, `_ciPartyRest`); a single rider's Confirm opens nobody. The "Open the next
  rider" toggle (`cq_ci_next`) is gone. Spec: tests/bkx-checkin.spec.ts.
- **Not here yet**: `_notHere(e)` (waiting, today's ride, past `_sessStart`) is the `nothere` status filter
  and a stat chip; the rows keep their call / WhatsApp pair.
- **Release no-shows** (sc L03, 2026-12-22): staff-run only, never automatic, never opens a rider. Bookings' header
  shows it from the release time (`_nsrBtn(sid,1)`; before it, in the Session tools: `_nsrBtn(sid,0)`); the release
  time is the start + `ns_release_min[kind]` (Business setting, `_nsrMin`, default 15, an admin sets it in the dialog).
  `_nsrOpen` (desk part) lists the riders not here, ticked from the release time unless running late or in a state that
  counts as in; Mark N no-show runs `_noShowMany(ids,true)`, which promotes nobody, then says the places free and offers
  + Walk-in first (owner Q6) and the waitlist (`openWlOffers`). Spec: tests/sc-noshow.spec.ts.
- **This device** (Settings): Keep screen on at the desk (`cq_wake`, default on; `_wakeSync` holds a screen
  wake lock while Bookings or the scanner is open, `_wakeRelease` on leaving the staff view), Booth mode
  (`cq_booth` → `html[data-staff-theme="booth"]`, set by the head script; the high-contrast block beside the
  staff dark theme in `styles.css`), Sound.
- **Sync**: the roster's live label adds "N unsent" from `_outboxCount()+_bookOutboxCount()`; both outbox
  flushes run under the `mm-outbox` Web Lock (`_mmLock`), so two tabs never send the same change twice;
  `navigator.storage.persist()` is asked once on entering staff.
- **Measured** (scanning and check-in round, 2026-12-22, migration 20261222231000): every check-in line in `staff_actions`
  carries `via` (cam, gun, search, row, bulk, express, door, walkin) and `secs` (drawer open to Confirm, the `_tmb` clock).
  `_onScanPayload` -> `_scmSeen` marks a read as cam (a live `_scanStream`) or gun; `sfSearchEnter` / `_scanFindPick` mark
  search (a typed MMx- code or URL counts as gun); `showCheckinModal` -> `_scmOpen` takes a mark made within 5 s, else row;
  `_scmWay(id,v)` for Express and walk-ins, `_ciLogEach(es,'bulk'|'express')`, the door passes `via:'door'`; `logAction`
  -> `_scmLine` fills meta. A DB without the columns: `_scmColsGone` drops via/secs only. Failed scans: `_scanSayer`'s
  `say` -> `_scmSaid` maps the message to a reason (`_SCM_WHY`; `_SCM_GO` are not failures; Look only is skipped), the
  camera's catch queues camera_error / reader_error; queue `cq_scl` (no rider data) -> `_scmSend` ->
  `staff_scan_log_add` in batches (let go on a DB without it). Reports > Rides "Desk report" (`_scmRepOpen`,
  `staff_desk_report`; this phone's own lines on a DB without it) and **Check this phone** (`_scmChkOpen`, Settings >
  This device and the opening checklist's scanner line: camera, reader, sound, online, outbox, then a test ticket
  `MMT-<device>` read by the real scanner) are the `measure` staff part. tests/sc-measure.spec.ts.
- **Ride time** on a return is `_rideStartMs(e)`: the server's `checked_in_at`, else the device's `cq_ct_<id>`.
- **Recently cancelled** is read off the synced rows (`_cxRecent`: cancelled in the last five minutes by
  `cancelled_at`, else `updated_at`); a device keeps only the ids it closed (`cq_cx_hide`). The old
  `cq_cancellations` log, which held names, is removed at boot.

## Staff UI pass (2026-10-03)

- **The roster fits a laptop.** Bookings' table has no Height or Contact column: `_qTypeCell` draws the bike type
  with the rider's height and fitted size under it, and `_qCc` puts the call / WhatsApp pair in the rider's cell. Keep
  new roster content wrappable (the 1280px check: the table must stay inside `#tab-queue`); the Manage booking tiles
  keep the owner's equal-size grid (2026-10-02) and the booking time stays under the number (2026-09-21).
- **One rule for money in and places taken**: `_moneyIn(sessIds)` (paid rentals + add-ons + the session report's
  collected) and `_placesTaken(sess)` feed the Dashboard, the Analytics live board and the Sessions page. Places are the
  server's count (`_capacity_guard` / `_session_fill_status`: waitlisted rows included, as `spotsLeft` counts them)
  capped at `_placesCap(sess)`, so a full night with riders waiting reads 40/40, never 53/40.
- **Staff hooks in the customer half are entry points** (`_onRidersRt`, `_kbCheckInNext`, `_opgKey`,
  `showEditPriceModal`, 2026-10-04): naming a staff function from customer-reachable code (a listener set at load, the
  realtime setup, a customer dialog) ships its whole chain to every customer. Run the build and watch the customer
  number; trace a chain by walking the top-level statements of `app.js` from its non-function statements.
- **A bike row has Edit (and Found) plus a ⋯ menu** (`_rowMenu('bike:'+id, items, b.name)`); the Manage bike column
  is pinned to the end of the scrolling table. `_rowMenu`'s third argument titles the sheet when it is not a booking's.
- **Keyboard**: `?` opens the shortcut list (`_kbHelp`), `w` the walk-in, `t` the scanner, through the staff entry
  point `_kbStaff` (the listener is set at load; calling staff code from it pulls that code into the customer half).
- The phone roster's one ride picker is the strip's select (it lists past nights under Closed); the filter bar's
  Session select is hidden there (`.filter-sess-dup`). On a wide screen Sessions shows the next live ride's detail
  until one is picked (not stored in `S.selSessionDetail`).

## Staff panel tidy (2026-10-27)

"Make the staff panel more organized, it looks very cluttered and not aligned properly." A survey of all 16 sections at
1280x900 and 390x844 found the Bookings list starting below a laptop's screen (y 917 under nine stacked blocks), one
section layout per section, and 25 control heights. The rules now (CSS: "STAFF TIDY" at the end of styles.css):

- **ui30 shared pieces (2026-11-30)**: a section's header is `_secHead(title, sub, actsHtml, cls, id)` (title at the top
  of its row, so a view with buttons does not move it; Collection draws its own above the tabs and the week
  strip); its views are underline tabs (`.sec-tabs` on the row of `.filter-pill`s; three equal cells on a phone); a
  count in a tab, pill or filter chip is `_cnt(n)` (a spaced `.num` badge, "Held 2", nothing at 0, never "(2)"); a two- or
  three-way switch is `.seg-switch`; a status is `_pill(tone, text, cls)` with tone neutral / info / success / warning /
  danger / muted (`_stTone(oldClass)` maps the Store, Payments, Marketplace and Safety classes). Density on Settings is
  Auto (compact under `(pointer:fine)`, comfortable on touch; nothing stored) / Compact / Comfortable (`cq_staff_density`).
  J/K (and the arrows once a row is marked) and Enter work on every staff list (`_kbList`: `tbody>tr` and `[data-id]`
  rows; Enter clicks a row with a handler or its `[data-kb-open]`, else focuses its first control), all off with
  Settings' "Single-key shortcuts". Roster row marks are one rule driven by `--rm-p/--rm-m/--rm-k/--rm-kc` on the row and
  `--rm-dir` for right to left; a new mark is one line (its width or colour), its colour a `--mark-*` token.
- **Every section opens the same way**: `<h1 class="page-title">` and its `.page-sub`, the section's buttons at the
  row's end (`.section-header`, which keeps a gap and wraps), the section's tabs under the title, then the content.
  Workshop, Ambassadors, Vendors and Messages carry their title above their card; Inventory's Bikes / Equipment /
  Supplements are tabs (`.inv-tabs`, the buttons keep `.inv-navbtn`). A new section follows the same order.
- **A booking's ⋯ menu shows only what applies (2026-12-08, the owner).** `RS_ITEM` (beside `_rowMenu`) is the one
  table: `fn:[heading, icon, states]`, the rows in the ORDER the tiles show under each heading (most used first; there
  is no `rare` flag any more), `states` the rider states the tile is for (`_rsState`: p request not approved, w waiting,
  l waitlisted, a checked in, d completed, n no-show, c cancelled; none = every state). `_entryMenu(e,opt)` lists every
  candidate with its own condition and `_rsApplies` drops the ones the state does not take, so a NEW ⋯ action needs an
  `RS_ITEM` row WITH its states and a line in `_entryMenu`. The list is built when the menu is opened or read: the
  roster paints only the ⋯ button and `S._rowMenus[id]` is a getter (specs read it as before). Tiles stay equal, the
  headings stay, no fold; the tile sheet (row menus and a header's More actions) is a centred pop-up at every width.
  Spec: tests/bkx-menus.spec.ts. In Bookings "Cancel" (`cancelBtn`) only cancels a booking or a session; a button
  that leaves a dialog says Close (`closeBtn`). The bulk bar's buttons say the action then the count ("Check in 3").
  The roster's Bike column shows only when a rider on show holds or has a bike held (`_qc.asg`).
- **Bookings' views** (Bookings, Collection, the Petromin page; Hand-over was one until 2026-12-08, Sessions until 2026-11-06, the Waitlist until 2026-11-09) sit under each view's own title: every view draws
  them itself from `_qvPillsHtml(tail)` right after its header (the roster, renderRiders); the
  roster passes the live-location switch as the row's tail, and draws no lone Bookings pill when it has no other view. The roster's title is `tabQueue` ("Bookings").
- **The night's figures are one sticky bar**, `#q-live-count`: the live three (`.q-lc-nums`, D16; Not arrived first
  and larger, `.q-lc-big`, round two) then `.stat-strip`
  (# of riders, Waitlist, Not here, Completed, Clear) and the overdue line. Expected and On Bike are not drawn a second
  time; `.q-lc-active` / `.q-lc-waiting` wear the row colours, so the bar is the key. Close out is a header button
  (`.co-head`). An approval ride has no live three and keeps its funnel strip alone. On a phone the bar is one
  swipeable line and the overdue line is a row of its own under it. The table's sticky header stops under the bar
  (`_lcStick` sets `--q-lc-h` from the bar's height).
- **One action per row** (round two, the user's pick s_bookings, 2026-11-08; it SUPERSEDES the owner's 2x2 Manage
  booking tiles of 2026-10-02 and their `.qa-pin` / `.qa-party` slots): the action slot (`.actions-cell.rq-acts`) holds
  one `.rq-act` for the booking's state - waiting Check In, a bike held for them Give bike (the check-in that hands it
  over), on a bike Return Bike, back Re-open, no-show Customer Showed, cancelled Restore, a request not approved yet
  Approve; a party the next thing to do for it, Check in (N), else Return all (N), else Mark paid (`_partyMenuExtra`
  puts the others in its menu) - and ⋯ (`_rowMenu`) with every other action. Each is named with its booking
  (`_rowWho`: "Check In · #12 Sara Ali", "More actions · #12 Sara Ali"). The select box is the row's first column
  (`td.rq-sel`, Select all shown in the header; on a phone in the card's top corner); the Saturday envelope sits with
  the call / WhatsApp pair; Pending / Rejected / Approved (still the button that takes the approval back) are in the
  Status cell (`_apprStatusHtml`). A single booking is two lines at 1280: number and booked-at, name and phone, type
  and height, price and the add-ons control, status pill and one ellipsed line of words (`statusCellHtml(e,pre)`,
  `.rq-st1` / `.rq-st2`). The event's colour is a small mark beside the number (`_evMark`, `_sfTheme`), not a band.
  Nothing new may be added to the slot: a new action goes in the menu.
- **Ticked rows** put their actions in the filter row's place (`#q-bulk`, d_bulk): N selected, Check in, Mark paid,
  Return, No-show, Select all, Clear, sticky under the figures bar (`--q-bk-h`). No bar at the foot (`.rq-bulk` and
  `body.q-bulk` are gone).
- **The row answers at once** (s_dialog_speed): Check in (the drawer's Confirm, the selection's), Return, Mark paid
  and No-show paint the row first and mark it `.rq-pend` (a dashed edge on its pill) until the server answers; a
  refusal puts it back and says why ON the row for about 12 s (`_rowFail` / `_rowSay`, `.rq-err`; a table write goes
  through `_writeErr` with `S._wrRow` set just before), never on a bar - off the roster the error bar still says it.
  The slot's 10-second Undo after a check-in (`_ruMap`, `_ruRun`, d_undo) was REMOVED on 2026-11-10 (the owner's D1):
  an admin undoes a check-in from History > Log, on any device (see "Staff round s10: paint" below).
  `tests/round2-roster.spec.ts`.
- **The ride cards** are one grid of equal compact cards (`.sess-bar-desktop`); date and time wrap onto the lines they
  need and are never clipped (no line clamp: two lines cut a gathering ride's "Start 6 AM" off a 220px card). Each
  time is a nowrap `<bdi>`, and a gathering ride's two labelled times are two, so the line breaks between them.
- **Figures at the top of a section** (`.dash-kpis` and `.stats-row`) are cards in sentence case, never one alone on a
  row: `_figFit(root)` measures each grid after its section draws (and again when its width changes) and sets
  `.fig-fit` with `--fig-c` columns - one row when they fit at 96px, else as few rows as fit, split evenly (9 -> 5 + 4);
  where equal columns cannot avoid a lone one (7 on a phone) the last rows hold one fewer, slightly wider (3 + 2 + 2,
  `.fig-wide`). A renderer that draws a figure grid calls `_figFit` on its section after writing it.
- **One control height**: buttons 38px on a desk and 44 on a phone (2026-10-02) and fields the same (their floor was
  42px); filter rows wrap on a desk (they scrolled sideways out of sight); saved views (`_svBar`) end the search row.
  On a phone, section tabs and status pills are equal cells three to a row.
- **Wide tables**: History folds Contact into the rider's cell, Height under the bike type and the colour under the
  bike, and pins Manage Record at the end (`.hist-act`); the fleet table pairs name / colour, brand / model, groupset /
  speeds and type / size. A folded header keeps both orders as two sort buttons (`thHistSort2`, `sortHdr2`).
  Bookings' roster pins Manage booking (`.rq-mng` on its header and cells, not `:last-child`, which the roster's
  repaint budget forbids) wherever it scrolls in its box (768-1279px), as it pins the select box and the booking
  number (`.rq-numc`, 36px in, below 1024).
- **A pinned cell takes its row's colour** over a solid fill: the roster's state colours are solid already; the
  stripe and the pointer's colour reach History's and the fleet's pinned cells, and the fleet's state washes are an
  image layer on every cell (`tr.flt-bg-*>td`), not the row's background, which a pinned cell covers. On the dark desk
  `--sf-zebra` / `--sf-hover` are made solid inside `.queue-table tbody` (they are see-through white elsewhere).
- **Right to left mirrors on its own**: a flex row already runs right to left, so no `row-reverse` for a row of
  buttons (`html[dir="rtl"] .actions-cell{row-reverse}` put them back in the English order, packed at the far side
  of the cell; removed).
- **One Session picker per view on a phone**: the ride strip's select. The roster's and the Petromin page's own
  Session selects carry `.filter-sess-dup` and are hidden there; on the Petromin page the strip's select also lists
  every night with registrations (`_pmNightIds`) and `pm:all`.
- **Waitlist rows** hold every control in a fixed slot from the right (`_mwSlot` fills a slot a row has not got).
- **The rail** fits 900px: 34px rows, "Keep sidebar open" at its foot. **Analytics** groups its views in two named rows
  (`.an-navgrp`: Business, People); on a phone they are equal cells and the bar scrolls with the page.

## The request lane and the database's load (2026-10-27)

"Why does it take so much time to load the database when entering the staff page." The database is small (bookings
~7,900 rows); the server is the free plan's (shared CPU, ~0.5 GB, **ten** connections for the web layer, shared by
every device). At the evening rush staff pages opened with 20-35 reads at once and riders' pages with ~25; reads
waited at the server until the slowest passed its limits (8 s a statement, 10 s for a connection), failed and were
asked again, and on 2026-10-27 at 20:05 Riyadh the database restarted. The rules now:

- **Every read goes through the request lane** in `_sbFetch` (both halves of the app): at most `SB_LANE` (4) on the
  wire per page, `_SB_FIRST` reads (the bookings, nights, bikes, desk list, a rider's own rides) ahead of the rest,
  saves never queued. Identical GET/HEADs sent within a second share one answer; any save clears that (a read sent
  before a save is never handed out after it). New reads need nothing; a read that the first screen draws goes in
  `_SB_FIRST`.
- **An RPC is a read only if its function only reads**: `_READ_RPC` gives it the lane and the 25 s timeout. Check the
  function's latest migration (STABLE, no insert/update/delete) before adding a name; anything else counts as a save.
- **Overload backs off**: 502/503/504, Cloudflare's 520-524, a 500 whose code is 57014 (statement timeout) or
  PGRST000-003 (no connection / schema cache), a read our 25 s gave up on, or an answer slower than 8 s calls
  `_sbStrain()`: the lane narrows to two and `_sbCooling()` holds the background reloads (`_autoRefresh` defers one to
  the end of the strain via `_sbLater`, riders' realtime reloads wait too, the section pollers skip) for 5, 10, 20,
  40, 60 s. A new automatic reload checks `_sbCooling()`.
- **A list read whole comes in pages**: a device with no copy asks `staff_sync` for its clock alone (`p_since` =
  `SYNC_CLOCK`, the far future) and reads `queue_entries` / `customers` in 1,000-row pages by `id` (`SYNC_PAGED`,
  `_syncFill`). One staff_sync document of a year of bookings ran past the 8 s limit at the rush and was asked again
  every minute by devices that therefore never got their copy. `SYNC_CUST_COLS` is staff_sync's own column list
  (customers keeps column grants): a new column the desk reads goes there, in `CUST_REF_COLS` and in the function.
- **Each page is kept as it lands, and a read cut short goes on** (2026-10-28): the copy's meta carries the read's clock
  and the last key read (`meta.fill`), written with the page in one transaction (`_syncFillPut`), so a reload, a page
  lost to the network or the next load resumes within a day (`SYNC_FILL_KEEP_MS`). A page that still fails after
  supabase-js's own retries (it asks a GET lost to the network, or a 503/520, three more times, 1/2/4 s apart) stops the
  read; nothing starts the old whole read beside it. A copy with `fill` is not a copy: no deltas on it, no boot snapshot
  from it (`_snapQueue`, `_cacheSave`). On 2026-10-27 a staff phone read the year four times in four minutes before this.
- **A slow device shows the live nights first**: the bookings of a device with no copy wait `SYNC_FIRST_WAIT_MS` (2.5 s)
  for the year, then answer with the nights from two days back on (`_syncLiveQ`, an answer with `cut` and no `whole`,
  which `loadData` / `loadDataLight` / the booking flow lay over what is held with `_qMerge`); `_syncFilled` lays the year
  on with a light reload once it is in. The riders wait for theirs (a partial rider list would hide real riders); a
  device holding none whose read failed asks again after a minute (`_refRetry`).
- **The fortnightly whole read runs behind the screen** (`_syncRefill`): a complete copy older than
  `SYNC_FULL_EVERY_MS` answers from itself and its delta as on any day, and the list is read whole beside it and put in
  the copy's place inside `_syncChain` (never across a sync call); not under `_sbCooling()`, again ten minutes after a try.
- **The database's load never turns the sync off** (`_syncErr`, `_syncPasses`): the network, an abort, and SQLSTATE
  classes 57/53/08/40 or PGRST000-003 keep what is held and the next load asks again. Only a missing function or one
  failing on its own (a missing grant, a bad column) hands over to the old reads for the page's life.
- **The sync lives in staff.js**: `_syncFetch` is a `STAFF_ENTRY` that answers a value (its stub's `undefined` reads as
  "no sync"); callers wrap it in `Promise.resolve(...)` or `await` it. Keep new sync code reachable only from it, or it
  lands back in the customer half (254.8 of 256 KB before the move).
- **Database changes are not applied during ride nights** (about 18:00-23:00 Riyadh): every DDL statement makes the
  web layer reload its schema and reset its pool (1-2 s of stalled requests), on top of the ~30 resets a day that
  Supabase's own realtime housekeeping causes. Hand migrations to the user for another time.
- **Deploys go out after the evening's sessions** where possible: open pages reload for a new build.

### Fewer requests from a rider's page (2026-12-11, migration 20261212090000)

"On peak hours the system is crashing and lagging so much." The logs of 5, 6 and 8 December: 100 to 160 riders opened
the app within the hour, each page sent about 30 requests in its first minute over 24 functions and tables, and the
web layer ran out of connections (riders' 3 s statement limit on everything, `PGRST003`, desk check-ins at 4.6 s). The
same load two days after a restart ran clean, so the server also slows with uptime; its size is the owner's to raise.
What the page does now, all of it inside `_sbFetch`, so no caller changed:

- **A rider's own reads go several in one request.** Reads named in `_BATCH_RPC`, sent with the public key within
  `BATCH_WAIT_MS` (40 ms; 8 for a first-screen read) of each other, travel as one `rider_read_batch(p_calls)` of at
  most `BATCH_MAX` (6: the batch runs under a rider's one 3 s statement limit), and each caller gets its own answer
  as if it had asked alone (`_batchAdd`, `_batchFlush`). One call that raises is that caller's error (status 400 with
  the code and message); the server's own refusal (a timeout, no connection) is every caller's. A database without
  the function, or an answer that is not a batch's, turns it off for the page's life (`_batchOff`); a call the
  function answers `PGRST202` for is asked alone. Left alone on purpose: a call with a query string
  (`list_sessions` with its order), a caller's own abort signal, `.single()`, an argument that is an object, and any
  request carrying a staff sign-in. The function is `security invoker` and granted to `anon` only.
  **To add a read: its name goes in `_BATCH_RPC`, in `_READ_RPC`, and in `c_ok` in a new migration that replaces the
  function** (header as in 20261212090000); `tests/rider-read-batch.spec.ts` fails when the lists differ. Only a
  function that reads.
- **What every rider gets the same answer to comes from Cloudflare's cache.** `_PUB_GET` (bikes, inventory,
  queue_public, ride_prices, site_content) and the no-argument functions in `_PUB_RPC` are asked of
  `/api/pub` (`functions/api/pub.js`), which reads with the public key and keeps the answer 8 s (the first three) or
  30-60 s. Only on the live address (`PUB_SITE`; `localStorage.cq_edge` '1' / '0' forces it for a test), only for a
  request sent with the public key, with no `Range` or `Prefer`. `_PUB_LIVE` reads skip it for `PUB_HOLD_MS` after
  this page saved something (any save but `_PUB_QUIET`'s telemetry) or heard a realtime change (`_pubHold`), which is
  why the function's time for them must never be longer than `PUB_HOLD_MS`. Anything but the function's own clean
  answer (it carries `X-Pub`) and the database is asked as before; that query is not tried again on this page, and
  three failures in a row stop the page trying for five minutes. A new shared read goes in the page's set AND the
  function's list; nothing that differs by rider, ever (the function ignores who is asking).
- **More reads are known as reads** (`_READ_RPC`): the wallet, lockers, updates, care, volunteer, learn ladder,
  circuit and badge-request reads were sent as saves, past the lane, all at once. Each is `STABLE` in the database.
- **The error log is not written while the server is strained** (`_errLogOk`: not under `_sbCooling()`, and at most
  five lines a minute from one page). On 8 December 70 devices sent 309 lines in the stall, each holding a
  connection the reads were waiting for. `cq_errors` on the device still gets every line.

## The simple phone view (2026-11-08)

The user: "add a new view of the staff page on phone screens that simplifies the page so much for it to be used on the
phone, make it as a switch in the settings and make the default the full look", then "remove a lot of buttons and
simplify and minimize as much as you think the staff using a phone won't need". `tests/phone-simple.spec.ts`.
- **The switch** is Settings > This device > Simple view on a phone (`#set-simple`, `_setSimple`), first in the card. It is
  kept on the device (`cq_phone_simple` '1', removed when off: the full look is the default) and drawn as
  `html[data-staff-simple]` by `_uiApply` and, before the first paint, by the head script. It applies only at the roster's
  phone width (`_simpleOn()` = the attribute and `_qPhone()`, 767px); a wider screen keeps the full look with it on.
  `_prefBoot` repaints when the width crosses 767px with the switch on (`_simpleRepaint`).
- **Sections**: the menu and the bar keep `SIMPLE_TABS` (Bookings, Sessions, People, Sales, Workshop, Volunteers,
  Settings, and since the UX round of 2026-12-08 Lockers and Waitlist, last in the list so the bar's usual four stay) through `_simpleTabOk` in `renderStaffTabs`, `_tbRender` (topped up to four from that list) and `_firstTab`.
  The others still open from their address. The menu ends with "Show the full view" (`#snav-full`, `_simpleOff`).
- **What goes** (styles.css, SIMPLE PHONE VIEW, all under 767px): the burger (More is the menu), the language select and
  the password key (both on Settings), every `.page-sub`, `.sv-bar`, `.filter-toggle` (the Filters and Advanced buttons) and
  `.filter-more` (the panel), figure walls (`.dash-kpis`,
  `.stats-row`) outside the Dashboard and Analytics; on Bookings the header buttons (`.rq-hacts`), the view pills, the pace
  line, the second figures line, the filter panel (`#fm-q`), a card's select box and booked-at time; on Sessions the layouts,
  Customize, New Session, filters, booking window and promo codes; Sales' Close-out and Till; Workshop's Reports; Settings'
  Business / Pricing tabs and the message templates.
- **What the script changes**: Bookings shows the roster (the Waitlist section is on the simple view's menu since 2026-12-08: `SIMPLE_TABS`) and a card's add-ons row only lists add-ons
  already there (no "+ Add-ons"; the pay pill's Edit price still adds them); Sessions is the cards layout, and a session's
  page keeps its figures, Open in Bookings and open / full / close (`d.stat`) and its riders; People is its find box alone
  (`S.communityTab` is left as it was for the full view); Volunteers is Shifts with no tabs.
- **What stays**: the session picker, the figures bar (its numbers filter), search, the ride leader's location sharing,
  one action and ⋯ per rider, the call / WhatsApp pair, the scan and walk-in buttons, the top bar's search, bell, Settings
  chip and lock. A new staff control that a phone at the ride does not need gets a rule in that block.
- `staffReady` (tests/helpers) waits for the burger or the rail; neither shows on a simple phone, so a spec of this view
  waits for `#staff-tabbar` instead.

## Home (2026-12-11)

The owner: "change the reserve section to be named home and whenever home button is clicked show the home page not the
open sports day page, do a full rework on the home page", then the picks on the Home rework page (HL a, HT a, HG a, HB b,
HN a, HS a, HF b, HE b, HM a, HO b, HP b, HR a, HC b, HD b, HW a) and "theme each experience with that suits it and
what we agreed on previously".
- **The first tab is Home** (`homeBtn`, a house; `tabReserve` and `bnavResv5` are no longer said). The tab, the top bar's
  logo, My Bookings' "Reserve" and "Book next" and the rating's Book again all call `custHome()`: the home page, at its
  top. Nothing opens the booking steps on whatever `S.selEvent` holds any more (it starts as the circuit, which is why
  Reserve opened Open Sports Day). `/reserve` and `setCustTab('register')` still work for code that set an event first.
  The tab stays the current one through the booking steps.
- **The page** (`renderLandingAvail`, `.hx`; the Agenda layout): the greeting, a survey still to answer (`_svyLandHtml`), the
  Riyadh Marathon Build Up Race while it is featured, for a member (`_buLandHtml`), the T100 countdown, then column a:
  the rider's NEXT booking on whatever day (`_todayCardHtml`: the nearest day that holds one; its first line is Today,
  Tomorrow or the weekday and date, `_hxDay`), the Next open ride card (`_hxNext`, `_landNextHtml(nx)`) and **Coming up**
  (`_hxUpHtml`: the next three dates the rider can book now across the rows and the one-off events, not one they hold nor
  the Next open ride's; a tap is `_featOpen`). Column b: **Experiences** (`_hxRows`, `_hxRowsHtml`) and under them the
  one-off events' own cards as they were (Petromin Days, blood, Victory Lap, Arena, Run for Her, National Day, Events).
  Last, **For you** (`.hx-fy-row`): the collection, the survey, free rides (`#land-free-rides`, `display:contents`) and the
  featured dates' cards in one sideways row; the section hides itself while the row holds nothing. Two columns from 900px;
  one when column a is empty (`.hx-1`).
- **An experience row** is one kind on the Experiences list, or the circuit: `.hx-x.ev-<kind>` wears the kind's theme as
  the list's cards do (the drawing `--k-art` across the row, `--kb` under the name, the name in `--ko`, the lean on the
  Friday Ride). Name and next date only: never places or how many are going. Soonest date first; rows with no date to
  show come last. A member's next community session leads, taller (`.hx-lead`); every members-only row says Community
  members with the lock, to a member too (`_moMark`, XG19). To
  anyone else a kind whose dates are all the members' shows the lock and no date; the Farm House Night, the tee painting
  and the Wednesday ride are not shown to them at all (`HX_MEM`, as `_commMarks` had it). A Petromin tag holder's nights
  stay on their own card, the T100 race on its hero. The MicroMobility Experiences card and the cap with See all
  (`_landCap`, `.land-more`) are gone. A row's tap: the circuit `selectEvent('jcc')`; a kind `_hxGo(k)` (Experiences
  through its gates, then the list narrowed to that kind, `S.regKind`); a date open to everyone, for a non-member,
  `_featOpen`. The round "i" (`.hx-i`) opens the Details sheet the old About link did.
- **Not on the website** (pick HW a). No shortcuts row, no results card (HS a, HR a). `tests/home.spec.ts`.
