import { test, expect, type Page } from '@playwright/test';
import { stubSupabase, unlockStaff, loginCustomer, waitForSb } from './helpers/supabase';
import { menuPick } from './helpers/row-menu';

// Community > Applications: what riders sent from micromobility.sa/community/registration.
// Approve makes the account through staff_community_approve (or tags the one they already
// have) and shows the welcome message with the temporary password ONCE; Reject offers a
// polite reply. And the rider's side: a temporary password must be replaced at first sign-in.

const customers = [
  { id: 'c1', name: 'Huda Al Saleh', email: 'huda.saleh@gmail.com', phone: '+966551239876', height: 165, created_at: '2026-01-05T10:00:00Z' },
];
const base = {
  created_at: '2026-09-22T08:00:00Z', updated_at: '2026-09-22T08:00:00Z', submissions: 1, height: 178, birth_date: '1994-03-12',
  gender: 'male', nationality: 'Egypt', bike_type: 'Road', lang: 'en', ride_news: true, decided_at: null, decided_by: null,
  customer_id: null, existing_account: null, account_oauth: null, profession: 'Architect',
};
const apps = [
  { ...base, id: 'a1', status: 'pending', name: 'Karim Mansour', email: 'karim.mansour@gmail.com', phone: '+966552468013', instagram: 'karim.rides', linkedin: 'karim-mansour-arch' },
  { ...base, id: 'a2', status: 'pending', name: 'Huda Al Saleh', email: 'huda.saleh@gmail.com', phone: '+966551239876', gender: 'female', instagram: 'huda.s', linkedin: 'huda-alsaleh', lang: 'ar', bike_type: 'Hybrid', created_at: '2026-09-21T08:00:00Z' },
  // approved, then the account it made was deleted: customer_id is cleared with it
  { ...base, id: 'a4', status: 'approved', name: 'Gone Account', email: 'gone@gmail.com', phone: '+966554445566', instagram: 'gone.a', linkedin: 'gone-a', existing_account: false, customer_id: null, decided_at: '2026-09-22T08:00:00Z', decided_by: 'Desk A' },
  { ...base, id: 'a3', status: 'rejected', name: 'Old Applicant', email: 'old.applicant@gmail.com', phone: '+966553579024', instagram: 'old.a', linkedin: 'old-a', bike_type: 'Mountain', decided_at: '2026-09-20T08:00:00Z', decided_by: 'Desk B' },
];

async function applicationsTab(page: Page, extra: Record<string, unknown> = {}, routes?: () => Promise<unknown>) {
  await stubSupabase(page, { sessions: [], queue_entries: [], bikes: [], customers, tags: [], customer_tags: [], community_applications: apps, ...extra });
  if (routes) await routes(); // after the stub, so they are asked first
  await unlockStaff(page);
  await page.goto('/');
  await waitForSb(page);
  await page.waitForFunction('(S.customers||[]).length>0');
  await page.evaluate(`setStaffTab('community');S.communityTab='applications';renderCommunity()`);
  await expect(page.locator('.ca-row')).toHaveCount(2);
}
const row = (page: Page, id: string) => page.locator(`.ca-row[data-app-id="${id}"]`);

test('the Applications tab shows every answer, the handles as links, and an account the rider already has', async ({ page }) => {
  await applicationsTab(page);
  await expect(page.locator('.filter-pill[data-ca-filter="pending"]')).toHaveText('Pending 2');
  await expect(page.locator('.filter-pill[data-ca-filter="rejected"]')).toHaveText('Rejected 1');
  await expect(page.locator('.filter-pill', { hasText: /^Applications( \d+)?$/ })).toBeVisible();

  const k = row(page, 'a1');
  await expect(k.locator('.ca-name')).toHaveText('Karim Mansour');
  for (const txt of ['+966552468013', 'karim.mansour@gmail.com', 'Egypt', '178 cm', 'Road', 'Architect', 'Male', 'English']) await expect(k).toContainText(txt);
  await expect(k.locator('a.soc-link[href="https://www.instagram.com/karim.rides"]')).toBeVisible();
  await expect(k.locator('a.soc-link[href="https://www.linkedin.com/in/karim-mansour-arch"]')).toBeVisible();
  await expect(k.locator('.ca-acct')).toHaveCount(0);
  // Staff can reach a pending applicant before deciding: a call, or a WhatsApp chat on their number
  await expect(k.locator('a.ca-call')).toHaveAttribute('href', 'tel:+966552468013');
  await expect(k.locator('a.ca-chat')).toHaveAttribute('href', 'https://wa.me/966552468013');
  await expect(k.locator('a.ca-chat')).toHaveAttribute('target', '_blank');
  await expect(k.locator('a.ca-call')).toHaveAttribute('aria-label', 'Call'); // icons, the words are their labels
  await expect(k.locator('a.ca-call svg, a.ca-chat svg')).toHaveCount(2);
  expect((await k.locator('a.ca-call').innerText()).trim()).toBe('');

  // Same email as an account on file: staff are told before approving
  await expect(row(page, 'a2').locator('.ca-acct')).toContainText('Already has an account: Huda Al Saleh');

  await page.locator('.filter-pill[data-ca-filter="rejected"]').click();
  await expect(page.locator('.ca-row')).toHaveCount(1);
  await expect(row(page, 'a3')).toContainText('by Desk B');
  await expect(row(page, 'a3').locator('.ca-grid')).toContainText('Mountain');
  await expect(row(page, 'a3').locator('.ca-reopen')).toBeVisible();
  // and a decided one too (the owner, 2026-11-08: a call and WhatsApp on every application)
  await expect(row(page, 'a3').locator('a.ca-call')).toHaveAttribute('href', 'tel:+966553579024');
  await expect(row(page, 'a3').locator('a.ca-chat')).toHaveAttribute('href', 'https://wa.me/966553579024');
});

// The community form rework (2026-11-11, 20261111130000): an applicant under 18 names a parent or guardian, and the
// form keeps anonymous counts of where people leave it, read in the Form drop-off dialog.
test('an under-18 application shows its parent or guardian, with a call and a WhatsApp link', async ({ page }) => {
  const guardian = { name: 'Mona Mansour', relation: 'parent', phone: '0551112222', privacy_version: '2026-11-11', at: '2026-11-11T08:00:00Z' };
  await applicationsTab(page, { community_applications: apps.map((a) => (a.id === 'a1' ? { ...a, birth_date: '2010-05-01', guardian } : a.id === 'a2' ? { ...a, guardian: { ...guardian, name: 'Sami Saleh', relation: 'guardian' } } : a)) });
  const g = row(page, 'a1').locator('.ca-kv', { hasText: 'Parent or guardian' });
  await expect(g).toContainText('Mona Mansour · Parent');
  await expect(g.locator('a[href="tel:+966551112222"]')).toHaveCount(1);
  await expect(g.locator('a.ca-gd-wa')).toHaveAttribute('href', 'https://wa.me/966551112222');
  await expect(row(page, 'a2').locator('.ca-kv', { hasText: 'Parent or guardian' })).toContainText('Sami Saleh · Legal guardian');
  await page.locator('.filter-pill[data-ca-filter="rejected"]').click();
  await expect(row(page, 'a3').locator('.ca-kv', { hasText: 'Parent or guardian' })).toHaveCount(0); // an adult's card has no such line
});

