import { test, expect, type Page } from '@playwright/test';
import { stubSupabase, unlockStaff, waitForSb } from './helpers/supabase';

// A session's water (the user, 2027-01-01: "add the amount of water bottles and cartons to each session make it
// collapsable on sessions editor and allow me to edit and add in the booking page too, number of cartons and the brand make
// it as a list every selection needs to have an image and name ... 2 cartons 1 40 pieces 330ml 1 20 pieces 500ml ... allow
// there to be presets"). The database keeps it (20270101120000): staff_water_book reads, staff_session_water_save writes.
// Here both are answered by the spec, and the save's own answer is what the page then shows.

const DAY = '2099-03-03', PAST = '2020-03-03';
const NOVA = '11111111-1111-4111-8111-111111111111', VOSS = '22222222-2222-4222-8222-222222222222', OLD = '33333333-3333-4333-8333-333333333333';
const night = (id: string) => ({ id, day: 'Tuesday', session_date: id, capacity: 20, spots: 20, status: 'open', created_at: 1, bike_slots: JSON.stringify({ _time: '21:00 - 23:00', _total: 20 }) });
type Line = { b: string; c: number; p: number; ml: number; left?: number };
const book = (rows: { s: string; lines: Line[]; note?: string | null }[] = [], can: Record<string, boolean> = { edit: true, admin: true, inv: true }) => ({
  brands: [
    { id: VOSS, name: 'VOSS', name_ar: 'فوس', image: '/assets/water/voss.webp', active: true },
    { id: NOVA, name: 'Nova', name_ar: 'نوفا', image: '/assets/water/nova.webp', active: true },
    { id: OLD, name: 'Old Spring', name_ar: null, image: null, active: false },
  ],
  presets: [{ id: 'p1', name: 'Saturday ride', lines: [{ b: NOVA, c: 1, p: 40, ml: 330 }, { b: NOVA, c: 1, p: 20, ml: 500 }] }],
  rows, stock: [{ b: VOSS, ml: 250, item: 'i1', qty: 1184 }], can,
});

async function staff(page: Page, b: ReturnType<typeof book> | null, sessions = [night(DAY)]) {
  await stubSupabase(page, { sessions, queue_entries: [], bikes: [], 'rpc:staff_water_book': b });
  await unlockStaff(page);
  const saves: { p_session: string; p_lines: Line[]; p_note: string | null }[] = [];
  await page.route(/\/rest\/v1\/rpc\/staff_session_water_save/, async (route) => {
    const sent = route.request().postDataJSON();
    saves.push(sent);
    await route.fulfill({ json: { ok: true, lines: sent.p_lines, note: sent.p_note, stock: b ? b.stock : [] }, headers: { 'access-control-allow-origin': '*' } });
  });
  await page.goto('/');
  await waitForSb(page);
  await page.waitForFunction('allSessions().length>0');
  return saves;
}
const bookings = async (page: Page, sid: string) => { await page.evaluate(`setStaffTab('queue');S.sfSession=${JSON.stringify(sid)};renderStaffQueue()`); };
const box = (page: Page) => page.locator('#confirm-modal .wtr-box');

