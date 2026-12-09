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

// A session's picked fleet counts a counted Gravel bike once, as the type it counts as (_bkSlotType; the database's
// _type_places reads coalesce(counts_as, type), 20261209090000).
test('a picked session counts a counted Gravel bike as Hybrid, not Gravel', async ({ page }) => {
  await stubSupabase(page, { bikes: FLEET });
  await unlockStaff(page);
  await page.goto('/');
  await waitForSb(page);
  const r = await page.evaluate(`(()=>{const s={id:'s1',bike_slots:JSON.stringify({_bikes:['h1','g1','g2']})};
    return [_n6rTypePlaces(s,'Hybrid'),_n6rTypePlaces(s,'Gravel'),_bkSlotType(bikeById('g1')),_bkSlotType(bikeById('g2'))];})()`);
  expect(r).toEqual([2, 1, 'Hybrid', 'Gravel']);
});

test('the CSV import reads counts_as, and refuses it off Gravel', async ({ page }) => {
  await stubSupabase(page, { bikes: FLEET });
  await unlockStaff(page);
  await page.goto('/');
  await waitForSb(page);
  await page.evaluate(openBikes);
  const csv = 'number,type,counts_as,size\n10,Gravel,hybrid,M\n11,Gravel,,M\n12,Road,Hybrid,M\n13,Gravel,Mountain,M';
  type CsvRow = { bike: { counts_as: string | null }; errs: string[] };
  const rows = await page.evaluate(
    (c) => (window as unknown as { _bkCsvRows: (t: string) => { rows: CsvRow[] } })._bkCsvRows(c).rows.map((r) => [r.bike.counts_as, r.errs]),
    csv,
  );
  expect(rows).toEqual([
    ['Hybrid', []],
    [null, []],
    [null, ['bkImportErrCounts']],
    [null, ['bkImportErrCounts']],
  ]);
});

test('the check-in quick Add bike sends Count as for Gravel only', async ({ page }) => {
  await stubSupabase(page, { bikes: FLEET });
  const writes = recordBikeWrites(page);
  await unlockStaff(page);
  await page.goto('/');
  await waitForSb(page);
  await page.evaluate(`S.modalAddBikeType='Gravel';S.modalAddBikeFrame='Aluminum';S.modalAddBikeNumber='20';_bkmCountsSet('Road')`).catch(() => {});
  await page.evaluate(`modalQuickAddBike()`).catch(() => {});
  await expect.poll(() => writes.find((w) => w.method === 'POST' && w.body.bike_number === 20)?.body.counts_as).toBe('Road');
  await page.evaluate(`S.modalAddBikeType='Road';S.modalAddBikeFrame='Aluminum';S.modalAddBikeNumber='21';S.modalAddBikeCounts='Hybrid'`);
  await page.evaluate(`modalQuickAddBike()`).catch(() => {});
  await expect.poll(() => writes.find((w) => w.method === 'POST' && w.body.bike_number === 21)?.body).toMatchObject({ type: 'Road', counts_as: null });
});

// A counted Gravel bike is priced as the type it counts as (bug hunt 2026-12-09): priceForBike gave it the 57.5 default.
test('a counted Gravel bike is priced as its counted type', async ({ page }) => {
  await stubSupabase(page, { bikes: [...FLEET, bike('g3', 5, 'Gravel', { counts_as: 'Road' })] });
  await unlockStaff(page);
  await page.goto('/');
  await waitForSb(page);
  const r = await page.evaluate(`[priceForBike(bikeById('g3'))===priceForType('Road'),priceForBike(bikeById('g1'))===priceForType('Hybrid')]`);
  expect(r).toEqual([true, true]);
});
