# People

## Deleting an account archives it (2026-11-11, migration 20261111200000)
- The user: "when deleting an account i want you to keep his data archived and all trace and his history to stay
  under his name". `staff_delete_customer` (same name and answer) archives: `customers.archived_at` set, bookings,
  sales, wallet, badges, hours, notes all stay linked. The email, Apple address and phone MOVE into
  `archived_email` / `archived_apple_email` / `archived_phone`, so a new account can take them and nothing that signs
  in, signs up or matches by email/phone finds the archived row; the token is cleared, push rows, unsent pushes and
  hand-offs go, its codes stop (`archived_codes`), its tags move into `archived_tags` (deleted as rows, so desks drop
  them). Accounts merged into it are archived with it (`archived_root`).
- Staff never see an archived account: the customers policies "staff read"/"staff update" add `archived_at is null`;
  `staff_sync` (an INVOKER function) leaves them out and lists them as deleted through `_staff_archived_since`; the
  staff-ref broadcast sends an archive as DELETE and a restore as INSERT. Any query staff run on `customers` simply
  does not see them, so no client list needs its own filter.
- Admins: Customers > Accounts header > Archived (`_arcOpen`, a `#mny-modal` dialog): `staff_archived_list`,
  `staff_archived_account` (history), `staff_restore_customer` (PIN; an email another account took since stays with
  it, `email_back:false`). The dialog steps aside (`_mnyClose`) before the confirm and the PIN, which draw lower.
- Never delete an account row: the "admin delete" policy is gone and `customers_no_delete` refuses a delete from the
  app (the SQL editor and service role are not stopped). `queue_archived_guard` refuses a booking for an archived
  account; merge/unmerge refuse it (`ARCHIVED`); the token checks refuse it even if staff set a temp password.
- The rider's "Request account deletion" wording is unchanged (the user's pick); the Privacy Notice's "Account and
  profile" line says the closed account is kept under their name. `tests/account-archive.spec.ts`.

## Accounts and Members as a list (2026-10-10)

The owner: "make the accounts and members pages look like a list instead and make it very aligned and organized and
equally space". `_amRowInner` draws each account as columns (`.am-c-name`, `.am-c-email` / `.am-c-phone` inside
`.am-cust-contact`, `.am-c-soc`, `.am-c-tags`) in `.am-list` under a header row (`.am-head`, not `.am-cust`, so specs
counting accounts never count it). From 1280px one line a row; 768-1279 two lines a row in the same columns; a phone
keeps the card. A cell that does not fit ends in an ellipsis; social accounts show one link (the Instagram count chip
always) and tags one chip, then "+N" (`_amPlusN`; the card shows them all). What needs staff action (missing details,
a correction, a deletion request, a look-off, no gender) is `.am-extras`, a full-width strip inside its row. The six
buttons have fixed widths so every row's columns line up.

## Customer activity (2026-10-04)