test.describe('@staff:water the water of a session', () => {
  test('a database without it draws no Water button and no group', async ({ page }) => {
    await staff(page, null);
    await bookings(page, DAY);
    await expect(page.locator('#tab-queue .section-header')).toBeVisible();
    await expect(page.locator('.wtr-btn')).toHaveCount(0);
  });

  test('Bookings: add water from the brand list (a picture and a name each), two cartons of different sizes, and save', async ({ page }) => {
    const saves = await staff(page, book());
    await bookings(page, DAY);
    const btn = page.locator('#tab-queue .wtr-btn');
    await expect(btn).toHaveText(/Water/);
    await btn.evaluate((el) => (el as HTMLElement).click());
    await expect(box(page)).toBeVisible();
    await expect(box(page)).toHaveAttribute('aria-labelledby', 'wtr-t');
    await expect(box(page).locator('.wtr-none').first()).toHaveText('No water added yet.');
    // the list: the shown brands only, each an option with its picture and its name
    await box(page).getByRole('button', { name: 'Add water' }).click();
    const opts = box(page).getByRole('listbox').getByRole('option');
    await expect(opts).toHaveCount(2);
    await expect(opts.nth(0)).toHaveText('VOSS');
    await expect(opts.nth(0).locator('img')).toHaveAttribute('src', '/assets/water/voss.webp');
    await expect(opts.nth(1).locator('img')).toHaveAttribute('src', '/assets/water/nova.webp');
    await opts.nth(1).click();
    // one carton of 24 x 330 ml to start; made 40 pieces
    await expect(box(page).locator('.wtr-line')).toHaveCount(1);
    await expect(page.locator('#wtr-c-0')).toHaveValue('1');
    await page.locator('#wtr-p-0').fill('40');
    await expect(page.locator('#wtr-eq-0')).toHaveText('Bottles: 40 · 13.2 L');
    await expect(page.locator('#wtr-st-0')).toContainText('Not counted in Inventory');
    // a second carton of the same brand, 20 pieces of 500 ml
    await box(page).getByRole('button', { name: 'Add water' }).click();
    await box(page).getByRole('option', { name: 'Nova' }).click();
    await page.locator('#wtr-p-1').fill('20');
    await page.locator('#wtr-ml-1').fill('500');
    await expect(page.locator('#wtr-tot')).toHaveText('Cartons: 2 · Bottles: 60 · 23.2 L');
    // a date still ahead asks nothing about what came back
    await expect(page.locator('#wtr-left-0')).toHaveCount(0);
    await page.locator('#wtr-save').click();
    await expect(box(page)).toHaveCount(0);
    expect(saves).toHaveLength(1);
    expect(saves[0].p_session).toBe(DAY);
    expect(saves[0].p_lines).toEqual([{ b: NOVA, c: 1, p: 40, ml: 330 }, { b: NOVA, c: 1, p: 20, ml: 500 }]);
    await expect(page.locator('#tab-queue .wtr-btn')).toContainText('Cartons: 2 · Bottles: 60');
  });

  test('a preset lays its lines in one tap; the stepper adds a carton; a number out of range is refused at its field', async ({ page }) => {
    const saves = await staff(page, book());
    await bookings(page, DAY);
    await page.locator('#tab-queue .wtr-btn').evaluate((el) => (el as HTMLElement).click());
    await box(page).getByRole('button', { name: /Saturday ride/ }).click();
    await expect(box(page).locator('.wtr-line')).toHaveCount(2);
    await box(page).getByRole('button', { name: 'One carton more' }).first().click();
    await expect(page.locator('#wtr-c-0')).toHaveValue('2');
    await page.locator('#wtr-ml-1').fill('5');
    await page.locator('#wtr-save').click();
    await expect(box(page).getByRole('alert')).toContainText('Check the numbers');
    await expect(page.locator('#wtr-ml-1')).toHaveAttribute('aria-invalid', 'true');
    expect(saves).toHaveLength(0);
    await page.locator('#wtr-ml-1').fill('500');
    await page.locator('#wtr-save').click();
    await expect(box(page)).toHaveCount(0);
    expect(saves[0].p_lines).toEqual([{ b: NOVA, c: 2, p: 40, ml: 330 }, { b: NOVA, c: 1, p: 20, ml: 500 }]);
  });

  test('once the day has come the bottles that came back are asked, and the stock of a counted water is said', async ({ page }) => {
    const saves = await staff(page, book([{ s: PAST, lines: [{ b: VOSS, c: 2, p: 24, ml: 250 }] }]), [night(PAST)]);
    await bookings(page, PAST);
    await expect(page.locator('#tab-queue .wtr-btn')).toContainText('Cartons: 2 · Bottles: 48');
    await page.locator('#tab-queue .wtr-btn').evaluate((el) => (el as HTMLElement).click());
    await expect(page.locator('#wtr-st-0')).toHaveText('Bottles in stock: 1,184');
    await page.locator('#wtr-left-0').fill('10');
    await expect(page.locator('#wtr-eq-0')).toHaveText('Bottles: 48 · 12 L · Used: 38 · Left over: 10');
    await page.locator('#wtr-left-0').fill('49'); // more than was taken
    await page.locator('#wtr-save').click();
    await expect(page.locator('#wtr-left-0')).toHaveAttribute('aria-invalid', 'true');
    await page.locator('#wtr-left-0').fill('10');
    await page.locator('#wtr-save').click();
    await expect(box(page)).toHaveCount(0);
    expect(saves[0].p_lines).toEqual([{ b: VOSS, c: 2, p: 24, ml: 250, left: 10 }]);
  });

  test('an account that cannot edit reads the water and changes nothing', async ({ page }) => {
    await staff(page, book([{ s: DAY, lines: [{ b: NOVA, c: 3, p: 40, ml: 330 }] }], { edit: false, admin: false, inv: false }));
    await bookings(page, DAY);
    await page.locator('#tab-queue .wtr-btn').evaluate((el) => (el as HTMLElement).click());
    await expect(page.locator('#wtr-c-0')).toBeDisabled();
    await expect(page.locator('#wtr-save')).toHaveCount(0);
    await expect(box(page).getByRole('button', { name: 'Add water' })).toHaveCount(0);
  });

  test('Sessions: the new-session form and the editor each carry a folded Water group', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('cq_ns_open', 'kind')); // Water folded, as a device comes
    await staff(page, book([{ s: DAY, lines: [{ b: NOVA, c: 2, p: 40, ml: 330 }] }]));
    await page.evaluate(`setStaffTab('sessions');startEditSession(${JSON.stringify(DAY)})`);
    const tog = page.locator('#sess-edit-form #nsf-wtre-t');
    await expect(tog).toHaveAttribute('aria-expanded', 'false');
    await expect(tog).toContainText('Water');
    await expect(tog).toContainText('Cartons: 2 · Bottles: 80');
    await expect(page.locator('#nsf-wtre-b')).toBeHidden();
    await tog.click();
    await expect(tog).toHaveAttribute('aria-expanded', 'true');
    await expect(page.locator('#nsf-wtre-b .wtr-read li')).toHaveCount(1);
    await expect(page.locator('#nsf-wtre-b .wtr-read img')).toHaveAttribute('src', '/assets/water/nova.webp');
    await page.locator('#nsf-wtre-b').getByRole('button', { name: 'Edit water' }).click();
    await expect(box(page).locator('.wtr-line')).toHaveCount(1);
  });

  test('Reports > Water by session: the range\'s sessions and the brands\' sums', async ({ page }) => {
    await staff(page, book([{ s: PAST, lines: [{ b: VOSS, c: 2, p: 24, ml: 250, left: 8 }, { b: NOVA, c: 1, p: 40, ml: 330, left: 0 }] }]), [night(PAST)]);
    await page.evaluate(`S._wtrRep={from:'2020-03-01',to:'2020-03-31',rows:null,busy:false,err:false};_wtrRepPaint();_wtrRepLoad()`);
    const rep = page.locator('#confirm-modal .wtr-rep');
    await expect(rep.locator('.wtr-tbl')).toHaveCount(2);
    await expect(rep.locator('.wtr-tbl').nth(0).locator('tbody tr')).toHaveCount(2);
    await expect(rep.locator('.wtr-tbl').nth(0).locator('tfoot')).toHaveText(/Total\s*3\s*88\s*25.2\s*8\s*80/);
    await expect(rep.locator('.wtr-tbl').nth(1).locator('tbody tr')).toHaveCount(1);
  });
});
