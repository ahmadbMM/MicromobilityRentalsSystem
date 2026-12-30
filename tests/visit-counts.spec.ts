import { test, expect, type Page } from '@playwright/test';
import { stubSupabase, loginCustomer, unlockStaff, waitForSb } from './helpers/supabase';

// The nameless count from the sign-in page to the ticket (2026-12-27, migration 20261227120000): one random number a visit,
// fixed words, two to four calls, nothing from staff, and nothing a page waits for; and the card in Analytics that reads it.
// The suite is not counted unless a spec turns it on (window.__fnl). Invented names and numbers.

const J = { 'content-type': 'application/json', 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
type Ev = { ev: string; k?: string; d?: string };
type Call = { p_src: string; p_visit: string; p_events: Ev[] };
const NIGHT = '2099-02-01', SWIM = '2099-02-02-sw';
const sessions = [
  { id: NIGHT, session_date: NIGHT, day: 'Sunday', status: 'open', capacity: 10, created_at: 1, bike_slots: '{"_time":"21:00 - 23:00","_total":10}' },
  { id: SWIM, session_date: '2099-02-02', day: 'Monday', status: 'open', capacity: 10, created_at: 2, event_kind: 'community', ride_kind: 'swim', open_to_all: true, bike_slots: '{"_time":"19:00 - 21:00","_total":10}' },
];
async function boot(page: Page, o: { path?: string; signedIn?: boolean; on?: boolean; status?: number; fx?: Record<string, unknown> } = {}) {
  const calls: Call[] = [];
  await stubSupabase(page, { sessions, 'rpc:list_sessions': sessions, queue_entries: [], bikes: [], 'rpc:my_bookings': [], ...o.fx });
  await page.route(/\/rpc\/reserve_funnel_add/, (r) => {
    if (r.request().method() !== 'POST') return r.fulfill({ status: 200, headers: J });
    calls.push(r.request().postDataJSON());
    return r.fulfill({ status: o.status || 204, headers: J, body: '' });
  });
  if (o.on !== false) await page.addInitScript(() => { (window as unknown as { __fnl?: boolean }).__fnl = true; });
  if (o.signedIn) await loginCustomer(page, { id: 'c1', name: 'Spec Rider', height: 175 });
  await page.goto(o.path || '/');
  await waitForSb(page);
  return calls;
}
const all = (c: Call[]) => c.flatMap((x) => x.p_events);
const words = (c: Call[]) => all(c).map((e) => e.ev + (e.d ? ' ' + e.d : ''));
const flush = (page: Page) => page.evaluate('_fnlSend()');

test.describe('@customer the nameless count of a visit', () => {
  test('a phone number in our link is not read as its word', async ({ page }) => {
    await boot(page, { path: '/?lang=en&from=0501234567' });
    expect(await page.evaluate('_FNL.from')).toBe('');
    await page.goto('/?lang=en&from=eid2027');
    await waitForSb(page);
    expect(await page.evaluate('_FNL.from')).toBe('eid2027');
  });

  test('from the sign-in page to Home: each word once, one number, no name, few calls', async ({ page }) => {
    const calls = await boot(page, { path: '/?lang=en&from=poster1', fx: {
      'rpc:customer_login_why': { ok: true, why: 'pwd', until: null, n: 1 }, 'rpc:customer_login': [] } });
    await expect(page.locator('#a-identifier')).toBeVisible();
    await page.fill('#a-identifier', '050 123 4567'); await page.fill('#a-pwd', 'Wrong2026');
    await page.locator('#auth-form .auth-submit').click();
    await expect(page.locator('#a-pwd-err')).toBeVisible();
    await page.route(/\/rpc\/customer_login(\?|$)/, (r) => r.fulfill({ status: 200, headers: J, body: JSON.stringify([{ id: 'c9', name: 'Lina Test', phone: '+966501234567', email: 'lina@example.com', height: 170, session_token: 'tok-9' }]) }));
    await page.fill('#a-pwd', 'Right2026');
    await page.locator('#auth-form .auth-submit').click();
    await expect(page.locator('#osd-hero')).toBeVisible();
    await page.locator('#osd-hero-go').click();
    await expect.poll(() => page.evaluate('S.view')).toBe('customer');
    await flush(page);
    await expect.poll(() => words(calls).includes('v_card night jcc')).toBe(true);
    const w = words(calls);
    for (const x of ['v_open en web poster1', 'v_door', 'v_no_pwd', 'v_in pwd', 'v_home', 'v_card night jcc', 'pick']) expect(w.filter((y) => y === x), x).toHaveLength(1);
    expect(new Set(calls.map((c) => c.p_visit)).size).toBe(1);
    expect(calls.length).toBeLessThanOrEqual(4);
    expect(JSON.stringify(calls.map((c) => ({ ...c, p_visit: '' })))).not.toMatch(/Lina|c9|tok-9|50123|lina@|2026|Mozilla/);
    for (const e of all(calls)) if (/^v_/.test(e.ev)) expect(e.k).toBeUndefined();
    // a reload is the same visit: nothing is said twice
    const n = calls.length, v = calls[0].p_visit;
    await page.reload(); await waitForSb(page); await flush(page); await page.waitForTimeout(300);
    for (const c of calls.slice(n)) { expect(c.p_visit).toBe(v); expect(c.p_events.map((e) => e.ev)).not.toContain('v_in'); }
    // half an hour away: the next visit, already signed in
    await page.evaluate('_FNL.t-=31*6e4;goLanding()'); await flush(page);
    await expect.poll(() => new Set(calls.map((c) => c.p_visit)).size).toBe(2);
    expect(words(calls.slice(n))).toEqual(expect.arrayContaining(['v_in here', 'v_home', 'v_open en web poster1']));
  });

  test('Create account: opened, refused with a box wrong, then made', async ({ page }) => {
    const calls = await boot(page, { fx: { 'rpc:customer_exists': true } });
    await page.locator('.auth-box').getByRole('button', { name: 'Create account' }).click();
    await page.locator('#auth-form .auth-submit').click();
    await page.evaluate(`_fnl('v_in','new')`);
    await flush(page);
    await expect.poll(() => words(calls)).toEqual(['v_door', 'v_new', 'v_no_form', 'v_in new', 'v_open en web']);
  });

  test('the bikes chosen: a first ride, two riders, whether a type said Waitlist; the ticket ends the visit', async ({ page }) => {
    const calls = await boot(page, { signedIn: true });
    await expect.poll(() => page.evaluate('S._qMine')).toBe('c1');
    await page.evaluate(`S.lastTickets=[];S.selEvent='jcc';goCustomer('register');S.selSession='${NIGHT}';S.regQty=2;S.regBikeHeights=['175','170'];S.regBikeTypes=['Road','Road'];S.regRiderNames=['Spec Rider','Test Two'];S.regStep=3;renderRegister();renderRegister();`);
    await page.evaluate(`S.regStep=1;S.selSession=null;_fnl('booked');_fnlNew()`);
    await expect.poll(() => words(calls)).toContain('booked');
    expect(all(calls).filter((e) => e.ev === 'bikes')).toEqual([{ ev: 'bikes', k: 'jcc', d: 'first 2 ok' }]);
    // another booking after it counts apart, without coming in again
    await page.evaluate(`_fnl('pick')`); await flush(page);
    await expect.poll(() => calls.length).toBe(2);
    expect(words(calls.slice(1))).toContain('pick');
    expect(words(calls.slice(1)).filter((w) => /^v_/.test(w))).toEqual([]);
    expect(calls[1].p_visit).not.toBe(calls[0].p_visit);
    // Log out: nobody came to the sign-in page that follows
    await page.evaluate('doLogout()'); await page.evaluate('goLanding()');
    await expect(page.locator('#a-identifier')).toBeVisible();
    await flush(page); await page.waitForTimeout(300);
    expect(words(calls)).not.toContain('v_door');
  });

  test('what waits is sent when the page is left, once, and a refusal is not asked again', async ({ page }) => {
    const calls = await boot(page, { status: 500, signedIn: true });
    await expect(page.locator('#osd-hero')).toBeVisible();
    await page.evaluate(`window.dispatchEvent(new Event('pagehide'));window.dispatchEvent(new Event('pagehide'))`);
    await expect.poll(() => calls.length).toBe(1);
    await page.waitForTimeout(1200);
    expect(calls.length).toBe(1);
    await expect(page.locator('#osd-hero')).toBeVisible();
    // two calls by the clock at most, then only with the ticket or on leaving
    expect(await page.evaluate(`(()=>{const o=[];_FNL.n=2;_fnl('list');o.push(!!_FNL.tm);_FNL.n=1;_fnl('step2');o.push(!!_FNL.tm);return o;})()`)).toEqual([false, true]);
  });

  test('where it opened is one word', async ({ page }) => {
    await boot(page);
    const at = (ua: string) => page.evaluate(`(()=>{Object.defineProperty(navigator,'userAgent',{value:${JSON.stringify(ua)},configurable:true});return _fnlApp();})()`);
    const ios = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) ';
    expect(await at(ios + 'Mobile/15E148 Instagram 350.0')).toBe('instagram');
    expect(await at(ios + 'Mobile/15E148 Snapchat/13.1')).toBe('snapchat');
    expect(await at(ios + 'Mobile/15E148 musical_ly_36 BytedanceWebview/d8a21c6')).toBe('tiktok');
    expect(await at(ios + 'Mobile/15E148 [FBAN/FBIOS]')).toBe('app');
    expect(await at('Mozilla/5.0 (Linux; Android 15; Pixel 8; wv) AppleWebKit/537.36 Chrome/130 Mobile Safari/537.36')).toBe('app');
    expect(await at(ios + 'Mobile/15E148')).toBe('app');
    expect(await at(ios + 'Version/18.1 Mobile/15E148 Safari/604.1')).toBe('web');
    expect(await at(ios + 'CriOS/130.0 Mobile/15E148 Safari/604.1')).toBe('web');
  });

  test('nothing from a staff device, a kiosk or the suite itself', async ({ page }) => {
    const calls = await boot(page, { signedIn: true, on: false });
    await page.waitForTimeout(300); await flush(page);
    await page.evaluate(`window.__fnl=true;localStorage.setItem('cq_staff','1');_fnl('v_home');localStorage.removeItem('cq_staff');localStorage.setItem('cq_kiosk','1');_fnl('v_home');localStorage.removeItem('cq_kiosk');S._staffAuthed=true;_fnl('v_home');S._staffAuthed=false;_fnlSend()`);
    await page.waitForTimeout(300);
    expect(calls).toEqual([]);
  });
});

