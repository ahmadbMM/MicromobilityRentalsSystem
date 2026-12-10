import { test, expect, type Page } from '@playwright/test';
import * as fs from 'fs';
import * as path from 'path';
import { freshModule } from './helpers/fresh-module';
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
  await page.route(/\/rest\/v1\/rpc\/(results_popup|result_seen|results_list|result_get|my_results|my_board_places|result_claim|result_claim_cancel|result_link_seen|result_rows|results_search|result_fav)\b/, async (route) => {
    const fn = /rpc\/(\w+)/.exec(route.request().url())![1];
    let body: Row = {};
    try { body = route.request().postDataJSON() as Row; } catch { /* none */ }
    calls.push({ fn, body });
    const a = answers[fn];
    return route.fulfill({ status: 200, headers: J, body: JSON.stringify((typeof a === 'function' ? await (a as (b: Row) => unknown)(body) : a) ?? { ok: true }) });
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

  test('nothing new: no pop-up; Results › Races lists every post, marks the ones the account ran, searches and opens one', async ({ page }) => {
    const calls: Call[] = [];
    await rider(page, {
      results_popup: { ok: true, item: null, sessions: {}, latest: post(7) },
      results_list: { ok: true, items: [post(7, { mine: true }), post(5, { event: 'Victory Lap', title: 'Victory Lap results', date: '2026-10-30', mine: false })], signed_in: true },
      result_get: { ok: true, item: whole(5, { event: 'Victory Lap', title: 'Victory Lap results' }) },
    }, calls);
    await expect.poll(() => calls.filter((c) => c.fn === 'results_popup').length).toBe(1);
    await expect(pop(page)).toHaveCount(0);
    await page.evaluate(`setCustTab('rsec','races')`);
    expect(new URL(page.url()).pathname).toBe('/results');
    const host = page.locator('#rsec-host');
    await expect(host.locator('.rsl-item')).toHaveCount(2);
    await expect(host.locator('.rsl-item').nth(1)).toContainText('Victory Lap results');
    expect(calls.find((c) => c.fn === 'results_list')!.body).toMatchObject({ p_id: 'c1', p_token: 'tok-spec', p_limit: 100 });
    // "Yours" on the post the account ran, and only there (the compact rows of the rework, 2026-12-10)
    await expect(host.locator('.rsl-item').first().locator('.rsr-tag')).toHaveText('Yours');
    await expect(host.locator('.rsl-item').nth(1).locator('.rsr-tag')).toHaveCount(0);
    // the search filters by title or event, keeping the field's focus
    const q = host.locator('#rsr-q');
    await q.fill('victory');
    await expect(host.locator('.rsl-item')).toHaveCount(1);
    await expect(q).toBeFocused();
    await q.fill('zzz');
    await expect(host.locator('.rsl-note')).toHaveText('No race matches your search.');
    await q.fill('');
    await expect(host.locator('.rsl-item')).toHaveCount(2);
    // a post opens over the whole screen (not in a pop-up)
    await host.locator('.rsl-item').nth(1).click();
    const pg = page.locator('#rsl-page');
    await expect(pop(page)).toHaveCount(0);
    await expect(page.locator('#rsl-pg-t')).toHaveText('Results');
    await expect(pg.locator('.rsb-title')).toHaveText('Victory Lap results');
    await expect(pg.locator('.rsl-tab tbody tr')).toHaveCount(2);
    await expect(pg.locator('a.rsl-full')).toHaveAttribute('href', 'https://example.com/results');
    // Back: off the page, onto Races
    await page.locator('.rsl-pg-x').click();
    await expect(page.locator('#rsl-pg')).toHaveCount(0);
    await expect(host.locator('.rsl-item')).toHaveCount(2);
    expect(await page.evaluate(`S.custTab`)).toBe('rsec');
    expect(calls.find((c) => c.fn === 'result_get')!.body).toMatchObject({ p_rid: 5, p_id: 'c1', p_token: 'tok-spec' });
  });

  test('an account the database no longer knows: Races and a post say Sign in', async ({ page }) => {
    const calls: Call[] = [];
    await rider(page, { results_list: { ok: false, error: 'signin' }, result_get: { ok: false, error: 'signin' } }, calls);
    await page.evaluate(`setCustTab('rsec','races')`);
    await expect(page.locator('#rsec-host .rsr-sign')).toContainText('Sign in to see the results.');
    await expect(page.locator('#rsec-host .rsr-sign').getByRole('button', { name: 'Sign in' })).toBeVisible();
    await page.evaluate(`_rslOpen('9')`);
    await expect(page.locator('#rsl-page .rsr-sign')).toContainText('Sign in to see the results.');
  });

  test('the pop-up\'s All results opens Results › Races', async ({ page }) => {
    const calls: Call[] = [];
    await rider(page, { results_popup: { ok: true, item: whole(7), sessions: {}, latest: post(7) }, results_list: { ok: true, items: [post(7)], signed_in: true } }, calls);
    await pop(page).locator('.rsl-all').click();
    await expect(pop(page)).toHaveCount(0);
    await expect.poll(() => page.evaluate(`S.custTab+'/'+S._rsecPart`)).toBe('rsec/races');
    await expect(page.locator('#rsec-host .rsl-item')).toHaveCount(1);
    // the Community card's All results too
    expect(await page.evaluate(`_rslHubInner()`)).toContain('&quot;setCustTab&quot;,&quot;rsec&quot;,&quot;races&quot;');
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

// A race ranked by its chip time, with timing mats (2026-12-07, Masafat's 10K-JED, migration 20261207220000): the mats are
// legs s1.., a row carries its gun time beside the chip time it is ranked by.
test.describe('@customer:account race results, a chip-ranked run with splits', () => {
  const run = {
    v: 1, source: 'sporthive',
    contests: [{ k: 'k10', name: '10 KM', team: false, d: '10 km run', legs: ['s1', 's2'], link: 'https://sporthive.com/events/s/e/race/r',
      cert: 'https://sporthive.com/events/s/e/race/r/bib/{x}' }],
    rows: [
      { id: 'b1', x: '1', k: 'k10', b: '1', n: 'Majd Turki', g: 'M', r: 1, gr: 1, t: '40:00', gt: '40:02', p: '4:00 min/km', nat: 'SA', legs: { s2: ['24:00', '', 1], s1: ['16:00', '', 1] } },
      { id: 'b2', x: '2', k: 'k10', b: '2', n: 'Sanchia Du Preez', g: 'F', r: 2, gr: 1, t: '50:00', gt: '50:30', p: '5:00 min/km', nat: 'za', legs: { s1: ['20:00', '', 2], s2: ['30:00', '', 2] } },
      { id: 'b3', x: '3', k: 'k10', b: '3', n: 'Third Runner', g: 'M', r: 3, gr: 2, t: '1:00:00', p: '6:00 min/km', nat: 'IL', legs: {} },
    ],
  };
  test('the mats are Split 1, Split 2; an opened row says chip and gun time; a country we do not list is not read', async ({ page }) => {
    const calls: Call[] = [];
    const it = race({ event: '10K-JED', title: '10K-JED results', detail: run }), card = { ...it }; delete card.detail;
    await rider(page, { results_popup: { ok: true, item: card, sessions: {}, latest: post(11) }, result_get: { ok: true, item: it } }, calls);
    await pop(page).locator('.rsl-find').click();
    const pg = page.locator('#rsl-page');
    await expect(pg.locator('.rsb-title')).toHaveText('10K-JED results');
    await expect(pg.locator('.rsb-stat', { hasText: 'Nationalities' })).toHaveCount(0); // no head counts for customers (2026-12-08)
    await expect(pg.locator('.rsb-stat', { hasText: 'Split 1 · Fastest' })).toContainText('16:00');
    await expect(pg.locator('.rsb-sortsel option', { hasText: 'Split 2' })).toHaveCount(1);
    await pg.locator('.rsb-row').nth(1).locator('.rsb-row-b').click();
    await expect(pg.locator('.rsb-open .rsb-facts div')).toHaveText([/Chip time\s*50:00/, /Gun time\s*50:30/, /Pace\s*5:00 min\/km/, /Nationality\s*South Africa/]);
    await expect(pg.locator('.rsb-open .rsb-leg .rsb-leg-n')).toHaveText([/Split 1/, /Split 2/]);
    await expect(pg.locator('.rsb-open .rsb-seg.rsb-l-s1')).toHaveCount(1);
    await expect(pg.locator('.rsb-open .rsb-seg.rsb-l-s1')).toHaveCSS('background-color', 'rgb(47, 111, 214)');
    await expect(pg.locator('.rsb-open .rsb-cert')).toHaveAttribute('href', 'https://sporthive.com/events/s/e/race/r/bib/2');
    // no gun time, a country we do not list: the pace alone
    await pg.locator('.rsb-row').nth(2).locator('.rsb-row-b').click();
    await expect(pg.locator('.rsb-open .rsb-facts div')).toHaveText([/Pace\s*6:00 min\/km/]);
  });
});

// An aquathlon in age groups (2026-12-08, the S3F U20 Series Jeddah 3): swim, the transition and run; a transition has a
// name of its own, never the key, and carries no place so it is never the strongest leg.
test.describe('@customer:account race results, an aquathlon with its transition', () => {
  const aq = {
    v: 1, source: 'sporthive',
    contests: [{ k: 'u15f', name: 'Under 15 Girls', grp: 'Under 15', tab: 'Girls', team: false, d: 'Swim 400 m · Run 1.6 km', legs: ['swim', 't1', 'run'] },
      { k: 'u15m', name: 'Under 15 Boys', grp: 'Under 15', tab: 'Boys', team: false, d: 'Swim 400 m · Run 1.6 km', legs: ['swim', 't1', 'run'] }],
    rows: [
      { id: 'b133', x: '133', k: 'u15f', b: '133', n: 'Hala Aref', g: 'F', r: 1, gr: 1, t: '12:19', legs: { run: ['6:20', '3:58 min/km', 1], swim: ['5:33', '1:23 min/100m', 1], t1: ['0:27', ''] } },
      { id: 'b140', x: '140', k: 'u15f', b: '140', n: 'Razan Ahmed', g: 'F', r: 2, gr: 2, t: '12:39', legs: { swim: ['5:43', '1:26 min/100m', 2], t1: ['0:30', ''], run: ['6:27', '4:02 min/km', 2] } },
      { id: 'b101', x: '101', k: 'u15m', b: '101', n: 'Eyad Aref', g: 'M', r: 1, gr: 1, t: '11:09', legs: { swim: ['5:06', '1:17 min/100m', 1], t1: ['0:25', ''], run: ['5:39', '3:32 min/km', 1] } },
    ],
  };
  test('the legs read Swim, Transition 1, Run in the race order', async ({ page }) => {
    const calls: Call[] = [];
    const it = race({ event: 'S3F U20 Series Jeddah 3', title: 'S3F U20 Series Jeddah 3 results', detail: aq }), card = { ...it }; delete card.detail;
    await rider(page, { results_popup: { ok: true, item: card, sessions: {}, latest: post(11) }, result_get: { ok: true, item: it } }, calls);
    await pop(page).locator('.rsl-find').click();
    const pg = page.locator('#rsl-page');
    await expect(pg.locator('.rsb-sortsel option', { hasText: 'Transition 1' })).toHaveCount(1);
    await expect(pg.locator('.rsb-stat', { hasText: 'Transition 1 · Fastest' })).toContainText('0:27');
    await pg.locator('.rsb-row').nth(0).locator('.rsb-row-b').click();
    await expect(pg.locator('.rsb-open .rsb-leg .rsb-leg-n')).toHaveText([/Swim/, /Transition 1/, /Run/]);
    await expect(pg.locator('.rsb-open .rsb-key')).not.toContainText('t1');
  });
});

// A leg's laps (2026-12-08, the S3F U20 Series Jeddah 2, migration 20261208220000): a row's lp {leg: [lap times]} and a
// contest's lpm {leg: metres a lap} list the laps under their leg in an opened row.
test.describe('@customer:account race results, a leg with laps', () => {
  const aq = {
    v: 1, source: 'sporthive',
    contests: [{ k: 'jr', name: 'Junior', team: false, d: 'Aquathlon 400 m swim, 1.6 km run', legs: ['swim', 't1', 'run'], lpm: { run: 320 } }],
    rows: [
      { id: 'a1', k: 'jr', b: '6', n: 'Yousif Abobakr', g: 'M', r: 1, gr: 1, t: '12:53',
        legs: { swim: ['05:57', '1:29 min/100m', 2], t1: ['00:50', '', 2], run: ['06:06', '3:49 min/km', 1] }, lp: { run: ['01:07', '01:11', '01:17', '01:16', '01:17'] } },
      { id: 'a2', k: 'jr', b: '7', n: 'Albaraa Alkatheri', g: 'M', r: 2, gr: 2, t: '13:18',
        legs: { swim: ['06:13', '1:33 min/100m', 3], t1: ['00:30', '', 1], run: ['06:37', '4:08 min/km', 2] }, lp: { run: ['01:11', '01:13', '01:22', '01:26', '01:27'] } },
      { id: 'a3', k: 'jr', b: '1', n: 'No Laps', g: 'F', r: 3, gr: 1, t: '15:22', legs: { swim: ['06:19', '', 4], run: ['08:28', '', 3] }, lp: ['01:00'] },
    ],
  };
  test('an opened row lists the run laps with pace, place and the fastest lap; a row without laps has none', async ({ page }) => {
    const calls: Call[] = [];
    const it = race({ event: 'S3F U20 Series Jeddah 2', title: 'S3F U20 Series Jeddah 2 results', detail: aq }), card = { ...it }; delete card.detail;
    await rider(page, { results_popup: { ok: true, item: card, sessions: {}, latest: post(11) }, result_get: { ok: true, item: it } }, calls);
    await pop(page).locator('.rsl-find').click();
    const pg = page.locator('#rsl-page');
    await pg.locator('.rsb-row').nth(1).locator('.rsb-row-b').click();
    const run = pg.locator('.rsb-open .rsb-leg', { has: page.locator('.rsb-laps') });
    await expect(run).toHaveCount(1);
    await expect(run.locator('.rsb-leg-n').first()).toContainText('Run');
    await expect(run.locator('.rsb-laps-h')).toHaveText(/Laps · 5 × 320 m/);
    await expect(run.locator('.rsb-lap .rsb-lap-n')).toHaveText([/^Lap 1\s*Fastest lap$/, /^Lap 2$/, /^Lap 3$/, /^Lap 4$/, /^Lap 5$/]);
    await expect(run.locator('.rsb-lap').first().locator('.rsb-leg-t')).toHaveText('01:11');
    await expect(run.locator('.rsb-lap').first().locator('.rsb-leg-p')).toHaveText('3:42 min/km');
    await expect(run.locator('.rsb-lap').first().locator('.rsb-leg-r')).toHaveText('Overall 2'); // its place on the lap, never "of N"
    await expect(run.locator('.rsb-lap-b > i').first()).toHaveCSS('background-color', 'rgb(31, 154, 90)');
    await pg.locator('.rsb-row').nth(2).locator('.rsb-row-b').click();
    await expect(pg.locator('.rsb-open .rsb-laps')).toHaveCount(0);
  });
});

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
    await expect(pg.locator('.rsb-count')).toHaveCount(0); // no "N finishers": customers never see head counts (2026-12-08)
    await expect(pg.locator('.rsb-pod li')).toHaveCount(3);
    await expect(pg.locator('.rsb-row').first()).toContainText('Feher Moussa');
    await expect(pg.locator('.rsb-row').first()).toContainText('Bib 57');
    // Your result: the account is Spec Rider
    await expect(pg.locator('.rsb-you')).toContainText('Spec Rider');
    await pg.locator('.rsb-you-row').click();
    await expect(pg.locator('.rsb-row.rsb-open')).toContainText('Spec Rider');
    await expect(pg.locator('.rsb-open .rsb-rank').first()).toHaveText('Overall5'); // the place, never "of N"
    await expect(pg.locator('.rsb-open .rsb-ranks')).not.toContainText(/\d\/\d/);
    await expect(pg.locator('.rsb-open .rsb-rank').nth(3)).toContainText('+41:54');
    await expect(pg.locator('.rsb-open .rsb-leg')).toHaveCount(3);
    await expect(pg.locator('.rsb-open .rsb-leg').nth(1)).toContainText('33.3 km/h');
    await expect(pg.locator('.rsb-open .rsb-org')).toHaveAttribute('href', 'https://my.raceresult.com/437828/results#3_A20A27');
    // against the field: behind the age group's first, each leg beside the average, the strongest leg (no "top N%")
    await expect(pg.locator('.rsb-open .rsb-rank').nth(4)).toContainText('+41:54'); // the age group's first is the race's first
    await expect(pg.locator('.rsb-open .rsb-sum')).not.toContainText('%');
    await expect(pg.locator('.rsb-open .rsb-sum')).toContainText('slower than average');
    await expect(pg.locator('.rsb-open .rsb-leg').first()).toContainText('faster than average');
    await expect(pg.locator('.rsb-open .rsb-leg').nth(1)).toContainText('Overall 6');
    await expect(pg.locator('.rsb-open .rsb-legs')).not.toContainText(/\d\/\d/); // a place, never "of N" (a pace's "min/100m" stays)
    await expect(pg.locator('.rsb-open .rsb-best')).toHaveCount(0); // bike and run both 6th: no one strongest leg
    await expect(pg.locator('.rsb-open .rsb-cert')).toHaveAttribute('href', 'https://my.raceresult.com/437828/details0/certificate/1042/All%20Certificates');
    // the contest in numbers: the fastest, the average, each leg's fastest; no finishers card, no women / men count
    await expect(pg.locator('.rsb-stat')).toHaveCount(5);
    await expect(pg.locator('.rsb-stat', { hasText: /Finishers|Teams|Women|Men/ })).toHaveCount(0);
    await expect(pg.locator('.rsb-stat').first()).toContainText('Feher Moussa');
    await expect(pg.locator('.rsb-stat').nth(2)).toContainText('Spec Rider'); // the fastest swim
    // Back: off the page
    await page.locator('.rsl-pg-x').click();
    await expect(page.locator('#rsl-pg')).toHaveCount(0);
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
    // the filters and the sorts wait behind one button, which counts the filters that are on
    await expect(pg.locator('#rsb-fm')).toBeHidden();
    await pg.locator('.rsb-fbtn').click();
    await expect(pg.locator('#rsb-fm')).toBeVisible();
    // women: Giulia first, place 1 among women
    await pg.locator('.rsb-pill', { hasText: 'Women' }).click();
    await expect(pg.locator('.rsb-fbtn .rsb-fn')).toHaveText('1');
    await expect(pg.locator('.rsb-row')).toHaveCount(1);
    await expect(pg.locator('.rsb-row .rsb-place')).toHaveText('1');
    await pg.locator('.rsb-pill', { hasText: 'All' }).first().click();
    await expect(pg.locator('.rsb-fbtn .rsb-fn')).toHaveCount(0);
    await expect(pg.locator('select[aria-label="Age group"] option', { hasText: '(' })).toHaveCount(0); // no "(n)" after a group
    await pg.locator('select[aria-label="Age group"]').selectOption('M45-55');
    await expect(pg.locator('.rsb-row')).toHaveCount(1);
    await expect(pg.locator('.rsb-row')).toContainText('Bachir Nasr');
    await pg.locator('.rsb-clear').click();
    await expect(pg.locator('.rsb-row')).toHaveCount(5);
    // sort by swim: the fastest swimmer first, with his swim time
    await pg.locator('.rsb-sortsel').selectOption('swim');
    await expect(pg.locator('.rsb-row').first()).toContainText('Spec Rider');
    await expect(pg.locator('.rsb-row').first().locator('.rsb-c-on:visible')).toHaveText('20:51');
    // the team contest has no gender or age-group filters
    await pg.locator('.rsb-tab', { hasText: 'Team Sprint' }).click();
    await expect(pg.locator('.rsb-row')).toHaveCount(1);
    await expect(pg.locator('select[aria-label="Age group"]')).toHaveCount(0);
    await expect(pg.locator('.rsb-pill', { hasText: 'Women' })).toHaveCount(0);
    await pg.locator('.rsb-row-b').click();
    await expect(pg.locator('.rsb-open .rsb-leg-n')).toHaveText([/^Swim/, /^Bike/, /^Run/]);
    await expect(pg.locator('.rsb-open .rsb-best')).toHaveText('Strongest leg'); // the bike, 2nd of the teams
  });

  // A run (the user, 2026-12-07, on the Def'e 5K: "extract all possible results and details and info you can"; migration
  // 20261207210000): the gun time it is ranked by and the chip time, the pace, the nationality, an age-group place out of
  // how many with no group name, and the clock worked out from the contest's start.
  test('a run: chip time and pace, a sort by chip time, the nationality filter, and an opened row\'s facts', async ({ page }) => {
    const calls: Call[] = [];
    const run = { v: 1, source: 'raceresult',
      contests: [{ k: '5k', name: '5 km Run', name_ar: 'جري 5 كم', team: false, link: 'https://my.raceresult.com/430882/results#0_672D9B',
        cert: 'https://my.raceresult.com/430882/details0/certificate/{x}/Certi%205km', d: '5 km', at: '19:15:00' }],
      rows: [
        { id: 'p678', x: '678', k: '5k', b: '1189', n: 'Amin Abdullah', g: 'M', nat: 'AF', r: 1, gr: 1, ar: 1, an: 83, t: '16:08', ct: '16:06', p: '3:13 min/km' },
        { id: 'p545', x: '545', k: '5k', b: '333', n: 'Nawaf Fakeeh', g: 'M', nat: 'SA', r: 2, gr: 2, ar: 1, an: 58, t: '17:07', ct: '17:04', p: '3:25 min/km' },
        { id: 'p900', x: '900', k: '5k', b: '77', n: 'Spec Rider', g: 'F', nat: 'SA', r: 3, gr: 1, ar: 2, an: 40, t: '23:06', ct: '16:00', p: '4:37 min/km' },
      ] };
    await rider(page, { results_popup: { ok: true, item: null, sessions: {}, latest: post(12) },
      result_get: { ok: true, item: whole(12, { event: "Def'e Breast Cancer Awareness 5K Run", title: "Def'e 5K results", standings: [], detailed: true, detail: run }) } }, calls);
    await page.evaluate(`setCustTab('account','results')`);
    await page.evaluate(`_rslOpen('12')`);
    const pg = page.locator('#rsl-page');
    await expect(pg.locator('.rsb-row')).toHaveCount(3);
    await expect(pg.locator('.rsb-row').first()).toContainText('Bib 1189 · Afghanistan');
    await expect(pg.locator('.rsb-stat', { hasText: 'Nationalities' })).toHaveCount(0);
    // the columns of a wide screen: chip time and pace before the gun time
    await page.setViewportSize({ width: 1100, height: 800 });
    await expect(pg.locator('.rsb-hrow > *')).toHaveText(['Place↑', 'Name', 'Chip time', 'Pace', 'Gun time', 'Behind first', '']);
    await expect(pg.locator('.rsb-row').first().locator('.rsb-c')).toHaveText(['16:06', '3:13 min/km', '–']);
    // by chip time the late starter is first
    await pg.locator('.rsb-fbtn').click();
    await expect(pg.locator('.rsb-nat option')).toHaveText(['All nationalities', 'Afghanistan', 'Saudi Arabia']); // no "(n)" after a country
    await pg.locator('.rsb-sortsel').selectOption('ct');
    await expect(pg.locator('.rsb-row').first()).toContainText('Spec Rider');
    await expect(pg.locator('.rsb-row').first().locator('.rsb-place')).toHaveText('1');
    await pg.locator('.rsb-sortsel').selectOption('finish');
    // one nationality: its own places
    await pg.locator('.rsb-nat').selectOption('SA');
    await expect(pg.locator('.rsb-row')).toHaveCount(2);
    await expect(pg.locator('.rsb-row').nth(1).locator('.rsb-place')).toHaveText('2');
    await pg.locator('.rsb-nat').selectOption('');
    // opened: the age-group place, never out of how many (the race names no groups), and the facts
    await pg.locator('.rsb-row', { hasText: 'Spec Rider' }).locator('.rsb-row-b').click();
    const open = pg.locator('.rsb-row.rsb-open');
    await expect(open.locator('.rsb-rank', { hasText: 'Age group' })).toHaveText('Age group2');
    await expect(open.locator('.rsb-facts div')).toHaveText(['Gun time23:06', 'Chip time16:00', 'Pace4:37 min/km', 'Started at19:22:06', 'Finished at19:38:06', 'NationalitySaudi Arabia']);
    await expect(open.locator('.rsb-cert')).toHaveAttribute('href', 'https://my.raceresult.com/430882/details0/certificate/900/Certi%205km');
    await expect(open.locator('.rsb-leg')).toHaveCount(0);
  });

  test('Results › Races in Arabic: a compact row says the event and the date; Arabic names the contests in Arabic', async ({ page }) => {
    const calls: Call[] = [];
    await page.addInitScript(() => localStorage.setItem('cq_lang', 'ar'));
    await rider(page, {
      results_popup: { ok: true, item: null, sessions: {}, latest: post(11) },
      results_list: { ok: true, items: [post(11, { detailed: true }), post(5)], signed_in: true },
      result_get: { ok: true, item: race() },
    }, calls);
    await page.evaluate(`setCustTab('rsec','races')`);
    const pg = page.locator('#rsl-page'), host = page.locator('#rsec-host');
    // the compact rows of the rework (2026-12-10) carry one line under the title: the "Search by name or bib" mark is gone
    await expect(host.locator('.rsl-item').first().locator('.rsl-item-m')).toContainText('ريس أرابيا 2026 · ');
    await expect(host.locator('.rsl-item-s')).toHaveCount(0);
    await expect(host.locator('#rsr-q')).toHaveAttribute('placeholder', 'ابحث في السباقات');
    await host.locator('.rsl-item').first().click();
    await expect(pg.locator('.rsb-tab')).toHaveText(['أولمبي فردي', 'سبرنت فرق']);
    await expect(pg.locator('#rsb-q')).toHaveAttribute('placeholder', 'ابحث بالاسم أو رقم الصدرية');
  });
});