Customers > Activity (`/customers/activity`, `renderCustActivity` into `#cact-host`; History's until 2026-10-07) lists what customers did: bookings,
cancels, moves, ratings, waivers, sign-ups, sign-ins and wrong passwords, account edits, consents, applications,
messages, the rider forms. The **database** writes it (migration 20261004160000): one AFTER trigger function,
`_cact_row`, on every table a customer's request writes, inserting through `_cact_add` into `customer_activity`
(staff-only SELECT; no client can write it). So the booking app, the website, the forms and an old cached build
all land there, and no page has to remember to log anything.
- A staff session's writes (`is_staff()`) are never customer activity, and neither is a write with no PostgREST
  request behind it (cron, a migration, a staging clone's data load). Booking rows count only from the anon or
  authenticated key, and only the transitions a customer can ask for are named: a waitlist promotion or a renumber
  inside a customer's cancel is the system, not the customer.
- The row change says what happened; `request.path` (the RPC's name, kept as `fn`) only breaks ties (a customers
  update from `customer_login` is a sign-in, folded to one per account per 30 minutes). `origin` is the page's
  Origin host, or `server` for the website's server-side calls.
- A new table customers write through an RPC: add its trigger and a branch in `_cact_row`, a `cactA_<code>` string
  (en, ar, every `i18n/*.json`) and its category in `_CACT_CAT`. Read a row's fields only inside that table's own
  `if`: PL/pgSQL does not short-circuit `and`, so `tg_table_name = 'x' and new.col ...` breaks every other table's
  writes (it would have broken customer sign-in).

## Flag every field (2026-10-06)

The owner: "when flagging a customer make the staff be able to flag every single field". FIX_FIELDS (the staff
flag dialog's rows and the rider's correction page) holds every field of an account: the ten there were, plus
`type_preference`, `profession`, `workplace`, `heard_from`, each handle (`instagram`, `x`, `tiktok`, `linkedin`)
and `emergency` (name + phone + relationship as one answer). FIX_EXTRA are the ones the session does not carry:
the page reads them when asked (`_fixCurLoad`: customer_about, customer_profile, customer_emergency) to say "On
your account"; `_fixVal` reads them for staff rows and the Flagged history (a handle as a string, the emergency
contact as {name, phone, relation}). FIX_OPTIONAL can be answered "I don't have one" (`fixNone`), sent as
`p_values.none`, which clears them. Server: migration 20261006021500 (the two `*_fields_known` checks,
`staff_flag_customer`'s list, `customer_fix_save`'s rules = the account page's own: customer_set_about,
customer_set_socials, customer_set_emergency with the own-number refusal). Apply the SQL before the app ships:
the old staff_flag_customer silently drops names it does not know. `tests/flag-every-field.spec.ts`.

**The same answer is no answer (2026-11-09).** The owner: "don't allow a flagged account field to type in the same
info in the field again". The correction page refuses, per field, an answer equal to what the account holds
(`_fixSame`, message `fixErrSame`), and the database keeps a staff flag asked when its field came back unchanged:
`_fix_changed(c, p_id, keys, keep)` (migration 20261109200000, invoker, no client execute) compares the row before
with the row now, and `customer_fix_save`, `customer_set_whatsapp`, `customer_community_apply` (its `flags_answered`
too) and `customer_learn_apply` call it (patched in place from their live definitions by anchors). Both sides use one
rule: words with their spaces tidied, an email or a handle in any case, a number by its last nine digits, an
emergency contact by name + number + relation, the rest exactly. "I don't have one" and the server's own asks are
never compared; the two website forms save the emergency contact by its own call first, so there it counts as
answered. A new flaggable field needs a branch in both `_fixSame` and `_fix_changed`.

## A second emergency contact (2026-10-07)

The owner: "add a second optional emergency contact field show it in the customer my account field and allow the
staff to flag it". The first contact (Run for Her, 2026-10-05) is unchanged; the second is always optional.
- **The database** (migration 20261007150000): `customers.emergency2_name/phone/relation`, with the first contact's
  checks and column grants (authenticated only). `customer_emergency` answers both (six columns; dropped and made
  again because its return type grew, so an old page still reads the first three). `customer_set_emergency2` saves
  or clears the second. Both setters refuse the other contact's number (`em_same`, last nine digits, like
  `em_self`), and a second contact never stands alone: clearing the first moves the second up
  (`customer_set_emergency`, `customer_set_emergency2`, and `customer_fix_save` after its loop).
  `emergency2` is a flaggable field: both `*_fields_known` checks, `staff_flag_customer`'s list and
  `customer_fix_save` (patched in place, marker `(20261007150000)`, so it composes with 20261007120000's patch in
  either order): its "I don't have one" clears it, its answer is checked against the first contact as it stands
  after the loop, and the flag history records it as {name, phone, relation} like the first.
- **The rider**: `_emOf` maps customer_emergency's row to `S._em.v` = {name, phone, rel, name2, phone2, rel2, two};
  `two` is false on a database without the columns, and then no second contact is offered anywhere. `_emRead(pre,
  own, other)` refuses `other`'s number (`errEmSame`); every save of one contact passes the other's number.
  My Account's emergency card carries the second under the first once the first is saved and `v.two` is
  true, and steps it aside while the first is being changed (`_accEm2Html`: Add a second contact, the three boxes
  `acc-em2-*`, or the saved card with Change and Remove; `saveEmergency2` / `_accEm2Remove` call
  `customer_set_emergency2`, Remove with all three blank). The correction page asks `emergency2` like the first
  (`fx-em2-`, `_fixEm2Inp`); `_fixCurLoad` reads both when either is asked, and `_fixSave` checks the second last,
  against the first as it will stand. `tests/second-emergency-customer.spec.ts`.
