import { test, expect, type Page, type Route } from '@playwright/test';
import { stubSupabase, loginCustomer, unlockStaff, waitForSb, type Fixtures } from './helpers/supabase';
import { hubPart } from './helpers/hub';
import * as fs from 'fs';
import * as path from 'path';

// The distance leaderboards (the user, 2026-11-27; migration 20261127180000, distance-board.js), since 2026-12-08 the Results
// tab's Leaderboards part (migration 20261208160000): seven boards, All / Men / Women, an age band, signed-in accounts only,
// members ranked, every rider's full name (the user, 2026-11-28); the
// signed-in rider's own place, Share (badge-share.js draws the picture) and Add a distance: one ride or a total
// over dates, with a picture or a PDF as proof, for staff to approve. Gold, Silver and Bronze (lr_gold / lr_silver /
// lr_bronze) move in the database. Staff: Analytics > Leaderboard > Distance leaderboards. All Supabase traffic is stubbed.


const EMOJI = /\p{Extended_Pictographic}/u;
const sat = (id: string) => ({ id, day: 'Saturday', session_date: id, capacity: 40, status: 'open', created_at: 1, event_kind: 'community', ride_kind: 'saturday', paid_ride: false, bike_slots: '{"_time":"06:00 - 06:30","_total":40}' });
const feed = { ok: true, today: '2026-11-27', me: null, club: null, goals: [], numbers: null, post: null, announce: [], volunteer: null, birthday: false, awarded: [], year: null };
const board = (o: Record<string, unknown> = {}) => ({
  ok: true, board: 'longest', gender: 'female',
  rows: [
    { r: 1, km: 120, name: 'Lina Omar', medal: 1, mine: false },
    { r: 2, km: 90, name: 'Sara Ahmed', medal: 2, mine: true },
    { r: 3, km: 40, name: 'Huda Saleh', medal: null, mine: false },
    { r: 3, km: 40, name: 'Nada Khalid Ali', medal: null, mine: false },
  ],
  me: { r: 2, km: 90, public: false, member: true, gender: 'female' }, ...o,
});
const mine = (o: Record<string, unknown> = {}) => ({ ok: true, best: 90, at: '2026-11-01', lifetime: 410, year: 300, public: false, member: true, medal: 2,
  claims: [{ id: 7, kind: 'total', km: 3000, d: '2026-11-20', from: '2026-01-01', status: 'declined', source: 'claim', reply: 'Overlaps your rides', at: '2026-11-21T10:00:00Z' }], ...o });

type Call = { name: string; body: Record<string, unknown> };
// Every RPC of the boards answered here and kept, so a spec reads what the page sent.
async function boards(page: Page, answers: Record<string, unknown | ((b: Record<string, unknown>) => unknown)>, calls: Call[]) {
  await page.route(/\/rest\/v1\/rpc\/(distance_board|customer_distances|customer_distance_claim|customer_distance_withdraw|customer_board_public|staff_distance_board|staff_distance_answer|staff_distance_add|staff_distance_remove)$/, async (route: Route) => {
    const req = route.request();
    if (req.method() === 'OPTIONS') return route.fallback();
    const name = new URL(req.url()).pathname.split('/').pop() || '';
    let body: Record<string, unknown> = {};
    try { body = req.postDataJSON() || {}; } catch { /* none */ }
    calls.push({ name, body });
    const a = answers[name], out = typeof a === 'function' ? (a as (b: Record<string, unknown>) => unknown)(body) : a;
    return route.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'content-type': 'application/json' }, body: JSON.stringify(out === undefined ? null : out) });
  });
}
const page$ = (page: Page) => page.locator('#rsec-host');
// The seven boards are behind the button that names the one on screen, gender and age behind Filters (the owner, 2026-12-25).
const pick = async (page: Page, name: string) => { await page.locator('#dbd-bbtn').click(); await page.locator('#confirm-modal .dbd-pick').getByRole('button', { name, exact: true }).click(); };
const filt = async (page: Page) => { if (await page.locator('#dbd-fbtn').getAttribute('aria-expanded') !== 'true') await page.locator('#dbd-fbtn').click(); };
// The Results section's leaderboard (2026-12-08, migration 20261208160000): the top ten (a podium, then 4-10), the riders
// around the account, the account's place pinned with what it takes to pass the next place, the week's arrows, search.
const nm = (i: number) => ['Lina Omar', 'Huda Saleh', 'Nada Khalid Ali', 'Reem Fahad', 'Dana Yousef', 'Maha Ali', 'Rania Adel', 'Sama Tariq', 'Jana Wael', 'Lama Nabil'][i - 1];
const big = (o: Record<string, unknown> = {}) => ({
  ok: true, board: 'lifetime', gender: 'female', age: null, unit: 'km', wk: '2026-12-06',
  rows: [
    { r: 1, v: 120, km: 120, name: nm(1), medal: 1, mine: false, pr: 2 },
    { r: 2, v: 100, km: 100, name: nm(2), medal: null, mine: false, pr: 1 },
    { r: 3, v: 95, km: 95, name: nm(3), medal: null, mine: false, pr: 3 },
    ...[4, 5, 6, 7, 8, 9, 10].map((r) => ({ r, v: 100 - r * 3, km: 100 - r * 3, name: nm(r), medal: null, mine: false, pr: r === 6 ? 9 : r })),
    { r: 11, v: 66, km: 66, name: 'Eleven Rider', medal: null, mine: false, pr: 11 },
  ],
  near: [
    { r: 12, v: 62, km: 62, name: 'Twelve Rider', mine: false, pr: 12 },
    { r: 13, v: 61, km: 61, name: 'Thirteen Rider', mine: false, pr: 13 },
    { r: 14, v: 58, km: 58, name: 'Sara Ahmed', mine: true, pr: 16 },
    { r: 15, v: 50, km: 50, name: 'Fifteen Rider', mine: false, pr: 14 },
  ],
  hits: null,
  me: { r: 14, v: 58, km: 58, n: 14, next: 3, pr: 16, public: false, member: true, gender: 'female', age: '30s' }, ...o,
});
const rides = (o: Record<string, unknown> = {}) => ({ ok: true, board: 'rides_month', gender: 'female', unit: 'rides', rows: [
  { r: 1, v: 17, km: null, name: 'Sara Ahmed', mine: true, pr: 1 }, { r: 2, v: 1, km: null, name: 'Huda Saleh', mine: false, pr: null }], near: [], hits: null,
  me: { r: 1, v: 17, km: null, n: 1, next: null, pr: 1, member: true, gender: 'female' }, ...o });

