import { test, expect, type Page } from '@playwright/test';
import { stubSupabase, unlockStaff, waitForSb } from './helpers/supabase';

// Bookings round bkx (2026-12-08), builder "states": the selection's actions beside the filter row (not in its place),
// a ticked row's edge, "No riders yet" against "No riders match", Offline in the header's own Live spot (no banner over
// the top bar), the bike picker's confirm at the foot and its phone list, the walk-in's Accounts list after two
// characters, and party numbers read first to last in Arabic.

const NOW = Date.parse('2026-09-24T17:30:00Z'); // Thursday 24 September 2026, 20:30 in Riyadh
const TODAY = '2026-09-24', NEXT = '2026-09-26';
const SHOTS = process.env.BKX_SHOTS || '';
const DOW = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const dayOf = (d: string) => DOW[new Date(d + 'T12:00:00Z').getUTCDay()];
const sess = (d: string) => ({ id: d, day: dayOf(d), session_date: d, capacity: 40, status: 'open', location: 'JCC', bike_slots: JSON.stringify({ _time: '21:00 - 23:00', _total: 40 }), created_at: '2026-09-01T00:00:00Z' });
const q = (id: string, n: number, o: Record<string, unknown> = {}) => ({
  id, session_id: TODAY, session_day: dayOf(TODAY), session_date: TODAY, queue_num: n, name: 'Rider ' + n, status: 'waiting', paid: false,
  price: 80, type_preference: 'Hybrid', size: 'M', height: 172, phone: '05500000' + String(n).padStart(2, '0'), registered_at: '2026-09-15T10:00:00Z', ...o,
});
const queue_entries = [
  q('w1', 1, { name: 'Wafa Waiting' }), q('w2', 2, { paid: true }), q('w3', 3),
  q('p1', 4, { name: 'Party One', customer_id: 'c9', phone: '0551234500' }), q('p2', 5, { name: 'Party Two', customer_id: 'c9', phone: '0551234500' }), q('p3', 6, { name: 'Party Three', customer_id: 'c9', phone: '0551234500' }),
  q('a1', 7, { name: 'Adel Active', status: 'active', paid: true, checked_in_at: '2026-09-24T17:00:00Z', assigned_bike_id: 'b1' }),
  q('d1', 8, { name: 'Dina Done', status: 'done', paid: true }),
  q('n1', 9, { name: 'Nasser Noshow', status: 'noshow' }),
];
const bike = (i: number, o: Record<string, unknown> = {}) => ({ id: 'b' + i, name: 'Hybrid ' + i, bike_number: i, type: 'Hybrid', size: ['S', 'M', 'L'][i % 3], status: 'available', brand: 'Alvas', model: 'Strom M50', colors: ['#111111'], color_names: ['Black'], ...o });
const bikes = [bike(1, { status: 'in-use' }), bike(2), bike(3), bike(4), bike(5), bike(6)];
const customers = [
  { id: 'c1', name: 'Amal Member', phone: '+966500000001', height: 165, type_preference: 'Hybrid', created_at: '2025-01-10T09:00:00Z' },
  { id: 'c2', name: 'Bader Lapsed', phone: '+966500000002', height: 180, created_at: '2025-01-11T09:00:00Z' },
];

