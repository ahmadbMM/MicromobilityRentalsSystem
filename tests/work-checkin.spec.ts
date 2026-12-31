import { test, expect, type Page, type Route } from '@playwright/test';
import { stubSupabase, unlockStaff, waitForSb } from './helpers/supabase';

// Work check-in (the user, 2026-12-24; migration 20261224230000): the people on Team > Part-timers (part-timers and JCC
// volunteers, nobody else) check themselves in and out where they work. The server measures the distance and counts the
// hours (every started hour a full one); the page asks the device's position once, says what the server answered, and
// shows the minutes as they will be counted. Admins see who is in, close a check-out nobody made with the time the
// person left, set each place's point and radius and each part-timer's usual kind of work.

const ME = '11111111-1111-1111-1111-111111111111';
const PT = '22222222-2222-2222-2222-222222222222';
const VOL = '33333333-3333-3333-3333-333333333333';
const HEAD = { 'access-control-allow-origin': '*', 'content-type': 'application/json' };
const JCC = { latitude: 21.5433, longitude: 39.1728, accuracy: 12 };
// a whole minute, n minutes ago (the server keeps whole minutes)
const ago = (min: number) => new Date(Math.floor(Date.now() / 60000) * 60000 - min * 60000).toISOString();
const ksaLocal = (iso: string) => new Date(Date.parse(iso) + 3 * 3600e3).toISOString().slice(0, 16);
const ksaHm = (iso: string) => new Date(Date.parse(iso) + 3 * 3600e3).toISOString().slice(11, 16);

type Me = { listed: boolean; cat?: string; now?: string; undo_s?: number; max_h?: number; place?: unknown; open?: unknown; rows?: unknown[] };
const listed = (x: Partial<Me> = {}): Me => ({ listed: true, cat: 'part_timer', undo_s: 600, max_h: 12, place: { name: 'JCC', on: true, r: 300 }, open: null, rows: [], ...x });

async function boot(page: Page, x: Record<string, unknown> = {}, path = '/') {
  await stubSupabase(page, { 'rpc:staff_operator_list': [], 'rpc:staff_team_list': [], ...x });
  await unlockStaff(page);
  await page.goto(path);
  await waitForSb(page);
}
/** staff_clock_me answers the state the test holds; the three writes are counted and answered as the test says. */
async function clock(page: Page, st: { me: Me; in?: (b: Record<string, unknown>) => unknown; out?: (b: Record<string, unknown>) => unknown; undo?: () => unknown }) {
  const sent: { fn: string; body: Record<string, unknown> }[] = [];
  const answer = (r: Route, body: unknown) => r.fulfill({ status: 200, headers: HEAD, body: JSON.stringify(body) });
  await page.route('**/rest/v1/rpc/staff_clock_me', (r) => answer(r, { ...st.me, now: new Date().toISOString() }));
  for (const fn of ['in', 'out', 'undo'] as const) {
    await page.route(`**/rest/v1/rpc/staff_clock_${fn}`, (r) => {
      let body: Record<string, unknown> = {};
      try { body = r.request().postDataJSON() || {}; } catch { /* no body */ }
      sent.push({ fn, body });
      const f = st[fn] as ((b: Record<string, unknown>) => unknown) | undefined;
      return answer(r, f ? f(body) : { ok: false, error: 'none' });
    });
  }
  return sent;
}
const signIn = (page: Page, uid = 'u-pt') => page.evaluate(`setStaffRole('frontdesk');S._staffAuthed=true;S._axhHi=null;_accessSet({role:'frontdesk'},${JSON.stringify(uid)})`);

