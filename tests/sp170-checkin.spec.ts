import { test, expect, type Page } from '@playwright/test';
import { stubSupabase, unlockStaff, waitForSb, type Fixtures } from './helpers/supabase';

// The check-in and return round of 2026-12-30: Scan to return, the walk-in's amount, the height put right inside the
// check-in, one scan at the bikes, the size that fit, the locker key still out, money owed from an earlier night
// (migration 20261231170100). All traffic stubbed; invented data; the clock stands still.
const DAY = '2026-12-29', NOW = `${DAY}T20:00:00+03:00`;
const slots = JSON.stringify({ _time: '19:00 - 23:00', _total: 40 });
const sessions = [
  { id: 's0', day: 'Tuesday', session_date: DAY, capacity: 40, status: 'open', created_at: 1, bike_slots: slots, lockers: true },
  { id: 'old', day: 'Tuesday', session_date: '2026-12-22', capacity: 40, status: 'closed', created_at: 0, bike_slots: slots },
];
const customers = [{ id: 'c1', name: 'Amal Test', email: 'amal@example.test', phone: '', height: 175, created_at: '2026-01-01T00:00:00Z' }];
const row = (id: string, n: number, name: string, x: Record<string, unknown> = {}): Record<string, unknown> => ({
  id, session_id: 's0', session_day: 'Tuesday', session_date: DAY, queue_num: n, name, phone: '', customer_id: null, group_id: null,
  status: 'waiting', paid: true, price: 75, walk_in: true, type_preference: 'Hybrid', size: 'M', height: 175, registered_at: '2026-12-28T10:00:00Z', addons: [], ...x,
});
const bike = (id: string, no: number, type: string, size: string, status = 'available') => ({ id, name: `${type} ${no}`, bike_number: no, type, size, status, colors: [], color_names: [] });
const A = 'aaaa1111-0000-4000-8000-000000000001', B = 'bbbb2222-0000-4000-8000-000000000002', C = 'cccc3333-0000-4000-8000-000000000003';
const inAt = `${DAY}T16:10:00Z`;
type Call = { name: string; method: string; body: Record<string, unknown> };
function calls(page: Page) {
  const out: Call[] = [];
  page.on('request', (r) => {
    const m = r.url().match(/\/rest\/v1\/(?:rpc\/)?([^/?]+)/);
    if (!m || r.method() === 'GET') return;
    let body = {}; try { body = r.postDataJSON() || {}; } catch { /* none */ }
    out.push({ name: m[1], method: r.method(), body });
  });
  return out;
}
const sent = (l: Call[], name: string) => l.filter((c) => c.name === name).map((c) => c.body);
async function desk(page: Page, fx: Fixtures = {}, ar = false) {
  await page.clock.setFixedTime(new Date(NOW));
  const all: Fixtures = { sessions, customers, bikes: [], staff_options: [], tags: [], customer_tags: [], ...fx };
  await stubSupabase(page, all);
  await unlockStaff(page);
  if (ar) await page.addInitScript(() => localStorage.setItem('cq_lang', 'ar'));
  await page.goto('/');
  await waitForSb(page);
  await page.waitForFunction('S.dataLoaded&&(S.customers||[]).length>0');
  await page.evaluate(`S.staffRole='admin';setStaffTab('queue');S.sfSession='s0';renderStaffQueue()`);
  await page.waitForFunction(`typeof _ackOwed==='function'`); // the desk part
  return all; // read at each request: a test changes an answer in it
}
const modal = (page: Page) => page.locator('#checkin-modal');

