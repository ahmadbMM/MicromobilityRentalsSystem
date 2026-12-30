import { test, expect } from '@playwright/test';
import type { Page } from '@playwright/test';
import { stubSupabase, unlockStaff, waitForSb } from './helpers/supabase';

// bkx 19 (2026-12-08): a phone keeps the less-used selection actions behind the rows button; unfold it first
const bulkTap = async (page: Page, sel: string) => { const mb = page.locator('#q-bulk .rq-bulkmb'); if (await mb.isVisible() && (await mb.getAttribute('aria-expanded')) !== 'true') await mb.click(); await page.locator(sel).click(); };
// These specs cover the automatic promotion: Settings > Business wl_offer_mode 'auto' (the default is 'staff' since
// 2026-10-09, R7: staff choose who gets a freed place, tests/s1010-remind-waitlist.spec.ts).
const WL_AUTO = [{ key: 'biz', items: { wl_offer_mode: 'auto' } }];

// Front desk 2026-10-09 (s1009-desk), on the roster: No-show in one tap and for a selection, with Select
// all shown (D6); the night's live count at the top (D16); the place a no-show frees told in a centred
// dialog with a WhatsApp link that reaches a local 05 number (B7); the offline banner's staff wording
// (B6). Invented riders only.

const SID = 's0';
// Room for four: a no-show frees a place the waitlist takes (a night already full moves nobody up, bug hunt 2026-11-10).
const SESSION = { id: SID, day: 'Friday', session_date: '2099-02-10', capacity: 4, status: 'open', created_at: 1 };
const row = (id: string, num: number, status: string, x: Record<string, unknown> = {}) => ({
  id, session_id: SID, session_day: 'Friday', session_date: '2099-02-10', queue_num: num, name: 'Rider ' + id.toUpperCase(),
  phone: '', customer_id: null, group_id: null, status, paid: true, price: 57.5, walk_in: true,
  registered_at: `2099-01-01T10:0${num}:00Z`, type_preference: 'Road', size: 'M', ...x,
});
const ROWS = [
  row('a', 1, 'waiting'), row('b', 2, 'waiting'), row('c', 3, 'active', { checked_in_at: '2099-02-10T18:00:00Z' }),
  row('d', 4, 'done'), row('w', 5, 'waitlist', { waitlist_num: 1, phone: '0551234567', name: 'Waiting Wafa' }),
];

async function boot(page: Page, rows = ROWS) {
  await stubSupabase(page, { staff_options: WL_AUTO, queue_entries: rows, sessions: [SESSION], bikes: [] });
  await unlockStaff(page);
  await page.goto('/');
  await waitForSb(page);
  await page.waitForFunction('getQueue().length>0');
  await page.evaluate(`setStaffTab('queue');S.queueView='bookings';setSfSession('${SID}')`);
}
function patches(page: Page) {
  const out: { url: string; body: Record<string, unknown> }[] = [];
  page.on('request', (r) => {
    if (r.method() === 'PATCH' && r.url().includes('/rest/v1/queue_entries')) { try { out.push({ url: decodeURIComponent(r.url()), body: r.postDataJSON() }); } catch { /* none */ } }
  });
  return out;
}

test.describe('@staff:bookings s1009 desk: no-show', () => {
  test('D6: a row\'s No-show is one tap, with an Undo', async ({ page }) => {
    await boot(page, ROWS.filter((r) => r.id !== 'w'));                 // nobody on the waitlist: no side effect to name
    const p = patches(page);
    await page.evaluate(`confirmNoShow('a')`);
    await expect.poll(() => p.some((x) => x.body.status === 'noshow' && x.url.includes('id=eq.a'))).toBe(true);
    await expect(page.locator('#confirm-modal .confirm-box')).toHaveCount(0);
    await page.waitForFunction(`S.undoStack.some(u=>/No-show #1/i.test(u.label))`);
  });

  // staff round s10, item 13: it asks first only when it moves the next rider up from the waitlist (or frees a locker)
  test('a No-show that moves a waitlisted rider up asks first, naming them', async ({ page }) => {
    await boot(page);
    const p = patches(page);
    await page.evaluate(`confirmNoShow('a');0`);
    const box = page.locator('#confirm-modal .confirm-box');
    await expect(box).toContainText('Waiting Wafa moves up from the waitlist.');
    expect(p.length).toBe(0);
    await box.locator('.chrome-dact button').last().click();
    await expect.poll(() => p.some((x) => x.body.status === 'noshow' && x.url.includes('id=eq.a'))).toBe(true);
  });

  test('D6: the selection bar has No-show (n) and Select all shown, and the bulk no-show is one Undo', async ({ page }) => {
    await boot(page);
    const p = patches(page);
    await page.evaluate(`S.sfSelected=['a'];renderStaffQueue()`);
    const all = page.locator('#bulk-selall');
    await expect(all).toContainText('Select all shown 4'); // a, b expected; c on a bike; w waitlisted (selectable since staff round s10)
    await bulkTap(page, '#bulk-selall');
    expect(await page.evaluate('S.sfSelected.slice().sort().join()')).toBe('a,b,c,w');
    const ns = page.locator('#bulk-noshow');
    await expect(ns).toContainText(/No-show 2/i); // the waitlisted rider is not expected tonight: no No-show for them
    await bulkTap(page, '#bulk-noshow');
    // this ride (2099) has not started: asked first, the two named (the staff review, 2026-10-28: S03-core3-06);
    // b1-a-closeout.spec.ts holds the one tap on a ride that has begun
    const ask = page.locator('#confirm-modal .confirm-box');
    await expect(ask).toContainText('Their session has not started yet.');
    await expect(ask).toContainText('Rider A');
    await expect(ask).toContainText('Rider B');
    expect(p.filter((x) => x.body.status === 'noshow')).toHaveLength(0);
    await ask.getByRole('button', { name: 'No-show' }).click();
    await expect.poll(() => p.filter((x) => x.body.status === 'noshow').length).toBe(2);
    await page.waitForFunction(`S.undoStack.some(u=>/No-show · 2/i.test(u.label))`);
    expect(await page.evaluate('S.sfSelected.slice().sort().join()')).toBe('c,w'); // the rider on a bike and the waitlisted one stay selected
  });
});

