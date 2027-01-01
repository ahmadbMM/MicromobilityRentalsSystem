# Project instructions for AI coding agents

MicroMobility — a bicycle rental booking + staff management web app. Customer booking, staff check-in/POS/inventory, EN/AR bilingual. Vanilla JS front end on Supabase, deployed to Cloudflare Pages (project `micromobilityrentals`). Customers use **https://experiences.micromobility.sa** (since 2026-11-09; it was https://micromobilityrentals.pages.dev, see "The move to experiences.micromobility.sa" below); staff use https://staff.micromobility.sa.

## Features: read the file before you touch the feature

Each file holds what one part of the app does, why, and what must not break. Read the one you are about to change, and write what you
change there, not here; then run `node scripts/split-agents.mjs` for this list. "See ... below" in a section may mean another file: search
`docs/features`.

<!-- index: scripts/split-agents.mjs -->
- [applications](docs/features/applications.md): Applications: invited riders' lists, revoking, learn-to-ride priority; Applications filters and sorts; money spent on every account list; Applications, made the admins' own; Applications: what changed, checks, several at once; the form's status page; Applications at production size; A Customer button on every application
- [badges](docs/features/badges.md): Badges staff give; Badge requests; Titles and the Community page
- [breakfast](docs/features/breakfast.md): The breakfast stop by name; The breakfast spot, told at a time staff choose; The breakfast spot for members only; The breakfast pass: the Saturday breakfast is for the riders who rode
- [care-and-safety](docs/features/care-and-safety.md): Help and Help on the ride; Last feedback at check-in and Book next week; Testimonials; Safety feedback; Low rating on the last ride: the roster's mark; Care: low ratings become cases; Care lists and numbers
- [community](docs/features/community.md): Helper path; Invitations and the Community page's activities; The Community tab rebuilt; Community reaches members where they already are; Mentorship programme; Ask in the Community tab; My interests; Suggest a ride; The Community chat; Club calendar; Members book first; People: Customers and Community in one section; A Community member's profession and company or school are required; Competing in a sport; Ask
- [customer-experience-dec30](docs/features/customer-experience-dec30.md): Locked rides, the riders step and movement between screens; Home, the race card and one queue of pop-ups; The ticket: moving, cancelling, called-off rides and the workshop transfer; The ticket on a ride day; My goal; A bike's own tag, the return desk's code and the safety form; A receipt on WhatsApp; Riders I book for, Text size, the Privacy Notice row; Keyboard and screen reader; Empty lists, select arrows and wide screens; Hours, dates and counts in each language; Sign in, on screen before the app; Create account in three screens; Help's answers, bad weather and the AlUla plan; No signal, new versions and first-load weight; Text sizes and weights
- [events](docs/features/events.md): The Ramadan season; Run for Her; Victory Lap by Fitness Empire; Victory Lap 2nd Edition; About this event and Details; DEFE 5KM Run; Riyadh Marathon Build Up Race - Jeddah; AlUla Trail Race Trip; Yoga; KAUST Triathlon; Tee Painting Workshop; KAUST Triathlon Transport; Wednesday Community Ride; Friday Ride and the Friday Ride tag; Farm House Night; Saudi Arabia T100 race registration (`t100r`); Featured; Build-up plan; Blood Donation event; Arena Heros Hybrid Race; The birthday week; The bike collection areas and their TVs; Distance leaderboards
- [lockers](docs/features/lockers.md): Lockers
- [more](docs/features/more.md): New features build; The 2026-09-27 feature round (blocks 1-13); Bug hunt fixes
- [people](docs/features/people.md): Deleting an account archives it; Accounts and Members as a list; Customer activity; Flag every field; A second emergency contact; The first emergency contact is required; Personal data hidden until shown; Blood type on the account; Tidy answers: capital letters and one name for answers that mean the same
- [petromin](docs/features/petromin.md): Petromin night booking numbers; Petromin invitees; One Petromin page; A Petromin night's visitor
- [race-results](docs/features/race-results.md): Race results
- [reports](docs/features/reports.md): The reports rework; The Saturday Social Ride report; Bike types and prices report
- [rider-pages](docs/features/rider-pages.md): The customer system; My Bookings as a Wallet; My Bookings after the research round; A code tapped fills the screen; The booking ticket after the Bookings research; The Bookings page after the Bookings research; Less like a template, second pass; Rider round two; The Reserve research, built; A ticket with no signal, and the Arabic word for a ride; A shorter rating page, 44px targets; The ride night on the ticket, the route, Your rides; The account page in three parts, Account as a menu; My records on Stats; Referrals; The customer features round; Invite to a session; Rider UI round; Experiences rebuild, the app's half; Experiences review, the booking app's fixes; The rider round of 25 December 2026, part two; My Bookings: a change that costs more or waits is said first; Friends; Print a week of birthdays, for one customer account
- [saturday-ride](docs/features/saturday-ride.md): The Saturday ride asks "Do you own a bike?"; The Saturday ride: a section of its own; The week on Bookings and its WhatsApp announcements; When a Saturday ride code closes
- [sessions](docs/features/sessions.md): Closing one bike type on a session; The "i" beside a bike type; Few spots left; A theme per session; Sessions is a section of its own; Cancel session: the money and the codes go back; Few spots left, automatic; No bikes at check-in and check-out on a session without bikes; Gravel bikes counted as Road or Hybrid; Rain warning on a session, on demand; The water of a session
- [staff-bookings](docs/features/staff-bookings.md): Bookings in colour; On the house is approved on the server; Staff comments; Undo check-in on the server and the outbox's new kinds; Bookings from the 2026-11-06 staff review; Scanning and check-in round: the roster; The calling screen; Move N: the ticked riders to another session; New since you last looked; Late arrivals; Lost and found; The code a booking used; Staff round two outside the roster; Booking card: a booking's ticket as its rider sees it; Booking details
- [staff-panel](docs/features/staff-panel.md): How the staff panel stays in sync; Addresses: every section and sub-view has its own path; The staff half is a separate file; Desk speed; Staff UI pass; Staff panel tidy; The request lane and the database's load; The simple phone view; Home
- [staff-round-s10](docs/features/staff-round-s10.md): Staff round s10: the desk's writes; Staff round s10: paint; Staff round s10: desk flows; Staff round s10: headers; Staff round s10: lists, filters, saved views, People groups, Team, History log; Staff round s10: the shell; Staff round s10: trust (permissions, accessibility, targets, Arabic); Staff round s10: handover notes, incidents, places left per type; Staff round s10: the merge; Staff round s10: the look pass; Staff round s10: People in parts; Staff round s10: night checklists; Staff round s10: each bike type capped on its own; Staff round s10, second batch: follow-ups, the WhatsApp log, search operators; Staff round s10: the Door role; Staff round s10: the second batch merged
- [store](docs/features/store.md): Vendors (F&B, 2026-10-03; first named "F&B Partners", every internal name renamed to vendor(s) the same day); Online payments and the store; The store's catalogue in the live staff app; Staff UI round ui30: Store, Marketplace, Payments; Custom bikes; The MMC x KAUST collection; Merch > Releases; Merch page look
- [surveys](docs/features/surveys.md): Surveys; Surveys: the staff section
- [tags](docs/features/tags.md): The blacklist tag; The tag redesign; VVIP, and VIP as bike rentals only; The influencer tag; The IMC tag; The food blogger tag; The food worker tag; The work tags: Lawyer, HR, Senior, Marketing; The Medical doctor and PIF & subsidiaries tags; The Raw carbon bike and Customized bike tags; Names on five tag chips; The Banker tag; The Diplomat tag; Tag settings; Tapping a tag shows its name and description; The Petromin tag and Petromin Days; People > Suggested tags
- [team](docs/features/team.md): Team > Invite writes Auth's tables itself; Team > Edit details; Team round A: Access list, person window, leave the team, My access; Tonight's crew and Call for help; First names only: a restricted front desk account; The Bike crew role; Forgot password: a staff section; Access hours; Team round B: Rota, tonight's crew, hours follow the rota, close-out check, payroll; Work check-in by location; Team > Open Sports Days
- [volunteers](docs/features/volunteers.md): Volunteers and their portal; The volunteer certificate is one design, in `certificate/`; Volunteer enhancements; Staff rate volunteers; ID badges for the team and the volunteers; JCC Volunteers, places and a staff account's rider account; Work points; The Volunteering page
- [waitlist](docs/features/waitlist.md): Full, no waitlist; A rider may move onto a full date's waitlist, asked first; The Waitlist section is gone; bookings take a W number; A circuit night's waitlist collects later; Ride reminders and waitlist offers
- [wallet](docs/features/wallet.md): The wallet pass function is built, not hand-edited; Wallet passes after the Bookings report; Passes that update themselves, and the member card; Tickets and Wallet passes in their event's colours; The wallet; The MicroMobility logo
<!-- /index -->

