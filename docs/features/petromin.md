# Petromin

## Petromin night booking numbers (2026-11-14, migration 20261114030000)

The user: "change petromin bookings to start with pm and petrolube to start with pl".
- **Series**: Petromin PM-001…, Petrolube PL-001…, Dukan D-001…, each starting again every night on its own
  `rider_night_counters` source ('pm', 'pl', 'dukan'); a registration with no company keeps P- on 'petromin'.
  Invitees stay I- (`_invite_next`, 'invite'). The bookings made before keep their P- numbers (riders were told them).
- **One minter**: `_rider_next_no(night, company, source)` (closed to clients) is called by `rider_register` (a new
  registration), `rider_edit` (a move to another night, in the series of the company the edit sends) and
  `staff_rider_party_move` (the desk's move). A company changed later keeps its number.
- **Readers**: numbers are matched exactly everywhere (`rider_lookup`, `rider_cancel`, `rider_edit`); the desk scanner's
  `_scanPmNo` reads `MMP-` + one or two letters; the website's `/api/petromin-pass` takes one or two letters.
  `tests/riders-tab.spec.ts` ("two-letter numbers scan").

## Petromin invitees (2026-11-12, migration 20261112234500)

The user: "create me a webpage for petromin invitees to write their names and phone numbers and bike types and add them
as walk-ins ... add a unified staff panel dashboard for all petromin sessions, make petromin invitees have a booking
number that starts with an i". Their answers: a walk-in booking on the night's Bookings list (no registration, no
account), the invitee pays the standard fare at the desk, micromobility.sa/petromin-invite, one combined list.
- **The page** is mm-platform `forms/petromin-invite` (night, full name, mobile, Hybrid or Mountain, Check and agree).
  It calls `petromin_invite_book` / `petromin_invite_lookup` / `petromin_invite_cancel` (anon, definer) and
  `form_step('pminvite', …)`. Its QR is the booking's own `ref` (`MMC-<number>-<id>`), so the desk scanner opens an
  invitee as any ticket; Apple Wallet goes through `/api/petromin-pass`, and `petrominPass` here reads an `I-` number
  with `petromin_invite_lookup` and puts `ref` on the pass.
- **The booking**: `queue_entries` with `walk_in` true, `via` 'invite', no `customer_id`, the waiver agreed on the page,
  the standard fare (`_fare_now`: no registration points at it). `invite_no` I-001… per night (`_invite_next`, counter
  source 'invite' in `rider_night_counters`), unique per night; only the RPC writes it (`_invite_no_guard` checks
  `mm.invite`), a staff move to another Petromin night takes that night's next number. `_community_booking_gate` lets
  the RPC's own insert onto its Petromin night (members-only otherwise). One phone is one booking a night: the same
  phone again updates it; Edit sends `p_from_no`/`p_from_session` (another night books there and cancels the old one).
