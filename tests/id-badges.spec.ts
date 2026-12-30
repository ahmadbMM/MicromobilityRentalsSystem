import { test, expect, type Page } from '@playwright/test';
import { stubSupabase, unlockStaff, waitForSb } from './helpers/supabase';
import { toolTap } from './helpers/phone-tools';

// ID badges (2026-12-01, migrations 20261201150000 and 20261201180000). A card's QR is only <staff address>/?id=<code>.
// A team card belongs to one person (a staff account, or a team member with no login typed in by an admin); a
// volunteer card is a numbered card with no name, assigned to a volunteer for a day and returned. Team > ID badges
// lists them (the QR files, every detail edited from the row, replace, cancel, remove, add); a scan in the desk's scanner, or the address
// opened by a phone's camera, shows the person to a staff account. 20261201210000: Edit (name, Arabic name, job title,
// mobile, colour, photo), the Needs reprint mark, Remove card. 20261201234000: a card with no login linked to a staff
// account (a part-timer is one), and unlinked.

const A = 'abcdefgh2345', P = 'pppprrrr3333', V1 = 'mnpqrstuvwxy', V2 = 'vvvvwwww4444', NEW = 'zzzzyyyy2222';
const link = (c: string) => `https://staff.micromobility.sa/?id=${c}`;
const ksaToday = () => new Date(Date.now() + 3 * 3600e3).toISOString().slice(0, 10);
const base = { revoked_at: null, issued_at: '2026-12-01T09:00:00Z', scans: 0, last_scan_at: null, off: false, no_account: false,
  name_ar: null, colour: null, reprint_at: null, photo: null, own_phone: null };
const list = [
  { ...base, code: A, kind: 'staff', badge_no: 1, title: 'Operations', scans: 2, last_scan_at: '2026-12-01T10:00:00Z',
    holder: 'u1', name: 'Sara Desk', role: 'frontdesk', email: 'sara@example.test', phone: '+966500000001', name_ar: 'سارة', colour: 'green' },
  { ...base, code: P, kind: 'staff', badge_no: 2, title: 'Workshop', holder: null, name: 'Rex Fontelera', role: null, email: null, phone: '+966500000009', own_phone: '+966500000009', no_account: true,
    reprint_at: '2026-12-01T12:00:00Z' },
  { ...base, code: V1, kind: 'volunteer', badge_no: 1, title: null, holder: null, name: null, phone: null, day: null },
  { ...base, code: V2, kind: 'volunteer', badge_no: 2, title: null, holder: 'c9', name: 'Omar Helper', phone: '+966500000002', day: ksaToday() },
];
const staffCard = {
  found: true, code: A, kind: 'staff', badge_no: 1, title: 'Operations', issued_at: '2026-12-01T09:00:00Z', revoked_at: null, valid: true, assigned: null, last: null,
  who: { user_id: 'u1', name: 'Sara Desk', role: 'frontdesk', email: 'sara@example.test', phone: '+966500000001', photo: null,
    since: '2026-01-05T08:00:00Z', last_sign_in: '2026-11-30T08:00:00Z', disabled_at: null, modules_view: ['queue', 'cashier'], part_timer: true },
};
const volCard = {
  found: true, code: V2, kind: 'volunteer', badge_no: 2, title: null, issued_at: '2026-12-01T09:00:00Z', revoked_at: null, valid: true, assigned: true, last: null,
  who: { customer_id: 'c9', name: 'Omar Helper', name_ar: 'عمر', role: 'volunteer', email: 'omar@example.test', phone: '+966500000002', whatsapp: null, photo: null, day: ksaToday(),
    since: '2026-11-06T08:00:00Z', status: 'active', hours: 12.5, events: 3, last_shift: '2026-11-28T15:00:00Z', skills: 'First aid', shirt: 'M', days: [5, 6],
    gender: 'male', nationality: 'Saudi Arabia', city: 'Jeddah', blood_type: 'O+', emergency_name: 'Huda Helper', emergency_phone: '+966500000003', emergency_relation: 'sibling' },
};
const freeCard = { found: true, code: V1, kind: 'volunteer', badge_no: 1, title: null, issued_at: '2026-12-01T09:00:00Z', revoked_at: null, valid: false, assigned: false,
  last: { name: 'Huda Helper', day: '2026-11-28' }, who: {} };