test('Form drop-off shows the form counts for 7, 30 or 90 days', async ({ page }) => {
  const funnel = {
    days: 30, visits: 1240, made: 22, sent: 15,
    screens: [{ screen: 'gate', reached: 40, passed: 38 }, { screen: 'password', reached: 30, passed: 24 }, { screen: 'newscreen', reached: 5, passed: 0 }],
    left_at: [{ screen: 'password', field: 'pwd', n: 6 }],
    errors: [{ field: 'pwd', code: 'common', n: 4 }],
    devices: { phone: 31, desktop: 9, '?': 2 },
  };
  const days: unknown[] = [];
  await applicationsTab(page, { 'rpc:staff_community_form_funnel': funnel });
  page.on('request', (r) => { if (r.method() === 'POST' && /rpc\/staff_community_form_funnel/.test(r.url())) days.push(JSON.parse(r.postData() || '{}').p_days); });
  await menuPick(page, page.locator('#tab-community .filter-row:has(.apps-srch)'), 'ca-funnel-btn'); // in the page's ⋯ (2026-12-17)
  const dlg = page.locator('#confirm-modal .cfn-box');
  await expect(dlg).toBeVisible();
  await expect(dlg.locator('#cfn-title')).toHaveText('Where people leave the community form');
  await expect(dlg.locator('[data-cfn-days="30"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(dlg.locator('.cfn-stat').nth(0)).toContainText('1,240');
  await expect(dlg.locator('.cfn-stat').nth(0)).toContainText('Visits');
  await expect(dlg.locator('.cfn-stat').nth(1)).toContainText('Accounts made');
  await expect(dlg.locator('.cfn-stat').nth(2)).toContainText('Applications sent');
  const screens = dlg.locator('table.cfn-t').first().locator('tbody tr');
  await expect(screens).toHaveCount(3);
  await expect(screens.nth(0)).toContainText('First question');
  await expect(screens.nth(0)).toContainText('95%');
  await expect(screens.nth(1)).toContainText('Password');
  await expect(screens.nth(1)).toContainText('80%');
  await expect(screens.nth(2)).toContainText('newscreen'); // an id the app has no name for shows as it is
  await expect(dlg.locator('table.cfn-t').nth(1)).toContainText('pwd');
  await expect(dlg.locator('table.cfn-t').nth(2)).toContainText('common');
  await expect(dlg).toContainText('Phones');
  await expect(dlg).toContainText('Not known');
  await dlg.locator('[data-cfn-days="7"]').click();
  await expect(dlg.locator('[data-cfn-days="7"]')).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(() => days).toEqual([30, 7]);
  await dlg.locator('.ca-x').click();
  await expect(page.locator('#confirm-modal .cfn-box')).toHaveCount(0);
});

test('Form drop-off says when the database does not count the form yet', async ({ page }) => {
  await applicationsTab(page, { 'rpc:staff_community_form_funnel': { __rpcError: { status: 404, code: 'PGRST202', message: 'Could not find the function public.staff_community_form_funnel(p_days) in the schema cache' } } });
  await menuPick(page, page.locator('#tab-community .filter-row:has(.apps-srch)'), 'ca-funnel-btn'); // in the page's ⋯ (2026-12-17)
  await expect(page.locator('#confirm-modal .cfn-box')).toContainText('Not set up yet');
});

// How they heard of us: the community form asks it since 2026-09-28 (the booking app's sign-up no
// longer does), and the card shows the answer in the staff member's language.
test('the card shows how the applicant heard of us, and no line when it is empty', async ({ page }) => {
  await applicationsTab(page, { community_applications: apps.map((a) => (a.id === 'a1' ? { ...a, heard_from: 'invited' } : a)) });
  await expect(row(page, 'a1').locator('.ca-grid')).toContainText('How did you hear about us?');
  await expect(row(page, 'a1').locator('.ca-grid')).toContainText('Invited by MicroMobility');
  await expect(row(page, 'a2').locator('.ca-kv', { hasText: 'How did you hear about us?' })).toHaveCount(0); // unanswered: not drawn (people round 2026-12-17)
});

// Every question answered has its line on the card; one left unanswered is not drawn (people round 2026-12-17, item 17,
// approved by the owner; it was "show the unanswered/filled fields, don't hide them", 2026-09-29).
test('every answered question has its line, an unanswered one none', async ({ page }) => {
  const blank = { instagram: '', linkedin: '', workplace: null, heard_from: null, profession: '', own_bike: null };
  await applicationsTab(page, { community_applications: apps.map((a) => (a.id === 'a2' ? { ...a, ...blank } : a.id === 'a1' ? { ...a, workplace: 'Aramco', heard_from: 'friend', own_bike: true, whatsapp_same: true } : a)) });
  const labels = ['Mobile', 'WhatsApp number', 'Email', 'Born', 'Gender', 'Nationality', 'Height', 'Own bike', 'Bike', 'Profession', 'Company', 'How did you hear about us?', 'Instagram', 'LinkedIn', 'Ride news', 'Form language'];
  expect(await row(page, 'a1').locator('.ca-kv > span').allTextContents()).toEqual(labels);
  const k = row(page, 'a1');
  await expect(k.locator('.ca-kv-none')).toHaveCount(0);
  await expect(k.locator('.ca-kv', { hasText: 'Company' })).toContainText('Aramco');
  await expect(k.locator('.ca-kv', { hasText: 'Own bike' }).locator('b')).toHaveText('Yes'); // asked since 2026-09-30
  await expect(k.locator('.ca-kv', { hasText: 'Instagram' }).locator('a.soc-link')).toHaveAttribute('href', 'https://www.instagram.com/karim.rides');
  // the handle reads as typed, not in the labels' capitals
  await expect(k.locator('.ca-kv', { hasText: 'Instagram' }).locator('.soc-link span')).toHaveCSS('text-transform', 'none');
  const h = row(page, 'a2');
  const empty = ['WhatsApp number', 'Own bike', 'Profession', 'Company', 'How did you hear about us?', 'Instagram', 'LinkedIn'];
  expect(await h.locator('.ca-kv > span').allTextContents()).toEqual(labels.filter((l) => !empty.includes(l)));
  await expect(h.locator('.ca-kv-none')).toHaveCount(0);
  await expect(h.locator('.soc-link')).toHaveCount(0);
  await expect(h.locator('.ca-kv', { hasText: 'Ride news' })).toContainText('Yes');

  // in Arabic too
  await page.evaluate(`setLang('ar')`);
  await expect(row(page, 'a2').locator('.ca-kv-none')).toHaveCount(0);
});

// Since 2026-09-30 the form makes the applicant's account first and the application carries it
// (customer_id): the card names that account, whatever its email or mobile is now.
test('an application sent from an account names that account', async ({ page }) => {
  await applicationsTab(page, { community_applications: [{ ...apps[0], customer_id: 'c1', email: 'karim.new@gmail.com', phone: '+966559990000' }, ...apps.slice(1)] });
  await expect(row(page, 'a1').locator('.ca-acct')).toContainText('Already has an account: Huda Al Saleh');
});

test('before the database has heard_from, the list loads without it', async ({ page }) => {
  const asked: string[] = [];
  await applicationsTab(page, {}, () => page.route(/\/rest\/v1\/community_applications\?/, async (r) => {
    const sel = new URL(r.request().url()).searchParams.get('select') || '';
    asked.push(sel);
    if (sel.includes('heard_from')) return r.fulfill({ status: 400, headers: { 'access-control-allow-origin': '*', 'content-type': 'application/json' }, body: JSON.stringify({ code: '42703', message: 'column community_applications.heard_from does not exist' }) });
    return r.fallback();
  }));
  await expect(row(page, 'a1').locator('.ca-name')).toHaveText('Karim Mansour');
  expect(asked.some((x) => x.includes('heard_from'))).toBe(true);
  expect(asked.some((x) => !x.includes('heard_from'))).toBe(true);
});

// No application reply carries account details (the owner, 2026-09-30): the welcome is the welcome.
// An application from before the form made accounts gets one made by its approval; its temporary
// password is shown once, and goes to the rider in the password message.
test('Approve (an application from before the form made accounts): a welcome without account details, the password in its own message', async ({ page }) => {
  await applicationsTab(page, {
    'rpc:staff_community_approve': { ok: true, existing: false, customer_id: 'ca01', name: 'Karim Mansour', email: 'karim.mansour@gmail.com', phone: '+966552468013', password: 'Kp7wXr4Mnq', lang: 'en', oauth: false },
  });
  const calls: Record<string, unknown>[] = [];
  page.on('request', r => { if (r.method() === 'POST' && /rpc\/staff_community_approve/.test(r.url())) calls.push(JSON.parse(r.postData() || '{}')); });

  await row(page, 'a1').locator('.ca-approve').click();
  await expect(page.locator('#confirm-modal')).toContainText('Approve Karim Mansour?');
  await page.locator('#confirm-modal button', { hasText: 'Approve' }).last().click();
  await expect.poll(() => calls.length).toBe(1);
  expect(calls[0]).toEqual({ p_id: 'a1', p_by: 'Spec Staff' });

  const dlg = page.locator('#confirm-modal .ca-msg-box');
  await expect(dlg).toBeVisible();
  await expect(dlg.locator('.ca-pwd')).toHaveText('Kp7wXr4Mnq');
  const msg = await dlg.locator('#ca-msg-text').inputValue();
  expect(msg).toBe(['Hi Karim,', '', 'Welcome to the MicroMobility community!', '',
    'We’re delighted to let you know that your membership application has been approved. You’re now part of a community of riders who love riding together, and we can’t wait to ride with you.', '',
    'You can now book our community rides, which are open to members only.', '',
    'https://experiences.micromobility.sa/', '', // the booking app's link is the first link, just above Instagram's, not on top (the user, 2026-11-18)
    'Follow us on Instagram for ride photos and news:', 'https://www.instagram.com/MicroMobilitySA/', '', // every application message (2026-09-30)
    'See you on the road!', 'The MicroMobility team'].join('\n'));
  for (const none of ['Kp7wXr4Mnq', 'karim.mansour@gmail.com', '0552468013', 'experiences.micromobility.sa', 'password', 'sign in', 'Google', 'Apple']) expect(msg.replace('https://experiences.micromobility.sa/\n\n', '')).not.toContain(none);
  const wa = await dlg.locator('a.ca-wa').getAttribute('href');
  expect(wa).toMatch(/^https:\/\/wa\.me\/966552468013\?text=/);
  expect(decodeURIComponent(wa!.split('text=')[1])).toBe(msg);

  // The message follows the rider's language; staff can switch it
  await dlg.locator('#ca-msg-lang').selectOption('ar');
  const ar = await dlg.locator('#ca-msg-text').inputValue();
  expect(ar).toContain('يمكنك الآن حجز جولات المجتمع');
  expect(ar).not.toContain('Kp7wXr4Mnq');
  await expect(dlg.locator('#ca-msg-text')).toHaveAttribute('dir', 'rtl');

  // The password message: the account's email (2026-10-11), the password, where to sign in, and that it is changed at once.
  await dlg.locator('#ca-msg-lang').selectOption('en');
  await dlg.locator('.ca-tp-go').click();
  const pw = await dlg.locator('#ca-msg-text').inputValue();
  expect(pw).toBe(['Hi Karim,', '', 'We’ve set a temporary password for your MicroMobility account:', 'Email: karim.mansour@gmail.com', 'Temporary password: Kp7wXr4Mnq', '', 'Sign in with it here:', 'https://experiences.micromobility.sa', '',
    'As soon as you sign in with it, you’ll be asked to change it to a password of your own.', '',
    'Follow us on Instagram for ride photos and news:', 'https://www.instagram.com/MicroMobilitySA/', '', 'The MicroMobility team'].join('\n'));
  await expect(dlg.locator('.ca-tp-go')).toHaveCount(0);

  await dlg.locator('.ca-x').click();
  await page.locator('.filter-pill[data-ca-filter="approved"]').click();
  await expect(row(page, 'a1')).toContainText('New account made');
  await expect(row(page, 'a1').locator('.ca-newpwd')).toBeVisible();
});

test('An applicant with an account gets the welcome, with no account details and no password', async ({ page }) => {
  await applicationsTab(page, {
    'rpc:staff_community_approve': { ok: true, existing: true, customer_id: 'c1', name: 'Huda Al Saleh', email: 'huda.saleh@gmail.com', phone: '+966551239876', password: null, lang: 'ar', oauth: false },
  });
  await row(page, 'a2').locator('.ca-approve').click();
  await expect(page.locator('#confirm-modal')).toContainText('already has an account (Huda Al Saleh)');
  await page.locator('#confirm-modal button', { hasText: 'Approve' }).last().click();
  const dlg = page.locator('#confirm-modal .ca-msg-box');
  await expect(dlg).toBeVisible();
  await expect(dlg.locator('.ca-pwd')).toHaveCount(0);
  await expect(dlg.locator('#ca-msg-lang')).toHaveValue('ar'); // the language the rider applied in
  await expect(dlg.locator('.ca-tp-go')).toHaveCount(0);
  await dlg.locator('#ca-msg-lang').selectOption('en');
  const msg = await dlg.locator('#ca-msg-text').inputValue();
  expect(msg).toContain('Hi Huda,');
  expect(msg).toContain('your membership application has been approved');
  expect(msg).toContain('You can now book our community rides');
  for (const none of ['huda.saleh@gmail.com', '0551239876', 'experiences.micromobility.sa', 'password', 'Forgot', 'sign in', 'Google']) expect(msg.replace('https://experiences.micromobility.sa/\n\n', '')).not.toContain(none);
});

// Approving can also give more tags and put the rider on the Final list of a Saturday Social Ride
// that is still open (the owner, 2026-09-29). The Community tag starts ticked and can be unticked
// (the owner, 2026-09-29, later); the blacklist is not offered; a tag the account holds is shown
// ticked and cannot be picked.
const TAGS = [
  { id: 'tag_saturday', slug: 'saturday', name: 'Community', color: '#4aa8f8', locked: true, auto_grant: false },
  { id: 'tag_blacklist', slug: 'blacklist', name: 'Blacklist', color: '#0b0b0b', locked: true, auto_grant: false },
  { id: 'tag_vip', slug: 'vip', name: 'VIP', color: '#e0a100', locked: false, auto_grant: false },
  { id: 'tag_lead', slug: 'lead', name: 'Ride Lead', color: '#7a3dd8', locked: false, auto_grant: false },
];
const SAT = '2099-03-07', SAT2 = '2099-03-14';
const ride = (id: string, extra: Record<string, unknown> = {}) => ({
  id, day: 'Saturday', session_date: id, status: 'open', capacity: 20, spots: 20, created_at: 1,
  event_kind: 'community', ride_kind: 'saturday', needs_approval: true, bike_slots: '{"_time":"06:00 - 08:00","_total":20}', ...extra,
});
const RIDES = [
  ride(SAT), ride(SAT2),
  ride('2099-03-21', { status: 'closed' }), // closed: not offered
  ride('2020-01-04'), // past: not offered
  ride('2099-03-11', { day: 'Wednesday', ride_kind: 'petromin', needs_approval: false }), // not a Saturday ride
];
function writes(page: Page, table: string) {
  const out: Record<string, unknown>[] = [];
  page.on('request', (r) => {
    if (r.method() !== 'POST' || !new RegExp(`/rest/v1/${table}(\\?|$)`).test(r.url())) return;
    try { const b = r.postDataJSON(); out.push(...(Array.isArray(b) ? b : [b])); } catch { /* not json */ }
  });
  return out;
}
const chip = (page: Page, id: string) => page.locator(`#confirm-modal .ca-ap-tags [data-ca-tag="${id}"]`);

test('Approve can give more tags and put the rider on a Saturday ride’s final list', async ({ page }) => {
  await applicationsTab(page, {
    tags: TAGS, sessions: RIDES,
    'rpc:staff_community_approve': { ok: true, existing: false, customer_id: 'ca01', name: 'Karim Mansour', email: 'karim.mansour@gmail.com', phone: '+966552468013', password: 'Kp7wXr4Mnq', lang: 'en', oauth: false },
  });
  const tagRows = writes(page, 'customer_tags'), bookings = writes(page, 'queue_entries');
  await row(page, 'a1').locator('.ca-approve').click();
  const dlg = page.locator('#confirm-modal .ca-ap-box');
  await expect(dlg).toContainText('Approve Karim Mansour?');

  // Community comes with the approval, ticked to start with but free to untick; the blacklist is not there
  await expect(chip(page, 'tag_saturday')).toBeEnabled();
  await expect(chip(page, 'tag_saturday')).toHaveAttribute('aria-pressed', 'true');
  await expect(chip(page, 'tag_blacklist')).toHaveCount(0);
  await expect(chip(page, 'tag_vip')).toHaveAttribute('aria-pressed', 'false');
  await chip(page, 'tag_vip').click();
  await expect(chip(page, 'tag_vip')).toHaveAttribute('aria-pressed', 'true');
  await chip(page, 'tag_lead').click();
  await chip(page, 'tag_lead').click(); // and off again
  await expect(chip(page, 'tag_lead')).toHaveAttribute('aria-pressed', 'false');

  // Only the open Saturday rides, soonest first, after "Not now"
  // Every available Saturday session is a choice on screen, "Not now" first and picked
  const ride = (id: string) => dlg.locator(`.ca-ap-rides [data-ca-ride="${id}"]`);
  expect(await dlg.locator('.ca-ap-rides .ca-ap-ride').evaluateAll((bs) => bs.map((b) => b.getAttribute('data-ca-ride')))).toEqual(['', SAT, SAT2]);
  await expect(ride('')).toHaveAttribute('aria-checked', 'true');
  await expect(ride(SAT)).toContainText('20 spots left');
  await expect(ride(SAT)).toContainText('Sat');
  await ride(SAT2).click();
  await expect(ride(SAT2)).toHaveAttribute('aria-checked', 'true');
  await expect(ride('')).toHaveAttribute('aria-checked', 'false');
  await chip(page, 'tag_lead').click(); // a redraw keeps the ride picked
  await chip(page, 'tag_lead').click();
  await expect(ride(SAT2)).toHaveAttribute('aria-checked', 'true');
  // a Saturday ride asks the rider's group before the approval can go (2026-10-02)
  await expect(dlg.locator('.ca-ap-go')).toBeDisabled();
  await dlg.locator('.rg-field [data-rg="int"]').click();

  await dlg.locator('.ca-ap-go').click();
  await expect(page.locator('#confirm-modal .ca-msg-box .ca-pwd')).toHaveText('Kp7wXr4Mnq'); // the welcome message still comes
  // the welcome names the ride picked and what to do before it (the owner, 2026-09-30)
  const welcome = await page.locator('#confirm-modal #ca-msg-text').inputValue();
  expect(welcome).toContain('We’ve also saved you a place on this Saturday Social Ride:');
  expect(welcome).toContain('Before the ride:\n• Your booking and its QR code are waiting in “Bookings”.');
  expect(welcome).toContain('please cancel from “Bookings” so someone else can take your place.\n\nFollow us on Instagram for ride photos and news:\nhttps://www.instagram.com/MicroMobilitySA/\n\nSee you on the road!');
  await expect.poll(() => tagRows.length).toBe(1);
  expect(tagRows[0]).toMatchObject({ customer_id: 'ca01', tag_id: 'tag_vip', added_by: 'staff' });
  expect(tagRows[0].expires_at ?? null).toBeNull(); // permanent
  await expect.poll(() => bookings.length).toBe(1);
  expect(bookings[0]).toMatchObject({ session_id: SAT2, customer_id: 'ca01', name: 'Karim Mansour', status: 'waiting', approval: 'approved', type_preference: 'Road', height: 178, price: 0, ride_group: 'int' });
  expect(typeof bookings[0].queue_num).toBe('number');
  expect(await page.evaluate(`_hasTagNow('ca01','tag_vip')&&_hasTagNow('ca01','tag_saturday')`)).toBe(true);
});

// The owner, 2026-09-29: "dont force the community tag selection when approving a community form
// registration, pre select it but give the staff the choice to unselect it".
test('Community can be unticked: the approval then asks the server for no Community tag', async ({ page }) => {
  await applicationsTab(page, {
    tags: TAGS, sessions: RIDES,
    'rpc:staff_community_approve': { ok: true, existing: false, customer_id: 'ca01', name: 'Karim Mansour', email: 'karim.mansour@gmail.com', phone: '+966552468013', password: 'Kp7wXr4Mnq', lang: 'en', oauth: false },
  });
  const calls: Record<string, unknown>[] = [], dels: string[] = [];
  page.on('request', (r) => {
    if (r.method() === 'POST' && /rpc\/staff_community_approve/.test(r.url())) calls.push(JSON.parse(r.postData() || '{}'));
    if (r.method() === 'DELETE' && /\/rest\/v1\/customer_tags\?/.test(r.url())) dels.push(r.url());
  });
  await row(page, 'a1').locator('.ca-approve').click();
  const dlg = page.locator('#confirm-modal .ca-ap-box');
  await expect(dlg).toContainText('and the Community tag is added');
  await chip(page, 'tag_saturday').click();
  await expect(chip(page, 'tag_saturday')).toHaveAttribute('aria-pressed', 'false');
  await expect(dlg).toContainText('without the Community tag');
  await chip(page, 'tag_saturday').click(); // back on, and off again
  await expect(dlg).toContainText('and the Community tag is added');
  await chip(page, 'tag_saturday').click();
  await dlg.locator('.ca-ap-go').click();
  await expect(page.locator('#confirm-modal .ca-msg-box .ca-pwd')).toHaveText('Kp7wXr4Mnq');
  expect(calls).toEqual([{ p_id: 'a1', p_by: 'Spec Staff', p_community: false }]);
  await page.waitForTimeout(300);
  expect(dels).toEqual([]); // the server left it out; nothing to take off
  expect(await page.evaluate(`_hasTagNow('ca01','tag_saturday')`)).toBe(false);
});

test('unticked on a database from before p_community: approved the old way, then the tag it gave comes off', async ({ page }) => {
  const calls: Record<string, unknown>[] = [];
  await applicationsTab(page, { tags: TAGS }, () => page.route(/\/rest\/v1\/rpc\/staff_community_approve/, async (r) => {
    const body = JSON.parse(r.request().postData() || '{}');
    calls.push(body);
    if ('p_community' in body) return r.fulfill({ status: 404, contentType: 'application/json', body: JSON.stringify({ code: 'PGRST202', message: 'Could not find the function public.staff_community_approve(p_by, p_community, p_id) in the schema cache' }) });
    return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, existing: true, customer_id: 'c1', name: 'Huda Al Saleh', email: 'huda.saleh@gmail.com', phone: '+966551239876', password: null, lang: 'ar', oauth: false }) });
  }));
  const dels: string[] = [];
  page.on('request', (r) => { if (r.method() === 'DELETE' && /\/rest\/v1\/customer_tags\?/.test(r.url())) dels.push(decodeURIComponent(r.url())); });
  await row(page, 'a2').locator('.ca-approve').click();
  const dlg = page.locator('#confirm-modal .ca-ap-box');
  await expect(dlg).toContainText('It gets the Community tag');
  await chip(page, 'tag_saturday').click();
  await expect(dlg).toContainText('It does not get the Community tag');
  await dlg.locator('.ca-ap-go').click();
  await expect(page.locator('#confirm-modal .ca-msg-box')).toBeVisible();
  expect(calls).toEqual([{ p_id: 'a2', p_by: 'Spec Staff', p_community: false }, { p_id: 'a2', p_by: 'Spec Staff' }]);
  await expect.poll(() => dels.some((u) => u.includes('customer_id=eq.c1') && u.includes('tag_id=eq.tag_saturday'))).toBe(true);
  expect(await page.evaluate(`_hasTagNow('c1','tag_saturday')`)).toBe(false);
  // the approved card does not claim it tagged the account
  await page.evaluate(`_caMsgClose()`);
  await page.locator('.filter-pill[data-ca-filter="approved"]').click();
  await expect(row(page, 'a2').locator('.ca-acct')).toContainText('Uses their existing account');
});

