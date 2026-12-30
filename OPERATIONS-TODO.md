# Operations TODO — actions that need dashboard access (not code)

These are the items from the enhancement plan that can't be done in the repo.
Delete each section when done.

## 0. queue_entries PII — DONE (stage 1 2026-08-24, stage 2 2026-08-26)
Stage 1 dropped `public read` (verified as the anon role: `queue_entries` → 0 rows, `queue_public`
→ 2,743 rows, the app unaffected; reads had moved to that view plus the token-checked
`my_bookings()` RPC). Stage 2, `supabase/migrations/20260826130000_close_public_insert_booking.sql`,
dropped `public insert booking`, the last thing the anon key could do to the table directly:
customers book through `customer_create_booking` (SECURITY DEFINER), staff under `staff insert`.
Rollback and reasoning live in the two migration files.

## 1. CI gates deploys — DONE
The `deploy` job in `.github/workflows/ci.yml` is the only deployer: it runs after lint, the
build-freshness check and the full Playwright suite, uploads the `dist/` built alongside the tests,
and skips itself (saying so) when `CLOUDFLARE_API_TOKEN` / `CLOUDFLARE_ACCOUNT_ID` are absent.
Cloudflare Pages' own Git integration is disabled, so a red run ships nothing. AGENTS.md says the
same under Workflow.

## 2. Verify booking-confirmation emails are live
Cloudflare Pages → Settings → Environment variables: confirm `BREVO_API_KEY` and
`BREVO_SENDER` are set. If not, the confirm endpoint is a silent no-op and customers
get no email. Also confirm `SUPABASE_ANON_KEY` and `DISCORD_WEBHOOK` are set for
`functions/api/booking-confirm.js` and `functions/api/log-error.js`.

## 2b. Switch on push notifications — keys generated, dashboard steps left
A VAPID keypair has been generated in the exact formats this stack needs (raw-point public,
base64url **PKCS#8** private — what `crypto.subtle.importKey('pkcs8', …)` in
`functions/api/push-send.js` expects) and round-trip verified. `push_subscriptions` exists in
production (0 rows, as expected — nobody can subscribe yet).

The private key is NOT in the repo. It is in this session's scratchpad, readable only by you:
`vapid-keys.json` under `/private/tmp/claude-501/-Users-malik-micromobilityrentals/…/scratchpad/`.
Copy it somewhere durable (a password manager) before that directory is cleaned up; if it is
lost, generating a fresh pair is cheap — it only invalidates existing subscriptions, and there
are none.

Public key (not a secret, it ships in the bundle):
`BCWHRc5qLL-3AMO2DDbTo2ftJxKDOBhleOaNW0fzaPfUV4TW4CKTlzWYw1mv_2kQxl10qqR6xTE6ak06DQqNgBQ`

1. Cloudflare Pages → Settings → Environment variables (Production):
   - `VAPID_PUBLIC_KEY` — the public key above
   - `VAPID_PRIVATE_KEY` — from the scratchpad file (encrypted)
   - `SUPABASE_SERVICE_KEY` — service-role key (encrypted; `push_subscriptions` is not anon-readable)
   - `VAPID_SUBJECT` is optional: `mailto:info@micromobility.sa` is used without it.
2. Deploy once (a variable reaches the site with its next deploy). Nothing in the code changes: since 25 December 2026 the
   page asks `/api/push-key`, which gives the public key only when all three values are there and the two keys belong
   together (204 otherwise, and nothing about notifications shows). A browser keeps "off" for an hour. Take one value away
   and deploy to switch them off again (a browser keeps "on" for a day; nothing is sent meanwhile).
3. Send one real notification to a test account before relying on it. The encryption is checked
   against the RFC 8291 vector in `tests/push.spec.ts`, but nothing has gone through a live
   push service yet.

## 2c. Wallet passes that update themselves (45 min, once; off until done)
Migration 20261228130000 lists every pass made. Without the steps below a pass is still made as before; an iPhone asks for the
newest one only when its owner pulls the back of the pass down, and nothing is ever sent. No step costs money at our size.

