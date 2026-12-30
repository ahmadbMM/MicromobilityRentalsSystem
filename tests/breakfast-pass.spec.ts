import { test, expect, type Page } from '@playwright/test';
import { stubSupabase, loginCustomer, unlockStaff, waitForSb } from './helpers/supabase';

// The breakfast pass (the owner, 2026-12-11): MicroMobility pays for the Saturday Social Ride's breakfast, and riders who
// booked but skipped the ride came to it. The breakfast stop now goes only to a rider checked in on that ride, or one staff
// let in (queue_entries.bf_pass_at): list_sessions hands it to nobody else (migration 20261211210000) and the page says
// the same. Staff: "Give breakfast pass" on the booking's menu. No scan at the restaurant (the owner, the same day): the
// door reads the card. Invented riders only.

const ksa = (d: Date) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Riyadh', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
const TODAY = ksa(new Date());
const SAT = '2099-10-24';
const BF = 'https://maps.app.goo.gl/harbourCafe1';
type Row = Record<string, unknown>;
const sat = (x: Row = {}) => ({
  id: SAT, session_date: SAT, day: 'Saturday', status: 'open', capacity: 20, spots: 20, created_at: 1, event_kind: 'community',
  ride_kind: 'saturday', paid_ride: false, needs_approval: true, hide_queue: false, meet_url: 'https://maps.app.goo.gl/meetHere123',
  breakfast_name: 'Harbour Cafe', breakfast_url: BF, bike_slots: '{"_time":"06:00 - 06:30"}', ...x,
});
const bk = (x: Row = {}) => ({ id: 'q1', name: 'Sara Haddad', customer_id: 'c1', session_id: SAT, session_day: 'Saturday', session_date: SAT, queue_num: 1,
  status: 'waiting', paid: false, price: 0, registered_at: '2099-10-01T10:00:00Z', approval: 'approved', type_preference: 'Road',
  bf_pass_at: null, bf_pass_by: null, bf_at: null, bf_by: null, ...x });

test.describe('@customer:bfpass the breakfast stop is for the riders who rode', () => {
  async function rider(page: Page, sessions: Row[], mine: Row[], more: Row = {}) {
    await stubSupabase(page, { sessions, queue_entries: mine, 'rpc:my_bookings': mine, 'rpc:community_member': true, ...more });
    await loginCustomer(page, { id: 'c1', name: 'Sara Haddad', birth_date: '1995-05-05' });
    await page.goto('/');
    await waitForSb(page);
    await page.evaluate(`S.view='customer';setCustTab('myrides')`);
  }

  test('a rider with a place, not checked in: no stop anywhere, and the ticket says where it will show', async ({ page }) => {
    // as list_sessions answers this rider: the ride without its breakfast stop
    await rider(page, [sat({ breakfast_name: null, breakfast_url: null })], [bk()]);
    const tk = page.locator('#tab-myrides');
    await expect(tk.locator('.bfp-wait')).toHaveText('Breakfast spot: shown here after you check in at the ride');
    await expect(tk.locator('.cmy-bf')).toHaveCount(0);
    await expect(tk.locator('.bfp')).toHaveCount(0);
    // even a row that carried the stop (an old read) is not drawn for a rider who was not checked in
    await page.evaluate(`(()=>{S.sessions=[${JSON.stringify(sat())}];renderMyRides();})()`);
    await expect(tk).not.toContainText('Harbour Cafe');
    expect(await page.evaluate(`_bfAt(S.sessions[0])`)).toBe('');
    await page.evaluate(`goLanding();selectEvent('community')`);
    await expect(page.locator('#tab-register .sess-card-bf')).toHaveCount(0);
  });

  test('checked in on the ride: the breakfast pass, with the rider’s name and the stop', async ({ page }) => {
    await rider(page, [sat()], [bk({ status: 'active', checked_in_at: '2099-10-24T03:05:00Z' })]);
    const pass = page.locator('#tab-myrides .bfp');
    await expect(pass.locator('.bfp-h')).toContainText('Breakfast pass');
    await expect(pass.locator('.bfp-nm')).toHaveText('Sara Haddad');
    await expect(pass.locator(`a.cmy-bf[href="${BF}"]`)).toContainText('Harbour Cafe');
    await expect(page.locator('#tab-myrides .bfp-wait')).toHaveCount(0);
    if (process.env.SHOT_DIR) { await page.evaluate(`showView('customer');setCustTab('myrides')`); await page.locator('#tab-myrides .bfp').scrollIntoViewIfNeeded(); } // the card on screen for the picture
    if (process.env.SHOT_DIR) await page.screenshot({ animations: 'disabled', path: `${process.env.SHOT_DIR}/bfpass-ticket-${test.info().project.name}.png` });
  });

  test('how riders arrive, once staff have approved it: the entrance, where the bikes go and what the venue has', async ({ page }) => {
    const photo = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkaPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';
    await rider(page, [sat()], [bk({ status: 'active', checked_in_at: '2099-10-24T03:05:00Z' })],
      { 'rpc:customer_breakfast_arrival': { ok: true, photo, bikes_en: 'Racks by the side gate', bikes_ar: '', ticks: ['shade', 'toilets'] } });
    const b = page.locator('#tab-myrides .bfa');
    await expect(b.locator('img')).toHaveAttribute('alt', 'The entrance');
    await expect(b).toContainText('Where the bikes go');
    await expect(b).toContainText('Racks by the side gate');
    await expect(b).toContainText('Shade · Toilets');
    if (process.env.SHOT_DIR) { await page.evaluate(`showView('customer');setCustTab('myrides')`); await b.scrollIntoViewIfNeeded(); await page.screenshot({ animations: 'disabled', path: `${process.env.SHOT_DIR}/128-app-pass-${page.viewportSize()!.width}-en.png` }); }
    await page.evaluate(`setLang('ar')`);
    await expect(page.locator('#tab-myrides .bfa')).toContainText('مكان إيقاف الدراجات');
  });

  test('let in by staff without a check-in: the pass too; a cancelled booking never', async ({ page }) => {
    await rider(page, [sat()], [bk({ bf_pass_at: '2099-10-24T05:30:00Z' })]);
    await expect(page.locator('#tab-myrides .bfp .cmy-bf')).toContainText('Harbour Cafe');
    expect(await page.evaluate(`_bfIn({status:'cancelled',bfPassAt:'2099-10-24T05:30:00Z'})`)).toBe(false);
    expect(await page.evaluate(`_bfIn({status:'noshow',checkedInAt:null,bfPassAt:null})`)).toBe(false);
    expect(await page.evaluate(`_bfIn({status:'done',checkedInAt:'2099-10-24T03:05:00Z'})`)).toBe(true);
  });
});

