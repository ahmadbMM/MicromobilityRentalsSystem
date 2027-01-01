# Sessions

## Closing one bike type on a session (2026-11-03)

`sessions.closed_types` (text[], default empty; migration `20261103210000`) lists the types riders can no longer book
on that session; the session itself stays open. Staff set it with **Close bike types** on the session's detail
(`showTypeClose`, beside Mark Full and Close; bike sessions that are not over only). The list and the detail name what
is closed (`_typesClosedLine`). The last open type cannot be closed there: that is the session's own Close.

- **The rule lives in the database.** `_type_closed_guard` (BEFORE INSERT OR UPDATE OF type_preference, session_id on
  `queue_entries`) raises `TYPE_CLOSED` for a type the row's session has closed. Staff pass, as they do the booking
  window. A row that keeps its type and session passes, so a rider's existing booking can still be edited and a
  waitlisted rider can still be moved up. It is named `trg_` so it runs after the triggers that rewrite the type
  (`queue_entries_comm_no_carbon`, `queue_entries_vip_no_carbon`; triggers fire by name).
- **On the form.** A closed type stays on the list, disabled and labelled Closed (`typeClosedPill`), with no Choose on
  its "i"; it is never seeded or carried over (`_regTypeShut`, in `renderRegister`, `setBikeType` and the validation).
  A rider changing a booking keeps the type that row holds. `_sessFromPrice` and the range shown before a type is picked
  (`_regRange`) skip closed types, and so does the kiosk (`_koTypes`), whose device is signed in as staff and so would
  pass the server. `_bookRefused` says `TYPE_CLOSED`
  and returns to the riders step; a reschedule refuses before moving anyone (`rescheduleBooking`), because the server
  would refuse only the rider on that type and split the party.
- **Staff pickers are not filtered**: the desk may still put a rider on a closed type on purpose.
- **Not copied.** A clone and a template start with every type open; "apply to future nights" leaves each night's list alone.
- **Website.** Experiences reads `closed_types` as an optional column group and leaves a closed type out of the "from"
  price and the price list.

## The "i" beside a bike type (2026-09-27)

Every real bike type on the booking form and the account page carries an "i" beside its pill
(`_typePick` wraps the pill; the pill alone keeps `data-type-slot`/`data-type`). It opens
`showBikeInfo`: the type's picture and a brief in every language (`bikeInfo<Type>` and
`bikeInfo<Type>For` keys), with "Choose this bike". `BIKE_INFO` names the picture:
`assets/bikes/<name>.webp` (road, road-carbon, hybrid, mountain, kids). Drop a picture in and run
`npm run build:html` - the build stamps `BIKE_IMG_V` from the folder so a replaced picture gets a
new address past the cache-first worker; with no picture the sheet draws the bike glyph
(`data-on-error`). The fleet is Alvas bikes: the pictures are studio shots from the distributor's catalogue on the
owner's Desktop (Climax, DA54, Cross 21S, Strom M50, Beta), the line named in `model` and shown
untranslated as the kicker, and each brief was written from alvas.bike specs (specs, no prose), and `level`
(with `easy` on Hybrid, the beginner pick) is the rider-level chip; the form says under the pills
that Hybrid is the easiest choice (`bikeInfoHint`).

## Few spots left (2026-11-15)
The user: "in the farmhouse session show everywhere that there are few spots remaining on the event card too". A ride
staff approve never counts its places out loud, and a ride that counts says "N spots left" only at three or fewer, so
the Farmhouse Night (79 of 130 places held) said nothing about filling up.
- **Stored**: `bike_slots._few` 1 beside `_time` (no column, no migration). `_sessFew(s)` = live, not full, marked.
- **Staff**: a "Few spots left" switch on both session forms (`_fewSessSwitch`, `#es-few` / `#ns-few`, class
  `few-sess`); the edit form opens on what the date has and its save keeps or drops the mark (`_fewSlot`, the editor
  rebuilds `bike_slots` from scratch, so a mark set only in the database would vanish on the next save). A template
  push keeps each night's own; a copied week and a clone start without it.
