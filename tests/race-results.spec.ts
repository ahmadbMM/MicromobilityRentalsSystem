import { test, expect, type Page } from '@playwright/test';
import * as fs from 'fs';
import * as path from 'path';
import { stubSupabase, unlockStaff, loginCustomer, waitForSb, type Fixtures } from './helpers/supabase';

// Race results (the user, 2026-12-01: "share race/competition results Like announce race arabia or victory lap results or
// masafat maybe as an announcement when they enter the website or login and they can find it in other places too";
// migration 20261201130000). Riders: the start-up pop-up (results_popup, marked seen with result_seen), Account > Results
// (results_list, result_get), a past booking's Results button, the Community card. Staff: People > Results
// (/race-results). Every function is stubbed here as the migration answers it.

const J = { 'access-control-allow-origin': '*', 'content-type': 'application/json' };
type Row = Record<string, unknown>;
type Call = { fn: string; body: Row };
const d = (n: number) => new Date(Date.now() + n * 864e5).toLocaleDateString('en-CA', { timeZone: 'Asia/Riyadh' });
const sess = (date: string, o: Row = {}) => ({ id: date, day: 'Friday', session_date: date, capacity: 20, status: 'open', created_at: 1,
  title: 'Night ride', bike_slots: '{"_time":"19:00 - 21:00"}', ...o });
const qrow = (id: string, sid: string, date: string) => ({ id, name: 'Spec Rider', customer_id: 'c1', session_id: sid, session_day: 'Friday',
  session_date: date, queue_num: 1, status: 'done', paid: true, price: 0, checked_out_at: date + 'T18:00:00Z', registered_at: date + 'T15:00:00Z',
  rating_exp: 9, rating_bike: 9 });
const post = (id: number, o: Row = {}): Row => ({ id, event: 'Race Arabia 2026', event_ar: 'ريس أرابيا 2026', title: 'Our riders on the podium',
  title_ar: 'دراجونا على منصة التتويج', date: '2026-11-28', link: 'https://example.com/results', photo: false, sessions: [], rows: 2,
  members_only: false, published_at: '2026-11-30T10:00:00Z', ...o });
const whole = (id: number, o: Row = {}): Row => ({ ...post(id), body: 'Well done to everyone who raced.', body_ar: 'أحسنتم جميعاً.',
  standings: [{ p: '1', n: 'Sara Abdulrahman Al Qahtani', c: 'Women 20 km', t: '00:41:12' }, { p: '2', n: 'Omar Khalid', c: 'Men 40 km', t: '01:05:40' }],
  photo_url: null, ...o });

async function riderDb(page: Page, answers: Record<string, unknown>, calls: Call[]) {
  await page.route(/\/rest\/v1\/rpc\/(results_popup|result_seen|results_list|result_get|my_results|result_claim|result_claim_cancel|result_link_seen)\b/, async (route) => {
    const fn = /rpc\/(\w+)/.exec(route.request().url())![1];
    let body: Row = {};
    try { body = route.request().postDataJSON() as Row; } catch { /* none */ }
    calls.push({ fn, body });
    const a = answers[fn];
    return route.fulfill({ status: 200, headers: J, body: JSON.stringify((typeof a === 'function' ? (a as (b: Row) => unknown)(body) : a) ?? { ok: true }) });
  });
}
async function rider(page: Page, answers: Record<string, unknown>, calls: Call[], fx: Fixtures = {}, name = 'Spec Rider') {
  const q = (fx.queue_entries as Row[]) || [];
  await stubSupabase(page, { bikes: [], customers: [], 'rpc:my_bookings': q, ...fx });
  await riderDb(page, answers, calls);
  await loginCustomer(page, { id: 'c1', name });
  await page.goto('/');
  await waitForSb(page);
}
const pop = (page: Page) => page.locator('#confirm-modal .rsl-box');