async function open(page: Page, width = 1280, height = 900) {
  await page.setViewportSize({ width, height });
  await page.clock.setFixedTime(NOW);
  await stubSupabase(page, { sessions: [sess(TODAY), sess(NEXT)], queue_entries, customers, cashier_sales: [], bikes, tags: [], customer_tags: [] });
  await unlockStaff(page);
  await page.goto('/');
  await waitForSb(page);
  await page.locator('#snav-burger, #staff-tab-nav, #staff-tabbar').filter({ visible: true }).first().waitFor();
}
async function bookings(page: Page, sid = TODAY) {
  await page.evaluate(`setStaffTab('queue');S.queueView='bookings';S.sfSession='${sid}';S._sfPicked=true;S.sfStatus='all';S.sfSearch='';S.sfSelected=[];renderStaffQueue()`);
  if (sid === TODAY) await expect(page.locator('#q-results [data-id="w1"]').first()).toBeVisible();
}
const shot = async (page: Page, name: string) => { if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png` }); };
const tick = (page: Page, id: string) => page.locator(`#q-results input.rq-chki[data-sel="${id}"]`).first().check();

test.describe('@staff:bookings bkx states', () => {
  test('19: ticked rows keep search, Scan and Filters; the actions are one line and the rows wear an edge', async ({ page }) => {
    await open(page);
    await bookings(page);
    await tick(page, 'w1');
    await tick(page, 'w2');
    const bar = page.locator('#tab-queue > #q-bulk');
    await expect(bar.locator('.rq-bulkn')).toHaveText('2 selected');
    await expect(page.locator('#tab-queue .filter-bar #sf-search-input')).toBeVisible();
    await expect(page.locator('#tab-queue .filter-bar .scan-inline')).toBeVisible();
    await expect(page.locator('#tab-queue .filter-bar').getByRole('button', { name: /Filters/ })).toBeVisible();
    await expect(bar.locator('#bulk-noshow')).toBeVisible();
    await expect(bar.locator('.rq-bulkmb')).toBeHidden(); // a laptop shows every action
    expect((await bar.boundingBox())!.height).toBeLessThan(90); // the actions on one line; what is still to pay may take a second
    await expect(page.locator('#q-results tr.rq-seld')).toHaveCount(2);
    expect(await page.locator('#q-results tr[data-id="w1"] td').nth(1).evaluate((e) => getComputedStyle(e).boxShadow)).not.toBe('none');
    // a search while rows are ticked keeps the selection
    await page.locator('#sf-search-input').fill('Wafa');
    await expect(page.locator('#q-results [data-id="w2"]')).toHaveCount(0);
    await expect(page.locator('#q-results tr.rq-seld')).toHaveCount(1);
    await page.locator('#sf-search-input').fill('');
    await expect(page.locator('#q-results tr.rq-seld')).toHaveCount(2);
    await shot(page, 'd-en-sel');
    await page.evaluate(`_setStaffTheme('dark')`); await shot(page, 'd-en-sel-dark');
    await page.evaluate(`_setStaffTheme('light')`);
    await bar.getByRole('button', { name: 'Clear' }).click();
    await expect(page.locator('#q-bulk')).toHaveCount(0);
    await expect(page.locator('#q-results .rq-seld')).toHaveCount(0);
  });

  test('19: on a phone the selection is one line; the rows button unfolds the rest', async ({ page }) => {
    await open(page, 390, 844);
    await bookings(page);
    await tick(page, 'w1');
    await tick(page, 'w3');
    const bar = page.locator('#tab-queue > #q-bulk');
    await expect(bar).toBeVisible();
    const note = await bar.locator('.rsc-bknote').boundingBox(); // the line under the actions (the sc round: who is held, who still owes)
    expect((await bar.boundingBox())!.height - (note ? note.height + 6 : 0)).toBeLessThan(64);
    await expect(page.locator('#sf-search-input')).toBeVisible();
    await expect(bar.getByRole('button', { name: 'Check in' })).toBeVisible();
    await expect(bar.locator('#bulk-noshow')).toBeHidden();
    await expect(page.locator('#q-results .q-card.rq-seld')).toHaveCount(2);
    await shot(page, 'p-en-sel');
    await bar.locator('.rq-bulkmb').click();
    await expect(page.locator('#q-bulk #bulk-noshow')).toBeVisible();
    await expect(page.locator('#q-bulk .rq-bulkmb')).toHaveAttribute('aria-expanded', 'true');
    await shot(page, 'p-en-sel-more');
    await page.evaluate(`_setStaffTheme('booth')`); await shot(page, 'p-en-sel-booth');
    await page.evaluate(`_setStaffTheme('light')`);
  });

  test('21: an empty session says No riders yet with Walk-in; a search that hides everybody offers to clear it', async ({ page }) => {
    await open(page);
    await bookings(page, NEXT);
    const none = page.locator('#q-results .rq-enone');
    await expect(none).toContainText('No riders yet');
    await expect(none).not.toContainText('match');
    await shot(page, 'd-en-empty');
    await none.getByRole('button', { name: /Walk-in/ }).click();
    await expect(page.locator('#walkin-modal #wi-name')).toBeVisible();
    await page.evaluate(`closeWalkinModal()`);
    await bookings(page);
    await page.locator('#sf-search-input').fill('zzzz nobody');
    const miss = page.locator('#q-results .rq-emiss');
    await expect(miss).toContainText('No riders match');
    await shot(page, 'd-en-nomatch');
    await miss.getByRole('button', { name: 'Clear search' }).click();
    await expect(page.locator('#q-results [data-id="w1"]').first()).toBeVisible();
    await expect(page.locator('#sf-search-input')).toHaveValue('');
    // filters alone
    await page.evaluate(`S.sfSize='XS';renderStaffQueue()`);
    await expect(miss).toContainText('No riders match');
    await miss.getByRole('button', { name: 'Clear filters' }).click();
    await expect(page.locator('#q-results [data-id="w1"]').first()).toBeVisible();
  });

  test('21: offline, the header says Offline in its Live spot and no banner covers the top bar', async ({ page }) => {
    await open(page, 390, 844);
    await bookings(page);
    await page.evaluate(`Object.defineProperty(navigator,'onLine',{value:false,configurable:true});_updateConnUI()`);
    const lbl = page.locator('#tab-queue #staff-refresh-label');
    await expect(lbl).toContainText('Offline');
    await expect(page.locator('#tab-queue .rq-livew')).toBeHidden();
    await expect(page.locator('#conn-banner')).toBeHidden(); // still in the page for its wording, never over the top bar
    await shot(page, 'p-en-offline');
    // another staff section keeps the line, under the top bar
    await page.evaluate(`setStaffTab('sessions');_updateConnUI()`);
    const b = page.locator('#conn-banner');
    await expect(b).toBeVisible();
    const top = await page.evaluate(`(()=>{const h=document.querySelector('.staff-topbar,#staff-topbar,header');return document.getElementById('conn-banner').getBoundingClientRect().top;})()`);
    expect(top as number).toBeGreaterThanOrEqual(40);
    await shot(page, 'p-en-offline-other');
    await page.evaluate(`Object.defineProperty(navigator,'onLine',{value:true,configurable:true});setStaffTab('queue');_updateConnUI()`);
    await expect(page.locator('#tab-queue .rq-livew')).toBeVisible();
    await expect(page.locator('#conn-banner')).toHaveCount(0);
  });

  test('24b: the bike picker confirms at the foot; on a phone the bikes are a list', async ({ page }) => {
    await open(page, 390, 844);
    await bookings(page);
    await page.evaluate(`openModal('a1')`);
    const m = page.locator('#bike-modal');
    await expect(m.locator('.bkm-mfoot .bkm-mok')).toBeVisible();
    await expect(m.locator('.bkm-mhead .bkm-mok')).toHaveCount(0);
    await expect(m.locator('.bkm-table thead')).toBeHidden();
    const row = m.locator('tr.bkm-tr').first();
    const box = (await row.boundingBox())!, mb = (await m.locator('.modal-box').boundingBox())!;
    expect(box.x + box.width).toBeLessThanOrEqual(mb.x + mb.width + 1); // nothing runs off the dialog
    await expect(row.locator('.bkm-tdsz')).toBeVisible();
    await expect(row.locator('.bkm-st')).toBeVisible();
    await expect(row.locator('.bkm-tdbr')).toBeHidden();
    await shot(page, 'p-en-bikepick');
    await row.click();
    await expect(m.locator('.bkm-mfoot .bkm-mok')).toContainText('(1)');
    await page.evaluate(`closeModal()`);
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.evaluate(`openModal('w1')`);
    await expect(m.locator('.bkm-mfoot .bkm-mrsv')).toBeVisible();
    await expect(m.locator('.bkm-table thead')).toBeVisible();
    await shot(page, 'd-en-bikepick');
  });

  test('24c: the walk-in lists accounts after two characters, and every bike type fits the dialog on a phone', async ({ page }) => {
    await open(page, 390, 844);
    await bookings(page);
    await page.evaluate(`showWalkinModal()`);
    const sug = page.locator('#wi-suggest');
    await page.locator('#wi-name').focus();
    await expect(sug).toBeHidden();
    await page.locator('#wi-name').type('a');
    await page.waitForTimeout(400);
    await expect(sug).toBeHidden();
    const mb = (await page.locator('#walkin-modal .modal-box').boundingBox())!;
    for (const b of await page.locator('#walkin-modal #wi-type-grp button').all()) {
      const r = (await b.boundingBox())!;
      expect(r.x + r.width).toBeLessThanOrEqual(mb.x + mb.width);
      expect(await b.evaluate((e) => e.scrollWidth <= e.clientWidth + 1)).toBe(true);
    }
    await shot(page, 'p-en-walkin');
    await page.locator('#wi-name').type('m');
    await expect(sug).toBeVisible();
    await expect(sug).toContainText('Amal Member');
  });

  test('24d: in Arabic a party\'s numbers read first to last', async ({ page }) => {
    await open(page);
    await page.evaluate(`setLang('ar')`);
    await bookings(page);
    const num = page.locator('#q-results tr[data-id="p1"] .queue-num-cell').first();
    await expect(num).toContainText('#4');
    await expect(num).toHaveCSS('direction', 'ltr');
    await shot(page, 'd-ar-roster');
    await page.evaluate(`showCheckinModal('p1')`);
    const step = page.locator('#checkin-modal .bkm-stepof');
    await expect(step).toBeVisible();
    await expect(step).toHaveCSS('white-space', 'nowrap'); // its dot never stays behind on the line above
    await page.evaluate(`closeCheckinModal()`);
    await tick(page, 'w1');
    await shot(page, 'd-ar-sel');
    await page.setViewportSize({ width: 390, height: 844 });
    await bookings(page);
    await tick(page, 'w1');
    await shot(page, 'p-ar-sel');
    await page.evaluate(`Object.defineProperty(navigator,'onLine',{value:false,configurable:true});_updateConnUI()`);
    await shot(page, 'p-ar-offline');
  });
});