- **Staff**: the sync carries neither contact. `_emFetch(cols, ask)` reads both, or the first alone on a database
  from before the migration (42703, `_em2Gone`), and remembers which in `S._em2Db`. The account editor shows the
  second fieldset (`cf-em2-*`, `_cfEmSetHtml`) only once its columns were read (`d.em2In`), and `_cfEmVal` writes both:
  each contact all three boxes or none, never one number for both, and a second typed alone is saved as the first.
  The row menu's Emergency contact (`_runEmShow`) shows the second under the first with its own Call / WhatsApp. The
  flag dialog offers "Second emergency contact" only on a database known to have it (`_flagOffered`, `_flagPicked`,
  `_em2Probe`, asked once per page before the first dialog draws): the old `staff_flag_customer` drops a name it does
  not know and withdraws a request left with none. **The Run for Her report keeps the first contact only**: that
  sheet goes to Sela and JYC, and a runner agrees to share one emergency contact. `tests/second-emergency-staff.spec.ts`.
- Privacy Notice 2026-10-07: the emergency contact row names a second person and says only the first is ever shared
  (en/ar). Nobody is asked to confirm it again: PRIVACY_ASK_FROM stays 2026-10-02 (the owner, 2026-10-07: "dont ask
  current customers to accept the privacy notice"; a4253c82 had briefly moved it to 2026-10-07). The website's
  learn-to-ride form takes the same date through sync-privacy-notice. The Run for Her share consent still lists
  "Emergency contact" as one item.

## The first emergency contact is required (2026-10-07)

The owner: "make the emergency contact obligatory only the first one not the second and unskippable for all the
customers and force them even add it in the sign up page and all forms currently available". The second contact
(above) stays optional.
- **The database** (migration 20261007235800, runs after 20261007150000): `_customer_asks` asks `'emergency'` of every
  account whose `emergency_phone` is blank. That one rule opens the check-up at sign-in (`customer_fix_fields` ->
  `_commAskCheck` -> `_fixGate`, Log out the only other way off) and makes `customer_create_booking` refuse the
  account's bookings meanwhile (FIX_FIRST, which `submitReg` and, for riders added to a booking, `submitModifyBooking` answer with the check-up through `_fixRefused`). Staff adds and walk-ins are
  not refused. `customer_fix_save` no longer clears the first contact for "I don't have one"; `customer_set_emergency`
  refuses a blank save (detail `em_required`, `errEmRequired`) unless a second contact moves up into its place.
- **Create account** (`_suEmHtml`, `_suEmBoxes`, `_suEm2Read`, styles `.auth-em*`): the first contact required, the
  second behind "Add a second contact" (`S.suEm2`), all three boxes or none; both checked by `_emRead` against the
  rider's own number and each other. `doSignup` saves them once the account exists (`customer_set_emergency`,
  `customer_set_emergency2`); a save that fails is asked again by the check-up.
- **The check-up**: `'emergency'` left `FIX_OPTIONAL` (no "I don't have one"); with the emergency contact the only ask
  and none on file, `_fixCopy` says why (`emReqTitle`, `emReqSub`).
- Privacy Notice row (en/ar): one contact required on every account, asked at sign-up or before the next booking;
  no further confirmation beyond the 2026-10-07 one (the check-up itself asks).
- The website mirrors it: the community and learn-to-ride forms ask it on their account step, and the website's account
  area has a forced pop-up. NOT the Petromin form (the owner, 2026-10-07: "dont ask for a contact on petromin form").
  `tests/emergency-required.spec.ts`.

## Personal data hidden until shown (2026-10-10)

