import { test, expect, type Page, type Route } from '@playwright/test';
import { stubSupabase, unlockStaff, waitForSb } from './helpers/supabase';

// Without signal (2026-12-31, options 79 and 80; migration 20261231171000): the Bike crew's taps and the lockers' keys wait in
// the desk outbox, marked until they are sent, go once each with the id of the tap, and one another phone was first on is
// shown to a person, never written over. A small stand-in for the database keeps what it was sent. Invented data.

const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'content-type': 'application/json' };
const ok = (r: Route, b: unknown) => r.fulfill({ status: 200, headers: cors, body: JSON.stringify(b) });
const no = (r: Route, message: string) => r.fulfill({ status: 400, headers: cors, body: JSON.stringify({ code: 'P0001', message }) });
type Body = Record<string, unknown>;

const DAY = '2026-12-24';
const sess = (id: string, title: string) => ({ id, session_date: DAY, day: 'Thursday', title, status: 'open', bike_slots: null, event_kind: null, ride_kind: null });
const r = (id: string, n: number, name: string, x: Body = {}) => ({ id, queue_num: n, name, status: 'active', type_preference: 'Hybrid', size: 'S', height: 168, group_id: null, waiver: true, desk_note: null,
  checked_in_at: `${DAY}T16:50:00Z`, checked_out_at: null, assigned_bike_id: null, to_reserve: false, reserved: false, reserved_bike_no: null, bikes: [] as string[], problem: null, owes: false, ...x });
const bike = (id: string, n: number, status = 'available', x: Body = {}) => ({ id, name: `Hybrid S ${n}`, bike_number: n, type: 'Hybrid', counts_as: null, size: 'S', status, color_names: [], colors: [], location: null,
  frame_type: null, wheel_size: null, tag_uid: null, off_floor_why: null, check_due_why: null, holder: null, reports: 0, ...x });

// Off: the browser says so, and what the stubs would answer fails too.
const off = async (page: Page, db: { off: boolean }, v: boolean) => { db.off = v; await page.context().setOffline(v); };
async function crew(page: Page, lang = '') {
  const db = {
    rows: [r('wait1aa', 1, 'Sara'), r('wait2bb', 2, 'Lina'), r('ride3cc', 3, 'Omar', { bikes: ['bk-7'] })],
    bikes: [bike('bk-3', 3), bike('bk-7', 7, 'in-use', { holder: { booking: 'ride3cc', num: 3, name: 'Omar', session: DAY } })],
    ran: new Map<string, unknown>(), sent: [] as Body[], refuse: '', lose: false, off: false,
  };
  await page.clock.setFixedTime(new Date(`${DAY}T20:00:00+03:00`));
  await stubSupabase(page, { 'rpc:bikecrew_conf': { ok: true, check_all: false } } as never);
  await page.route('**/rest/v1/rpc/bikecrew_board*', (q) => { if (db.off) return q.abort('internetdisconnected'); const s = (q.request().postDataJSON() || {}).p_session; return ok(q, { today: DAY, session: s, sessions: [sess(DAY, 'First'), sess(DAY + '-b', 'Second')], rows: s === DAY ? db.rows : [] }); });
  await page.route('**/rest/v1/rpc/bikecrew_fleet*', (q) => db.off ? q.abort('internetdisconnected') : ok(q, db.bikes));
  await page.route('**/rest/v1/rpc/bikecrew_sync*', (q) => {
    if (db.off) return q.abort('internetdisconnected');
    const b = q.request().postDataJSON() as { p_op_id: string; p_fn: string; p_args: { p_booking: string; p_bike: string; p_to: string }; p_was: unknown };
    if (db.ran.has(b.p_op_id)) return ok(q, { ok: true, replayed: true });
    if (db.refuse && b.p_was !== null) return no(q, db.refuse);
    db.sent.push(b as never); db.ran.set(b.p_op_id, true);
    const row = db.rows.find((x) => x.id === b.p_args.p_booking), set = (id: string, status: string) => { const k = db.bikes.find((x) => x.id === id); if (k) k.status = status; };
    if (b.p_fn === 'give' && row) { row.bikes = [b.p_args.p_bike]; set(b.p_args.p_bike, 'in-use'); }
    if (b.p_fn === 'return' && row) { row.bikes.forEach((x) => set(x, 'available')); row.bikes = []; row.status = 'done'; }
    if (b.p_fn === 'status') set(b.p_args.p_bike, b.p_args.p_to);
    if (db.lose) { db.lose = false; return q.abort('failed'); } // it landed, and its answer was lost
    return ok(q, { ok: true });
  });
  await unlockStaff(page);
  await page.addInitScript((l) => { localStorage.setItem('cq_role', 'bikecrew'); if (l) localStorage.setItem('cq_lang', l); }, lang);
  await page.goto('/');
  await waitForSb(page);
  await expect(page.locator('#zk-body .zk-row')).toHaveCount(3);
  return db;
}
const line = (page: Page, n: number) => page.locator('#zk-body .zk-row').filter({ hasText: `#${n}` }).first();
const chip = (page: Page) => page.locator('#bcw-page #dq-chip');
const give = async (page: Page, n: number, no2: string) => { await line(page, n).getByRole('button', { name: 'Give bike' }).click(); await page.locator('#zk-bno').fill(no2); await page.locator('#zk-ok').click(); await expect(page.locator('#bcw-modal')).toHaveCount(0); };
const back = async (page: Page, n: number) => { await line(page, n).getByRole('button', { name: 'Take back' }).click(); await page.locator('#zk-ok').click(); await expect(page.locator('#bcw-modal')).toHaveCount(0); };

