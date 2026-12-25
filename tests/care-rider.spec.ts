import { test, expect, type Page } from '@playwright/test';
import { stubSupabase, loginCustomer, waitForSb, rateGateOn, unlockStaff, type Fixtures } from './helpers/supabase';

// Care on the rider's side (the user, 2026-12-03, the customer experience study's A01-A07). Under a score at or under the
// Care line (biz care_low, 6) the rating page offers seven causes to tap (rating_detail.causes); a circuit or Petromin ride
// on one of our bikes asks "Did you get the bike you booked?" (got_booked); every rating sends secs. A low rating ends on
// one screen saying the team offers a WhatsApp chat (the owner, 2026-12-25); any rating shows the Google review line when staff set the link.
// A first ride offers the second with the bike type held; a ride seen live is asked about the moment it is done, with
// Later; the team's promise or code shows on the next ticket (customer_care_mine); the bike report stands high on the
// ticket while checked in. Staff's first-timers list sends the same offer (care_second). Invented people only; every
// Supabase call is stubbed (the care migration, 20261203160000, is builder A's).

const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Riyadh' });
// A Saturday ride in the rating test is dated the day before: on a Saturday ride's own day the restaurant is asked apart,
// later, so the form has no breakfast question and the test failed whenever the suite ran on a Saturday in Riyadh (2026-12-19).
const dayBefore = new Date(Date.parse(today + 'T12:00:00Z') - 86_400_000).toISOString().slice(0, 10);
const AHEAD = '2099-01-03';
const GURL = 'https://g.page/r/spec-review/review';
const circuit = (date: string, o: Record<string, unknown> = {}) => ({ id: 's-' + date, day: 'Friday', session_date: date, capacity: 12, status: 'open', created_at: 1, location: 'JCC', bike_slots: '{"_time":"00:00 - 23:59","_total":12}', ...o });
const ride = (id: string, date: string, o: Record<string, unknown> = {}) => ({
  id, name: 'Lina Haddad', customer_id: 'c1', session_id: 's-' + date, session_day: 'Friday', session_date: date, queue_num: 1, type_preference: 'Road',
  status: 'done', paid: true, price: 30, checked_out_at: date + 'T11:00:00Z', registered_at: date + 'T10:00:00Z', ...o,
});
const OLD = ['2026-09-04', '2026-09-11', '2026-09-18', '2026-09-25', '2026-08-28', '2026-08-21'];
const open = (page: Page) => page.evaluate(`!!S._rg&&document.getElementById('rate-modal').style.display==='block'`);

async function boot(page: Page, sessions: unknown[], queue: Record<string, unknown>[], fx: Fixtures = {}, rate = true) {
  const calls: { p_patch: Record<string, unknown> }[] = [];
  page.on('request', (r) => { if (r.url().includes('/rest/v1/rpc/customer_booking_update')) { try { calls.push(r.postDataJSON()); } catch { /* */ } } });
  await stubSupabase(page, { sessions, queue_entries: queue, 'rpc:my_bookings': queue, 'rpc:customer_booking_update': true, bikes: [], 'rpc:community_member': false, ...fx });
  if (rate) await rateGateOn(page);
  await loginCustomer(page, { id: 'c1', name: 'Lina Haddad' });
  await page.goto('/');
  await waitForSb(page);
  return calls;
}
const gset = (url = GURL) => ({ site_content: [{ key: 'biz.public', value: { google_review_url: url, care_low: 6 } }] });