test.describe('@staff:team work check-in: the person', () => {
  test.use({ geolocation: JCC, permissions: ['geolocation'] });

  test('an account that is not on Team > Part-timers has no button', async ({ page }) => {
    await boot(page);
    await clock(page, { me: { listed: false } });
    await signIn(page);
    await page.waitForFunction('S._pck&&S._pck.listed===false');
    await expect(page.locator('#pck-btn')).toHaveCount(0);
  });

  // The suite's stubs bring every part before the sign-in; a real device gets Settings' part after its first screen, and
  // the state's read was in that part: the button never showed (the user, 2026-12-27: "it doesn't show").
  test('the button shows on a device that has not fetched the Settings part yet', async ({ page }) => {
    await stubSupabase(page, { 'rpc:staff_operator_list': [], 'rpc:staff_team_list': [] });
    await page.addInitScript(() => { (window as unknown as { __staffPartsNow?: boolean }).__staffPartsNow = false; });
    await page.route('**/staff-parts/settings.js*', (r) => r.abort());
    await unlockStaff(page);
    await clock(page, { me: listed() });
    await page.goto('/');
    await waitForSb(page);
    await signIn(page);
    await expect(page.locator('#pck-btn')).toHaveText('Check in');
  });

  // the user, 2026-12-30: the points as a bar to the next discount, for part-timers and volunteers (20261230233000)
  test('the pop-up shows the work points, and the way to link a rider account while there is none', async ({ page }) => {
    await boot(page);
    const wp = { points: 3, linked: false, levels: [{ points: 5, pct: 50 }, { points: 10, pct: 100 }] };
    const st = { me: { ...listed(), wp } as Me & { wp: unknown } };
    await clock(page, st);
    await signIn(page);
    await page.locator('#pck-btn').click();
    const box = page.locator('.pck-wp');
    await expect(box).toContainText('Points: 3/5');
    await expect(box).toContainText('50% off a bike');
    await expect(box.locator('progress')).toHaveJSProperty('position', 0.6);
    await box.locator('#pck-link').click();
    await expect(page.locator('.pck-box')).toHaveCount(0);
    await expect(page.locator('#tab-settings .jv-my')).toBeVisible();
    st.me = { ...listed(), wp: { ...wp, points: 6, linked: true } } as Me & { wp: unknown };
    await page.locator('#pck-btn').click();
    await expect(box).toContainText('Points: 6/10');
    await expect(box.locator('#pck-link')).toHaveCount(0);
    st.me = { ...listed(), wp: null } as Me & { wp: unknown }; // the rule switched off
    await page.evaluate('_pckBoot(null,true)');
    await expect(box).toHaveCount(0);
  });

  test('check in by location, the minutes as they will count, check out: the hours counted are said', async ({ page }) => {
    await boot(page);
    const st = { me: listed() } as { me: Me };
    const inAt = ago(255);
    const sent = await clock(page, {
      get me() { return st.me; },
      in: () => { st.me = listed({ open: { id: 7, in: inAt, from: inAt, place: 'JCC' } }); return { ok: true, id: 7, in: inAt, from: inAt, place: 'JCC' }; },
      out: () => { const i = inAt, o = ago(0); st.me = listed({ rows: [{ id: 7, in: i, out: o, h: 5, by: 'self', place: 'JCC' }] }); return { ok: true, id: 7, in: i, out: o, h: 5, sid: null, pending: false, nokind: false }; },
    });
    await signIn(page);
    const btn = page.locator('#pck-btn');
    await expect(btn).toBeVisible();
    await expect(btn).toHaveText('Check in');
    await btn.click();
    const box = page.locator('#pck-modal [role="dialog"]');
    await expect(box).toContainText('Work check-in');
    await expect(box).toContainText('JCC');
    await box.locator('#pck-go').click();
    await expect.poll(() => sent.filter((x) => x.fn === 'in').length).toBe(1);
    // the device's position goes to the server as read: the server measures the distance
    expect(sent[0].body).toMatchObject({ p_lat: JCC.latitude, p_lng: JCC.longitude, p_acc: JCC.accuracy });
    await expect(box).toContainText(`Checked in at ${ksaHm(inAt)}`);
    // 4 hours 15 minutes count as 5 hours
    await expect(box.locator('#pck-count')).toHaveText(/^4 h 1[56] min so far, counts as 5 h$/);
    await expect(btn).toHaveText('Check out');
    await expect(btn).toHaveClass(/\bon\b/);
    await expect(box.locator('#pck-undo')).toHaveCount(0); // a check-in older than the server's undo minutes
    await box.locator('#pck-go').click();
    await expect.poll(() => sent.filter((x) => x.fn === 'out').length).toBe(1);
    await expect(box.locator('#pck-msg')).toHaveText('Checked out. 5 h counted.');
    await expect(box.locator('.pck-rows li')).toHaveCount(1);
    await expect(box.locator('.pck-rows li b')).toHaveText('5 h');
    // a stretch belongs to the month it began in: in the first hours of a month this one is last month's (2027-01-01)
    await expect(box).toContainText(ksaLocal(inAt).slice(0, 7) === ksaLocal(ago(0)).slice(0, 7) ? 'This month: 5 h' : 'This month: 0 h');
    await expect(btn).toHaveText('Check in');
    // Escape closes it (the backdrop's own click)
    await page.keyboard.press('Escape');
    await expect(page.locator('#pck-modal [role="dialog"]')).toHaveCount(0);
  });

  test('the count on the page is the server\'s rule: whole minutes, every started hour a full one', async ({ page }) => {
    await boot(page);
    await clock(page, { me: listed() });
    await signIn(page);
    await page.locator('#pck-btn').click();
    await expect(page.locator('#pck-modal #pck-go')).toBeVisible();
    const r = await page.evaluate(`(()=>{const n=Date.parse('2026-12-24T18:00:00Z'),o=m=>({in:new Date(n-m*60000).toISOString(),from:new Date(n-m*60000).toISOString()});
      return[_pckCount(o(255),n),_pckCount(o(240),n),_pckCount(o(241),n),_pckCount(o(1),n),_pckCount(o(0),n),
        _pckCount({in:new Date(n-600000).toISOString(),from:new Date(n+1800000).toISOString()},n)];})()`);
    expect(r).toEqual(['4 h 15 min so far, counts as 5 h', '4 h so far, counts as 4 h', '4 h 1 min so far, counts as 5 h',
      '1 min so far, counts as 1 h', '0 min so far, counts as 0 h', 'Counting from 21:30: the time before it is already counted']);
  });

  test('too far from the place: the distance is said and nothing is checked in', async ({ page }) => {
    await boot(page);
    const sent = await clock(page, { me: listed(), in: () => ({ ok: false, error: 'far', d: 1138, r: 300, place: 'JCC' }) });
    await signIn(page);
    await page.locator('#pck-btn').click();
    await page.locator('#pck-modal #pck-go').click();
    await expect(page.locator('#pck-err')).toHaveText('You are about 1.1 km from JCC. Come within 300 m of it and try again.');
    expect(sent.filter((x) => x.fn === 'in')).toHaveLength(1);
    await expect(page.locator('#pck-btn')).toHaveText('Check in');
    await expect(page.locator('#pck-modal #pck-go')).toBeEnabled();
    await expect(page.locator('#pck-hint')).toHaveCount(0); // the hint is for a check-out
  });

  test('a check-out away from the place is refused, and someone who has left is told an admin can close it', async ({ page }) => {
    await boot(page);
    const sent = await clock(page, { me: listed({ open: { id: 9, in: ago(190), from: ago(190), place: 'JCC' } }), out: () => ({ ok: false, error: 'far', d: 8420, r: 300, place: 'JCC' }) });
    await signIn(page);
    await page.locator('#pck-btn').click();
    await page.locator('#pck-modal #pck-go').click();
    await expect(page.locator('#pck-err')).toHaveText('You are about 8.4 km from JCC. Come within 300 m of it and try again.');
    await expect(page.locator('#pck-hint')).toHaveText('Already left? An admin can enter the time you left.');
    expect(sent.filter((x) => x.fn === 'out')).toHaveLength(1);
    await expect(page.locator('#pck-btn')).toHaveText('Check out'); // still checked in
  });

  test('an account that may open a section but not change it still checks in: the check-in is its own', async ({ page }) => {
    await boot(page);
    const inAt = ago(0);
    const st = { me: listed() } as { me: Me };
    const sent = await clock(page, { get me() { return st.me; }, in: () => { st.me = listed({ open: { id: 7, in: inAt, from: inAt, place: 'JCC' } }); return { ok: true, id: 7, in: inAt, from: inAt, place: 'JCC' }; } });
    await page.evaluate(`setStaffRole('frontdesk');S._staffAuthed=true;S._axhHi=null;_accessSet({role:'frontdesk',modules_view:['queue'],modules_edit:[]},'u-ro')`);
    await page.locator('#pck-btn').click();
    await page.locator('#pck-modal #pck-go').click();
    await expect.poll(() => sent.filter((x) => x.fn === 'in').length).toBe(1);
    // the read-only guard let it through: the page says the check-in, and the bar's button turned
    await expect(page.locator('#pck-modal [role="dialog"]')).toContainText(`Checked in at ${ksaHm(inAt)}`);
    expect(await page.evaluate(`['staff_clock_me','staff_clock_in','staff_clock_out','staff_clock_undo'].every(_roOkRpc)`)).toBe(true);
  });

  test('a mistaken tap is undone in its first minutes', async ({ page }) => {
    await boot(page);
    const st = { me: listed({ open: { id: 9, in: ago(2), from: ago(2), place: 'JCC' } }) };
    const sent = await clock(page, { get me() { return st.me; }, undo: () => { st.me = listed(); return { ok: true }; } });
    await signIn(page);
    await expect(page.locator('#pck-btn')).toHaveText('Check out');
    await page.locator('#pck-btn').click();
    await page.locator('#pck-modal #pck-undo').click();
    await expect.poll(() => sent.filter((x) => x.fn === 'undo').length).toBe(1);
    await expect(page.locator('#pck-modal #pck-go')).toHaveText('Check in');
    await expect(page.locator('#pck-btn')).toHaveText('Check in');
  });

  test('a place with no location takes no check-in, and says who sets it', async ({ page }) => {
    await boot(page);
    await clock(page, { me: listed({ place: { name: 'JCC', on: false, r: 300 } }) });
    await signIn(page);
    await page.locator('#pck-btn').click();
    await expect(page.locator('#pck-note')).toHaveText('JCC has no location yet. Ask an admin to set it.');
    await expect(page.locator('#pck-modal #pck-go')).toHaveCount(0);
  });

  test('a check-out nobody made is listed as not checked out, and a new check-in is offered', async ({ page }) => {
    await boot(page);
    await clock(page, { me: listed({ rows: [{ id: 3, in: ago(20 * 60), out: null, h: null, by: null, place: 'JCC' }] }) });
    await signIn(page);
    await page.locator('#pck-btn').click();
    await expect(page.locator('#pck-modal .pck-rows li em')).toHaveText('Not checked out');
    await expect(page.locator('#pck-modal #pck-go')).toHaveText('Check in');
  });

  test('the locked page of an account outside its access hours carries the button, and the pop-up opens over it', async ({ page }) => {
    await boot(page, { 'rpc:staff_team_access_hours': [] });
    await clock(page, { me: listed() });
    // a schedule shut right now: one hour on the day three days from today (KSA)
    await page.evaluate(`(()=>{const d=(new Date(Date.now()+3*3600e3).getUTCDay()+3)%7;setStaffRole('frontdesk');S._staffAuthed=true;S._axhHi=null;_accessSet({role:'frontdesk',access_hours:{all:{[d]:[['10:00','11:00']]}}},'u-lock');})()`);
    const lock = page.locator('#axh-lock');
    await expect(lock).toBeVisible();
    // the lock is a page over the page (a merge marker left in styles.css had cost it its whole rule)
    expect(await lock.evaluate((e) => getComputedStyle(e).position)).toBe('fixed');
    await expect(lock.locator('.pck-btn')).toHaveText('Check in');
    await lock.locator('.pck-btn').click();
    const go = page.locator('#pck-modal #pck-go');
    await expect(go).toBeVisible();
    // on top of the lock: the button under the pointer is the pop-up's own
    // (asked until it holds: the pop-up draws again when the account's state answers)
    await expect.poll(() => page.evaluate(() => { const e = document.querySelector('#pck-modal #pck-go'); if (!e) return ''; const b = e.getBoundingClientRect(); return document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2)?.id || ''; })).toBe('pck-go');
  });
});

