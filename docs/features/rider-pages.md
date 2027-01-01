# Rider pages

## The customer system (2026-09-30)

A research pass (the owner: "how can we enhance the ui/ux of the booking app ... i dont want it to look
AIsh", then "fix them all") found the rider screens reading as a template rather than as MicroMobility:
five identity layers stacked in `styles.css` (the Jeddah Corniche Circuit motorsport base, "light theme
more black", two customer reskins, the white header) gave nine screens 22 text colours, 24 font sizes and
14 radii, the motorsport face on labels, Arial in buttons and capitals by accident; and the flow held back
price, payment, venue and the bike rule until after booking.

- **One layer, last in the file.** Everything a rider sees answers to the `CUSTOMER SYSTEM (2026-09-30)`
  block at the end of `styles.css`, scoped to `body:not(.view-staff)` (staff screens never match it; their
  styling is unchanged, though English strings the two sides share read in sentence case there too). Its token list is the mm-platform tokens: paper, ink, one action green (`--go`), neon
  on the night surface and, since round two (2026-11-08), as a fill with ink type on light (never neon text on
  light). Outside the token list the block says `var(--name)`: **the build refuses a
  raw #hex, rgb() or hsl() between its banners** (`checkCustomerColors`, scripts/split-staff.mjs,
  tests/build-checks.spec.ts). Sentence case and no tracking on every label (`:is(#cu,*)` weighs as an id
  so it outranks the older id-scoped rules); 10px controls, 14px cards, 18px sheets; the primary action
  is the one pill; cards are a hairline, only a sheet casts a shadow; nothing is frosted.
- **The night ticket.** A booking that holds a place is drawn dark (`tk-live`: near-black, neon number);
  today's gets `tk-today` and the one designed motion (a neon line drawn across its top). A waitlist
  place (`tk-wl`, paper, dashed amber), a reservation staff have not confirmed and a past ride (`tk-past`,
  no code, calendar, directions or Wallet) stay paper, so dark always means a place is held. Waitlisted
  riders keep their QR: checking in at the booth is how they leave the waitlist. **Superseded 2026-10-06**: every
  ticket now wears its event card's colours in every state (see "Tickets and Wallet passes in their event's
  colours"); the state classes remain and the status line, the code and the dashed edge say the state.
- **Icons are drawn; no emoji anywhere.** The owner, 2026-09-30: "use no emojis always create your own
  icons". Rider screens use `_CU` / `_cuIc(name, px, flip)`: one monoline stroke (1.75 on 24, round ends,
  like the ML mark); `flip` mirrors it in Arabic and Urdu. Staff keep `_ART` / `_artIcon`. Message and
  share templates are plain text. **The build refuses an emoji in app.src.html and check-i18n in any
  language pack** (`checkNoEmoji`); ✓ ✕ ✎ ★ are typographic marks the desk still prints.
- **Money on rider screens is `_sar(n)`**: the Saudi riyal sign U+20C1 left of the amount in every
  language (SAMA), LRI/PDI-isolated so Arabic cannot flip it; `_sarRange`, `_cuPrice` for add-ons. The
  glyph comes from `fonts/Riyal-*.woff2` (Noto Naskh Arabic subset, OFL, `fonts/OFL-NotoNaskhArabic.txt`),
  declared in `fonts/fonts.css` under Space Grotesk and IBM Plex Sans Arabic **with the same weight
  descriptors as their existing faces** (a face with a range of its own wins the weight match and sends
  every other character to the next font). The desk keeps "SAR".
- **Dates, times and numbers go through `_dtf(locale, options)` / `_fmtD(date, options, locale?)` /
  `_fmtN(n, options)`** (2026-12-08): they pin the Gregorian calendar, Western digits, Riyadh's clock
  (unless `timeZone:'UTC'` is given for a bare day or month) and a stated hour cycle (`_hcOf`). Never
  `toLocaleDateString` / `toLocaleTimeString` / `new Intl.DateTimeFormat` directly, and never read a
  YYYY-MM-DD key from a formatter (`_ksaYmd`); `tests/pinned-formats.spec.ts` refuses both. Weeks start
  on Sunday in every language. Text that leaves the page with no markup (WhatsApp, share, title,
  aria-label) isolates a code, phone, time or Latin name with `_isoT` (always) or `_isoR` (when the
  page is right to left); `_tplFill` does it for every filled-in value with Latin letters or digits (and no Arabic script of its own) in a message with Arabic in it.
