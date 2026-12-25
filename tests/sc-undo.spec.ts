import { test, expect } from '@playwright/test';
import type { Page } from '@playwright/test';
import { stubSupabase, unlockStaff, waitForSb } from './helpers/supabase';

// Scanning and check-in round (2026-12-22), package undo.
// F08: Undo check-in is one server step, staff_undo_checkin (20261222230000): the status, the bikes, the arrival, the payment
// the check-in recorded and its deposit, from any device. The page sends the bike link it saw as a guard and paints what the
// server answers; a database without the function gets the older writes.
// F10: Save, check in later, the collection area, the waiver agreed at the desk and On the house go through the desk outbox
// (kinds later / area / waiver / house), counted by the header's chip, and sent once the connection is back; the house waits
// behind its check-in and goes with it when that check-in is discarded. Invented riders and bikes only.

const B42 = { id: 'b1', name: 'Road 042', bike_number: 42, type: 'Road', size: 'M', status: 'available', colors: ['#000000'], color_names: ['Black'] };
const B43 = { id: 'b2', name: 'Hybrid 043', bike_number: 43, type: 'Hybrid', size: 'M', status: 'in-use', colors: ['#ffffff'], color_names: ['White'] };
const SESSION = { id: 's0', day: 'Friday', session_date: '2099-02-10', capacity: 12, status: 'open', created_at: 1 };
const row = (id: string, n: number, name: string, extra: Record<string, unknown> = {}) => ({
  id, session_id: 's0', session_day: 'Friday', session_date: '2099-02-10', queue_num: n,
  name, phone: '', customer_id: null, group_id: null, status: 'waiting', paid: false,
  price: 57.5, walk_in: true, registered_at: `2099-01-01T10:0${n}:00Z`, type_preference: 'Hybrid', size: 'M', height: 176, ...extra,
});
const E1 = row('e1', 7, 'Rider Seven');
const E3 = row('e3', 9, 'Rider Nine', { status: 'active', assigned_bike_id: 'b2', checked_in_at: '2099-02-10T18:00:00Z', paid: true, pay_method: 'card' });

async function boot(page: Page, fx: Record<string, unknown> = {}) {
  await stubSupabase(page, { queue_entries: [E1, E3], sessions: [SESSION], bikes: [B42, B43], ...fx });
  await unlockStaff(page);
  await page.goto('/');
  await waitForSb(page);
  await page.waitForFunction('getQueue().length>0&&getBikes().length>0');
  await page.evaluate(`S.staffTab='queue';S.sfSession='s0';renderStaffQueue()`);
}
/** The bodies sent to one RPC, as the server got them. */
function rpcBodies(page: Page, fn: string) {
  const out: Record<string, unknown>[] = [];
  page.on('requestfinished', (r) => {
    if (r.url().includes('/rest/v1/rpc/' + fn)) { try { out.push(r.postDataJSON()); } catch { /* none */ } }
  });
  return out;
}
/** Every PATCH to queue_entries, with its address. */
function rowPatches(page: Page) {
  const out: { url: string; body: Record<string, unknown> }[] = [];
  page.on('request', (r) => {
    if (r.method() === 'PATCH' && r.url().includes('/rest/v1/queue_entries')) out.push({ url: decodeURIComponent(r.url()), body: r.postDataJSON() });
  });
  return out;
}
const chip = (page: Page) => page.locator('#tab-queue #dq-chip');
const flushNow = (page: Page) => page.evaluate(`_dqEdit(l=>l.forEach(o=>{o.next=0}),true).then(()=>_dqFlush())`);

