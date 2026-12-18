import { test, expect, type Page } from '@playwright/test';
import { stubSupabase, loginCustomer, waitForSb, rateGateOn } from './helpers/supabase';

// After a ride is checked out or its bike returned (status done), the next time the rider opens the
// site a rating page takes the screen and cannot be skipped, like a correction request (the owner,
// 2026-10-03): no Cancel, no backdrop, no Escape, moving about keeps it, Log out is the only way off.
// A circuit / Petromin ride asks service and bike (2026-11-03); a Saturday social ride asks the ride, the
// bike, the breakfast and overall, and a ride or breakfast of 8 or under opens its parts (2026-11-18).
// Every score is required, and one of 8 or under needs a reason.
const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Riyadh' });
// The Saturday rides below are dated the day before: on a Saturday ride's own day the restaurant is asked apart, later, so
// its form had no breakfast question and these failed whenever the suite ran on a Saturday in Riyadh (2026-12-19).
const dayBefore = new Date(Date.parse(today + 'T12:00:00Z') - 86_400_000).toISOString().slice(0, 10);
const open = (page: Page) => page.evaluate(`!!S._rg&&document.getElementById('rate-modal').style.display==='block'`);
const qs = (page: Page) => page.locator('#rate-modal .rg-q').evaluateAll((els) => els.map((e) => e.id.replace('rgq-', '')));
const row = (id: string, date: string, extra: Record<string, unknown> = {}) => ({
  id, name: 'Spec Rider', customer_id: 'c1', session_id: 's-' + date, session_day: 'Friday', session_date: date, queue_num: 1,
  status: 'done', paid: true, price: 30, checked_out_at: date + 'T11:00:00Z', registered_at: date + 'T10:00:00Z', ...extra,
});
const sess = (date: string, extra: Record<string, unknown> = {}) => ({ id: 's-' + date, day: 'Friday', session_date: date, capacity: 12, status: 'open', created_at: 1, ...extra });
async function boot(page: Page, sessions: unknown[], queue: unknown[]) {
  await stubSupabase(page, { sessions, queue_entries: queue, 'rpc:my_bookings': queue, 'rpc:customer_booking_update': true });
  await rateGateOn(page);
  await loginCustomer(page, { id: 'c1' });
  await page.goto('/');
  await waitForSb(page);
  const calls: { p_patch: Record<string, unknown> }[] = [];
  page.on('request', (r) => { if (r.url().includes('/rest/v1/rpc/customer_booking_update')) { try { calls.push(r.postDataJSON()); } catch { /* */ } } });
  await page.evaluate(`S.view='customer'; setCustTab('myrides')`);
  return calls;
}

test('a circuit ride: an unskippable page asks service and bike, and why for 6 or under (the Saturday ride keeps 8)', async ({ page }) => {
  const calls = await boot(page, [sess(today)], [row('q1', today)]);
  expect(await open(page)).toBe(true);
  expect(await qs(page)).toEqual(['service', 'bike']);
  const m = page.locator('#rate-modal');
  await expect(m.locator('.gate-out')).toHaveText('Log out'); // the only way off: no Cancel
  // Escape, a tab change and the backdrop leave it up
  await page.keyboard.press('Escape');
  await page.evaluate(`setCustTab('register')`);
  await m.locator('.auth-backdrop').click({ position: { x: 3, y: 3 } });
  expect(await open(page)).toBe(true);
  // nothing picked: every question asks for a score
  await m.locator('.pg-btn').click();
  await expect(m.locator('.rg-q.err')).toHaveCount(2);
  await m.locator('#rgq-service .rg-b[data-v="9"]').click();
  await m.locator('#rgq-bike .rg-b[data-v="7"]').click();
  await expect(m.locator('.rg-why')).toHaveCount(0); // a 7 is not asked why on a rental since 2026-10-11 (the page is shorter)
  await expect(m.locator('.pg-sub')).toHaveCount(0); // no instruction line (the user, 2026-11-09)
  await expect(m.locator('#rgq-bike .rg-ends')).toHaveText(/Poor\s*Great/); // which end is good
  await expect(m.locator('.rg-kicker')).toHaveCount(0);
  await m.locator('#rgq-bike .rg-b[data-v="6"]').click();
  await expect(m.locator('.rg-why')).toHaveCount(1); // only the 6 asks why
  await expect(m.locator('#rgq-bike .rg-why-l')).toContainText('6');
  await m.locator('.pg-btn').click();
  await expect(m.locator('.rg-q.err')).toHaveCount(1);
  await expect(m.locator('#rgq-bike.err')).toBeVisible();
  expect(calls.length).toBe(0);
  await m.locator('#rgw-bike').fill('Gears slipped');
  await m.locator('#rate-note').fill('Lovely night');
  await m.locator('.pg-btn').click();
  await expect.poll(() => calls.length).toBe(1);
  expect(calls[0].p_patch).toEqual({ rating_bike: 6, rating_exp: 9, feedback: 'Lovely night', // rating_exp: the service, its headline score
    rating_detail: { form: 'rental', s: { service: 9, bike: 6 }, why: { bike: 'Gears slipped' }, secs: expect.any(Number), lang: 'en' } }); // secs: Care (2026-12-03)
  // a 6 is at the Care line (care_low 6): the team's promise in place of the first-five-rides path (Care, A04); Done closes it
  await expect(m.locator('.rcx-fin .rg-fin-t')).toHaveText('Thank you.');
  await expect(m.locator('.rg-fin-n')).toHaveCount(0);
  await m.locator('.rg-fin .gate-out').click();
  await expect.poll(() => open(page)).toBe(false);
});

