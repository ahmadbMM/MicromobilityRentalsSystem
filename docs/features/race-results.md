# Race results

## Race results (2026-12-01, migration 20261201130000)

The user: "Add a feature to share race/competition results Like announce race arabia or victory lap results or masafat maybe
as an announcement when they enter the website or login and they can find it in other places too". The picks: a post holds
the event, a title and a text (Arabic optional), the date, a photo or poster, the organiser's full results link and a list
of places; **full names** in that list (a second exception to "members see nobody", results only); the pop-up for
signed-in riders only, once per account; also under Account > Results, on a Community card, on the event's booking and on
the website.
- **Stored:** `race_results` (event / event_ar, title / title_ar, body / body_ar, event_date, link https only, photo as a
  data: URL up to 600,000 bytes, `session_ids` (20 at most), `standings` jsonb `[{p,n,c,t}]` (300 at most, cleaned by
  `_rr_rows`), members_only, popup, status draft / published, published_at set on the first publish) and
  `race_result_seen` (customer, post): RLS on, nobody reads or writes either directly.
- **Riders and the public** (anon may call; id + token add members-only posts): `results_list` (cards, no photo bytes, no
  places), `result_get` (whole; marks it seen for a signed-in rider; `members` / `gone`), `results_popup` (signed in only:
  `item` = the newest popup post of the last 14 days the account has not seen, `sessions` = {session id: post id}, `latest`
  = the newest post), `result_seen`. `results_list`, `results_popup`, `staff_results` and `staff_result_get` are in `_READ_RPC`.
- **The app:** `_rslPopTurn` is a turn of the start-up chain (`_forceRatingPrompt`, after a forced rating, before
  `_tstAskCheck`): one `results_popup` read per page life and account (`S._rslP`), true while it is out; the post opens
  centred in `#confirm-modal` and `result_seen` is called the moment it shows. The same read gives the past booking's
  **See results** button (`_rslBtn` in the `.rsl-slot` beside Safety feedback, redrawn by `_rslSlots`) and the Community
  tab's **Latest results** card (`_hubDeps.rsl` = `_rslHubCard`, in the Sessions part; `.hub-rsl-slot` refilled when the read
  lands). **Account > Results** (`/account/results`, `ACC_PAGES` 'results', a row in the Activity group for every signed-in
  account). The pop-up and the page are `rider-results.js` (`RSL_V`, `_rslLoad`, deps `window._rslDeps`, names `_rsf*`, its own
  words in 11 languages); the post's own text is Arabic when the page is Arabic and staff wrote it.
- **Staff:** section **Results** (`results`, `/race-results`, under People after Testimonials, part `staff-parts/results.js`,
  `renderResults`, names `_rsx*`, keys `rsx*`), derived from People (`_modIds`, `_MOD_PARENT`; the database checks
  `_staff_mod('community')`, with edit to write). Draft / Published rows with Pops up / Members only, how many accounts saw
  it; New post / Edit (one form: both languages, date, link, photo made small on the device by `_rsxFit`, places pasted one
  per line with tabs or commas, the sessions of the last 120 days, Pop up, Members only), Publish / Save draft / Unpublish,
  Delete on a second tap; each write logged. `staff_results`, `staff_result_get`, `staff_result_save(p jsonb)` (refusals
  EVENT, TITLE, LINK, PHOTO, DATE, GONE; `photo` absent keeps it, '' removes it), `staff_result_delete`.
- **Privacy Notice 2026-12-01:** a results row and a retention line (en, ar); `PRIVACY_ASK_FROM` unchanged (no re-ask). The
  website's copy must be synced (see the Chat section's note on the three syncs).
