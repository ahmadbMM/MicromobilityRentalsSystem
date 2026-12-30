# Team

## Team > Invite writes Auth's tables itself (2026-10-09)
- `staff_invite` (20261009162000) is a definer function that INSERTs straight into `auth.users`,
  `auth.identities` and `staff` (bcrypt via `crypt()`, email pre-confirmed, empty token strings) - the page
  has no service key for Auth's admin API. A Supabase Auth upgrade that changes those tables (a new NOT NULL
  column, another identity shape) can leave an account that cannot sign in while the invite still says ok.
- So the page reads it back at once: `staff_invite_check(user)` (20261009208000, admins, read-only) answers
  `{ok, staff, auth, identity, confirmed, password}`; any false shows "The account was not set up fully" with
  the missing parts and the temporary password is NOT shown (`_tmInviteCheck`, `_tmInviteBroken`). Before the
  function exists `staff_team_list` stands in (staff row + Auth user with that email). After an Auth upgrade,
  invite a throwaway account and sign in with it once.
- **A customer's email can be a staff account (2026-11-16, 20261116103000).** Customers sign in through
  `public.customers`, not Auth, but every customer who once used Google or Apple left an `auth.users` row on that
  email (no password, no 'email' identity), and Auth allows one row per email. `staff_invite` now takes such a row
  over instead of answering EMAIL_TAKEN: temporary password, 'email' added to its providers and identities, its
  sessions deleted, then the staff row as usual (answer `linked: true`). The customer account is untouched. Only a
  row that already has a staff row is refused. A staffer changing their OWN email onto such an address
  (`staff_set_own_email`) is still refused: that would be two Auth users on one email.

## Team > Edit details (2026-12-08)
- An admin changes another account's name and sign-in email from its card (`_tmInfoOpen` / `_tmInfoSave`, a centred
  dialog, PIN first). `staff_team_set_info(user, name, email)` (20261208235000, admins) sends only what changed (null =
  keep): the name goes where `staff_my_settings` puts it (display_name, op_name, the team-list entry with its PIN;
  NAME_TAKEN as there); the email moves in `auth.users`, the email identity and `staff_phones` together (EMAIL_TAKEN),
  so the password and phone sign-in keep working. The rider profile (`customers`) is a separate login and is not
  touched. The server writes the staff_actions line. Your own name stays in Settings. `tests/team-edit-details.spec.ts`.

## Team round A (2026-12-18): Access list, person window, leave the team, My access
- State on `S._tmx` (`_tmx()`). Access accounts are folded rows (`_tmxRowHead`: name first via `_tmxWho` = display
  name else the email's first part, email under it, role, last sign-in, flags `_tmxFlags`: You, Disabled, Inactive
  `_tmxIdle` (never / 30+ days), part-timer `_ptTag`, Own hours, Custom). Tapping a row (`_tmxFold`) unfolds the old
  card in place, one at a time; a card with a draft in `_tm().edit` stays open. Specs unfold with `.tmx-fold` first.
- Custom (`_tmxDiff`): the role's sections opened / changed and caps a Save stored (raw `staff_team_more.caps`) against
  `TM_PRESETS` / `CAP_DEF`; the chip's title and sr-only text list "+X, −Y, Z: open only".
- `_tmBar` Filters add status / part-timer / own hours / custom (`select[data-fx]`, `_tmxF`, `_tmxPass`), a sort
  (`.tmx-sort`: name, last sign-in, role; `_tmxSort`) and Grid (`_tmxGridHtml`: people x `_staffSections()`, change /
  open only / none, `_tmxCan`; sticky name column; the scroller is `position:relative` so its sr-only cells stay inside).
- Person window `_tmxWin` / `_tmxPaint` in its own host `#tmx-modal` (under `#confirm-modal`, so its confirms stack on
  top; `renderTeam` repaints it): Profile (name, email, badge's Arabic name, Edit details; languages as codes shown with
  Intl.DisplayNames, skills, shirt; `_tmxPSave` PIN then `staff_team_set_profile`, read by `staff_team_profiles` in
  `_tmLoad`, 20261218150000), Access (`_n6uCanHtml`, hours via `_axhCall('Summary')`, Custom), Work (`_jvLabel`, rider
  link, jump to Part-timers), Badge (`_tmxBadge`: the staff card whose holder is the account; `_ibgReplace` /
  `_ibgRevoke`), Activity (`_tmxActLoad`: `staff_actions` by user_id, 50 a page, More), and the admin actions.