test('a Saturday social ride asks four questions, and a low ride or breakfast opens its parts', async ({ page }) => {
  const s = sess(dayBefore, { day: 'Saturday', event_kind: 'community', ride_kind: 'saturday' });
  const calls = await boot(page, [s], [row('q1', dayBefore, { session_day: 'Saturday', type_preference: 'Own', paid: false, price: 0 })]);
  expect(await open(page)).toBe(true);
  // an own bike: no bike question; the parts wait for a low score (the owner, 2026-11-18: the page was too long)
  expect(await qs(page)).toEqual(['ride', 'breakfast', 'overall']);
  const m = page.locator('#rate-modal');
  // The breakfast's answers may go to the restaurant (Vendors, 2026-10-03): one quiet line says so, under its heading.
  await expect(m.locator('#rgq-breakfast .rg-bfn')).toHaveText('Your breakfast answers may be shared with the restaurant, without your name.');
  await expect(m.locator('.rg-bfn')).toHaveCount(1);
  // a low breakfast opens its four parts, a high one closes them again
  await m.locator('#rgq-breakfast .rg-b[data-v="7"]').click();
  expect(await qs(page)).toEqual(['ride', 'breakfast', 'bf_restaurant', 'bf_atmosphere', 'bf_food', 'bf_service', 'overall']);
  await expect(m.locator('#rgq-bf_food')).toHaveClass(/rg-sub/);
  await expect(m.locator('#rgq-breakfast .rg-why')).toHaveCount(1);
  await m.locator('#rgq-breakfast .rg-b[data-v="9"]').click();
  expect(await qs(page)).toEqual(['ride', 'breakfast', 'overall']);
  await m.locator('.rg-skip').click(); // did not stay for breakfast
  expect(await qs(page)).toEqual(['ride', 'overall']);
  // an 8 on the ride (8 counts as low) opens check-in, staff and route, and asks why
  await m.locator('#rgq-ride .rg-b[data-v="8"]').click();
  expect(await qs(page)).toEqual(['ride', 'ride_checkin', 'ride_staff', 'ride_route', 'overall']);
  await expect(m.locator('#rgq-ride .rg-b[data-v="8"]')).toBeFocused(); // the page drew again, the tap keeps its place
  await m.locator('.pg-btn').click();
  await expect(m.locator('.rg-q.err')).toHaveCount(5); // the ride's reason, its three parts, overall
  expect(calls.length).toBe(0);
  await m.locator('#rgw-ride').fill('Slow start');
  for (const k of ['ride_checkin', 'ride_route', 'overall']) await m.locator(`#rgq-${k} .rg-b[data-v="10"]`).click();
  await m.locator('#rgq-ride_staff .rg-b[data-v="8"]').click();
  await m.locator('#rgw-ride_staff').fill('Hard to find at the start');
  await m.locator('.pg-btn').click();
  await expect.poll(() => calls.length).toBe(1);
  expect(calls[0].p_patch).toEqual({ rating_bike: null, rating_exp: 10, feedback: null,
    rating_detail: { form: 'social', skip_bf: true, why: { ride: 'Slow start', ride_staff: 'Hard to find at the start' },
      s: { ride: 8, ride_checkin: 10, ride_staff: 8, ride_route: 10, overall: 10 }, secs: expect.any(Number), lang: 'en' } });
  await expect(m.locator('.rg-fin .rg-fin-n')).toHaveText('1 of 5'); // a first ride: the path, then Done (F1)
  await m.locator('.rg-fin .gate-out').click();
  await expect.poll(() => open(page)).toBe(false);
});