test.describe('@staff:checkin the round of 30 December', () => {
  test('money owed from an earlier night: a line at the check-in with Paid now, and none for a paid night', async ({ page }) => {
    const past = (id: string, x: Record<string, unknown>) => row(id, 9, 'Amal Test', { session_id: 'old', session_date: '2026-12-22', customer_id: 'c1', status: 'done', ...x });
    await desk(page, { queue_entries: [row(A, 1, 'Amal Test', { customer_id: 'c1' }), row(B, 2, 'Basma Test'), past('p1', { paid: false }), past('p2', { paid: true })] });
    await page.evaluate(`showCheckinModal('${A}')`);
    await expect(modal(page).locator('.ack-owe')).toHaveCount(1);
    await expect(modal(page).locator('.ack-owe')).toContainText(/Owes.*75.*22 Dec/);
    await expect(modal(page).getByRole('button', { name: /^Paid now/ })).toBeVisible();
    await expect(modal(page).locator('#ci-confirm')).toBeEnabled(); // staff can still check the rider in
    await page.evaluate(`closeCheckinModal();showCheckinModal('${B}')`);
    await expect(modal(page).locator('#ci-confirm')).toBeVisible();
    await expect(modal(page).locator('.ack-owe')).toHaveCount(0);
  });

  test('the height is put right inside the check-in: the size follows, a wrong height is said, and it goes with Confirm', async ({ page }) => {
    const l = calls(page);
    await desk(page, { queue_entries: [row(A, 1, 'Amal Test', { customer_id: 'c1' })], 'rpc:staff_checkin': { ok: true, noop: false }, 'rpc:staff_rider_height': { ok: true, account: true } });
    await page.evaluate(`showCheckinModal('${A}')`);
    await modal(page).locator('#ack-hb').click();
    await modal(page).locator('#ack-h').fill('20');
    await page.keyboard.press('Enter');
    await expect(modal(page).locator('#ci-error')).toContainText(/80/);
    await modal(page).locator('#ack-h').fill('١٩٠'); // an Arabic keypad
    await expect(modal(page).locator('#ack-hz')).toHaveText('L');
    await page.keyboard.press('Enter');
    await expect(modal(page).locator('#ack-hb')).toContainText('190 cm · L');
    expect(sent(l, 'staff_rider_height')).toEqual([]); // nothing before Confirm
    await modal(page).locator('#ci-confirm').click();
    await expect.poll(() => sent(l, 'staff_rider_height')).toEqual([{ p_booking: A, p_height: 190, p_size: 'L' }]);
  });

  test('before the migration the corrected height is still saved', async ({ page }) => {
    const l = calls(page);
    await desk(page, { queue_entries: [row(A, 1, 'Amal Test', { customer_id: 'c1' })], 'rpc:staff_checkin': { ok: true, noop: false },
      'rpc:staff_rider_height': { __rpcError: { status: 404, code: 'PGRST202', message: 'Could not find the function public.staff_rider_height' } } });
    await page.evaluate(`showCheckinModal('${A}')`);
    await modal(page).locator('#ack-hb').click();
    await modal(page).locator('#ack-h').fill('190');
    await page.keyboard.press('Enter');
    await modal(page).locator('#ci-confirm').click();
    await expect.poll(() => l.some((c) => c.method === 'PATCH' && c.name === 'queue_entries' && c.body.height === 190)).toBe(true);
    await expect.poll(() => l.some((c) => c.method === 'PATCH' && c.name === 'customers' && c.body.height === 190)).toBe(true);
  });

  test('the check-in asks for no bike number', async ({ page }) => {
    await desk(page, { queue_entries: [row(A, 1, 'Amal Test')], bikes: [bike('b1', 42, 'Hybrid', 'M')] });
    await page.evaluate(`showCheckinModal('${A}')`);
    await expect(modal(page).locator('#ci-confirm')).toBeFocused();
    await expect(modal(page).locator('#ci-bike-line')).toHaveCount(0);
    await expect(modal(page).locator('input')).toHaveCount(0);
  });

  test('the walk-in form says what to collect for the whole group, takes another amount, and asks how it was paid', async ({ page }) => {
    const l = calls(page);
    await desk(page, { queue_entries: [], 'rpc:staff_set_price': { ok: true } });
    await page.evaluate(`showWalkinModal()`);
    const m = page.locator('#walkin-modal'), amt = m.locator('#wi-amt-in');
    await m.locator('#wi-name').fill('Tamer Test');
    await m.locator('[data-wi-type="Hybrid"]').click();
    const one = Number(await amt.inputValue());
    expect(one).toBeGreaterThan(0);
    await m.getByRole('button', { name: /\+ Add rider/ }).click();
    await m.locator('#wi-r-type-0').selectOption('Hybrid');
    await expect(amt).toHaveValue(String(one * 2));
    await m.getByRole('button', { name: 'Paid', exact: true }).click();
    await expect(m.locator('#wi-how button')).toHaveText(['Cash', 'Card', 'Bank transfer']);
    await m.locator('#wi-how button').first().click();
    await amt.fill('abc');
    await m.getByRole('button', { name: /\(2\)/ }).click();
    await expect(m.locator('[role="alert"], .field-err').filter({ visible: true }).first()).toBeVisible();
    expect(l.filter((c) => c.name === 'queue_entries' && c.method === 'POST')).toEqual([]); // nobody was added
  });

  test('Scan to return: each ticket brings its rider back and the camera stays; money owed stops it', async ({ page }) => {
    const l = calls(page);
    const q = [row(A, 1, 'Amal Test', { status: 'active', checked_in_at: inAt }), row(B, 2, 'Basma Test', { status: 'active', checked_in_at: inAt, paid: false }), row(C, 3, 'Celine Test')];
    await desk(page, { queue_entries: q, 'rpc:staff_return': { ok: true, noop: false } });
    await page.route(/\/rest\/v1\/rpc\/staff_return/, async (r) => { const b = r.request().postDataJSON() || {}; const x = q.find((y) => y.id === b.p_booking_id); if (x) Object.assign(x, { status: 'done', checked_out_at: new Date(NOW).toISOString() }); await r.fallback(); });
    await page.evaluate(`openScanModal()`);
    await page.locator('#scan-ret-btn').click();
    await expect(page.locator('#scan-ret-btn')).toHaveAttribute('aria-pressed', 'true');
    const scan = (n: number, id: string) => page.evaluate(`_scanLastTxt='';_onScanPayload('MMC-${n}-${id.slice(0, 6)}')`);
    await scan(1, A);
    await expect.poll(() => sent(l, 'staff_return').length).toBe(1);
    await expect(page.locator('#scan-details .ack-rt-ok')).toContainText('#1 Amal Test');
    await expect(page.locator('#scan-modal .bkm-sbox')).toBeVisible(); // the camera stayed
    await scan(2, B);
    await expect(page.locator('#scan-details .ack-rt-w')).toContainText('#2 Basma Test');
    await scan(3, C); // not checked in: said, nothing written
    await expect(page.locator('#scan-banner')).toContainText('Celine Test');
    expect(sent(l, 'staff_return').length).toBe(1);
  });

  test('a locker key still out is said on the return, with Key back', async ({ page }) => {
    const l = calls(page);
    await desk(page, { queue_entries: [row(A, 1, 'Amal Test', { customer_id: 'c1', status: 'active', checked_in_at: inAt, paid: false })],
      lockers: [{ id: 'L12', code: '12', status: 'available', note: '', created_at: '2026-11-09T09:00:00Z' }],
      locker_rentals: [{ id: 'R1', day: DAY, period: 'late', booking_id: A, session_id: 's0', customer_id: 'c1', name: 'Amal Test', locker_id: 'L12', price: 10, on_bill: true, status: 'in_use', created_at: '2026-12-29T10:00:00Z', created_by: 'desk', refunded: 0, till_lines: [] }],
      'rpc:staff_locker_return': { ok: true } });
    await page.evaluate(`doReturn('${A}')`);
    const line = page.locator('.ack-key').filter({ visible: true }).first();
    await expect(line).toContainText('Locker 12: key still out');
    await line.getByRole('button', { name: /^Key back/ }).click();
    await expect.poll(() => sent(l, 'staff_locker_return')).toEqual([{ p_rental: 'R1' }]);
  });

  test('another bike handed for its size asks which size fit, keeps it, and Bike prep counts that size', async ({ page }) => {
    const l = calls(page);
    const problem = { at: `${DAY}T16:40:00Z`, fault: 'small', type: 'Hybrid', size: 'M' };
    const fx = await desk(page, { queue_entries: [row(A, 1, 'Amal Test', { customer_id: 'c1', status: 'active', checked_in_at: inAt, bike_problem: problem }), row(B, 2, 'Amal Test', { customer_id: 'c1' }), row(C, 3, 'Celine Test', { status: 'active', checked_in_at: inAt, bike_problem: problem })],
      'rpc:staff_rider_fits': {}, 'rpc:staff_swap_handed': { ok: true, bike_problem: { ...problem, swap_done_at: `${DAY}T16:50:00Z`, done: 'handed' } }, 'rpc:staff_rider_fit': { ok: false, error: 'size' } });
    expect(await page.evaluate(`_n6cPrepData('s0').need`)).toEqual({ 'Hybrid|M': 3 });
    await page.evaluate(`_coSwapHand('${A}',true)`);
    const w = page.getByRole('dialog', { name: 'Size that fit' });
    await expect(w).toContainText('#1 Amal Test');
    await w.getByRole('button', { name: 'L', exact: true }).click();
    await expect(w.locator('#ack-fit-msg')).not.toHaveText(''); // refused: said, and the window stays
    fx['rpc:staff_rider_fit'] = { ok: true, base: 'Hybrid', size: 'L', height: 175 };
    fx['rpc:staff_rider_fits'] = { [A]: { Hybrid: { z: 'L', h: 175 } }, [B]: { Hybrid: { z: 'L', h: 175 } } };
    await w.getByRole('button', { name: 'L', exact: true }).click();
    await expect(w).toHaveCount(0);
    expect(sent(l, 'staff_rider_fit').at(-1)).toEqual({ p_booking: A, p_size: 'L', p_type: 'Hybrid' });
    await expect.poll(() => page.evaluate(`_n6cPrepData('s0').need`)).toEqual({ 'Hybrid|L': 2, 'Hybrid|M': 1 });
    // another height: the chart again
    expect(await page.evaluate(`_entryFitText({..._qGet('${B}'),height:160})`)).toBe('S');
    // a rider with no account cannot be known next time: not asked
    await page.evaluate(`_coSwapHand('${C}',true)`);
    await expect(w).toHaveCount(0);
  });

  test('Arabic: the lines read right to left, digits stay 0 to 9', async ({ page }) => {
    await desk(page, { queue_entries: [row(A, 1, 'Amal Test', { customer_id: 'c1', status: 'active', checked_in_at: inAt }), row(B, 2, 'Amal Test', { customer_id: 'c1' }), row('p1', 9, 'Amal Test', { session_id: 'old', session_date: '2026-12-22', customer_id: 'c1', status: 'done', paid: false })], 'rpc:staff_rider_fits': {} }, true);
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    await page.evaluate(`showCheckinModal('${B}')`);
    await expect(modal(page).locator('.ack-owe')).toContainText('75');
    expect(await modal(page).locator('.modal-box').innerText()).not.toMatch(/[٠-٩]/);
    await page.evaluate(`closeCheckinModal();_ackFitOpen('${A}')`);
    await expect(page.getByRole('dialog', { name: 'المقاس المناسب' })).toBeVisible();
  });
});

