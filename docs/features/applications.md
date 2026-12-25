# Applications

## Applications: invited riders' lists, revoking, learn-to-ride priority (2026-10-04)

- **Invited riders** (Community > Applications > Invited) fall into three lists under a second row of pills
  (`_caInvSubs`, `S._caInvSub`), read off the booking the invitation made on `invited_session` (`_caInvBks`, through
  merged accounts, `_caCids`): `completed` = checked in (active or done), `noshow` = a no-show, or the ride's day has
  passed without a check-in (`_caInvSt`); `invited` = the rest. A booking cancelled since shows its reason on the card
  (`_caInvBkNote`). Nothing is stored: the lists follow the roster.
- **The WhatsApp group link is data, not code (2026-10-05).** The invitation's "Include the WhatsApp group link" box
  reads the link when the message is written (`_caWaLoad`) from `staff_options` key `community.wa_group` (staff-only
  rows): `items` is the link as a JSON string (`'"https://chat.whatsapp.com/…"'::jsonb`), or `["link"]`, or
  `{"url":"link"}`, and must be an https address (`_caWaOf`). No row or an empty one: the box is not offered and the
  message has no group line. Never write the link in the code, a spec or a commit (the repository is public); specs stub
  an invented one.
- **Invite asks the bike type (2026-10-09).** Once a ride with bikes is picked, the Invite dialog shows that ride's
  types (`_caApTypes`: `bikeTypeOpts` with Own / Road Carbon as the ride offers them, Any included as a staff choice)
  and Invite waits for one (`S._caAp.ty`). The booking is made on that type (`_caApExtras(..., ty)`; Own books an own
  bike); a plain Approve onto a ride still books the account's own answer.
- **Revoke invitation** (`_caRevoke`, the Invited list only): the booking is cancelled through the desk's own
  `_staffCancelNow(id, {cancel_reason:'invite_revoked'}, {noUndo:true})` (numbers close up, the waitlist moves up; no
  booking-only Undo), then the application goes back to Pending with a guarded PATCH (`status` approved and the same
  `invited_session`). The Pending card names the ride from that cancelled booking (`_caRevokedNote`). `invite_revoked`
  is in `CANCEL_SYS` (labelled, never offered to pick) and stays out of Analytics' "Why riders cancel".
- **Ask for changes on every status (2026-10-11).** "Ask for changes" (`_caFxOpen`, `fixBtns` on the community card,
  `fix` on the learn card) and the card's asked/answered line (`_caFixNote`) show on every list: pending, invited,
  completed, didn't show, rejected; new, scheduled, done, cancelled. `_fxOpenOk` only needs the card. The server side
  (staff_*_ask_changes, community_/learn_fix_get and _submit) accepts any status since migration 20261011120000.
- **Priority** on a learn-to-ride sign-up (`learn_applications.priority`, migration 20261004185500): Critical / High /
  Medium / Low on New and Scheduled cards (`_laPrioRow`, `_laPrio`; a second tap clears; Undo), New ordered by it
  (`_laPrioRank`). Until the column exists the list loads without it and the cards carry none (`S._laNoPrio`).

## Applications filters and sorts; money spent on every account list (2026-10-07)

