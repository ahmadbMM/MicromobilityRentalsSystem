import { test, expect, type Page } from '@playwright/test';
import { stubSupabase, unlockStaff, waitForSb } from './helpers/supabase';

// Approvals (2026-10-09, migration 20261009163000): "PIN for every operator" and "a manager over
// X SAR" for refunds, on-the-house and price cuts. The keypad asks an approver named in Settings,
// and the RPC carries that approver's token; the server checks the same rules.

type Call = { name: string; body: Record<string, unknown> };
const rpcs = (page: Page) => {
  const calls: Call[] = [];
  page.on('request', (r) => { const m = r.url().match(/\/rest\/v1\/rpc\/([^/?]+)/); if (m) { let body = {}; try { body = r.postDataJSON(); } catch { /* none */ } calls.push({ name: m[1], body }); } });
  return calls;
};
const ops = [{ name: 'Spec Staff', has_pin: false }, { name: 'Huda', has_pin: true }, { name: 'Omar', has_pin: true }];
async function boot(page: Page, biz: Record<string, unknown>, fx: Record<string, unknown> = {}) {
  await stubSupabase(page, { sessions: [], queue_entries: [], bikes: [], 'rpc:staff_operator_list': ops, ...fx });
  await unlockStaff(page);
  await page.goto('/');
  await waitForSb(page);
  await page.evaluate(`S._opPins=${JSON.stringify(ops)};S._opPinsAt=Date.now();S._staffAuthed=true;S.staffOptions={biz:${JSON.stringify(biz)}};_listOk.opts=true;_bizFromOpts();window.__ans=undefined;`);
}