## ⚠️ The #1 rule: `index.html` is GENERATED — do not edit it

The served `index.html` is a **minified build artifact**. The editable source of truth is **`app.src.html`**.

- Edit **`app.src.html`**, then run **`npm run build:html`** to regenerate `index.html`.
- Commit **both** files.
- Never hand-edit `index.html` — your change is overwritten on the next build. (There is deliberately no "generated" banner in it: the file is public via View Source, so the rule lives here instead.)
- The build (`scripts/build-html.mjs`) strips comments + whitespace from the inline JS/CSS but does **not** mangle names — the app references global function names as strings inside `onclick="fn()"` handlers, so renaming breaks it.

## Layout

- `app.src.html` — the app (UI + logic + i18n) in one vanilla-JS file; its staff sections are in `src/js/staff/` (2026-12-26). **Edit here or there.**
- `src/js/` — pieces of that same file, put back where `app.src.html` says `<!--include:src/js/...-->` (one global scope, nothing imported). A staff
  section found in `src/js/staff/<section>.js` is edited there. A script or spec that looks for code reads the joined text, never `app.src.html`
  alone: `appSource()` in `scripts/split-staff.mjs`, `appSrc()` in `tests/helpers/app-src.ts`; `ownLines()` turns its line numbers into the files' own.
