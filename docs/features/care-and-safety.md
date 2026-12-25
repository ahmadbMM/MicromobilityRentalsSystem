# Care and safety

## Help and Help on the ride (2026-11-16, no migration)
The user picked two of the booking app's new-section ideas ("do 1 5"). Spec: `tests/rider-help.spec.ts`
(`@customer:bookings`, `@customer:account`, `@staff:messages`).
- **Help on the ride** (`_rhRows`, `_rhHtml`, `_rhOpen`, `_rhWaHref`, `RH_MSG`, `RH_BIZ` in app.src.html). A booking that
  holds a place (waiting, active, done; never waitlist, cancelled or a blood donation) has "Need help?" on its ticket
  (above the bike report's button, not on `opts.card`) from an hour before the session's first time (the gathering, else
  the start) until 3 hours after `_brpEnd`. Its pop-up is **drawn by the page, not a lazy file**, so it opens with no
  signal; it reuses the bike report's styles (`:is(#brp-modal,#rh-modal)`). What is wrong as radios (no bike choice when
  `_needsBike` is false), WhatsApp us (wa.me on the business line 966566668818, a message naming the choice, the account,
  the session and, once `getCurrentPosition` answers, `My location: https://maps.google.com/?q=lat,lng`; Arabic on an
  Arabic page, English on every other, since the team reads those two), Call us, Ambulance 997, Close. **Nothing is stored
  or sent by the app**: the location only goes into the message the rider chooses to send, so the Privacy Notice has no
  row for it. The ride lead (a rider staff marked) is never offered as a contact: members see nothing of each other.
- **Account > Help** (`ACC_PAGES` `help`, `/account/help`, the row above Tech support; `rider-help.js`, `RH_V`, fetched by
  `_rhPageOpen`, hand-written with its words in ten languages like the other lazy rider modules). Answers: site_content
  `help.topics.rides` (a list of `{q:{en,ar},a:{en,ar}}`), the website's Help > "Rides & bookings" tab that staff edit in
  Website > Help; English and Arabic as staff wrote them, any other language this file's translation of an answer left as
  shipped (matched on the shipped English), else staff's English. With nothing saved, `RH_QA`, which must stay
  identical to the website's defaults in apps/web/src/content/pages/help.ts. No refund or age answers: neither is
  settled for every experience. A message goes through `site_message_send` (kind `help`, topic `app`, the account's
  name, a mobile in the function's shape (a stored `05xxxxxxxx` is sent as `+9665…`) and/or the email, `customer_id` +
  token), shown to staff in Messages as "Booking app" (`SM_HELP_TOPIC` also names the website tab `rides`). The page then
  shows the reference (`M-0042`) in place of the form, no toast; what is typed survives `renderAccount` (`S._rhM.text`).
- Customer budget 364 -> 366 for the inline pop-up (see `scripts/split-staff.mjs`).

## Last feedback at check-in and Book next week (2026-11-18, no migration)