test.describe('@customer:account race results, the rider', () => {
  test('a new post pops up once after sign-in, with its places and full names, and is marked seen', async ({ page }) => {
    const calls: Call[] = [];
    await rider(page, { results_popup: { ok: true, item: whole(7), sessions: {}, latest: post(7) } }, calls);
    await expect(pop(page)).toBeVisible();
    await expect(pop(page).locator('#rsl-pop-t')).toHaveText('Our riders on the podium');
    await expect(pop(page).locator('.rsl-ev')).toContainText('Race Arabia 2026');
    await expect(pop(page).locator('.rsl-tab tbody tr')).toHaveCount(2);
    await expect(pop(page).locator('.rsl-tab tbody tr').first()).toContainText('Sara Abdulrahman Al Qahtani');
    await expect(pop(page).locator('.rsl-tab thead th')).toHaveText(['Place', 'Name', 'Category', 'Time']);
    await expect(pop(page).locator('a.rsl-full')).toHaveAttribute('href', 'https://example.com/results');
    await expect.poll(() => calls.filter((c) => c.fn === 'result_seen').map((c) => c.body.p_rid)).toEqual([7]);
    expect(calls.filter((c) => c.fn === 'results_popup')).toHaveLength(1);
    await pop(page).locator('.rsl-ok').click();
    await expect(pop(page)).toHaveCount(0);
    // the chain runs again (a later refresh): the same post does not come back in this page life
    await page.evaluate(`_forceRatingPrompt()`);
    await expect(pop(page)).toHaveCount(0);
  });

  test('Arabic shows the Arabic text staff wrote', async ({ page }) => {
    const calls: Call[] = [];
    await page.addInitScript(() => localStorage.setItem('cq_lang', 'ar'));
    await rider(page, { results_popup: { ok: true, item: whole(7), sessions: {}, latest: post(7) } }, calls);
    await expect(pop(page).locator('#rsl-pop-t')).toHaveText('دراجونا على منصة التتويج');
    await expect(pop(page).locator('.rsl-tab thead th').first()).toHaveText('المركز');
  });

  test('nothing new: no pop-up; Account > Results lists every post and opens one', async ({ page }) => {
    const calls: Call[] = [];
    await rider(page, {
      results_popup: { ok: true, item: null, sessions: {}, latest: post(7) },
      results_list: { ok: true, items: [post(7), post(5, { event: 'Victory Lap', title: 'Victory Lap results', date: '2026-10-30' })], signed_in: true },
      result_get: { ok: true, item: whole(5, { event: 'Victory Lap', title: 'Victory Lap results' }) },
    }, calls);
    await expect.poll(() => calls.filter((c) => c.fn === 'results_popup').length).toBe(1);
    await expect(pop(page)).toHaveCount(0);
    await page.evaluate(`setCustTab('account','results')`);
    const pg = page.locator('#rsl-page');
    await expect(pg.locator('.rsl-item')).toHaveCount(2);
    await expect(pg.locator('.rsl-item').nth(1)).toContainText('Victory Lap results');
    expect(calls.find((c) => c.fn === 'results_list')!.body.p_token).toBe('tok-spec');
    // the page is over the whole screen, and a post opens in it (not in a pop-up)
    await expect(page.locator('#rsl-pg')).toBeVisible();
    await expect(page.locator('#rsl-pg-t')).toHaveText('Results');
    await pg.locator('.rsl-item').nth(1).click();
    await expect(pop(page)).toHaveCount(0);
    await expect(pg.locator('.rsb-title')).toHaveText('Victory Lap results');
    await expect(pg.locator('.rsl-tab tbody tr')).toHaveCount(2);
    await expect(pg.locator('a.rsl-full')).toHaveAttribute('href', 'https://example.com/results');
    // Back: the list, then off the page, and Account is on its menu again
    await page.locator('.rsl-pg-x').click();
    await expect(pg.locator('.rsl-item')).toHaveCount(2);
    await page.locator('.rsl-pg-x').click();
    await expect(page.locator('#rsl-pg')).toHaveCount(0);
    await expect.poll(() => page.evaluate(`_accPage()`)).toBeNull();
    expect(calls.find((c) => c.fn === 'result_get')!.body).toMatchObject({ p_rid: 5, p_id: 'c1', p_token: 'tok-spec' });
  });

  test('a members-only post a rider may not read says so', async ({ page }) => {
    const calls: Call[] = [];
    await rider(page, { result_get: { ok: false, error: 'members' } }, calls);
    await page.evaluate(`_rslOpen('9')`);
    await expect(page.locator('#rsl-page .rsl-note')).toHaveText('This post is no longer available.');
  });

  test('a past booking of a session with a post carries Results; the Community card shows the newest post', async ({ page }) => {
    const a = d(-3), b = d(-6), calls: Call[] = [];
    await rider(page, {
      results_popup: { ok: true, item: null, sessions: { [a]: 7 }, latest: post(7) },
      result_get: { ok: true, item: whole(7) },
    }, calls, { sessions: [sess(a), sess(b)], queue_entries: [qrow('q1', a, a), qrow('q2', b, b)] });
    await expect.poll(() => calls.filter((c) => c.fn === 'results_popup').length).toBe(1);
    await page.evaluate(`goCustomer('myrides')`);
    const tab = page.locator('#tab-myrides');
    const open = async (sid: string) => { const s = tab.locator(`#wl-${sid} .wl-strip`); if (await s.count()) await s.click(); };
    await open(a);
    await expect(tab.locator(`#wl-${a} .rsl-btn`)).toHaveText(/See results/);
    await tab.locator(`#wl-${a} .rsl-btn`).click();
    await expect(page.locator('#rsl-page .rsb-title')).toHaveText('Our riders on the podium');
    await page.keyboard.press('Escape'); // the list
    await page.keyboard.press('Escape'); // off the page
    await expect(page.locator('#rsl-pg')).toHaveCount(0);
    await open(b);
    await expect(tab.locator(`#wl-${b} .rsl-btn`)).toHaveCount(0);
    const card = await page.evaluate(`_rslHubCard()`);
    expect(card).toContain('Latest results');
    expect(card).toContain('Our riders on the podium');
  });

  test('signed out: nothing is asked', async ({ page }) => {
    const calls: Call[] = [];
    await stubSupabase(page, { bikes: [], customers: [] });
    await riderDb(page, {}, calls);
    await page.goto('/');
    await waitForSb(page);
    await page.evaluate(`_forceRatingPrompt()`);
    await page.waitForTimeout(300);
    expect(calls).toHaveLength(0);
  });
});