- **Counts** use `_tn(base, n)`: keys `base_zero|one|two|few|many|other` in every language, chosen by
  `Intl.PluralRules` (Arabic's dual and 3-10 forms). check-i18n reads the suffixes as dynamic and lets a
  plural form drop `{0}` (Arabic "رحلتان"). Arabic strings use Western digits only.
- **What a rider is told, and when.** Session cards show Today/Tomorrow, the time as the headline, bike
  collection time, "from" price and places left under four; the riders step shows the running total from
  the start (`_regPriceBox`), prices on the type pills, how it is paid and that the type is a preference
  (the post-booking Payment Info popup is gone; the National Day popup stays). Tickets name the venue
  (`_venueName`: one name, the Jeddah Corniche Circuit) and what is owed. My Bookings runs soonest first
  (two on one day by their start) and keeps past rides as Apple Wallet keeps passes (see "My Bookings as a
  Wallet" below); on a ride day the landing opens with that ride (`_todayCardHtml`). On a wide screen the wizard's
  later steps sit beside a sticky summary (`_regSideHtml`).
- **The event tiles are out of the system.** The owner, 2026-09-30: "return the event cards to how they
  looked before this commit, no images". The tiles (`.landing-event-card`) are drawn by the older layers
  as they were: the system's all-element rules pass them by (`:not(:where(.landing-event-card, ...))`),
  the old token values are held on them, their subtitles are the hand-written ones, and they carry no
  photographs.

## My Bookings as a Wallet (2026-10-31)

The owner: "find an organised way to organize and sort the bookings in my bookings page, make the past bookings be
sorted the same way apple pass sorts bookings and cards".
- **Rides ahead** (`_myRideGroups`) run soonest first, two on one day by their start time, each a whole ticket. Dates
  are compared as text (`YYYY-MM-DD HH:MM`), never through `new Date(sessionId)`: an id with a suffix is not a date.
- **Rides done** are Wallet's stack (`_wlStackHtml`, `#mr-past`): the latest on top, each pass only its top strip
  (`_wlStrip`: the ticket's mark, the ride's name and the date, what a pass shows in the phone's stack) in its event's
  colours, its tail (where a theme draws chevrons or stripes) under the next pass. Tapping a strip takes that pass out
  whole (`renderBookingTicket` with `toggle`: its header is the button that puts it back); one is out at a time, and
  the choice is kept per account across repaints (`S._wlOpen`). A ride finished today is out by itself. `_wlToggle`
  redraws the stack only, so today's ticket line does not start over. The section titles carry their counts.
- The stack's CSS sits after "TICKETS IN THEIR EVENT'S COLOURS", whose cards set their own padding with the same
  weight. The website lists no past rides (only tonight's), so it has no stack. `tests/my-bookings-stack.spec.ts`.

## My Bookings after the research round (2026-11-10)

From reports/Rider Bookings page enhancements.md (git-excluded); the user: "do everything" except the owner's four
open decisions, which stay as they were: upcoming bookings stay whole tickets (no compact rows), the rating gate still
opens whenever, the cancel dialog says nothing about where money goes, and no-shows stay off the page.
- **The record.** With no email or SMS the page is the rider's only record. `_myRideGroups` returns `cancelled` too:
  a booking cancelled (by the rider or by staff, Cancel session included) shows as one quiet `_mrCxRow` under the
  bookings ahead ("Cancelled by you" / "Cancelled by us", `mrCxByYou`/`mrCxByUs`) until its day has gone
  (`_mrCancelled`); no code, no money, nothing to press. A rider turned down for an approval ride (`approval
  'rejected'`) is never told by this row. A ride `done` but not yet marked paid is in Past (it used to vanish until
  the desk marked it paid); `_rideCompleted` is unchanged for its other readers.
- **Order.** The lockers block (`_lkOwnHtml`) comes after Upcoming: tonight's ticket is the first code on the page.
- **The ticket.** The date is one start-aligned line under the header (`.tk-when-d`: Today · weekday date · time) and
  the place one more (`.tk-when-p`: venue · collect time · gender chip); the class `cu-tk-when` stays for the themes'
  colours. On the ride's day (waiting, active or waitlist) the code is drawn at 224px under the number
  (`.tk-qr-big`, `_bigQr`); other days keep the 132px corner code. A ticket's code canvas is named with its payload
  ("Booking QR code MMC-12-ab12cd"). The route and the add-ons fold behind one Details row (`_tkMore`, open state per
  ticket in `S._tkMore`, `infoDetails`); the staff Booking card (`opts.card`) shows them open with no fold.
- **Buttons.** Calendar and Directions side by side, Share a 48px square at the end of their row, today's bike ride
  a whole-row Live map (`SITE_URL/live?session=`, the website's own link). Directions (`_dirBtnHtml`): a meeting
  point's link as before; the circuit at the booth pin (`_BOOTH_PINS.JCC`, src/js/ticket-calendar.js) as a Google
  Maps directions link, or on an iPhone/iPad a centred choice of Apple Maps / Google Maps (`_dirPick`; the dialog
  closes a tick after the link is followed, `_dirPicked`); any other named place searched by name (it used to open
  the circuit). Share (`_tkShare`) sends words and a link, never a picture of the code or a name; members-only,
  Petromin and blood rides link the front page. A waitlist's Cancel says Leave waitlist, and so does its dialog.
- **Calendar.** `downloadBookingICS(sessionId,bookingId)` writes one event per booking: `UID:booking-<id>@micromobility.sa`,
  `SEQUENCE` = seconds now, `URL` back to /my-bookings (`_icsBody`). On an iPhone/iPad, online, the file comes from
  `/api/ics` (functions/api/ics.js): a hidden form POSTs the rider's id and token (never in an address) with the
  event's words into a new tab; the function checks with `my_bookings` that the booking is the rider's, still
  standing and on the event's day, then answers `text/calendar`. Everything else saves the page's own file. Google
  Calendar's add link was left out on Android: it has no UID, so each tap would copy the event again.
- **The desk.** `_wakeWant` keeps a rider's screen on while My Bookings shows a `.tk-qr-big` (staff rules unchanged);
  `setCustTab` lets it go on any other tab. Offline, Edit, Reschedule and Cancel answer a centred dialog with Try
  again (`_offlineStop`, `offlineActTitle`) before anything is asked. Painted from the boot copy (`S._cacheOnly`),
  the title carries a drawn saved-copy mark, no sentence. The countdown is `role="timer"`.
- **Look.** Rider-row chips at 12px (were 10 and 11), the type badge and the JCC waitlist pill as pills (were 6px),
  tabular figures on numbers, money and times. A strip coming out of the stack morphs into its ticket with a View
  Transition (`view-transition-name: mr-pass`, skipped under reduced motion; the grid-row grow stays the fallback).
- Already in place before this round, so not built: the refresh when the app comes back into view (RT_CUST_GAP_MS)
  and explicit Gregorian calendar and Latin digits for Arabic (`LANGS[].locale`).
- `tests/my-bookings-research.spec.ts`.

## A code tapped fills the screen (2027-01-01)

The user: "when clicking on qr codes open them with the full size of the screen". `_qrTap(text,label)` gives an element the
attributes that open it (`data-qr`, `_qrFull`); `_qrBox` (every ticketQR/_tcdQR) carries them, and `_qrPaint` makes the box a
button unless it already stands in one (an open booking's head). The staff codes drawn without `_qrBox` (bike page, lap poster,
sign-in code, waiver code, links, Ask, volunteers' arrival) call `_qrTap` themselves: a new code on screen does the same. A code that lets someone in passes `hid`, so its text is never in the markup.
- The full screen itself is the rider part `qrbig` (app.js has no room), fetched at the first tap and precached by the service worker.
- `#qr-full` is a `.modal-backdrop`, so Escape, Back, Tab and the focus are the pop-ups' own; a tap anywhere closes it. Its
  z-index is over every gate, as a code may be opened from any pop-up.
- A live ticket code keeps changing (`_tcdTick` finds its box) and keeps its moving line; the screen stays awake (`_wakeWant`).
- Each second it looks for its code on the page under it: gone (checked out, cancelled, a sign-in code over) closes it, a new
  tone (paid) redraws it.
- A rider's own ticket link (`t/t.js`) does the same with a class (`.qr.big`); the website has its own (`QrTap.tsx`).
Spec: tests/qr-full.spec.ts.

## The booking ticket after the Bookings research (bk9, 2026-12-09)

From reports/Bookings tickets and Wallet pass 2026-12-09.md, items 1-9 and 11-14 (10, "You're next", left exactly as it
was). `renderBookingTicket(entries,opts)` keeps its signature; the staff Booking card (opts.card) keeps Details open and
shows no More button and no clock. Spec: tests/bk9-ticket.spec.ts.
- **Number once (1):** the big number only. A one-rider ticket has no "Riders · #n" line and no #n chip on its row; a
  party keeps "Riders" (no number) and each row's chip. A consecutive range is `#53–55`, nowrap (the circuit's `cu-num-m`
  clamp divides by 3.9 so it fits beside the corner QR; its allow-list/baseline entries moved with it).
- **Money once (2):** one Total = rides + add-ons (not the locker line) + lockers (`_lkTkDue`: each booking's locker fee
  or its reservation's price, plus the evening's own lockers not paid). Pay at the booth / Paid / On the house sits once
  beside the Total; a party's rows show their own amounts only when price or paid state differ (`_rowMoney`). Paid is a
  tick in the ticket's quiet ink, never `--neon` (red on some themes).
- **Locker (3):** `_lkChip` "Locker 7 · 6–8 PM" in `--night-2`/`--night-ink` on themed tickets; the "Locker" heading went.
- **Face (4):** Live map (ride day, its own row), Directions, More. More (`_tkActsOpen(id,codes)`) is a centred
  confirm-modal pop-up titled with the booking's event and date: Calendar (not on a waitlist), Share, then (opts.actions
  and a waiting/waitlist row) Victory Lap edit / Edit / Farm drop / Reschedule / Cancel or Leave waitlist, each under the
  rules its old button had. `_tkActGo` closes it and calls the old handler; Share stays open and says Copied without a
  share sheet. Wallet buttons unchanged. With the chat button shown, #tab-myrides keeps 84px under its last ticket.
  `_stcSeek` (the reminder link /my-bookings?tk=) now finds a ticket by its More button and scrolls far enough to show
  its "Still coming?" row. Specs that pressed Share/Cancel/Edit/Calendar on the face now go through More.
- **Waitlist (5):** no `.ticket-num`, "On the waitlist" leads (fs-17), the wlPosNoNumMsg paragraph is gone (the
  collection-time line is the one line), the corner QR keeps 132px, no Total and no row amounts.
- **Numeral (6):** every theme's `.ticket-num` is the card's own family, 800, upright (Marcellus, Chakra Petch, Rubik and
  italic dropped for the number only); sizes unchanged (the circuit keeps its owner-asked large number).
- **White themes (7):** saturday/wed/fri/event/workshop/testride/defe5k wear `--tk-band` as a 6px top border and a drawn
  mark (`TK_KMARK` via `_tkKindMark`) beside the logo.
- **Forms off the ticket (8):** KAUST race: a "Pick your race" button / Change opens `_ktPickOpen` (centred, radiogroup);
  picking saves and closes (`_ktRaceEdit` is gone). Blood: `_bldTkHtml(e,s,past,'face'|'more')`: club + reward code on the
  face, requirements, Read more and the paragraph in Details.
- **Facts once (9):** a gathering ride's place line no longer repeats "Gathering at"; the paint ticket's know-box keeps
  What only (`_tpKnowHtml(s,true)`).
- **Approval header (11):** the corner says "Awaiting approval" (tkAwaitAppr, fs-13, a clock) instead of the 10px
  placeholder; the arena's hold is unchanged. A `_noNum` title is `.tk-title`, clamped to two lines; a title over 28
  characters is repeated whole at the top of Details (`.tk-full-title`).
  ticketQrHold and ticketGatherAt were left unused and pruned from every language.
- **Reference (12):** `_tkRefHtml` prints `bookingRef` (the QR payload, which the desk's find box takes) under the corner
  and the large code, LTR-isolated; a waitlist prints the number-free `MMC-<id>` (the find box reads it the same way).
  The QR itself is the live code since 2026-12-22 (below); the printed ref stays plain.
- **Live ticket code (sc round L07, 2026-12-22; owner Q7, riders share screenshots):** a booking with
  `queue_entries.ticket_key` (20261222232000; the owner reads it in my_bookings, staff in their rows and
  `staff_ticket_keys()`, today's bookings, on the pii_min allow-list) shows `<ref>.<window base36>.<mac>`, window =
  30 s step, mac = first 8 hex of HMAC-SHA256(key, `<booking id>.<window>`) (`_tcdCode`, sync `_sha256`/`_hmac256Hex`;
  mm-platform `lib/ticket-code.ts` + `LiveQr.tsx` the same, vector `MMC-12-ab12cd.z203k.f2714d9d`). `_tcdQR` draws it,
  `_tcdTick` redraws svg + canvas in the same box each window (the `.qr-live` line keeps running). Every reader takes the
  tail off (`_tcdBase`: scanner, Check only, door, volunteer, `_bookingRefId`, add-a-booking search). The scanner checks
  it on the phone (`_tcdCheck`, keys from the row or `cq_tcd_keys`, fetched by `_tcdSync` when the scanner opens):
  within 6 windows either way it reads as a plain ticket; older = amber `tcdOld`, a wrong mac = `tcdBad`, both with
  Check in anyway (`tcdAnyway`, `_tcdStale`; the door screen shows `#scan-except` for it). No key known = read as
  before. Wallet passes, print, older apps and guns typing the printed ref keep the plain code. On the ride day the
  chat button hides while My bookings shows the large code (styles.css, `.tk-qr-big`). Spec `tests/sc-ticket.spec.ts`.
- **Clock (13):** `_tkClockHtml` under the ride day's large code: hh:mm:ss Riyadh (`_fmtD` en-GB h23), `role="timer"`
  with `aria-live="off"`, one 1s interval for all clocks, stopped while hidden or when none is left; the dot's blink stops
  under reduced motion.
- **Home today card (14):** `_todayCardHtml` adds `_evClass` + `_tkThemeCls`; every whole-card theme rule names
  `.land-today.tk-th.th-*` beside the ticket's selector (a new theme must add both), its Show button inks in `--night`.

## The Bookings page after the Bookings research (bk9 items 15-24, 2026-12-09)

Same report, items 15-24 (the owner said yes to Q1, overriding the 10 Nov "upcoming stay whole tickets"). Spec:
tests/bk9-page.spec.ts.
- **Rows (15):** `_mrUpHtml` draws the bookings ahead. The next one (index 0) and every one on today (`_mrDayKey`) are whole
  tickets; each later one is `_mrUpRow`: a `.ticket-card.mr-up` in its theme (`_tkLogo(sess,true)`), a `.mr-up-strip`
  button (aria-expanded) with the name (`_evName`, a session word when bike-free), the state chip from a closed set
  (`_mrStKey`: tkStBooked / waitlistLabel / payDueLabel / tkAwaitAppr; the transfer kinds race/paint/ktbus say Booked), then
  date · time · place · the rider's own party (`_nBikes`/`_nPeople`, n>1) · the number only where the ticket shows one.
  `_upToggle(k,quiet)` opens one at a time (`S._upOpen`), redrawing only the two items (today's line and clock run on),
  View Transition / `.wl-anim` like the past stack, none under reduced motion; the opened ticket is
  `renderBookingTicket(g,{actions:true,toggle:k,tgFn:'_upToggle',tgPre:'up-'})` (id `up-<_wlKey>`). `_stcSeek` opens a
  row before looking for its More button. Specs that need a later booking's buttons open its row first.
- **Day headings (16):** `h2.mr-day` Today / Tomorrow / This week (within six days) / Later, only with two or more bookings ahead.
- **Top bar (17):** `.chrome-today` (`_tbTodayHtml`, before `.chrome-rides`), 44px, shown on every width only while the rider
  holds a booking for today (`_todayHeld`; `_tbTodaySync` after the load and on each Bookings paint); `_goTodayTk` opens
  Bookings at today's `.tk-qr-big`.
- **Section links (18):** `nav.mr-jump` (`_mrJumpHtml`): Upcoming / Cancelled / Lockers / Past with counts, buttons that
  scroll to `#mr-h-up`, `#mr-h-cx`, `#mr-h-lk`, `#mr-h-past` (`_mrJump`, focus moves there); none under three items or one section.
- **Cancelled (19):** `.mr-cx-chip.mr-cx-you` neutral, `.mr-cx-us` amber (`--amber`, `--amber-wash`); never `--red`.
- **Lockers (20):** `_lkOwnRows` / `_lkOwnHtml`: one `.lk-own-row.lk-own-c` per locker (code, day, period, pay, Change /
  Remove); the desk's `/lockers/r/<id>` code folds under Details (`_tkMore('lk|'+id)`); `lkShowDesk` pruned everywhere.
- **Past (21):** a strip with a done, unpaid, priced row carries `.wl-owed` (amber dot, aria-label pendingLabel).
- **You're booked (22):** names the session with `_evName` (the circuit is Jeddah Corniche Circuit, as its ticket);
  `renderOneTicket` drops its Wallet buttons on the first seated ticket when nothing is pending (`_okW`), so one shows.
- **Cancel dialog (23):** `#cr-bk` (event, date · time, the party's names) heads the dialog; `aria-labelledby="cr-bk cr-title"`.
- **Order and targets (24):** each ticket is `role="group"` with an aria-label (event, status `_tkStWord` (Booked, never
  the payment, which the Total says), date, place, number; a label so the DOM text says each thing once); the visible
  number label, number, status badge, date line and venue are aria-hidden. A booking QR is named `tkQrLbl`
  ("Check-in code to scan at the booth MMC-…", svg and canvas). `.ktb-map` and `.tk-ig` on a ticket are 44px.
- New words (11 languages): mrHdWeek, mrHdLater, mrSecLk, mrSecPast, mrSecNav, tbTodayTk, tkQrLbl.

## Less like a template, second pass (2026-10-10)

The owner asked again for the rider app to look less AI-made. A re-audit found the features added after the
customer system (the pop-up pages, the badge sheet, the bike and event sheets) had been styled outside it and
brought the template look back. Fixed, and guarded so it stays fixed:

- **Sentence case on every rider element**, not a list of classes: one rule in the customer system
  (`:is(#cu,*):not(:where(...))`) sets `text-transform:none;letter-spacing:normal` on everything except the
  owner's landing tiles, SVG text, the kiosk, the promo code's typed value and the large figures that keep their
  own tight tracking. A new rider label needs no rule of its own.
- **The pop-up pages** (profile, correction, rating, waiver, share, password; `.pg-*`, `.fx-*`, `.rg-*`, `.wg-*`)
  use the customer tokens (`--ink`, `--go`, `--line`...), not the old `#0f1215` / `#008f52`; their kicker icon
  sits inline with no tinted circle; rating scores are 44px tall.
- **No entrance motion on rider screens**: tabs, dialogs, the badge sheet and the pulsing dots do not animate in.
  The one designed motion stays today's ticket line and the QR's live line.
- **Hover needs a pointer.** The build moves every `:hover` rule of app.css under
  `@media (hover:hover) and (pointer:fine)` (`gateHover`, scripts/split-staff.mjs), so a tap on a phone leaves
  nothing stuck. Write `:hover` in styles.css as before. tests/build-checks.spec.ts holds it.
- **The session picker is days with rows** (`_sessDays`): each day is a heading (Today / Tomorrow in words) and
  its sessions are rows that lead with the time. A row says its status only when it is news (places left under
  four, the waitlist, turned down, not open yet); "Available" is never shown. The date is not repeated in a row.
- **Reserve's calendar view (2026-11-16, the user: "add a calendar view in reserve section for customers").** A list of
  two or more dates (counted before the kind switch narrows it, `_rcMany`) carries a List / Calendar switch at the end
  of the kind row (`.reg-tools`, `_rcViewHtml`; the staff side's words `calViewList`, `calViewCal`, `calPrev`,
  `calNext`, `shGrpView`, which the build now ships to riders too). The choice is kept on the phone (`S.regView`,
  `localStorage.cq_reg_view`). Calendar (`_rcPlan`, `_rcMonthHtml`) draws one month, weeks from Sunday: a day with
  sessions is a button with a mark per kind (`.rc-marks i.ev-<kind>`), the rider's own place ticked (`_heldSt`), the
  picked session's day ringed green (`.sel`), today ringed; under it that day's sessions alone, by `_sessDays` with the
  list's rows (no Featured heading). A day only shows (`_rcPick`); the row still picks, so its gates answer as in the
  list. The arrows step to the month before or after that has sessions (`_rcMove`); arrow keys, Home/End and
  PageUp/PageDown move along the days (`_rcKey`). `tests/reserve-calendar.spec.ts`.
- **My Bookings with nothing booked** shows a drawn bike, one line and the next open circuit night as a button
  (`_nextOpenRide`, `_bookNextOpen`), not a big grey 0.
- **My Account says the record in words**: rides and tier with what the next tier takes (no bar), the weeks with
  a ride as a sentence (no 26-mark strip), the record as a plain list, the closest badges with their count (no
  bars), and what the profile lacks on the account menu's rows in amber ("Add birth date", `_accMiss`; it was a
  sentence until 2026-11-10 and a "56% complete" meter before that).
- **A ticket's buttons in one voice**: calendar and directions (drawn icons) side by side, the Wallet button,
  then edit / reschedule / cancel (or rate / book again) as one row of quiet text buttons under a rule.
- **Badge sheet**: a plain semibold name (no italic capitals), sentence-case headings, a drawn tick.
- **The waiver is ticked on the review** (since 2026-10-10; it was step 2.5 of its own): `_regSteps` has no 2.5,
  the review draws `#reg-waiver` (text and tick) above Confirm, and Confirm stays off until it is ticked
  (`#wv-why` says why). A change that adds no riders asks nothing. `_waiverBack` (the submit's guard, the
  database's WAIVER_REQUIRED, a refused outbox row) lands on the review with the tick focused (`_wvFocus`). An
  old saved `regStep` 2.5 opens the review.
- **The review keeps its long parts one tap away** (the user, 2026-11-09): the waiver's words open in a centred
  pop-up from its title row (`showWaiverText` / `closeWaiverText`, `.wv-dlg`, drawn in `#bike-info-modal`); the tick
  stays on the review. The add-ons fold behind their title row until the rider taps its arrow (`_regAddonsTog`,
  `S.regAddonsOpen` holds the session it is open for; the row counts what is picked). Specs that read the waiver
  open the pop-up first (`#reg-waiver .cu-wv-open`); `tests/review-fold.spec.ts` covers the fold.
- **No helper lines on rider screens** (the owner 2026-11-08, the user 2026-11-09): no subtitle under Sign in,
  Create account, Bookings or Account; no wallet explainer; no "New to cycling?" under the bike types; no "Show
  this code" under You're booked; no instruction line on the rating form. Kept on purpose: the pay-at-booth amount,
  the helmet line and the cancel dialog's "This cancels the booking for all N riders".
- **Copy**: no "Please" at the start of rider messages, no "successfully", no "it only takes a minute".
  Write "Enter your email.", "Saved.", "You’re signed out."

## Rider round two (2026-11-08)

The owner's picks on the round-two page; the rules sit in the `ROUND TWO` part at the end of the customer system
(styles.css), `tests/round-two-rider.spec.ts` holds the behaviour.
- **Home.** `_lqGreetHtml`: a plain `<h1>` greeting on the page in Riyadh's time of day
  (`greetMorning|Afternoon|Evening`, the first name in a `<bdi>`). The green band with the Corniche route, the season
  line under it (rides, week streak) and the clear top bar over it on phones were removed 2026-11-09 (the user: "i dont
  want it to look like a card and remove this 7 rides · 3 weeks in a row"); don't bring them back. Today's card follows
  the greeting; its button is a neon fill with ink type (d_neon: neon fills on light are allowed, never neon text).
  "Pick your event" carries the tile count.
  The page under the greeting was rebuilt 2026-12-11: see "Home (2026-12-11)".
- **Placeholders wait 300ms.** Until `S.dataLoaded`, the landing's tiles and My Bookings draw `_skelHtml`, which is
  invisible for 300ms (a CSS animation delay, no timer), so a quick load never flashes grey.
- **Choose a ride.** The stepper is a progress bar (`.reg-stepper.cu-prog`: the step's name, "Step 1 of 3" and a
  bar; the step names stay in an sr-only list with `aria-current="step"`). Every ride is in one list, a heading a day
  (`_sessDays`): the Today / Tomorrow / Later switch round two added was removed the same day (the user, 2026-11-08:
  "remove the tomorrow and later filters"). The picked ride's tick settles in on the tap only (`S._tickFor`); step
  1's Continue bar names the ride picked (`_regFootSum`).
- **The tab bar steps aside** on a phone while `#tab-register.active` holds a `.mm-reg-foot` (d_smallbars, a `:has()`
  rule), and the Continue bar floats alone at `max(12px, safe area)`. Over a dark ticket, Wallet strip or event tile
  it turns to night glass (`#cust-bottom-nav.lq-night`, `_lqNightWatch`: an IntersectionObserver whose root is a band
  across the bar, rebuilt when a rider screen is drawn). A new dark ticket theme joins `_LQ_DARK`.
- **Busy buttons.** Continue (the async steps) and Confirm carry `aria-busy="true"` and a spinner drawn as the
  button's `::after`, the label kept (`_regBusyBtn`; Confirm reads `S.regSubmitting`).
- **The booked moment** (`_bkOkHtml`): a tick drawn by `stroke-dashoffset` in a disc that settles, the ride and time,
  the number large in tabular figures, Show my ticket (`_bkOkShow`) and the Wallet button. It plays once, on the
  booking (`S._okPlay`, cleared on the next tick); the booking's quiet toast is the polite announcement;
  `haptic(30)` buzzes once on Android and not under reduced motion. `haptic()` has no iOS branch any more (iOS
  stopped web haptics in 26.5).
- **The cancel dialog** is a radio group (`.cr-opts[role=radiogroup]`, native radios in `.cancel-reason-opt` labels,
  nothing checked, `_crPick`), the answers stacked with the cancel first (`cancelAllBtn`: "Cancel the booking for
  all {0}").
- **Reduced motion.** clean-css minified the global kill switch's `.01ms` to `NaNs`, so app.css never had it: it is
  written `1e-5s` now. Round two's motion also has its own reduced rules; the Wallet stack's expand checks `_sb()`.
- **The colour check** also refuses raw `oklch()`, `oklab()`, `lab()`, `lch()`, `hwb()` and `color()` in the customer
  system (tokens may hold them; `color-mix()` of tokens is fine).

## The Reserve research, built (2026-11-10)

From reports/Reserve page design and function.md (git-excluded) and the owner's answers (Q1 yes, Q2 yes, Q3 yes, Q4 no,
Q5 no, Q6 yes, Q7 yes). The flow names the outcome in the button or the heading, never in a hint line:
- `_regWlNow(s,qty)` is submitReg's own waitlist test (full, or fewer places than riders who need one). It puts the
  "Waitlist" chip in the step-1 bar summary and on the review's ride line, and Confirm reads **Join waitlist**.
- An entry that asked for a place carries `seat_only:true` to `customer_create_booking`. Migration 20261111050000
  refuses such a call with **PLACE_GONE** when a row would land on the waitlist (another device took the last place).
  `_placeGone` asks in a centred pop-up: Join waitlist (`S._wlJoin`, booked again without the key) or Choose another
  ride; the riders' choices stay. An older database ignores the key.
- A booking queued offline (`_tkPending`: its id is still in the outbox) shows **Not sent yet**: no number, no QR, no
  buzz. When the outbox delivers it, `_bookOutboxFlushRun` reloads and the booked moment becomes true.
- `_bwOpensText` is 12-hour and, inside a day of opening, "Booking opens in 2 h 10 min"; `[data-bw]` texts are
  refreshed every 30 s by `_bwTick`, and the list repaints when a window opens.
- Session rows and bike pills are **radio groups** (`role=radio`, `aria-checked`, one tab stop, `_rgKey` arrows).
  Specs select them by `aria-checked`, not `aria-pressed`.
- The review has **Change** per part (`_regChange`, `S.regReturn`): Continue comes back to the review when the ride is
  unchanged. The step-2 bar carries the total (`_regFootTot`); the pre-pick price box is gone. The promo field opens
  from a link (`S._promoOpen`). Back sits in every step's bar (step 1's is `.reg-foot1 .reg-foot-back`), and the
  top Back hides while it shows. On phones the bar is fixed; `scroll-padding-bottom` keeps focus above it.
- `S._regPatch=[ids]` before `renderRegister()` swaps only those parts (`_regPatchIn`): an add-on's quantity patches
  `reg-ad-body`, `reg-ad-tog`, `reg-rv-ad`, `reg-sum`. A part that came or went falls back to the whole step.
- Step changes animate the new step with the Web Animations API (`_regVT`), never View Transitions: that API updates
  the DOM a frame later and broke the synchronous focus and test paths. The bar is never animated (a moving parent
  unpins `position:fixed`).
- The height is a text field with `inputmode=numeric`, read through `_asciiDigits`. A height of `KIDS_MAX_CM` or under
  picks Kids when no bike is picked (`S._kidsAuto`); a Kids bike for a taller rider is refused at the field.
- Prices: `_sar` prints 57.50, never 57.5; `_sarA` hides the riyal sign from screen readers and reads `sarWord`.
- `_evTitle(s)`: the circuit's night is "Open Sports Day" (landJccCardTitle) on the booked moment; the circuit stays the
  place (the ticket's Where).
- The funnel: `_fnl(ev)` records list, pick, step2, step3, waiver, confirm, booked, waitlisted, refused, place_gone,
  once per attempt, through `reserve_funnel_add` (no account, a random id). Staff see it in Analytics > Reserve steps
  (`_rsFnlCard`, `staff_reserve_funnel`). The website sends `p_src:'site'`.
- The signed-out landing's availability strip is gone (the auth page always hid it).

## A ticket with no signal, and the Arabic word for a ride (2026-10-10)

- **The worker keeps what a ticket needs.** SHELL precaches the database library, the QR library, fonts.css (the
  build stamps its `?v=`) and the faces a ticket uses. On activate, `carryOver()` moves every entry of an older
  `mmcq-*` cache that is named by its version (vendor/, fonts/, lang/, a `?v=` hash) into the new cache before the
  old one is deleted, so a deploy no longer throws away the QR library, the fonts and the packs. `precache` copies
  a versioned file from an older cache instead of downloading it. tests/offline-ticket.spec.ts.
- **No 7-second wait.** `_sbReady` resolves as soon as DOMContentLoaded has fired with no `window.supabase` (the
  deferred script ran or failed by then), not after 7 s; it keeps polling, so a late library still connects.
- **A code that cannot be drawn says itself.** When the QR library cannot load (`_loadQrcode` onerror, or offline),
  `_qrFallback` turns each `.qr-lazy` into a white tile with the ticket code in large type (key `qrNoSignal`); an
  `online` event loads the library and `_fillLazyQR` draws the real code over it.
- **Arabic**: a ride is جولة everywhere (رحلة only in the waiver texts, which are the owner's legal wording, and in
  مرحلة, "stage"); the brand is مايكروموبيليتي. Fixed meanings: pendingLabel غير مدفوع, onTheHouseLabel على حسابنا,
  errCancelWaiting (bookings not yet checked in), statusWaiting في الانتظار, regProg2 المشاركون, toastPromoted,
  toastBookingCancelled, wlcLateTitle, the waitlist lines (مكان, تسجيل الحضور), pgNote, authPasswordHint, authCancel.

## A shorter rating page, 44px targets (2026-10-11)

- **Every ride but the Saturday ride** rates on a shorter page: why is asked only for a score of `RG_LOW_SHORT` (6) or
  under, never above the setting (`_rgLow(g)`; the Saturday ride, form `social`, keeps `RG_LOW` from Settings), the
  intro says that number (`rgSubShort`), each scale names its ends (`.rg-ends`, Poor / Great), and the kicker line is
  gone. The data written is unchanged (form, scores, why per question). tests/forced-rating.spec.ts.
- **Targets and text**: add-on +/- 44px, the session card's Details link, the sign-in page's switch link and the
  pages' Log out reach 44px; `--ink-4` is for dots and lines, text takes `--ink-3` (ticket stages, the map credit).
- **The cancel dialog says what is missing inside it** (`#cr-err`, `_crErr`: `cancelReasonPick`, `cancelReasonWrite`),
  not in a bar that goes.

**Care on the rating page (2026-12-03):** the customer experience study's A01-A07 (rider side; staff Care section,
migration `20261203160000_care.sql` and the website's mirror are other builders'). Prefix `_rcx*`, words `rcx*` (11
languages), CSS `/* care rider (C) */`, tests/care-rider.spec.ts.
- **The Care line** is `RCX_LOW` = biz `care_low` (default 6, Q01), read in `_bizApplyPub` from the public copy
  (`biz.public`: `staff_set_biz` must mirror `care_low` and `google_review_url`). It is not `RG_LOW` (why is asked).
- **Stored keys (the contract; the website writes the same):** `rating_detail.causes` (A02) = any of `RCX_CAUSES`
  `bike_fault, size, not_booked, seat, waiting, staff, other`, offered (`.rcx-chip`, multi, optional) only while some
  score on the page is at or under `RCX_LOW`, sent only then; the four bike causes are not offered with no bike question.
  `got_booked` true/false (A03, "Did you get the bike you booked?", Yes/No, optional, a second tap clears) only on a
  circuit or Petromin ride (`_rideKind` jcc/petromin) whose page asks the bike. `secs` (S11) on every rating: whole
  seconds from `openRateModal` (`g.t0`) to the send, 0-86400. `_rcxDetail` builds the three.
- **After the send:** `_rgLowest` of what was sent at or under `RCX_LOW` shows the `care` screen (A04: "Thank you." /
  "A member of the team will message you within a day.") in place of every last screen; no testimonial step. Otherwise
  the old flow, and `_rcxFin`: a fin with Book whose ride was the rider's only one (`_rcxSecond`: `_p5N` 1, within 14
  days, nothing ahead, a fleet type) turns Book into the second-ride offer (A05, "Book your next ride, we’ll hold a {0}
  for you" -> `_rcxSecondGo`, Book again with that type); with no fin and a Google link set, a `thx` screen. Every Care
  screen and the last screen carry the Google line (A06, `_rcxGHtml`, biz `google_review_url`, https only, nothing when
  empty). `_rgFinDone` opens the next ride waiting, since these screens can follow one with another still to rate.
- **The offer on the Reserve tab's first step** (`_rcxHomeHtml`, `.rcx-home`) under the same rules. The hold itself is the
  database's. Staff's first-timers list (`_n6cFtOpen`) prefills its WhatsApp with template `care_second` (TPL quick group,
  built-in `RCX_SECOND_DEF` in 11 languages, fills first_name, type, booking_link; empty for an own bike), logged as
  `care_second`. That list is 14-120 days after the first ride, past the database's 14-day hold window.
- **A01 at once:** `_rcxSeen` notes each session where the rider had a row waiting or active on this page; a pending
  rating on such a session opens unforced (`openRateModal(id,false,true)`, `g.live`) with Later; Later adds the row to
  `S._rcxLater` and it is not asked again until the next open (then forced as before, Q10). A customer realtime reload on
  any tab now calls `_forceRatingPrompt` too.
- **A04 on the ticket:** `customer_care_mine(p_id,p_token)` read once a page per account when a booking is ahead
  (`_rcxMineLoad`; rows or `{rows}`); the newest row with a promise or an unused code (`remedy_used_at` empty) shows one
  line (`.rcx-tk`, "From our team:" + promise + "Your code X") on the soonest booking ahead only. The stub answers [].
- **A07:** while a rider of the booking is checked in (`_brpLive`), the bike report button stands right under the status
  line, filled (`.brp-row-live .brp-live`); back in its old place once done.

## The ride night on the ticket, the route, Your rides (2026-10-01)

The owner, 2026-10-01: "do 1 2 5 6 10" (from an engagement list). All read data the app already holds; no migration.

- **Stages.** On the ride's day a held ticket (and today's done card) carries `_tkStages`: Booked, Checked in,
  On the bike (only where `_needsBike`), Done, read off the rows (active = checked in, `_tkBike(g)` = a bike
  assigned, every row done = done). The active cue says "Checked in. Your bike is being handed over." until a
  bike is assigned; it no longer says "On the bike now" at the rack. A rider's phone learns of it through the
  bikes table on its live channel; nothing polls (egress).
- **Countdown.** `_cdHtml(sess, day)` writes `data-cd="epoch:key|epoch:key"` (collection or gathering, then the
  start, Riyadh time via `_ksaAt`); `_cdTick` rewrites the line every 30 s and removes it after the start. Specs
  hold the clock (`page.clock.setFixedTime`) and call `_cdTick()`.
- **Route.** `_rideRoute(sess)`: a ride with `route_slug` names the website's route (`site_content
  routes.routes.items`, loaded on demand); a bike ride at the circuit with none is the circuit, drawn from
  OpenStreetMap (`JCC_TRACK`, ODbL, so the card credits "© OpenStreetMap contributors" - keep it). Rides that
  meet elsewhere without a route, and rides with no bike, show nothing.
- **Your rides / closest badges.** `_myrStats` on the account's Stats part (26-week strip, rides this year, favourite type, timed
  minutes, first ride; counted in ride nights, never distance). `_mrBadgesRow` leads with the two begun badges
  with least left (`bd-next`). `tests/ride-night.spec.ts`.

## The account page in three parts (2026-11-09), Account as a menu (2026-11-10)

The owner: "divide the customer my account page into 3 separate pages account stats badges"; picked a switch at
the top, Account first, the money cards on Account, and more stats. On 2026-11-10 the user asked for "a full rework on
the account page" and picked (all after a research pass): a menu whose rows open small pages, the profile card above
the switch, the wallet and Invite friends as two tiles, what the profile lacks said on its row, Delete my account as
the last row, and menu and page side by side on a wide screen. The website's /account follows in a second step.

- `renderAccount` draws a sr-only h1, the profile card (`_accIdHtml`: photo, name, tier and rides, or the email before
  a first ride; it opens Personal details), the switch (`_accViewsHtml`, `.acc-views`) and the three parts,
  `#acc-pane-account|stats|badges` (`data-acc-pane`), hiding the unpicked ones.
- **Account is a menu and its pages.** The menu (`.acc-menu`): the tiles (`#acc-t-wallet`, `#acc-t-invite` while referrals
  are on, shown once their card has answered; under them, for a community member, `#acc-t-satinv` "Invite a friend to a
  Saturday social ride", which shares at once and opens no page), then grouped rows `.acc-row` (`#acc-r-<page>`, value in `#acc-v-<page>`): Your details
  (personal, contact, residence, emergency, riding, sport, about), Activity (ambassador, volunteer, purchases, each
  only for an account that has it), Settings (notifications, Language, Password, Tech support), then Log out and Delete
  my account in red. Every page (`ACC_PAGES`, `section.acc-pg#acc-pg-<page>`, `data-acc-pg`) is drawn and the
  others hidden; `S.accPage` names the open one (null: the menu). `_accRowsPaint` fills the values and shows the
  conditional rows; every card that loads after the page calls it (wallet, referral, member invite, ambassador,
  emergency, sport, volunteer, purchases).
- **Addresses**: a page is `/account/<page>` (`_parsePath`, `_accSub` in `_navState`). `_accOpen(k)` opens one and
  pushes the address; `_accBack` (the app's Back button on a page, `custBack`) returns by the browser's Back when the
  menu opened it. `setCustTab('account', partOrPage)` opens a part or a page; the tab bars reset to the menu.
- **One Save per page** (`_accPgSave(pg)`): the profile columns of that page (`ACC_PG_KEYS`) through `_saveAccount(pg)`,
  which checks only them and writes every other column as on file; then the WhatsApp number on Contact
  (`saveWhatsapp`) and the blood type on Riding (`saveBloodType`), each only when changed. Errors go to
  `#acc-err-<page>` (there is no `#acc-err`). WhatsApp and blood type have no Save of their own any more. Emergency
  contacts and Sport keep their cards' own Change / Save (records, like a card on file).
- **Unsaved edits**: leaving a page whose fields differ from what was shown (`_accPgDirty`) asks "Discard your
  changes?" in a centred pop-up (`_accAskDiscard`), from the page's Back, another row, the switch, and the browser's
  Back (`_applyNav` puts the page back first).
- **Missing info**: no sentence. A row whose page lacks a Race Ready field shows "Add …" in amber (`_accMiss`).
- **Wide screens** (900px up): the menu and the open page side by side; with no page picked Personal details shows on
  the right (CSS only). A phone shows the menu or one page (`#tab-account.acc-in-pg` hides the card, the switch and
  the menu).
- **Stats:** the season (`_seasonDashboard`), Your rides, then `_myrMore`: rides by month (the last twelve KSA months
  as columns, one value on the highest), rides by bike type, completed sessions by event (`_evKindName`; bike-free
  kinds count here, never as rides; a session the device does not hold is skipped) and Badges earned, which opens
  Badges. **Badges:** `_mrBadgesRow`, then the member's titles card (`_ttMinePaint`, at its end).
- A new account card goes into a page (a new row + `ACC_PAGES` entry + `_ACC_PG_T` title) or into Stats or Badges.
  A spec that clicks or checks visibility in a page opens it first (`setCustTab('account','contact')`): hidden pages
  are not clickable. `tests/account-parts.spec.ts`, `tests/account-menu.spec.ts`.
- The website's /account mirrors the three parts (mm-platform); the menu rework is not mirrored yet.

## My records on Stats (2026-11-18)
The user, 2026-11-18 (the community features round): "My records in Stats: most Saturdays in a row, best month, and bike
types and routes tried. Only the member sees them. It stays in Stats because the streak line on home was removed for
good." No database change, no read of its own.
- **Where**: Account > Stats, a card "My records" (`_recHtml`, `.rec`) after Your rides (`_myrStats`), for every rider (not
  only members) with two or more finished sessions: `done` or checked in (`active`), one row per session (the rider's
  own, the lowest number, as `_myrNights` picks), from the bookings this device holds.
- **Tiles** (a big number, its name, at most one short value; `recTitle`, `recSat`, `recMonth`, `recTypes`, `recOf`,
  `recRoutes`, ten languages): Saturdays in a row = the longest run ever of consecutive weeks (Sunday to Saturday,
  `_bdgWk`) each with a finished `saturday`-kind session, from 2, valued with the month and year the run ended (the
  first of equal runs); never a current streak. Best month = the calendar month with the most finished sessions of any
  kind ("sessions", not rides), from 2, the earliest of a tie, valued with the month and year. Bike types tried =
  distinct `resolvedType` on bike sessions (`_ncEntry` false) among the fleet's types (`BIKE_INFO`, five), said
  "3 of 5". Routes ridden = distinct `route_slug` of finished sessions (a session this device does not hold is
  skipped), from 1. A tile under its threshold is left out; no tile, no card.
- Tests: `tests/my-records.spec.ts`. Website: the /account Stats part would need the same four tiles (not mirrored yet).

## Referrals (2026-11-08, migration 20261108160000)

The owner: "referring a friend that completes a paid ride gets a free ride".
- **No rewards since 2026-11-10** (the user: "remove that a referral gives a discount or free ride"; picks: keep invites
  without rewards, honour the codes already given until they expire; migration 20261111001000). `_ref_reward` only writes
  the friend's first paid JCC ride or Petromin night on the referral (`rode_at`, for "Friends who rode", the Recruiter
  badges and People > Referrals): no RF- free ride, no RB- bonus, no push, no yearly limit. `_ref_welcome` makes no RW-
  code and brings none back; it answers the friend's code already given while it is on. Codes given before keep working
  to their `expires_at`, so everything below that shows, applies or guards RW/RF/RB codes stays. The rider's card has no
  reward sentence (`refHow` gone), no "Free rides earned", and the share message, Create account note and `refEnterOk`
  promise nothing; a friend's six-character code typed in the promo box only puts on an RW- code the account already
  holds (`_refPromoTry` no longer links: the Invite card's box does). Settings > Business > Referrals keeps the switch
  only (`ref_pct`, `ref_days`, `ref_cap` boxes gone; saved values are ignored for new codes, as none are made). Staff's
  account window says "First paid ride {date}" (`refAhRodeOnly`) for a friend who rode without a code. The Privacy
  Notice's referral row still names "the rewards referrals earn you" (the codes given are still held). Website: the
  same card (mm-platform ReferralCard, Referral.words.ts) and the Recruiter 5 badge words.
- **The rider's card.** My Account's Invite friends card (`#ref-mine`, `_refLoad` / `_refPaint`) shows the account's own code
  (`referral_codes`: six characters, no 0/O/1/I/L, made the first time the card asks, `customer_referral` with `p_make`),
  Share (the share sheet, else WhatsApp) and Copy link (`/signup?ref=CODE`, `_refLink`), and counts only: friends joined,
  rode, free rides earned. It never names a friend (members see nobody). A database without the function, or the switch
  off, draws no card. The event picker reads the same answer without making a code.
- **The friend's side.** `_readEventLink` parks `?ref=` in localStorage `cq_ref` for 30 days and takes it off the address;
  Create account says a friend invited them (`refSignupNote`). `doSignup` sends it once the account exists; `_refLoad` sends it
  for a signed-in account the server still lets be referred (`can_enter`) and drops it otherwise. An account can also type
  a code on the card (`p_via 'code'`). `customer_set_referrer` answers `{ok}` or a reason: off, invalid, self (own code, the
  same mobile, or back to a friend one referred), already, not_new (a completed paid ride; an account of any age counts until then, 20261108235000).
- **The free ride.** Trigger `queue_entries_ref_reward` (AFTER UPDATE OF status, paid, price; WHEN done, paid, price > 0)
  calls `_ref_reward` for the friend's first such JCC booking (`_session_kind = 'jcc'`): a promo code `RF-xxxxxxxx` (id
  `rf-<friend>`, 100%, one use, `ride_kind 'jcc'`, `customer_id` the referrer, `referral_friend_id` the friend) valid
  `ref_days`, at most `ref_cap` in a KSA calendar year (over it the referral is `capped`, no code). A failure there is a
  WARNING in the log, never a refused return or close-out. `_ref_code_guard` refuses the code on Carbon (REF_CODE_CARBON,
  shown as errBloodCodeCarbon). The page lists it with the blood codes: `_bldOpenCodes()` (each `ref: true`), `_bldCodeOf`,
  and `_bldRedeemInner` offers a ref code only on a JCC session (`_refCodeSessOk`); rider 1 only, as the blood codes.
- **Settings > Business > Referrals** (`BIZ_CARDS` 'referral'): `ref_on` (`boolOn`: unset = on; off stops new links and new
  free rides, codes already given stay good), `ref_days` (7-365, 30; 60 before 20261108235000), `ref_cap` (1-100, 10). The database reads them from
  `staff_options` 'biz' (`_ref_conf`); `_bizApplyStaff` registers the defaults as the boxes' placeholders.
- **Staff.** The account window's Referral section (`_refAhSec`, People part, called by name through `_n6pW`) reads
  `referrals` and `referral_codes` under RLS (`_staff_mod` customers or community) and links a referrer by code or mobile
  (its last nine digits; `many` when several accounts share it) or removes one whose free ride was not given
  (`staff_set_referrer`). A staff link takes an account with at most one completed paid ride and no age limit, and when that
  ride is already done the free ride is given at once (the desk's "my friend sent me" after the ride).
- A merged referrer is followed to the account it went into. The Privacy Notice names referrals (2026-11-08, nobody asked
  again). The website's /account carries the same card (mm-platform ReferralCard, POST /api/account/referrer).
  `tests/referrals.spec.ts`.
- **The extras (the owner, 2026-11-08: ideas 2, 3, 6, 8; migration 20261108180000).**
  - *Telling the referrer:* a free ride this device has not shown pops up once (`_refCelebrate`, localStorage
    `cq_ref_seen_<id>`), and a code in its last seven days says so on the event picker (`_frSoon`). The database also
    queues a browser notification (`push_outbox` via `_push_queue`: the free ride, the bonus, and `_ref_expiry_tick`'s
    last-week reminder, pg_cron `mm-ref-expiry` 06:00 UTC); pg_cron `mm-push-drain` (every two minutes, only while
    something waits, `_push_drain_call` over pg_net) posts `{drain:true}` to `/api/push-send`, which sends the queue with the
    service key, claims each row first and marks one older than three days stale. Push stays off until the app has
    `VAPID_PUBLIC_KEY` and Pages its secrets: nothing is sent before that.
  - *Recruiter:* badges `recruiter`, `recruiter_3`, `recruiter_5`, `recruiter_10` (auto) are one ladder (`BDG_LADDERS`),
    counted on the rider's own device from `customer_referral`'s `rode` (`_refFriendsRode`; `_mrBadgeList` asks for it),
    each level cheered once (`BDG_CHEER`). The fifth friend who rode gives one bonus code `RB-…`
    (`promo_codes.referral_bonus_of`, once per account, over the yearly limit too) that pays for any bike: the card lists it
    with `any_bike`, and the Redeem box keeps it for a Carbon rider 1 (`_bldRedeemInner`).
  - *Device check:* the app sends `p_device` (`_refDev`, localStorage `cq_dev`; asked again without it when the function
    is older); the database keeps only a sha256. A third account linked to one code from one device in 24 hours holds that
    device's referrals for the code (`referrals.held`): `_ref_reward` waits, the bell's `refheld` kind (People staff, read on
    the five-minute poll by `_refHeldPoll`) and People > Referrals list them, and `staff_referral_review(friend, allow)`
    allows (the ride already done then counts) or removes. The account window says so too (`.ref-ah-held`).
  - *People > Referrals* (`/people/referrals`, `_refRpHtml` / `_refRpLoad`): six figures, the referrals to check, six months
    (joined, rode, free rides given and used), money (what referred riders paid for done rides after joining against the fares
    of the free rides used, `priceForType`) and the top ten referrers (Ambassador candidate from five friends who rode).
- **The friend's half (the owner, 2026-11-08; migration 20261108200000).** "The person who uses the referral code for the
  first time gets a 50% discount for his booking (for one bike)"; the owner's answers: new riders only, the friend's own
  bike, JCC rides and Petromin nights, never Carbon - for every referral code.
  - *The code.* A linked friend with no finished paid ride gets one personal code (`_ref_welcome`): `RW-` + the
    referrer's code + three characters, `ref_pct` percent (Settings, 5-100, default 50; `_ref_pct`), one use, valid
    `ref_days`, `promo_codes.referral_welcome_of` = the friend. Made by `customer_set_referrer` (answers `welcome`),
    `staff_set_referrer` and `staff_referral_review` (allow); a held or removed referral puts an unused one away
    (`_ref_welcome_off`), allowing or linking again brings it back, renamed for a new referrer. Linked friends who had not
    ridden got theirs when the migration ran. `customer_referral` answers `pct` and `welcome` ({code, expires_at, used,
    pct}); `rewards` say `bonus` (any_bike is gone).
  - *One bike.* The app puts it on rider 1 (`S.promoApplied.one`, `_bldCodeOf` knows it); the server counts a use on
    each row that carries a code and `customer_create_booking` inserts row by row, so a second row with it is priced in
    full and the code dropped; a cancel gives the use back (`_promo_count`).
  - *Free anyway (the user, 2026-11-10).* A booking that costs nothing without its code never spends one, any code:
    `_promo_free_drop` (BEFORE INSERT OR UPDATE, migration 20261110235950) takes it off an own bike, a ride whose
    `_fare_now` is 0 (a free ride), and a row paid at 0 by the rider's own terms (`_house_earned` and not
    `_house_taken`) or paid at 0 when the code alone would leave a price (staff put it on the house); the use comes back
    (`trg_promo_count_upd` now `WHEN` status or promo_code changed). A row the code itself made free keeps it. The
    Redeem box is not offered on an own bike or a ride on the house (`_bldRedeemInner`).
  - *Where.* `_ref_code_guard` (now also on `session_id`) holds RW-, RF- and RB- codes to a JCC ride or a Petromin night:
    a new booking elsewhere goes without the code (no use counted), a move or a code put on elsewhere is refused
    (REF_CODE_SESSION; written when `_promo_count` followed an update only when it names promo_code or status; since
    20261110235950 it follows every real change of either), Carbon is refused (REF_CODE_CARBON) - the bonus too since this migration. Their `ride_kind` is
    null (old RF/RB codes cleared), so the scope guard leaves them to it. The referrer's free ride now follows the friend's
    first paid, finished JCC ride or Petromin night (`_ref_ride_done`, both staff functions). `_refCodeSessOk` mirrors it.
  - *On the page.* The event picker's card (`.fr-welcome`, first in `_frLandInner`), the Invite card's line (`.ref-w`),
    a pop-up once a device (`_refCelebrate`). On the bike step `_refWAuto` puts it on by itself (`S.promoApplied.auto`)
    once rider 1 has a bike that is not Carbon, an own bike or one on the house, and takes it off when that stops being
    so; called from `renderRegister` before the sums, `setBikeType` for rider 1 and `_refLoad`. Remove keeps it off on
    that ride (`S._rwOff`), and the Redeem box offers it (`_bldRedeemInner`, which says no to Carbon). A friend's code
    typed in the promo box (six characters of the code alphabet, after `promo_lookup` says invalid) links the account
    (`_refPromoTry`, via 'code') and puts the code on. Staff see it on the account window (`.ref-ah-w`), in People >
    Referrals (a seventh figure, and the discounts' sum) and set the percent in Settings > Business > Referrals.
  - `tests/referrals.spec.ts` (the friend's half), SQL tried on a local Postgres with stubs of the price trigger.

## The customer features round (2026-11-19, migrations 20261119600100, 600200, 600300)

The user asked "what features for customers can we add to the booking app that will enhance their experience" and
answered "do 1 2 3 5 7 9 11". Items 5 (text size) and 11 (the dark look) have their own section. Specs:
`running-late`, `open-reminders`, `same-group-again`, `several-dates`, `desk-note`. Privacy Notice 2026-11-19 (no re-ask).
- **Running late (1).** `_stcHtml` draws a third answer beside I'm coming / Can't come, only where Late arrivals has a
  time to turn up (`_ltrAt`), from 2 h before it until 1 h after the start (`_rlWin`), on a held, confirmed booking with
  nobody checked in. A centred pop-up picks 10 / 20 / 30 min (`_rlPick` -> `_rlSave` -> `booking_late`), the amber chip
  reopens it, "I'm on time" clears it; it stamps `coming_at` too. Staff: `_rlStMark` first in the status cell's second
  line, `_rlCiHtml` in the check-in drawer, "Said running late" in Filters and `status:runninglate`; BK13's "Running
  late?" message leaves those riders out but the sheet still opens on that kind (`_n6cRemRows(sid,'late',1)`).
  `_coming_guard` clears `late_min` / `late_at` with `coming_at` on a move or cancel.
- **Remind me when booking opens (2).** A bell (`_ormBtn`) on a list row not open yet for this rider (`_ormAt`, booking
  window, timed opening, members first for a non-member), never on a date they could not book (`_ormMay`, mirror of the
  server's `_open_remind_ok`) and never before the members check has answered (`_ormKnown`). The pop-up: Add to my
  calendar (`_ormCal`: VALARM at the opening and 10 min before, UID `opens-<session>@micromobility.sa`; on iPhone/iPad
  `/api/ics` kind `o`, written from `session_opening`, every refusal a 303 back to the date) and Tell me in Updates
  (`open_reminder_set`; `open_reminders_mine` read once when a not-open row first shows). The job `mm-open-remind`
  ('1-59/5') writes one push_outbox row (key `bookopen`, tag `open-<session>-<opening epoch>`) when it opens for that
  rider; push stays dormant, so it lands in Updates. `downloadBookingICS` is `_icsPost` / `_icsSave`.
- **Same group again (3).** `bookMyUsual` fills the latest circuit party (holder first, capped at `_maxRiders`, the cap
  sentence `_qtyCapNote`) and the button reads "Same group again"; solo history is unchanged.
- **Several dates (7).** Circuit nights only (every other list asks something per date). The `.reg-tools` switch
  (`_mdtSwHtml`) turns rows into checkboxes (`S._mdt`, up to `MDT_MAX` 8, `_mdtOk`); add-ons, lockers, promo, wallet
  are hidden; one review (`_mdtRvHtml`), one waiver, `_mdtSubmit` creates one booking per date, names the failures
  (`_mdtFails`) and reopens owed details for FIX_FIRST dates with `_mdtRetry`. One tick = the old single path.
- **Note for the desk (9).** The review step's field (`_dntRvHtml`, 200 characters), saved after each booking by
  `booking_note_set` (`_dntAfter`; a failure says so with Try again), changed from the ticket's Edit, read-only in
  Details. Staff: `_dntRow` mark on the roster (live rows only), `_dntCi` in the drawer, the Booking card.
  **Staff change it** (the user, 2026-12-02: "add a way to edit rider's note on their bookings by staff"): Rider's note in a
  live booking's ⋯ menu (`_dntItem`, beside Booking number on rows, parties and cards; icon `_dntStOpen:['bk','chat']`) and
  Edit in the mark's pop-up (`_dntOpen`) open `_dntStOpen`, a centred pop-up with the note (200 characters). `_dntStSave`
  tidies it as `booking_note_set` does (one space, trimmed, empty clears); `_dntStWrite` writes `queue_entries.rider_note`
  directly (staff, like the booking number) on the row carrying the note (`_dntHolder`: the account's live row that has one,
  else the menu's row) and nulls it on the account's other rows on that ride. Undo puts the old note back. No migration.
  Spec: tests/desk-note.spec.ts "staff change, add and clear".
- **`_regDrop()`** clears the note, the ticked dates and pending retries on sign-out, a new event, Book another, Book
  my usual / again, the waiver re-ask, and whenever the signed-in account changes (`S._regFor`): staff share phones.

## Invite to a session (2026-11-19, no migration; books the rider since 2026-11-20)

The user: "add a feature to include an invite button to any booking to invite its customer and on all accounts include an
invite button to invite to any current or future session, include a ready message to any session he is invited to". Then
(2026-11-20): "whenever an account is invited to a session especially saturday social ride make sure to add him to the
session not only show the inviation message, give me more details to anc steps to add in the invitation message".
Spec: `tests/session-invite.spec.ts` (`@staff:bookings`). Staff only: no website counterpart, no migration (the booking is
an ordinary staff add), so no Privacy Notice row.
- **Where.** Invite is a tile on every booking's ⋯ menu, whatever its status (`_mInv` in `_entryActions0`, group Account
  through `RS_ITEM._ivtOpen`, icon `_ART.invite`, an envelope), and a button in sight on every account window
  (`_n6pAhBar`'s `vis`, after WhatsApp). Both call `_ivtOpen(cid, bid)`, an entry of the **announce part**, which
  already holds the announcements' fill-ins (`_annVars`, `_annRowLbl`). A booking typed without an account is matched to
  the account on its mobile (or email) as a walk-in is (`_linkCustomer`).
- **The pop-up** (`#confirm-modal .ivt-box`, centred): the sessions running now or still to come (`_ivtSess`: not
  `_sessEnded`, not deleted, called off or a draft; a ride staff approve for admins only, as the week and Ctrl K show
  them), day then start order, with a find box (`_ivtFind` repaints the list alone). Each row says, under its name:
  - **Booked** (green, `.ivt-has`): the rider already holds a place there (`_ivtRow`: the booking itself, the account's
    bookings, or with no account the same mobile; waiting, waitlisted, on a bike or done). A tap opens its message at
    once, so a message closed unsent is never lost.
  - **Message only**: the invite cannot book them there, so the message asks them to book: no account, or a kind staff
    add no riders to (`_noAddRider`: circuit nights and Petromin, the owner's 2026-10-07 rule, and the blood donation,
    whose donors register themselves). `_ivtCanBook` decides.
  - the gender rule's reason, greyed and disabled (`_sgNo` / `_sgErr`: a men-only or women-only session).
  - Closed (still offered: staff add riders to a closed session, as the Add rider dialog does).
- **The add step** (`m.add`, `_ivtAddHtml`): any other pick asks what the Add rider dialog asks before booking: Final
  list or Waiting on a ride staff approve (`_ivtDest`; Waiting = approval pending, community-add-waiting), the ride group
  on the Saturday ride (`_rgField`, required), the distance on Run for Her (`_runKmField`, required, 18 and over), and
  the own-bike box where owners ride (ticked when the account's type is Own). **Add to the session** (`_ivtAdd`, one run
  at a time through `_busyRun`) books the account through the desk core's `_commBook` (one place per account checked on
  the server, the account's bike type, its on-the-house terms, a full type's question), logs "Add rider: <name>
  (<list> · <session>)", reloads, and shows the message. The booked row is kept on the pop-up (`m.row`) until the reload
  brings it. A refusal, or Pick another on a full type's question, comes back to the add step.
- **The message** is the template `ann_invite` (`TPL` group Announcements, label `ivtTpl`, fill-ins `IVT_FILLS`; built-in
  English and Arabic in `ANN_TPL`, so `ANN_HAS` lists it): the announcements' fill-ins, plus `first_name`; `time` is the
  window only for a session that does not gather, one that does (the Saturday ride, the farm) has `meet_time` and
  `start_time` instead, and no `bikes_from`. The place's own fill-ins (`_ivtText`, words in `IVT_MSG`, en/ar, which the
  part carries itself because the desk holds the app's Arabic words only when it runs in Arabic):
  - `status`: "We have saved you a place." / "..., and we will confirm it before the day." (approval pending) /
    "You are on the waitlist, and we will let you know as soon as a place opens." (never a position, no-waitlist-place) /
    "Book your place at the link below." (not booked).
  - `bike` (type and size, or "Your own bike"; nothing for Any), `group` ("Beginners' group (20 km)", the ride's own
    distance), `distance` (Run for Her), `booking_no` ("#12", as the rider's ticket shows it: not on a ride staff approve
    until its list is published, `_satNumOk`, and never on the waitlist).
  - `steps`: "*What to do next*" and numbered steps. Booked on an account: sign in at the link, the booking is in
    "Bookings"; accept the session's waiver when the app asks (staff-added rows are asked, waiver-gate-desk-added); arrive
    by the meet up time (else bikes from, else the start) and show the QR code; cancel from "Bookings" if they cannot come.
    Waitlisted: no arrive step. Not booked: open the link and book; arrive by. Booked with no account: arrive by; reply to
    the message if they cannot come.
  - `helmet`: "*Helmet comes free with every bike*" where the session has bikes (helmet-comes-with-bike).
  `booking_link` is `CA_SITE/?tab=bookings` for a booked account (opens its Bookings), else `_ivtLink(s)`:
  `CA_SITE/?ev=<card>&session=<id>` (the kinds with a card of their own, else community or jcc, as `_evMatch` reads
  them), so the link opens that date; `_bkFirst` keeps it the first link. A line whose fill-in is empty drops
  (`_tplFill`), so one text serves every case; admins can move or drop the fill-ins but the sentences in them are the
  part's. English or Arabic on the switch the announcements share (`cq_rm_lang`).
- **Sending.** Copy, WhatsApp to the account's WhatsApp number (else the booking's mobile; no number gives the share
  sheet) and Back. The WhatsApp link carries `data-wa-t="ann_invite"` and `data-wa-c` / `data-wa-b`, so `_waTap` logs it;
  Copy logs "Invitation copied · <name> · <session>" (kind whatsapp), so both show in the account's Messages sent.

## Rider UI round (2026-11-30, no migration)

The user asked for UI enhancements on the booking app, then said "do 1 2 3 4 5 6 7 8 9 10 11 12 13 14 15". CSS is in one block
at the end of styles.css ("Rider UI round of 2026-11-30"). The user also dropped the rider dark look from the 19 Nov round for
good: never port its branch (5cb3d6c6, `cq_rider_theme`). The rider pages stay `color-scheme: only light`.
- **1 Ride rows.** `_rowMeta(s)` is the meta line (collect time, from-price, sunrise). When every row in the list is a plain
  one (no full, not-open-yet, Defe, KAUST, yoga, paint or farm card) and all of them say the same thing, `_metaOnce` says it
  once above the rows (`.sess-meta-once`) and the rows drop it. A plain row with an "i" is `.sess-wrap-ie`: the "i" sits at
  the end of the row's second line, under the tick, and that line is drawn even when it holds nothing else.
  A circuit row's status (Waitlist, N left, held, refused: `_st`) sits on its time line, so a full row is no taller
  than its neighbours. A community row keeps it on its short meta line, because its Gathering/Start time is long.
- **2 Bike types.** `.tp-price` is a block under the name in `#tab-register .type-grid`, so every button is the same height.
- **3 Promo code** is on the review only (`_promoBoxHtml('review',…)`). The riders step lost its `step2` box. Specs open it with
  `S.regStep=3;S._promoOpen=true`. `setBikeType` repaints `#reg-promo-disc-review`.
- **4 Review.** `_dntRvHtml` is a "+ Note for the desk" link (`#reg-note-open`, `_dntOpenBox`, `S._dntOpen`, reset with
  `_promoOpen`) until opened or holding a note. `detailsCard(tail)` takes the total: `#reg-sum` is now `.cu-rv-sum` at the
  foot of the booking card, not a card of its own (wallet slot and race note go with it). The waiver tick is on the first
  screen at 390x844.
- **5** Both review Change links are `--fs-15`; `.cu-rv-k`/`.cu-rv-sec` are `--fs-12` (they were 10px, and the riders'
  Change inherited it).
- **6** At 520px and below, a ticket's calendar / directions / live buttons put the icon above a one-line label.
- **7 Account rows.** A row that lacks something shows `accAddShort` ("Add") in amber. The full "Add …" is the value's
  `title` and its `.sr-only` text. Specs read `[aria-hidden="true"]` and `.sr-only`.
  Delete's amber "Requested" is not an Add: it passes `full:1` and keeps its words.
- **8** "Pick your event" has no count (`.lec-n` is gone from the markup).
- **9** On a phone, the top bar's ticket (`.chrome-rides`) is hidden while the tab bar shows. It stays on the booking steps.
- **10** The Community tab's load failure says `mbErr` (what failed) in `.hub-load-err`, with a gap under the title
  (member-hub.js).
- **11** Phone numbers are written `+966 57 954 3997` (no brackets) on the footer and the Account support row.
- **12 Phone text size.** The rider tokens `--fs-12…--fs-34` are `calc(N * var(--fs-u))`. `--fs-u` is 1px everywhere,
  except on an iPhone or iPad (`html.ios-dt`, set by the head script next to `lite`). There the rider root takes
  `font:-apple-system-body` (Dynamic Type, 17px by default) and `--fs-u` is `clamp(1px, 1rem/17, 1.35px)`: never below the
  design's size (macOS WebKit gives 13px), at most 135%. Raw px sizes (inputs at 16px, display numbers, SVG text) stay
  fixed. Staff pages are unaffected. Android Chrome scales text itself, so no `text-scale` meta was added: with it, the raw
  px text would stop scaling.
- **13** Staff Access was already off the live customer address (`no-staff-entry`, `_isLiveCustomerHost`); it still shows on
  previews and local runs, where specs use it.
- **14** The sign-in page (`#auth-modal.as-page`) hides `.auth-logo`: the top bar's mark is the page's one logo.
- **15** `.landing-events-grid` rows are `1fr`: every event card is the tallest card's height. Experiences' marks sit at
  its foot.
  Not when the Blood Donation card is on the page (`:not(:has(>.bld-wrap))`): it keeps its own height and leaves its
  neighbours alone.

## Experiences rebuild, the app's half (2026-12-01, migration 20261201230000)

The owner marked the page "Experiences: look and function" (82 items) and said "implement now". The website is the
product (mm-platform); this repository holds the database, the staff forms and three small rider changes.

- **Saved riders (pick XK03; migration `20261201230000_saved_riders_kind_ratings.sql`).** Table `customer_riders` (id uuid,
  customer_id, name, height_cm, bike_type, created_at, updated_at, removed_at): the people an account books for. Row level
  security on, no policy, no grant: staff cannot read it either; only `customer_riders_list(p_id, p_token)` (a JSON
  array of `{id, name, height_cm, bike_type}`, oldest first, 12 at most), `customer_rider_save(p_id, p_token, p_rider)`
  (the saved rider as one object; with `id` it changes that rider, without one it adds, or changes the account's rider of
  the same name) and `customer_rider_remove(p_id, p_token, p_rider_id)` (boolean; a mark, deleted for good 30 days later
  by pg_cron `mm-riders-purge`, 00:45 UTC, and on the account's next save or remove). Name 2-60 characters through `_name_chars_ok` (a dash becomes a space), height
  empty or 100-250, bike empty or Road / Hybrid / Mountain / Kids / Road Carbon / Own (never Any). Errors:
  `NOT_AUTHORIZED` 42501, `BAD_INPUT` 22023 with the field in the detail, `NOT_FOUND` P0002, `RIDERS_FULL` P0001. **Never
  add a frame size, an ID number, a birth date or a phone to it.** A merged account's riders are its keeper's (read
  through `customers.merged_into`, nothing is moved); a deleted account takes them (cascade); an account `_purge_old`
  anonymises loses them through the trigger `customer_riders_anon` on `customers` (a trigger, so `_purge_old` was not
  rebuilt: keep its 'Former Rider' test in step with that function's own). The booking app does not use them; the website's
  booking steps do.
- **Rating average per kind (pick XF10).** `xp_kind_ratings()`, anon-readable: a JSON array with one `{kind, avg, enough}`
  for each of the 18 kinds (`_rideKind`'s words). It averages `queue_entries.rating_exp` (1-10, the rating page's headline
  score) of `done` bookings of the last two years, halved to a score out of 5 with one decimal; under 20 ratings `avg` is
  null and `enough` false. Never a count. A new kind joins its two lists. Staging held an older one (20261119300000, with
  a count and testimonials): this replaces it there.
- **Check:** `supabase/checks/saved-riders-kind-ratings.sql` (read-only, every row `ok = true`). The SQL was run on a
  throwaway local Postgres 17 with stubs of `customers`, `sessions`, `queue_entries`, `_cust_token_ok` and
  `_name_chars_ok`, twice over, once with staging's older function in place.
- **A date's host (pick XF11, no migration).** `bike_slots._host`, up to `HOST_MAX` (40) characters beside `_time`
  (`_sessHost`, `_hostClean`, `_hostSlot`). Staff: the Host box on both session forms, every kind (`_hostSessField`,
  `#ns-host` / `#es-host`, `ssHostLbl`). The editor rebuilds `bike_slots`, so it is carried by `_saveSessionEdit`,
  `_nsSlots`, `_nsCopy` (a clone opens with it); a copied week and a fast clone keep it (they copy the slots whole); a
  template is not given it (`NS_TPL_KEYS` does not list it) and a template push leaves each night its own. Riders: only
  where a kind already says who leads it, yoga's lines (`_ygWithTxt` on the Featured card, the date card and the booking
  steps' head; `_ygLeadTxt` in Details and on the ticket; `hostWith`, 11 languages). No host: the class's teacher as
  before. The website says the host on every kind. Tests: `tests/session-host.spec.ts`.
- **Featured for circuit nights and one-off events (pick XF12, no migration).** `_featOk(s)` is now every kind but a test
  ride, so the switch is on every session form (`_nsFeatOk`), off as made outside `FEAT_KINDS`, and `_featured` honours
  `_feat` 1 on a circuit night, an event, Run for Her, the races, the workshop, blood and the National Day ride. The line
  under the switch (`ssFeatHint`) names Experiences, so it is drawn on Experiences' dates alone (`_featHint`). The picker's
  Featured card opens such a date through its own event (`_featOpen` -> `_evOf` -> `selectEvent`, every gate as on the
  event's own card) and a circuit night's card says its place once. The "Featured" heading inside a list of dates stays
  Experiences' own (`_featIn`): the circuit's list keeps its date order. Website: `featuredOf` must accept the same kinds.
  Tests: `tests/featured.spec.ts`.
- Local build after it (on main cc5d8e6f): customer 394.4 -> 394.6 KB, staff 1334.0 -> 1334.3, core 368.4 unchanged; no
  budget moved.

## Experiences review, the booking app's fixes (2026-12-01, no migration)

The owner reviewed "Experiences: look and function" on 2026-12-01 and marked every found-today item "Fix". The app is to
be retired in favour of the website, so each fix is small and local. Spec: `tests/xp2-appfix.spec.ts`
(`@customer:reserve`, `@customer:landing`, `@customer:shell`, `@customer:a11y`).

- **No count of places on a customer screen (picks XL06-B, XG09: "words only, never a number").** A card that said
  "N spots left" at three or fewer says "Few spots left" (`fewSpots`): `_featCardHtml`, the plain row in
  `renderRegister` and the Defe, yoga, paint and KAUST cards (`o.low||o.few`). Details (`_infoFacts`) has a Places row
  only for a word: Fully booked (`_sessFb`), the waitlist word (full, on a ride that counts), Few spots left (staff's
  mark or `_fewAt`, or three or fewer on a ride that counts and is not Victory Lap or the Wednesday ride); an open date
  has no Places row (it said "250 spots left", and "Available" on Victory Lap). When a date is full or on the waitlist
  did not change. `spotsLeftLabel` and `spotsFull` are staff's alone now and ship with the staff half: **never call
  `spotsLeftLabel` from a rider screen.** Staff screens keep their numbers.
- **The kind switch (XG05).** `_kfName`: a kind's own short name (`KF_KEY`), else staff's short name for it
  (`SESS_SHORT_KEY`, `sn*`), so every kind has one; a new kind needs its `sn*` key and nothing else. `.reg-kinds`
  scrolls sideways with a mask that fades its last 34px (the row's end padding lets the last chip clear it; the mask's
  colour is a token because the build refuses a raw colour); `renderRegister` centres the picked chip after a repaint.
  In `.reg-tools` the kinds take a whole line and the List / Calendar switch sits under them. Chips and `.rc-v` are 44px.
- **The Open Sports Day card's line (XG10).** `_jccNextHtml`: `dashNextAt` ("Next: {0}") around the next open circuit
  night (`_infoNextOf('jcc')`) as short weekday, day and month (`_dayShort`, `_dayNoYear`) and its start (`fmt12h`);
  no open night, no line. The fixed words `landJccMeta` are gone from every language. The Experiences card keeps its
  marks and no date.
- **Details / About (XG11).** `.modal-box.ev-info` is a column: the drawing, `.bike-info-body` (the only part that
  scrolls) and `.modal-footer`, now a child of the box, so the buttons stay in sight on a 390 x 844 screen. The close
  mark `.ev-info-x` (44px, `_cuIc('close')` on the card's colour) is absolute in the top end corner and LAST in the
  markup. Other sheets in `#bike-info-modal` (a bike type, the place gone question) are untouched.
- **Same-day rows (XG12).** `.sess-day-list` no longer sets `grid-auto-rows:1fr`: each row is as tall as its own lines.
- **The step count (XG13).** `_noCnt` in `renderRegister`: nothing picked and the list's dates do not all take the same
  steps (`_regSteps`). Then the stepper says the step's name alone (no `.cu-prog-n`, an empty bar, `aria-label` = the
  name, no hidden list) and the tab's title drops the count; a pick brings "Step N of M" for that kind. A list of one
  step count (the circuit) says it from the start, as before.
- **Number of bikes (XG14).** `#reg-qty-inc` is `disabled` at `Math.max(_maxRiders(s), the booking's own riders)`;
  `changeRegQty` no longer raises `S._qtyCapNote`, so nothing is said there. `_regRefocus` hands the keyboard focus to
  `#reg-qty-dec` when the plus went grey under it. The sentence still comes where a party was cut ("Same group again",
  a count past the allowance at Confirm).
- **The chat button (XG15).** Hidden on the whole of Reserve (`body.view-customer:has(#tab-register.active)`): the date
  list, the steps and the booked screen, whose ticket it covered. On a phone a tab's page ends 112px above the screen's
  foot while the button shows, so its last row clears it.
- **The booked screen (XG16).** `_bkOkHtml` draws no number box (`.bk-ok-q` is gone): the ticket under it says the
  number, with the same label.
- **Touch areas and type (XG17).** 44px: `.lec-about` (the words did not move), `.reg-kind`, `.rc-v`,
  `.type-pick>.type-info-btn`, `.cm-box .chrome-xt`. The review's type badge is 12px; nothing on the review is under 12px.
- **Descriptions (XG18).** `pageDesc` (11 languages) and the page's own `<meta name="description">` name what is booked
  here and no longer say "Pick a location"; `manifest.json`'s description speaks of sessions.
- **Members only, said on the card (XG19).** `_moMark(s)`: a lock and `infoWhoMembers` ("Community members"), class
  `.mo-mark`, on the Experiences card (no argument), a Featured card and every row or own card of a date where
  `_infoMembersOnlySess(s)` (a Petromin night says `infoWhoPetromin`, its team books too). Not on a date whose card is
  everyone's (Victory Lap, the KAUST Triathlon); the farm night's own line ("Members and their families") carries the
  lock instead. It is a line of its own on a row, so every row of a members' list is still the same height
  (`tests/session-card-grid.spec.ts`).
- **Booth, not desk (XQ03).** `dntLabel`, `dntFail`, `infoDtWed`, `lkErrOffline`, `lkErrJustTaken`, `lkShowDesk`,
  `lkPayDesk`, `custPurchEmpty`, in every language with the word `tkPayAmount` already uses for the booth.
  `INFO_OLD.infoDtWed` holds the text shipped before, so a copy the website editor saved still reads as unchanged.
  NOT changed: the kiosk's four lines (`kiosk*`, a staff part) and the Apple and Google Wallet pass
  (`scripts/wallet/wallet-pass.src.js` says "at the desk" once; the pass was not rebuilt). "Club members" appeared
  nowhere on a rider screen (XQ04): the app already says "Community members".
- **"Can't come" on every kind (pick XK06-B).** `_stcNo` asks the centred "Not coming?" box on every kind and cancels
  with reason `cant_come` (it opened the reasons dialog outside the Saturday ride); a session with no bikes takes the
  party sentence `cancelPartyNoteSess`. The ticket's own Cancel keeps its reasons. `tests/still-coming.spec.ts`.
- Budget: customer 400 -> 401 (local 396.9 -> 397.9 KB; the runner reads about 2 more); staff half 1371.4 and desk core
  380.1, not moved. Specs changed to the new behaviour: `few-spots`, `event-info`, `victory-lap`, `wednesday-ride`
  (no count, no Places row while open), `jcc-rider-cap`, `farm-night` (the plus disabled), `round-two-rider` (no number
  box), `still-coming` (one tap on every kind), `desk-note`, `lockers` (booth), `fix5-ra1-lang` (the description; the
  plural test runs on a staff device), `booked-mark` (Yoga), and `event-info`'s Close is the sheet's own button.

## The rider round of 25 December 2026, part two (migrations 20261228110000 and 20261228120000)

- **One shared read of the sessions (perf-egress-13).** `_sessSplit` asks two functions instead of `list_sessions`: `sessions_public`
  (the nights every visitor may see, through `/api/pub`, 8 seconds at the edge) and `my_gated_sessions` (the ones behind a tag,
  asked with the rider's token, straight from the database). Only what every visitor may see may ever join `RPCS` in
  `functions/api/pub.js`. A page that just saved, one off the live address and a database without them use `list_sessions`.
  `tests/web26-cache.spec.ts`.
- **Slow taps (pwa-app-2).** `_slw*`: on a tenth of riders' phones and half of the staff devices, taps slower than 200 ms leave one
  `error_log` line at most every 12 hours: the screen, the handler's name, the device's size. Never a person.
- **Long work in turns (pwa-app-7).** `_sliced` builds the year of bookings in turns (`_yield`). The staff lists must not take
  `content-visibility:auto` (pwa-app-4): it crashed the Accounts page in Chromium and left check boxes that would not tick.
- **Background Sync (pwa-app-8).** `_bsync` keeps a copy of the signed-in rider's waiting bookings in IndexedDB (`mm-bsync`) and
  registers `mm-outbox`; the worker's `sync` asks an open page to send (message `outbox-sync`, answered at once) and with none
  open sends the copy itself, one `customer_create_booking` per party. The copy holds the sign-in, so `clearSession` deletes it.
  Till sales and the desk's changes need a staff sign-in: they only wake an open page. Chromium only. `tests/web26-sync.spec.ts`.
- **Country search (arabic-rtl-3).** `_cpkNorm` folds Arabic spellings with the desk search's `_dkXF`.
- **Weeks in a row (engagement-7).** One rule everywhere, `_bdgRuns`: a week in which no session was held (`badge_weeks`) is not
  there; it breaks nothing and adds nothing. No new line on any screen.
- **The ride's photos (rental-industry-7).** Session links > Photos (`_albOpen`, edit right, the ride's day or later) keeps an https
  address (`session_albums`, `staff_session_album`). Riders who rode see Photos on the past booking and after rating
  (`customer_ride_albums`, `_albHtml`).
- **Download my data (enh-rider-4).** Account, above Delete my account: `customer_my_export` (5 a day) as a JSON file. Named columns
  only: no staff note, tag, other account or secret. A new column of a rider's is added there by hand.
- **GPX as proof (rental-industry-9).** Add a distance takes a `.gpx`; the page fills the distance and day, the database reads the
  file again (`_gpx_read`, `ride_distances.file_km`, `file_date`) and staff see both.
- **Plan my Saturdays (sql08-4).** In a month's last 14 days `hub_plan` also answers `next`, the next month's Saturdays.
- **Booking openings (engagement-6).** The Calendar pop-up's second switch (`calendar_opens_set`): the address then lists the moments
  booking opens on rides this rider may book and has not (`_feed_openings`), two alarms each.
- **The waiver on a companion's own phone (booking-ux-6).** Send ticket has Send the waiver (`_rktWv`): `/#wv=<48 hex>`, one rider, one
  ride, until the day is over; a changed name or ride ends it. `_wvlOpen` draws it with no account; `waiver_accept` writes
  `waiver_links`, never the booking: the booker's own acceptance is still what the booking stands on. Staff see "Waiver accepted"
  in the check-in of a party (`staff_waiver_accepts`).
- **Give my place (rental-industry-6).** Settings > Business > Give my place (`give_kinds`): NONE until an admin ticks a kind.
  Then an unpaid booking for one has it in More (`_gvpOpen`): a mobile number, answered the same whether or not an account has it.
  The other account sees the place on Bookings (`_gvpLook`) and in Updates, reads the waiver and takes it: `customer_take_place`
  cancels the one and books the other in one transaction, so every booking rule is the receiver's. Never a paid booking, a party, a
  tag's or an approval session, or one with a waitlist (`_give_ok`). `tests/web26-links.spec.ts`.

## My Bookings: a change that costs more or waits is said first (2026-12-30, migration 20261230200000)

The user: "i want the customers to be able to edit and reschedule and cancel their booking easily from the website and
booking website, if modifying or editing their booking would make them have to pay more or move them to the waitlist make
them confirm it while telling them clearly what will happen especially the waitlist and that they would need to wait".
Edit, Reschedule and Cancel stay where the bk9 round put them (a ticket's More). What changed is what happens after them.
- **The rule.** A rider's change that would put a rider on a waitlist, make the booking cost more, or lose a locker is
  never made unasked and never refused for that alone: the page says what it means and the rider says yes. This reverses
  the owner's answer of 2026-12-25 ("May a rider move their booking onto a full date's waitlist?" No). Kept from that
  round: a PAID booking onto a dearer bike or another fare stays the desk's (`errPaidTypeDesk`, `PAID_MOVE`). Reschedule
  is still between circuit nights only (`_rsTarget`); an approval ride and the National Day ride are never moved.
- **Database.** `customer_booking_change(p_id, p_token, p_change)` makes one change to the account's own booking on a
  session, all of it or none: `{session, ids?, expected?, to?, rows?: [{id, patch: {type_preference, height, size, name}}],
  remove?, add?, apply?, agreed?: {wait: [ids], more, lockers}}`. It goes through `customer_booking_update` and
  `customer_create_booking` row by row, so their rules and every trigger decide as before, then reads what stands:
  `rows` (each rider `was` / `now`, `new`, `gone`, `why` 'date' or 'type'), `wait` (a rider moved who lands on a waitlist,
  a rider with a place who loses it, a rider added who gets none), `more` (still to pay plus the wallet's part, after less
  before, never under 0) and `lockers` (reservations the move cancelled). Without `apply: true` everything is undone. With
  it the change is kept only when nothing goes past `agreed`; otherwise it is undone and answers `error: "confirm"` with
  the same facts. So a place that went between the question and the yes asks again. A refusal undoes everything too and
  carries the door's own refusal in `db` (`TYPE_CLOSED`, `WAITLIST_FULL`, `GROUP_CAP`, `WAIVER_REQUIRED`...). Its own
  errors: `signin`, `bad`, `gone`, `changed` (the live rows are not `expected`), `closed`, `paid_type`, `refused`. Kept, it
  moves the add-on stock itself (`customer_addon_stock`): the pages must not restock after it.
- **`customer_booking_update`, three changes in place.** A move keeps `"status": "waitlist"` from a row already waiting
  (a rider waiting for a full type could not take that wait to another date); a rider with a place may send `"status":
  "waitlist"` with another of our bike types on the same session to wait for it (never on a Petromin night, an approval
  session, or a closed waitlist); the place given up goes to `_promote_next_waitlist`. The migration finds each anchor
  exactly once or stops, and says "already changed" on a second run. A later `create or replace` of that function must
  carry the three (`supabase/checks/booking-change.sql` reads them).
- **The app.** All in the rider part `attend`. `_chgOn()` = a rider, and the function is there (`S._chgGone` after a
  404: the old writes from then on, as on a staff device). `_chgRun(change, ctx)` posts with `apply: true`; on "confirm"
  `_chgAsk` asks and the same change goes again with `agreed` = the facts just read (four rounds at most). It answers the
  database's answer, `false` (refused and said by `_chgSay`, or the rider kept the booking) or `null` (no function).
  `rescheduleBooking` and `submitModifyBooking` call it first and keep their old paths below it. A full night is on the
  Reschedule list, never disabled, marked Waitlist (`_rsWl`); on the form a full type is a Waitlist tile for a rider of
  the booking too (`_regModWl`, `_regTyWaits`).
- **The question** (`_chgWords`, `.chg-ask`, role alertdialog): over the list of nights for a move, in `#confirm-modal`
  for an edit; body `.chg-b`, one `<div>` a line. Title "You will be on the waitlist" / "Part of your booking will be on
  the waitlist" / "Check this change". Lines: why (the date is fully booked, or no place is left for the bike type), who
  when it is not everyone, the place given up going to the next person waiting (only when one is given up), then in bold
  that they have to wait and may get no place, then what more there is to pay, then a locker that is cancelled. Join
  waitlist or "Yes, change my booking", and Keep booking, which has the keyboard first. Closing it any way is a no. Never
  a place in line, never a head count.
- **Words.** `bkcT, bkcWlT, bkcWlSomeT, bkcWlDate, bkcWlFull, bkcWlType, bkcWlWho, bkcWlGive, bkcWlGiveSome, bkcWlWait,
  bkcPay, bkcLk, bkcYes` in all 16 languages. The prefix is `bkc` on purpose: a key the core or a side module can build
  from one of its prefixes (`c`, `r`, `n`, `x`, `g`, `p`, `M`, `T`, `_`) is carried by app.js, not by the part.
- **Website.** The same on micromobility.sa: `lib/booking-manage-server.ts` (`changeCall`, `moveBooking`, `editBooking`),
  the routes `api/booking/move` and `update` take `agreed` and answer `confirm` with `facts`, `ChangeAsk` in
  `ManageDialog.tsx`, words in `Manage.words.ts`. It falls back to the old calls while the function is not there.
- **Tests.** `tests/booking-change.spec.ts`; the stub answers the function only when a spec routes it (`NOT_YET_IN_DB`).
  Website: `lib/__tests__/booking-manage.test.ts`, `e2e/site/tests-account/manage.spec.ts`.

## Friends (2026-12-31)

- Two accounts connect by a link (`/?friend=CODE`) or the eight-character code, on Account > Friends (`/account/friends`); either then books the
  other, and the place is the FRIEND'S own booking. Migration `20261231180000_friend_links` (check `supabase/checks/friend-links.sql`).
- `queue_entries.customer_id` is the friend, `booked_by` the account that booked. Everything that counts rides reads `customer_id`, so badges,
  stats, titles, My Bookings, tickets and passes needed no change. Never count `booked_by` as a ride; `my_bookings` blanks it.
- `customer_create_booking` takes `friend_id` on an entry: the id of the booker's `friend_links` row, never an account id. `_friend_entries` turns it into
  the account, name, mobile and email, and holds the party to the ride's cap (own places plus those booked for friends), one place a friend a ride,
  and one `group_id`. It refuses with FRIEND_GONE and FRIEND_ON_RIDE. Kinds: circuit, National Day, Petromin, events, Wednesday; never a ride that is
  approved or that asks each rider's own details. `_palRide` in the app and the list in `_friend_entries` must agree.
- A member may bring a friend who is not one where they could bring a companion (`_community_booking_gate`, `_members_first_guard`, on INSERT only).
- App: core `_palLoad`, `_palFor`, `_palTag`, `_palTk`; the page is in the rider part 'arrive' (`_palOpen`). A rider counts as a friend when the name on
  the form is a connected friend's (`_palFor`), so a typed name works as a tapped one. Add-ons, locker, wallet and the desk note go on the booker's own
  place only, and are not offered when every rider is a friend.
- The booker may take back a place that is not paid and holds no add-ons or locker (`customer_friend_cancel`), while the two are connected. The friend
  edits, pays and cancels from their own account. Updates lines: `frlink`, `frbk`, `frbkoff` in `push_words`.


## Print a week of birthdays, for one customer account (2026-12-31)

- Account > Print a week of birthdays (`/account/bdweek`): the Saturday, the ticks (phone and WhatsApp, email, Instagram), the week's people with
  their cake pictures, Print, and the PDF / JPEG files, as staff have in People > Birthdays. Migration `20261231200000_birthday_week_access`
  (check `supabase/checks/birthday-week-access.sql`).
- The permission is a row in `birthday_week_access` (customer_id), put in by SQL on each database; delete the row to take it away. The account must
  also be a live Community member. No name is in the code. Every other account gets `on:false`, no row on its Account page and no data.
- `customer_birthday_week` checks the rider's token and the permission, gives one week at a time and records each read in `pii_reveals`
  ("Customer account: ..."). It is the owner's exception to "members see nobody".
- App: core `_bwkLoad` (asked for Community members only) and the row; the page (`_bwk*`) is in `src/js/staff/peoplemore.js` with the `_bdWk*` and
  `_bdCk*` code it shares, and fetches the staff half when it opens (`STAFF_ENTRY`, `ALWAYS_LOAD`). A change to the staff sheet changes both.
