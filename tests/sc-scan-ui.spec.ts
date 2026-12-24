import { test, expect, type Page } from '@playwright/test';
import { stubSupabase, unlockStaff, waitForSb } from './helpers/supabase';

// The scanner sheet (scanning round 2026-12-22, scan-ui):
//  - S04 one mode at a time: Check in | Express | Group list | Look only, kept per device; Keep scanning and Sound small toggles;
//  - S08 the banner says a short headline first, lies under the camera (never over the guide square), and the line under it is
//    not said twice; S09 the words (Check in anyway, Not a MicroMobility ticket, No booking for this ticket on this phone);
//  - S07 every Stop / Check offers its next step; L01 an Express lane phone sends a rider who is not ready to the Help desk;
//  - S10 Recent: this phone's last check-ins with Undo; S11 Express says it once; the Log names a check-in one way;
//  - S13 a desk: camera left, result right; a phone: the foot (modes, Close) pinned; C12 dates isolated in the banner.
const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Riyadh' });
const tomorrow = new Date(Date.now() + 864e5).toLocaleDateString('en-CA', { timeZone: 'Asia/Riyadh' });
const slots = JSON.stringify({ _time: '00:00 - 23:59', _total: 40 });
const sessions = [
  { id: 's0', day: 'Friday', session_date: today, capacity: 40, status: 'open', created_at: 1, bike_slots: slots },
  { id: 's1', day: 'Saturday', session_date: tomorrow, capacity: 40, status: 'open', created_at: 2, bike_slots: slots },
];
const row = (id: string, qn: number, name: string, extra: Record<string, unknown> = {}): Record<string, unknown> => ({
  id, session_id: 's0', session_day: 'Friday', session_date: today, queue_num: qn, name, phone: `05500000${qn}0`, customer_id: null,
  group_id: null, status: 'waiting', paid: true, price: 30, walk_in: true, type_preference: 'Hybrid', registered_at: '2026-01-01T10:00:00Z', height: 175, ...extra,
});
const A = 'aaaa1111-0000-4000-8000-000000000001', O = 'bbbb2222-0000-4000-8000-000000000002', E = 'eeee5555-0000-4000-8000-000000000005';
const T = 'ffff6666-0000-4000-8000-000000000006', N = 'dddd4444-0000-4000-8000-000000000004', X = 'cccc3333-0000-4000-8000-000000000003';
const rows = () => [
  row(A, 1, 'Paid Amal'),
  row(O, 2, 'Owing Omar', { paid: false }),
  row(X, 3, 'Gone Ghada', { status: 'cancelled' }),
  row(N, 4, 'Late Lina', { status: 'noshow' }),
  row(E, 5, 'Riding Eid', { status: 'active', paid: false, assigned_bike_id: null, checked_in_at: new Date(Date.now() - 20 * 60000).toISOString() }),
  row(T, 6, 'Tomorrow Tariq', { session_id: 's1', session_day: 'Saturday', session_date: tomorrow }),
];

async function boot(page: Page, init?: () => void) {
  const q = rows();
  await stubSupabase(page, { sessions, bikes: [], queue_entries: q });
  await page.route(/\/rest\/v1\/rpc\/staff_checkin/, async (route) => { // the server's copy follows a check-in
    let body: Record<string, unknown> = {};
    try { body = route.request().postDataJSON() || {}; } catch { /* not JSON */ }
    const x = q.find((y) => y.id === body.p_booking_id);
    if (x) Object.assign(x, { status: 'active', checked_in_at: new Date().toISOString() });
    return route.fallback();
  });
  await page.route(/\/rest\/v1\/queue_entries/, async (route) => {
    const r = route.request();
    if (r.method() === 'PATCH') {
      const id = (r.url().match(/id=eq\.([^&]+)/) || [])[1];
      let body: Record<string, unknown> = {};
      try { body = r.postDataJSON() || {}; } catch { /* not JSON */ }
      const x = q.find((y) => y.id === id);
      if (x) Object.assign(x, body);
    }
    return route.fallback();
  });
  await unlockStaff(page);
  if (init) await page.addInitScript(init);
  await page.goto('/');
  await waitForSb(page);
}
async function openScanner(page: Page) {
  await page.evaluate(`S.staffTab='queue';S.sfSession='s0';renderStaffQueue();openScanModal()`);
  await expect(page.locator('#scan-msg')).toContainText(/camera/i, { timeout: 15000 }); // headless has no camera: its error first
}
const scan = (page: Page, code: string) => page.evaluate((c) => {
  // @ts-expect-error app global
  _onScanPayload(c);
}, code);
const banner = (page: Page) => page.locator('#scan-banner');