- **Applications** (both lists) have a Filter button holding the main filters and an Advanced button (`_fPanel(k+'ap',main,adv)`, panel `_apPanel(k)`): a Sort by
  (`_apSorts(k)`, `S._apSort[k]`; "Suggested order" = the list's own order) and one dropdown per field the cards show
  (`_apDefs(k)`: `[key, label, options, test]`, picks in `S._apF[k]`). Filters narrow the list AND every status
  pill's count (`_apTests` → `_appN`/`_caInvN`/`_appIn`), like the search. A sort puts cards without the value last.
  A new card field gets its filter by adding one row to `_apDefs`.
- **Money spent** = `_spentOf(customerId)`: paid bookings by `_bookingRevenue` (a cancelled one keeps nothing), summed
  by `_spentMap()` (cached 1 s: a booking marked paid changes neither the queue array nor its length). Bands
  `SP_BANDS` / `_spOpts()` / `_spSel()` are shared; `_spLine(cid)` shows the total on a row while its filter or sort is
  on. Wired into Accounts (`S.amSpent`, `S.amSort`), the account report (`fSpent`, sorts `spent`/`spentLo`),
  Applications (through the card's account, `_apAcct`), Flagged (`S._flagSpent`/`S._flagSort`) and Birthdays
  (`S._bdSpent`/`S._bdSort`). A new list of accounts should use the same helpers. `tests/list-filters-money.spec.ts`.

## Applications, made the admins' own (2026-10-07)

The owner: "add more customization in it" (Applications); picked: views and bulk actions, message templates, default
tags and rules, form questions.
- Per device (localStorage): `cq_ca_view` (sort, hidden card details: `CA_CARD_FIELDS`, `_caShow`), `cq_ca_views`
  (saved views: status, search, sort). `_caSortList` orders the community list (not Invited's own order).
- Select pending cards (`S._caSel`), then Approve / Reject several (`_caBulk`; approval through `_caApproveQuiet`,
  no ride). Since 2026-10-25 every bulk run ends on one sheet of messages (`_caBkMsgsOpen`), see below.
- staff_options `community.app_rules` = {defaultTags:[...], rules:[{id,field,op,value,action:'reject'|'tag',tag}]}:
  `_caDefaultTags(a)` starts the approval dialog (Community is always kept as the approval's own); reject rules mark a
  card and "Apply rules" rejects the marked. Admins edit it in Applications > Customize.
- Message templates: the ca_*/la_* messages take every language (`_tplLangs`, `_tplOver(id,lang)`); others stay en/ar.
  A save keeps the languages the editor did not open.
- The booking app's link opens every message template (the user, 2026-11-14, `_bkFirst`): each builder's output, the
  editor's built-in text (`_tplDefault` = `_bkFirst(_tplBuiltIn())`) and an admin's own text get `CA_SITE/` on top unless
  the text already opens with it, bare or under a one-line label. The Saturday ride's details (rm_ride) are the one
  exception: their "Booking:" block sits just above "Meet Up Location:" (the user, 2026-11-14), still the first link.
  WhatsApp previews a message's first link. A new prepared message wraps its final text in `_bkFirst`. Left as they
  were: the rate-your-ride one-tap (its words point at the link after them), lockers, vendors, share sheets.
- site_content `community.form` = {q:{<question>:{on,req,label:{lang:text}}}} (`CF_QS`, `_apFormSettings`): the website
  form (mm-platform forms/community) reads it as it opens; customer_community_apply reads it too (migration
  20261007230000, which patches the function by replace() and drops NOT NULL on four application columns).

## Applications: what changed, checks, several at once; the form's status page (2026-10-25)

The owner picked, of the ideas offered for the forms: applicant side save progress, track your application, one shared
account step; staff side what's new on each card, bulk actions with one message preview, auto checks on arrival.
- **What changed** (`_caNewHtml`, pending cards): migration 20261025210000 makes customer_community_apply write
  `acct_before` (the account's community answers just before the application wrote over them, `_community_app_to_account`),
  `flags_answered` (the staff flags, customers.fix_fields, it answered and cleared) and `acct_new` (an account made for it:
  created in the last three hours, no booking yet). The card says "Changed on the account: X (was Y)", "New on the account:
  ...", "Answered staff flags: ...", or that the account is new. `_caLoad` reads them, and loads without them before the
  migration.
- **Checks** (`_caChecks`, pending cards, in place of the old Looks off line): chips for the Looks off findings (`_caSx`),
  the mobile / email / WhatsApp on another account (a tap opens it) or another application (`_caIndex`: the accounts and
  applications indexed once per load, two maps, never letter-prefixed keys - the build reads a bare one-letter string
  concatenation as naming every key that begins with it and moved ~200 strings into the desk core), the blacklist tag,
  the Instagram check (`S.igRows` read with the list through `_igForReport(_caListPaint)`; only `#ca-list` is drawn
  again), under 18, the account's rides / no-shows / cancellations (`_amStOf`), a profession or company that says
  nothing (`CA_JUNK`), and flags the account still owes.
- **Several at once**: beside Approve and Reject, Invite to ride (`_caBkOpen('invite')`: tags, one ride, its group, the
  bike - "each one's answer on the form" is a choice staff make, nothing is preselected - `_caBkInviteOne` as `_caApGo`
  does it) and Ask for changes (`_caBkOpen('fix')`: the fields every ticked application can be asked, one note;
  `_caBkFixOne`). Runs one by one with progress; the sheet (`_caBkMsgsRender`) shows one message as it reads in a language
  staff pick, then a row per applicant with WhatsApp / Email / Copy of their own message in their own language (a row
  turns green once opened; an account an approval made also gets its password message row), and what failed with why.
- **The website form** (mm-platform forms/community): answers kept on the device for 3 days (`MMAccount.draft`, never a
  password or a session; Start over; a made account signs in again to finish), the status page
  `/community/registration?track=<token>` (`community_track`, anon, throttled; track_token on every application, given by
  customer_community_apply and customer_community_me), and the shared account step forms/shared/account.js (sign-in with
  customer_pwd_state, the hand-over, which questions a signed-in account is asked) used by the community form, the Defe
  page and the website's Learn to ride form. customer_learn_apply clears the flags its form answered, as the community
  apply does.

## Applications at production size (2026-10-31)

The owner: "why is the applications page so laggy and crashes a lot". With 259 pending applications, 3,900 accounts and
8,300 bookings the page froze for ~30 s on a desktop (a phone's tab died) each time the Instagram counts arrived:
every pending card called `_igForReport(_caListPaint)` while the read ran, so each card queued one more repaint of
the whole list. Every card also scanned all accounts up to four times (`_caAcct`) and all bookings once
(`_caRevokedNote`). `tests/applications-speed.spec.ts`.
- **Never start a read or queue a repaint from a row/card renderer.** Ask once per paint (`_appList` asks
  `_igForReport` once), and `_igForReport` keeps one pending paint per caller (`S._igPaints`).
- **Look up by index, never `.find` over S.customers / getQueue() / S.customerTags per row**: `_custById`,
  `_qGet`, `_qBySession`, `_ctRowsFor` (`_hasTagNow` reads it now), `_caAcctIdx` (email, Apple email, phone digits;
  an empty email matches nothing), `_caRevoked` (the few invite_revoked bookings).
- **Applications draw 40 cards at a time** (`AP_PAGE`, `_apCap`, `_apMore`; "Show N more" / "Showing N of M" are the
  accounts list's strings). Another list, search, filter or sort starts at the top again (`_apSig`). Pills, Select
  all and the bulk actions still count the whole filtered list, not the cards drawn.
- **A tick redraws `#ca-tb` only** (`_caSelToggle`), not all of Community.
- `fmtStamp` and `_bdDate` keep one `Intl.DateTimeFormat` per language (and shape): `toLocaleString` with options
  builds a new formatter on every call, which a list pays per row.

## A Customer button on every application (2026-11-27)

The user: "add a customer button on all applications that can do anything to a customer account", then "adding tags is
included". `_appCustBtn(id)` (desk core, beside `openAccountHistory`) draws **Customer** (`custBtn`, an existing word) on
every application card whose account is known, and opens the account window: its bar and More hold every action on the
account (edit, tags, wallet, badges, a new booking, follow-up, flag, merge). A card with no account (a pending applicant
who has none yet) has no button. The cards: community (`_caRow`) and learn to ride (`_laRow`) applications, volunteer
applications (`_vaRow`), ambassadors (`_ambRow`), badge requests (`_bdrStRow`) and mentorship requests (`_mtsCard`). A
new application list calls it in its actions row. `tests/application-customer-button.spec.ts`.