// ── The results board: a post's whole race (2026-12-06, migration 20261206210000) ─────────────────────────────────────
const leg = (t: string, pace: string, r: number, ar: number) => [t, pace, r, ar];
const detail = {
  v: 1, source: 'raceresult',
  contests: [
    { k: 'oly', name: 'Individual Olympic', name_ar: 'أولمبي فردي', team: false, link: 'https://my.raceresult.com/437828/results#3_A20A27',
      legs: ['swim', 'bike', 'run'], cert: 'https://my.raceresult.com/437828/details0/certificate/{x}/All%20Certificates', d: 'Olympic' },
    { k: 'tspr', name: 'Team Sprint', name_ar: 'سبرنت فرق', team: true, link: 'https://my.raceresult.com/437828/results#2_129C1D', d: 'Sprint' },
  ],
  rows: [
    { k: 'oly', b: '57', n: 'Feher Moussa', ag: 'M16-44', g: 'M', r: 1, gr: 1, ar: 1, t: '1:58:16',
      legs: { swim: leg('23:18', '1:27 min/100m', 1, 1), bike: leg('1:01:36', '38.9 km/h', 1, 1), run: leg('33:22', '3:23 min/km', 1, 1) } },
    { k: 'oly', b: '59', n: 'Jack Strode', ag: 'M16-44', g: 'M', r: 2, gr: 2, ar: 2, t: '2:14:16',
      legs: { swim: leg('29:44', '1:51 min/100m', 3, 2), bike: leg('1:03:46', '37.6 km/h', 3, 3), run: leg('40:46', '4:04 min/km', 2, 2) } },
    { k: 'oly', b: '39', n: 'Bachir Nasr', ag: 'M45-55', g: 'M', r: 3, gr: 3, ar: 1, t: '2:23:01',
      legs: { swim: leg('32:50', '2:03 min/100m', 5, 1), bike: leg('1:06:10', '36.3 km/h', 5, 1), run: leg('44:01', '4:24 min/km', 3, 1) } },
    { id: 'p1035', k: 'oly', b: '51', n: 'Giulia Bennici', ag: 'F16-44', g: 'F', r: 4, gr: 1, ar: 1, t: '2:28:09',
      legs: { swim: leg('35:36', '2:13 min/100m', 6, 1), bike: leg('1:06:04', '36.3 km/h', 4, 1), run: leg('46:29', '4:39 min/km', 4, 1) } },
    { id: 'p1042', x: '1042', k: 'oly', b: '42', n: 'Spec Rider', ag: 'M16-44', g: 'M', r: 5, gr: 4, ar: 3, t: '2:40:10',
      legs: { swim: leg('20:51', '1:18 min/100m', 0, 0), bike: leg('1:12:09', '33.3 km/h', 6, 4), run: leg('1:07:10', '6:43 min/km', 6, 4) } },
    // the database's own key order (run, bike, swim): the board puts the race's order back
    { id: 'p1127', k: 'tspr', b: '26', n: 'TKS Middle School Champions', ag: '', g: '', r: 1, ar: 1, t: '1:11:04',
      legs: { run: leg('26:27', '5:12 min/km', 6, 6), bike: leg('30:56', '38.7 km/h', 2, 2), swim: leg('13:41', '2:53 min/100m', 5, 5) } },
  ],
};
const race = (o: Row = {}): Row => whole(11, { event: 'KAUST Triathlon', title: 'KAUST Triathlon 2026 results', standings: [], detailed: true, detail, ...o });