const people = [{ id: 'c9', name: 'Omar Helper', phone: '+966500000002' }, { id: 'c7', name: 'Huda Helper', phone: '+966500000003' }];

async function boot(page: Page, path: string, x: Record<string, unknown> = {}) {
  await stubSupabase(page, { 'rpc:staff_id_badge_list': list, 'rpc:staff_id_badge_lookup': staffCard, 'rpc:staff_id_badge_pick': people, 'rpc:staff_id_badge_spare': [],
    'rpc:staff_operator_list': [], 'rpc:staff_team_list': [], ...x });
  await unlockStaff(page);
  await page.goto(path);
  await waitForSb(page);
}
const card = (page: Page) => page.locator('#confirm-modal .ibg-box');
const rowsOf = (page: Page) => page.locator('#tab-team .ibg-row');
const scan = (page: Page, code: string) => page.evaluate(`_onScanPayload(${JSON.stringify(code)})`);
const sent = (page: Page, fn: string) => page.waitForRequest((r) => r.url().includes(`/rpc/${fn}`) && r.method() === 'POST');
const toastOf = (page: Page) => page.locator('#toast, .toast');

test.describe('@staff:team ID badges', () => {
  test('Team > ID badges lists the team, then the numbered volunteer cards, and View opens the card', async ({ page }) => {
    await boot(page, '/team/id-badges');
    const rows = rowsOf(page);
    await expect(rows).toHaveCount(4);
    await expect(rows.nth(0)).toContainText('Sara Desk');
    await expect(rows.nth(0)).toContainText('sara@example.test');
    await expect(rows.nth(0).locator('.ibg-title-ro')).toHaveText('Operations');
    await expect(rows.nth(0).locator('.ibg-rp')).toHaveCount(0);
    await expect(rows.nth(1).locator('.ibg-rp')).toHaveText('Needs reprint');
    await expect(rows.nth(0).locator('.ibg-no')).toHaveText(''); // a team card shows no number
    await expect(rows.nth(0)).toContainText('Scans: 2');
    await expect(rows.nth(1)).toContainText('Rex Fontelera');
    await expect(rows.nth(1)).toContainText('No staff login');
    await expect(rows.nth(2).locator('.ibg-no')).toHaveText('0001');
    await expect(rows.nth(2)).toContainText('Volunteer badge');
    await expect(rows.nth(2)).toContainText('Not assigned');
    await expect(rows.nth(2).locator('.ibg-assign')).toHaveText('Assign');
    await expect(rows.nth(2).locator('.ibg-back')).toHaveCount(0);
    await expect(rows.nth(3).locator('.ibg-no')).toHaveText('0002');
    await expect(rows.nth(3)).toContainText('Omar Helper');
    await expect(rows.nth(3).locator('.ibg-back')).toHaveText('Return');
    await expect(rows.nth(3).locator('.ibg-assign')).toHaveText('Change');
    await expect(page).toHaveURL(/\/team\/id-badges$/);

    const fold = page.locator('#tab-team [data-srch="ibg"] .srch-btn'); // a phone folds the search into a button
    if (await fold.isVisible()) await fold.click();
    await page.locator('#ibg-q').fill('omar');
    await expect(rows).toHaveCount(1);
    await page.locator('#ibg-q').fill('');
    await expect(rows).toHaveCount(4);

    const [req] = await Promise.all([sent(page, 'staff_id_badge_lookup'), rows.nth(0).locator('.ibg-view').click()]);
    expect(req.postDataJSON()).toEqual({ p_code: A, p_peek: true }); // the list's View is a look, not a scan (full review 2026-12-22, app50-8)
    await expect(card(page)).toBeVisible();
    await expect(card(page).locator('#ibg-h')).toHaveText('Sara Desk');
    await expect(card(page).locator('.ibg-flag.is-on')).toContainText('Valid badge');
    await expect(card(page).locator('.ibg-chips')).toContainText('Staff');
    await expect(card(page).locator('.ibg-chips')).toContainText('Operations');
    await expect(card(page).locator('.ibg-chips')).not.toContainText('No.'); // the number is the volunteer cards'
    await expect(card(page)).toContainText('sara@example.test');
    await expect(card(page)).toContainText('Part-timer');
    await expect(card(page).locator('a[href="tel:+966500000001"]')).toBeVisible();
    await page.locator('#ibg-close').click();
    await expect(card(page)).toHaveCount(0);
    await expect(rows.nth(0)).toContainText('Scans: 2'); // a look from the list is not counted as a scan
  });

  test('View on a database that cannot look without counting still opens the card, and the scan it counted is shown', async ({ page }) => {
    await boot(page, '/team/id-badges');
    const asked: unknown[] = [];
    await page.route(/\/rpc\/staff_id_badge_lookup/, (r) => {
      const b = r.request().postDataJSON(); asked.push(b);
      const H = { 'access-control-allow-origin': '*', 'content-type': 'application/json' };
      return 'p_peek' in b ? r.fulfill({ status: 404, headers: H, body: JSON.stringify({ code: 'PGRST202', message: 'Could not find the function public.staff_id_badge_lookup(p_code, p_peek) in the schema cache' }) }) : r.fulfill({ status: 200, headers: H, body: JSON.stringify(staffCard) });
    });
    const first = page.locator('#tab-team .ibg-view').first();
    await first.click();
    await expect(card(page).locator('#ibg-h')).toHaveText('Sara Desk');
    expect(asked).toEqual([{ p_code: A, p_peek: true }, { p_code: A }]);
  });

  test('a scanned volunteer card shows who carries it today, with Return and the account one tap away', async ({ page }) => {
    await boot(page, '/bookings', { 'rpc:staff_id_badge_lookup': volCard, 'rpc:staff_id_badge_return': { ok: true, returned: 1 } });
    const [req] = await Promise.all([sent(page, 'staff_id_badge_lookup'), scan(page, link(V2))]);
    expect(req.postDataJSON()).toEqual({ p_code: V2 });
    await expect(card(page).locator('#ibg-h')).toHaveText('Omar Helper');
    await expect(card(page).locator('.ibg-chip.is-kind')).toHaveText('Volunteer');
    await expect(card(page).locator('.ibg-chips')).toContainText('No. 0002');
    await expect(card(page)).toContainText('Assigned for');
    await expect(card(page)).toContainText('12.5');
    await expect(card(page)).toContainText('First aid');
    await expect(card(page)).toContainText('Huda Helper');
    await expect(card(page).locator('#ibg-acct')).toBeVisible();
    const [back] = await Promise.all([sent(page, 'staff_id_badge_return'), card(page).locator('#ibg-back').click()]);
    expect(back.postDataJSON()).toEqual({ p_code: V2 });
    await expect(toastOf(page).filter({ hasText: 'Badge returned.' }).first()).toBeAttached(); // a success toast is spoken, not drawn
    await expect(card(page)).toHaveCount(0);
  });

  test('a card assigned for a later day says its day, not that the volunteer is off', async ({ page }) => {
    await boot(page, '/bookings', { 'rpc:staff_id_badge_lookup': { ...volCard, valid: false, not_yet: true, who: { ...volCard.who, day: '2099-12-26' } } });
    await scan(page, link(V2));
    const flag = card(page).locator('.ibg-flag.is-off');
    await expect(flag).toContainText('Assigned for: ');
    await expect(flag).toContainText('26');
    await expect(flag).not.toContainText('Not an active volunteer');
    await page.evaluate(`closeConfirm()`);
    // a volunteer who is off is still said to be, whatever the day
    await page.evaluate(`_ibgCard(${JSON.stringify({ ...volCard, valid: false, not_yet: true, who: { ...volCard.who, status: 'paused' } })})`);
    await expect(flag).toContainText('Not an active volunteer');
  });

  test('a volunteer card nobody carries says so, names its last holder, and is assigned from the scan', async ({ page }) => {
    await boot(page, '/bookings', { 'rpc:staff_id_badge_lookup': freeCard, 'rpc:staff_id_badge_assign': { code: V1, badge_no: 1, customer_id: 'c9', day: ksaToday() } });
    await scan(page, link(V1));
    await expect(card(page).locator('#ibg-h')).toHaveText('Volunteer badge');
    await expect(card(page).locator('.ibg-chips')).toContainText('No. 0001');
    await expect(card(page).locator('.ibg-flag.is-warn')).toContainText('Not assigned');
    await expect(card(page).locator('.ibg-last')).toContainText('Last carried by Huda Helper');
    await card(page).locator('#ibg-give').click();
    await expect(card(page).locator('#ibg-h')).toHaveText('Assign volunteer badge 0001');
    await expect(card(page).locator('#ibg-g-day')).toHaveValue(ksaToday());
    // no volunteer picked: nothing is sent
    await card(page).locator('#ibg-g-save').click();
    await expect(toastOf(page).filter({ hasText: 'Choose a volunteer' }).first()).toBeAttached(); // a success toast is spoken, not drawn
    await card(page).locator('#ibg-g-who').selectOption('c9');
    const [req] = await Promise.all([sent(page, 'staff_id_badge_assign'), card(page).locator('#ibg-g-save').click()]);
    expect(req.postDataJSON()).toEqual({ p_code: V1, p_customer: 'c9', p_day: ksaToday() });
    await expect(toastOf(page).filter({ hasText: 'Badge 0001 assigned to Omar Helper.' }).first()).toBeAttached(); // a success toast is spoken, not drawn
    await expect(card(page)).toHaveCount(0);
  });

  test('the address a phone camera opens shows the card and drops the code from the address bar', async ({ page }) => {
    await boot(page, `/?id=${A}`);
    await expect(card(page)).toBeVisible();
    await expect(card(page).locator('#ibg-h')).toHaveText('Sara Desk');
    expect(new URL(page.url()).searchParams.has('id')).toBe(false);
  });

  test('a cancelled card and an unknown code say so', async ({ page }) => {
    await boot(page, '/bookings', { 'rpc:staff_id_badge_lookup': { ...staffCard, revoked_at: '2026-12-01T11:00:00Z', valid: false } });
    await scan(page, link(A));
    await expect(card(page).locator('.ibg-flag.is-off')).toContainText('Not valid');
    await expect(card(page).locator('.ibg-flag.is-off')).toContainText('This card was cancelled.');
    await page.locator('#ibg-close').click();

    await page.route(/\/rpc\/staff_id_badge_lookup/, (r) => r.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*', 'content-type': 'application/json' }, body: JSON.stringify({ found: false }) }));
    await scan(page, link(V1));
    await expect(card(page)).toContainText('No badge has this code.');
  });

  test('an account the database refuses is told why, and no card opens', async ({ page }) => {
    await boot(page, '/bookings', { 'rpc:staff_id_badge_lookup': { __rpcError: { status: 403, code: '42501', message: 'STAFF_ONLY' } } });
    await scan(page, link(A));
    await expect(toastOf(page).filter({ hasText: 'Only staff accounts can read an ID badge.' }).first()).toBeAttached(); // a success toast is spoken, not drawn
    await expect(card(page)).toHaveCount(0);
  });

  test('a link that is not a badge is left to the other readers', async ({ page }) => {
    await boot(page, '/bookings');
    let asked = false;
    page.on('request', (r) => { if (r.url().includes('/rpc/staff_id_badge_lookup')) asked = true; });
    await scan(page, 'https://example.test/?id=short');
    await scan(page, `https://example.test/page?id=${A}`);
    await page.waitForTimeout(300);
    expect(asked).toBe(false);
    await expect(card(page)).toHaveCount(0);
  });

  test('Edit changes every detail of a card: the name, the Arabic name, the job title, the mobile, the colour', async ({ page }) => {
    await boot(page, '/team/id-badges', { 'rpc:staff_id_badge_edit': { code: A, kind: 'staff', badge_no: 1, reprint_at: '2026-12-01T13:00:00Z' } });
    const rows = rowsOf(page);
    await rows.nth(0).locator('.ibg-edit').click();
    await expect(card(page).locator('#ibg-h')).toHaveText('Edit ID badge');
    await expect(card(page).locator('#ibg-e-name')).toHaveValue('Sara Desk');
    await expect(card(page).locator('#ibg-e-name-f')).toContainText('This is also the name on their staff account.');
    await expect(card(page).locator('#ibg-e-name-ar')).toHaveValue('سارة');
    await expect(card(page).locator('#ibg-e-title')).toHaveValue('Operations');
    await expect(card(page).locator('#ibg-e-colour')).toHaveValue('green');
    await expect(card(page).locator('#ibg-e-phone')).toHaveAttribute('placeholder', '+966500000001'); // the sign-in mobile, until one is typed for the card
    await expect(card(page).locator('#ibg-e-ph-rm')).toBeHidden();
    await card(page).locator('#ibg-e-name').fill('Sara  AlDesk');
    await card(page).locator('#ibg-e-title').fill('Management');
    await card(page).locator('#ibg-e-colour').selectOption('dark');
    const [req] = await Promise.all([sent(page, 'staff_id_badge_edit'), card(page).locator('#ibg-e-save').click()]);
    // a photo nobody touched is not sent
    expect(req.postDataJSON()).toEqual({ p_code: A, p_patch: { colour: 'dark', name: 'Sara AlDesk', name_ar: 'سارة', title: 'Management', phone: '' } });
    await expect(card(page)).toHaveCount(0);

    // an empty name is refused before anything is sent
    await rows.nth(1).locator('.ibg-edit').click();
    await expect(card(page).locator('#ibg-e-phone')).toHaveValue('+966500000009');
    await card(page).locator('#ibg-e-name').fill('');
    await card(page).locator('#ibg-e-save').click();
    await expect(toastOf(page).filter({ hasText: 'Type the full name.' }).first()).toBeAttached();
    await expect(card(page)).toBeVisible();
  });

  test('Replace gives the card a new code', async ({ page }) => {
    await boot(page, '/team/id-badges', { 'rpc:staff_id_badge_replace': { code: NEW, badge_no: 1 } });
    const rows = rowsOf(page);
    await rows.nth(0).locator('.rq-more').click();
    await page.getByRole('menuitem', { name: 'Replace card' }).click();
    await expect(page.locator('#confirm-modal .confirm-box')).toContainText('stops working now');
    const [rep] = await Promise.all([sent(page, 'staff_id_badge_replace'), page.locator('#confirm-modal .chrome-dact .btn-red').click()]);
    expect(rep.postDataJSON()).toEqual({ p_code: A });
    await expect(rows.nth(0)).toHaveAttribute('data-ibg', NEW);
    await expect(rows.nth(0)).toContainText('Scans: 0');
  });

  test('Mark as printed clears the reprint mark, a volunteer card has its colour, and Remove card takes the row away', async ({ page }) => {
    await boot(page, '/team/id-badges', { 'rpc:staff_id_badge_edit': { code: P, kind: 'staff', badge_no: 2, reprint_at: null }, 'rpc:staff_id_badge_delete': { ok: true } });
    const rows = rowsOf(page);
    await rows.nth(1).locator('.rq-more').click();
    const [pr] = await Promise.all([sent(page, 'staff_id_badge_edit'), page.getByRole('menuitem', { name: 'Mark as printed' }).click()]);
    expect(pr.postDataJSON()).toEqual({ p_code: P, p_patch: { reprint: false } });
    await expect(rows.nth(1).locator('.ibg-rp')).toHaveCount(0);

    await rows.nth(2).locator('.rq-more').click();
    await page.getByRole('menuitem', { name: 'Card colour' }).click();
    await expect(card(page).locator('#ibg-e-name')).toHaveCount(0); // a numbered card has no name to edit
    await card(page).locator('#ibg-e-colour').selectOption('green');
    const [col] = await Promise.all([sent(page, 'staff_id_badge_edit'), card(page).locator('#ibg-e-save').click()]);
    expect(col.postDataJSON()).toEqual({ p_code: V1, p_patch: { colour: 'green' } });

    await rows.nth(1).locator('.rq-more').click();
    await page.getByRole('menuitem', { name: 'Remove card' }).click();
    await expect(page.locator('#confirm-modal .confirm-box')).toContainText('This cannot be undone.');
    const [del] = await Promise.all([sent(page, 'staff_id_badge_delete'), page.locator('#confirm-modal .chrome-dact .btn-red').click()]);
    expect(del.postDataJSON()).toEqual({ p_code: P });
    await expect(rows).toHaveCount(3);
    await expect(page.locator('#tab-team .ibg-list')).not.toContainText('Rex Fontelera');
  });

  test('Cancel card asks first and marks the row', async ({ page }) => {
    await boot(page, '/team/id-badges', { 'rpc:staff_id_badge_set': { code: A, title: 'Operations', revoked_at: '2026-12-01T12:00:00Z' } });
    const row = rowsOf(page).nth(0);
    await row.locator('.rq-more').click();
    await page.getByRole('menuitem', { name: 'Cancel card' }).click();
    const [req] = await Promise.all([sent(page, 'staff_id_badge_set'), page.locator('#confirm-modal .chrome-dact .btn-red').click()]);
    expect(req.postDataJSON()).toEqual({ p_code: A, p_title: 'Operations', p_revoked: true });
    await expect(row.locator('.ibg-st.is-off')).toHaveText('Cancelled');
  });

  test('a volunteer card is assigned and returned from the list', async ({ page }) => {
    await boot(page, '/team/id-badges', { 'rpc:staff_id_badge_assign': { code: V1, badge_no: 1, customer_id: 'c7', day: ksaToday() }, 'rpc:staff_id_badge_return': { ok: true, returned: 1 } });
    const rows = rowsOf(page);
    await rows.nth(2).locator('.ibg-assign').click();
    await expect(card(page).locator('#ibg-h')).toHaveText('Assign volunteer badge 0001');
    await card(page).locator('#ibg-g-who').selectOption('c7');
    const [req] = await Promise.all([sent(page, 'staff_id_badge_assign'), card(page).locator('#ibg-g-save').click()]);
    expect(req.postDataJSON()).toEqual({ p_code: V1, p_customer: 'c7', p_day: ksaToday() });
    await expect(card(page)).toHaveCount(0);

    const [back] = await Promise.all([sent(page, 'staff_id_badge_return'), rows.nth(3).locator('.ibg-back').click()]);
    expect(back.postDataJSON()).toEqual({ p_code: V2 });
    await expect(toastOf(page).filter({ hasText: 'Badge returned.' }).first()).toBeAttached(); // a success toast is spoken, not drawn
  });

  test('Add a person makes a card for a team member with no login, or for a staff login that has none', async ({ page }) => {
    await boot(page, '/team/id-badges', { 'rpc:staff_id_badge_edit': { code: NEW, kind: 'staff', badge_no: 3, reprint_at: null },
      'rpc:staff_id_badge_spare': [{ user_id: 'u5', name: 'Maad Sultan', email: 'maad@example.test', off: false }] });
    await page.locator('#ibg-add-person').click();
    await expect(card(page).locator('#ibg-h')).toHaveText('Add a person');
    await card(page).locator('#ibg-e-save').click();
    await expect(toastOf(page).filter({ hasText: 'Type the full name.' }).first()).toBeAttached();
    await card(page).locator('#ibg-e-name').fill('Yasser Altom');
    await card(page).locator('#ibg-e-title').fill('Workshop');
    const [req] = await Promise.all([sent(page, 'staff_id_badge_edit'), card(page).locator('#ibg-e-save').click()]);
    expect(req.postDataJSON()).toEqual({ p_code: null, p_patch: { colour: '', name: 'Yasser Altom', name_ar: '', title: 'Workshop', phone: '' } });
    await expect(card(page)).toHaveCount(0);

    // a staff login with no card: the card goes by the account's name, so none is typed or sent
    await page.locator('#ibg-add-person').click();
    await card(page).locator('#ibg-e-user').selectOption('u5');
    await expect(card(page).locator('#ibg-e-name-f')).toBeHidden();
    await card(page).locator('#ibg-e-title').fill('Operations');
    const [acc] = await Promise.all([sent(page, 'staff_id_badge_edit'), card(page).locator('#ibg-e-save').click()]);
    expect(acc.postDataJSON()).toEqual({ p_code: null, p_patch: { colour: '', user_id: 'u5', name_ar: '', title: 'Operations', phone: '' } });
  });

  test('a card with no login is linked to a staff or part-timer account, and a linked card is unlinked', async ({ page }) => {
    const accts = [
      { user_id: 'u7', name: 'Rex F', email: 'rex@example.test', role: 'mechanic', part_timer: true, off: false, has_card: true },
      { user_id: 'u8', name: null, email: 'new@example.test', role: 'frontdesk', part_timer: false, off: false, has_card: false },
    ];
    await boot(page, '/team/id-badges', { 'rpc:staff_id_badge_accounts': accts, 'rpc:staff_id_badge_link': { code: P, linked: true, removed: 1 } });
    const rows = rowsOf(page);
    await rows.nth(1).locator('.rq-more').click();
    await page.getByRole('menuitem', { name: 'Link to a staff account' }).click();
    await expect(card(page).locator('#ibg-h')).toHaveText('Link Rex Fontelera to a staff account');
    await expect(card(page).locator('#ibg-l-user option').nth(1)).toHaveText('Rex F · rex@example.test (Part-timer, has a card)');
    await expect(card(page).locator('#ibg-l-keep-f')).toBeHidden();
    await expect(card(page).locator('#ibg-l-has')).toBeHidden();
    // no account picked: nothing is sent
    await card(page).locator('#ibg-l-save').click();
    await expect(toastOf(page).filter({ hasText: 'Choose an account' }).first()).toBeAttached();

    // an account with a name of its own and a card of its own: which name stands is asked, and the other card's end is said
    await card(page).locator('#ibg-l-user').selectOption('u7');
    await expect(card(page).locator('#ibg-l-keep option')).toHaveText(['The card: Rex Fontelera', 'The account: Rex F']);
    await expect(card(page).locator('#ibg-l-has')).toContainText('That card will be removed');
    // an account with no name and no card: neither question
    await card(page).locator('#ibg-l-user').selectOption('u8');
    await expect(card(page).locator('#ibg-l-keep-f')).toBeHidden();
    await expect(card(page).locator('#ibg-l-has')).toBeHidden();
    await card(page).locator('#ibg-l-user').selectOption('u7');
    await card(page).locator('#ibg-l-keep').selectOption('account');
    const [req] = await Promise.all([sent(page, 'staff_id_badge_link'), card(page).locator('#ibg-l-save').click()]);
    expect(req.postDataJSON()).toEqual({ p_code: P, p_user: 'u7', p_keep: 'account' });
    await expect(card(page)).toHaveCount(0);

    // the Edit dialog of a no-login card offers the same; a card with a login does not
    await rows.nth(1).locator('.ibg-edit').click();
    await expect(card(page).locator('#ibg-e-link')).toHaveText('Link to a staff account');
    await card(page).locator('#ibg-e-link').click();
    await card(page).locator('#ibg-l-user').selectOption('u8');
    const [req2] = await Promise.all([sent(page, 'staff_id_badge_link'), card(page).locator('#ibg-l-save').click()]);
    expect(req2.postDataJSON()).toEqual({ p_code: P, p_user: 'u8', p_keep: 'card' });
    await rows.nth(0).locator('.ibg-edit').click();
    await expect(card(page).locator('#ibg-e-link')).toHaveCount(0);
    await card(page).locator('.btn-secondary', { hasText: 'Cancel' }).click();

    // a card that has a login: Unlink, after a question
    await rows.nth(0).locator('.rq-more').click();
    await expect(page.getByRole('menuitem', { name: 'Link to a staff account' })).toHaveCount(0);
    await page.getByRole('menuitem', { name: 'Unlink from the account' }).click();
    await expect(page.locator('#confirm-modal .confirm-box')).toContainText('no longer tied to their staff login');
    const [un] = await Promise.all([sent(page, 'staff_id_badge_link'), page.locator('#confirm-modal .chrome-dact .btn-red').click()]);
    expect(un.postDataJSON()).toEqual({ p_code: A, p_user: null, p_keep: null });
  });

  test('Add volunteer badges asks how many', async ({ page }) => {
    await boot(page, '/team/id-badges', { 'rpc:staff_id_badge_add': { added: 3 } });
    await page.locator('#ibg-add-vol').click();
    await expect(card(page).locator('#ibg-n')).toHaveValue('5');
    await card(page).locator('#ibg-n').fill('3');
    const [req] = await Promise.all([sent(page, 'staff_id_badge_add'), card(page).locator('#ibg-n-save').click()]);
    expect(req.postDataJSON()).toEqual({ p_count: 3 });
    await expect(toastOf(page).filter({ hasText: 'Volunteer badges added: 3' }).first()).toBeAttached(); // a success toast is spoken, not drawn
  });

  test('the QR downloads: one card, every card, and the list for the designer', async ({ page }) => {
    await boot(page, '/team/id-badges');
    const rows = rowsOf(page);
    const [one] = await Promise.all([page.waitForEvent('download'), rows.nth(0).locator('.ibg-qr').click()]);
    expect(one.suggestedFilename()).toBe('id-0001-sara-desk.svg');
    const [vol] = await Promise.all([page.waitForEvent('download'), rows.nth(2).locator('.ibg-qr').click()]);
    expect(vol.suggestedFilename()).toBe('volunteer-0001.svg');
    const [all] = await Promise.all([page.waitForEvent('download'), toolTap(page, page.locator('#tab-team'), '#ibg-all')]);
    expect(all.suggestedFilename()).toBe('id-badge-qr-codes.zip');

    await page.evaluate(`window.__copied='';Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:(t)=>{window.__copied=t;return Promise.resolve();}}})`);
    await toolTap(page, page.locator('#tab-team'), '#ibg-list');
    const txt = await page.evaluate('window.__copied') as string;
    // group | name, or a volunteer card's number | Arabic name | card colour | link; a dash for a detail not filled in
    expect(txt.split('\n')).toEqual([
      `Staff | Sara Desk | سارة | Green | ${link(A)}`,
      `Staff | Rex Fontelera | - | - | ${link(P)}`,
      `Volunteer | No. 0001 | - | - | ${link(V1)}`,
      `Volunteer | No. 0002 | - | - | ${link(V2)}`,
    ]);
  });

  test('the QR picture holds the badge address and nothing of the person', async ({ page }) => {
    await boot(page, '/team/id-badges');
    await page.evaluate('_loadQrcode()');
    const svg = await page.evaluate(`_ibgSvg(${JSON.stringify(A)},512)`) as string;
    expect(svg.startsWith('<svg')).toBe(true);
    expect(svg).not.toContain('Sara');
    expect(svg).not.toContain('<image'); // no logo over the code
    expect(await page.evaluate(`_ibgUrl(${JSON.stringify(A)})`)).toBe(link(A));
  });

  test('the Owner role reads the list and changes nothing', async ({ page }) => {
    await page.addInitScript(() => { localStorage.setItem('cq_role', 'owner'); });
    await boot(page, '/team/id-badges');
    const rows = rowsOf(page);
    await expect(rows.nth(0)).toContainText('Sara Desk');
    await expect(rows.nth(0).locator('.ibg-title-ro')).toHaveText('Operations');
    await expect(rows.nth(0).locator('.ibg-edit')).toHaveCount(0);
    await expect(rows.nth(0).locator('.rq-more')).toHaveCount(0);
    await expect(rows.nth(2).locator('.ibg-assign')).toHaveCount(0);
    await expect(page.locator('#ibg-add-person')).toHaveCount(0);
    await expect(page.locator('#ibg-add-vol')).toHaveCount(0);
    await expect(rows.nth(0).locator('.ibg-view')).toBeVisible();
  });
});