The user picked items 3 and 4 of the proposed Bookings features. Spec: `tests/bk-feedback-rebook.spec.ts` (`@staff:bookings`).
All the code is in the **desk part**; the core holds only two built-name calls (`_s10W('_lfb'+'Box', e)` in both check-in
drawers, `_s10W('_bnw'+'Item', e)` in `_entryActions0` and the party row's and card's menus), `RS_ITEM._bnwOpen` and the walk-in form's next-week mode. `_sntLoad`
names `_lfbBox` and `_bnwItem` so they ride in the desk part. Words: `lfb*`, `bnw*`, `ckAutoRebook`.
- **Last ride in the check-in drawer** (`_lfbBox`, on its own line under `_hBadge` in `renderCheckinModal` and `_ciSatRender`):
  the rider's last rated earlier ride (date; its session's name when its kind differs from tonight's), the bike and headline
  scores out of 10 (`rating_bike`, `rating_exp`; the headline is Service on a rental since 2026-11-03, else Experience), the
  rating tags (`rateTag*`), the reasons given for low scores (`rating_detail.why`, labelled by `_rgLabel`), the comment
  (`feedback`), and the incidents of that ride plus the account's latest incident on an earlier booking when it is more recent
  (`_incLi`). Drawn only when there is something to act on: a comment, a reason, a tag, a score under 10 or an incident;
  otherwise nothing. Calm (the drawer's note look, `.lfb`) unless a score is 3 or under (`LFB_LOW`) or there is an incident
  (`.lfb-bad`). Ratings come from the bookings the device holds (`_ahByCust`: the year, `select('*')`); incidents from the
  account's one read `_incNeed('customer_id', cid)` (once a page; its landing repaints the roster and so the drawer). A
  rating is the account's (a party rates once, on its first rider), so it shows only on the account's own rider (the night's
  row in the account's name, else the account's first row there); an incident only on the rider it names (`rider_name`).
  A booking with no account shows nothing (the first-timer and milestone marks need an account too).
- **Book next week** (`_bnwNextOf`, `_bnwFor`, `_bnwItem`, `_bnwOpen`): the next session of the booking's kind (`_rideKind`)
  after its night is the first one not deleted, called off (`cancelled_at`) or a draft, dated after the night and today or
  later; it counts only when it is `open`, within 14 days of the night, and one the walk-in form takes (`!_noWalkin`, an
  approval ride for admins only). A one-off named event (`BNW_ONE`: event, snd96, runher, vlap, arena, defe5k, blood) has no
  next. So Saturday rides, swims and races have no tile: the desk form does not take them. The ⋯ menu tile (Booking group,
  "Book next week · <date>") shows on waiting, on-bike and done bookings with an account whose account holds no live booking
  on that session, for accounts that change Bookings, and on a folded party's row and card menus (for its holder, `primary`). It opens the **walk-in form** (the account window's New booking path:
  per-type caps with Add anyway through `_qIns`, fares and free rides, `_applyDefaultPay`, the Run's age, the outbox) with
  `S._wiBnw` = the session: the form is titled Book next week, has no Payment and no Check in, and its one button is
  Book (n). Prefilled: the session, the account linked (`S._wiCustId`, its phone and height as `S._wiAuto`), the party's
  riders tonight (waiting, on a bike or done; a member whose own account already holds the next session left out), each
  with tonight's height and the type they rode (`resolvedType`); a type the next session does not offer becomes Any, as the
  booking editor's move does. Nothing else is carried (no code, no on the house, no price). The log says "Book next week:
  #n Name +k".
- **First-timers** (`_n6cFtOpen`): above the existing follow-up list, "Tonight's first-timers (N)" (`_bnwFts`: the night on
  show, else today's nights; `_n6cIsFirst`; one row per account) with "Booked again · <date>" when the account holds a later
  live booking of any kind (`_bnwLater`), else Book next week when there is a next session.
- **Close-night list** (`_ckAuto`, key `Rebook`, last of the automatic items): "First-timers asked about next week", only
  when tonight has first-timers who rode (on a bike or done) and the night has a next session. Done when each holds a later
  booking; otherwise it lists those who do not, each with Book next week (closes the sheet, opens the form), and one staff
  tick, Mark as asked (`session_checks` item `rebook`, `_ckTick`), passes it as Leave owing does. The list's warning, Close out
  anyway and the Settings switch are unchanged.

## Testimonials (2026-11-18, migration 20261119120000)
The user: "Create a testimonials page but don't make it visible, People write their testimonials on our services & community
rides. Then we publish them in a testimonials page." The website (mm-platform) shows them at micromobility.sa/testimonials.
- **One switch**, site_content `testimonials.on` (`TST_KEY`; anything but `true` is off; admins write it). The booking app
  reads it in the boot's business-settings read (`_bizPubBoot`: `.in('key',['biz.public',TST_KEY])`, cached in `cq_biz_pub`
  as `t`), so it costs no request of its own: `S._tstOn`, `_tstOnSet`. On, it shows the Account row, the step after a
  high rating and the one-time ask; off, none of them. The page itself works by its address whatever it says.
- **The rider's page**: Account > Write a testimonial, `/account/testimonial` (`ACC_PAGES` 'testimonial', row in the
  Activity group, shown by `_accRowsPaint` only while on). Signed out, the address is parked like any account page. Its
  code and words (ten languages) are `rider-testimonial.js`, fetched when first needed (`_tstLoad`, stamped `TST_V`;
  what it takes from the page is `window._tstDeps`): about pills, five drawn stars, 20-800 characters with a counter, an
  optional photo made small on the phone (`_tstFitImg`: 1200 px, JPEG, under 600,000 bytes), the names exactly as
  `testimonial_mine` gives them (`names.full`/`short`, each once) or Anonymous, the "Rider since" line beside a name, the
  required tick (`_tickHtml`), Send (`testimonial_send`, source `app`); under it the rider's own with Waiting for review /
  Published / Not published (rejected and hidden alike) and Delete on a second tap. Every refusal code has its words
  (`TST_ERR`). The file's function names must not repeat the page's (`_tstRateFor` is the page's; the file's is `_tstRateNew`).