test.describe('@staff:bikecrew the crew’s phone without signal', () => {
  test('taps wait, marked, in order for a rider and a bike, through a session switch and a reload; each is sent once', async ({ page }) => {
    const db = await crew(page);
    await off(page, db, true);
    await back(page, 3); // Omar's 7 comes back, and goes to Sara; 3 to maintenance
    await expect(line(page, 3)).toContainText('Waiting to sync');
    await expect(line(page, 3)).toContainText('Bike back');
    await expect(line(page, 3).getByRole('button')).toHaveCount(0);
    await give(page, 1, '7');
    await expect(line(page, 1)).toContainText('Waiting to sync');
    await expect(line(page, 1)).toContainText('#7 Hybrid S 7');
    await page.locator('#zk-t-fleet').click();
    await page.locator('.zk-row[data-bike="bk-3"]').getByRole('button', { name: 'Maintenance' }).click();
    await expect(page.locator('.zk-row[data-bike="bk-3"]')).toContainText('Waiting to sync');
    await expect(page.locator('.zk-row[data-bike="bk-3"] .zk-st')).toHaveText('Maintenance');
    await expect(chip(page)).toContainText('3 unsynced');
    await expect(page.locator('#zk-err')).toContainText('saved on this phone only');
    await expect(page.locator('#zk-undo .zk-undo')).toHaveCount(0); // the server's Undo would take back something else
    // the second rider is not offered a bike given here already
    await page.locator('#zk-t-hand').click();
    await line(page, 2).getByRole('button', { name: 'Give bike' }).click();
    await expect(page.locator('#bcw-modal')).toContainText('No ready bike of this type and size.');
    await page.locator('#bcw-modal').getByRole('button', { name: 'Close' }).click();
    await page.locator('#zk-sess .toggle-btn').nth(1).click();
    await page.locator('#zk-sess .toggle-btn').first().click();
    await expect(line(page, 1)).toContainText('Waiting to sync');
    expect(db.sent).toHaveLength(0);
    // the page opened again while the link still drops every call: the taps are still there
    const drop = (q: Route) => q.abort('failed');
    await page.route('**/rest/v1/rpc/bikecrew_sync*', drop);
    await off(page, db, false);
    await page.reload();
    await waitForSb(page);
    await expect(chip(page)).toContainText('3 unsynced');
    await expect(line(page, 1)).toContainText('#7 Hybrid S 7');
    await page.unroute('**/rest/v1/rpc/bikecrew_sync*', drop);
    await page.clock.setFixedTime(new Date(`${DAY}T20:10:00+03:00`));
    await page.evaluate('_dqFlush()');
    await expect(chip(page)).toHaveCount(0);
    expect(db.sent.map((x) => [x.p_fn, x.p_was])).toEqual([['return', ['bk-7']], ['give', []], ['status', 'available']]);
    expect(db.sent[0].p_at).toBe(`${DAY}T17:00:00.000Z`); // the time of the tap, not of the sending
    await expect(line(page, 1)).toContainText('#7 Hybrid S 7');
    await expect(page.locator('#zk-body .dq-mark')).toHaveCount(0);
  });

  test('a call that landed and lost its answer is not run twice', async ({ page }) => {
    const db = await crew(page);
    db.lose = true;
    await give(page, 1, '3');
    await expect.poll(() => db.ran.size).toBe(1);
    await expect(chip(page)).toHaveCount(0, { timeout: 15000 });
    expect(db.sent).toHaveLength(1);
    await expect(line(page, 1)).toContainText('#3 Hybrid S 3');
  });

  test('an incident with no signal is kept and sent once, also when the signal goes while the form is open', async ({ page }) => {
    const db = await crew(page);
    await page.route('**/rest/v1/rpc/bikecrew_prep*', (q) => db.off ? q.abort('internetdisconnected') : ok(q, { ok: true, ticks: [] }));
    await page.route('**/rest/v1/rpc/bikecrew_incident_save*', (q) => q.abort('internetdisconnected'));
    const dlg = page.locator('#bcw-modal'), menu = await page.evaluate(`t('incdMenu')`) as string, kind = await page.evaluate(`t(BKI_K.fall)`) as string;
    await page.evaluate(`(()=>{const B=_bcw();B.inc=true;_bcwPaint();})()`);
    const save = async () => { await dlg.locator('#zk-note').fill('Wet corner'); await dlg.locator('#zk-ok').click(); await expect(dlg).toHaveCount(0); await expect(chip(page)).toBeVisible(); };
    await page.locator('#zk-inc').getByRole('button', { name: menu }).click();
    await expect(dlg).toBeVisible();
    await off(page, db, true);
    await page.evaluate(`(()=>{const D=_bcw().dlg;D.np=true;})()`);
    await dlg.locator('#incq-k-fall').click();
    await expect(dlg.locator('#zk-ok')).toBeEnabled(); // the kind tapped is still picked
    await save();
    await page.locator('#zk-inc').getByRole('button', { name: menu }).click();
    await dlg.getByRole('button', { name: kind }).first().click();
    await save();
    await off(page, db, false);
    await expect.poll(() => db.sent.filter((x) => x.p_fn === 'incident').length, { timeout: 20000 }).toBe(2);
    await expect(chip(page)).toHaveCount(0, { timeout: 15000 });
  });

  test('another phone was first: nothing is written over, a person sees what stands now and decides', async ({ page }) => {
    const db = await crew(page);
    await off(page, db, true);
    await give(page, 1, '3');
    db.refuse = 'BIKE_CREW_CHANGED: #9 Hybrid S 9';
    await off(page, db, false);
    await page.evaluate('_dqFlush()');
    await expect(line(page, 1)).toContainText('Needs attention: Another phone changed this rider’s bike first. Now: #9 Hybrid S 9.');
    await expect(line(page, 1).getByRole('button', { name: 'Give bike' })).toBeVisible(); // the row reads as the server has it
    expect(db.sent).toHaveLength(0);
    await chip(page).click();
    const d = page.locator('#dq-modal');
    await expect(d.locator('.dq-row')).toContainText('Give bike · #1 Sara · #3 Hybrid S 3');
    await d.locator('.dq-row').getByRole('button', { name: 'Retry' }).click();
    await expect.poll(() => db.sent.length).toBe(1);
    expect(db.sent[0].p_was).toBeNull(); // a person said so: as it is
    await expect(chip(page)).toHaveCount(0);
  });

  test('Discard drops the tap, and the board reads as the server has it', async ({ page }) => {
    const db = await crew(page);
    await off(page, db, true);
    await give(page, 1, '3');
    await chip(page).click();
    await page.locator('#dq-modal .dq-row').getByRole('button', { name: 'Discard' }).click();
    await page.locator('#confirm-modal').getByRole('button', { name: 'Discard' }).click();
    await expect(chip(page)).toHaveCount(0);
    await expect(line(page, 1).getByRole('button', { name: 'Give bike' })).toBeVisible();
    await off(page, db, false);
    await page.evaluate('_dqFlush()');
    expect(db.sent).toHaveLength(0);
  });

  test('in Arabic', async ({ page }) => {
    const db = await crew(page, 'ar');
    await off(page, db, true);
    await line(page, 3).locator('.btn-primary').click();
    await page.locator('#zk-ok').click();
    await expect(line(page, 3)).toContainText('أُعيدت الدراجة');
    await expect(page.locator('#zk-err')).toContainText('محفوظ على هذا الهاتف فقط');
  });
});