PDPL Art. 19 (least privilege), from the staff research of 2026-10-09. Migration 20261009220000.
- **A screen mask, not an access control.** Staff screens draw phone and WhatsApp numbers, emails, emergency contacts
  and birth dates masked (`_piiMask`: `05•• ••• 567`, `h•••@example.com`, the birth year, a contact's initial). The
  columns are still readable by any staff account through the API (staff_sync, the editor, the reports): no column
  grant changed, deliberately (see "column grants break invoker", 2026-09-25).
- `_pii(kind, value, customerId, bookingId)` draws the value shown, or a `.pii-m` button with an accessible name
  ("Hidden phone number. Tap to show"); `_piiTxt` is the same as plain text for places a button cannot go (inside a
  suggestion button or a link); `_piiLink` is a tel:/wa.me/mailto: value (hidden: the mask plus a link worded Call /
  WhatsApp / Email). A tap (`_piiReveal`) shows every hidden field of that record (customer `c:<id>`, booking
  `q:<id>`) for the page's life (`S._piiOpen`), swapped in place so focus stays, and records it once
  (`_piiLog` -> `staff_pii_reveal`, deduped per record, way and fields in `S._piiLogged`).
- Call / WhatsApp / email links carry `_piiAttrs(via, ...)`: they work without a tap and are recorded. Opening the
  account editor shows everything and records an `edit`. A CSV whose header row names personal data (`_piiCols`,
  read in `_downloadCsv`) and the printed account, session, roster and Sela reports record one `export`/`print` line
  with the count (`_piiExport`), whatever the setting.
- OFF by default since 2026-10-10 (the owner: "dont hide personal info return it to visible all the time"): on only
  while Settings > Business > Personal data is ticked (`pii_mask` true; unset or false is off). Off for one account: the
  Team cap "See personal data unhidden" (`can_see_pii_unmasked`, `staff_set_caps` takes it since this migration;
  the client sends it only when on, so an older database never sees the name). Admins are masked too and tap like
  everyone; nothing is recorded for what an unmasked account sees, only its exports.
- Before the migration: `staff_pii_reveal` missing -> the look goes to the Action Log (`logAction`, kind `pii`).
- History > Data access (`/history/data-access`, admins and the Owner role; money part, `_paDraw`): pii_reveals by
  staffer, customer, way and dates, CSV; under it the quarterly access review (staff_team_list + staff_team_more:
  role, sections, caps, last sign-in) with Mark as reviewed (`staff_access_reviewed` -> staff_options
  `biz.access_review`, admin-only by the 20261009160000 policies). Due after 91 days.
- The phone card of Bookings shows no number at all (Call / WhatsApp only), so there is nothing to mask there.
  Vendor contacts (businesses) and staff accounts' own emails are not masked. `tests/s1010-pii-*.spec.ts`.

## Blood type on the account (2026-10-14)

The owner: "create a field for the accounts ... and allow people to add their blood type in my accounts section"
(asked for the Blood Donation event). `customers.blood_type` (migration 20261014180000_blood_type.sql): `A+`, `A-`,
`B+`, `B-`, `AB+`, `AB-`, `O+`, `O-`, or `unknown` ("I don't know my blood type"); null = never answered.

- Health data: select + update granted to `authenticated` only (staff under RLS); anon reads it only through
  `customer_blood_type(p_id, p_token)` and saves through `customer_set_blood_type(p_id, p_token, p_type)`
  (blank clears; anything else is `BAD_INPUT` detail `blood_type`). `_purge_old` clears it.
- My Account: its own card under the emergency contact (`_accBtHtml`, `saveBloodType`, state `S._bt`), hidden
  while the RPC is missing. A save does not repaint the card.
- Staff account editor: read with the editor (`select('blood_type')`), shown in `#cf-bt-host` (`_cfBtHtml`),
  written by `saveCustForm` only once read (`d.btIn`). Not in the sync, the Accounts filters or the report builder.
- Privacy notice 2026-10-14 has a blood type row (en + ar); `PRIVACY_ASK_FROM` unchanged (no re-ask).
- `BLOOD_TYPES` / `_btLabel` sit beside `EM_RELS`. Tests: `tests/blood-type.spec.ts`.

## Tidy answers: capital letters and one name for answers that mean the same (2026-12-06, migration 20261206200000)

The user, 2026-12-06: "add me a page that has all similarities in fields and allow me to name them in one name, for
example if someones profession is student and another one is college or stdent show it to me and allow me to unify
answers as much as possible and show me answers that may look wrong to correct them or for me to ask them to correct
them, i want to do data cleansing in general, make all fields have the first letter uppercase force the current ones and
future ones".

- **Database.** `_cap_words(text, is_name)` trims, folds spaces and gives every word a capital first letter (nothing else
  changes: IT, CEO, KAUST keep theirs; a word opening with a digit is left; in a profession or company a small joining
  word typed small - of, and, at, de ... - stays small unless it opens the answer). Triggers `customers_tidy`,
  `community_applications_tidy` and `learn_applications_tidy` (`_answers_tidy_row`, BEFORE INSERT OR UPDATE, every
  update) apply it to name, profession and workplace, and on customers to both emergency contact names and
  `sport_other`; a tidy that would leave a name shorter than 2 keeps the old text (their checks need 2). Profession and
  workplace go through `_answer_tidy(field, text)`: the name in `answer_names` for the answer's `_answer_key` (lower case,
  Arabic alef/hamza forms, alef maqsura, taa marbuta and tatweel folded, everything not a letter or digit dropped), else
  the capitals. The migration tidied every existing row once. Relations, heard-from, city, country and nationality are
  codes or picker values and are not touched.
