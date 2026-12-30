import { test, expect, type Page } from '@playwright/test';
import { stubSupabase, unlockStaff, waitForSb } from './helpers/supabase';

// What each night cost and what it left (Analytics, and the Costs box on a session; 2026-12-31, migration 20261231170600):
// admins only, the kinds of cost are the owner's list, and no "left" is shown for a night whose costs are not known.

const TODAY = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Riyadh' });
const A = `${TODAY}-a`, B = `${TODAY}-b`;
const sess = (id: string, time: string) => ({ id, session_date: TODAY, day: 'Friday', status: 'open', capacity: 40, created_at: 1, bike_slots: JSON.stringify({ _time: time, _total: 40 }) });
const ride = (id: string, n: number, s: string) => ({ id, session_id: s, session_day: 'Friday', session_date: TODAY, queue_num: n, name: 'Rider ' + 'ABCD'[n], phone: `055000000${n}`, type_preference: 'Road', size: 'M', status: 'done', paid: true, pay_method: 'card', price: 100, registered_at: `${TODAY}T00:0${n}:00Z` });
type Fx = Record<string, unknown>;
async function staff(page: Page, fx: Fx = {}, kinds: string[] | null = ['Marshals'], lang = 'en') {
  await stubSupabase(page, { sessions: [sess(A, '19:00 - 20:00'), sess(B, '21:00 - 23:00')], queue_entries: [ride('e1', 1, A), ride('e2', 2, A), ride('e3', 3, B)], bikes: [], staff_options: kinds ? [{ key: 'biz', value: { cost_kinds: kinds } }] : [], ...fx });
  await page.addInitScript((l) => { try { localStorage.setItem('cq_lang', l); } catch { /* storage off */ } }, lang);
  await unlockStaff(page);
  await page.goto('/');
  await waitForSb(page);
  await page.waitForFunction('getQueue().length>2');
  await page.evaluate((k) => { (window as unknown as { __k: unknown }).__k = k; }, kinds);
  await page.evaluate(`S._staffAuthed=true;S.staffRole='admin';S.staffOptions={biz:__k?{cost_kinds:__k}:{}};_listOk.opts=true;if(!_qWholeAt)_qWholeAt=Date.now();_bizFromOpts()`);
}
const costs = (v: Fx) => ({ 'rpc:staff_night_costs': { ok: true, costs: [], crew: [], loose: { h: 0, pay: 0 }, ...v } });
const open = (page: Page) => page.evaluate(`setStaffTab('analytics');setAnView('nights')`);
const row = (page: Page, i: number) => page.locator('#an-nights-host .ncs-row').nth(i);