- Leave the team `_tmxLeave`: askConfirm with the steps that apply ticked (`_tmxSteps`: disable, clear access hours,
  end part-timer / volunteer, cancel the ID card, delete future `session_crew` rows), PIN, runs `_tmxStep` in order,
  a result dialog per step, one `logAction`. Never deletes the account.
- Operators (`_tmxOpsHtml`): "Account: name" by display name (case-insensitive) or No account + Invite
  (`_tmxInviteOp` fills the Invite name, focuses the email); folded by default when every name has an account.
- Settings > My access (`_tmxMyHtml`, Settings part): role, sections it opens and changes, caps off, its hours
  (`_axhCall`), the next `S._myRota` shift; an admin gets one line. `tests/team-round-a.spec.ts`.

## Tonight's crew and Call for help (2026-11-18, migration 20261118230000)
The user picked two staff-only Bookings features from a list of proposed ones. Spec: `tests/bk-crew-help.spec.ts`
(`@staff:bookings`); `tests/s10b-checklist.spec.ts` counts six opening items now.
- **Tonight's crew** ("Who is working tonight and in what role: desk, bikes, leader, sweeper or door. It's set in the
  opening checklist, shows next to Notes, and fills in the part-timers' hours at close-out."). `session_crew` (id uuid,
  session_id FK to sessions on delete cascade, staff_user_id, name, role in desk/bikes/leader/sweeper/door,
  created_by/_name/_at; unique (session_id, staff_user_id): one role a night, a new role is an update). **One person
  column**: a part-timer is a staff account (`part_timers.user_id` is the account's user id), so `staff_user_id` names both
  and nobody is listed twice; no FK to staff or part_timers, the stamped name keeps a removed account's row readable. The
  trigger `_session_crew_stamp` refuses anyone who is not an active staff account (not a volunteer) or an active
  part-timer, stamps the name (display_name, else the part-timer's name, else the email's first part) and who added them;
  an update changes the role alone. Staff read; `_staff_mod('queue', true)` inserts, updates, deletes; anon nothing.
  `_session_crew_broadcast` sends every change on **staff-ref**, event `session_crew` (setupRefRealtime hands it to
  `_crwRt` by the built name `'_cr'+'wRt'`: **a built name's first piece must not be a top-level name**, or the split's
  word scan pulls that function into the customer half, as `'_snt'+'Rt'` did with `_snt`). `staff_crew_people()` (any
  staff account; names only, never an email): active staff who can open Bookings (as `_staff_mod` reads it) and active
  part-timers, each once, with `part_timer`. A session date move (insert + delete) leaves the new night without a crew.
  - Core: the store (`_crw`, `_crwOf`, `_crwNeed`) and `_crwChip`, "Crew (N)" right after Notes in `_s10Figs`; the More
    action "Tonight's crew" in `sh:queue`'s Session group. Desk part: `_crwLoad`, `_crwOpen` (entries), the pop-up
    (centred desk sheet: the crew by role in the order desk, bikes, leader, sweeper, door, each with its role `<select>`
    and Remove; Add: person, role buttons (`.inc-k`; no Bikes on a night without bikes), "Add to crew", which says
    "Choose a person." / "Choose a role." when tapped short). The role update is guarded `.eq('role', from)`; nothing
    matched reads the night again and says "changed on another device" (or the refusal). A 23505 (another desk added them
    first) reads again and says so in the dialog. Log lines "Tonight's crew: <name> · <role>", "… · Desk → Leader",
    "… · Remove · <name>". No toast, no undo (as handover notes).
  - The opening list's built-in item `crew` ("Crew set", last in `CK_DEF.open`) ticks itself once the night has a crew row
    (`_ckState`, like `note` on the close list) and links to the pop-up. Lists admins saved are left as they are; the
    Settings editor offers no built-ins, so a list an admin saved keeps its own items, without Crew set.
  - Close-out: `closeOutSession` (and the night summary's button) hand the crew's user ids to `_ptcOpen(sid, crew)`; the
    team part lists the active part-timers among them who have no hours on the night yet, first, each with the night's
    hours (`_ptcNightH`: the `_time` window, past midnight counts on, to the quarter hour), all editable. The desk reads
    the crew first when it has not (`_crw().got`).
  - Before the table: Crew says "Waiting for the database update" (error toast, no dialog), Crew set is a plain tick,
    the hours are not pre-filled.
- **Call for help** ("A desk button that sends 'Help needed at bikes' to the other staff devices through the bell. It
  would use the live channel the desk already has, so no new table."). **Presence, not broadcast**: staff-desk's
  policies (20261107100000) let staff track presence only. `_n6bPresSet` merges `S._hlpMe` into what it tracks
  (`{help:{id, at, where, note, name}}` while calling, `{coming:<call id>}` after On my way; its dedupe key includes it);
  `_n6bPresSync` hands the raw state to the core's `_hlpSync` by a built name, which fetches the desk part's `_hlpSeen`
  only when someone's state holds a call or an answer (or held one at the last sync). A call ends when the caller ends
  it, after `HLP_MS` (10 minutes; receivers drop it too, by its `at`), or when the caller's device leaves the channel.
  - Caller (`_hlpOpen`, desk part): "Call for help" first in `sh:queue`'s Session group (a phone's Desk tools) and a
    button on the Door screen's header (door part, `_on('_hlpOpen')`, the desk entry's stand-in). Where as five named
    buttons (Desk, Bikes, Lockers, Door, Other), a note (60), "Call for help"; refused with "Not connected" when the
    staff-desk channel is not joined. While open: "Calling for help at Bikes", who is on the way (names from presence),
    End call. Log "Called for help: <where>".
  - Everyone else (any section, the Door screen too): `#hlp-pop`, a centred alertdialog over every sheet (z-index 9040),
    "<name> needs help at <where>", the note and time, Close / On my way (log "On my way: <name>"); one `haptic(200)` per
    call; the newest call not closed or answered shows, a call that ends closes its pop-up, a device that joins while a
    call is open shows it. Bell kind `help` (NT_KINDS, queue's switch, on by default; `_hlpBell` by the built name
    `'_hlp'+'Bell'` in `_ntKindsNow`): one line per call heard today ("Sara needs help at Bikes · 20:00 · note"),
    kept on the device (`cq_hlp_log`) for the day; a line opens the call again while it is open. The first `_hlpSeen`
    lets the bell take its baseline before adding the call, so a call that brought the desk part in is still news.
- Sizes (local): customer 362.1 -> 362.2 KB (+0.07: the hooks in `_n6bPresSet`, `_n6bPresSync`, setupRefRealtime and
  `_ntKindsNow`, which are customer-half code), staff 1133.3 -> 1138.2, core 348.9 -> 349.4, the desk part 21 -> 25;
  budgets staff 1140 -> 1146 and core 352 -> 354 (split-staff.mjs).

## First names only: a restricted front desk account (2026-12-08)

The user: "create me a front desk role but i want it to be very restricted ... i want customers first names only to be
visible and no phone number are allowed to be visible even no calls or whatsapp options". An account with
`staff.pii_min = true` (migration `20261209120000_desk_first_names_only`; set by SQL, the Team page has no switch yet)
sees riders by first name only, with no phone, email, WhatsApp, birth date, nationality or tags, and cannot call or
message anyone. The first one is Abdulaziz Bathabit's front desk sign-in (Bookings with Sessions, Lockers and the
Waitlist, and Workshop; no refund, house, costs, export or undo).