test('an account that already holds Community shows it ticked and fixed, and approving leaves its grant alone', async ({ page }) => {
  await applicationsTab(page, {
    tags: TAGS,
    customer_tags: [{ customer_id: 'c1', tag_id: 'tag_saturday', added_by: 'staff', added_at: 1 }],
    'rpc:staff_community_approve': { ok: true, existing: true, customer_id: 'c1', name: 'Huda Al Saleh', email: 'huda.saleh@gmail.com', phone: '+966551239876', password: null, lang: 'ar', oauth: false },
  });
  const calls: Record<string, unknown>[] = [], dels: string[] = [];
  page.on('request', (r) => {
    if (r.method() === 'POST' && /rpc\/staff_community_approve/.test(r.url())) calls.push(JSON.parse(r.postData() || '{}'));
    if (r.method() === 'DELETE' && /\/rest\/v1\/customer_tags\?/.test(r.url())) dels.push(r.url());
  });
  await row(page, 'a2').locator('.ca-approve').click();
  await expect(chip(page, 'tag_saturday')).toBeDisabled();
  await expect(chip(page, 'tag_saturday')).toHaveAttribute('aria-pressed', 'true');
  await page.locator('#confirm-modal .ca-ap-go').click();
  await expect(page.locator('#confirm-modal .ca-msg-box')).toBeVisible();
  expect(calls).toEqual([{ p_id: 'a2', p_by: 'Spec Staff' }]);
  await page.waitForTimeout(300);
  expect(dels).toEqual([]);
});

test('Approve with nothing picked writes no tags and no booking; held tags and booked rides cannot be picked', async ({ page }) => {
  await applicationsTab(page, {
    tags: TAGS, sessions: RIDES,
    customer_tags: [{ customer_id: 'c1', tag_id: 'tag_vip', added_by: 'staff', added_at: 1 }],
    queue_entries: [{ id: 'q1', session_id: SAT, customer_id: 'c1', name: 'Huda Al Saleh', status: 'waiting', approval: 'pending', queue_num: 1, session_day: 'Saturday', session_date: SAT, type_preference: 'Hybrid', registered_at: '2026-09-22T08:00:00Z' }],
    'rpc:staff_community_approve': { ok: true, existing: true, customer_id: 'c1', name: 'Huda Al Saleh', email: 'huda.saleh@gmail.com', phone: '+966551239876', password: null, lang: 'ar', oauth: false },
  });
  const tagRows = writes(page, 'customer_tags'), bookings = writes(page, 'queue_entries');
  await row(page, 'a2').locator('.ca-approve').click();
  await expect(chip(page, 'tag_vip')).toBeDisabled(); // she holds it already
  await expect(chip(page, 'tag_vip')).toHaveAttribute('aria-pressed', 'true');
  await expect(chip(page, 'tag_lead')).toBeEnabled();
  const booked = page.locator(`.ca-ap-rides [data-ca-ride="${SAT}"]`);
  await expect(booked).toBeDisabled();
  await expect(booked).toContainText('already booked');
  await expect(page.locator(`.ca-ap-rides [data-ca-ride="${SAT2}"]`)).toBeEnabled();
  await page.locator('#confirm-modal .ca-ap-go').click();
  await expect(page.locator('#confirm-modal .ca-msg-box')).toBeVisible();
  await page.waitForTimeout(300);
  expect(tagRows).toEqual([]);
  expect(bookings).toEqual([]);
});

test('with no Saturday ride open the approval says so, and Cancel approves nothing', async ({ page }) => {
  await applicationsTab(page, { tags: TAGS, sessions: [RIDES[2], RIDES[3], RIDES[4]] });
  const calls: string[] = [];
  page.on('request', (r) => { if (r.method() === 'POST' && /rpc\/staff_community_approve/.test(r.url())) calls.push(r.url()); });
  await row(page, 'a1').locator('.ca-approve').click();
  const dlg = page.locator('#confirm-modal .ca-ap-box');
  await expect(dlg).toContainText('No Saturday Social Ride is open right now.');
  await expect(dlg.locator('.ca-ap-rides')).toHaveCount(0);
  await dlg.locator('button', { hasText: 'Cancel' }).click();
  await expect(page.locator('#confirm-modal .confirm-box')).toHaveCount(0);
  await page.waitForTimeout(200);
  expect(calls).toEqual([]);
  await expect(row(page, 'a1')).toHaveAttribute('data-status', 'pending');
});

