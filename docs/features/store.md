# Store

## Vendors (F&B, 2026-10-03; first named "F&B Partners", every internal name renamed to vendor(s) the same day)

Cafés and restaurants ("venues") reserve the Saturdays our Saturday social ride's riders come to them for
breakfast, on a portal of their own (another repo; its address is `VENDOR_PORTAL_URL`, '' until the subdomain is
decided). Staff side: the admin-only section `vendors` at `/vendors` (Calendar), `/vendors/requests`,
`/vendors/venues`, `/vendors/tiers`, all in the staff part `staff-parts/vendors.js` (`renderVendors`). The database
(recreated under the vendor names; migrations 20261003150000/170000/180000 are the fnb-named history): staff READ the `vendor_*` tables (`vendor_users` only by the columns in `VENDOR_USER_COLS`) and every
write is a `staff_vendor_*` function; confirming one request declines the date's others and the database makes
the venue the ride's breakfast stop. A temporary password (Add login / Reset password) is shown once, in the
venue dialog only, whose logins say until when it lasts or that it ran out (`_vendorTempHtml`, `temp_expires_at`). Closed-date reasons are stored as codes (`VENDOR_RS`) or typed text. The section's
translation keys start with `vnd` (not `vendor…`/`f…`: the customer half builds keys from bare prefixes such as `'f'+`,
and a key a prefix could build never leaves the customer's language pack). The section's id was `fnb` until the
rename: `setStaffTab`, `_bootStaffTab` and `_modIds` (an account's `modules_view`/`modules_edit`) still read `'fnb'` as `'vendors'`. `tests/staff-vendors.spec.ts`.
Feedback: a venue rates a confirmed breakfast from its portal (`vendor_feedback_save`, the day
itself to 14 days after); staff only read `vendor_feedback`, loaded by `_vendorLoad` as its own answer (a missing table is
`W.fbMissing`, the other tabs carry on). `/vendors/feedback` lists it newest first with drawn stars (`_vendorStars`),
the turnout beside the riders booked on that Saturday ride (`_vendorBooked`, only when the page holds those rows), and
"Waiting for feedback" counts confirmed dates still inside the 14 days (`_vendorFbWaiting`); the date dialog and the
venue dialog's bookings show it too.
Riders' breakfast ratings (migration 20261003200000): a confirmed date on or before today shows, in the date dialog and the
venue dialog (`_vendorRgBlock`), the breakfast part of that date's Saturday social ride's ratings, counted from the
page's queue rows exactly as `staff_vendor_share_ratings` counts them (`_vendorRg`: done, form social, not skip_bf, a
breakfast score), with each breakfast reason ticked to include; never a rider's name. Share / Share again / Stop
sharing call `staff_vendor_share_ratings` (only the ticked `{e,k}`) / `staff_vendor_unshare_ratings`; what was shared
is `vendor_shared_ratings` (`W.sr`, its own answer in `_vendorLoad`). The rider's page says so in one line (`rgBfShareNote`).
Hardening (migration 20261004130000): venue sign-ins are rows in `vendor_sessions` (token sha256 only, 30 days absolute,
14 idle; `_vendor_auth`), a temporary password lasts 72 hours (`temp_expires_at`, TEMP_EXPIRED) and must be changed before
any other call (MUST_CHANGE), roles are owner / manager / viewer (FORBIDDEN; staff pick Viewer in Add login), a confirmed
breakfast cancelled less than 48 hours ahead needs a reason and is `late_cancel` (the Requests tab's Late cancels pill, the
bell's `vlate` kind read from `S._vendorLate`, which `_vendorLatePoll` fills from the vendor poll and the bell's opening),
and `vendor_gate` (dormant until the owner adds the row) makes sign-in need the portal Worker's secret header. "Tell the
venue" (`_vendorTellOpen`, messages in `VENDOR_TELL`) prefills a WhatsApp / copy message after Confirm, Decline, Cancel,
closing a date (the day dialog's Tell the venues) and from the venue dialog (its confirmed dates). The ride's breakfast
stop also carries `breakfast_name_ar` / `breakfast_offer_en` / `breakfast_offer_ar` (set by `_vendor_sync_day`, cleared
when staff retype the stop by hand); the rider's card (`_commInfoHtml`) shows the Arabic name on the Arabic page and the
offer in the rider's language (`vndRiderOffer`).

## Online payments and the store (staff side, 2026-11-10)

Migration `20261110150000_online_payments.sql` (staging first). The website takes the money (Moyasar) and runs the shop;
the staff page fulfils, edits and refunds. Both sections live in the staff part `store` (`renderStore`, `renderPayments`,
`_payRfOpen`; helpers `_sto*` / `_pay*`); the core keeps the probe, the rail's numbers and the desk's pay pills.
`tests/store-payments.spec.ts`.

- **Shown only where the database has them.** `staff_store_ready()` is asked once a page (`_stoProbe`, from
  `renderStaffTabs`); only `true` sets `S._storeReady`, and `_roleTabs` leaves `store` / `payments` out otherwise, so
  production (no such function: a 404) never shows them on the rail or among the Team page's sections. An address asked
  for before the answer (`/store` at boot) opens once it is yes (`S._stoWant`). The stubs answer the probe `null`.
- **Sections and addresses.** Store: `/store` (orders; `/store/orders` opens them too), `/store/products` (admins);
  Payments: `/payments`, `/payments/refunds`, `/payments/settings` (admins). Both come with Sales: `_modIds` adds them to a
  list naming `cashier` and `_modSend` strips them again (`_MOD_PARENT`), since `staff_set_access` knows only its own ids.
  Roles: manager and owner both, the cashier the Store, admins everything. The rail counts the orders to prepare (status
  `paid`) and the refunds owed (`due`/`failed`) with two counted reads (`_stoCounts`, a STAFF_ENTRY because `_secPolls`
  sits in the customer half); a count the answer does not carry leaves the lists' own numbers.
- **Orders** come whole from `staff_store_orders(null, 500)` (pending ones apart, on their filter); past the 500 newest, All,
  Delivered, Cancelled, the search, the file and an order opened by its id read `staff_store_orders_page(p)`
  (20261225200300: status, fulfil, q, before, limit, or id; `{items, total}`) through `_stoOlder`, kept in `O.old`: the
  sheet of one of those reads it again by its id (`_stoFresh`), and each file reads them all anew (`_stoOlderAll`). Every
  `staff_store_order_*` answers the whole order, which `_stoPut` lays over the list. The sheet (`#sto-modal`): items, sums
  with VAT, contact, address with the national short address, courier and tracking, payment (brand, last four, receipt
  number), refunds, timeline, the staff note; Preparing, Ready for pickup / Shipped (asks the courier and tracking
  number), Collected / Delivered, Cancel (reason + PIN through `_gatedRpc`; what the card paid becomes a refund `due`),
  Refund. What is missing is said inside the sheet, not in a toast over its buttons.
- **Products** (`#sto-pe`): `store_products` / `store_variants` written under RLS (admins), photos uploaded to bucket
  `site` under `store/<product id>/` with `.w640` / `.w1280` WebP copies by the catalogue's own `_catUploadImage` (a
  `catalog` part entry, as `_catStorageRemove` and `_catUploadToast` are: the store part calls their stand-ins, so they
  stay out of the core); photos are shown from `PAY_WEB + /media/...`. Stock moves only by `staff_store_stock` (a delta).
- **Refunds** never call `staff_pay_refund_begin` from the page: `_payRefundCall` POSTs `PAY_WEB/api/pay/refund` with the
  staff session's access token and `{payment|refund, amount, dest, reason, op, approval}`; `op`/`approval` are the PIN and
  manager approval of `_gatedRpc`, exactly as the wallet refund; the answer's error codes (PAY_TOO_MUCH, ...) are said in
  the dialog (`_payRfSay`). `PAY_WEB` is `https://micromobility.sa`, or `https://staging.micromobility.sa` when
  `SUPABASE_URL` is the staging project's; the build reads that line and names the origin in the policy's `connect-src`
  and `frame-src`. Declining a refund owed is `staff_pay_refund_decline`. A locker paid online and cancelled before its
  key is given owes one too (reason `locker <rental>`).
- **Payments > Settings** edits the `pay.*` keys and the legal line (`site.legal.*`); the `store.*` keys moved to Store >
  Settings on 2026-11-19 (next section). It used to edit the `store.*` keys too (incl. `store.discountLicence`: was
  prices show only while it is set) through the Website editor's `_webRestore` / `_webLoad` (website part entries), so
  `site_content_history` keeps each change; an Undo puts the old values back.
- **The desk.** `pay_method 'online'` reads "Paid online" (`_payPillTxt`, every pay pill, the check-in drawer, the
  booking window); its pay menu is the card (`_payCardTxt`, one read of `payments`) and Refund only (`_payOnlMenu`,
  `_payBkRefund`); `togglePayment` refuses it and `PAID_ONLINE` from the database is said (`_errMessage`, `RPC_SAY`). An
  unpaid booking with `pay_hold_until` ahead reads "Paying now" (`_payHeld`). Lockers with `pay 'card'` read Paid online
  once `receipt_id` is set, else Awaiting card payment. Money: `_mnySplit` / `_mnySum` have an `online` channel, never card
  or cash (the close-out, the session report, the night's summary and Analytics show it apart; the drawer never holds it).
- **The staging copy** of the whole app: `scripts/staging-build.mjs` and the CI job `staging` (gated on the repository
  variable `STAFF_STAGING == 'on'`), deploying to the Pages project `micromobility-staff-staging`; see STAGING.md
  section 2. A copy whose `STAFF_ORIGIN` is its own address sends nothing on to it (`LIVE_HOSTS` in the app, the guard in
  the middleware).

## The store's catalogue in the live staff app (2026-11-19, migrations 20261119400000 and 20261119400100)

The user: "how can we add products to the store? ... allow customizability as much as possible for the staff", "i want to be
able to add to the store from the current staff website" and "i dont want the store to become live". Production holds the
catalogue alone (products, variants, categories, collections, suppliers, costs, stock moves, the `store.*` settings);
staging holds the whole store. `tests/store-catalog.spec.ts`.
- **The mode.** `_stoProbe` (core) asks `staff_store_mode()` first: `'full'` where the orders are, `'catalog'` where only the
  catalogue is; a database without it is asked `staff_store_ready()` as before (true: full). `S._storeMode` is the answer
  and `S._storeReady` is true only in full mode, so every read of an order or payment table (the rail's counts, "I'm
  here", the session handover box, the passkeys, the dashboard's store rows, a scanned pickup pass) keeps asking
  `S._storeReady` and never runs on production. `_stoSecOk`: the Store is a section in both modes, Payments in full only.
- **The views** (`STO_VIEWS`, `STO_VL`, the store part's `_spcView` / `_spcShown` / `_spcHead` / `_spcBodies`): catalog mode
  offers `STO_CATALOG` only (products, low stock, stock history, suppliers, categories, collections, reports, settings) and
  opens on the products (a non-admin, who has no products view, on the categories). Addresses: `/store/categories`,
  `/store/collections`, `/store/settings`, `/store/reports`, `/store/stock-history`, `/store/suppliers`. The stock history
  and suppliers views and the Import / Export / Receive delivery / New supplier buttons are drawn by the stock block's
  functions, called by name through `globalThis` (`_stoMovesHtml`, `_stoMovesLoad`, `_stoSupHtml`, `_stoSupLoad`,
  `_stoImportOpen`, `_stoExportOpen`, `_stoReceiveOpen`, `_stoSupOpen`): a build without them leaves them out.
- **Categories** (`store_categories`, admins write under RLS): two levels, names, address, blurb, photo (uploaded by
  `_catUploadImage` under `store/cat/<slug>/`, stored as its `/media/...` path), shown or hidden, SEO with counters, the
  filters its page offers and a template a new product starts from (spec labels, key-spec and box icons, warranty, ships
  across the Kingdom). Order: up and down, saved by `staff_store_sort('categories', slugs)`. A rename warns that links to
  the old address break (products follow by `on update cascade`). Delete: `staff_store_category_delete(slug, move_to)`.
  `gift` and `bikes` are fixed (`SPC_FIXED`; the database's `STORE_CAT_GIFT` / `STORE_CAT_BIKES`): never deleted, never
  another address or a parent (the store's bike rules ask `_store_cat_root(category) = 'bikes'` by name); their names,
  photo, order and the rest change as any other's.
  `_stoCats()` / `_stoCatLabel(slug)` ("Bikes › Road") / `_stoCategoriesLoad(force)` replace the fixed `STO_CATS`
  everywhere (the six stay as the fallback while the table is read, absent or empty). `_stoCatsLoad` is another thing:
  the /bikes models the product editor links to (`catalog_models`).
- **The product editor (fix round, 2026-11-19).** As it opens it reads the staff-only rows (`_spsLoad(true)`: suppliers,
  `store_product_private`, `store_variant_costs`, collection items, each whole through `_pagedAll`) and the categories
  (`_stoCategoriesLoad(true)`) again; a field not changed in it takes what arrives (`_spsPeFill`), and the save writes only
  the staff-only fields changed against the value each was filled with, so a short or stale read never clears a cost or
  a supplier. A category the list does not hold is read again at the save; still unknown, "Choose a category" is said
  and nothing is written (never swapped for a default). Bulk edit unticks rows a search or filter hides (`_spsSelFit`).
- **CSV import's stock.** `stock` is only a NEW variant's first stock: an existing variant keeps its stock (an older
  export put back would undo every sale since), and the answer's `stock_kept` counts the sizes whose cell differed,
  said after the dry run. `stock_count` (in the blank template, not in an export) sets an existing variant's stock as a
  count (reason `count`, note `CSV`). Bulk Pre-order on with no date keeps each product's `ships_on`.
- **Collections** (`store_collections`, `store_collection_items`): manual (a product list searched, added and ordered,
  `staff_store_sort('collection:<slug>', ids)`), newest, on sale, best sellers; a section of the store page, a schedule,
  shown or hidden, SEO. `_stoColls()` gives each with its products' ids in order (`items`).
- **Store > Settings** edits every `store.*` key the website and the database read, with Payments > Settings' checks and
  value shapes (`_spcSetNext`), plus the new `store.heading`, `store.banner` (a preview of its tone), `store.seo`,
  `store.sort`, `store.showStock`, `store.newBadge`, `store.minOrder` and `store.maxPerOrder` (CONTRACT section 10: blank
  is null, an empty object is no key). `store.open` only in full mode; catalog mode never writes it (the hourly copy to
  staging skips it). Admins save; everyone else with the Store reads.
- **Reports**: `staff_store_report(from, to)` over 7 / 30 / 90 days, this month or a custom range: products by state,
  stock and its value at price and at cost, the margin, by category, the stock moves (by reason, `sync` = copied from
  live by the hourly job), and in full mode the sales by
  product, category and day; each table a CSV through `_downloadCsv` (with its BOM).

## Staff UI round ui30: Store, Marketplace, Payments (2026-11-30, migration 20261201110000)
The user: "do them all" (report "Staff UI enhancements 2026-11-30", items 9, 12, 14, 17, 23). Spec: `tests/ui30-store.spec.ts`,
with the Store and Marketplace specs moved to the new layout (`tests/helpers/store-sheet.ts` reads the order sheet's footer).
- **Views in named groups**, as People has them: Store `STO_GROUPS` (Sales, Catalogue, Marketing, Setup; `S._stoNav` is what
  the nav offers), Marketplace `MK_GROUPS` (Moderation, Business). The group row and the open group's views are `.cmy-nav`
  rows (`.sto-grp`/`.sto-sub`, `.mk-grp`/`.mk-sub`), equal cells three to a row on a phone. Paths are unchanged; a group
  opens on its first view. Both sections carry a `.page-sub`.
- **Store orders**: `listToolbar` key `stoo` (Open, To prepare, All as pills; every status and the way it goes, `O.ff`, behind
  Filters), saved views `store`, `_stoCsv`, 100 at a time with "N of M" and Show more (`STO_PAGE`, `O.n`; `lsNofM`). Payments
  the same (`pay`, `_payCsv`, `W.n`). Saved views `store`, `payments`, `market`, `mkreports` are in `SV_SECS`; they repaint
  through `_renderStaffTab` (a part's renderer named in the core pulled the part into the customer half).
- **Order sheet**: the contact is the name (`_stoWho`, opens the account), the phone and the desk's Call / WhatsApp buttons,
  the email under them; Deliver to only when there is an address, a slot or a way's extra; the footer is Close, a ⋯ menu
  (`sto:sheet`) when more than one other action is offered, then the one primary. An order row's person button
  (`.sto-acct`) and a payment's or an Experiences buyer's name (`_payWho`) open the account window.
- **Products**: New product and a ⋯ menu (Resize photos, Bulk edit / Stop bulk edit, Import, Export). The editor's price
  reads "Price (SAR)" with "VAT included" under it; Delete product is `btn-red`. **Days of stock left**: the last 30 days'
  `order` moves less the `cancel` ones (`_stoRateLoad`, staff_store_stock_moves, every ten minutes) per variant; shown on
  Products and Low stock. **Reorder point**: `store_product_private.reorder_at` (staff-only, admins write; the migration),
  edited under Ordering (placeholder: 14 days of sales), a product at or under it wears Reorder. Without the column
  (`_spsX().roOk` false after one probe) there is no field and no mark.
- **Marketplace**: one action a row and ⋯ (`_rowMenu`): held (Release; Hide), reports (Review: the conversation, else the
  listing; Dismiss, Hide listing, Strike, Suspend, Reopen), sellers (View as seller; met, note, strikes, suspend), Our
  listings (the next step; the rest), categories (Edit; Hide/Show, Add a product type). New listing and Add a sport are
  `MK_HEAD` buttons. **Needs action** (`needs`, /marketplace/needs-action): the held listings, the open reports and the
  shops waiting, each with its action. **View as seller** (`_mkAsSeller`): staff_market_listings with q = the account's id,
  filtered to that seller, grouped by state, read only, logged ("Viewed the marketplace as the seller …"); nothing on the
  website changes. Listings, Reports and Sellers export (`_mkListCsv`, `_mkRepCsv`, `_mkSelCsv`); a photo-less row keeps
  the 48px box.
- Empty lists offer their first step where one exists (`_stoEmptyAct`: New quote, Issue a gift card, New code, New
  category, New collection, New product; Add a sport).

## Custom bikes (2026-12-01, migration 20261201235500)

The website's custom bike designer (micromobility.sa/custom-bike, mm-platform) lets a rider design an ALVAS DA54 road bike
and press Send request; the request lands here and staff work it in the section **Custom bikes**.
- **Stored:** `custom_bike_requests` (RLS on, no policy, no table grant: read and written through the functions only).
  `id` (the reference people see is `'CB-' || lpad(id, 4, '0')`), `customer_id` (a signed-in rider, else null), `name`,
  `phone`, `notes` (600), `lang`, `model` (`da54`), `code` (the design's share code, 1 to 600 of `[A-Za-z0-9._~-]`),
  `design` (the designer's own state, an object of at most 6,000 bytes), `factory` (1 to 40 lines) and `shop` (0 to 30),
  `factory_total` / `shop_total` (0 to 500,000), `status` (new, contacted, quoted, ordered, delivered, cancelled),
  `staff_note` (1,000), `created_at`, `updated_at`, `updated_by`. A line is `{k: label (60), v: value (160), p: price
  (0 to 200,000), pantone?: (120)}`, no `<`, `>` or backtick; `_cbk_lines` keeps only those keys. **factory** is the
  manufacturer's order, **shop** the accessories MicroMobility supplies locally (never part of the factory order). The
  lines are a snapshot in English written by the website, so staff read what the customer read after a price changes.
- **The website's door, a fixed contract:** `custom_bike_request(p jsonb)` (anon may call; `_ip_gate('custombike', 8,
  10 minutes)`; name and phone read as `workshop_request` reads them; `customer_id` + `token` through `_cust_token_ok`)
  answers `{ok, id, ref}`, with `repeat: true` when the same phone sent the same `code` in the last 10 minutes (an
  advisory lock on the phone), or `{ok: false, error}`: `throttled`, `name`, `phone`, `notes`, `model`, `design` (a bad
  code, design, factory or shop), `total`. Change its keys or answers only together with the website.
- **Staff functions** (Sales' right, `_staff_mod('cashier')`, with edit to write): `staff_custom_bike_list(p_status)` =
  the rows as a JSON array, newest first, 300 at most, every column and `ref` (in `_READ_RPC`);
  `staff_custom_bike_set(p_id, p_status, p_note)` = `{ok, row}` or `{ok: false, error: 'gone'}`: null keeps the status
  or the note, `''` clears the note; it stamps `updated_at` and `updated_by` (`_ask_who()`).
- **A pattern's repetition count stops at 255 in Postgres:** `'^[...]{1,600}$'` is refused when it first runs ("invalid
  repetition count(s)"), not when the function or the check is created. The code's length is checked apart from its
  characters.
- **Staff:** section Custom bikes (`custombikes`, `/custom-bikes`, in Money after the Store on the rail, the part
  `staff-parts/custombike.js`, `renderCustomBikes`, names `_cbk*`, keys `cbk*`, classes `.cbk-*`, the rail's mark
  `_ART.frame`). Derived from Sales in `_modIds` and `_MOD_PARENT`, so `staff_set_access` never hears of it; on the
  front desk's (`DESK_TABS`), the manager's, the cashier's and the owner's lists. A card per request: the reference,
  when it came (Riyadh), the name, the mobile as a WhatsApp link, Factory order, MicroMobility order and their sum,
  the status. Details opens the two orders apart (each line with its Pantone code where it has one), the customer's
  note, the staff note with Save and the status, each written by `staff_custom_bike_set` and logged; an account that
  only reads Sales sees neither control. Open design opens `SITE_URL + '/custom-bike?d=' + code` in a new tab; Copy
  factory order puts a plain-text sheet on the clipboard (reference, model, each line with its Pantone code; no price
  and nothing about the customer) and Copy MicroMobility order the accessories with their prices and total
  (`_cbkSheet`, English, as the lines are). Search and one filter, the status, behind Filters. The rail's number is
  the new ones (`_cbkCount`, a `STAFF_ENTRY`, every five minutes through `_secPolls`). A database without the
  functions draws the could-not-load state with Try again and asks for no count.
- Budgets: customer 399 -> 400, staff 1376 -> 1381, core 382 -> 383 (local 396.9 / 1371.6 / 380.4).
- `tests/custom-bikes.spec.ts` (`@staff:custombikes`, `@build`); the migration was run twice and its functions tested on
  a local Postgres 17 with stand-ins for the helpers, never on a remote database.

## The MMC x KAUST collection (2026-12-02, migration 20261202120000)

The owner: "create a new featured t-shirts and hoodies selling page on both website and booking app i want it to be pinned in
the home page on loading ... put the micromobility bank account details and ask them to transfer the money to it in order to
purchase it and ask them to attach the payment proof and let staff approve it later in order to reserve them a t-shirt, dont
mark anyone that they are participant or attendee unless staff marks them as one". The page names the collab "MMC x KAUST":
the owner's own exception to MicroMobility only, for this page alone.

- **Riders.** The landing reads `merch_public` once a load (`_mchPubLoad`); while it says `open`, `_mchCardHtml` is pinned at
  the TOP of the home (above the greeting) and on the sign-in page (`#mch-auth`), and a centred pop-up shows once per person
  (`_mchPopMaybe`; localStorage `mm_merch_pop:<account id>`, `mm_merch_pop:device` before sign-in; it waits while another gate
  or pop-up is up). The page is `rider-merch.js` (stamped `MCH_V`, words in eleven languages in `MCH_T`, deps in
  `window._mchDeps`): pictures per colour front/back (`assets/merch/<item>-<colour>-<side>.webp`), sizes S-2XL (a sold-out one
  disabled: the database sends in stock / sold out, never a count), the rider's price with the full one struck through and
  Member price / Event price, the size chart staff fill in (else a "coming soon" line), the order, the collection (KAUST
  Triathlon only while `ktri_open`), the bank details with copy buttons, the reference `MKXXXX` made on the device (no hyphen since 2026-12-03, the user: "the reference number when transferring money cant include a hyphen"; migration 20261203100000: new ones MKXXXX, a proposed MK-XXXX still kept, old orders keep theirs, staff search ignores the hyphen)
  (`mm_merch_ref`) before the transfer and sent as `p_ref`, the required proof (a picture made small, or a PDF of 2 MB) and
  Send; My orders with Cancel while one waits; returns, seller, contact, VAT and CR. Signed out: full and member prices and
  Sign in to order (`S._mchAfter` brings the page back once signed in).
- **Prices are the server's** (`customer_merch_order`): Event attendee / Event participant tags (staff-given only, never by
  any booking or check-in) 50% off, else an active Community tag 20% off, else full; merged accounts count.
- **Staff: Merch** (`data-stab="merch"`, `/merch-orders`, Money after Custom bikes, part `staff-parts/merch.js`,
  `renderMerch`): Orders (pills by status, search, Filters: collection, item; proof viewer; Approve with the "a screenshot is
  not proof" line, Reject with a note, Handed over, each a second tap, through `staff_merch_decide`), Stock (20 counts, each
  written over the count staff saw: `.eq('qty', old)`), Settings (open, bank, VAT, CR, KAUST Triathlon's last day, size
  chart). Its own section id: `staff_set_access` knows `merch` since the migration, `_staff_role_mods` gives it to admin,
  manager and owner (and `ROLE_TABS` here); an account with its own list needs Merch ticked. Rail number `_mrcCount`.
- **Saturday Social Ride as a collection place** (the user, 2026-12-03: "add saturday social ride as an option for collection
  point"): pickup `saturday` (migration 20261203140000, both DBs): rider-merch.js `pkSat`, staff `MRC_PK.saturday` /
  `mrcPkSat`, the Page tab's on/off; the website the same. Offered always (no last day), unless the page look turns it off.
- **Staff change the collection place** (the user, 2026-12-03: "allow staff to edit the collection place of the merch"):
  on a pending or reserved order, with Merch's edit right, the Collection line is a picker (`_mrcPkHtml`, `.mrc-pk`) saved
  at once by `_mrcPickup` through `staff_merch_pickup(p_id, p_pickup)` (migration 20261203090000, applied to staging and
  prod 2026-12-03): ktri / branch / jcc, the KAUST Triathlon allowed after `ktri_until` (staff decide), 'state' for a
  handed-over, rejected or cancelled order. The rider reads the new place through `customer_merch`; nothing changes there.
- **The merch report builder** (the user, 2026-12-03: "add a way to extract a report builder for merch and include
  customizationn as much as possible in the report builder and in the merch page too"): Report builder in the Orders
  toolbar (`_can('export')`, `.mrb-btn`) and a Reports card (`_rp2Cat` id `merch`, area money; `_mrbOpen` is a merch part
  entry in scripts/split-staff.mjs). Built on the answers builder's pieces (`_rbBar('merch')` saved setups, live preview,
  `_reportShell` rid `merch` look c, `_vrbXlsx`, `_csvCell`). Rows an order, an item line or a person (orders summed);
  `MRB_COLS` every order field, the line's item/colour/size/qty/unit/line total, and every account field the device holds
  (`_custById`, tags, Community; never an ID number), Signature and Collected (`td.rp-sign`). `o.cols` is the ordered
  list (up/down), `o.lbl` the renamed headings; sets `MRB_SETS` collect/pay/stock/contacts/all; sections summary, matrix
  (item x colour x size), place, day, tier, list; filters (status and place many at once, the rest behind Filters),
  `MRB_SORTS`, `MRB_GROUPS`; title/subtitle (default: the set's name and the filters), page way round (`data-or` on the
  report's html, read by `_rxFit`), money with or without SAR. PDF, Excel (list, summary, matrix, the tables), CSV and Copy
  as text, each on the personal-data line by its column keys (`_mrbPii`, not the renamable headings). Choices in
  `cq_merch_rep_opts`. Non-admins get the PDF's amounts taken out as every report (Q10). Names `_mrb*`, keys `mrb*`.
- **The Orders view** (same request): View in the Orders toolbar (`.mrv-btn`, `_mrvOpen`, centred): which details a card
  shows (`W.vw.show`: phone, total, tier, pickup, lines, proof, reply, by), full or compact cards (`.mrc-cmp`), sort (new =
  the server's order, old, total, name, place), group (none, status, place, item, tier, day; `.mrc-grp` headings), page
  size 20/40/80/200, and saved views (a name, the view and the filters) in `cq_merch_views` (`{cur, list}`) on the device.
  The Filters panel adds price (tier), colour, size, proof, dates and total range (`_mrvOk`). The standard view draws the
  list exactly as before. `tests/merch-report.spec.ts`.
- **Privacy Notice 2026-12-02** (no re-ask): an orders row and a retention line, the proof deleted 30 days after staff decide
  (`_merch_proof_purge`, pg_cron `mm-merch-proofs`). `tests/merch.spec.ts`.

## Merch > Releases (2026-12-30, migration 20261230170000)
The user, 2026-12-30: "add a new feature in merch to add something to a session for a release and in that release is specific
sizes and if there were quantities for each size and colors and prices and then staff can add people to it with the amount and
price for each customer and it gets linked to the customer and so we know who took what and when and create visualizations and
reports for it". Staff only; riders see nothing of it. `src/js/staff/merch-3.js`, names `_mrl*`, keys `mrl*`, classes `.mrl-*`.
- **DB:** `merch_releases` (name, `session_id` or none, note, closed), `merch_release_items` (item, colour, size, either may be
  empty; `qty` null = not counted; price; one row per item, colour and size) and `merch_release_takes` (account, item, qty, the
  price of one for that person, note, `taken_at` / `taken_by`, `void_at` / `void_by`). None is granted to the app. Read:
  `staff_merch_releases()` (Merch's read right; an account merged into another reads as its keeper). Writes, each with Merch's
  edit right: `staff_merch_release_save` (the whole item list, or `p_items` null to leave the items alone; refused whole with
  MRL_DUP / MRL_USED / MRL_BELOW / MRL_BAD / MRL_GONE in the message), `staff_merch_release_take` (locks the item's row and
  answers `{ok:false,error:'stock',left}` past the count; `p_id` changes a take), `staff_merch_release_void` (taken back, or
  put back with the count checked again), `staff_merch_release_delete` (only a release nobody took from).
- **The Releases pill** of Merch (`_mrcV().tab==='releases'`, `_mrlHtml`): the list (given / count, people, total; Find a person
  looks through every release's takes) and New release. A release (`_mrlV().open`): tiles, Add person, Edit release, Close /
  Open again, Delete (while nobody took from it), PDF / Excel / CSV (`_can('export')`, the mobile on the personal-data line),
  and People, Stock (given / count per item-colour and size) and Charts (given of the count, the session's riders who took
  something, by size, colour, item, day, hour and who handed it). The figures count only takes not taken back.
- **Add person** (`_mrlTakeOpen`): the release's session gives its riders first (bookings not cancelled, those who took nothing
  first), anything typed looks through every account (`_dkXAcctHit`); the item (what is left beside it, none left disabled),
  how many, the price of one (the item's until staff write this person's) and a note. Save and add the next person keeps the
  item. The server stamps when and by whom.
- The editor's quick way in (`_mrlEGen`) turns one item, its colours and its sizes (commas between) into rows with one count and
  one price. An item someone took cannot be taken off the list. A Reports card (`merchrel`, `_mrlGo`, a merch part entry).
- **A count for each size and each product** (the user, 2026-12-30: "make staff to be able to put a quantity for each size and
  each product"): the editor's quick way in has a count box per size (`_mrlEGenQs`, `#mrl-g-qs`, redrawn alone as the sizes
  are typed; `gen.qtys`), and Stock is a grid of boxes with the edit right (`_mrlSDraft` / `S._mrlSD`, `_mrlStockSave` sends
  the whole item list with its ids through `staff_merch_release_save`; MRL_BELOW says a count under what was given; typed and
  not saved asks before leaving, `_draftReg('mrl')`).
- Not done: nothing is written to the till, to a rider's account page or to `merch_stock` (the KAUST collection's own counts).
- Spec: tests/merch-releases.spec.ts.

## Merch page look (2026-12-03, migration 20261203120000)
The user, 2026-12-03: "include customizationn as much as possible in the report builder and in the merch page too" (the
merch page = the booking app's rider page and micromobility.sa's /merch).
- **DB:** `merch_settings.look` (object, <= 30000 bytes) and `merch_items.look` (object, <= 8000), both `not null default
  '{}'`. `_merch_public_core()` gives `look` and each item's `look`, so `merch_public` / `customer_merch` carry them.
  `customer_merch_order` refuses a place with `look.pickups.<place> = false` ('pickup'; an anchored `_swap` on the ktri
  line, which stops the migration if its anchor is gone). Staff write both columns, the three prices, `active` and `sort`
  straight through the existing RLS update policies (`_staff_mod('merch', true)`).
- **Shape:** settings `{text:{title,intro,card_title,card_text,popup_title,popup_text,returns,collect_note,badge:{<lang>:text}},
  show:{home_card,popup,size_chart,returns,vat,seller}, accent: green|black|orange|blue|red|purple, hero, pickups:{ktri,branch,jcc},
  pickup_text:{<place>:{<lang>:text}}}`; item `{text:{name,desc,badge}, photos:{<colour>:[url..8]}, colors:{<colour>:{<lang>:text}}}`.
  `badge` (settings) = the home card's kicker; `collect_note` and an item's desc/badge show only when set; `vat:false`
  hides the VAT and CR lines. Every key optional; `{}` = the page as built. The website mirrors it (scratchpad
  B-CONTRACT.md was the hand-over).
- **Reading (rider-merch.js `_mchLook`, `_mchTx`, `_mchShow`, `_mchPkOn`, `_mchPhotos`; app.src.html `_mchLk*` for the
  card and pop-up):** the rider's language, then `en`, then the built-in word; a switch hides only on `false`; pictures
  only from the photos bucket's public URL or micromobility.sa / experiences.micromobility.sa (anything else dropped);
  accent = class `mch-acc mch-acc-<name>` setting `--mch-acc` (buttons, selected toggles, badges). Custom pictures replace
  the colour's Front/Back with numbered buttons.
- **Staff Page tab** (`_mlk*`, keys `mlk*`, classes `.mlk-*`, beside Orders / Stock / Settings): the home card preview
  repainting as staff type (`_mchCardHtml(look, '_mlkPreview')`), Preview page (`_mchOpen(prev)` -> `window._mchPage(prev)`,
  `S._mchPrev` until closed), the six switches, accent swatches, banner and per item/colour pictures (upload to `photos`
  `p/merch-*` like `_pmInvUpload`, or paste an allowed link; reorder, remove; 8 per colour), every word in EN and AR with
  "More languages" (the other nine), Reset per word, collection places on/off with their label, each item's On sale,
  prices, order, name/description/badge and colour names. Save cleans the draft (blank words, empty maps, bad pictures
  dropped) and PATCHes only the rows and fields that changed. Read-only without `_editOk('merch')`.
- Spec: tests/merch-look.spec.ts.
