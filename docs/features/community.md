# Community

## Helper path (2026-11-13, new features F23)

Migration 20261114082300. Four steps for community members: rider, helper, trainee ride leader, ride leader. The three after rider are
titles of the catalogue (`titles.path_step` 1 to 3, seeded as `ttl_path_helper`, `ttl_path_trainee`, `ttl_path_leader` with `sort` 9001
to 9003, after the catalogue's own, so a step given never goes ahead of another title staff gave the member): a step is given
and taken as any title is, the trigger `_title_path_one` keeps one path title per member, and a member holding none is a rider. Helper
days are the days of the volunteer shifts attended (`_helper_shift_days`: the session not called off, the shift `done`, or `accepted` with
a clock-in; the volunteer portal's own "worked"), never hours and never a shift not attended.
- **Member**: `customer_helper_path(p_id, p_token)` answers `{ok, member, step, days}` about its caller alone. `_hpMineLoad` asks it when
  Account paints and, for a member, `_hpShow` fetches **`helper-path.js`, which is hand-written and not generated** (as `member-hub.js`;
  `HP_V` is stamped by the build, the file is in `FILES` and in eslint's ignores, the build's handler, style and emoji checks do not read
  it). It holds its own words in the ten languages (`HP_T`) and draws the card `#hp-mine` on Account > Badges (the steps, the next step's
  name, the helper days, the ladder at 1, 5, 10 and 25 days as badge tiles) and the line `#hp-line` on Account > Stats. The ladder is
  counted on the page and is not in the `badges` table. A database without the function, a non-member or a failed read draws nothing.
- **Staff**: Community > Titles has a Helper path section under the catalogue (`_hpStaffHtml`, part `peoplemore`), only once the catalogue
  holds the three path titles: members on the path or with helper days (`staff_helper_days`), a search that reaches every member, and a
  select per member that moves them (`_hpSet`: the step's title upserted, or every path title deleted for Rider). A row's helper days
  are their own piece (`.hp-dn`), never inside the one-line detail, and on a phone the select takes the next line. A path title can be
  edited but not retired, deleted or made automatic; one found retired can be restored. Tests: tests/helper-path.spec.ts.

## Invitations and the Community page's activities (2026-11-03)

**Since 2026-11-04 only challenges, the community goal and the year reach members; kudos, the vote, squads, the photo wall and the welcome buddy left the page (see above). Their tables and the staff screens remain, members' reads of them are closed, and what follows describes the original build.**

Migrations 20261103100000 (invites) and 20261103120500 (activities). **`member-hub.js` is hand-written and not generated**: the members'
activities (kudos, vote, challenges and goal, squads, photo wall, year) load from it on `/members` only (`_hubLoad`; `HUB_V` is stamped by
the build), and it holds its own words for all ten languages (`HUB_T`, parity in tests/member-hub.spec.ts). The handler-name check does not
read it. Staff run them in Community > Activities (`/community/activities`, `_commActivities`). Another member is named by `ref`
(`_member_ref`, an md5 with the private `hub_secret`), never by account id. Wall photos are JPEG text in `hub_photos.img`, not the public
`photos` bucket, because anyone with a bucket link could open one; each is read alone (`hub_photo_img`), a rejected one loses its picture and a
take-down request hides it at once until staff decide. An invitation: `member_invite_code` gives the member's code, the form keeps `?inv=` on the
device for 30 days and after the application calls `community_app_invited`, separately, so a failure there never touches the application.

**Challenge templates (2026-11-04):** Community > Activities > Challenges lists `AC_TEMPLATES` (`_acTplHtml`), which only fill the form. A template may only ask for what `_hub_count` measures (finished sessions in a date range, never km). Rewards stay empty because a reward is a promise. `AC_RAMADAN` holds Umm al-Qura's expected dates and needs a new year added by 2028. The October 2026 numbers quoted in `acTplHint` and `acTw*` date as the community grows: re-measure them.

## The Community tab rebuilt (2026-11-11)

Migration 20261111100000 and `member-hub.js` (reports/Booking app Community tab.md, items M1-M33). The tab is one feed from one read,
`hub_feed` (volatile: it also notes the day's open in `hub_opens`, makes the month's rows and gives badges). There is no sub-menu and no
Back on it, and the old `member_directory` check is gone: `hub_feed` answers `error: 'member'` to a non-member, who is sent to Reserve.
- **Order:** next session (booked: Show ticket opens Bookings; else the next community session the rider may book, gender-checked
  with `_sgOk`: Book opens Reserve through `_evOf`), the year card (December and January), Coming up, the member's own challenge,
  staff season challenges, the club goal, the club's numbers, one staff card (Saturday report > the site's first announcement > the
  tip of the week, `HUB_TIPS`), a volunteer call when `volunteer_sessions` has one open, the invitation (moved here from Account;
  since 2026-11-12 it is also a full-width button under the Account tiles, `#acc-t-satinv`, both calling `_invShare`).
- **The member's challenge** (`hub_levels`, one row per member per month, made on the month's first read and then kept): first session,
  second session, back this month, or a level from three (`hub_pick_level`). Every kind of session counts; the word is "sessions".
- **The club goal** (`hub_club_goals`): the members' Saturday rides per Saturday over the two months before x the month's Saturdays
  x 1.05, made on the month's first read. A running staff goal takes its place. The member sees only their own share.
- **Rewards are badges the database gives** (`_hub_award`, on the tab's read): ladders `challenge_1/3/6/12` and `club_goal_1/3/6/12`
  (both in BDG_LADDERS and the website's LADDERS) and a staff challenge's own `hub_goals.badge_id`. The staff form has no reward text
  any more. A badge given on the read opens in the app's badge pop-up there (`_hubCheer`).
- **Totals under 10 are never shown** (`numbers`, the Saturday report's counts): a small session's count says who came.
- **The year** (December and January): no kudos; "so far" until 26 December, in full from the 27th; slides the member moves through;
  the share is a 1080x1920 PNG drawn when the recap opens (files only, no text, for iOS), else the words, else WhatsApp.
- **Staff:** Community > Activities opens on Challenges; Saturday report (`hub_posts`, photo as JPEG text read alone through
  `hub_post_img`, saved only with the photo rule ticked) and Numbers (`staff_hub_numbers`). The monthly club-goal templates are gone.
- `member-hub.js` borrows only what rider code names: `window._hubDeps` (set in `_hubLoad`) carries the invitation, its words and
  the volunteer portal's address, so the build's split keeps them on the riders' side.
- `club_card` (the website's email + mobile lookup) is revoked from everyone; the website shows a signed-in member their card from `member_area`.

## Community reaches members where they already are (2026-11-13)

Migrations 20261114000100 (community reach) and 20261114000200 (push consent); reports/Community tab reach after launch.md, R1-R22
(all Build now but R19, WhatsApp Business: no). The tab's reach was the problem (6% of members opened it in its first two days),
so its pieces now live outside it too.
- **The database makes the backbone itself.** `_hub_tick` (pg_cron `mm-hub-tick`, every 15 minutes) makes every active member's
  monthly challenge, gives Community badges to members who rode in the last two days (everyone who rode this month or last at
  00:00 and Saturday 12:00, so a club goal reached by others still reaches all who rode toward it) and writes the Saturday recap
  (`_hub_auto_post`, `hub_posts.auto`, about two hours after the ride closes). `hub_feed` still does all of this on a read.
- **Seen is on the server.** `customer_badges.seen_at` (`hub_seen`); `hub_tab_seen.tab_at` (set by every `hub_feed` read) clears the
  tab's dot. `hub_pulse` is the light read for the rest of the app (dot, `fresh` badges, `me`, season `goals`).
- **Rider side (app.src.html):** `_pulse` on open, on return (at most every 10 minutes), after a rating and a booking; the dot is a
  `has-dot` class on `#customer-tab-nav [data-ctab="members"]` and `#bnav-members` ("Community, new" to screen readers); fresh
  badges open `_mrBadgeInfo(i, true, true)` (Community + Done) on any tab, never over a gate or the rating; the rating pop-up's last
  screen shows one thing (badge, else challenge, else season); "You're booked" carries `#bk-ok-hub` (challenge dots, this booking
  outlined) and `#bk-rm` ("Remind me", push). Every way into the tab sets `S._hubSrc` (tab, dot, rating, booked, badge, wa, push,
  link; `?src=` read once at boot by `_readHubSrc` and dropped from the address), and member-hub.js sends it as `hub_feed`'s
  `p_src` on an open's first read only (`hub_open_log`; refreshes send none).
- **The tab:** the hero gives the session's two times as the ticket names them, where it meets (`meet_name`/`meet_name_ar`, else the
  ticket's `_venueName`) and one Map button (`meet_lat`/`meet_lng`, else the ticket's link); tomorrow / today (from 3 h before:
  place first, Show ticket scrolls Bookings to that ticket) / finished (an hour after the start) states; `ride_status` as a chip. The
  Saturday report is number tiles (each only at 10 or more) plus the member's own Saturdays that month. A reached club goal shows
  `club.next`, the next Saturday's own target.
- **Goals:** the suggested level is capped one below the month's Saturdays unless the member rode every Saturday of one of the last
  three months, and a challenge made after the 1st asks no more than done plus Saturdays left. The club target as members see it is
  `_hub_club_eff`: a staff target (`hub_club_goals.manual`) as set, else the stored one lowered for Saturdays lost
  (`_hub_club_lost`: cancelled, or passed with no ride). From a year of history a month is sized from the same month a year earlier.
  `hub_ramadan` (staff, Community > Activities > Club goal) holds Ramadan's dates; a `hub_goals.ramadan_any` challenge (Cool Season)
  counts any session in Ramadan (`_hub_goal_n`).
- **Staff:** Numbers show opens by entry point and a six-week funnel; the Saturday report list shows automatic posts (edit line and
  photo, Hide/Show, Copy WhatsApp link `/members?src=wa-recap`); the session editor has the meeting point's name and coordinate
  (pasted "lat, lng" or a map link) and the ride status; `reminded_kind` `push` counts as the day-before reminder.
- **Push (dormant until the owner sets the Cloudflare secrets and `VAPID_PUBLIC_KEY` ships):** Account has two switches, My rides and
  Community, stored by `customer_push_prefs_set` with a consent record (`push_consents`: the words shown, `PRIVACY_VERSION`, a device
  label). `push_outbox.cat` and `_push_outbox_gate` drop what a rider switched off (Community needs an explicit yes); `lang` is the
  rider's. `_hub_push_tick` (`mm-hub-push`, every 10 minutes) queues the reminder the evening before (21:00 KSA, marks
  `reminded_kind = 'push'`), the new challenge on the 1st (10:00) and the recap to members who rode; `session_change_push` tells a
  booked session's riders when its time, meeting point or status changes (passes in Wallet never update). Texts are `push_words`
  (ten languages, `{0}` placeholders, `kind:<ride_kind>` names). The client re-checks its subscription on every open (`_pushCheck`,
  `cq_push_ep`), unsubscribes on sign-out, and push-send.js sends the Declarative Web Push shape the service worker also reads.

## Mentorship programme (2026-11-13)

The user, 2026-11-13: "create a mentorship program exclusively for community members, we put anonymous profiles of students in specific universities and cities worldwide and let community members who have knowledge or can help choose the profile they can help and we match them and make them contact with them", then "Mentee registration", "Mentor registration & choosing from mentees list". Migration `20261114050000_mentorship.sql`; specs `tests/mentorship.spec.ts`.

- **Tables** (staff-only RLS, "staff full"; riders reach them only through the RPCs): `mentor_profiles` (a mentee: university, field, city, `country` ISO2 never `IL`, `class_year`, `helps`, optional `goal`, `gender_pref` any/female/male seen by staff only, `status` pending/open/matched/closed/declined, `source` self/staff, `consent_at`, `num` = "Profile 7", given the first time it is published by the trigger `_mentor_profile_stamp` unless staff type one; one live profile per account), `mentor_mentors` (a mentor's registration, one row per account: where and what they studied, work, places, `helps`, `about` for staff, active/left), `mentor_offers` (a registered mentor's offer on one profile: `links` uni/field/city/industry/experience, `helps`, `note` for staff, `summary` the one line staff write for the student, `status` offered/proposed/matched/declined/withdrawn/ended, `ended_by`), `mentor_checks` (the "Still in touch?" answers yes/not_yet/help per side). The trigger `_mentor_offer_stamp` stamps the times, gives the Mentor badge (`bd_mentor`, icon beacon) on a match and marks the profile matched.
- **Help keys** (both sides, same list in SQL, `member-hub.js` and staff): questions, subjects, cv, internship, job, unilife, city, talk.
- **Rider** (`member-hub.js`, its own block above `window._hubRender`): one read `mentor_feed(p_id, p_token)` beside `hub_feed`, never kept on the phone; `{ask, mentor, profiles, offers}`; a database without it (PGRST202) hides everything. A card in the feed (count of open profiles, an offer to answer or a check due, Register as a mentor, See the students, Register as a mentee) opens its own page (`S._hubView = 'mentor'`): the member's matches (first name, WhatsApp, the check two weeks after the match then every 30 days, Step back), their mentee request with the offers staff proposed (Accept / Not now), You as a mentor (Change, Leave the programme), their offers (Withdraw) and the open profiles (I can help). Writes: `mentor_ask` (mentee registration, consent required, a pending one is replaced), `mentor_join` (mentor registration with the rules and consent; again after leaving rejoins), `mentor_quit` (offers withdrawn, matches end, each student without a mentor is open again), `mentor_offer` (registered mentors only, 10 a day, never on their own profile), `mentor_answer`, `mentor_leave` (an offer, a match, or with no offer the student's own request), `mentor_check`. I can help on a profile asks for the mentor registration first and then opens that profile's offer. The rules are a `<details>` in each registration form; no hint lines.
- **Staff** (People > Membership > Mentorship, `/people/mentorship`, `_commMentors` in the `peopleapps` part): pills Requests, Open, Matched (a dot when a check said help or a side is a week past due), Closed, Mentors. A profile card shows the student (name, WhatsApp, gender, their preference, a warning when the account is not an active member), Publish / Decline, Look for another mentor, Close (ends its offers and matches), Reopen, Edit; each offer shows the mentor, their chips and note, Propose (the line the student sees; a warning when the mentor's gender is not the one asked for), Decline, Mark accepted (for a student who said yes elsewhere), Take back, End match (the student is open again). Add a mentee (the button was "Add a profile" until 2026-11-13) names the student's account, needs the student's agreement ticked and publishes at once unless unticked. **Added by hand (the user, 2026-11-13: "let the staff be able to add mentors or mentees manually"; no database change):** Add a mentor names the member's account and asks what the app's registration asks (`mentor_join`'s fields), with the member's agreement ticked; an account already registered opens its registration instead (`_mtsMEdit`, insert or update on `mentor_mentors`). Each mentor on Mentors has Edit and Remove from the programme (`_mtsMQuit`: status left, their live offers declined and matches ended by staff, each student left without a mentor open again, as `mentor_quit` does), and one who left has Add again (agreement ticked again). Add an offer on a live profile (`_mtsOfAdd`) records a registered, active mentor's offer made outside the app (the WhatsApp post): how they know the path, the help, the note; it lands as Offered with the mentor's consent time, and Propose works as for any offer. `mentor_mentors` has no column for who added a mentor, so these three writes go to the staff log (`logAction`, kind `mentor`). Copy for WhatsApp copies the open profiles as one message ending with the app's /members address. Writes go straight to the tables.
- **Mentees are anonymous (the user, 2026-11-18: "i want mentees to be anonymous, only show their university and major"; migration `20261118120000_mentee_anonymous.sql`):** what members see of a mentee is the profile number, university and field, nothing else. `mentor_feed`'s `profiles` and `offers` no longer carry city, country, class year, help or goal (the student's own `ask` still does); the rider page's open profile, the offer form's summary, a mentor's offers and match card show university and field only, and the offer form has no "Lived or studied in this city" choice (the mentor never sees the city; `city` stays in `MT_LINK_K` for older offers and for staff's Add an offer). Staff's Copy for WhatsApp gives each open profile as `*Profile N*`, university, field. The registration still asks everything: staff match on it. After an accepted match the first name and WhatsApp number still cross, as before.
- **Privacy:** the notice has the mentorship row and its legal basis (consent, withdrawn by stepping back), same version 2026-11-13, nobody asked again; the website's copies are synced from it. 2026-11-18: the row says only the university and field of study are shown to members, the rest staff only (PRIVACY_VERSION 2026-11-18, nobody asked again).