// Rejecting can tag too (the owner, 2026-09-29), but only an account the applicant already has: a
// rejection makes none. Community is not offered there; the blacklist is, and takes the Community tag away.
test('Reject can tag an applicant’s existing account, the blacklist included; without an account there is nothing to tag', async ({ page }) => {
  await applicationsTab(page, {
    tags: TAGS,
    customer_tags: [{ customer_id: 'c1', tag_id: 'tag_saturday', added_by: 'staff', added_at: 1 }],
    'rpc:staff_community_decide': { ok: true, status: 'rejected' },
  });
  const tagRows = writes(page, 'customer_tags'), dels: string[] = [], decided: Record<string, unknown>[] = [];
  page.on('request', (r) => {
    if (r.method() === 'DELETE' && /\/rest\/v1\/customer_tags\?/.test(r.url())) dels.push(decodeURIComponent(r.url()));
    if (r.method() === 'POST' && /rpc\/staff_community_decide/.test(r.url())) decided.push(JSON.parse(r.postData() || '{}'));
  });

  // No account: the dialog says so and offers no tags
  await menuPick(page, row(page, 'a1'), 'ca-reject'); // in the card's ⋯ (2026-12-17)
  const dlg = page.locator('#confirm-modal .ca-ap-box');
  await expect(dlg).toContainText('Reject Karim Mansour’s application?');
  await expect(dlg).toContainText('There is no account with this email or phone');
  await expect(dlg.locator('.ca-ap-tags')).toHaveCount(0);
  await expect(dlg.locator('.ca-ap-rides')).toHaveCount(0); // no ride on a rejection
  await dlg.locator('button', { hasText: 'Cancel' }).click();

  // Huda has an account, and it holds Community
  await menuPick(page, row(page, 'a2'), 'ca-reject');
  await expect(chip(page, 'tag_saturday')).toHaveCount(0);
  await expect(dlg.locator('.tag-ban-opt')).toHaveCount(0);
  await chip(page, 'tag_blacklist').click();
  await expect(chip(page, 'tag_blacklist')).toHaveAttribute('aria-pressed', 'true');
  await expect(dlg.locator('.tag-ban-opt input')).toBeChecked(); // takes Community away unless unticked
  await chip(page, 'tag_vip').click();
  await dlg.locator('.ca-ap-go').click();
  await expect(page.locator('#confirm-modal .ca-msg-box')).toBeVisible(); // the polite reply still comes
  expect(decided).toEqual([{ p_id: 'a2', p_status: 'rejected', p_by: 'Spec Staff' }]);
  await expect.poll(() => tagRows.length).toBe(2);
  expect(tagRows.map((r) => r.tag_id).sort()).toEqual(['tag_blacklist', 'tag_vip']);
  expect(tagRows.every((r) => r.customer_id === 'c1')).toBe(true);
  await expect.poll(() => dels.some((u) => u.includes('customer_id=eq.c1') && u.includes('tag_id=eq.tag_saturday'))).toBe(true);
  expect(await page.evaluate(`_isBlacklisted('c1')&&!_hasTagNow('c1','tag_saturday')`)).toBe(true);
});

test('Reject asks first, then offers the polite reply; a rejected application can go back to pending', async ({ page }) => {
  await applicationsTab(page, { 'rpc:staff_community_decide': { ok: true, status: 'rejected' } });
  const calls: Record<string, unknown>[] = [];
  page.on('request', r => { if (r.method() === 'POST' && /rpc\/staff_community_decide/.test(r.url())) calls.push(JSON.parse(r.postData() || '{}')); });
  await menuPick(page, row(page, 'a1'), 'ca-reject'); // in the card's ⋯ (2026-12-17)
  await page.locator('#confirm-modal button', { hasText: 'Reject' }).last().click();
  await expect.poll(() => calls.length).toBe(1);
  expect(calls[0]).toEqual({ p_id: 'a1', p_status: 'rejected', p_by: 'Spec Staff' });
  const dlg = page.locator('#confirm-modal .ca-msg-box');
  await expect(dlg).toBeVisible();
  const msg = await dlg.locator('#ca-msg-text').inputValue();
  expect(msg).toContain('Thank you for applying');
  expect(msg).toContain('apply again');
  await dlg.locator('.ca-x').click();
  await expect(page.locator('.filter-pill[data-ca-filter="rejected"]')).toHaveText('Rejected 2');
});

test('A rider signed in with a temporary password must choose their own before anything else', async ({ page }) => {
  await stubSupabase(page, { sessions: [], queue_entries: [], bikes: [], 'rpc:customer_pwd_state': true, 'rpc:customer_set_own_password': 'tok-new' });
  await loginCustomer(page, { id: 'ca01', name: 'Karim Mansour', email: 'karim.mansour@gmail.com', phone: '+966552468013', session_token: 'tok-temp' });
  const calls: Record<string, unknown>[] = [];
  page.on('request', r => { if (r.method() === 'POST' && /rpc\/customer_set_own_password/.test(r.url())) calls.push(JSON.parse(r.postData() || '{}')); });
  await page.goto('/');
  const gate = page.locator('#pwd-gate .pg-box');
  await expect(gate).toBeVisible();
  await expect(gate).toContainText('Choose your own password');
  await expect(gate.locator('.pg-kicker')).toHaveText('Password'); // any account may be here, not only a new member
  await expect(page.locator('#pm-new2')).toHaveCount(0); // one box with show/hide (2026-11-11)
  await page.fill('#pm-new', 'short');
  await page.click('#pm-save');
  await expect(page.locator('#pm-err')).toHaveText('Use at least 8 characters.');
  await page.fill('#pm-new', 'iloveyou');
  await page.click('#pm-save');
  await expect(page.locator('#pm-err')).toHaveText('This password is too easy to guess. Choose another.');
  await page.locator('#pwd-gate .pw-eye').click();
  await expect(page.locator('#pm-new')).toHaveAttribute('type', 'text');
  await page.fill('#pm-new', 'MyOwnPass9');
  await page.click('#pm-save');
  await expect(gate).toHaveCount(0);
  expect(calls).toEqual([{ p_id: 'ca01', p_token: 'tok-temp', p_new_pwd: 'MyOwnPass9' }]);
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('cq_session') || sessionStorage.getItem('cq_session') || '{}'));
  expect(saved.session_token).toBe('tok-new');
});

test('No password screen for a rider who chose their own', async ({ page }) => {
  await stubSupabase(page, { sessions: [], queue_entries: [], bikes: [], 'rpc:customer_pwd_state': false });
  await loginCustomer(page);
  let asked = 0;
  page.on('request', r => { if (/rpc\/customer_pwd_state/.test(r.url())) asked++; });
  await page.goto('/');
  await waitForSb(page);
  await expect.poll(() => asked).toBeGreaterThan(0);
  await expect(page.locator('#pwd-gate')).toHaveCount(0);
});

// An application whose account was deleted afterwards used to offer a new temporary password for
// an account that was not there, and the server's "not_new" came back to staff as "check the
// connection" (2026-09-23).
test('an approved application whose account is gone says so and offers the way back', async ({ page }) => {
  await applicationsTab(page);
  await page.locator('.filter-pill[data-ca-filter="approved"]').click();
  const gone = row(page, 'a4');
  await expect(gone).toContainText('The account made for this application is gone');
  await expect(gone.locator('.ca-newpwd')).toHaveCount(0);      // nothing to give a password to
  await expect(gone.locator('.ca-reopen')).toBeVisible();       // back to pending, then approve again
});

test('the server saying there is no account is not reported as a connection fault', async ({ page }) => {
  await applicationsTab(page, { 'rpc:staff_community_new_password': { ok: false, error: 'not_new' } });
  await page.locator('.filter-pill[data-ca-filter="approved"]').click();
  // force the old path: a row that still believes it has an account
  await page.evaluate(`(S._caApps||[]).forEach(a=>{if(a.id==='a4')a.customer_id='ca-gone';});renderCommunity()`);
  await row(page, 'a4').locator('.ca-newpwd').click();
  await page.locator('#confirm-modal .btn-primary').click();
  const toast = page.locator('#toast-container .toast').first();
  await expect(toast).toContainText('is gone');
  await expect(toast).not.toContainText('connection');
});

// Invite to ride (the owner, 2026-09-30): an approval without the Community tag that puts the
// rider on a Saturday Social Ride staff must pick, with no tag ticked to start with, and an
// invitation to send, the community's WhatsApp group link added when staff tick it. The invitation
// carries no account details: no reply to a community application does (the owner, 2026-09-30).
// The link is an invented one: the real one lives only in staff_options 'community.wa_group' (2026-10-05:
// the code and this repository are public), and the invitation reads it from there when it is written.
const WA_GROUP = 'https://chat.whatsapp.com/SpecInventedGroupLink';
const WA_ROW = { key: 'community.wa_group', items: WA_GROUP };
const MEET = 'https://maps.app.goo.gl/meetHere';
const INV_RIDES = [RIDES[0], { ...RIDES[1], meet_url: MEET, title: 'Sunrise Loop' }, ...RIDES.slice(2)];
function patches(page: Page, table: string) {
  const out: { url: string; body: Record<string, unknown> }[] = [];
  page.on('request', (r) => {
    if (r.method() !== 'PATCH' || !new RegExp(`/rest/v1/${table}\\?`).test(r.url())) return;
    try { out.push({ url: decodeURIComponent(r.url()), body: r.postDataJSON() }); } catch { /* not json */ }
  });
  return out;
}

