import { test, expect, type Page } from '@playwright/test';
import { stubSupabase, unlockStaff, loginCustomer, waitForSb } from './helpers/supabase';

// A problem with the bike during the ride (the owner's pick 27 of 2026-12-25; migration 20261227160000). Every rider checked in on
// one of our bikes has "Problem with the bike" on the ticket, with or without a bike number. Sent, the ticket says where to bring
// it and the crew has the request: a row on Bookings > Collection, the area's TV and the Bike crew's screen until Handed.
// Invented riders, a fixed clock, all Supabase traffic stubbed.

const DAY = '2099-02-01'; // a circuit night, 18:00 - 20:00 in Riyadh
const NOW = '2099-02-01T18:30:00+03:00';
const night = { id: DAY, day: 'Sunday', session_date: DAY, capacity: 20, status: 'open', created_at: 1, location: 'JCC', bike_slots: '{"_time":"18:00 - 20:00","_total":20}' };
type Row = Record<string, unknown>;
const bk = (o: Row = {}): Row => ({
  id: 'q1', session_id: DAY, session_date: DAY, session_day: 'Sunday', name: 'Spec Rider', customer_id: 'c1', queue_num: 7, status: 'active', paid: true, price: 75, height: 176, size: 'M',
  type_preference: 'Hybrid', registered_at: '2099-01-01T10:00:00Z', checked_in_at: '2099-02-01T14:20:00Z', assigned_bike_id: null, bike_report_at: null, bike_problem: null, collect_area: null,
  handed_at: null, handed_by: null, waiver_version: '2026-10-01', waiver_at: `${DAY}T10:00:00Z`, ...o,
});
const ask = (o: Row = {}): Row => ({ at: '2099-02-01T15:28:00.000Z', fault: 'gears', type: 'Hybrid', size: 'M', report: 3, ...o });
const json = (body: unknown, status = 200) => ({ status, headers: { 'access-control-allow-origin': '*', 'content-type': 'application/json' }, body: JSON.stringify(body) });

async function rider(page: Page, rows: Row[], at = NOW, answer?: (b: Row) => { body: unknown; status?: number } | null, sess: Row = night) {
  const calls: Row[] = [];
  await page.clock.setFixedTime(new Date(at));
  await stubSupabase(page, { sessions: [sess], 'rpc:list_sessions': [sess], bikes: [], customers: [], queue_entries: rows, 'rpc:my_bookings': rows } as never);
  await page.route('**/rest/v1/rpc/bike_report*', async (r) => {
    const b = (r.request().postDataJSON() || {}) as Row;
    calls.push(b);
    const a = answer && answer(b);
    if (a) return r.fulfill(json(a.body, a.status));
    const row = rows.find((x) => x.id === b.p_booking)!, iso = new Date(at).toISOString();
    row.bike_report_at = iso;
    row.bike_problem = { at: iso, fault: b.p_fault, type: row.type_preference, size: 'M', report: 3 };
    return r.fulfill(json({ ok: true, at: iso, problem: row.bike_problem }));
  });
  await loginCustomer(page, { id: 'c1', name: 'Spec Rider' });
  await page.goto('/');
  await waitForSb(page);
  await page.evaluate(`setCustTab('myrides')`);
  await expect(page.locator('#tab-myrides .ticket-card').first()).toBeVisible();
  return calls;
}
const tk = (page: Page) => page.locator('#tab-myrides .ticket-card').first();
const btn = (page: Page) => tk(page).locator('.brp-btn');
const line = (page: Page) => tk(page).locator('.brp-ask');
const dlg = (page: Page) => page.locator('#brp-modal [role="dialog"]');
const pick = (page: Page, name: string) => dlg(page).locator('.brp-opt', { hasText: name }).locator('input').check();
const send = (page: Page) => dlg(page).locator('.brp-send').click();