## Ask in the Community tab (2026-11-13)

The user, 2026-11-13: "add the asks questions in the community section in the bookings app". The pages staff make in
the staff section Ask (section "Ask") are answered in the app too, as on micromobility.sa/ask. No database change.

- **The card** (`member-hub.js`, its own block above `window._hubRender`): "Have your say" after the sessions coming up,
  one row per page `ask_list(p_id, p_token)` returns (listed, open, the account's audience: the same list as
  micromobility.sa/ask), with "N of M answered" or its closing time and Answer (Open once every question has an
  answer). Read when the tab paints, after two minutes and after an answer (`S._akList`, `_akListFetch`), never kept on
  the phone; no page or a database without Ask (PGRST202) shows no card. Strings `ak*` in `HUB_T`.
- **The page** (`member-ask.js`, hand-written like member-hub.js, fetched only when a member opens a page: `_akLoad`,
  its address `?v=` stamped by the build as `ASK_HUB_V` and handed over in `_hubDeps.askV`; in `scripts/assemble-dist.mjs`
  FILES and ignored by eslint like member-hub.js). `S._hubView = 'ask'`, `S._akSlug`; `_hubRender` hands the body to
  `window._akPaint` and returns. It is a port of the website's page (apps/web/src/components/ask, lib/ask.ts,
  lib/ask-kinds.ts, lib/ask-pace.ts): the same states (soon, closed, audience, signin, none), the same answer states,
  the same checks before `ask_send`, all 14 kinds (a grid's items are placed by a tap on the square or with each item's
  two sliders; a pin by a tap on the picture or the arrow keys), `ask_unsend` on a waiting written answer, `ask_vote`
  on someone else's open or Q&A answer, `ask_react` when the page's look has reactions, the quiz clock against the
  database's time, the member's own score and place, a page in steps, a page staff pace (only the question on
  screen). Results are each kind's FIRST chart (`ASK_VIZ`'s default; `look.viz` is not read here) and only where
  `resultsShown` allows. Polling as the website: `ask_live` every 10 s, every 2 s on a page staff pace, doubled per
  failure, never while hidden or off the page; the page read again when the live answer says so (at most every 30 s
  unless it must be now). Its words are the website's own (`AK_T`, taken from Ask.text.ts and the site's tx files for
  the app's ten languages, Latin digits).
