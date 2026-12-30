import { test, expect, type Page } from '@playwright/test';
import { stubSupabase, unlockStaff, waitForSb } from './helpers/supabase';

// Analytics > Ratings: the quick tags older ratings carry (2026-09-28; the rider's page no longer asks
// for them since the detailed rating, 2026-10-03), the detailed rating's questions and reasons, a table
// by ride night, and a low rating from the last week ringing the bell.
// One clock reading for every fixture: r1 and r2 end at the same moment, and two readings a millisecond
// apart ordered them by that millisecond (the newest-first list then flipped them now and then).
const T0 = Date.now();
const ago = (d: number) => new Date(T0 - d * 864e5).toISOString();
const day = (d: number) => new Date(Date.now() - d * 864e5).toLocaleDateString('en-CA', { timeZone: 'Asia/Riyadh' });
const done = (id: string, d: number, extra: Record<string, unknown>) => ({
  id, session_id: 's-' + d, session_day: 'Friday', session_date: day(d), queue_num: 1, name: 'Rider ' + id, phone: '', customer_id: 'c1',
  status: 'done', paid: true, price: 30, registered_at: ago(d + 1), checked_in_at: ago(d), checked_out_at: ago(d), ...extra,
});
const queue = [
  done('r1', 2, { rating_exp: 9, rating_bike: 8, rating_tags: ['route', 'fun'], feedback: 'Great night' }),
  done('r2', 2, { rating_exp: 3, rating_bike: 7, rating_tags: ['pace'] }),
  done('r3', 20, { rating_exp: 2, rating_bike: 2, rating_tags: ['bike'] }),
  done('r4', 1, {}), // completed, not rated yet
  done('r5', 1, { rating_exp: 10, rating_bike: 6, rating_detail: { form: 'rental', s: { service: 9, bike: 6, experience: 10 }, why: { bike: 'Gears slipped' } } }),
];
const sessions = [2, 20, 1].map((d) => ({ id: 's-' + d, day: 'Friday', session_date: day(d), capacity: 12, status: 'closed', created_at: 1 }));

test('a detailed rating (rating_detail) shows each question, its reason, and the averages by question', async ({ page }) => {
  await stubSupabase(page, { sessions, queue_entries: queue, bikes: [] });
  await unlockStaff(page);
  await page.goto('/');
  await waitForSb(page);
  await page.evaluate(`S.analyticsRange='all';setStaffTab('analytics');setAnView('ratings')`);
  const tab = page.locator('#tab-analytics');
  const card = tab.locator('.an-rgcat-card');
  await expect(card).toBeVisible();
  await expect(card.locator('.analytics-bar-row')).toHaveCount(3); // service, bike, experience of r5
  await expect(card.locator('.analytics-bar-row[data-k="bike"]')).toContainText('1 at 8 or under');
  await expect(tab.locator('.an-rg-why')).toHaveText('Gears slipped');
});

// A rental has asked service and bike only since 2026-11-03: rating_exp holds its service score, and says so.
test('a rating with no experience shows its service as the headline; an older one keeps Experience, and every report reads both', async ({ page }) => {
  const q = [
    done('n1', 1, { rating_exp: 7, rating_bike: 6, rated_at: ago(0.1), rating_detail: { form: 'rental', s: { service: 7, bike: 6 }, why: {} } }),
    done('n2', 1, { rating_exp: 9, rated_at: ago(0.2), rating_detail: { form: 'rental', s: { service: 9 }, why: {} } }), // own bike or no bike: service only
    done('o1', 2, { rating_exp: 10, rating_bike: 8, rated_at: ago(0.3), rating_detail: { form: 'rental', s: { service: 5, bike: 8, experience: 10 }, why: {} } }),
  ];
  await stubSupabase(page, { sessions, queue_entries: q, bikes: [] });
  await unlockStaff(page);
  await page.goto('/');
  await waitForSb(page);
  await page.evaluate(`S.analyticsRange='all';setStaffTab('analytics');setAnView('ratings')`);
  const tab = page.locator('#tab-analytics'), scores = tab.locator('.an-rate-card .an-rate-scores');
  await expect(scores.nth(0)).toContainText('Service');
  await expect(scores.nth(0)).not.toContainText('Experience');
  await expect(scores.nth(1)).toContainText('Service');
  await expect(scores.nth(2)).toContainText('Experience');
  await expect(tab.locator('.an-bysess-card thead')).toContainText('Avg rating');
  await expect(tab.locator(`.an-bysess-card tbody tr[data-day="${day(1)}"]`)).toContainText('2/2');
  await expect(tab.locator('.an-rgcat-card .analytics-bar-row[data-k="experience"]')).toHaveCount(1); // the older rating's still counts
  await expect(tab.locator('.an-rgcat-card .analytics-bar-row[data-k="service"]')).toContainText('7.0');
  // the reports' headline: the service where no overall or experience was asked
  expect(await page.evaluate(`_rrRows().map(r=>[r.e.id,_rrHead(r)]).sort()`)).toEqual([['n1', 7], ['n2', 9], ['o1', 10]]);
  expect(await page.evaluate(`_rrFormQs('rental')`)).toEqual(['service', 'bike', 'experience']); // the older ones stay reportable
});