test.describe('@customer:bookings a problem with the bike during the ride', () => {
  test('without a bike number: sent as a request, the ticket says where to bring it, and a second tap opens the same one', async ({ page }) => {
    const calls = await rider(page, [bk()]);
    await expect(btn(page)).toHaveText('Problem with the bike');
    await expect(tk(page).locator('.rh-btn')).toHaveCount(1); // Need help? stands beside it, once
    expect(await tk(page).evaluate((el) => el.querySelector('.brp-row')!.nextElementSibling!.className)).toBe('rh-row');
    await btn(page).click();
    await expect(dlg(page).locator('.brp-opt')).toHaveText(['Brakes', 'Gears', 'Tyre', 'Chain', 'Saddle', 'Lights', 'Too small', 'Too big', 'Other']);
    await expect(dlg(page).locator('.brp-call')).toBeHidden();
    await pick(page, 'Too small');
    await send(page);
    await expect(dlg(page)).toHaveCount(0);
    expect(calls).toEqual([{ p_id: 'c1', p_token: 'tok-spec', p_booking: 'q1', p_fault: 'small', p_note: null, p_bike: null, p_swap: true }]);
    await expect(line(page)).toHaveText('Bring it to the Hybrid/Mountain areaWe will see what is free');
    await expect(btn(page)).toHaveCount(0);
    await line(page).click();
    await expect(dlg(page)).toContainText('Hybrid · Too small');
    await expect(dlg(page).locator('.brp-send')).toHaveCount(0); // nothing to send again
    await expect(dlg(page).locator('.brp-call')).toHaveAttribute('href', 'tel:+966566668818');
    await page.keyboard.press('Escape');
    await expect(dlg(page)).toHaveCount(0);
    // read back after a reload; ten minutes on another problem can be sent while the crew still has this one
    await page.reload();
    await waitForSb(page);
    await page.evaluate(`setCustTab('myrides')`);
    await expect(line(page)).toHaveCount(1);
    await expect(btn(page)).toHaveCount(0);
    await page.clock.setFixedTime(new Date('2099-02-01T18:41:00+03:00'));
    await page.evaluate('renderMyRides()');
    await expect(line(page)).toHaveCount(1);
    await expect(btn(page)).toHaveCount(1);
    expect(calls).toHaveLength(1);
  });

  test('a request the server already has is opened, not refused and not sent twice', async ({ page }) => {
    await rider(page, [bk()], NOW, () => ({ body: { ok: false, error: 'limit', at: ask().at, problem: ask() } }));
    await btn(page).click();
    await pick(page, 'Chain');
    await send(page);
    await expect(line(page)).toHaveCount(1);
    await line(page).click();
    await expect(dlg(page)).toContainText('Hybrid · Gears');
  });

  test('who sees it: not before check-in, not back, not on an own bike, not where no bikes are handed out', async ({ page }) => {
    await rider(page, [bk({ status: 'waiting', checked_in_at: null })]);
    await expect(btn(page)).toHaveCount(0);
    const set = (o: string) => page.evaluate(`Object.assign(S.queue.find(e=>e.id==='q1'),${o});renderMyRides()`);
    await set(`{status:'active',typePreference:'Own'}`);
    await expect(btn(page)).toHaveCount(0);
    await set(`{typePreference:'Hybrid'}`);
    await expect(btn(page)).toHaveCount(1);
    await set(`{status:'done',bikeProblem:${JSON.stringify(ask())}}`); // back: the request goes with it
    await expect(tk(page)).toBeVisible();
    await expect(btn(page)).toHaveCount(0);
    await expect(line(page)).toHaveCount(0);
    await page.evaluate(`S.sessions=S.sessions.map(s=>({...s,event_kind:'community',ride_kind:'yoga'}));Object.assign(S.queue.find(e=>e.id==='q1'),{status:'active',bikeProblem:null,typePreference:'None'});renderMyRides()`);
    await expect(btn(page)).toHaveCount(0);
  });

  test('Handed, another bike or the end of the night takes the line away, and the button is back for the next problem', async ({ page }) => {
    await rider(page, [bk({ bike_problem: ask() })]);
    await expect(line(page)).toHaveCount(1);
    await page.evaluate(`S.queue.find(e=>e.id==='q1').bikeProblem=${JSON.stringify(ask({ swap_done_at: '2099-02-01T15:29:00Z', done: 'handed' }))};renderMyRides()`);
    await expect(line(page)).toHaveCount(0);
    await expect(btn(page)).toHaveCount(1); // at once, also inside the ten minutes: the bike just handed may be no good either
    await page.evaluate(`S.queue.find(e=>e.id==='q1').bikeProblem=${JSON.stringify(ask())}`);
    await page.clock.setFixedTime(new Date('2099-02-01T20:31:00+03:00'));
    await page.evaluate('renderMyRides()');
    await expect(line(page)).toHaveCount(0);
  });

  test('the bike staff gave says the area: booked Hybrid, on a Road bike; a Kids bike goes where staff sent it', async ({ page }) => {
    await rider(page, [bk({ bike_problem: ask({ type: 'Road', size: 'L' }) })]);
    await expect(line(page)).toContainText('Bring it to the Road area');
    await page.evaluate(`Object.assign(S.queue.find(e=>e.id==='q1'),{bikeProblem:${JSON.stringify(ask({ type: 'Kids', size: 'Kids' }))}});renderMyRides()`);
    await expect(line(page)).toContainText('Bring it to bike collection');
    await page.evaluate(`S.queue.find(e=>e.id==='q1').collectArea='hm';renderMyRides()`);
    await expect(line(page)).toContainText('Bring it to the Hybrid/Mountain area');
  });

  test('two riders in one booking: whose bike is asked, each has a request of their own', async ({ page }) => {
    const calls = await rider(page, [bk(), bk({ id: 'q2', name: 'Maya Rider', queue_num: 8, type_preference: 'Road' })]);
    await btn(page).click();
    await expect(dlg(page).getByRole('radiogroup', { name: 'Whose bike?' }).locator('.brp-opt')).toHaveText(['Spec Rider · Hybrid', 'Maya Rider · Road']);
    await pick(page, 'Brakes');
    await send(page);
    await expect(dlg(page).locator('#brp-err')).toHaveText('Choose whose bike it is.');
    expect(calls).toHaveLength(0);
    await pick(page, 'Maya Rider');
    await send(page);
    await expect(line(page)).toHaveCount(1);
    await expect(line(page)).toContainText('Maya Rider');
    await expect(line(page)).toContainText('Bring it to the Road area');
    expect(calls[0]).toMatchObject({ p_booking: 'q2', p_fault: 'brakes' });
    await btn(page).click(); // the other rider's bike: nobody to choose any more
    await expect(dlg(page).locator('input[name="brp-bike"]')).toHaveCount(0);
    await pick(page, 'Tyre');
    await send(page);
    await expect(line(page)).toHaveCount(2);
    expect(calls[1]).toMatchObject({ p_booking: 'q1', p_fault: 'tyre' });
    await expect(btn(page)).toHaveCount(0);
  });

  test('no signal: the pop-up opens, offers Call us and never says it was sent', async ({ page, context }) => {
    const calls = await rider(page, [bk()]);
    await expect.poll(() => page.evaluate('typeof window._brpShow')).toBe('function'); // fetched as the button was drawn
    await context.setOffline(true);
    await btn(page).click();
    await expect(dlg(page).locator('.brp-call')).toBeVisible();
    await pick(page, 'Chain');
    await send(page);
    await expect(dlg(page).locator('#brp-err')).toHaveText('There is no signal, so nothing was sent.');
    expect(calls).toHaveLength(0);
    await expect(line(page)).toHaveCount(0);
    // back on the network the same pop-up sends it
    await context.setOffline(false);
    await page.evaluate('S._netDown=false');
    await send(page);
    await expect(line(page)).toHaveCount(1);
  });

  test('without the pop-up\'s file the tap opens Need help?, with Call us', async ({ page }) => {
    await page.route('**/bike-report.js*', (r) => r.abort());
    await rider(page, [bk()]);
    await btn(page).click();
    await expect(page.locator('#rh-modal .rh-call')).toBeVisible();
  });

  test('a refused or failed send says so with Call us, and the limit of a night is no "sent"', async ({ page }) => {
    let n = 0;
    await rider(page, [bk()], NOW, () => (++n === 1 ? { body: { code: 'XX000', message: 'boom' }, status: 500 } : { body: { ok: false, error: 'limit', at: null } }));
    await btn(page).click();
    await pick(page, 'Lights');
    for (let i = 0; i < 2; i++) {
      await send(page);
      await expect.poll(() => n).toBe(i + 1);
      await expect(dlg(page).locator('#brp-err')).toHaveText('We could not send it. Please try again.');
      await expect(dlg(page).locator('.brp-call')).toBeVisible();
      await expect(dlg(page).locator('.brp-send')).toBeEnabled();
    }
    await expect(line(page)).toHaveCount(0);
  });

  test('Handed at the desk reaches an open ticket by itself', async ({ page }) => {
    const rows = [bk({ bike_problem: ask() })];
    await page.clock.install({ time: new Date(NOW) });
    await rider(page, rows);
    await expect(line(page)).toHaveCount(1);
    rows[0].bike_problem = ask({ swap_done_at: '2099-02-01T15:30:00Z', done: 'handed' });
    await page.clock.resume();
    await page.clock.fastForward(31000);
    await expect(line(page)).toHaveCount(0);
    await expect(btn(page)).toHaveCount(1);
  });

  test('Arabic: the words, the direction and no masculine command', async ({ page }) => {
    await rider(page, [bk({ bike_problem: ask() })]);
    await page.evaluate(`setLang('ar')`);
    await expect(line(page)).toContainText('يُرجى إحضارها إلى منطقة الهجين/الجبلي');
    await line(page).click();
    await expect(dlg(page).locator('#brp-title')).toHaveText('مشكلة في الدراجة');
    expect(await dlg(page).evaluate((el) => getComputedStyle(el).direction)).toBe('rtl');
  });
});

