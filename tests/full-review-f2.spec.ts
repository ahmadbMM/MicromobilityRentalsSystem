import { test, expect, type Page, type Route } from '@playwright/test';
import { stubSupabase, unlockStaff, loginCustomer, waitForSb, type Fixtures } from './helpers/supabase';

// The review of the big fix round (2026-12-25), package f2: what those fixes had made worse next to what they fixed.
// A rider kept for a missing waiver is asked once more, not on every open; Bike given books before it closes the list row;
// a failed read of Safety feedback waits; the close-out comes back after its lockers question; a locker goes with the booking
// of its own time; a locker's fee is taken once; the wallet is read again after a cancel; a session form typed in asks first.
// All traffic stubbed; invented data.

const J = { 'content-type': 'application/json', 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-expose-headers': '*' };
const json = (route: Route, body: unknown, status = 200) => route.fulfill({ status, headers: J, body: JSON.stringify(body) });
const ksaDay = (n = 0) => new Date(Date.now() + 3 * 3600e3 + n * 864e5).toISOString().slice(0, 10);
const TODAY = ksaDay(0);

type Seen = { name: string; body: Record<string, unknown> }[];
function calls(page: Page): Seen {
  const seen: Seen = [];
  page.on('request', (r) => {
    const m = r.url().match(/\/rest\/v1\/rpc\/([^/?]+)/);
    if (!m || r.method() !== 'POST') return;
    let body = {}; try { body = r.postDataJSON() || {}; } catch { /* none */ }
    seen.push({ name: m[1], body });
  });
  return seen;
}
const n = (seen: Seen, name: string) => seen.filter((c) => c.name === name).length;

async function staff(page: Page, fx: Fixtures = {}) {
  const ops = [{ name: 'Spec Staff', has_pin: false }];
  await stubSupabase(page, { sessions: [], queue_entries: [], bikes: [], customers: [], tags: [], customer_tags: [], staff_options: [], 'rpc:staff_operator_list': ops, ...fx });
  await unlockStaff(page);
}
async function up(page: Page) {
  await page.goto('/');
  await waitForSb(page);
  await page.waitForFunction('S.dataLoaded===true');
  await page.evaluate(`S._opPins=[{name:'Spec Staff',has_pin:false}];S._opPinsAt=Date.now();S.staffRole='admin';`);
}

test.describe('@customer:reserve f2: a booking kept for its waiver', () => {
  const FAR = ksaDay(6), OVER = ksaDay(-3);
  const s = (id: string) => ({ id, day: 'Friday', session_date: id, capacity: 20, status: 'open', created_at: 1, bike_slots: '{"_time":"19:00 - 21:00"}' });
  const row = (id: string, sid: string, cid = 'c1') => ({ id, session_id: sid, session_day: 'Friday', session_date: sid, queue_num: 1, name: 'Spec Rider',
    type_preference: 'Road', size: 'M', status: 'waiting', paid: false, price: 0, registered_at: '2026-12-01T10:00:00Z', customer_id: cid });
  const kept = (page: Page) => page.evaluate(`JSON.parse(localStorage.getItem('cq_book_wv')||'[]').map(r=>r.id)`);
  async function open(page: Page, rows: unknown[], fx: Fixtures = {}, key = 'cq_book_wv') {
    await stubSupabase(page, { sessions: [s(FAR), s(OVER)], queue_entries: [], bikes: [], ...fx });
    await loginCustomer(page, { id: 'c1', name: 'Spec Rider' });
    await page.addInitScript(([k, r]) => { if (!localStorage.getItem('f2seed')) { localStorage.setItem('f2seed', '1'); localStorage.setItem(k, r); } }, [key, JSON.stringify(rows)]);
    await page.goto('/');
    await waitForSb(page);
    await page.waitForFunction('S.dataLoaded===true');
  }

  test('the next open asks once more; the one after leaves the rider where they are', async ({ page }) => {
    await open(page, [row('w1', FAR), row('w2', FAR, 'c2')]);
    await page.evaluate(`goCustomer('myrides');0`);
    await expect.poll(() => page.evaluate('[S.custTab,S.selSession,S.regStep]')).toEqual(['register', FAR, 3]);
    expect(await kept(page)).toEqual(['w2']); // the other account's on this phone waits for its own rider
    await page.goto('/');
    await waitForSb(page);
    await page.waitForFunction('S.dataLoaded===true');
    await page.evaluate(`goCustomer('myrides');0`);
    await page.evaluate('_bookOutboxFlush()');
    await page.waitForTimeout(300);
    expect(await kept(page)).toEqual(['w2']);
    expect(await page.evaluate('S.custTab')).toBe('myrides');
  });

  test('refused as the app opens, on its first page: the booking is kept, and its review opens once the rider is in', async ({ page }) => {
    await open(page, [row('w1', FAR)], { 'rpc:customer_create_booking': { __rpcError: { status: 400, code: 'P0001', message: 'WAIVER_REQUIRED' } } }, 'cq_book_outbox');
    await expect.poll(() => page.evaluate('_bookOutboxCount()')).toBe(0);
    expect(await page.evaluate('S.view')).toBe('landing');
    await expect.poll(() => kept(page)).toEqual(['w1']);
    await page.evaluate(`goCustomer('myrides');0`);
    await expect.poll(() => page.evaluate('[S.custTab,S.selSession,S.regStep]')).toEqual(['register', FAR, 3]);
  });

  test('a ride that is over is not asked about, though staff left it open', async ({ page }) => {
    await open(page, [row('w1', OVER)]);
    await page.evaluate(`goCustomer('myrides');0`);
    await page.evaluate('_bookOutboxFlush()');
    await expect.poll(() => kept(page)).toEqual([]);
    expect(await page.evaluate('S.custTab')).toBe('myrides');
  });
});

test.describe('@staff:queue f2: Bike given', () => {
  const sessions = [{ id: 's0', day: 'Friday', session_date: '2099-02-10', capacity: 12, status: 'open', created_at: 1 }];
  const w1 = { id: 'w1', name: 'Walk Up', phone: '0511111111', bike_type: 'Road', status: 'waiting', author: null, created_at: '2099-01-01T10:00:00Z', resolved_at: null };
  type Db = { bk: Record<string, unknown>[]; wl: string; log: string[]; failBk: boolean; failWl: boolean; lostWl: boolean; served: boolean; at: string | null };
  async function desk(page: Page, o: Partial<Db> = {}) {
    const db: Db = { bk: [], wl: 'waiting', log: [], failBk: false, failWl: false, lostWl: false, served: false, at: null, ...o };
    await staff(page, { sessions });
    await page.route(/\/rest\/v1\/(queue_entries|desk_waitlist)\b/, async (route) => {
      const q = route.request(), m = q.method(), bk = q.url().includes('queue_entries');
      if (m === 'OPTIONS') return route.fallback();
      if (m === 'GET') return json(route, bk ? db.bk : [{ ...w1, status: db.wl, resolved_at: db.at }]);
      if (bk && m === 'POST') {
        db.log.push('book');
        if (db.failBk) return route.abort();
        const b = q.postDataJSON(); (Array.isArray(b) ? b : [b]).forEach((x: Record<string, unknown>) => db.bk.push(x));
        return json(route, b, 201);
      }
      if (bk && m === 'DELETE') {
        db.log.push('unbook');
        const st = new URL(q.url()).searchParams.get('status'); // only the rows the delete names
        db.bk = db.bk.filter((x) => st && st !== 'eq.' + x.status);
        return json(route, []);
      }
      if (!bk && m === 'PATCH') {
        db.log.push('close:' + (q.postDataJSON() || {}).status);
        if (db.failWl) return route.abort();
        if (db.served) { db.wl = 'done'; db.at = '2099-01-01T10:05:00+00:00'; return json(route, []); }
        if (db.wl !== 'waiting') return json(route, []); // status=eq.waiting: closed already
        db.wl = 'done'; db.at = String(q.postDataJSON().resolved_at).replace('Z', '+00:00'); // as the database writes it
        if (db.lostWl) return route.abort();
        return json(route, [{ id: 'w1' }]);
      }
      return route.fallback();
    });
    await up(page);
    await page.evaluate(`setStaffTab('queue');S.queueView='managed';renderStaffQueue();window.showCheckinModal=id=>{window.__ci=id;}`);
    await page.waitForFunction(`(S.deskWaitlist||[]).length===1`);
    return db;
  }

  test('the booking goes first: a connection lost there leaves the rider on the Waitlist', async ({ page }) => {
    const db = await desk(page, { failBk: true });
    await page.evaluate(`giveDeskBike('w1')`);
    expect(db.log.filter((x) => x === 'book').length).toBeGreaterThan(0);
    expect(db.log.filter((x) => x.startsWith('close'))).toEqual([]);
    expect(db.wl).toBe('waiting');
    db.failBk = false; // the connection is back: the same button books them
    await page.evaluate(`giveDeskBike('w1')`);
    expect(db.bk).toHaveLength(1);
    expect(db.wl).toBe('done');
  });

  test('a connection lost between the booking and the list keeps the booking, and the next tap makes no second one', async ({ page }) => {
    const db = await desk(page, { failWl: true });
    await page.evaluate(`giveDeskBike('w1')`);
    expect(db.bk).toHaveLength(1);
    expect(db.log).not.toContain('unbook');
    db.failWl = false;
    await page.evaluate(`giveDeskBike('w1')`);
    expect(db.bk).toHaveLength(1);
    expect(db.log.filter((x) => x === 'book')).toHaveLength(1);
    expect(db.wl).toBe('done');
    expect(await page.evaluate('window.__ci')).toBe(db.bk[0].id); // and the check-in opens on it
  });

  test('the list was closed but its answer was lost: the next tap keeps the booking and opens its check-in', async ({ page }) => {
    const db = await desk(page, { lostWl: true });
    await page.evaluate(`giveDeskBike('w1')`);
    expect(db.wl).toBe('done');
    db.lostWl = false;
    await page.evaluate(`giveDeskBike('w1')`);
    expect(db.log).not.toContain('unbook');
    expect(db.log.filter((x) => x === 'book')).toHaveLength(1);
    expect(db.bk).toHaveLength(1);
    expect(await page.evaluate('window.__ci')).toBe(db.bk[0].id);
  });

  test('another desk served the rider first, and this desk\'s booking was checked in meanwhile: it is left alone', async ({ page }) => {
    const db = await desk(page, { failWl: true });
    await page.evaluate(`giveDeskBike('w1')`);
    db.failWl = false; db.served = true; db.bk[0].status = 'active';
    await page.evaluate(`giveDeskBike('w1')`);
    expect(db.bk).toHaveLength(1);
    expect(await page.evaluate('window.__ci')).toBeUndefined();
  });

  test('another desk served the rider first: this desk takes its own booking off', async ({ page }) => {
    const db = await desk(page, { served: true });
    await page.evaluate(`giveDeskBike('w1')`);
    expect(db.log).toEqual(['book', 'close:done', 'unbook']);
    expect(db.bk).toHaveLength(0);
    expect(await page.evaluate('window.__ci')).toBeUndefined();
  });
});

test.describe('@customer:account f2: a failed Safety feedback read waits', () => {
  for (const [what, status, body] of [['refused', 500, { code: 'XX000', message: 'boom' }], ['a dead sign-in', 200, { ok: false, error: 'signin' }]] as const) {
    test(`${what}: My bookings painted again does not ask again`, async ({ page }) => {
      const D = ksaDay(-2);
      const bk = { id: 'q1', name: 'Spec Rider', customer_id: 'c1', session_id: D, session_day: 'Friday', session_date: D, queue_num: 1, status: 'done', paid: true, price: 0, checked_out_at: D + 'T18:00:00Z', registered_at: D + 'T15:00:00Z' };
      await stubSupabase(page, { bikes: [], customers: [], sessions: [{ id: D, day: 'Friday', session_date: D, capacity: 20, status: 'open', created_at: 1, bike_slots: '{"_time":"19:00 - 21:00"}' }], queue_entries: [bk], 'rpc:my_bookings': [bk] });
      let asked = 0;
      await page.route(/\/rest\/v1\/rpc\/safety_mine\b/, (r) => { if (r.request().method() !== 'OPTIONS') asked++; return json(r, body, status); });
      await loginCustomer(page, { id: 'c1', name: 'Spec Rider' });
      await page.goto('/');
      await waitForSb(page);
      await page.evaluate(`goCustomer('myrides');0`);
      await expect.poll(() => page.evaluate('!!(S._sfyM&&S._sfyM.err&&!S._sfyM.p)')).toBe(true);
      const first = asked; // a read may be tried again by the page's own fetch
      expect(first).toBeGreaterThan(0);
      for (let i = 0; i < 3; i++) { await page.evaluate(`renderMyRides()`); await page.waitForTimeout(80); }
      expect(asked).toBe(first);
    });
  }
});

const lockers = ['1', '2', '3'].map((c) => ({ id: 'L' + c, code: c, status: 'available', note: '', created_at: '2026-11-09T09:00:00Z' }));
const rent = (id: string, x: Record<string, unknown>) => ({ id, day: TODAY, period: 'late', booking_id: null, session_id: 's9', customer_id: null, name: '', locker_id: null, price: 10, on_bill: false,
  status: 'reserved', created_at: '2026-11-09T10:00:00Z', created_by: 'page', pay: null, receipt_id: null, house: false, refunded: 0, till_lines: [], ...x });
const ls = (id: string, time: string) => ({ id, day: 'Tuesday', session_date: TODAY, capacity: 40, status: 'open', created_at: 1, lockers: true, bike_slots: `{"_time":"${time}","_total":40}` });
const lb = (id: string, sid: string, num: number, x: Record<string, unknown> = {}) => ({ id, session_id: sid, session_day: 'Tuesday', session_date: TODAY, queue_num: num, name: 'Rana Rider', customer_id: 'c1',
  phone: '', email: '', type_preference: 'Road', size: 'M', status: 'waiting', paid: true, price: 50, registered_at: '2026-11-09T10:00:00Z', ...x });
const customers = [{ id: 'c1', name: 'Rana Rider', email: 'rana@example.test', phone: '+966500000021', height: 170, created_at: '2026-01-01T00:00:00Z' }];
const at = (page: Page, hm: string) => page.clock.setFixedTime(new Date(`${TODAY}T${hm}:00+03:00`));

test.describe('@staff:lockers f2', () => {
  for (const answer of ['End of night', 'Cancel']) {
    test(`the lockers question asked from the close-out gives the close-out back, marks and all (${answer})`, async ({ page }) => {
      const seen = calls(page);
      await at(page, '20:30');
      await staff(page, { sessions: [ls('s6', '18:00 - 20:00')], customers, lockers, locker_rentals: [rent('R1', { period: 'early', customer_id: 'c1', name: 'Rana Rider', locker_id: 'L1' })],
        bikes: [{ id: 'b1', name: 'R-01', type: 'Road', status: 'in-use', colors: [] }],
        queue_entries: [lb('q1', 's6', 1, { status: 'active', assigned_bike_id: 'b1', checked_in_at: `${TODAY}T15:00:00Z` })], 'rpc:staff_locker_sweep': { ok: true, freed: 1, out: [] } });
      await up(page);
      await page.evaluate(`setStaffTab('queue');_lkLoad(true,'${TODAY}')`);
      await page.waitForFunction(`_lkRows('${TODAY}').length===1`);
      await page.evaluate(`closeOutSession('s6')`);
      await page.locator('#desk-sheet .ck-go').click();
      const co = page.locator('#confirm-modal [role="dialog"]');
      await expect(co.locator('#co-bikes')).toBeVisible();
      await co.getByRole('button', { name: 'All back' }).click();
      const marks = await page.evaluate('JSON.stringify(S._coMarks)');
      expect(marks).not.toBe('{}');
      const title = await co.locator('.chrome-dt').innerText();
      await co.locator('#lk-co button').click();
      await expect(co.locator('.chrome-dt')).toHaveText('Free the lockers never collected?');
      await co.locator('.chrome-dact').getByRole('button', { name: answer }).click();
      await expect(co.locator('.chrome-dt')).toHaveText(title);
      await expect(co.locator('#co-bikes')).toBeVisible();
      expect(await page.evaluate('JSON.stringify(S._coMarks)')).toBe(marks);
      expect(n(seen, 'staff_locker_sweep')).toBe(answer === 'Cancel' ? 0 : 1);
      // and it still closes the night out, once
      await co.locator('.chrome-dact button').last().click();
      await expect(co).toHaveCount(0);
      await expect.poll(() => seen.filter((c) => c.name === 'staff_return').length).toBe(1);
      await page.waitForTimeout(100);
      await expect(co).toHaveCount(0);
    });
  }

  test('a rider with two rides this evening: the locker goes with the ride of its own time, not the one finished', async ({ page }) => {
    await at(page, '20:40');
    const s6 = ls('s6', '18:00 - 20:00'), s9 = ls('s9', '21:00 - 23:00');
    await staff(page, { sessions: [s6, s9], customers, lockers, locker_rentals: [rent('R1', { customer_id: 'c1', name: 'Rana Rider', locker_id: 'L1' }), rent('R2', { customer_id: 'c1', name: 'Rana Rider', locker_id: 'L2', period: 'both' })],
      queue_entries: [lb('q3', 's6', 3, { status: 'done' }), lb('q8', 's9', 8), lb('q9', 's9', 9, { name: 'Lina Rider' })] });
    await up(page);
    await page.evaluate(`setStaffTab('queue');_lkLoad(true,'${TODAY}')`);
    await page.waitForFunction(`_lkRows('${TODAY}').length===2`);
    const own = (r: string) => page.evaluate(`['q3','q8','q9'].filter(id=>_lkAsOwner(_qGet(id),_lkRows('${TODAY}').find(x=>x.id==='${r}'),'${TODAY}'))`);
    expect(await own('R1')).toEqual(['q8']); // 9 PM - 11 PM
    expect(await own('R2')).toEqual(['q8']); // the whole evening: the ride still to come
  });

  test('two rides with the same number: a whole-evening locker goes with one of them, whichever is asked about', async ({ page }) => {
    await at(page, '17:00');
    await staff(page, { sessions: [ls('s6', '18:00 - 20:00'), ls('s9', '21:00 - 23:00')], customers, lockers, locker_rentals: [rent('R1', { customer_id: 'c1', name: 'Rana Rider', locker_id: 'L1', period: 'both' })],
      queue_entries: [lb('q3', 's6', 1), lb('q8', 's9', 1)] });
    await up(page);
    await page.evaluate(`setStaffTab('queue');_lkLoad(true,'${TODAY}')`);
    await page.waitForFunction(`_lkRows('${TODAY}').length===1`);
    expect(await page.evaluate(`['q3','q8'].filter(id=>_lkAsRental(_qGet(id),'${TODAY}'))`)).toEqual(['q3']);
  });

  test('a fee not named to the database yet is sent from a section this account may only view, with no notice', async ({ page }) => {
    const seen = calls(page);
    await at(page, '20:40');
    await staff(page, { sessions: [ls('s9', '21:00 - 23:00')], customers, lockers, locker_rentals: [rent('R1', { name: 'Walk Up' })], cashier_sales: [], 'rpc:staff_locker_paid': { ok: true, linked: 1 } });
    await up(page);
    await page.evaluate(`localStorage.setItem('cq_lk_links',JSON.stringify([{r:'R1',l:'x1',at:Date.now()}]));window._editOk=()=>false;_lkLoad(true,'${TODAY}')`);
    expect(await page.evaluate('_roNow()')).toBe(true);
    await expect.poll(() => n(seen, 'staff_locker_paid')).toBe(1);
    await expect(page.locator('.toast', { hasText: 'Read-only' })).toHaveCount(0);
  });

  test('a walk-up\'s fee rung up as On the house is named to the database and not asked for with the key', async ({ page }) => {
    const seen = calls(page);
    await at(page, '20:40');
    await staff(page, { sessions: [ls('s9', '21:00 - 23:00')], customers, lockers, locker_rentals: [rent('R1', { customer_id: 'c1', name: 'Rana Rider', locker_id: 'L1', created_by: 'Spec Staff' })],
      cashier_sales: [], 'rpc:staff_locker_paid': { __rpcError: { status: 503, code: '', message: 'upstream unavailable' } } });
    await up(page);
    await page.evaluate(`_lkLoad(true,'${TODAY}')`);
    const due = () => page.evaluate(`_lkTillDue(_lkRows('${TODAY}').find(x=>x.id==='R1'))`);
    await expect.poll(due).toBe(true); // nothing rung up yet: owed with the key (app25-1)
    await page.evaluate(`(async()=>{_lkTill('c1','Rana Rider',[{p:'late',code:'1',lk:'R1'}],false);S._ctCart.forEach(l=>{l.pay='house';});setStaffTab('cashier');S._ctSession='s9';S._ctCustId='c1';S._ctCust='Rana Rider';await _ctRecord();})()`);
    expect(await page.evaluate(`(S._ctCart||[]).length`)).toBe(0);
    await expect.poll(() => n(seen, 'staff_locker_paid')).toBeGreaterThan(0);
    expect((seen.find((c) => c.name === 'staff_locker_paid')!.body.p_links as { r: string }[]).map((l) => l.r)).toEqual(['R1']);
    expect(await due()).toBe(false);
    // the database did not answer: told again with a later read of the lockers
    const before = n(seen, 'staff_locker_paid');
    await page.evaluate(`S._lkLinkAt=0;_lkLoad(true,'${TODAY}')`);
    await expect.poll(() => n(seen, 'staff_locker_paid')).toBeGreaterThan(before);
  });

  // Full review 2026-12-25 (money-1): the call that names a fee gets there before its sale line, so it says how the line was rung
  // up. Without that, one On the house or MM Team read as money owed and the rider was told to pay at the booth.
  test('a locker line is named with how it was rung up, and again when the database did not answer', async ({ page }) => {
    const seen = calls(page), pays = ['house', 'team', 'pending', 'paid'], ids = pays.map((_, i) => `R${i + 1}`);
    await at(page, '20:40');
    await staff(page, { sessions: [ls('s9', '21:00 - 23:00')], customers, lockers, locker_rentals: ids.map((id) => rent(id, { name: 'Walk Up', created_by: 'Spec Staff' })),
      cashier_sales: [], 'rpc:staff_locker_paid': { __rpcError: { status: 503, code: '', message: 'upstream unavailable' } } });
    await up(page);
    await page.evaluate(`(async()=>{const P=${JSON.stringify(pays)};_lkTill('','Walk Up',${JSON.stringify(ids)}.map(lk=>({p:'late',lk})),false);S._ctCart.forEach((l,i)=>{l.pay=P[i];l.team=P[i]==='team'?'Ahmad':'';});setStaffTab('cashier');S._ctSession='s9';await _ctRecord();})()`);
    const rows = (await page.evaluate(`(S.cashSales||[]).map(r=>[r.id,r.pay])`)) as [string, string][];
    expect(rows.map((r) => r[1])).toEqual(pays);
    const said = () => seen.filter((c) => c.name === 'staff_locker_paid').map((c) => c.body.p_links);
    const want = ids.map((r, i) => ({ r, l: rows[i][0], p: pays[i] }));
    await expect.poll(said).toEqual([want]);
    await page.evaluate(`S._lkLinkAt=0;_lkLoad(true,'${TODAY}')`);
    await expect.poll(said).toEqual([want, want]);
  });

  test('a fee the database left out of its count is told again an hour later, until its rental names it', async ({ page }) => {
    const seen = calls(page);
    await at(page, '20:40');
    await staff(page, { sessions: [ls('s9', '21:00 - 23:00')], customers, lockers, locker_rentals: [rent('R1', { name: 'Walk Up' }), rent('R2', { name: 'Walk Two', till_lines: ['x2'] })], cashier_sales: [], 'rpc:staff_locker_paid': { ok: true, linked: 0 } });
    await up(page);
    await page.evaluate(`localStorage.setItem('cq_lk_links',JSON.stringify([{r:'R1',l:'x1',p:'house',at:Date.now()},{r:'R2',l:'x2',p:'paid',at:Date.now()}]));_lkLoad(true,'${TODAY}')`);
    await expect.poll(() => page.evaluate(`_lkLinks().map(x=>[x.l,!!x.s,!!x.n])`)).toEqual([['x1', false, true], ['x2', true, false]]);
    const before = n(seen, 'staff_locker_paid');
    await page.evaluate(`(async()=>{S._lkLinkAt=0;await _lkLoad(true,'${TODAY}');})()`);
    expect(n(seen, 'staff_locker_paid')).toBe(before); // not within the hour
    await page.evaluate(`(async()=>{localStorage.setItem('cq_lk_links',JSON.stringify(_lkLinks().map(x=>x.n?{...x,n:x.n-36e5}:x)));S._lkLinkAt=0;await _lkLoad(true,'${TODAY}');})()`);
    await expect.poll(() => n(seen, 'staff_locker_paid')).toBe(before + 1);
    expect((seen.filter((c) => c.name === 'staff_locker_paid').pop()!.body.p_links as { l: string }[]).map((l) => l.l)).toEqual(['x1']);
  });

  test('a fee whose sale was voided or refunded is due again with the key; one that stands, or that cannot be found, is not', async ({ page }) => {
    await at(page, '20:40');
    const sale = (id: string, x: object) => ({ id, name: 'Locker', category: 'Other', qty: 1, price: 20, pay: 'paid', receipt_id: id, created_at: '2026-11-10T10:00:00Z', session_id: 's9', ...x });
    await staff(page, { sessions: [ls('s9', '21:00 - 23:00')], customers, lockers,
      locker_rentals: ['void', 'refund', 'stands', 'lost'].map((k) => rent(k, { name: 'Walk Up', pay: 'desk', created_by: 'Spec Staff', till_lines: [`x-${k}`] })),
      cashier_sales: [sale('x-void', { voided_at: '2026-11-10T11:00:00Z' }), sale('x-refund', { pay: 'refunded', refunded_at: '2026-11-10T11:00:00Z' }), sale('x-stands', {})] });
    await up(page);
    await page.evaluate(`_lkLoad(true,'${TODAY}')`);
    await expect.poll(() => page.evaluate(`_lkRows('${TODAY}').map(r=>[r.id,_lkTillDue(r)])`)).toEqual([['void', true], ['refund', true], ['stands', false], ['lost', false]]);
  });

  test('a fee another desk took with the key leaves this desk\'s cart, said, before anything is recorded', async ({ page }) => {
    await at(page, '20:40');
    const R = rent('R1', { customer_id: 'c1', name: 'Rana Rider', locker_id: 'L1', created_by: 'Spec Staff' });
    await staff(page, { sessions: [ls('s9', '21:00 - 23:00')], customers, lockers, locker_rentals: [{ ...R, status: 'in_use', pay: 'desk', till_lines: ['other-desk'] }], cashier_sales: [] });
    await up(page);
    await page.evaluate(`(async()=>{_lkTill('c1','Rana Rider',[{p:'late',code:'1',lk:'R1'}],false);S._ctCart=[...S._ctCart,{item_id:null,name:'Water',cat:'Other',qty:1,price:5,pay:'paid',team:''}];setStaffTab('cashier');S._ctSession='s9';await _ctRecord();})()`);
    await expect(page.locator('.toast', { hasText: 'rung up at another desk already' })).toBeVisible();
    expect(await page.evaluate(`[(S.cashSales||[]).length,(S._ctCart||[]).map(l=>l.name),!!S._ctBusy]`)).toEqual([0, ['Water'], false]);
    await page.evaluate('_ctRecord()'); // the rest of the sale goes on
    expect(await page.evaluate(`(S.cashSales||[]).map(r=>r.name)`)).toEqual(['Water']);
  });

  test('a taken fee that was the whole sale: its customer leaves the till and the held sale comes up', async ({ page }) => {
    await at(page, '20:40');
    const R = rent('R1', { customer_id: 'c1', name: 'Rana Rider', locker_id: 'L1', created_by: 'Spec Staff' });
    await staff(page, { sessions: [ls('s9', '21:00 - 23:00')], customers, lockers, locker_rentals: [{ ...R, status: 'in_use', pay: 'desk', till_lines: ['other-desk'] }, rent('R2', { name: 'Other One', locker_id: 'L2' })], cashier_sales: [] });
    await up(page);
    await page.evaluate(`(async()=>{_lkTill('c1','Rana Rider',[{p:'late',code:'1',lk:'R1'}],false);_lkTill('','Other One',[{p:'late',code:'2',lk:'R2'}],false);setStaffTab('cashier');S._ctSession='s9';await _ctRecord();})()`);
    expect(await page.evaluate(`[(S.cashSales||[]).length,(S._ctCart||[]).map(l=>l.lk),(S._ctHeld||[]).length,S._ctCust,S._ctCustId||'']`)).toEqual([0, ['R2'], 0, 'Other One', '']);
  });

  test('a fee another desk rang up and voided is taken here', async ({ page }) => {
    await at(page, '20:40');
    const R = rent('R1', { customer_id: 'c1', name: 'Rana Rider', locker_id: 'L1', created_by: 'Spec Staff' });
    const sale = { id: 'other-desk', receipt_id: 'rc1', session_id: 's9', customer_name: 'Rana Rider', item_id: null, name: 'Locker 1', category: 'Other', qty: 1, price: 10, pay: 'paid', team_name: null, created_at: `${TODAY}T17:30:00Z`, voided_at: `${TODAY}T17:35:00Z`, refunded_at: null };
    await staff(page, { sessions: [ls('s9', '21:00 - 23:00')], customers, lockers, locker_rentals: [{ ...R, status: 'in_use', pay: 'desk', till_lines: ['other-desk'] }], cashier_sales: [sale] });
    await up(page);
    await page.evaluate(`(async()=>{_lkTill('c1','Rana Rider',[{p:'late',code:'1',lk:'R1'}],false);setStaffTab('cashier');S._ctSession='s9';await _ctRecord();})()`);
    await expect(page.locator('.toast', { hasText: 'rung up at another desk already' })).toHaveCount(0);
    expect(await page.evaluate(`[(S._ctCart||[]).length,(S.cashSales||[]).filter(r=>!r.voided_at).map(r=>r.price)]`)).toEqual([0, [10]]);
  });
});

test.describe('@customer:account f2: the wallet after a cancel', () => {
  test('a booking changed or cancelled makes the next wallet paint read the balance again', async ({ page }) => {
    const seen = calls(page), S1 = ksaDay(3);
    const bk = { id: 'q1', session_id: S1, session_day: 'Friday', session_date: S1, queue_num: 1, name: 'Spec Rider', customer_id: 'c1', type_preference: 'Road', size: 'M', status: 'waiting', paid: true, pay_method: 'wallet', price: 50, registered_at: '2026-12-01T10:00:00Z' };
    await stubSupabase(page, { sessions: [{ id: S1, day: 'Friday', session_date: S1, capacity: 20, status: 'open', created_at: 1 }], queue_entries: [bk], 'rpc:my_bookings': [bk], bikes: [],
      'rpc:customer_wallet': { balance: 70, rows: [] }, 'rpc:customer_booking_update': true });
    await loginCustomer(page, { id: 'c1', name: 'Spec Rider' });
    await page.goto('/');
    await waitForSb(page);
    await page.evaluate(`setCustTab('account','wallet')`);
    await expect(page.locator('#cw-mine .cw-mine-n')).toContainText('70');
    const first = n(seen, 'customer_wallet');
    await page.evaluate(`renderAccount()`);
    await page.waitForTimeout(150);
    expect(n(seen, 'customer_wallet')).toBe(first); // a plain repaint does not ask again (app34-2)
    expect(await page.evaluate(`_ownEntryUpdate('q1',{status:'cancelled'})`)).toEqual({ error: null });
    await page.evaluate(`renderAccount()`);
    await expect.poll(() => n(seen, 'customer_wallet')).toBe(first + 1);
  });
});

test.describe('@staff:sessions f2: a session form typed in and not saved', () => {
  const S1 = '2099-03-14', S2 = '2099-03-21';
  const s = (id: string) => ({ id, day: 'Saturday', session_date: id, capacity: 20, spots: 20, status: 'open', created_at: 1, bike_slots: '{"_time":"19:00 - 21:00"}' });
  for (const [what, go] of [['New session', `document.querySelector('#tab-sessions [data-on-click*="_on_renderSessions_50"]').click()`], ['Clone', `cloneSession('${S2}')`], ['Edit on another', `startEditSession('${S2}')`], ['the calendar\'s +', `_calNew('2099-04-01')`]]) {
    test(`${what} asks before it takes the form's place`, async ({ page }) => {
      await staff(page, { sessions: [s(S1), s(S2)] });
      await up(page);
      await page.evaluate(`setStaffTab('sessions');selectSessionDetail('${S1}')`);
      await page.evaluate(`startEditSession('${S1}')`);
      await page.locator('#es-desc').fill('Bring lights');
      await page.evaluate(go);
      const dlg = page.locator('#confirm-modal [role="dialog"]');
      await dlg.getByRole('button', { name: 'Keep editing' }).click();
      await expect(page.locator('#es-desc')).toHaveValue('Bring lights');
      expect(await page.evaluate('S.editSessionId')).toBe(S1);
      await page.evaluate(go);
      await dlg.getByRole('button', { name: 'Leave without saving' }).click();
      await expect(dlg).toHaveCount(0);
      expect(await page.evaluate('[S.editSessionId,!!S.showAddSession]')).toEqual(what === 'Edit on another' ? [S2, false] : [null, true]);
    });
  }
});

test.describe('@staff:store f2: the order sheet', () => {
  const NOW = '2026-11-18T09:00:00Z';
  const order = { id: 'o1', no: 1001, status: 'preparing', fulfil: 'ksa', name: 'Huda Buyer', phone: '966501112233', email: 'huda@example.test', address: { street: 'Olaya', city: 'Riyadh' }, note: 'Please call first', staff_note: null,
    customer_id: null, subtotal: 4000, delivery_fee: 0, total: 4000, wallet_paid: 0, vat: 521.74, courier: null, tracking_no: null, expires_at: null, paid_at: NOW, created_at: NOW, cancel_reason: null, payment_id: null, payment: null,
    items: Array.from({ length: 6 }, (_, i) => ({ id: i + 1, name: 'Item ' + i, variant: 'M', qty: 1, unit_price: 600, product_id: 'p' + i, variant_id: 'v' + i, image: null, slug: 'x' + i })),
    events: Array.from({ length: 12 }, () => ({ at: NOW, status: 'paid', note: null, by: null, public: true })), refunds: [], returns: [] };

  test('a form or a new error at the top is brought into view; a background read keeps the place', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 640 });
    await staff(page, { 'rpc:staff_store_ready': true, 'rpc:staff_store_orders': [order], store_orders: [], payment_refunds: [] });
    await up(page);
    await expect.poll(() => page.evaluate('S._storeReady')).toBe(true);
    await page.evaluate(`S.stoView='orders';setStaffTab('store')`);
    await expect.poll(() => page.evaluate(`!!(typeof _stoOrder==='function'&&_stoOrder('o1'))`)).toBe(true);
    await page.evaluate(`_stoOpen('o1')`);
    const body = page.locator('#sto-modal .sto-sh-body');
    await expect(body).toBeVisible();
    const down = () => body.evaluate((b) => { b.scrollTop = 250; return b.scrollTop; });
    const top = () => body.evaluate((b) => b.scrollTop);
    expect(await down()).toBeGreaterThan(100);
    await page.evaluate('_stoSheetDraw()');
    expect(await top()).toBeGreaterThan(100); // what the round had fixed
    await page.evaluate(`S._stoSheet.err='No label';_stoSheetDraw()`);
    expect(await top()).toBe(0);
    await down();
    await page.evaluate('_stoSheetDraw()'); // the same error, a read landing
    expect(await top()).toBeGreaterThan(100);
    await page.evaluate(`_stoMode('gcref')`);
    expect(await top()).toBe(0);
  });
});
