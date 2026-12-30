import { test, expect, type Page } from '@playwright/test';
import { stubSupabase, loginCustomer, waitForSb } from './helpers/supabase';

// The owner's picks of 2026-12-30 (options 58, 59 and 62).
//  58  A bike's own tag opened by its rider (/my-bookings?bikeproblem=<number>, where the bike's page on the website sends
//      a rider's phone): checked in today on one of our bikes, "Problem with the bike" opens with that bike named and the
//      report carries it, also when the booking keeps another number (a swap leaves the first bike's); anybody else sees
//      Bookings as it is.
//  59  The return desk's code (/my-bookings?rate=tonight, where micromobility.sa/feedback sends a phone): the booking's own
//      rating page at once, the night closed or not; signed out or with no ride today, back to the website's feedback page.
//  62  After a low score with "Bike problem" ticked, the screen that follows offers "Tell us what happened": the safety
//      form with the ride filled in, when it can be sent about that ride.
// Invented riders, a fixed clock, all Supabase traffic stubbed.

const DAY = '2099-02-01'; // a circuit night, 18:00 - 20:00 in Riyadh
const NOW = '2099-02-01T19:10:00+03:00';
type Row = Record<string, unknown>;
const night: Row = { id: DAY, day: 'Sunday', session_date: DAY, capacity: 20, status: 'open', created_at: 1, location: 'JCC', bike_slots: '{"_time":"18:00 - 20:00","_total":20}' };
const bikes: Row[] = [{ id: 'k42', name: 'H-42', bike_number: 42, type: 'Hybrid', size: 'M', status: 'available' }, { id: 'k7', name: 'H-07', bike_number: 7, type: 'Hybrid', size: 'M', status: 'in-use' }];
const bk = (o: Row = {}): Row => ({
  id: 'q1', session_id: DAY, session_date: DAY, session_day: 'Sunday', name: 'Spec Rider', customer_id: 'c1', queue_num: 7, status: 'active', paid: true, price: 75, height: 176, size: 'M',
  type_preference: 'Hybrid', registered_at: '2099-01-01T10:00:00Z', checked_in_at: '2099-02-01T15:20:00Z', assigned_bike_id: null, bike_report_at: null, bike_problem: null, collect_area: null,
  handed_at: null, handed_by: null, waiver_version: '2026-10-01', waiver_at: `${DAY}T10:00:00Z`, ...o,
});
const json = (body: unknown, status = 200) => ({ status, headers: { 'access-control-allow-origin': '*', 'content-type': 'application/json' }, body: JSON.stringify(body) });

/** Opens /my-bookings?<q>. bike_report answers as the function does (a request the crew has), or with what `report` gives; the calls come back. */
async function open(page: Page, q: string, rows: Row[], o: { out?: boolean; lang?: string; fx?: Row; report?: (b: Row) => unknown } = {}) {
  const calls: Row[] = [];
  await page.clock.setFixedTime(new Date(NOW));
  await stubSupabase(page, { sessions: [night], 'rpc:list_sessions': [night], bikes, customers: [], queue_entries: rows, 'rpc:my_bookings': rows, 'rpc:customer_booking_update': true, 'rpc:community_member': false, ...(o.fx || {}) } as never);
  await page.route('**/rest/v1/rpc/bike_report*', async (r) => {
    const b = (r.request().postDataJSON() || {}) as Row;
    calls.push(b);
    const iso = new Date(NOW).toISOString();
    return r.fulfill(json((o.report && o.report(b)) || { ok: true, at: iso, problem: { at: iso, fault: b.p_fault, type: 'Hybrid', size: 'M', bike: b.p_bike, report: 3 } }));
  });
  if (o.lang) await page.addInitScript((l) => localStorage.setItem('cq_lang', l), o.lang);
  if (!o.out) await loginCustomer(page, { id: 'c1', name: 'Spec Rider' });
  await page.goto('/my-bookings' + (q ? '?' + q : ''));
  await waitForSb(page);
  return calls;
}
/** A phone whose saved copy is older than the check-in: Bookings is opened once with the booking waiting (the copy is kept), then
 *  /my-bookings?<q>, whose read of the rider's bookings answers `now` only after `ms`. */
