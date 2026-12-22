import { test, expect } from '@playwright/test';
import { stubSupabase, unlockStaff, waitForSb } from './helpers/supabase';

// Every bike's name is Automatic (the code) or a person's name, picked on the form (the user,
// 2026-12-22: "give me an option to add a person's name or automatic generation on all bikes ...
// i don't want road carbon bikes to only contain names"). A Road Carbon bike is no longer forced
// to take a person's name.

const sessions = [{ id: '2099-01-09', day: 'Friday', session_date: '2099-01-09', capacity: 12, status: 'open', created_at: 1 }];
const bikes = [
  { id: 'b1', name: 'Malik', type: 'Road', size: 'M', status: 'available', bike_number: 5, frame_type: 'Carbon', colors: ['#ffffff'] },
  { id: 'b2', name: 'H-AL-0006-L', type: 'Hybrid', size: 'L', status: 'available', bike_number: 6, frame_type: 'Aluminum', colors: ['#ffffff'] },
];
async function boot(page: import('@playwright/test').Page) {
  await stubSupabase(page, { sessions, queue_entries: [], bikes: JSON.parse(JSON.stringify(bikes)), staff_options: [] });
  const writes: { method: string; body: Record<string, unknown> }[] = [];
  page.on('request', r => {
    if (/\/rest\/v1\/bikes/.test(r.url()) && (r.method() === 'POST' || r.method() === 'PATCH')) writes.push({ method: r.method(), body: JSON.parse(r.postData() || '{}') });
  });
  await unlockStaff(page);
  await page.goto('/');
  await waitForSb(page);
  await page.evaluate(`setStaffTab('inventory');S.invSection='bikes';renderInventory()`);
  return writes;
}
const pickRoadCarbon = async (page: import('@playwright/test').Page) => {
  await page.evaluate(`toggleAddBike()`);
  await page.locator('#bk-add-form .toggle-group button', { hasText: 'Road' }).first().click();
  await page.selectOption('#bk-frame', 'Carbon');
};

test.describe('@staff:fleet bike name: Automatic or a person', () => {
  test('a new Road Carbon bike is Automatic by default and saves its code', async ({ page }) => {
    const writes = await boot(page);
    await pickRoadCarbon(page);
    await expect(page.locator('.flt-namemode button[aria-pressed="true"]')).toHaveText('Automatic');
    await expect(page.locator('#bk-name')).toHaveValue('R-C-0007-M');
    await expect(page.locator('#bk-name')).toHaveAttribute('readonly', '');
    await page.evaluate(`addBike()`);
    await expect.poll(() => writes.find(w => w.method === 'POST')?.body.name).toBe('R-C-0007-M');
  });

  test("Person's name: required, refused when another bike has it, saved as typed", async ({ page }) => {
    const writes = await boot(page);
    await page.evaluate(`toggleAddBike()`);
    await page.locator('#bk-add-form .toggle-group button', { hasText: 'Hybrid' }).first().click();
    await page.selectOption('#bk-frame', 'Aluminum');
    await page.locator('.flt-namemode button', { hasText: 'Person’s name' }).click();
    await expect(page.locator('#bk-name')).toHaveValue('');
    await expect(page.locator('#bk-name')).not.toHaveAttribute('readonly', '');
    await page.selectOption('#bk-size', 'S');                 // a person's name does not follow the size
    await expect(page.locator('#bk-name')).toHaveValue('');
    await page.evaluate(`addBike()`);
    await expect(page.locator('body')).toContainText('Type the person this bike is named after.');
    await page.locator('#bk-name').fill('malik');
    await page.evaluate(`addBike()`);
    await expect(page.locator('body')).toContainText('Another bike is already called malik.');
    await page.locator('#bk-name').fill('Salem');
    await page.evaluate(`addBike()`);
    await expect.poll(() => writes.find(w => w.method === 'POST')?.body.name).toBe('Salem');
  });

  test("editing a person-named Road Carbon bike opens on Person's name and can switch to Automatic", async ({ page }) => {
    const writes = await boot(page);
    await page.evaluate(`startEdit('b1')`);
    await expect(page.locator('.flt-namemode button[aria-pressed="true"]')).toHaveText('Person’s name');
    await expect(page.locator('#bk-name')).toHaveValue('Malik');
    await page.locator('.flt-namemode button', { hasText: 'Automatic' }).click();
    await expect(page.locator('#bk-name')).toHaveValue('R-C-0005-M');
    await page.evaluate(`saveBikeEdit()`);
    await expect.poll(() => writes.find(w => w.method === 'PATCH' && 'name' in w.body)?.body.name).toBe('R-C-0005-M');
  });

  test('editing a coded bike opens on Automatic; a clone of a person-named bike starts Automatic', async ({ page }) => {
    await boot(page);
    await page.evaluate(`startEdit('b2')`);
    await expect(page.locator('.flt-namemode button[aria-pressed="true"]')).toHaveText('Automatic');
    await page.evaluate(`cancelBikeForm();startClone('b1')`);
    await expect(page.locator('.flt-namemode button[aria-pressed="true"]')).toHaveText('Automatic');
    await expect(page.locator('#bk-name')).toHaveValue('R-C-0007-M');
  });
  test("the check-in quick Add bike offers the same choice: Automatic code or a person's name", async ({ page }) => {
    const writes = await boot(page);
    await page.evaluate(`S.modalAddBikeType='Road';S.modalAddBikeFrame='Carbon';S.modalAddBikeNumber='20'`);
    await page.evaluate(`modalQuickAddBike()`).catch(() => {});
    await expect.poll(() => writes.find(w => w.method === 'POST' && w.body.bike_number === 20)?.body.name).toBe('R-C-0020-M');
    await page.evaluate(`S.modalAddBikeType='Road';S.modalAddBikeFrame='Carbon';S.modalAddBikeNumber='21';_bkModalNameModeSet('person');S.modalAddBikeName='Ahmad'`).catch(() => {});
    await page.evaluate(`modalQuickAddBike()`).catch(() => {});
    await expect.poll(() => writes.find(w => w.method === 'POST' && w.body.bike_number === 21)?.body.name).toBe('Ahmad');
  });
});
