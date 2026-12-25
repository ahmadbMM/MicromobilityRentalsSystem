import { test, expect, type Page } from '@playwright/test';
import { stubSupabase, unlockStaff, waitForSb } from './helpers/supabase';

// The Bike crew role (the user, 2026-12-22; picks 2026-12-24, package B; migration 20261224150000): a staff account that
// hands bikes out, takes them back, swaps them, gets the fleet ready and reports damage, on one locked screen. It reads
// bikecrew_board / bikecrew_fleet only (the database refuses it everything else) and writes through the bikecrew_*
// functions. Riders by first name, no phone, no amount.

const DAY = '2026-12-24';
const sess = { id: DAY, session_date: DAY, day: 'Thursday', status: 'open', bike_slots: null, event_kind: null, ride_kind: null };
const r = (id: string, x: Record<string, unknown> = {}) => ({
  id, queue_num: 1, name: 'Sara', status: 'active', type_preference: 'Hybrid', size: 'S', height: 168, group_id: null,
  waiver: true, desk_note: null, checked_in_at: `${DAY}T17:05:00Z`, checked_out_at: null, assigned_bike_id: null,
  to_reserve: false, reserved: false, reserved_bike_no: null, bikes: [], owes: false, ...x });
const rows = [
  r('wait1aa', { queue_num: 1, name: 'Sara' }),
  r('ride2bb', { queue_num: 2, name: 'Omar', type_preference: 'Road', height: 181, bikes: ['bk-7'] }),
  r('nowv3cc', { queue_num: 3, name: 'Lina', waiver: false }),
  r('come4dd', { queue_num: 4, name: 'Yusuf', status: 'waiting', reserved_bike_no: 12 }),
];
const bike = (id: string, n: number, type: string, size: string, status = 'available', x: Record<string, unknown> = {}) => ({
  id, name: `${type} ${size} ${n}`, bike_number: n, type, counts_as: null, size, status, color_names: [], colors: [], location: null,
  frame_type: null, wheel_size: null, tag_uid: n === 3 ? '04A1B2C3' : null, off_floor_why: null, check_due_why: null, holder: null, reports: 0, ...x });
const bikes = [
  bike('bk-3', 3, 'Hybrid', 'S'), bike('bk-4', 4, 'Hybrid', 'M'), bike('bk-5', 5, 'Hybrid', 'S', 'missing'),
  bike('bk-7', 7, 'Road', 'L', 'in-use', { holder: { booking: 'ride2bb', num: 2, name: 'Omar', session: DAY } }),
];
type Call = { name: string; body: Record<string, unknown> };
const rpcs = (page: Page) => {
  const calls: Call[] = [];
  page.on('request', (q) => { const m = q.url().match(/\/rest\/v1\/rpc\/([^/?]+)/); if (m) { let body = {}; try { body = q.postDataJSON(); } catch { /* none */ } calls.push({ name: m[1], body }); } });
  return calls;
};

async function crew(page: Page, path = '/') {
  await page.clock.setFixedTime(new Date(`${DAY}T20:00:00+03:00`));
  await stubSupabase(page, {
    'rpc:bikecrew_board': { today: DAY, session: DAY, sessions: [sess], rows },
    'rpc:bikecrew_fleet': bikes,
    'rpc:bikecrew_give': { ok: true, noop: false, log: 1, swap: false },
    'rpc:bikecrew_return': { ok: true, noop: false, log: 2, bike_status: 'available' },
    'rpc:bikecrew_status': { ok: true, status: 'maintenance', log: 3 },
    'rpc:bikecrew_report': { ok: true, report: 9, log: 4 },
    'rpc:bikecrew_undo': { ok: true, undone: 'give' },
  } as never);
  await unlockStaff(page);
  await page.addInitScript(() => { localStorage.setItem('cq_role', 'bikecrew'); });
  await page.goto(path);
  await waitForSb(page);
  await expect(page.locator('#bcw-page h1')).toHaveText('Bike crew');
}

