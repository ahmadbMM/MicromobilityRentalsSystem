import { test, expect, type Page } from '@playwright/test';
import { stubSupabase, unlockStaff, waitForSb } from './helpers/supabase';

// The user, 2026-12-29: "remove the whole staff list thing from the staff website, and add a way to assign a new booking card
// thst is only visible to staff that starts W1 W2 W3", "make the w number editable".
const sessions = [{ id: 's1', day: 'Friday', session_date: '2099-02-10', capacity: 12, status: 'open', created_at: 1 }];
const qe = (id: string, n: number, extra: Record<string, unknown> = {}) => ({
  id, name: 'Rider ' + 'ABCDEF'[n - 1], phone: '05000000' + n, session_id: 's1', session_day: 'Friday', session_date: '2099-02-10', height: 176,
  queue_num: n, status: 'waiting', paid: false, price: 30, type_preference: 'Hybrid', wl_also: null, w_given: false, registered_at: '2099-02-01T10:00:00Z', ...extra,
});
async function open(page: Page, rows: Record<string, unknown>[], path = '/') {
  await stubSupabase(page, { sessions, bikes: [], queue_entries: rows });
  const calls: Record<string, unknown>[] = [], patches: Record<string, unknown>[] = [], desk: string[] = [];
  // staff_w_number as the database answers: the row is written, a number another live row holds is refused
  await page.route('**/rest/v1/rpc/staff_w_number*', async (route) => {
    const b = route.request().postDataJSON(); calls.push(b);
    const r = rows.find((x) => x.id === b.p_id)!;
    if (b.p_num && rows.some((x) => x !== r && x.waitlist_num === b.p_num && (x.w_given || x.status === 'waitlist')))
      return route.fulfill({ status: 400, json: { code: 'P0001', message: 'W_TAKEN' } });
    if (b.p_num === 0) r.w_given = false; else Object.assign(r, { waitlist_num: b.p_num, w_given: true });
    return route.fulfill({ json: b.p_num });
  });
  page.on('request', (r) => {
    if (r.url().includes('/desk_waitlist')) desk.push(r.method());
    if (r.method() === 'PATCH' && r.url().includes('/rest/v1/queue_entries')) patches.push(r.postDataJSON());
  });
  await unlockStaff(page);
  await page.goto(path);
  await waitForSb(page);
  await page.waitForFunction(`S.dataLoaded===true`);
  await page.evaluate(`setStaffTab('queue');S.sfSession='s1';renderStaffQueue()`);
  return { calls, patches, desk };
}
const chip = (page: Page, id: string) => page.locator(`#tab-queue [data-id="${id}"] button.rq-wnum`).first();

test.describe('@staff:bookings the W number', () => {
  test('any booking takes the next W number, from its menu', async ({ page }) => {
    const { calls } = await open(page, [qe('a', 1), qe('b', 2), qe('c', 3, { status: 'waitlist', waitlist_num: 1 })]);
    await expect(chip(page, 'c')).toHaveText('W1');                 // a waitlisted booking has one by itself
    await expect(chip(page, 'a')).toHaveCount(0);
    await page.evaluate(`showWNumModal('a')`);
    await expect(page.locator('#wnum-inp')).toHaveValue('2');
    await page.locator('#qnum-edit-modal .btn-primary').click();
    await expect(chip(page, 'a')).toHaveText('W2');
    expect(calls).toEqual([{ p_id: 'a', p_num: 2 }]);
    await expect(page.locator('#tab-queue [data-id="a"] .queue-num-cell').first()).toHaveText('#1'); // the booking number stays
  });

  test('tapping the W number edits it; one that is taken is refused and the pop-up stays', async ({ page }) => {
    const { calls } = await open(page, [qe('a', 1, { waitlist_num: 1, w_given: true }), qe('b', 2, { waitlist_num: 2, w_given: true })]);
    await chip(page, 'a').click();
    const inp = page.locator('#wnum-inp');
    await expect(inp).toHaveValue('1');
    await inp.fill('2'); await inp.press('Enter');
    await expect(page.getByText('W2 is already taken on this session.').first()).toBeVisible();
    await expect(inp).toBeVisible();
    await inp.fill('0'); await inp.press('Enter');
    expect(calls).toHaveLength(1);                                  // 0 is no number: nothing sent
    await inp.fill('7'); await inp.press('Enter');
    await expect(chip(page, 'a')).toHaveText('W7');
  });

  test('a given number comes off again; a promoted booking keeps no stale one', async ({ page }) => {
    await open(page, [qe('a', 1, { waitlist_num: 4, w_given: true }), qe('b', 2, { waitlist_num: 3 })]);
    await expect(chip(page, 'b')).toHaveCount(0);
    await chip(page, 'a').click();
    await page.locator('#qnum-edit-modal').getByRole('button', { name: 'Remove W number' }).click();
    await expect(chip(page, 'a')).toHaveCount(0);
  });

  test('the Waitlist section is gone: no tab, no reads, its addresses open Bookings', async ({ page }) => {
    const { desk } = await open(page, [qe('a', 1)], '/waitlist/road');
    await expect(page.locator('[data-stab="waitlist"]')).toHaveCount(0);
    await expect(page.locator('#tab-queue')).toHaveClass(/active/);
    expect(new URL(page.url()).pathname).toBe('/bookings');
    expect(desk).toEqual([]);
  });
});

test.describe('@staff:bookings Move to waitlist', () => {
  test('asks the bike: the first choice and the height on the booking, the others as what they would also take', async ({ page }) => {
    const { patches, desk } = await open(page, [qe('a', 1, { height: null })]);
    await page.evaluate(`staffToWaitlist('a');0`);
    const ask = page.locator('#wl-ask-modal');
    await ask.locator('.wla-ty[data-ty="Mountain"]').click();
    await ask.locator('.wla-ok').click();
    await expect(ask.locator('.wla-err')).toBeVisible();            // no height: asked for one
    await ask.locator('#wla-h-0').fill('176');
    await ask.locator('.wla-ok').click();
    await expect.poll(() => patches.some((p) => p.status === 'waitlist')).toBe(true);
    await expect.poll(() => patches.some((p) => p.height === 176)).toBe(true);
    await expect.poll(() => patches.filter((p) => p.wl_also).map((p) => Object.keys(p.wl_also as object))).toEqual([['Mountain']]);
    expect(desk).toEqual([]);
  });

  test('a reload while the pop-up is open still moves the booking; closing it moves nobody', async ({ page }) => {
    const { patches } = await open(page, [qe('a', 1), qe('b', 2)]);
    const ask = page.locator('#wl-ask-modal');
    await page.evaluate(`staffToWaitlist('b');0`);
    await ask.locator('.modal-footer .btn-secondary').click();
    await expect(ask.locator('.wla-r')).toHaveCount(0);
    expect(patches).toEqual([]);
    await page.evaluate(`staffToWaitlist('a');0`);
    await expect(ask.locator('.wla-r')).toHaveCount(1);
    await page.evaluate(`S.queue=S.queue.map(x=>({...x}));0`);
    await ask.locator('.wla-ok').click();
    await expect.poll(() => patches.some((p) => p.status === 'waitlist')).toBe(true);
    expect(await page.evaluate(`_qGet('b').status`)).toBe('waiting');
  });
});