test('every rating lists the time it was given, the most recent first; an older one shows its ride end, marked', async ({ page }) => {
  const q = [...queue, done('r6', 30, { rating_exp: 7, rated_at: ago(0.01) })]; // the oldest ride, rated a few minutes ago
  await stubSupabase(page, { sessions: [...sessions, { id: 's-30', day: 'Friday', session_date: day(30), capacity: 12, status: 'closed', created_at: 1 }], queue_entries: q, bikes: [] });
  await unlockStaff(page);
  await page.goto('/');
  await waitForSb(page);
  await page.evaluate(`S.analyticsRange='all';setStaffTab('analytics');setAnView('ratings')`);
  const cards = page.locator('#tab-analytics .an-rate-card');
  await expect(cards.first()).toContainText('Rider r6'); // rated last, so first, though its ride is the oldest
  await expect(cards.first().locator('.an-rate-when')).toHaveText(/^Rated /);
  await expect(cards.first().locator('.an-rate-approx')).toHaveCount(0);
  await expect(cards.nth(1).locator('.an-rate-when.an-rate-approx')).toContainText('rating time not recorded');
  const names = await cards.locator('.an-name13').allTextContents();
  expect(names.slice(1)).toEqual(['Rider r5', 'Rider r1', 'Rider r2', 'Rider r3']); // the rest by their ride's end, newest first
});

test.describe('staff', () => {
  async function boot(page: Page, extra: Record<string, unknown> = {}) {
    await stubSupabase(page, { sessions, queue_entries: queue, bikes: [], ...extra });
    await unlockStaff(page);
    await page.goto('/');
    await waitForSb(page);
  }
  test('Analytics has a Ratings view with the tag breakdown, the table by ride and each rating\'s tags', async ({ page }) => {
    await boot(page);
    await page.evaluate(`S.analyticsRange='all';setStaffTab('analytics');setAnView('ratings')`);
    const tab = page.locator('#tab-analytics');
    await expect(tab.locator('.an-nav-btn.active')).toHaveText('Ratings');
    const tags = tab.locator('.an-tags-card');
    await expect(tags).toBeVisible();
    await expect(tags.locator('.analytics-bar-row')).toHaveCount(4); // route, fun, pace, bike
    await expect(tags.locator('.analytics-bar-row').first()).toContainText(/Route|Fun|Pace|Bike/);
    const by = tab.locator('.an-bysess-card');
    await expect(by).toBeVisible();
    await expect(by.locator('tbody tr')).toHaveCount(3); // the three nights with a rating
    await expect(by.locator(`tbody tr[data-day="${day(2)}"]`)).toContainText('2/2'); // both riders of that night rated
    await expect(by.locator(`tbody tr[data-day="${day(2)}"]`)).toContainText('▼1'); // one low score that night
    await expect(tab.locator('.an-rate-tags').first()).toBeVisible();
    // the overview no longer carries the ratings block; the Ratings view does
    await page.evaluate(`setAnView('overview')`);
    await expect(tags).toBeHidden();
  });

  // Care (2026-12-03, migration 20261203160000): the lowrate kind is Care's now - one line per case still New (the server opens
  // one for every rating at or under care_low), one more once it is past its 24 hours; it leads to Care. tests/care.spec.ts.
  test('the bell rings once a New care case and leads to Care', async ({ page }) => {
    const c = (id: number, status: string, due: string) => ({ id, status, due_at: due, created_at: '2026-01-01T00:00:00Z', score: 3, rider_name: `R${id}` });
    await boot(page, { 'rpc:staff_care_cases': [c(1, 'new', '2999-01-01T00:00:00Z'), c(2, 'new', '2000-01-01T00:00:00Z'), c(3, 'contacted', '2000-01-01T00:00:00Z')] });
    await page.evaluate(`S._crCAt=0;_crCount(true)`);
    await expect.poll(() => page.evaluate(`(_ntKinds().find(k=>k.k==='lowrate')||{ids:[]}).ids.sort()`)).toEqual(['1', '2', 'o2']);
    expect(await page.evaluate(`JSON.stringify(_ntKinds().find(k=>k.k==='lowrate').go)`)).toBe('["setStaffTab","care"]');
  });

  // A session's rating has no experience question since 2026-11-03: a low bike alone rings the bell (the owner, 2026-11-04).
  test('a session rated low on its bike counts as low; an older rating and a Saturday ride read as before', async ({ page }) => {
    const rental = (s: Record<string, number>) => ({ rating_exp: s.experience || s.service, rating_bike: s.bike || null, rating_detail: { form: 'rental', s, why: {} } });
    const q = [
      done('lowbike', 1, rental({ service: 9, bike: 3 })),
      done('lowsvc', 1, rental({ service: 3, bike: 9 })),
      done('fine', 1, rental({ service: 9, bike: 8 })),
      done('svconly', 1, rental({ service: 9 })),
      done('older', 1, rental({ service: 9, bike: 3, experience: 9 })), // asked its experience: it reads that, as it did
      done('satride', 1, { rating_exp: 9, rating_bike: 2, rating_detail: { form: 'social', s: { overall: 9, ride_bike: 2 }, why: {} } }),
    ];
    await stubSupabase(page, { sessions, queue_entries: q, bikes: [] });
    await unlockStaff(page);
    await page.goto('/');
    await waitForSb(page);
    const low = await page.evaluate(`getQueue().filter(e=>_rgLowest(e)>0&&_rgLowest(e)<=4).map(e=>[e.id,_rgLowest(e)])`) as Array<[string, number]>;
    expect(low.sort()).toEqual([['lowbike', 3], ['lowsvc', 3]]);
    await page.evaluate(`S.analyticsRange='all';setStaffTab('analytics');setAnView('ratings')`);
    await expect(page.locator(`#tab-analytics .an-bysess-card tbody tr[data-day="${day(1)}"]`)).toContainText('▼3'); // lowbike, lowsvc and fine (8): low is the Settings mark, 8 unless changed (full review 2026-12-22, app73-5)
  });
});