async function openStale(page: Page, q: string, now: Row[], ms: number) {
  await open(page, '', [bk({ status: 'waiting', checked_in_at: null })]);
  await expect(page.locator('#tab-myrides .ticket-card').first()).toBeVisible();
  await expect.poll(() => page.evaluate(`!!localStorage.getItem('cq_snapshot')`), { timeout: 15000 }).toBe(true);
  await page.route(/\/rest\/v1\/(rpc\/my_bookings|queue_entries)/, async (r) => {
    if (r.request().method() === 'OPTIONS') return r.fallback();
    await new Promise((x) => setTimeout(x, ms));
    await r.fulfill(json(now)).catch(() => {});
  });
  await page.goto('/my-bookings?' + q);
}
const dlg = (page: Page) => page.locator('#brp-modal [role="dialog"]');
const parked = (page: Page) => page.evaluate(`sessionStorage.getItem('cq_bike_tag')`);

test.describe("@customer:bookings a bike's own tag opens Problem with the bike", () => {
  test('checked in with no bike number: the pop-up names the bike, the report carries it, and the number leaves the address', async ({ page }) => {
    const calls = await open(page, 'bikeproblem=042', [bk()]);
    await expect(dlg(page)).toBeVisible();
    expect(page.url()).not.toContain('bikeproblem');
    await expect(dlg(page).locator('#brp-title')).toHaveText('Problem with the bike');
    await expect(dlg(page).locator('.brp-tag')).toHaveText('Bike 42');
    await expect(dlg(page).locator('input[name="brp-bike"]')).toHaveCount(0); // one rider: nothing to choose
    expect(await parked(page)).toBeNull(); // used once
    // centred, as every pop-up
    const box = (await dlg(page).boundingBox())!, vp = page.viewportSize()!;
    expect(Math.abs(box.x + box.width / 2 - vp.width / 2)).toBeLessThan(2);
    expect(Math.abs(box.y + box.height / 2 - vp.height / 2)).toBeLessThan(2);
    await dlg(page).locator('.brp-opt', { hasText: 'Brakes' }).locator('input').check();
    await dlg(page).locator('.brp-send').click();
    await expect(dlg(page)).toHaveCount(0);
    expect(calls).toEqual([{ p_id: 'c1', p_token: 'tok-spec', p_booking: 'q1', p_fault: 'brakes', p_note: null, p_bike: 'k42', p_swap: true }]);
    await expect(page.locator('#toast-container .toast:not(.quiet)')).toHaveCount(0);
  });

  test('a database that takes only the bike a booking keeps: sent again without the bike, as before', async ({ page }) => {
    const calls = await open(page, 'bikeproblem=42', [bk()], { report: (b) => (b.p_bike ? { ok: false, error: 'none' } : null) });
    await dlg(page).locator('.brp-opt', { hasText: 'Chain' }).locator('input').check();
    await dlg(page).locator('.brp-send').click();
    await expect(dlg(page)).toHaveCount(0);
    expect(calls.map((c) => c.p_bike)).toEqual(['k42', null]);
    await expect(page.locator('#tab-myrides .ticket-card .brp-ask')).toHaveCount(1); // the request stands on the ticket
  });

  test('a booking that keeps another number (after a swap): the bike whose tag was opened; a number the fleet does not have opens the plain form', async ({ page }) => {
    const calls = await open(page, 'bikeproblem=42', [bk({ assigned_bike_id: 'k7' })]);
    await expect(dlg(page).locator('.brp-tag')).toHaveText('Bike 42');
    await expect(dlg(page).locator('input[name="brp-bike"]')).toHaveCount(0);
    await dlg(page).locator('.brp-opt', { hasText: 'Gears' }).locator('input').check();
    await dlg(page).locator('.brp-send').click();
    await expect(dlg(page)).toHaveCount(0); // the answer is in
    expect(calls.map((c) => c.p_bike)).toEqual(['k42']);
    // its own bike is the tag's: named
    await page.evaluate(`sessionStorage.setItem('cq_bike_tag','7.'+Date.now());_qGet('q1').bikeProblem=null;_qGet('q1').bikeReportAt=null;_btgLink()`);
    await expect(dlg(page).locator('.brp-tag')).toHaveText('Bike 7');
    await dlg(page).locator('.brp-opt', { hasText: 'Gears' }).locator('input').check();
    await dlg(page).locator('.brp-send').click();
    await expect(dlg(page)).toHaveCount(0); // the answer is in
    expect(calls.map((c) => c.p_bike)).toEqual(['k42', 'k7']);
    await page.evaluate(`_qGet('q1').bikeProblem=null;_qGet('q1').bikeReportAt=null;sessionStorage.setItem('cq_bike_tag','999.'+Date.now());_qGet('q1').assignedBikeId=null;_btgLink()`);
    await expect(dlg(page)).toBeVisible();
    await expect(dlg(page).locator('.brp-tag')).toHaveCount(0);
  });

  test('two riders checked in: whose bike is asked, and the tag is the bike of the one picked', async ({ page }) => {
    const calls = await open(page, 'bikeproblem=42', [bk(), bk({ id: 'q2', name: 'Second Rider', queue_num: 8 })]);
    await expect(dlg(page).locator('.brp-tag')).toHaveText('Bike 42');
    await expect(dlg(page).locator('input[name="brp-bike"]')).toHaveCount(2);
    await dlg(page).locator('.brp-opt', { hasText: 'Tyre' }).locator('input').check();
    await dlg(page).locator('.brp-send').click();
    await expect(dlg(page).locator('#brp-err')).toHaveText('Choose whose bike it is.');
    await dlg(page).locator('.brp-opt', { hasText: 'Second Rider' }).locator('input').check();
    await dlg(page).locator('.brp-send').click();
    await expect.poll(() => calls.map((c) => [c.p_booking, c.p_bike])).toEqual([['q2', 'k42']]);
  });

  for (const ms of [6000, 15000]) test(`a saved copy from before the check-in, the bookings read after ${ms / 1000} seconds: the pop-up waits for it`, async ({ page }) => {
    test.slow();
    await openStale(page, 'bikeproblem=42', [bk()], ms);
    await expect(dlg(page).locator('.brp-tag')).toHaveText('Bike 42', { timeout: 40000 });
  });

  test('no ride today, or not checked in yet: what the tag opens for everybody, the bike\'s page on the website', async ({ page }) => {
    await page.route('https://micromobility.sa/**', (r) => r.fulfill({ status: 200, contentType: 'text/html', body: '<title>bike</title>' }));
    await open(page, 'bikeproblem=42', [bk({ status: 'waiting', checked_in_at: null })]).catch(() => []);
    await page.waitForURL('https://micromobility.sa/bikes/42?from=app&lang=en', { timeout: 20000 });
  });

  test('signed in on the way with no ride today: Bookings as it is, nothing said', async ({ page }) => {
    await open(page, '', [bk({ status: 'waiting', checked_in_at: null })]);
    await page.evaluate(`sessionStorage.setItem('cq_bike_tag','42.'+Date.now());_btgLink()`);
    await expect(page.locator('#tab-myrides .ticket-card').first()).toBeVisible();
    await expect.poll(() => parked(page), { timeout: 15000 }).toBeNull(); // it looked, found nobody on a bike, and forgot the number
    expect(page.url()).toContain('/my-bookings');
    await expect(dlg(page)).toHaveCount(0);
    await expect(page.locator('#toast-container .toast:not(.quiet)')).toHaveCount(0);
  });

  test('signed out: the sign-in page alone, and the pop-up after the sign-in, a reload on the way or not', async ({ page }) => {
    await open(page, 'bikeproblem=42', [bk()], { out: true });
    await expect(page.locator('#auth-modal .auth-backdrop')).toBeVisible();
    await expect(dlg(page)).toHaveCount(0);
    expect(await parked(page)).toMatch(/^42\.\d+$/);
    await page.evaluate(`localStorage.setItem('cq_session',JSON.stringify({id:'c1',name:'Spec Rider',email:'spec@example.com',phone:'0500000001',session_token:'tok-spec'}))`);
    await page.reload();
    await waitForSb(page);
    await expect(dlg(page).locator('.brp-tag')).toHaveText('Bike 42', { timeout: 15000 });
    await expect(page.locator('#tab-myrides .ticket-card').first()).toBeVisible(); // on Bookings, the ticket under the pop-up
    expect(await parked(page)).toBeNull();
  });

  test('a number kept from before a reload that opens Home: taken to Bookings once, then the pop-up', async ({ page }) => {
    await open(page, '', [bk()]);
    await page.evaluate(`setCustTab('register');sessionStorage.setItem('cq_bike_tag','42.'+Date.now())`);
    await page.goto('/');
    await waitForSb(page);
    await expect(dlg(page).locator('.brp-tag')).toHaveText('Bike 42', { timeout: 15000 });
    expect(await page.evaluate(`S.custTab`)).toBe('myrides');
  });

  test('in Arabic the bike is named the same way', async ({ page }) => {
    await open(page, 'bikeproblem=42', [bk()], { lang: 'ar' });
    await expect(dlg(page).locator('#brp-title')).toHaveText('مشكلة في الدراجة');
    await expect(dlg(page).locator('.brp-tag')).toHaveText('الدراجة 42');
  });
});