// ── The desk: Bookings > Collection ─────────────────────────────────────────
async function desk(page: Page, rows: Row[], fail = false) {
  const calls: Row[] = [];
  await page.clock.setFixedTime(new Date(NOW));
  await stubSupabase(page, { sessions: [night], queue_entries: rows, bikes: [] } as never);
  await page.route('**/rest/v1/rpc/staff_swap_handed', async (r) => {
    const a = r.request().postDataJSON() as Row, q = rows.find((x) => x.id === a.p_id)!;
    calls.push(a);
    if (fail) return r.fulfill(json({ code: 'XX000', message: 'boom' }, 500));
    const bp = { ...(q.bike_problem as Row) };
    if (a.p_done) Object.assign(bp, { swap_done_at: '2099-02-01T15:30:00.000Z', done: 'handed' }); else { delete bp.swap_done_at; delete bp.done; }
    q.bike_problem = bp;
    if (a.p_done) q.handed_at = q.handed_at || '2099-02-01T15:30:00.000Z';
    return r.fulfill(json({ ok: true, bike_problem: bp, handed_at: q.handed_at, handed_by: null }));
  });
  await unlockStaff(page);
  await page.addInitScript(() => localStorage.setItem('cq_co_area', 'all'));
  await page.goto('/');
  await waitForSb(page);
  await page.waitForFunction('getQueue().length>0');
  await page.evaluate(`setStaffTab('queue',{sid:'${DAY}'});S.queueView='collect';renderStaffQueue()`);
  await expect(page.locator('#co-host')).toBeVisible();
  return calls;
}
const swaps = (page: Page) => page.locator('#co-host .co-swaps .co-row');