- **After a rating of 9 or 10** (the main score: overall on a Saturday, service otherwise), switch on: `submitRating`
  asks `_tstRateFor` beside `_rgFinFor`; when it answers, the same `#rate-modal` draws the step (`S._rg.tm`,
  `window._tstRateHtml`): about from the booking as the database's `_tm_about` reads it (`_tstAboutOf`), stars = score
  halved and rounded, the words from the comment; Send (source `rating`, `p_entry` = the booking) or Not now / Escape,
  then the rating's own last screen as before (`_tstRateDone`). No step for a booking already shared or with three waiting.
- **The old comment's ask**: `_forceRatingPrompt` calls `_tstAskCheck` when nothing else waits; it asks only with the switch
  on, data loaded, no forced pop-up open (`_tstAskFree`), at most once a day per device and account (once a week after
  "none due"; `cq_tst_ask_<id>`), and the file's `_tstAskRun` reads `testimonial_mine.ask`. The pop-up (`#tst-ask`,
  `S._tma`, counted by `_fixOpenSync` and holding `_forceRatingPrompt` back) has Publish it / No thanks
  (`testimonial_old_answer`) and no close; an answer ends it for good on the device too.
- **Staff**: section Testimonials (`testimonials`, `/testimonials`, under People on the rail after Ask, the part
  `staff-parts/testimonials.js`, `renderTestimonials`); derived from People in `_modIds` and `_MOD_PARENT` (the database
  checks `_staff_mod('community')`; staff_set_access never hears of it). The rail's number: `_tsmCount`
  (`staff_testimonials('pending')`, a `STAFF_ENTRY`, every five minutes through `_secPolls`). Waiting / Published / Not
  published / All, search, Filters (about, source, stars; Advanced: photo, featured; order), rows with the account, how the
  name shows, source, ride, consent, review, the photo read only when opened (`staff_testimonial_photo`); Publish, Reject
  (second tap, note), Hide, Back to waiting, Feature (FEATURE_LIMIT said at 12), Move up/down among the published
  (`staff_testimonial_order`, the whole order), Remove photo and Delete (second taps), each logged (status changes with an
  Undo). Add testimonial (`staff_testimonial_add`): an account or a typed name, the name mode, words, stars (optional),
  about, where they agreed (required), photo, Publish now. On top: the published average and count, the old comments'
  yes/no, the switch (admins; a question naming what turns on, then the site_content write with `pushUndo`) and a link to
  the public page. `staff_testimonials`, `staff_testimonial_photo` and `testimonial_mine` are in `_READ_RPC`.
