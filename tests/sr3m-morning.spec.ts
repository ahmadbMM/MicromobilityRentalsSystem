import { test, expect, type Page } from '@playwright/test';
import { stubSupabase, unlockStaff, loginCustomer, waitForSb, type Fixtures } from './helpers/supabase';

// The Saturday ride section, round three: the Morning stage (sr3m, 2026-12-13; migration 20261213220000). Self check-in
// for Community members (a button on the ride's ticket, the poster's code, the place and the window decided by
// customer_sat_selfci), Give bike on a self-checked-in row (staff_sat_selfci_give, no second check-in), the group
// suggestion (staff_sat_groups), arrivals by five minutes, the ride kept on the device and the changes waiting to send,
// and the emergency card from the row. Invented riders only; every call is stubbed.

const ksa = (d: Date) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Riyadh', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d).slice(0, 10);
const TODAY = ksa(new Date());
type Row = Record<string, unknown>;
const sess = (id: string, x: Row = {}) => ({
  id, session_date: id.slice(0, 10), day: 'Saturday', status: 'open', capacity: 200, spots: 12, created_at: 1, event_kind: 'community', ride_kind: 'saturday',
  paid_ride: false, needs_approval: true, hide_queue: false, meet_name: 'Corniche gate 4', bike_slots: '{"_time":"06:00 - 06:30"}', ...x,
});
const PEOPLE: [string, string, boolean, string, string][] = [
  ['c1', 'Sara Haddad', true, 'Own', 'int'], ['c2', 'Omar Aziz', false, 'Any', 'beg'], ['c3', 'Lina Farouk', true, 'Any', 'beg'],
  ['c4', 'Yousef Nasser', false, 'Any', ''], ['c5', 'Maha Saleh', true, 'Any', 'beg'],
];
const uuid = (n: number) => `b${String(n).padStart(7, '0')}-0000-4000-8000-000000000001`;
const rows = (sid: string, each: (i: number) => Row = () => ({})) => PEOPLE.map(([cid, name, , ty, g], i) => ({
  id: uuid(i + 1), name, customer_id: cid, phone: '05500000' + String(i + 1).padStart(2, '0'), session_id: sid, session_day: 'Saturday', session_date: sid.slice(0, 10), queue_num: i + 1,
  status: 'waiting', paid: false, price: 0, registered_at: `2099-01-01T10:0${i}:00Z`, approval: 'approved', type_preference: ty, height: 170, ride_group: g || null,
  waiver_version: '2026-10-v3', coming_at: null, checked_in_at: null, checked_in_by: null, ...each(i),
}));
const tags = [{ id: 'tag_saturday', slug: 'saturday', name: 'Community', color: '#0c7a3d', locked: true, auto_grant: false }];
const customers = PEOPLE.map(([id, name]) => ({ id, name, email: id + '@example.test', phone: '0550000000', created_at: '2026-01-01T00:00:00Z' }));
const customer_tags = PEOPLE.filter((p) => p[2]).map(([cid]) => ({ customer_id: cid, tag_id: 'tag_saturday', added_by: 'staff', added_at: 1 }));

async function staff(page: Page, queue: Row[], o: { w?: number; fx?: Fixtures } = {}) {
  await page.setViewportSize({ width: o.w || 390, height: 844 });
  await stubSupabase(page, { sessions: [sess(TODAY)], queue_entries: queue, bikes: [], tags, customers, customer_tags, staff_options: [], saturday_codes: [], saturday_code_rides: [], saturday_settings: [{ link_only: false }],
    'rpc:staff_sat_marks': { ok: true, riders: [] }, 'rpc:staff_sat_records': [],
    'rpc:staff_sat_groups': [{ c: 'c3', n: 6, g: 'beg' }, { c: 'c5', n: 1, g: 'int' }], ...(o.fx || {}) });
  await unlockStaff(page);
  await page.goto('/');
  await waitForSb(page);
  await page.waitForFunction('getQueue().length>0');
  await page.evaluate(`S.staffRole='admin';S._sr2Sub='morning';setStaffTab('satride')`);
  await expect(page.locator('#tab-satride .sr2')).toBeVisible();
}
const row = (page: Page, n: number) => page.locator(`#tab-satride .sr2-row[data-id="${uuid(n)}"]`);
function rpcs(page: Page) {
  const out: { t: string; body: Row }[] = [];
  page.on('request', (r) => { const m = /\/rest\/v1\/rpc\/([a-z_]+)/.exec(r.url()); if (m && r.method() === 'POST') out.push({ t: m[1], body: (r.postDataJSON() || {}) as Row }); });
  return out;
}