- **Staff**: `inviteNo` on the entry; `_kioskTag` draws "Invitee I-001" (`.inv-badge`) where the walk-in mark was, on
  the roster, the phone cards and History; `_matchesRef` finds I-001 / i1, and Enter keeps to the night shown. The
  Petromin page lists invitees as rows of company `INV_CO` ('Invitees', `_invRows`, `_invRowHtml`: Check in opens the
  booking's check-in, Return its return, the number opens it on Bookings via `_invOpen`); the Company filter has
  Invitees; "All Petromin nights" (`_pmAllNights`) is the unified list of every night, company and invitee. Invitees
  are never on the billing report (they pay). A booking's row there (invitee or company Bookings) wears what its
  Bookings row wears (2026-11-16): the tag bands (`_cmRow`, `_infRow`, `_foodRow`, `_fwkRow`, `_bdfRow`, `_ptnRow`) and
  the marks after the name in the roster's order; a new tag mark on the roster goes into `_invRowHtml` too. The
  registrations' rows are not accounts and carry none. `tests/petromin-invitees.spec.ts`.
- **Picking a group (2026-11-18).** The user: "why on petromin sessions can't i select what company to show its bookings
  or all at once", then "do 1 2 3". (1) The Petromin page's Company choice is a row over the list (`_pmCoRowHtml`,
  `.pm-co-row`, drawn as the staff tab rows): All, Bookings (`BK_CO`), Petromin, Petrolube and Dukan by their marks, then
  Invitees, Visitors and any other company only when the night has some, each with the count of the night (or of every
  night) whatever the status pills say; `_pmCoPick` goes through `openPetrominPage`, so the card's tiles follow. The
  dropdown inside Filters is gone (Filters keeps Bike type). (2) The night's card leads its tiles with All (the one list,
  `_pmNightAll`; its count is the bare number, as the phone's option says it). (3) The session picker (`_spkRowsHtml`)
  puts a night's `pm:<night>|<company>` options right under that night's row (`_spkPmRow`, `.spk-pm`, the count from the
  option's `data-pmn`); a pm: option whose night is not in the dropdown stays at the top. On a phone the page's title
  and its marks sit above its buttons. `tests/petromin-company-row.spec.ts`.

## One Petromin page (2026-11-13, migrations 20261113150000 and 20261113150100)

The user: "merge the petromin page with dukan page all under /petromin make the first step to select the company and
for dukan ask them for their height and bike type too". Their answers: micromobility.sa/dukan and
micromobility.sa/petromin-invite are turned off (not found, no redirect); Dukan's look after Dukan is picked; Dukan
picks Hybrid or Mountain and gives a height; a guest is a fourth choice ("Guest/Other") who makes a MicroMobility
account on the page "and go through the whole process", books through the page each time (no tag, never from the app),
keeps the I- number and the Invitee mark, and types the company they are from.
- **The page** is mm-platform `forms/petromin` alone (`forms/dukan` and `forms/petromin-invite` are gone). Step 1 is
  the company (Petromin, Petrolube, Dukan, Guest/Other); each pick then walks its own steps. Petromin, Petrolube and
  Dukan send `rider_register` / `rider_edit` as before (Dukan with a height and a bike now: nothing changed in the
  database for it). A guest signs in or creates an account there (`customer_login`, `customer_signup`,
  `customer_consents`, `customer_set_emergency`, what `customer_fix_fields` says the account owes), types the company,
  and books with **`petromin_guest_book(p_id, p_token, p_session_id, p_type, p_company, p_waiver, p_from_no,
  p_from_session)`**.
- **A guest's booking** is an ordinary customer booking: the RPC calls `customer_create_booking` under `mm.invite`
  (which is what lets a non-member onto the members-only night), then writes `invite_no` (I-001… as before),
  `invite_company` (the company typed, 2 to 120 characters) and `via` 'invite' on the row, and the company on
  `customers.workplace`. So `customer_id` is set, `walk_in` is false, it is in the account's bookings in the app, and
  every rule of a rider's own booking holds (`FIX_FIRST` comes back as `{error:'fix', fields}`; the nationality is
  owed from the second booking on). One guest booking an account a night (again = update); `booked` when the account
  already rides that night on a booking of its own; Edit by `p_from_no`/`p_from_session` (the account's own booking
  only). Find and Cancel are still `petromin_invite_lookup` (it now says `company` and `account`) and
  `petromin_invite_cancel`, by the number and the mobile. The no-account bookings the old page made stay as they are;
  `petromin_invite_book` is closed to every client by 20261113150100, run once the merged page is live.
- **Staff**: `inviteCo` on the entry (`invite_company`); the chip reads "Invitee I-001 · Company name" (`.inv-co`, cut at
  14em, whole in its title); the Petromin page's guest rows say the company under Invitees (`.iv-co`) and the search
  finds it. **Form steps** reads the merged page: `PFS_FORMS` is petromin (Petromin and Petrolube, steps as before),
  `pmdukan` (Night, You, Bikes, Check and agree) and `pmguest` (Account, Night, Bikes, Check and agree), and a
  "Company" section on top counts what step 1 was answered with (form `pmhome`, a 'done' whose field is the pick). The
  counts of the two pages that were turned off ('dukan', 'pminvite') are no longer shown.
  `tests/petromin-form-steps.spec.ts`, `tests/petromin-invitees.spec.ts`, `tests/petromin-guest-account.spec.ts`.

## A Petromin night's visitor (2026-11-17, migration 20261117120000)

The user: "add a visitor choice in petromin nights that only staff can see and give to members and consider it free 0 sar".
- **The mark** is `queue_entries.pm_visitor` (`pmVisitor` on the entry; `entryToDB` sends it only when true). Staff give
  it from a member's booking menu on Bookings (`_mVis`, `_pmVisOffer`: an account, not a guest's I- booking, on a
  Petromin night, not paid online), asked first (`_pmVisToggle`); the same item takes it away. Petromin nights take no
  Add rider (2026-10-07), so members book themselves and staff then give it.
- **The database** (`_pm_visitor_guard`, trigger `queue_entries_pm_visitor`, before the price and house triggers): only
  staff change it; only on a Petromin night (moved to another kind of session, or moved by the rider to another night,
  it goes); a visitor is paid at 0 with no method or split, its code dropped (returned); a booking paid with money or
  wallet money is refused `VISITOR_PAID` (the desk sets Pending first; `_errMessage` says `pmVisPaid`); taken away, the
  fare comes back (or the account's own house terms). `_house_guard` / `_house_insert_guard` let a visitor through
  without the manager's approval. `my_bookings` hands riders false: they see a free ride, never the word.
- **Staff screens**: "Visitor" (`_pmVisChip`, `.pmv-badge`, purple) through `_kioskTag` on the roster, phone cards and
  History; `_ownFree` covers a visitor, so no pay pill, the price cell reads Free and bulk pay skips them; the check-in
  asks no payment (reads Free) and the bike pop-up has no payment line. On the Petromin page a visitor is company
  `VIS_CO` ('Visitors', `_pmCoLabel` -> `pmVisCo`) with its own Company filter option; never on the billing report.
  `tests/petromin-visitor.spec.ts`.