test.describe('@staff:bikecrew one scan at the bikes', () => {
  const r = (id: string, x: Record<string, unknown> = {}) => ({ id, queue_num: 1, name: 'Sara', status: 'active', type_preference: 'Hybrid', size: 'S', height: 168, group_id: null, waiver: true, desk_note: null, checked_in_at: inAt,
    checked_out_at: null, assigned_bike_id: null, to_reserve: false, reserved: false, reserved_bike_no: null, bikes: [], owes: false, problem: null, acct: true, fit: null, ...x });
  const fleet = [
    { ...bike('bk-3', 3, 'Hybrid', 'S'), counts_as: null, tag_uid: null, holder: null, reports: 0, last: { num: 9, name: 'Omar', session: 'old', at: '2026-12-22T17:00:00Z' } },
    { ...bike('bk-4', 4, 'Hybrid', 'M'), counts_as: null, tag_uid: null, holder: null, reports: 0 },
  ];
  async function crew(page: Page, rows: unknown[], fx: Fixtures = {}) {
    await page.clock.setFixedTime(new Date(NOW));
    const all: Fixtures = { 'rpc:bikecrew_board': { today: DAY, session: 's0', sessions: [sessions[0]], rows }, 'rpc:bikecrew_fleet': fleet, 'rpc:bikecrew_give': { ok: true, noop: false, log: 1 }, 'rpc:bikecrew_fit': { ok: true }, ...fx };
    await stubSupabase(page, all);
    await unlockStaff(page);
    await page.addInitScript(() => { localStorage.setItem('cq_role', 'bikecrew'); });
    await page.goto('/');
    await waitForSb(page);
    await expect(page.locator('#zk-body .zk-row').first()).toBeVisible();
    return all;
  }

  test('the sticker scanned from a waiting rider is their bike, given at once', async ({ page }) => {
    const l = calls(page);
    await crew(page, [r('w1'), r('w2', { queue_num: 2, name: 'Lina', waiver: false })]);
    await expect(page.getByRole('button', { name: /Scan bike tag · #2/ })).toBeDisabled(); // no waiver: to the desk
    await page.getByRole('button', { name: /Scan bike tag · #1/ }).click();
    await expect(page.locator('#scan-modal .pin-title')).toHaveText('Give a bike to #1 Sara');
    await page.evaluate(`_onScanPayload('https://micromobility.sa/bikes/77')`); // no such bike: said, the camera stays
    await expect(page.locator('#scan-modal .bkm-sbox')).toBeVisible();
    expect(sent(l, 'bikecrew_give')).toEqual([]);
    await page.evaluate(`_scanLastTxt='';_onScanPayload('https://micromobility.sa/bikes/3')`);
    await expect.poll(() => sent(l, 'bikecrew_give')).toEqual([{ p_booking: 'w1', p_bike: 'bk-3' }]);
    await expect(page.locator('#scan-modal .bkm-sbox')).toHaveCount(0);
    await expect(page.locator('#bcw-modal')).toHaveCount(0);
  });

  test('a bike that is out is refused in the rider\'s own window; closing the camera gives nothing', async ({ page }) => {
    const l = calls(page);
    await crew(page, [r('w1')], { 'rpc:bikecrew_give': { __rpcError: { status: 400, code: 'P0001', message: 'BIKE_UNAVAILABLE: bike 3 is in-use' } } });
    await page.getByRole('button', { name: /Scan bike tag · #1/ }).click();
    await page.evaluate(`closeScanModal()`);
    await page.evaluate(`_bcwScanned('3')`); // not opened for a rider: the fleet, nothing given
    expect(sent(l, 'bikecrew_give')).toEqual([]);
    await expect(page.locator('[data-bike="bk-3"]')).toContainText('last with #9 Omar');
    await page.evaluate(`_bcwTab('hand')`);
    await page.getByRole('button', { name: /Scan bike tag · #1/ }).click();
    await page.evaluate(`_onScanPayload('3')`);
    await expect(page.locator('#bcw-modal')).toContainText('#1 Sara');
    await expect(page.locator('#bcw-modal .zk-bad')).toBeVisible();
  });

  test('a swap to another size asks which size fit, and the list then reads that size', async ({ page }) => {
    const l = calls(page);
    const fx = await crew(page, [r('w1', { bikes: ['bk-3'], assigned_bike_id: 'bk-3' }), r('w3', { queue_num: 3, name: 'Huda', fit: { Hybrid: { z: 'M', h: 168 } } })]);
    await expect(page.locator('#zk-body .zk-row').first()).toContainText('fits M'); // kept from last time, not the chart's S
    fx['rpc:bikecrew_board'] = { today: DAY, session: 's0', sessions: [sessions[0]], rows: [r('w1', { bikes: ['bk-4'], assigned_bike_id: 'bk-4' })] };
    await page.getByRole('button', { name: 'Swap', exact: true }).click();
    await page.locator('#zk-dsc').click();
    await page.evaluate(`_onScanPayload('4')`);
    const w = page.locator('#bcw-modal');
    await expect(w).toContainText('Size that fit');
    await w.getByRole('button', { name: 'M', exact: true }).click();
    await expect.poll(() => sent(l, 'bikecrew_fit')).toEqual([{ p_booking: 'w1', p_size: 'M', p_type: 'Hybrid' }]);
    await expect(w).toHaveCount(0);
  });
});