test.describe('@staff:bookings s1009 desk: the night at a glance', () => {
  test('D16: On bike · Booked · Not arrived at the top of the roster, live, each one a filter', async ({ page }) => {
    await boot(page);
    const lc = page.locator('#q-live-count');
    await expect(lc).toBeVisible();
    await expect(lc.locator('.q-lc-active')).toContainText('1');
    await expect(lc.locator('.q-lc-all')).toContainText('4'); // 2 expected + 1 on a bike + 1 back
    await expect(lc.locator('.q-lc-waiting')).toContainText('2');
    expect(await lc.evaluate((el) => getComputedStyle(el).position)).toBe('sticky'); // at the top as it scrolls, never a bar at the foot
    await lc.locator('.q-lc-waiting').click();
    expect(await page.evaluate('S.sfStatus')).toBe('waiting');
    await expect(lc.locator('.q-lc-waiting')).toHaveAttribute('aria-pressed', 'true');
    // a check-in elsewhere (merged as realtime merges it) moves the count on the next paint
    await page.evaluate(`getQueue().find(e=>e.id==='a').status='active';S.queue=S.queue.slice();renderStaffQueue()`);
    await expect(lc.locator('.q-lc-active')).toContainText('2');
    await expect(lc.locator('.q-lc-waiting')).toContainText('1');
  });

  test('B7: the rider a no-show moves up is told in a centred dialog; WhatsApp reaches +966', async ({ page }) => {
    // the writes stay written, with the database's own stamp: who is owed a message is read off the bookings (2026-12-25)
    const rows: Record<string, unknown>[] = ROWS.map((r) => ({ ...r }));
    await boot(page, rows as typeof ROWS);
    await page.route('**/rest/v1/queue_entries?*', (r) => {
      const id = /[?&]id=eq\.([^&]+)/.exec(r.request().url()), hit = id && rows.find((x) => x.id === id[1]);
      if (r.request().method() === 'PATCH' && hit) { const b = r.request().postDataJSON(); Object.assign(hit, b, hit.status === 'waitlist' && b.status === 'waiting' ? { promoted_at: new Date().toISOString() } : {}); }
      return r.fallback();
    });
    await page.evaluate(`doNoShow('a')`);
    const d = page.locator('#promo-nudge');
    await expect(d).toBeVisible();
    await expect(d).toHaveAttribute('role', 'dialog');
    await expect(d).toContainText('Waiting Wafa');
    const href = await d.locator('a.pn-wa').getAttribute('href');
    expect(href).toMatch(/^https:\/\/wa\.me\/966551234567\?text=/);
    // not a fixed bar: it sits in the dialog host, centred over the page
    expect(await page.evaluate(`!!document.querySelector('#confirm-modal #promo-nudge')`)).toBe(true);
    await d.getByRole('button', { name: 'Close' }).first().click();
    await expect(d).toHaveCount(0);
  });

  test('B6: the staff offline banner says what works offline (the desk outbox, 2026-10-10); a rider\'s page has its own quiet line (2026-12-30)', async ({ page }) => {
    await boot(page);
    await page.evaluate(`Object.defineProperty(navigator,'onLine',{value:false,configurable:true});_updateConnUI()`);
    const b = page.locator('#conn-banner');
    await expect(b).toContainText('Check-ins, returns, payments, no-shows, bike hand-overs and locker keys are saved on this device');
    await page.evaluate(`showView('customer');_updateConnUI()`);
    await expect(b).toHaveText('No internet.'); // nobody signed in as a rider here: no ticket to speak of
    await expect(b).toHaveClass(/cb-quiet/);
  });
});