test.describe('@staff:bookings a rider who asked for another bike', () => {
  test('is a row of its own with the type, the size and the fault, on its area, until Handed; Undo opens it again', async ({ page }) => {
    const calls = await desk(page, [bk({ bike_problem: ask() }), bk({ id: 'q2', name: 'Road Rider', queue_num: 8, type_preference: 'Road', height: 182 })]);
    await expect(swaps(page)).toHaveCount(1);
    await expect(swaps(page)).toContainText('#7');
    await expect(swaps(page)).toContainText('Hybrid · M · Gears');
    await expect(page.locator('#co-host .co-list:not(.co-swaps) .co-row')).toHaveCount(1); // never twice: the waiting list has the other rider alone
    await page.locator('#co-host .co-areas .filter-pill', { hasText: 'Road area' }).click();
    await expect(swaps(page)).toHaveCount(0);
    await page.locator('#co-host .co-areas .filter-pill', { hasText: 'Hybrid/Mountain area' }).click();
    await swaps(page).getByRole('button', { name: 'Handed' }).click();
    await expect(swaps(page)).toHaveCount(0);
    expect(calls).toEqual([{ p_id: 'q1', p_done: true, p_by: 'Spec Staff' }]);
    const done = page.locator('#co-host .co-done .co-row').filter({ hasText: 'Spec Rider' });
    await done.getByRole('button', { name: 'Undo' }).click();
    await expect(swaps(page)).toHaveCount(1);
    expect(calls[1]).toMatchObject({ p_id: 'q1', p_done: false });
  });

  test('a request that arrives while the list is open shows without a reload; a return takes it away', async ({ page }) => {
    await desk(page, [bk({ handed_at: '2099-02-01T14:30:00Z' })]);
    await expect(swaps(page)).toHaveCount(0);
    const live = (o: Row) => page.evaluate(([r]) => { const w = window as never as { _rtMergeRow(p: unknown): unknown; _rtPaint(): void }; w._rtMergeRow({ eventType: 'UPDATE', table: 'queue_entries', new: r, old: { id: 'q1' } }); w._rtPaint(); }, [bk(o)]);
    await live({ handed_at: '2099-02-01T14:30:00Z', bike_problem: ask(), updated_at: '2099-02-01T15:28:00Z' });
    await expect(swaps(page)).toHaveCount(1);
    await live({ handed_at: '2099-02-01T14:30:00Z', bike_problem: ask(), status: 'done', checked_out_at: '2099-02-01T15:29:00Z', updated_at: '2099-02-01T15:29:00Z' });
    await expect(swaps(page)).toHaveCount(0);
  });

  test('a Handed that is not saved puts the row back and says so on it', async ({ page }) => {
    await desk(page, [bk({ bike_problem: ask() })], true);
    await swaps(page).getByRole('button', { name: 'Handed' }).click();
    await expect(swaps(page).locator('.co-err')).toContainText('Not saved. Try again.');
    await expect(swaps(page).getByRole('button', { name: 'Handed' })).toBeVisible();
  });
});