- **`staff_answer_name(field, from[], to, remember, by)`** (People edit access, `_staff_mod('community', true)`): every
  account and application whose answer is one of `from` gets `to` (capitalised); with remember the keys of `from` and
  `to` are saved in `answer_names` (with one `variant` as typed, for staff to read) and names that pointed at one of
  `from` move to `to`. Returns the accounts changed. `staff_answer_forget(field, keys[])` removes saved names. Staff read
  `answer_names` directly (People view access). The client changes `S.customers` in place as the server wrote it.
- **People > Accounts > Tidy answers** (`/people/tidy-answers`, sub-view `tidy`, `_commTidy` in the peoplemore part),
  profession or company or school:
  - Similar answers (`_dcGroups`): one key after `_dcWords` (case, accents and Arabic marks, letter forms, an Arabic
    feminine ending, an English plural, punctuation, `DC_SAME` abbreviations and common Arabic job words in English,
    College/University with or alone as a profession = student), or keys a letter or two apart (one at 5+ letters, two
    at 8+), or one key the other plus "ing". Each group: tick or untick answers, a suggested name (the group's most
    common meaning, Latin first, spelled as that meaning), Use this name (a dialog with "Give this name to new answers
    too", on by default) or Not the same.
  - May look wrong (`_dcWrong`): an email or link, a no-answer (`DC_NONE`), a title, junk (`DC_JUNK`), numbers, too
    short, repeated letters, a place as a profession (`DC_PLACE` without a job word), a job as the company, very long,
    the rider's own name, the same answer as the profession. Correct (the naming dialog, remember off), Ask to correct
    (the flag dialog with the field ticked, bulk when several accounts), Looks right.
  - All answers: search, sort, pick any answers and name them. Saved names: grouped by name, Forget per answer.
  - Not the same and Looks right are the team's: `staff_options` key `answers_tidy_ok`, entries `g|field|answers` and
    `w|field|answer`, written as Looks fine is.
- **Round two (2026-12-06, migration 20261207020000; the user: "mirror it to the website too, refresh and look for other
  similarities and go beyond").** Groups match the same words in any order (`_dcGWords`; a profession says a word once,
  a company drops `DC_ORG_DROP` joining words and legal forms); `_dcWords` reads a whole answer in `DC_SAME` first
  (غير موظف, Arabic organisation names) then word by word. A company or school also joins an abbreviation and its name
  (initials with and without joining words), an answer carrying a capitals abbreviation as a word, and a shorter answer
  whose words start a longer one unless it is one `DC_GENERIC` word. May look wrong adds `Abbr` (2-5 Latin letters, no
  vowel, not in capitals) with Make it NWC (`_dcCaps`, remembered), reason filters (`S._dc.why`) and Ask all shown
  (`_dcAskAll`). The database keeps staff's casing: `answer_words` (words with capitals after the first letter in
  `answer_names`, kept in step by a statement trigger) and `_answer_tidy` applies it after the capitals. Riders:
  `answer_suggestions(field)` (public; staff names held by 2+ live accounts and answers held by 3+, no-answers out, 400 at
  most) fills a datalist on the five rider inputs (My Account, the check-up, application changes) through `_ansList`
  (customer half, `cq_ans_<field>` kept a day); the website does the same on its account, learn-to-ride and community forms.
- Keys are `ans*`: a staff key starting with d (the customer half builds `'d'+...`) or t (analytics and store build
  `'t'+...`) would not ride with its part. tests/tidy-answers.spec.ts.