const TODAY = '2099-02-10';
const lockers = ['1', '2', '3'].map((c) => ({ id: 'L' + c, code: c, status: c === '3' ? 'out' : 'available', note: '', created_at: '2099-01-01T09:00:00Z' }));
const rent = (id: string, name: string, x: Body) => ({ id, day: TODAY, period: 'late', booking_id: null, session_id: 's1', customer_id: null, name, locker_id: null, price: 10, on_bill: true, status: 'reserved', created_at: '2099-02-09T10:00:00Z', created_by: 'rider', ...x });
async function lk(page: Page) {
  const db = { off: false, rows: [rent('R1', 'Rana Rider', { locker_id: 'L1', status: 'in_use' }), rent('R2', 'Omar Other', { locker_id: 'L2' }), rent('R3', 'Hala Third', {})] as Body[], sent: [] as Body[], refuse: '' };
  await page.clock.setFixedTime(new Date(`${TODAY}T20:30:00+03:00`));
  await stubSupabase(page, { sessions: [{ id: 's1', day: 'Tuesday', session_date: TODAY, capacity: 40, status: 'open', created_at: 1, lockers: true, bike_slots: '{"_time":"21:00 - 23:00","_total":40}' }], customers: [], queue_entries: [], bikes: [], lockers });
  await page.route('**/rest/v1/locker_rentals*', (q) => db.off ? q.abort('internetdisconnected') : q.request().method() === 'GET' ? ok(q, db.rows) : q.fallback());
  await page.route('**/rest/v1/rpc/staff_locker_key*', (q) => {
    if (db.off) return q.abort('internetdisconnected');
    const b = q.request().postDataJSON() as { p_act: string; p_rental: string; p_code: string; p_was: string | null };
    if (db.refuse && b.p_was !== null) return no(q, db.refuse);
    db.sent.push(b);
    const x = db.rows.find((y) => y.id === b.p_rental)!;
    if (b.p_act === 'give') Object.assign(x, { status: 'in_use', locker_id: 'L' + b.p_code }); else x.status = 'returned';
    return ok(q, { ok: true, code: b.p_code });
  });
  await unlockStaff(page);
  await page.goto('/');
  await waitForSb(page);
  await page.evaluate(`setStaffTab('lockers')`);
  await expect(page.locator('.lk-tile')).toHaveCount(3);
  return db;
}
const tile = (page: Page, c: string) => page.locator('.lk-tile').filter({ has: page.locator('.lk-t-code', { hasText: c }) });
const lkChip = (page: Page) => page.locator('#tab-lockers #dq-chip');

