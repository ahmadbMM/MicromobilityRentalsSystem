import { test, expect, type Page } from '@playwright/test';
import { stubSupabase, unlockStaff, waitForSb } from './helpers/supabase';

// A message on the collection TVs (option 65, migration 20261231170800): staff type one line in English and one in Arabic on
// the TV screens window, and it stands across the top of every TV until an hour or until it is taken off. Invented data only.
const DAY = '2026-11-15';
const SESSION = { id: DAY, session_date: DAY, day: 'Sunday', status: 'open', capacity: 40, created_at: 1, bike_slots: '{"_time":"18:30 - 21:00"}' };
const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'content-type': 'application/json' };

async function boot(page: Page, first: unknown, answer?: (a: Record<string, unknown>) => unknown) {
  await page.clock.setFixedTime(new Date(`${DAY}T18:00:00+03:00`));
  await stubSupabase(page, { sessions: [SESSION], queue_entries: [], bikes: [], 'rpc:staff_screens': [], 'rpc:staff_screen_message': first });
  const calls: Record<string, unknown>[] = [];
  await page.route('**/rest/v1/rpc/staff_screen_message_set', async (route) => {
    const a = route.request().postDataJSON() as Record<string, unknown>;
    calls.push(a);
    await route.fulfill({ status: 200, headers: cors, body: JSON.stringify(answer ? answer(a) : { ok: true, en: a.p_en || null, ar: a.p_ar || null, until: a.p_until || null, by: a.p_by }) });
  });
  await unlockStaff(page);
  await page.goto('/');
  await waitForSb(page);
  await page.evaluate(`setStaffTab('queue')`);
  await page.evaluate(`_tvOpen()`);
  return calls;
}
const sheet = (page: Page) => page.locator('#desk-sheet');

test.describe('@staff:bookings a message on the collection TVs', () => {
  test('two lines and an hour go up, an hour already past is tomorrow\'s, and one tap takes them off', async ({ page }) => {
    const calls = await boot(page, { ok: true, en: null, ar: null, until: null });
    await expect(sheet(page).getByRole('heading', { name: 'Message on the TVs' })).toBeVisible();
    await expect(sheet(page).locator('#tv-m-off')).toHaveCount(0);
    await sheet(page).getByRole('button', { name: 'Show on the TVs' }).click();
    await expect(sheet(page).locator('.tv-msg-box .inc-err')).toHaveText('Type the message in English or Arabic.');
    expect(calls).toEqual([]);
    await sheet(page).getByLabel('English line').fill('The track closes at 10:45 PM');
    await sheet(page).getByLabel('Arabic line').fill('تغلق الحلبة الساعة 10:45 م');
    await sheet(page).getByLabel('Until (optional)').fill('01:00');
    await sheet(page).getByRole('button', { name: 'Show on the TVs' }).click();
    await expect(sheet(page).locator('.tv-msg-on')).toContainText('On the TVs until');
    expect(calls[0]).toMatchObject({ p_en: 'The track closes at 10:45 PM', p_ar: 'تغلق الحلبة الساعة 10:45 م', p_until: '2026-11-15T22:00:00.000Z', p_by: 'Spec Staff' });
    await sheet(page).getByRole('button', { name: 'Take it off' }).click();
    await expect(sheet(page).locator('.tv-msg-on')).toHaveCount(0);
    expect(calls[1]).toMatchObject({ p_en: '', p_ar: '', p_until: null });
    await expect(sheet(page).getByLabel('English line')).toHaveValue('');
  });

  test('a refused save keeps what was typed and says so', async ({ page }) => {
    await boot(page, { ok: true, en: null, ar: null, until: null }, () => ({ ok: false }));
    await sheet(page).getByLabel('English line').fill('Kids go first');
    await sheet(page).getByRole('button', { name: 'Show on the TVs' }).click();
    await expect(sheet(page).locator('.tv-msg-box .inc-err')).not.toBeEmpty();
    await expect(sheet(page).getByLabel('English line')).toHaveValue('Kids go first');
  });
});

test.describe('@build the message on the TV itself', () => {
  test('English beside Arabic across the top; gone when its hour passes', async ({ page }) => {
    let msg: unknown = { en: 'The track closes at 10:45 PM', ar: 'تغلق الحلبة الساعة 10:45 م', until: null };
    let etag = 'e1';
    await page.route('**://*.supabase.co/**', (route) => route.fulfill({ status: 200, headers: cors, body: JSON.stringify({
      state: 'paired', etag, now: `${DAY}T15:00:00Z`, area: 'hm', label: null, chart: null, kids_max: 144, rows: [], msg,
      sessions: [{ id: DAY, title: 'Sunday ride', title_ar: null, date: DAY, day: 'Sunday' }] }) }));
    await page.addInitScript(() => localStorage.setItem('mm_tv_token', 'tok-0123456789abcdef0123456789'));
    await page.goto('/display.html');
    await expect(page.locator('.tv-msg')).toContainText('The track closes at 10:45 PM');
    await expect(page.locator('.tv-msg-ar')).toHaveAttribute('dir', 'rtl');
    msg = null; etag = 'e2';
    await expect(page.locator('.tv-msg')).toHaveCount(0, { timeout: 15000 });
  });
});