const row = (g: string, x: string, n: number, b: number, n0: number, b0: number) => ({ g, x, n, b, n0, b0 });
const COUNTS = { ok: true, weeks: 4, kinds: ['jcc', 'swim'],
  bars: { now: { door: 400, in: 240, pick: 180, book: 120 }, was: { door: 1400, in: 700, pick: 480, book: 300 } },
  rows: [row('no', 'pwd', 60, 20, 200, 60), row('no', 'locked', 5, 0, 10, 0), row('no', 'many', 3, 0, 2, 0), row('way', 'pwd', 150, 80, 500, 200), row('way', 'here', 300, 150, 900, 420),
    row('app', 'instagram', 90, 10, 300, 40), row('from', 'poster1', 12, 3, 0, 0), row('card', 'row swim', 30, 12, 80, 30), row('card', 'night jcc', 70, 40, 300, 100),
    row('who', 'first', 40, 20, 90, 40), row('qty', '3', 4, 2, 9, 3), row('hop', 'empty ios', 50, 0, 200, 0)] };
async function staff(page: Page, fx: Record<string, unknown>, lang = 'en') {
  const asked: (string | null)[] = [];
  page.on('request', (r) => { if (r.method() === 'POST' && r.url().includes('/rpc/staff_visit_counts')) asked.push(r.postDataJSON().p_kind); });
  await stubSupabase(page, { sessions: [], queue_entries: [], bikes: [], ...fx });
  await unlockStaff(page);
  await page.addInitScript((l) => localStorage.setItem('cq_lang', l), lang);
  await page.goto('/');
  await waitForSb(page);
  await page.evaluate(`S.staffRole='admin';setStaffTab('analytics');setAnView('growth')`);
  return asked;
}
const card = (page: Page) => page.locator('#an-vc .chart-card');
const tr = (page: Page, name: string) => card(page).locator('tr', { has: page.locator('td:first-child', { hasText: name }) });

