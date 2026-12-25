# Reports

## The reports rework (2026-11-13, migration 20261113120000)

The user's decision page (three looks, Size 3, every piece now; artifact 8xr9EF2tTFGeZwQpN6mr9C) and "enhance and improve
the way all graphs and tables and visualizations are aligned and their design".

- **One template, three looks** (`_reportShell`, `report.css`): `REPORT_LOOK` gives each report id (`rid`, passed by every
  caller) look A (refined head), B (statement letterhead: Business settings `seller_name`, `seller_addr`, `vat_no` and the
  new `cr_no`) or C (summary first: the `.total-item.dark` money tile is the headline). Light on screen and on paper; no
  signature lines. `RX_SPLIT` reports get their counts under the figures (`_rxSplits`). A partner's report (`REPORT_PARTNER`)
  is `rx-pt`: the viewer adds each heading's Arabic (`_rxBiDoc`, loading the Arabic pack) and its logo once `PARTNER_LOGO`
  has a file.
- **Money for admins** (Q10, F1): `REPORT_MONEY` reports open for admins only (`_rxMoneyOk`, the viewer refuses, their
  section buttons are admin-only); any other report is stripped of amounts for other staff (`_rxNoMoney`: tiles, columns,
  lines that say SAR). The server agrees where it can: snapshots and money `report_log` lines and copies are admin-only.
- **The viewer** (`_rxView`, staff part `reports`): `_openReport` sends every `_reportShell` page there (no pop-up); a
  certificate or receipt still opens its own window. One bar: Print (the frame prints), PDF and Share (`_rxPdfMake`: vendored
  jsPDF + IBM Plex Sans Arabic, fetched on the first PDF; Urdu, Hindi, Nepali and Bengali fall back to the browser's Save
  as PDF), Excel and CSV read from the drawn report (`_rxSheets`, `_rxMainRows`, `_vrbXlsx`). The first output asks
  `report_log_add` for the number (`MM-<PREFIX>-<year>-<00001>`) and keeps a money report's page (`report_copies`, 12
  months). A table too wide for portrait turns the page (`_rxFit`). Specs read reports through `S._rxTap`
  (`tests/helpers/reports.ts`: `tapReports`, `viewerFrame`); a tap that returns true takes the report and the viewer stays shut.
