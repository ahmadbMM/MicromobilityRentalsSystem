# Badges

## Badges staff give (2026-09-29)

Migration 20260929000000: `badges` (the catalogue) and `customer_badges` (who holds which, with a note
the rider reads, the ride and who gave it), both staff-only; admins change the catalogue (RLS
`is_admin()`), any staffer gives and takes back. A badge is DRAWN, never an emoji (the owner):
`badges.icon` names a glyph in `BDG_GLYPH` and `color` one of `BDG_COLORS`; `_bdgMedal` puts it on
the hexagon. `BD_SYS` maps the app's sixteen slugs to icon, colour and translation key (`t(key)` the
name, `t(key+'D')` how it is earned); the first nine are also earned by riding (`_mrBadges`). Staff
give from a rider's Badges button in Customers > Accounts or Community > Members (`_bdgOpen`) or to everyone checked in on a
ride from Community > Badges (`/community/badges`, `_commBadges`); take-back and delete ask on a second
tap (`_bdgArm`); every badge in that dialog has an "i" (`_bdgInfoBtn`, the bike type's `type-info-btn`) opening
what it means, how it is earned and its dates under it (`_bdgInfoPanel`). The rider reads theirs through `customer_my_badges` (token-checked; an account merged
into theirs counts) on the account page, given ones first; the newest pops up once per device, and only
while new: given in the last three days (`_bdgCelebrate`, `cq_bdg_seen_<id>`, `_bdgFresh`/`BDG_FRESH_MS`,
2026-11-09: device memory alone popped every badge held from before on a new phone, another browser, or after
Safari wiped the site's storage). The app-worked badges in `BDG_CHEER` follow the same rule (`_bdgProfCheer`):
an event badge carries its first session's day as `at` (Blood Donor the donation's time), Race Ready pops only
when the rider's own save fills the profile (`_bdgProfNew` in the account save, photo, profile gate, fix-up and
height saves; never a profile read that arrives full), a Recruiter level only when the friends who rode outgrow
this device's last count (`cq_bdg_recn_<id>`; the first count a device sees is only noted). Without the tables the Badges button is hidden and the tab says
so; without the function riders see the ride badges only. `tests/badges.spec.ts`.