test.describe('@customer:account race results, the board', () => {
  test('the pop-up offers Find your result instead of the list; it opens the board on Account > Results', async ({ page }) => {
    const calls: Call[] = [];
    const card = { ...race() }; delete card.detail; // the pop-up's post is a card: no detail
    await rider(page, { results_popup: { ok: true, item: card, sessions: {}, latest: post(11) }, result_get: { ok: true, item: race() } }, calls);
    await expect(pop(page).locator('#rsl-pop-t')).toHaveText('KAUST Triathlon 2026 results');
    await expect(pop(page).locator('.rsl-tab')).toHaveCount(0);
    await pop(page).locator('.rsl-find').click();
    await expect(pop(page)).toHaveCount(0);
    const pg = page.locator('#rsl-page');
    await expect(pg.locator('.rsb-title')).toHaveText('KAUST Triathlon 2026 results');
    expect(calls.find((c) => c.fn === 'result_get')!.body).toMatchObject({ p_rid: 11, p_id: 'c1', p_token: 'tok-spec' });
    // the organiser's own page for each contest
    await expect(pg.locator('.rsb-orig .rsb-chip')).toHaveText(['Individual Olympic', 'Team Sprint']);
    await expect(pg.locator('.rsb-orig .rsb-chip').first()).toHaveAttribute('href', 'https://my.raceresult.com/437828/results#3_A20A27');
    // the first contest, in finish order, with a podium
    await expect(pg.locator('.rsb-tab[aria-selected="true"]')).toHaveText('Individual Olympic');
    await expect(pg.locator('.rsb-row')).toHaveCount(5);
    await expect(pg.locator('.rsb-count')).toHaveText('5 finishers');
    await expect(pg.locator('.rsb-pod li')).toHaveCount(3);
    await expect(pg.locator('.rsb-row').first()).toContainText('Feher Moussa');
    await expect(pg.locator('.rsb-row').first()).toContainText('Bib 57');
    // Your result: the account is Spec Rider
    await expect(pg.locator('.rsb-you')).toContainText('Spec Rider');
    await pg.locator('.rsb-you-row').click();
    await expect(pg.locator('.rsb-row.rsb-open')).toContainText('Spec Rider');
    await expect(pg.locator('.rsb-open .rsb-rank').first()).toContainText('5/5');
    await expect(pg.locator('.rsb-open .rsb-rank').nth(3)).toContainText('+41:54');
    await expect(pg.locator('.rsb-open .rsb-leg')).toHaveCount(3);
    await expect(pg.locator('.rsb-open .rsb-leg').nth(1)).toContainText('33.3 km/h');
    await expect(pg.locator('.rsb-open .rsb-org')).toHaveAttribute('href', 'https://my.raceresult.com/437828/results#3_A20A27');
    // against the field: behind the age group's first, the top share, each leg beside the average, the strongest leg
    await expect(pg.locator('.rsb-open .rsb-rank').nth(4)).toContainText('+41:54'); // the age group's first is the race's first
    await expect(pg.locator('.rsb-open .rsb-sum')).toContainText('Top 100%');
    await expect(pg.locator('.rsb-open .rsb-leg').first()).toContainText('faster than average');
    await expect(pg.locator('.rsb-open .rsb-leg').nth(1)).toContainText('Overall 6/5');
    await expect(pg.locator('.rsb-open .rsb-best')).toHaveCount(0); // bike and run both 6th: no one strongest leg
    await expect(pg.locator('.rsb-open .rsb-cert')).toHaveAttribute('href', 'https://my.raceresult.com/437828/details0/certificate/1042/All%20Certificates');
    // the contest in numbers
    await expect(pg.locator('.rsb-stat')).toHaveCount(6);
    await expect(pg.locator('.rsb-stat').first()).toContainText('5');
    await expect(pg.locator('.rsb-stat').first()).toContainText('1 Women · 4 Men');
    await expect(pg.locator('.rsb-stat').nth(1)).toContainText('Feher Moussa');
    await expect(pg.locator('.rsb-stat').nth(3)).toContainText('Spec Rider'); // the fastest swim
    // Back: every post
    await page.locator('.rsl-pg-x').click();
    await expect(pg.locator('.rsb-title')).toHaveCount(0);
  });

  test('search by name or bib across every contest; filters, a leg sort and the team tab', async ({ page }) => {
    const calls: Call[] = [];
    await rider(page, { results_popup: { ok: true, item: null, sessions: {}, latest: post(11) }, result_get: { ok: true, item: race() } }, calls);
    await page.evaluate(`setCustTab('account','results')`);
    await page.evaluate(`_rslOpen('11')`);
    const pg = page.locator('#rsl-page'), q = pg.locator('#rsb-q');
    await expect(pg.locator('.rsb-row')).toHaveCount(5);
    await q.fill('giu');
    await expect(pg.locator('.rsb-row')).toHaveCount(1);
    await expect(pg.locator('.rsb-row')).toContainText('Giulia Bennici');
    await expect(pg.locator('.rsb-pod')).toHaveCount(0);
    await expect(q).toBeFocused();
    await q.fill('26');
    await expect(pg.locator('.rsb-row')).toHaveCount(1);
    await expect(pg.locator('.rsb-row')).toContainText('TKS Middle School Champions');
    await expect(pg.locator('.rsb-row')).toContainText('Team Sprint');
    await q.fill('nobody here');
    await expect(pg.locator('.rsl-note')).toHaveText('No one matches your search.');
    await q.fill('');
    // women: Giulia first, place 1 among women
    await pg.locator('.rsb-pill', { hasText: 'Women' }).click();
    await expect(pg.locator('.rsb-row')).toHaveCount(1);
    await expect(pg.locator('.rsb-row .rsb-place')).toHaveText('1');
    await pg.locator('.rsb-pill', { hasText: 'All' }).first().click();
    await pg.locator('.rsb-sel select').selectOption('M45-55');
    await expect(pg.locator('.rsb-row')).toHaveCount(1);
    await expect(pg.locator('.rsb-row')).toContainText('Bachir Nasr');
    await pg.locator('.rsb-sel select').selectOption('');
    // sort by swim: the fastest swimmer first, with his swim time
    await pg.locator('.rsb-pill', { hasText: 'Swim' }).click();
    await expect(pg.locator('.rsb-row').first()).toContainText('Spec Rider');
    await expect(pg.locator('.rsb-row').first().locator('.rsb-c-on:visible')).toHaveText('20:51');
    // the team contest has no gender or age-group filters
    await pg.locator('.rsb-tab', { hasText: 'Team Sprint' }).click();
    await expect(pg.locator('.rsb-row')).toHaveCount(1);
    await expect(pg.locator('.rsb-sel')).toHaveCount(0);
    await expect(pg.locator('.rsb-pill', { hasText: 'Women' })).toHaveCount(0);
    await pg.locator('.rsb-row-b').click();
    await expect(pg.locator('.rsb-open .rsb-leg-n')).toHaveText([/^Swim/, /^Bike/, /^Run/]);
    await expect(pg.locator('.rsb-open .rsb-best')).toHaveText('Strongest leg'); // the bike, 2nd of the teams
  });

  test('Account > Results marks a searchable post; Arabic names the contests in Arabic', async ({ page }) => {
    const calls: Call[] = [];
    await page.addInitScript(() => localStorage.setItem('cq_lang', 'ar'));
    await rider(page, {
      results_popup: { ok: true, item: null, sessions: {}, latest: post(11) },
      results_list: { ok: true, items: [post(11, { detailed: true }), post(5)], signed_in: true },
      result_get: { ok: true, item: race() },
    }, calls);
    await page.evaluate(`setCustTab('account','results')`);
    const pg = page.locator('#rsl-page');
    await expect(pg.locator('.rsl-item').first().locator('.rsl-item-s')).toHaveText('ابحث بالاسم أو رقم الصدرية');
    await expect(pg.locator('.rsl-item').nth(1).locator('.rsl-item-s')).toHaveCount(0);
    await pg.locator('.rsl-item').first().click();
    await expect(pg.locator('.rsb-tab')).toHaveText(['أولمبي فردي', 'سبرنت فرق']);
    await expect(pg.locator('#rsb-q')).toHaveAttribute('placeholder', 'ابحث بالاسم أو رقم الصدرية');
  });
});

