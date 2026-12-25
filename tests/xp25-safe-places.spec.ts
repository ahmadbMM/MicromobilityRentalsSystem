import { test, expect, type Page, type Route } from '@playwright/test';
import { stubSupabase, unlockStaff, loginCustomer, waitForSb } from './helpers/supabase';

// More places on a full circuit night (the owner's pick 25, 2026-12-25; staff_safe_places, 20261227190000): a line a bike type on the
// day, the number the database worked out, one tap; a past night's record. The sums have their own proof on a database.

type Row = Record<string, unknown>;
const D = '2027-01-12';
const night = (id: string, date: string, o: Row = {}): Row => ({ id, day: 'Tuesday', session_date: date, capacity: 5, status: 'open', auto_full: false, wl_closed_at: null, created_at: 1,
  bike_slots: JSON.stringify({ _time: '21:00 - 23:00', _total: 5, Hybrid: 3, Road: 2 }), ...o });
const qe = (n: number, o: Row = {}): Row => ({ id: 'e' + n, session_id: D, session_date: D, session_day: 'Tuesday', queue_num: n, name: 'Rider ' + 'ABCDEFGH'[n], phone: '050000000' + n,
  type_preference: 'Hybrid', size: 'M', status: n > 3 ? 'waitlist' : 'waiting', waitlist_num: n > 3 ? n : null, registered_at: '2027-01-05T10:00:00Z', price: 50, paid: false, ...o });
const RIDERS = [1, 2, 3, 4, 5].map((n) => qe(n));
const LINES = { ok: true, can: true, nights: [], rows: [
  { type: 'Road', places: 2, ready: 2, booked: 0, waiting: 0, also: 0, more: null },
  { type: 'Hybrid', places: 3, ready: 3, booked: 3, waiting: 2, also: 0, more: 4 }] };
type Ans = Row | 'none' | 'net' | 'denied';
async function open(page: Page, o: { at?: string; get?: () => Ans; tap?: (b: Row) => Ans; sessions?: Row[]; riders?: Row[]; sid?: string } = {}) {
  const taps: Row[] = [];
  await page.clock.install({ time: new Date(o.at || `${D}T17:00:00+03:00`) });
  await stubSupabase(page, { sessions: o.sessions || [night(D, D)], queue_entries: o.riders || RIDERS });
  const answer = (r: Route, a: Ans) => a === 'net' ? r.abort('internetdisconnected') : r.fulfill({
    status: a === 'none' ? 404 : a === 'denied' ? 403 : 200, headers: { 'access-control-allow-origin': '*', 'content-type': 'application/json' },
    body: JSON.stringify(a === 'none' ? { code: 'PGRST202', message: 'Could not find the function' } : a === 'denied' ? { code: '42501', message: 'STAFF_ONLY' } : a) });
  await page.route('**/rest/v1/rpc/staff_safe_places', (r) => r.request().method() === 'POST' ? answer(r, o.get ? o.get() : LINES) : r.fallback());
  await page.route('**/rest/v1/rpc/staff_safe_places_open', (r) => {
    if (r.request().method() !== 'POST') return r.fallback();
    const b = r.request().postDataJSON() as Row; taps.push(b);
    return answer(r, o.tap ? o.tap(b) : { ok: true, opened: b.p_n, seated: b.p_n, offered: 0, places: 5 });
  });
  await unlockStaff(page);
  await page.goto('/sessions');
  await waitForSb(page);
  await page.waitForFunction('S.dataLoaded');
  await page.evaluate(`selectSessionDetail('${o.sid || D}')`);
  return taps;
}
const box = (page: Page) => page.locator('#tab-sessions .sfp');
const row = (page: Page, ty: string) => box(page).locator('.sfp-row', { hasText: ty });

