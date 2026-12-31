# Tags

## The blacklist tag (2026-09-27)

`tags` row `tag_blacklist` (slug `blacklist`, locked; migration 20260927170000) marks an account
that is not fit to be in the community. `TAG_BRANDS.blacklist` draws it black with the white mark
struck through in a red ring (`_tagLogo`, `.tag-banned`; `.tag-ban-sign` is `#ff4d4f` since the tag redesign,
2026-11-15), the mark alone like the other brand chips. `_isBlacklisted(cid)` is read in
two places: the Community grant dialog shows the warning, and `_caApprove` adds it to the confirm
and turns Approve red. Granting the blacklist to a Community member offers to drop the Community
tag (`S._tg.dropComm`, on by default). Nothing is enforced server-side; it is a staff signal.

## The tag redesign (2026-11-15, migration 20261115235900)

The user picked every staff tag's look on a visual page (artifact 4DHnmMw23eDA3FAjiVdfpW). Changed: every tag chip
from `_tagChip` carries `.tag-chip` and has soft corners (`border-radius:var(--sf-r-xs)`, not round ends); the tag
bands on Bookings (the community's green and the influencer's, food blogger's and food worker's) are 3px, not 6px,
with the layers after them moved in to match (a BD booking's red and a partner's rose keep their widths); the
influencer is a star on plum, the food blogger a speech bubble with the fork and knife cut out on teal, the food worker
a worker in a chef's hat on slate, and the blacklist's ring and slash are red. Kept as they were, by the user's
choice: the square mark after the name, every mark in a row, and the special needs, community, VIP, JCC, Petromin, IMC,
Victory Lap and No call-out looks. The migration only brings `tags.color` in step with `TAG_BRANDS`.

## VVIP, and VIP as bike rentals only (2026-12-06, migration 20261206120000)

The user: "add a new vvip tag and make everything that applies on vip tag apply on it, then change the vip tag to only put
bike rentals on the house". Picks on the decision page (artifact Fn1rx6kopZWsnaMVxFhXXM): Road Carbon hidden for VVIP too,
the VIP holders stay VIP, a VIP's own bike pays, VIP rows already free on a paid session without a bike are charged.

