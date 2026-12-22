import { test, expect, type Page } from '@playwright/test';
import { stubSupabase, unlockStaff, waitForSb } from './helpers/supabase';

// Staff UI round ui30, the desk group (the user, 2026-11-30: "do them all"): the screen kept on by the docked check-in and
// on the TV page (item 24), Latin digits whatever the phone's language (item 25), Check only in the scanner (item 35) and
// a bike booked out for service ahead of time (item 28, migration 20261201155000). Invented riders and bikes only.

const ksa = (d: Date) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Riyadh', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
const shift = (iso: string, n: number) => { const [y, m, d] = iso.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10); };
const TODAY = ksa(new Date()), IN3 = shift(TODAY, 3);
const sess = (id: string, date: string, x: Record<string, unknown> = {}) => ({ id, day: 'Friday', session_date: date, capacity: 12, status: 'open', created_at: 1,
  bike_slots: JSON.stringify({ _time: '21:00 - 23:00', _total: 12 }), location: 'JCC', addons: null, ...x });
const T1 = 'a1a1a1a1-0000-4000-8000-000000000001', T2 = 'b2b2b2b2-0000-4000-8000-000000000002', T3 = 'c3c3c3c3-0000-4000-8000-000000000003';
const row = (id: string, qn: number, name: string, x: Record<string, unknown> = {}): Record<string, unknown> => ({
  id, session_id: 'sT', session_day: 'Friday', session_date: TODAY, queue_num: qn, name, phone: '', customer_id: null,
  group_id: null, status: 'waiting', paid: false, price: 75, walk_in: true, registered_at: '2099-01-01T10:00:00Z', type_preference: 'Road', height: 178, ...x,
});
const QUEUE = [row(T1, 1, 'Owing Omar'), row(T2, 2, 'Paid Pia', { paid: true }), row(T3, 3, 'Gone Gil', { status: 'cancelled' })];
const bike = (id: string, name: string, n: number) => ({ id, name, bike_number: n, type: 'Road', size: 'M', status: 'available', colors: [], color_names: [], in_service_date: '2026-09-01' });
const BIKES = [bike('bk1', 'Road 001', 1), bike('bk2', 'Road 002', 2)];

function wakeSpy() {
  const w = window as unknown as { __wl: string[]; __lk: unknown };
  w.__wl = [];
  Object.defineProperty(navigator, 'wakeLock', { configurable: true, value: { request: () => {
    w.__wl.push('req');
    const ls: Array<() => void> = [];
    w.__lk = { release: () => { w.__wl.push('rel'); ls.forEach((f) => f()); return Promise.resolve(); }, addEventListener: (_: string, f: () => void) => ls.push(f) };
    return Promise.resolve(w.__lk);
  } } });
}
async function boot(page: Page, fx: Record<string, unknown> = {}) {
  await stubSupabase(page, { sessions: [sess('sT', TODAY), sess('s3', IN3)], queue_entries: QUEUE.map((r) => ({ ...r })), bikes: BIKES.map((b) => ({ ...b })), ...fx });
  await unlockStaff(page);
  await page.addInitScript(wakeSpy);
  await page.goto('/');
  await waitForSb(page);
  await page.waitForFunction('S.dataLoaded===true&&getQueue().length>0');
}