test('Invite to ride: no tag ticked, a ride to pick, then the approval without Community, the booking and the invitation', async ({ page }) => {
  await applicationsTab(page, {
    tags: TAGS, sessions: INV_RIDES, staff_options: [WA_ROW],
    'rpc:staff_community_approve': { ok: true, existing: false, customer_id: 'ca01', name: 'Karim Mansour', email: 'karim.mansour@gmail.com', phone: '+966552468013', password: 'Kp7wXr4Mnq', lang: 'en', oauth: false },
  });
  const calls: Record<string, unknown>[] = [];
  page.on('request', (r) => { if (r.method() === 'POST' && /rpc\/staff_community_approve/.test(r.url())) calls.push(JSON.parse(r.postData() || '{}')); });
  const tagRows = writes(page, 'customer_tags'), bookings = writes(page, 'queue_entries'), marks = patches(page, 'community_applications');

  await expect(row(page, 'a1').locator('.ca-invite')).toHaveText('Invite to ride');
  await row(page, 'a1').locator('.ca-invite').click();
  const dlg = page.locator('#confirm-modal .ca-ap-box');
  await expect(dlg).toHaveAttribute('data-ca-kind', 'invite');
  await expect(dlg).toContainText('Invite Karim Mansour to ride?');
  await expect(dlg).toContainText('No tag is added unless you pick one');
  // every tag offered but the blacklist, none ticked, Community included
  for (const id of ['tag_saturday', 'tag_vip', 'tag_lead']) {
    await expect(chip(page, id)).toBeEnabled();
    await expect(chip(page, id)).toHaveAttribute('aria-pressed', 'false');
  }
  await expect(chip(page, 'tag_blacklist')).toHaveCount(0);
  // the live Saturday rides and nothing else: no "Not now", none picked, and Invite waits for one
  const ride = (id: string) => dlg.locator(`.ca-ap-rides [data-ca-ride="${id}"]`);
  expect(await dlg.locator('.ca-ap-rides .ca-ap-ride').evaluateAll((bs) => bs.map((b) => b.getAttribute('data-ca-ride')))).toEqual([SAT, SAT2]);
  await expect(dlg.locator('.ca-ap-rides [aria-checked="true"]')).toHaveCount(0);
  await expect(dlg.locator('.ca-ap-go')).toBeDisabled();
  await expect(dlg.locator('.ca-ap-go')).toHaveText('Invite to ride');
  await chip(page, 'tag_vip').click();
  await ride(SAT2).click();
  await expect(ride(SAT2)).toHaveAttribute('aria-checked', 'true');
  await expect(dlg.locator('.ca-ap-go')).toBeDisabled(); // the group comes next (2026-10-02)
  await dlg.locator('.rg-field [data-rg="beg"]').click();
  // and the bike to put them on (the owner, 2026-10-09): the ride's types, Road Carbon not on a Saturday ride, none picked
  await expect(dlg.locator('.ca-ap-go')).toBeDisabled();
  expect(await dlg.locator('.ca-ap-tys [data-ca-ty]').evaluateAll((bs) => bs.map((b) => b.getAttribute('data-ca-ty')))).toEqual(['Any', 'Road', 'Hybrid', 'Mountain', 'Kids', 'Own']);
  await expect(dlg.locator('.ca-ap-tys [aria-pressed="true"]')).toHaveCount(0);
  await dlg.locator('.ca-ap-tys [data-ca-ty="Hybrid"]').click();
  await expect(dlg.locator('.ca-ap-tys [data-ca-ty="Hybrid"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(dlg.locator('.ca-ap-go')).toBeEnabled();
  await dlg.locator('.ca-ap-go').click();

  const msgBox = page.locator('#confirm-modal .ca-msg-box');
  await expect(msgBox.locator('.ca-pwd')).toHaveText('Kp7wXr4Mnq'); // to staff, once; never in the message
  expect(calls).toEqual([{ p_id: 'a1', p_by: 'Spec Staff', p_community: false }]);
  await expect.poll(() => marks.length).toBe(1);
  expect(marks[0].url).toContain('id=eq.a1');
  expect(marks[0].body).toEqual({ invited_session: SAT2 });
  await expect.poll(() => tagRows.length).toBe(1);
  expect(tagRows[0]).toMatchObject({ customer_id: 'ca01', tag_id: 'tag_vip' });
  await expect.poll(() => bookings.length).toBe(1);
  expect(bookings[0]).toMatchObject({ session_id: SAT2, customer_id: 'ca01', status: 'waiting', approval: 'approved', type_preference: 'Hybrid' });
  expect(await page.evaluate(`_hasTagNow('ca01','tag_saturday')`)).toBe(false);

  // the invitation: the ride's title, day, times and meeting point, and nothing about the account
  await expect(msgBox.locator('.ca-msg-sub')).toHaveText('Send this to the rider. They are already on the final list of this ride.');
  const text = () => msgBox.locator('#ca-msg-text').inputValue();
  let msg = await text();
  expect(msg).toBe([
    'Hi Karim,', '',
    'You’re invited to our Saturday Social Ride!', '',
    'Thank you for applying to join the MicroMobility community. We’d love to ride with you, so we’ve saved you a place on this ride:',
    'Sunrise Loop', 'Saturday, 14 March 2099', 'Gathering 6:00 am · Ride starts 8:00 am', '',
    'https://experiences.micromobility.sa/', '', // the first link, just above the map's (the user, 2026-11-18)
    'Meeting point: ' + MEET, '',
    'Before the ride:',
    '• Your booking and its QR code are waiting in “Bookings”.',
    'https://experiences.micromobility.sa',
    '• Have your QR code ready when you arrive; we scan it to check you in.',
    '• If you can’t make it, please cancel from “Bookings” so someone else can take your place.', '',
    'Follow us on Instagram for ride photos and news:', 'https://www.instagram.com/MicroMobilitySA/', '',
    'See you on the road!', 'The MicroMobility team',
  ].join('\n'));
  for (const none of ['Kp7wXr4Mnq', 'karim.mansour@gmail.com', '0552468013', 'password', 'chat.whatsapp.com']) expect(msg).not.toContain(none);
  const wa = msgBox.locator('#ca-msg-wa');
  await expect(wa).not.toBeChecked();
  await expect(msgBox.locator('.ca-wa-opt')).toContainText('Include the WhatsApp group link');
  await wa.check();
  msg = await text();
  expect(msg).toContain('Join our WhatsApp group for ride updates:\n' + WA_GROUP + '\n\nFollow us on Instagram');
  const href = await msgBox.locator('a.ca-wa').getAttribute('href');
  expect(decodeURIComponent(href!.split('text=')[1])).toBe(msg); // what WhatsApp opens with is the text shown
  // another language keeps the tick
  await msgBox.locator('#ca-msg-lang').selectOption('ar');
  msg = await text();
  expect(msg).toContain('ندعوك إلى جولة السبت الاجتماعية');
  expect(msg).toContain(WA_GROUP);
  await expect(msgBox.locator('#ca-msg-wa')).toBeChecked();
  await msgBox.locator('#ca-msg-wa').uncheck();
  expect(await text()).not.toContain(WA_GROUP);

  // the card: Invited, a list of its own, naming the ride
  await msgBox.locator('.ca-x').click();
  await expect(page.locator('.filter-pill[data-ca-filter="invited"]')).toHaveText('Invited 1');
  await expect(page.locator('.filter-pill[data-ca-filter="pending"]')).toHaveText('Pending 1');
  await page.locator('.filter-pill[data-ca-filter="invited"]').click();
  const k = row(page, 'a1');
  await expect(k).toHaveAttribute('data-status', 'invited');
  await expect(k.locator('.ca-status')).toHaveText('Invited');
  const day = await page.evaluate(`dayLabel('Saturday')+' '+shortDate('${SAT2}')`);
  await expect(k.locator('.ca-acct')).toContainText(`Invited to the Saturday Social Ride on ${day} · New account made`);
  await expect(k.locator('.ca-inv-msg')).toHaveText('Invitation message');
  await expect(k.locator('.ca-newpwd')).toBeVisible();
});

test('an invited application reads Invited and writes its invitation again; a new password goes in the account message', async ({ page }) => {
  const invited = [
    { ...base, id: 'a5', status: 'approved', name: 'Huda Al Saleh', email: 'huda.saleh@gmail.com', phone: '+966551239876', gender: 'female', instagram: '', linkedin: '', lang: 'ar', decided_at: '2026-09-29T08:00:00Z', decided_by: 'Desk A', customer_id: 'c1', existing_account: true, account_oauth: false, invited_session: SAT },
    { ...base, id: 'a6', status: 'approved', name: 'Sami Haddad', email: 'sami.haddad@gmail.com', phone: '+966557771122', instagram: '', linkedin: '', decided_at: '2026-09-29T08:00:00Z', decided_by: 'Desk A', customer_id: 'ca06', existing_account: false, account_oauth: false, invited_session: SAT2 },
  ];
  await applicationsTab(page, {
    sessions: INV_RIDES, community_applications: [...apps, ...invited],
    'rpc:staff_community_new_password': { ok: true, existing: false, customer_id: 'ca06', name: 'Sami Haddad', email: 'sami.haddad@gmail.com', phone: '+966557771122', password: 'Nw4pQx8Lrt', lang: 'en' },
  });
  await expect(page.locator('.filter-pill[data-ca-filter="invited"]')).toHaveText('Invited 2');
  await expect(page.locator('.filter-pill[data-ca-filter="approved"]')).toHaveText('Approved 1'); // the plain approval only
  await page.locator('.filter-pill[data-ca-filter="invited"]').click();
  await expect(page.locator('.ca-row')).toHaveCount(2);
  const h = row(page, 'a5');
  await expect(h.locator('.ca-acct')).toContainText('Invited to the Saturday Social Ride on');
  await expect(h.locator('.ca-acct')).toContainText('Uses their existing account');
  await expect(h.locator('.ca-newpwd')).toHaveCount(0); // her own account: no password to give

  await h.locator('.ca-inv-msg').click();
  const msgBox = page.locator('#confirm-modal .ca-msg-box');
  await expect(msgBox.locator('#ca-msg-lang')).toHaveValue('ar'); // the language she applied in
  await expect(msgBox.locator('.ca-msg-sub')).toContainText('already on the final list');
  await expect(msgBox.locator('.ca-pwd')).toHaveCount(0);
  await msgBox.locator('#ca-msg-lang').selectOption('en');
  const msg = await msgBox.locator('#ca-msg-text').inputValue();
  expect(msg).toContain('Hi Huda,');
  expect(msg).toContain('You’re invited to our Saturday Social Ride!');
  expect(msg).toContain('Saturday, 7 March 2099');
  expect(msg).not.toContain('Meeting point'); // this ride has no meeting point link
  for (const none of ['huda.saleh@gmail.com', '0551239876', 'password']) expect(msg).not.toContain(none);
  await msgBox.locator('.ca-x').click();

  // an account the invitation made: a new temporary password goes in the account message, not the invitation
  await row(page, 'a6').locator('.ca-newpwd').click();
  await page.locator('#confirm-modal .btn-primary').click();
  await expect(msgBox.locator('.ca-pwd')).toHaveText('Nw4pQx8Lrt');
  const again = await msgBox.locator('#ca-msg-text').inputValue();
  expect(again).toContain('We’ve set a temporary password for your MicroMobility account:\nEmail: sami.haddad@gmail.com\nTemporary password: Nw4pQx8Lrt');
  expect(again).toContain('As soon as you sign in with it, you’ll be asked to change it to a password of your own.');
  expect(again).not.toContain('0557771122');
  expect(again).not.toContain('invited');
  await msgBox.locator('.ca-x').click();
  // its invitation again carries only the ride
  await row(page, 'a6').locator('.ca-inv-msg').click();
  await expect(msgBox.locator('.ca-pwd')).toHaveCount(0);
  const inv = await msgBox.locator('#ca-msg-text').inputValue();
  expect(inv).toContain('Saturday, 14 March 2099');
  expect(inv).not.toContain('password');
});

test('with no group link in staff_options, the invitation offers no WhatsApp box and carries no group line', async ({ page }) => {
  const invited = [{ ...base, id: 'a6', status: 'approved', name: 'Sami Haddad', email: 'sami.haddad@gmail.com', phone: '+966557771122', instagram: '', linkedin: '', decided_at: '2026-09-29T08:00:00Z', decided_by: 'Desk A', customer_id: 'ca06', existing_account: false, account_oauth: false, invited_session: SAT2 }];
  // a row for another list only: the invitation must not take its items for a link
  await applicationsTab(page, { sessions: INV_RIDES, community_applications: [...apps, ...invited], staff_options: [{ key: 'bike_frames', items: [] }] });
  await page.locator('.filter-pill[data-ca-filter="invited"]').click();
  const read = page.waitForResponse((r) => /\/rest\/v1\/staff_options\?/.test(r.url()) && r.url().includes('community.wa_group'));
  await row(page, 'a6').locator('.ca-inv-msg').click();
  await read;
  const msgBox = page.locator('#confirm-modal .ca-msg-box');
  await expect(msgBox.locator('#ca-msg-text')).toBeVisible();
  await page.waitForTimeout(300); // the dialog redraws once the read is in
  await expect(msgBox.locator('#ca-msg-wa')).toHaveCount(0);
  const msg = await msgBox.locator('#ca-msg-text').inputValue();
  expect(msg).toContain('Saturday, 14 March 2099');
  expect(msg).not.toContain('WhatsApp');
  expect(msg).not.toContain('chat.whatsapp.com');
  expect(await page.evaluate(`S._caMsg.d.waLink`)).toBe('');
});

test('with no Saturday ride open, Invite to ride cannot go ahead', async ({ page }) => {
  await applicationsTab(page, { tags: TAGS, sessions: [RIDES[2], RIDES[3], RIDES[4]] });
  const calls: string[] = [];
  page.on('request', (r) => { if (r.method() === 'POST' && /rpc\/staff_community_approve/.test(r.url())) calls.push(r.url()); });
  await row(page, 'a1').locator('.ca-invite').click();
  const dlg = page.locator('#confirm-modal .ca-ap-box');
  await expect(dlg).toContainText('No Saturday Social Ride is open right now.');
  await expect(dlg.locator('.ca-ap-go')).toBeDisabled();
  await page.evaluate(`_caApGo()`); // even called directly, nothing is approved
  await page.waitForTimeout(200);
  expect(calls).toEqual([]);
  await expect(row(page, 'a1')).toHaveAttribute('data-status', 'pending');
});

test('before the database has invited_session, the list loads and an invitation still goes out', async ({ page }) => {
  const asked: string[] = [];
  await applicationsTab(page, {
    tags: TAGS, sessions: INV_RIDES,
    'rpc:staff_community_approve': { ok: true, existing: true, customer_id: 'c1', name: 'Huda Al Saleh', email: 'huda.saleh@gmail.com', phone: '+966551239876', password: null, lang: 'ar', oauth: false },
  }, async () => {
    await page.route(/\/rest\/v1\/community_applications\?/, async (r) => {
      const req = r.request();
      const hdr = { 'access-control-allow-origin': '*', 'content-type': 'application/json' };
      if (req.method() === 'GET') {
        const sel = new URL(req.url()).searchParams.get('select') || '';
        asked.push(sel);
        if (sel.includes('invited_session')) return r.fulfill({ status: 400, headers: hdr, body: JSON.stringify({ code: '42703', message: 'column community_applications.invited_session does not exist' }) });
      }
      if (req.method() === 'PATCH') return r.fulfill({ status: 400, headers: hdr, body: JSON.stringify({ code: 'PGRST204', message: "Could not find the 'invited_session' column of 'community_applications' in the schema cache" }) });
      return r.fallback();
    });
  });
  await expect(row(page, 'a2').locator('.ca-name')).toHaveText('Huda Al Saleh');
  expect(asked.some((x) => x.includes('invited_session'))).toBe(true);
  expect(asked.some((x) => !x.includes('invited_session') && x.includes('workplace'))).toBe(true); // only that column is dropped
  await row(page, 'a2').locator('.ca-invite').click();
  await page.locator(`#confirm-modal .ca-ap-rides [data-ca-ride="${SAT}"]`).click();
  await page.locator('#confirm-modal .rg-field [data-rg="beg"]').click();
  await page.locator('#confirm-modal .ca-ap-tys [data-ca-ty="Road"]').click();
  await page.locator('#confirm-modal .ca-ap-go').click();
  await expect(page.locator('#confirm-modal .ca-msg-box')).toBeVisible();
  await expect(page.locator('#err-bar-el')).toHaveCount(0); // a column still to come is not an error for staff
  await page.locator('#confirm-modal #ca-msg-lang').selectOption('en');
  expect(await page.locator('#ca-msg-text').inputValue()).toContain('Saturday, 7 March 2099');
});

// A phone folds the search into a button: open it first
const openSearch = async (page: Page, key: string) => {
  const b = page.locator(`[data-srch="${key}"] .srch-btn`);
  if (await b.isVisible()) await b.click();
};

// Both Applications lists have a search (the owner, 2026-09-30: "add a search button for the
// applications sections"): a name, an email, a phone in any format, a company or a handle. It
// narrows the list the status pill picks, each pill counting its matches.
test('the search narrows the list, finds a phone typed the Saudi way and a handle, and the pills count the matches', async ({ page }) => {
  await applicationsTab(page, { community_applications: apps.map((a) => (a.id === 'a1' ? { ...a, workplace: 'Red Sea Global' } : a)) });
  const q = page.locator('#ca-q');
  await expect(q).toHaveAttribute('placeholder', 'Search name, email or phone');
  await openSearch(page, 'caq');
  await q.fill('huda');
  await expect(page.locator('.ca-row')).toHaveCount(1);
  await expect(row(page, 'a2')).toBeVisible();
  await expect(page.locator('.filter-pill[data-ca-filter="pending"]')).toHaveText('Pending 1');
  await expect(page.locator('.filter-pill[data-ca-filter="rejected"]')).toHaveText('Rejected');
  await expect(q).toBeFocused(); // typing repaints the list and the counts, not the box
  // Old Applicant's +966553579024 typed the Saudi way: not pending, the Rejected pill counts it
  await q.fill('0553579024');
  await expect(page.locator('.ca-list')).toContainText('Nothing found.');
  await expect(page.locator('.filter-pill[data-ca-filter="pending"]')).toHaveText('Pending');
  await expect(page.locator('.filter-pill[data-ca-filter="rejected"]')).toHaveText('Rejected 1');
  await page.locator('.filter-pill[data-ca-filter="rejected"]').click();
  await expect(page.locator('.ca-row')).toHaveCount(1);
  await expect(row(page, 'a3')).toBeVisible();
  await expect(page.locator('#ca-q')).toHaveValue('0553579024'); // the search stays across the pills
  await page.locator('.filter-pill[data-ca-filter="pending"]').click();
  for (const [text, id] of [['@karim.rides', 'a1'], ['red sea', 'a1'], ['HUDA.SALEH@', 'a2']]) {
    await page.locator('#ca-q').fill(text);
    await expect(page.locator('.ca-row')).toHaveCount(1);
    await expect(row(page, id)).toBeVisible();
  }
  // × empties it and brings the whole list back
  await page.locator('[data-srch="caq"] .search-clear').click();
  await expect(page.locator('#ca-q')).toHaveValue('');
  await expect(page.locator('.ca-row')).toHaveCount(2);
  await expect(page.locator('.filter-pill[data-ca-filter="rejected"]')).toHaveText('Rejected 1');
});

test('a redraw of Community while staff type keeps the search, its text and its focus', async ({ page }) => {
  await applicationsTab(page);
  await openSearch(page, 'caq');
  await page.locator('#ca-q').fill('karim');
  await expect(page.locator('.ca-row')).toHaveCount(1);
  await page.evaluate(`renderCommunity()`); // what a list reload or a realtime change does
  await expect(page.locator('#ca-q')).toBeFocused();
  await expect(page.locator('#ca-q')).toHaveValue('karim');
  await expect(page.locator('.ca-row')).toHaveCount(1);
  await page.keyboard.type('zq'); // one letter too many still finds Karim (a slip of the hand, _sxHit); two do not
  await expect(page.locator('.ca-list')).toContainText('Nothing found.');
});

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

  test('the Applications search is a search button that opens where it stands and folds back on ×', async ({ page }) => {
    await applicationsTab(page);
    const wrap = page.locator('[data-srch="caq"]');
    await expect(page.locator('#ca-q')).toBeHidden();
    await wrap.locator('.srch-btn').click();
    await expect(page.locator('#ca-q')).toBeFocused();
    await page.locator('#ca-q').fill('huda');
    await expect(page.locator('.ca-row')).toHaveCount(1);
    await wrap.locator('.search-clear').click();
    await expect(page.locator('#ca-q')).toBeHidden();
    await expect(wrap.locator('.srch-btn')).toBeVisible();
    await expect(page.locator('.ca-row')).toHaveCount(2);
  });
});

