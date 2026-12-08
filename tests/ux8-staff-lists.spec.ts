import { test, expect, type Page } from '@playwright/test';
import { stubSupabase, unlockStaff, waitForSb } from './helpers/supabase';

// Staff lists on a phone (UX round 2026-12-08): the one phone rule for tables (table.t-cards) reaches the money, report,
// analytics and care tables; one loading rule (_ldg); "N of M" with Show more under every list that stops at a cut
// (_nOfM); Care's marks wear the standard pill tones; and Analytics > Team shows this device's baseline timing
// (seconds from opening a booking to check-in, seconds to add a walk-in, reversed actions per day). Invented people only.
const TOMORROW = new Date(Date.now() + 864e5).toLocaleDateString('en-CA', { timeZone: 'Asia/Riyadh' });
const NOW = new Date().toISOString();
const UID = '11111111-1111-1111-1111-111111111111';
const sessions = [{ id: 's0', day: 'Friday', session_date: TOMORROW, capacity: 12, status: 'open', created_at: 1 }];
const q1 = { id: 'q1', session_id: 's0', session_day: 'Friday', session_date: TOMORROW, queue_num: 7, name: 'Rider One', phone: '0500000001', status: 'waiting', paid: false, price: 75, type_preference: 'Road', registered_at: '2026-01-01T10:00:00Z' };
const people = [{ user_id: UID, name: 'Desk Person', email: 'desk@example.com', role: 'frontdesk' }];
const sale = { id: 'p1', receipt_id: 'rh', session_id: 's0', name: 'Gel', qty: 1, price: 12, pay: 'paid', category: 'EnergyGels', created_at: NOW, sold_by: UID, sold_by_name: 'Desk Person' };

async function boot(page: Page, fixtures: Record<string, unknown> = {}) {
  await stubSupabase(page, { sessions, queue_entries: [q1], bikes: [], 'rpc:staff_people': people, ...fixtures });
  await unlockStaff(page);
  await page.goto('/');
  await waitForSb(page);
  await page.waitForFunction(`getQueue().length>0`);
  await page.evaluate(`localStorage.setItem('cq_op_name','Spec Staff');S.staffRole='admin';`);
}

