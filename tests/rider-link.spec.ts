import { test, expect, type Page } from '@playwright/test';
import { stubSupabase, unlockStaff, waitForSb } from './helpers/supabase';

// Settings > My rider account (2026-12-13): a staff account links the rider account it books with, proving it with that
// account's own sign-in (staff_link_rider runs customer_login, its throttle and lock); volunteering hours the team gives a
// JCC Volunteer land on it. Unlink asks first.

const cors = { 'access-control-allow-origin': '*', 'content-type': 'application/json' };
async function rpcSequence(page: Page, name: string, answers: unknown[]) {
  const calls: unknown[] = [];let i = 0;
  await page.route(`**/rest/v1/rpc/${name}*`, async route => {
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 200, headers: { ...cors, 'access-control-allow-headers': '*' }, body: '' });
    calls.push(route.request().postDataJSON());
    const a = answers[Math.min(i++, answers.length - 1)];
    await route.fulfill({ status: 200, headers: cors, body: JSON.stringify(a) });
  });
  return calls;
}
async function boot(page: Page, x: Record<string, unknown> = {}) {
  await stubSupabase(page, { sessions: [], queue_entries: [], bikes: [], 'rpc:staff_operator_list': [], ...x });
  await unlockStaff(page);
  await page.goto('/');
  await waitForSb(page);
}
const box = (page: Page) => page.locator('#tab-settings #jv-my-box');

test.describe('@staff:settings my rider account', () => {
  test('not linked: a wrong sign-in is refused, a taken account says so, the right one links', async ({ page }) => {
    await boot(page);
    const mine = await rpcSequence(page, 'staff_my_rider', [null, { id: 'c1', name: 'Sara Rider', hours: 4.5 }]);
    const link = await rpcSequence(page, 'staff_link_rider', [{ ok: false, error: 'BAD_LOGIN' }, { ok: false, error: 'RIDER_TAKEN' }, { ok: true, id: 'c1', name: 'Sara Rider' }]);
    await page.evaluate(`setStaffTab('settings')`);
    await expect(box(page)).toContainText('No rider account is linked yet');
    await page.locator('#jv-link').click();
    await expect(page.locator('#jv-id')).toBeFocused(); // nothing typed: nothing sent
    expect(link).toHaveLength(0);
    await page.locator('#jv-id').fill('sara@example.com');
    await page.locator('#jv-pwd').fill('wrong');
    await page.locator('#jv-link').click();
    await expect(page.locator('#jv-err')).toHaveText('That email or mobile and password do not match a rider account.');
    await expect(page.locator('#jv-pwd')).toHaveValue('');
    await page.locator('#jv-pwd').fill('right1');
    await page.locator('#jv-link').click();
    await expect(page.locator('#jv-err')).toHaveText('That rider account is already linked to another staff account.');
    await page.locator('#jv-pwd').fill('right1');
    await page.locator('#jv-link').click();
    await expect(box(page)).toContainText('Sara Rider');
    await expect(box(page)).toContainText('Volunteering hours: 4.5 h');
    expect(link[2]).toEqual({ p_identifier: 'sara@example.com', p_pwd: 'right1' });
    expect(mine.length).toBeGreaterThanOrEqual(2);
  });

  test('linked: Unlink asks first, then the form comes back', async ({ page }) => {
    await boot(page);
    await rpcSequence(page, 'staff_my_rider', [{ id: 'c1', name: 'Sara Rider', hours: 2 }]);
    const un = await rpcSequence(page, 'staff_unlink_rider', [true]);
    await page.evaluate(`setStaffTab('settings')`);
    await expect(box(page)).toContainText('Sara Rider');
    await page.locator('#jv-unlink').click();
    await page.locator('#confirm-modal').getByRole('button', { name: 'Unlink' }).click();
    await expect(box(page)).toContainText('No rider account is linked yet');
    expect(un).toHaveLength(1);
  });
});