// ── Results linked to the account (2026-12-06, migration 20261206230000) ─────────────────────────────────────────────
const lcard = (link: number, row: number, o: Row = {}): Row => ({ link, status: 'linked', legs: [], at: '2026-12-06T10:00:00Z',
  result: { id: 11, event: 'KAUST Triathlon', event_ar: null, title: 'KAUST Triathlon 2026 results', title_ar: null, date: '2026-12-04' },
  contest: detail.contests.find((c) => c.k === detail.rows[row].k), row: detail.rows[row], n: 5, ng: 4, nag: 3, first_t: '1:58:16', ...o });

test.describe('@customer:account race results, linked to the account', () => {
  test('My results above the posts: personal bests, a card per result that opens the board on its row, a waiting ask taken back', async ({ page }) => {
    const calls: Call[] = [];
    await rider(page, {
      results_popup: { ok: true, item: null, sessions: {}, latest: post(11) },
      results_list: { ok: true, items: [post(11, { detailed: true })], signed_in: true },
      my_results: { ok: true, items: [lcard(31, 4), lcard(32, 5, { status: 'claimed', legs: ['bike'], n: 1 })] },
      result_get: { ok: true, item: race({ mine: [{ link: 31, row: 'p1042', legs: [], status: 'linked' }] }) },
    }, calls);
    await page.evaluate(`setCustTab('account','results')`);
    const pg = page.locator('#rsl-page'), box = pg.locator('#rsm-box');
    await expect(box.locator('.rsm-card')).toHaveCount(2);
    expect(calls.find((c) => c.fn === 'my_results')!.body).toMatchObject({ p_id: 'c1', p_token: 'tok-spec' });
    // personal bests: the linked race only, its finish and each leg, under its distance
    await expect(box.locator('.rsm-pb h4')).toHaveText(['Olympic']);
    await expect(box.locator('.rsm-pb .rsb-stat')).toHaveCount(4);
    await expect(box.locator('.rsm-pb .rsb-stat').first()).toContainText('2:40:10');
    await expect(box.locator('.rsm-pb .rsb-stat').nth(1)).toContainText('20:51');
    // the cards: the race, the contest, the place out of how many; a relay shows the team and the rider's own leg
    await expect(box.locator('.rsm-card').first()).toContainText('KAUST Triathlon');
    await expect(box.locator('.rsm-card').first()).toContainText('5/5');
    await expect(box.locator('.rsm-card').nth(1)).toContainText('TKS Middle School Champions');
    await expect(box.locator('.rsm-card').nth(1)).toContainText('Bike 30:56');
    await expect(box.locator('.rsm-card').nth(1).locator('.rsb-time')).toHaveText('30:56');
    await expect(box.locator('.rsm-card').nth(1).locator('.rsm-wait')).toHaveText('Waiting for approval');
    // the ask is taken back
    await box.locator('.rsm-cancel').click();
    await expect(box.locator('.rsm-card')).toHaveCount(1);
    expect(calls.find((c) => c.fn === 'result_claim_cancel')!.body).toMatchObject({ p_link: 32 });
    // a card opens the board on the rider's row
    await box.locator('.rsm-card').click();
    await expect(pg.locator('.rsb-row.rsb-open')).toContainText('Spec Rider');
    await expect(pg.locator('.rsb-open .rsb-on-acc')).toHaveText('On your account');
    await expect(pg.locator('.rsb-you .rsb-you-row')).toContainText('Spec Rider');
    await expect(pg.locator('.rsb-ask')).toHaveCount(0);
  });

  test('This is me: a row of the rider\'s name is offered and the ask waits for staff; a relay asks for the legs; a refusal says why', async ({ page }) => {
    const calls: Call[] = [];
    await rider(page, {
      results_popup: { ok: true, item: null, sessions: {}, latest: post(11) },
      result_get: { ok: true, item: race({ mine: [] }) },
      result_claim: (b: Row) => (b.p_row === 'p1035' ? { ok: false, error: 'taken' } : { ok: true, status: 'claimed', link: 40 }),
    }, calls);
    await page.evaluate(`_rslOpen('11')`);
    const pg = page.locator('#rsl-page');
    await expect(pg.locator('.rsb-ask')).toContainText('Is this you?');
    await expect(pg.locator('.rsb-ask')).toContainText('Spec Rider');
    await expect(pg.locator('.rsb-you:not(.rsb-ask)')).toHaveCount(0);
    await pg.locator('.rsb-ask .rsb-claim').click();
    await expect.poll(() => calls.find((c) => c.fn === 'result_claim')?.body).toMatchObject({ p_id: 'c1', p_token: 'tok-spec', p_rid: 11, p_row: 'p1042', p_legs: [] });
    await expect(pg.locator('.rsb-ask')).toHaveCount(0);
    await expect(pg.locator('.rsb-you .rsm-wait')).toHaveText('Waiting for approval');
    await expect(pg.locator('.rsb-open .rsb-note')).toHaveText('Sent. It will show on your account once our team confirms it.');
    // one row of individuals is theirs at most: another finisher's opened row has no ask
    await pg.locator('.rsb-row-b').first().click();
    await expect(pg.locator('.rsb-open .rsb-claim')).toHaveCount(0);
    // a relay: the legs first
    await pg.locator('.rsb-tab', { hasText: 'Team Sprint' }).click();
    await pg.locator('.rsb-row-b').click();
    await pg.locator('.rsb-open .rsb-claim').click();
    await expect(pg.locator('.rsb-open .rsb-note.rsb-bad')).toHaveText('Choose your part of the race first.');
    await pg.locator('.rsb-open .rsb-mine .rsb-pill', { hasText: 'Bike' }).click();
    await pg.locator('.rsb-open .rsb-claim').click();
    await expect.poll(() => calls.filter((c) => c.fn === 'result_claim').map((c) => [c.body.p_row, c.body.p_legs])).toEqual([['p1042', []], ['p1127', ['bike']]]);
    await expect(pg.locator('.rsb-you')).toContainText('Bike 30:56');
  });

  test('a refused ask says why', async ({ page }) => {
    const calls: Call[] = [];
    await rider(page, { results_popup: { ok: true, item: null, sessions: {}, latest: post(11) }, result_get: { ok: true, item: race({ mine: [] }) },
      result_claim: { ok: false, error: 'taken' } }, calls, {}, 'Giulia Bennici');
    await page.evaluate(`_rslOpen('11')`);
    const pg = page.locator('#rsl-page');
    await pg.locator('.rsb-ask .rsb-claim').click();
    await expect(pg.locator('.rsb-open .rsb-note.rsb-bad')).toHaveText('This result is already linked to another account. Contact us if it is yours.');
    await expect(pg.locator('.rsb-ask')).toHaveCount(1);
  });

  test('staff linked a result: the pop-up once, and See my result opens the board on it', async ({ page }) => {
    const calls: Call[] = [];
    await rider(page, {
      results_popup: { ok: true, item: null, sessions: {}, latest: post(11), linked: lcard(31, 4) },
      result_get: { ok: true, item: race({ mine: [{ link: 31, row: 'p1042', legs: [], status: 'linked' }] }) },
    }, calls);
    const box = page.locator('#confirm-modal .rsl-linked');
    await expect(box.locator('#rsl-pop-t')).toHaveText('Your result is on your account');
    await expect(box).toContainText('Spec Rider');
    await expect(box).toContainText('Individual Olympic');
    await expect(box).toContainText('5/5');
    await expect(box.locator('.rsb-time')).toHaveText('2:40:10');
    await expect.poll(() => calls.filter((c) => c.fn === 'result_link_seen').map((c) => c.body.p_link)).toEqual([31]);
    await box.locator('.rsl-mine').click();
    await expect(box).toHaveCount(0);
    await expect(page.locator('#rsl-page .rsb-row.rsb-open')).toContainText('Spec Rider');
    // not again in this page life
    await page.keyboard.press('Escape'); await page.keyboard.press('Escape');
    await page.evaluate(`_forceRatingPrompt()`);
    await expect(page.locator('#confirm-modal .rsl-linked')).toHaveCount(0);
  });
});