test.describe('@staff:bikecrew the Bike crew role', () => {
  test('signs in straight to the bike screen: no rail, menu, desk data or Ctrl K', async ({ page }) => {
    const calls = rpcs(page);
    await crew(page, '/history');
    await expect(page.locator('#view-staff')).toBeHidden();
    await expect(page.locator('#staff-tab-nav')).toBeHidden();
    await expect(page.locator('#topbar-right')).toBeHidden();
    await expect.poll(() => new URL(page.url()).pathname).toBe('/');
    await page.keyboard.press('Control+k');
    await expect(page.locator('#gs-panel')).toBeHidden();
    await page.evaluate(`setStaffTab('team')`);
    await expect(page.locator('#bcw-page')).toBeVisible();
    await expect(page.locator('#view-staff')).toBeHidden();
    // the desk's data is never asked for: the database would refuse it (BIKE_CREW_ONLY)
    expect(calls.map((c) => c.name)).not.toContain('staff_sync');
  });

  // full review 2026-12-25 css-1#1: the role has no Settings page, so the top bar's language is its only one
  test('on a phone left in Simple view the language stays on the top bar', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 800 });
    await page.addInitScript(() => localStorage.setItem('cq_phone_simple', '1'));
    await crew(page);
    expect(await page.evaluate(`document.documentElement.hasAttribute('data-staff-simple')`)).toBe(true);
    await expect(page.locator('#topbar .lang-wrap')).toBeVisible();
    await expect(page.locator('#lang-btn')).toBeEnabled();
  });

  test('Hand-over: who waits for a bike, the size their height fits, no waiver sends them to the desk', async ({ page }) => {
    await crew(page);
    const wait = page.locator('#zk-body section').first();
    await expect(wait.locator('.zk-row')).toHaveCount(2);
    await expect(wait.locator('.zk-row').first()).toContainText('#1 Sara');
    await expect(wait.locator('.zk-row').first()).toContainText('168 cm · fits S');
    await expect(wait.locator('.zk-row').nth(1)).toContainText('No waiver signed: send them to the desk.');
    await expect(wait.locator('.zk-row').nth(1).getByRole('button', { name: 'Give bike' })).toBeDisabled();
    await expect(page.locator('#zk-body')).toContainText('1 not checked in yet');
    await expect(page.locator('#zk-body')).not.toContainText('055');
    const on = page.locator('#zk-body section').nth(1);
    await expect(on.locator('.zk-row')).toHaveCount(1);
    await expect(on).toContainText('#7 Road L 7');
  });

  test('Give bike suggests ready bikes that fit and gives the one tapped, typed or scanned', async ({ page }) => {
    await crew(page);
    const calls = rpcs(page);
    await page.locator('#zk-body .zk-row').first().getByRole('button', { name: 'Give bike' }).click();
    const dlg = page.locator('#bcw-modal');
    await expect(dlg).toContainText('Give a bike to #1 Sara');
    await expect(dlg).toContainText('A helmet goes with the bike, free.');
    await expect(dlg.locator('.zk-pick .toggle-btn')).toHaveCount(1); // Hybrid S, available: #3 only (#4 is M, #5 missing)
    await page.locator('#zk-bno').fill('3');
    await page.locator('#zk-ok').click();
    await expect.poll(() => calls.find((c) => c.name === 'bikecrew_give')?.body).toEqual({ p_booking: 'wait1aa', p_bike: 'bk-3' });
    await expect(page.locator('#bcw-modal')).toHaveCount(0);
    await expect(page.locator('#zk-undo')).toContainText('Undo: Give bike #1');
    await page.locator('#zk-undo button').click();
    await expect.poll(() => calls.some((c) => c.name === 'bikecrew_undo')).toBe(true);
  });

  test('Take back: the condition, and damaged asks for a photo; a scanned bike out with a rider opens it', async ({ page }) => {
    await crew(page);
    const calls = rpcs(page);
    await page.evaluate(`_onScanPayload('https://staff.micromobility.sa/?bike=7')`);
    const dlg = page.locator('#bcw-modal');
    await expect(dlg).toContainText('#2');
    await dlg.getByRole('button', { name: 'Damaged' }).click();
    await expect(dlg.locator('input[type=file]')).toHaveCount(1);
    await page.locator('#zk-note').fill('brake rubbing');
    await page.locator('#zk-ok').click();
    await expect.poll(() => calls.find((c) => c.name === 'bikecrew_return')?.body).toEqual({ p_booking: 'ride2bb', p_condition: 'damaged', p_note: 'brake rubbing', p_photo: null });
  });

  test('Prep counts each type and size against the bikes ready; Fleet marks and reports', async ({ page }) => {
    await crew(page);
    const calls = rpcs(page);
    await page.locator('#zk-t-prep').click();
    const tbl = page.locator('.zk-tbl tbody tr');
    await expect(tbl.first()).toContainText('S');
    await expect(page.locator('#zk-body')).toContainText('Bikes staff have held');
    await expect(page.locator('#zk-body')).toContainText('#12');
    await page.locator('#zk-t-fleet').click();
    const row = page.locator('#zk-body .zk-row[data-bike="bk-4"]');
    await row.getByRole('button', { name: 'Maintenance' }).click();
    await expect.poll(() => calls.find((c) => c.name === 'bikecrew_status')?.body).toEqual({ p_bike: 'bk-4', p_to: 'maintenance' });
    await expect(page.locator('#zk-body .zk-row[data-bike="bk-5"]').getByRole('button', { name: 'Found' })).toBeVisible();
    await expect(page.locator('#zk-body .zk-row[data-bike="bk-7"]')).toContainText('with #2 Omar');
    await page.locator('#zk-body .zk-row[data-bike="bk-3"]').getByRole('button', { name: 'Report' }).click();
    await page.locator('#bcw-modal').getByRole('button', { name: 'Tyre' }).click();
    await page.locator('#zk-note').fill('slow puncture');
    await page.locator('#zk-ok').click();
    await expect.poll(() => calls.find((c) => c.name === 'bikecrew_report')?.body).toEqual({ p_bike: 'bk-3', p_fault: 'tyre', p_note: 'slow puncture', p_photo: null });
  });

  test('a Bike crew account on the Team page reads its fixed note, and the role is offered', async ({ page }) => {
    await page.clock.setFixedTime(new Date(`${DAY}T20:00:00+03:00`));
    await stubSupabase(page, {});
    await unlockStaff(page);
    await page.goto('/');
    await waitForSb(page);
    const roles = await page.evaluate(`STAFF_ROLES`);
    expect(roles).toContain('bikecrew');
    expect(await page.evaluate(`_roleLabel('bikecrew')`)).toBe('Bike crew');
    expect(await page.evaluate(`_tmLists({role:'bikecrew',view:['queue'],edit:['queue']})`)).toEqual({ view: null, edit: null });
  });
});