- **Riders** (`fewSpots`, all 10 languages): the event picker's Featured card (`_featCardHtml`), the date's card in its
  list (the plain card, and Defe's, yoga's and the farm's own via `o.few`), Details (Places: Few spots left, approval
  ride or not; on a ride that counts, in place of a count above three) and the farm's booking plate (`.fh-flow-few`,
  until booked). The waitlist, Fully booked, not open yet and the rider's own mark all say theirs first; three or fewer
  places on a ride that counts say the same words, never the count (2026-12-01, "Experiences review, the booking app's
  fixes" below: no rider screen prints a count of places). On the rust farm cards every status is milk (`:is(.sess-card.fh-card,.feat-card.feat-fh)
  .sess-card-spots`): the system strips a status's chip and its amber or red read under 3:1 on rust.
- Tests: `tests/few-spots.spec.ts`. Website: `lib/rides.ts` `fewOf`, the date card's and Featured card's status
  (`stateOf`), Details (`infoPlaces`), `src/lib/__tests__/few-spots.test.ts`.

## A theme per session (2026-12-10)

The owner picked a look per session on the session themes page ("i want each one to have a unique amazing theme that is
related to the session itself"; the Friday Ride "a fast speedsters theme ... the same color as the tag").
- **One set per kind** in the customer system (styles.css, beside `--k-sat`): `--k-<name>`, `-tint`, `-ink` (the build's
  `checkKindContrast` holds both pairs to 4.5:1), a drawing `--art2-<name>` (a 360 x 72 band, the Details sheet's top) and a
  motif `--motif2-<name>` (the 7px foot of a list row). Names: fri, sat, wed, pool, prep (the T100 prep workshop), yoga,
  farm, paint, blood, bus (KAUST transport), pm, snd, run, vl, defe, ktri, jcc, race (the T100 race), rmb (the Riyadh
  Marathon Build Up Race, 2026-12-24). `KIND_ART` lists the
  kinds that draw one.
- **The drawings are built by `node scripts/session-themes-art.mjs app.src.html [preview.html]`**, which writes tok.css,
  arts.css and maps.css to the folder it runs in; paste them over the three blocks. No drawing holds a word (Arabic turns
  `.k-art` round) except the workshop's T100, which a rule keeps unturned, as it does the Build Up Race's course, a real one. The circuit's is `JCC_TRACK` laid on its side.
- **Colours that moved**: the Friday Ride is its tag's coral `#C2410C` (`--ev`, `--tk-band`), the Wednesday ride the night
  blue `#1F5FA8`; neither wears the Saturday look now. The T100 prep workshop went from that coral to teal `#0F766E`, and
  yoga from clay to plum `#7E3F98` (the `--yg-*` set, yoga-mark.svg). Victory Lap keeps Fitness Empire's black, white
  chequers and purple; the T100 race its navy and aqua lines.
- **The cards (the owner, 2026-12-10: "make the cards look like the mock-ups i picked")**: on a list row `_kindArt(s,'sess-motif')`
  answers `.sess-band` for every themed kind but the circuit: the drawing 84px across the card's top, a veil in the band's
  colour (`--kb`) under the name, the name (the row's kicker) over it in the band's ink (`--ko`), the tick in the band's
  far corner. The Friday Ride's and Victory Lap's names lean (`--k-lean`); no capitals, as everywhere in the rider app. A
  kind with a card of its own (yoga, farm, paint, DEFE, both KAUST cards) wears the band above that card without a name.
  The circuit's rows are time slots and keep the 7px strip (`.sess-motif`).
- **The Wallet passes (the owner, 2026-12-10: "change them too")**: `render-art.mjs` `THEMED` draws each themed kind's strip
  from its `--art2-*` drawing, at the strip's end, fading into the pass's own colour at the start. The strips are then cut
  to a 64-colour palette (sharp `png({palette:true,colours:64})`) before their base64 goes into pass-images.js: as rendered
  they would have added about 1.6 MB to a 2.6 MB function. New colours in `RIDES`: Friday coral, Wednesday night blue,
  the pool its blue, the T100 prep workshop teal, yoga lilac with plum, the farm night dark with amber labels; a pass on a
  dark field holds the strip alone and so keeps the pass's own white logo. The Saturday pass stays white (the member's
  green pass must differ from it), as do Run for Her, Victory Lap, DEFE, the KAUST Triathlon and the tee painting; the
  circuit and National Day keep their fields. Google's `KIND_COLOURS` follow (functions/api/google-wallet.js).
- **Not done**: Petromin's pass (its red is the owner's, and Dukan shares the night), the blood drive's two passes (donor
  and visitor must differ) and the bespoke Featured cards' own art. `tests/session-themes.spec.ts`.

