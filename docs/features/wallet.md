# Wallet

## The wallet pass function is built, not hand-edited (2026-09-27)

`functions/api/wallet-pass.js` is GENERATED: `npm run build:wallet` bundles `scripts/wallet/wallet-pass.src.js`
with `sign.js` (WebCrypto RSA + hand-written DER, PKCS#12 and CMS; no node-forge) and `pass-images.js`.
Edit the source and rebuild; CI refuses a stale bundle, exactly as for `index.html`. Credentials come
as PEM (`APPLE_PASS_CERT_PEM` + `APPLE_PASS_KEY_PEM`, preferred) or the Keychain `.p12`
(`APPLE_PASS_P12_BASE64` + password); `GET /api/wallet-pass?selftest` signs a fixed manifest, which is
how a deploy is checked without a booking.

- **The selftests answer `{ok}` alone (2026-10-05).** `?selftest` on `/api/wallet-pass` and `/api/google-wallet` is
  public, so its answer is `{ok:true}`, `{ok:false, skipped}` (501, not configured) or `{ok:false, error:'sign failed'}`
  (500). What was signed with (the certificate's source, subject and expiry; the Google issuer and account) and the
  names of missing settings go to the function's log (Cloudflare dashboard, real-time logs), and each isolate signs at
  most six a minute (429 after that). Read `ok` after a deploy; read the log for the certificate's expiry.
- **Building the bundle in a worktree (2026-10-05).** A worktree whose `node_modules` is a symlink to the main
  checkout makes esbuild write fflate's real path into the bundle's module comment
  (`// ../../micromobilityrentals/node_modules/fflate/...`) and CI calls the bundle stale. Build it in the main
  checkout, or run the `build:wallet` command from `package.json` with `--preserve-symlinks` added; the result must say
  `// node_modules/fflate/esm/browser.js`.
- **Function specs load a fresh copy from a `data:` URL** (`load()` in tests/pages-functions.spec.ts): Playwright keeps
  one module per file path whatever the `?query`, so per-isolate throttles leaked between tests and spec files. The
  functions import nothing, which is what makes that work; keep it so.

## Wallet passes after the Bookings report (2026-12-09, items 25 and 27-34)

- **Language.** `scripts/wallet/pass-i18n.js` holds every word a pass prints in the 11 languages (rows `[en, ar, ur, hi,
  bn, ne, tl, fr, es, pt, ms]`; `tr`, `fmtTime`, `fmtDayShort`, `fmtDayLong`, `fmtSar`: Gregorian, Western digits, 12-hour).
  Each builder (`_bookingPass`, `_petrominPass`, `_storePass`) is a function of `lang`; `lprojFiles` builds the pass in
  English (pass.json, its words are the keys) and once per language, and the differences become
  `<lang>.lproj/pass.strings` (UTF-16 with BOM; Filipino as both `fil.lproj` and `tl.lproj`). `en.lproj` carries the
  rider's app language, which the app now sends as `lang` to `/api/wallet-pass` and `/api/google-wallet`, so an English
  iPhone shows the rider's choice and a phone in one of the other ten shows its own. A new word on a pass needs a row
  in pass-i18n.js (tests/wallet-pass-bk9.spec.ts checks every label is in the table). Check Arabic RTL on a real iPhone.
- **Place.** Venue, pin and Directions: a held meeting point names "Meeting point" only; a staff map point (meet_lat/lng,
  meet_name) or own `meet_url` wins; else `sessions.location`, else `DEFAULT_LOC` (circuit kinds JCC, runher JYC, ktri
  KAUST Urban Beach). The pool, T100, yoga, paint and the Farm House with no place get no venue, no pin, no Directions
  and no `semantics.venueName` (they had the circuit's). Directions only for an own link, a map point (Apple Maps link) or the circuit.
- **Front.** Header = DATE + one time, said once on the front: GATHERING (Farm House ARRIVAL) on rides that gather, with RIDE/RUN/RACE STARTS kept below; STARTS (the KAUST race's own) on every other kind, with no front field repeating it (a party night keeps BIKE COLLECTION; others show ENDS; Petromin BIKES FROM + ENDS). QUEUE only on bike rides; a session with no
  bike says BOOKING NO., a run RUNNER NO., the Victory Lap and KAUST ATHLETE NO. Strips with art at their end
  (`BUSY_ART`) take one primary field and the name moves to the secondary row. A non-bike, non-gathering session shows
  STARTS and ENDS. The donor's blood type is on the back only. Back "Session" = the day in words + 12-hour hours.
- **Codes and semantics.** Barcode `altText` = the reference (`MMC-<n>-<ref6>`, as the QR). `organizationName`
  "MicroMobility" everywhere. `semantics.eventType` PKEventTypeSports for rides/runs/races (`SPORT`), `confirmationNumber`,
  `totalPrice`. `groupingIdentifier` `mm-<session_id>`.
- **Serial.** A booking pass's serial is the rider's lowest booking id on that session of ANY status (from my_bookings),
  so a party whose first rider is cancelled replaces its pass instead of adding a second. Single passes keep their id.
  The live-update service (below) keeps to it: a pass is never given a second serial.
- **Art.** `render-art.mjs <out> [themes]` now draws vlap (chequered flag), defe5k (rose wash + route + 5K), farm (glow,
  hills, farmhouse) and their marks, and Petromin's red mark on a white chip; base64 lands in pass-images.js
  (`VLAP_IMAGES`, `DEFE5K_IMAGES`, `FARM_IMAGES`, `PETROMIN_IMAGES` logo).
- **Petromin / store / KAUST.** The Petromin pass is voided when the lookup's `status` is over or called off, or
  `cancelled: true` (rider_lookup deletes a cancelled party, so the live-update service feeds that). The store pickup
  pass expires at 23:59 on its pickup day. The KAUST back text lost its hard-coded December dates.
- **Google** (still 501 until `GOOGLE_WALLET_*`): an event ticket, class per session (`<issuer>.mm_s_<session>`, event
  name, venue, `dateTime` start/doorsOpen/end, which drives Google's own reminder) and object per booking
  (`eventTicketObject`, `reservationInfo`, `ticketHolderName`), `hexBackgroundColor` per kind (`KIND_COLOURS`; white Apple
  kinds take their accent), every text a LocalizedString (`translatedValues`, English left out when the rider chose
  another language). Each request PUTs the class and the object.

## Passes that update themselves, and the member card (2026-12-25, migration 20261228130000)

- **The list.** `wpass` holds one row per pass made (platform, serial, kind, secret), `wpass_devices` the iPhones that hold it with
  Apple's push token. No browser role reads either; prefix `wpass_` because "wallet" is the money (below). A pass's serial and
  secret never change, except that a booking that became another account's gets a new secret and loses its phones.
- **Issue.** `_issue` (wallet-pass.src.js) and `issue` (google-wallet.js) call `wpass_issue`, which proves the rider again. Any
  failure, a database without the file, or `PASS_UPDATES=off`: the pass is made as before, without `webServiceURL`.
- **Apple's web service** is `passService`, served at `/api/passes/v1/...` by `functions/api/passes/[[path]].js`. Every signed call is
  checked by serial and secret together in the database; the unsigned list answers serials alone, by the device's id.
- **What a pass says later** comes from `_wpass_data` through the same builders (`_rebuild`, `syncOne`): a new field on a pass
  that reads a new column needs that column there, and in the trigger's `when` list, or it never updates. A cancelled booking,
  session or account voids the pass.
- **Sending.** AFTER triggers (`zz_wpass*`) move `changed_at`; `mm-wpass` (every minute) posts `{drain:true}` with `x-drain-key` to both
  functions only while something waits. `wpass_batch` compares what the pass would print with what was last sent, so a price
  of another rider or a bike count sends nothing. Apple needs the binding `PASS_APNS` (`scripts/wallet/apns-worker`, OPERATIONS-TODO 2c).
- **Silent.** No `changeMessage` on Apple, no `TEXT_AND_NOTIFY` on Google: the owner decides. A moved Google pass carries a TEXT note.
- **The member card** (`{member:true}`; kind `member`): name, level (the app's tiers), title, next confirmed ride or "No ride booked".
  Community Members only. It is drawn at the top of Account (`_mcdPaint`, rider part `mcard`, kept in `mm_mcard` for no signal) from
  `customer_member_card`; the same code on every phone (`mcard`), until Replace my card (`customer_card_replace`) ends it. Its code
  `MMM-<16 hex>` is the card's own; `staff_member_card` answers the ticket code of that member's booking of the day and the scanner reads
  on as if the ticket had been scanned (`_mcScan`). Admins, the owner, managers and the front desk get the whole account instead
  (`staff_card_view`, staff part `mcard`): today first, unpaid, Check in, Add product, Add locker; each scan is kept a year (`mcard_scans`).
  A replaced card, or one whose holder left the community, says so and opens nothing.
  Member since is `_member_since`: the earliest of the first Saturday Social Ride ridden, the application's approval and the Community tag. Volunteers and the Bike crew cannot use it. tests/wallet-updates.spec.ts, tests/member-card.spec.ts.

## Tickets and Wallet passes in their event's colours (2026-10-06)

The owner: "make all booking cards themed the same way the event card is themed" (picked: My Bookings tickets in
the app, the whole card; not the website's tickets) and "make sure that the apple pass booking cards are themed the
same way the event picker card is themed".
- **Tickets** (My Bookings and the card after booking) carry `tk-th th-<theme>` (`_tkThemeCls`, `_tkTheme`: `jcc`,
  `comm` for MicroMobility Experiences' rides - the Saturday ride, T100 - `runher`, `event`, and since 2026-10-12
  `petromin` (Petromin's red, three speed stripes in the bottom corner, the Petromin logo) and `swim` (pool blue, the
  water's lines along the foot; the owner: "change the petromin booking card to be petromin themed and the triathlon
  pool session to be swimming themed");
  National Day keeps the green skin it had) and the event card's mark in the logo slot (`_tkLogo(sess)`, `TK_MARK`).
  The night ticket's rules in the customer system read `.ticket-card:is(.tk-live,.tk-th)` and are written in its
  colours, so a theme only redefines `--night`, `--night-2`, `--night-ink`, `--night-ink-2`, `--night-line`, `--neon`
  (and on the white cards `--night-amber` / `--night-red`) on the card and gives it the event card's background:
  "TICKETS IN THEIR EVENT'S COLOURS", after the customer system in styles.css (raw colours are the event cards' own
  inks, so the block sits outside the system's colour check, like the cards). The state classes stay: a waitlist
  ticket keeps its dashed amber edge and its quieter number. `tests/ticket-themes.spec.ts`.
- **The Apple Wallet pass** takes the same look per kind (`RIDES` in scripts/wallet/wallet-pass.src.js: `fg`, `bg`,
  `label`; `event` is a kind of its own now): the circuit navy with white type, Experiences white with ink and a
  darkened brand green, Run for Her white with its navy and pink, an event white with the violet, the pool white
  with pool-blue labels and its water strip (`SWIM_IMAGES`, 2026-10-12); Petromin (already in its red) and National
  Day as before. Its strip and logo are the event card's art (`RIDE_IMAGES` in pass-images.js: the circuit's run and
  chevrons with the white JCC mark, the brand pattern with the Light Version lockup, the blush with the route and the
  partners' marks, the violet wash), drawn from the cards' own CSS and assets by `node scripts/wallet/render-art.mjs
  <folder>` (375x98-point strips and logos inside 160x50, @1x/@2x/@3x). To redraw one, run it, replace the base64 in
  pass-images.js and `npm run build:wallet` (from a worktree add `--preserve-symlinks`, see above). tests/pages-functions.spec.ts checks each kind's colours and art.
- **2026-12-30 (the owner's second round of themes)**: the strips are the new drawings of `scripts/session-themes-figs.mjs`;
  the test ride and the Triathlon Youth Session have their own now; a donor's pass is crimson and a visitor's pale pink,
  both with the bag. The T100 race, the KAUST bus, Arena and the Build Up race have no pass.

## The wallet (2026-11-02, migration 20261102210000)

The owner: "add a wallet section for all accounts that staff can add money to accounts or when refunding and allow
customers to use it". In this codebase "wallet" alone also means the Apple and Google passes (`_hasWallet`,
`WalletButton`); this one's code says `cw` (`_cwOpen`, `_cwPaySlot`, `.cw-*`), its tables and functions `wallet_*`.

- **Money lives in the database only.** `wallet_ledger` (never changed) and `wallet_balances` (one locked row per
  account, never below zero) cannot be reached through the API; `_wallet_post` is the only writer. No outbox and no
  optimistic balance: a change that cannot reach the server is refused, offline included.
- **It pays what it can, and the rider chooses (2026-11-03, migration 20261103140000).** `queue_entries.wallet_paid` is how much
  of a booking the wallet holds; only these functions move it. Covered whole, the booking is paid with `pay_method 'wallet'`;
  in part, it stays unpaid and the desk takes the rest by any method. `_bookingAmount` stays what it costs; `_bookingDue` is
  what is left, and `_walPaid` / `_mnySplit().wallet` the wallet's part. The rider's **Wallet switch** (`_cwSwitchHtml`) is on the
  review (`_cwReviewSlot`, off by default, applied after the booking by `_cwAfterBook`) and on the ticket, where off gives the
  money back (`customer_wallet_release`, while waiting and before the desk took money). `_mt_core`'s card, cash and pending
  leave the wallet's part out.
- **A booking paid from it is `paid` + `pay_method 'wallet'`, and `zz_wallet_follow`, the last BEFORE trigger on
  `queue_entries`, keeps the money with the row.** Un-paid, marked card, on the house, cancelled, removed or deleted: the
  money goes back. A lower price gives back the difference; a higher one keeps what was paid and leaves the rest to pay,
  so nothing is taken unasked. A no-show paid in full keeps it; one not paid in full gets its part back. Writing `pay_method
  'wallet'` directly charges, or is refused `WALLET_SHORT`, so the desk's ordinary pay menu and Undo need no special case.
- **Staff.** Customers > Wallets (`/customers/wallets`, `_commWallets`), a button on every Accounts and Members row, a section
  in the account's editor and history; the pay menu's Pay from wallet and Refund to wallet (`_cwPayOpts`); the
  receipt refund's second button (`_salesRefundWallet`). Adding, taking out and refunding into a wallet are an admin's alone (the owner, 2026-11-03; migration 20261103170000,
  `ADMIN_ONLY`), with the PIN and the manager limit; a plain receipt refund stays `can_refund`. Paying from it asks nothing, and any staffer may undo that (`staff_wallet_undo_pay`): the ledger names who did it.
- **The rider.** My Account's card (`#cw-mine`) and the switch on a ticket (`_cwPaySlot`). Refused by
  the server: a waitlisted place, a past night, a Petromin night (the company's bill), a race (below). The website has
  the same (mm-platform WalletCard, WalletPay, /api/account/wallet-pay). The rider never sees a staff note.
- **At the Sales till (2026-11-03, migration 20261103170000).** On a sale linked to an account, a Wallet switch (`_ctWalletOn`) takes
  what the balance can; the rest goes on as card or cash. `staff_wallet_pay_sale` runs first, before the lines, and writes
  a qty-0 `__cardmeta__` line with pay `'wallet'` (id `wal-<receipt>`): every screen already leaves those out of what was sold,
  `_salesCC` reads it apart, and only that function may write one (`wallet_sale_guard`). Refunding, voiding or deleting
  the receipt gives the money back (`wallet_sale_follow`). A receipt with one cannot be edited: refund it and ring it up again.
  Not on purchases rung up on a booking (the Cashier pop-up), which have no account switch.
- **The books.** A top-up is in the drawer (`_cwTill` reads `staff_wallet_moves`; `session_id` says which till: that ride's, or
  with none the shop's) and is not revenue. A booking paid from it is revenue when spent, and neither card nor cash
  (`_mnySplit().wallet`; the close-out's reconciliation counts it). `_mt_core` is unchanged: it counts it in `rev_rides`
  and not in `rev_card` or `rev_cash`, so the server's period reports show it in the remainder, which those reports then
  label "Wallet, or method not recorded". A refund into a wallet the same day stays in that day's drawer, as its money
  does. A race's money (`vlap`, `arena`) is the organiser's: neither paid from nor refunded into a wallet.
- **Accounts.** A merge carries the balance to the keeper and an unmerge brings back what is left of it, by a trigger on
  `customers.merged_into`; a return follows the keeper (`_wallet_owner`). An account holding money cannot be deleted.
- Nothing is drawn until `staff_wallet_balances` / `customer_wallet` answer. `tests/wallet.spec.ts`; the stubs answer them
  `null` (off, quietly) unless a spec gives them rows.

## The MicroMobility logo

One logo everywhere since 2027-01-01 (the user: "change micromobility logo to the new one everywhere possible"): the mark,
the name in two lines, the TM, green #70C175 (`assets/logo-stack.svg`, `-white` on dark). Where the name cannot be read (the
top bars, the tab icon, the pattern, the pictures riders share) the mark stands alone, `assets/tag-mm.svg`, in that green.
`node scripts/logo-files.mjs [<mm-platform checkout>]` draws every file of both repos from those vectors: never redraw one by
hand or squeeze it (the user, 2026-12-30: "it must be the same shape in the logo that's used"; the mark is 1.13 times as wide
as it is high, and `tests/session-themes-2.spec.ts` measures the files). It writes the Wallet passes' logos into
pass-images.js, so `npm run build:wallet` follows. Google Wallet cuts a logo to a circle: it has `logo-round.png`. The
pages ask for the logo files, the pattern and the icons with `?v=2`: Cloudflare keeps a plain name for a week and a phone's
worker keeps what it was given, so a redrawn file needs the number raised everywhere (`git grep '?v=2'`). The
interface's own greens (#03FF89, #077A4B) are not the logo's and did not change.