- **Drawing in parts**: the page is blocks of parts (`_akBlocks`); each part is written again only when its markup
  changed, so a poll never takes away what the member is typing. A text box's value is never in the markup: the draft
  (`S._ak.draft`) is put back after every write (`data-ak-d`, `_akFill`), and the focus and caret come back when a
  part holding them is written again. Run-time positions and widths go through `data-cssv`.
- **The website** shows the same list in the members' area of micromobility.sa/club ("Have your say", links to
  /ask/<slug>, `MembersArea.tsx`).
- **Tests**: `tests/member-ask.spec.ts` (`@customer:members`).

## My interests (2026-11-18, migration 20261118210300)

The user, 2026-11-18: "My interests: the member picks what they want, such as Road rides, night rides, Petromin nights,
women's sessions or learning. Coming up and Updates then show those first, and staff can aim an Ask page or an update at
one interest. It can reuse the sport answer every account already has." Spec `tests/member-interests.spec.ts`
(`@customer:members`, `@staff:ask`, `@staff:community`).

- **The list** (12 keys, one list in three places: `_interest_keys()` in SQL, `INT_KEYS` in member-hub.js, `INT_K` in
  app.src.html with the names `int*`): saturday, circuit (jcc), road (a bike session whose Road type is not closed: every
  bike session offers Road, so this is wide), petromin, women (`gender_only` female; offered to and kept for female
  accounts only), learn (the workshop kind; learn to ride is an application, not a session), runs (runher, defe5k), races
  (vlap, arena), swim (swim, and an `event` whose title says triathlon), yoga, farm, charity (blood). Which session counts
  under which key is the app's (`_intOf` in member-hub.js); the database keeps only the keys. A new kind joins `INT_KIND`.
- **Stored**: `member_interests` (one row per member, keys checked against the list, a save meter of 20 an hour; staff read
  it under `_staff_mod('community', false)`, nobody writes it but the function). `member_interests_get(p_id, p_token)` ->
  `{ok, saved, keys, suggested, offered}`; `member_interests_set(p_id, p_token, p_keys)` -> `{ok, keys}` or `error`
  member / keys / women / limit. While a member has never saved, `suggested` comes from the sport answer
  (`_interest_suggest`: cycling -> saturday, circuit, road; triathlon -> swim, runs, road; athletics -> runs; swimming ->
  swim; yoga; sports for all -> saturday); nothing is kept until Save. `_purge_old` deletes an anonymised account's row.
- **Rider** (member-hub.js, last block): the "Your interests" card of chips (`aria-pressed`, `_intTog` flips in place) with
  Save sits right after the hero until the first save, then at the very end of the feed (after Suggest a ride and the
  invitation) with the picks and Change (Cancel while open).
  Coming up lists the sessions of a saved interest first (date order among themselves) with the class `int-on` (a line at
  the start edge, no word); the hero is unchanged. Its own read, never kept on the phone; PGRST202 hides the card.
- **Ask**: audience `interests` with `ask_pages.interest_keys` (1 to 12): `_ask_sees` (rebuilt from 20261113010000) lets
  in an active member who picked one of them; not-tags, gender and ages still narrow it. Staff's Who sees it has "Members
  by interest" and its chips (`_askInt`); the page writes `interest_keys` only to a database that has the column
  (`hasInt`). The website's /ask follows through the same SQL.
- **Send an update** (Community > Activities, pill "Send an update", peoplemore part, `_acUpd*`): who gets it (All members
  or one interest, each with `staff_interest_counts`'s number), the text in English and Arabic (both required, 300 each),
  a centred confirm with the reach, then `staff_updates_interest(p_interest, p_en, p_ar)` (edit right on People, five an
  hour for everyone: RATE_LIMIT). It writes `interest_updates` (listed under the form) and one `push_outbox` row per
  matching active member, key `note`, tag `hub-note-i<id>`, so the Updates list calls it a note from the team and push
  stays dormant; a staff_actions line (kind `update`).
- **Staff account window**: an "Interests" row of chips in the details (`_n6pIntLoad`, one read per window).
- **Privacy Notice**: a row and a retention line (en + ar), PRIVACY_VERSION unchanged (2026-11-18), nobody asked again.
- **Website (not built yet)**: the card on /club, the Updates entries already follow; /ask follows through SQL.

## Suggest a ride (2026-11-18, migration 20261118210500)

The user's pick of 2026-11-18 (item 5): "Suggest a ride: a member sends staff a route, a breakfast spot or an idea, and sees
only their own suggestions, each marked Planned or Done. When one happens, an Updates entry tells them."

- **Stored:** `ride_suggestions` (kind route/breakfast/idea/other, `body` 3-500, `status` new/planned/done/closed, `reply` up to
  300 for the member, `status_at`, `staff_user`, `told` = the statuses already announced). Staff read it (policy "staff read",
  `_staff_mod('community')`); nobody writes it directly. Riders: `ride_suggest(p_id, p_token, p_kind, p_body)` (active
  members only; 3 in 24 hours and 10 still new per person, `_accts_of`; answers `{ok, row}` or `{ok: false, error}`: denied,
  member, invalid, day, open, each said in words) and `ride_suggestions_mine(p_id, p_token)` (own rows, newest first, 50; a
  closed one comes back as `sent`, so the member sees Sent, Planned or Done and never "closed"). Staff:
  `staff_ride_suggestion_set(p_sid, p_status, p_reply)` (`_staff_mod('community', true)`; null keeps a field, `''` clears the reply).
- **Updates row:** the trigger `_updates_suggestion` (before update of status) writes one `push_outbox` row when a suggestion
  becomes planned or done, as `_updates_note` writes (key `sugplan` / `sugdone` in `push_words`, ten languages, arg = the
  first 60 characters of the member's text; tag `hub-sug-<id>-<status>`, so Community's switch decides a push). Never twice for
  a status (`told` + the tag), never "planned" after "done", never taken back. `customer_updates` lists it as kind `info`; its
  address `/members?src=push&hv=suggest` opens the member's suggestions (`_readHubSrc` on a cold open, `_inbNav` in
  rider-updates.js from the list).