- **Trap: staff keys starting with `t`.** The analytics and store parts build keys from the prefix `'t'+…`, so
  `partLangKeys` sees two parts "naming" every key that starts with t and keeps it in the desk core. The section's keys
  are `qt*` for that reason (the rider's row title is `tstRow`, customer-side).
- Privacy Notice: a testimonials row, a consent line and a retention line (en and ar); `PRIVACY_VERSION` stays 2026-11-18
  and `PRIVACY_ASK_FROM` is unchanged (no re-ask). Tests: `tests/testimonials.spec.ts`.

## Safety feedback (2026-11-21, migration 20261121400000)
The user: "i dont want it to be an incident report but more of a way we can gather info and feedback on how we can make our
services better and safer and more responsive". The picks: riders only, from their own booking; every past ride or session
for 7 days after it ends; the account holder picks which rider on the booking (themselves or anyone they booked for);
always named; staff see a list with a status and trends; a staff alert only for a crash or an injury; no email or SMS.
- **Stored:** `safety_feedback` (one row per booking entry, `unique(entry_id)`; RLS on, nobody reads or writes it directly):
  `kind` (none, near_miss, unsafe, fall, crash, injury), `injury_parts[]` and `injury_severity` (minor, first_aid, clinic,
  hospital; only with a fall, crash or injury, severity required with an injury), `briefing` / `helmet_ok` / `bike_ok` /
  `ready`, `causes[]` and `prevent` (not with "nothing happened"), `rate_speed` / `rate_care` / `rate_first_aid` (1-5, null =
  not needed or not answered), `resp_comment`, `ideas`, `consent_at`, and staff's `status` (new, followed, closed),
  `staff_note`, `staff_reply` (`replied_at`), `handled_by` / `handled_at`. Kept 3 years (pg_cron `mm-safety-feedback-purge`),
  as the Privacy Notice says: keep the two together.
- **Riders** (token-checked): `safety_mine(p_id, p_token)` = `{ok, now, items, entries}`: `items` the account's own (id,
  entry_id, session_id, rider_name, kind, status, staff_reply, replied_at, created_at, date, title, title_ar; never the
  answers), `entries` the booking entries it can still be sent about (entry_id, session_id, name, date, title, title_ar,
  ended_at, until): status waiting/active/done, the session's window ended (`_sfy_end`: an end before its start is the next
  day) and less than 7 days ago, none sent. `safety_send(p_id, p_token, p_entry, p_data jsonb)` refuses `signin`,
  `consent`, `invalid`, `kind`, `severity`, `entry`, `early`, `late`, `dup`; answers that do not belong with the kind are
  dropped, not refused. `safety_mine` and `staff_safety_list` are STABLE and in `_READ_RPC`.
- **The rider's page** (`rider-safety.js`, fetched when first needed, `SFY_V`; names `_sfr*`, the page's own are `_sfy*`):
  Account > Safety feedback, `/account/safety` (`ACC_PAGES` 'safety', no row on the menu). `?b=<entry>` on an arrival
  names the booking (`_readSfyEntry`, then it comes off the address): **the website links here, keep the address**. In
  the app the past booking's button (`_sfyBtn`, in `renderBookingTicket`'s past actions beside Rate) calls `_sfyGo(id)`.
  The button shows while `safety_mine.entries` names one of the card's entries (before its answer, by `_sessEnded` and
  the date); once sent it reads "Safety feedback: Received / Followed up / Closed" and opens what was sent with the
  team's reply. `_sfyMineGet` is the one read for the card and the page (`S._sfyM`): from My bookings at most once in
  five minutes and only with a past booking from the last 60 days (`_sfyCheck`), from the page once a minute; the past
  stack is drawn again when the answer changes its buttons (`_sfyCards`). The form wears the testimonial form's classes
  (`tst-pill`, `tst-sb`, `tst-ta`, `tst-err`, `tst-item`); a pill redraws the page and gives the focus back by `data-fk`.
  Every refusal has its words (`SFR_ERR`). A database without the functions (PGRST202) hides the button for the page life.