- **The database holds it.** `_staff_pii_min()`. A restrictive select policy `pii_min_block` on every table holding a
  person's name or contact details; five masked views the account reads instead (`desk_queue_entries`,
  `desk_customers`, `desk_waitlist_v`, `desk_locker_rentals`, `desk_workshop_jobs`), built by `_desk_views_build()`
  from `_pii_min_cols(table)` (name cut by `_first_name`, the rest null), written through the INSTEAD OF trigger
  `_desk_view_write` (no hidden column or id may change, no rider account is edited, the section edit right is checked);
  `staff_sync` reads the views for this account and gives it no tags; and the PostgREST pre-request
  `_pgrst_pre_request` (`pgrst.db_pre_request` on the authenticator role) refuses it every RPC outside `_pii_min_rpcs()`.
- **A new column on one of the five tables** is not in its view until `select public._desk_views_build();` runs again
  (in the migration that adds it). **A new RPC the desk needs** goes into `_pii_min_rpcs()` only if it returns no name,
  phone or email, or masks them when `_staff_pii_min()`. **A new table holding people's details** gets `pii_min_block`.
- **Never drop or rename `_pgrst_pre_request`** while the authenticator role names it: PostgREST would fail every request.
- **The client** (`_pmSet`, `_pmView`, in `_accessSet` and `_roWrap`): `S._piiMin`, the `pii-min` class on `<html>`,
  table reads mapped to the views (an upsert becomes an insert), a 30 s refresh (Realtime sends it nothing), the
  device's rider copy dropped when the kind of account changes, and tel:/sms:/mailto:/WhatsApp links hidden (CSS) and
  refused (`window.open` and a capturing click guard). `tests/desk-first-names.spec.ts`.

