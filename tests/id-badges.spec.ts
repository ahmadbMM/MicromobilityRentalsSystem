import { test, expect, type Page } from '@playwright/test';
import { stubSupabase, unlockStaff, waitForSb } from './helpers/supabase';

// ID badges (2026-12-01, migration 20261201150000): every staff account and active volunteer holds a card whose QR
// is only <staff address>/?id=<code>. Team > ID badges lists them (the QR files, the job title, replace, cancel);
// a scan in the desk's scanner, or the address opened by a phone's camera, shows the person to a staff account.

const A = 'abcdefgh2345', V = 'mnpqrstuvwxy', NEW = 'zzzzyyyy2222';
const link = (c: string) => `https://staff.micromobility.sa/?id=${c}`;
const list = [
  { code: A, kind: 'staff', badge_no: 1, title: 'Operations lead', revoked_at: null, issued_at: '2026-12-01T09:00:00Z', scans: 2, last_scan_at: '2026-12-01T10:00:00Z',
    holder: 'u1', name: 'Sara Desk', role: 'frontdesk', email: 'sara@example.test', phone: '+966500000001', off: false },
  { code: V, kind: 'volunteer', badge_no: 2, title: null, revoked_at: null, issued_at: '2026-12-01T09:00:00Z', scans: 0, last_scan_at: null,
    holder: 'c9', name: 'Omar Helper', role: 'volunteer', email: 'omar@example.test', phone: '+966500000002', off: false },
];
const staffCard = {
  found: true, code: A, kind: 'staff', badge_no: 1, title: 'Operations lead', issued_at: '2026-12-01T09:00:00Z', revoked_at: null, valid: true,
  who: { user_id: 'u1', name: 'Sara Desk', role: 'frontdesk', email: 'sara@example.test', phone: '+966500000001', photo: null,
    since: '2026-01-05T08:00:00Z', last_sign_in: '2026-11-30T08:00:00Z', disabled_at: null, modules_view: ['queue', 'cashier'], part_timer: true },
};
const volCard = {
  found: true, code: V, kind: 'volunteer', badge_no: 2, title: null, issued_at: '2026-12-01T09:00:00Z', revoked_at: null, valid: true,
  who: { customer_id: 'c9', name: 'Omar Helper', name_ar: 'عمر', role: 'volunteer', email: 'omar@example.test', phone: '+966500000002', whatsapp: null, photo: null,
    since: '2026-11-06T08:00:00Z', status: 'active', expires_on: null, hours: 12.5, events: 3, last_shift: '2026-11-28T15:00:00Z', skills: 'First aid', shirt: 'M', days: [5, 6],
    gender: 'male', nationality: 'Saudi Arabia', city: 'Jeddah', blood_type: 'O+', emergency_name: 'Huda Helper', emergency_phone: '+966500000003', emergency_relation: 'sibling' },
};

async function boot(page: Page, path: string, x: Record<string, unknown> = {}) {
  await stubSupabase(page, { 'rpc:staff_id_badge_list': list, 'rpc:staff_id_badge_lookup': staffCard, 'rpc:staff_operator_list': [], 'rpc:staff_team_list': [], ...x });
  await unlockStaff(page);
  await page.goto(path);
  await waitForSb(page);
}
const card = (page: Page) => page.locator('#confirm-modal .ibg-box');
const scan = (page: Page, code: string) => page.evaluate(`_onScanPayload(${JSON.stringify(code)})`);
const sent = (page: Page, fn: string) => page.waitForRequest((r) => r.url().includes(`/rpc/${fn}`) && r.method() === 'POST');