test.describe('@staff:team work check-in: location refused', () => {
  test('a device that blocks location is told to allow it; nothing is sent', async ({ page }) => {
    await boot(page);
    const sent = await clock(page, { me: listed() });
    await signIn(page);
    await page.locator('#pck-btn').click();
    await page.locator('#pck-modal #pck-go').click();
    await expect(page.locator('#pck-err')).toHaveText(/Location is blocked for this site|Your location could not be read/);
    expect(sent.filter((x) => x.fn === 'in')).toHaveLength(0);
  });
});

test.describe('@staff:team work check-in: the admins', () => {
  const people = [
    { user_id: PT, name: 'Pat Timer', active: true, category: 'part_timer', place_id: 1, kind_id: null },
    { user_id: VOL, name: 'Vera Volunteer', active: true, category: 'volunteer', place_id: 1, kind_id: null }];
  const accts = [{ user_id: ME, email: 'o@x.com', display_name: 'Owner', role: 'admin' }, { user_id: PT, email: 'pat@x.com', role: 'frontdesk' }, { user_id: VOL, email: 'vera@x.com', role: 'frontdesk' }];
  const base = (x: Record<string, unknown> = {}) => ({
    part_timers: people, part_timer_places: [{ id: 1, name: 'JCC', active: true, lat: null, lng: null, radius_m: 300 }],
    part_timer_kinds: [{ id: 1, name: 'Welcome', rate: 25, active: true }, { id: 2, name: 'Bikes', rate: 30, active: true }],
    part_timer_shifts: [], part_timer_payouts: [], part_timer_clock: [], 'rpc:staff_crew_links': [], 'rpc:staff_part_timer_accounts': accts, ...x });

  test('Check-ins: who is in now, a check-out nobody made closed with the time they left, the latest stretches', async ({ page }) => {
    const staleIn = ago(20 * 60);
    const nowIn = ago(95);
    await boot(page, base({
      part_timer_places: [{ id: 1, name: 'JCC', active: true, lat: 21.5433, lng: 39.1728, radius_m: 300 }],
      part_timer_shifts: [{ id: 51, part_timer_id: PT, work_date: ksaLocal(ago(0)).slice(0, 10), /* the pay log opens on this month */ session_id: null, kind_id: 2, hours: 5, rate: 30, amount: 150, note: '19:02 - 23:10', payout_id: null }],
      part_timer_clock: [
        { id: 1, part_timer_id: PT, category: 'part_timer', place_name: 'JCC', in_at: nowIn, count_from: nowIn, out_at: null, out_by: null, hours: null, session_id: null, shift_id: null, vh_id: null, left_open: false },
        { id: 2, part_timer_id: VOL, category: 'volunteer', place_name: 'JCC', in_at: staleIn, count_from: staleIn, out_at: null, out_by: null, hours: null, session_id: null, shift_id: null, vh_id: null, left_open: true },
        { id: 3, part_timer_id: PT, category: 'part_timer', place_name: 'JCC', in_at: '2026-12-22T16:02:00Z', count_from: '2026-12-22T16:02:00Z', out_at: '2026-12-22T20:10:00Z', out_by: 'self', hours: 5, session_id: null, shift_id: 51, vh_id: null, left_open: false },
        { id: 4, part_timer_id: VOL, category: 'volunteer', place_name: 'JCC', in_at: '2026-12-20T16:00:00Z', count_from: '2026-12-20T16:00:00Z', out_at: '2026-12-20T18:30:00Z', out_by: 'admin', hours: 3, session_id: null, shift_id: null, vh_id: null, left_open: false }],
    }), '/team/part-timers');
    const adm = page.locator('#pck-adm');
    await expect(adm).toBeVisible();
    await expect(adm.locator('#pck-nopoint')).toHaveCount(0);
    await expect(adm.locator('#pck-now .pck-row')).toHaveCount(1);
    await expect(adm.locator('#pck-now .pck-row')).toContainText('Pat Timer');
    await expect(adm.locator('#pck-now .pck-row')).toContainText(`Checked in at ${ksaHm(nowIn)}`);
    await expect(adm.locator('#pck-left .pck-row')).toHaveCount(1);
    await expect(adm.locator('#pck-left .pck-row')).toContainText('Vera Volunteer');
    // the latest: a self check-out in the pay log; an admin's, whose hours found no rider account
    const rows = adm.locator('.pck-table tbody tr');
    await expect(rows).toHaveCount(2);
    await expect(rows.nth(0)).toContainText('19:02–23:10');
    await expect(rows.nth(0)).toContainText('5 h');
    await expect(rows.nth(0).locator('.pck-pend')).toHaveCount(0);
    await expect(rows.nth(1)).toContainText('Checked out by an admin');
    await expect(rows.nth(1).locator('.pck-pend')).toHaveText('Hours not added');
    // the pay log marks the entry a check-in made
    await expect(page.locator('#tab-team .pt-entries tr[data-shift="51"] .pck-mk')).toHaveText('Check-in');

    // the time they left: the hours it will count are shown as it is typed, and the server is sent that minute
    let closed: Record<string, unknown> | null = null;
    await page.route('**/rest/v1/rpc/staff_clock_close', async (r) => { closed = r.request().postDataJSON(); await r.fulfill({ status: 200, headers: HEAD, body: JSON.stringify({ ok: true, id: 2, in: staleIn, out: new Date(Date.parse(staleIn) + 200 * 60000).toISOString(), h: 4, sid: null, pending: false, nokind: false }) }); });
    await adm.locator('#pck-left .pck-row button', { hasText: 'Time they left' }).click();
    const dlg = page.locator('#confirm-modal .pck-cdlg');
    await expect(dlg).toContainText('When did Vera Volunteer leave?');
    await expect(dlg.locator('#pck-c-at')).toHaveValue(''); // a forgotten check-out: the time is typed, never guessed
    // before the check-in: refused here, nothing sent
    await dlg.locator('#pck-c-at').fill(ksaLocal(new Date(Date.parse(staleIn) - 5 * 60000).toISOString()));
    await expect(dlg.locator('#pck-c-h')).toHaveText('Choose a time after the check-in, not in the future, and within 24 hours of it.');
    await dlg.locator('#pck-c-go').click();
    expect(closed).toBeNull();
    const left = new Date(Date.parse(staleIn) + 200 * 60000).toISOString(); // 3 h 20 after the check-in
    await dlg.locator('#pck-c-at').fill(ksaLocal(left));
    await expect(dlg.locator('#pck-c-h')).toHaveText('3 h 20 min so far, counts as 4 h');
    await dlg.locator('#pck-c-go').click();
    await expect.poll(() => closed).not.toBeNull();
    expect(closed).toMatchObject({ p_id: 2 });
    expect(Date.parse(String(closed!.p_out))).toBe(Date.parse(left));
    await expect(dlg).toHaveCount(0);

    // a volunteer's hours that found no rider account: Add hours
    let settled: Record<string, unknown> | null = null;
    await page.route('**/rest/v1/rpc/staff_clock_settle', async (r) => { settled = r.request().postDataJSON(); await r.fulfill({ status: 200, headers: HEAD, body: JSON.stringify({ ok: true, h: 3 }) }); });
    await page.locator('#pck-adm .pck-table tbody tr').nth(1).getByRole('button', { name: 'Add hours' }).click();
    await expect.poll(() => settled).toMatchObject({ p_id: 4 });

    // a check-in made by mistake is cancelled after a question
    let voided: Record<string, unknown> | null = null;
    await page.route('**/rest/v1/rpc/staff_clock_void', async (r) => { voided = r.request().postDataJSON(); await r.fulfill({ status: 200, headers: HEAD, body: JSON.stringify({ ok: true }) }); });
    await page.locator('#pck-adm #pck-now .pck-row').getByRole('button', { name: 'Cancel check-in' }).click();
    await page.locator('#confirm-modal').getByRole('button', { name: 'Cancel check-in' }).click();
    await expect.poll(() => voided).toMatchObject({ p_id: 1 });
  });

  test('a place gets its point from a maps link and its radius; a part-timer gets a usual kind of work', async ({ page }) => {
    await boot(page, base(), '/team/part-timers');
    await expect(page.locator('#pck-adm #pck-nopoint')).toBeVisible(); // no place has a point yet: nobody can check in
    const place = page.locator('#tab-team .jv-place-row[data-place="1"]');
    await expect(place.locator('.pck-loc')).toHaveText('No location: no check-in here');
    await place.getByRole('button', { name: 'Edit' }).click();
    let patch: Record<string, unknown> | null = null;
    await page.route('**/rest/v1/part_timer_places*', async (r) => {
      if (r.request().method() !== 'PATCH') return r.fallback();
      patch = r.request().postDataJSON();
      await r.fulfill({ status: 200, headers: HEAD, body: JSON.stringify({ id: 1, name: 'JCC', active: true, ...(patch as object) }) });
    });
    // text that names no point is refused in the box
    await page.fill('#pt-ep-ll', 'near the gate');
    await place.getByRole('button', { name: 'Save' }).click();
    expect(patch).toBeNull();
    await page.fill('#pt-ep-ll', 'https://www.google.com/maps/place/Jeddah+Corniche+Circuit/@21.5433112,39.1728334,17z/data=!3m1!4b1');
    await page.fill('#pt-ep-r', '250');
    await place.getByRole('button', { name: 'Save' }).click();
    await expect.poll(() => patch).toMatchObject({ name: 'JCC', lat: 21.543311, lng: 39.172833, radius_m: 250 });
    await expect(page.locator('#tab-team .jv-place-row[data-place="1"] .pck-loc')).toHaveText('Check-in within 250 m');
    await expect(page.locator('#pck-adm #pck-nopoint')).toHaveCount(0);

    // the parser: plain numbers, Arabic digits and comma, the !3d !4d form, a link with no point
    const r = await page.evaluate(`[_pckLl('21.5433, 39.1728'),_pckLl('٢١٫٥ ، ٣٩٫١'.replace(/٫/g,'.')),_pckLl('https://maps.google.com/?q=21.5,39.1'),_pckLl('x!3d21.6!4d39.2y'),_pckLl('https://maps.app.goo.gl/abc'),_pckLl('95, 39'),_pckLl('')]`);
    expect(r).toEqual([[21.5433, 39.1728], [21.5, 39.1], [21.5, 39.1], [21.6, 39.2], null, null, '']);

    // a part-timer with no usual work is marked; Edit sets it
    const pat = page.locator(`#tab-team .pt-person[data-pt="${PT}"]`);
    await expect(pat.locator('.pck-nokind')).toHaveText('No usual work');
    await expect(page.locator(`#tab-team .pt-person[data-pt="${VOL}"] .pck-nokind`)).toHaveCount(0); // a volunteer is never paid
    let who: Record<string, unknown> | null = null;
    await page.route('**/rest/v1/part_timers*', async (r) => {
      if (r.request().method() !== 'PATCH') return r.fallback();
      who = r.request().postDataJSON();
      await r.fulfill({ status: 200, headers: HEAD, body: JSON.stringify({ ...people[0], ...(who as object) }) });
    });
    await pat.getByRole('button', { name: 'Edit' }).click();
    await page.selectOption('#pt-ed-kind', '2');
    await page.locator(`#tab-team .pt-person[data-pt="${PT}"]`).getByRole('button', { name: 'Save' }).click();
    await expect.poll(() => who).toMatchObject({ kind_id: 2, category: 'part_timer' });
    await expect(page.locator(`#tab-team .pt-person[data-pt="${PT}"] .pck-kind`)).toHaveText('Bikes');
  });

  test('the close-out says who is checked in now and leaves them unticked: their hours come when they check out', async ({ page }) => {
    const nowIn = ago(95);
    await boot(page, base({
      sessions: [{ id: 'ra', day: 'Sunday', session_date: '2026-12-20', capacity: 40, status: 'closed', created_at: 1, location: 'JCC', addons: null, bike_slots: JSON.stringify({ _time: '20:00 - 23:00', _total: 40 }) }],
      part_timer_clock: [{ id: 1, part_timer_id: PT, category: 'part_timer', place_name: 'JCC', in_at: nowIn, count_from: nowIn, out_at: null, out_by: null, hours: null, session_id: null, shift_id: null, vh_id: null, left_open: false }],
    }), '/team/part-timers');
    await expect(page.locator('#tab-team .pt-people')).toBeVisible();
    await page.evaluate((a) => (window as unknown as Record<string, (...x: unknown[]) => void>)._ptcOpen('ra', a), [PT]);
    const row = page.locator(`#ptc-modal .ptc-row[data-who="${PT}"]`);
    await expect(row).toContainText(`Checked in at ${ksaHm(nowIn)}`);
    await expect(row.locator('input[type=checkbox]')).not.toBeChecked(); // on tonight's crew, yet unticked
  });
});