## The Bike crew role (2026-12-24, migration 20261224150000)

The user, 2026-12-22: "i would like to create a new role to give for bike handling staff accounts"; picks on the study
page (artifact Ts5Vcij2cdsYNYUkjkxBgZ, package B, 2026-12-24). Role id `bikecrew` ("crew" is taken: `CRW_ROLES` is a
session's line-up), label "Bike crew" (`roleBikeCrew`); Team invites one or switches an account to it.

- **The database holds it.** `_staff_is_bikecrew()`. `_pgrst_pre_request` refuses a Bike crew account every REST request
  (`BIKE_CREW_ONLY`) except a read of `/staff` (the sign-in reads its own row) and the calls in `_bikecrew_rpcs()`: the
  sign-in functions and `bikecrew_board(p_session)`, `bikecrew_fleet()`, `bikecrew_give(booking, bike)` (a first bike or a
  swap, through `staff_swap_bike`), `bikecrew_return(booking, cond, note, photo)` (through `staff_return`, which lets it in
  only under the transaction's `mm.bikecrew_call` flag, `_bikecrew_call()`; damaged files a `bike_reports` row per bike),
  `bikecrew_status(bike, to)` (available -> maintenance / missing, missing -> available; back from maintenance stays the
  mechanic's), `bikecrew_report(bike, fault, note, photo)` and `bikecrew_undo()` (the account's own last action, 5 minutes,
  `BIKE_CREW_MOVED` when anything moved since). Each acts on a bike session (`_bikecrew_session_ok`: not cancelled or a
  draft, yesterday to 7 days ahead, not a KIND_TRAITS bike:false community kind; keep that list in step with the app's).
  `staff_invite` / `staff_set_access` write its lists ({queue, inventory} / {}) and `pii_min = true` whatever the page
  sends; leaving the role turns pii_min off. `_staff_cap` gives it nothing. Every action: a `bikecrew_log` row (admins
  read it) and a `staff_actions` line (`via` 'bikecrew', History shows "Bike crew: gave #12 bike 7").
- **The page.** `goStaff` sends the account to `_bcwEnter` (part `staff-parts/bikecrew.js`, entries `_bcwEnter`,
  `_bcwShow`, `_bcwScanned`; keys `zk*`). `#bcw-page` over the hidden panel (`body.bikecrew-mode`), locked as the Door
  screen: `_navUrl` '/', popstate, `setStaffTab`, `_renderStaffTab`, `renderStaffQueue`, Ctrl K and the shortcuts stay
  on it; `loadData` and the live channel stop for the role (the database would refuse them). Tabs Hand-over (waiting for a
  bike: size from height via `heightToSize`, waiver, staff note, held bike; on a bike: Swap, Take back), Prep (type and
  size booked against bikes ready; held bikes) and Fleet (search, status chips, Maintenance / Missing / Found, Report).
  The scanner hands it every code (`_bcwScanned`: a bike's number, tag or `?bike=` address; a ticket opens the rider).
  Pop-ups use the `#return-modal` host (`dataset.bcw`). Undo is a header button, never a bar. 20 s refresh.
  `tests/bike-crew.spec.ts`. Staging has `bikecrew-test@example.com` for REST probes.

## Forgot password: a staff section (2026-12-11, migration 20261211233000)

The user, 2026-12-11: "create me a new section called forget password that immediately shows me a large search bar
that i type whatever info i have on the account and it shows me the account and automatically show me a new password
button ... immediately reset the number of tries ... generate a new password and give me the message to send him on
whatsapp ... add it as a button on the bottom bar of the phone screen".

- **The section** `forgotpw` (`/forgot-password`, its own staff part `staff-parts/forgotpw.js`, `renderForgotPw`), on the
  rail under People. Derived from the Bookings right (`_modIds`, `_MOD_PARENT`; `staff_set_access` never hears of it), on
  the manager's and the front desk's lists (`ROLE_TABS`, `DESK_TABS`), and only for who may set a rider's password:
  `_deskTabOk('forgotpw')` also asks `_fpwOk()` (`_scYPwdOk()` and not a first-names-only account). Team > Access keeps
  its own Reset customer password tool; the account editor's Password field is unchanged.
- **The page**: one large box (`#fpw-q`, focused on opening). Every word typed must match the account (`_dkXAcctHit`:
  name, email, mobile, WhatsApp number, Instagram); merged and archived accounts are left out; at most `FPW_MAX` (8) rows,
  then "N more. Keep typing." Each row: the name, the number as riders know it, the email, and **New password**.
- **New password** asks once in the centred pop-up, naming the number on the account (the person asking is checked
  against it; the new password goes only to the number the account already holds). Then `_fpwDo`: a random temporary
  password made on the device (`_genTempPwd`, never typed), `staff_set_customer_temp_password` (bcrypt, the token
  rotates so the account is signed out everywhere, `must_change_pwd`, a `staff_actions` line), and the account editor's
  password message (`_tpMsgOpen` by a built name) with Copy and WhatsApp to `_waNum(c)`.
- **The tries start again** (migration 20261211233000): `staff_set_customer_temp_password` deletes the account's
  `login_throttle` rows after saving (`acct:<id>`, an account merged into it, its email and Apple address, any typed
  number with the same last nine digits). A network's count (`loginip:`) is left. So every temporary password staff
  set, from any screen, also lifts the rider's 15-minute lock.
- **The phone's bottom bar** (`_tbRender`): Forgot password is always on it for these accounts, after the four tabs and
  before More, named "Password" there (`TB_KEY.forgotpw='pwfTb'`); also in the simple phone view (`SIMPLE_TABS`).
- Not built, on purpose: a temporary password that expires by itself (it would change `customer_login`; ask the owner).
- `tests/forgot-password.spec.ts`.

## Access hours (2026-12-13, migration 20261213250000)
- `staff.access_hours` jsonb, null = open all the time: `{all: W, sec: {section: W}, act: {action: W}}`,
  W = `{"0".."6": [["HH:MM","HH:MM"], ...]}` in KSA time, 0 = Sunday, an end not after its start runs past midnight.
  A section in `sec` uses its OWN hours instead of the account's; an action in `act` (checkin, house, refund, export, undo)
  is limited by its own hours on top, else not at all. Admins are never limited.
- Database: `is_staff()` needs the account's or any section's hours open (`_acc_any_open`); `_staff_mod` the section's
  (`_acc_open(h,'sec',key)`); `_staff_cap` refund/export/undo; `staff_checkin` / `staff_set_house` raise
  `OUT_OF_HOURS:<action>` (`_staff_act_ok`). Set by `staff_set_access_hours(user, hours)`, read by `staff_team_access_hours()`.
- Client (`_axh*`, staff half): `_axhWinOpen` mirrors the SQL clock; shared code reaches it only through `_axhQ` /
  `_axhCall` (run-time names, so the rider half does not carry it). `_deskTabOk`, `_can`, `_rpcOp('staff_checkin')` and
  `_houseSet` follow it; `#axh-lock` is the locked page (checked on sign-in and every 30 s, `_axhTick`); `#axh-hello`
  says the hours once per page load. Team card row `_axhRowHtml` -> editor `#axh-modal` (`_axhEd*`). The prefix `_acc`
  is taken (account pages): never name these `_acc*`. `tests/access-hours.spec.ts`.

## Team round B (2026-12-18, migration 20261218150000): Rota, tonight's crew, hours follow the rota, close-out check, payroll
- Team's views: Access · Rota · Part-timers · ID badges (`_rtaPills`), each with a count only from data already read
  (accounts; crew rows in the next 7 days; active part-timers; cards needing reprint). `/team/rota` (SUB_PATHS, GS_SUBS).
- **Rota** (`_rta*`, Team part): a week Sunday to Saturday (prev / this week / next), every non-cancelled dated session in
  S.sessions with its crew (session_crew) by role, CRW_ROLES / CRW_K words. Add (staff_crew_people, same `S._crwPpl`), role
  change (guarded `.eq('role', from)`), remove, 23505 = added already: the desk pop-up's writes and log lines. Reads go
  through `_crwNeed` / `_crwLoad` (desk entry); a write of its own updates the core store (`_rtaPut`); another desk's change
  reaches `_crwRt` -> `_crwPaint`, which repaints Team > Rota / Part-timers unless an input or select there has focus.
  "Copy last week": last week's crew onto this week's sessions with the same weekday + start time, skipping anyone already
  on the night, one insert each, confirm first. "Planned this week": shifts and hours a person (`_ptcNightH`).
- **Tonight's crew** card (Rota only): today's sessions (KSA), each person signed in today (`staff_team_more`
  last_sign_in_at, `_tmLoad` once) and hours logged for the night (part_timer_shifts; volunteers by
  `staff_crew_links(session)` night_hours). Missing ones `.rta-miss` with warn marks. Nothing is logged by it.
- **Hours follow the rota** (T12): `access_hours.rota = {b, a}` minutes (0..240). Core clock: `_axhRotaOn`, `_axhRotaIn`
  over `S._myRota` = rows of `staff_my_rota_windows()` ({session_id, starts_at, ends_at, role}; Settings > My access reads
  the same shape), read by `_axhRotaLoad` from `_axhTick` every 10 min while the account's hours have rota (reset on a
  new account in `_axhEnter`). Not read / RPC absent = open (the page never shuts what the server lets in). With rota,
  weekly hours still open it; no weekly days = shifts only (as `_acc_open` / `_acc_any_open`). Lock and hello say the
  next shift (`_axhNext`). Editor: "Follow the rota" switch + before/after selects (0/15/30/60/90/120, default 60/60).
- **Close-out check** (T14): `_ptcOpen` keeps `C.rota` (the night's crew when read): a ticked person off it "Not on the
  rota", an unticked crew member "On the rota" (`_rtaPtcMk`, redrawn by `_ptcSet`). The hours log marks an entry whose
  night's crew is read and lacks the person (`_rtaOffMk`; the log asks the crews of its latest 80 entries' nights).
- **Payroll** (T15, `_tpy*`, Part-timers): a month (default this one), rows per place -> person: hours, amount, paid,
  unpaid from part_timer_shifts; volunteers hours only from `volunteer_hours` of their linked rider accounts (one read a
  month). Totals per place and overall; Download = CSV (`payroll-YYYY-MM.csv`). Spec `tests/team-round-b.spec.ts`.

## Work check-in by location (2026-12-24, migration 20261224230000)
- The user: "add a way for staff to parttimers and volunteers to check themselves in by location ... hours start counting
  automatically ... always round it to the next hour ... and allow them to check themselves out ... by location also".
  Their answers: ONLY the people on Team > Part-timers (part-timers and JCC volunteers; the rest of the staff do not check
  in, portal volunteers are another thing); the hours count AT ONCE at check-out; an admin sets each part-timer's USUAL kind
  of work once; a check-out nobody made stays open until an ADMIN enters the time the person left, nothing counted until
  then. This reverses the 2026-10-07 answer "only admins log hours".
- **Rules (all on the server).** Times are whole minutes. Hours = every started hour a full one, from `count_from`
  (`_pt_clock_hours`: 4 h 15 -> 5, 4 h 00 -> 4, 1 minute -> 1). `count_from` is the check-in, or the end of an hour an
  earlier stretch already counted: nobody is paid twice for the same clock time (a check-in straight after a check-out
  counts nothing until that hour ends). Distance = haversine to the place's point, less the position's own accuracy up
  to 50 m, against `part_timer_places.radius_m` (300 by default, 50..2000), as `customer_sat_selfci`. Only the distance
  and accuracy are stored, never the position. Undo: the person's own, first 10 minutes. Self check-out: refused after
  12 hours (`stale`); a check-in then leaves the old stretch `left_open` for the admins and starts a new one.
- **Database.** `part_timer_places.lat / lng / radius_m`; `part_timers.kind_id` (usual work, prefilled once from the kind
  logged most); `part_timer_clock` (one row a stretch; admins select, nobody writes it but the functions).
  `staff_clock_me()` / `staff_clock_in(lat,lng,acc)` / `staff_clock_out(lat,lng,acc)` / `staff_clock_undo()` are the
  account's own and check `staff` + `part_timers.active` themselves, NOT `is_staff()`, so they answer outside the
  account's access hours too; they are on `_pii_min_rpcs()` and `_bikecrew_rpcs()`. They answer `{ok:false,error}` with
  a word (not_listed, no_place, no_point, location, far + d and r, none, stale, late) and write nothing. Admins:
  `staff_clock_close(id, out)` (BAD_TIME outside check-in .. now, 24 h), `staff_clock_void(id)` (an open stretch),
  `staff_clock_settle(id)` (a volunteer's counted hours once a rider account is linked).
- **Where the hours land** (`_pt_clock_close`): a part-timer -> `part_timer_shifts` on the check-in's Riyadh day at the
  person's own rate when they have one (`part_timers.own_rate`, 20261230150000: set on their row in People, null = the
  kind's rate; Log hours and the close-out's hours sheet start from it too, `_ptRateOf`), else at the
  usual kind's rate (the only active kind when none is set; no kind and rate 0 when there are several, flagged), note =
  the two times; a volunteer -> `volunteer_hours` as the close-out writes (session_id null, crew_session_id, "<place>
  Volunteer, check-in HH:MM - HH:MM", `_vol_badges`). The ride is `_pt_clock_session`: the one whose time (3 h before
  to 2 h after) the stretch overlaps, the one circuit night when several do. So the close-out's "already logged" list
  names these hours; a failed hand-over never blocks the check-out (`pending`, shown as "Hours not added").
- **Client.** Prefix `_pck`. Core (staff.js): `_pckBoot(uid, force)` reads `staff_clock_me` into `S._pck` when the
  account's row answers (`_accessSet` -> `_pckQ('Boot', uid)`, a built name as `_axhCall`, so a rider's page carries
  none of it) and when a listed account's page is shown again; `_pckBtn()` is the bar's button (`#pck-btn`, short words
  `pckPillIn` / `pckPillOut`, '' unless `S._pck.listed`), drawn by `renderTopbarRight` through `_pckQ('Btn')` and on the
  locked page `#axh-lock`. Settings part: `_pckOpen` (a root in `STAFF_PARTS.settings`) and the pop-up `#pck-modal`
  (z-index above the lock): one position read (`_pckPos`), the server's word said in `#pck-err`, the minutes on the
  server's clock (`S._pck._off`) counted as the server counts (`_pckCount`), `_pckTick` updates the line without a
  redraw. Hours only, never money. Team part: `_pckAdmHtml` (Check-ins: in now, not checked out, latest 12; first on
  Team > Part-timers), `_pckAdmCloseOpen` (the time they left, in `#confirm-modal`), `_pckAdmVoid`, `_pckAdmSettle`,
  `_pckAdmMk` (the pay log's "Check-in" pin), `_pckKindSel` / `_pckKindIn` (usual work on the add and edit rows),
  `_pckPlRowHtml` / `_pckPlIn` / `_pckLl` / `_pckPlHere` (a place's point: "lat, lng", a full maps link, or this
  device; short maps.app.goo.gl links carry no point). `S._pckDb` false = a database before the migration: none of it
  shows. The close-out says who is checked in now and leaves them unticked. Warn pins are `.pck-warn` (not
  `.jv-norider`, which specs count). Two parts never share a `_pck` function: Settings has `_pckH` / `_pckDur`, Team its
  own `_pckAdmDur`. `tests/work-checkin.spec.ts`.
- A spoofed position is not caught: the check is as strong as the phone's own location. `styles.css` had carried a
  merge marker (`||||||| base`) since 2026-12-13 that cost `#axh-lock` its whole rule; removed with this change.

## Team > Open Sports Days (2026-12-30, migration 20261230100000)
- `/team/sports-days`: the Open Sports Days (circuit sessions, up to today) of 1, 3 or 12 months: a card of figures per
  tracked person (`_sdyStat`: rate, days, average arrival, departure and stay; a day not entered counts nowhere) and a
  grid of days by person: attended with the times, did not attend, not entered. `sports_day_people` lists the accounts that may open it, `tracked` the columns, `can_edit` its one
  editor; written by SQL alone and never named in this public repository. Neither table is granted to the app.
- `staff_sday_book` answers `{see:false}` to everyone else, admins included: no pill, and the address falls back to Access.
  `staff_sday_save(day, rows)` takes a whole day, `st` yes / no / empty (cleared) a person; both times are optional. A time to leave before 06:00
  is after midnight. Nothing goes to the activity log, which other admins read. `_sdy*` at the end of `team-2.js`;
  `tests/sports-days.spec.ts`.