// The owner, 2026-09-30: an invited rider is taken into the community (the Community tag) or
// blacklisted (the blacklist tag), with buttons on the Invited card.
test('Invited: Add to Community gives the Community tag; Blacklist gives the blacklist tag and takes Community off', async ({ page }) => {
  const people = [...customers, { id: 'c2', name: 'Omar Hadi', email: 'omar.hadi@gmail.com', phone: '+966557778899', height: 180, created_at: '2026-01-05T10:00:00Z' }];
  const inv = (id: string, name: string, cid: string) => ({ ...base, id, status: 'approved', name, email: `${cid}@example.test`, phone: '+966550000000',
    instagram: '', linkedin: '', existing_account: true, customer_id: cid, decided_at: '2026-09-23T08:00:00Z', invited_session: SAT });
  const dels: string[] = [];
  page.on('request', (r) => { if (r.method() === 'DELETE' && /\/rest\/v1\/customer_tags\?/.test(r.url())) dels.push(decodeURIComponent(r.url())); });
  await stubSupabase(page, { sessions: [ride(SAT)], queue_entries: [], bikes: [], customers: people, tags: TAGS,
    customer_tags: [{ customer_id: 'c2', tag_id: 'tag_saturday', added_by: 'staff', added_at: 1 }],
    community_applications: [apps[0], inv('i1', 'Huda Al Saleh', 'c1'), inv('i2', 'Omar Hadi', 'c2')] });
  const tagRows = writes(page, 'customer_tags');
  await unlockStaff(page);
  await page.goto('/');
  await waitForSb(page);
  await page.waitForFunction('(S.customers||[]).length>1');
  await page.evaluate(`setStaffTab('community');S.communityTab='applications';renderCommunity()`);
  await page.locator('.filter-pill[data-ca-filter="invited"]').click();
  // not yet in the community: both buttons; a member already: Blacklist only
  await expect(row(page, 'i1').locator('.ca-inv-comm')).toHaveText('Add to Community');
  await expect(row(page, 'i1').locator('.ca-inv-ban')).toHaveText('Blacklist');
  await expect(row(page, 'i2').locator('.ca-inv-comm')).toHaveCount(0);
  await expect(row(page, 'i2').locator('.ca-inv-out[data-out="comm"]')).toContainText('In the community');
  await expect(row(page, 'i1').locator('.ca-inv-out')).toHaveCount(0);

  await row(page, 'i1').locator('.ca-inv-comm').click();
  await expect(page.locator('#confirm-modal')).toContainText('Add Huda Al Saleh to the community?');
  await page.locator('#confirm-modal .btn-primary').click();
  await expect.poll(() => tagRows.length).toBe(1);
  expect(tagRows[0]).toMatchObject({ customer_id: 'c1', tag_id: 'tag_saturday', added_by: 'staff' });
  await expect(row(page, 'i1').locator('.ca-inv-out[data-out="comm"]')).toContainText('In the community');
  await expect(row(page, 'i1').locator('.ca-inv-comm')).toHaveCount(0);
  expect(await page.evaluate(`_hasTagNow('c1','tag_saturday')`)).toBe(true);

  await row(page, 'i2').locator('.ca-inv-ban').click();
  await expect(page.locator('#confirm-modal')).toContainText('Blacklist Omar Hadi?');
  await page.locator('#confirm-modal .btn-red').click();
  await expect.poll(() => tagRows.length).toBe(2);
  expect(tagRows[1]).toMatchObject({ customer_id: 'c2', tag_id: 'tag_blacklist', added_by: 'staff' });
  await expect.poll(() => dels.some((u) => /customer_id=eq\.c2/.test(u) && /tag_id=eq\.tag_saturday/.test(u))).toBe(true);
  await expect(row(page, 'i2').locator('.ca-inv-out[data-out="ban"]')).toContainText('Blacklisted');
  await expect(row(page, 'i2').locator('.ca-inv-ban, .ca-inv-comm')).toHaveCount(0);
  expect(await page.evaluate(`_isBlacklisted('c2')&&!_hasTagNow('c2','tag_saturday')`)).toBe(true);
});

// The owner, 2026-10-04: invited riders in three lists - Invited (the ride still to come), Completed
// (checked in on it) and Didn't show (a no-show, or the ride's day passed without a check-in) - read
// off the booking the invitation made; and an invitation revoked while its ride is to come cancels
// that booking ('invite_revoked') and puts the application back in Pending.
const PAST = '2020-01-04';
const invApp = (id: string, name: string, cid: string, sid: string) => ({ ...base, id, status: 'approved', name, email: `${cid}@example.test`, phone: '+966550000000',
  instagram: '', linkedin: '', existing_account: true, customer_id: cid, decided_at: '2026-09-23T08:00:00Z', decided_by: 'Desk A', invited_session: sid });
const invBk = (id: string, cid: string, sid: string, status: string, extra: Record<string, unknown> = {}) => ({ id, session_id: sid, customer_id: cid, name: `Rider ${cid}`,
  status, approval: 'approved', queue_num: Number(id.replace(/\D/g, '')) || 1, session_day: 'Saturday', session_date: sid, type_preference: 'Road', registered_at: '2026-09-22T08:00:00Z', ...extra });
const invPeople = ['k1', 'k2', 'k3', 'k4', 'k5', 'k6', 'k7'].map((id, i) => ({ id, name: `Rider ${id}`, email: `${id}@example.test`, phone: `+96655810000${i}`, height: 175, created_at: '2026-01-05T10:00:00Z' }));
const ids = (page: Page) => page.locator('.ca-row').evaluateAll((rs) => rs.map((r) => r.getAttribute('data-app-id')));