// ── Results linked to the account (2026-12-06, migration 20261207003000) ─────────────────────────────────────────────
const lcard = (link: number, row: number, o: Row = {}): Row => ({ link, status: 'linked', legs: [], at: '2026-12-06T10:00:00Z',
  result: { id: 11, event: 'KAUST Triathlon', event_ar: null, title: 'KAUST Triathlon 2026 results', title_ar: null, date: '2026-12-04' },
  contest: detail.contests.find((c) => c.k === detail.rows[row].k), row: detail.rows[row], n: 5, ng: 4, nag: 3, first_t: '1:58:16', ...o });

// ── Groups and doubles (2026-12-07, Victory Lap by Fitness Empire, migration 20261207200000) ─────────────────────────
// The user: "a new event that is done before i want you to publish its results in the website and booking app in the
// best way possible". Five races in four divisions each: a contest names its group (`grp`) and its short name (`tab`);
// a doubles contest (`pair`) has a row per athlete, partners sharing the place, each naming the other (`w`, `tm`).
const vlC = (k: string, grp: string, tab: string, pair = false) => ({ k, name: `${grp} · ${tab.split(' · ')[0]}`, name_ar: '', team: false, grp, grp_ar: grp === 'Men’s Doubles' ? 'زوجي الرجال' : '',
  tab, tab_ar: tab === 'Elite · 6.1 km' ? 'النخبة · 6.1 كم' : '', ...(pair ? { pair: true } : {}), d: 'Hybrid race' });
const vlP = (b: number, n: string, r: number, t: string, tm: string, w: string) => ({ id: 'b' + b, k: 'md_el', b: String(b), n, g: 'M', r, t, tm, w, legs: {} });
const vlDetail = {
  v: 1, source: 'kaminsports',
  contests: [vlC('ws_so', 'Women’s Singles', 'Sprint Open · 4 km'), vlC('ws_el', 'Women’s Singles', 'Elite · 6.1 km'),
    vlC('md_so', 'Men’s Doubles', 'Sprint Open · 4 km', true), vlC('md_el', 'Men’s Doubles', 'Elite · 6.1 km', true)],
  rows: [
    { id: 'b323', k: 'ws_so', b: '323', n: 'Tania Strydom', g: 'F', r: 1, t: '33:26', legs: {} },
    { id: 'b313', k: 'ws_so', b: '313', n: 'Eman Bukhari', g: 'F', r: 2, t: '52:08', legs: {} },
    { id: 'b317', k: 'ws_so', b: '317', n: 'Sarah Barayyan', g: 'F', r: 3, t: '52:10', legs: {} },
    { id: 'b107', k: 'ws_so', b: '107', n: 'Reem Almaiman', g: 'F', t: 'DSQ', legs: {} },
    { id: 'b27', k: 'ws_el', b: '27', n: 'Rawan Zahran', g: 'F', r: 1, t: '1:02:05', legs: {} },
    { id: 'b362', k: 'md_so', b: '362', n: 'Jude Waez', g: 'M', r: 1, t: '33:49', tm: 'Team 60', w: 'Omar Waez', legs: {} },
    { id: 'b361', k: 'md_so', b: '361', n: 'Omar Waez', g: 'M', r: 1, t: '33:49', tm: 'Team 60', w: 'Jude Waez', legs: {} },
    vlP(64, 'Abdallah Alireza', 1, '46:45', 'Team 80', 'Rakan Alireza'), vlP(52, 'Rakan Alireza', 1, '46:45', 'Team 80', 'Abdallah Alireza'),
    vlP(24, 'Sahbi Daboussi', 2, '48:43', 'Team 8', 'Yosri Belkhir'), vlP(22, 'Yosri Belkhir', 2, '48:43', 'Team 8', 'Sahbi Daboussi'),
    vlP(58, 'Ahmed Felifel', 3, '50:35', 'Team 58', 'Spec Rider'), vlP(69, 'Spec Rider', 3, '50:35', 'Team 58', 'Ahmed Felifel'),
    vlP(39, 'Emad Saad', 4, '50:55', 'Team 91', 'Mohammed Jaafar'), vlP(38, 'Mohammed Jaafar', 4, '50:55', 'Team 91', 'Emad Saad'),
  ],
};
const vlRace = (o: Row = {}): Row => whole(12, { event: 'Victory Lap by Fitness Empire', title: 'Victory Lap 2026 results', standings: [], detailed: true, detail: vlDetail, ...o });

