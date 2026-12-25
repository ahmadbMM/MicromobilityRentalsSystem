import { readFileSync } from 'node:fs';
import { test, expect, type Page } from '@playwright/test';
import { stubSupabase, loginCustomer, unlockStaff, waitForSb } from './helpers/supabase';
import { freshModule } from './helpers/fresh-module';
import { hubPart } from './helpers/hub';

// The rider round's smaller items (20261228110000): one rule for weeks in a row, the ride's photo album, a copy of my data, booking
// openings in the calendar address, next month in Plan my Saturdays, a GPX file as proof, Arabic spellings in the country search.
// All data is made up.
const H = { 'content-type': 'application/json', 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
async function rpc(page: Page, fn: string, ans: (b: Record<string, unknown>) => unknown) {
  const calls: Record<string, unknown>[] = [];
  await page.route(new RegExp(`/rest/v1/rpc/${fn}(\\?|$)`), (r) => { if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 200, headers: H }); const b = r.request().postDataJSON() || {}; calls.push(b); return r.fulfill({ status: 200, headers: H, body: JSON.stringify(ans(b)) }); });
  return calls;
}
const DAY = '2026-11-07', PAST = { id: DAY, day: 'Saturday', session_date: DAY, capacity: 40, status: 'closed', created_at: 1, event_kind: 'community', ride_kind: 'saturday', bike_slots: '{"_time":"06:00 - 06:30","_total":40}' };
const done = (id: string, d: string) => ({ id, session_id: d, session_date: d, session_day: 'Saturday', name: 'Lina Haddad', customer_id: 'c1', queue_num: 3, status: 'done', paid: true, price: 0, rating_bike: 9, rating_exp: 9, rated_at: '2026-11-08T00:00:00Z', type_preference: 'Road', registered_at: '2026-11-01T00:00:00Z' });

test('weeks in a row: a week with no session is not there, a missed week counts as a miss, every place says the same number', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-11-25T12:00:00+03:00'));
  await stubSupabase(page, {}); await page.goto('/'); await waitForSb(page);
  const run = (weeks: string[], dates: string[]) => page.evaluate(`(()=>{S._bdgWeeks=${JSON.stringify(weeks.map((w) => ({ w })))};const d=${JSON.stringify(dates)};return[_bdgRuns(d).curS,_mrStreak(d.map(x=>({sessionDate:x})))]})()`);
  const held = ['2026-10-04', '2026-10-11', '2026-10-25', '2026-11-01', '2026-11-08', '2026-11-15', '2026-11-22']; // none in the week of 18 October
  const ridden = ['2026-10-05', '2026-10-12', '2026-10-26', '2026-11-02', '2026-11-09', '2026-11-16', '2026-11-23'];
  expect(await run(held, ridden)).toEqual([7, 7]);
  const [a, b] = await run([...held, '2026-10-18'], ridden) as number[]; expect(a).toBe(b);
});

test('the photo album: on a past booking for the rider, https only, and nothing when the database has none', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-11-13T12:00:00+03:00'));
  const rows = [done('q1', DAY)];
  await stubSupabase(page, { sessions: [PAST], 'rpc:list_sessions': [PAST], queue_entries: rows, 'rpc:my_bookings': rows, bikes: [] });
  await loginCustomer(page, { id: 'c1', name: 'Lina Haddad' });
  let url = 'https://photos.example/a?b=1&c="x'; const calls = await rpc(page, 'customer_ride_albums', () => ({ ok: true, items: { [DAY]: url } }));
  await page.goto('/'); await waitForSb(page); await page.evaluate(`setCustTab('myrides')`);
  await expect.poll(() => calls.length).toBe(1); expect(calls[0]).toEqual({ p_id: 'c1', p_token: 'tok-spec' });
  expect(await page.evaluate(`_albHtml('${DAY}','x',16)`)).toBe(''); // a quote is no address
  url = 'https://photos.example/a?b=1'; await page.evaluate(`S._alb=null;renderMyRides()`);
  await expect.poll(() => page.evaluate(`_albHtml('${DAY}','x',16)`)).toContain('href="https://photos.example/a?b=1"');
  await page.getByRole('button', { name: /^Saturday Social Ride 7 Nov/ }).click(); // the past booking, opened
  const a = page.locator('#tab-myrides a.alb-btn').first(); await expect(a).toHaveCount(1);
  await expect(a).toHaveAttribute('rel', 'noopener noreferrer'); await expect(a).toHaveText('Photos');
});

test('staff set the album on a past ride; an address that is not https is said, not sent', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-11-13T12:00:00+03:00'));
  await stubSupabase(page, { sessions: [PAST], queue_entries: [], bikes: [] }); await unlockStaff(page);
  const calls = await rpc(page, 'staff_session_album', (b) => ({ ok: true, url: b.p_set ? b.p_url : null }));
  await page.goto('/'); await waitForSb(page); await page.evaluate(`_albOpen('${DAY}')`);
  await page.locator('#alb-url').fill('http://photos.example/x'); await page.locator('#alb-save').click();
  await expect(page.locator('#alb-err')).not.toBeEmpty(); expect(calls).toHaveLength(1);
  await page.locator('#alb-url').fill('https://photos.example/x'); await page.locator('#alb-save').click();
  await expect(page.locator('#alb-url')).toHaveCount(0); expect(calls[1]).toEqual({ p_session: DAY, p_url: 'https://photos.example/x', p_set: true });
});