// ── Staff: People > Results ────────────────────────────────────────────────────────────────────────────────────────
type StaffDb = { items: Row[]; calls: Call[] };
async function staffDb(page: Page, db: StaffDb) {
  await page.route(/\/rest\/v1\/rpc\/staff_result/, async (route) => {
    const fn = /rpc\/(\w+)/.exec(route.request().url())![1];
    let body: Row = {};
    try { body = route.request().postDataJSON() as Row; } catch { /* none */ }
    db.calls.push({ fn, body });
    const ok = (v: unknown) => route.fulfill({ status: 200, headers: J, body: JSON.stringify(v) });
    if (fn === 'staff_results') return ok(db.items);
    if (fn === 'staff_result_get') { const x = db.items.find((y) => y.id === body.p_rid); return ok(x ? { ...whole(Number(x.id)), ...x } : null); }
    if (fn === 'staff_result_delete') { db.items = db.items.filter((y) => y.id !== body.p_rid); return ok(1); }
    const p = body.p as Row;
    const id = p.id ? Number(p.id) : 100 + db.items.length;
    db.items = [{ ...post(id), title: p.title, event: p.event, status: p.status, popup: p.popup, members_only: p.members_only, seen: 0,
      updated_at: '2099-01-01T10:00:00Z', rows: (p.standings as Row[]).length }, ...db.items.filter((y) => y.id !== id)];
    return ok(id);
  });
}
async function staff(page: Page, db: StaffDb) {
  await stubSupabase(page, { sessions: [sess(d(-2), { title: 'Victory Lap' })], queue_entries: [], bikes: [], customers: [], site_content: [] });
  await staffDb(page, db);
  await unlockStaff(page);
  await page.goto('/race-results');
  await waitForSb(page);
  await page.waitForFunction(`S.view==='staff'&&S.staffTab==='results'`);
}