test('Invited riders fall into Invited, Completed and Didn’t show by their booking on the ride', async ({ page }) => {
  await applicationsTab(page, {
    sessions: [ride(SAT), ride(PAST)], customers: [...customers, ...invPeople],
    community_applications: [...apps,
      invApp('i1', 'Upcoming Booked', 'k1', SAT), invApp('i2', 'Past Done', 'k2', PAST), invApp('i3', 'Past No Show', 'k3', PAST),
      invApp('i4', 'Past Never Came', 'k4', PAST), invApp('i5', 'Past Cancelled', 'k5', PAST), invApp('i6', 'Upcoming Checked In', 'k6', SAT),
      invApp('i7', 'Upcoming Cancelled', 'k7', SAT)],
    queue_entries: [
      invBk('q1', 'k1', SAT, 'waiting'), invBk('q2', 'k2', PAST, 'done'), invBk('q3', 'k3', PAST, 'noshow'), invBk('q4', 'k4', PAST, 'waiting'),
      invBk('q5', 'k5', PAST, 'cancelled', { cancel_reason: 'plans', cancelled_by: 'staff' }), invBk('q6', 'k6', SAT, 'active'),
      invBk('q7', 'k7', SAT, 'cancelled', { cancel_reason: 'work' }),
    ],
  });
  await expect(page.locator('.filter-pill[data-ca-filter="invited"]')).toHaveText('Invited 7');
  await expect(page.locator('.ca-inv-subs')).toHaveCount(0); // only under Invited
  await page.locator('.filter-pill[data-ca-filter="invited"]').click();
  const sub = (k: string) => page.locator(`.ca-inv-subs [data-ca-inv="${k}"]`);
  await expect(sub('invited')).toHaveText('Invited 2');
  await expect(sub('completed')).toHaveText('Completed 2');
  await expect(sub('noshow')).toHaveText('Didn’t show 3');
  await expect(sub('invited')).toHaveAttribute('aria-pressed', 'true');

  // still to come: booked, or cancelled ahead (which the card says, with the reason); both can be revoked
  expect((await ids(page)).sort()).toEqual(['i1', 'i7']);
  for (const id of ['i1', 'i7']) {
    await expect(row(page, id)).toHaveAttribute('data-inv', 'invited');
    await expect(row(page, id).locator('.ca-status')).toHaveText('Invited');
    await expect(row(page, id).locator('.ca-revoke')).toHaveText('Revoke invitation');
  }
  await expect(row(page, 'i1').locator('.ca-inv-bk')).toHaveCount(0);
  await expect(row(page, 'i7').locator('.ca-inv-bk')).toHaveText('Booking cancelled · Work or family commitment');

  // checked in: completed, the latest ride first, nothing to revoke
  await sub('completed').click();
  expect(await ids(page)).toEqual(['i6', 'i2']);
  for (const id of ['i2', 'i6']) {
    await expect(row(page, id).locator('.ca-status')).toHaveText('Completed');
    await expect(row(page, id).locator('.ca-revoke')).toHaveCount(0);
  }
  await expect(row(page, 'i2').locator('.ca-inv-ban')).toBeVisible(); // what to do after the ride stays

  // a no-show, never checked in, or cancelled: the ride has gone without them
  await sub('noshow').click();
  expect((await ids(page)).sort()).toEqual(['i3', 'i4', 'i5']);
  for (const id of ['i3', 'i4', 'i5']) {
    await expect(row(page, id)).toHaveAttribute('data-inv', 'noshow');
    await expect(row(page, id).locator('.ca-status')).toHaveText('Didn’t show');
    await expect(row(page, id).locator('.ca-revoke')).toHaveCount(0);
  }
  await expect(row(page, 'i5').locator('.ca-inv-bk')).toHaveText('Booking cancelled · Change of plans');

  // the search counts each list's matches, and the pick stays
  await openSearch(page, 'caq');
  await page.locator('#ca-q').fill('past');
  await expect(sub('invited')).toHaveText('Invited');
  await expect(sub('completed')).toHaveText('Completed 1');
  await expect(sub('noshow')).toHaveText('Didn’t show 3');
  await expect(page.locator('.filter-pill[data-ca-filter="invited"]')).toHaveText('Invited 4');
  await expect(sub('noshow')).toHaveAttribute('aria-pressed', 'true');
});

test('Revoke invitation: the booking is cancelled as invite_revoked, the application goes back to Pending', async ({ page }) => {
  await applicationsTab(page, {
    sessions: [ride(SAT)], customers: [...customers, ...invPeople],
    community_applications: [...apps, invApp('i1', 'Lina Haddad', 'k1', SAT)],
    queue_entries: [invBk('q1', 'k1', SAT, 'waiting')],
  });
  const qp = patches(page, 'queue_entries'), ap = patches(page, 'community_applications');
  const undo0 = await page.evaluate('S.undoStack.length');
  await page.locator('.filter-pill[data-ca-filter="invited"]').click();
  await row(page, 'i1').locator('.ca-revoke').click();
  const day = await page.evaluate(`dayLabel('Saturday')+' '+shortDate('${SAT}')`);
  const dlg = page.locator('#confirm-modal');
  await expect(dlg).toContainText('Revoke Lina Haddad’s invitation?');
  await expect(dlg).toContainText(`Lina Haddad comes off the Saturday Social Ride on ${day}. The application goes back to Pending, where you can invite them to another ride, approve it or reject it.`);
  await dlg.locator('.btn-red').click();

  await expect.poll(() => ap.length).toBe(1);
  const c = qp.find((p) => p.url.includes('id=eq.q1'));
  expect(c && c.body).toMatchObject({ status: 'cancelled', cancelled_by: 'staff', cancel_reason: 'invite_revoked' });
  expect(c!.url).toContain('status=eq.waiting'); // guarded on what the desk saw
  expect(ap[0].body).toEqual({ status: 'pending', invited_session: null, decided_at: null, decided_by: null });
  for (const part of ['id=eq.i1', 'status=eq.approved', `invited_session=eq.${SAT}`]) expect(ap[0].url).toContain(part);

  // back in Pending, where it can be invited again; one action, so no Undo of the booking alone
  await expect(page.locator('.filter-pill[data-ca-filter="pending"]')).toHaveText('Pending 3');
  await expect(page.locator('.filter-pill[data-ca-filter="invited"]')).toHaveText('Invited');
  expect(await page.evaluate('S.undoStack.length')).toBe(undo0);
  await page.locator('.filter-pill[data-ca-filter="pending"]').click();
  await expect(row(page, 'i1')).toHaveAttribute('data-status', 'pending');
  await expect(row(page, 'i1').locator('.ca-invite')).toBeVisible();
  await expect(page.locator('#toast-container')).toContainText('Lina Haddad’s invitation revoked');
});

test('A revoked invitation reads so on the Pending card, and the cancelled booking reads Invitation revoked', async ({ page }) => {
  await stubSupabase(page, { sessions: [ride(SAT)], queue_entries: [invBk('q1', 'k1', SAT, 'cancelled', { cancel_reason: 'invite_revoked', cancelled_by: 'staff' })],
    bikes: [], customers: [...customers, ...invPeople], tags: [], customer_tags: [],
    community_applications: [...apps, { ...invApp('i1', 'Lina Haddad', 'k1', SAT), status: 'pending', invited_session: null, decided_at: null, decided_by: null }] });
  await unlockStaff(page);
  await page.goto('/');
  await waitForSb(page);
  await page.waitForFunction('(S.customers||[]).length>1');
  await page.evaluate(`setStaffTab('community');S.communityTab='applications';renderCommunity()`);
  const day = await page.evaluate(`dayLabel('Saturday')+' '+shortDate('${SAT}')`);
  await expect(row(page, 'i1').locator('.ca-inv-bk')).toHaveText(`Invitation to the ride on ${day} revoked`);
  await expect(row(page, 'a1').locator('.ca-inv-bk')).toHaveCount(0);
  expect(await page.evaluate(`_cancelReasonText({cancelReason:'invite_revoked'})`)).toBe('Invitation revoked');
});

test('A booking cancel that is refused leaves the invitation standing', async ({ page }) => {
  await stubSupabase(page, { sessions: [ride(SAT)], queue_entries: [invBk('q1', 'k1', SAT, 'waiting')], bikes: [], customers: [...customers, ...invPeople],
    tags: [], customer_tags: [], community_applications: [...apps, invApp('i1', 'Lina Haddad', 'k1', SAT)] }, { table: 'queue_entries', methods: ['PATCH'] });
  const ap = patches(page, 'community_applications');
  await unlockStaff(page);
  await page.goto('/');
  await waitForSb(page);
  await page.waitForFunction('(S.customers||[]).length>1');
  await page.evaluate(`setStaffTab('community');S.communityTab='applications';S._caFilter='invited';renderCommunity()`);
  await row(page, 'i1').locator('.ca-revoke').click();
  await page.locator('#confirm-modal .btn-red').click();
  await expect(page.locator('#err-bar-el')).toBeVisible();
  await page.waitForTimeout(300);
  expect(ap).toEqual([]);
  await expect(row(page, 'i1')).toHaveAttribute('data-inv', 'invited');
  expect(await page.evaluate(`_caFind('i1').status+'/'+_caFind('i1').invited_session`)).toBe(`approved/${SAT}`);
});

test('a rider checked in while the revoke question is open is left alone', async ({ page }) => {
  await applicationsTab(page, {
    sessions: [ride(SAT)], customers: [...customers, ...invPeople],
    community_applications: [...apps, invApp('i1', 'Lina Haddad', 'k1', SAT)],
    queue_entries: [invBk('q1', 'k1', SAT, 'waiting')],
  });
  const qp = patches(page, 'queue_entries'), ap = patches(page, 'community_applications');
  await page.locator('.filter-pill[data-ca-filter="invited"]').click();
  await row(page, 'i1').locator('.ca-revoke').click();
  await expect(page.locator('#confirm-modal')).toContainText('Revoke Lina Haddad’s invitation?');
  await page.evaluate(`(()=>{const e=getQueue().find(x=>x.id==='q1');e.status='active';S.queue=S.queue.slice();})()`); // checked in at the booth meanwhile
  await page.locator('#confirm-modal .btn-red').click();
  await expect(page.locator('#toast-container')).toContainText('This booking was just changed on another device');
  await page.waitForTimeout(300);
  expect(qp).toEqual([]);
  expect(ap).toEqual([]);
  await page.locator('.ca-inv-subs [data-ca-inv="completed"]').click();
  await expect(row(page, 'i1')).toHaveAttribute('data-inv', 'completed');
});

// Invite again (the owner, 2026-10-23): an invited rider can be invited to another Saturday ride
// from their card, whatever came of the last one. No approval this time; a booking on the picked
// ride, on the bike staff choose, then the application names the new ride and the invitation shows.
test('Invite again: a completed invitee goes on another ride and gets a new invitation', async ({ page }) => {
  await applicationsTab(page, {
    tags: TAGS, sessions: [...RIDES, ride(PAST)], customers: [...customers, ...invPeople],
    community_applications: [...apps, invApp('i2', 'Past Done', 'k2', PAST), invApp('i3', 'Past No Show', 'k3', PAST), invApp('i1', 'Upcoming Booked', 'k1', SAT)],
    queue_entries: [invBk('q2', 'k2', PAST, 'done'), invBk('q3', 'k3', PAST, 'noshow'), invBk('q1', 'k1', SAT, 'waiting'), invBk('q9', 'k2', SAT, 'waiting')],
  });
  const calls: string[] = [];
  page.on('request', (r) => { if (/rpc\/staff_community_approve/.test(r.url())) calls.push(r.url()); });
  const bookings = writes(page, 'queue_entries'), marks = patches(page, 'community_applications');
  await page.locator('.filter-pill[data-ca-filter="invited"]').click();
  const sub = (k: string) => page.locator(`.ca-inv-subs [data-ca-inv="${k}"]`);
  // on every list: still to come, completed, didn't show
  await expect(row(page, 'i1').locator('.ca-reinvite')).toHaveText('Invite again');
  await sub('noshow').click();
  await expect(row(page, 'i3').locator('.ca-reinvite')).toHaveText('Invite again');
  await sub('completed').click();
  await row(page, 'i2').locator('.ca-reinvite').click();

  const dlg = page.locator('#confirm-modal .ca-ap-box');
  await expect(dlg).toHaveAttribute('data-ca-kind', 'reinvite');
  await expect(dlg).toContainText('Invite Past Done to another ride?');
  await expect(dlg).toContainText('Their earlier ride stays as it is.');
  await expect(dlg.locator('.ca-ap-go')).toHaveText('Invite again');
  await expect(dlg.locator('.ca-ap-go')).toBeDisabled();
  await expect(dlg.locator(`[data-ca-ride="${SAT}"]`)).toBeDisabled(); // booked on it already
  await dlg.locator(`[data-ca-ride="${SAT2}"]`).click();
  await dlg.locator('.rg-field [data-rg="beg"]').click();
  await expect(dlg.locator('.ca-ap-go')).toBeDisabled(); // the bike comes next
  await dlg.locator('.ca-ap-tys [data-ca-ty="Road"]').click();
  await dlg.locator('.ca-ap-go').click();

  await expect(page.locator('#confirm-modal .ca-msg-box')).toBeVisible();
  await expect.poll(() => bookings.length).toBe(1);
  expect(bookings[0]).toMatchObject({ session_id: SAT2, customer_id: 'k2', status: 'waiting', approval: 'approved', type_preference: 'Road' });
  await expect.poll(() => marks.length).toBe(1);
  expect(marks[0].body).toEqual({ invited_session: SAT2 });
  for (const part of ['id=eq.i2', 'status=eq.approved', `invited_session=eq.${PAST}`]) expect(marks[0].url).toContain(part);
  expect(calls).toEqual([]);
  expect(await page.locator('#ca-msg-text').inputValue()).toContain('Saturday, 14 March 2099');
  await expect(page.locator('#toast-container')).toContainText('Past Done invited again');
  expect(await page.evaluate(`_caFind('i2').invited_session`)).toBe(SAT2);
});