test.describe('@customer:rating Care on the rating page', () => {
  test('a low circuit rating: the causes to tap, "Did you get the bike you booked?", secs, then the team will message you', async ({ page }) => {
    const calls = await boot(page, [circuit(today)], [ride('q1', today)], gset());
    await expect.poll(() => open(page)).toBe(true);
    const m = page.locator('#rate-modal');
    await expect(m.locator('.rcx-gb .rg-lbl')).toHaveText('Did you get the bike you booked?');
    await m.locator('#rgq-service .rg-b[data-v="9"]').click();
    await m.locator('#rgq-bike .rg-b[data-v="8"]').click();
    await expect(m.locator('.rcx-causes')).toHaveCount(0); // nothing at or under 6
    await m.locator('#rgq-bike .rg-b[data-v="5"]').click();
    await expect(m.locator('.rcx-causes .rg-lbl')).toHaveText('What went wrong?');
    await expect(m.locator('.rcx-chip')).toHaveText(['Bike problem', 'Wrong size', 'Not the bike I booked', 'Bike seat', 'Waiting', 'Staff', 'Something else']);
    await m.locator('.rcx-chip', { hasText: 'Waiting' }).click();
    await m.locator('.rcx-chip', { hasText: 'Bike problem' }).click();
    await m.locator('.rcx-chip', { hasText: 'Staff' }).click();
    await m.locator('.rcx-chip', { hasText: 'Staff' }).click(); // a second tap takes it back
    await expect(m.locator('.rcx-chip.on')).toHaveCount(2);
    await expect(m.locator('.rcx-chip', { hasText: 'Staff' })).toBeFocused(); // the page drew again, the tap keeps its place
    await m.locator('.rcx-yn', { hasText: 'No' }).click();
    await expect(m.locator('.rcx-yn', { hasText: 'No' })).toHaveAttribute('aria-pressed', 'true');
    await m.locator('#rgw-bike').fill('The chain kept slipping');
    await m.locator('.pg-btn').click();
    await expect.poll(() => calls.length).toBe(1);
    const d = calls[0].p_patch.rating_detail as Record<string, unknown>;
    expect(d).toEqual({ form: 'rental', s: { service: 9, bike: 5 }, why: { bike: 'The chain kept slipping' }, causes: ['bike_fault', 'waiting'], got_booked: false, secs: expect.any(Number), lang: 'en' });
    expect(Number.isInteger(d.secs) && (d.secs as number) >= 0).toBe(true);
    // A04: one screen, no first-five path, no testimonial step; the Google line (A06); Done closes it
    const fin = m.locator('.rcx-fin');
    await expect(fin.locator('.rg-fin-t')).toHaveText('Thank you.');
    await expect(fin.locator('a.rcx-wa')).toHaveText('Message us on WhatsApp');
    const wa = new URL((await fin.locator('a.rcx-wa').getAttribute('href'))!);
    expect(wa.pathname).toBe('/966566668818');
    expect(wa.searchParams.get('text')).toMatch(/MMC-1-q1\n[^]*5\/10[^]*- Bike problem\n- Waiting$/);
    await expect(fin).not.toContainText('within a day');
    await expect(fin.locator('.rcx-g')).toHaveAttribute('href', GURL);
    await expect(fin.locator('.rcx-g')).toHaveText('Review MicroMobility on Google');
    await expect(fin.locator('.rg-fin-n, .rcx-offer')).toHaveCount(0);
    await fin.locator('.gate-out').click();
    await expect.poll(() => open(page)).toBe(false);
  });

  test('a Saturday ride on an own bike: no bike question, so no "did you get it" and no bike causes; nothing low sends no causes', async ({ page }) => {
    const s = circuit(dayBefore, { day: 'Saturday', event_kind: 'community', ride_kind: 'saturday' });
    const calls = await boot(page, [s], [ride('q1', dayBefore, { session_day: 'Saturday', type_preference: 'Own', paid: false, price: 0 })]);
    await expect.poll(() => open(page)).toBe(true);
    const m = page.locator('#rate-modal');
    await expect(m.locator('.rcx-gb')).toHaveCount(0);
    await m.locator('#rgq-overall .rg-b[data-v="4"]').click();
    await expect(m.locator('.rcx-chip')).toHaveText(['Waiting', 'Staff', 'Something else']);
    await m.locator('.rcx-chip', { hasText: 'Staff' }).click();
    // the low score goes: the chips go, and what was tapped is not sent
    await m.locator('#rgq-overall .rg-b[data-v="9"]').click();
    await expect(m.locator('.rcx-causes')).toHaveCount(0);
    for (const k of ['ride', 'breakfast']) await m.locator(`#rgq-${k} .rg-b[data-v="9"]`).click();
    await m.locator('.pg-btn').click();
    await expect.poll(() => calls.length).toBe(1);
    expect(calls[0].p_patch.rating_detail).toEqual({ form: 'social', s: { ride: 9, breakfast: 9, overall: 9 }, why: {}, secs: expect.any(Number), lang: 'en' }); // the page's language rides along (Care keeps it)
    await expect(m.locator('.rcx-fin')).toHaveCount(0); // a happy rating, no link set: the first-five path as before
    await expect(m.locator('.rg-fin .rg-fin-n')).toHaveText('1 of 5');
    await expect(m.locator('.rcx-g')).toHaveCount(0);
  });

  test('a first ride rated well: Book becomes "we\'ll hold a Road for you", with the Google line; it opens the booking with Road', async ({ page }) => {
    await boot(page, [circuit(today), circuit(AHEAD)], [ride('q1', today)], gset());
    await expect.poll(() => open(page)).toBe(true);
    const m = page.locator('#rate-modal');
    await m.locator('#rgq-service .rg-b[data-v="10"]').click();
    await m.locator('#rgq-bike .rg-b[data-v="9"]').click();
    await m.locator('.rcx-yn', { hasText: 'Yes' }).click();
    await m.locator('.pg-btn').click();
    const fin = m.locator('.rg-fin');
    await expect(fin.locator('.rcx-offer')).toHaveText('Book your next ride on a Road');
    await expect(fin.locator('.rcx-g')).toHaveAttribute('href', GURL);
    await fin.locator('.rcx-offer').click();
    await expect.poll(() => open(page)).toBe(false);
    expect(await page.evaluate(`[S.custTab,S.regBikeTypes[0],S.regQty]`)).toEqual(['register', 'Road', 1]);
    // the copy of the offer on the booking's first step went (2026-12-25): Home's circuit card makes it
    await page.evaluate(`S.regStep=1;S.selSession=null;renderRegister()`);
    await expect(page.locator('#tab-register .rcx-home')).toHaveCount(0);
  });

  test('a regular rated well: no last screen of its own unless the Google link is set, then one line and Done', async ({ page }) => {
    const rows = [...OLD.map((d, i) => ride('o' + i, d)), ride('q1', today)];
    const calls = await boot(page, [circuit(today)], rows, gset());
    await expect.poll(() => open(page)).toBe(true);
    const m = page.locator('#rate-modal');
    await m.locator('#rgq-service .rg-b[data-v="10"]').click();
    await m.locator('#rgq-bike .rg-b[data-v="10"]').click();
    await m.locator('.pg-btn').click();
    await expect.poll(() => calls.length).toBe(1);
    const fin = m.locator('.rcx-fin');
    await expect(fin.locator('.rg-fin-t')).toHaveText('Thanks for rating your ride.');
    await expect(fin.locator('.rcx-wa')).toHaveCount(0);
    await expect(fin.locator('.rcx-g')).toHaveAttribute('href', GURL);
    await expect(page.locator('#tab-register .rcx-home')).toHaveCount(0); // six rides: no second-ride offer
    await fin.locator('.gate-out').click();
    await expect.poll(() => open(page)).toBe(false);
  });

  test('A01: a ride seen checked in and then done is asked about at once with Later; Later waits for the next open', async ({ page }) => {
    const rows = [ride('q1', today, { status: 'active', checked_out_at: null })];
    await boot(page, [circuit(today)], rows);
    await page.evaluate(`S.view='customer';setCustTab('myrides')`);
    expect(await open(page)).toBe(false);
    await page.evaluate(`Object.assign(_qGet('q1'),{status:'done',checkedOutAt:new Date().toISOString()});renderMyRides()`);
    await expect.poll(() => open(page)).toBe(true);
    const m = page.locator('#rate-modal');
    await expect(m.locator('.gate-out')).toHaveText('Later');
    await m.locator('.gate-out').click();
    await expect.poll(() => open(page)).toBe(false);
    await page.evaluate(`renderMyRides();setCustTab('register');_forceRatingPrompt()`);
    expect(await open(page)).toBe(false);
    // the next open: forced as before (the server's copy is done too)
    Object.assign(rows[0], { status: 'done', checked_out_at: today + 'T11:00:00Z' });
    await page.reload();
    await waitForSb(page);
    await expect.poll(() => open(page)).toBe(true);
    await expect(m.locator('.gate-out')).toHaveText('Log out');
  });

  test('A04: the team\'s promise and an unused code show on the next booking\'s ticket only', async ({ page }) => {
    const D2 = '2099-01-10';
    const rows = [...OLD.slice(0, 2).map((d, i) => ride('o' + i, d, { rating_exp: 4, rating_detail: { form: 'rental', s: { service: 4 }, why: {} } })),
      ride('u1', AHEAD, { status: 'waiting', paid: false, checked_out_at: null }), ride('u2', D2, { status: 'waiting', paid: false, checked_out_at: null })];
    const mine = [{ reply: 'Sorry about the wait.', replied_at: '2026-12-01T10:00:00Z', remedy: 'half', remedy_code: 'CR7K2M9Q', remedy_used_at: null, promise: 'Hold a Road M' },
      { reply: 'Older', replied_at: '2026-11-01T10:00:00Z', remedy: null, remedy_code: null, promise: 'Old promise' }];
    await boot(page, [circuit(AHEAD), circuit(D2)], rows, { 'rpc:customer_care_mine': mine }, false);
    await page.evaluate(`S.view='customer';setCustTab('myrides')`);
    const tk = page.locator('#tab-myrides .rcx-tk');
    await expect(tk).toHaveCount(1);
    await expect(tk).toHaveText(/From our team:\s*Hold a Road M\s*Your code CR7K2M9Q/);
    await expect(page.locator('#tab-myrides .ticket-card').first().locator('.rcx-tk')).toHaveCount(1); // the soonest booking
    // a code used is not shown; the promise stays
    await page.evaluate(`S._rcxMine.rows[0].remedy_used_at='2026-12-02T10:00:00Z';renderMyRides()`);
    await expect(tk).toHaveText(/From our team:\s*Hold a Road M$/);
  });

  test('A07: checked in with a bike, the bike report stands under the status line; done, it goes back down', async ({ page }) => {
    const rows = [ride('q1', today, { status: 'active', checked_out_at: null, checked_in_at: new Date().toISOString(), assigned_bike_id: 'k1', bike_report_at: null })];
    await boot(page, [circuit(today)], rows, { bikes: [{ id: 'k1', name: 'R-3', type: 'Road', status: 'in-use' }] }, false);
    await page.evaluate(`S.view='customer';setCustTab('myrides')`);
    const card = page.locator('#tab-myrides .ticket-card').first();
    await expect(card.locator('.brp-row-live .brp-live')).toHaveText('Problem with the bike');
    await expect(card.locator('.brp-btn')).toHaveCount(1);
    // it sits above the stages and the help button
    expect(await card.evaluate((el) => { const b = el.querySelector('.brp-row-live'), c = el.querySelector('.cu-tk-body'); return !!b && !!c && [...c.children].indexOf(b) < 3; })).toBe(true);
    await page.evaluate(`Object.assign(_qGet('q1'),{status:'done',checkedOutAt:new Date().toISOString()});S._rcxLater=new Set(['q1']);renderMyRides()`);
    await expect(card.locator('.brp-row-live')).toHaveCount(0);
    await expect(card.locator('.brp-btn:not(.brp-live)')).toHaveCount(1);
  });
});