test.describe('@staff:results the section', () => {
  test('the list; a new post with places pasted from a spreadsheet, published', async ({ page }) => {
    const db: StaffDb = { items: [{ ...post(3), status: 'draft', popup: true, seen: 0, updated_at: '2099-01-01T09:00:00Z' }], calls: [] };
    await staff(page, db);
    const tab = page.locator('#tab-results');
    await expect(tab.locator('.rsx-row')).toHaveCount(1);
    await expect(tab.locator('.rsx-row .tsm-h')).toContainText('Draft');
    await tab.locator('.rsx-new').click();
    await tab.locator('#rsx-event').fill('Masafat Ride');
    await tab.locator('#rsx-title').fill('Masafat 100 km results');
    await tab.locator('#rsx-link').fill('https://example.com/masafat');
    await tab.locator('#rsx-rows').fill('1\tSara Ahmed\tWomen\t03:10:00\n2, Omar Ali, Men, 03:20:00\n\n');
    await expect(tab.locator('#rsx-rows-n')).toHaveText('2 places');
    await tab.locator('.rsx-sess input[type="checkbox"]').first().check();
    await tab.locator('#rsx-members_only').check();
    await tab.locator('.rsx-pub').click();
    await expect(tab.locator('.rsx-row')).toHaveCount(2);
    const save = db.calls.find((c) => c.fn === 'staff_result_save')!.body.p as Row;
    expect(save).toMatchObject({ event: 'Masafat Ride', title: 'Masafat 100 km results', link: 'https://example.com/masafat', status: 'published',
      members_only: true, popup: true, sessions: [d(-2)], by: 'Spec Staff' });
    expect(save.standings).toEqual([{ p: '1', n: 'Sara Ahmed', c: 'Women', t: '03:10:00' }, { p: '2', n: 'Omar Ali', c: 'Men', t: '03:20:00' }]);
    expect('photo' in save).toBe(false);
    await expect(tab.locator('.rsx-row').first().locator('.tsm-h')).toContainText('Published');
  });

  test('what is missing is said before saving; delete takes a second tap', async ({ page }) => {
    const db: StaffDb = { items: [{ ...post(3), status: 'published', popup: true, seen: 12, updated_at: '2099-01-01T09:00:00Z' }], calls: [] };
    await staff(page, db);
    const tab = page.locator('#tab-results');
    await expect(tab.locator('.rsx-row')).toContainText('Seen by 12');
    await tab.locator('.rsx-new').click();
    await tab.locator('.rsx-pub').click();
    await expect(tab.locator('.cu-acc-err')).toHaveText('Write the event’s name.');
    await tab.locator('#rsx-event').fill('Race Arabia');
    await tab.locator('#rsx-title').fill('x');
    await tab.locator('#rsx-link').fill('http://insecure.example');
    await tab.locator('.rsx-pub').click();
    await expect(tab.locator('.cu-acc-err')).toHaveText('The link must start with https://');
    expect(db.calls.filter((c) => c.fn === 'staff_result_save')).toHaveLength(0);
    await tab.locator('.rsx-cancel').click();
    const del = tab.locator('.rsx-row .tsm-acts button').last();
    await del.click();
    await expect(del).toHaveText('Delete for good?');
    await del.click();
    await expect(tab.locator('.rsx-row')).toHaveCount(0);
    expect(db.calls.filter((c) => c.fn === 'staff_result_delete').map((c) => c.body.p_rid)).toEqual([3]);
  });

  test('derived from People, like Testimonials', async ({ page }) => {
    await staff(page, { items: [], calls: [] });
    expect(await page.evaluate(`JSON.stringify(_modIds(['community']))`)).toContain('"results"');
    expect(await page.evaluate(`_MOD_PARENT.results`)).toBe('community');
    expect(await page.evaluate(`STAFF_PATHS.results`)).toBe('race-results');
  });
});