test.describe('@staff:bikecrew a rider who asked for another bike', () => {
  test('leads the hand-over list, once, and Handed is the crew\'s own', async ({ page }) => {
    const r = (id: string, n: number, x: Row = {}) => ({ id, queue_num: n, name: 'Sara', status: 'active', type_preference: 'Hybrid', size: 'M', height: 176, waiver: true, checked_in_at: `${DAY}T14:20:00Z`, bikes: [], owes: false, problem: null, ...x });
    const board = { today: DAY, session: DAY, sessions: [night], rows: [r('a1', 1), r('a2', 2, { name: 'Omar', problem: ask() })] as Row[] };
    const calls: Row[] = [];
    await page.clock.setFixedTime(new Date(NOW));
    await stubSupabase(page, { 'rpc:bikecrew_fleet': [] } as never);
    await page.route('**/rest/v1/rpc/bikecrew_board', (q) => q.fulfill(json(board)));
    await page.route('**/rest/v1/rpc/bikecrew_swap_done', (q) => { calls.push(q.request().postDataJSON() as Row); board.rows[1] = { ...board.rows[1], problem: null, bikes: ['x'] }; return q.fulfill(json({ ok: true, noop: false, log: 4 })); });
    await unlockStaff(page);
    await page.addInitScript(() => { localStorage.setItem('cq_role', 'bikecrew'); });
    await page.goto('/');
    await waitForSb(page);
    const row = page.locator('#bcw-page .zk-ask');
    await expect(row).toHaveCount(1);
    await expect(row).toContainText('#2 Omar');
    await expect(row).toContainText('Gears');
    await expect(page.locator('#bcw-page .zk-row').filter({ hasText: 'Omar' })).toHaveCount(1);
    await row.getByRole('button', { name: 'Handed' }).click();
    await expect(row).toHaveCount(0);
    expect(calls).toEqual([{ p_booking: 'a2' }]);
    await expect(page.locator('#zk-undo')).toContainText('Handed #2');
  });
});