More ride badges (migration 20260929010000, the research shortlist): Back on Track (hidden until
earned), Safety Car / Endurance (6 / 12 weeks, one quiet week in four forgiven, `_bdgRuns`), Triple
Crown (three `_rideKind`s), Slipstream / Paceline / Peloton (5 / 15 / 30 `saturday` nights, each tier
shown once the one before is earned), Clean Sheet (10 nights in a row with no no-show), Works Team
(3 `petromin` nights) - counted in ride NIGHTS, not rows. Dated badges keep `badges.rule`
`{rides, windows:[{from,to}]}` (YYYY-MM-DD once, MM-DD every year, may cross New Year; checked by
`_badge_rule_ok`), edited in Community > Badges (the app's seasonal ones: dates only); riders read
them through `badge_seasons()` and see one while its window is open or opens within 30 days
(`_bdgSeason`). Winter Series, Ramadan Nights (Umm al-Qura windows to 2028 - move a day after the
sighting) and Founding Day ship dated. A badge once earned stays: Hot Streak reads the best run.
Badges count a ride only once it is marked Paid or is on a free ride, a bike owner's (`Own`) once checked in (`_bdgRode`;
the owner, 2026-10-02 - Road Carbon too; National Day 96 stays paid or not, as it shipped); the
staff Badges dialog passes the account to `_mrBadges`, so Race Ready shows there as earned too.
The T100 race badges (migration 20261008120000, the owner 2026-10-08): `t100` / `t50` / `t25`, one per race distance in Jeddah,
staff-given only (the races are not ours, so nothing in the bookings says who finished); since 2026-10-09 drawn as finisher
medals on a ribbon with the race's name struck on them (`BDG_RACE` / `_bdgRace`, gold / silver / bronze whatever the row's colour,
not in the icon picker), listed in `BDG_GIVEN_SYS` after Race Spirit; the website mirrors them (ride-record.ts GIVEN_SYS, Medal.tsx).
Since 2026-12-30 (migration 20261231100000; the user: "get how many races will there be and change their badges ... i don't think
there will be 3 types of triathlons and add a badge for the t100 run race") they are the races t100triathlon.com lists for the
Saudi Arabia T100: `t100` (100km Triathlon), `t100_sprint` (Sprint Triathlon) and `t100_run` (the 5 km and 1 km runs, one badge).
`t50` and `t25` are retired rows (nobody held them) and gone from the code. Drawn by `BDG_T1` / `_bdgT1`; T100 brings the Sprint, the run stands alone.
The Ironman badges (migration 20261114070000; the user, 2026-11-13: "add a new half iron man and full iron man badges", then
"ironman 70.3 ironman 140.6"): `ironman_703` / `ironman_1406`, staff-given only like the T100 ones, the same `BDG_RACE` medal
on a red ribbon (its fifth item) with 70.3 in silver and 140.6 in gold, one ladder of two levels (140.6 brings 70.3), catalogue sort
88 / 89, seen greyed by every rider. Not in `BDG_GIVEN_SYS`: that list only speaks where the database has no badge_catalog,
which every database has had since October, and leaving it alone keeps the badge-count specs' totals. Website: Medal.tsx RACE,
ride-record.ts SYS and LADDERS, RideRecord.text.ts and the language files.
Since the same day ("change the design to include the ironman logos with the total distance of the race besides it or under
it"), `BDG_RACE`'s sixth item draws the IRONMAN M-Dot (`BDG_MDOT`, the mark's block M and dot in its red #e31837) over the
distance instead of the name alone; Medal.tsx `MDOT` is the same path. And ("let earning the full ironman automatically award the
half ironman") migration 20261114100000 adds trigger `customer_badges_ironman_half` (`_badge_ironman_half`, invoker): any 140.6
written to customer_badges puts the rider's 70.3 in beside it, on top of `_bdgWithLower` in the app.
Given by themselves since 2026-12-30 (migration 20261231130000; the user: "make sure all badges that can be given automatically
are being given automatically"): Volunteer on any volunteer hours, on an event or not (`_vol_badges`); Super Licence when the
account's own holder has every Learn to ride skill ticked (`_badge_learn`, trigger on learn_progress; another learner on the
sign-up is staff's to give); the Scrutineer ladder from the rider's own bike reports marked resolved (`_badge_reports`, trigger on
bike_reports; a return's own report does not count). Rows written there carry awarded_by 'system' and only those are taken back.
The catalogue keeps them `auto` false: that flag is for the badges `_mrBadges` works out, and staff may still give these. And
`_bdgRode` counts a night never closed out: checked in, paid or free, the day over (`_bdgOver`); the booking is not touched.
The monthly challenge, the staff challenges and the club goals count it too (migration 20261231140000, `_hub_rode`: done, or checked
in and the day over; paid was never asked there). So do the Saturday recap and the year card (20261231150000), and kudos, the staff
first-ride and came-back numbers and the first-timers going to a coming session (20261231170000). A new Community count uses `_hub_rode(q.status, s.session_date)`, not 'done'.
The Friday Ride ladder (migration 20261231120000; the user, 2026-12-30: "create badges for friday rides for the number of time
attended the same way other signature rides are"): First Light, Second Wind, Breakaway, Tempo, Echelon, Road Captain, Queen
Stage, Monument at 1, 2, 3, 5, 10, 25, 50, 100 Friday Rides (`fri` in `_mrBadges`, glyph `sunrise`, the Saturday ladder's
colours), each day once, no-shows out; a session not in the device's list counts by its id's `-fr`. Not held only: every rider
sees the ladder to earn. The share picture's day comes from `SHR_FRIS`. Website: ride-record.ts, share-days.ts.
The Saturday roster's marks (staff) stay Saturday's.
Rode the ALVAS TT Bike (`alvas_tt`, migration 20261231110000; the user, 2026-12-30: "add a new rode the ALVAS TT bike badge on top of
the rode the carbon club one"): the level over Carbon Club (`BDG_LADDERS` `['carbon','alvas_tt']`), so it brings Carbon Club. Staff-given and
seen by every rider: no booking says which bike model was ridden. Own drawing `_bdgTt` (icon `alvas_tt`, Medal.tsx the same).
The same day: Super Licence (Learn to ride's badge) became held only, and a dated badge (`_bdgSeason`'s `near`) is out of sight until a
week before its window opens and again once it closes, except for a rider who earned it. Staff always see every badge.
Badge ladders (the owner, 2026-10-09, "the same way it's done in clash of clans achievements"): `BDG_LADDERS` makes
First Lap > Grid Regular > Podium Pace > Corniche 25, Hot Streak > Safety Car > Endurance, Rolling Start > ... > Hall of Fame,
Perfect Week > Perfect Month and T100 Sprint > T100 the levels of one badge each. The rider's page folds each into one tile
(`_bdgFold`: the top level reached, level dots, the next level's progress; the popup lists every level, `_bdgLevelsHtml`).
A level held - earned or given - brings every level under it (`_bdgClimb`): T100 given shows T100 Sprint as held, in the
staff dialog as "Comes with a higher level", and `_bdgAllHolders` counts them. Display only: the catalogue and
`customer_badges` keep one row per level, so staff give, take back and count each level as before; nothing is stored
for a level that comes with a higher one.
Talent Scout (`talent_scout`, migration 20261112160000; the user, 2026-11-12: "a new badge for helping hire a micromobilian
make only visible for its holders", then: "its for helping someone from the community get hired outside of micromobilty, or helped
him get a job", words in migration 20261112190000): staff-given, a work pass on its lanyard (glyph `pass`) on the gold medal. A rider sees it only
once they hold it: `BDG_HELD_ONLY` keeps it out of the greyed staff-given badges under Badges to earn, so out of Request a badge
too (the website's `HELD_ONLY` in `lib/ride-record.ts` the same). A new staff-given badge that should stay out of sight goes in that set.
Drove the MicroVan (`microvan`, migration 20261230160000; the user, 2026-12-30: "add a new badge called Drove the MicroVan for driving
the micromobility van ... i want the badge to have the van in it", with two photos of the van): staff-given, held only (`BDG_HELD_ONLY`, the
website's `HELD_ONLY`, and `held_only` on its row). It has a drawing of its own, not a glyph: `_bdgVan` (icon `microvan`, the website's
`Medal.tsx` the same) - the black van facing left, the green M running into its stripe, "micro mobility" in white on the panel, on a green
medal with MICROVAN under it. Every fill is written on its shape and there is no `<g>` (`.bdg-m g` would paint it one colour). Not in the
icon picker. Words `bdgMicroVan` (+D, +A) in sixteen languages. `tests/badges.spec.ts`.
Who sees a badge is a switch on every badge (migration 20261112223000; the user, 2026-11-12: "add a switch to all badges that has
to do with the visibility of the badges to customers and members"): Community > Badges, "Customers and members see it", admins only
(the catalogue's RLS), `_bdgVisSet`. Off = `badges.held_only` true: only its holders see it (never greyed under Badges to earn,
never offered to request); badge_catalog carries `held_only`, and `_bdgHeldOnly(b, def)` reads it in `_mrBadgeList` for the ride
badges and the staff-given ones alike. Where the catalogue has no `held_only` (a database before that migration), `BDG_HELD_ONLY`
is the start: the event and surprise badges `_mrBadges` marks `hide`, Talent Scout and Swimming Instructor - the same list the
migration switches off. A held badge always shows to its holder. Swimming Instructor (`swim_instructor`, same migration; the user:
"create a swimming instructor badge to only be [visible] to it's holders"): staff-given, a swimmer's front crawl (glyph `swim`)
on the blue medal, switched off from the start.
2026-10-12 (migration 20261012120000, the owner: "put levels and multiple badges in each one"): the staff badges are ladders
too, five levels each (raised the same day: "1 5 10 are too low") - Marshal > Senior Marshal > Chief Marshal > Clerk of the
Course > Race Director, Pit Crew > Pit Boss > Crew Chief > Team Manager > Team Principal, Green Flag > Clear Track > Track
Guardian > Flag Bearer > Track Legend, Scrutineer > Tech Inspector > Chief Scrutineer > Technical Delegate > Chief Engineer,
Race Spirit > Fair Play > Heart of the Race > Ride Ambassador > Soul of the Ride (1/10/25/50/100), Champion > Repeat Champion
(slug hat_trick) > Grand Champion > Dynasty > World Champion (1/5/10/25/50); each level's line says how often, staff judge it - plus the new staff-given Bike Owner > Road Bike Owner >
Carbon Owner (a bike bought from MicroMobility; nothing in the data says so) and Front Row > Pole Position > Pole Master > Grid Leader > Pole
Legend, earned by riding: nights first in the queue that were RIDDEN (`_bdgRode`; 1/5/10/25/50) - a #1 no-show no longer earns it. Every
staffer gives any non-retired badge, earned ones and Squad Captain / Fuel Stop included (`_bdgCanGive`, the owner: "make
the staff able to give any badge for whoever they want").
The distance ladder (migrations 20261016120000, 160000, 180000; the owner 2026-10-16): 20 km Club > 40 km Club > 70 km Club >
100 km Club (`km20`..`km100`), earned by the LONGEST SINGLE ride, never the kilometres added up ("the distance in one ride not
the total"): a Saturday social ride ridden (`_bdgRode`) is its group's distance (`_rgKm`: the ride's own `_km`, else 20
Beginners / 40 Intermediates; no group = Beginners), so a Beginners ride is 20 km Club and an Intermediates ride 40 km Club;
70 and 100 need a ride staff set that long. Cycling only (the owner): runs and other kinds never count. Words: "Cycled N km
in one ride", never "community rides".
Staff see an account's badges (given + earned by riding) in its history window and its editor: the core draws only the empty
section (`_bdgSecHtml`), and `_bdgStrips` - a stand-in into the Community part - fills it, again after every badge load or change.
`list_sessions` also returns nights a rider rode (status done), so a lapsed member keeps the kind of
their past members-only rides.
Race Ready (`complete_profile`) is earned at 100% on the account page's profile meter (`_profPct`,
shared with the meter) and drawn `special`: gold into green, an inner ring, a shine on the chip and a
glow in the popup (`.bdg-sp`, `.mr-badge.special`; the table holds 'gold', `_bdgCol` maps app badges
to the app's colour). It pops up once, when the rider's own save fills the profile (`_bdgProfNew`, `_bdgProfCheer`). Every app
badge's popup has an about line under its name (`key+'A'`, `_bdgAbout`) saying what it means, above
How to earn (`key+'D'`).
National Day 96 (`national_day_96`, migration 20260929020000) is earned by a check-in (done or on the
bike, paid or not) on the `snd96` ride, shown only to those who rode it, drawn `national` (the
greens, `BDG_SPECIAL`; `_bdgSpCls` gives a special chip `special sp-<colour>`, whose colours are CSS
variables) and popped once (`BDG_CHEER`).

## Badge requests (2026-11-08, migrations 20261108210000 and 20261108230000)

The owner: "add a button on badges for customers to request a badge and adding a proof either a pdf or an image as optional
and a comment too optional", and the same day: "i want the images or pdfs attached in request a badge to be deleted after the
approval or request of staff, i want each badge when clicking on it to have its details and request button if the customer
didnt have it, make a dedicated section for it in staff website".

Riders: any badge the account does not hold, earned by riding or given by staff (until the second round, only `!auto` ones),
every ladder level not reached yet (`_bdrChoices`, `_bdrAsk`: in the catalogue and not on; a badge hidden until held is never in
the list, so never offered), from **Request a badge** under the badges (`_bdrMineHtml`) or **Request this badge** in a badge's
popup (`_bdrPopHtml`, the ladder's next level), under the badge's details. The dialog (`_bdrPaint`, in `#confirm-modal`) takes
the badge, an optional comment (500) and an optional proof: a picture made small as a Victory Lap receipt is, or a PDF of 2 MB
at most whose bytes start `%PDF` (`_bdrFile`), sent as a data: URL through `customer_badge_request` (token-checked; refuses a
retired badge, one held, or an eleventh request waiting; one request waits per badge and sending again replaces it).
`customer_my_badge_requests` gives the rider theirs (waiting, or answered in 60 days): a tile waiting shows a clock, its popup
says when it was asked, a declined one shows staff's note and Ask again. Without the functions (`S._bdrOff`) nothing offers a
request; without the catalogue neither. The website's My Account follows (mm-platform `lib/badge-request.ts` `canAsk`).

Staff: **Badge requests is a section of its own** (`data-stab="badgereq"`, `#tab-badgereq`, `/badge-requests`, G then R; under
People on the rail, with the waiting number), drawn by `renderBadgeRequests` in the community staff part (it shares the badge
code) and a staff entry point (`_secPolls`, which the customer half holds, reloads `_bdrLoad` for the rail's count). Roles and
account lists that open People open it (`ROLE_TABS` manager and owner, `_modIds`); People > Badges no longer carries requests.
Each row names the badge, its level, and its how-to and meaning lines (`_bdrDescHtml`; the user, 2026-11-13: "show me the
description of every badge requested"). Waiting / Given / Declined / All pills, a search (name, phone, email, badge, comment, note, who answered), and Filters: badge,
proof, order (`_bdrV`, `_bdrShown`); 40 rows at a time. `badge_requests` (staff-only RLS) is read without the proof (`BDR_COLS`,
the newest 1,000), each proof read alone when opened (`_bdrProof`: a picture shown, a PDF opened in a tab through a blob: link,
since the CSP frames none). **Give** claims the request first (`_bdrAnswer`: `status=eq.pending`, so two desks never both
answer; an empty claim says another desk did) and then writes the badge with the levels under it (`_bdgWithLower`); one
already held only closes the request. **Decline** asks on a second tap. Both send the note the rider reads and both undo
(`_bdrReopen`).

**The answer deletes the proof**: `_bdrAnswer` sends `proof: null` with the answer, and the database clears it whatever answers
(`badge_requests_drop_proof`, a before-insert-or-update trigger: a row not pending holds no proof); `_badge_proof_purge`
(pg_cron `mm-badge-proofs`, daily) is the net. `proof_kind` and `proof_name` stay, so an answered row says "Proof deleted" and
offers nothing to open; an Undo reopens the request without it (opening it says so). The Privacy Notice says the proof is
deleted as soon as our team answers. `tests/badge-requests.spec.ts`; the stub answers the table and both functions as an
empty database that has them.

**Hide (2026-11-13, migration 20261114120000).** The owner: "add an option to hide badge requests in a hidden section". Every
row has Hide (a waiting one beside Give and Decline, an answered one beside its proof line), which sets `hidden_at` and
`hidden_by` (`_bdrHide`, `_bdrHidePut`: painted first, put back when refused, with an Undo). A hidden request keeps its
status but leaves its pill, All, the rail's number, the bell and the bulk selection (`_bdrSt` reads `'hidden'` first), and
waits under the **Hidden** pill, dimmed, with when and by whom; Unhide puts it back. A waiting one can still be answered
there. Display only: the rider's functions never read the columns. Until the database has them the requests are read
without them (`S._bdrNoHide`) and Hide says "Waiting for the database update". The words are the application Hide's
(`apHideBtn`, `apUnhideBtn`, `apHidden`, `apHiddenOn`, `apHiddenToast`, `apUnhiddenToast`).

## Titles and the Community page (2026-11-02)

Migration 20261102200000. `titles` (admins' catalogue: English and/or Arabic name, a `BDG_COLORS` colour, `auto_rides`; both columns stay NOT NULL, so `_ttSave` stores a name typed in one language in both and `_ttEdit` opens it with only that box filled),
`customer_titles` (staff give, optional `expires_on`) and `member_prefs` (the title the member's account shows, written only
through `customer_title_prefs`; `hidden` is no longer read). Staff work in Community > Titles (`/community/titles`, `_commTitles`). An automatic title
counts Saturday nights when read and stores nothing. The member's card on Account is `_ttMinePaint`. The Community page (`/members`, not `/community`, which is a staff
address; `renderMembers`) has its own tab in both menus, shown only to members (`_commNavPaint`, on the members gate's `_infoMember`); a non-member opening the address is sent away.
**Members see nothing about each other (2026-11-04, migration 20261104120000):** no customer-facing read may return another member's name, title, badges, rides, kudos, squad, photo or buddy. `member_directory` stays only as the page's "is this a member" gate and returns an empty list. Anything that would break this rule also needs a row in the privacy notice. The one exception is the mentorship programme (2026-11-13, the user's own request): an open mentee profile carries no name (and since 2026-11-18 only its number, university and field), and a first name and WhatsApp number reach only the other side of a match the student accepted, while it runs (section "Mentorship programme"). A second exception since 2026-11-20, the owner's pick: the Community chat shows a message's writer by full name, and nothing else about them, to the members who open the chat (see "The Community chat").