- `index.html` — generated minified output (served). Don't edit.
- `styles.css`, `service-worker.js`, `manifest.json` (the riders' app), `manifest-staff.json` (the staff address's own, named by the first script in the head), `*.png` — served static assets.
- `staff/index.html` — tiny redirect stub for the `/staff` entry.
- `staff.micromobility.sa` — the same app on a custom domain of the same Pages project. `_isStaffHost()` locks it to the staff side (sign-in or panel only; `goLanding`/`goCustomer` lead back; `body.staff-host` hides the customer chrome), and `functions/_middleware.js` serves it `noindex` with a deny-all robots.txt.
- `_headers`, `_redirects` — Cloudflare Pages config (security + cache headers). Internal files are hidden by `functions/_middleware.js`, not by `_redirects` — see below.
- `robots.txt`, `sitemap.xml` — served SEO files (also copied into dist builds). Both are **regenerated by `npm run build:html`** from `site.config.json`, which is the single source for the public origin (`__SITE_ORIGIN__` in `app.src.html`). Change the domain there, not in six places.
- **The move to experiences.micromobility.sa (2026-11-09).** `site.config.json` holds `origin` and `formerOrigins`; `npm run build:html` substitutes `__SITE_ORIGIN__` / `__SITE_FORMER_ORIGINS__` in the page and every script, and stamps `SITE_ORIGIN` / `FORMER_HOSTS` into `functions/_middleware.js` and `LIVE_CUSTOMER_HOST` into `service-worker.js` (CI's freshness step checks all of them). On a former host (exact hostname; previews `<hash>.micromobilityrentals.pages.dev` are untouched) the middleware: keeps `/api/*` answering (pages opened before the move, and `_push_drain_call` in the database); answers `/service-worker.js` with a worker that empties the caches, unregisters and says `shell-updated`, so a phone running the cached old app reloads into the server (which is why `service-worker.js` runs the middleware, `_routes.json`); sends staff links straight to the staff host; hands a browser's top-level visit (and the old worker's same-origin refresh of the shell) a page that carries the app's `cq_*`/`mm_*`/`sb-*` storage to the new address in the fragment `#mm-move=<base64url JSON>&mm-hash=<original fragment>`, removes what it carried and goes on to the same path and query; and 301s everything else (crawlers and link previews send no `Sec-Fetch-*`). The page's first head script takes the hand-over in, only when `document.referrer` is a former origin and never over what the new address already holds. Static files (`_routes.json` excludes) are still served on the old host as they are. `tests/site-move.spec.ts` covers it, with a real worker. Supabase Auth's Redirect URLs must list the new origin (Google/Apple come back to `location.origin + pathname`).
- `sql/` — database SQL. `sql/applied/` is the frozen record of hand-run production migrations (incl. `security-migration.sql`, the applied access-control model); `sql/rollbacks/` holds emergency-only undo scripts. See `sql/README.md`.
- `supabase/migrations/` — **all new schema changes go here** via the Supabase CLI (see its README). Never hand-paste schema SQL into the dashboard editor again.
- `supabase/checks/security-attributes.sql` — run it after any migration that touches a function; it prints one row per drift and nothing when clean.
- `SECURITY-RUNBOOK.md` — the production security model (RLS, RPCs) and staging-first procedure.
- `tests/` — Playwright suite (`npm test`); all Supabase traffic is stubbed, tests never touch prod: `playwright.config.ts` makes `*.supabase.co` fail to resolve, so a tab, popup or context with no `stubSupabase` of its own fails at once (each page needs its own call; `tests/no-production.spec.ts`). `tests/a11y.spec.ts` is a report-only axe-core audit (flip `STRICT` once clean).
- `scripts/build-html.mjs` — the minify build, with the build checks below. `scripts/check-i18n.mjs` — CI gate: every language in `LANGS` carries every English key (no missing, no extra, no empty, same `{n}` placeholders); every key the code asks `t('…')` for is defined in `en`; and it lists, as a warning, the `en` keys nothing references.
- **Languages (11, and 5 more on the rider pages):** English and Arabic live inline in `app.src.html` (`const LANG={en:{…},ar:{…}}`); French, Spanish, Portuguese, Urdu, Hindi, Tagalog, Nepali, Bengali and Malay (`ms`, Bahasa Melayu, added 2026-11-20) are `i18n/<code>.json` (pretty JSON, one key per line) that the build merges and extracts to `lang/<code>.json` like Arabic. To add a string: add it to `en` and `ar` inline **and** to every `i18n/*.json`, or `npm run lint` fails. **German, Indonesian, Japanese, Russian and Chinese** (`de id ja ru zh`, `rider:true` in `LANGS`, 2026-12-26) carry the rider strings only (the keys of the built `lang/ar.json`): a new rider string goes in their packs too, and a new word row of a lazy module goes in `i18n/rows/<code>.json` by its English (the rows stay 11 long; `scripts/cut-words.mjs`). A staff list of languages uses `LANGS_ST` (the eleven), and a staff page read in one of the five opens in English. A count is a plural base read by `_tn()`; `scripts/i18n-allow.json` holds the old exceptions and only shrinks. To add a language: a `LANGS` entry (native `label`, `locale`, `rtl`), its `i18n/<code>.json`, an `<option>` in `#lang-btn`, a `hreflang` link, `site.config.json` `languages`, the `_ok` list and the `_ldL` loading label in the head script, the staff message tables keyed by language (`BD_MSG`, `CA_*_MSG`, `LA_*_MSG`, `LM_LINE_DEF`, `REM_MSG*`, `N6C_LATE_MSG`), every lazy module's `*_LANGS` list and its 11-element word rows, `t/words.js` (the five: `t/words-more.js`) with `t/t.js` `LANGS`, `functions/api/ics.js` `FEED_LANGS`, `functions/api/google-wallet.js` and `scripts/wallet/pass-i18n.js`, `push-send.js` `PUSH_LANGS`, and in the database the `lang` checks of `push_prefs`/`push_words`, the `p_lang` lists of `customer_push_prefs_set`, `_updates_text` and `calendar_link`, the `push_words` rows and `learn_skills.name` (migration 20261120230000 did all of these for Malay, 20261228135000 for the five). RTL styling is `:is(html[lang="ar"],html[lang="ur"])`; Devanagari (hi/ne) uses the self-hosted Noto Sans Devanagari; Urdu's titles and sentences on the rider pages Noto Nastaliq Urdu, its buttons, tabs and fields IBM Plex Sans Arabic. Country of residence and nationality share one list (`NATIONALITIES`, every country except Israel, deliberately) and one label function: `nationalityLabel` uses the browser's own region names (`Intl.DisplayNames`) in every language, with the curated Arabic names (`COUNTRY_AR`) taking precedence. City of residence offers every city of the chosen country from `cities/<iso2>.json` (fetched when the country is picked, versioned by `CITIES_V`, which the build stamps); city names are translated for Arabic only. Those files are generated from GeoNames by `node scripts/build-cities.mjs <folder>` (see its header), which is not part of `build:html`; names riders saved before it existed are kept verbatim by its `LEGACY` list.

## Backend / Supabase

> **`CREATE OR REPLACE FUNCTION` replaces the whole definition, attributes included — and `pg_proc.prosrc` returns the BODY only, never the header.** Reproducing a function from `prosrc` therefore silently drops `security definer` and demotes it to invoker rights. That is exactly how staff lost the ability to add riders (2026-09-04 → 2026-09-07): `_enforce_booking_price` became invoker and could no longer call `_promo_valid`, which is deliberately revoked from `anon` and `authenticated`. Customer bookings kept working the whole time — they run inside `customer_create_booking`, which IS definer — so nothing surfaced until a staff member tried. Always copy the header (`SECURITY DEFINER`, `SET search_path`, volatility) from the previous migration, not from `prosrc`, and run `supabase/checks/security-attributes.sql` afterwards.


- Production is `qpffkzmsfyilicwcsszz` (Frankfurt, eu-central-1) since the move of 2026-10. The previous production `amyqxovbnlreassrqihr` (Mumbai) is kept read-only for rollback; `ariyvnxeywozmwxmylhb` is an older data copy.
- **`SECURE_AUTH` defaults ON in production.** In secure mode the app talks to `SECURITY DEFINER` RPCs + a no-PII `queue_public` view instead of reading the locked tables directly. `localStorage.cq_secure_auth` ('1'/'0') overrides for testing.
- Customer PII: `customers` is staff-only. `queue_entries` was world-readable **and** writable via the anon key until `supabase/migrations/20260815120000_security_lockdown.sql`. That migration closed UPDATE/DELETE for good. SELECT and INSERT are closed too since `20260820120000_close_queue_entries_public_read.sql` (read applied 2026-08-24, insert 2026-09-20): staff read and write the table under `is_staff()`; customers read the no-PII `queue_public` view and their own rows through `my_bookings()`, and book through `customer_create_booking()` (the offline outbox tries it first). Writes to `bikes/sessions/inventory/promo_codes` are staff-only. Passwords are bcrypt (login rate-limited). Staff authenticate via Supabase Auth (`staff` table + `is_staff()`).
- **A new table is granted by its own migration (2026-10-30).** From 2026-10-30 Supabase no longer grants new tables to `anon`/`authenticated` by itself (existing tables keep theirs), so a migration that creates a table carries its `grant` (or a `revoke` that says nobody) and `enable row level security` next to it; `tests/build-checks.spec.ts` fails one that does not.
- Any new customer-side write to a locked table must go through a token-checked RPC (see `customer_booking_update`, `customer_addon_stock` for the pattern) — a direct table write will silently fail under RLS.
- **Waiver versions are checked on the server (2026-10-05, migration 20261005210000).** `_waiver_min(kind)` holds
  the current minimum of each waiver - `ride`, `swim`, `activity` - and `_waiver_outdated(version)` is true for a
  version older than the minimum of the kind its prefix names (none = ride, `swim-`, `activity-`; `workshop-` is
  the activity waiver's old name). `customer_create_booking` and `rider_register` (the Petromin form) then raise
  `WAIVER_OUTDATED` (P0001); a version with an unknown prefix, one that does not parse and a newer one all pass.
  After a waiver bump: keep the format `[prefix-]YYYY-MM-vN`; change the version everywhere it is written
  (`WAIVER_VERSION` / `SWIM_WAIVER_VERSION` / `ACTIVITY_WAIVER_VERSION` here, `WAIVER_VERSIONS` in mm-platform
  `apps/web/src/content/waivers.ts`, `WAIVER_VERSION` in mm-platform `forms/petromin/src/live-submit.js`);
  deploy both; then, in a new migration, `create or replace` `_waiver_min` with the new version of that kind
  (header as in 20261005210000: `language sql stable set search_path to 'public'`, revoked from
  public/anon/authenticated). Raising it first refuses every page that still carries the old text.

## Workflow

- **Deploy** = push to `main`, and CI is the only deployer: `.github/workflows/ci.yml` runs lint, the build-freshness check and the Playwright suite, and its `deploy` job uploads `dist/` to Cloudflare Pages only when all of them are green and no newer commit is already live (it reads the commit off the live deployment, `--commit-hash`; main having moved on is no reason to skip) (Cloudflare's own Git integration is disabled; the job skips itself, and says so, when the `CLOUDFLARE_*` secrets are absent). A red run ships nothing (OPERATIONS-TODO.md §1). When the deployed version does not answer and the live site is broken, the job puts the deployment before it back (code only, never the database). Actions are named by full commit SHA; browser libraries are listed in `scripts/vendor-versions.json`.
- Before committing app changes: `npm run build:html` then `npm test` (it runs the build itself first; `.npmrc` switches npm's pre/post scripts off). `npm run lint` = eslint + tsc + i18n key checks.
- **Spec tags.** Name a new `describe` with a tag so a slice runs alone: `test.describe('@staff:bookings …')`, `'@customer:reserve …'`, `'@build …'`, then `npx playwright test --grep @staff:bookings`. Existing specs keep their names; add the tag when you touch one. Every run also writes `tests/.results/last-run.json` (gitignored): a test that passed only on a retry is `"status": "flaky"` there, CI joins the shards into one report with the traces of what failed or was retried (`gh run download <run id> -n playwright-report -D report && npx playwright show-report report`) and lists those tests in the run's summary. `nightly.yml` runs the suite at 23:30 Saudi time and at the month's end (`NIGHTLY_CLOCK=late|month-end`, `scripts/clock-shift.ts`; it works locally too) and never deploys. The rider's main flows also run in WebKit: `npx playwright install webkit` once, then `PW_WEBKIT=smoke npx playwright test --project=iphone` (`PW_WEBKIT=rider` for every rider spec). Lint refuses a spec's missing `await` and any more `waitForTimeout` than `scripts/spec-sleeps-baseline.json` allows (`node scripts/check-spec-sleeps.mjs --write` after taking some out).
- **Merges (2026-12-25).** `.gitattributes` marks the files the build writes whole, so a merge keeps yours instead of stopping
  on them: once per clone `git config merge.ours.driver true`, and after every merge or rebase `npm run build:html`.
- **An error's place.** An `error_log` row ends in `at app.js:812:4031 _fn < ...` (its first three stack places) and carries the
  build as `b=<tag>`: `node scripts/trace-error.mjs app.js:812:4031 <tag>` prints the function and the line of `app.src.html`.
  No source map is shipped.
- **A name nobody defines fails `npm run lint`** (`scripts/check-globals.mjs`: the main script and every hand-written module;
  also a key written twice, a `const` assigned, code after a `return`). Add a new browser global to its list.

## Build checks (2026-09-28)

`npm run build:html` fails, or warns, on what the suite cannot see; `tests/build-checks.spec.ts` runs the same
functions (exported by `scripts/split-staff.mjs`) so CI catches a regression even when nobody ran the build.

- **Handler names (fails).** Every static `data-on-<event>='["name",…]'`, every `_on('name', …)` (a ternary of
  literals is read; a variable or spread is left alone) and every `['name', …]` in `_on([…],[…])` must name a
  top-level `function name(` declaration - `_onDispatch` reads `window[name]`, so a misspelling is a warning at
  tap time, not an error at load. The event type must be in `_ON_TYPES`. Names in `STAFF_ENTRY` must exist as
  plain function declarations too.
- **Bare writes (an error since 2026-12-25, with counts and the first 20).** Every `sb.from('<table>').insert|update|delete|upsert(`
  is `await _wr(promise, ctx)` or hands its result to `_writeErr(res, ctx)` (a bound name, `res.push(u)`, a
  `Promise.all(calls)` alias and `for (const r of results)` are followed one hop). A write that is deliberately
  unchecked - a rollback, a best-effort touch - carries the marker comment **`// fire-and-forget`** on its line
  (or on the first line of its statement); `staff_actions` and `error_log` need no marker. Writes that read
  `.error` themselves or return the write to a caller are reported apart. The tail is at zero since 2026-10-05:
  the build fails on any bare write or one that reads `.error` itself; in a hand-written module only on a bare one.
- **One look (fails; 2026-12-25, `scripts/check-design.mjs`).** The brand colours, motion times, card shadows and corners are the
  website's (`scripts/brand-tokens.json`, named at the top of styles.css: `--mm-*`, `--t-fast/base/slow`, `--ease-out/std`; the riders'
  Latin typeface is the one name `--face`); a new shadow names a step; an earlier declaration a later one of the same selector beats is
  taken out; an `@media` width is on the scale (380 480 640 / 768 1024 1280); a 24-grid line icon has the stroke `_cuIc` gives its size.
  What was there before is in `scripts/design-baseline.json`, which only shrinks (`--write-baseline`).
- **Field names (warns, with a count and the first 20; 2026-10-04).** Every `<input>`, `<select>` and
  `<textarea>` has an accessible name: a `<label for>` naming its id, a wrapping `<label>`, `aria-label`,
  `aria-labelledby` or `title` (a placeholder is not a name; the attribute must be written on the tag, not
  in a `${variable}`; a tag named in a comment is not a field). Each half is read and reported on its own:
  the staff half's functions, then the customer half's functions and the page's markup (2026-10-05). Both
  are at zero, and build-checks.spec.ts fails when either is not; keep them there. Popups likewise carry `aria-labelledby` (their title's id) or `aria-label` - the
  name is also what keeps a redrawn popup's scroll and focus (`_popStill`); build-checks.spec.ts holds both.
- **Size budget (fails).** `index.html` gzipped ≤ 250 KB and `staff.js` gzipped ≤ 270 KB (KB = 1000 bytes,
  zlib default level); the build prints both numbers. `SIZE_BUDGET_CUSTOMER_KB` / `SIZE_BUDGET_STAFF_KB` in the
  environment move a limit for one run; a deliberate step up edits `SIZE_BUDGET_DEFAULT_KB` with the reason in
  the commit.
- **Rider parts (2026-12-08).** The build cuts each one-off event's booking step, ticket block and skin, and the
  privacy notice's text, out of `app.js` and `app.css` into `rider-parts/<name>.js` and `.css` (generated, like
  `staff-parts/`; `RIDER_PARTS` in `scripts/split-staff.mjs`). The source stays where it is in `app.src.html`
  and `styles.css`. A part's ways in are named there as `html` (the page draws with its answer: the stand-in
  answers `''` and `_riderPartPaint` draws the page again when the part lands) or `run` (a button, a pop-up, an
  awaited save: the stand-in fetches the part, then calls it). Never name a function the page asks for a value
  while it draws or checks. Whatever the core also reaches stays in `app.js`, so a new call from the core into an
  event's code moves that code back and the customer budget (374 KB) says so. A `skin` class sends every rule
  under it to the part's stylesheet, fetched when the class is on `<body>` (`_riderPartsSync`). The worker
  precaches every part (`RIDER_PARTS` in `service-worker.js`), a staff device gets them with `staff.js`, and the
  suite's stubs load them before the boot (`window.__riderPartsNow`; `tests/rider-parts.spec.ts` sets it false).
  A new one-off event gets its own part.
- **Translation keys (`npm run lint`).** `check-i18n` fails on a `t('key')` whose key `en` does not define and
  warns with the sorted list of `en` keys nothing references (no `t('key')`, no string literal equal to the key
  such as a `SECTION_KEY` map value, no dynamic prefix read off `t('rateTag'+…)` and template-literal calls, or
  `DYNAMIC_KEYS` in the script). Prune from `en`, `ar` and every `i18n/*.json` together.
- The service worker serves navigations stale-while-revalidate (NOT network-first): a new `index.html` applies on the next load. Other same-origin assets are cache-FIRST with no revalidation, so `styles.css` is busted by a content hash that `scripts/build-html.mjs` writes into both `index.html` and `service-worker.js`. Never hand-edit those version tags.
- **An open tab hears of a deploy (2026-10-05).** The page asks for a new worker once an hour (`reg.update()`); a new one
  installs, activates and claims the tab. Its `activate` posts `{type:'shell-updated'}` to every window when an older
  `mmcq-*` cache existed (an update, not a first install), and the page also takes `controllerchange` as that message
  when it already had a worker (`_swMsg`, `_swHadCtl`): a silent reload in the first seconds, else the Refresh bar. The
  cache name also hashes the page as the build writes it (and the site origin), so a markup-only deploy is a new worker
  too. `tests/fix5-sw-update.spec.ts`. A worker change committed from a worktree carries origin's stamps; the build
  rewrites them.

## Do not expose internal files publicly

Cloudflare Pages serves the repo root, so internal files must be blocked from public serving. The live gate is `functions/_middleware.js` (a **denylist** by extension and path prefix); `_redirects` no longer carries rules. The denylist passes `.html`/`.js`, so a committed prototype directory stays publicly reachable unless its prefix is added — `design_handoff_erp_reskin/` is blocked by prefix for exactly this reason (it is internal reference; the real staff mobile number it carried was replaced with invented ones on 2026-10-05, and only made-up numbers belong in it). `.wrangler/` (wrangler's local dev state) is `.gitignore`d since 2026-10-05 and blocked too. If you add a new served asset, also add it to `FILES` in `scripts/assemble-dist.mjs` — that script now fails the build when a listed file is missing.

**`dist/_routes.json` (2026-10-05).** `scripts/assemble-dist.mjs` writes it (`routesJson()`), in `dist/` only: include `/*`,
exclude the asset directories of `DIRS` (all but `functions` and `staff`) and the root's static `FILES` (all but
`index.html`, `404.html`, `robots.txt`, `sitemap.xml`, `_headers`, `_redirects`), so a font, image or script no longer
runs the middleware. Everything else still does: `/`, the app's addresses, `/api/*`, `/staff/`, the staff host's robots
and noindex, the hold, and every address the denylist refuses. A new directory in `DIRS` is excluded automatically:
it must hold only files the middleware would pass (no config `.json`, no source), and assemble-dist copies no dotfiles
into it. `tests/fix5-build-headers-routes.spec.ts` checks the rules the way wrangler validates them (100 rules, 100
characters, no overlapping `/x/*`) and runs every excluded file through the middleware. A root served as it is has no
`_routes.json` and keeps the middleware on everything.

## Traps in the one-file app (learned from 2026-09-11, NFC bike check-in)

- **The dialog focus manager refocuses 40 ms after a modal renders.** `_syncModalFocus` watches
  the DOM and, when a `.modal-backdrop` newly appears, focuses its first control 40 ms after the
  LAST mutation, so under load it can land well after 40 ms. Since 2026-09-16 it leaves focus
  alone when it is already inside the new modal (the check-in modal's own 120 ms focus, or a
  person already typing); before that, it pulled focus back to the first pay toggle and specs
  that typed into a fresh modal lost keystrokes to the wrong field.
- **A popup redrawn in place stays put (2026-09-29).** Popups redraw by writing their whole markup
  again (`m.innerHTML=...` with the backdrop), which replayed the entry animation, scrolled them to
  the top and dropped the focus ("why does the popup refresh" - the owner, on the badges dialog). A
  document observer (`_popMo`, next to the data-cssv one) now finishes the new copy's ENTRY
  animations (`_POP_IN`: modalSlideUp, popIn, ciDrawerIn...) whenever one write swaps a popup root
  (`_POP_ROOT`) in a `[data-host]`, on `<body>`, or in a host made on demand under it, while the host
  is showing; when the title (the dialog's aria-label / aria-labelledby) is the same it also puts
  back each scroller's position and the focused control (by id, else its `data-on-click`, else
  tag and classes). A host shown by the same write (its style went from display:none) animates as
  an opening. So: redrawing a whole popup is fine; give it a stable title, and a new animation
  that is an entrance must join `_POP_IN`. tests/popup-redraw.spec.ts.
- **Boot-time actions must wait for the first data load.** At boot the staff panel opens before
  `loadData()` has filled `S.bikes` / `S.queue`. Anything triggered from the URL or a parked value
  must `await (_loadInFlight || loadData())` when `!S.dataLoaded`, or it acts on an empty fleet and
  silently does nothing (`_bikeArrived` does this).
- **The staff-auth restore at boot revokes the unlock under secure mode.** `_restoreStaffAuth`
  removes `cq_staff` when it gets a clean "no session" or "not staff" verdict. Any per-session
  state that must die with the unlock (the open check-in, for one) has to be cleared INSIDE that
  same `if(SECURE_AUTH){...}` block, not after it; placed after, it runs on every boot in the
  test environment (SECURE_AUTH off) and wipes state that a still-valid session depends on.
- **Names in the shell** (2026-12-25): an `aria-label` written into the static markup carries `data-al="<key>"`; `_pageNames()` says it again in the page's language, and `check:i18n` fails without it. A box for a name or free text has `dir="auto"` (and `placeholder=" "` when it has none).
- **Number boxes** (2026-12-25) are `type="text" data-num inputmode="decimal|numeric"`, never `type="number"`: a listener on `window` turns the digits of any keyboard into Latin ones before a handler reads them, and keeps a minus only where `min` is absent or below 0.
- **Hours a rider reads** (2026-12-25) go through `sessionTimeZ(s)`: `sessionTime` and, on a device in another zone, "Riyadh time".
- **Pop-ups in `#confirm-modal`** (2026-12-25) are built by `_cuDlg({id,title,body,...})`. While a dialog with `aria-modal="true"` is on top, the parts in `_BEHIND` are `inert` (`_inertSync`); a new part of the page outside them goes on that list.

## A refused write is said, never swallowed (2026-09-27)
- supabase-js answers `{error}`; it does not throw. `try{await sb.from(...).update(...)}catch(e){}`
  therefore never saw a refusal, and a Saved toast followed a failed save (53 such writes in the
  2026-09-27 review). Every write goes through `_writeErr(res, ctx)` (aborts the action) or
  `await _wr(promise, ctx)` (awaits, reports through the error bar, returns true when refused).
  Only logging (`staff_actions`, `error_log`) and rollback compensations stay fire-and-forget.
- Inventory saves write the item's extras (photo, price, cost, flavour, volume, nutrition) in
  ONE checked update (`_invExtraCols`), not six "tolerant" ones: every column exists.
- Bookings builds each roster layout only where it shows (`_qPhone`): the cards on a phone, the
  table everywhere else; crossing the breakpoint repaints. Specs that read the roster take both
  selectors, `.queue-table tbody tr, .q-card`.
- The staff window is not widened, the live channel not opened, and inventory not fetched for a
  signed-out visitor in secure mode (`_custOnly()`); they start when a page with live data opens
  (`_rtStart` from `showView`, `_optionalFetch` from `goCustomer`).

## Handlers live in attributes, not inline scripts (2026-09-27)

The Content-Security-Policy in `_headers` allows no inline script: `onclick="..."` is dead on the
page, and the build refuses it. Markup says what an event does in a `data-on-<event>` attribute
holding JSON - `["togglePayment","q3",true]`, the name of a GLOBAL function and its arguments -
and one document listener per event type runs it (`_onDispatch` at the top of the app script).
From a template write `data-on-click="${_on('fn', id, 'lit')}"`; `_P('value')` (JSON `{"@":"value"}`) stands for
`this.value` at the time of the event, `_EL` for the element, `_EV` for the event; several calls
in a row are `_on(['a',1],['b'])`. Anything else (a guard on the key, a style flip, a state
assignment) is a small named function `_on_<renderer>_<n>(event, el, ...)` placed right before
the renderer, and the attribute names it. Static markup carries the JSON as written, in a
single-quoted attribute. The inline `<script>` blocks are allowed by hash: the build writes the
policy line into `_headers` from the built page (never edit that line by hand), and
`tests/csp.spec.ts` walks every section under the real policy. Violations in production report
to `/api/csp-report` (which, since 2026-10-05, hears only the site's own pages: Sec-Fetch-Site same-origin or the
page's Origin). The policy's `connect-src` names one Supabase host (https and wss), which the build reads from the
app's `SUPABASE_URL`, so a build pointed at another project needs no second edit. The root's Early Hints (the `/`
block the build writes into `_headers`) name only addresses that never change (the font): Cloudflare replays hints
from an earlier deploy, so a `?v=` address there was fetched twice.

**No inline styles either (since 2026-09-29).** The policy has no style-src `'unsafe-inline'`: a
`style="..."` attribute (or `setAttribute('style', ...)`) is refused by the browser like a handler,
and the build refuses it first. Write a class: rules go in `styles.css`
beside their area's rules, scoped by the id the markup is drawn under (`#tab-x .xx-row`) so they
keep an inline style's precedence over the `body.view-staff` layer. A value known only at run
time goes in `data-cssv="${_cssv({'--w': pct + '%'})}"` and the rule reads `var(--w)`: a document
observer sets it through the CSSOM (allowed) on every element the page adds, and
`_cssvApply(root)` does it at once where a write is measured straight away. `el.style.x = ...`
and `style.cssText` are CSSOM and allowed; `setAttribute('style', ...)` is not. A window the page
writes (the reports, the receipt) runs under the same policy: its look lives in `report.css` /
`receipt.css`, linked with their hashes. `background:none` minifies to `0 0` and `outline:none` to
`0` (clean-css): write `background:transparent none` and `outline:medium none`. A refused style on
a real screen lands in error_log as `CSP style-src-attr: <the style> at <element> in #<host>`.

## No Google or Apple sign-in (2026-11-09)

The owner: "i don't want to have any google or apple sign in anymore" (Create account lost them on
2026-09-30). Neither page offers them, and the app has no code that starts or finishes one. At boot a
rider's phone ends a Google or Apple session supabase-js still holds (local scope only; a staff device and
email-and-password sessions are left alone), so its token is never sent again. Supabase's Google and
Apple providers go off in the dashboard (Authentication > Sign In / Providers), after this deploy. `customer_oauth_login` / `customer_oauth_signup` stay in
the database, unreachable without a provider's token.

An account that only ever signed in with Google or Apple has no password (`password_hash` 'oauth:google' /
'oauth:apple'). Still signed in on a phone, it meets the check-up (`_customer_asks`), which opens at once
and cannot be closed (`_commAskCheck`, `_fixGate`) and is refused bookings until a password is saved
(`customer_create_booking`). Signed out, it takes Forgot password (WhatsApp to tech support): staff send a
temporary password and the rider chooses their own at sign-in (`_pwdMustCheck`). The approval messages say
so for such an account (`CA_MSG.oauth`). Staff screens keep the Google and Apple marks beside an email
(`_siHtml`): they tell staff which accounts have no password of their own (the owner, 2026-11-09).

The community application (micromobility.sa/community/registration, mm-platform forms/community) makes
the account first with the same sign-up, then sends the community questions from it
(`customer_community_apply`). The members-only popup's one button, "Apply for MicroMobility's
Community Membership" (`_commApply`), and the form's "Sign in" (`?handoff=community`) hand a signed-in
rider to its second step with a one-time code (`customer_handoff_create`). No application reply
(approve, reject, invite, changes) carries account details; a temporary password goes only in the
password message (`CA_TP_MSG`: the password, where to sign in, and that it is changed at once).

## No bar when an action is done (2026-09-27 → 2026-09-29)

The undo bar is gone (2026-09-28): `pushUndo` only logs and fills the topbar Undo (`#topbar-right
.undo-btn`) and History > Log. Since 2026-09-29 the confirmation toast is gone from the screen too
(the owner: "remove the bar that appears at the bottom of the page when an action is done", staff
and customer side). `toast(msg)` and `toast(msg,'success')` are QUIET: the element still goes into
`#toast-container` (a polite live region, so screen readers say it) with class `quiet`, drawn as
nothing. A bar is drawn only for `'error'`, `'warning'` and `'info'` - use 'info' for what the person
must read although nothing failed: nothing was done ("nothing to export", "no rider waiting"), text
to copy by hand when the clipboard refused, an upload under way. Never type a confirmation as a
warning to make it show. Specs may still read a quiet toast's text; tests/quiet-toasts.spec.ts
checks what is drawn.

## No ID or Iqama numbers (2026-10-23)

Owner rule (2026-10-23): "dont save customers ids numbers in our system". We never ask for, keep or show a
Saudi ID or Iqama number. The 2026-10-14 field (`customers.national_id`, My Account card, staff editor box) was
removed and migration 20261023180000_drop_national_id.sql dropped the column, `customer_national_id`,
`customer_set_national_id` and its `_purge_old` line, deleting every stored number. Don't add it back, in any
form, sign-up, event registration or report; an event host that needs it collects it themselves.
