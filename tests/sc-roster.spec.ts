import { test, expect } from '@playwright/test';
import type { Page } from '@playwright/test';
import { stubSupabase, unlockStaff, waitForSb } from './helpers/supabase';

// The scanning and check-in round (2026-12-22), the Bookings roster: bulk Check in holds back what Express holds back and
// says so on the bar (F09, C07), Owing counts everyone still to pay tonight (C04), the row's action and place words (C05),
// the header's Undo keeps its word on a phone (C06), the week grid folds on the night (C08), who has a rider open on the
// row (C10), the desk's speed per minute (M03) and the drawer title's number with the name in Arabic (C12). Invented riders.

const TODAY = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Riyadh' });
const NEXT = new Date(Date.parse(TODAY + 'T12:00:00Z') + 2 * 864e5).toISOString().slice(0, 10);
const SESSION = { id: 's0', day: 'Friday', session_date: TODAY, capacity: 12, status: 'open', created_at: 1 };
const SAT = { id: 's9', day: 'Saturday', session_date: TODAY, capacity: 40, status: 'open', created_at: 2, event_kind: 'community', ride_kind: 'saturday' };
const LATER = { id: 's5', day: 'Sunday', session_date: NEXT, capacity: 12, status: 'open', created_at: 3 };
const recent = new Date(Date.now() - 2 * 60e3).toISOString();
const row = (id: string, n: number, name: string, extra: Record<string, unknown> = {}) => ({
  id, session_id: 's0', session_day: 'Friday', session_date: TODAY, queue_num: n,
  name, phone: '', customer_id: null, group_id: null, status: 'waiting', paid: false,
  price: 50, walk_in: true, registered_at: `${TODAY}T08:0${n % 10}:00Z`, type_preference: 'Hybrid', size: 'M', height: 176, ...extra,
});
const ROWS = () => [
  row('a1aaaa11', 1, 'Amal Paid', { paid: true }),
  row('o2bbbb22', 2, 'Omar Owes'),
  row('w8cccc33', 8, 'Wafa Waitlist', { status: 'waitlist', waitlist_num: 1 }),
  row('r6dddd44', 6, 'Rami Riding', { status: 'active', checked_in_at: recent }),
  row('p3eeee55', 3, 'Lina Party', { group_id: 'g1', paid: true }),
  row('p4ffff66', 4, 'Maya Party', { group_id: 'g1', paid: true }),
  row('t9gggg77', 1, 'Tariq Later', { session_id: 's5', session_day: 'Sunday', session_date: NEXT }),
  row('s1hhhh88', 1, 'Sami Saturday', { session_id: 's9', session_day: 'Saturday', paid: true, price: 0 }),
];

async function boot(page: Page, o: { width?: number; height?: number; lang?: string; init?: string } = {}) {
  if (o.width) await page.setViewportSize({ width: o.width, height: o.height || 844 });
  await stubSupabase(page, {
    queue_entries: ROWS(), sessions: [SESSION, LATER, SAT], bikes: [],
    'rpc:staff_bulk_checkin': { __rpcError: { status: 404, code: 'PGRST202', message: 'Could not find the function public.staff_bulk_checkin in the schema cache' } },
    'rpc:staff_checkin': { ok: true, noop: false, bikes: [] },
  });
  await unlockStaff(page);
  await page.addInitScript(([lang, init]) => {
    if (lang) { localStorage.setItem('cq_lang', lang); localStorage.setItem('cq_lang_pick', '1'); }
    if (init) eval(init);
  }, [o.lang || '', o.init || ''] as const);
  await page.goto('/');
  await waitForSb(page);
  await page.waitForFunction('getQueue().length>0');
  await page.evaluate(`setStaffTab('queue');S.queueView='bookings';S.sfSession='s0';S._sfPicked=true;S.sfStatus='all';S.sfSearch='';renderStaffQueue()`);
  await expect(page.locator('#q-results [data-id="a1aaaa11"]').first()).toBeVisible();
}
function checkins(page: Page) {
  const out: string[] = [];
  page.on('request', (r) => { if (r.url().includes('/rest/v1/rpc/staff_checkin')) { try { out.push(String(r.postDataJSON().p_booking_id)); } catch { /* none */ } } });
  return out;
}