test.describe('@staff:approvals', () => {
  test('without the setting an operator with no PIN still approves', async ({ page }) => {
    await boot(page, {});
    expect(await page.evaluate(`_pinApprove('Void')`)).toBe(true);
  });

  test('PIN for every operator: one with no PIN cannot approve', async ({ page }) => {
    await boot(page, { pin_all: true });
    expect(await page.evaluate(`_pinApprove('Void')`)).toBe(false);
    await expect(page.locator('.toast').last()).toContainText('You need a PIN to approve this');
  });

  test("a refund over the limit asks a manager's PIN and the RPC carries the manager's token", async ({ page }) => {
    await boot(page, { mgr_over: 100, mgr_for: { refund: true }, approvers: ['Huda', 'Omar'] },
      { 'rpc:staff_pin_approve': { ok: true, required: true, token: 'mgr-tok' }, 'rpc:staff_refund_receipt': { ok: true, receipt_id: 'r1', count: 1, items: [] } });
    const calls = rpcs(page);
    await page.evaluate(`window.__ans=undefined;_salesRefund('r1',[{id:'x',receipt_id:'r1',qty:2,price:80,pay:'paid'}],'Refund').then(v=>{window.__ans=v;});0`);
    const gate = page.locator('#op-gate-modal .op-gate');
    await expect(gate).toContainText('Manager approval: Refund');
    await expect(gate.locator('.opg-name')).toHaveText([/Huda/, /Omar/]);
    await gate.locator('.opg-name', { hasText: 'Omar' }).click();
    await page.evaluate(`_opgKey('1');_opgKey('2');_opgKey('3');_opgKey('4')`);
    await expect.poll(() => calls.filter((c) => c.name === 'staff_refund_receipt').length).toBe(1);
    expect(calls.find((c) => c.name === 'staff_pin_approve')!.body).toMatchObject({ p_name: 'Omar', p_pin: '1234' });
    // sent under the manager whose token it carries: the server's _pin_ok matches a token to p_op, so the operator's
    // own name with the manager's token was refused whenever the operator had a PIN (bug hunt 2026-11-10)
    expect(calls.find((c) => c.name === 'staff_refund_receipt')!.body).toMatchObject({ p_op: 'Omar', p_approval: 'mgr-tok' });
  });

  test('MM Team lines charge nothing: a refund whose team lines pass the limit asks no manager (bug hunt 2026-12-09, app62-2)', async ({ page }) => {
    await boot(page, { mgr_over: 100, mgr_for: { refund: true }, approvers: ['Huda', 'Omar'] },
      { 'rpc:staff_refund_receipt': { ok: true, receipt_id: 'r2', count: 2, items: [] } });
    const calls = rpcs(page);
    await page.evaluate(`window.__ans=undefined;_salesRefund('r2',[{id:'a',receipt_id:'r2',qty:1,price:50,pay:'paid'},{id:'b',receipt_id:'r2',qty:2,price:80,pay:'team'}],'Refund').then(v=>{window.__ans=v;});0`);
    await expect.poll(() => calls.filter((c) => c.name === 'staff_refund_receipt').length).toBe(1);
    expect(calls.some((c) => c.name === 'staff_pin_approve')).toBe(false);
    await expect(page.locator('#op-gate-modal .op-gate')).toHaveCount(0);
  });

  test('under the limit, or for a kind not ticked, the usual approval stands', async ({ page }) => {
    await boot(page, { mgr_over: 100, mgr_for: { refund: true }, approvers: ['Huda'] });
    expect(await page.evaluate(`_pinApprove('Refund',{kind:'refund',amount:50})`)).toBe(true);
    expect(await page.evaluate(`_pinApprove('House',{kind:'house',amount:500})`)).toBe(true);
  });

  // The user, 2026-12-25: an item given away at the till over the limit is recorded and flagged, never refused.
  test('an item on the house over the limit goes in the cart with no manager, and Exceptions lists it apart', async ({ page }) => {
    const sale = (id: string, x: object) => ({ id, receipt_id: id, name: 'Jersey', category: 'Other', qty: 1, price: 150, pay: 'house', created_at: '2099-02-10T18:00:00.000Z', sold_by_name: 'Spec Staff', ...x });
    await boot(page, { mgr_over: 100, mgr_for: { house: true }, approvers: ['Huda'] },
      { cashier_sales: [sale('h1', {}), sale('h2', { price: 60 }), sale('h3', { qty: 2, price: 60 }), sale('h4', { sold_by_name: 'Huda' })] });
    await page.evaluate(`(async()=>{setStaffTab('cashier');S._ctItem='__custom__';S._ctName='Jersey';S._ctQty='1';S._ctAmt='150';S._ctPay='house';await _ctCartAdd();})()`);
    await expect(page.locator('#op-gate-modal .op-gate')).toHaveCount(0);
    expect(await page.evaluate(`S._ctCart.map(l=>[l.name,l.price,l.pay])`)).toEqual([['Jersey', 150, 'house']]);
    expect(await page.evaluate(`_mgrNeeded({kind:'house',amount:150})`)).toBe(true); // a ride on the house still asks
    await page.evaluate(`_exS().from='2099-02-01';_exS().to='2099-02-28';_exLoad()`);
    await page.waitForFunction(`Array.isArray(_exS().items)&&!_exS().busy`);
    expect(await page.evaluate(`[...new Set(_exS().items.filter(i=>/^house/.test(i.type)).map(i=>i.ref+' '+i.type+' '+i.amt))].sort()`)).toEqual(['h1 house_over 150', 'h2 house 60', 'h3 house_over 120', 'h4 house 150']);
    expect(await page.evaluate(`_exTypeName('house_over')`)).toBe('On the house, over the limit');
    await page.evaluate(`S.staffOptions={...S.staffOptions,biz:{}}`);
    expect(await page.evaluate(`_exTypes([]).some(x=>x[0]==='house_over')`)).toBe(false); // no limit set: no such column
  });

  test('no approver with a PIN: the action is refused and the page says why', async ({ page }) => {
    await boot(page, { mgr_over: 10, mgr_for: { price: true }, approvers: ['Spec Staff'] });
    expect(await page.evaluate(`_pinApprove('Price',{kind:'price',amount:40})`)).toBe(false);
    await expect(page.locator('.toast').last()).toContainText('no manager with a PIN');
  });

  test('the server asking for a manager (MANAGER_REQUIRED) brings the managers keypad', async ({ page }) => {
    await boot(page, { approvers: ['Huda'] }, { 'rpc:staff_pin_approve': { ok: true, required: true, token: 'tok-h' } });
    let n = 0;
    await page.route(/\/rest\/v1\/rpc\/staff_set_price/, (r) => {
      n++;
      if (n === 1) return r.fulfill({ status: 403, headers: { 'access-control-allow-origin': '*', 'content-type': 'application/json' }, body: JSON.stringify({ code: '42501', message: 'MANAGER_REQUIRED', details: null, hint: null }) });
      return r.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*', 'content-type': 'application/json' }, body: JSON.stringify({ ok: true }) });
    });
    await page.evaluate(`_gatedRpc('Price',a=>sb.rpc('staff_set_price',{p_booking_id:'q1',p_price:1,...a}),{kind:'price',amount:5});0`);
    const gate = page.locator('#op-gate-modal .op-gate');
    await expect(gate).toContainText('Manager approval');
    await page.evaluate(`_opgKey('1');_opgKey('2');_opgKey('3');_opgKey('4')`);
    await expect.poll(() => n).toBe(2);
  });
});