test('a happy Saturday rider on one of our bikes answers four questions and nothing else is sent', async ({ page }) => {
  const s = sess(dayBefore, { day: 'Saturday', event_kind: 'community', ride_kind: 'saturday' });
  const calls = await boot(page, [s], [row('q1', dayBefore, { session_day: 'Saturday', paid: false, price: 0 })]);
  expect(await open(page)).toBe(true);
  expect(await qs(page)).toEqual(['ride', 'ride_bike', 'breakfast', 'overall']);
  const m = page.locator('#rate-modal');
  await expect(m.locator('#rgq-ride_bike')).not.toHaveClass(/rg-sub/); // the bike is a question of its own now
  await expect(m.locator('#rgq-ride_bike .rg-lbl')).toHaveText('Bike');
  // a low ride's parts, opened and then closed by a better score, are not sent
  await m.locator('#rgq-ride .rg-b[data-v="5"]').click();
  await m.locator('#rgq-ride_route .rg-b[data-v="4"]').click();
  for (const k of ['ride', 'ride_bike', 'breakfast', 'overall']) await m.locator(`#rgq-${k} .rg-b[data-v="10"]`).click();
  expect(await qs(page)).toEqual(['ride', 'ride_bike', 'breakfast', 'overall']);
  await m.locator('.pg-btn').click();
  await expect.poll(() => calls.length).toBe(1);
  expect(calls[0].p_patch).toEqual({ rating_bike: 10, rating_exp: 10, feedback: null,
    rating_detail: { form: 'social', why: {}, s: { ride: 10, ride_bike: 10, breakfast: 10, overall: 10 }, secs: expect.any(Number), lang: 'en' } });
});

test('it opens by itself the moment the site opens signed in, on whatever page that is', async ({ page }) => {
  const q = [row('q1', today)];
  await stubSupabase(page, { sessions: [sess(today)], queue_entries: q, 'rpc:my_bookings': q, 'rpc:customer_booking_update': true });
  await rateGateOn(page);
  await loginCustomer(page, { id: 'c1' });
  await page.goto('/');
  await waitForSb(page);
  await expect.poll(() => open(page)).toBe(true); // no tab picked, no Bookings drawn
});

test('it waits for the next visit: a ride from an earlier day is asked about', async ({ page }) => {
  await page.clock.setSystemTime(new Date('2026-10-06T09:00:00+03:00'));
  await boot(page, [sess('2026-10-04')], [row('q1', '2026-10-04')]);
  expect(await open(page)).toBe(true);
});

test('not asked: a rated ride, a ride still out, a ride before the page went live', async ({ page }) => {
  await boot(page, [sess(today), sess('2026-09-30')], [
    row('q1', today, { rating_exp: 9, rating_detail: { form: 'rental', s: { service: 9, bike: 9, experience: 9 }, why: {} } }),
    row('q2', today, { id: 'q2', session_id: 's-' + today, queue_num: 2, status: 'active', checked_out_at: null, customer_id: 'c2' }),
    row('q3', '2026-09-30'),
  ]);
  expect(await open(page)).toBe(false);
});

test('a quick score with tags (the old form) asks again, the bike filled in', async ({ page }) => {
  await boot(page, [sess(today)], [row('q1', today, { rating_bike: 10, rating_exp: 9, rating_tags: ['route', 'fun'] })]);
  expect(await open(page)).toBe(true);
  expect(await page.evaluate(`S._rg.s`)).toEqual({ bike: 10 });
});

test('a ride still out does not ask', async ({ page }) => {
  await boot(page, [sess(today)], [row('q1', today, { status: 'active', checked_out_at: null })]);
  expect(await open(page)).toBe(false);
});

// Run for Her is a run (the owner, 2026-10-17): no bike question and no "ride" on its page, even when
// the run's session is not in the list (its id, '<date>-rh', says it is a run).
for (const loaded of [true, false]) test(`Run for Her asks service only, no bike, and says run${loaded ? '' : ' (session not loaded)'}`, async ({ page }) => {
  const id = today + '-rh';
  const s = { ...sess(today, { day: 'Saturday', event_kind: 'community', ride_kind: 'runher', location: 'JYC' }), id };
  const calls = await boot(page, loaded ? [s] : [], [row('q1', today, { session_id: id, session_day: 'Saturday', paid: false, price: 0, run_km: 5 })]);
  expect(await open(page)).toBe(true);
  expect(await qs(page)).toEqual(['service']);
  const m = page.locator('#rate-modal');
  await expect(m.locator('#rate-title')).toHaveText('How was your run?');
  await expect(m).not.toContainText(/bike|ride/i);
  await m.locator('#rgq-service .rg-b[data-v="10"]').click();
  await m.locator('.pg-btn').click();
  await expect.poll(() => calls.length).toBe(1);
  expect(calls[0].p_patch).toEqual({ rating_bike: null, rating_exp: 10, feedback: null,
    rating_detail: { form: 'rental', s: { service: 10 }, why: {}, secs: expect.any(Number), lang: 'en' } });
  await expect(page.locator('#toast, .toast').first()).toContainText('Thanks for rating your run.');
});