test.describe('@staff:satride the Morning stage, round three', () => {
  test('a self-checked-in row reads "give bike", Give bike sends the row\'s two picks, never a second check-in', async ({ page }) => {
    const q = rows(TODAY, (i) => (i === 2 ? { status: 'active', checked_in_at: new Date().toISOString(), checked_in_by: 'self' } : {}));
    await staff(page, q, { fx: { 'rpc:staff_sat_selfci_give': { ok: true, by: 'self · Spec Staff' } } });
    const w = rpcs(page);
    const r3 = row(page, 3);
    await expect(r3.locator('.sr3m-mk')).toHaveText('Checked in by self – give bike');
    await expect(r3).toHaveClass(/sr3m-self/);
    // Morning figures count them
    await expect(page.locator('#tab-satride .sr2-side .sr2-tiles .sr2-f-ok .sr2-fv').first()).toHaveText('1');
    // the picks first
    await r3.locator('.sr3m-give').click();
    await expect(r3).toHaveClass(/\bopen\b/); // the row opens on the two picks
    expect(w.some((x) => x.t === 'staff_sat_selfci_give')).toBe(false);
    await r3.locator('.sr2-c-bike .sr2-opt', { hasText: 'Hybrid' }).click();
    await r3.locator('.sr2-c-grp .sr2-opt').nth(1).click();
    await r3.locator('.sr3m-give').click();
    await expect.poll(() => w.find((x) => x.t === 'staff_sat_selfci_give')?.body).toEqual({ p_booking_id: uuid(3), p_type: 'Hybrid', p_group: 'int' });
    expect(w.some((x) => x.t === 'staff_checkin')).toBe(false);
    await expect(r3.locator('.sr3m-mk')).toHaveCount(0);
    await expect(r3.locator('.sr3m-give')).toHaveCount(0);
  });

  test('the group picker outlines the suggestion from past rides or the booking, and applies nothing', async ({ page }) => {
    await staff(page, rows(TODAY));
    // c5: last rode intermediate, booked beginners -> intermediate outlined, beginners still the pick
    await expect(row(page, 5).locator('.sr2-c-grp .sr3m-sug')).toHaveCount(1);
    await expect(row(page, 5).locator('.sr2-c-grp .sr2-opt').nth(1)).toHaveClass(/sr3m-sug/);
    await expect(row(page, 5).locator('.sr2-c-grp .sr2-opt.active')).toHaveCount(1);
    // c3: six rides, last beginners -> intermediate
    await expect(row(page, 3).locator('.sr2-c-grp .sr2-opt').nth(1)).toHaveClass(/sr3m-sug/);
    // c4: no record, no group booked -> beginners outlined, nothing picked
    await expect(row(page, 4).locator('.sr2-c-grp .sr2-opt').first()).toHaveClass(/sr3m-sug/);
    await expect(row(page, 4).locator('.sr2-c-grp .sr2-opt.active')).toHaveCount(0);
    await expect(row(page, 4).locator('.sr2-c-grp .sr3m-sug')).toHaveAttribute('aria-label', /Suggested/);
    // c2: booked beginners, no record -> the pick already, nothing outlined
    await expect(row(page, 2).locator('.sr2-c-grp .sr3m-sug')).toHaveCount(0);
  });

  test('arrivals by five minutes, the ride kept on the device, the changes waiting to send', async ({ page }) => {
    const q = rows(TODAY, (i) => (i < 2 ? { status: 'active', checked_in_at: `${TODAY}T03:0${i * 6}:00+00:00`.replace('+00:00', 'Z') } : {}));
    await staff(page, q, { w: 1440 });
    const arr = page.locator('#tab-satride .sr3m-card-arr .sr3m-arr');
    await expect(arr).toBeVisible();
    await expect(arr.locator('.sr3m-b')).toHaveCount(6); // 06:00 to 06:30
    await expect(arr).toHaveAttribute('aria-label', /: 6 AM 1, 6:05 AM 1, 6:10 AM 0/);
    // kept on the device
    const kept = await page.evaluate(`JSON.parse(localStorage.getItem('cq_sr3m_copy')||'[]')`) as { sid: string; q: Row[] }[];
    expect(kept[0].sid).toBe(TODAY);
    expect(kept[0].q.length).toBe(5);
    // no data on the device but the copy: the Morning stage draws from it
    await page.evaluate(`S.queue=[];S.sessions=[];S.dataLoaded=false;S._netDown=true;renderSatRide()`);
    await expect(page.locator('#tab-satride .sr2-row')).toHaveCount(5);
    // a change waiting in the desk outbox is counted
    await page.evaluate(`_DQ.push({bid:'${uuid(4)}',kind:'checkin'});renderSatRide()`);
    await expect(page.locator('#tab-satride .sr3m-send')).toHaveText(/1 waiting to send/);
    await page.evaluate(`_DQ.length=0;S._netDown=false`);
  });

  test('the emergency card is one tap from the opened row, and never for a first-names-only account', async ({ page }) => {
    await staff(page, rows(TODAY));
    await row(page, 2).locator('.sr2-nm').click();
    await row(page, 2).locator('.sr3m-em').click();
    await expect(page.locator('#confirm-modal #run-em-title')).toHaveText('Emergency contact');
    await page.evaluate(`closeConfirm();S._piiMin=true;renderSatRide()`);
    await row(page, 2).locator('.sr2-nm').click();
    await expect(row(page, 2).locator('.sr3m-em')).toHaveCount(0);
    const items = await page.evaluate(`(_sr2Menu(_qGet('${uuid(2)}')),(S._rowMenus['${uuid(2)}']||[]).map(x=>String(x.run||'')))`) as string[];
    expect(items.some((r) => r.startsWith('_runEmShow('))).toBe(false);
    await page.evaluate(`S._piiMin=false`);
  });

  test('admins set the window and the point, and print the poster', async ({ page }) => {
    await staff(page, rows(TODAY), { w: 1440, fx: { 'rpc:staff_sat_selfci_cfg': { code: 'MM-SAT-AB12CD34', f: '05:30', t: '06:45', lat: null, lng: null, r: 300 }, 'rpc:staff_sat_selfci_set': { ok: true } } });
    const w = rpcs(page);
    await page.evaluate(`_sr3mCfgOpen()`);
    const pop = page.locator('#confirm-modal .sr3m-pop');
    await expect(pop.locator('#sr3m-f')).toHaveValue('05:30');
    await pop.locator('#sr3m-lat').fill('21.5');
    await pop.locator('.sr3m-save').click();
    await expect(pop.locator('[role="alert"]')).toContainText('Check the times');
    await pop.locator('#sr3m-lng').fill('39.17');
    await pop.locator('.sr3m-save').click();
    await expect.poll(() => w.find((x) => x.t === 'staff_sat_selfci_set')?.body).toEqual({ p_from: '05:30', p_to: '06:45', p_lat: 21.5, p_lng: 39.17, p_radius: 300 });
    await expect(pop).toHaveCount(0);
    // the poster's link
    expect(await page.evaluate(`_sr3mPosterUrl('MM-SAT-AB12CD34')`)).toBe('https://micromobility.sa/ride/check-in?satci=MM-SAT-AB12CD34');
    expect(await page.evaluate(`_sr3mCode(_sr3mPosterUrl('MM-SAT-AB12CD34'))`)).toBe('MM-SAT-AB12CD34'); // the ticket's scanner reads it
    expect(await page.evaluate(`_sr3mCode('https://x.test/my-bookings?satci=MM-SAT-AB12CD34')`)).toBe('MM-SAT-AB12CD34');
  });
});