test('Download my data: the row waits for the database, and the file is the answer as it came', async ({ page }) => {
  await stubSupabase(page, { sessions: [], queue_entries: [], bikes: [] }); await loginCustomer(page, { id: 'c1', name: 'Lina Haddad' });
  const calls = await rpc(page, 'customer_my_export', (b) => (b.p_peek ? { ok: true } : { ok: true, data: { account: { name: 'Lina Haddad' } } }));
  await page.goto('/account'); await waitForSb(page); await page.evaluate(`setCustTab('account')`);
  const b = page.locator('#acc-md-btn'); await expect(b).toBeVisible(); await expect(b).toContainText('Download my data');
  const [d] = await Promise.all([page.waitForEvent('download'), b.click()]);
  expect(d.suggestedFilename()).toMatch(/^micromobility-my-data-\d{4}-\d\d-\d\d\.json$/);
  expect(JSON.parse(readFileSync((await d.path())!, 'utf8'))).toEqual({ account: { name: 'Lina Haddad' } });
  expect(calls[calls.length - 1]).toMatchObject({ p_id: 'c1', p_token: 'tok-spec' });
  await page.screenshot({ path: `test-results/web26-account-${page.viewportSize()!.width}.png`, fullPage: true });
});

test('Download my data: no row before the database has it', async ({ page }) => {
  await stubSupabase(page, { sessions: [], queue_entries: [], bikes: [], 'rpc:customer_my_export': { __rpcError: { status: 404, code: 'PGRST202', message: 'Could not find the function public.customer_my_export in the schema cache' } } } as never); await loginCustomer(page, { id: 'c1', name: 'Lina Haddad' });
  const asked = page.waitForResponse(/rpc\/customer_my_export/);
  await page.goto('/account'); await waitForSb(page); await page.evaluate(`setCustTab('account')`); expect((await asked).status()).toBe(404);
  await expect(page.locator('#acc-md-btn')).toBeHidden();
});

test('booking openings: a second switch in the Calendar pop-up, and each opening its own event with two alarms', async ({ page }) => {
  await stubSupabase(page, { sessions: [], queue_entries: [], bikes: [] }); await loginCustomer(page, { id: 'c1', name: 'Lina Haddad' });
  await rpc(page, 'calendar_link', (b) => (b.p_op === 'peek' ? { ok: true, has: true } : { ok: true, key: 'c3'.repeat(32), club: false, opens: false }));
  const sets = await rpc(page, 'calendar_opens_set', (b) => ({ ok: true, opens: b.p_on }));
  await page.goto('/'); await waitForSb(page); await page.evaluate(`setCustTab('account')`); await page.locator('#acc-cal-btn').click();
  await expect(page.locator('label:has(#calf-opens)')).toHaveText('Booking openings too');
  await page.locator('label:has(#calf-opens)').click();
  await expect(page.locator('#calf-opens')).toBeChecked(); await expect(page.locator('#calf-club')).not.toBeChecked(); expect(sets).toEqual([{ p_id: 'c1', p_token: 'tok-spec', p_on: true }]);
  await page.screenshot({ path: `test-results/web26-calendar-${page.viewportSize()!.width}.png` });
  const body = (await freshModule('functions/api/ics.js')).feedBody as (i: unknown[], l: string, o: string, n: number) => string;
  const it = { id: '2099-01-05-yg', open: true, at: '2099-01-02T17:00:00Z', date: '2099-01-05', ek: 'community', rk: 'yoga', title: 'Morning yoga', title_ar: 'يوغا الصباح' };
  const ics = body([it], 'en', 'https://site.test', Date.parse('2099-01-01T00:00:00Z')).replace(/\r\n /g, '');
  expect(ics).toContain('UID:opens-2099-01-05-yg@micromobility.sa'); expect(ics).toContain('DTSTART:20990102T170000Z'); expect(ics).toContain('Morning yoga');
  expect(ics.match(/TRIGGER[^\r]*/g)).toEqual(['TRIGGER:PT0M', 'TRIGGER:-PT10M']);
  expect(body([{ ...it, at: 'x' }], 'en', 'https://site.test', 0)).not.toContain('BEGIN:VEVENT');
  expect(body([it], 'ar', 'https://site.test', 0)).toContain('يوغا الصباح');
});