// What changed and the checks on each pending card (the owner, 2026-10-25): the account's answers before the
// application wrote over them (acct_before), the staff flags it answered, a new account; and checks as chips - the
// mobile and email on another account, another application, the blacklist tag, the Instagram check, under 18, the
// account's history, an answer that says nothing, flags still owed.
test('a pending card says what changed on the account and shows its checks', async ({ page }) => {
  const others = [
    ...customers,
    { id: 'c2', name: 'Karim Mansour', email: 'karim.mansour@gmail.com', phone: '+966552468013', height: 178, created_at: '2026-02-05T10:00:00Z', socials: { instagram: 'karim.rides' }, fix_fields: ['photo'] },
    { id: 'c3', name: 'Karim M Two', email: 'karim2@gmail.com', phone: '+966552468013', height: 178, created_at: '2026-03-05T10:00:00Z' },
  ];
  const list = [
    { ...apps[0], customer_id: 'c2', workplace: 'none', birth_date: '2010-05-05', acct_before: { instagram: 'karim.old', profession: 'Architect', nationality: 'Egypt', birth_date: '2010-05-05', linkedin: 'karim-mansour-arch', bike_type: 'Road', height: 178, gender: 'male' },
      flags_answered: ['instagram'], acct_new: false },
    { ...apps[1], customer_id: 'c1', acct_new: true },
    { ...apps[2], id: 'a5', status: 'rejected', name: 'Karim Older', email: 'karim.mansour@gmail.com', phone: '+966559990001', customer_id: null },
  ];
  await applicationsTab(page, {
    customers: others, community_applications: list, tags: TAGS,
    customer_tags: [{ customer_id: 'c2', tag_id: 'tag_blacklist', added_at: 1, added_by: 'x' }],
    queue_entries: [{ id: 'q1', session_id: SAT, session_date: SAT, customer_id: 'c2', status: 'noshow', name: 'Karim Mansour', queue_num: 1 },
      { id: 'q2', session_id: '2099-02-01', session_date: '2099-02-01', customer_id: 'c2', status: 'done', name: 'Karim Mansour', queue_num: 1 }],
    customer_ig_followers: [{ customer_id: 'c2', handle: 'karim.rides', followers: null, status: 'unavailable', source: 'auto', counted_at: null, tried_at: '2026-10-24T10:00:00Z' }],
  });
  const k = row(page, 'a1');
  await expect(k.locator('.ca-new')).toContainText('What changed:');
  await expect(k.locator('.ca-new')).toContainText('Changed on the account: Instagram (was @karim.old)');
  await expect(k.locator('.ca-new')).toContainText('New on the account: Company');
  await expect(k.locator('.ca-new')).toContainText('Answered staff flags: Instagram');
  const chk = k.locator('.ca-chks');
  await expect(chk).toContainText('Mobile also on other accounts: 1');
  await expect(chk).toContainText('Also applied as Karim Older (Rejected)');
  await expect(chk).toContainText('Blacklist tag on the account');
  await expect(chk).toContainText('Instagram private or not found');
  await expect(chk).toContainText(/Under 18 \(age \d+\)/);
  await expect(chk).toContainText('Rides before: 1');
  await expect(chk).toContainText('No-shows on the account: 1');
  await expect(chk).toContainText('Company says nothing');
  await expect(chk).toContainText('Account still flagged: Profile photo');
  // the other account is a tap away
  await chk.getByRole('button', { name: 'Mobile also on other accounts: 1' }).click();
  await expect(page.locator('#customer-modal, .modal-box').first()).toBeVisible();
  // a new account made on the form for it says so
  await expect(row(page, 'a2').locator('.ca-new')).toContainText('a new account, made on the form for this application.');
});

// Several at once (the owner, 2026-10-25): Invite to a ride and Ask for changes beside Approve and Reject, each
// asked once, run one by one, ending on one sheet of messages, each in the applicant's own language.
test('several invited to a ride at once: one ride, group and bike, then one sheet with every invitation', async ({ page }) => {
  let n = 0;
  const approved: Record<string, unknown>[] = [];
  await applicationsTab(page, { tags: TAGS, sessions: INV_RIDES, staff_options: [WA_ROW] }, async () => {
    await page.route(/\/rest\/v1\/rpc\/staff_community_approve/, async (r) => {
      const b = JSON.parse(r.request().postData() || '{}');
      approved.push(b);
      n++;
      return r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' },
        body: JSON.stringify({ ok: true, existing: true, customer_id: n === 1 ? 'cb1' : 'c1', name: n === 1 ? 'Karim Mansour' : 'Huda Al Saleh' }) });
    });
  });
  const bookings = writes(page, 'queue_entries'), marks = patches(page, 'community_applications');
  await row(page, 'a1').locator('.ca-sel input').check();
  await row(page, 'a2').locator('.ca-sel input').check();
  await page.locator('.ca-bulk .ca-bk-invite').click();
  const dlg = page.locator('#confirm-modal .ca-bk-box');
  await expect(dlg).toHaveAttribute('data-ca-bk', 'invite');
  await expect(dlg.locator('#ca-bk-title')).toHaveText('Invite 2 applicants to a ride');
  await expect(dlg.locator('.ca-bk-go')).toBeDisabled();
  await dlg.locator(`[data-ca-ride="${SAT2}"]`).click();
  await expect(dlg.locator('.ca-bk-go')).toBeDisabled(); // the group, then the bike
  await dlg.locator('.rg-field [data-rg="int"]').click();
  expect(await dlg.locator('[data-ca-ty]').evaluateAll((bs) => bs.map((b) => b.getAttribute('data-ca-ty')))).toEqual(['answer', 'Any', 'Road', 'Hybrid', 'Mountain', 'Kids', 'Own']);
  await dlg.locator('[data-ca-ty="answer"]').click();
  await expect(dlg.locator('.ca-bk-go')).toHaveText('Invite to ride (2)');
  await dlg.locator('.ca-bk-go').click();

  const sheet = page.locator('#confirm-modal .ca-bk-msgs');
  await expect(sheet.locator('#ca-bk-m-title')).toHaveText('Messages for 2 applicants');
  expect(approved).toEqual([{ p_id: 'a1', p_by: 'Spec Staff', p_community: false }, { p_id: 'a2', p_by: 'Spec Staff', p_community: false }]);
  await expect.poll(() => marks.length).toBeGreaterThanOrEqual(2);
  await expect.poll(() => bookings.length).toBe(2);
  // each one's own answer: Road for Karim, Hybrid for Huda; both on the Intermediate group of that ride
  expect(bookings.map((b) => [b.customer_id, b.session_id, b.type_preference, b.ride_group])).toEqual([['cb1', SAT2, 'Road', 'int'], ['c1', SAT2, 'Hybrid', 'int']]);
  // one message as it reads (the first applicant's language), and each row's own in their own language
  const pv = await sheet.locator('.ca-bk-pv').inputValue();
  expect(pv).toContain('You’re invited to our Saturday Social Ride!');
  expect(pv).toContain('Sunrise Loop');
  const rows = sheet.locator('.ca-bk-row');
  await expect(rows).toHaveCount(2);
  const hrefOf = async (i: number) => decodeURIComponent((await rows.nth(i).locator('a', { hasText: 'WhatsApp' }).getAttribute('href'))!.split('text=')[1]);
  expect(await hrefOf(0)).toContain('Hi Karim,');
  expect(await hrefOf(1)).toContain('ندعوك إلى جولة السبت الاجتماعية'); // Huda applied in Arabic
  // the group's link, when ticked, goes into every message
  await sheet.locator('.ca-wa-opt input').check();
  expect(await hrefOf(0)).toContain(WA_GROUP);
  // a row opened turns green
  await page.context().route('https://wa.me/**', (r) => r.fulfill({ status: 200, contentType: 'text/plain', body: 'ok' }));
  const [pop] = await Promise.all([page.waitForEvent('popup'), rows.nth(0).locator('a', { hasText: 'WhatsApp' }).click()]);
  await pop.close();
  await expect(rows.nth(0)).toHaveClass(/sent/);
  await sheet.locator('.ca-actions .btn-primary').click();
  await expect(page.locator('.ca-row')).toHaveCount(0); // both left the waiting list
});

test('several asked for changes at once: the same fields and note, each its own link, one sheet', async ({ page }) => {
  let n = 0;
  const asked: Record<string, unknown>[] = [];
  await applicationsTab(page, {}, async () => {
    await page.route(/\/rest\/v1\/rpc\/staff_community_ask_changes/, async (r) => {
      asked.push(JSON.parse(r.request().postData() || '{}'));
      n++;
      return r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' },
        body: JSON.stringify({ ok: true, token: (n === 1 ? 'aa' : 'bb').repeat(18), fields: ['instagram', 'workplace'] }) });
    });
  });
  await page.locator('.ca-bulk .ca-fld input').check(); // every pending one shown
  await page.locator('.ca-bulk .ca-bk-fix').click();
  const dlg = page.locator('#confirm-modal .ca-bk-box');
  await expect(dlg.locator('#ca-bk-title')).toHaveText('Ask 2 applicants for changes');
  await expect(dlg.locator('.ca-bk-go')).toBeDisabled();
  await dlg.locator('[data-ca-fix="instagram"]').click();
  await dlg.locator('[data-ca-fix="workplace"]').click();
  await dlg.locator('#ca-bk-note').fill('Please check the handle');
  await dlg.locator('.ca-bk-go').click();
  const sheet = page.locator('#confirm-modal .ca-bk-msgs');
  await expect(sheet.locator('#ca-bk-m-title')).toHaveText('Messages for 2 applicants');
  expect(asked.map((x) => [x.p_id, x.p_fields, x.p_note])).toEqual([['a1', ['workplace', 'instagram'], 'Please check the handle'], ['a2', ['workplace', 'instagram'], 'Please check the handle']]);
  const href = decodeURIComponent((await sheet.locator('.ca-bk-row').nth(0).locator('a', { hasText: 'WhatsApp' }).getAttribute('href'))!.split('text=')[1]);
  expect(href).toContain('?appfix=' + 'aa'.repeat(18));
  const href2 = decodeURIComponent((await sheet.locator('.ca-bk-row').nth(1).locator('a', { hasText: 'WhatsApp' }).getAttribute('href'))!.split('text=')[1]);
  expect(href2).toContain('?appfix=' + 'bb'.repeat(18));
});