test.describe('@customer:bookings self check-in on the Saturday ride ticket', () => {
  const at = `${TODAY}T05:45:00+03:00`;
  async function rider(page: Page, member: boolean, win: Row, mine: Row = {}) {
    const r = [{ ...rows(TODAY)[0], customer_id: 'c1', ...mine }];
    await page.clock.setFixedTime(new Date(at));
    await stubSupabase(page, { sessions: [sess(TODAY)], customers: [], queue_entries: r, bikes: [], 'rpc:my_bookings': r, 'rpc:community_member': member, 'rpc:sat_selfci_window': win,
      'rpc:customer_sat_selfci': { ok: false, error: 'far' } });
    await loginCustomer(page, { id: 'c1', name: 'Sara Haddad', gender: 'female' });
    await page.goto('/');
    await waitForSb(page);
    await page.evaluate(`setCustTab('myrides')`);
    await expect(page.locator('#tab-myrides .ticket-card').first()).toBeVisible();
  }
  const btn = (page: Page) => page.locator('#tab-myrides .sr3m-ci');
  test('a member in the window sees Check in; a non-member, or outside the window, does not', async ({ page }) => {
    await rider(page, true, { f: '05:30', t: '06:45', on: true });
    await expect(btn(page)).toHaveText('Check in');
    await page.clock.setFixedTime(new Date(`${TODAY}T07:00:00+03:00`));
    await page.evaluate(`renderMyRides()`);
    await expect(btn(page)).toHaveCount(0);
  });
  test('no meeting point set: no button', async ({ page }) => {
    await rider(page, true, { f: '05:30', t: '06:45', on: false });
    await page.waitForTimeout(300);
    await expect(btn(page)).toHaveCount(0);
  });
  test('a non-member never sees it', async ({ page }) => {
    await rider(page, false, { f: '05:30', t: '06:45', on: true });
    await page.waitForTimeout(300);
    await expect(btn(page)).toHaveCount(0);
  });
  test('Check in offers the location or the scan; either one alone is sent, and a way that fails offers both again', async ({ page, context }) => {
    await context.grantPermissions(['geolocation']);
    await context.setGeolocation({ latitude: 21.5, longitude: 39.17, accuracy: 10 });
    await rider(page, true, { f: '05:30', t: '06:45', on: true, pt: true });
    const w = rpcs(page);
    await btn(page).click();
    const pop = page.locator('#confirm-modal .sr3m-sc');
    await expect(pop.locator('#sr3m-sc-t')).toHaveText('Check in');
    await expect(pop.locator('.sr3m-loc')).toHaveText('Use my location');
    await expect(pop.locator('.sr3m-scan')).toHaveText('Scan the QR code');
    await expect(pop.locator('#sr3m-cam')).toHaveCount(0); // no camera until it is asked for
    // the location alone: no code goes with it
    await pop.locator('.sr3m-loc').click();
    await expect.poll(() => w.find((x) => x.t === 'customer_sat_selfci')?.body).toMatchObject({ p_id: 'c1', p_booking: uuid(1), p_code: null, p_lat: 21.5, p_lng: 39.17 });
    await expect(page.locator('#sr3m-msg')).toHaveText('You’re not at the meeting point yet. Please head to the staff.');
    await expect(pop.locator('.sr3m-loc')).toBeVisible(); // both ways again
    // the scan: no camera in the test browser, so it says so and offers both again; the code is then fed as a scan would
    await page.evaluate(`navigator.mediaDevices&&(navigator.mediaDevices.getUserMedia=()=>Promise.reject(new Error('no')))`);
    await pop.locator('.sr3m-scan').click();
    await expect(page.locator('#sr3m-msg')).toHaveText('The camera could not open. Please head to the staff.');
    await expect(pop.locator('.sr3m-scan')).toBeVisible();
    w.length = 0;
    await page.evaluate(`_sr3mGo('MM-SAT-AB12CD34')`);
    await expect.poll(() => w.find((x) => x.t === 'customer_sat_selfci')?.body).toMatchObject({ p_booking: uuid(1), p_code: 'MM-SAT-AB12CD34', p_lat: null, p_lng: null });
  });
  test('no meeting point set (pt false): the scan is the only way offered', async ({ page }) => {
    await rider(page, true, { f: '05:30', t: '06:45', on: true, pt: false });
    await btn(page).click();
    await expect(page.locator('#confirm-modal .sr3m-scan')).toBeVisible();
    await expect(page.locator('#confirm-modal .sr3m-loc')).toHaveCount(0);
  });
  test('the location way checks the member in', async ({ page, context }) => {
    await context.grantPermissions(['geolocation']);
    await context.setGeolocation({ latitude: 21.5, longitude: 39.17, accuracy: 10 });
    await rider(page, true, { f: '05:30', t: '06:45', on: true, pt: true });
    await page.route('**/rest/v1/rpc/customer_sat_selfci', (r) => r.fulfill({ json: { ok: true, at: new Date().toISOString() } }));
    await btn(page).click();
    await page.locator('#confirm-modal .sr3m-loc').click();
    await expect(page.locator('#sr3m-msg')).toHaveText('You’re checked in. Please head to the staff.');
    await expect(btn(page)).toHaveCount(0);
  });
});