test.describe('@staff:team ID badges', () => {
  test('Team > ID badges lists the team and the volunteers, and View opens the card', async ({ page }) => {
    await boot(page, '/team/id-badges');
    const rows = page.locator('#tab-team .ibg-row');
    await expect(rows).toHaveCount(2);
    await expect(rows.nth(0)).toContainText('0001');
    await expect(rows.nth(0)).toContainText('Sara Desk');
    await expect(rows.nth(0).locator('.ibg-title')).toHaveValue('Operations lead');
    await expect(rows.nth(0)).toContainText('Scans: 2');
    await expect(rows.nth(1)).toContainText('Omar Helper');
    await expect(rows.nth(1).locator('.ibg-role')).toHaveText('Volunteer');
    await expect(page).toHaveURL(/\/team\/id-badges$/);

    const fold = page.locator('#tab-team [data-srch="ibg"] .srch-btn'); // a phone folds the search into a button
    if (await fold.isVisible()) await fold.click();
    await page.locator('#ibg-q').fill('omar');
    await expect(rows).toHaveCount(1);
    await page.locator('#ibg-q').fill('');
    await expect(rows).toHaveCount(2);

    const [req] = await Promise.all([sent(page, 'staff_id_badge_lookup'), rows.nth(0).locator('.ibg-view').click()]);
    expect(req.postDataJSON()).toEqual({ p_code: A });
    await expect(card(page)).toBeVisible();
    await expect(card(page).locator('#ibg-h')).toHaveText('Sara Desk');
    await expect(card(page).locator('.ibg-flag.is-on')).toContainText('Valid badge');
    await expect(card(page)).toContainText('Employee');
    await expect(card(page)).toContainText('Operations lead');
    await expect(card(page)).toContainText('No. 0001');
    await expect(card(page)).toContainText('sara@example.test');
    await expect(card(page)).toContainText('Part-timer');
    await expect(card(page).locator('a[href="tel:+966500000001"]')).toBeVisible();
    await page.locator('#ibg-close').click();
    await expect(card(page)).toHaveCount(0);
    await expect(rows.nth(0)).toContainText('Scans: 3'); // the look just made is counted on the row
  });

  test('a scanned badge shows the volunteer, with the account one tap away', async ({ page }) => {
    await boot(page, '/bookings', { 'rpc:staff_id_badge_lookup': volCard });
    const [req] = await Promise.all([sent(page, 'staff_id_badge_lookup'), scan(page, link(V))]);
    expect(req.postDataJSON()).toEqual({ p_code: V });
    await expect(card(page)).toBeVisible();
    await expect(card(page).locator('#ibg-h')).toHaveText('Omar Helper');
    await expect(card(page).locator('.ibg-chip.is-kind')).toHaveText('Volunteer');
    await expect(card(page)).toContainText('12.5');
    await expect(card(page)).toContainText('First aid');
    await expect(card(page)).toContainText('Huda Helper');
    await expect(card(page)).toContainText('Saudi Arabia');
    await expect(card(page).locator('#ibg-acct')).toBeVisible();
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
    await scan(page, link(V));
    await expect(card(page)).toContainText('No badge has this code.');
  });

  test('an account the database refuses is told why, and no card opens', async ({ page }) => {
    await boot(page, '/bookings', { 'rpc:staff_id_badge_lookup': { __rpcError: { status: 403, code: '42501', message: 'STAFF_ONLY' } } });
    await scan(page, link(A));
    await expect(page.locator('#toast, .toast').first()).toContainText('Only staff accounts can read an ID badge.');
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

  test('the job title is saved, and Replace gives the card a new code', async ({ page }) => {
    await boot(page, '/team/id-badges', { 'rpc:staff_id_badge_set': { code: V, title: 'Ride marshal', revoked_at: null }, 'rpc:staff_id_badge_replace': { code: NEW, badge_no: 1 } });
    const rows = page.locator('#tab-team .ibg-row');
    const t2 = rows.nth(1).locator('.ibg-title');
    await t2.fill('Ride marshal');
    const [set] = await Promise.all([sent(page, 'staff_id_badge_set'), t2.blur()]);
    expect(set.postDataJSON()).toEqual({ p_code: V, p_title: 'Ride marshal', p_revoked: false });

    await rows.nth(0).locator('.rq-more').click();
    await page.getByRole('menuitem', { name: 'Replace card' }).click();
    await expect(page.locator('#confirm-modal .confirm-box')).toContainText('stops working now');
    const [rep] = await Promise.all([sent(page, 'staff_id_badge_replace'), page.locator('#confirm-modal .chrome-dact .btn-red').click()]);
    expect(rep.postDataJSON()).toEqual({ p_code: A });
    await expect(rows.nth(0)).toHaveAttribute('data-ibg', NEW);
    await expect(rows.nth(0)).toContainText('Scans: 0');
  });

  test('Cancel card asks first and marks the row', async ({ page }) => {
    await boot(page, '/team/id-badges', { 'rpc:staff_id_badge_set': { code: A, title: 'Operations lead', revoked_at: '2026-12-01T12:00:00Z' } });
    const row = page.locator('#tab-team .ibg-row').nth(0);
    await row.locator('.rq-more').click();
    await page.getByRole('menuitem', { name: 'Cancel card' }).click();
    const [req] = await Promise.all([sent(page, 'staff_id_badge_set'), page.locator('#confirm-modal .chrome-dact .btn-red').click()]);
    expect(req.postDataJSON()).toEqual({ p_code: A, p_title: 'Operations lead', p_revoked: true });
    await expect(row.locator('.ibg-st.is-off')).toHaveText('Cancelled');
  });

  test('the QR downloads: one card, every card, and the list for the designer', async ({ page }) => {
    await boot(page, '/team/id-badges');
    const rows = page.locator('#tab-team .ibg-row');
    const [one] = await Promise.all([page.waitForEvent('download'), rows.nth(0).locator('.ibg-qr').click()]);
    expect(one.suggestedFilename()).toBe('id-0001-sara-desk.svg');
    const [all] = await Promise.all([page.waitForEvent('download'), page.locator('#ibg-all').click()]);
    expect(all.suggestedFilename()).toBe('id-badge-qr-codes.zip');

    await page.evaluate(`window.__copied='';Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:(t)=>{window.__copied=t;return Promise.resolve();}}})`);
    await page.locator('#ibg-list').click();
    const txt = await page.evaluate('window.__copied') as string;
    expect(txt.split('\n')).toEqual([
      `0001 | Sara Desk | Operations lead | Employee | ${link(A)}`,
      `0002 | Omar Helper | Volunteer | Volunteer | ${link(V)}`,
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
    const row = page.locator('#tab-team .ibg-row').nth(0);
    await expect(row).toContainText('Sara Desk');
    await expect(row.locator('.ibg-title')).toHaveCount(0);
    await expect(row.locator('.rq-more')).toHaveCount(0);
    await expect(row.locator('.ibg-view')).toBeVisible();
  });
});