test.describe('@staff:analytics staff lists on a phone, loading, N of M, baseline timing', () => {
  test('the loading helper draws nothing over rows on screen and holds a first load back; N of M names the cut', async ({ page }) => {
    await boot(page);
    expect(await page.evaluate(`_ldg(3)`)).toBe('');
    const first = (await page.evaluate(`_ldg()`)) as string;
    expect(first).toContain('class="ld-first"');
    expect(first).toContain('mm-loading--inline');
    // held back a second by the stylesheet: hidden when drawn, shown after
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.evaluate(`(()=>{const h=document.createElement('div');h.id='spec-ld';h.innerHTML=_ldg();document.body.prepend(h);})()`);
    expect(await page.evaluate(`getComputedStyle(document.querySelector('#spec-ld .ld-first')).visibility`)).toBe('hidden');
    await expect.poll(() => page.evaluate(`getComputedStyle(document.querySelector('#spec-ld .ld-first')).visibility`), { timeout: 4000 }).toBe('visible');

    expect(await page.evaluate(`_nOfM(5,5,_on('x'),40)`)).toBe('');
    await page.evaluate(`(()=>{const h=document.getElementById('spec-ld');h.innerHTML=_nOfM(40,100,_on('x'),40,'spec-more')+_nOfM(300,310,'',0);})()`);
    const lines = page.locator('#spec-ld .ls-nofm');
    await expect(lines.first()).toContainText('40 of 100');
    await expect(lines.first().locator('button.spec-more')).toHaveText('Show 40 more');
    await expect(lines.nth(1)).toHaveText('300 of 310');
    // a fixed cut grows by its step
    expect(await page.evaluate(`_capN('spec',300)`)).toBe(300);
    expect(await page.evaluate(`(_capMore('spec',300),_capN('spec',300))`)).toBe(600);
  });

  test('Analytics > Team on a phone: the table reads as cards with each column named, and nothing scrolls sideways', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 800 });
    await boot(page, { cashier_sales: [sale], staff_actions: [{ user_id: UID, who: 'Desk Person', kind: 'checkin', amount: null }] });
    await page.evaluate(`setStaffTab('analytics');setAnView('team')`);
    const tbl = page.locator('#an-team-host table.t-cards').first();
    const row = tbl.locator('tbody tr').filter({ hasText: 'Desk Person' });
    await expect(row.locator('td').nth(2)).toHaveAttribute('data-label', 'Sales');
    expect(await row.locator('td').nth(2).evaluate((el) => getComputedStyle(el).display)).toBe('flex');
    expect(await row.locator('td').nth(2).evaluate((el) => getComputedStyle(el, '::before').content)).toBe('"Sales"');
    expect(await tbl.evaluate((el) => { const w = el.parentElement as HTMLElement; return w.scrollWidth <= w.clientWidth + 1; })).toBe(true);
    // right to left too: the label leads from the right
    await page.evaluate(`setLang('ar')`);
    await page.waitForFunction(`document.documentElement.dir==='rtl'`);
    await page.evaluate(`renderTeamReport(true)`);
    await expect(page.locator('#an-team-host table.t-cards tbody tr td').nth(1)).toHaveAttribute('data-label', /.+/);
    await expect.poll(() => page.evaluate(`getComputedStyle(document.querySelector('#an-team-host table.t-cards tbody td')).direction`)).toBe('rtl');
    expect(await page.locator('#an-team-host table.t-cards').first().evaluate((el) => { const w = el.parentElement as HTMLElement; return w.scrollWidth <= w.clientWidth + 1; })).toBe(true);
  });

  test('baseline timing: a check-in and a walk-in are timed from their opening, an undo is counted, and Team shows them', async ({ page }) => {
    await boot(page, { cashier_sales: [sale] });
    await page.evaluate(`localStorage.removeItem('cq_tm');S._tmb=null;S._tmbT={}`);
    // a booking opened 12 seconds before its check-in was logged
    await page.evaluate(`(()=>{_tmbStart('ci:q1');S._tmbT['ci:q1']=Date.now()-12000;logAction('Check in: #7 Rider One',{k:'checkin',e:'booking',id:'q1'});})()`);
    // a walk-in form opened 30 seconds before it was saved
    await page.evaluate(`(()=>{_tmbStart('wi');S._tmbT.wi=Date.now()-30000;_tmbStop('wi','wi');})()`);
    // a check-in logged with no opening on record is not timed
    await page.evaluate(`logAction('Check in: #8 Rider Two',{k:'checkin',e:'booking',id:'q2'})`);
    await page.evaluate(`_tmbDay(true)`);
    const kept = (await page.evaluate(`JSON.parse(localStorage.getItem('cq_tm'))`)) as { ci: number[]; wi: number[]; d: Record<string, number[]> };
    expect(kept.ci).toEqual([12]);
    expect(kept.wi).toEqual([30]);
    expect(Object.values(kept.d)).toEqual([[2, 1]]);
    expect(JSON.stringify(kept)).not.toContain('Rider'); // numbers only

    await page.evaluate(`setStaffTab('analytics');setAnView('team')`);
    const t = page.locator('#an-team-host table.tmb-t');
    await expect(t.locator('thead th')).toHaveText(['Seconds from opening a booking to check-in', 'Seconds to add a walk-in', 'Reversed actions per day']);
    await expect(t.locator('tbody td')).toHaveText(['12', '30', '1']);
  });

  test('Care marks wear the standard pill tones', async ({ page }) => {
    await boot(page);
    await page.waitForFunction(`typeof _crRow==='function'`);
    const html = (await page.evaluate(`_crRow({id:1,status:'new',score:3,escalated:true,unclear:true,remedy:Object.keys(CR_REMEDY)[0],created_at:'2026-01-01T10:00:00Z'})`)) as string;
    expect(html).toContain('st-pill st-danger cr-tag');
    expect(html).toContain('st-pill st-success cr-tag');
    expect(html).not.toMatch(/st-(bad|good)\b/);
  });
});