test.describe('@staff:bookings the scanner sheet', () => {
  test('one mode at a time, kept on the device; the toggles stay apart', async ({ page }) => {
    await boot(page, () => { localStorage.setItem('cq_scan_express', '1'); localStorage.setItem('cq_scan_check', '1'); });
    await openScanner(page);
    const seg = (id: string) => page.locator(`#scan-modes #${id}`);
    await expect(page.locator('#scan-modes .scan-seg[aria-pressed="true"]')).toHaveCount(1);
    await expect(seg('scan-check-btn')).toHaveAttribute('aria-pressed', 'true'); // Look only won before: it shows as the one on
    await seg('scan-express-btn').click();
    await expect(seg('scan-express-btn')).toHaveAttribute('aria-pressed', 'true');
    await expect(seg('scan-check-btn')).toHaveAttribute('aria-pressed', 'false');
    expect(await page.evaluate(`[localStorage.getItem('cq_scan_express'),localStorage.getItem('cq_scan_check'),localStorage.getItem('cq_scan_multi')]`)).toEqual(['1', '0', '0']);
    await expect(page.locator('#scan-express-hint')).not.toBeEmpty();
    await seg('scan-multi-btn').click();
    expect(await page.evaluate(`[_scanMulti,_scanExpress,_scanChk]`)).toEqual([true, false, false]);
    await expect(seg('scan-multi-btn')).toHaveText('Group list');
    await seg('scan-in-btn').click();
    expect(await page.evaluate(`_scnMode()`)).toBe('in');
    await expect(page.locator('#scan-cont-btn')).toBeVisible();
    await expect(page.locator('#scan-mute-btn')).toBeVisible();
    await expect(page.locator('#scan-modal .scan-close')).toHaveAttribute('type', 'button');
  });

  test('another day: a headline, Check in anyway, the banner under the camera and said once; dates isolated', async ({ page }) => {
    await boot(page);
    await openScanner(page);
    await scan(page, 'MMC-6-ffff6666');
    await expect(banner(page)).toHaveClass(/scan-bn-err/);
    await expect(banner(page).locator('.scan-bn-h')).toHaveText(/^Not today · Tomorrow$/);
    await expect(page.locator('#scan-exception-btn')).toHaveText('Check in anyway');
    expect(await banner(page).textContent()).toContain('\u2068');
    const cam = (await page.locator('#scan-modal .bkm-svw').boundingBox())!, bn = (await banner(page).boundingBox())!;
    expect(bn.y).toBeGreaterThanOrEqual(cam.y + cam.height - 1); // never over the guide square
    await expect(page.locator('#scan-msg')).toHaveClass(/scan-said/);
    await expect(page.locator('#scan-msg')).not.toBeVisible();
  });

  test('next steps: owes -> Take payment, no booking -> Refresh and Search the name, not ours said apart', async ({ page }) => {
    await boot(page);
    await openScanner(page);
    await scan(page, 'MMC-5-eeee5555');
    await expect(banner(page).locator('.scan-bn-h')).toHaveText('Owes SAR 30');
    const btns = page.locator('#scan-except button');
    await expect(btns).toHaveText(['Return bike', 'Take payment']);
    await btns.nth(1).click();
    await expect(page.locator('.pay-menu-popup [role="dialog"]')).toBeVisible();
    await page.keyboard.press('Escape');
    await scan(page, 'MMC-9-abcd9999');
    await expect(banner(page)).toContainText('No booking for this ticket on this phone');
    await expect(banner(page).locator('.scan-bn-h')).toHaveText('Not found');
    await expect(btns).toHaveText(['Refresh', 'Search the name']);
    await btns.nth(1).click();
    await expect(page.locator('#scan-find-q')).toHaveValue('9');
    await expect(page.locator('#scan-find-q')).toBeFocused();
    await scan(page, 'https://example.com/hello');
    await expect(banner(page)).toContainText('Not a MicroMobility ticket');
  });

  test('cancelled opens the booking; a no-show is brought back and checked in', async ({ page }) => {
    await boot(page);
    await openScanner(page);
    await scan(page, 'MMC-3-cccc3333');
    await expect(banner(page).locator('.scan-bn-h')).toHaveText('Cancelled');
    await expect(page.locator('#scan-exception-btn')).toHaveText('Open booking');
    await scan(page, 'MMC-4-dddd4444');
    await expect(banner(page).locator('.scan-bn-h')).toHaveText('No-show');
    await page.locator('#scan-exception-btn').click();
    await expect.poll(() => page.evaluate('S._ciId')).toBe(N); // back as waiting, then its check-in opens
  });

  test('Express lane: a rider who owes is sent to the Help desk, no drawer', async ({ page }) => {
    await boot(page);
    await page.evaluate(`_scnLaneSet('x')`);
    await openScanner(page);
    await expect(page.locator('#scan-express-btn')).toHaveAttribute('aria-pressed', 'true');
    await scan(page, 'MMC-2-bbbb2222');
    await expect(banner(page)).toHaveClass(/scan-bn-warn/);
    await expect(banner(page).locator('.scan-bn-h')).toHaveText('Help desk');
    await expect(banner(page)).toContainText('owes SAR 30');
    expect(await page.evaluate('S._ciId')).toBeFalsy();
    await scan(page, 'MMC-6-ffff6666'); // another day: Help desk too, nothing to tap past it
    await expect(banner(page).locator('.scan-bn-h')).toHaveText('Help desk · Tomorrow');
    await expect(page.locator('#scan-exception-btn')).toHaveCount(0);
  });

  test('Express: said once on the banner, one Log label, and Recent lists it with Undo', async ({ page }) => {
    await boot(page, () => localStorage.setItem('cq_scan_express', '1'));
    await openScanner(page);
    await page.evaluate(`window.__toasts=[];const _t=toast;toast=(m,k)=>{window.__toasts.push(String(m));return _t(m,k);}`);
    await scan(page, 'MMC-1-aaaa1111');
    await expect.poll(() => page.evaluate(`_qGet('${A}').status`)).toBe('active');
    expect(await page.evaluate(`window.__toasts.filter(m=>/checked in/.test(m))`)).toEqual([]);
    expect(await page.evaluate(`S.fullLog.filter(l=>/^Check in: #1 Paid Amal$/.test(l.label)).length`)).toBe(1);
    const rc = page.locator('#scan-rc li');
    await expect(rc).toHaveCount(1);
    await expect(rc).toContainText('#1 Paid Amal');
    await rc.getByRole('button', { name: 'Undo' }).click();
    await expect.poll(() => page.evaluate(`_qGet('${A}').status`)).toBe('waiting');
    await expect(rc.getByRole('button', { name: 'Undo' })).toHaveCount(0);
    // a party's shared undo is not offered on one rider's line (it would undo them all)
    expect(await page.evaluate(`(()=>{const k=S.undoStack;S.undoStack=[{label:'Check in: #1 Paid Amal, #2 Sara Noor'}];const r=_scnRcIt({queueNum:1,name:'Paid Amal'});S.undoStack=k;return r;})()`)).toBeNull();
  });

  test('a desk shows the camera left and the result right; a phone keeps Close on screen', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await boot(page);
    await openScanner(page);
    const cam = (await page.locator('#scan-modal .scan-cam').boundingBox())!, side = (await page.locator('#scan-modal .scan-ft').boundingBox())!;
    expect(side.x).toBeGreaterThan(cam.x + cam.width - 1);
    await page.setViewportSize({ width: 375, height: 640 });
    await page.evaluate(`_scanDetailsPaint([1,2,3,4,5,6].map(i=>({no:'#'+i,name:'Rider '+i,type:'Road',height:170,fit:'S'})))`);
    await expect(page.locator('#scan-modal .scan-close')).toBeInViewport({ ratio: 1 });
    await expect(page.locator('#scan-modes')).toBeInViewport({ ratio: 1 });
  });
});
