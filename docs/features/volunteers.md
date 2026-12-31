# Volunteers

## Volunteers and their portal (2026-11-05, migration 20261105120000)

Volunteers use their customer accounts on a portal of their own, `volunteer.micromobility.sa` (mm-platform `apps/volunteers`, the Vendors pattern: a Worker, a static client, the token in an HttpOnly host-only cookie, an allowlist of RPCs; it deploys when the repo variable `MM_VOLUNTEERS` is `on`). Anyone with an account can register interest; staff accept one at a time or everyone at once, or tick "accept automatically" on a volunteer. An opportunity is a session whose volunteer switch is on. Staff run it from the section `volunteers` at `/volunteers` (Shifts), `/volunteers/applications`, `/volunteers/people`, `/volunteers/opportunities`, `/volunteers/hours`, `/volunteers/activity`, `/volunteers/settings` (part `staff-parts/volunteers.js`); `/volunteers/interested`, the page that joined Shifts on 2026-11-09, opens Shifts.
- **Who can do what is in the database, never only the page.** A volunteer has no Auth user, so `is_staff()` is false and only the `volunteer_*` SECURITY DEFINER functions reach anything. Every working call passes `_vol_gate` (token, active volunteer, agreement accepted, accepted on this session, the session's window and cut-off, and the capability `caps`). Refusals are `VOL_*` codes, and the portal has words for each. `_vol_desk_reason` sends anything about money (add-ons count, and the reason reads only `desk`, never that money is due), bikes, approval, sharing, waivers or the waitlist back to the desk, `VOL_OWN_BOOKING` refuses their own booking, and every search and mark goes in `volunteer_log`. A volunteer can undo only their own latest mark: the log keeps the mark's stamp (`mark_at`) and the status it replaced (`prev_status`), and once the desk has given a bike the undo is the desk's. Withdrawing cannot wipe a decline or a no-show. They see a name, a booking number and a check-in state, never contact details or payments.
- **The cut-off**: `volunteer_sessions.closes_at` is required once a session is switched on. After it, volunteers cannot register or work on that session. `enabled` defaults to false, so nothing appears on the portal until staff switch it on. A blank `opens_at` means midnight of the session's day in Saudi time (`_vol_starts`), so accepting someone early does not open the session early.
- **Hours**: `customers.volunteer_hours` is a sum the trigger `volunteer_hours_sum` keeps from the ledger `volunteer_hours`; never write it directly. A void is a mark on the ledger row, and a session gives each person one award. Merging accounts moves hours, shifts and the volunteer row, and unmerging moves them back through the merge's record.
- **Signing in**: `customer_login` reuses the account's `session_token`, so the portal does not sign the booking app out. Sign-in by Google or Apple goes through the booking app and comes back with a one-time code (`?handoff=volunteer`, `_volHandoff`, `customer_handoff_create`). The website's My Account has the same route (`/api/account/volunteer-portal`).
- **`promote` is off by default**: My Account shows a rider the portal link only when Settings ticks it. Anyone with hours or a volunteer row always sees their own.
- **The panel** (`20261105180000`; the owner, 2026-11-05): an accepted volunteer's work page shows the session's whole booking list, staff style, from `volunteer_list` under `caps.list`. Mobile numbers need `caps.phone` and booking details `caps.details`, both ticked per session, and the privacy notice names them. It is still not staff access: `is_staff()` stays false, and it ends at the cut-off.
- **Moving a session** deletes and re-inserts it, so `staff_move_session` moves the volunteer rows first. Keep that in mind for any new table that hangs off a session.
- **Word keys**: staff keys here start with `zv` or `zf`, not `v`. The desk core has `'v'+Date.now()`, so `langKeyParts` treats the prefix `v` as buildable and every key starting with `v` stays in the core words.
- **The older Volunteer role** above (a staff row, `staff_volunteer_find` and friends) stays only until after the 5 Nov event, then a later migration retires it. Note the new staff functions share the `staff_volunteer_` prefix but are different names.
- Tests: `tests/volunteers.spec.ts` here; `apps/volunteers/test` and `e2e/volunteers` in mm-platform.
- **The section rebuilt (2026-11-09, the owner: "redesign the whole staff Volunteers section"; migration 20261109120000)** in Soft
  Solid on Bookings' patterns: the pages are one segmented row (`_vmTabs`, `VM_TABS`, counts on Shifts and Applications), a
  figures bar whose numbers filter (`_vxFigs`), a toolbar row with search, Select, saved views and `_fPanel` (selecting puts the
  bulk actions in its place: `#vd-sel-bar`, `#vm-sel-bar`, `#va-sel-bar`), and table cards whose rows are subgrids of one grid
  (`.vx-tbl`, `.vx-row` / `.vd-row`) with a 3px state edge, a pill, one action and the shared ⋯ menu (`_rowMenu`; specs open
  `.rq-more`, then the `menuitem`). CSS: "VOLUNTEERS, REBUILT" in styles.css (`--vx-*` tokens, dark and booth values).
  **Shifts** leads with the offers waiting for an answer (`_vdPendHtml`, Accept all; the picker and `_vdOtherPend` name other
  opportunities that have some), then the team: the lead (`_vdLead` -> `staff_volunteer_lead`, one per opportunity, the
  two-tone `_vxLeadIc`, kept in the part because `_ART` rides on every customer's page), "by the lead" on times
  (`clock_in_by` / `clock_out_by`), Undo for 10 s on the row after a check-in or check-out made here (`_vdRuMark`), and what
  the event gave once hours are given (`_n6vRwChips`: the VL- code from `promo_codes.volunteer_session_id` with used or its
  last day, the certificate's serial from `volunteer_certs`; read with the section, `W.codes` / `W.certs`, and again for the
  session after an award or a cancel, `_n6vRwRead`). Status `ended` is "Ended without an answer", under Not coming.
  **Applications** (`_vaHtml`): `status = 'applied'` with `profile_at` (a row without one is listed after, "no profile yet");
  Approve, Approve and trust (`p_auto_accept`), Decline (`removed`), and many at once. **People** shows the profile, events
  worked (`_vmEventsN`) and the hours level; a person's window lists their rewards (`_vmRwPerson`). **Hours and rewards** adds
  a Rewards view (`_vmRwHtml`: every VL- code and certificate, print and withdraw). **Activity** names `team`, `lead_*` (the
  teammate, by the shift in `entry_id`), `staff_lead`, `reward`, `ended` ("automatically" for actor `auto`). Spec:
  `tests/volunteers-rework.spec.ts`.
- **The staff review's second part (2026-11-06, migration 20261107131000, functions `_n6w*`)**: Message team (WhatsApp one by one, `volunteer_shifts.reminded_at` through `staff_volunteer_reminded`, else kept on the device; there is no server push sender, so no automatic reminder), Invite (`volunteers.days`, weekday 0 = Sunday), the Applied pill, `volunteers.skills` / `whatsapp` (the portal's "Become a volunteer", `volunteer_apply`; `_vmWa` prefers that number), `briefed_at` (portal tick `volunteer_brief_ack`; a trigger clears it when the briefing changes), certificates in `volunteer_certs` (serial MMV-YYYY-NNNNN, a 12-character code; `volunteer_cert_check` is the one call the portal answers signed out, at `#check/<code>`), the bulk calls `staff_volunteer_shift_times_many` / `staff_volunteer_hours_add_many` (each row through the one-person function), a check-in or check-out that the network lost goes to the desk outbox as kind `vtimes` (bid `vol:<session>:<customer>`, not a booking: `_dqRun` does not re-read it as one), the Shifts view and roster filters in `ST_KEYS.volunteers` / `SV_SECS.volunteers` (`S.vdv`, `S.vmf` = the roster's `W.f`), and the Analytics view `volunteers` (`_n6wAnPaint`, its own narrow reads). Specs: `tests/volunteers-review2.spec.ts`.
- **The volunteer report builder (2026-11-12, the user: "create me a report builder for volunteers in the volunteering sessions"; `_vbOpen`, in the part, in #print-opts-modal)**: Report builder on Shifts (the opportunity on screen), on Opportunities (the ones in its view, `_vbOpenView`) and in an opportunity's ⋯ menu. Staff tick one opportunity or several (not kept), start from a set (`VB_SETS`: team list, sign-in sheet with a Signature column, contacts, hours and rewards, T-shirts, profiles, feedback), pick 47 columns and six sections (summary, Each opportunity, Each role with `role_needs`, T-shirt sizes, Feedback, the list), 14 filters, 16 sorts and 8 groupings (by opportunity by default); kept per device (`cq_vol_rep_opts`). The summary, Each opportunity and Each role count every status the other filters keep (`_vbOk(r,o,true)`), the rest follow Status too. Shifts, hours, VL- codes, certificates, feedback and accounts (both emergency contacts) are read fresh at each tap (`_vbLoad`; the stub ignores `.in()`, so it filters by session itself). PDF `printVolReport`, Excel `exportVolXlsx` through `_vrbXlsx`, which now sits in the desk core because the vlap part and this one both call it. Keys `zb*`. Spec: `tests/volunteer-report.spec.ts`.

## The volunteer certificate is one design, in `certificate/` (2026-11-08, migration 20261108220000)

The certificate volunteers are given is drawn in **`certificate/`** and nowhere else: `template.html`,
`certificate.css`, the brand vectors, the slogan's font, `SPEC.md` (the approved design, signed off
2026-11-08) and `reference/` (what it must still look like). `npm run build:cert`, which
`npm run build:html` runs first, writes the two served files - **`certificate.css`** at the root and
**`assets/certificate.html`** - with the vectors and the slogan's font inlined. Both are committed and
CI refuses them stale, like index.html. `certificate/README.md` has the rest; read `SPEC.md` before
moving anything on the page.

- **The booking app and the volunteer portal print the same file.** `_vcPrint` fetches
  `assets/certificate.html`, fills it with a Mustache subset and opens it; mm-platform
  `apps/volunteers` has its own committed copy, which its `npm run sync:cert` takes from here.
  **A change to the design is not live on the portal until that sync is run and deployed there.**
- **No script and no style in the page.** The window runs under this page's policy (the reason
  report.css exists), so the stylesheet is a file, and the name is fitted from the opener once the
  window's fonts are in: `_vcFit`, passed to `_openReport` as its last argument and run by
  `_printWhenReady` just before printing. The same pass sets `--fit`, which scales the sheet on a
  window narrower than the page - a volunteer printing from a phone.
- **What production serves is not quite the file.** Cloudflare Pages adds its Web Analytics beacon
  (a script before `</body>`) to every HTML response, `assets/certificate.html` included, and
  redirects `.html` addresses to the bare name with a 308 (fetch follows it; the `?v=` survives).
  `_vcTemplate` therefore runs the text through `_vcNoScripts` before anything is written, so no
  third-party script loads beside a volunteer's name. Its pattern is built from string pieces on
  purpose: app.src.html's code sits inside a script element, where the tags spelled out would end it.
- **The owner took three things off the signed-off design on 2026-11-08**: the slogan "Power your
  path", the address beside it and the line saying where a code is answered (the whole tagline row),
  and the green tick above the logo. Sacramento went with the slogan, so the page is Space Grotesk
  and IBM Plex Sans Arabic alone. `certificate/reference/` still shows the render as approved;
  `certificate/README.md` says what has gone since, and SPEC.md governs the rest unchanged.
- **A certificate is for a period or for one event** (`volunteer_certs.kind`). A period one puts the
  period where an event's name goes and the issue date as its date; an event one names the session
  and carries the day it was held. Asking twice for the same person and event gives back the one
  they already have rather than a second (`again` in the answer, and a unique index behind it), so
  "make one for the whole team" is safe to press twice. The hours and the check code are second lines under Date and No.
  in the footer: a third meta item of their own pushed text under the corner graphic, which the
  design does not allow. The row's gap is 28px, not the kit's 36px, because the twelve-character
  code under the number left the No. column touching that graphic.
- **The signatory is the design's** - the founder's signature, name and title - so the Volunteers
  settings no longer ask for a signer (`cert_signer` / `cert_title` are gone from the form; an old
  value left in the settings row is simply unread).
- **The wording is a field, said by gender, and stored on the row.** The line above the name, the
  line above the green box and the Arabic thank-you are `{{lead}}`, `{{recognition}}` and
  `{{arabic_line}}`: his / her in English, the male or female form in Arabic, and a wording that
  names neither when the gender is not known. `_vol_cert_words()` in the migration stamps them onto
  `volunteer_certs.words` when a certificate is issued, and that is what a reprint uses - never what
  the app says today. The same three sets are also `VC_WORDS` in app.src.html (it prefills the form
  and prints rows from before the column) and `CERT_WORDS` in the portal;
  `tests/certificate-template.spec.ts` holds the first two together, and the portal's is on you.
- **Staff can write a certificate themselves** (`staff_volunteer_cert_issue_custom`, kind `custom`,
  `_n6wCertCustom`): a typed name, with or without an account - it is the one kind `volunteer_certs`
  allows no `customer_id` on - their own line in the green box, an optional date and hours, and any
  of the three lines rewritten. Started from Volunteers > Write a certificate, or from a person's
  Certificate dialog with their details filled in. Picking a gender refills the two lines that name
  one, unless staff have already written their own. One made for nobody belongs to no person's
  dialog, so the form itself lists those (`_n6wCertListNoAccount`, `customer_id is null`) to print
  again or revoke - that list is the only way back to them.
- **A certificate for a period covers a stretch of days or just one** (the owner, 2026-11-08): the
  "One day" choice asks for one date and sends it as both ends, and `_vcPeriod` then prints that day
  once instead of twice. Both apps have the choice. Hide the From field with `style.display`, not
  the `hidden` attribute - the label rules are the more specific ones and win over it.
- **A gender is asked only when the account has none** (the owner, 2026-11-08). `p_gender` rides
  with every staff issue call and goes on that certificate, never back onto the account.
- **`customers.name_ar`** is the volunteer's name in Arabic, which nothing stored before. They type
  it on the portal (`volunteer_name_ar_save`); a certificate takes a copy when it is made, as it does
  of the name and the gender, so what it says cannot change afterwards. Blank is normal, and the
  design drops the line rather than leaving a gap.
- The founder's e-signature travels inside `assets/certificate.html`, which is public on both
  origins (the owner's call, 2026-11-08). SPEC.md would rather it were not; it is still only to be
  put on certificates MicroMobility issues itself.
- **`certificate/reference/` is generated too**: `npm run build:cert:reference` renders one PNG per
  record in `certificate/sample-data.json` from the built template, through Playwright and the files
  on disk (no server). It also writes `reference/rendered-from.json`, the hashes of the template,
  the stylesheet and the samples; `tests/certificate-template.spec.ts` fails when any of them has
  moved on. So a design change cannot ship with stale pictures - re-render and commit. The hashes
  are checked rather than the pixels because two machines draw the same page differently enough to
  fail a pixel comparison.
- **`certificate/SPEC.md` keeps its signed-off text**, with an **Amendments** section at its foot
  for everything that changed after: the owner's removals, the `MMV-YYYY-NNNNN` serial, the
  gendered recognition line, the three lines being stored fields, and the footer's two extra values.
  Where the two disagree the amendments win. Add to that section rather than editing the body.
- Tests: `tests/certificate-template.spec.ts` (the build is fresh, and the three samples in
  `certificate/sample-data.json` against SPEC.md's acceptance checklist) and the certificate tests in
  `tests/volunteers-review2.spec.ts`.

## Volunteer enhancements (2026-11-11, migration 20261111140000)

The owner, on the research round of 2026-11-10 (`reports/Volunteer portal enhancements.md`): "implement them all" - the
nineteen quick fixes, the Tier 1 and Tier 2 features and the report's recommended option for each decision (D2-D12). Out of
scope: the report's "Later" list, dark mode, push (stays off), anything legal.

- **Database** (one migration; portal functions take `p_id, p_token` first and are anon-callable, staff ones check
  `_staff_mod('volunteers', true)`; every one is in `supabase/checks/security-attributes.sql`):
  - `volunteer_sessions`: `meet_point`, `meet_map` (https:// only), `bring`, `provided`, `shirt_pickup`, `demands`,
    `contact_name` + `contact_phone` (the event-day contact is STAFF, never a volunteer, D7), `partner` / `partner_ar`,
    `skills` / `skills_ar` (printed on certificates), `gender` (null, `female`, `male`: who may join, D12), and the close-out
    `thanks_note` / `thanks_at` / `thanks_by`. `staff_volunteer_details_save(p_session, p_data)` writes the thirteen detail
    keys (a missing key leaves its column, '' clears it; `BAD_INPUT` carries the key as its DETAIL; the phone is digits,
    `+`, spaces, `()` and `-` with at least 7 digits). `volunteer_opportunities` gives them out (meeting point and map only
    after `reveal_at`, the contact never).
  - `volunteer_shifts`: `plan_leave` ('HH:MM'), `coming_at`, `withdraw_reason` (sick, clash, travel, transport, other),
    `decline_reason` (full, age, timing, profile, other). A status change clears the old reasons; a new offer clears
    `plan_leave` / `coming_at`. Portal: `volunteer_plan`, `volunteer_coming` (yes stamps `coming_at`; no withdraws an
    ACCEPTED shift with a reason, before the session starts; `volunteer_interest(..., false)` still takes back interest).
  - `volunteer_feedback` (one row per shift: rating 1-5, again yes/maybe/no, comment <= 500; staff read it by policy) and
    `volunteer_feedback(...)`: optional, never holds back a certificate (D6).
  - `volunteers.motive` (community, learn, cv, people, active; `volunteer_motive`) and `volunteers.decline_reason`.
    `staff_volunteer_reason(p_customer, p_session?, p_reason?)` is called AFTER the decline: with a session the shift
    must be declined or ended, without one the volunteer must already be `removed`; the volunteer's latest update carries
    the reason. Declining an applicant queues a `not_approved` update (trigger).
  - Settings (`volunteer_settings.data`, through `staff_volunteer_settings_save`): `min_age` 0-99 (null = 18, 0 = no limit;
    `volunteer_apply` and `volunteer_interest` refuse `VOL_AGE`, D3; history is untouched) and `auto_returning` (null = on:
    anyone with a done shift is accepted at once through the `auto_accept` path, D10). `volunteer_interest` refuses
    `VOL_GENDER` on a women-only or men-only opportunity.
  - `staff_volunteer_thanks(p_session, p_note)` -> `{ok, sent, new}`: one `thanks` update to everyone with a done shift; a
    second call rewrites the note in place and creates none.
  - `volunteer_me` adds the team's year totals (no names), hours with no session, and per shift the plan, the coming mark,
    the reasons, the feedback, the thanks, the impact and, for accepted or done shifts, the details and `ends_at`. Booking
    rows on the Work page carry blood type only on a blood session and the phone only where today's caps allow.
  - `volunteer_certs`: `role`, `skills`, `skills_ar`, `partner`, `partner_ar`, stamped at issue by `_vol_cert_make_session`
    (period certificates and older ones leave them null); every print answer carries the five, the public
    `volunteer_cert_check` only `role` and `partner`. `volunteer_log` adds plan, coming, feedback, motive, thanks, reason, details.
- **Staff** (part `volunteers`, CSS in "VOLUNTEERS, REBUILT" in styles.css, words `zv*` / `zf*`):
  - The volunteer block of a session (`_vsfHtml`, in the session forms and Volunteer settings) has a "Details for
    volunteers" group (`_vsfDetHtml`, `VSF_DET`), saved after the session itself by `_vsfDetSave`, which checks the map link
    and the phone first; a refusal is said under the field it names (`_vsfDetErr`, `.vsf-err`, `aria-invalid`). Who may
    join shows as a chip on the opportunity's row and on Shifts' heading (`_vxWhoHtml`).
  - Shift reads name the four new columns and fall back once, for the visit, on a database without them (`_vmColsGet`,
    `_vmShQ`; the same for the certificates' five, `_vmVcQ`). A row shows "Leaves 15:30" (`_vxLeaveHtml`), the
    "Confirmed coming" chip (in `_n6wChips`), and why a withdrawn or declined one is not coming (`_vxWhyHtml`). Filters:
    "Coming: Not confirmed" (shown while the opportunity starts within 48 hours, `_vxSoon`; the rows keep their WhatsApp
    link to ask by hand) and, under Advanced, "Waiting: Over 48 h".
  - Decline (an offer, an application, many applications) opens a centred dialog with an optional reason (`_vxDecOpen` ->
    `_vxDecGo`): the decline call, then `staff_volunteer_reason` (`_vxReason`). Offers and applications say how long they
    have waited (`_vxWaitHtml`; a red chip after 48 hours, D10); Applications sort "Waiting longest" first and filter
    "Waiting: Over 48 h". The motive shows on Applications, People and the person's window (`_vxMot`).
  - Close-out on Shifts: "Thank the team" (when the session has done shifts; `_vxThxOpen` / `_vxThxSend`; the heading then
    says when and to how many) and "Feedback" (`_vxFbOpen`: the average with stars, would-come-again counts and every
    comment by name - staff may see names).
  - Settings: "Who can volunteer" (Youngest volunteer age, Accept returning volunteers automatically). Activity names the
    seven new actions.
  - The certificate gained the Saudi field set (`certificate/SPEC.md`, amendment 7): `{{role}}`, `{{skills}}`,
    `{{skills_ar}}`, `{{partner}}`, `{{partner_ar}}`, `{{issued}}` (empty when it is the footer's date) and `{{qr}}`, which
    `_vcView` fills for every staff print path (`_vcQr`: `QR.paint` on a canvas, brand black on off-white, of
    `https://volunteer.micromobility.sa/#check/<code>`; `_vcWarm` / `_vcPrint` load the QR library with the template).
    `_vcFit` makes long skills smaller (to 11px) so the footer keeps its place. A reprint through `volunteer_cert_check`
    takes the skills and the Arabic partner off the row.
  - The privacy notice (D8, `PRIVACY_VERSION` 2026-11-11, `PRIVACY_ASK_FROM` unchanged, nobody is asked again): a
    volunteering row for the motive, ratings, comments, the plan and the coming mark (staff only), and two recipients: a
    team lead (their own team's names, roles and arrival times) and anyone checking a certificate (name, event, date,
    hours, role, partner).
  - Tests: `tests/volunteers-enhance.spec.ts`; `tests/certificate-template.spec.ts` covers the new fields on the samples.
- **Portal** (mm-platform `apps/volunteers`, built there): the opportunity's details and who may join, the event-day
  contact and calendar alarms (D4) on accepted shifts, "I plan to leave at", "I'm coming" / "I can no longer help" with a
  reason, the optional rating after the event, the motive question, decline reasons in Updates, the thank-you and the
  impact on past shifts, the team's year totals, hours with no session, and an offline screen from a cached shell (D11).
  The certificate there needs its own `npm run sync:cert`, the seven placeholders filled and the skills step in `fitCert`.

## Staff rate volunteers (2026-11-15, migration 20261115230000)

The user: "add a feature that allows staff to rate volunteers and for them to have an average rating and add comments with
the rating, request a rating for each volunteer after each volunteering experience". **Out of 10 since 2026-11-16**
(migration 20261116150000; the user: "let volunteers ratings be out of 10 not 5"): the check and `staff_volunteer_rate` take
1-10 (a rating given on the old scale is doubled once, while the check still says 5; there were none). The volunteers' own
rating of an event (`volunteer_feedback`, the portal, `_vxStars`) stays five stars.
- **Database**: `volunteer_ratings`, one row per shift worked (`shift_id` unique): `rating` 1-10, `comment` <= 500, `rated_by`
  (the staff name, `_vol_op`), `rated_by_user`. Policy "staff read" (`_staff_mod('volunteers')`); no client writes it. The one
  writer is `staff_volunteer_rate(p_session, p_customer, p_rating, p_comment)`: the change right on Volunteers, the shift must be
  worked (`done` or checked in, else `VOL_NOT_WORKED`), a second call rewrites in place, `p_rating` null removes it; logged as
  `staff_rate`; answers the row and the person's `avg` / `n`. A rating follows its shift (trigger
  `volunteer_shifts_rating_follow`, as the volunteers' own feedback does), and `_purge_old` deletes an anonymised account's
  ratings. **Volunteers never see them**: no `volunteer_*` function reads the table, and the privacy notice (2026-11-15) says
  only staff see the ratings and comments.
- **Staff** (part `volunteers`, words `zvRt*`, `zbColS*`, CSS `.vrt-*` after the feedback window's): read with the section
  (`W.rates`, `VM_RT_COLS`); a database without the table sets `W.rtOff` and nothing below shows (`_vrtOn`). The average is
  worked out from the rows held (`_vrtAvg`), never stored.
  - **The request**: a volunteer's part is over (`_vrtOver`: done, checked out, or the opportunity's day has passed in Saudi
    time) and unrated -> **Rate** is their row's main action, the opportunity's heading has **Rate the team (N)**
    (`_vrtOpen(sid,'')`, everyone waiting, one window), Shifts names the other opportunities of the last 30 days still waiting
    (`_vrtOtherHtml`, `VRT_DAYS`), and the Shifts tab's count adds them (`_vrtDueN`). Older ones are rated from their row or
    the person's window.
  - **The rating window** (`_vrtOpen(sid,cid,back)`): per person a radio group of ten numbered buttons, the picked one filled
    as on the rider's own rating (`.vrt-s`, `_rgKey` arrows, named "N out of 10", `zvRtOf`) and an optional comment; only the
    people given a score are saved, one call each; Remove rating asks first. `back` returns to the
    person's window.
  - **Where the average shows**: People's Rating column (`.vm-tbl.vm-rt`, sorts Highest / Lowest rated, the Advanced filter
    Rating: 8 and above, Under 6, Not rated; CSV columns), an offer waiting for an answer, and the person's window (each
    rating with its comment, who gave it and when, and the opportunities still waiting). A score shows as a star and the
    number over 10 (`_vrtScore`: "8/10", an average "8.5/10"). A rated row on Shifts shows its score (`_vrtRowHtml`, the
    comment on hover; a tap changes it).
  - The report builder: columns Staff rating, Staff comment, Average staff rating, the sort Highest staff rating and the set
    Staff ratings (`staffrt`). Activity names `staff_rate`.
- The stub answers `volunteer_ratings` as a database without it (`TABLES_NOT_YET_IN_DB`) unless a spec gives rows; spec
  `tests/volunteer-ratings.spec.ts`.

## ID badges for the team and the volunteers (2026-12-01, migrations 20261201150000, 20261201180000 and 20261201210000)
The user: "i am designing badges i want the rear side of it to include a qr code that shows all the info of the person to
staff or admins only ... and i want all badges to be linked to their staff accounts". Not the riders' badges ("Badges staff
give"): these are the printed ID cards people wear. Word keys `ibg*`, functions `_ibg*` (never `_idb*`: that is the app's
IndexedDB opener, and a second declaration of a name wins silently), tables `id_badges` and `id_badge_holds`.
- **The QR holds an address and nothing else**: `https://staff.micromobility.sa/?id=<code>` (`_ibgUrl`; 12 characters of
  `a-hjkmnp-z2-9`, random). No name, number or detail is in the code, so a card that is lost or photographed gives nothing.
- **What is printed** (the user, 2026-12-01): the card looks exactly as their design, with no job title and no group label;
  a volunteer card also carries its number, on the rear side only. The job title typed on the page (`id_badges.title`) is
  what the page and a scan show, never the print.
- **Two kinds of card.** A TEAM card (`kind = 'staff'`) belongs to one person: a staff account (`user_id`; trigger
  `id_badge_staff_ai` issues it when the account is made, not for the old blood-donation `volunteer` role) OR a team member
  with no login, typed in by an admin (`name`, `phone`; `staff_id_badge_person`). A VOLUNTEER card (`kind = 'volunteer'`)
  is a NUMBERED card with no name (the user: "i will assign different volunteers to the same badge on different events so
  make it based on the number of the badge not the name of the volunteer"): `id_badge_holds(code, customer_id, day)` says
  who carries it. One open hold a card; it stands until returned, given to someone else, or its day has passed (Saudi
  time); the history stays, so a lost card names its last holder. Numbers are unique within a kind (the volunteers' own
  sequence, from 1); a team card's number is not shown or printed. Both tables: RLS on, no policy, no grant.
- **Who reads a card** is the database's rule: `staff_id_badge_lookup(code)` answers any signed-in staff account but the
  Door role, and raises `STAFF_ONLY` for anyone else. It counts the scan. A volunteer card answers `assigned` (true with
  the holder in `who`, false with `last`); `valid` is false for a cancelled card, a disabled account, or a holder who is
  not an active volunteer. `staff_id_badge_list()` is the admins' and the Owner's. `staff_id_badge_assign(code, customer,
  day)`, `staff_id_badge_return(code)` and `staff_id_badge_pick()` (the active volunteers) are for admins and whoever may
  change Volunteers (`_staff_mod('volunteers', true)`; `_ibgCanGive` on the page). `staff_id_badge_set`, `_replace` (same
  card, a NEW code), `_add(count)` (more volunteer cards) and `_person(code, name, title, phone)` are the admins'.
- **Three ways in, one card** (`_ibgOpen` -> `_ibgCard`, in `#confirm-modal`): the desk's scanner (`_scanIdUrl` in
  `_onScanPayload`, before the bike and ticket readers; refused while Scan several holds a list), a phone's camera opening
  the address (`_readIdParam` at boot takes `?id=` off the address bar and parks it in `cq_pending_ibg`; `goStaff` runs
  `_ibgResume` once a staff session stands, as `?bike=` does), and View on the list. A volunteer card nobody carries says
  Not assigned with Assign; one that is carried shows the volunteer with Return, Change and Open account. Each look is a
  line in the Action Log (`ibgLogScan`).
- **Team > ID badges** (`/team/id-badges`, `S.teamView='idbadges'`, `SUB_PATHS.team`, `GS_SUBS.team`): the team first,
  then the volunteer cards by number. Search, Filters (group, card state), the job title on a team row, Assign / Return /
  Change on a volunteer row, QR code (one `.svg`, black on white, no logo, 1024 px), All QR codes (a stored `.zip` plus
  `id-badges.csv`), Copy the list (group, `Staff` or `Volunteer` (the user: "on staff cards mention staff not employee") | name, or `No. 0001` for a volunteer card | link: what the card's designer
  pastes), Add a person, Add volunteer badges, and under the row menu Copy link, Edit person, Replace card, Cancel /
  Restore card. The Owner role reads the list and changes nothing. A success toast is spoken, not drawn (`.toast.quiet`).
- **The part.** All of it is in the `team` part; `_ibgOpen` is one of its entries (`STAFF_PARTS.team`), so the core's
  scanner and `_ibgResume` reach it through the stand-in and a front desk account fetches the part at its first badge scan.
  `staff_id_badge_list` and `staff_id_badge_lookup` are in `_READ_RPC` (a read-only account may call them).
- **Every detail is edited from the row** (the user, 2026-12-01: "allow me to edit all id badges info whenever i want
  to"; their answers: Arabic name, mobile, photo and card colour as well; a name changed here applies everywhere; admins
  only; mark a card that needs reprinting). `_ibgEdit` -> `staff_id_badge_edit(code, patch)`: `name` (for an account's
  card it writes `staff.display_name`, the name Team and the log show, 40 characters as Settings allows), `name_ar`,
  `title`, `phone` (a contact number kept on the card, apart from the sign-in mobile in `staff_phones`), `photo` (the
  rider photo picker, `pickImage` -> the `photos` bucket; an account's own photo stands in when the card has none) and
  `colour` (`dark` | `green`, the two cards of the user's design). An absent key changes nothing; the page sends a photo
  only when it was touched. With no code it makes a card: for a staff login that has none (`staff_id_badge_spare`,
  `patch.user_id`) or for a team member with no login (`patch.name`). A change of name, Arabic name or colour stamps
  `reprint_at` ("Needs reprint" on the row, a choice of the Card filter); Mark as printed sends `{reprint:false}`. Remove
  card (`staff_id_badge_delete`) takes a card and its holds away for good. A volunteer card takes its colour only.
  Copy the list is now group | name, or `No. 0001` | Arabic name | colour | link, a dash for a detail not filled in.
  `staff_id_badge_person` and the inline job title box are no longer called by the page.
- **A card with no login is linked to a staff account later, and unlinked** (the user, 2026-12-01: "add a way to link an
  unlinked id badge to a staff or partimer account"; migration 20261201234000). A part-timer is a staff account
  (`part_timers.user_id`), so one picker serves both: `_ibgLink` (the row menu and the Edit dialog of a no-login card)
  reads `staff_id_badge_accounts()` and calls `staff_id_badge_link(code, user, keep)`. The card keeps its code, so a
  printed card goes on working. An account gets a card by itself when it is made, so the one picked may already hold
  one: the function deletes that other card, and the dialog says so first. `keep = 'card'` (the default) makes the
  card's typed name the account's name everywhere; `keep = 'account'` keeps the account's and stamps `reprint_at` when
  they differ; the choice shows only when the account has a different name of its own. Unlink
  (`staff_id_badge_link(code, null, null)`) leaves the card with the name it showed, typed, and the account with none.
- Spec: `tests/id-badges.spec.ts`.

## JCC Volunteers, places and a staff account's rider account (2026-12-13, migration 20261213240000)
- Team > Part-timers holds part-timers AND volunteers: `part_timers.category` ('part_timer' | 'volunteer') and
  `place_id` -> `part_timer_places` (admins' list, JCC first). Label `_jvLabel`: "JCC Part-timer", "JCC Volunteer".
  Volunteers are never paid: the pay log, totals and slips use `_jvPaid()`.
- `staff.customer_id` is the staff account's own rider account. Only `staff_link_rider(identifier, pwd)` sets it, by running
  `customer_login` (its throttle and lock); a wrong sign-in RETURNS `{ok:false}` so the throttle rows stay. Settings >
  My rider account (`_jvMy*`, beside `renderSettings`; hidden for pii_min). Admins unlink from Team (`staff_unlink_rider(uid)`).
  Admins also LINK from Team > Part-timers > Edit (`_jvAdminLink*`, rider search `_jvFind`, a local copy of the Volunteers
  search so neither part lands in the core): `staff_admin_link_rider(uid, customer_id)` (20261213260000), admin only, follows a
  merged account, refuses one linked to another staff account (RIDER_TAKEN).
- The JCC/Petromin close-out (`_ptcOpen`, admins) lists every active part-timer (when a kind of work exists) and volunteer
  with the night's hours to tick; tonight's crew comes ticked. Part-timers -> `part_timer_shifts`; volunteers ->
  `staff_crew_volunteer_hours(session, rows)`: `volunteer_hours` with `session_id` NULL and `crew_session_id` = the night,
  so no free ride / event certificate / event badge (the user: hours only); `_vol_badges(cust, null)` gives the hours levels.
  `staff_crew_links(session)` gives each linked account's rider, total hours and that night's hours.
- Team > Part-timers > Log hours lists volunteers too (2026-12-17): no kind or rate; `_ptSaveVol` sends
  `staff_volunteer_hours_add` to the linked rider account with no session (hours only), and one with no rider account gets
  the admins' Link rider account button. The close-out's tick is 22px (`.jv-tick input[type=checkbox]`): the row's input
  rule made it a full-width box that squeezed the names. `tests/jcc-volunteer-hours.spec.ts`.

## Work points (2026-12-29)

The user: "for every 5 hours of volunteering/part time work give 50% off a bike ...", "they act as points for 5 hours its 50%
discount and for 10 hours its 100% discount". Migration `20261229230000_work_points`.

- One hour is one point on the rider account: `volunteer_hours` on it, and `part_timer_shifts` of the staff account linked to it
  (`staff.customer_id`), dated on or after `work_from`. A part-timer with no linked rider account has nowhere to redeem. Attendance
  of regular staff gives none. An event's own VL- free ride is separate, and its hours count too (the user's pick).
- No balance is stored: `_wpt_left` = hours earned less `promo_codes.work_hours` of the codes used or still open. An unused code
  past its last day gives its points back.
- `customer_work_points` / `customer_work_redeem(points)`: a personal one-use WP- code. `_wpt_code_guard` lets it pay for Road,
  Hybrid, Mountain, Kids or Any at the bike fare on any paid ride; never Carbon, never a seat with its own price.
- App: Account > Volunteering (`#acc-wp`, `_wpDraw` / `_wpAsk`, in the `locked` rider part; a part-timer's page is named Work
  points); open codes sit with the free rides on the event picker and the bike step (`_bldOpenCodes`, `wp: true`).
- The bar (the user, 2026-12-30: "visible to part timers and volunteers as a bar of their progress to the next promo
  code/discount"): `_wpBar(points, levels)` draws "Points: 7/10 · 100% off a bike", always to the next reward not reached, full past
  the last. On Home (`_wpHome`, with Redeem once a reward is reached), the Volunteering page and the work check-in's pop-up. Migration
  `20261230233000_work_points_bar`: `_wpt_bar(rider, staff account)` feeds `volunteer_me` ('points': the volunteer portal's Home and
  the website's My Account) and `staff_clock_me` ('wp'). A staff account with no rider account linked sees its hours counted and a
  Link rider account button (`linked: false`).
- The rule: Settings > Business > Work points (`BIZ_CARDS` 'workpts', keys `work_*`, admins only; `_wpt_conf` holds the defaults).
- `tests/work-points.spec.ts`.

## The Volunteering page (2027-01-01)

The user: "expand and add sections and content and info in the volunteering page in the experiences app". Account > Volunteering
is a rider part of its own, `volun` (`_avlGo` when the page is open, `_avlDraw`, `_avlHtml`; words `avl*`, sixteen languages;
CSS `.avl`), with no database change.

- Cards, in order: the work points (as before), Your volunteering (hours, events, certificates, since when, the portal), Coming up
  (accepted, interest sent, on the reserve; an accepted shift adds the meeting point, map, what to bring, what is provided),
  Opportunities, Hours badges (the bar to the next of 10 / 25 / 50 / 100), Certificates and free rides, Recent hours (ten), What you
  get, How it works, Questions with WhatsApp (the portal's own support number). A card with nothing in it is not drawn.
- All of it is `volunteer_me`'s answer, but the opportunities: `volunteer_opportunities(p_id, p_token)`, asked only while
  `open_count` is above 0. They never say how many are needed or accepted (no head counts for customers). "I want to help" opens
  `#o/<session>` on the portal, signed in; interest is registered there alone.
- Who sees the page did not change: hours, a volunteer row, work points, or `promote` with something open. Paused, removed and
  ended volunteers keep their record and see no opportunities or how-to.
- The fixed facts are the database's: a VL- free ride lasts one month (`_vol_free_ride`), the ladder is `_vol_badges`'. Change them together.
- The website's My Account has the same cards (`VolunteerMore.tsx`). `tests/volunteering-page.spec.ts`.
