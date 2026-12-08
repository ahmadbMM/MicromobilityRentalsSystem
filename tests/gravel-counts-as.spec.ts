import { test, expect } from '@playwright/test';
import { stubSupabase, unlockStaff, waitForSb } from './helpers/supabase';

// A Gravel bike can be counted as a Road or a Hybrid bike (bikes.counts_as, 20261208200000; the user, 2026-12-08):
// the choice shows on the bike form for Gravel only, is saved with the bike, and the bike then adds to that type's
// amounts in Inventory > Bikes and is offered to riders booked on that type.
const bike = (id: string, n: number, type: string, extra: Record<string, unknown> = {}) => ({
  id, name: `${type} ${n}`, size: 'M', type, status: 'available', colors: ['#03ff89'], color_names: [''],
  frame_type: 'Aluminum', bike_number: n, ...extra,
});
const FLEET = [
  bike('h1', 1, 'Hybrid'),
  bike('h2', 2, 'Hybrid'),
  bike('g1', 3, 'Gravel', { counts_as: 'Hybrid' }),
  bike('g2', 4, 'Gravel'),
];
const openBikes = `setStaffTab('inventory');S.invSection='bikes';renderInventory();renderBikes()`;

function recordBikeWrites(page: import('@playwright/test').Page) {
  const writes: { method: string; body: Record<string, unknown> }[] = [];
  page.on('request', (r) => {
    if (['PATCH', 'POST'].includes(r.method()) && /\/rest\/v1\/bikes/.test(r.url())) {
      try { writes.push({ method: r.method(), body: JSON.parse(r.postData() || '{}') }); } catch { /* not json */ }
    }
  });
  return writes;
}

test('a Gravel bike counted as Hybrid adds to the Hybrid amounts', async ({ page }) => {
  await stubSupabase(page, { bikes: FLEET });
  await unlockStaff(page);
  await page.goto('/');
  await waitForSb(page);
  await page.evaluate(openBikes);
  const hybrid = page.locator('.flt-sec', { has: page.locator('.flt-secname', { hasText: /^Hybrid$/ }) });
  await expect(hybrid.locator('.flt-secsub')).toContainText('3 bikes');
  await expect(hybrid.locator('.flt-secsub')).toContainText('incl. 1 gravel');
  const gravel = page.locator('.flt-sec', { has: page.locator('.flt-secname', { hasText: /^Gravel$/ }) });
  await expect(gravel.locator('.flt-secsub')).toContainText('2 bikes');
  await expect(gravel.locator('.flt-secsub')).toContainText('1 counted as Hybrid');
  expect(await page.evaluate(`_wlAvail('Hybrid')`)).toBe(3);
  expect(await page.evaluate(`_wlAvail('Road')`)).toBe(0);
});

test('the Count as choice shows for Gravel only and is saved on edit', async ({ page }) => {
  await stubSupabase(page, { bikes: FLEET });
  const writes = recordBikeWrites(page);
  await unlockStaff(page);
  await page.goto('/');
  await waitForSb(page);
  await page.evaluate(`${openBikes};startEdit('h1');renderBikes()`);
  await expect(page.getByText('Count in inventory as')).toHaveCount(0);

  await page.evaluate(`_resetBikeForm();startEdit('g2');renderBikes()`);
  const group = page.getByRole('group', { name: 'Count in inventory as' });
  await expect(group.getByRole('button', { name: 'Gravel only' })).toHaveAttribute('aria-pressed', 'true');
  await group.getByRole('button', { name: 'Road' }).click();
  await expect(page.getByRole('group', { name: 'Count in inventory as' }).getByRole('button', { name: 'Road' })).toHaveAttribute('aria-pressed', 'true');
  await page.evaluate(`saveBikeEdit()`);
  await expect.poll(() => writes.find((w) => w.method === 'PATCH' && 'counts_as' in w.body)?.body.counts_as).toBe('Road');
});

test('a bike moved off Gravel saves no Count as', async ({ page }) => {
  await stubSupabase(page, { bikes: FLEET });
  const writes = recordBikeWrites(page);
  await unlockStaff(page);
  await page.goto('/');
  await waitForSb(page);
  await page.evaluate(`${openBikes};startEdit('g1');S.addBikeType='Road';renderBikes()`);
  await expect(page.getByText('Count in inventory as')).toHaveCount(0);
  await page.evaluate(`saveBikeEdit()`);
  await expect.poll(() => writes.find((w) => w.method === 'PATCH' && 'counts_as' in w.body)?.body).toMatchObject({ type: 'Road', counts_as: null });
});