test.describe('riders', () => {
  test('signed out: no Results button, /leaderboard asks nothing and waits for the sign-in; the address parks the boards', async ({ page }) => {
    const calls: Call[] = [];
    await stubSupabase(page, { sessions: [sat('2099-01-03')], customers: [], queue_entries: [], bikes: [] });
    await boards(page, { distance_board: () => big() }, calls);
    await page.goto('/leaderboard');
    await waitForSb(page);
    await page.waitForTimeout(500);
    expect(calls.filter((c) => c.name === 'distance_board')).toHaveLength(0); // signed-in accounts only (pick d8)
    expect(await page.evaluate(`[document.getElementById('bnav-rsec').hidden, document.querySelector('#customer-tab-nav [data-ctab="rsec"]').hidden]`)).toEqual([true, true]);
    expect(await page.evaluate(`sessionStorage.getItem('cq_open_tab')`)).toBe('rsec/leaderboards');
    expect(await page.evaluate(`JSON.stringify(_parsePath('/results/leaderboards'))`)).toBe('{"view":"customer","ctab":"rsec","sub":"leaderboards"}');
    expect(await page.evaluate(`JSON.stringify(_parsePath('/results'))`)).toBe('{"view":"customer","ctab":"rsec"}');
  });

  test('/leaderboard signed in: Results › Leaderboards with the place pinned, the podium, 4 to 10, around you and the arrows', async ({ page }) => {
    const calls: Call[] = [];
    await stubSupabase(page, { sessions: [sat('2099-01-03')], customers: [], queue_entries: [], bikes: [] });
    await boards(page, { distance_board: () => big(), customer_distances: () => mine() }, calls);
    await loginCustomer(page, { id: 'c1', name: 'Sara Ahmed', gender: 'female' });
    await page.goto('/leaderboard');
    await waitForSb(page);
    await expect.poll(() => page.evaluate(`S.custTab+'/'+S._rsecPart`)).toBe('rsec/board');
    await expect.poll(() => new URL(page.url()).pathname).toBe('/results/leaderboards');
    await expect(page.locator('#tab-rsec .rsec-b[data-rsec="board"]')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('#bnav-rsec')).toHaveAttribute('aria-current', 'page');
    const p = page$(page);
    await expect(p.locator('.dbd-pod li')).toHaveCount(3);
    expect(calls.find((c) => c.name === 'distance_board')!.body).toEqual({ p_board: 'longest', p_gender: 'female', p_id: 'c1', p_token: 'tok-spec', p_age: null, p_q: null });
    // the place pinned: rank, figure, what passes the next place, the week's movement
    const me = p.locator('.dbd-me');
    await expect(me).toHaveClass(/\bon\b/);
    await expect(me.locator('.dbd-me-r')).toHaveText('#14');
    await expect(me.locator('.dbd-me-km')).toHaveText('58 km · 36 mi');
    await expect(me.locator('.dbd-next')).toHaveText('3 km · 1.9 mi more to pass #13');
    await expect(me.locator('.dbd-mv.up')).toContainText('2');
    await expect(me.locator('.dbd-mv .sr-only')).toHaveText('Up 2 since the week began');
    await expect(me.getByRole('button', { name: 'Share' })).toBeVisible();
    await expect(me.getByRole('button', { name: 'Add a distance' })).toBeVisible();
    // the podium: the number written on each medal, full names, the figures
    const pod = p.locator('.dbd-pod li');
    await expect(pod.locator('.dbd-pmd')).toHaveText(['1', '2', '3']);
    await expect(pod.nth(0)).toContainText('Lina Omar');
    await expect(pod.nth(0)).toContainText('120 km · 74.6 mi');
    await expect(pod.nth(0).locator('.dbd-mv.up')).toHaveCount(1); // 2 -> 1
    await expect(pod.nth(1).locator('.dbd-mv.down')).toHaveCount(1); // 1 -> 2
    await expect(pod.nth(2).locator('.dbd-mv')).toHaveCount(0); // the same place: nothing
    // 4 to 10 as a list with the rank written; 11 and on are not drawn (rows past 10 are for old clients)
    const list = p.locator('#dbd-lst > ol.dbd-list:not(.dbd-nearl) > li');
    await expect(list).toHaveCount(7);
    await expect(list.locator('.dbd-r')).toHaveText(['4', '5', '6', '7', '8', '9', '10']);
    await expect(list.nth(2).locator('.dbd-mv.up')).toContainText('3'); // 9 -> 6
    await expect(p).not.toContainText('Eleven Rider');
    // around you, the account's own row marked
    await expect(p.locator('.dbd-near')).toHaveText('Around you');
    const near = p.locator('ol.dbd-nearl > li');
    await expect(near).toHaveCount(4);
    await expect(near.nth(2)).toHaveClass(/mine/);
    await expect(near.nth(2)).toContainText('Sara Ahmed');
    await expect(near.nth(3).locator('.dbd-mv.down')).toHaveCount(1);
    // no count of riders, no emoji
    const text = await p.innerText();
    expect(EMOJI.test(text)).toBe(false);
    expect(text).not.toMatch(/\d+\s*(riders|members)|of \d+|top \d+%/i);
  });

  test('the boards, the gender and the age ask the board again; an age band or All draws no arrows', async ({ page }) => {
    const calls: Call[] = [];
    await stubSupabase(page, { sessions: [sat('2099-01-03')], customers: [], queue_entries: [], bikes: [] });
    await boards(page, { distance_board: (b: Record<string, unknown>) => (String(b.p_board).startsWith('rides') ? rides() : b.p_board === 'streak' ? rides({ unit: 'sat', board: 'streak', rows: [{ r: 1, v: 9, name: 'Sara Ahmed', mine: true, pr: 1 }, { r: 2, v: 1, name: 'Huda Saleh', pr: null }], me: { r: 1, v: 9, next: null, member: true } }) : big({ board: b.p_board })), customer_distances: () => mine() }, calls);
    await loginCustomer(page, { id: 'c1', name: 'Sara Ahmed', gender: 'female' });
    await page.goto('/');
    await waitForSb(page);
    await page.evaluate(`setCustTab('rsec','board')`);
    const p = page$(page), last = () => calls.filter((c) => c.name === 'distance_board').pop()!.body;
    await expect(p.locator('#dbd-bbtn')).toHaveText('Longest ride');
    await p.locator('#dbd-bbtn').click();
    const m = page.locator('#confirm-modal .dbd-pick');
    await expect(m.locator('.dbd-bgl')).toHaveText(['Distance', 'Rides', 'Streak']);
    await expect(m.locator('.dbd-bo')).toHaveText(['Longest ride', 'This month', 'This year', 'Lifetime', 'Rides this month', 'Rides this year', 'Saturday streak']);
    await expect(m.locator('.dbd-bo.active')).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(m).toHaveCount(0);
    await expect(p.locator('#dbd-fm')).toBeHidden();
    await expect(p.locator('#dbd-fbtn .rsb-fn')).toHaveCount(0); // the rider's own gender is how the page starts, not a filter set
    await filt(page);
    await expect(p.locator('.dbd-ages .dbd-pl')).toHaveText(['All ages', 'Under 30', '30–39', '40–49', '50+']);
    await pick(page, 'Lifetime');
    await expect.poll(() => last()).toMatchObject({ p_board: 'lifetime', p_gender: 'female', p_age: null });
    await expect(p.locator('#dbd-bbtn')).toHaveText('Kilometres ridden');
    await expect(p.locator('#dbd-bbtn')).toBeFocused();
    await expect(p.locator('.dbd-sub')).toHaveText('Women');
    await expect(p.locator('.dbd-mv').first()).toBeVisible();
    await p.getByRole('button', { name: '40–49' }).click();
    await expect.poll(() => last()).toMatchObject({ p_board: 'lifetime', p_gender: 'female', p_age: '40s' });
    await expect(p.locator('.dbd-sub')).toHaveText('Women · 40–49');
    await expect(p.locator('#dbd-fbtn .rsb-fn')).toHaveText('1');
    await expect(p.locator('.dbd-me-r')).toHaveText('#14');
    await expect(p.locator('.dbd-mv')).toHaveCount(0); // an age band: no arrows
    await p.getByRole('button', { name: 'All ages' }).click();
    await p.getByRole('button', { name: 'All', exact: true }).click();
    await expect.poll(() => last()).toMatchObject({ p_gender: 'all', p_age: null });
    await expect(p.locator('.dbd-mv')).toHaveCount(0); // everyone together: no arrows
    await p.getByRole('button', { name: 'Men', exact: true }).click();
    await expect.poll(() => last()).toMatchObject({ p_gender: 'male' });
    // rides: counted, said in the singular for one; #1 has nothing to pass; no Add a distance
    await pick(page, 'Rides this month');
    await expect.poll(() => last()).toMatchObject({ p_board: 'rides_month', p_gender: 'male' });
    await expect(p.locator('.dbd-pod li').nth(0)).toContainText('17 rides');
    await expect(p.locator('.dbd-pod li').nth(1)).toContainText('1 ride');
    await expect(p.locator('.dbd-me-km')).toHaveText('17 rides');
    await expect(p.locator('.dbd-next')).toHaveCount(0);
    await expect(p.getByRole('button', { name: 'Add a distance' })).toHaveCount(0);
    await expect(p.locator('#dbd-bbtn')).toHaveText('Finished rides this month');
    await pick(page, 'Saturday streak');
    await expect.poll(() => last()).toMatchObject({ p_board: 'streak' });
    await expect(p.locator('.dbd-me-km')).toHaveText('9 Saturdays');
    await expect(p.locator('.dbd-pod li').nth(1)).toContainText('1 Saturday');
  });

  test('Find a rider: two letters, a pause, then the board asked with p_q; its hits stand in for the list until cleared', async ({ page }) => {
    const calls: Call[] = [];
    await stubSupabase(page, { sessions: [sat('2099-01-03')], customers: [], queue_entries: [], bikes: [] });
    await boards(page, { distance_board: (b: Record<string, unknown>) => (b.p_q ? big({ hits: b.p_q === 'zz' ? [] : [{ r: 6, v: 82, km: 82, name: 'Maha Ali', mine: false, pr: 9 }] }) : big()), customer_distances: () => mine() }, calls);
    await loginCustomer(page, { id: 'c1', name: 'Sara Ahmed', gender: 'female' });
    await page.goto('/');
    await waitForSb(page);
    await page.evaluate(`setCustTab('rsec','board')`);
    const p = page$(page), q = p.getByLabel('Find a rider on this board');
    await expect(p.locator('.dbd-pod li')).toHaveCount(3);
    await q.fill('m');
    await page.waitForTimeout(450);
    expect(calls.some((c) => c.name === 'distance_board' && c.body.p_q)).toBe(false); // one letter: not asked
    await q.fill('maha');
    await expect.poll(() => calls.filter((c) => c.name === 'distance_board' && c.body.p_q).map((c) => c.body)).toEqual([{ p_board: 'longest', p_gender: 'female', p_id: 'c1', p_token: 'tok-spec', p_age: null, p_q: 'maha' }]);
    await expect(p.locator('#dbd-hits li')).toHaveCount(1);
    await expect(p.locator('#dbd-hits li')).toContainText('Maha Ali');
    await expect(p.locator('#dbd-hits li .dbd-r')).toHaveText('6');
    await expect(p.locator('#dbd-lst')).toBeHidden();
    await expect(q).toBeFocused();
    await q.fill('zz');
    await expect(p.locator('#dbd-hits')).toHaveText('No rider on this board matches.');
    await q.fill('');
    await expect(p.locator('#dbd-lst')).toBeVisible();
    await expect(p.locator('#dbd-hits li')).toHaveCount(0);
  });

  test('the Community card opens Results › Leaderboards; the switch goes back to Races; Share and their distances', async ({ page }) => {
    const calls: Call[] = [];
    await stubSupabase(page, { sessions: [sat('2099-01-03')], customers: [], queue_entries: [], bikes: [], 'rpc:community_member': true, 'rpc:hub_feed': feed });
    await boards(page, { distance_board: () => board({ rows: board().rows.map((r) => ({ ...r, v: r.km })), me: { r: 2, v: 90, km: 90, next: 30, member: true } }), customer_distances: () => mine() }, calls);
    await loginCustomer(page, { id: 'c1', name: 'Sara Ahmed', gender: 'female' });
    await page.goto('/');
    await waitForSb(page);
    await page.evaluate(`setCustTab('members')`);
    await hubPart(page, 'goals');
    await page.locator('#hub-pane-goals .hub-lb').getByRole('button', { name: 'See the leaderboards' }).click();
    await expect.poll(() => page.evaluate(`S.custTab+'/'+S._rsecPart`)).toBe('rsec/board');
    const p = page$(page);
    await expect(p.locator('.dbd-me-r')).toHaveText('#2');
    await expect(p.locator('.dbd-next')).toHaveText('30 km · 18.6 mi more to pass #1');
    await expect(p.locator('.dbd-pod .mine .dbd-you')).toHaveText('You');
    await filt(page);
    await expect(p.getByRole('button', { name: 'Women', exact: true })).toHaveAttribute('aria-pressed', 'true'); // the rider's own gender first
    // their distances: a declined total with the team's reply
    await expect(p.locator('.dbd-ci')).toContainText('3000 km · 1864.1 mi');
    await expect(p.locator('.dbd-ci')).toContainText('Overlaps your rides');
    // Share: the picture of their place, with the leaderboard's address
    await page.evaluate(`navigator.canShare=(d)=>!!(d&&d.files&&d.files.length);navigator.share=(d)=>{window._shared=d;return Promise.resolve();}`);
    await p.getByRole('button', { name: 'Share' }).click();
    const img = page.locator('#badge-pop #shr-img');
    await expect(img).toBeVisible();
    const alt = await img.getAttribute('alt');
    expect(alt).toContain('Longest ride');
    expect(alt).toContain('90 km · 55.9 mi');
    expect(alt).toContain('#2 · Women');
    await page.locator('#badge-pop #shr-go').click();
    await expect.poll(() => page.evaluate('window._shared && window._shared.files && window._shared.files[0].name')).toBe('micromobility-longest.png');
    await page.keyboard.press('Escape');
    // the switch: Races, and back to the board as it was
    await page.locator('#tab-rsec .rsec-b[data-rsec="races"]').click();
    await expect(page.locator('#tab-rsec .rsec-b[data-rsec="races"]')).toHaveAttribute('aria-pressed', 'true');
    expect(new URL(page.url()).pathname).toBe('/results');
    await expect(p.locator('.dbd-rp')).toHaveCount(0);
    await page.locator('#tab-rsec .rsec-b[data-rsec="board"]').click();
    await expect(p.locator('.dbd-me-r')).toHaveText('#2');
  });

  test('Add a distance: one ride or a total, a proof required, the checks said, then sent for approval', async ({ page }) => {
    const calls: Call[] = [];
    await stubSupabase(page, { sessions: [sat('2099-01-03')], customers: [], queue_entries: [], bikes: [] });
    await boards(page, { distance_board: () => board(), customer_distances: () => mine({ claims: [] }), customer_distance_claim: () => ({ ok: true, id: 9 }) }, calls);
    await loginCustomer(page, { id: 'c1', name: 'Sara Ahmed', gender: 'female' });
    await page.goto('/leaderboard');
    await waitForSb(page);
    const p = page$(page);
    await p.getByRole('button', { name: 'Add a distance' }).click();
    const d = page.locator('#confirm-modal .dbd-c');
    await expect(d).toBeVisible();
    await d.locator('#dbd-c-km').fill('0');
    await d.getByRole('button', { name: 'Send for approval' }).click();
    await expect(d.getByRole('alert')).toContainText('1 km or more');
    await d.locator('#dbd-c-km').fill('342,5'); // no maximum for a ride (the user, 2026-11-28)
    // a file that is no proof marks the proof, not the distance put right a moment ago (full review 2026-12-25 mods-4#5)
    await d.locator('#dbd-c-file').setInputFiles({ name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('no') });
    await expect(d.locator('#dbd-c-file')).toHaveAttribute('aria-invalid', 'true');
    await expect(d.locator('#dbd-c-km')).not.toHaveAttribute('aria-invalid', /./);
    await d.getByRole('button', { name: 'Send for approval' }).click();
    await expect(d.getByRole('alert')).toContainText('picture or a PDF');
    expect(calls.some((c) => c.name === 'customer_distance_claim')).toBe(false);
    await d.getByRole('button', { name: 'A total over dates' }).click();
    await expect(d.locator('#dbd-c-from')).toBeVisible();
    await d.locator('#dbd-c-km').fill('2400');
    await d.locator('#dbd-c-from').fill('2026-01-01');
    await d.locator('#dbd-c-d').fill('2026-11-20');
    await d.locator('#dbd-c-file').setInputFiles({ name: 'strava-year.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4 a year of rides') });
    await expect(d.locator('.bdr-fname')).toHaveText('strava-year.pdf');
    await d.locator('#dbd-c-note').fill('Strava year summary');
    await d.getByRole('button', { name: 'Send for approval' }).click();
    await expect(page.locator('#confirm-modal .dbd-c')).toHaveCount(0);
    const sent = calls.find((c) => c.name === 'customer_distance_claim')!.body;
    expect(sent).toMatchObject({ p_id: 'c1', p_token: 'tok-spec', p_kind: 'total', p_km: 2400, p_from: '2026-01-01', p_date: '2026-11-20', p_note: 'Strava year summary', p_proof_name: 'strava-year.pdf' });
    expect(String(sent.p_proof)).toMatch(/^data:application\/pdf;base64,JVBER/);
  });

  test('not on the board: a member is told how to get on it, a non-member that only members are ranked', async ({ page }) => {
    const calls: Call[] = [];
    let member = true;
    await stubSupabase(page, { sessions: [sat('2099-01-03')], customers: [], queue_entries: [], bikes: [] });
    await boards(page, { distance_board: (b: Record<string, unknown>) => board({ rows: [], unit: String(b.p_board).startsWith('rides') ? 'rides' : 'km', me: { public: false, member, gender: 'male' } }), customer_distances: () => mine({ member: false, medal: null, claims: [] }) }, calls);
    await loginCustomer(page, { id: 'c1', name: 'Omar Saleh', gender: 'male' });
    await page.goto('/leaderboard');
    await waitForSb(page);
    const p = page$(page);
    await expect(p.locator('.dbd-note')).toHaveText('You are not on this board yet. Ride with us or add a distance to get on it.');
    await expect(p.locator('.dbd-empty')).toHaveText('No one is on this board yet.');
    await expect(p.getByRole('button', { name: 'Share' })).toHaveCount(0); // no place to share
    await filt(page);
    await expect(p.getByRole('button', { name: 'Men', exact: true })).toHaveAttribute('aria-pressed', 'true');
    await pick(page, 'Rides this year');
    await expect(p.locator('.dbd-note')).toHaveText('You are not on this board yet. Finish a ride with us to get on it.');
    member = false;
    await pick(page, 'Rides this month');
    await expect(p.locator('.dbd-note')).toHaveText('Only community members are ranked.');
  });

  // full review 2026-12-22 mod1-4, mod1-8, mod1-11
  test('no gender on the account: told to add it, no Add; the gender switch is named; a date over five years back is refused here', async ({ page }) => {
    const calls: Call[] = [];
    let g: string | null = null;
    await stubSupabase(page, { sessions: [sat('2099-01-03')], customers: [], queue_entries: [], bikes: [] });
    await boards(page, { distance_board: () => board({ rows: [], me: { public: false, member: true, gender: g } }), customer_distances: () => mine({ claims: [] }) }, calls);
    await loginCustomer(page, { id: 'c1', name: 'Sam Noor' });
    await page.goto('/leaderboard');
    await waitForSb(page);
    const p = page$(page);
    await expect(p.locator('.dbd-note')).toHaveText('Add your gender to your account to get on the boards.');
    await expect(p.getByRole('button', { name: 'Add a distance' })).toHaveCount(0);
    await filt(page);
    await expect(p.getByRole('group', { name: 'Gender' })).toBeVisible();
    g = 'male';
    await p.getByRole('button', { name: 'Women', exact: true }).click();
    await expect(p.getByRole('button', { name: 'Add a distance' })).toBeVisible();
    await p.getByRole('button', { name: 'Add a distance' }).click();
    const d = page.locator('#confirm-modal .dbd-c');
    await d.getByRole('button', { name: 'A total over dates' }).click();
    await expect(d.locator('#dbd-c-from')).toHaveAttribute('min', /^\d{4}-\d\d-\d\d$/);
    await d.locator('#dbd-c-km').fill('5000');
    await d.locator('#dbd-c-from').fill('2015-01-01');
    await d.getByRole('button', { name: 'Send for approval' }).click();
    await expect(d.getByRole('alert')).toHaveText('Check the dates: none can be more than 5 years ago.');
    await expect(d.locator('#dbd-c-from')).toHaveAttribute('aria-invalid', 'true');
    expect(calls.some((c) => c.name === 'customer_distance_claim')).toBe(false);
  });

  test('an account the database no longer knows: the boards say Sign in', async ({ page }) => {
    const calls: Call[] = [];
    await stubSupabase(page, { sessions: [sat('2099-01-03')], customers: [], queue_entries: [], bikes: [] });
    await boards(page, { distance_board: () => ({ ok: false, error: 'signin' }), customer_distances: () => mine() }, calls);
    await loginCustomer(page, { id: 'c1', name: 'Sara Ahmed', gender: 'female' });
    await page.goto('/');
    await waitForSb(page);
    await page.evaluate(`setCustTab('rsec','board')`);
    await expect(page$(page).locator('.dbd-sign')).toContainText('Sign in to see the leaderboards.');
    await expect(page$(page).getByRole('button', { name: 'Sign in' })).toBeVisible();
  });

  test('the bar: five buttons fit a 320 px phone in every language, the picked one under its pill', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    await stubSupabase(page, { sessions: [sat('2099-01-03')], customers: [], queue_entries: [], bikes: [], 'rpc:community_member': true, 'rpc:hub_feed': feed });
    await loginCustomer(page, { id: 'c1', name: 'Sara Ahmed', gender: 'female' });
    await page.goto('/');
    await waitForSb(page);
    await page.evaluate(`setCustTab('rsec','races')`);
    await page.waitForFunction('S._infoMem&&S._infoMem.ok');
    await expect(page.locator('#cust-bnav-grid > .cust-bnav-btn:visible')).toHaveCount(5);
    await expect(page.locator('#cust-bnav-grid > .cust-bnav-btn:visible > span')).toHaveText(['Home', 'Bookings', 'Community', 'Results', 'Account']);
    for (const lang of ['en', 'ar', 'fr', 'es', 'pt', 'ur', 'hi', 'tl', 'ne', 'bn', 'ms']) {
      await page.evaluate(`setLang(${JSON.stringify(lang)})`);
      await page.waitForFunction(`document.getElementById('bnav-rsec-lbl').textContent===t('tabResults')&&(${JSON.stringify(lang)}==='en'||t('tabResults')!=='Results')`);
      await page.waitForTimeout(80);
      const geo = await page.locator('#cust-bnav-grid').evaluate((g) => {
        const r = g.getBoundingClientRect(), bs = [...g.children].filter((b) => !(b as HTMLElement).hidden) as HTMLElement[];
        const pill = getComputedStyle(g, '::before'), act = g.querySelector('.cust-bnav-btn.active') as HTMLElement;
        return {
          n: bs.length,
          inside: bs.every((b) => { const x = b.getBoundingClientRect(); return x.left >= r.left - 0.5 && x.right <= r.right + 0.5; }),
          words: bs.every((b) => { const s = b.querySelector('span') as HTMLElement; return s.scrollWidth <= b.clientWidth + 0.5 && s.getBoundingClientRect().height < 20; }),
          pill: Math.abs(parseFloat(pill.width) - act.offsetWidth) < 1.5,
          side: document.documentElement.scrollWidth <= window.innerWidth,
        };
      });
      expect({ lang, ...geo }).toEqual({ lang, n: 5, inside: true, words: true, pill: true, side: true });
    }
  });

  test('the medals are drawn as the app draws a race medal', async ({ page }) => {
    await stubSupabase(page, { sessions: [], customers: [], queue_entries: [], bikes: [] });
    await page.goto('/');
    await waitForSb(page);
    const out = await page.evaluate(`[_bdgMedal('lr1','gold'),_bdgMedal('lr2','silver'),_bdgMedal('lr3','orange')].map(s=>s.includes('bdg-race')&&s.includes('>#'+'')).join(',')`);
    expect(out).toBe('true,true,true');
  });

  test('distance-board.js: every word in eleven languages, ne and bn with Latin digits, and no style attribute', async () => {
    const src = fs.readFileSync(path.join(__dirname, '..', 'distance-board.js'), 'utf8');
    expect(src).not.toMatch(/style="/);
    const m = /const DBD_T = (\{[\s\S]*?\n\});/.exec(src)!;
    const T = new Function('return ' + m[1])() as Record<string, string[]>;
    const bad = Object.entries(T).filter(([, v]) => v.length !== 11 || v.some((x) => !String(x).trim())).map(([k]) => k);
    expect(bad).toEqual([]);
    const nonLatin = Object.entries(T).filter(([, v]) => /[०-९০-৯]/.test(v[8] + v[9])).map(([k]) => k);
    expect(nonLatin).toEqual([]);
    expect(EMOJI.test(m[1])).toBe(false);
  });
});