test.describe('@staff:bookings the breakfast pass on the staff side', () => {
  const A = 'a1a1a1a1-0000-4000-8000-000000000001', B = 'b2b2b2b2-0000-4000-8000-000000000002', C = 'c3c3c3c3-0000-4000-8000-000000000003';
  const row = (id: string, n: number, name: string, x: Row = {}) => bk({ id, name, customer_id: 'c' + n, session_id: 'sT', session_date: TODAY, queue_num: n, phone: '', ...x });
  const rows = () => [row(A, 1, 'Rode Rana', { status: 'active', checked_in_at: TODAY + 'T03:05:00Z' }), row(B, 2, 'Late Laith'), row(C, 3, 'Gone Gil', { status: 'cancelled' })];
  async function desk(page: Page, queue: Row[], sessions: Row[] = [sat({ id: 'sT', session_date: TODAY })]) {
    await page.setViewportSize({ width: 1280, height: 900 });
    await stubSupabase(page, { sessions, bikes: [], queue_entries: queue, customers: [] });
    await unlockStaff(page);
    await page.goto('/');
    await waitForSb(page);
    await page.waitForFunction('getQueue().length>0');
    await page.evaluate(`setStaffTab('queue');S.queueView='bookings';S.sfSession='sT';renderStaffQueue()`);
  }
  const patchesOf = (page: Page, queue: Row[]) => {
    const out: Row[] = [];
    page.on('request', (r) => {
      if (r.method() !== 'PATCH' || !/\/rest\/v1\/queue_entries/.test(r.url()) || !(r.postData() || '').includes('bf_')) return;
      const b = r.postDataJSON() as Row, id = (r.url().match(/[?&]id=eq\.([^&]+)/) || [])[1];
      out.push({ id, ...b });
      const q = queue.find((x) => x.id === id); if (q) Object.assign(q, b);
    });
    return out;
  };
  const runs = (page: Page, id: string) => page.evaluate((i) => ((S._rowMenus || {})[i] || []).map((x: { run: string }) => String(x.run || '').split('(')[0]), id) as Promise<string[]>;
  const stamp = expect.stringMatching(/^\d{4}-\d\d-\d\dT/);

  test('the booking’s menu gives and takes the pass; the row says it', async ({ page }) => {
    const queue = rows();
    await desk(page, queue);
    const patches = patchesOf(page, queue);
    expect(await runs(page, B)).toContain('_bfpToggle');
    expect(await runs(page, A)).not.toContain('_bfpToggle'); // checked in on the ride: the pass is theirs already
    expect(await runs(page, C)).not.toContain('_bfpToggle'); // cancelled
    await page.evaluate(`_bfpToggle('${B}')`);
    await expect.poll(() => patches.length).toBe(1);
    expect(patches[0]).toEqual({ id: B, bf_pass_at: stamp, bf_pass_by: 'Spec Staff' });
    const mark = page.locator(`#q-results [data-id="${B}"] .rq-bfp`).first();
    await expect(mark).toHaveText('Breakfast pass');
    await expect(mark).toHaveAttribute('title', /^Breakfast pass · Spec Staff · /);
    await page.evaluate(`_bfpToggle('${B}')`);
    await expect.poll(() => patches.length).toBe(2);
    expect(patches[1]).toEqual({ id: B, bf_pass_at: null, bf_pass_by: null });
    await expect(page.locator(`#q-results [data-id="${B}"] .rq-bfp`)).toHaveCount(0);
  });

  test('a ride of another kind has no pass on its menu', async ({ page }) => {
    const queue = [row(A, 1, 'Night Nour')];
    await desk(page, queue, [{ id: 'sT', day: 'Friday', session_date: TODAY, capacity: 12, status: 'open', created_at: 1, location: 'JCC', bike_slots: '{"_time":"21:00 - 23:00","_total":12}' }]);
    expect(await runs(page, A)).not.toContain('_bfpToggle');
  });
});
