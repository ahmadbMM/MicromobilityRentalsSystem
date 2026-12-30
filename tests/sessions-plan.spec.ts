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
async function open(page: Page, sessions: unknown[], path = '/sessions', more: Record<string, unknown> = {}, then?: () => Promise<unknown>) {
  await page.clock.setFixedTime(NOW);
  await stubSupabase(page, { sessions, ...more });
  if (then) await then(); // routes of the test's own, laid over the stub's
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

  test('three days before, a draft, an empty crew and a missing place are said with the button that fixes each', async ({ page }) => {
    await open(page, [
      night('2027-01-07', { day: 'Thursday', status: 'closed', draft: true }),
      night('2027-01-08-ev', { day: 'Friday', ride_kind: 'event', event_kind: 'community', title: 'Test Fair' }),
      night('2027-01-12', { status: 'closed', draft: true }), // a week off: not yet
    ], '/sessions', { session_rota: [{ id: 'r1', session_id: '2027-01-08-ev', role: 'lead', name: 'Test Lead' }] });
    const al = page.locator('#tab-sessions .n6r-alerts');
    await expect(al).toContainText('is still a draft');
    await expect(al.locator('.spl-why')).toHaveCount(3); // Thursday: draft and crew; Friday: place
    await expect(al).toContainText('No one on the crew');
    await expect(al).toContainText('No place set');
    const kinds = await page.evaluate(`_ntKindsNow().filter(k=>k.k==='sprep').flatMap(k=>k.ids)`);
    expect(kinds).toEqual(['draft:2027-01-07', 'crew:2027-01-07', 'place:2027-01-08-ev']);
    await al.getByRole('button', { name: /^Add crew/ }).click();
    await expect(page.locator('#n6r-rn')).toBeFocused();
    await page.locator('#tab-sessions').getByRole('button', { name: /^Set the place/ }).click();
    await expect(page.locator('#sess-edit-form')).toBeVisible();
  });

  const wx = (r: number, w: number) => ({ hourly: { time: Array.from({ length: 72 }, (_, i) => `2027-01-0${5 + Math.floor(i / 24)}T${String(i % 24).padStart(2, '0')}:00`),
    precipitation_probability: Array.from({ length: 72 }, (_, i) => (i === 21 ? r : i === 15 ? 99 : 0)), wind_speed_10m: Array.from({ length: 72 }, (_, i) => (i === 22 ? w : 5)) } });
  const forecast = async (page: Page, r: number, w: number) => {
    const asked: string[] = [];
    await page.route(/api\.open-meteo\.com/, (route) => {
      const u = route.request().url(); if (/hourly=precipitation_probability,wind/.test(u)) asked.push(u);
      return route.fulfill({ json: /hourly=precipitation/.test(u) ? wx(r, w) : { daily: {} } });
    });
    return asked;
  };
  const limits = (page: Page, o: object) => page.evaluate(`S.staffOptions={...(S.staffOptions||{}),biz:${JSON.stringify(o)}};selectSessionDetail('2027-01-05')`); // the session open, as a phone shows its line only then

  test('no limit set: no forecast is asked for and no warning is offered', async ({ page }) => {
    let asked: string[] = [];
    await open(page, [night('2027-01-05')], '/sessions', {}, async () => { asked = await forecast(page, 90, 80); });
    await limits(page, {});
    await expect(page.locator('#tab-sessions .sess-ag')).toHaveCount(1);
    await expect(page.locator('#tab-sessions .spl-wx-line')).toHaveCount(0);
    expect(asked).toHaveLength(0);
  });

  test('a forecast past the limit offers the warning with the hours filled in, and only the tap writes it', async ({ page }) => {
    const patches: string[] = [];
    page.on('request', (r) => { if (r.method() === 'PATCH' && /\/rest\/v1\/sessions/.test(r.url())) patches.push(r.postData() || ''); });
    await open(page, [night('2027-01-05')], '/sessions', {}, () => forecast(page, 70, 10));
    await limits(page, { rain_pct: 60 });
    const line = page.locator('#tab-sessions .spl-wx-line');
    await expect(line).toContainText('Rain 70% likely'); // 99% at three in the afternoon is not this session's hour
    expect(await page.evaluate(`_ntKindsNow().find(k=>k.k==='swx').ids`)).toEqual(['wx:2027-01-05']);
    expect(patches).toHaveLength(0);
    await line.getByRole('button').click();
    await expect(page.locator('#rnw-ft')).toHaveValue('21:00');
    await expect(page.locator('#rnw-ut')).toHaveValue('23:00');
    expect(patches).toHaveLength(0);
    await page.locator('#confirm-modal .btn-primary').click();
    await expect.poll(() => patches.length).toBe(1);
    expect(patches[0]).toContain('_rain');
  });

  test('wind past its own limit is offered too, and says the words speak of rain', async ({ page }) => {
    await open(page, [night('2027-01-05')], '/sessions', {}, () => forecast(page, 0, 45));
    await limits(page, { wind_kmh: 40 });
    await page.locator('#tab-sessions .spl-wx-line button').click();
    await expect(page.locator('#confirm-modal')).toContainText('The forecast is wind, not rain');
  });

  test('marked days: nothing until the list is filled, then the name on the calendar', async ({ page }) => {
    await open(page, [night('2027-01-05')]);
    await page.evaluate(`S.sessView='cal';S._n6rCalMode='month';renderSessions()`);
    await expect(page.locator('.cal-cell[data-day="2027-01-05"]')).toBeVisible();
    await expect(page.locator('#tab-sessions .spl-day')).toHaveCount(0);
    await limits(page, { cal_days: [{ n: 'Test Break', a: 'إجازة تجريبية', k: 'sch', f: '2027-01-10', u: '2027-01-12' }] });
    await expect(page.locator('#tab-sessions .spl-day')).toHaveCount(3);
    await expect(page.locator('.cal-cell[data-day="2027-01-11"] .spl-day')).toHaveText('Test Break');
    await page.evaluate(`setLang('ar')`);
    await expect(page.locator('.cal-cell[data-day="2027-01-11"] .spl-day')).toHaveText('إجازة تجريبية');
  });

  test('the list in Settings starts empty, refuses a last day before the first, and saves by date', async ({ page }) => {
    const sent: string[] = [];
    page.on('request', (r) => { if (/rpc\/staff_set_biz/.test(r.url())) sent.push(r.postData() || ''); });
    await open(page, [night('2027-01-05')]);
    await page.evaluate(`setStaffTab('settings');setSettingsView('business')`);
    const card = page.locator('[data-biz-card="caldays"]');
    await expect(card.locator('.spl-dr')).toHaveCount(0);
    await card.locator('#biz-cal_days-add').click();
    await card.locator('[data-sd="n"]').fill('Test Day');
    await card.locator('[data-sd="f"]').fill('2027-02-22');
    await card.locator('[data-sd="u"]').fill('2027-02-20');
    await card.locator('#biz-save-caldays').click();
    await expect(card.locator('#biz-err-caldays')).toContainText('before the first');
    expect(sent).toHaveLength(0);
    await card.locator('[data-sd="u"]').fill('2027-02-23');
    await card.locator('#biz-save-caldays').click();
    await expect.poll(() => sent.length).toBe(1);
    expect(JSON.parse(sent[0]).p_patch.cal_days).toEqual([{ n: 'Test Day', a: '', k: 'hol', f: '2027-02-22', u: '2027-02-23' }]);
  });

  test('the table as boxes: one Save writes what was typed, warns under the riders booked, and one time stays one time', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    const patches: string[] = [];
    page.on('request', (r) => { if (r.method() === 'PATCH' && /\/rest\/v1\/sessions/.test(r.url())) patches.push(decodeURIComponent(r.url()) + ' ' + (r.postData() || '')); });
    const queue = ['a', 'b', 'c'].map((n, i) => ({ id: 'q' + n, session_id: '2027-01-12', session_date: '2027-01-12', name: 'Test ' + n, status: 'waiting', queue_num: i + 1, created_at: '2027-01-01T00:00:00Z' }));
    await open(page, [night('2027-01-12'), night('2027-01-14', { day: 'Thursday', bike_slots: '{"_time":"21:00","_total":20}' })], '/sessions', { queue_entries: queue });
    await page.evaluate(`S.sessView='table';renderSessions()`);
    await page.getByRole('button', { name: 'Edit the table' }).click();
    await expect(page.locator('#te-save')).toBeDisabled();
    await page.fill('#te-st-2027-01-14', '20:30');
    await page.fill('#te-cap-2027-01-12', '2');
    await page.locator('#te-save').click();
    await expect(page.locator('#confirm-modal')).toContainText('3'); // three booked, two places
    expect(patches).toHaveLength(0);
    await page.locator('#confirm-modal .btn-red').click();
    await expect.poll(() => patches.length).toBe(2);
    const one = patches.find((p) => p.includes('2027-01-14'))!, two = patches.find((p) => p.includes('2027-01-12'))!;
    expect(JSON.parse(JSON.parse(one.slice(one.indexOf('{'))).bike_slots)._time).toBe('20:30');
    expect(JSON.parse(two.slice(two.indexOf('{'))).capacity).toBe(2);
  });

  test('a phone has no table of boxes', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await open(page, [night('2027-01-12')]);
    await page.evaluate(`S.sessView='table';renderSessions()`);
    await expect(page.getByRole('button', { name: 'Edit the table' })).toHaveCount(0);
  });
});