test.describe('@staff:analytics what each night left', () => {
  test('a night with its costs written says what it left; the other has none, and the total says for how many it is known', async ({ page }) => {
    await staff(page, costs({ costs: [{ s: A, k: 'Marshals', a: 60, by: 'Spec', at: TODAY }], crew: [{ s: A, h: 4, pay: 80, norate: [] }] }));
    await open(page);
    expect(new URL(page.url()).pathname).toBe('/analytics/nights');
    const a = page.locator('#an-nights-host .ncs-row', { hasText: '200' }).first();
    await expect(a).toContainText('140');
    await expect(a).toContainText('60');
    const b = page.locator('#an-nights-host .ncs-row', { hasText: 'No cost written' });
    await expect(b).toHaveCount(1);
    await expect(b.locator('.ncs-c').last()).toContainText('—');
    await expect(page.locator('#an-nights-host .ncs-figs')).toContainText('Known for 1 of 2');
    // the money is the one the other pages count
    expect(await page.evaluate(`_moneyIn(['${A}'])`)).toBe(200);
    for (const [name, n] of [['Kinds of ride', 1], ['Months', 1]] as const) {
      const p = page.locator('#an-nights-host .filter-pill', { hasText: name });
      if (await p.count()) { await p.click(); await expect(page.locator('#an-nights-host .ncs-row')).toHaveCount(n); }
    }
  });

  test('somebody with no hourly rate is named, never counted as nothing', async ({ page }) => {
    await staff(page, costs({ costs: [{ s: A, k: 'Marshals', a: 60, by: 'Spec', at: TODAY }], crew: [{ s: A, h: 4, pay: 0, norate: ['Crew Person'] }] }));
    await open(page);
    const a = page.locator('#an-nights-host .ncs-row', { hasText: 'No hourly rate: Crew Person' });
    await expect(a).toHaveCount(1);
    await expect(a.locator('.ncs-c').last()).toContainText('—');
    // with nothing else written the night's costs are not known, and are not 0
    expect(await page.evaluate(`_ncsOf(_sessGet('${A}'),{costs:[],crew:[{s:'${A}',h:4,pay:0,norate:['Crew Person']}]}).cost`)).toBeNull();
  });

  test('with no kinds named the page says so and opens the list in Settings', async ({ page }) => {
    await staff(page, {}, null);
    await open(page);
    await page.locator('#an-nights-host .ncs-ask button').click();
    await expect(page.locator('#tab-settings [data-biz-card="costs"]')).toBeVisible();
  });

  test('the Costs box on a session writes one amount, once, and says a refusal', async ({ page }) => {
    await staff(page, { 'rpc:staff_night_cost_set': { ok: true } });
    const sent: Fx[] = [];
    page.on('request', (r) => { if (r.url().includes('/rpc/staff_night_cost_set')) sent.push(r.postDataJSON()); });
    await page.evaluate(`setStaffTab('sessions');S.selSessionDetail='${A}';renderSessions()`);
    const box = page.locator(`[data-ncs="${A}"]`);
    await expect(box).toContainText('No cost written');
    await box.getByRole('button').click();
    await page.locator('#ncs-in-0').fill('-5');
    await page.locator('#ncs-save').click();
    await expect(page.locator('#ws-dlg-err')).toContainText('Marshals');
    expect(sent).toHaveLength(0);
    await page.locator('#ncs-in-0').fill('60.50');
    await page.locator('#ncs-save').dblclick();
    await expect(page.locator('#ncs-save')).toHaveCount(0);
    expect(sent).toEqual([{ p_session: A, p_kind: 'Marshals', p_amount: 60.5 }]);
  });

  test('a refused amount stays in its box with the reason', async ({ page }) => {
    await staff(page, { 'rpc:staff_night_cost_set': { __rpcError: { status: 403, code: '42501', message: 'ADMIN_ONLY' } } });
    await page.evaluate(`setStaffTab('sessions');S.selSessionDetail='${A}';renderSessions()`);
    await page.locator(`[data-ncs="${A}"]`).getByRole('button').click();
    await page.locator('#ncs-in-0').fill('60');
    await page.locator('#ncs-save').click();
    await expect(page.locator('#ws-dlg-err')).not.toHaveText('');
    await expect(page.locator('#ncs-in-0')).toHaveValue('60');
    await expect(page.locator('#ncs-save')).toBeEnabled();
  });

  test('nobody but an admin has the box or the page', async ({ page }) => {
    await staff(page);
    let asked = 0;
    page.on('request', (r) => { if (r.url().includes('/rpc/staff_night_costs')) asked++; });
    for (const role of ['frontdesk', 'manager', 'owner']) {
      await page.evaluate(`setStaffRole('${role}');setStaffTab('sessions');S.selSessionDetail='${A}';renderSessions()`);
      await expect(page.locator('[data-ncs]')).toHaveCount(0);
      await open(page);
      await expect(page.locator('#an-nights-host .ncs-row')).toHaveCount(0);
      await expect(page.locator('[data-anview="nights"].an-nav-btn')).toHaveCount(0);
    }
    expect(asked).toBe(0);
  });

  test('a database without it says so', async ({ page }) => {
    await staff(page, { 'rpc:staff_night_costs': { __rpcError: { status: 404, code: 'PGRST202', message: 'Could not find the function public.staff_night_costs in the schema cache' } } });
    await open(page);
    await expect(page.locator('#an-nights-host .tm-note')).toContainText(/database/i);
  });

  test('in Arabic', async ({ page }) => {
    await staff(page, costs({ costs: [{ s: A, k: 'Marshals', a: 260, by: 'Spec', at: TODAY }] }), ['Marshals'], 'ar');
    await open(page);
    await expect(page.locator('#an-nights-host')).toContainText('لم تُكتب تكلفة');
    await expect(page.locator('#an-nights-host .ncs-row .ncs-neg').first()).toContainText('60'); // 200 in, 260 out
    await expect(row(page, 0)).toBeVisible();
  });
});