Apple:
1. The push needs the Pass Type certificate (the one behind `APPLE_PASS_*`) as a TLS client certificate. A Pages Function cannot
   present one, so a small Worker with no public address holds it. On a Mac, in an empty folder outside the repository:
   `openssl pkcs12 -in pass.p12 -nokeys -clcerts | openssl x509 > cert.pem` and
   `openssl pkcs12 -in pass.p12 -nocerts -nodes | openssl pkcs8 -topk8 -nocrypt > key.pem`, then
   `npx wrangler mtls-certificate upload --cert cert.pem --key key.pem --name mm-pass-apns`. It prints a certificate id. Delete both files.
2. Put the id into `scripts/wallet/apns-worker/wrangler.toml` (an id, not a secret), then in that folder `npx wrangler deploy`.
3. Cloudflare > Workers & Pages > micromobilityrentals > Settings > Bindings > Production > Add > Service binding: name `PASS_APNS`,
   service `mm-pass-apns`.

Apple and Google:
4. The same project > Variables and Secrets > Production: `SUPABASE_SERVICE_KEY` (secret, as in 2b) and `PUSH_DRAIN_KEY` (secret), the
   exact value of `select sha256 from site_keys where name = 'push-drain'`. No row there: make one with 64 random hex characters
   (`openssl rand -hex 32`). `/api/push-send` reads the same two.
5. Google only: the `GOOGLE_WALLET_*` settings (functions/api/google-wallet.js names them). Until then that half answers 501.
6. Deploy once: a setting or a binding reaches the site with its next deploy.