test.describe('@staff:analytics from the sign-in page to the booking', () => {
  test('four bars this week beside the weeks before, and what stopped the rest', async ({ page }) => {
    const day = (n: number) => new Date(Date.now() + 3 * 36e5 - n * 864e5).toISOString().slice(0, 10);
    const asked = await staff(page, { 'rpc:staff_visit_counts': COUNTS, 'rpc:staff_login_rescues': [{ day: day(1), form: 'caps', n: 4 }, { day: day(9), form: 'trim', n: 8 }, { day: day(40), form: 'trim', n: 99 }] });
    const bars = card(page).locator('.an-vc-bar');
    await expect(bars).toHaveCount(4);
    await expect(bars.nth(0)).toContainText('400 100%');
    await expect(bars.nth(1)).toContainText('240 60%');
    await expect(bars.nth(1)).toContainText('175 50%');
    await expect(bars.nth(3)).toContainText('120 30%');
    await expect(tr(page, 'Wrong password').locator('td')).toHaveText(['Wrong password', '60', '50']);
    await expect(tr(page, 'Too many tries').locator('td')).toHaveText(['Too many tries', '8', '3']); // the two ways to say it, together
    await expect(tr(page, 'Already signed in').locator('td')).toHaveText(['Already signed in', '300', '225', '50%']);
    await expect(tr(page, 'small slip').locator('td').nth(1)).toHaveText('4');
    await expect(tr(page, 'small slip').locator('td').nth(2)).toHaveText('2');
    await expect(tr(page, 'Nothing at the old address')).toContainText('iPhone');
    await expect(tr(page, 'Riders: 3+')).toHaveCount(1);
    // one kind of ride: asked again, and the menu keeps its place
    await card(page).locator('select').selectOption('swim');
    await expect.poll(() => asked).toEqual([null, 'swim']);
    await expect(card(page).locator('select')).toHaveValue('swim');
  });
  test('nothing counted yet, a database without it, and no answer with Try again', async ({ page }) => {
    await staff(page, { 'rpc:staff_visit_counts': { ok: true, weeks: 0, kinds: [], rows: [], bars: { now: { door: 0, in: 0, pick: 0, book: 0 }, was: { door: 0, in: 0, pick: 0, book: 0 } } } });
    await expect(card(page)).toContainText('No visits counted yet');
    await page.route(/\/rpc\/staff_visit_counts/, (r) => r.fulfill({ status: 404, headers: J, body: JSON.stringify({ code: 'PGRST202', message: 'Could not find the function' }) }));
    await page.evaluate('_vcAgain()');
    await expect(card(page)).toHaveCount(0);
    await page.route(/\/rpc\/staff_visit_counts/, (r) => r.fulfill({ status: 500, headers: J, body: JSON.stringify({ code: 'XX000', message: 'no' }) }));
    await page.evaluate('_vcAgain()');
    await expect(card(page).getByRole('button', { name: 'Try again' })).toBeVisible();
    await page.route(/\/rpc\/staff_visit_counts/, (r) => r.fulfill({ status: 200, headers: J, body: JSON.stringify(COUNTS) }));
    await card(page).getByRole('button', { name: 'Try again' }).click();
    await expect(card(page).locator('.an-vc-bar')).toHaveCount(4);
  });
  test('Arabic', async ({ page }) => {
    await staff(page, { 'rpc:staff_visit_counts': COUNTS }, 'ar');
    await expect(card(page)).toContainText('كلمة مرور خاطئة');
    expect(await card(page).textContent()).not.toMatch(/\banVc[A-Z]/);
  });
});