test.describe('@staff:bookings sc roster', () => {
  test('F09 + C07: bulk Check in holds the waitlisted rider, says so before and after, and opens their drawer', async ({ page }) => {
    await boot(page);
    const sent = checkins(page);
    await page.evaluate(`S.sfSelected=['a1aaaa11','o2bbbb22','w8cccc33'];renderStaffQueue()`);
    const bar = page.locator('#q-bulk');
    await expect(bar.locator('.rsc-bknote')).toHaveText('1 held (waitlist) · 1 still to pay');
    await bar.locator('#bulk-checkin').click();
    await expect(page.locator('#checkin-modal [role="dialog"]')).toBeVisible();
    await expect(page.locator('#checkin-modal .modal-title')).toContainText('Wafa Waitlist');
    await expect(page.locator('#checkin-modal .rsc-wlnote')).toContainText('On the waitlist: checking in gives them a place on this ride.');
    await expect(page.locator('#checkin-modal .rsc-wlnote')).toContainText('W1');
    expect(sent.sort()).toEqual(['a1aaaa11', 'o2bbbb22']); // the waitlisted rider was not sent
    expect(await page.evaluate('S.sfSelected')).toEqual(['w8cccc33']);
    await expect(bar.locator('.rsc-bknote')).toHaveText('2 in · 1 held (waitlist) · 1 still to pay');
  });

  test('F09: a Saturday rider with no group and a premium bike with a deposit are held too; a ready rider is not', async ({ page }) => {
    await boot(page);
    const why = await page.evaluate(`(()=>{
      S.staffOptions=S.staffOptions||{};S.staffOptions.biz=Object.assign({},S.staffOptions.biz||{},{deposits:{Road:300}});
      const q=getQueue(),g=id=>q.find(e=>e.id===id);
      const road=Object.assign({},g('o2bbbb22'),{id:'xroad',typePreference:'Road'});
      return {sat:_rscHeldWhy(g('s1hhhh88')),road:_rscHeldWhy(road),ready:_rscHeldWhy(g('a1aaaa11')),wl:_rscHeldWhy(g('w8cccc33'))};
    })()`);
    expect(why).toEqual({ sat: 'grp', road: 'dep', ready: '', wl: 'wl' });
  });

  test('C04 + M03: Owing counts the riders still to pay tonight, on a bike or not here yet; the pace line says the speed now', async ({ page }) => {
    await boot(page);
    const chip = page.locator('#q-live-count .q-lc-owing');
    await expect(chip).toContainText('2'); // Omar (waiting) and Rami (on a bike); the waitlist and the paid are not counted
    await expect(chip).toContainText('100');
    await expect(chip).toHaveAttribute('title', '1 on a bike or back, 1 not here yet');
    await chip.click();
    await expect(page.locator('#q-results').locator('.queue-table tbody tr[data-id], .q-card[data-id]').filter({ visible: true })).toHaveCount(2);
    await page.evaluate(`S.sfStatus='all';renderStaffQueue()`);
    await expect(page.locator('#tab-queue .n6c-pace .rsc-pm')).toHaveText('0.1 a minute now'); // Rami, 2 minutes ago
  });

  test('C05: the place in line says what it is; checked in and waitlist rows differ; the row action is solid, light words on it', async ({ page }) => {
    await boot(page);
    const pos = page.locator('#q-results [data-id="a1aaaa11"] .pos-badge').filter({ visible: true }).first();
    await expect(pos).toHaveText(/^1 of \d+ to come$/);
    await expect(pos).toHaveAttribute('title', /not here yet/);
    const bg = (id: string) => page.locator(`#q-results [data-id="${id}"]`).filter({ visible: true }).first().evaluate((el) => {
      const c = el.tagName === 'TR' ? el.querySelector('td')! : el; return getComputedStyle(c).backgroundColor;
    });
    const a = await bg('r6dddd44'), w = await bg('w8cccc33');
    expect(a).not.toBe(w);
    const act = await page.locator('#q-results [data-id="a1aaaa11"] .rq-act').filter({ visible: true }).first().evaluate((el) => { const c = getComputedStyle(el); return [c.backgroundColor, c.color]; });
    const sum = (c: string) => (c.match(/\d+/g) || []).slice(0, 3).reduce((a, x) => a + Number(x), 0);
    expect(sum(act[0])).toBeLessThan(400); // a dark solid fill, not the pale green wash
    expect(sum(act[1])).toBeGreaterThan(600); // light words on it
  });

  test('C10: a rider open on another phone says so on the row, a folded party for any of its riders', async ({ page }) => {
    await boot(page);
    await page.evaluate(`S._n6bPres=new Map([['a1aaaa11',['Sara']],['p4ffff66',['Huda']]]);renderStaffQueue()`);
    await expect(page.locator('#q-results [data-id="a1aaaa11"] .rsc-pres').filter({ visible: true }).first()).toHaveText(/Open on Sara’s phone/);
    await expect(page.locator('#q-results .rsc-pres').filter({ hasText: 'Huda' }).filter({ visible: true }).first()).toBeVisible();
    expect(await page.locator('#q-results .rsc-pres button').count()).toBe(0); // a mark, not a button
  });

  test('C12: the drawer title keeps the number with the name, isolated, in Arabic', async ({ page }) => {
    await boot(page, { lang: 'ar' });
    await page.evaluate(`showCheckinModal('p3eeee55')`);
    const who = page.locator('#checkin-modal .modal-title bdi.rsc-who');
    await expect(who).toHaveText('#3 Lina Party');
    expect(await who.getAttribute('dir')).toBeNull(); // the name sets the direction: "#3 Lina" left to right, an Arabic name right to left
  });
});