- **Staff**: section Safety feedback (`safety`, `/safety`, in Today after Lockers on the rail, the part
  `staff-parts/safety.js`, `renderSafety`, names `_sfs*`, keys `sfs*`). The Bookings right in the database
  (`_staff_mod('queue')` to read, with edit to write), so it is derived from Bookings in `_modIds` and `_MOD_PARENT` and
  `staff_set_access` never hears of it; on the manager's and owner's `ROLE_TABS`, not the front desk's. New / Followed up /
  Closed / All, search, Filters (what happened, cause, how serious; Advanced: session, from, to). Rows: what happened, how
  serious, the status, the rider, the account (opens `openAccountHistory`), the session and its place, where they were
  hurt, the before-the-ride answers, the causes and the texts, the three ratings drawn as stars. Mark followed up, Close,
  Back to new (each with an Undo), Note and reply (`staff_safety_set(p_id, p_status, p_note, p_reply)`: null keeps, ''
  clears; the reply shows on the rider's booking), each logged. On top, the trends over every one inside the Filters'
  dates: what happened (crash and injury in red), the four causes most named, the three average ratings and the sessions
  and places reported twice or more (a session's line filters to it). The rail's number is the new ones (`_sfsCount`,
  `staff_safety_list('new')`, a `STAFF_ENTRY`, every five minutes through `_secPolls`). **The bell** (`NT_KINDS_OFF`
  'sfy', its Settings switch in the Desk group) lists the NEW crash and injury ones only (`S._sfsUrg`); the other kinds
  arrive quietly. `tests/safety-feedback.spec.ts` (`@customer:account`, `@staff:safety`, `@build`).
- Privacy Notice: a Safety feedback row (what, optional with the tick, health information for an injury, staff only), a
  legal-basis line (explicit consent with the tick) and a retention line (3 years), English and Arabic; `PRIVACY_VERSION`
  2026-11-21, `PRIVACY_ASK_FROM` unchanged (nobody asked again). The website's copy must be synced from it (see the Chat
  section's note on the three syncs).

## Low rating on the last ride: the roster's mark (2026-12-01, no migration)
The user: "in jcc bookings i want you to put an indicator to show that this customer have rated us a low rating the last
time he came". From the customer experience study of that day (`research_notes/Customer experience study 2026-12-01/`,
kept out of git): a rider who rated 6 or under rated low again 5 times in 18, against 15 in 1,187 after a 9 or 10.
- **The mark** (`_lrOf`, `_lrChip`, `_lrChipG` for a folded party; core, beside `_n6cFirstChip` on the row, the open party's
  rows, the cards): on a circuit ride (`_rideKind` `jcc`) a rider waiting, on the waitlist or riding carries
  `Last ride N/10` in red when the account's latest earlier rated ride (any kind, the one `_lfbBox` reads) scored `LR_LOW`
  (6) or under on the bell's score (`_rgLowest`: the lower of service and bike on a session, else the headline score; a
  quick score with no detail counts). It sits on the account's own rider still to ride (the row in the account's name,
  else the first), never on a guest, a walk-in, a Saturday or any other kind of ride. A better rating on a later ride
  takes it away; so does tonight's ride ending. Worked out once per `S.queue` array and account-night (`_lrC`).
- **Tapped** (`_lrOpen`, through `_s10W` so it rides in the desk part with `_lfbBox`): the centred pop-up `.lr-pop` with
  the ride, when it was rated, each score (6 or under in red), the reason under it, older tags, the comment. Read-only.
- **The Status filter** `lowrate` ("Low rating on the last ride", `lrTip`) lists them; offered on a circuit ride only.
- Budgets staff 1326 -> 1328, core 368 -> 369 (`scripts/split-staff.mjs`). `tests/low-rating-last-ride.spec.ts`.

## Care: low ratings become cases (2026-12-03, migration 20261203160000)
- **What** (the user's customer experience study picks, S01-S12 staff, Q01-Q14 owner answers): a rating whose lowest score
  (`_care_lowest`, as `_rgLowest`) is at or under Settings' `care_low` (6) opens a `care_cases` row on the server (trigger
  `_care_on_rating`, one per booking; a re-rate updates it). Due in 24 hours; `contact_way` call for 1-4, WhatsApp for 5-6,
  `manager_call` and `escalated` when the customer's previous rated ride was low too (S05). `unclear` (S11): every reason under
  3 letters or only digits, or `rating_detail.secs` < 8 - a tag only, nothing is left out of any average or mark.
- **Other sources**: `public_feedback_send` (website /feedback, W03: 'ok' | 'limit' | 'bad', 3 a phone a day, 30 a day),
  `staff_care_open` ('manual' / 'first_timer'). Customer matched by the last 9 digits of the phone when exactly one has it.
- **rating_detail** keeps `causes` (bike_fault, size, not_booked, seat, waiting, staff, other), `got_booked`, `secs`, `lang`
  (`customer_booking_update` patched by anchor; its line carries "(20261203160000)").