// The posters' links, opened by the phone's own camera (2026-12-15): /my-bookings?satci=<code> and ?rate=saturday.
test.describe('@customer:bookings the Saturday posters\' links', () => {
  async function open(page: Page, q: string, o: { member?: boolean; mine?: Row; out?: boolean; none?: boolean } = {}) {
    const r = o.none ? [] : [{ ...rows(TODAY)[2], customer_id: 'c1', name: 'Sara Haddad', ...o.mine }];
    await page.clock.setFixedTime(new Date(`${TODAY}T05:45:00+03:00`));
    await stubSupabase(page, { sessions: [sess(TODAY)], customers: [], queue_entries: r, bikes: [], 'rpc:my_bookings': r, 'rpc:community_member': o.member !== false,
      'rpc:sat_selfci_window': { f: '05:30', t: '06:45', on: true }, 'rpc:customer_sat_selfci': { ok: true, at: new Date().toISOString() }, 'rpc:customer_booking_update': true });
    if (!o.out) await loginCustomer(page, { id: 'c1', name: 'Sara Haddad', gender: 'female' });
    const w = rpcs(page);
    await page.goto('/my-bookings?' + q);
    await waitForSb(page);
    return w;
  }
  const CI = 'satci=MM-SAT-AB12CD34';
  const msg = (page: Page) => page.locator('#confirm-modal #sr3m-msg');
  test('a member is checked in by the code alone (no position asked), and the code leaves the address', async ({ page }) => {
    const w = await open(page, CI);
    await expect(msg(page)).toHaveText('You’re checked in. Please head to the staff.');
    expect(w.find((x) => x.t === 'customer_sat_selfci')?.body).toMatchObject({ p_id: 'c1', p_booking: uuid(3), p_code: 'MM-SAT-AB12CD34', p_lat: null, p_lng: null });
    expect(page.url()).not.toContain('satci');
  });
  test('a non-member is sent to the staff and nothing is checked in', async ({ page }) => {
    const w = await open(page, CI, { member: false });
    await expect(msg(page)).toHaveText('Please head to the staff to get checked in.');
    expect(w.some((x) => x.t === 'customer_sat_selfci')).toBe(false);
  });
  test('signed out: members sign in, everyone else goes to the staff', async ({ page }) => {
    await open(page, CI, { out: true });
    await expect(msg(page)).toContainText('Not a member? Please head to the staff');
    await expect(page.locator('#sr3m-acts button')).toHaveText('Sign in');
    if (process.env.SHOT_DIR) await page.screenshot({ path: process.env.SHOT_DIR + '/out.png' });
    await page.locator('#sr3m-acts button').click();
    await expect(page.locator('#auth-modal .auth-backdrop')).toBeVisible();
  });
  test('a place still waiting for approval, and no booking today, each say so', async ({ page }) => {
    const w = await open(page, CI, { mine: { approval: 'pending' } });
    await expect(msg(page)).toHaveText('Your place isn’t approved yet. Please head to the staff.', { timeout: 15000 });
    await open(page, CI, { none: true });
    await expect(msg(page)).toHaveText('You have no booking for a Saturday ride today. Please head to the staff.', { timeout: 15000 });
    await open(page, CI, { mine: { approval: 'rejected' } });
    await expect(msg(page)).toHaveText('We couldn’t check you in here. Please head to the staff.', { timeout: 15000 });
    expect(w.some((x) => x.t === 'customer_sat_selfci')).toBe(false);
  });
  test('a lost connection offers Try again, which sends the same code', async ({ page }) => {
    const sent: Row[] = [];
    await open(page, 'none=1');
    await page.route('**/rest/v1/rpc/customer_sat_selfci', (r) => { sent.push(r.request().postDataJSON() as Row); return sent.length === 1 ? r.abort() : r.fulfill({ json: { ok: true, at: new Date().toISOString() } }); });
    await page.goto('/my-bookings?' + CI);
    await expect(msg(page)).toHaveText('No connection. Check your internet and try again.');
    await page.locator('#sr3m-acts button', { hasText: 'Try again' }).click();
    await expect(msg(page)).toHaveText('You’re checked in. Please head to the staff.');
    expect(sent.map((x) => x.p_code)).toEqual(['MM-SAT-AB12CD34', 'MM-SAT-AB12CD34']);
  });
  test('the rating opens while the ride is still on, bike question included, and is asked once', async ({ page }) => {
    const w = await open(page, 'rate=saturday', { mine: { status: 'active' } });
    const box = page.locator('#rate-modal .rg-box');
    await expect(box).toBeVisible();
    await expect(page.locator('#rgq-ride_bike')).toBeVisible();
    for (let i = 0; i < 12; i++) { // every question, the ones a score opens too
      const k = await page.evaluate(`(_rgKeys(S._rg).find(k=>!S._rg.s[k])||'')`) as string;
      if (!k) break;
      await page.locator(`#rgq-${k} .rg-b[data-v="9"]`).click(); // 8 is low on the Saturday ride and asks why
    }
    await box.locator('button[type="submit"]').click();
    await expect.poll(() => w.filter((x) => x.t === 'customer_booking_update').map((x) => (x.body.p_patch as Row).rating_detail).find(Boolean)).toMatchObject({ form: 'social' });
    await page.waitForFunction(`!!_qGet('${uuid(3)}').ratingDetail`); // the save has come back
    await page.evaluate(`S._rg=null;renderRateModal();_satLink('rate','')`);
    await expect(msg(page)).toHaveText('You’ve already rated this ride. Thank you.');
    await expect(box).toHaveCount(0);
  });
  // The restaurant apart from the ride (2026-12-15): asked from 10:30 on, or the session's own time.
  const RODE = { ride: 10, ride_bike: 9, overall: 10 };
  const part = (page: Page) => page.evaluate(`S._rg&&(S._rg.part+'|'+_rgKeys(S._rg).join())`);
  const at = (page: Page, hm: string) => page.clock.setFixedTime(new Date(`${TODAY}T${hm}:00+03:00`));
  test('before 10:30 the rating asks about the ride alone; a rider who rated it is asked about the restaurant from 10:30', async ({ page }) => {
    const w = await open(page, 'rate=saturday', { mine: { status: 'active' } });
    await expect(page.locator('#rate-title')).toHaveText('How was your ride?');
    expect(await part(page)).toBe('ride|ride,ride_bike,overall');
    await expect(page.locator('#rgq-breakfast')).toHaveCount(0);
    await page.evaluate(`S._rg=null;renderRateModal();_qGet('${uuid(3)}').ratingDetail={form:'social',s:${JSON.stringify(RODE)},why:{}}`);
    await page.evaluate('window.__noRateGate=false');
    await at(page, '10:29');
    expect(await page.evaluate('_pendingRatingId()')).toBeNull();
    await at(page, '10:30');
    await page.evaluate('_forceRatingPrompt()');
    await expect(page.locator('#rate-title')).toHaveText('How was the restaurant?');
    expect(await part(page)).toBe('bf|breakfast');
    await expect(page.locator('#rate-note')).toHaveCount(0);
    if (process.env.SHOT_DIR) await page.screenshot({ path: process.env.SHOT_DIR + '/bf.png' });
    await page.locator('#rgq-breakfast .rg-b[data-v="9"]').click();
    await page.locator('#rate-modal button[type="submit"]').click();
    // the ride's answers stay beside it, and the headline scores are not sent again
    await expect.poll(() => w.filter((x) => x.t === 'customer_booking_update').map((x) => x.body.p_patch)).toEqual([{ rating_detail: { form: 'social', s: { ...RODE, breakfast: 9 }, why: {} } }]);
    await expect(page.locator('#rate-modal .rg-box')).toHaveCount(0);
    expect(await page.evaluate('_pendingRatingId()')).toBeNull();
  });
  test('a rider who has not rated the ride by then gets the whole rating, as before', async ({ page }) => {
    await open(page, 'rate=saturday', { mine: { status: 'active' } });
    await expect(page.locator('#rate-title')).toBeVisible();
    await at(page, '10:31');
    await page.evaluate(`openRateModal('${uuid(3)}')`);
    expect(await part(page)).toBe('|ride,ride_bike,breakfast,overall');
    await expect(page.locator('#rate-title')).toHaveText('How was your ride?');
  });
  test("the session's own time is the one that counts, and not staying for breakfast answers it", async ({ page }) => {
    const w = await open(page, 'rate=saturday', { mine: { status: 'done' } });
    await expect(page.locator('#rate-title')).toBeVisible();
    await page.evaluate(`S._rg=null;renderRateModal();{const s=S.sessions.find(x=>x.id==='${TODAY}');s.bike_slots='{"_time":"06:00 - 06:30","_bfr":"11:15"}';}_qGet('${uuid(3)}').ratingDetail={form:'social',s:${JSON.stringify(RODE)},why:{}}`);
    await page.evaluate('window.__noRateGate=false');
    await at(page, '11:00');
    expect(await page.evaluate('_pendingRatingId()')).toBeNull();
    await at(page, '11:15');
    expect(await page.evaluate('_pendingRatingId()')).toBe(uuid(3));
    await page.evaluate(`openRateModal('${uuid(3)}')`);
    await page.locator('#rate-modal .rg-skip').click();
    await page.locator('#rate-modal button[type="submit"]').click();
    await expect.poll(() => w.find((x) => x.t === 'customer_booking_update')?.body.p_patch).toMatchObject({ rating_detail: { skip_bf: true, s: RODE } });
    await expect.poll(() => page.evaluate('_pendingRatingId()')).toBeNull();
  });
  test('no Saturday ride on the account: the rating says so', async ({ page }) => {
    await open(page, 'rate=saturday', { none: true });
    await expect(msg(page)).toContainText('no Saturday ride to rate', { timeout: 15000 });
  });
});