test.describe('staff', () => {
  const customers = [{ id: 'c1', name: 'Sara Ahmed', phone: '0551112222', created_at: '2026-01-01' }, { id: 'c2', name: 'Lina Omar', phone: '0553334444', created_at: '2026-01-02' }];
  const rows = [
    { id: 11, customer_id: 'c2', kind: 'ride', km: 142.5, date_from: null, ride_date: '2026-11-22', source: 'claim', status: 'pending', note: 'Garmin ride', proof_kind: 'image', created_at: '2026-11-23T08:00:00Z', created_by: 'rider', decided_at: null, decided_by: null, reply: null },
    { id: 10, customer_id: 'c1', kind: 'ride', km: 90, date_from: null, ride_date: '2026-11-01', source: 'staff', status: 'approved', note: null, proof_kind: null, created_at: '2026-11-02T08:00:00Z', created_by: 'Desk One', decided_at: '2026-11-02T08:00:00Z', decided_by: 'Desk One', reply: null },
  ];
  async function staff(page: Page, calls: Call[], fx: Fixtures = {}) {
    await stubSupabase(page, { sessions: [], queue_entries: [], customers, ride_distances: rows, ...fx });
    await boards(page, {
      staff_distance_board: () => [{ r: 1, id: 'c1', name: 'Sara Ahmed', km: 90, d: '2026-11-01', src: 'entry', public: false, member: true }],
      staff_distance_answer: () => ({ ok: true }), staff_distance_add: () => ({ ok: true, id: 12 }), staff_distance_remove: () => ({ ok: true }),
    }, calls);
    await unlockStaff(page);
    await page.goto('/');
    await waitForSb(page);
    await page.evaluate(`S.anView='distances';setStaffTab('analytics')`);
  }

  test('its own Analytics view: /analytics/distances, one tap from the Analytics menu', async ({ page }) => {
    const calls: Call[] = [];
    await staff(page, calls);
    const tab = page.locator('#tab-analytics');
    await tab.locator('.an-views-btn:visible').first().click();
    await tab.locator('.an-nav-btn[data-anview="leaderboard"]').click();
    await expect(page.locator('#an-dist-host')).toBeHidden(); // not under Leaderboard any more
    await tab.locator('.an-views-btn:visible').first().click();
    await tab.locator('.an-nav-btn[data-anview="distances"]').click();
    await expect(page.locator('#an-dist-host .dbd-st-title')).toBeVisible();
    expect(new URL(page.url()).pathname).toBe('/analytics/distances');
  });

  test('an account window adds a distance for that account, already picked', async ({ page }) => {
    const calls: Call[] = [];
    await staff(page, calls);
    await page.evaluate(`openAccountHistory('c1')`);
    await page.locator('#cust-modal .n6p-bar .sh-more').click(); // under More since the people round (2026-12-17, item 16)
    await page.getByRole('menuitem', { name: 'Add distance' }).click();
    const d = page.locator('#confirm-modal .dbd-c');
    await expect(d.locator('#dbd-a-q')).toHaveValue('Sara Ahmed');
    await d.locator('#dbd-a-km').fill('212.4');
    await d.getByRole('button', { name: 'Add a distance' }).click();
    await expect.poll(() => calls.find((x) => x.name === 'staff_distance_add')?.body).toMatchObject({ p_customer: 'c1', p_km: 212.4, p_date: null });
  });

  test('Analytics > Distances: the board with full names, a claim approved with the km staff read, one added for an account', async ({ page }) => {
    const calls: Call[] = [];
    await staff(page, calls);
    const h = page.locator('#an-dist-host');
    await expect(h.locator('.dbd-st-title')).toContainText('Distance leaderboards');
    await expect(h.locator('.dbd-st-t').first()).toContainText('Sara Ahmed');
    expect(calls.find((c) => c.name === 'staff_distance_board')!.body).toMatchObject({ p_board: 'longest', p_gender: 'female', p_members: true });
    await h.getByRole('button', { name: 'All', exact: true }).click(); // all genders together (2026-11-28)
    await expect.poll(() => calls.some((x) => x.name === 'staff_distance_board' && x.body.p_gender === 'all')).toBe(true);
    // the claim waiting
    const c = h.locator('.dbd-st-c');
    await expect(c).toContainText('Lina Omar');
    await expect(c).toContainText('142.5 km · 88.5 mi');
    await expect(c).toContainText('Garmin ride');
    await c.locator('input[inputmode="decimal"]').fill('140');
    await c.getByRole('textbox', { name: /Reply/ }).fill('Counted to the last full km');
    await c.getByRole('button', { name: 'Approve' }).click();
    await expect.poll(() => calls.find((x) => x.name === 'staff_distance_answer')?.body).toEqual({ p_id: 11, p_ok: true, p_km: 140, p_reply: 'Counted to the last full km' });
    // Add a distance
    await h.getByRole('button', { name: 'Add a distance' }).click();
    const d = page.locator('#confirm-modal .dbd-c');
    await d.locator('#dbd-a-q').fill('Lina');
    await d.locator('.dbd-hit', { hasText: 'Lina Omar' }).click();
    await d.locator('#dbd-a-km').fill('465'); // no maximum, and no date needed (the user, 2026-11-28)
    await expect(d.locator('#dbd-a-d')).toHaveValue('');
    await d.locator('#dbd-a-note').fill('Ride lead GPS');
    await d.getByRole('button', { name: 'Add a distance' }).click();
    await expect.poll(() => calls.find((x) => x.name === 'staff_distance_add')?.body).toMatchObject({ p_customer: 'c2', p_kind: 'ride', p_km: 465, p_date: null, p_from: null, p_note: 'Ride lead GPS' });
    // the entry staff made can be removed, after a confirm
    await h.locator('.dbd-st-t').last().getByRole('button', { name: 'Remove' }).click();
    await page.locator('#confirm-modal').getByRole('button', { name: 'Remove' }).last().click();
    await expect.poll(() => calls.find((x) => x.name === 'staff_distance_remove')?.body).toEqual({ p_id: 10 });
    // the podium moves by itself: staff cannot give Gold, Silver or Bronze by hand
    expect(await page.evaluate(`[_bdgCanGive({slug:'lr_gold'}),_bdgCanGive({slug:'lr_bronze'}),_bdgCanGive({slug:'km100'})].join(',')`)).toBe('false,false,true');
  });
  // full review 2026-12-22 mod1-1, mod1-10: a pill asks the board only; the entries page on and are found by account
  test('a pill asks the board alone; the entries show 40 with Show more, and one account\'s entries are found', async ({ page }) => {
    const calls: Call[] = [], urls: string[] = [];
    const many = Array.from({ length: 45 }, (_, i) => ({ ...rows[1], id: 100 + i, created_at: `2026-11-${String(28 - Math.floor(i / 2)).padStart(2, '0')}T08:00:00Z` }));
    page.on('request', (r) => { if (/\/rest\/v1\/ride_distances\b/.test(r.url())) urls.push(decodeURIComponent(r.url())); });
    await staff(page, calls, { ride_distances: [rows[0], ...many] });
    const h = page.locator('#an-dist-host');
    await expect(h.locator('.dbd-st-t').last().locator('tr')).toHaveCount(40);
    const n0 = urls.length;
    await h.getByRole('button', { name: 'Men', exact: true }).click();
    await expect.poll(() => calls.some((x) => x.name === 'staff_distance_board' && x.body.p_gender === 'male')).toBe(true);
    expect(urls.length).toBe(n0); // the claims and the entries are not read again
    await h.getByRole('button', { name: 'Show more' }).click();
    await expect.poll(() => urls.some((u) => u.includes('status=neq.pending') && u.includes('limit=81'))).toBe(true);
    await h.locator('#dbd-st-who').fill('Sara');
    await h.locator('#dbd-st-whoh .dbd-hit', { hasText: 'Sara Ahmed' }).click();
    await expect.poll(() => urls.some((u) => u.includes('status=neq.pending') && u.includes('customer_id=eq.c1'))).toBe(true);
    await expect(h.locator('#dbd-st-who')).toHaveValue('Sara Ahmed');
  });
  // full review 2026-12-25 mods-4#3: the banner belongs to the read that failed
  test('a pill whose board fails says so, and the next pill that loads takes the banner down; a failed claims read keeps it', async ({ page }) => {
    const calls: Call[] = [];
    await staff(page, calls);
    const h = page.locator('#an-dist-host'), err = h.locator('.dbd-err');
    await expect(h.locator('.dbd-st-t').first()).toContainText('Sara Ahmed');
    let down = true;
    await page.route('**/rest/v1/rpc/staff_distance_board', (r) => (down && r.request().method() === 'POST' ? r.abort() : r.fallback()));
    await h.getByRole('button', { name: 'Men', exact: true }).click();
    await expect(err).toBeVisible();
    await expect(h.locator('.dbd-st-c')).toHaveCount(1); // the claims and the entries stay
    down = false;
    await h.getByRole('button', { name: 'All', exact: true }).click();
    await expect(h.locator('.dbd-st-t').first()).toContainText('Sara Ahmed');
    await expect(err).toHaveCount(0);
    // the claims' own read fails: a board that loads does not hide that, Try again does
    let claims = false;
    await page.route(/\/rest\/v1\/ride_distances\?.*status=eq\.pending/, (r) => (claims ? r.fallback() : r.abort()));
    await page.evaluate(`_dbdStLoad()`);
    await expect(err).toBeVisible();
    await h.getByRole('button', { name: 'Women', exact: true }).click();
    await expect(h.locator('.dbd-st-t').first()).toContainText('Sara Ahmed');
    await expect(err).toBeVisible();
    claims = true;
    await err.getByRole('button').click();
    await expect(err).toHaveCount(0);
  });
  // full review 2026-12-25 mods-4#2
  test('Add a distance: the error goes once the account is picked', async ({ page }) => {
    await staff(page, []);
    await page.locator('#an-dist-host').getByRole('button', { name: 'Add a distance' }).click();
    const d = page.locator('#confirm-modal .dbd-c');
    await d.locator('#dbd-a-save').click();
    await expect(d.locator('#dbd-a-err')).toBeVisible();
    await expect(d.locator('#dbd-a-q')).toHaveAttribute('aria-invalid', 'true');
    await d.locator('#dbd-a-q').fill('Lina');
    await d.locator('.dbd-hit', { hasText: 'Lina Omar' }).click();
    await expect(d.locator('#dbd-a-q')).toHaveValue('Lina Omar');
    await expect(d.locator('#dbd-a-err')).toHaveCount(0);
    await expect(d.locator('[aria-invalid]')).toHaveCount(0);
    await d.locator('#dbd-a-save').click(); // no distance yet: that field is the one marked
    await expect(d.locator('#dbd-a-km')).toHaveAttribute('aria-invalid', 'true');
    await d.locator('.dbd-kinds .dbd-sb').nth(1).click();
    await expect(d.locator('#dbd-a-from')).toBeVisible();
    await expect(d.locator('#dbd-a-err')).toHaveCount(0);
  });
  // bug hunt 2026-12-09 mod1-1: the claims waiting are read on their own (every one, a page at a time), not out of the newest 200
  test('the claims waiting have their own read; the entries list the decided ones; a late proof is not shown under another claim', async ({ page }) => {
    const calls: Call[] = [], urls: string[] = [];
    page.on('request', (r) => { if (/\/rest\/v1\/ride_distances\b/.test(r.url())) urls.push(decodeURIComponent(r.url())); });
    await staff(page, calls);
    const h = page.locator('#an-dist-host');
    await expect(h.locator('.dbd-st-c')).toHaveCount(1); // the stub answers every read with both rows: each read keeps its own
    expect(urls.some((u) => u.includes('status=eq.pending') && u.includes('offset=0') && u.includes('limit=1000'))).toBe(true);
    expect(urls.some((u) => u.includes('status=neq.pending') && u.includes('offset=0') && u.includes('limit=41'))).toBe(true); // 40 drawn, one more says Show more (2026-12-22 mod1-1)
    // mod1-2: a proof asked for a claim the viewer no longer shows is dropped
    expect(await page.evaluate(`(async()=>{const m=document.getElementById('confirm-modal');const p=_dbdStProof(11);_dbdStProofClose();m.innerHTML='<div class="dbd-pf" id="other"></div>';await p;return !!document.getElementById('other');})()`)).toBe(true);
  });
});