test.describe("@customer:rating the return desk's code opens the rider's own rating", () => {
  const site = async (page: Page) => { await page.route('https://micromobility.sa/**', (r) => r.fulfill({ status: 200, contentType: 'text/html', body: '<title>feedback</title>' })); };

  test('checked in today: the rating page of that booking, at once and not forced, the night still open', async ({ page }) => {
    await open(page, 'rate=tonight', [bk()]);
    const box = page.locator('#rate-modal .rg-box');
    await expect(box).toBeVisible();
    expect(page.url()).not.toContain('rate=');
    expect(await page.evaluate(`S._rg.id+'|'+S._rg.forced`)).toBe('q1|false');
    await expect(page.locator('#rgq-service')).toBeVisible();
    await expect(page.locator('#rgq-bike')).toBeVisible(); // the page every circuit rating uses
    await expect(box.locator('.gate-out')).toHaveText('Cancel');
  });

  test('a saved copy from before the check-in, the bookings read after 15 seconds: the rating all the same', async ({ page }) => {
    test.slow();
    await site(page);
    await openStale(page, 'rate=tonight', [bk()], 15000);
    await expect(page.locator('#rate-modal .rg-box')).toBeVisible({ timeout: 40000 });
  });

  test('back from the ride and rated already: said once, nothing asked again', async ({ page }) => {
    await open(page, 'rate=tonight', [bk({ status: 'done', checked_out_at: '2099-02-01T16:00:00Z', rating_exp: 9, rating_bike: 9, rating_detail: { form: 'rental', s: { service: 9, bike: 9 }, why: {} } })]);
    await expect(page.locator('#confirm-modal #sr3m-msg')).toHaveText('You’ve already rated this ride. Thank you.');
    await expect(page.locator('#rate-modal .rg-box')).toHaveCount(0);
  });

  test('a party rates once, on its first rider', async ({ page }) => {
    await open(page, 'rate=tonight', [bk({ id: 'q2', name: 'Second Rider', queue_num: 8, status: 'done' }), bk()]);
    await expect(page.locator('#rate-modal .rg-box')).toBeVisible();
    expect(await page.evaluate(`S._rg.id`)).toBe('q1');
  });

  test('signed out: the feedback page for people with no account, marked so that it never comes back', async ({ page }) => {
    await site(page);
    await open(page, 'rate=tonight', [bk()], { out: true }).catch(() => []);
    await page.waitForURL('https://micromobility.sa/feedback?from=app&lang=en');
  });

  test('signed in with no ride today (booked but not checked in): the same feedback page', async ({ page }) => {
    await site(page);
    await open(page, 'rate=tonight', [bk({ status: 'waiting', checked_in_at: null })]).catch(() => []);
    await page.waitForURL('https://micromobility.sa/feedback?from=app&lang=en', { timeout: 20000 });
  });
});

