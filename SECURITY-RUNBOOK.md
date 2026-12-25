# Security Runbook — Customer PII Lockdown

**Goal:** stop the public anon key from reading customer PII (names/emails/phones) and other riders' bookings, while keeping login, signup, profile, My Rides, and the staff tabs working.

**Why it's needed:** `index.html` ships the Supabase anon key, and every table currently has a `for all using (true)` policy. The staff PIN is client-side only — it does **not** protect the database. Anyone can use the anon key to dump `customers`.

**The two moving parts**
1. `security-migration.sql` — run in the Supabase SQL editor, section by section.
2. `const SECURE_AUTH` in `index.html` — a flag (default `false`). When `true`, the app talks to the new RPCs and the `queue_public` view instead of querying tables directly. **All wiring is now in the code** behind this flag: customer signup/login/profile/photo/reset, Google sign-in (`customer_oauth_login`/`customer_oauth_signup`), the customer's own bookings via `my_bookings()`, availability via `queue_public`, and staff sign-in via Supabase Auth (`staffAuthSignIn`, replacing the PIN as the DB gate — PIN stays as a first step).

**Enabling the flag without editing code:** set `localStorage.setItem('cq_secure_auth','1')` in the browser console (or `'0'` to force off). This is how to run secure mode on staging and in tests; the `tests/secure.spec.ts` suite covers login-via-RPC, the `queue_public`+`my_bookings` merge, the stale-unlock→PIN fallback, and staff Auth sign-in. Flip the source default to `true` only at the production cutover (Phase 5).

> ⛔ **Golden rule:** do the whole thing on a **staging Supabase project** first (clone of prod). A wrong RLS policy locks out every login. Never run Section 4 on production until staging passes every checkpoint.

---

## Phase 0 — Make a staging project
1. Create a second Supabase project (`micromobility-staging`).
2. Run `supabase_schema.sql` in it to create the tables.
3. Copy a sample of prod data in (optional) or just create a couple of test customers via the live app pointed at staging.
4. In a **local copy** of `index.html`, swap the Supabase URL + anon key to the staging project (search for `createClient`).

## Phase 1 — Customer RPCs (safe, reversible)
1. Run **Section 1** of `security-migration.sql` on staging.
2. In your local staging `index.html`, set `const SECURE_AUTH = true;` (top of the main `<script>`).
3. Test, in this order: **signup → log out → log in → edit profile → change photo → My Rides → log out → forgot-password reset → log in with the new password.**
4. All must pass. If something breaks, set `SECURE_AUTH=false` (instant rollback) and check the failing RPC in the SQL editor. Nothing is locked yet.

## Phase 2 — Staff Supabase Auth
1. Dashboard → **Authentication → Users → Add user**: create one email/password login per staff member.
2. Copy each new user's **UUID**.
3. Run **Section 2**, then run the `insert into staff(...)` statement with those UUIDs (and each person's role: `admin` or `frontdesk`).
4. **Already wired.** With `SECURE_AUTH` on, entering the correct PIN advances to a staff email/password form (`_staffAuthSubmit` → `staffAuthSignIn`), which signs in via Supabase Auth and reads the row's role from the `staff` table. On boot, `staffAuthRestore()` drops a stale `cq_staff` unlock if there is no live Auth session mapping to a staff row (so a copied localStorage flag can't get in). The Lock button (`lockStaff()`) signs the Auth session out. Nothing to paste.

5. Verify on staging: a staff member enters the PIN, then signs in with the Auth account created above, and can load Queue/Sessions/Bikes tabs. An unlocked device with no Auth session must fall back to the PIN gate on reload.

## Phase 3 — Public availability view
1. Run **Section 3** (creates `queue_public`).
2. Point the **customer booking/availability** read at the view, and the customer's own rides at the RPC. (Apply on staging.)

```js
// When SECURE_AUTH and NOT staff: availability comes from the no-PII view,
// and the logged-in customer's own rows come from my_bookings().
async function loadQueueForCustomer(){
  const pub = await sb.from('queue_public').select('*');
  let mine = { data: [] };
  const s = S.loggedIn || getSession();
  if (s && s.session_token) mine = await sb.rpc('my_bookings', { p_id: s.id, p_token: s.session_token });
  return [ ...(pub.data||[]), ...(mine.data||[]) ];
}
```