Check: add a pass of a test account's booking to an iPhone, move that session by half an hour, wait two minutes and open the pass.
Not proved yet: that Cloudflare speaks HTTP/2 to Apple's push server when the call also carries a client certificate (Apple takes no
older version). If it does not, the function's log says `apns` with a status, or the answer's `waiting` never falls; nothing else breaks.
In that case the sender has to run elsewhere, with the same `/3/device/` call.
The Pass Type certificate ends after a year or so: with a new one, steps 1 and 2 again beside the `APPLE_PASS_*` secrets.
Off again: remove the binding `PASS_APNS` (Apple's push), or set `PASS_UPDATES` to `off` (everything here), and deploy.

## 3. Custom domain
Attach the production domain (per the platform plan: micromobility.sa) to the Pages
project, then set `origin` in **`site.config.json`** and run `npm run build:html`. That one
value now feeds the canonical link, hreflang alternates, JSON-LD, the `og:`/`twitter:`
image URLs, `sitemap.xml` and `robots.txt` — there is nothing else to edit by hand.
Note: `micromobility.sa` currently resolves to an unrelated store, so the DNS has to move
before the domain is attached.

## 4. Supabase migration baseline (one-time)
Run `scripts/db-baseline.sh` once against production (`supabase/migrations/README.md` has the line), read the diff and commit
`supabase/baseline/`. It only reads. The replay job in `.github/workflows/database.yml` starts working by itself then.

## 5. Uptime monitoring and error alerts (10 min, free)
`.github/workflows/uptime.yml` asks the page, the Functions and the database about every half hour; a red run is mailed by
GitHub to whoever last changed the schedule. Two steps make it quicker and louder:
1. Errors: Discord > the channel > Edit channel > Integrations > Webhooks > New webhook > Copy URL. Cloudflare > Workers &
   Pages > micromobilityrentals > Settings > Variables and Secrets > Production > Add: type Secret, name `DISCORD_WEBHOOK`,
   that URL; then deploy once (a variable is read from the next deployment on). Until then `/api/log-error` answers
   `skipped: 'not configured'` and errors are only in the `error_log` table. The same URL as a GitHub secret: section 5b.
2. A monitor of its own (UptimeRobot, 5 minutes, free plan): an HTTPS keyword monitor on https://experiences.micromobility.sa
   for "MicroMobility", alerts to the same channel. The page is a static file, so this one does not see the database; the
   workflow does.
An error row's `at app.js:812:4031 ...` leads to its line with `node scripts/trace-error.mjs app.js:812:4031 <the row's b= tag>`.

## 5b. GitHub settings (5 min, once the pinned workflows are on main)
In the repository's Settings > Actions > General:
- "Require actions to be pinned to a full-length commit SHA": on. Every workflow already is, so nothing stops working.
- Workflow permissions: "Read repository contents and packages permissions"; leave "Allow GitHub Actions to create and
  approve pull requests" off. Each workflow names the rights it needs itself.
Settings > Code security: Dependabot alerts and security updates on (`.github/dependabot.yml` holds the monthly rounds).
Optional: Settings > Secrets and variables > Actions > New repository secret `DISCORD_WEBHOOK`: a version taken back after a
broken deploy, a red night and an outage are posted there. Without it they show in the Actions tab only.

## 6. Supabase hygiene (quarterly)
- Advisors: set the repository secret `STAGING_DB_URL` (the staging project's Session pooler address with a login of its own,
  see 6b's SQL without `bypassrls`), and `database.yml` runs them after every migration push and each Sunday. Until then, the
  dashboard's Advisors page by hand.
- The anon key is public: it is on every page, so seeing it in a paste or a screenshot is no leak and it is not rotated for that.
  Rotating the old kind changes the project's JWT secret: every staff session, the server key and every page break at once.
  The change to the new kind is 6a, below. A leaked SERVICE key is another matter: SECURITY-RUNBOOK.md, "If personal data leaks".
- Auth → enable leaked-password protection. The staff second step: Settings, then Settings > Business > Staff sign-ins.

## 6a. From the legacy keys to publishable keys (an hour, once; before Supabase ends the legacy ones)
The app, its Functions, the TV page and the uptime check take either kind. Both work side by side, so nothing breaks between steps.
1. Supabase > the project > Settings > API Keys > "Create new API keys". Copy the publishable key (`sb_publishable_...`) and
   make a secret key (`sb_secret_...`) named `cloudflare`. Do staging first, then production.
2. The website, the portals and the forms send the old key as a token in places: they must be ready first (their own list).
3. Here: put the publishable key in `SUPABASE_KEY` in `app.src.html`, `npm run build:html`, push. Cloudflare Pages > Settings >
   Variables and Secrets: `SUPABASE_ANON_KEY` = the publishable key, `SUPABASE_SERVICE_KEY` = the secret key; deploy again.
   GitHub > Settings > Variables > Actions: `STAGING_SUPABASE_ANON_KEY` = staging's publishable key.
4. SQL editor, each database: `update photo_trash_keys set key = '<that project's publishable key>' where ref = '<project ref>';`
5. Wait until Supabase > API Keys shows no use of the legacy keys for a week (open tabs and installed apps keep the old page a while;
   Wallet passes and calendar links go through the Functions and need nothing).
6. The same page: "Disable legacy API keys". If something stops, turn them on again there; nothing is lost.

## 6b. Backups of the production database (30 min, once)
Built and off: `.github/workflows/backup.yml` makes one encrypted copy a night once these are set. The copies are personal data:
they live in a private bucket only, encrypted for a key that is not on GitHub.
1. Decide on point-in-time recovery (Supabase > Database > Backups > Point in Time; it is a paid add-on) and write the answer
   here: PITR is ______ (decided on ______). What the plan keeps by itself is on the same page.
2. A key: `brew install age && age-keygen -o mm-backup-key.txt`. The file goes in the password manager and nowhere else: without
   it no backup can be read. Its "public key" line is `BACKUP_AGE_RECIPIENT`.
3. A private bucket: Cloudflare > R2 > Create bucket `mm-db-backups`, no public access; Settings > Object lifecycle rules >
   delete after 35 days; Manage R2 API Tokens > a token with Object Read & Write on this bucket alone.
4. A login that only reads, in production's SQL editor (choose the password, keep it out of any file):
   `create role backup_reader login bypassrls password '...'; grant pg_read_all_data to backup_reader;`
5. GitHub > Settings > Secrets and variables > Actions, six repository secrets: `BACKUP_DB_URL` (the Session pooler address with
   `backup_reader.<project ref>` as the user), `BACKUP_AGE_RECIPIENT`, `BACKUP_S3_ENDPOINT`
   (`https://<account id>.r2.cloudflarestorage.com`), `BACKUP_S3_BUCKET`, `BACKUP_S3_KEY_ID`, `BACKUP_S3_SECRET`.
6. Actions > Backup > Run workflow: green, and the file is in the bucket. Green also means that the stored copy was brought back,
   opened and counted against the database (`scripts/db-backup-check.sh`), with a key made for that run alone. From then on a night
   whose copy does not open is red, on GitHub and on the admins' "Behind the site" card. It cannot try the owner's own key: 7 does.
7. The drill, now and twice a year: a new empty Supabase project (or a local Postgres 17), then
   `scripts/db-restore.sh <file> mm-backup-key.txt <its address>`; compare the row counts, write the date and the minutes here:
   last drill ______, ______ minutes. Delete the project afterwards.
Pictures and transfer proofs (Supabase Storage) are not in the copy.

## 6c. The website's visitors counted one by one (10 min, once)
The database limits sign-in tries per visitor as well as per account. For the website to name its visitors, its three Workers and
the database share a key (the booking app needs none). The steps are in the website's repository, DEPLOY.md, "Each visitor counted on their own by the database": a row in `site_keys`,
then the same key as the secret `MM_SITE_KEY` of three Workers.

## 7. Accessibility backlog
CI now prints axe-core findings for the landing page (EN and AR/RTL) in the test job
log, report-only. Work the list down; when clean, set `STRICT = true` in
`tests/a11y.spec.ts` to lock it in, then extend the audit to the booking flow and
staff views.

## 8. NFC bike tags and bike assignments (JCC Open Sport Days)
Ship order, because the migration hides ten new `bikes` columns behind column grants and
the old client's `select('*')` on bikes fails the moment they land:
1. `supabase db push` on **staging**, then run `supabase/checks/bike-assignments-rpc.sql`
   (transactional, rolls back) and `supabase/checks/security-attributes.sql`.
2. Deploy the client (push main). It lists bike columns by name and talks to the RPCs,
   falling back to the classic check-in while the functions are absent.
3. `supabase db push` on **production**. Re-run the two checks.

**Provisioning a tag** (one per bike, once; Safari cannot write tags):
- iPhone, free "NFC Tools" app → Write → Add a record → URL/URI →
  `https://micromobility.sa/bikes/42` (the bike's number as the Fleet list saves it, no leading
  zeros; the bike's edit form shows this exact link with Copy link and Download QR) → Write →
  hold the tag to the top of the phone.
- A rider's phone opens the bike's page. A staff phone - one that has opened the staff app in
  Safari in the last 7 days - is sent on to `staff.micromobility.sa/?bike=42` instead: the
  staff app writes an `mm_staff_tap` cookie for micromobility.sa each time its panel opens
  (Safari keeps it 7 days at most) and removes it on sign-out; the website's proxy reads it.
  Tags already written with `/b/42` or `/?bike=042` still work.
- Tap it once to check: on a staff phone with no check-in open, the bike's card opens; on a
  rider's phone, the bike's page.
- Place the tag on the head tube or top tube under a clear sticker, away from the frame's
  metal where the phone can rest flat; the QR sticker (same URL) goes beside it for iPads.
- Only URL records trigger iOS; a text record does nothing.

**At the desk:** run the app in **Safari**, not from a Home Screen icon. A Home Screen app
has its own storage, so the tab iOS opens for a tag would see neither the login nor the
open check-in. Flow: Scan the booking QR (or tap the booking) → the check-in modal opens →
tap the bike's tag with the same phone → the new tab shows the modal with the bike filled
and Confirm focused → Confirm in either tab (the second is a harmless no-op). At the return,
tap the bike's tag: a bike out with a rider on the ride opens that rider's Return sheet -
condition (OK / Needs a check / Damaged), notes, the payment for a rider who still owes, and
Return bike. The open
check-in expires after 15 minutes or on sign-out. Bluetooth HID readers type the tag UID
into the Bike field; an unknown UID typed right after a bike number offers "Link this tag".

Returns: every Return (roster, bike card, the payment gate) asks for the condition (OK /
needs a check / damaged, which sends the bike to maintenance) and notes, then calls
`staff_return`; the classic writes run where the RPC is absent. Still to build: the
register's CSV import for the initial fleet and editing of the private columns.