- **S08**: a low bike score with the rider's cause `bike_fault` files a `bike_reports` row (fault 'other', note "Rating: ...")
  and stamps `bikes.check_due_at/_why/_case`; the bike's last two rated rides both low on the bike set `bikes.off_floor_at/_why`
  and status `maintenance` (only from available or check). `staff_bike_check_clear(p_bike)` (Workshop change) clears both and
  puts a bike Care took off the floor back to available. The new bikes columns are granted like every bikes column.
- **Holds: removed 2026-12-20** (migration 20261220150000; the user: "remove the system that automatically holds and reserves
  bikes without the staff doing so"). The trigger `_care_on_insert` (S12 armed case, A05 first-timer's second ride) is dropped,
  live marks were cleared and `care_cases.hold_armed` is all false. No bike is held unless staff hold it (Reserve bike, To be
  reserved, Set aside). Do not bring back any automatic `to_reserve`. `care_hold_case` / `xp_second_hold` stay as history only.
- **A01**: a booking turning done with no rating writes one Updates row (push_outbox tag `care-rate-<session>`, key `carerate`
  or `carerate_s`, url `/my-bookings?rate=<entry>`). **A04**: a reply saved by staff writes a `carereply` row (body = reply).
  `customer_care_mine(p_id, p_token)` answers a plain array: reply, an unkept promise, an unused code (`remedy_code`).
- **Make it right** (`staff_care_remedy`, Care or Bookings change; 'free' needs role admin or manager): half / free = a one-use
  CR + 6 code for the account, 60 days; every one writes staff_actions (kind care_remedy) and customer_activity; admins' bell
  `care_remedy` (NT_KINDS_OFF) lists the last 7 days (Q06).
- **Settings** (staff_options biz, `_bizSave`; Care > Settings, admins): `care_low`, `care_owner` / `care_owner_name`,
  `google_review_url` (seeded with the Jeddah Corniche Circuit pin, https://maps.app.goo.gl/zJLjmiaJgfJDKQwY7), `score_public` (W04, `public_rider_score`). care_low,
  google_review_url and score_public are in biz.public (staff_set_biz pub_keys, BIZ_PUB_KEYS).
- **Staff section** `care` (`/care`, Today after Safety feedback, part `staff-parts/care.js`, `renderCare`; ROLE_TABS manager
  and owner; `_staff_role_mods` admin/manager/owner; `staff_set_access` knows it). Tabs: Cases (New/Contacted/Resolved/All,
  overdue first in red, Filters), First-timers and Weekly review (drawn by `_sftRender(host)` / `_cxReviewRender(host)`, named
  by text through globalThis; "Coming soon" until they exist), Feedback QR (https://micromobility.sa/feedback, printable),
  Settings. Case pop-up `_crOpen` (centred): Call / WhatsApp (both always; the lead one by Q04), the recovery message
  `care_sorry` (TPL group `tplgCare`, built-in words `CR_MSG` in 11 languages, the rider's language from `lang_pref`, a picker
  beside it; the link carries `data-wa-t`, so `_waTap` logs it; tapping marks Contacted), status, cause, owner, note, promise,
  reply, Make it right on a second tap (`S._crArm`). Names `_cr*` / `CR_*` / `.cr-*` (NOT `_crw*`, Tonight's crew, nor `_crErr`,
  the cancel reasons).
- **Core**: `_crCount` (entry point, `_secPolls`, 3 minutes): `staff_care_cases` of 30 days (Care view) and `staff_care_marks`
  (Bookings). The bell's `lowrate` kind is Care's now (`_crBell`, section care): one line per New case, one per overdue case.
  Dashboard "Waiting on the office" tile `dnaCare`.
- **Roster** (`_lrOf`, Q07-Q09): circuit AND Petromin; the line is `_crLow()`; no mark 90 days after the rating, nor once the
  case was ticked Looked after before tonight (ticked tonight: a green "Looked after" chip). `_crHeldChip`: "Held: <type> <size>"
  on a booking with care_hold_case or xp_second_hold. The check-in drawers draw `_crCiBox` (desk part, via `_s10W`): the promise
  with "Promise kept" and "Looked after" ticks (`staff_care_set` lets Bookings change rights set those two only).
- Tests: `tests/care.spec.ts`. SQL tested on a local Postgres 17 with stubs, applied twice.

## Care lists and numbers (2026-12-03)
The customer experience study's S06-S10 (builder B of the Care build; the tables and RPCs are migration
20261203160000_care.sql, see "Care: low ratings become cases"). Shared helpers (core): `CX_CAUSES` (the seven cause keys,
labels `cxc*`), `_cxLow()` (biz `care_low`, 6), `_cxMon`/`_cxAdd` (ISO weeks, Monday), `_cxList` (rows of a care RPC: an
array, or `{fn: value}` per row), `_cxRead(k, fn, args, paint)` (one read at a time into `S[k] = {rows, err, at}`),
`_cxCaseWk`/`_cxCaseCz` (a case's week, and its causes: the rider's and staff's one, each once, as `staff_cx_numbers`).
- Staff part **cx** (`scripts/split-staff.mjs`): entries `_sftRender`, `_cxReviewRender`, `_nrcMount`, `_nrcBell`.
- **S06 Silent first-timers** `_sftRender(host)` (the Care section's First-timers tab calls it with its body element):
  accounts whose FIRST finished ride (any kind) was 3 to 10 days ago, with no rating on any ride, nothing booked since,
  and not seen since that ride. Last-seen signal: `customer_seen.seen_at` through `staff_last_seen` (S._lsMap; People's
  `_lsEnsure` when its part is here, else one paged read of our own, `_sftSeen`); a database without it leaves the rating
  and the booking to decide (after 8 s). Each row: language picker (`_remLangOf`, by nationality), WhatsApp with template
  `care_ask` (TPL group `tplgCx`; built-in text in 11 languages `CX_ASK_MSG`, reached from `_tplBuiltIn` by name; logged
  via `data-wa-t`), Save answer (centred pop-up): a staff note `staff_comments` kind `customer`, and with "A complaint"
  ticked `staff_care_open(p_customer, p_entry, 'first_timer', p_note)`. A note written since the ride reads Answered.
- **S07 Night report card** `_nrcCard(s)`: hosts `[data-nrc=<session id>]` in Sessions' detail and in the close-out's
  summary (`_eonOpen`), filled by `_nrcMount()`. From the device's bookings: share of 9 and 10 (headline `rating_exp`),
  lows (`_rgLowest` <= care_low) and their `rating_detail.causes`, no-shows, median minutes check-in -> `handed_at`, types
  that ran out (closed on the night, or every in-service bike of a type out at once). Far from normal (`_nrcFar`): low
  share or no-show share over twice the median of the kind's last 8 nights (3 nights at least, 2 or more of them): red,
  and bell kind `nrc` (admins with Sessions, last 3 days; `NT_KINDS` switch `ntkNrc`). The bell calls `_nrcBell` only once
  the part is here (`_stubP` check): its stand-in would add the line after the bell was drawn and repaint under a person
  typing (ui30-chat-bell's "/" spec caught it).
- **S08 Workshop "Check before next ride"** (workshop part): pill `data-ws-filter="check"` beside Bike reports; one read a
  minute of `bikes` `check_due_at, check_due_why, off_floor_at, off_floor_why` (`_cxkLoad`; a database without the
  columns: no pill); each bike with why and its open `Rating: ` bike reports (rider, date, bike score, words). Checked
  (`_editOk('workshop')`): `staff_bike_check_clear(p_bike)`, then those reports resolved, the bike's status read again.
- **S09 Analytics > Customer experience** (`anView 'cx'`, `/analytics/cx`, admins or `care` access): `staff_cx_numbers`
  for the last 12 weeks: tiles (rated %, 9-10 %, low %, first-timers back %, median hours to contact, closed, repeat low,
  top causes) with change on last week and a bar a week, a week table, and every make-it-right given (`staff_care_cases`
  with `remedy`: date, rider, kind, code, by).
- **S10 Weekly review** `_cxReviewRender(host)` (the Care section's Weekly review tab): week picker (not past this week),
  causes ranked with this week, the week before and the change; "What we changed" (`staff_care_changes()`, filtered by
  `week`) and Add (`staff_care_change_add(p_week, p_text)`, `_editOk('care')`).
- Spec: tests/care-lists.spec.ts (draws the two tabs into a host of its own).