> In `loadData()`, branch: `if (SECURE_AUTH && S.view==='customer' && !isStaffAuthed()) use loadQueueForCustomer(); else sb.from('queue_entries').select('*')`. Staff keep the full table read (they're authenticated).

3. Verify customer booking still shows correct availability and My Rides shows the customer's own bookings.

## Phase 4 — Lock the tables (the real fix)
1. Confirm: staging app has `SECURE_AUTH=true`, staff sign in via Auth, customer flows pass.
2. Run **Section 4**.
3. Verify **as an anonymous visitor** (incognito, not logged in): in the SQL editor with the anon role, `select * from customers;` → **permission denied / 0 rows**. 🎉 PII is now private.
4. Re-verify the full app: customer signup/login/profile/My Rides, staff all tabs.

## Phase 5 — Production
1. Only after every staging checkpoint passes: run Sections 1–4 on **production**, in order, pausing to test between each.
2. Create the production staff Auth users + `staff` rows.
3. Deploy `index.html` with `SECURE_AUTH = true`.
4. Smoke-test production with a real and an incognito browser.

---

## Rollback (any phase)
- **App-level (instant):** set `SECURE_AUTH = false` and redeploy → app uses the old direct-query auth.
- **DB-level:** run the **ROLLBACK** block at the bottom of `security-migration.sql` to restore the open `public access` policies.

## What this does and doesn't cover
- ✅ Customer PII (`customers`) no longer readable by the public anon key.
- ✅ Other riders' booking PII no longer readable by the public; availability still works via the view.
- ✅ Staff get access through real authenticated accounts, not a client-side flag.
- ◻️ Optional follow-ups (Section 5 of the SQL): customer self-cancel RPC, bcrypt password hashing, and locking writes on `bikes`/`sessions`/`inventory`/`promo_codes` to staff.

## If personal data leaks (one page; print it)
**Who decides:** the owner. Whoever sees it first calls the owner and the developer at once, and writes down the time.
That time starts the clock.

**The clock: 72 hours.** The Personal Data Protection Law (PDPL) asks for a notice to SDAIA within 72 hours of knowing about
a leak that may harm people or their data, on the National Data Governance Platform (https://dgp.sdaia.gov.sa, the company's
own account; check today that somebody can sign in to it). The people concerned are told without delay when it may harm them.
A notice sent in time with "not known yet" in it is better than a complete one sent late.

**1. Stop it (minutes).** Take only the lines that fit:
- One staff account: Team > the person > Disable. It is signed out everywhere at once.
- A lost staff phone: the same, then New temporary password and Reset second step before Enable.
- Every staff session: SQL editor, `delete from auth.sessions;`. Everybody signs in again; an open page loses its access within
  the hour (a token already given lives that long).
- Every rider session: `update customers set session_token = null where session_token is not null;`. Riders sign in again.
- What staff see: Settings > Business > Personal data, tick the mask. Team > Limits > untick Export.
- The server key (`SUPABASE_SERVICE_KEY`): Supabase > Settings > API Keys, make a new secret key, put it in Cloudflare Pages >
  Settings > Variables and Secrets, deploy, then delete the old one.
- The public key is on every page and is no secret: changing it stops nobody. Close the table or function it reached instead
  (`revoke ... from anon`), and look at `supabase/checks/anon-functions.sql`.
- A bad release: Cloudflare Pages > Deployments > the one before > Rollback.
- A Cloudflare, GitHub or Supabase login: change its password, end its other sessions, look at its members and tokens.
Delete nothing that shows what happened. Supabase > Logs keeps only a few days: export them now.

**2. What was seen (hours).** Read-only, in the SQL editor; put the real times in:
```sql
-- who opened, showed, called, exported or printed personal data
select at, who, via, customer_id, booking_id, fields, what, n_rows from pii_reveals
 where at between '2026-01-01 00:00+03' and '2026-01-02 00:00+03' order by at;
-- how many riders one staff member reached
select who, count(distinct customer_id) riders, sum(n_rows) exported, min(at), max(at) from pii_reveals
 where at > now() - interval '30 days' group by who order by 2 desc;
-- what was changed, and by whom
select at, actor_email, tbl, row_id, op, changed from audit_log
 where at between '2026-01-01 00:00+03' and '2026-01-02 00:00+03' order by at;
-- what the staff app did
select at, who, device, view, action from staff_actions
 where at_server between '2026-01-01 00:00+03' and '2026-01-02 00:00+03' order by id;
-- staff sessions open now, and where from
select u.email, s.created_at, s.refreshed_at, s.ip, s.user_agent from auth.sessions s join auth.users u on u.id = s.user_id order by s.refreshed_at desc nulls last;
```
Write down: what data (names, phones, emails, birth dates, emergency contacts, blood type, photos), how many people, how many of them
under 18, from when to when, and whether it is stopped. No ID numbers are kept, and no card numbers.

**3. Tell SDAIA (before hour 72).** What happened and when it was known, the kinds of data, about how many people, what it may lead to,
what was done, who to contact.

**4. Tell the riders.** By WhatsApp from the company's number, and in the app (Messages). Not by email or SMS. Name what of theirs was seen.
> Hello {name}. On {date} somebody without permission saw some of your details at MicroMobility: {what}. We stopped it on {date}.
> {What they should do, for example: change your password. / Nothing is needed from you.} We are sorry. Reply here with any question.

> مرحبًا {name}. في {date} اطّلع شخص غير مصرّح له على بعض بياناتك لدى مايكروموبيليتي: {what}. أوقفنا ذلك في {date}.
> {ما ينبغي فعله، مثل: غيّر كلمة المرور. / لا يلزمك أي إجراء.} نعتذر لك. للاستفسار ردّ على هذه الرسالة.

**5. After.** One page kept by the owner: the times, the cause, what was done, what changes. The law asks for the record even when no
notice was needed.

## Second step at sign-in: the ways back
- One admin lost the phone: another admin opens Team > that person > Reset second step. They sign in with the password and, if admins must
  have it, set it up again before anything opens.
- The only admin lost it, or every admin did: whoever holds the Supabase dashboard login runs this in the SQL editor, with the email:
```sql
begin;
update public.staff set mfa_need = false;   -- the rule off for everybody
delete from auth.mfa_factors where user_id = (select id from auth.users where email = 'admin@example.com');
delete from auth.sessions where user_id = (select id from auth.users where email = 'admin@example.com');
commit;
```
  Then sign in with the password, set it up again (Settings) and turn the rule on again (Settings > Business > Staff sign-ins).
- Before turning the rule on: have two admins with it set up, and make sure the dashboard login works and has its own second step.
- What the rule covers: `is_admin()`, `is_staff()`, `_staff_mod()` and `_staff_cap()`, so every policy and function that asks them. An
  account it asks and that signed in with the password alone is nobody to the database until it gives its code.