// Every column sorts, every filter sits behind the Filters button, a long race shows a hundred rows at a time, and a
// race too big for a post's detail is read from the database a page at a time (the user, 2026-12-08: "this is a major
// race make sure to add sorts on all columns available and to add all filters possible but under a filter button, apply
// this to this race and all races uploaded before"; migration 20261208230000).
test.describe('@customer:account race results, sorts, filters and big races', () => {
  test('a column\'s name sorts by it and turns round on the second tap; Sort by lists every column; a hundred rows, then Show more', async ({ page }) => {
    const calls: Call[] = [];
    const many = { v: 1, source: 'staff', contests: [{ k: 'k5', name: '5 KM', team: false }],
      rows: Array.from({ length: 150 }, (_, i) => ({ id: 'r' + i, k: 'k5', b: String(500 - i), n: `Runner ${String.fromCharCode(65 + (i % 26))}${i}`, g: i % 2 ? 'F' : 'M', nat: i % 3 ? 'SA' : 'EG',
        r: i + 1, gr: Math.floor(i / 2) + 1, t: `${20 + Math.floor(i / 60)}:${String(i % 60).padStart(2, '0')}`, p: '4:00 min/km' })) };
    await rider(page, { results_popup: { ok: true, item: null, sessions: {}, latest: post(13) },
      result_get: { ok: true, item: whole(13, { event: 'Long Run', title: 'Long Run results', standings: [], detailed: true, detail: many }) } }, calls);
    await page.evaluate(`setCustTab('account','results')`);
    await page.evaluate(`_rslOpen('13')`);
    const pg = page.locator('#rsl-page');
    await expect(pg.locator('.rsb-row')).toHaveCount(100);
    await expect(pg.locator('.rsb-count')).toHaveCount(0);
    await pg.locator('.rsb-more').click();
    await expect(pg.locator('.rsb-row')).toHaveCount(150);
    await expect(pg.locator('.rsb-more')).toHaveCount(0);
    await pg.locator('.rsb-fbtn').click();
    await expect(pg.locator('.rsb-sortsel option')).toHaveText(['Place', 'Name', 'Bib', 'Gender', 'Nationality', 'Time', 'Pace']);
    // by bib: the lowest number first, the runner's own place beside it; the other way round on Descending
    await pg.locator('.rsb-sortsel').selectOption('bib');
    await expect(pg.locator('.rsb-row').first()).toContainText('Bib 351');
    await expect(pg.locator('.rsb-row').first().locator('.rsb-place')).toHaveText('150');
    await expect(pg.locator('.rsb-pod')).toHaveCount(0);
    await pg.locator('.rsb-pill', { hasText: 'Descending' }).click();
    await expect(pg.locator('.rsb-row').first()).toContainText('Bib 500');
    // a filter with the sort: Egyptians by name, Z first
    await pg.locator('.rsb-sortsel').selectOption('name');
    await pg.locator('.rsb-nat').selectOption('EG');
    await expect(pg.locator('.rsb-row')).toHaveCount(50);
    await expect(pg.locator('.rsb-fbtn .rsb-fn')).toHaveText('1');
    await expect(pg.locator('.rsb-row').first()).toContainText('Runner Z51');
    // a wide screen: the columns' names are buttons
    await page.setViewportSize({ width: 1100, height: 800 });
    await pg.locator('.rsb-hb', { hasText: 'Pace' }).click();
    await expect(pg.locator('.rsb-hb.rsb-c-on')).toHaveText('Pace↑');
    await pg.locator('.rsb-hb', { hasText: 'Place' }).click();
    await expect(pg.locator('.rsb-row').first()).toContainText('Runner A0');
    await pg.locator('.rsb-hb', { hasText: 'Place' }).click();
    await expect(pg.locator('.rsb-hb.rsb-c-on')).toHaveAttribute('aria-sort', 'descending');
    await expect(pg.locator('.rsb-row').first()).toContainText('Runner');
    await expect(pg.locator('.rsb-row').first().locator('.rsb-place')).toHaveText('50');
  });

  test('a big race: the database sorts, filters and searches; pages of a hundred; the mats are kilometre marks; the rider\'s linked row leads', async ({ page }) => {
    const calls: Call[] = [];
    const mk = (i: number, o: Row = {}) => ({ id: 'p' + i, x: String(i), k: 'k10', b: String(1000 + i), n: 'Runner ' + i, g: i % 2 ? 'F' : 'M', nat: 'SA', r: i, gr: i, t: '40:' + String(i % 60).padStart(2, '0'),
      gt: '41:00', p: '4:00 min/km', sp: '15.0 km/h', st: '06:30:00', ft: '07:11:00', legs: { km10: ['20:00', '', i, null, '40:00'], km5: ['20:00', '', i, null, '20:00'] }, ...o });
    const mine = mk(250, { n: 'Spec Rider' });
    const big = { v: 1, big: 30, contests: [{ k: 'k10', name: '10 KM', team: false, legs: ['km5', 'km10'], cert: 'https://my.raceresult.com/1/details0/certificate/{x}/c' }], rows: [mine],
      stats: { k10: { n: 260, g: { F: 130, M: 130 }, nat: { SA: 200, EG: 60 }, ag: {}, gt: true, p: true, b: true, legKs: ['km5', 'km10'], legs: { km5: { n: 260, avg: 1300, t: '15:00', by: 'Runner 1' } }, win: { t: '30:00', n: 'Runner 1' }, avg: 2500 } } };
    const rows = (b: Row) => {
      const p = (b.p || {}) as Row;
      if (p.fs) return { ok: true, total: 0, off: 0, rows: [] };
      if (p.q) return { ok: true, total: 1, off: 0, rows: [mk(9077, { n: 'Found Person' })] };
      const off = Number(p.off || 0), total = p.g === 'F' ? 130 : 260;
      return { ok: true, total, off, rows: Array.from({ length: Math.min(100, total - off) }, (_, i) => mk(off + i + 1)) };
    };
    await rider(page, { results_popup: { ok: true, item: null, sessions: {}, latest: post(30) }, result_rows: rows,
      result_get: { ok: true, item: whole(30, { event: 'Riyadh Marathon', title: 'Riyadh Marathon 2026 results', standings: [], detailed: true, detail: big, mine: [{ link: 5, row: 'p250', legs: [], status: 'linked' }] }) } }, calls);
    await page.evaluate(`setCustTab('account','results')`);
    await page.evaluate(`_rslOpen('30')`);
    const pg = page.locator('#rsl-page');
    await expect(pg.locator('.rsb-row')).toHaveCount(100);
    await expect(pg.locator('.rsb-count')).toHaveCount(0);
    await expect(pg.locator('#rsb-stats')).not.toContainText('260'); // the database's count is never shown
    await expect(pg.locator('.rsb-you-row')).toContainText('Spec Rider');
    const asked = () => calls.filter((c) => c.fn === 'result_rows').map((c) => c.body.p as Row);
    expect(asked().find((p) => p.k)).toMatchObject({ k: 'k10', sort: 'finish', dir: 'asc', off: 0, lim: 100 });
    await pg.locator('.rsb-more').click();
    await expect(pg.locator('.rsb-row')).toHaveCount(200);
    expect(asked().some((p) => p.off === 100)).toBe(true);
    // the rider's own row: asked for, it leads the list, open, with the run's facts and the kilometre marks
    await pg.locator('.rsb-you-row').click();
    const open = pg.locator('.rsb-row.rsb-open');
    await expect(open).toContainText('Spec Rider');
    // the row put in front is never on the podium: the winner keeps the first step
    await expect(pg.locator('.rsb-pod-1')).toContainText('Runner 1');
    await expect(pg.locator('.rsb-pod')).not.toContainText('Spec Rider');
    await expect(open.locator('.rsb-facts')).toContainText('Speed15.0 km/h');
    await expect(open.locator('.rsb-facts')).toContainText('Started at06:30:00');
    await expect(open.locator('.rsb-leg .rsb-leg-n')).toHaveText([/^5 km/, /^10 km/]);
    await expect(open.locator('.rsb-leg').first()).toContainText('Time at this point 20:00');
    await expect(open.locator('.rsb-cert')).toHaveAttribute('href', 'https://my.raceresult.com/1/details0/certificate/250/c');
    // a filter and a sort are the database's work
    await pg.locator('.rsb-fbtn').click();
    await pg.locator('.rsb-pill', { hasText: 'Women' }).click();
    await pg.locator('.rsb-sortsel').selectOption('km5');
    await pg.locator('.rsb-pill', { hasText: 'Descending' }).click();
    await expect.poll(() => asked().some((p) => p.g === 'F' && p.sort === 'km5' && p.dir === 'desc')).toBe(true);
    // the search too, once the typing rests
    await pg.locator('#rsb-q').fill('found');
    await expect(pg.locator('.rsb-row')).toHaveCount(1);
    await expect(pg.locator('.rsb-row')).toContainText('Found Person');
    expect(asked().some((p) => p.q === 'found')).toBe(true);
  });
});

test.describe('@customer:account race results, groups and doubles', () => {
  // Hybrid One Bahar (2026-12-08): partners each timed and placed on their own; no pair, so the race counts athletes
  test('a race of pairs placed one by one names the partner and the team on each row', async ({ page }) => {
    const hoDetail = { v: 1, source: 'sporthive', contests: [{ k: 'dbl', name: 'Doubles', team: false, d: 'Hybrid race doubles 7 km', legs: [] }],
      rows: [
        { id: 'pa', k: 'dbl', b: '248', n: 'Wissem Maraoui', ag: 'M20-29', g: 'M', r: 1, gr: 1, ar: 1, t: '42:25', tm: 'Hybrid Duo', w: 'Ahmed Felifel', legs: {} },
        { id: 'pb', k: 'dbl', b: '311', n: 'Ali Ben Slimen', ag: 'M20-29', g: 'M', r: 2, gr: 2, ar: 2, t: '44:04', tm: 'Team skhakshouka', w: 'Rimah Mhatli', legs: {} },
        { id: 'pc', k: 'dbl', b: '328', n: 'Rimah Mhatli', ag: 'F20-29', g: 'F', r: 3, gr: 1, ar: 1, t: '44:16', tm: 'Team skhakshouka', w: 'Ali Ben Slimen', legs: {} },
        { id: 'pd', k: 'dbl', b: '249', n: 'Ahmed Felifel', ag: 'M20-29', g: 'M', r: 4, gr: 3, ar: 3, t: '44:43', tm: 'Hybrid Duo', w: 'Wissem Maraoui', legs: {} },
        { id: 'pe', k: 'dbl', b: '150', n: 'Mounir Elnagar', ag: 'M30-39', g: 'M', t: 'DSQ', tm: 'Alnawras', legs: {} },
      ] };
    await rider(page, { results_popup: { ok: true, item: null, sessions: {}, latest: post(14) },
      result_get: { ok: true, item: whole(14, { event: 'Hybrid One Bahar', title: 'Hybrid One Bahar results', standings: [], detailed: true, detail: hoDetail }) } }, []);
    await page.evaluate(`setCustTab('account','results')`);
    await page.evaluate(`_rslOpen('14')`);
    const pg = page.locator('#rsl-page');
    await expect(pg.locator('.rsb-count')).toHaveCount(0);
    await expect(pg.locator('.rsb-pod-1')).toContainText('Wissem Maraoui');
    await expect(pg.locator('.rsb-pod-1')).not.toContainText('&');
    await expect(pg.locator('.rsb-row').first()).toContainText('with Ahmed Felifel');
    await expect(pg.locator('.rsb-row .rsb-place').nth(3)).toHaveText('4');
    await pg.locator('.rsb-row').nth(2).locator('.rsb-row-b').click();
    await expect(pg.locator('.rsb-open .rsb-pair')).toContainText('Team skhakshouka');
    await expect(pg.locator('.rsb-open .rsb-pair')).toContainText('with Ali Ben Slimen');
    await expect(pg.locator('.rsb-row').last()).toContainText('Mounir Elnagar');
    await expect(pg.locator('.rsb-row').last().locator('.rsb-time-fin')).toHaveText('DSQ');
  });

  test('the races are pills and their divisions the tabs; a doubles race stands a team on each step and names the partner', async ({ page }) => {
    const calls: Call[] = [];
    await rider(page, { results_popup: { ok: true, item: null, sessions: {}, latest: post(12) }, result_get: { ok: true, item: vlRace() } }, calls);
    await page.evaluate(`setCustTab('account','results')`);
    await page.evaluate(`_rslOpen('12')`);
    const pg = page.locator('#rsl-page');
    // the first race: its divisions only, by their short names
    await expect(pg.locator('.rsb-grps .rsb-pill')).toHaveText(['Women’s Singles', 'Men’s Doubles']);
    await expect(pg.locator('.rsb-grps .rsb-pill[aria-pressed="true"]')).toHaveText('Women’s Singles');
    await expect(pg.locator('.rsb-tab')).toHaveText(['Sprint Open · 4 km', 'Elite · 6.1 km']);
    // a disqualified row is listed last with no place, and is not a finisher
    await expect(pg.locator('.rsb-row')).toHaveCount(4);
    await expect(pg.locator('.rsb-count')).toHaveCount(0);
    await expect(pg.locator('.rsb-stat', { hasText: /Finishers|Teams/ })).toHaveCount(0);
    await expect(pg.locator('.rsb-row').last()).toContainText('Reem Almaiman');
    await expect(pg.locator('.rsb-row').last().locator('.rsb-place')).toHaveText('–');
    await expect(pg.locator('.rsb-row').last().locator('.rsb-time-fin')).toHaveText('DSQ');
    await expect(pg.locator('.rsb-pod li')).toHaveCount(3);
    // one gender only: no Women / Men filter
    await expect(pg.locator('#rsb-ctl .rsb-pill', { hasText: /Women|Men/ })).toHaveCount(0);
    // the other division, then the other race: the same division there
    await pg.locator('.rsb-tab', { hasText: 'Elite' }).click();
    await expect(pg.locator('.rsb-row')).toHaveCount(1);
    await pg.locator('.rsb-grps .rsb-pill', { hasText: 'Men’s Doubles' }).click();
    await expect(pg.locator('.rsb-grps .rsb-pill[aria-pressed="true"]')).toHaveText('Men’s Doubles');
    await expect(pg.locator('.rsb-tab[aria-selected="true"]')).toHaveText('Elite · 6.1 km');
    // doubles: eight athletes, four teams; a team on each step
    await expect(pg.locator('.rsb-row')).toHaveCount(8);
    await expect(pg.locator('.rsb-count')).toHaveCount(0); // no "N teams"
    await expect(pg.locator('.rsb-stat', { hasText: 'Teams' })).toHaveCount(0);
    await expect(pg.locator('.rsb-pod li')).toHaveCount(3);
    await expect(pg.locator('.rsb-pod-1')).toContainText('Abdallah Alireza & Rakan Alireza');
    await expect(pg.locator('.rsb-pod-3')).toContainText('Ahmed Felifel & Spec Rider');
    await expect(pg.locator('.rsb-row').first()).toContainText('with Rakan Alireza');
    await expect(pg.locator('.rsb-row .rsb-place').nth(1)).toHaveText('1'); // the partner shares the place
    // the rider's own row: third, with the partner and the team (never "of four")
    await pg.locator('.rsb-you-row').click();
    await expect(pg.locator('.rsb-row.rsb-open')).toContainText('Spec Rider');
    await expect(pg.locator('.rsb-open .rsb-rank').first()).toHaveText('Overall3');
    await expect(pg.locator('.rsb-open .rsb-pair')).toContainText('Team 58');
    await expect(pg.locator('.rsb-open .rsb-pair')).toContainText('with Ahmed Felifel');
    // a search crosses the races and says the whole contest
    await pg.locator('#rsb-q').fill('323');
    await expect(pg.locator('.rsb-row')).toHaveCount(1);
    await expect(pg.locator('.rsb-row')).toContainText('Women’s Singles · Sprint Open');
    await expect(pg.locator('.rsb-grps')).toHaveClass(/rsb-dim/);
  });

  test('Arabic names the race and the division in Arabic; a row asked for opens its own race', async ({ page }) => {
    const calls: Call[] = [];
    await page.addInitScript(() => localStorage.setItem('cq_lang', 'ar'));
    await rider(page, { results_popup: { ok: true, item: null, sessions: {}, latest: post(12) }, result_get: { ok: true, item: vlRace() } }, calls);
    await page.evaluate(`setCustTab('account','results')`);
    await page.evaluate(`_rslLoad().then(() => _rsbGo(12, null, { row: 'b24' }))`);
    const pg = page.locator('#rsl-page');
    await expect(pg.locator('.rsb-grps .rsb-pill[aria-pressed="true"]')).toHaveText('زوجي الرجال');
    await expect(pg.locator('.rsb-tab[aria-selected="true"]')).toHaveText('النخبة · 6.1 كم');
    await expect(pg.locator('.rsb-row.rsb-open')).toContainText('Sahbi Daboussi');
    await expect(pg.locator('.rsb-row.rsb-open .rsb-sub')).toContainText('مع Yosri Belkhir');
  });
});