- **VVIP** (`tag_vvip`, slug `vvip`, locked): every booking on the house, whatever the session or type (VIP's old terms).
  Chip: the letters VVIP (`assets/tag-vvip.svg`) in champagne #b08d57 on a black chip edged in champagne
  (`TAG_BRANDS.vvip`, `fill:'#121212'`). Given and taken through `staff_set_vvip` (VIP's rules: PIN, manager over the limit);
  `_vip_tag_guard` and `_tags_admin_guard` guard it as VIP.
- **VIP** now covers only a session with our bike (not `_noCycle`; in SQL `_session_kind` not a kind without a bike) and
  only a rented type (never `Own`). Tee Painting, the KAUST bus, Victory Lap, the runs, a swim... pay.
- **One rule, two sides.** Client: `_vipTier(c)` ('vvip' | 'vip' | ''), `_houseCovers(dp,tier,ty,s)` and
  `_custHouseFor(c,ty,s)` take the session; `_houseReprice` passes each row's session to its `was`/`now`. Server:
  `_tag_house(customer, session)` answers 'all', the rented types plus Any, '' or null (no tier: `default_pay` decides),
  read by `_apply_default_pay`, `customer_create_booking`, `customer_booking_update` (a move re-judges a tier holder's free
  row on the new ride) and `_house_earned(customer,name,type,session)` (the guards and `_promo_free_drop` pass the session).
  A tier outranks `default_pay`.
- **The rider's own app** reads `customer_profile.default_pay`: 'house' for a VVIP, 'vip' for a VIP, which
  `_housePayTypes` reads as 'bikes'. The website maps 'vip' to every rider type but Own (mm-platform `accountFrom`).
- Road Carbon stays hidden from both (`customer_profile`, `_vip_no_carbon`, `_type_room_else`, `_regTypeHidden`).
- **Never both** (the user, same day: VVIP is the bigger VIP): giving one takes the other off. The database does it
  (`customer_tags_vip_one_tier`, migration 20261206150000), and `_ctMerge` drops the other tier's row on screen.
- **Staff** (`tag_staff`, slug `staff`, locked; the user, 2026-12-30: "create a new Staff tag that acts the same way the VIP
  tag does", migration 20261231160000): a team member's rider account on VIP's terms. In the database `_is_vip` answers for
  both slugs, so there is one rule; in the app `_vipTier` is 'vip' for a holder and `_tierTid(c)` says which tag it is, for
  the chip, the Pay column and the account editor's note. Given through `staff_set_staff_tag` (PIN, manager over the limit).
  It may sit beside VIP or VVIP (VVIP wins). Chip: the letters STAFF (`assets/tag-staff.svg`) in deep green on #00e585.
- **BBG** (`tag_bbg`, slug `bbg`, locked; the user, 2026-12-31: "create a new bagde called BBG it's for the owners, they can
  see do and get everything for free they have access and visibility to everything", migration 20261231220000): an owner's
  rider account, on the booking side only (it opens no staff screen and no rider data). It outranks VVIP.
  - Free: every session, every bike type (Road Carbon too), every rider the account books, add-ons, lockers
    (`locker_rentals_bbg`), store and merch (`_merch_tier` 'bbg': no transfer, no receipt). Gift cards are still paid for.
  - Every session is visible and bookable, full, closed, members-only or not open yet, with a place always confirmed and no
    approval. A cancelled, draft or finished session stays unbookable, and staff's Stop bookings switch still holds.
  - Kept: women-only, age, waiver, race details, one booking a person, riders per booking.
  - Database: `_is_bbg(customer)` and `_bbg_pass(customer, session)`, read by the guards and the customer RPCs. Given only by
    an admin, through `staff_set_bbg`.
  - App: `_isBbg(c)` on staff screens; the owner's own app reads `customer_profile.perks` = 'bbg' (`_bbgMe`), `_bbgLay` lays
    the sessions as open (`_b0` keeps the row as it came) and the account page wears a BBG chip beside the name.
  - Stands in for every tag (the user, 2027-01-01: "make the bbg tag include all tag benefits in it, current and future tags
    and let all bbg tagged accounts show in all tags filter without having the tag itself", migration 20270101000000): the
    account needs no other tag. The database's functions that give something to a tag's holders read the view
    `customer_tags_held` (own rows, plus one implied row per tag in `tags` for a BBG holder), so a tag made later is in it;
    **a new function that opens something to a tag reads that view, not `customer_tags`**. On staff screens `_tagIn(cid, tid)`,
    `_tagInIds` and `_tagInCounts` are the same rule: member questions and every tag filter ask them. Not carried: Blacklist
    anywhere; No call-out and Special needs as effects (their filters do list the account). The marks on a name, the tag
    chips, a tag's Holders list and the questions members are asked (Instagram, profession) read the account's own rows.
    The Community joining date comes from the change log once that tag is off (`_bbg_member_since`).
  - Chip: the official mark (`assets/tag-mm.svg`) in green on white with a gold metal border (the user's pick, look C of six,
    2026-12-31); `.tag-logo-bbg` is the whole plate, on staff screens, and `.bbg-mk` on the owner's account. tests/bbg-tag.spec.ts.
- Tests: tests/vip-tag.spec.ts.

## The influencer tag (2026-11-12, migration 20261112235800)

`tags` row `tag_influencer` (slug `influencer`, locked, never auto-granted): staff give it by hand and **only staff
see it** (`customer_tags` is staff-only and no rider-facing function reads it; never add it to a customer screen or
the website). The owner's picks were a white megaphone on magenta; since the tag redesign (2026-11-15) it is a white star on plum
`#862e9c` (`_INF_SVG`, `TAG_BRANDS.influencer` with `svg:'inf'`, which `_tagLogo` maps to the star); the mark after the holder's name wherever the special needs
mark goes, on screen and on the printed sheets (`_infChip`, `.inf-mk` in styles.css and report.css); a plum band
down the start edge of the Bookings row, phone card and hand-over row (`_infRow`, class `inf-row`: inside a
member's green band, outside a partner's rose stripe, under a BD- booking's red), with the name in plum unless
green or red already dresses it; the Influencer filter on Bookings (`sfInf`) and People (`amInf`); the account
report's `infl` column and section (`_accSnParts`/`_accSnHtml`/`_accSnCsv` take a holder test and a label key) and
the session sheets' tile (`_infTile`). Nothing else: no price, booking or bell change. `_infOn()` is false while
the tag is missing or hidden on the Tags page, which takes every mark, band, filter and count off.
tests/influencer-tag.spec.ts.

## The IMC tag (2026-11-13, migration 20261114140000)

`tags` row `tag_imc` (slug `imc`, locked, never auto-granted), staff-only like the influencer tag. Its face is IMC's
arch and letters cut from the owner's logo with the Arabic name left off (`assets/tag-imc.png`, 124x48, on white) on a
white chip edged in IMC blue `#0e5592` (`TAG_BRANDS.imc`, `img` + `fill:'#fff'`, the Petromin pattern); on a tag
button the logo keeps a white plate (`.am-pick .tag-img-imc`) so it reads on the dark theme. The owner also asked
for it "on their bookings": `_imcChip` puts the logo on a white plate edged in blue after the holder's name wherever
`_infChip` goes (roster rows and cards, edit booking, check-in, hand-over, the scanner's banner, the printed sheets;
`.imc-mk` in styles.css and report.css; the image's address carries `location.origin` for the print window). Display
only: no band, filter, count or rule. `_imcOn()` is false while the tag is missing or hidden. tests/imc-tag.spec.ts.

## The food blogger tag (2026-11-14, migration 20261114173000)

`tags` row `tag_food_blogger` (slug `food_blogger`, name "Food blogger", locked, never auto-granted), staff-only like
the influencer tag and built the same way. The owner's picks were a white fork and knife on aubergine purple; since the tag redesign (2026-11-15) the fork and
knife are cut out of a speech bubble (one `evenodd` path, no mask, so the printed sheets carry it) on teal `#0b7285`
(`_FOOD_SVG`, `TAG_BRANDS.food_blogger` with `svg:'food'`); the mark after the holder's name wherever `_infChip` goes,
on screen and on the printed sheets (`_foodChip`, `.food-mk` in styles.css and report.css), and **beside the
account's name** on Accounts and Members (`.food-nm` wraps the name button and the mark) and on the account page's
title (`_foodChip({customerId})`); a teal band on the Bookings row, phone card and hand-over row (`_foodRow`, class
`food-row`, laid like the influencer's plum; an influencer keeps the plum band and a BD- booking its red, as
the band rules leave out `.inf-row` and `.bdf-row`), the name in teal unless another colour dresses it; the Food
blogger filter on Bookings (`sfFood`) and People (`amFood`); the account report's `fblog` column and section and the
session sheets' tile (`_foodTile`). `_foodOn()` is false while the tag is missing or hidden, which takes it all off.
The `fb`/`_fb` prefix was already taken (feedback), hence `food`. tests/food-blogger-tag.spec.ts.

## The food worker tag (2026-11-15, migration 20261115150000)

`tags` row `tag_food_worker` (slug `food_worker`, name "Food worker", locked, never auto-granted). The user: "looks the
same as food blogger but has a worker between the fork and knife, but use a different color". It is the food blogger
tag in everything, prefix `fwk`: `TAG_FWK`, `_FWK_SVG` (since the tag redesign, 2026-11-15, a worker in a chef's hat, viewBox 24x24; it was a worker between the
fork and knife, 28x24), `_fwkOn/_fwkCid/_fwkOf/_fwkRow/_fwkChip/_fwkTile`, `TAG_BRANDS.food_worker` (`svg:'fwk'`),
slate `#475569` (dark-theme name `#b6c2d2`; it was chocolate brown). `_fwkChip` follows every `_foodChip`, `_fwkRow` every
`_foodRow`; beside the account's name it shares the `.food-nm` wrapper. Filters `sfFwk` / `amFwk`, report column and
section `fwork`, words `fwkLabel`. The slate band rules leave out `.inf-row`, `.bdf-row` and `.food-row`: an
influencer keeps plum, a BD booking red, a food blogger teal; both marks still show. tests/food-worker-tag.spec.ts.

## The work tags: Lawyer, HR, Senior, Marketing (2026-11-18, migration 20261118180000)

`tags` rows `tag_lawyer`, `tag_hr`, `tag_senior`, `tag_marketing` (slugs `lawyer`, `hr`, `senior`, `marketing`; locked,
never auto-granted). The user's picks on the new staff tags page: Lawyer the scales of justice on taupe `#7d6b5d`, HR the
letters HR on berry `#a61e4d`, Senior (a senior role, staff give it; not age) a necktie on chocolate `#8a4b1f`, Marketing
the word itself (`t('mktLabel')`, uppercase by CSS, in the staff screen's language) on indigo `#4c3fd1`. Shown: the mark
after the holder's name on bookings and printed sheets, the band and the name in the tag's colour, filters, report
counts. NOT beside the account's name (the user left that out). One table drives all four: `PRO_TAGS` (`k` law / hrt /
snr / mkt, `id`, `key` the label, `sf` the Bookings filter, `am` the People filter, `rk` the account report's column and
section) with `_PRO_SVG`, `_proOn/_proCid/_proOf/_proAny/_proRow/_proChips/_proChipsG/_proTiles`, `PRO_SF` / `PRO_AM`.
`_proChips` follows every `_fwkChip` on a booking, `_proRow` every `_fwkRow`. `_proRow` gives `.pro-row` plus the first
held tag's own class (`.law-row` ...), which sets `--pro-c` / `--pro-cn` (dark name); one set of band rules reads them and
leaves out `.inf-row`, `.bdf-row`, `.food-row`, `.fwk-row`. The Marketing word's 10px size is in staff-css-allow.json.
tests/work-tags.spec.ts.

## The Medical doctor and PIF & subsidiaries tags (2026-11-19, migration 20261119700000)

`tags` rows `tag_doctor` (slug `doctor`, name "Medical doctor") and `tag_pif` (slug `pif`, name "PIF & subsidiaries");
locked, never auto-granted, staff-only. The user's picks on their pick page: Medical doctor a heart with a heartbeat cut
out of it (one `evenodd` path, so it reads on a chip and on the picker's clear ground) on hospital blue `#1971c2`; PIF
& subsidiaries PIF's own seal and letters (`assets/tag-pif.png`, 108x48, cut from PIF's logo with the Arabic name left
off, as the IMC tag) on a white chip edged in PIF gold `#8c6a2c` (`TAG_BRANDS.pif`, `img` + `fill:'#fff'`; `.am-pick
.tag-img-pif` keeps a white plate on the picker). They are two more rows of `PRO_TAGS` (`k` doc / pif, `sf` `sfDoc` /
`sfPif`, `am` `amDoc` / `amPif`, `rk` `proDoc` / `proPif`) with three flags the work tags do not have: `acct` (the
mark beside the account's name: `_proAcct` inside `.food-nm` on Accounts and Members and on the account page's title),
`nt` (the band only: `_proRow` adds `.pro-nt`, which the name-colour rules leave out) and `np` (off the printed sheets:
the four printed rosters call `_proChips(e,1)`; their report tiles still count them). Shown: the mark after the
holder's name on bookings, beside the account's name, the band, filters on People and Bookings, report counts.

**The PIF company** (the user: "let the staff have the option to put the company in pif or not include one"). Giving
the PIF tag shows a Company picker in the grant dialog: No company (the default), the fixed list `PIF_COS` (PIF, NEOM,
ROSHN, Red Sea Global, Qiddiya, Diriyah Company, New Murabba, Riyadh Air, Sela, Elm, stc, Ma'aden, SAMI, Savvy Games
Group, Saudi Electricity, Humain) or Other with a typed name (60 characters). It is kept in `customer_tags.note` (a
column that was already there and whole in the sync and the staff-ref broadcast); `_pifCo(cid)` reads it. The PIF chip
on Accounts says the company after the logo; a PIF mark's title names it; tapping a PIF holder's mark or chip (`_tagTap(id,
cid)` now carries the account) shows the company in the tag's pop-up with **Change company** (`_pifCoEdit` /
`_pifCoSave`, an update of `note`). The People filter's PIF choices add each company held and No company (`co:<name>`);
the account report's PIF column says the company (Yes when none) and its section adds a count per company. The bulk
grant gives no company. Writes repaint through `_rtPaint` (the Accounts row painter is in the community part; calling it
from the desk core pulled the part into staff.js). tests/doctor-pif-tags.spec.ts.

## The Raw carbon bike and Customized bike tags (2026-11-25, migration 20261125160000)

`tags` rows `tag_raw_carbon` (slug `raw_carbon`, name "Raw carbon bike": the rider's own raw, unpainted carbon bike)
and `tag_custom_bike` (slug `custom_bike`, name "Customized bike": a bike MicroMobility built or changed for the rider);
locked, never auto-granted, staff-only. The user's picks on their pick page: Raw carbon bike the word RAW on a chip
painted like carbon weave (two repeating gradients over carbon black `#24282f`; a faint inset edge and a lighter band
`#8a939e` on the dark theme so it does not vanish on a dark row); Customized bike a wrench (`_PRO_SVG.cub`, 12px) and
the word CUSTOM on workshop orange `#d9480f`. Two more `PRO_TAGS` rows (`k` rcb / cub, `sf` `sfRcb` / `sfCub`, `am`
`amRcb` / `amCub`, `rk` `proRcb` / `proCub`) with the Doctor and PIF flags `acct`, `nt`, `np` (the user picked "Same as
Doctor and PIF": bookings, beside the account name, band, filters, Reports; not the name colour, not printed). A row's
`wd` is a word drawn on the chip: it is a mark like the HR letters, so it stays in English in every language
(`_proFace`); the names (`rcbLabel` / `cubLabel`) follow the language. tests/raw-carbon-custom-bike-tags.spec.ts.

## Names on five tag chips (2026-11-29)

The user: "change food blogger, food worker, lawyer, medical doctor, senior badges to have their name instead of logos on
the tag". `TAG_BRANDS` rows `food_blogger`, `food_worker`, `lawyer`, `doctor`, `senior` carry `nm:1`, and `_tagLogo`
then writes the tag's name (`tags.name`) as `.tag-nm` (white on the tag's colour, still classed `tag-svg-<cls>` so the
specs' locators hold) instead of the drawn mark. That covers the tag chips (accounts, Members, Tags page), the tag
buttons (`_tagFace`) and the tag pop-up. The mark after a holder's name (`_foodChip`, `_fwkChip`, `_proChip1`) and the
row bands are unchanged.

## The Banker tag (2026-11-26, migration 20261126150000)

`tags` row `tag_banker` (slug `banker`, name "Banker": anyone who works in banking or finance); locked, never
auto-granted, staff-only. The user's picks on their pick page: a bank drawn in lines (`_PRO_SVG.bnk`) on bank green
`#14532d` (a faint chip edge and a lighter band `#40a066` on the dark theme), shown as Doctor and PIF are (`acct`, `nt`,
`np`). Like PIF it may carry where the holder works in `customer_tags.note`: a bank from `BANK_COS`, one typed under
Other, or none. The PIF company code is now shared by any `PRO_TAGS` row with `cos` (its list) and `ck` (its word
prefix: `pifCoLabel`, `bnkCoLabel`, ...): `_proCoTag`, `_proCo`, `_proCoState`, `_proCoPick`, `_proCoOpts`,
`_proCoRepHtml/Csv`; `_pifCo(cid)` and `_pifCoEdit(cid, tid)` keep their names, and the picker keeps the ids `#pif-co` /
`#pif-co-other` for both tags. The `(pif|bnk)Co*` keys are built from `ck`, so they are listed in DYNAMIC_KEYS
(scripts/split-staff.mjs); a new tag with a company list adds its prefix there. tests/banker-tag.spec.ts.

**Company logos (2026-12-13, no migration).** The user: "in the pif tag when a company name is chosen make sure to
extract all pif companies logos and save them to add them besides the tag ... do the same thing to banker tag and all
applicable tags". `CO_LOGOS` maps each `PIF_COS` / `BANK_COS` name (PIF itself left out: the tag's mark is PIF's) to
`assets/co/<file>.png`, the logo from the company's Wikipedia page, rendered in Chromium, trimmed and 48px high.
`_coLogo(co)` draws it on a white plate (`.colg-mk`) and is '' for a name typed under Other, which keeps showing as words.
It sits after the tag's mark beside a holder's name (`_proChip1`), inside the tag's chip in place of the company's words
(`_tagChip`; the title still names the company), and before the company's name in the tag's pop-up (`_tagInfo`). A
company added to a list gets its logo by a row in `CO_LOGOS` and its file in assets/co/. tests/company-logos.spec.ts.

## The Diplomat tag (2026-12-07, migration 20261207230000)

`tags` row `tag_diplomat` (slug `diplomat`, name "Diplomat": a diplomat, or anyone on an embassy's or a consulate's
staff); locked, never auto-granted, staff-only. The user asked for the tag only ("add a new diplomat tag", no pick
page). It wears the word Diplomat (the user, 2026-12-31: "change the diplomat to be a text instead of a shape"; a drawn
globe until then), `nm` on its `TAG_BRANDS` row and the word in `_proFace`, on diplomatic navy `#1e3a6e` (a faint chip
edge and a lighter band `#6f9bf0` on the dark theme). A `PRO_TAGS` row (`k` dip, `sf` `sfDip`, `am` `amDip`, `rk`
`proDip`) shown as Doctor and PIF are (`acct`, `nt`, `np`); it carries no company (no `cos`).
tests/diplomat-tag.spec.ts.

## Tag settings (2026-12-20, migration 20261220170000)

The user: "in the tags page i want you to make as customizable as possible, for example add a show it in reports button and
other things you ask me when you create tags for me". `tags.settings` (jsonb object, `{}` by default) is what the Tags page's
editor (`_tagEditForm`, draft `S._tgd`, saved by `saveTag`) writes; a key left out keeps what the tag did before.
- `show` {book, acct, tint, filt, rep, print}: the mark after the name on bookings / check-in / scanner, beside the account's
  name, the holder's name in the tag's colour on Bookings, a Bookings and People filter, the reports (account report column,
  section, tags chart and tags column, the session report's tiles), the printed sheets. `_tgShow(tg,k)`; defaults
  `_tgShowDef` (a work tag's PRO_TAGS flags acct / nt / np, else all on but tint). The rest of a built-in tag's places
  (Community, VIP, Influencer ...) are built in: the editor offers them `rep` only.
- A tag staff made (`_tgCustom`: not locked, not auto-granted, not built in, no TAG_BRANDS row) also gets `ar` (Arabic name,
  `_tgName`), `mark` (`TGX_ICONS` key, `letters` with `wd`, or `none`), `fin` (solid / outline / dark), `cos` + `cosLabel`
  (a list its holders pick from, PIF's way: `customer_tags.note`). Once its settings were saved (`_tgCustomSet`), `_proSync`
  gives it a PRO_TAGS row of its own (`k`/`rk` `cx<id>`, `sf` `sfCx<id>`, `am` `amCx<id>`, words through `_TGW`, which `t()`
  asks last) after the built-in rows (`PRO_BASE`), and its colours a constructed stylesheet (`.cx<id>-mk`, `.cx<id>-row`; CSSOM,
  the CSP allows no `<style>`). `_proSync` runs when `S.tags` is a new array: every PRO_TAGS reader calls it first. On paper
  (report.css) a made tag's mark is outlined in black.
- `dur` (a TG_DAYS key): the grant dialog opens on Temporary with it. `give` 'admin': `_tagsPickable` leaves it out for
  everyone else; in the database `_tag_give_guard` (customer_tags, invoker) refuses a non-admin's give or take and
  `_tags_admin_guard` a non-admin's change of `settings.give` or a new tag made admin-only. SECURITY DEFINER functions pass.
- `free` ('bikes' | 'all', migration 20261220180000; the user: "add free rides as a tag setting too"): a holder's bookings
  on the house on VIP's terms (bike rentals only: a bike session, never Own) or VVIP's (every booking). One rule, both sides:
  `_tag_free(customer)` feeds `_tag_house` (so `_apply_default_pay`, `customer_create_booking`, `customer_booking_update`,
  `_house_earned` follow) and `customer_profile.default_pay` ('house' / 'vip', so the rider's app and the website price it
  free); client `_tgFree(tid)`, `_houseTier(c)` (VIP tier or a free tag's) in `_custHouseFor` and the grant/take paths
  (`_houseTid`, `_vipChanged`). Not offered on VIP/VVIP themselves. An archived tag gives nothing. Money is an admin's:
  only an admin sets `free` (`_tags_admin_guard`), and a tag with free rides is admins-only to give or take
  (`_tag_give_guard`, `_tgAdminOnly`). Changing it on the Tags page re-prices the holders' live bookings (`saveTag`).
  Road Carbon stays hidden for the VIP tags only.
- The report builder's lists are `_accColsAll()` / `_accSectsAll(o)` / `_accXKeys()` (the static lists less what `rep` or
  `filt` turned off, plus the made tags' rows). tests/tag-settings.spec.ts.

## Tapping a tag shows its name and description (2026-11-18)

The user: "make clicking on a tag from staff shows the name and description of it". `_tagTap(id)` adds
`data-tag-tap` and a `data-on-click` calling `_tagInfo(id, event)` to every tag mark after a name (`_cmChip`, `_snChip`,
`_infChip`, `_foodChip`, `_fwkChip`, `_imcChip`, `_blkChip`, the work tags) and to `_tagChip` (accounts, Members, the
Tags page; `_tagChip(tg, ct, noTap)` leaves it off inside a pop-up). `_tagInfo` stops the event, so the row, card or
button around the mark does not open too, and draws the tag's face, `tags.name` and `tags.description` (or `tagNoDesc`)
in `#confirm-modal`, lifted to z-index 210 (`.tag-info-bd`) so it shows over the edit-booking dialog. With
`#confirm-modal` already up the tap is left alone. The picker's buttons (`.am-pick`) keep their own job.

## The Petromin tag and Petromin Days (2026-10-12)

The owner: "add a new petromin tag that gives its holders access only to petromin sessions through a new event
card that has the name Petromin Days that only is visible for petromin tag holders". Community members still find
the Petromin nights inside MicroMobility Experiences, as before; an account holds the Community tag or the Petromin
tag, never both ("show an error that asks that only one of them must be given per account and vice versa").
- **The tag** `tag_petromin` (slug `petromin`, locked; migration 20261012180000). `TAG_BRANDS.petromin` has a
  `img`: the chip is white (`fill`) edged in Petromin red, with Petromin's logo in its colours (`.tag-img-pm`,
  assets/petromin-logo.png; the owner swapped it in for the first look, PETROMIN in white on red, the same day).
- **The card** (`_pmCardHtml`, first on the picker) shows only while `_pmMember()` says yes: `petromin_member`
  (token-checked, a bare boolean like `community_member`), asked once per account, a no again after ten minutes, a
  failed check after one. `selectEvent('petromin')`, a night's tap under it and the confirm (`_sessGate`, which picks
  the Petromin or the Community gate for a date; the confirm once asked the Community one alone and refused every
  holder at the last step) go through `_pmGate()` (asked afresh
  unless a yes is held; a no says `pmDaysNo`). `_evMatch(s,'petromin')` = the Petromin nights; `_evOf` files a night
  under `petromin` for a holder (`_pmHeld()`), under `community` for everyone else. `?ev=petromin` links work.
  Details on a night show to holders too; its "Who" reads Community members and Petromin's team.
- **The database**: `_community_booking_gate` lets a Petromin tag holder (`_petromin_holder`) onto a ride whose
  `ride_kind` is `petromin`, and nowhere else members-only; `customer_booking_update`'s re-book path likewise
  (patched by one anchor). Nothing about prices changed: the 50 SAR is still the form-registered employee's.
- **One of the two**: `customer_tags_one_of_two` (trigger, `_tag_one_of_two`) refuses either tag on an account that
  holds the other in force or still to start (`TAG_EXCLUSIVE`). Staff are told first: `_tagRival` / `_tagRivalHeld`;
  the grant dialog shows `_tagOneOfTwoWarn()` and its Add waits; the application dialog (`_caApRival`) the same with
  Approve waiting; a bulk approval counts such an account as not approved; the bulk Tags tab refuses the whole grant
  (`tagOneOfTwoN`). `staff_community_approve` hits the trigger too, so the server holds the rule whatever the page.
  `tests/petromin-days.spec.ts`.

## People > Suggested tags (2026-12-08, no migration)

The user: "add me a new page in staff for suggested tags to be given to people do your deep research and implement it".
People > More > Suggested tags (`/people/suggested-tags`, sub-view `sugtags`, `_commSugTags` in the peoplemore part):
who should probably hold a staff tag they do not hold yet. Nothing is given by itself.

- **Signals** (`SGT_RULES`, one row per tag; `p` the profession, `w` the company or school): whole words after `_dcFold`
  (`_sgtHas`; an Arabic word also behind ال / و / ب / لل), `s` likely, `m` maybe, `no` turns the half off, `dn` makes a
  likely one a maybe (art director, section head), `x` likely only as the whole answer (Sela, Elm, SAMI, SAB, GIB,
  SAMA, ANB). A profession saying student, trainee or undergraduate (`SGT_P_NO`) suggests no job tag. Tags read:
  Medical doctor, Banker (+ the bank names `SGT_BANKS`), PIF (`SGT_PIF`, PIF_COS's companies), Lawyer, HR, Marketing,
  Senior, Diplomat, Food worker, Food blogger, Influencer (also Instagram followers through `_igNum`: 10k+ likely,
  5k+ maybe; the 72 holders' quarter mark was 9.8k on prod), IMC (not IMC College) and Petromin.
- **Left out on purpose:** Community (approving an application gives it and staff may untick it there: on 2026-12-08
  185 approved accounts were without it), VIP / VVIP (PIN), Blacklist, Special needs, event and bike tags (nothing on
  file says). A tag missing or hidden on the Tags page is not offered; nor is a tag held now, or one whose rival is held
  (`_tagRivalHeld`: Community and Petromin / Victory Lap).
- **Each row** says Likely or Maybe and the answer it was read from; PIF and Banker rows name the company or bank
  (`_sgtCo`; another bank by the name typed). **Give** opens `showTagGrantModal` with that company picked; **Give to all
  likely** (per tag, a second tap on the same button) writes as the group grant does (`_segTag`: a lapsed row gives way,
  upsert on the key, 200 a time, PIF/Banker with their `note`); **Not a fit** and **Suggest again** are the team's,
  `staff_options` `tag_suggest_no` (entries `<account>|<tag>`, any staff may write a new key: `_staff_opt_ok`).
- Filters (`_fPanel` key `sgt`): tag, how sure; advanced Show (Suggestions / Marked not a fit). Keys `sgt*`.
  tests/suggested-tags.spec.ts.