test.describe('@staff:approvals bug hunt 2026-11-18', () => {
  test("a manager's approval covers its own action only: another kind or more money asks again, and its call spends it", async ({ page }) => {
    await boot(page, { mgr_over: 100, mgr_for: { refund: true, house: true }, approvers: ['Huda'] },
      { 'rpc:staff_pin_approve': { ok: true, required: true, token: 'mgr-tok' }, 'rpc:staff_set_house': { ok: true } });
    const gate = page.locator('#op-gate-modal .op-gate');
    await page.evaluate(`window.__a=undefined;_pinApprove('House',{kind:'house',amount:150}).then(v=>{window.__a=v;});0`);
    await expect(gate).toContainText('Manager approval');
    await page.evaluate(`_opgKey('1');_opgKey('2');_opgKey('3');_opgKey('4')`);
    await expect.poll(() => page.evaluate('window.__a')).toBe(true);
    // the same action's own call, seconds later: no keypad
    expect(await page.evaluate(`_pinApprove('House',{kind:'house',amount:150})`)).toBe(true);
    // a refund of 2,000 in the same seconds is not what the manager approved
    await page.evaluate(`window.__b=undefined;_pinApprove('Refund',{kind:'refund',amount:2000}).then(v=>{window.__b=v;});0`);
    await expect(gate).toContainText('Manager approval: Refund');
    await page.evaluate(`_opgBack()`);
    await expect.poll(() => page.evaluate('window.__b')).toBe(false);
    // nor a dearer house
    await page.evaluate(`window.__c=undefined;_pinApprove('House',{kind:'house',amount:400}).then(v=>{window.__c=v;});0`);
    await expect(gate).toContainText('Manager approval');
    await page.evaluate(`_opgBack()`);
    await expect.poll(() => page.evaluate('window.__c')).toBe(false);
    // the approved house's call goes under the manager, and after it the approval is spent
    const calls = rpcs(page);
    await page.evaluate('_pinOk.at=Date.now()'); // its own call within the seconds it is held for, however slow this machine is
    expect(await page.evaluate(`_gatedRpc('House',a=>sb.rpc('staff_set_house',{p_booking_id:'q1',p_on:true,...a}),{kind:'house',amount:150}).then(r=>!!r&&!r.error)`)).toBe(true);
    expect(calls.find((c) => c.name === 'staff_set_house')!.body).toMatchObject({ p_op: 'Huda', p_approval: 'mgr-tok' });
    await page.evaluate(`window.__d=undefined;_pinApprove('House',{kind:'house',amount:150}).then(v=>{window.__d=v;});0`);
    await expect(gate).toContainText('Manager approval');
    await page.evaluate(`_opgBack()`);
    await expect.poll(() => page.evaluate('window.__d')).toBe(false);
  });

  test('PIN_REQUIRED reads the operator list again: a PIN set on another device brings the keypad', async ({ page }) => {
    // this device's list (read seconds ago) says no PIN; the server's says one was set since
    await boot(page, {}, { 'rpc:staff_operator_list': [{ name: 'Spec Staff', has_pin: true }], 'rpc:staff_pin_approve': { ok: true, required: true, token: 'op-tok' } });
    let n = 0;
    const sent: Record<string, unknown>[] = [];
    await page.route(/\/rest\/v1\/rpc\/staff_set_price/, (r) => {
      n++; sent.push(r.request().postDataJSON());
      if (n === 1) return r.fulfill({ status: 403, headers: { 'access-control-allow-origin': '*', 'content-type': 'application/json' }, body: JSON.stringify({ code: '42501', message: 'PIN_REQUIRED', details: null, hint: null }) });
      return r.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*', 'content-type': 'application/json' }, body: JSON.stringify({ ok: true }) });
    });
    await page.evaluate(`_gatedRpc('Price',a=>sb.rpc('staff_set_price',{p_booking_id:'q1',p_price:1,...a}));0`);
    const gate = page.locator('#op-gate-modal .op-gate');
    await expect(gate).toBeVisible();
    await page.evaluate(`_opgKey('1');_opgKey('2');_opgKey('3');_opgKey('4')`);
    await expect.poll(() => n).toBe(2);
    expect(sent[1]).toMatchObject({ p_op: 'Spec Staff', p_approval: 'op-tok' });
  });
});
