import { test, expect } from '@playwright/test';
import { stubSupabase, unlockStaff, waitForSb } from './helpers/supabase';

// @staff:bikes A Road Carbon bike (Road category, carbon frame) is named after a person, not given
// a code (the user, 2026-12-20). It has no automatic name, needs one typed, and two bikes in the
// fleet never share one. Every other bike keeps its code.

const CARBON = {
  id: 'c1', name: 'Faisal', size: 'M', type: 'Road', status: 'available', colors: ['#03ff89'], color_names: [''],
  frame_type: 'Carbon', bike_number: 3, in_service_date: '2026-12-01',
};
const ALU = { ...CARBON, id: 'a1', name: 'H-AL-0004-M', type: 'Hybrid', frame_type: 'Aluminum', bike_number: 4 };
type P = import('@playwright/test').Page;

async function boot(page: P) {
  await stubSupabase(page, { bikes: [CARBON, ALU] });
  const posts: Record<string, unknown>[] = [];
  await page.route(/\/rest\/v1\/bikes/, async (route) => {
    const req = route.request();
    if (req.method() === 'POST') { try { const b = req.postDataJSON(); posts.push(Array.isArray(b) ? b[0] : b); } catch { /* no body */ } }
    return route.fallback();
  });
  await unlockStaff(page);
  await page.goto('/');
  await waitForSb(page);
  await page.evaluate(`setStaffTab('inventory');S.invSection='bikes';renderInventory();renderBikes()`);
  return posts;
}

test.describe('@staff:bikes Road Carbon bikes carry a person\'s name', () => {
  test('no code is made for one, and every other bike keeps its code', async ({ page }) => {
    await boot(page);
    expect(await page.evaluate(`genBikeName('Road','Carbon',12,'M')`)).toBe('');
    expect(await page.evaluate(`genBikeName('Road','Aluminum',12,'M')`)).toBe('R-AL-0012-M');
    expect(await page.evaluate(`genBikeName('Hybrid','Carbon',12,'M')`)).toBe('H-C-0012-M');
  });

  test('a clone asks for a name, refuses one already in the fleet, and saves the one typed', async ({ page }) => {
    const posts = await boot(page);
    await page.evaluate(`startClone('c1')`);
    await expect(page.locator('#bk-name')).toHaveValue('');
    await expect(page.locator('#bk-name-auto')).toBeHidden();
    await page.evaluate(`addBike()`);
    await page.waitForTimeout(200);
    expect(posts).toHaveLength(0);
    await page.fill('#bk-name', 'faisal');
    await page.evaluate(`addBike()`);
    await page.waitForTimeout(200);
    expect(posts).toHaveLength(0);
    await page.fill('#bk-name', 'Noura');
    await page.evaluate(`addBike()`);
    await expect.poll(() => posts.length).toBe(1);
    expect(posts[0].name).toBe('Noura');
  });

  test('switching the frame to carbon swaps the code for an empty name box', async ({ page }) => {
    await boot(page);
    await page.evaluate(`startClone('a1')`);
    await page.evaluate(`S.addBikeType='Road';renderBikes()`);
    await expect(page.locator('#bk-name')).toHaveValue(/^R-AL-/);
    await page.selectOption('#bk-frame', 'Carbon');
    await expect(page.locator('#bk-name')).toHaveValue('');
    await expect(page.locator('#bk-name-auto')).toBeHidden();
  });
});