- **The Reports section** (`renderReports`, `#tab-reports`, `/reports`): open to every staff role but Volunteer and Door
  (`_deskTabOk`), its catalogue filtered by the sections each person can open (`_rp2Cat`: a card opens the report in its
  own section through that part's entry, never by calling into another part), favourites in staff prefs `state.repfav`,
  the history (`report_log`) with Reprint, and for admins the automatic reports (`_rpi*`, moved here from Analytics;
  `setAnView('reports')` and the bell's close-out land here through `S._rp2Want`). Monthly KPIs and the month-end bill per
  company come from `report_month_tick` on the 1st (KSA).
- **PDF beside each Open** (2026-11-20, the user: "in reports page add a download pdf button besides each open
  button", then "call it pdf without download": the word PDF and the download icon, as in the viewer;
  `tests/reports-pdf-button.spec.ts`). `.rp2-pdf` runs the card's own Open (`_rp2Run(id, 1, el)`) with
  `S._rxAuto` set: the next `_rxView` takes it, draws the report on a hidden sheet (`.rx-modal.rx-bg`: laid out, never
  seen; no focus, no scroll lock), runs the viewer's PDF (`_rxAutoPdf` -> `_rxAct('pdf')`: number, history line "PDF") and
  closes it. A card whose open draws the report at once is marked `1` as `_rp2Cat`'s seventh item (sela, day, satci,
  satmx, satride, vlrc): its button spins until the file is saved, and if no report came (no ride today, a failed read)
  nothing waits. Any other card (a builder, or the report's own section) says `rp2PdfNext`, and the report made there is
  saved: within 5 minutes, dropped by Open, by `setStaffTab` to another section, and 30 seconds after `_closePrintOpts`
  (a builder's Cancel) or `closeRidersReport`. In Urdu, Hindi, Nepali and Bengali the sheet is shown (`_rxReveal`), as
  their PDF is the browser's print.
- **One builder frame** (S2, S3): each of the six builders draws `_rbBar(rid,{get,set,print,reopen})` under its title: the
  team's and one's own saved setups (`report_setups`) and, from 1100px, the live preview (`_rbPreview`: the builder's own
  print with `_openReport` caught by `S._rxSink` and `S._rxPrev` muting the log, the personal-data export line and toasts).
- **The chart kit** (`_areaChart`, `_vbars`, `_donut` now a segmented bar, `_ckMeter`, `_anSparkline`): round axis values
  (`_ckNice`, `_ckNum`), hairline grid, thin marks, `--ck-1..6` colours validated for colour-blind and normal-vision
  separation in both themes (series 1 the brand green), `--ck-cmp` for a comparison, `--ck-st-*` for a status, a read-out on
  hover/tap/arrows (`_ckInit`) and "Show the numbers" under each chart. Ranked bars are one colour (`_ckBarC` keeps a red or
  amber status) on one grid per row. Every staff table lines its quantities up at the end (`_ckAlignTables`, from
  `goStaff`); a table that lays itself out says `data-noalign`.

## The Saturday Social Ride report (2026-11-18, migrations 20261119130500, 20261119141500 and 20261119150000)

The user: the number of people who showed up for Saturday social rides since the start (five visits count five), the date
of the first ride, the unique riders "and more info and stats", extracted from the staff website. Spec:
`tests/saturday-ride-report.spec.ts` (`@staff:reports`).
- **One server call.** `staff_saturday_ride_report()` (security definer, `is_staff()` or `STAFF_ONLY`, not for anon) answers
  `{generated_at, summary, rides, frequency, mix}` over every Saturday ride since the first: a staff device holds a rolling
  year of bookings (`QUEUE_WINDOW_DAYS`), too little for "since the start". Only counts leave the database, no names.
- **Three versions, three reports** (20261119150000, the user: "include the 3 versions as separate reports").
  `staff_saturday_ride_report(p_mode)` counts, on Saturday rides already held (today or earlier, KSA; a ride:
  `ride_kind = 'saturday'`, not deleted, cancelled or a draft):
  - `checked_in`: bookings staff checked in (`active`, `done`);
  - `mixed`: before 2026-09-05 every booking given a place, from then on checked in only. Before that date no rider was
    checked in at the ride: those rides' check-ins all carry 03:00 KSA on the day, written afterwards in bulk;
  - `all`: every booking given a place, checked in, marked `noshow` or left `waiting`.
  Never cancelled or removed bookings, the waitlist or requests never approved (unless checked in). One row per booking,
  so five bookings count five. `attendances` / `attended` carry the count whatever the version; `checked_in` and
  `not_checked_in` sit beside them; `summary.mode`, `summary.checkin_from`. A rider: the booking's account (else its phone,
  then its name). The show-up rate is checked in / (checked in + no-shows) on rides where staff marked a no-show. Ride
  groups from the first ride that had one (3 Oct 2026); gender, age (today, KSA) and nationality per rider, nationality
  as the top eight, `*` (Other) and `''` (Not given). The function with no argument (20261119141500) is the `all` count
  and stays for clients from before the split; drop it once none call it.
- **The client** (`_srrOpen(mode)`, `_srrBody`, `SRR_V`, all in the reports part): three cards in Reports > Rides and
  bookings for the accounts that open Analytics (`_rp2Cat`: `satci`, `satmx`, `satride`), look C (`REPORT_LOOK`), drawn
  with `_reportShell` and opened in the viewer, whose Print, PDF, Share, Excel and CSV read it like any report. The
  checked-in version leaves out the Bookings and never-checked-in columns. Words `srr*`.
- **Months and quarters with their growth** (2026-11-20, the user: "add the number of riders per month and per quarter and
  Month-to-Month Growth Percentage & Quarter-To-Quarter Percentage"): worked out in `_srrBody` from `months`, no server
  change. Riders by month gains a growth column; Riders by quarter sums the months into calendar quarters (Q1 = Jan-Mar).
  Growth is (this - before) / before, one decimal, on the calendar month or quarter just before; '—' when that one has no
  row or no riders. The month and the quarter still running carry ", so far" (`srrSoFar`).
- A live web copy (claude.ai artifact 7k8jg1mg3j3cESNgkkerzx) runs the `checked_in` version as SQL on the reader's own
  Supabase connector; change both together.

## Bike types and prices report (2026-12-03)

The user: "add an option to extract a report builder out of all sessions applicable to contain all bike types and sizes and
prices". A builder (`_bprOpen`, its own staff part `bikeprice`, `STAFF_PART_TABS.bikeprice=[]`, so it is fetched the first
time it opens) from a Reports card (`_rp2Cat` id `bikeprice`, area rides, gated by Bookings like the session report) and from
the Sessions section's head (`.ss-bpr`, beside Customize). Names `_bpr*`, keys `bpr*`, choices in `cq_bikeprice_rep_opts`.
- **Sessions**: every one a bike is ridden on (`_needsBike`; no swim, run, yoga, paint...), not deleted or cancelled; Coming /
  Past / All, From / To, Open and fully booked only (on by default), kinds of session (those present), in `_sessOrder`.
- **A row is** a bike type on a session (default), a size on a session, or a session (its types, prices and sizes in one cell).
  The types are what the booking page offers there (`bikeTypeOpts(_ownOffered, _noCarbon)`, never Any); closed types
  (`closed_types`) are kept and marked Closed unless switched off; own bike only when asked for; a type filter.
- **Price** a rider pays there (`_bprPrice`): own bike 0, a free community ride 0, an event's seat price (`_evSeatPrice`), else
  `priceForType`. Printed as plain numbers under "Price (SAR)": prices are public, so a staffer who is no admin keeps them
  (`_rxNoMoney` strips SAR amounts only).
- **Sizes and heights** from the owner's `SIZE_CHART` (`_bprSizes`; Road Carbon reads Road's, Kids is "≤ KIDS_MAX_CM cm").
  Places, booked (`_n6rTypePlaces` / `_n6rHeld`) and left per type; per size only where the session counts sizes
  (`_bprSizePlaces`: the size grid or the bikes picked). Fleet available (bikes of the type and size now `available`).
- **Sections**: Price list (standard and employee fares, sizes and heights), Fleet by type and size ("available now / in the
  fleet", retired and missing not counted), the sessions (grouped by session, type, kind or not). PDF (`_reportShell` rid
  `bikeprice`), Excel (`_vrbXlsx`, a sheet a section), CSV.
- Budget: staff half 1410 -> 1416 (local 1397.9 -> 1403.6). Spec: tests/bike-types-prices-report.spec.ts.