test.describe('@customer:account race results, linked to the account', () => {
  test('My results: only the account\'s own: personal bests, places on the leaderboards, the year, each result opening the board on its row, Is this you?', async ({ page }) => {
    const calls: Call[] = [];
    const y = new Date(Date.now() + 3 * 3600e3).toISOString().slice(0, 4), inYear = { id: 11, event: 'KAUST Triathlon', event_ar: null, title: 'KAUST Triathlon 2026 results', title_ar: null, date: y + '-01-04' };
    await rider(page, {
      results_popup: { ok: true, item: null, sessions: {}, latest: post(11) },
      results_list: { ok: true, items: [post(11, { detailed: true }), post(5)], signed_in: true },
      // after Cancel request the list is read again: the database no longer has the ask
      my_results: () => ({ ok: true, items: [lcard(31, 4, { result: inYear }), ...(calls.some((c) => c.fn === 'result_claim_cancel') ? [] : [lcard(32, 5, { status: 'claimed', legs: ['bike'], n: 1 })])] }),
      my_board_places: { ok: true, gender: 'male', member: true, places: [{ board: 'streak', r: 4, v: 9, unit: 'sat' }, { board: 'longest', r: 12, v: 90, unit: 'km' }, { board: 'year', r: 7, v: 1234.5, unit: 'km' }, { board: 'rides_month', r: 2, v: 1, unit: 'rides' }] },
      result_get: { ok: true, item: race({ mine: [{ link: 31, row: 'p1042', legs: [], status: 'linked' }] }) },
    }, calls);
    await page.evaluate(`setCustTab('account','results')`);
    expect(new URL(page.url()).pathname).toBe('/account/results');
    const box = page.locator('#rsl-acc');
    await expect(page.locator('#acc-pg-results-h')).toHaveText('My results');
    await expect(box.locator('.rsm-card')).toHaveCount(2);
    expect(calls.find((c) => c.fn === 'my_results')!.body).toMatchObject({ p_id: 'c1', p_token: 'tok-spec' });
    expect(calls.find((c) => c.fn === 'my_board_places')!.body).toEqual({ p_id: 'c1', p_token: 'tok-spec' });
    // nobody else's posts: the list of every post is Results › Races now
    expect(calls.some((c) => c.fn === 'results_list')).toBe(false);
    await expect(box.locator('.rsl-item')).toHaveCount(0);
    await expect(page.locator('#rsl-pg')).toHaveCount(0); // drawn in the account page, not over the screen
    // the year: races finished this year, km from the year board, the best overall place this year
    const yr = box.locator('.rsm-yr');
    await expect(yr.locator('h3')).toHaveText('Your ' + y);
    await expect(yr.locator('.rsb-stat')).toHaveText([/Races finished\s*1/, /Kilometres ridden\s*1234\.5 km · 767\.1 mi/, /Best finish\s*#5/]);
    // personal bests: the linked race only, its finish and each leg, under its distance
    await expect(box.locator('.rsm-pb h4')).toHaveText(['Olympic']);
    await expect(box.locator('.rsm-pb .rsb-stat')).toHaveCount(4);
    await expect(box.locator('.rsm-pb .rsb-stat').first()).toContainText('2:40:10');
    // the places, in the boards' order, each with its figure; no count of riders
    const pl = box.locator('.rsm-plb');
    await expect(pl).toHaveCount(4);
    await expect(pl.nth(0)).toHaveText(/#12\s*Longest ride\s*90 km · 55\.9 mi/);
    await expect(pl.nth(1)).toHaveText(/#7\s*This year\s*1234\.5 km/);
    await expect(pl.nth(2)).toHaveText(/#2\s*Rides this month\s*1 ride$/);
    await expect(pl.nth(3)).toHaveText(/#4\s*Saturday streak\s*9 Saturdays/);
    // the cards: the race, the contest; no "of N"; a relay shows the team and the rider's own leg
    // newest first: the relay of 4 Dec, then the January race
    await expect(box.locator('.rsm-card').nth(1)).toContainText('KAUST Triathlon');
    await expect(box.locator('.rsm-card').nth(1)).toContainText('Individual Olympic');
    await expect(box.locator('.rsm-card').nth(1)).not.toContainText('5/5');
    await expect(box.locator('.rsm-card').first()).toContainText('TKS Middle School Champions');
    await expect(box.locator('.rsm-card').first()).toContainText('Bike 30:56');
    await expect(box.locator('.rsm-card').first().locator('.rsm-wait')).toHaveText('Waiting for approval');
    // the ask is taken back
    await box.locator('.rsm-cancel').click();
    await expect(box.locator('.rsm-card')).toHaveCount(1);
    expect(calls.find((c) => c.fn === 'result_claim_cancel')!.body).toMatchObject({ p_link: 32 });
    // a card opens the board on the rider's row; Back comes back to My results
    await box.locator('.rsm-card').click();
    const pg = page.locator('#rsl-page');
    await expect(pg.locator('.rsb-row.rsb-open')).toContainText('Spec Rider');
    await expect(pg.locator('.rsb-open .rsb-on-acc')).toHaveText('On your account');
    await expect(pg.locator('.rsb-ask')).toHaveCount(0);
    await page.locator('.rsl-pg-x').click();
    await expect(page.locator('#rsl-pg')).toHaveCount(0);
    await expect(box.locator('.rsm-card')).toHaveCount(1);
    expect(await page.evaluate(`_accPage()`)).toBe('results');
    // Is this you?: Results › Races
    await expect(box.locator('.rsm-you h3')).toHaveText('Is this you?');
    await box.locator('.rsm-you').getByRole('button', { name: 'Find a race' }).click();
    await expect.poll(() => page.evaluate(`S.custTab+'/'+S._rsecPart`)).toBe('rsec/races');
    await expect(page.locator('#rsec-host .rsl-item')).toHaveCount(2);
  });

  test('My results: a place opens Results › Leaderboards on that board; nothing yet says so', async ({ page }) => {
    const calls: Call[] = [];
    await rider(page, { my_results: { ok: true, items: [] }, my_board_places: { ok: true, gender: 'female', member: true, places: [{ board: 'rides_year', r: 3, v: 17, unit: 'rides' }] } }, calls);
    await page.route(/\/rest\/v1\/rpc\/(distance_board|customer_distances)$/, (route) => route.fulfill({ status: 200, headers: J, body: JSON.stringify({ ok: true, unit: 'rides', rows: [], near: [], hits: null, me: {} }) }));
    await page.evaluate(`setCustTab('account','results')`);
    const box = page.locator('#rsl-acc');
    await expect(box.locator('.rsl-note')).toHaveText('No results on your account yet.');
    await expect(box.locator('.rsm-yr')).toHaveCount(0); // no numbers this year: no year card
    await box.locator('.rsm-plb').click();
    await expect.poll(() => page.evaluate(`S.custTab+'/'+S._rsecPart`)).toBe('rsec/board');
    await expect(page.locator('#rsec-host .dbd-boards .dbd-pl.active')).toHaveText('Rides this year');
    expect(new URL(page.url()).pathname).toBe('/results/leaderboards');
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
    await expect(box.locator('.rsb-place')).toHaveText('5');
    await expect(box).not.toContainText('5/5'); // the place, never "of N"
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

// ── The Results rework, the rider's side (the user, 2026-12-10: "a massive rework and enhacement on this page and the
// results page that shows to the customers too"; migration 20261210220000) ───────────────────────────────────────────
// Races: compact rows under year headings, a Favourites group on top (result_fav), four menus (Sport, Year, Organiser,
// City) and the master search with two tabs and no counts (results_search). Inside a race: the banner, the chips and the
// star on top, the podium above the search, more filters behind Filters, and two finishers compared in a centred pop-up.
const RW_TH = 'data:image/png;base64,iVBORw0KGgo=';
const rw = (id: number, o: Row = {}): Row => post(id, { title_ar: null, event_ar: null, sport: null, organiser: null, organiser_ar: null, city: null, city_ar: null, thumb: null, fav: false, mine: false, ...o });
const rwItems = (): Row[] => [
  rw(11, { title: 'KAUST Triathlon 2026 results', event: 'KAUST Triathlon', date: '2026-12-04', sport: 'triathlon', organiser: 'KAUST', city: 'Thuwal', city_ar: 'ثول', thumb: RW_TH, mine: true, detailed: true }),
  rw(22, { title: 'Riyadh Marathon 2026 results', event: 'Riyadh Marathon', date: '2026-01-31', sport: 'running', organiser: 'Masafat', organiser_ar: 'مسافات', city: 'Riyadh', city_ar: 'الرياض', fav: true }),
  rw(23, { title: 'Corniche Open results', event: 'Open cycling race', date: '2025-11-07', sport: 'cycling', organiser: 'Masafat', organiser_ar: 'مسافات', city: 'Jeddah' }),
  rw(24, { title: 'Club night results', event: 'Club night', date: null }),
];
const rwFin = (rid: number, row: string, n: string, b: string, t: string, title: string): Row => ({ rid, title, title_ar: null, event: title, event_ar: null, date: '2026-12-04', row, k: 'oly', kn: 'Individual Olympic', kn_ar: null, pos: 1, b, n, t });
const rwRace = (o: Row = {}): Row => race({ sport: 'triathlon', organiser: 'KAUST', city: 'Thuwal', city_ar: 'ثول', thumb: RW_TH, photo_url: RW_TH, ...o });
const races = async (page: Page) => { await page.evaluate(`setCustTab('rsec','races')`); return page.locator('#rsec-host'); };

test.describe('@customer:account race results, the rework: the race list', () => {
  test('compact rows under year headings, a Favourites group on top; the star is said at once and taken back when refused', async ({ page }) => {
    const calls: Call[] = [];
    await rider(page, { results_list: { ok: true, items: rwItems(), signed_in: true },
      result_fav: (b: Row) => (b.p_rid === 23 ? { ok: false, error: 'many' } : { ok: true, fav: b.p_on }) }, calls);
    const host = await races(page);
    // the starred race stands in Favourites and not again under its year; a post with no date is last
    await expect(host.locator('.rsr-h')).toHaveText(['Favourites', '2026', '2025', 'Other']);
    await expect(host.locator('.rsr-favs .rsl-item')).toHaveCount(1);
    await expect(host.locator('.rsr-favs .rsl-item')).toContainText('Riyadh Marathon 2026 results');
    await expect(host.locator('.rsr-grp').nth(1).locator('.rsl-item')).toHaveCount(1);
    await expect(host.locator('.rsl-item')).toHaveCount(4);
    // a row: the thumb, the title, "Sport · City · date", Yours, the star, the chevron
    const kaust = host.locator('.rsr-li', { hasText: 'KAUST Triathlon 2026 results' });
    await expect(kaust.locator('.rsr-th img')).toHaveAttribute('src', RW_TH);
    await expect(kaust.locator('.rsl-item-m')).toContainText('Triathlon · Thuwal · ');
    await expect(kaust.locator('.rsr-tag')).toHaveText('Yours');
    await expect(kaust.locator('.rsr-star')).toHaveAttribute('aria-pressed', 'false');
    await expect(kaust.locator('.rsr-star')).toHaveAttribute('aria-label', 'Add to favourites');
    await expect(kaust.locator('.rsr-go svg')).toHaveCount(1);
    // no thumb: the sport's own drawing (never an emoji); no sport and no city: the event
    const corniche = host.locator('.rsr-li', { hasText: 'Corniche Open results' });
    await expect(corniche.locator('.rsr-th-ic svg')).toHaveCount(1);
    await expect(corniche.locator('.rsr-th img')).toHaveCount(0);
    await expect(corniche.locator('.rsr-tag')).toHaveCount(0);
    await expect(host.locator('.rsr-li', { hasText: 'Club night results' }).locator('.rsl-item-m')).toHaveText('Club night');
    expect(await host.innerText()).not.toMatch(/\p{Extended_Pictographic}/u);
    // the star: on at once, the race moves to Favourites
    await kaust.locator('.rsr-star').click();
    await expect(host.locator('.rsr-favs .rsl-item')).toHaveCount(2);
    await expect(host.locator('.rsr-favs .rsr-li', { hasText: 'KAUST' }).locator('.rsr-star')).toHaveAttribute('aria-pressed', 'true');
    await expect(host.locator('.rsr-favs .rsr-li', { hasText: 'KAUST' }).locator('.rsr-star')).toBeFocused();
    await expect.poll(() => calls.filter((c) => c.fn === 'result_fav').map((c) => c.body)).toEqual([{ p_id: 'c1', p_token: 'tok-spec', p_rid: 11, p_on: true }]);
    // refused by the database: taken back
    await corniche.locator('.rsr-star').click();
    await expect.poll(() => calls.filter((c) => c.fn === 'result_fav').length).toBe(2);
    await expect(host.locator('.rsr-favs .rsl-item')).toHaveCount(2);
    await expect(corniche.locator('.rsr-star')).toHaveAttribute('aria-pressed', 'false');
    // off again
    await host.locator('.rsr-favs .rsr-li', { hasText: 'Riyadh' }).locator('.rsr-star').click();
    await expect(host.locator('.rsr-favs .rsl-item')).toHaveCount(1);
    await expect.poll(() => calls.filter((c) => c.fn === 'result_fav').pop()!.body).toMatchObject({ p_rid: 22, p_on: false });
    await expect(host.locator('.rsr-h')).toHaveText(['Favourites', '2026', '2025', 'Other']);
    // the row itself still opens the race
    await host.locator('.rsr-li', { hasText: 'Riyadh' }).locator('.rsl-item').click();
    await expect(page.locator('#rsl-pg')).toBeVisible();
  });

  test('four menus above the list, each with All, from the posts present; they combine', async ({ page }) => {
    const calls: Call[] = [];
    await rider(page, { results_list: { ok: true, items: rwItems(), signed_in: true } }, calls);
    const host = await races(page);
    await expect(host.locator('.rsr-menus .rsr-sel > span')).toHaveText(['Sport', 'Year', 'Organiser', 'City']);
    await expect(host.locator('#rsr-m-sport option')).toHaveText(['All', 'Triathlon', 'Running', 'Cycling']);
    await expect(host.locator('#rsr-m-year option')).toHaveText(['All', '2026', '2025']);
    await expect(host.locator('#rsr-m-org option')).toHaveText(['All', 'KAUST', 'Masafat']);
    await expect(host.locator('#rsr-m-city option')).toHaveText(['All', 'Jeddah', 'Riyadh', 'Thuwal']);
    await host.locator('#rsr-m-org').selectOption('Masafat');
    await expect(host.locator('.rsl-item')).toHaveCount(2);
    await host.locator('#rsr-m-year').selectOption('2025');
    await expect(host.locator('.rsl-item')).toHaveCount(1);
    await expect(host.locator('.rsl-item')).toContainText('Corniche Open results');
    await host.locator('#rsr-m-sport').selectOption('running');
    await expect(host.locator('.rsl-item')).toHaveCount(0);
    await expect(host.locator('.rsl-note')).toHaveText('No race matches your search.');
    await host.locator('#rsr-m-year').selectOption('');
    await expect(host.locator('.rsl-item')).toHaveCount(1);
    await expect(host.locator('.rsl-item')).toContainText('Riyadh Marathon 2026 results');
    // the menus and the search together
    await host.locator('#rsr-m-sport').selectOption('');
    await host.locator('#rsr-q').fill('corniche');
    await expect(host.locator('.rsl-item')).toHaveCount(1);
    await expect(host.locator('#rsr-m-org')).toHaveValue('Masafat');
    // two columns on a phone, one row when wide
    await page.setViewportSize({ width: 375, height: 760 });
    expect(await host.locator('.rsr-menus').evaluate((el) => getComputedStyle(el).gridTemplateColumns.split(' ').length)).toBe(2);
    await page.setViewportSize({ width: 1100, height: 800 });
    expect(await host.locator('.rsr-menus').evaluate((el) => getComputedStyle(el).gridTemplateColumns.split(' ').length)).toBe(4);
  });

  test('the master search: two tabs with no counts; Races by title, organiser, city or sport in both languages; Finishers from the database, a stale answer dropped; a finisher opens the board on their row', async ({ page }) => {
    const calls: Call[] = [];
    const found = (q: string) => (q === 'giu' ? [rwFin(11, 'p1035', 'Giulia Bennici', '51', '2:28:09', 'KAUST Triathlon 2026 results'), rwFin(22, 'r9', 'Giuseppe Verdi', '1203', '3:42:10', 'Riyadh Marathon 2026 results')]
      : q === 'gi' ? [rwFin(22, 'r1', 'Slow Answer', '1', '4:00:00', 'Riyadh Marathon 2026 results')] : []);
    await rider(page, { results_list: { ok: true, items: rwItems(), signed_in: true }, result_get: { ok: true, item: rwRace() },
      results_search: async (b: Row) => { if (b.p_q === 'gi') await new Promise((r) => setTimeout(r, 900)); return { ok: true, rows: found(String(b.p_q)), more: b.p_q === 'giu' }; } }, calls);
    const host = await races(page), q = host.locator('#rsr-q');
    await expect(q).toHaveAttribute('placeholder', 'Search races, names or bibs');
    await expect(host.locator('.rsr-tabs')).toHaveCount(0);
    await q.fill('j');
    await expect(host.locator('.rsr-tabs')).toHaveCount(0); // one letter: the list alone
    // two letters: the tabs, with no numbers on them
    await q.fill('jeddah');
    await expect(host.locator('.rsr-tab')).toHaveText(['Races', 'Finishers']);
    await expect(host.locator('.rsr-tab[aria-selected="true"]')).toHaveText('Races');
    await expect(host.locator('.rsl-item')).toHaveCount(1); // by city
    await expect(q).toBeFocused();
    await q.fill('masafat');
    await expect(host.locator('.rsl-item')).toHaveCount(2); // by organiser
    await q.fill('مسافات');
    await expect(host.locator('.rsl-item')).toHaveCount(2); // the organiser's Arabic name
    await q.fill('cycling');
    await expect(host.locator('.rsl-item')).toHaveCount(1); // by sport
    await q.fill('الدراجات');
    await expect(host.locator('.rsl-item')).toHaveCount(1); // the sport in Arabic, on an English page
    expect(calls.filter((c) => c.fn === 'results_search')).toHaveLength(0); // Races is the list's own search
    // Finishers: asked once the typing rests; the slow answer for "gi" comes after "giu" was typed and is dropped
    await q.fill('gi');
    await host.locator('.rsr-tab', { hasText: 'Finishers' }).click();
    await expect(host.locator('.rsl-note')).toHaveText('Loading…');
    await expect.poll(() => calls.filter((c) => c.fn === 'results_search').length).toBe(1);
    await q.fill('giu');
    await expect(host.locator('.rsr-fin')).toHaveCount(2);
    await page.waitForTimeout(1000);
    await expect(host.locator('.rsr-fin')).toHaveCount(2);
    await expect(host).not.toContainText('Slow Answer');
    expect(calls.filter((c) => c.fn === 'results_search').map((c) => c.body)).toEqual([{ p_id: 'c1', p_token: 'tok-spec', p_q: 'gi', p_limit: 40 }, { p_id: 'c1', p_token: 'tok-spec', p_q: 'giu', p_limit: 40 }]);
    // a finisher: the name, "race · bib", the time; there are more: a short note, never a number
    await expect(host.locator('.rsr-fin').first()).toContainText('Giulia Bennici');
    await expect(host.locator('.rsr-fin').first().locator('.rsl-item-m')).toHaveText('KAUST Triathlon 2026 results · Bib 51');
    await expect(host.locator('.rsr-fin').first().locator('.rsb-time')).toHaveText('2:28:09');
    await expect(host.locator('.rsr-more')).toHaveText('Type more to narrow');
    await expect(host.locator('.rsr-tab')).toHaveText(['Races', 'Finishers']);
    expect(await host.locator('.rsr-tabs').innerText() + await host.locator('.rsr-more').innerText()).not.toMatch(/\d/);
    // a menu narrows the finishers to its races
    await host.locator('#rsr-m-sport').selectOption('running');
    await expect(host.locator('.rsr-fin')).toHaveCount(1);
    await expect(host.locator('.rsr-fin')).toContainText('Giuseppe Verdi');
    await host.locator('#rsr-m-sport').selectOption('');
    // the finisher opens the board on their row
    await host.locator('.rsr-fin').first().click();
    const pg = page.locator('#rsl-page');
    await expect(pg.locator('.rsb-row.rsb-open')).toContainText('Giulia Bennici');
    expect(calls.find((c) => c.fn === 'result_get')!.body).toMatchObject({ p_rid: 11 });
    // Back: the search is as it was left
    await page.locator('.rsl-pg-x').click();
    await expect(host.locator('.rsr-fin')).toHaveCount(2);
    // nobody found
    await q.fill('zz');
    await expect(host.locator('#rsr-list .rsl-note').first()).toHaveText('No one matches your search.');
  });

  test('a database before the migration: no star, no Finishers tab, only the menus the posts can fill; a function that is not there hides its part', async ({ page }) => {
    const calls: Call[] = [];
    await rider(page, { results_list: { ok: true, items: [post(7, { mine: true }), post(5, { event: 'Victory Lap', title: 'Victory Lap results', date: '2025-10-30' })], signed_in: true } }, calls);
    const host = await races(page);
    await expect(host.locator('.rsl-item')).toHaveCount(2);
    await expect(host.locator('.rsr-h')).toHaveText(['2026', '2025']);
    await expect(host.locator('.rsr-star')).toHaveCount(0);
    await expect(host.locator('.rsr-menus select')).toHaveCount(1);
    await expect(host.locator('#rsr-m-year option')).toHaveText(['All', '2026', '2025']);
    await expect(host.locator('.rsl-item').first().locator('.rsl-item-m')).toContainText('Race Arabia 2026'); // no sport, no city: the event
    await host.locator('#rsr-q').fill('victory');
    await expect(host.locator('.rsl-item')).toHaveCount(1);
    await expect(host.locator('.rsr-tabs')).toHaveCount(0);
    expect(calls.filter((c) => c.fn === 'results_search' || c.fn === 'result_fav')).toHaveLength(0);
    // the posts are the new ones but the functions are not there yet: the star is taken back and goes, the tabs go
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    await page.route(/\/rest\/v1\/rpc\/(results_search|result_fav)\b/, (route) => route.fulfill({ status: 404, headers: J,
      body: JSON.stringify({ code: 'PGRST202', message: 'Could not find the function public.' + /rpc\/(\w+)/.exec(route.request().url())![1] + ' in the schema cache' }) }));
    await page.evaluate(`(S._rslL.items=${JSON.stringify(rwItems())},S._rsrQ='',renderRsec())`);
    await expect(host.locator('.rsr-star')).toHaveCount(4);
    await host.locator('.rsr-li', { hasText: 'Corniche' }).locator('.rsr-star').click();
    await expect(host.locator('.rsr-star')).toHaveCount(0);
    await expect(host.locator('.rsr-favs .rsl-item')).toHaveCount(0); // without the star, no Favourites group
    await host.locator('#rsr-q').fill('giulia');
    await host.locator('.rsr-tab', { hasText: 'Finishers' }).click();
    await expect(host.locator('.rsr-tabs')).toHaveCount(0);
    await expect(host.locator('#rsr-list .rsl-note')).toHaveText('No race matches your search.');
    await host.locator('#rsr-q').fill('riyadh');
    await expect(host.locator('.rsl-item')).toHaveCount(1);
    expect(errors).toEqual([]);
  });

  test('Arabic: the headings, the menus and the rows in Arabic, right to left, nothing wider than a phone', async ({ page }) => {
    const calls: Call[] = [];
    await page.addInitScript(() => localStorage.setItem('cq_lang', 'ar'));
    await page.setViewportSize({ width: 375, height: 760 });
    await rider(page, { results_list: { ok: true, items: rwItems(), signed_in: true }, results_search: { ok: true, rows: [rwFin(11, 'p1035', 'Giulia Bennici', '51', '2:28:09', 'KAUST Triathlon 2026 results')], more: true } }, calls);
    const host = await races(page);
    expect(await page.evaluate(`document.documentElement.dir`)).toBe('rtl');
    await expect(host.locator('.rsr-h').first()).toHaveText('المفضلة');
    await expect(host.locator('.rsr-menus .rsr-sel > span')).toHaveText(['الرياضة', 'السنة', 'المنظم', 'المدينة']);
    await expect(host.locator('#rsr-m-org option')).toHaveText(['الكل', 'مسافات', 'KAUST']); // the Arabic name where staff wrote one
    await expect(host.locator('.rsr-li', { hasText: 'KAUST' }).locator('.rsl-item-m')).toContainText('ترايثلون · ثول · ');
    await expect(host.locator('.rsr-li', { hasText: 'KAUST' }).locator('.rsr-tag')).toHaveText('لك');
    await host.locator('#rsr-q').fill('giu');
    await expect(host.locator('.rsr-tab')).toHaveText(['السباقات', 'المتسابقون']);
    await host.locator('.rsr-tab').nth(1).click();
    await expect(host.locator('.rsr-fin .rsb-time')).toHaveAttribute('dir', 'ltr');
    await expect(host.locator('.rsr-more')).toHaveText('اكتب أكثر لتضييق النتائج');
    expect(await page.evaluate(`document.documentElement.scrollWidth<=document.documentElement.clientWidth`)).toBe(true);
  });
});

test.describe('@customer:account race results, the rework: inside a race', () => {
  test('the top: the banner, the chips, the star, the podium above the search; the filters a race has no data for are not offered', async ({ page }) => {
    const calls: Call[] = [];
    await rider(page, { results_list: { ok: true, items: rwItems(), signed_in: true }, result_get: { ok: true, item: rwRace() }, result_fav: (b: Row) => ({ ok: true, fav: b.p_on }) }, calls);
    const host = await races(page);
    await host.locator('.rsr-li', { hasText: 'KAUST' }).locator('.rsl-item').click();
    const pg = page.locator('#rsl-page');
    await expect(pg.locator('img.rsb-ban')).toHaveAttribute('src', RW_TH);
    await expect(pg.locator('.rsb-title')).toHaveText('KAUST Triathlon 2026 results');
    await expect(pg.locator('.rsb-meta .rsb-mchip')).toHaveCount(3);
    await expect(pg.locator('.rsb-m-sport')).toHaveText('Triathlon');
    await expect(pg.locator('.rsb-m-sport svg')).toHaveCount(1);
    await expect(pg.locator('.rsb-m-city')).toHaveText('Thuwal');
    await expect(pg.locator('.rsb-pod li')).toHaveCount(3);
    // in this order: the title, the chips, the podium, the search, Filters, the rows
    const order = await pg.evaluate((el) => ['.rsb-title', '.rsb-meta', '.rsb-pod', '#rsb-q', '.rsb-fbtn', '.rsb-row'].map((s) => el.querySelector(s)!)
      .every((n, i, a) => !i || !!(a[i - 1].compareDocumentPosition(n) & Node.DOCUMENT_POSITION_FOLLOWING)));
    expect(order).toBe(true);
    // the star on top is the list's own
    const star = pg.locator('#rsb-fav .rsr-star');
    await expect(star).toHaveAttribute('aria-pressed', 'false');
    await star.click();
    await expect(star).toHaveAttribute('aria-pressed', 'true');
    await expect(star).toHaveAttribute('aria-label', 'Remove from favourites');
    await expect.poll(() => calls.filter((c) => c.fn === 'result_fav').map((c) => c.body)).toEqual([{ p_id: 'c1', p_token: 'tok-spec', p_rid: 11, p_on: true }]);
    // this race: finish times, but no pace, no team or club, nobody who did not finish
    await pg.locator('.rsb-fbtn').click();
    await expect(pg.locator('#rsb-f-tmin')).toBeVisible();
    await expect(pg.locator('#rsb-f-pmin')).toHaveCount(0);
    await expect(pg.locator('#rsb-f-tm')).toHaveCount(0);
    await expect(pg.locator('.rsb-f-st')).toHaveCount(0);
    // searching hides the podium, as before
    await pg.locator('#rsb-q').fill('giu');
    await expect(pg.locator('.rsb-pod')).toHaveCount(0);
    await page.locator('.rsl-pg-x').click();
    await expect(host.locator('.rsr-favs .rsl-item')).toHaveCount(2);
  });

  test('a race opened from elsewhere: a star only when the database says whose favourite it is; a post with no whole race has the same top', async ({ page }) => {
    const calls: Call[] = [];
    let item: Row = rwRace();
    await rider(page, { result_get: () => ({ ok: true, item }), result_fav: (b: Row) => ({ ok: true, fav: b.p_on }) }, calls);
    await page.evaluate(`_rslOpen('11')`);
    const pg = page.locator('#rsl-page');
    await expect(pg.locator('.rsb-meta .rsb-mchip')).toHaveCount(3);
    await expect(pg.locator('#rsb-fav .rsr-star')).toHaveCount(0);
    await page.locator('.rsl-pg-x').click();
    item = whole(5, { event: 'Victory Lap', title: 'Victory Lap results', sport: 'fitness', city: 'Jeddah', fav: true });
    await page.evaluate(`_rslOpen('5')`);
    await expect(pg.locator('.rsb-title')).toHaveText('Victory Lap results');
    await expect(pg.locator('.rsb-m-sport')).toHaveText('Fitness');
    await expect(pg.locator('.rsl-tab tbody tr')).toHaveCount(2);
    await expect(pg.locator('#rsb-fav .rsr-star')).toHaveAttribute('aria-pressed', 'true');
    await pg.locator('#rsb-fav .rsr-star').click();
    await expect(pg.locator('#rsb-fav .rsr-star')).toHaveAttribute('aria-pressed', 'false');
    await expect.poll(() => calls.filter((c) => c.fn === 'result_fav').map((c) => c.body.p_on)).toEqual([false]);
  });

  test('more filters behind Filters: finished or not, team or club, the finish time and the pace from and to', async ({ page }) => {
    const calls: Call[] = [];
    const run = { v: 1, source: 'staff', contests: [{ k: 'k10', name: '10 KM', team: false }], rows: [
      { id: 'a1', k: 'k10', b: '1', n: 'Amal One', g: 'F', r: 1, t: '40:00', p: '4:00 min/km', cl: 'Jeddah Runners' },
      { id: 'a2', k: 'k10', b: '2', n: 'Badr Two', g: 'M', r: 2, t: '50:00', p: '5:00 min/km', tm: 'Team Falcon' },
      { id: 'a3', k: 'k10', b: '3', n: 'Dana Three', g: 'F', r: 3, t: '1:05:00', p: '6:30 min/km', cl: 'Jeddah Runners' },
      { id: 'a4', k: 'k10', b: '4', n: 'Emad Four', g: 'M', t: 'DNF', cl: 'Falcon Club' }] };
    await rider(page, { result_get: { ok: true, item: whole(40, { event: 'Ten', title: 'Ten results', standings: [], detailed: true, detail: run }) } }, calls);
    await page.evaluate(`_rslOpen('40')`);
    const pg = page.locator('#rsl-page'), names = () => pg.locator('.rsb-row strong').allInnerTexts();
    await expect(pg.locator('.rsb-row')).toHaveCount(4);
    await pg.locator('.rsb-fbtn').click();
    // finished / did not finish
    await expect(pg.locator('.rsb-f-st .rsb-pill')).toHaveText(['All', 'Finished', 'Did not finish']);
    await pg.locator('.rsb-f-st .rsb-pill', { hasText: 'Did not finish' }).click();
    await expect.poll(names).toEqual(['Emad Four']);
    await expect(pg.locator('.rsb-fbtn .rsb-fn')).toHaveText('1');
    await pg.locator('.rsb-f-st .rsb-pill', { hasText: 'Finished' }).click();
    await expect(pg.locator('.rsb-row')).toHaveCount(3);
    await pg.locator('.rsb-f-st .rsb-pill', { hasText: 'All' }).click();
    // team or club: its words, capitals and marks aside
    await pg.locator('#rsb-f-tm').fill('FALCON');
    await pg.locator('#rsb-f-tm').press('Enter');
    await expect.poll(names).toEqual(['Badr Two', 'Emad Four']);
    await pg.locator('.rsb-clear').click();
    await expect(pg.locator('.rsb-row')).toHaveCount(4);
    // the finish time from and to: h:mm:ss, mm:ss or minutes alone; leaving the field keeps the place in the form
    await pg.locator('#rsb-f-tmin').fill('45:00');
    await pg.locator('#rsb-f-tmin').press('Tab');
    await expect.poll(names).toEqual(['Badr Two', 'Dana Three']); // a row with no time is out
    await expect(pg.locator('#rsb-f-tmax')).toBeFocused();
    await pg.locator('#rsb-f-tmax').fill('55');
    await pg.locator('#rsb-f-tmax').press('Enter');
    await expect.poll(names).toEqual(['Badr Two']);
    await expect(pg.locator('.rsb-fbtn .rsb-fn')).toHaveText('2');
    await expect(pg.locator('#rsb-f-tmin')).toHaveValue('45:00');
    await pg.locator('.rsb-clear').click();
    await expect(pg.locator('#rsb-f-tmin')).toHaveValue('');
    // the pace
    await pg.locator('#rsb-f-pmax').fill('4:30');
    await pg.locator('#rsb-f-pmax').press('Enter');
    await expect.poll(names).toEqual(['Amal One']);
    await pg.locator('#rsb-f-pmin').fill('soon');
    await pg.locator('#rsb-f-pmin').press('Enter');
    await expect.poll(names).toEqual(['Amal One']); // what is no time is not a filter
    await expect(pg.locator('.rsb-fbtn .rsb-fn')).toHaveText('1');
  });

  test('a big race: the new filters are the database\'s work (st, tm, tmin, tmax, pmin, pmax)', async ({ page }) => {
    const calls: Call[] = [];
    const mk = (i: number) => ({ id: 'p' + i, k: 'k10', b: String(1000 + i), n: 'Runner ' + i, g: 'M', r: i, t: '40:' + String(i % 60).padStart(2, '0'), p: '4:00 min/km', cl: 'Riyadh Runners' });
    const big = { v: 1, big: 30, contests: [{ k: 'k10', name: '10 KM', team: false }], rows: [],
      stats: { k10: { n: 260, g: {}, nat: {}, ag: {}, p: true, b: true, legKs: [], legs: {}, win: { t: '30:00', n: 'Runner 1' }, avg: 2500 } } };
    await rider(page, { result_rows: (b: Row) => ({ ok: true, total: 3, off: 0, rows: (b.p as Row).fs ? [] : [mk(1), mk(2), mk(3)] }),
      result_get: { ok: true, item: whole(30, { event: 'Riyadh Marathon', title: 'Riyadh Marathon 2026 results', standings: [], detailed: true, detail: big }) } }, calls);
    await page.evaluate(`_rslOpen('30')`);
    const pg = page.locator('#rsl-page');
    await expect(pg.locator('.rsb-row')).toHaveCount(3);
    const asked = () => calls.filter((c) => c.fn === 'result_rows').map((c) => c.body.p as Row);
    expect(asked().find((p) => p.k)).toEqual({ k: 'k10', g: '', ag: '', nat: '', sort: 'finish', dir: 'asc', off: 0, lim: 100 }); // nothing new is sent until asked for
    await pg.locator('.rsb-fbtn').click();
    await pg.locator('.rsb-f-st .rsb-pill', { hasText: 'Did not finish' }).click();
    await pg.locator('#rsb-f-tm').fill('riyadh');
    await pg.locator('#rsb-f-tm').press('Enter');
    await pg.locator('#rsb-f-tmin').fill('35:00');
    await pg.locator('#rsb-f-tmin').press('Enter');
    await pg.locator('#rsb-f-tmax').fill('1:00:00');
    await pg.locator('#rsb-f-tmax').press('Enter');
    await pg.locator('#rsb-f-pmin').fill('3:30');
    await pg.locator('#rsb-f-pmin').press('Enter');
    await pg.locator('#rsb-f-pmax').fill('5');
    await pg.locator('#rsb-f-pmax').press('Enter');
    await expect.poll(() => asked().some((p) => p.st === 'dnf' && p.tm === 'riyadh' && p.tmin === 2100 && p.tmax === 3600 && p.pmin === 210 && p.pmax === 300 && p.k === 'k10')).toBe(true);
    await expect(pg.locator('.rsb-fbtn .rsb-fn')).toHaveText('6');
  });

  test('compare two: Compare marks a row (a chip by the search, not a bar at the bottom); Compare on a second opens a centred pop-up with both times as bars and the gap', async ({ page }) => {
    const calls: Call[] = [];
    const d2 = { ...detail, rows: [...detail.rows, { id: 'x9', k: 'oly', b: '99', n: 'Nora Short', ag: 'F16-44', g: 'F', r: 6, gr: 2, ar: 2, t: '2:50:00', legs: { swim: leg('30:00', '', 7, 2) } }] };
    await rider(page, { result_get: { ok: true, item: race({ detail: d2 }) } }, calls);
    await page.evaluate(`_rslOpen('11')`);
    const pg = page.locator('#rsl-page'), row = (n: string) => pg.locator('.rsb-row', { hasText: n });
    await expect(pg.locator('#rsb-cmp .rsb-cmpc')).toHaveCount(0);
    await row('Feher Moussa').locator('.rsb-row-b').click();
    await row('Feher Moussa').locator('.rsb-cmp-b').click();
    // marked: the chip under the search, in the page's flow
    const chip = pg.locator('#rsb-cmp .rsb-cmpc');
    await expect(chip).toContainText('Comparing with Feher Moussa');
    expect(await chip.evaluate((el) => { for (let n: Element | null = el; n && n.id !== 'rsl-page'; n = n.parentElement) if (['fixed', 'sticky'].includes(getComputedStyle(n).position)) return false; return true; })).toBe(true);
    await expect(row('Feher Moussa').locator('.rsb-cmp-b')).toHaveAttribute('aria-pressed', 'true');
    await expect(pop(page)).toHaveCount(0);
    // the chip stops it
    await chip.getByRole('button', { name: 'Stop comparing' }).click();
    await expect(pg.locator('#rsb-cmp .rsb-cmpc')).toHaveCount(0);
    await row('Feher Moussa').locator('.rsb-cmp-b').click();
    // the second row: found by the search, the mark kept
    await pg.locator('#rsb-q').fill('spec');
    await expect(chip).toContainText('Feher Moussa');
    await row('Spec Rider').locator('.rsb-row-b').click();
    await row('Spec Rider').locator('.rsb-cmp-b').click();
    const box = pop(page);
    await expect(box).toBeVisible();
    await expect(box.locator('#rsl-pop-t')).toHaveText('Compare');
    await expect(box.locator('.rsl-all')).toHaveCount(0);
    await expect(box.locator('.rsb-cmp-who strong')).toHaveText(['Feher Moussa', 'Spec Rider']);
    await expect(box.locator('.rsb-cmp-k')).toHaveText(['Finish', 'Swim', 'Bike', 'Run']);
    const side = (leg: number, n: number) => box.locator('.rsb-cmp-leg').nth(leg).locator('.rsb-cmp-s').nth(n);
    const w = (leg: number, n: number) => side(leg, n).locator('.rsb-cmp-bar i').evaluate((el) => (el as HTMLElement).style.getPropertyValue('--rsb-w'));
    // the finish: Feher faster (the full bar, marked), the gap on Spec Rider's side, whose bar is shorter
    await expect(side(0, 0)).toHaveClass(/rsb-cmp-f/);
    await expect(side(0, 0).locator('.rsb-cmp-t')).toHaveText('1:58:16');
    await expect(side(0, 0).locator('.rsb-cmp-g')).toHaveCount(0);
    await expect(side(0, 0).locator('.sr-only')).toHaveText('Faster');
    await expect(side(0, 1)).not.toHaveClass(/rsb-cmp-f/);
    await expect(side(0, 1).locator('.rsb-cmp-t')).toHaveText('2:40:10');
    await expect(side(0, 1).locator('.rsb-cmp-g')).toHaveText('+41:54');
    await expect.poll(() => w(0, 0)).toBe('1');
    await expect.poll(() => w(0, 1)).toBe('0.74');
    // the swim: Spec Rider faster
    await expect(side(1, 1)).toHaveClass(/rsb-cmp-f/);
    await expect(side(1, 0).locator('.rsb-cmp-g')).toHaveText('+2:27');
    await expect.poll(() => w(1, 0)).toBe('0.89');
    expect(await side(1, 1).locator('.rsb-cmp-bar i').evaluate((el) => el.getBoundingClientRect().width > 0)).toBe(true);
    expect(await side(1, 0).locator('.rsb-cmp-bar i').evaluate((el) => el.getBoundingClientRect().width)).toBeLessThan(await side(1, 1).locator('.rsb-cmp-bar i').evaluate((el) => el.getBoundingClientRect().width));
    // centred, over the page
    const r = await box.boundingBox(), vp = page.viewportSize()!;
    expect(Math.abs(r!.x + r!.width / 2 - vp.width / 2)).toBeLessThan(2);
    expect(Math.abs(r!.y + r!.height / 2 - vp.height / 2)).toBeLessThan(vp.height * 0.12);
    await box.locator('.rsl-ok').click();
    await expect(pop(page)).toHaveCount(0);
    await expect(page.locator('#rsl-pg')).toBeVisible(); // the board stays, the mark too
    await expect(chip).toContainText('Feher Moussa');
    // a leg only one of them has is shown for that one
    await pg.locator('#rsb-q').fill('nora');
    await row('Nora Short').locator('.rsb-row-b').click();
    await row('Nora Short').locator('.rsb-cmp-b').click();
    await expect(box.locator('.rsb-cmp-k')).toHaveText(['Finish', 'Swim', 'Bike', 'Run']);
    await expect(side(2, 0).locator('.rsb-cmp-t')).toHaveText('1:01:36');
    await expect(side(2, 1).locator('.rsb-cmp-t')).toHaveText('–');
    await expect(side(2, 1).locator('.rsb-cmp-bar i')).toHaveCount(0);
    await expect(side(2, 0).locator('.rsb-cmp-g')).toHaveCount(0);
    await expect(side(2, 0)).not.toHaveClass(/rsb-cmp-f/);
    await expect.poll(() => w(2, 0)).toBe('1');
  });

  test('compare in Arabic: the words, the times left to right, nothing wider than a phone', async ({ page }) => {
    const calls: Call[] = [];
    await page.addInitScript(() => localStorage.setItem('cq_lang', 'ar'));
    await page.setViewportSize({ width: 375, height: 760 });
    await rider(page, { result_get: { ok: true, item: rwRace() } }, calls);
    await page.evaluate(`_rslOpen('11')`);
    const pg = page.locator('#rsl-page'), row = (n: string) => pg.locator('.rsb-row', { hasText: n });
    await expect(pg.locator('.rsb-m-sport')).toHaveText('ترايثلون');
    await expect(pg.locator('.rsb-m-city')).toHaveText('ثول');
    await row('Feher Moussa').locator('.rsb-row-b').click();
    await expect(row('Feher Moussa').locator('.rsb-cmp-b')).toHaveText('قارن');
    await row('Feher Moussa').locator('.rsb-cmp-b').click();
    await expect(pg.locator('#rsb-cmp .rsb-cmpc')).toContainText('مقارنة مع Feher Moussa');
    await row('Jack Strode').locator('.rsb-row-b').click();
    await row('Jack Strode').locator('.rsb-cmp-b').click();
    const box = pop(page);
    await expect(box.locator('#rsl-pop-t')).toHaveText('قارن');
    await expect(box.locator('.rsb-cmp-k')).toHaveText(['الوقت النهائي', 'السباحة', 'الدراجة', 'الجري']);
    await expect(box.locator('.rsb-cmp-t').first()).toHaveAttribute('dir', 'ltr');
    await expect(box.locator('.rsb-cmp-g').first()).toHaveText('+16:00');
    expect(await box.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
    expect(await page.evaluate(`document.documentElement.scrollWidth<=document.documentElement.clientWidth`)).toBe(true);
    await box.locator('.rsl-ok').click();
    await pg.locator('.rsb-fbtn').click();
    await expect(pg.locator('.rsb-rng .rsb-pills-k').first()).toHaveText('زمن الإنهاء');
    await expect(pg.locator('#rsb-f-tmin')).toHaveAttribute('dir', 'ltr');
  });
});

// ── Staff: People > Results ────────────────────────────────────────────────────────────────────────────────────────
type StaffDb = { items: Row[]; calls: Call[]; detail?: Row; links?: Row[]; custs?: Row[]; dv?: string; dvNow?: string };
async function staffDb(page: Page, db: StaffDb) {
  await page.route(/\/rest\/v1\/rpc\/staff_result/, async (route) => {
    const fn = /rpc\/(\w+)/.exec(route.request().url())![1];
    let body: Row = {};
    try { body = route.request().postDataJSON() as Row; } catch { /* none */ }
    db.calls.push({ fn, body });
    const ok = (v: unknown) => route.fulfill({ status: 200, headers: J, body: JSON.stringify(v) });
    if (fn === 'staff_results') return ok(db.items);
    if (fn === 'staff_result_get') { const x = db.items.find((y) => y.id === body.p_rid); return ok(x ? { ...whole(Number(x.id)), ...x, ...(db.detail ? { detail: db.detail, badge: null } : {}), ...(db.dv ? { dv: db.dv } : {}) } : null); }
    // the whole race and its links (migration 20261207003000), as the database answers
    const L = db.links || (db.links = []);
    const refuse = (code: string) => route.fulfill({ status: 400, headers: J, body: JSON.stringify({ code: 'P0001', message: code }) });
    if (fn === 'staff_result_links') return ok({ sessions: [], badge: null, links: L });
    if (fn === 'staff_result_link_delete') { db.links = L.filter((l) => l.id !== body.p_id); return ok(1); }
    if (fn === 'staff_result_links_bulk') { for (const x of body.p_items as Row[]) L.push({ id: 200 + L.length, row: x.row, customer: x.customer, name: (db.custs || []).find((c) => c.id === x.customer)?.name, legs: [], status: 'linked', source: 'suggest' }); return ok({ done: (body.p_items as Row[]).length, skipped: 0 }); }
    if (fn === 'staff_result_link_save') {
      const q = body.p as Row, team = q.row === 'p1127';
      if (q.status === 'linked' && !team && L.some((l) => l.row === q.row && l.status === 'linked' && l.customer !== q.customer)) { if (!q.replace) return refuse('TAKEN'); db.links = L.filter((l) => !(l.row === q.row && l.status === 'linked')); }
      if (q.status === 'linked' && team && !(q.legs as string[]).length) return refuse('LEGS');
      const was = (db.links as Row[]).find((l) => l.row === q.row && l.customer === q.customer);
      if (was) Object.assign(was, { status: q.status, legs: q.legs }); else (db.links as Row[]).push({ id: 300 + (db.links as Row[]).length, row: q.row, customer: q.customer, name: (db.custs || []).find((c) => c.id === q.customer)?.name, legs: q.legs, status: q.status, source: q.source });
      return ok(1);
    }
    if (fn === 'staff_result_detail_save' && db.dvNow && body.p_base !== db.dvNow) return refuse('STALE');
    if (fn === 'staff_result_detail_save') { const dd = body.p_detail as { rows: Row[] }; dd.rows.forEach((r, i) => { if (!r.id) r.id = 'rnew' + i; }); db.detail = dd as unknown as Row; return ok({ ok: true, rows: dd.rows.length, unlinked: 0, detail: dd }); }
    if (fn === 'staff_result_delete') { db.items = db.items.filter((y) => y.id !== body.p_rid); return ok(1); }
    const p = body.p as Row;
    const id = p.id ? Number(p.id) : 100 + db.items.length;
    db.items = [{ ...post(id), title: p.title, event: p.event, status: p.status, popup: p.popup, members_only: p.members_only, seen: 0,
      updated_at: '2099-01-01T10:00:00Z', rows: (p.standings as Row[]).length }, ...db.items.filter((y) => y.id !== id)];
    return ok(id);
  });
}
async function staff(page: Page, db: StaffDb) {
  await stubSupabase(page, { sessions: [sess(d(-2), { title: 'Victory Lap' })], queue_entries: [], bikes: [], customers: db.custs || [], site_content: [] });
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
    await tab.locator('#rsx-rows').fill('1\tSara Ahmed\tWomen\t03:10:00\n2, Omar Ali, Men, 03:20:00\n\tNoura Saleh\tWomen\n\n');
    await expect(tab.locator('#rsx-rows-n')).toHaveText('3 places');
    await tab.locator('.rsx-sess input[type="checkbox"]').first().check();
    await tab.locator('#rsx-members_only').check();
    await tab.locator('.rsx-pub').click();
    await expect(tab.locator('.rsx-row')).toHaveCount(2);
    const save = db.calls.find((c) => c.fn === 'staff_result_save')!.body.p as Row;
    expect(save).toMatchObject({ event: 'Masafat Ride', title: 'Masafat 100 km results', link: 'https://example.com/masafat', status: 'published',
      members_only: true, popup: true, sessions: [d(-2)], by: 'Spec Staff' });
    expect(save.standings).toEqual([{ p: '1', n: 'Sara Ahmed', c: 'Women', t: '03:10:00' }, { p: '2', n: 'Omar Ali', c: 'Men', t: '03:20:00' },
      { p: '', n: 'Noura Saleh', c: 'Women', t: '' }]); // a row without a place keeps its name in the name (bug hunt 2026-12-09)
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

// ── Staff: Results and links (staff-results.js; migration 20261207003000) ─────────────────────────────────────────────
const CUSTS: Row[] = [
  { id: 'c1', name: 'Spec Rider', phone: '0500000001', gender: 'male', birth_date: '1995-05-05' },
  { id: 'c2', name: 'Giulia Bennici', phone: '0500000002', gender: 'female', birth_date: '1992-03-03' },
  { id: 'c3', name: 'Someone Else', phone: '0500000003', gender: 'male', birth_date: null },
];
const mgrDb = (links: Row[] = []): StaffDb => ({ items: [{ ...post(11, { detailed: true }), event: 'KAUST Triathlon', title: 'KAUST Triathlon 2026 results', status: 'published', popup: true, seen: 0,
  updated_at: '2099-01-01T09:00:00Z', finishers: 6, links: links.filter((l) => l.status === 'linked').length, claims: links.filter((l) => l.status === 'claimed').length }],
  calls: [], detail: JSON.parse(JSON.stringify(detail)) as Row, links, custs: CUSTS });
async function mgr(page: Page, db: StaffDb) {
  await staff(page, db);
  await page.locator('#tab-results .rsx-row button', { hasText: 'Results and links' }).click();
  await expect(page.locator('#rsxm .rxm-title')).toHaveText('KAUST Triathlon 2026 results');
  return page.locator('#rsxm');
}
const saves = (db: StaffDb) => db.calls.filter((c) => c.fn === 'staff_result_link_save').map((c) => c.body.p as Row);

test.describe('@staff:results results and links', () => {
  test('the post says how many finished, are linked and wait; a rider\'s ask is approved; proposals are linked one by one; a link is taken off', async ({ page }) => {
    const db = mgrDb([{ id: 50, row: 'p1035', customer: 'c9', name: 'Gigi B', phone: '0555000000', legs: [], status: 'claimed', source: 'claim' }]);
    await staff(page, db);
    const row = page.locator('#tab-results .rsx-row');
    await expect(row.locator('.tsm-h')).toContainText('6 finishers');
    await expect(row.locator('.rsx-claims')).toHaveText('1 waiting for an answer');
    await row.locator('button', { hasText: 'Results and links' }).click();
    const m = page.locator('#rsxm');
    // the ask
    await expect(m.locator('.rxm-claims .rxm-card')).toHaveCount(1);
    await expect(m.locator('.rxm-claims .rxm-card')).toContainText('Gigi B');
    await expect(m.locator('.rxm-claims .rxm-card')).toContainText('Giulia Bennici');
    // proposals: a finisher and the account of its name, with why
    const sg = m.locator('.rxm-sugg .rxm-card');
    await expect(sg).toHaveCount(2);
    const spec = m.locator('.rxm-sugg .rxm-card[data-row="p1042"]');
    await expect(spec).toContainText('Same name');
    await expect(spec).toContainText('Gender fits');
    await expect(spec).toContainText('Age fits');
    await expect(m.locator('.rxm-all')).toHaveText('Link the 2 sure ones');
    await spec.locator('.rxm-ok').click();
    await expect.poll(() => saves(db)[0]).toMatchObject({ rid: '11', row: 'p1042', customer: 'c1', status: 'linked', source: 'suggest', legs: [] });
    await expect(sg).toHaveCount(1);
    await expect(m.locator('.rxm-row[data-row="p1042"] .rxm-acc')).toContainText('Spec Rider');
    // approve the ask: the row is that account's, and the other proposal for it goes
    await m.locator('.rxm-claims .rxm-ok').click();
    await expect.poll(() => saves(db)[1]).toMatchObject({ row: 'p1035', customer: 'c9', status: 'linked' });
    await expect(m.locator('.rxm-claims')).toHaveCount(0);
    await expect(sg).toHaveCount(0);
    await expect(m.locator('.rxm-meta')).toContainText('2 linked');
    // unlink on a second tap
    const un = m.locator('.rxm-row[data-row="p1042"] .rxm-un');
    await un.click();
    await expect(un).toHaveText('Tap again to unlink');
    await un.click();
    await expect.poll(() => db.calls.filter((c) => c.fn === 'staff_result_link_delete').length).toBe(1);
    await expect(m.locator('.rxm-row[data-row="p1042"] .rxm-acc')).toHaveCount(0);
  });

  test('a race opened, left with Back and opened again draws without an error', async ({ page }) => {
    const errs: string[] = [];
    page.on('pageerror', (e) => errs.push(String(e)));
    await staff(page, mgrDb([]));
    const open = page.locator('#tab-results .rsx-row button', { hasText: 'Results and links' });
    const m = page.locator('#rsxm');
    for (let i = 0; i < 3; i++) {
      await open.click();
      await expect(m.locator('.rxm-title')).toBeVisible();
      await m.locator('.rxm-back').click();
      await expect(m).toHaveCount(0);
      await expect(page.locator('#tab-results .rsx-row')).toHaveCount(1);
    }
    expect(errs).toEqual([]);
  });
  test('all the sure proposals at once; a declined ask', async ({ page }) => {
    const db = mgrDb([{ id: 50, row: 'p1127', customer: 'c3', name: 'Someone Else', legs: ['run'], status: 'claimed', source: 'claim' }]);
    const m = await mgr(page, db);
    await expect(m.locator('.rxm-claims .rxm-card')).toContainText('Run');
    await m.locator('.rxm-claims .rxm-no').click();
    await expect.poll(() => saves(db)[0]).toMatchObject({ row: 'p1127', customer: 'c3', status: 'declined' });
    await m.locator('.rxm-all').click();
    await expect.poll(() => db.calls.find((c) => c.fn === 'staff_result_links_bulk')?.body.p_items).toEqual([{ row: 'p1035', customer: 'c2', legs: [] }, { row: 'p1042', customer: 'c1', legs: [] }]);
    await expect(m.locator('.rxm-sugg')).toHaveCount(0);
  });

  test('a relay\'s row is its legs: each leg takes an account, one account may hold two, a leg comes off alone; an individual\'s row that is taken asks before replacing', async ({ page }) => {
    const db = mgrDb([{ id: 60, row: 'p1042', customer: 'c1', name: 'Spec Rider', legs: [], status: 'linked', source: 'staff' }]);
    const m = await mgr(page, db);
    const team = m.locator('.rxm-row[data-row="p1127"]'), slot = (k: string) => team.locator(`.rxm-slot[data-leg="${k}"]`);
    // the race's order, each leg with its time, none linked yet
    await expect(team.locator('.rxm-slot-k')).toHaveText([/^Swim\s+13:41$/, /^Bike\s+30:56$/, /^Run\s+26:27$/]);
    await expect(team.locator('.rxm-teamn')).toHaveText('0 of 3 parts linked');
    // the bike leg: any account, by name
    await slot('bike').locator('.rxm-pick').click();
    await slot('bike').locator('#rxm-pq').fill('some');
    await expect(slot('bike').locator('.rxm-cand')).toHaveCount(1);
    await slot('bike').locator('.rxm-cand .rxm-ok').click();
    await expect.poll(() => saves(db)[0]).toMatchObject({ row: 'p1127', customer: 'c3', legs: ['bike'], status: 'linked' });
    await expect(slot('bike').locator('.rxm-acc')).toContainText('Someone Else');
    await expect(slot('bike').locator('.rxm-pick')).toHaveCount(0);
    await expect(team.locator('.rxm-teamn')).toHaveText('1 of 3 parts linked');
    // the run leg: the team's member is offered first, and now holds two legs
    await slot('run').locator('.rxm-pick').click();
    await expect(slot('run').locator('.rxm-cand')).toHaveCount(1);
    await expect(slot('run').locator('.rxm-cand')).toContainText('On this team');
    await slot('run').locator('.rxm-cand .rxm-ok').click();
    await expect.poll(() => saves(db)[1]).toMatchObject({ row: 'p1127', customer: 'c3', legs: ['bike', 'run'], status: 'linked' });
    // the swim leg: a second account, by mobile: the team is two accounts
    await slot('swim').locator('.rxm-pick').click();
    await slot('swim').locator('#rxm-pq').fill('0500000002');
    await slot('swim').locator('.rxm-cand .rxm-ok').click();
    await expect.poll(() => saves(db)[2]).toMatchObject({ row: 'p1127', customer: 'c2', legs: ['swim'], status: 'linked' });
    await expect(team.locator('.rxm-teamn')).toHaveText('3 of 3 parts linked');
    await expect(slot('swim').locator('.rxm-acc')).toContainText('Giulia Bennici');
    await expect(slot('run').locator('.rxm-acc')).toContainText('Someone Else');
    // one leg comes off alone, on a second tap: the account keeps its other leg
    await slot('run').locator('.rxm-un').click();
    await expect(slot('run').locator('.rxm-un')).toHaveText('Tap again to unlink');
    await slot('run').locator('.rxm-un').click();
    await expect.poll(() => saves(db)[3]).toMatchObject({ row: 'p1127', customer: 'c3', legs: ['bike'], status: 'linked' });
    await expect(slot('run').locator('.rxm-pick')).toHaveText('Link an account');
    await expect(slot('bike').locator('.rxm-acc')).toContainText('Someone Else');
    // its last leg: the account is off the team
    await slot('bike').locator('.rxm-un').click();
    await slot('bike').locator('.rxm-un').click();
    await expect.poll(() => db.calls.filter((c) => c.fn === 'staff_result_link_delete').length).toBe(1);
    await expect(team.locator('.rxm-teamn')).toHaveText('1 of 3 parts linked');
    // the individual's row is Spec Rider's: linking another account asks first
    const one = m.locator('.rxm-row[data-row="p1042"]');
    await one.locator('.rxm-pick').click();
    await one.locator('#rxm-pq').fill('0500000002'); // by mobile
    await one.locator('.rxm-cand .rxm-ok').click();
    await expect(one.locator('.rxm-taken')).toContainText('This result is linked to Spec Rider');
    await one.locator('.rxm-rep').click();
    await expect.poll(() => saves(db).at(-1)).toMatchObject({ row: 'p1042', customer: 'c2', replace: true });
    await expect(one.locator('.rxm-acc')).toContainText('Giulia Bennici');
  });

  test('Results: a finisher edited, places worked out from the times, saved; a spreadsheet\'s copy read into a new contest', async ({ page }) => {
    const db = mgrDb();
    db.dv = 'dv-1';
    const m = await mgr(page, db);
    await m.locator('.rxm-tab', { hasText: 'Results' }).click();
    await expect(m.locator('.rxm-t tbody tr')).toHaveCount(5);
    await expect(m.locator('.rxm-t thead th')).toHaveText(['Place', 'Bib', 'Name', 'Age group', 'Swim', 'Bike', 'Run', 'Finish', '']);
    await expect(m.locator('.rxm-save')).toBeDisabled();
    // the server's own version check (bug hunt 2026-12-09 mod14-3): the save names the copy read, and a save by
    // someone else meanwhile is refused in words
    db.dvNow = 'dv-other';
    await m.locator('.rxm-t tbody tr', { hasText: 'Spec Rider' }).locator('.rxm-ed').click();
    await m.locator('#rx-t').fill('1:51:00');
    await m.locator('.rxm-rowok').click();
    await m.locator('.rxm-save').click();
    await expect(m.locator('.cu-acc-err').first()).toContainText('Someone else saved this race meanwhile');
    expect(db.calls.find((c) => c.fn === 'staff_result_detail_save')!.body.p_base).toBe('dv-1');
    db.calls.length = 0; db.dvNow = undefined;
    await m.locator('.rxm-t tbody tr', { hasText: 'Spec Rider' }).locator('.rxm-ed').click();
    await m.locator('#rx-t').fill('1:50:00');
    await m.locator('#rx-l-swim-0').fill('19:00');
    await m.locator('.rxm-rowok').click();
    await m.locator('.rxm-recalc').click();
    await expect(m.locator('.rxm-t tbody tr').first()).toContainText('Spec Rider');
    await expect(m.locator('.rxm-meta')).toContainText('Unsaved changes');
    await m.locator('.rxm-save').click();
    await expect.poll(() => db.calls.find((c) => c.fn === 'staff_result_detail_save')).toBeTruthy();
    const sent = (db.calls.find((c) => c.fn === 'staff_result_detail_save')!.body.p_detail as { rows: Row[] }).rows.find((r) => r.n === 'Spec Rider')!;
    expect(sent).toMatchObject({ id: 'p1042', t: '1:50:00', r: 1, gr: 1, ar: 1 });
    expect((sent.legs as Record<string, unknown[]>).swim.slice(0, 3)).toEqual(['19:00', '1:18 min/100m', 1]);
    await expect(m.locator('.rxm-meta')).not.toContainText('Unsaved changes');
    // Import: a spreadsheet's copy
    await m.locator('.rxm-tab', { hasText: 'Import' }).click();
    await m.locator('#rxm-paste').fill('Contest\tBib\tName\tGender\tTime\tSwim\tRun\nFun Run\t7\tNew Person\tF\t25:00\t5:00\t20:00\nFun Run\t8\tOther One\tM\t24:00\t6:00\t18:00');
    await m.locator('.rxm-pread').click();
    await expect(m.locator('.rxm-got')).toContainText('2 finishers in 1 contests');
    await m.locator('.rxm-use').click();
    await expect(m.locator('.rxm-t tbody tr')).toHaveCount(2);
    await expect(m.locator('.rxm-t tbody tr').first()).toContainText('Other One'); // the faster one first
    await expect(m.locator('.rxm-t thead th')).toHaveText(['Place', 'Bib', 'Name', 'Age group', 'Swim', 'Run', 'Finish', '']);
    // leaving with unsaved changes asks once
    await m.locator('.rxm-back').click();
    await expect(m.locator('.rxm-back')).toHaveText('Tap again to leave without saving');
    await m.locator('.rxm-back').click();
    await expect(page.locator('#rsxm')).toHaveCount(0);
  });

  test('a doubles race edited by staff keeps its groups and partners; places are worked out per team', async ({ page }) => {
    const db = mgrDb(); db.detail = JSON.parse(JSON.stringify(vlDetail)) as Row;
    const m = await mgr(page, db);
    await expect(m.locator('.rxm-row[data-row="b64"]')).toContainText('with Rakan Alireza');
    await m.locator('.rxm-tab', { hasText: 'Results' }).click();
    await m.locator('.rxm-bar select').selectOption('md_el');
    await expect(m.locator('.rxm-t tbody tr')).toHaveCount(8);
    // the fourth team was faster than the third after all: both partners' times, then the places
    for (const n of ['Emad Saad', 'Mohammed Jaafar']) {
      await m.locator('.rxm-t tbody tr', { hasText: n }).locator('.rxm-ed').click();
      await m.locator('#rx-t').fill('49:00');
      await m.locator('.rxm-rowok').click();
    }
    await m.locator('.rxm-t tbody tr', { hasText: 'Sahbi Daboussi' }).locator('.rxm-ed').click();
    await m.locator('#rx-n').fill('Sahbi Dabousi');
    await m.locator('.rxm-rowok').click();
    await m.locator('.rxm-recalc').click();
    await m.locator('.rxm-save').click();
    await expect.poll(() => db.calls.find((c) => c.fn === 'staff_result_detail_save')).toBeTruthy();
    const sent = db.calls.find((c) => c.fn === 'staff_result_detail_save')!.body.p_detail as { rows: Row[]; contests: Row[] };
    expect(sent.contests.find((c) => c.k === 'md_el')).toMatchObject({ grp: 'Men’s Doubles', tab: 'Elite · 6.1 km', tab_ar: 'النخبة · 6.1 كم', pair: true });
    const by = (id: string) => sent.rows.find((r) => r.id === id)!;
    expect(by('b39')).toMatchObject({ r: 3, t: '49:00', w: 'Mohammed Jaafar', tm: 'Team 91' });
    expect(by('b38')).toMatchObject({ r: 3, w: 'Emad Saad' });
    expect(by('b58')).toMatchObject({ r: 4, w: 'Spec Rider' });
    expect(by('b69')).toMatchObject({ r: 4 });
    expect(by('b64')).toMatchObject({ r: 1 }); expect(by('b52')).toMatchObject({ r: 1 });
    expect(by('b24')).toMatchObject({ n: 'Sahbi Dabousi', r: 2 });
    expect(by('b22')).toMatchObject({ r: 2, w: 'Sahbi Dabousi' }); // the partner's row says the new name
    expect(by('b107')).toMatchObject({ t: 'DSQ', r: null });
  });

  test('Import from the organiser\'s page: the lists become contests and finishers, a row keeps the participant\'s id', async ({ page }) => {
    const db = mgrDb();
    let asked: Row = {};
    await page.route('**/api/results-import', async (route) => {
      asked = route.request().postDataJSON() as Row;
      return route.fulfill({ status: 200, headers: J, body: JSON.stringify({ ok: true, name: 'Some Race', lists: [
        { contest: '1', contestName: 'Individual Sprint', url: 'https://my.raceresult.com/437828/results#1_575033', fields: ['BIB', 'ID', 'WithStatus([AgeGroupRank.p])', 'DisplayName', 'P1', 'Bike', 'Run', 'TIME'],
          labels: ['Bib', '', 'Place', 'Name', 'Swim', 'Bike', 'Run', 'Time'], groups: [{ name: 'F16-44', rows: [['105', '963', '1.', 'Rautek, Anna', '14:04', '30:35', '28:08', '1:12:47']] }, { name: 'M16-44', rows: [['113', '971', '1.', 'Aref, Eyad', '08:53', '33:40', '20:29', '1:03:02']] }] },
        { contest: '2', contestName: 'Team Sprint', url: 'https://my.raceresult.com/437828/results#2_129C1D', fields: ['BIB', 'ID', 'RANK1.th', 'CLUB', 'P1', 'Bike', 'Run', 'TIME'],
          labels: ['Bib', '', 'Place', 'Team', 'Swim', 'Bike', 'Run', 'Time'], groups: [{ name: 'Team Sprint', rows: [['26', '1127', '1st', 'TKS Middle School Champions', '13:41', '30:56', '26:27', '1:11:04']] }] },
      ] }) });
    });
    const m = await mgr(page, db);
    await m.locator('.rxm-tab', { hasText: 'Import' }).click();
    await m.locator('#rxm-url').fill('https://my.raceresult.com/437828/results#1_575033');
    await m.locator('.rxm-read').click();
    await expect(m.locator('.rxm-got')).toContainText('3 finishers in 2 contests');
    expect(asked.event).toBe('437828');
    await m.locator('.rxm-use').click();
    await expect(m.locator('.rxm-t tbody tr')).toHaveCount(2);
    await expect(m.locator('.rxm-t tbody tr').first()).toContainText('Eyad Aref');
    await m.locator('.rxm-save').click();
    await expect.poll(() => db.calls.find((c) => c.fn === 'staff_result_detail_save')).toBeTruthy();
    const dd = db.calls.find((c) => c.fn === 'staff_result_detail_save')!.body.p_detail as { rows: Row[]; contests: Row[] };
    expect(dd.rows.find((r) => r.n === 'Anna Rautek')).toMatchObject({ id: 'p963', x: '963', k: 'c1', b: '105', ag: 'F16-44', g: 'F', r: 2, gr: 1, ar: 1, t: '1:12:47' });
    // the contest that was already here (the same name) is replaced under its own key: its row keeps its id, so its links
    expect(dd.rows.filter((r) => r.id === 'p1127')).toHaveLength(1);
    expect(dd.rows.find((r) => r.id === 'p1127')).toMatchObject({ k: 'tspr', n: 'TKS Middle School Champions', ag: '', r: 1 });
    expect((dd.rows.find((r) => r.id === 'p1127')!.legs as Record<string, unknown[]>).swim.slice(0, 2)).toEqual(['13:41', '2:53 min/100m']); // the same time: its pace is kept
    expect(dd.contests.map((c) => c.k)).toEqual(['oly', 'tspr', 'c1']);
    expect(dd.contests.find((c) => c.k === 'c1')).toMatchObject({ team: false, name: 'Individual Sprint', legs: ['swim', 'bike', 'run'] });
    // a wrong address is said, nothing is asked
    await m.locator('.rxm-tab', { hasText: 'Import' }).click();
    await m.locator('#rxm-url').fill('https://example.com/437828');
    await m.locator('.rxm-read').click();
    await expect(m.locator('.rxm-body .cu-acc-err')).toHaveText('The results could not be read from that address.');
  });

  // A run's list (2026-12-07): gun and chip time, a pace, a flag and a gender column are a row's own fields, not legs;
  // a disqualified row is no result; the fields are kept by a row's edit and by Work out places.
  test('Import a run: chip time, pace, nationality and gender are read as the row\'s own, a disqualified row is left out, and an edit keeps them', async ({ page }) => {
    const db = mgrDb();
    await page.route('**/api/results-import', (route) => route.fulfill({ status: 200, headers: J, body: JSON.stringify({ ok: true, name: 'A Run', lists: [
      { contest: '0', contestName: 'DEFE 5KM RUN', url: 'https://my.raceresult.com/430882/results#0_672D9B',
        fields: ['BIB', 'ID', 'WithStatus([AUTORANK])', 'DisplayName', 'NATION.FLAG', 'GenderMF', 'choose([CONTEST];[Finish.C1];[Finish.C2];[Finish.c3])', 'choose([CONTEST];[Finish.C1.CHIP];[Finish.C2.CHIP];[Finish.C3.CHIP])', 'choose([CONTEST];[TotalDistance5K.PACE];[TotalDistance1.6K.PACE];[TotalDistance1k.PACE])'],
        labels: ['Bib', '', 'Place', 'Name', 'Nat.', 'Gender', 'Total Time Gun', 'Total Time Chip', 'Avg.Pace'],
        groups: [{ name: 'DEFE 5KM RUN', rows: [['1189', '678', '1', 'AMIN ABDULLAH', '[img:/graphics/flags/AF.svg]', 'M', '16:08', '16:06', '3:13'],
          ['20', '901', '20', 'Sara Test', '[img:/graphics/flags/SA.svg]', 'F', '23:06', '23:02', '4:37'], ['1000', '704', 'DSQ', 'Left Out', '[img:/graphics/flags/SA.svg]', 'F', '2:49', '2:49', '0:33']] }] },
    ] }) }));
    const m = await mgr(page, db);
    await m.locator('.rxm-tab', { hasText: 'Import' }).click();
    await m.locator('#rxm-url').fill('https://my.raceresult.com/430882/results#0_672D9B');
    await m.locator('.rxm-read').click();
    await expect(m.locator('.rxm-got')).toContainText('2 finishers in 1 contests');
    await m.locator('.rxm-use').click();
    await m.locator('.rxm-t tbody tr', { hasText: 'Sara Test' }).locator('.rxm-ed').click();
    await expect(m.locator('#rx-ct')).toHaveValue('23:02');
    await expect(m.locator('#rx-nat')).toHaveValue('SA');
    await m.locator('#rx-an').fill('40');
    await m.locator('#rx-ar').fill('2');
    await m.locator('.rxm-rowok').click();
    await m.locator('.rxm-recalc').click();
    await m.locator('.rxm-save').click();
    await expect.poll(() => db.calls.find((c) => c.fn === 'staff_result_detail_save')).toBeTruthy();
    const dd = db.calls.find((c) => c.fn === 'staff_result_detail_save')!.body.p_detail as { rows: Row[]; contests: Row[] };
    expect(dd.rows.find((r) => r.id === 'p678')).toMatchObject({ n: 'AMIN ABDULLAH', g: 'M', nat: 'AF', t: '16:08', ct: '16:06', p: '3:13 min/km', ag: '', r: 1, gr: 1 });
    expect(dd.rows.find((r) => r.id === 'p678')!.legs).toEqual({});
    expect(dd.rows.find((r) => r.id === 'p901')).toMatchObject({ g: 'F', nat: 'SA', ct: '23:02', an: 40, ar: 2, r: 2, gr: 1 }); // the place in an unnamed group is kept
    expect(dd.rows.some((r) => r.n === 'Left Out')).toBe(false);
    expect((dd.contests.find((c) => c.name === 'DEFE 5KM RUN') as Row).legs).toEqual([]);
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

  test('staff-results.js is stamped into the page, writes no style attribute, and says every word in eleven languages', async ({ page }) => {
    const src = fs.readFileSync(path.join(__dirname, '..', 'staff-results.js'), 'utf8').replace(/^\/\/.*$/gm, '');
    expect(src).not.toMatch(/style\s*=\s*["'`$]/);
    expect(src).not.toMatch(/setAttribute\(\s*['"]style/);
    await staff(page, { items: [], calls: [] }); // the staff half holds the loader
    expect(await page.evaluate(`RSXM_V`)).toMatch(/^[0-9a-f]{10}$/);
    expect(await page.evaluate(`_rsxmLoad()`)).toBe(true);
    expect(await page.evaluate(`Object.entries(RXM_T).filter(([,r])=>r.length!==11||r.some(w=>!w)).map(([k])=>k)`)).toEqual([]);
    expect(await page.evaluate(`RXM_LANGS.join()`)).toBe('en,ar,fr,es,pt,ur,hi,tl,ne,bn,ms'); // the rider file's languages, in its order
  });

  test('the import function: staff only, an event of digits only, and nothing but raceresult.com is asked', async () => {
    const real = globalThis.fetch, asked: string[] = [];
    let staffAnswers = ['false', 'true'];
    globalThis.fetch = (async (u: RequestInfo | URL) => {
      const url = String(u); asked.push(url);
      if (url.includes('/rpc/is_staff')) return new Response(staffAnswers.shift() || 'true');
      if (url.endsWith('/results/config?lang=en')) return new Response(JSON.stringify({ key: 'abcdef123456', server: 'my-in-1.raceresult.com', contests: { 1: 'Sprint' }, eventname: 'Race',
        TabConfig: { Lists: [{ Name: 'Result Lists|Age Group', Contest: '1', ID: 'AB12', Mode: '' }, { Name: 'Kids', Contest: '5', ID: 'ZZ', Mode: 'hidden' }] } }));
      if (url.includes('/results/list?')) return new Response(JSON.stringify({ DataFields: ['BIB', 'ID', 'DisplayName', 'TIME'], list: { Fields: [{ Expression: 'DisplayName', Label: 'Name' }] },
        data: { '#1_Sprint': { '#1_F16-44': [['1', '9', 'Doe, Jane', '1:00:00']] } } }));
      return new Response('{}', { status: 404 });
    }) as typeof fetch;
    try {
      const post = (await freshModule('functions/api/results-import.js')).onRequestPost as (c: { request: Request; env: Record<string, string> }) => Promise<Response>;
      const call = (body: Row) => post({ request: new Request('https://site.test/api/results-import', { method: 'POST', body: JSON.stringify(body) }), env: { SUPABASE_ANON_KEY: 'anon', SUPABASE_URL: 'https://db.test' } });
      expect((await call({ staffToken: 'st', event: '../evil.example' })).status).toBe(400);
      expect((await call({ event: '437828' })).status).toBe(400);
      expect(asked).toHaveLength(0);
      expect((await call({ staffToken: 'st', event: '437828' })).status).toBe(403); // not staff: nothing else is asked
      expect(asked).toHaveLength(1);
      const j = await (await call({ staffToken: 'st', event: '437828' })).json() as { ok: boolean; lists: Row[] };
      expect(j.ok).toBe(true);
      expect(j.lists).toHaveLength(1); // the hidden list is left out
      expect(j.lists[0]).toMatchObject({ contest: '1', contestName: 'Sprint', url: 'https://my.raceresult.com/437828/results#1_AB12', fields: ['BIB', 'ID', 'DisplayName', 'TIME'],
        labels: ['', '', 'Name', ''], groups: [{ name: 'F16-44', rows: [['1', '9', 'Doe, Jane', '1:00:00']] }] });
      const out = asked.filter((x) => !x.startsWith('https://db.test/'));
      expect(out.length).toBe(2);
      expect(out.every((x) => /^https:\/\/my[\w-]*\.raceresult\.com\/437828\/results\//.test(x))).toBe(true);
      staffAnswers = ['true'];
    } finally { globalThis.fetch = real; }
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

// A lap race (2026-12-08, the 3rd Open cycling race at Jeddah Corniche Circuit, raceresult 395519, migration 20261208210000):
// times to the hundredth, a row's lap count (lc) and the race's (contest lc); a rider who did not complete them is a DNF with the
// laps done, listed after the classified riders, more laps first.
test.describe('@customer:account race results, a lap race', () => {
  const laps = {
    v: 1, source: 'raceresult',
    contests: [{ k: 'm1629', name: 'Men 16-29', grp: 'Men', tab: '16-29', team: false, lc: 7, d: 'Corniche Circuit cycling race, 7 laps', link: 'https://my.raceresult.com/395519/results#0_8AF0E5' },
      { k: 'w1629', name: 'Women 16-29', grp: 'Women', tab: '16-29', team: false, lc: 4, link: 'https://my.raceresult.com/395519/results#0_8AF0E5' }],
    rows: [
      { id: 'p59', x: '59', k: 'm1629', b: '209', n: 'Abdu Asiri', g: 'M', ag: '16-29', r: 1, t: '59:07.55', p: '8:27 min/lap', lc: 7 },
      { id: 'p94', x: '94', k: 'm1629', b: '248', n: 'Turki Alkhatib', g: 'M', ag: '16-29', r: 2, t: '59:09.68', p: '8:27 min/lap', lc: 7 },
      { id: 'p232', x: '232', k: 'm1629', b: '311', n: 'Said Mamdouh', g: 'M', ag: '16-29', r: 3, t: '59:09.74', p: '8:27 min/lap', lc: 7 },
      { id: 'p11', x: '11', k: 'm1629', b: '161', n: 'Lapped Five', g: 'M', ag: '16-29', t: 'DNF', lc: 5 },
      { id: 'p23', x: '23', k: 'm1629', b: '172', n: 'Lapped Six', g: 'M', ag: '16-29', t: 'DNF', lc: 6 },
      { id: 'p127', x: '127', k: 'w1629', b: '263', n: 'Sidra Alsharif', g: 'F', ag: '16-29', r: 1, t: '41:18.72', p: '10:20 min/lap', lc: 4 },
    ],
  };
  test('hundredths are read and the gaps said to the hundredth; a Laps column; a DNF after the classified, more laps first; "5 of 7"', async ({ page }) => {
    const it = race({ event: '3rd Open Cycling Race for All', title: '3rd Open Cycling Race for All results', detail: laps }), card = { ...it }; delete card.detail;
    await rider(page, { results_popup: { ok: true, item: card, sessions: {}, latest: post(11) }, result_get: { ok: true, item: it } }, []);
    await pop(page).locator('.rsl-find').click();
    const pg = page.locator('#rsl-page');
    await expect(pg.locator('.rsb-row .rsb-rt strong')).toHaveText(['Abdu Asiri', 'Turki Alkhatib', 'Said Mamdouh', 'Lapped Six', 'Lapped Five']);
    await expect(pg.locator('.rsb-row').nth(1).locator('.rsb-c-gap')).toHaveText('+0:02.13');
    await expect(pg.locator('.rsb-row').nth(2).locator('.rsb-c-gap')).toHaveText('+0:02.19');
    await expect(pg.locator('.rsb-row').nth(4).locator('.rsb-time-fin')).toHaveText('DNF');
    await pg.locator('.rsb-row').nth(4).locator('.rsb-row-b').click();
    await expect(pg.locator('.rsb-open .rsb-facts div')).toHaveText([/Laps\s*5 of 7/]);
    await pg.locator('.rsb-row').nth(1).locator('.rsb-row-b').click();
    await expect(pg.locator('.rsb-open .rsb-facts div')).toHaveText([/Laps\s*7 of 7/, /Pace\s*8:27 min\/lap/]);
    await expect(pg.locator('.rsb-open .rsb-rank', { hasText: 'Behind first' })).toContainText('+0:02.13');
    await page.setViewportSize({ width: 1280, height: 900 }); // a wide screen draws the laps in a column of their own
    await expect(pg.locator('.rsb-hrow')).toContainText('Laps');
  });
});

test.describe('@customer:account race results, the import of a list of every contest', () => {
  test('a dropdown of contests is asked one by one; contests as a list\'s top groups become lists of their own', async () => {
    const real = globalThis.fetch, asked: string[] = [];
    let cfg: Row = {};
    globalThis.fetch = (async (u: RequestInfo | URL) => {
      const url = String(u); asked.push(url);
      if (url.includes('/rpc/is_staff')) return new Response('true');
      if (url.endsWith('/results/config?lang=en')) return new Response(JSON.stringify(cfg));
      if (url.includes('/results/list?')) {
        const f = new URL(url).searchParams.get('f') || '';
        if (cfg.eventname === 'Splash') return new Response(JSON.stringify({ DataFields: ['BIB', 'ID', 'DisplayName', 'TIME'], groupFilters: [{ Type: 1, Value: '5 KM', Values: ['5 KM', '2 KM'] }],
          data: f.startsWith('2 KM') ? { '#2_2 KM': [['2', '8', 'Two', '9:00']] } : { '#1_5 KM': [['1', '7', 'One', '16:00']] } }));
        return new Response(JSON.stringify({ DataFields: ['BIB', 'ID', 'FIRSTNAME', 'NumberOfLaps', 'TIME'],
          data: { '#1_Men 16-29': [['209', '59', 'Rider', '7', '59:07.55']], '#5_Women 16-29': [['263', '127', 'Riderin', '4', '41:18.72']] } }));
      }
      return new Response('{}', { status: 404 });
    }) as typeof fetch;
    try {
      const post = (await freshModule('functions/api/results-import.js')).onRequestPost as (c: { request: Request; env: Record<string, string> }) => Promise<Response>;
      const call = async (event: string) => (await (await post({ request: new Request('https://site.test/api/results-import', { method: 'POST', body: JSON.stringify({ staffToken: 'st', event }) }), env: { SUPABASE_ANON_KEY: 'anon', SUPABASE_URL: 'https://db.test' } })).json()) as { ok: boolean; lists: Row[] };
      cfg = { key: 'abcdef123456', server: 'my3.raceresult.com', contests: { 1: '5 KM', 2: '2 KM' }, eventname: 'Splash', TabConfig: { Lists: [{ Name: 'Overall', Contest: '0', ID: '672D9B' }] } };
      let j = await call('413324');
      expect(j.lists.map((l) => [l.contest, l.contestName, (l.groups as { rows: string[][] }[])[0].rows[0][2]])).toEqual([['1', '5 KM', 'One'], ['2', '2 KM', 'Two']]);
      expect(asked.filter((x) => x.includes('&f=2%20KM%0C%3CIgnore%3E'))).toHaveLength(1);
      cfg = { key: 'abcdef123456', server: 'my1.raceresult.com', contests: { 1: 'Men 16-29', 5: 'Women 16-29' }, eventname: 'Cycling', TabConfig: { Lists: [{ Name: 'Online|Final', Contest: '0', ID: '8AF0E5' }] } };
      j = await call('395519');
      expect(j.lists.map((l) => [l.contest, l.contestName])).toEqual([['1', 'Men 16-29'], ['5', 'Women 16-29']]);
    } finally { globalThis.fetch = real; }
  });
});

// Bug hunt 2026-12-09: a cut import says so, the gender of a parent group is kept, no column is offered past what a row holds,
// a contest name matches loosely, and an unnamed contest's key cannot clash with a named one's.
test.describe('@customer:account race results, the import\'s limits', () => {
  test('the reader says when it cut the race; a parent group and a loose contest name are handed back; columns stop where rows stop', async () => {
    const real = globalThis.fetch;
    let cfg: Row = {}, list: Row = {};
    globalThis.fetch = (async (u: RequestInfo | URL) => {
      const url = String(u);
      if (url.includes('/rpc/is_staff')) return new Response('true');
      if (url.endsWith('/results/config?lang=en')) return new Response(JSON.stringify(cfg));
      if (url.includes('/results/list?')) return new Response(JSON.stringify(list));
      return new Response('{}', { status: 404 });
    }) as typeof fetch;
    try {
      const post = (await freshModule('functions/api/results-import.js')).onRequestPost as (c: { request: Request; env: Record<string, string> }) => Promise<Response>;
      const call = async () => (await (await post({ request: new Request('https://site.test/api/results-import', { method: 'POST', body: JSON.stringify({ staffToken: 'st', event: '437828' }) }), env: { SUPABASE_ANON_KEY: 'anon', SUPABASE_URL: 'https://db.test' } })).json()) as { ok: boolean; truncated: boolean; lists: Row[] };
      cfg = { key: 'abcdef123456', server: 'my.raceresult.com', contests: { 1: '10K' }, eventname: 'Run', TabConfig: { Lists: [{ Name: 'Overall', Contest: '1', ID: 'A1' }] } };
      list = { DataFields: ['BIB', 'ID', 'DisplayName', 'TIME'], data: { '#1_Female': { '#1_18-29': [['1', '9', 'Jane Spec', '40:00']] }, '#2_Male': { '#1_18-29': [['2', '8', 'John Spec', '38:00']] } } };
      let j = await call();
      expect(j.truncated).toBe(false);
      expect((j.lists[0].groups as Row[]).map((g) => [g.parent, g.name])).toEqual([['Female', '18-29'], ['Male', '18-29']]);
      list = { DataFields: ['BIB', 'ID', 'DisplayName', 'TIME'], data: { '#1_10K': Array.from({ length: 4001 }, (_, i) => [String(i), String(i), 'Rider ' + i, '40:00']) } };
      j = await call();
      expect(j.truncated).toBe(true); // 4,001 finishers: one past the cap
      list = { DataFields: Array.from({ length: 45 }, (_, i) => (i === 44 ? 'TIME' : 'F' + i)), data: { '#1_10K': [Array.from({ length: 45 }, () => 'x')] } };
      j = await call();
      expect((j.lists[0].fields as string[]).length).toBe(40);
      expect(j.lists[0].fields as string[]).not.toContain('TIME');
      cfg = { key: 'abcdef123456', server: 'my.raceresult.com', contests: { 1: '5K', 2: '10K' }, eventname: 'Run', TabConfig: { Lists: [{ Name: 'Overall', Contest: '0', ID: 'A1' }] } };
      list = { DataFields: ['BIB', 'ID', 'DisplayName', 'TIME'], groupFilters: [{ Type: 1, Value: '5 k', Values: ['5 k', '10K'] }], data: { '#1_x': [['1', '9', 'Jane Spec', '40:00']] } };
      j = await call();
      expect(j.lists.map((l) => l.contest)).toEqual(['1', '2']); // '5 k' is the config's '5K'
    } finally { globalThis.fetch = real; }
  });

  test('staff are not offered a cut race; a gender told by the group above is each band\'s own; an unnamed contest keeps apart from a named one', async ({ page }) => {
    const db = mgrDb();
    let body: Row = { ok: true, truncated: true, name: 'Big', lists: [] };
    await page.route('**/api/results-import', (route) => route.fulfill({ status: 200, headers: J, body: JSON.stringify(body) }));
    const m = await mgr(page, db);
    await m.locator('.rxm-tab', { hasText: 'Import' }).click();
    await m.locator('#rxm-url').fill('https://my.raceresult.com/437828/results');
    await m.locator('.rxm-read').click();
    await expect(m.locator('.rxm-body .cu-acc-err')).toHaveText('Not every finisher could be read from that address, so nothing was loaded.');
    await expect(m.locator('.rxm-use')).toHaveCount(0);
    body = { ok: true, truncated: false, name: 'Run', lists: [
      { contest: '', contestName: '10 km', url: '', fields: ['BIB', 'ID', 'DisplayName', 'TIME'], labels: ['', '', '', ''], groups: [
        { name: '18-29', parent: 'Female', rows: [['1', '901', 'Jane Spec', '40:00']] }, { name: '18-29', parent: 'Male', rows: [['2', '902', 'John Spec', '38:00']] }] },
      { contest: '1', contestName: '5K', url: '', fields: ['BIB', 'ID', 'DisplayName', 'TIME'], labels: ['', '', '', ''], groups: [{ name: '5K', parent: '', rows: [['3', '903', 'Sam Spec', '20:00']] }] },
    ] };
    await m.locator('.rxm-read').click();
    await expect(m.locator('.rxm-got')).toContainText('3 finishers in 2 contests');
    const got = await page.evaluate(`_rxM().imp.got`) as { rows: Row[]; contests: Row[] };
    expect(got.contests.map((c) => c.k)).toEqual(['x1', 'c1']);
    expect(got.rows.find((r) => r.x === '901')).toMatchObject({ k: 'x1', g: 'F', ag: 'Female 18-29', ar: 1 });
    expect(got.rows.find((r) => r.x === '902')).toMatchObject({ k: 'x1', g: 'M', ag: 'Male 18-29', ar: 1 });
    expect(got.rows.find((r) => r.x === '903')).toMatchObject({ k: 'c1' });
  });
});

// Summer Splash Jeddah 2026's finisher badge (2026-12-08, the user: "create a badge only for summer splash"; migration
// 20261209160000): a race medal with SPLASH struck on it, given when staff link a result on the post, held only.
test.describe('@customer:account the Summer Splash badge', () => {
  test('a race medal of its own, held only, named in every language', async ({ page }) => {
    await stubSupabase(page, {});
    await page.goto('/');
    await waitForSb(page);
    const b = await page.evaluate(`(()=>{const m=_bdgMedal('summer_splash','blue'),k=_bdgMedal('kaust_triathlon','blue');
      return {sys:BD_SYS.summer_splash,held:BDG_HELD_ONLY.has('summer_splash'),race:m.includes('bdg-race'),word:m.includes('>SPLASH<'),
        differ:m.replace(/bdgsp\\d+/g,'')!==k.replace(/bdgsp\\d+/g,''),en:[t('bdgSplash'),t('bdgSplashD')]};})()`);
    expect(b).toEqual({ sys: ['summer_splash', 'blue', 'bdgSplash'], held: true, race: true, word: true, differ: true,
      en: ['Summer Splash Finisher', 'Finished Summer Splash Jeddah 2026'] });
    for (const l of ['fr', 'es', 'pt', 'ur', 'hi', 'tl', 'ne', 'bn', 'ms']) {
      const j = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'i18n', `${l}.json`), 'utf8'));
      for (const k of ['bdgSplash', 'bdgSplashD', 'bdgSplashA']) expect(j[k], `${l} ${k}`).toBeTruthy();
      expect(/[०-९০-৯۰-۹٠-٩]/.test(j.bdgSplashD), `${l} uses Latin digits`).toBe(false);
    }
  });
});