test.describe('@staff:lockers keys without signal', () => {
  test('a key taken back and the same locker given on wait, marked, and are sent once in that order', async ({ page }) => {
    const db = await lk(page);
    await off(page, db, true);
    await tile(page, '1').click();
    await page.locator('#lk-modal').getByRole('button', { name: 'Hand back' }).click();
    await expect(tile(page, '1')).toContainText('Waiting to sync');
    await expect(page.locator('#toast-container')).toContainText('Locker 1 handed back · Saved on this device');
    await page.locator('#lk-modal .lk-sh-pick', { hasText: 'Hala Third' }).click(); // free again here: to the next rider
    await expect(page.locator('#lk-modal .lk-sh-row')).toContainText('Hala Third');
    await page.locator('#lk-modal .x-close').click();
    await page.locator('.lk-res-row', { hasText: 'Omar Other' }).getByRole('button', { name: 'Give key' }).click();
    await expect(tile(page, '2')).toContainText('Omar Other');
    await expect(tile(page, '2')).toContainText('Waiting to sync');
    await expect(lkChip(page)).toContainText('3 unsynced');
    expect(db.sent).toHaveLength(0);
    await off(page, db, false);
    await page.evaluate('_dqFlush()');
    await expect(lkChip(page)).toHaveCount(0);
    expect(db.sent.map((x) => [x.p_act, x.p_rental, x.p_code, x.p_was])).toEqual([['back', 'R1', '1', 'in_use'], ['give', 'R3', '1', 'reserved'], ['give', 'R2', '2', 'reserved']]);
    await expect(tile(page, '1')).toContainText('Hala Third');
    await expect(page.locator('#tab-lockers .dq-mark')).toHaveCount(0);
  });

  test('without signal a taken locker and one out of service are refused at once', async ({ page }) => {
    const db = await lk(page);
    await off(page, db, true);
    for (const [c, words] of [['1', 'taken'], ['3', 'out of service'], ['8', 'No locker 8']]) {
      expect(await page.evaluate(`_lkGive('R3','${c}','${TODAY}')`)).toBe(false);
      await expect(page.locator('#toast-container')).toContainText(words);
    }
    await expect(lkChip(page)).toHaveCount(0);
  });

  test('another phone was first: said with what stands now, and nothing is written over', async ({ page }) => {
    const db = await lk(page);
    await off(page, db, true);
    await page.locator('.lk-res-row', { hasText: 'Omar Other' }).getByRole('button', { name: 'Give key' }).click();
    db.refuse = 'LOCKER_CHANGED: 2|cancelled';
    await off(page, db, false);
    await page.evaluate('_dqFlush()');
    await expect(lkChip(page)).toContainText('Needs attention');
    await expect(page.locator('.lk-res-row', { hasText: 'Omar Other' })).toContainText('Another phone changed this locker first. Now: 2 · Cancelled.');
    expect(db.sent).toHaveLength(0);
  });

  test('a page opened again without signal still has today’s lockers and the keys that wait', async ({ page }) => {
    const db = await lk(page);
    await off(page, db, true);
    await page.locator('.lk-res-row', { hasText: 'Omar Other' }).getByRole('button', { name: 'Give key' }).click();
    await expect(lkChip(page)).toBeVisible();
    await page.route('**/rest/v1/**', (q) => q.abort('failed'));
    await page.evaluate(`S._lk=null;_lkLoad(true)`); // what a fresh page starts from
    await expect(tile(page, '2')).toContainText('Waiting to sync');
  });
});