test.describe('@staff:bookings ui30 desk', () => {
  test('the docked check-in keeps the screen on in any section, and lets go when it closes', async ({ page }) => {
    await page.setViewportSize({ width: 1366, height: 900 });
    await boot(page);
    await page.evaluate(`setStaffTab('history')`);
    await page.waitForTimeout(150);
    const before = await page.evaluate<number>(`window.__wl.filter(x=>x==='req').length`);
    await page.evaluate(`showCheckinModal('${T1}')`);
    await expect(page.locator('body')).toHaveClass(/ci-dock/);
    await expect.poll(() => page.evaluate(`window.__wl.filter(x=>x==='req').length`)).toBeGreaterThan(before);
    await page.evaluate(`closeCheckinModal()`);
    await expect.poll(() => page.evaluate(`window.__wl[window.__wl.length-1]`)).toBe('rel');
  });

  test('Check only shows a ticket\'s status, bike and money and checks nobody in', async ({ page }) => {
    await boot(page);
    const writes: string[] = [];
    page.on('request', (r) => { if (r.method() !== 'GET' && /\/rest\/v1\/(rpc\/staff_checkin|queue_entries|action_log)/.test(r.url())) writes.push(r.url()); });
    await page.evaluate(`S.staffTab='queue';renderStaffQueue();openScanModal()`);
    const sw = page.locator('#scan-check-btn');
    await expect(sw).toHaveAttribute('aria-pressed', 'false');
    await sw.click();
    await expect(sw).toHaveAttribute('aria-pressed', 'true');
    expect(await page.evaluate(`localStorage.getItem('cq_scan_check')`)).toBe('1');
    await expect(page.locator('#scan-express-hint')).toContainText('Nobody is checked in');
    const scan = (code: string) => page.evaluate(`_onScanPayload(${JSON.stringify(code)})`);
    await scan('MMC-1-a1a1a1');
    const det = page.locator('#scan-details');
    await expect(det).toContainText('Owing Omar');
    await expect(det).toContainText('Road');
    await expect(det).toContainText('Owes SAR 75');
    await expect(page.locator('#scan-banner')).toHaveClass(/scan-bn-warn/);
    await expect(page.locator('#checkin-modal [role="dialog"]')).toHaveCount(0); // no check-in opened
    expect(await page.evaluate(`_qGet('${T1}').status`)).toBe('waiting');
    await scan('MMC-2-b2b2b2');
    await expect(det).toContainText('Paid');
    await expect(page.locator('#scan-banner')).toHaveClass(/scan-bn-ok/);
    await scan('MMC-3-c3c3c3');
    await expect(page.locator('#scan-banner')).toHaveClass(/scan-bn-err/);
    await scan('https://micromobility.sa/bikes/1'); // a bike's sticker: only tickets in Check only
    await expect(page.locator('#scan-msg')).toContainText('only reads tickets');
    expect(writes).toEqual([]); // nothing checked in, nothing logged
    await expect(page.locator('#scan-modal [role="dialog"]')).toBeVisible();
  });

  test('Book service: the bike leaves the pickers on those days, its row says so, and the nights count it', async ({ page }) => {
    const svc = [{ id: 'sv1', bike_id: 'bk2', from_date: TODAY, to_date: IN3, reason: 'Brakes', created_by_name: 'Desk', created_at: `${TODAY}T08:00:00Z` }];
    await boot(page, { bike_service_bookings: svc });
    const inserts: Record<string, unknown>[] = [];
    page.on('request', (r) => { if (r.method() === 'POST' && /\/rest\/v1\/bike_service_bookings/.test(r.url())) inserts.push(r.postDataJSON()); });
    await page.evaluate(`setStaffTab('inventory');S.invSection='bikes';S.bkStatus='all';renderInventory();renderBikes()`);
    await expect.poll(() => page.evaluate(`_bsvOk()`)).toBe(true);
    const row2 = page.locator('#bk-results tr', { hasText: 'Road 002' });
    await expect(row2.locator('.flt-svc')).toContainText('In for service from');
    await expect(row2.locator('.flt-svc')).toContainText('Brakes');
    // the check-in's bike picker on today's night: not offered
    await page.evaluate(`openModal('${T1}')`);
    const r2 = page.locator('#bike-modal tr.bkm-tr', { hasText: 'Road 002' });
    await expect(r2).toHaveClass(/bkm-troff/);
    await expect(r2).toContainText('In for service');
    await expect(page.locator('#bike-modal tr.bkm-tr', { hasText: 'Road 001' })).toHaveClass(/bkm-tron/);
    await page.evaluate(`closeModal()`);
    // the nights' counts read the database's svc_out, the larger count per type
    expect(await page.evaluate(`_n6rOut({out_bikes:{Road:1},svc_out:{Road:2,Hybrid:1}})`)).toEqual({ Road: 2, Hybrid: 1 });
    expect(await page.evaluate(`_n6rOut({out_bikes:{Road:3},svc_out:{Road:2}},true)`)).toEqual({ Road: 3 });
    // Book service from the other bike's ⋯: the dialog's own errors, then the insert
    await page.evaluate(`renderBikes()`);
    await page.locator('#bk-results tr', { hasText: 'Road 001' }).locator('.rq-more').click();
    await page.getByRole('menuitem', { name: 'Book service' }).click();
    const dlg = page.locator('#confirm-modal [role="dialog"]');
    await expect(dlg).toContainText('Book service');
    await dlg.locator('#bsv-to').fill(shift(TODAY, -1));
    await dlg.getByRole('button', { name: 'Book service' }).click();
    await expect(dlg.locator('#bsv-err')).toContainText('end date comes after');
    await dlg.locator('#bsv-to').fill(IN3);
    await dlg.locator('#bsv-why').fill('New tyres');
    await dlg.getByRole('button', { name: 'Book service' }).click();
    await expect.poll(() => inserts.length).toBe(1);
    expect(inserts[0]).toMatchObject({ bike_id: 'bk1', from_date: TODAY, to_date: IN3, reason: 'New tyres' });
    await expect(dlg).toHaveCount(0);
  });

  // Full review 2026-12-22: a failed read counted as a read for ten minutes, with no rows, so a bike booked out for
  // service was offered at check-in and Book service ran its overlap check on an empty list.
  test('a failed read of the service bookings is not a read: asked again soon, and Book service waits', async ({ page }) => {
    await boot(page, { bike_service_bookings: undefined });
    let fail = true;
    await page.route('**/rest/v1/bike_service_bookings*', (r) => fail
      ? r.fulfill({ status: 500, headers: { 'access-control-allow-origin': '*', 'content-type': 'application/json' }, body: JSON.stringify({ code: 'XX000', message: 'boom' }) })
      : r.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*', 'content-type': 'application/json' },
        body: JSON.stringify([{ id: 'sv1', bike_id: 'bk2', from_date: TODAY, to_date: IN3, reason: 'Brakes', created_by_name: 'Desk', created_at: `${TODAY}T08:00:00Z` }]) }));
    await page.evaluate(`S._bsv=null;setStaffTab('inventory');S.invSection='bikes';S.bkStatus='all';renderInventory();renderBikes()`);
    await expect.poll(() => page.evaluate(`!!_bsv().err`)).toBe(true);
    expect(await page.evaluate(`_bsvOk()`)).toBe(false);
    expect(await page.evaluate(`_bsv().miss`)).toBe(false);
    // due again within the minute, not in ten
    expect(await page.evaluate(`Date.now()-_bsv().at`)).toBeGreaterThan(500000);
    fail = false;
    await page.evaluate(`_bsvLoad()`);
    await expect.poll(() => page.evaluate(`_bsvOk()`)).toBe(true);
    expect(await page.evaluate(`!!_bkSvcOn('bk2')`)).toBe(true);
  });

  test('without the table, Book service is not offered', async ({ page }) => {
    await boot(page, { bike_service_bookings: undefined });
    await page.route('**/rest/v1/bike_service_bookings*', (r) => r.fulfill({ status: 404, headers: { 'access-control-allow-origin': '*', 'content-type': 'application/json' },
      body: JSON.stringify({ code: 'PGRST205', message: "Could not find the table 'public.bike_service_bookings' in the schema cache" }) }));
    await page.evaluate(`setStaffTab('inventory');S.invSection='bikes';S.bkStatus='all';renderInventory();renderBikes()`);
    await expect.poll(() => page.evaluate(`_bsv().miss`)).toBe(true);
    await page.evaluate(`renderBikes()`);
    await page.locator('#bk-results tr', { hasText: 'Road 001' }).locator('.rq-more').click();
    await expect(page.getByRole('menuitem').first()).toBeVisible();
    await expect(page.getByRole('menuitem', { name: 'Book service' })).toHaveCount(0);
  });
});