test.describe('@staff:checkin sc undo', () => {
  test('F08 Undo check-in is one server call: payment and deposit put back, and the redo puts the payment on again', async ({ page }) => {
    // the server's step, as the database takes it: the row and the bike change, so the page's re-read after it agrees
    const e3 = { ...E3 }, b2 = { ...B43 };
    await boot(page, { queue_entries: [E1, e3], bikes: [B42, b2] });
    await page.route(/\/rest\/v1\/rpc\/staff_undo_checkin/, async (route) => {
      Object.assign(e3, { status: 'waiting', assigned_bike_id: null, checked_in_at: null, paid: false, pay_method: null });
      b2.status = 'available';
      await route.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*', 'content-type': 'application/json' }, body: JSON.stringify({
        ok: true, noop: false, to: 'waiting', wn: null, bikes: ['b2'], checked_in_at: '2099-02-10T18:00:00Z', by: 'Desk', reserved: null,
        pay: { paid: false, pay_method: null }, pay_was: { paid: true, pay_method: 'card' }, pay_kept: null,
        deposit: { id: 'd1', amount: 200, method: 'cash' },
      }) });
    });
    const calls = rpcBodies(page, 'staff_undo_checkin');
    const patches = rowPatches(page);
    await page.evaluate(`doUndoCheckin('e3')`);
    await expect.poll(() => calls.length).toBe(1);
    expect(calls[0]).toMatchObject({ p_booking_id: 'e3', p_bike: 'b2', p_to: 'waiting' });
    expect(calls[0].p_op_id).toBeTruthy();
    // the server did the writes: the page sent none of its own for the row
    expect(patches.filter((p) => p.body.status !== undefined)).toHaveLength(0);
    const e = await page.evaluate(`(({status,paid,pay_method,assignedBikeId})=>({status,paid,pay_method,assignedBikeId}))(_qGet('e3'))`);
    expect(e).toMatchObject({ status: 'waiting', paid: false, pay_method: null, assignedBikeId: null });
    expect(await page.evaluate(`getBikes().find(b=>b.id==='b2').status`)).toBe('available');
    // the cash deposit is said, so the desk hands it back
    await expect(page.locator('#toast, .toast').filter({ hasText: 'Deposit' }).first()).toBeVisible();
    // the redo (the topbar's Undo of this undo) puts the payment the server took off back on
    await page.waitForFunction('S.undoStack.length>0');
    await page.evaluate('S.undoStack[S.undoStack.length-1].fn()');
    await expect.poll(() => patches.some((p) => p.body.paid === true && p.body.pay_method === 'card' && /eq\.active/.test(p.url))).toBe(true);
  });

  test('F08 the redo by an account that may undo but is no admin says the deposit stays handed back (full review 2026-12-25, lens-roles#1)', async ({ page }) => {
    const e3 = { ...E3 }, dep: string[] = [];
    await boot(page, { queue_entries: [E1, e3] });
    await page.evaluate(`S.staffRole='frontdesk'`);
    page.on('request', (r) => { if (r.method() === 'PATCH' && r.url().includes('/rest/v1/deposits')) dep.push(r.url()); });
    await page.route(/\/rest\/v1\/rpc\/staff_undo_checkin/, async (route) => {
      Object.assign(e3, { status: 'waiting', assigned_bike_id: null, checked_in_at: null });
      await route.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*', 'content-type': 'application/json' }, body: JSON.stringify({
        ok: true, noop: false, to: 'waiting', wn: null, bikes: ['b2'], checked_in_at: '2099-02-10T18:00:00Z', by: 'Desk', reserved: null, pay: null, pay_was: null, pay_kept: null,
        deposit: { id: 'd1', amount: 200, method: 'cash' } }) });
    });
    await page.evaluate(`doUndoCheckin('e3')`);
    await page.waitForFunction('S.undoStack.length>0');
    await page.evaluate('S.undoStack[S.undoStack.length-1].fn()');
    await expect(page.locator('#toast, .toast').filter({ hasText: 'still recorded as returned' }).first()).toBeVisible();
    expect(dep).toHaveLength(0);
  });

  test('F08 a rider another desk moved meanwhile is left as they are', async ({ page }) => {
    await boot(page, { 'rpc:staff_undo_checkin': { ok: true, noop: true, lost: true, status: 'active' } });
    const patches = rowPatches(page);
    const r = await page.evaluate(`doUndoCheckin('e3')`);
    expect(r).toBe(false);
    expect(patches).toHaveLength(0);
    expect(await page.evaluate(`_qGet('e3').status`)).toBe('active');
  });

  test('F08 a database without staff_undo_checkin gets the older writes', async ({ page }) => {
    await boot(page);
    const patches = rowPatches(page);
    await page.evaluate(`doUndoCheckin('e3')`);
    await expect.poll(() => patches.some((p) => p.body.status === 'waiting' && /eq\.active/.test(p.url))).toBe(true);
  });

  test('F10 Save, check in later made offline waits in the outbox and is sent guarded when back online', async ({ page, context }) => {
    await boot(page);
    const patches = rowPatches(page);
    await context.setOffline(true);
    await page.evaluate(`showCheckinModal('e1')`);
    await page.evaluate(`S._ciPaid='card';S._ciPayPicked='e1';applyCheckinChanges()`);
    await expect(chip(page)).toContainText('1 unsynced');
    expect(await page.evaluate(`_DQ.map(o=>o.kind)`)).toEqual(['later']);
    expect(await page.evaluate(`_qGet('e1').paid`)).toBe(true);
    expect(await page.evaluate(`_qGet('e1').status`)).toBe('waiting');
    expect(patches).toHaveLength(0);
    await context.setOffline(false);
    await flushNow(page);
    await expect(chip(page)).toHaveCount(0);
    const sent = patches.find((p) => p.body.paid === true);
    expect(sent).toBeTruthy();
    expect(sent!.url).toContain('status=in.(waiting,waitlist)');
  });

  test('F10 the collection area and the waiver agreed offline are kept and sent', async ({ page, context }) => {
    await boot(page, { 'rpc:staff_collect_set': { ok: true }, 'rpc:staff_record_waiver': { ok: true } });
    const area = rpcBodies(page, 'staff_collect_set');
    const wv = rpcBodies(page, 'staff_record_waiver');
    await context.setOffline(true);
    // the pick is held until the check-in or the save lands (F07), then goes through the outbox (F10)
    await page.evaluate(`_ciAreaPick('e1','road')`);
    expect(await page.evaluate(`_qGet('e1').collectArea||null`)).toBeNull();
    await page.evaluate(`_ciAreaCommit(_qGet('e1'))`);
    expect(await page.evaluate(`_qGet('e1').collectArea`)).toBe('road');
    await page.evaluate(`_waiverVersionFor=()=> 'v9';S._dkYWv={id:'e1',ids:['e1'],lang:'en',ok:true,busy:false,err:''};_dkYWvGo()`);
    await expect(chip(page)).toContainText('2 unsynced');
    expect(await page.evaluate(`_DQ.map(o=>o.kind)`)).toEqual(['area', 'waiver']);
    expect(await page.evaluate(`_qGet('e1').waiverVersion`)).toBe('v9');
    expect(area).toHaveLength(0);
    await context.setOffline(false);
    await flushNow(page);
    await expect(chip(page)).toHaveCount(0);
    expect(area[0]).toMatchObject({ p_id: 'e1', p_area: 'road' });
    expect(wv[0]).toMatchObject({ p_entry_ids: ['e1'], p_version: 'v9' });
  });

  test('F10 On the house at an offline check-in waits behind it, is sent after it, and goes with it on Discard', async ({ page, context }) => {
    await boot(page, { 'rpc:staff_set_house': { ok: true, id: 'e1' } });
    const ci = rpcBodies(page, 'staff_checkin');
    const house = rpcBodies(page, 'staff_set_house');
    await context.setOffline(true);
    await page.evaluate(`showCheckinModal('e1')`);
    await page.evaluate(`S._ciPaid='house';S._ciPayPicked='e1';confirmCheckinModal()`);
    await page.waitForFunction(`_DQ.length===2`);
    expect(await page.evaluate(`_DQ.map(o=>o.kind)`)).toEqual(['checkin', 'house']);
    await expect(chip(page)).toContainText('2 unsynced');
    expect(await page.evaluate(`(({paid,price})=>({paid,price}))(_qGet('e1'))`)).toEqual({ paid: true, price: 0 });

    // Discard the check-in: the house queued after it goes too (asked first)
    await page.evaluate(`askConfirm=async()=>true;_dqDiscard(_DQ[0].oid)`);
    await page.waitForFunction(`_DQ.length===0`);

    // again, and this time it is sent: the check-in first, then the house
    await page.evaluate(`showCheckinModal('e1')`);
    await page.evaluate(`S._ciPaid='house';S._ciPayPicked='e1';confirmCheckinModal()`);
    await page.waitForFunction(`_DQ.length===2`);
    await context.setOffline(false);
    await flushNow(page);
    await expect(chip(page)).toHaveCount(0);
    expect(ci).toHaveLength(1);
    expect(house).toHaveLength(1);
    expect(house[0]).toMatchObject({ p_booking_id: 'e1', p_on: true });
  });
});