- **Names:** the reports already own `_rr*`, `RR_*`, `rr*` keys and `.rr-*` classes: race results use `_rsl*` / `RSL_V`, `rsl*` keys, `.rsl-*` classes and `_rsf*` in the file.
- `tests/race-results.spec.ts`; the suite's stub answers `results_popup`, `results_list` and `staff_results` empty by default.
- **The results board (2026-12-06, migration 20261206210000).** The user, on the KAUST Triathlon: "extract all results and
  show them in our website even detailed results ... allow people to search by name and by bib number". A post may carry
  `race_results.detail` (jsonb, 600 KB at most): `{v, source, contests: [{k, name, name_ar, team, link}], rows: [{k, b, n,
  ag, g, r, gr, ar, t, legs: {swim|bike|run|…: [time, pace or speed, overall place on the leg, age-group place]}}]}`. Cards
  say `detailed`; `result_get` hands `detail` over; `results_popup` does not (its pop-up shows **Find your result** instead
  of the places). A detailed post opens as a board on Account > Results (`S._rsb`, `_rsbGo` / `_rsbPage` / `_rsbDraw` /
  `_rsbList`, classes `.rsb-*` in styles.css): the post, **Original results** (the organiser's page per contest), **Your
  result** (rows whose words are the account name's), search by name (word starts, accents off) or bib (prefix) across every
  contest, a tab per contest, Women / Men and age-group filters, sort by finish or a leg, a podium, rows that open on their
  ranks (overall / gender / age group, behind first), a leg bar and each leg's pace and places. Only `#rsb-list` / `#rsb-ctl`
  redraw while typing; the Results list's late answer never paints over an open board. Staff have no editor for `detail`:
  it is loaded by the lead with SQL from the organiser's export (staff_result_save leaves the column alone). The website
  mirrors it on /results?id=N.
- **A whole page, and the fuller board (2026-12-06).** The user: "i want the results page for customers to be a whole page not
  a pop up the same thing goes for leaderboard section" and "include all the details you can in the results page". Results
  are a page over the whole screen: `#rsl-pg` (a bar with Back, then `#rsl-page`; `_rsfFull`, `_rsfBack`, `_rsfFullClose`,
  body.rsl-on), holding every post or one post (`S._rsb`: the board, or a post's text and places when it has no detail).
  Account > Results opens it (its own page is the empty `#rsl-acc`; closing calls `_rslDeps.left`, which takes Account
  back to its menu); so do the Community card, a past booking's See results and the announcement's buttons. Only the
  start-up chain's new post is still centred (`_rslOpen(id, item)`). `.rsl-full` is the Full results LINK's class: never
  the page's. The board adds the contest in numbers (`_rsbRead` stats: finishers, women / men, the fastest, the average,
  each leg's fastest), every leg's time and the gap in columns from 900 px (`--rsb-cols`), and in an opened row: behind the
  age group's first, Top N%, each leg against the field's average and its places out of how many, the strongest leg, the
  organiser's certificate (a contest's `cert` address with `{x}` for the row's `x`). A contest's `legs` array is the race's
  order: jsonb hands an object's keys back as run, bike, swim. Rows carry a stable `id` (links will key on it). The
  leaderboards (`distance-board.js`, `.dbd-page`) are a page over the whole screen too: styles only, plus Close as a
  worded button and Escape.
- **The results board sorts by every column, keeps its filters behind one button, and reads a big race a page at a time**
  (the user, 2026-12-08, on the Riyadh Marathon's 29,002 finishers: "add sorts on all columns available and ... all filters
  possible but under a filter button, apply this to this race and all races uploaded before ... and ... in the future").
  Data-driven, nothing per race: `_rsbSorts(c, st)` lists what a contest can be sorted by (place, name, bib, gender, age
  group, nationality, time, chip, gun, pace, every leg), `S._rsb.sort` + `.dir`; a wide screen's column names are buttons
  (`_rsbSort`, second tap turns it round). `#rsb-ctl` is the **Filters** button (`.rsb-fbtn`, counts the filters that are
  on, never the sort) and its panel `#rsb-fm`: gender, age group, nationality, Sort by, Order, Clear filters. The search
  box stays outside. A hundred rows, then **Show more** (`RSB_PAGE`, `_rsbMore`). Rows without the sorted value come last
  both ways. A new row field that should sort or filter goes in `_rsbSorts` / `_rsbSortV` and in `result_rows`.
  **Big races** (migration 20261208230000): a post too large for `detail` (600 KB, 3,000 rows) keeps its rows in
  `race_result_rows`; its detail is `{big: <post id>, contests, stats, rows: []}` (`stats`: each contest counted when it
  was loaded, read by `_rsbBigStats`; `of` / `gof` the organiser's own field sizes). `result_rows(rid, id, token, p)`
  answers a page sorted and filtered by the database (`_rsbBigView` / `_rsbFetch`; the search waits 300 ms; `fs` = the
  rows of the account's name for Is this you?). `_rr_row` and `_rr_link_card` read the table when the detail says big, so
  claims, links, badges and My results need nothing else; `result_get` / `staff_result_get` put the linked rows in
  `detail.rows`. Staff: Results and links on a big post is the Links tab only (`M.big`): proposals come from
  `staff_result_suggest`, the search asks `result_rows`; `staff_result_detail_save` refuses it (BIG). Rows are loaded by
  SQL, never typed. Run rows may carry `sp` (speed), `h1` / `h2` (halves), `st` / `ft` (the clock), legs named `km<mark>`
  ("10 km", coloured by their turn, never the strongest leg) with a fifth value: the time at that mark.
- **No `style="..."` in rider-results.js** (2026-12-06): the build does not read that file, so nothing refused the two
  inline styles the board shipped with (the leg bar's shares, the wide table's columns), and the page's policy would
  have. A run-time value goes in `data-cssv="${_cssv({...})}"` there as everywhere; a spec reads the file for it.
- **Results linked to accounts, the rider's half (2026-12-06, migration 20261207003000, NOT YET APPLIED when this was
  pushed: the code waits for it).** `race_result_links` (post, the row's `id` inside detail, account, legs, status linked
  / claimed / declined). `my_results` feeds **My results** above the posts (`_rsm*`): personal bests per distance (a
  contest's `d`; the best finish among their own races, the best of each leg, a relay's own legs counted) and a card per
  result that opens the board on their row (`_rsbGo(id, null, {row})`). On the board, `result_get`'s `mine` makes Your
  result (linked or waiting); a row of the account's name is offered under **Is this you?** and any opened row has **This
  is me** (`result_claim`; a relay's row asks for the legs first; refusals taken / declined / limit / legs said in the
  row). Nothing of it shows until `mine` is an array (`_rsbCanAsk`). `results_popup`'s `linked` is the start-up chain's
  second pop-up (`_rslPopTurn`, `window._rsfLinked`, `result_link_seen`): staff linked a result, shown once.
- **The Results rework, the staff's half (2026-12-10; migration `20261210220000_results_rework`).** `staff-results.js` is
  now fetched when the section opens (`renderResults` -> `_rsxDeps`, `_rsxmLoad`) and draws everything but the post
  editor; the core keeps the glue only (names `_rz*`, state `S._rsxl` for the list and `S._rzp` for a pop-up, classes
  `.rzt-* .rzl-* .rzs-* .rzi-* .rzf-* .rzg-* .rzp-*`). **Posts:** a table (`_rsxlHtml`, `.rzt-races`; every header sorts
  and turns round; a row folds to two lines under 860 px), sport chips, Filters (Year, Organiser, City, Status, Has
  waiting: `listToolbar` key `rsxl`), New, and a three dots pop-up of tiles per post (`_rzRaceMenu`). **Master search**
  (`_rzQ`): 2+ letters show Races (found on the device) / Finishers / Accounts with counts; the last two are
  `staff_results_search`, asked 300 ms after the last key, an older answer dropped (`L.seq`). **Waiting** tab:
  `staff_result_inbox` (asks: Approve / Decline; sure proposals: Link / Not them; ticks and "Approve the N ticked" in the
  toolbar above). **A race:** four figures (`_rzFigs`), Export, and the first tab is **Finishers** (`_rzFinHtml`): one
  table of every row with its Account cell (linked pill + three dots; Waiting + Approve / Decline; Suggested + Link / Not
  them; or Link = the picker), chips with counts, search, Filters (`listToolbar` key `rsxf`), a sort on every column,
  ticks with the bulk actions above the table (Link the N sure ones, Unlink on a second tap, the post's badge given or
  taken back: `customer_badges` written as `_bdgGive` / `_bdgTake` do). A relay's row opened shows the per-leg slots
  (`_rxSlotsHtml`). A big race pages `result_rows` a hundred at a time (`_rzBigLoad`; its sort, filters and search are
  the database's; the Waiting / Suggested / Linked chips read the working copy). **A linked result's three dots**
  (`_rzResOpen`, from the race, the search's Finishers and Accounts): the result and the account on top
  (`staff_result_account` says when, by whom and how), then tiles: Open account, Bookings (`openAccountHistory`),
  WhatsApp, Other results, Unlink, Move to another account, Legs (a relay), Edit row, As the rider sees it, Certificate,
  Copy result, the badge, Tags (`_custJumpTags`). **Export** (`_rzExp`): the view as it is filtered, Excel
  (`_vrbXlsx`), CSV (`_downloadCsv`) or PDF (a `_reportShell` report saved by the viewer, `S._rxAuto`). **The editor**
  gains Sport, Organiser and City (`_rsxmEdMeta`) and sends what changed, with the photo's thumb (80 px, under 8,000
  bytes), through `staff_result_meta` after the save (`_rsxmMeta`). A function the database lacks or refuses (a
  first-names-only desk) hides its part. The three new reads are in `_READ_RPC` (read-only staff may ask them).
  **Trap fixed here:** a lazy file's top-level functions are globals; this file's `_rxIn` and `_rxView` replaced the
  report viewer's once it had loaded. They are `_rxInp` and `_rxSee`, and a test refuses any shared name.
- **Results linked to accounts, the staff's half (2026-12-06).** People > Results: each post row says how many finished,
  are linked and wait, and **Results and links** opens the manager (`_rsxLinks`, `S._rsxm`, drawn in `#rsxm`). It is
  `staff-results.js`: a file of its own like rider-results.js (`RSXM_V` stamped by the build, in assemble-dist's list and
  eslint's ignores, deps in `window._rsxmDeps`, names `_rx*`, classes `.rxm-*` under `#tab-results`), so it costs the
  staff budget nothing; its words are in the file, in eleven languages (`RXM_T`, `RXM_LANGS`, the rider file's order). Three
  parts. **Links:** riders' asks (Approve / Decline), proposals worked out on the device from `S.customers` (`_rxSugg`:
  the same name's words in any order, or a booker of the post's sessions with the same first and last name; whether they
  booked, the contest's `book` = their `tri_race`, gender and age against the row; "sure" = the one account of that
  name with nothing against it; Link, Not them, Link the N sure ones = `staff_result_links_bulk`), then every finisher
  with its account(s), Link an account (a picker: proposals or relay bookers first, any account by name or mobile; a
  team's row asks for the legs; TAKEN asks before replacing) and Unlink on a second tap; the badge a linked result
  gives. **Results:** a row or a contest edited by hand, rows added and removed, places worked out from the times
  (`_rxPlaces`: overall, gender, age group, each leg), saved whole (`staff_result_detail_save`, which gives new rows
  their ids and drops the links of rows that went). **Import:** a raceresult.com address read by
  `functions/api/results-import.js` (staff token, an event of digits, only raceresult.com hosts; the organiser's lists
  as they are) and turned into contests and rows by `_rxFromLists` (a row's id is `p` + the participant's id, so a
  second import keeps the links; a contest already here is replaced under its own key), or a spreadsheet's copy with a
  header line. The import gives times, not pace or the organiser's per-leg places: Work out places fills the places.
  **A team's row is its legs** (the user, 2026-12-07: "allow staff to associate a leg of the team race of kaust to an
  account and to associate/link the team to the 2 or 3 accounts who participated"): `_rxTeamHtml` draws a line per leg
  (the race's order, the leg's time) with who did it; an empty leg has Link an account (`_rxPick(row, leg)`: the team's
  other members and the relay's bookers first, then any account), and linking adds that leg to the legs the account
  already holds on the row (`_rxLink`), so one link row per account carries its legs. Unlink on a leg (`_rxLegOff`)
  takes that leg off; with none left the link is deleted. The database is as it was (a link's `legs`).
- **A chip-ranked run with timing mats (2026-12-07, migration 20261207220000).** The user, on Masafat's 10K-JED (Jeddah,
  4 Dec 2026, timed on Sporthive: 10 KM, 5 KM, 3 KM Family, 3 KM Kids, 1,275 finishers; production post 8): "publish its
  results in the website and booking app in the best way possible, extract all possible results and details". The
  organiser ranks by the CHIP time, so a row's `t` is the chip time and a new optional `gt` is the gun time (the Def'e
  run's `ct` is the other way round); an opened row then says Chip time and Gun time. Pace and nationality are the run
  fields above (`p` worked out from the chip time and the distance, `nat`; `IL` is never read). The timing mats are legs
  `s1`..`s8`, named "Split N" (`split` in rider-results.js, `l_split` in staff-results.js) with their own colours
  (`.rsb-l-s1`.. written as specific as the grey fallback). `_rr_detail` keeps `gt` (patched in place); staff-results.js
  carries it through an edit (`_rxRun`; no field edits it). The organiser's split distances are not real (the last
  "kilometre" of the 10 KM takes a minute), so a split has a time and a place and no pace; a runner who missed a mat keeps
  only the sections whose own mat and the one before both read. Names lose decorative symbols and emoji.
  **Sporthive's feed:** `https://eventresults-api.speedhive.com/sporthive/events/<id>` (+ `/races`), then
  `/sporthive/races/<race id>/participants?page=N` (ten a page, `last` ends it; `size` is refused): chip and gun time,
  country, gender place, `legs[0].participantSplits`. The athlete's page (the certificate's button is there) is
  `sporthive.com/events/s/<event>/race/<race>/bib/<bib>`: the contest's `cert`. Too many requests for results-import.js
  (50 a call on the free plan): the lead loads such a race with SQL. No CLI reaches the new account and the SQL goes
  through the MCP as text, so the rows went in packed (`bib|name|g|chip s|gun-chip s|cc|split s,…`, about 10 KB a call,
  each guarded by the chunk's md5 and the rows already there), a last statement built the rows (places on each split by
  `rank()`), and one md5 over every row was compared with the local build.
- **Privacy Notice 2026-12-07** (no re-ask, `PRIVACY_ASK_FROM` unchanged): the results row names the bib number, the age
  group and each part's time, says results are shown in the app and on the website (it said "to signed-in riders", but
  /results on the website and `results_list` answer anyone), and says a result linked to the account, by staff or on
  the rider's ask, shows under the account and is unlinked on request; the retention line adds the link. The website's
  copy is synced the three ways the Chat section names.
- **Groups and doubles: Victory Lap by Fitness Empire's results (2026-12-07, migration 20261207200000).** The user: "a new
  event that is done before i want you to publish its results in the website and booking app in the best way possible,
  extract all possible results ... do the everything applicable to it that you did to kaust". The race (26 Oct 2026, Jeddah
  Corniche Circuit, session `2026-10-26-vl`) has five races in four divisions: twenty lists, 248 athletes. The organiser's
  page (kaminsports.sa/events/victory-lap-by-fitness-empire) draws them from `https://api.kaminsports.sa/api/v1/events/<slug>`
  and `.../results` (public JSON: lists of Place, Bib, Name, Team, Category, Division, Time; no splits, no age groups).
  Loaded by the lead with SQL as production post 6 / staging post 5 (badge `bd_victory_lap`, the session, no photo: the
  organiser's is a picture of people). Names tidied (capitals, a doubled surname, an email address taken out of one; two
  the organiser has no name for say "Name not listed"). `detail` gained, all optional: a contest's `grp` / `grp_ar` (the
  race) and `tab` / `tab_ar` (the division): when every contest names a group and there are two, the board draws the
  groups as pills above the tabs (`_rsbTabsHtml` in `#rsb-nav`, `_rsbGrp` keeps the division across races); `pair` (a
  doubles race: a row per athlete so each links to their own account, partners sharing the place and the time) with a
  row's `w` (the partner) and `tm` (the organiser's team label): such a contest counts teams (`st.n`, "N teams", the
  ranks' "/N"), stands a team on each podium step and says "with <partner>" on the row. A row with no place and DNF or
  DSQ as its time is listed last and is not a finisher (`done` in `_rsbRead`). Women / Men pills only when a contest has
  both. `_rr_detail` keeps the new fields (patched in place), staff-results.js carries them through an edit (`_rxRead`,
  `_rxRowOk` renames the partner's `w`), `_rxPlaces` ranks a doubles race per team, and a contest's `book` also matches a
  Victory Lap booking's `vl.race + '_' + vl.div` (`ws_so` ... `xd_el`) for the proposals. A contest's `d` here is
  "Hybrid race 4 km" / "Hybrid race doubles 6.1 km": never "Sprint", which is the triathlon's personal best. The website
  mirrors it (ResultsBoard).

- **A run's own details (2026-12-07, migration 20261207210000).** The user, on the Def'e Breast Cancer Awareness 5K Run
  (raceresult event 430882, production post 7, 1,016 finishers): "extract all possible results and details and info you
  can". A run's list has no legs and names no age groups, and carries what a triathlon's does not. `detail` gains, all
  optional: a row's `ct` (chip time; `t` is then the **gun** time, the one the organiser ranks by), `p` (the pace as
  the organiser words it), `nat` (the country's two letters; its name comes from `Intl.DisplayNames` in the page's
  language, never a flag emoji) and `an` (how many are in the row's age group: the place shows as `ar/an` with no group
  name); a contest's `at` (the gun's time of day: a row's Started at = `at` + gun - chip and Finished at = `at` + gun
  are worked out, not stored). The board (`_rsbRead` stats `ct` / `p` / `nat`): a Chip time and a Pace column, the
  finish worded Gun time, a sort by chip time (`_rsbSortT`), a nationality filter (`B.nat`, places 1..n inside it), a
  Nationalities number, the country on a row's second line, and an opened row's facts (`.rsb-facts`). `_rr_detail`
  keeps the fields (patched in place, as 20261207200000 did the same day for Victory Lap's groups and pairs). Staff:
  `_rxRun` keeps them on every row, a row's form edits them, a contest's form has the start's time of day, Work out
  places leaves a place in an unnamed group (`an` without `ag`) alone, and the import reads a run's list (a chip,
  pace, flag and gender column are the row's own, not legs; a DSQ / DNF / DNS row is left out; a group named as the
  contest is not an age group). How post 7 was loaded: the organiser's list fetched by the database itself (`pg_net`,
  production only), places by gun order, gender and age-group places worked out and checked against each runner's
  detail feed (the four disqualified left out and taken out of the counts), names tidied (no dashes, no emoji, all
  capitals or none made Title Case), an md5 of every row compared with the copy built on the lead's machine before the
  insert. Staging has no copy of the post (no `pg_net` there).
- **Pairs placed one by one: Hybrid One Bahar (2026-12-08, no migration).** Hybrid One Bahar (Jeddah, 12 Sep 2026,
  Sporthive event ca85080b-5ce0-4bfe-874b-03ba3ec5efab: Solo 7 km, Doubles 7 km, Kids 2.6 km, 190 athletes) times and
  places each Doubles athlete on their own, so its contest has no `pair`; a row's `w` and `tm` are now kept in any contest
  that is not a relay (`team`), so each row still names the partner and the team while the contest counts athletes and the
  podium stands athletes (rider-results.js `_rsbRead`; the website's lib/results.ts the same). Sporthive's teams come in by
  `teamName` (four teams carry two `teamId`s). Age groups are the gender and the organiser's band (`M20-29`), places worked
  out by chip time; DNF / DSQ rows are kept with no place; names tidied as before; a number for a name says "Name not
  listed". The post (with the race photos' address, gallery.runnertag.site/events/107168, in its text) is inserted by SQL.
- **The Results section (2026-12-08, migration 20261208160000).** The user: "in my account page change results to show only
  personal results that the account owner did and add a new result section in the app and website". A fifth tab **Results**
  (`#tab-rsec`, key `rsec`, `/results` and `/results/leaderboards`; `CUST_PATHS.rsec`, `APP_ROUTE` in the middleware, the
  service worker and serve.mjs) between Community and Account, in the top nav and the bottom bar (`#bnav-rsec`), for every
  signed-in account (`_rsecOn`, painted by `_rsecNavPaint` from `_commNavPaint`). `renderRsec` draws the title, the switch
  Races | Leaderboards (`.rsec-sw`, `_rsecSet`, `S._rsecPart` 'races' | 'board') and `#rsec-host`. **Races** is rider-results.js
  `_rsfRaces(host)` (`_rsrLoad`, `_rsrPaint`, `_rsrQ`): `results_list(p_id, p_token, p_limit: 100)`, "Your result" (`.rsr-tag`)
  on cards with `mine`, a search by title or event (`#rsr-q`; only `#rsr-list` redraws); a post opens the page over the screen
  as before (`_rsbGo` is always `only` now: Back closes it onto whatever opened it; `_rsfPage` with no post goes to Races).
  `results_list` / `result_get` answering `signin` show `_rsfSignHtml` (Sign in -> `_rslDeps.signin`). **Account > Results is
  My results** (`_ACC_PG_T` 'rslMine'; `_rslAccOpen` loads rider-results.js and distance-board.js, then `_rsmAcc(#rsl-acc)`
  draws in the account page, not over it): the year (`_rsmYearHtml`: races finished this year from my_results, km from the
  `year` place, the best overall place this year; only the numbers it has), personal bests, the places (`_rsmPlaces`:
  `my_board_places(p_id, p_token)`; `_rsmPlacesHtml`, each opens Results › Leaderboards on its board through
  `_rslDeps.board`), their results newest first (no "of N" any more) and Is this you? (`_rsmFind` -> Races). The pop-up's
  and the Community card's All results open Races (`_rslDeps.races`). Community's Leaderboard part is a card in Challenges
  (member-hub.js `lbAll` / `lbGo`; `HUB_SECS` back to three). The bar: five buttons on a phone are a flex row sized to their
  words (`.bnav-5`, 10px labels; under 400 px the capsule's edges shrink), with Reserve and Bookings in `bnavResv5` /
  `bnavBook5` (shorter in French and Tagalog); the gliding pill follows the picked button's box (`_bnavPill` /
  `_bnavPillSet`, `--pl` / `--pw`, a ResizeObserver). New keys tabResults, rsecRaces, rsecBoards, rslMine, bnavResv5,
  bnavBook5 (rslTitle went). Specs: race-results, distance-leaderboards, member-hub.
- **No head counts on the results board (2026-12-08; the user: "the full race board still shows finisher counts and
  "place of N"", the owner's rule: customers never see head counts).** The board riders see (`rider-results.js`, also what
  staff open as "the board as riders see it") shows no count of people anywhere: no "N finishers" / "N teams" line (the
  `.rsb-count` paragraph is gone), no Finishers / Teams card (nor its women / men split) and no Nationalities card in the
  contest in numbers (Fastest, Average and each leg's fastest stay), no "(n)" after an age group or a nationality in the
  filters, no "/N" after a place (overall, gender, age group, a leg's, a lap's), no "Top N%", and the staff-linked pop-up
  says the place alone. A plain place stays. The stats (`st.n`, `st.g`, `st.ag[..].n`, `st.nat`) are still counted for the
  average, the gaps and the filters' lists, never drawn. Keys finishers, teams, teamsN, finN, top, nats went. Staff
  screens (People > Results, staff-results.js) keep their counts. The website's board mirrors it.