test.describe('@staff:bookings Care: the second-ride offer on the first-timers list', () => {
  test('the WhatsApp of a first-timer is prefilled with care_second: first name, the bike type, the booking link', async ({ page }) => {
    const ksaDay = (ms: number) => new Date(ms + 3 * 3600e3).toISOString().slice(0, 10);
    const old = ksaDay(Date.now() - 20 * 864e5);
    const sess = { id: 'p1', day: 'Sunday', session_date: old, capacity: 40, status: 'open', created_at: 1, location: 'JCC', bike_slots: '{"_time":"18:00 - 20:00","_total":40}' };
    const row = { id: 'h1', session_id: 'p1', session_day: 'Sunday', session_date: old, queue_num: 1, name: 'Omar Spec Rider', phone: '0550000001', customer_id: 'c9',
      type_preference: 'Hybrid', size: 'M', height: 178, status: 'done', paid: true, price: 75, registered_at: '2099-01-01T10:00:00Z' };
    await page.setViewportSize({ width: 1280, height: 900 });
    await stubSupabase(page, { sessions: [sess], bikes: [], queue_entries: [row], customers: [] });
    await unlockStaff(page);
    await page.goto('/');
    await waitForSb(page);
    await page.waitForFunction('getQueue().length>0');
    await page.evaluate(`S.lang='en';setStaffTab('queue');_n6cFtOpen()`);
    const a = page.locator('#confirm-modal .n6c-ft-row a[data-wa-t="care_second"]');
    await expect(a).toHaveCount(1);
    const txt = decodeURIComponent(new URL((await a.getAttribute('href'))!).searchParams.get('text') || '');
    expect(txt).toContain('Hi Omar, thank you for riding with MicroMobility. Book your next ride and we will hold a Hybrid for you.');
    expect(txt).toMatch(/https:\/\/\S+\//);
    // the built-in text in every language the app speaks, each with its fill-ins
    const langs = await page.evaluate(`LANGS_ST.map(l=>l.code).filter(l=>!/\\{first_name\\}[\\s\\S]*\\{type\\}/.test(_tplBuiltIn('care_second',l)))`);
    expect(langs).toEqual([]);
  });
});