test.describe('@customer:rating the safety form after a reported bike fault', () => {
  const done = (o: Row = {}) => bk({ status: 'done', checked_out_at: '2099-02-01T16:00:00Z', ...o });
  const mine = (entries: Row[]) => ({ ok: true, now: new Date(NOW).toISOString(), items: [], entries });
  const entry = { entry_id: 'q1', session_id: DAY, name: 'Spec Rider', date: DAY, title: null, title_ar: null, ended_at: '2099-02-01T17:00:00Z', until: '2099-02-08T17:00:00Z' };
  async function rateLow(page: Page, fault: boolean) {
    await page.evaluate(`openRateModal('q1')`);
    const m = page.locator('#rate-modal');
    await m.locator('#rgq-service .rg-b[data-v="9"]').click();
    await m.locator('#rgq-bike .rg-b[data-v="4"]').click();
    if (fault) await m.locator('.rcx-chip', { hasText: 'Bike problem' }).click();
    await m.locator('#rgw-bike').fill('The chain kept slipping');
    await m.locator('.pg-btn').click();
    await expect(m.locator('.rcx-fin')).toBeVisible();
    return m.locator('.rcx-fin');
  }

  test('Bike problem under a low score: one more button, which opens the form with the ride filled in', async ({ page }) => {
    await open(page, '', [done()], { fx: { 'rpc:safety_mine': mine([entry]) } });
    const fin = await rateLow(page, true);
    await expect(fin.locator('a.rcx-wa')).toHaveText('Message us on WhatsApp');
    await expect(fin.locator('.rcx-sfy')).toHaveText('Tell us what happened');
    expect(await fin.evaluate((el) => [...el.querySelectorAll('.pg-btn')].map((b) => b.className.includes('rcx-sfy')))).toEqual([false, true]); // under the WhatsApp button
    expect((await fin.locator('.rcx-sfy').boundingBox())!.height).toBeGreaterThanOrEqual(44);
    await fin.locator('.rcx-sfy').click();
    await expect(page.locator('#rate-modal .rg-box')).toHaveCount(0);
    await expect(page.locator('#sfy-page .sfy-for')).toContainText('Spec Rider');
    await expect(page).toHaveURL(/\/account\/safety$/);
    await expect(page.locator('#toast-container .toast:not(.quiet)')).toHaveCount(0);
  });

  test('two riders on one booking: the form starts on the one just rated, not the first of the list', async ({ page }) => {
    const second = { ...entry, entry_id: 'a2', name: 'Second Rider' };
    await open(page, '', [done(), done({ id: 'a2', name: 'Second Rider', queue_num: 8 })], { fx: { 'rpc:safety_mine': mine([second, entry]) } });
    await (await rateLow(page, true)).locator('.rcx-sfy').click();
    await expect(page.locator('#sfy-page [data-fk^="who-"]')).toHaveCount(2);
    await expect(page.locator('#sfy-page [data-fk^="who-"][aria-pressed="true"]')).toHaveText(/Spec Rider/);
  });

  test('no button when the form cannot be sent about the ride, nor without Bike problem ticked', async ({ page }) => {
    let asked = 0;
    page.on('request', (r) => { if (r.url().includes('/rest/v1/rpc/safety_mine')) asked++; });
    await open(page, '', [done()], { fx: { 'rpc:safety_mine': mine([]) } });
    await expect.poll(() => asked).toBe(1); // Bookings' own look at what can still be sent, once
    const before = asked;
    let fin = await rateLow(page, true);
    await expect(fin.locator('a.rcx-wa')).toBeVisible();
    await expect(fin.locator('.rcx-sfy')).toHaveCount(0);
    expect(asked).toBe(before + 1); // asked once, after the rating was in
    await page.evaluate(`_rgFinDone();_qGet('q1').ratingDetail=null;S._sfyM.d.entries=[${JSON.stringify(entry)}]`);
    fin = await rateLow(page, false);
    await expect(fin.locator('.rcx-sfy')).toHaveCount(0);
    expect(asked).toBe(before + 1); // not asked at all
  });

  test('in Arabic', async ({ page }) => {
    await open(page, '', [done()], { lang: 'ar', fx: { 'rpc:safety_mine': mine([entry]) } });
    await page.evaluate(`openRateModal('q1')`);
    const m = page.locator('#rate-modal');
    await m.locator('#rgq-service .rg-b[data-v="9"]').click();
    await m.locator('#rgq-bike .rg-b[data-v="4"]').click();
    await m.locator('.rcx-chip').first().click();
    await m.locator('#rgw-bike').fill('السلسلة');
    await m.locator('.pg-btn').click();
    await expect(m.locator('.rcx-fin .rcx-sfy')).toHaveText('إخبارنا بما حدث');
  });
});