test.describe('@staff:bookings sc roster phone', () => {
  test.beforeEach(() => { test.skip(test.info().project.name !== 'mobile', 'a phone'); });
  test('C06: the header Undo keeps its word on a phone and names what it undoes', async ({ page }) => {
    await boot(page);
    await page.evaluate(`pushUndo('Check in: #1 Amal Paid',async()=>{});renderTopbar&&renderTopbar()`).catch(() => page.evaluate(`pushUndo('Check in: #1 Amal Paid',async()=>{})`));
    const u = page.locator('#topbar-right .undo-btn');
    await expect(u).toBeVisible();
    await expect(u.locator('.rsc-undo-l')).toBeVisible();
    await expect(u).toHaveAttribute('aria-label', 'Undo: Check in: #1 Amal Paid');
    const box = (await u.boundingBox())!;
    expect(box.x + box.width).toBeLessThanOrEqual(page.viewportSize()!.width);
  });
});

test.describe('@staff:bookings sc roster desk', () => {
  test.beforeEach(() => { test.skip(test.info().project.name !== 'chromium', 'a desk'); });
  test('C08: the week grid folds on tonight even on a device that keeps it open; Week opens it for the night', async ({ page }) => {
    await boot(page, { width: 1440, height: 900, init: `localStorage.setItem('cq_wk_open','1');localStorage.removeItem('cq_wk_night')` });
    const strip = page.locator('#tab-queue #sess-strip');
    await expect(strip.locator('.wk-grid')).toHaveCount(0);
    const first = await page.locator('#q-results .queue-table tbody tr[data-id]').first().boundingBox();
    expect(first!.y).toBeLessThan(560);
    await strip.locator('.wk-open').click();
    await expect(page.locator('#sess-strip .wk-grid .wk-day')).toHaveCount(7);
    expect(await page.evaluate(`localStorage.getItem('cq_wk_night')`)).toBe('1'); // opened on a night: kept for the nights after
    await page.locator('#sess-strip .wk-open').click();
    await expect(page.locator('#sess-strip .wk-grid')).toHaveCount(0);
    expect(await page.evaluate(`[localStorage.getItem('cq_wk_open'),localStorage.getItem('cq_wk_night')]`)).toEqual([null, null]);
    // a device that keeps the week open for other nights still folds it on tonight, and shows it on another night
    await page.evaluate(`localStorage.setItem('cq_wk_open','1');setSfSession('s5')`);
    await expect(page.locator('#sess-strip .wk-grid .wk-day')).toHaveCount(7);
    await page.evaluate(`setSfSession('s0')`);
    await expect(page.locator('#sess-strip .wk-grid')).toHaveCount(0);
  });
});
