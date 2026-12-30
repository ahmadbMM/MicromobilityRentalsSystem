import { test, expect, type Page } from '@playwright/test';
import { stubSupabase, unlockStaff, waitForSb } from './helpers/supabase';

// Planning ahead on the Sessions page: the usual sessions a week misses, what is still missing on the next days, the
// marked days, the table as boxes and the rain warning when the forecast passes staff's limit.
// The day is held at Tuesday 5 January 2027, 13:00 in Riyadh.
export const NOW = new Date('2027-01-05T10:00:00Z');
const night = (id: string, extra: Record<string, unknown> = {}) => ({
  id, session_date: id.slice(0, 10), day: 'Tuesday', status: 'open', capacity: 20, created_at: 1,
  bike_slots: '{"_time":"21:00 - 23:00","_total":20}', title: '', location: '', draft: false, opens_at: null, ...extra,
});
async function open(page: Page, sessions: unknown[], path = '/sessions', more: Record<string, unknown> = {}) {
  await page.clock.setFixedTime(NOW);
  await stubSupabase(page, { sessions, ...more });
  await unlockStaff(page);
  await page.goto(path);
  await waitForSb(page);
  await page.waitForFunction(`S.dataLoaded&&S.staffTab==='sessions'`);
}
const posts = (page: Page) => {
  const l: string[] = [];
  page.on('request', (r) => { if (r.method() === 'POST' && /\/rest\/v1\/sessions/.test(r.url())) l.push(r.postData() || ''); });
  return l;
};

test.describe('@staff:sessions planning ahead', () => {
  test('a usual session missing from the week is a dashed place, and a tap makes it as a draft', async ({ page }) => {
    const made = posts(page);
    await open(page, [night('2027-01-05'), night('2027-01-07', { day: 'Thursday' }), night('2027-01-14', { day: 'Thursday' })]);
    await page.evaluate(`S.sessView='cal';S._n6rCalMode='week';_n6rWkMove(7)`);
    const ghosts = page.locator('#tab-sessions .spl-ghost');
    await expect(ghosts).toHaveCount(1); // Thursday's is there already
    await expect(ghosts).toContainText('as last week');
    await expect(page.locator('.n6r-wk-day[data-day="2027-01-12"] .spl-ghost')).toHaveCount(1);
    expect(made).toHaveLength(0);
    await ghosts.click();
    await expect.poll(() => made.length).toBe(1);
    const row = JSON.parse(made[0]);
    expect((Array.isArray(row) ? row[0] : row)).toMatchObject({ session_date: '2027-01-12', status: 'closed', draft: true });
  });

  test('a one-off event is not offered again, and a day staff took a session off is left alone', async ({ page }) => {
    await open(page, [night('2027-01-05'), night('2027-01-12', { status: 'deleted' }), night('2027-01-06-ev', { ride_kind: 'event', event_kind: 'community', title: 'Test Fair' })]);
    await page.evaluate(`S.sessView='cal';S._n6rCalMode='week';_n6rWkMove(7)`);
    await expect(page.locator('.n6r-wk-day[data-day="2027-01-12"]')).toBeVisible();
    await expect(page.locator('#tab-sessions .spl-ghost')).toHaveCount(0);
  });
});