### The second round (2026-12-30)

The owner picked again on the session themes page: a new look for the Wednesday ride and 13 more, "keep" for the rest.
What this block says wins over the lines above.
- **New drawings**, one figure each in `scripts/session-themes-figs.mjs` (200 x 84), set by `session-themes-art.mjs` (`FIG`)
  at the band's end over the kind's two colours: wed (the Jeddah fountain at the blue hour), sat (two speech bubbles, a bike and a coffee, on forest), fri (first
  light), prep (three rings), yoga (stones), blood (the bag), evt (event, megaphone), trd (test ride, cones), tyouth (steps),
  ktri (beach flags), bus (road sign), defe (scarf), are (Arena, loaded bar), rmb (countdown posts). No drawing holds a word,
  so every one turns round for Arabic. Every kind in the app now has one (`KIND_ART`).
- **Colours that moved**: Wednesday `#35566F`, an event violet `#7C3AED` (the plum `--sf-plum` is now a held bike's only), a
  test ride grey `#4B5563`. The Build Up Race's course stays on its own large card and flow head (`.bu-hero`, `.bu-flow-head`).
- **One symbol a kind on every screen**: `KIND_IC` alone (the staff `SESS_MK_IC` and the ticket's `TK_KMARK` are gone).
- **The name in two lines** on the band (66% wide); **Details' main button** in the session's colour.
- **Tickets**: the drawing across the top (`_tkArt`, `.tk-art`, 64px), the symbol beside the logo, the number in the
  session's colour. This takes the place of the owner's 2026-11-13 "remove the images at the top of the booking cards". A
  place still asked for keeps its outline (2026-12-25); a folded ticket keeps a 6px line.
- **Staff**: names, marks, the requests list's bar (`.rq-ev`) and the week's cards' start edge wear the session's colour, light
  and dark; a card's open, full or closed is its badge's word. The Sessions section's own list, table and calendar keep the
  green / grey status edge the owner asked for on 2026-11-10.
- **Wallet**: strips and `RIDES` follow for the changed kinds; the donor's pass is crimson, the visitor's pale pink.
- **Announcements**: a headline-only picture (1500 x 500) over the text, with Save picture (`_annPicDraw`, announce.js).

### A session's own link shows its headline in WhatsApp (2026-12-31)

The user: "the newly created headlines i want them to appear automatically whenever their session link is typed or pasted in a
whatsapp message, create links for all types of sessions on both main website and booking website".
- **The links**: `experiences.micromobility.sa/s/<slug>` opens the kind's next date, `/s/<slug>/<session id>` that date;
  `?lang=ar` for Arabic. The main website's are `micromobility.sa/experiences/<slug>[/<date>]`, the same slugs. A pool session
  and a Saturday ride can both have a bare date for an id, so a link always says its kind.
- **The answer** (`linkCard`, functions/_middleware.js, `LINKS`): one small page for everyone, with the picture's tags and a
  script that goes on to `/reserve?ev=&kind=&session=&stay=1`. `stay=1` keeps somebody not signed in here (the user's pick);
  an older link, `/reserve?ev=&session=`, still sends them to the main website (`mmGo`), and shows a chat the same headline.
- **Hidden kinds** show their name and picture to whoever is given the link (the user's pick), never the day.
- **The pictures**: `assets/share/`, 1200 x 630, drawn by `scripts/share-pictures.mjs` with `_annPicDraw`. After a change to a
  kind's name, colour or drawing, run it, raise `PIC_V`, and copy the files to the main website's `public/share/headline`.
- **A new kind** needs a row in `LINKS`, one in `SHARE_SLUG` (app.src.html), its pictures, and the website's `XP_CARDS`.
- **Messages**: a single session's announcement carries `_sessLink`; the week's and a rider's own keep the front page.
  Announcements > Headline pictures has Booking link and Website link under each picture.

## Sessions is a section of its own (2026-11-06)

The owner: "separate the bookings and sessions pages, make them in separate clickable sections and add more features to
the sessions page and customizability as much as possible". Sessions has its rail entry under Bookings (`data-stab=
"sessions"`, `#tab-sessions`, `/sessions`), admins only as before; an account section list naming `queue` names
`sessions` too (`_modIds`). `setStaffTab('sessions')` opens it; `S.queueView='sessions'` (an old link, a stored view,
older specs) is sent there by `renderStaffQueue`. `renderSessions` draws only while the section is open and lives in
its own staff part (`STAFF_PARTS.sessions`), which took ~33 KB off the desk core; its strings (promo codes included)
come with that part's language packs, so a spec that switches language and acts at once waits for them.

- **What the page has** (the helpers are `_ss*`, beside `renderSessions`): figures for the sessions from today on
  (`_ssFigsHtml`; each list figure applies its filter), time range pills (`S.sessRange`), a search (`S.sessQ`, every
  word must match `_ssHay`), Status / Kind / Sort / Reverse / Group by in view and Fill, Location, Day of the week,
  Who can book (when any session has a rule) and Needs attention under Advanced, a result count, Clear filters and
  Export CSV. Layouts: the cards with the detail pane, the table (`_ssTableHtml`: sortable headers, tick boxes, the
  selection bar `_ssBulkHtml`) and the month. Group by (`_ssGroups`) keeps the list's order.
- **Customize** (`_ssCustOpen`, in `#confirm-modal`): the table's columns (`S.sessCols`, `SS_COLS`), the card's lines
  (`S.sessCard` lists the hidden ones, `SS_CARD`), the page's blocks (`S.sessHide`: figures, booking window, promo
  codes), compact rows and group by. Each tick applies at once and is saved with the filters in `state.sessions`
  (`ST_KEYS.sessions`); saved views are `SV_SECS.sessions`.
- **Bulk status** (`_ssBulk`): one `update ... in(id)` after a confirm, one Undo that puts each session back. Closing
  never settles riders (Close is not close-out). The detail adds waitlist / checked in / completed / no-shows / money in,
  Open in Bookings (`_ssToBookings`), Copy link (`/bookings?session=`) and the riders' CSV.
- `tests/sessions-section.spec.ts`.
- **The review of 2026-11-07 (SS01-SS10, migration `20261107110000`, helpers `_n6s*`).** The server's `mm-sessions-tick`
  (pg_cron, every 5 minutes, `_sessions_tick`) closes an open or full session two hours after its window ends (status
  only, never a booking) and opens one whose `opens_at` has come; the page's "Past, still open" figure closes what it
  has not reached, and bulk Open skips past dates. New sessions are a Draft (`sessions.draft`), Open now, or Open at
  (`opens_at`); `_session_published` clears both when a session opens. A Repeat links its nights by `series_id`
  (every 1 or 2 weeks, until a date, `N6S_MAX_NIGHTS`); the detail's "Select series" and the editor's "apply to the
  following nights" use it. Making, copying (selection bar: Copy to another week) and moving a session go through
  `_n6sClashGate` (same kind that date; overlapping times where both name a place; shared picked bikes), which asks
  Skip those dates / Create anyway: a spec that makes a second night of a kind on a date clicks "Go ahead anyway".
  The selection bar's Edit (`_n6sEditOpen`) writes only filled fields, one write a session, one Undo. Every new column
  is read off the rows (`_n6sCol`), so the page works before the migration. `tests/sessions-review.spec.ts`.

## Cancel session: the money and the codes go back (2026-11-10, migration 20261111010000)

The user: "allow staff to cancel a session even if it had bookings in it, return all money to customers and return all
codes used and free rides used to them". Picks: money taken at the desk goes back the way it was paid unless the rider
picks the wallet (the Terms' wording of 2026-11-04), chosen rider by rider; a one-person code that has ended, or ends
within 14 days, gets 14 more days.
- **Where.** The session's Cancel session button (was Cancel the night; `_cnCanCancel`): any session not deleted, not
  called off already (`cancelled_at`), dated today or ahead, open, full or CLOSED, for staff who edit Sessions, while it
  has live bookings or money held on one cancelled before. A night already past is Close out's. Delete on a session
  with live bookings opens it instead of refusing. The sheet (`showCancelNight`, `#cancel-night-modal`) lists every paid
  booking (`_cnOwed`: live, or cancelled before and still paid; not one paid online, to a race's organiser or by the
  wallet) with a Back how paid / Wallet switch (`_cnPick`; the wallet is an admin's, needs an account, never a race,
  `_cnWalOk`), the wallet parts and online payments that look after themselves, the codes going back, a reason, the
  message and the WhatsApp links.
- **The server does it all** (`staff_cancel_session(p_id, p_reason, p_wallet, p_op, p_approval)`): the session closed,
  `cancelled_at` stamped, `cancel_reason`, `opens_at` cleared (mm-sessions-tick would open it again), FIRST so the fill
  rule promotes nobody; what the desk took (`_wallet_amount` less the wallet's part, read off the ledger for a row
  cancelled before) into the wallet for the ids in `p_wallet` (ledger note `not_given: <reason>`), every owed row marked
  unpaid; live bookings cancelled `staff` / `session_cancelled` / the reason as `cancel_note`; each code's use back by
  `_promo_count`, personal codes extended; bikes still in-use freed. Checks: Bookings edit right, PIN, the refund right
  and the manager limit on the total when money goes back, admin for any wallet. It answers `by_hand` (name, phone,
  amount, method, card part), `wallet`, `wallet_back`, `online`, `organiser`, `codes`, `extended`, `rows`, `bikes`.
- **After.** The page restocks add-ons, logs one Action Log line per refund (`k:'refund'`), and `_cnResult` lists what
  staff give back by hand (Copy list) with a line for each thing done by itself. No Undo once money moved; with none,
  Undo (`_cnUndo`) puts bookings, bikes, add-ons and the session's status, reason and timed opening back. A database
  without the function (`_rpcAbsent`) takes the old page-side cancel (`_execCancelNightOld`), money untouched.
- A booking's reason reads "Session cancelled" (`CANCEL_SYS`, with the staffer's words); the session's badge reads
  Cancelled. SQL tried on a local Postgres with the live triggers (`_wallet_follow`, `_promo_count`, `_queue_stamps`):
  45 checks. `tests/cancel-night.spec.ts`.

## Few spots left, automatic (2026-11-18, no migration)
Item 4 of the staff Bookings round; extends "Few spots left (2026-11-15)" above. Spec: `tests/few-spots.spec.ts`.
- `bike_slots._fewAt` (whole number 1-999; empty = off), set as "Automatically at N places left" under the switch on both
  session forms. `_sessFew(s)`: live, not full, and the switch OR places left (`spotsLeft`, the count behind "N spots
  left") at or under `_fewAt`. An approval ride with no spots/capacity of its own follows the switch alone. Waitlisted
  requests hold no place. A count of three or fewer, Waitlist, Fully booked, not open yet and the rider's own mark still win.
- The editor rebuilds bike_slots from scratch, so `_fewAt` is carried through `_saveSessionEdit`, `_nsSlots`, `_nsCopy`,
  templates (`NS_TPL_KEYS`, `NS_TPL_BLANK`) and Copy week. Words `fwaAt` / `fwaUnit`.
- **Website mirror** (mm-platform apps/web/src/lib/rides.ts): `fewAt` read from `bike_slots._fewAt`, and few is on once
  the places left reach it; keep the two in step.

## No bikes at check-in and check-out on a session without bikes (2026-11-27, no migration)
The owner: "change all non bike related to not include anything related to bikes especially when checking in and out".
A session without bikes is `_noCycle(s)` / `_ncEntry(e)` (KIND_TRAITS bike:false). Answers: Checked in (`tkStIn`)
instead of On bike; no height and no size; "participants" instead of riders. Spec: `tests/non-bike-checkin.spec.ts`.
- **Status word** `_stKey(e, st)` (beside STATUS_KEY): `tkStIn` for an active booking on such a session. Used by
  `statusBadgeFor` (was blood only), the party row and card, the session's riders list, exports and prints, global
  search, `_partyCountsLine` (`_nPeople` for the count), the booking card, reports (`_noCycle(sess)` beside `_run`).
  `_ncQ()` (the roster shows one such session) names the Live count's and the status filter's figure.
- **The two-hour bike rule** (overdue banner, the amber timer, the bell's Rides past 2 hours, My shift's Out too long)
  counts bike sessions only.
- **Check-in drawer**: `_hBadge` drops the height, size, type and Last bike (`_prdLastCi`) row; the NFC receipt is off;
  a bike tag or sticker scanned while such a check-in is open is not routed into it (`_bikeArrived`, `_ciReceiveBike`);
  Last ride is Last visit with no bike score (`lfbTitleNc`); party step "Participant n of m" (`ciStepOfNc`).
- **Scanner**: details list names only (`nc` on `_scanDetailsOf` rows); `scanDoneNc`, `scanExpressPartyNc`,
  `ciAddScanHintNc`; the add-booking search shows no bike type. **Door** card: no height, size or type.
- **Walk-in form**: no height fields, "Add participant" (`beAddPersonBtn`) when the session has no bikes.
- **Close-out**: `closeOutBodyNc` (S._coXC.nc), `coXMayArriveNc`, `coXAskTitleNc` / `coXAskBodyNc`; night notes
  placeholder `sntPhNc`. Dashboard: `dashInNow`, `dashDoneTodayNc`, `dashBookedTodayNc` when any of today's sessions
  has no bikes. Checklists and crew roles were already gated (`CK_BIKE`, `_crwRoles`).
- Not changed: the Height report in Analytics, aria labels that say riders (ciPartyLabel, ciChainLabel).

## Gravel bikes counted as Road or Hybrid (2026-12-08)

- `bikes.counts_as` (migration 20261208200000, applied on staging and prod): `'Road'`, `'Hybrid'` or null; a check
  allows it only on a Gravel bike, and anon/authenticated read it (the fleet is read by column, `BIKE_COLS`).
- The bike form (Inventory > Bikes, Add / Edit / Clone) shows "Count in inventory as" (Gravel only / Road / Hybrid)
  while the type is Gravel (`S._bkCountsAs`, `_bkCountsSet`); `_bkCountsVal()` writes null for any other type.
- `_bkIs(bike, type)`: the bike is that type, or a Gravel bike counted as it. Used for the type sections' amounts
  ("incl. N gravel" on Road / Hybrid, "N counted as X" on Gravel; the bike is still LISTED under Gravel), `_wlAvail`,
  the walk-in "none free" line, auto-assign and the suggested bikes, the assign picker's preferred list, the "other
  type" price question, `_ciBikeMatch` and the bike-price fleet counts (`_bprFleet`).
- `_bkSlotType(bike)`: the ONE type a bike holds a session place of (`counts_as` or its type), so a picked fleet counts
  it once: the session bike pickers (it is listed under Road / Hybrid there, and Select all of a type takes it), the
  slot counts written on save, `_n6rTypePlaces`, `_bprSizePlaces`, `_n6rFleetOut`, the slot summary, `inFleet`.
  The database's `_type_places` reads `coalesce(counts_as, type)` the same way (20261209090000, both DBs).
- The CSV import has a `counts_as` column (after `type`; aliases counts_as / count_as / counts / counted_as): empty,
  Road or Hybrid, and a value on a type other than Gravel is refused (`bkImportErrCounts`). The check-in's quick Add
  bike asks it too (`S.modalAddBikeCounts`, `_bkmCountsSet`).
- Spec: tests/gravel-counts-as.spec.ts.

## Rain warning on a session, on demand (2026-12-28, no migration)

The owner, 2026-12-27: "put a warning today in the website until 11 pm that not to speed today in the circuit because
of the rain ... on the website and on all booking cards"; 2026-12-28: "add a button on the website on all sessions to do
this on demand on any session whenever this happens and make me choose the start time and date and end time and date".

- **The data.** A session's `bike_slots` carries `_rain: {f, u}`, two moments as ISO strings (from, until). It is on
  while `f <= now < u`, on a session that is neither deleted nor cancelled; anything else (no key, an end before its
  start, words that are not moments) is no warning. No column, no function: riders' reads (`sessions_public`,
  `my_gated_sessions`, `list_sessions`) hand `bike_slots` over whole, and the main website reads the same key
  (mm-platform, `lib/rain-warning.ts`). A rider's page gets it with its next read of the sessions (the shared read is
  cached for up to a minute at the edge).
- **Staff.** Sessions: **Rain warning** stands in sight on every session's detail beside Open in Bookings (the simple
  phone view too), and on the bulk bar of the Table for the selected sessions. Its pop-up (`_rnwOpen`, the sessions
  part) shows the words riders will read and asks four fields: start date, start time, end date, end time, in Riyadh
  time. They open on the warning the session holds; else from now to the session's own end, to 23:00 tonight, or three
  hours on. Refused: a missing field, an end not after the start, an end already gone. The save (`_rnwWrite`) reads the
  row's `bike_slots` from the server and lays the key in, so nothing else of the session is written; Undo puts back
  what stood there. A session with a warning on or ahead says so on its detail (`_rnwLine`: the two times, On now or
  Scheduled, Turn off) and on its row in the list (`_sessExtraBits`, `ssx-rain`). `_editOk('sessions')` holds all of it.
- **Whatever writes `bike_slots` whole keeps or drops the key on purpose.** The editor's save carries it
  (`saveSessionEdit`), a template pushed onto its dates keeps each date's own (`_nsTplPush`), a copy to another date
  starts without one (`_n6sCopyRow`). A new writer of the whole object must do one or the other.
- **Riders.** The core asks only whether one is on (`_rainWin`, `_rainSess`, `_rainSync`: after each read of the
  sessions, on each draw of a rider page and every 20 seconds; not with no signal, when the part's file may not be here). What is drawn is the rider part `rain` (`_rainTk`, `_rainDraw`), fetched the first
  time a warning is on: the band `#rain-warn` over every rider page while ANY session's is on, a block on the sign-in
  box (the fixed sign-in backdrop covers the band, so a visitor reads it there), and a block on the booking cards of
  THAT session (`data-rain` holds its id), not on a past card. Staff pages draw none of it. The words are
  `wetWarnTitle` / `wetWarnBody`, in the sixteen languages; the Arabic speaks to women and men alike.
- **Two names chosen for the build.** The staff words are `ssRain*`, not `rnw*`: the People part builds an id as
  `'r'+…`, which the build reads as a key prefix, so every staff key starting with r that one other part says is held
  in the desk core's pack. The riders' two words are `wetWarn*`, not `rainWarn*`, for the same reason on the riders'
  side (a side file's `'r'+`): named so, their English rides in `rider-parts/rain.js`, not in `app.js`.
- **The customer figure did not move** (frozen at 416: main read 415.9 on CI the day before): the drawing and the
  words are in the part, and the core's lines replace the fixed-date warning of 27 December.
- A second refusal at the same button now replaces the first one's words (`_actPaint`): the box used to keep the
  first for its 12 seconds, which this pop-up's three refusals showed.
- Spec: tests/rain-warning.spec.ts.

## The water of a session (2027-01-01, migration 20270101120000)

The user, 2027-01-01: "add the amount of water bottles and cartons to each session make it collapsable on sessions editor
and allow me to edit and add in the booking page too, number of cartons and the brand make it as a list every selection
needs to have an image and name, if the cartons were the same or have different sizes and amounts, for example 2 cartons
1 40 pieces 330ml 1 20 pieces 500ml for instance and allow there to be presets to save time". Asked, they chose: what
came back is counted too, anyone who edits Sessions or Bookings edits it, totals in Reports, a copied session starts with
its source's water, and the bottles come out of Inventory's stock. Staff only: riders and the website see none of it.

- **The data.** Four tables nobody reaches through the API, and seven functions (the migration's header lists them).
  `session_water` is one row a session: `lines = [{b, c, p, ml, left}]` (brand, cartons, bottles a carton, a bottle's
  size in ml, and the bottles that came back, absent until counted) and a note. `water_brands` is the list staff pick
  from (English and Arabic name, a picture: a file under `assets/water/` or one uploaded to the `photos` bucket, nothing
  else passes the save; hidden, never deleted). `water_presets` is a named set of lines. The bounds are the database's
  (`_water_lines_clean`): at most 20 lines, 1-500 cartons, 1-200 bottles a carton, 50-20000 ml, no more left than taken.
- **Who.** Reading is every staff account's. Saving a session's water asks `_staff_mod('queue', true)` (Sessions reads
  as Bookings there); brands and presets are admins'; counting a water in Inventory asks Inventory's edit right. The
  page follows what `staff_water_book` says it may do (`can`), with `_editOk` beside it.
- **Where staff meet it** (`src/js/staff/water.js`, staff part `water`: the pop-up and the report; the button, the
  forms' group and the carry-over stay in the core and the sessions part):
  - Bookings' head, with one session chosen, and a session's detail in Sessions: **Water** (`_wtrBtn`), which says the
    cartons and bottles once there are some. An account that cannot edit sees it only when there is water to read.
  - The new-session form and the editor: a folded **Water** group (`_wtrGrp`, through `_nsfGrp`: keys `water` and
    `wtre`, its one line from `_wtrGrpSum`). The editor's opens the pop-up, which saves by itself. The new form's lines
    wait in `S._wtrNew` (a preset in one tap, or the pop-up) and are saved onto every date the form makes (`addSession`,
    after the volunteers' switch).
  - The pop-up (`_wtrOpen`): presets as chips; each line a brand (its picture and name, a tap opens the list), cartons
    with a stepper, bottles a carton and size with the usual values offered, and from the session's day on, Left over;
    the line's bottles and litres, and the stock of a water Inventory counts. **Add water** opens the brand list, every
    choice a picture and a name; admins add a brand there or switch to editing them, and keep the lines as a preset
    under them. A field typed updates the sums in place; nothing but a stepper, a pick or a save redraws the box (a
    redraw on leaving a field would take Save from under the tap).
  - Reports > **Water by session** (`_wtrReport`): a date range, the brands' sums and each session's, a CSV.
- **It follows the session.** Copy a week and Fast clone: `_n6sCopyRow` notes the source's lines against the row
  (`_wtrCarry`, a WeakMap, so nothing rides in the insert) and `_n6sInsertAll` saves them onto the id made, without what
  came back. Clone fills the form's group (`cloneSession`). A session that takes a new id when its date moves keeps its
  row (`_wtrMoved` after `staff_move_session`; `staff_session_water_move`).
- **Stock.** Inventory counts bottles. `water_stock_items` says which Inventory item holds a brand's bottles of one size
  (the VOSS 250 ml water the desk already counted is linked by the migration); a line with no such row moves nothing
  and says "Not counted in Inventory", with **Count in Inventory** for whoever edits Inventory
  (`staff_water_stock_item`: the Drinks item called Water of that brand and size, else a new one at zero; the row
  keeps the day it was linked, `since`, and the sessions before that day never move it). A session's water moves the stock only once its day has come
  (Riyadh): the bottles taken less those that came back, one `inventory_moves` row with the reason `session_water` and
  the session as its ref; a later edit moves the difference. A date still ahead is settled by the first
  `staff_water_book` on or after its day, so a ride copied twelve weeks on does not empty the shelf today. A cancelled
  or deleted session holds nothing.
- **A database without the migration** answers `staff_water_book` with "no such function" and the page draws none of
  this; the suite's stub answers `null` for the same effect, so no other spec meets the button or the group.
- **The starter brands' pictures** (`assets/water/*.webp`, 320 px) are retailers' and the brands' own product shots,
  fetched 2027-01-01 at the user's word ("add the water company images yourself"); the repository is public.
- Spec: tests/session-water.spec.ts.