for (const lang of ['en', 'ar']) {
  test(`Plan my Saturdays draws next month under this one, and its ticks are written (${lang})`, async ({ page }) => {
    await page.clock.setFixedTime(new Date('2026-11-20T18:00:00+03:00'));
    await stubSupabase(page, { sessions: [], queue_entries: [], bikes: [], customers: [], 'rpc:community_member': true,
      'rpc:hub_feed': { ok: true, today: '2026-11-20', me: null, club: null, goals: [], numbers: null, post: null, announce: [], volunteer: null, birthday: false, awarded: [], year: null } });
    const days = (l: string[]) => l.map((d) => ({ date: d, on: false, past: d < '2026-11-20' }));
    await rpc(page, 'hub_plan', () => ({ ok: true, today: '2026-11-20', month: '2026-11', days: days(['2026-11-07', '2026-11-14', '2026-11-21', '2026-11-28']), next: { month: '2026-12', days: days(['2026-12-05', '2026-12-12', '2026-12-19', '2026-12-26']) } }));
    const sets = await rpc(page, 'hub_plan_set', (b) => ({ ok: true, date: b.p_date, on: b.p_on }));
    await loginCustomer(page, { id: 'c1', name: 'Lina Haddad', gender: 'female' });
    await page.goto('/?lang=' + lang); await waitForSb(page); await page.evaluate(`setCustTab('members')`);
    await hubPart(page, 'goals');
    const card = page.locator('#hub-body .hub-plan'); await expect(card.locator('.hub-name')).toHaveCount(2);
    await expect(card.getByRole('checkbox')).toHaveCount(8);
    if (lang === 'en') await expect(card.locator('.hub-name').nth(1)).toContainText('December');
    const b = card.getByRole('checkbox').nth(4); await b.click(); await expect(b).toHaveAttribute('aria-checked', 'true');
    expect(sets[0]).toMatchObject({ p_date: '2026-12-05', p_on: true });
    await page.screenshot({ path: `test-results/web26-plan-${lang}-${page.viewportSize()!.width}.png` });
  });
}

test('a GPX file as proof fills the distance and the day, and goes with the claim; a broken one is said', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-11-27T12:00:00+03:00'));
  await stubSupabase(page, { sessions: [], queue_entries: [], bikes: [], customers: [] }); await loginCustomer(page, { id: 'c1', name: 'Lina Haddad', gender: 'female' });
  await rpc(page, 'distance_board', () => ({ ok: true, board: 'longest', gender: 'female', rows: [], me: { public: true, member: true, gender: 'female' } }));
  await rpc(page, 'customer_distances', () => ({ ok: true, best: null, lifetime: 0, year: 0, public: true, member: true, claims: [], gpx: true }));
  const sent = await rpc(page, 'customer_distance_claim', () => ({ ok: true, id: 9 }));
  await page.goto('/leaderboard'); await waitForSb(page);
  await page.locator('#rsec-host').getByRole('button', { name: 'Add a distance' }).click();
  const d = page.locator('#confirm-modal .dbd-c'), f = d.locator('#dbd-c-file');
  await expect(d.locator('label[for="dbd-c-file"]').first()).toContainText('GPX');
  await f.setInputFiles({ name: 'ride.gpx', mimeType: 'application/gpx+xml', buffer: Buffer.from('<gpx><trk></trk></gpx>') });
  await expect(d.getByRole('alert')).toHaveText('We could not read a ride in this GPX file.');
  const pts = Array.from({ length: 11 }, (_, i) => `<trkpt lat="${21.5 + i * 0.01}" lon="39.1"><time>2026-11-20T0${Math.floor(i / 6)}:${String((i * 10) % 60).padStart(2, '0')}:00Z</time></trkpt>`).join('');
  await f.setInputFiles({ name: 'ride.gpx', mimeType: 'application/gpx+xml', buffer: Buffer.from(`<?xml version="1.0"?><gpx xmlns="http://www.topografix.com/GPX/1/1" version="1.1"><trk><trkseg>${pts}</trkseg></trk></gpx>`) });
  await expect(d.locator('.bdr-fname')).toHaveText('ride.gpx');
  await expect(d.locator('#dbd-c-km')).toHaveValue('11.1'); await expect(d.locator('#dbd-c-d')).toHaveValue('2026-11-20');
  await d.getByRole('button', { name: 'Send for approval' }).click(); await expect(d).toHaveCount(0);
  expect(sent[0]).toMatchObject({ p_kind: 'ride', p_km: 11.1, p_date: '2026-11-20', p_proof_name: 'ride.gpx' }); expect(String(sent[0].p_proof)).toMatch(/^data:application\/gpx\+xml;base64,/);
});

test('the country search finds an Arabic name however it is spelled', async ({ page }) => {
  await stubSupabase(page, {}); await page.goto('/'); await waitForSb(page);
  const n = (a: string) => page.evaluate((x) => (window as unknown as { _cpkNorm(s: string): string })._cpkNorm(x), a);
  expect(await n('الأردن')).toBe(await n('الاردن')); expect(await n('سورية')).toBe(await n('سوريه')); expect(await n('إيطاليا')).toBe(await n('ايطاليا'));
  expect(await n('ألمانيا')).toBe(await n('المانيا')); expect(await n('Côte d’Ivoire')).toContain('cote');
});