// Item 25: every staff date, time and number in Latin digits, on an Arabic phone too.
test.describe('@staff:bookings latin digits', () => {
  test.use({ locale: 'ar-SA' });
  // ne: Chromium has no Nepali data and formatted in the phone's language (Arabic digits); it falls back to English
  test('every language pins Latin digits, and the Arabic desk shows no Arabic-Indic digit', async ({ page }) => {
    await boot(page);
    expect(await page.evaluate(`LANGS.filter(l=>new Intl.DateTimeFormat(l.locale).resolvedOptions().numberingSystem!=='latn').map(l=>l.code)`)).toEqual([]);
    await page.evaluate(`setLang('ar')`);
    await page.evaluate(`setStaffTab('queue',{sid:'sT'})`);
    await expect(page.locator('#tab-queue')).toBeVisible();
    const said = await page.evaluate(`[fmtStamp('2026-11-30T15:45:00Z'),_bdDate('2026-11-30',{day:'numeric',month:'long'}),new Date(Date.UTC(2026,10,30,12,5)).toLocaleTimeString(_locale(),{hour:'2-digit',minute:'2-digit',timeZone:KSA_TZ}),(1234.5).toLocaleString(_locale())]`) as string[];
    for (const s of said) expect(s).not.toMatch(/[٠-٩۰-۹]/);
    expect(said.join(' ')).toMatch(/30/);
    const text = await page.locator('#view-staff').innerText();
    expect(text).not.toMatch(/[٠-٩۰-۹]/);
  });
});

// Item 24 and the TV rules: /display keeps its screen on, again after it was hidden, inside 5% safe margins.
test.describe('@staff:bookings ui30 tv', () => {
  test('the TV page holds a wake lock and keeps 5% margins', async ({ page }) => {
    await page.addInitScript(wakeSpy);
    await page.route('**/rest/v1/rpc/screen_pair_start', (r) => r.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*', 'content-type': 'application/json' }, body: JSON.stringify({ ok: true, token: 'tok', code: '123456' }) }));
    await page.route('**/rest/v1/rpc/screen_feed', (r) => r.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*', 'content-type': 'application/json' }, body: JSON.stringify({ state: 'pairing', code: '123456' }) }));
    await page.setViewportSize({ width: 1920, height: 1080 });
    await page.goto('/display.html');
    await expect(page.locator('.tv-code')).toBeVisible();
    await expect.poll(() => page.evaluate(`window.__wl.filter(x=>x==='req').length`)).toBe(1);
    const pad = await page.evaluate(`(()=>{const c=getComputedStyle(document.getElementById('tv'));return [c.paddingLeft,c.paddingRight,c.paddingTop,c.paddingBottom].map(parseFloat);})()`) as number[];
    expect(pad[0]).toBeCloseTo(96, 0); expect(pad[1]).toBeCloseTo(96, 0);
    expect(pad[2]).toBeCloseTo(54, 0); expect(pad[3]).toBeCloseTo(54, 0);
    // the browser lets the lock go while the page is hidden; shown again, the page asks again
    await page.evaluate(`window.__lk.release()`);
    await page.evaluate(`document.dispatchEvent(new Event('visibilitychange'))`);
    await expect.poll(() => page.evaluate(`window.__wl.filter(x=>x==='req').length`)).toBe(2);
  });
});