- **Rider** (`member-hub.js`, the last block above `window._hubRender`): a "Suggest a ride" card after the volunteer call,
  before the invitation, opens `S._hubView = 'suggest'`: four kind chips, a labelled text box, Send, then "Your suggestions"
  (kind, text, date, status chip, "From the team" reply). The page is written once and then only `#rsg-list` (`_rsgPaint`), so
  a feed read landing never wipes what the member is typing. A refusal is said under the box (`#rsg-msg`), no toast; after
  Send the new one is at the top. A database without the functions (PGRST202) hides the card. Its names are `_rsg*`, `S._rsg`,
  `RSG_*`, `#rsg-*`/`.rsg-*`: `S._sg`, `S._sgOff`, `SG_KINDS` and `.sg-*` belong to the page (the share gate, the sessions' chips),
  and member-hub.js shares the page's global scope (a second `const SG_KINDS` stopped the whole file loading).
- **Staff** (community part, Community > Activities > Suggestions, `_acSg*`): the pill counts the new ones; filters New /
  Planned / Done / Closed, newest first; each card has the member's name (opens `openAccountHistory`) and mobile in full, kind,
  text, date, Planned / Done / Close and a reply box with Save (a draft survives repaints, `S._acSgDraft`). Each change goes
  to the staff log (`logAction`).
- **Privacy Notice:** the row after the Ask answers (en + ar), PRIVACY_VERSION unchanged (2026-11-18), nobody asked again.
- **Spec:** `tests/ride-suggestions.spec.ts` (`@customer:members`, `@staff:community`).

## The Community chat (2026-11-20, migrations 20261120203000, 20261120213000 and 20261120233000)

The user, 2026-11-20: "can we create a live chat in the booking app but only for community members?", then, asked how a
member appears, where the chat lives and what may be sent: "Full name", "One club chat", "Text only". Spec
`tests/community-chat.spec.ts` (`@customer:members`, `@build`, `@staff:community`).

- **The one place a member reads another member's name.** The full name is the owner's pick and the second allowed
  exception to "members see nothing about each other" (the first is race partners). A chat read gives the writer's full
  name and the message and NOTHING else about a member (`_chat_row`: id, time, Riyadh's day, body, team, mine, name, and
  `k`, the writer's opaque `_member_ref`, so a run of one person's messages is drawn under one name). Do not add a title,
  badge, photo, mobile or ride to it, and do not take this as leave to name members anywhere else. A member agrees to
  the name once, with their first message (`hub_chat_members.agreed_at`, asked by `chat_send`'s `p_agree`); reading
  shows nobody the reader.
- **Stored:** `hub_chat` (one row a message; `customer_id` = the writer, null = the team with `staff_user`; `body` 1 to
  500, text only; `removed_at` / `removed_by` self, staff or reports; `reports`; `checked_at` = staff looked),
  `hub_chat_members` (`agreed_at`, `muted_until`: null, a time, or `infinity` = until lifted) and `hub_chat_reports` (who
  reported what, once each). RLS on all three, staff read under `_staff_mod('community')`, nobody writes them directly.
  `_chat_shown` is what members may see: not removed, not older than six hours, its writer not archived, not asking for
  deletion, not blacklisted (a member who left the Community keeps their messages on the page for their six hours).
- **Six hours for members, for ever for staff** (the user, 2026-11-20: "delete chats when it completes 6 hours but keep it
  shown for staff and never delete them"; migration 20261120213000). `_chat_keep()` is the six hours, in one place.
  Members' reads give the last six hours only, and `chat_read` says so with each answer (`keep` seconds, on the
  database's clock `now`), so the open page drops a message the moment it turns that old (`_chtPrune`, never by the
  phone's clock alone). NOTHING deletes a row of `hub_chat`: the first migration's daily job (`mm-chat-purge`,
  `_chat_purge`, 12 months) is unscheduled and dropped, a member's Remove and staff's Remove only stamp `removed_at`,
  and staff read every message. Do not add a purge, and do not write `hub_chat.created_at` by hand: the member's reads
  find the first message inside the window by time (`hub_chat_created_at`) and start from that id, which holds only
  while ids and times rise together. The table only grows, so a new read of it must start from an index, never walk it.
- **The member's calls** (token-checked, active members only): `chat_read(p_id, p_token, p_after, p_before)` (the newest
  50; the 50 before an id; or what came after an id, with the last 15 seconds' messages just under it again for an insert
  committed late, and `reset` with the newest 50 when the page is over 100 behind; also `gone` = ids removed in the last
  two days, `more`, and `me` {agreed, muted, until}), `chat_peek` (how many from others after an id, for the card),
  `chat_send` (errors denied, member, invalid, agree, muted, fast = under 1.5 s after their last, limit = 20 in five
  minutes; the same words again within a minute answer the stored message, so a retry never doubles it), `chat_remove`
  (their own) and `chat_report` (someone else's, once a person, 20 a day; the third person's report removes the message
  until staff look, unless staff already kept it). `chat_read` and `chat_peek` are STABLE and in `_READ_RPC`.
- **Live without a login.** Riders have no Supabase login, so a private realtime topic is closed to them. The trigger
  `_chat_tick` sends an EMPTY broadcast (`tick` on the PUBLIC topic `hub-chat`) for a new message and for one removed or
  put back; it names nobody and carries no words or id. The open chat page hears it and asks `chat_read`, which checks
  the member. Anyone can write to a public topic, so a tick whose read brought nothing doubles the wait before the next
  tick is answered (1.5 s up to 30 s). Without ticks the page asks by itself: every 12 s while the topic is not joined,
  every 45 s while it is, never while hidden or under `_sbCooling()`. Never put a message, a name or an id in the tick,
  and never add `hub_chat` to the `supabase_realtime` publication (postgres_changes sends whole rows to every listener).
- **Rider** (`member-hub.js`, the last block above `window._hubRender`; names `_cht*`, `S._cht`, `CHT_*`, `#cht-*`,
  `.cht-*`): the way in is a round button at the bottom end corner of every page of the app for a member (`#cht-fab`,
  `_chtFab*` in app.src.html, so it needs no member-hub.js; the user, 2026-11-20: "show the chat in booking app as an icon at
  the bottom corner of the page"; it replaced the card that led the Club part). It shows on the tabs and the signed-in
  event picker, above the floating tab bar on a phone, on the left in Arabic and Urdu; not on the chat itself, nor while
  a booking's Continue bar floats, the keyboard is up or a gate page holds the screen. Its count (a red pill, "Community
  chat, N new" to a screen reader) comes from `chat_peek` against `cq_cht_seen_<account>` (the only thing kept on the
  phone), asked at most every two minutes when a page paints or the app comes back into view, never on a socket of its
  own; `S._chtN` is shared with member-hub.js, which zeroes it when the member reads to the end. A tap opens
  `S._hubView = 'chat'` on the Community tab (`/members?hv=chat` opens it too) and Close goes back to the page the
  button was on (`S._chtFrom`; the Community tab after a link); the tab bar's Community always shows the tab, not the
  chat (`_commTap`). The page is written once and then only `#cht-log`
  (`_chtPaint`), so a read landing never takes away what is typed. Others' messages sit at the start edge under the full
  name, the member's own at the end edge, the team's outlined under "MicroMobility team". The box (`#cht-foot`) is
  sticky above the tab bar; at the end of the page the reader follows new messages, further up a "New messages" button
  shows. Enter sends only with a mouse and keyboard. One button a message: Remove on their own, Report on another
  member's (both ask first, in the app's centred confirm), none on the team's. A refusal is said over the box, no toast.
  The topic and the page's clock live only while the chat is on screen (`_chtJoin`, `_chtWatch`, `_chtLeave`). A
  database without the functions (PGRST202) closes the page and hides the button.
- **Staff: the Chat section** (`/chat`, under People after Testimonials, its own part `staff-parts/chat.js`; names `_chs*`,
  `S._chs`, `CHS_*`, `#chs-*`, `.chs-*`, keys `chs*`; the user, 2026-11-20: "create a whole separate page in staff for chat and
  let them be able to edit delete and modify messages in real time"; it replaced Community > Members' page > Chat). People's
  right in the database (`_staff_mod('community')`), so the section is derived from People (`_modIds`, `_MOD_PARENT`, the
  manager's and owner's `ROLE_TABS`) and `staff_set_access` never hears of it. The rail counts the reported messages nobody
  has looked at (`_chsCount` / `_chsRailSync` in the core, `hub_chat_waiting`; `_secPolls`). The page is the room as members
  see it, oldest at the top, under Riyadh's day, in a scrolling `role="log"` box with the team's box under it: every message
  for ever, each with the writer's name (opens `openAccountHistory`), the team's with which staffer wrote it
  (`staff_people`, read by the part itself), Reports: N, how it was deleted (and by whom), "Edited by <staffer>" (opens the
  earlier wordings from `hub_chat_edits`) and "No longer shown to members". Pills All / Reported / Deleted / Edited / Muted,
  a search over the page's messages and names with "Search all messages" (`ilike` on the words, the matching accounts' ids),
  Filters (Written by, Members see it). Editors (`_editOk('community')`): **Edit** in place (`staff_chat_edit(p_mid, p_body,
  p_was)`: `p_was` = the words the staffer saw; when another staffer changed them meanwhile the box stays, the new words are
  shown over it and the database refuses with CHANGED until the staffer has seen them), **Delete** / **Put back** / **Keep**
  (`staff_chat_set`; Delete asks nothing, Put back undoes it; a deleted message is never removed from the table), Mute 1 day /
  7 days / until lifted and Lift mute (`staff_chat_mute`), and write as the team (Send or Ctrl/Cmd+Enter, `staff_chat_send`).
  Every change goes to the staff log, an edit with its words before and after. **Live:** the page joins the public topic
  `hub-chat` for the members' `tick` and for `staff` (a report, a Keep, a mute) and reads only what changed since its last
  read (`hub_chat.changed_at >= the newest it has read less 5 s`, `hub_chat_changed_at`); a tick that brought nothing doubles
  the wait for the next (1.5 to 30 s); without the socket it reads every 15 s, with it every minute. `_chsPaint` draws only
  the items whose markup changed (keys `m:<id>`, `d:<day>`, `u:<account>` - never `'m'+id`: the split reads a short literal
  before `+` as a key prefix and pulled every m-key into the core), and the message being edited keeps its box and caret
  while its top line follows. The desk's data arriving repaints it by a built name (`_renderStaffTab`). A database before
  20261120233000 (no `changed_at`, 42703) is read whole each time and offers no Edit. `tests/community-chat.spec.ts`
  (`@staff:chat`).
- **Edits, for members** (20261120233000): `_chat_row` gains `ed` (edited by the team) and a `p_after` read of `chat_read`
  gains `edits`, the messages still shown that were edited in the last two days, so an open page swaps the words in place and
  marks them "Edited by the team" (`chtEdited`). Members never read the earlier words. `hub_chat_tick_body` sends the members'
  tick for an edit; `_chat_tick_staff` (`hub_chat_tick_staff`, `hub_chat_members_tick_ins/_upd`) sends the empty `staff`
  broadcast, which members' pages do not listen for. `hub_chat_edits` (RLS, staff read, written only by `staff_chat_edit`)
  keeps every earlier wording; like `hub_chat`, nothing deletes from it.
- **Privacy Notice:** a row, a legal-basis line (consent, asked with the first message) and a retention line (shown to
  members for 6 hours; kept by staff and not deleted), English and Arabic, PRIVACY_VERSION 2026-11-20, nobody asked
  again; the website's copy is synced from it. The notice says plainly that staff keep every message: keep it true.
- **Website:** micromobility.sa/club shows the same round button at the bottom corner of the members' area, opening
  the chat in the booking app (`ChatButton`, `chatHref`; no count, the site keeps no copy); the chat itself is the app's only.
- **Limits to know:** the free realtime plan counts every tick per listener (2 million messages a month, 200 sockets):
  1,000 messages a day read by 50 open pages is about 1.5 million a month. If the club outgrows it, lengthen the tick's
  answer or drop the tick for the page's own clock before paying for more.

## Club calendar (2026-11-18)

The user picked, 2026-11-18: "Club calendar: the Calendar row would also offer every upcoming Saturday ride and featured
session, not just the rider's own bookings. It uses the existing calendar address." Migration
`20261118211000_club_calendar.sql`; spec `tests/club-calendar.spec.ts` (F27's own `tests/calendar-feed.spec.ts` still holds).

- **Same address, one subscription.** The Calendar pop-up (`calendar-feed.js`) has a "Club sessions too" switch under Add to
  my calendar (the Wallet's `.cw-sw` look, `#calf-club`, `_calfClub`; words `CALF_T.club`), kept on the server:
  `calendar_feeds.club` (default off) written by `calendar_club_set(p_id, p_token, p_on)`; `calendar_link`'s `get`/`new`
  answers now carry `club`, and the switch shows only when they do (an older database: no switch). A replaced address keeps
  it. A refusal puts the switch back and says so; success says nothing.
- **What `calendar_feed` adds** when the row has `club` on (rows marked `club: true`, after the bookings): sessions shown to
  riders (open or full, or closed as Full, no waitlist: `_fbk`, not called off, not a draft, no timer) from today to 60 days
  ahead that are (a) a Saturday Social Ride, only for an active member, or (b) featured as the app's `_featured(s)` reads
  it (`_featOk` kinds: saturday, petromin, swim, defe5k, yoga, farm; `bike_slots._feat`, else `FEAT_KINDS`); never one the
  rider holds (waiting or active: it is in the feed as their booking; a waitlisted one does come as a club event); gendered
  ones to that gender only; members-only community sessions to members only; a private event (`required_tag_id`) to its
  tag's holders only. At most 60. Keep the kind lists in step with `_rideKind`, `_evMatch` and `FEAT_KINDS`.
- **Each club event** (`functions/api/ics.js`, `feedEvent` with `r.club`): UID `club-<session id>` (a session the rider then
  books shows once, as the booking), named and timed as a booking is, `FEED_WORDS` only (no new word); DESCRIPTION opens
  with the booking app's link to it (`/?ev=community&session=<id>`, the booking link first), URL is that link, no VALARM
  (`ev.alarm === false`) and no "show your ticket" line. Never a breakfast spot (the function reads no breakfast column);
  while `reveal_at` is ahead neither the place nor the meeting point (booking rows keep their meeting point, as before).
- The key stays as secret as before (body of a POST, no log line); the limits are the feed's own (60 per 5 minutes per
  caller, 60 an hour per key).

## Members book first (2026-11-18, migration 20261118210800)
The user: "Members book first: featured or limited sessions open to community members a few hours before everyone else.
It isn't worth money, and it makes membership mean something now that sessions sell out."
- **Stored**: `sessions.public_at` (timestamptz, null = no window) and the hours staff chose in `bike_slots._mfh` (3, 6, 12,
  24 or 48: `MF_HOURS`). Riders read `public_at` with the row (`list_sessions` is `setof sessions`; column grants too).
  `_mfAt(s)` is the window's end while it is ahead, else 0.
- **The database** (`_members_first_guard`, trigger `queue_entries_members_first`, BEFORE INSERT OR UPDATE OF status,
  session_id): while `public_at` is ahead, a rider's request (`auth.role()` anon or authenticated, not `is_staff()`) that makes
  a place or a waitlist row is refused unless the booking's account is `_member_active`: `MEMBERS_FIRST` (P0001), detail =
  `public_at` in UTC. The paths: `customer_create_booking` (and through it `saturday_book`, `farm_book`, `petromin_guest_book`,
  `partner_book`), `petromin_invite_book`, `customer_booking_update` (a move, a cancelled place taken back). A live row that
  stays on its session (a waitlist place moving up, a payment landing) is not judged again; a partner's own places
  (`mm.partner`), staff, the timer and the service role pass. `_session_published` starts the window when a session first
  opens (a draft, a timed opening) or opens with none yet: `now()` + `_mfh` hours; a re-open after Close keeps the one it had.
- **Staff** (Sessions part): a "Members book first" switch with "Members only for" on both forms (`_mfSessSwitch`, `#es-mf` /
  `#ns-mf`, `#es-mf-h` / `#ns-mf-h`), only on a session everyone may book (`_mfOk`, `_mfOkNew`: not a members-only Community
  session, not tag-gated). New: Open now writes `public_at` = now + the hours, Open at = `opens_at` + the hours, a Draft the
  hours alone (the server starts it). The editor (`_mfPlan`): a window the session has keeps its start (the hours may change),
  one switched on while open starts now, off (or members-only) is null; sent only when it changed; it says "Members only
  until <day time>" (`#es-mf-until`). `public_at` is in `SESS_EDIT_COLS` (Undo). A copied week, a fast clone and a clone start
  without it; a template push keeps each night's own `_mfh`. The table's status and the agenda say "Members first" while it
  runs (`_mfBadge`, `.ssx-mf`).
- **Riders**: it rides the booking window's path (`_bwOpensOn(s, mem)` is `{mf:1}` for anyone `_infoMember()` does not
  answer yes for), so whatever waits for a window waits for this: the date's card is greyed (`.sess-card-mf`: "Members book
  first", "Everyone from <day time>" under it with `data-bw`, so `_bwTick` repaints it when it passes), the Featured card says
  it, Details has its row and no Choose this date, Reschedule does not offer it. A member sees "Members first"
  (`_mfMarkHtml`, `.spots-mf`) on the date's card, the Featured card and the Community tab's next session and Coming up
  (`_hubMf`; `_hubOpen` asks `_bwOpen(s, 1)`). `MEMBERS_FIRST` is said by `_mfErrOf` (`_bookRefused`, `_errMessage`,
  `_rsRefused`). Words `mfMark`, `mfStatus`, `mfEveryone`, `mfRefused`, `mfFor`, `mfUntil`; the hours are `accVolHrs`.
- Tests: `tests/members-first.spec.ts`. The SQL was run twice on a local Postgres with stubs (`auth.role()`, `is_staff()`,
  `_member_active`). Website: not mirrored yet (it reads `public_at` from the same rows).

## People: Customers and Community in one section (2026-11-06)

The owner had them split on 2026-10-07 ("a separate customer management/dashboard page and a separate community
management dashboard page"); on 2026-11-06 the user asked to merge them and make them easy to get around.
- **One section, id `community`**, shown as **People** (`tabPeople`) at `/people`. `customers` is an alias only:
  `setStaffTab('customers')` opens People, `_parsePath` reads `/customers/*` and `/community/*` as People's pages
  (`/community/stats` still goes to Analytics, `/history/customers` to Activity), `_modIds` turns a section list's
  `customers` into `community`, `_tbMine` likewise for a saved tab bar. There is no `#tab-customers` any more.
- **Tabs** (`S.communityTab`, `setCommTab`; `setCustomersTab` calls it): Overview (`_pplOverview`, both old overviews'
  figures and lists), Accounts, Applications (+ Learning), Flagged, Tags, Badges, Titles, Activities, Birthdays,
  Wallets, Activity, Duplicates (admins). Flagged, Birthdays and Duplicates carry their counts, Applications none
  (the owner, 2026-11-06); the sidebar's People carries the pending requests (`_pplTabLabel`, synced on every People paint).
- **Members is a scope, not a page**: Everyone / Members / Not members (`_pplScopeBar`) above Accounts and Flagged is
  the accounts Member filter (`S.amMember` '' / 'yes' / 'no'), so saved views keep it and `_amScope()` reads it.
  The address names it: `/people/accounts`, `/people/members`, `/people/non-members` (`_subOf`/`_setSub`).
  `_pplGo(sec,sub)` ignores `sec` (old callers); its `'members'` opens Accounts with members only.
- **Find box** (`#ppl-q`, `_pplFind`) over every view: up to 8 accounts by `_dkXAcctHit` (name, phone, email,
  WhatsApp, Instagram); a pick opens the account window (`openAccountHistory`), which now also says the community
  side (`_ahCommHtml`: member since, an application waiting, or not a member).
- One renderer, `_renderPeople()`; `renderCommunity()` stays the repaint every write calls (`renderCustomers` is
  kept as its alias for the staff-part entry). The part is still `community` (`STAFF_PARTS.community`).
- Leaderboard and Statistics stay Analytics views `leaderboard` / `community` (`_anBoardPaint`); from People they
  repaint through `renderAnalytics()`, so `_commBoard` stays in the analytics part.

### People review (2026-11-06, migration 20261107120000)
- **Saved views start clean**: `_svPick` puts every key of the section back to its default first (`_n6pSvZero`: the
  noted `_stLoad` defaults, else the value at load, AM_FKEYS to ''), then lays the view on; Bookings keeps its ride.
- **The whole riding record** comes from `staff_customer_stats` (staff only, read-only, in `_READ_RPC`): one array of
  arrays, read at most every ten minutes while Accounts, Flagged, People's overview or Analytics is open
  (`_n6pCsEnsure`), laid over the device's counts in `_accStats` (`_n6pCsLay`, the larger wins) and in the window.
- **The account window is the profile**: an action bar (`_n6pAhBar`: call, WhatsApp, tags, wallet, badges, merge,
  new booking, copy link), read-only details (`_n6pDetails`; emergency contacts and blood type in one small read,
  `_n6pEmLoad`), staff notes on the person (`staff_comments` kind `customer`), the stage (`_n6pStage`) and the
  community side, which reads the applications itself. Its repaint signature (`_n6pAhSig`) carries the wallet, tags,
  badges, notes and applications; `renderCommunity`, `_amRepaintRow`, `_cwLoad` and `_bdgDlgPaint` call `_ahRefresh`.
  `/people/a/<id>` opens it (`_setSub` -> `S._n6pOpenAcct`, opened by `_renderPeople` once the list holds it).
- **Bookings shows the account's newest note** through one hook, `_n6pNote(e)`: in `statusCellHtml` and in the
  check-in drawer's `_hBadge`.
- **Stages** (New, First rides, Regular, Lapsing, Lapsed, Never rode, No-show risk): the `amStage` filter, the `stage`
  sort, a chip on each row and tiles on the overview, with two ready views for members who take ride news.
- **Duplicates** also match folded emails (Gmail dots and +tags, the Apple email), Instagram, WhatsApp and names folded
  across Arabic and Latin with the same last seven digits; each group says why. "Not the same person" keeps the group's
  ids in `staff_options` `dup_ok`. The merge dialog says what the kept account takes. Undoing a merge asks and takes the PIN.
- `tests/people-review.spec.ts`.

### People > New nationalities (2026-11-25, no migration)
The user: "on new nationalities/nationalities we don't have, add an invite button and include all buttons that can be added,
make it as a new section in people page". The customers from a nationality no community member holds (`_natNewRows`).
- **A group of its own** (`PPL_GROUPS` 'nationalities', `/people/nationalities`, `_pplNat` in the `peoplemore` part); the
  group's pill counts the new ones since Got it (`_nnFreshN`). The overview keeps only a bar while someone new waits (Show
  list, Got it: `_natNewBox`); the bell's `natnew` line opens the section. The search, filters, sort and layout are the
  box's as before (`_nnToolbar`, `cq_natnew_view`), plus an Invited filter (`S._nn.inv`).
- **Each person** (`_nnActs`): Invite (a WhatsApp chat with `NN_INV_MSG` in the language their nationality suggests,
  `REM_NAT_LANG`, linking micromobility.sa/community/registration?lang=; with no number it copies the message), Invite to
  a session (`_ivtOpen`), WhatsApp, Call, Copy message, Follow up, New booking, Open account, and Not invited once invited.
  Invited is staff_options `natnew_inv` ({id, by, at}, any staffer, `_optMerge`) plus an Action Log line; a rider who has
  not agreed to news is marked on the row. Message all opens the group dialog (`openSegmentActions`) on Message, as news.
- Tiles: to invite, invited, nationalities with no member, nationalities with nobody yet; the last listed under the list.
  `tests/nationality-new-alert.spec.ts`.

### The People round (2026-11-18, migration 20261118210000)
The user's picks from a list of new People features ("2 3 5 6 7 8"). All in People's part (`_prd*`, listed in
`_n6pAhLoad`), except the last bike, which is desk code. Strings start with `prd` (and `afu` for follow-ups).
- **Watch a person**: More > Watch on the account window (staff with People) puts the account on the staffer's own list,
  staff prefs `state.watch` (`[[customer id, since ms]]`, at most 100, `_prdWatchList`/`_prdWatchTog`). The bell kind
  `watch` (NT_KINDS, under People in Settings; `_ntKindsNow` calls `_prdBell` by a built name) has one line per ride they
  book and one per arrival, from the moment they went on the list and within two weeks. The Accounts filter `amWatch`.
  `_prdWatchTog` drops the bell's cache (`_ntkOut`); a pref changed another way shows within the minute.
- **Account owner**: `account_owners` (customer_id pk, owner_id, owner_name stamped by `_account_owners_stamp`, which
  refuses a staff account that is off). More > Owner (People change) picks from `staff_owner_choices()` (staff accounts that
  are on, not volunteer or door); the Account part shows the owner once set. Accounts filter `amOwner` (a main filter):
  My people (`_prdMe`, the signed-in staff id), Has an owner, No owner, each owner by name.
- **Follow-ups for someone**: `account_followups.assignee`. The Follow up pop-up's "For" starts on the account's owner;
  the list shows "For X" and has a Mine view; the bell's `fup` lines go to the staffer a follow-up is for, and to everyone
  when it is for nobody. The Dashboard and the People count still count them all.
- **Family links**: `account_family` (customer_id pk, family_id uuid, role parent/child/none). More > Add to family (and
  the family's own button) finds an account by the find box's rule (`_dkXAcctHit`); someone already in another family brings
  that family in. The Account part lists the family with each one's role (a select for People change) and Book for the
  family: the walk-in form with this account first and the rest as its other riders, each carrying `custId`, which
  `_wiInsertRiders` links before `_linkCustomer` (a changed name drops it, `_wiSync`). Removing one of two removes both.
  Staff only: members never see each other (the rule of 2026-11-04). Accounts filter `amFamily`.
- **Rides with** (`_prdWith`, the Stats part): the people on the same group or account booking, ride after ride, from the
  rides the device holds; the person's own row is the one under their name; an account opens its window.
- **Last bike** (`_prdLast`, `_prdLastTxt`, `_prdLastCi`; desk core): the type, size and bike of the newest ride that
  started, the person's own row first, leaving out the night being checked in. In the window's Stats facts and in the
  check-in drawer's `_hBadge`, only on the account holder's own booking.
- **Download their data** (admins, More's record group): `staff_customer_export(p_id)` returns the account row and every
  row of every table with a `customer_id` (bar `customer_owner_pwd`, `customer_handoffs`, `push_outbox`, `pii_reveals`), plus
  the staff notes on the person; keys like password hashes, tokens, the feed key and push keys are stripped by name. Saved
  as `<name>-data-<day>.json`; one Action Log line and one personal-data export line (`_piiExport`).
- The two tables are small and read whole (`_prdLoad`, five minutes; a failed read again after a minute); a missing table
  says "Waiting for the database update". `tests/people-round.spec.ts`.

## A Community member's profession and company or school are required (2026-12-06, migration 20261206170000)

The user, 2026-12-06: "force community members the next time they open the website or login to ask them for their
profession and company/school unskippable".
- `_customer_asks` asks `'profession'` and `'workplace'` of every live Community member (tag_saturday) with none on
  file, as the Instagram and the sport: the check-up opens at sign-in and when the site opens signed in (`_commAskCheck`),
  Log out is the only way off, and `customer_create_booking` refuses the member's bookings meanwhile (FIX_FIRST).
  `customer_fix_save`'s "I don't have one" never clears a member's profession or workplace.
- Client: `MEMBER_REQ` (`instagram`, `profession`, `workplace`) drives `_fixOwnAsk` / `_fixMayNone`: no "I don't have
  one" for a member; an account that is not one keeps it for a staff flag. `_fixGate` reads `commAccess()` for any of them.
- The workplace field reads "Company or school" everywhere (`accWorkplace`, `accWorkplacePh`, `errWorkplace`, eleven
  languages; the website's AccountMenu.words.ts too, where `lib/fix-pages.ts` sends both asks to /account/about).
  Tests: `tests/community-profession-required.spec.ts`.

## Competing in a sport (2026-11-10, migration 20261110233000)

The user: "add a question and keep as a field in all accounts and force it on community members the next time they
open or sign in the website, Do you compete in a professional/amateur capacity in a sport? yes or no and the answers
if yes be" the 74 Saudi sports federations and committees (in ten groups).

- **Database**: `customers.sport_competes` (null = not answered) and `customers.sport_federations` (codes, one or more,
  only with a yes; check `customers_sport_answer`). `_sport_feds()` is the one list of codes (a code is never renamed:
  answers keep it); `_sport_clean(text[])` keeps a yes's codes once each in the list's order, null when one is unknown.
  Staff read and edit both under RLS (select + update to authenticated). `customer_sport(p_id, p_token)` -> (competes,
  federations, asked) and `customer_set_sport(p_id, p_token, p_competes, p_federations)` (BAD_INPUT `sport` /
  `sport_feds`). `_customer_asks` asks `'sport'` of every live Community member (tag_saturday) with no answer, so the
  check-up opens at sign-in and `customer_create_booking` refuses their bookings (FIX_FIRST); `customer_fix_save` takes
  `{"sport": {"competes": true, "federations": [...]}}` or `{"sport": {"competes": false}}`. `_purge_old` clears both.
- **App**: `SPORT_GROUPS` ([English, Arabic, [[code, English, Arabic], ...]]) beside `BLOOD_TYPES`; names are English
  and Arabic only (the other languages show the English, like city names). One question block `_spQHtml(scope, …)`
  (Yes / No, then chips with remove buttons and a grouped select that adds one) for three scopes: `fx` (the check-up,
  `S._fix.v.sp`), `acc` (My Account, `S._spAcc`) and `cf` (the staff account editor, `S._cf.sp`); `_spSet`, `_spAdd`,
  `_spDrop` redraw only `#<scope>-sp-q`. In the check-up `'sport'` is a `staff:false` FIX_FIELDS entry (never a staff
  flag) and in FIX_EXTRA; alone it is its own pop-up (`_fixSpHtml`, `g.spOnly`: No saves at once, Yes opens the
  federations and Save), with other asks it is one item of the list. My Account's card (`_accSpHtml`, `saveSport`) is
  every account's, hidden before the migration. The staff editor reads it with the row (`_cfSpHtml`, `_cfSpVal`) and
  writes it only once read and answered. Privacy Notice 2026-11-10 has a row (no re-ask). `tests/sport-question.spec.ts`.
- **Other and the sports staff add** (the user, same day: "add an option called other that opens a text field ... and
  add this choice later on to the list"): the code `'other'` with `customers.sport_other` (2-60 characters, there exactly
  when `'other'` is a code; `_sport_other_clean`); the box opens under the chips (`#<scope>-sp-other`, `_spOtherIn`,
  `_spOtherVal`). `sport_options` (codes `x_...`, English and Arabic names) are the sports staff added; everyone reads
  them through `sport_option_list()` (`_spOptsLoad`, `S._spOpts`, offered under "More sports" after the user's groups,
  then Other). Valid codes are `_sport_codes()` (the 74, the added ones, `'other'`), checked by the trigger
  `customers_sport_answer` (`_sport_answer_check`), which also stamps `customers.sport_answered_at` (not when
  `staff_sport_option_add` moves written answers: `mm.sport_move`). `_spClean` keeps an `x_` code it has not read yet.
- **Analytics > Sports we have** (`anView` `'sports'`, host `#an-sp-host`, `_spAnLoad` / `_spAnData` / `_spAnPaint`; the
  user: "add to reports as an option called sports we have and graphs and stats on it", "add as much analytics options
  as you can for it"): its own read of the answered rows (ten minutes), against `S.customers`, their tags and their
  rides. Filters all / Community members / not members and everyone / male / female (`S.spAnF`); eight figures; Yes-No,
  by group, sports per athlete, by gender (with each gender's Yes rate), age, nationality and preferred bike, answers by
  week (`sport_answered_at`); athletes' riding against everyone else's; by federation with the names behind each (opens
  the account); what was written under Other with Add to the list (`_spAnAddDlg` -> `staff_sport_option_add(p_name_en,
  p_name_ar, p_from)`: the sport joins the list and the accounts that wrote it, in any case, move onto it); two CSVs.
- **Website** (mm-platform): the same pop-up in the account area's chain of gates and a card on the account page.

## Ask (2026-11-13, migration 20261113010000)

The owner (2026-11-13): questions put to an audience under one link, micromobility.sa/ask. "Force everyone to sign in
before answering so we know who wrote what", "only show answers that were approved", "let us add questions and specify
who we want it to be visible for and for how much time". Three parts: the database (here), the pages (the website,
`apps/web/src/app/[locale]/ask`, `components/ask`, `lib/ask.ts`) and the staff section Ask.

- **Database**: `ask_pages` (slug, 6-digit code, audience `link` / `accounts` / `tags` with `tag_ids`, `not_tag_ids`,
  `only_gender`, `min_age`, `max_age`; status `draft` / `live` / `ended`; `opens_at`, `closes_at`, `after_close`
  `results` / `hidden`; `pace`, `round`, `look`, `block_words`, `ver`), `ask_questions` (14 kinds: cloud, open, qa,
  choice, scales, ranking, points, grid, number, pin, form, quiz, quiz_text, info; `config` checked by a trigger;
  `moderated`; `results` live / answered / closed / staff; `open`), `ask_answers` (always an account's: `customer_id`;
  `status` pending / approved / rejected), `ask_votes`, `ask_reactions`, `ask_secret`. No table is open to anon; staff
  read with `_staff_mod('community', false)` and write with `_staff_mod('community', true)`: whoever opens People opens
  Ask, and no section id was added to `staff_set_access` (it refuses ids it does not know).
- **In the booking app** (2026-11-13): members answer the same pages in the Community tab (section "Ask in the
  Community tab", `member-ask.js`).
- **Riders** call only functions: `ask_list`, `ask_code`, `ask_page`, `ask_live`, `ask_screen`, `ask_send`,
  `ask_unsend`, `ask_vote`, `ask_react` (definer, `_cust_token_ok`). A public result never names anyone and never
  holds a pending or rejected answer. `ask_live` and `ask_screen` take a key: the page's `rk` (given by `ask_page`,
  good for 6 to 12 hours) or its permanent screen key (staff's link). A page's `ver` moves on every change riders can
  see; a poll with the same `ver` gets `same: true`. A written answer (`cloud`, `open`, `qa`) takes any length: its
  question's `max_len` is not read (20261114210000_ask_answers_any_length), only a 2000-character ceiling in `ask_send`
  and `ask_answers.body` that nothing on screen names (`AK_TEXT_MAX` in member-ask.js, `ASK_TEXT_MAX` on the website);
  the boxes have no count of what is left. The typed quiz (`quiz_text`) keeps its own `max_len`.
- **Staff**: section Ask (`/ask`, `renderAsk` in the `ask` part, `staff-parts/ask.js`; the rail's number is
  `staff_ask_pending` through `_askCount` in the core). A page has Setup, Answers, Results and Stats; the open page and
  its tab are in the address (`/ask?ask=<id>.answers`, `_askAddr` in the core), and once a page has been reset a round
  picker (`#ask-round`) scopes Answers, Results and Stats. Setup is a draft written on Save (the page, then each
  question; table writes through `_wr`); Start, End, Reset results and a question's "Taking answers" go through
  `staff_ask_control`. Setup also holds who a page for accounts leaves out (`not_tag_ids`, `only_gender`, `min_age`,
  `max_age`), the blocked words (`block_words`, 200 of 40 characters), the Look, the Pace (`self`, or `live`: staff
  put one question on screen at a time) and Duplicate (a draft copy with every question, its config, look and
  picture; no answers). The question pop-up offers all 14 kinds; a right answer is set on choice and number
  (optional), pin (optional, `correct {x, y, r}`: x and y shares of the picture's width and height from its top-left,
  r a share of its WIDTH), quiz (`correct`, required) and quiz_text (`accept`, required). On a live-paced page Results
  opens with the presenter's strip (`_askLiveHtml`: the question on screen, its quiz clock, Previous / Next, Close /
  Open, Reveal / Hide, Show now on each question), every control a `staff_ask_control` call drawn only after the
  database said yes; Reveal also closes the question (the database's rule). Answers approves, rejects, corrects and
  deletes (`staff_ask_review`, table updates), reading `ASK_PAGE` (300) answers at a time with the waiting ones always
  whole. Results draws each kind, the board (`staff_ask_page.board`, names in full: staff only), "Who answered what"
  and the CSV (points and seconds on a quiz page, a column per form field). Hide (the user, 2026-11-15: "add a hide button for ask answers to hide unwanted
  answers") sits on each word of a cloud and each open answer or question from people in Results (`_askHide`, keys
  `askHideA` / `askHideOf`; not in Stats' group-by-group drawings): hidden is Not approved, so the page, the big screen
  and the booking app drop it at their next poll (the page's `ver` moves) and Approve in Answers brings it back. A word
  hides every approved answer of the round on screen with its `norm` (one table update; the key read from an answer held
  here, else by the words shown), a written answer goes by its id through `staff_ask_review`. No database change. An
  answer still waiting has the same Hide in Answers, in the place of Reject (the user, 2026-11-15: "add a hide button
  for non approved answers in asks"; `_askHideW`, class `ask-hide-w`): it is `staff_ask_review` rejected, the row leaves
  Waiting at once and the keyboard moves to the next Hide; an approved answer keeps Reject there, and the bulk bar keeps
  Reject N selected. Stats is `staff_ask_stats` (tiles, reach,
  by day and hour, gender, age, community, nationality, language) and one question group by group
  (`staff_ask_segment`). Strings: 336 keys named `ask*` travel with the part (`lang/staff-ask-<code>.json`).
- **The answers report builder** (the user, 2026-11-14: "let me be able to extract a report with the answers for each ask
  question with a report builder with all possible fields to include in the report"): Report builder on a page's top
  bar and beside Export in Results (`_akrOpen`, functions `_akr*`, keys `askRb*`, options `cq_ask_rep_opts`, saved setups
  under report `ask`). Each row is an answer or a person; every answer field and every account field (with both
  emergency contacts through `_emFetch` and the sports) is a column, plus a column per question and per form field.
  Sections: the summary, each question's results counted from the answers the filters keep (approved by default), the
  same group by group (Split results by an account field or the option picked in another multiple choice), the quiz
  board and the list. The round on screen, another or all of them; the answers are read whole (`staff_ask_answers`,
  3000 at a time) and kept a minute so the live preview does not read them again. Spec: tests/ask-report.spec.ts.
- **The look** (second pass, 2026-11-13): `look` is free jsonb on a page (`theme` light / dark / green / sand,
  `palette`, `cover`, `thanks_en`, `thanks_ar`, `layout` steps, `screen` `{qr, count, rotate}`) and on a question
  (`viz`, `palette`, `sort`, `values`, `total`, `limit`, `case`, `angle`, `size`). The website reads it in
  `apps/web/src/lib/ask-look.ts` and takes the FIRST value of each list for one it does not know, so a first value is
  never written and a key these screens do not know is kept. Three lists must stay equal to the website's:
  `ASK_PALETTES` (six palettes of six colours), `ASK_VIZ` (the charts of each kind, the first its default) and
  `ASK_LOOKS` (which choices a chart takes). A page's `look.reactions: true` shows the reaction buttons. A picture (a page's cover, a text slide's) goes into the `site` bucket
  under `ask/` the way the website editor's do and is kept as `https://micromobility.sa/media/ask/<file>`; the bucket
  takes an upload from an admin only.
- **No code** (the user, 2026-11-13: "i don't want the ask page to need a code to be able to access it"): the 6-digit
  code is on no screen, staff's or the website's, and `look.screen` has no `code`. The column and `ask_code` stay in
  the database, unused. Never bring a code box back.
- **Traps**: the migration is pure ASCII (non-Latin characters are built with `chr()`); a stale staff save cannot move
  `ver` or `round` backwards (trigger); an age rule shuts out an account with no birth date; `ask_code` answers null
  past its meter (30 tries in 10 minutes a network) as for a wrong code; in customer-half or core code a quoted
  one-letter word joined with `+` reads as a string-key prefix to the build (use `.concat`).
- **Tests**: `tests/ask.spec.ts` (`@staff:ask`); the functions' attributes are in
  `supabase/checks/security-attributes.sql`. Never write the name of the product it resembles in code, strings or
  commits.