test.describe('@build race results', () => {
  test('rider-results.js carries every word in eleven languages and is stamped into the page', async ({ page }) => {
    await stubSupabase(page, {});
    await page.goto('/');
    await waitForSb(page);
    expect(await page.evaluate(`RSL_V`)).toMatch(/^[0-9a-f]{10}$/);
    expect(await page.evaluate(`_rslLoad()`)).toBe(true);
    const bad = await page.evaluate(`Object.entries(RSF_T).filter(([,r])=>r.length!==11||r.some(w=>!w)).map(([k])=>k)`);
    expect(bad).toEqual([]);
  });

  test('no style attribute in the markup rider-results.js writes: the policy refuses it, a run-time value goes in data-cssv', async ({ page }) => {
    const src = fs.readFileSync(path.join(__dirname, '..', 'rider-results.js'), 'utf8').replace(/^\/\/.*$/gm, '');
    expect(src).not.toMatch(/style\s*=\s*["'`$]/);
    expect(src).not.toMatch(/setAttribute\(\s*['"]style/);
    // and the values land through the page's own observer: the bar's shares and the wide table's columns
    const calls: Call[] = [];
    await rider(page, { results_popup: { ok: true, item: null, sessions: {}, latest: post(11) }, result_get: { ok: true, item: race() } }, calls);
    await page.evaluate(`_rslOpen('11')`);
    const pg = page.locator('#rsl-page');
    await pg.locator('.rsb-row-b').first().click();
    await expect.poll(() => pg.locator('.rsb-open .rsb-seg').first().evaluate((el) => getComputedStyle(el).flexGrow)).toBe(String(23 * 60 + 18));
    await expect.poll(() => pg.locator('.rsb-table').evaluate((el) => (el as HTMLElement).style.getPropertyValue('--rsb-cols'))).toContain('84px 84px 84px');
  });
});