test.describe('@staff:workshop the same fault on the same bikes', () => {
  test('a report without a bike number reads as its type and size, and faults that repeat are counted', async ({ page }) => {
    const rep = (id: number, x: Row = {}) => ({ id, created_at: '2099-02-01T15:00:00Z', bike_id: null, booking_id: null, customer_id: null, session_id: DAY, fault: 'gears', note: null, status: 'open', resolved_at: null, resolved_by: null, updated_at: '2099-02-01T15:00:00Z', bike_type: 'Hybrid', bike_size: 'M', ...x });
    await page.clock.setFixedTime(new Date(NOW));
    await stubSupabase(page, { sessions: [night], queue_entries: [bk()], bikes: [], workshop_jobs: [], workshop_job_events: [], bike_reports: [rep(1), rep(2), rep(3, { status: 'resolved' }), rep(4, { fault: 'small', status: 'resolved' })] } as never);
    await unlockStaff(page);
    await page.goto('/');
    await waitForSb(page);
    await page.evaluate(`setStaffTab('workshop')`);
    await page.locator('#tab-workshop [data-ws-filter="reports"]').click();
    await expect(page.locator('#ws-list .wsr-row[data-br-id="1"] .ca-name')).toHaveText('Hybrid M · Gears');
    await expect(page.locator('#ws-list .wsr-row[data-br-id="4"] .ca-name')).toHaveText('Hybrid M · Too small');
    await expect(page.locator('#ws-list .wsr-sum li')).toHaveText(['Gears · Hybrid M 3']);
  });
});

test.describe('@build the TV of a collection area', () => {
  test('a rider who asked for another bike is marked SWAP: number, first name, type and size', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('mm_tv_token', 'tok-0123456789abcdef0123456789'));
    await page.route('**://*.supabase.co/**', (r) => r.request().method() === 'OPTIONS' ? r.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' } })
      : r.fulfill(json({ state: 'paired', etag: 'e1', now: '2099-02-01T15:30:00Z', area: 'hm', label: null, sessions: [{ id: DAY, title: 'Sunday night', title_ar: null, date: DAY, day: 'Sunday' }], chart: null, kids_max: 144,
        rows: [{ id: 'q1s', n: 7, name: 'Omar', type: 'Hybrid', size: 'M', at: '2099-02-01T15:28:00.000Z', area: 'hm', sid: DAY, swap: true }, { id: 'k1s', n: 9, name: 'Lina', type: 'Kids', size: 'Kids', at: '2099-02-01T15:29:00.000Z', area: null, sid: DAY, swap: true },
          { id: 'q5', n: 12, name: 'Nour', h: 168, type: 'Mountain', size: 'S', at: '2099-02-01T15:29:30.000Z', pos: 1, of: 1, area: 'hm', sid: DAY }] })));
    await page.goto('/display.html');
    const row = (n: number) => page.locator('.tv-row').filter({ hasText: `#${n}` });
    await expect(row(7).locator('.tv-swap')).toContainText('SWAP');
    await expect(row(7).locator('.tv-name')).toHaveText('Omar');
    await expect(row(7).locator('.tv-size')).toHaveText('M');
    await expect(row(9).locator('.tv-size')).toHaveClass(/tv-kids/);
    await expect(row(12).locator('.tv-swap')).toHaveCount(0);
  });
});