test.describe('@staff:sessions more places on a full circuit night', () => {
  test('a line a bike type; the button only where there is a number and somebody waits', async ({ page }) => {
    await open(page);
    await expect(row(page, 'Hybrid')).toContainText('Bikes ready: 3 · Booked: 3 · Waiting: 2');
    await expect(row(page, 'Hybrid')).toContainText('Safe to open: 4');
    await expect(row(page, 'Hybrid').getByRole('spinbutton')).toHaveValue('2'); // two wait
    await expect(row(page, 'Road')).toContainText('Bikes ready: 2');
    await expect(row(page, 'Road').getByRole('button')).toHaveCount(0);
    await expect(row(page, 'Road')).not.toContainText('Safe');
  });

  test('one tap opens the number typed and names the places the screen showed; a double tap is one', async ({ page }) => {
    let done = false;
    const taps = await open(page, { get: () => done ? { ...LINES, nights: [{ type: 'Hybrid', opened: 1, came: null, short: null }], rows: [{ ...LINES.rows[1], places: 4, booked: 4, waiting: 1, more: 3 }] } : LINES,
      tap: () => { done = true; return { ok: true, opened: 1, seated: 1, offered: 0, places: 4 }; } });
    await row(page, 'Hybrid').getByRole('spinbutton').fill('1');
    await row(page, 'Hybrid').getByRole('button').dblclick();
    await expect(box(page).getByRole('status')).toHaveText('Hybrid: 1 opened, 1 moved up, 0 offered');
    expect(taps).toEqual([{ p_session_id: D, p_type: 'Hybrid', p_n: 1, p_places: 3 }]);
    await expect(row(page, 'Hybrid')).toContainText('Opened: 1');
    await expect(row(page, 'Hybrid')).toContainText('Safe to open: 3');
  });

  test('more than is safe is not sent; the database’s refusal and an old screen are said', async ({ page }) => {
    let a: Row = { ok: false, error: 'less', more: 1 };
    const taps = await open(page, { tap: () => a });
    const h = row(page, 'Hybrid');
    await h.getByRole('spinbutton').fill('5');
    await h.getByRole('button').click();
    await expect(box(page).getByRole('status')).toHaveText('Safe to open now: 4. Nothing was opened.');
    expect(taps).toHaveLength(0);
    await h.getByRole('spinbutton').fill('2');
    await h.getByRole('button').click();
    await expect(box(page).getByRole('status')).toHaveText('Safe to open now: 1. Nothing was opened.');
    a = { ok: false, error: 'changed' };
    await h.getByRole('button').click();
    await expect(box(page).getByRole('status')).toHaveText('The places have changed. Nothing was opened.');
    expect(taps).toHaveLength(2);
  });

  test('no signal: the tap claims nothing, the lines offer a retry', async ({ page }) => {
    let net = false;
    await open(page, { get: () => net ? 'net' : LINES, tap: () => 'net' });
    await expect(row(page, 'Hybrid').getByRole('button')).toBeEnabled();
    net = true;
    await row(page, 'Hybrid').getByRole('button').click();
    await expect(box(page).getByRole('button', { name: 'Try again' })).toBeVisible({ timeout: 15000 });
    await expect(box(page)).not.toContainText('moved up');
    net = false;
    await box(page).getByRole('button', { name: 'Try again' }).click();
    await expect(box(page).getByRole('button', { name: 'Try again' })).toHaveCount(0);
  });

  test('an account that may not open places reads the number without a button', async ({ page }) => {
    await open(page, { get: () => ({ ...LINES, can: false }) });
    await expect(row(page, 'Hybrid')).toContainText('Safe to open: 4');
    await expect(box(page).getByRole('button')).toHaveCount(0);
  });

  for (const a of ['none', 'denied'] as const) test(`nothing shows when the database answers ${a}`, async ({ page }) => {
    const asked = page.waitForResponse('**/rpc/staff_safe_places');
    await open(page, { get: () => a });
    await asked;
    await expect(page.locator('#tab-sessions .sess-detail-head')).toBeVisible();
    await expect(box(page)).toHaveCount(0);
  });

  test('not on another day, without a waitlist, after No more places, from bike collection on, nor on a community ride', async ({ page }) => {
    await open(page, { sessions: [night(D, D), night('n2', '2027-01-19')] });
    await expect(box(page)).toBeVisible();
    const on = (js: string) => page.evaluate(`(()=>{const s=_sessGet('${D}');${js}})()`);
    expect(await page.evaluate(`_sfpOn(_sessGet('n2'))`)).toBe('');
    expect(await on(`return _sfpOn({...s,wl_closed_at:'2027-01-12T10:00:00Z'})`)).toBe('');
    expect(await on(`return _sfpOn({...s,event_kind:'community',ride_kind:'wed'})`)).toBe('');
    expect(await on(`return _sfpOn({...s,id:'nobody'})`)).toBe('');
    await page.clock.setFixedTime(new Date(`${D}T20:30:00+03:00`)); // bikes from 8:15 PM
    expect(await on(`return _sfpOn(s)`)).toBe('');
  });

  test('a past night keeps its record: opened, came, short of a bike', async ({ page }) => {
    await open(page, { at: '2027-01-14T12:00:00+03:00', get: () => ({ ok: true, can: true, rows: null, nights: [{ type: 'Hybrid', opened: 12, came: 71, short: 1 }] }) });
    await expect(row(page, 'Hybrid')).toContainText('Opened: 12 · Came: 71 · Short of a bike: 1');
    await expect(box(page).getByRole('button')).toHaveCount(0);
  });

  test('Arabic', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('cq_lang', 'ar'));
    await open(page);
    await expect(box(page)).toContainText('يمكن فتحه بأمان: 4');
    await expect(box(page).getByRole('button')).toHaveText('فتح الأماكن');
  });
});

test('@customer:bookings a rider’s page never asks for the number', async ({ page }) => {
  const asked: string[] = [];
  page.on('request', (r) => { if (/staff_safe_places/.test(r.url())) asked.push(r.url()); });
  await page.clock.install({ time: new Date(`${D}T17:00:00+03:00`) });
  const mine = [qe(4, { customer_id: 'c1' })];
  await stubSupabase(page, { sessions: [night(D, D)], queue_entries: RIDERS, 'rpc:my_bookings': mine });
  await loginCustomer(page, { id: 'c1', name: 'Rider D', height: 172 });
  await page.goto('/');
  await waitForSb(page);
  await page.waitForFunction('S.dataLoaded');
  await page.evaluate(`setCustTab('myrides')`);
  await expect(page.locator('body')).not.toContainText('Safe to open');
  expect(asked).toEqual([]);
});
