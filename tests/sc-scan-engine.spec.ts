import { test, expect, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { stubSupabase, unlockStaff, waitForSb } from './helpers/supabase';

// The scanner's camera and reader (scanning round, 2026-12-22, package scan-engine):
//  F01 a ticket this device has just checked in is never turned into an amber "already in" with a Return button;
//  F02 the QR reader is precached and warmed, "the reader could not load" is said apart from a camera error, with Try again;
//  F03 the camera comes back after the app was in the background, or asks for a tap;
//  S01 Keep scanning is on for a device that never chose;
//  S02 the camera is parked (kept running) behind the check-in drawer, and stopped when the scanner really closes;
//  S03 1280 wide, focus and zoom where listed, the guide square read by jsQR in a worker;
//  S12 the Door's camera comes back after its card's check-in.
// Headless Chromium has no camera: a canvas stream stands in (as in scan-torch.spec), drawing a real QR code when asked.
const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Riyadh' });
const slots = JSON.stringify({ _time: '00:00 - 23:59', _total: 40 });
const sessions = [{ id: 's0', day: 'Friday', session_date: today, capacity: 40, status: 'open', created_at: 1, bike_slots: slots }];
const row = (id: string, qn: number, name: string, extra: Record<string, unknown> = {}): Record<string, unknown> => ({
  id, session_id: 's0', session_day: 'Friday', session_date: today, queue_num: qn, name, phone: `05500000${qn}0`, customer_id: null,
  group_id: null, status: 'waiting', paid: true, price: 30, walk_in: true, type_preference: 'Hybrid', registered_at: '2026-01-01T10:00:00Z',
  height: 175, waiver_version: '2026-10-01', waiver_at: `${today}T06:00:00Z`, ...extra,
});
const A = 'aaaa1111-0000-4000-8000-000000000001', B = 'bbbb2222-0000-4000-8000-000000000002';
const rows = () => [row(A, 1, 'Paid Amal'), row(B, 2, 'Owing Badr', { paid: false })];

type Opts = { noDetector?: boolean; init?: () => void; door?: boolean };
async function boot(page: Page, o: Opts = {}) {
  await stubSupabase(page, { sessions, bikes: [], queue_entries: rows() });
  await unlockStaff(page);
  await page.addInitScript((noDet: boolean) => {
    const w = window as unknown as Record<string, unknown>;
    if (noDet) delete w.BarcodeDetector; // an iPhone: jsQR does the reading
    w.__gum = [] as unknown[]; w.__gumFail = '';
    w.__applied = [] as unknown[];
    navigator.mediaDevices.getUserMedia = async (k?: MediaStreamConstraints) => {
      (w.__gum as unknown[]).push(k);
      if (w.__gumFail) { const e = new Error('no'); e.name = w.__gumFail as string; throw e; }
      const c = document.createElement('canvas');
      c.width = 640; c.height = 480;
      const g = c.getContext('2d') as CanvasRenderingContext2D;
      const paint = () => {
        g.fillStyle = '#fff'; g.fillRect(0, 0, 640, 480);
        const txt = w.__qrText as string | undefined, qf = w.qrcode as ((t: number, l: string) => { addData(s: string): void; make(): void; getModuleCount(): number; isDark(r: number, c: number): boolean }) | undefined;
        if (!txt || !qf) return;
        const qr = qf(0, 'M'); qr.addData(txt); qr.make();
        const n = qr.getModuleCount(), cell = Math.floor(220 / n), x0 = 320 - (n * cell) / 2, y0 = 240 - (n * cell) / 2;
        g.fillStyle = '#000';
        for (let r = 0; r < n; r++) for (let q = 0; q < n; q++) if (qr.isDark(r, q)) g.fillRect(x0 + q * cell, y0 + r * cell, cell, cell);
      };
      paint(); setInterval(paint, 100);
      const s = c.captureStream(10), tr = s.getVideoTracks()[0];
      tr.getCapabilities = () => ({ focusMode: ['manual', 'continuous'], zoom: { min: 1, max: 4, step: 0.1 } }) as unknown as MediaTrackCapabilities;
      tr.applyConstraints = async (x?: MediaTrackConstraints) => { (w.__applied as unknown[]).push(x); };
      return s;
    };
  }, !!o.noDetector);
  if (o.init) await page.addInitScript(o.init);
  await page.goto('/');
  await waitForSb(page);
  await page.waitForFunction('S.dataLoaded===true');
}
const openScanner = (page: Page) => page.evaluate(`S.staffTab='queue';renderStaffQueue();openScanModal()`);
const gumCount = (page: Page) => page.evaluate('window.__gum.length') as Promise<number>;
const live = (page: Page) => page.evaluate(`(()=>{const t=_scanTrack();return t?t.readyState:'none'})()`) as Promise<string>;

test.describe('@staff:scan the scanner engine', () => {
  test('S01: Keep scanning is on for a new device, and a saved choice stands', async ({ page }) => {
    await boot(page);
    expect(await page.evaluate('_scanCont')).toBe(true);
    await openScanner(page);
    await expect(page.locator('#scan-cont-btn')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('#scan-express-btn')).toHaveAttribute('aria-pressed', 'false'); // Express stays off (owner Q2)
  });

  test('S01: a device that turned Keep scanning off keeps it off', async ({ page }) => {
    await boot(page, { init: () => localStorage.setItem('cq_scan_cont', '0') });
    expect(await page.evaluate('_scanCont')).toBe(false);
  });

  test('F01: the ticket Express has just checked in reads OK again, never "already in" with Return', async ({ page }) => {
    await boot(page, { init: () => localStorage.setItem('cq_scan_express', '1') });
    await openScanner(page);
    await expect(page.locator('#scan-video')).toHaveJSProperty('paused', false);
    await page.evaluate(`_onScanPayload('MMC-1-aaaa11')`);
    await expect(page.locator('#scan-msg')).toContainText('Paid Amal');
    await expect.poll(() => page.evaluate(`_qGet('${A}').status`)).toBe('active');
    // the same code held up past the 2.5 s debounce: let go, the line stays as it was
    await page.evaluate(`_scanLastAt=0;_scanBackAt=0;document.getElementById('scan-msg').textContent='-'`);
    await page.evaluate(`_onScanPayload('MMC-1-aaaa11')`);
    await expect(page.locator('#scan-msg')).toHaveText('-');
    // another code of the same booking (the number-free one): OK again, no Return button
    await page.evaluate(`_onScanPayload('MMC-aaaa11')`);
    await expect(page.locator('#scan-msg')).toContainText('checked in');
    await expect(page.locator('#scan-msg')).not.toContainText('already');
    await expect(page.locator('#scan-except button')).toHaveCount(0);
    // ten seconds on, the ordinary answer comes back (another desk's check-in looks the same)
    await page.evaluate(`_scanMine.clear();_scanOk=null;_scanLastAt=0`);
    await page.evaluate(`_onScanPayload('MMC-1-aaaa11')`);
    await expect(page.locator('#scan-msg')).toContainText('already');
    await expect(page.locator('#scan-except button')).toHaveCount(1);
  });

  test('F01 + S02: Keep scanning parks the camera behind the drawer, and the same ticket is let go as it comes back', async ({ page }) => {
    await boot(page);
    await openScanner(page);
    await expect(page.locator('#scan-video')).toHaveJSProperty('paused', false);
    expect(await gumCount(page)).toBe(1);
    await page.evaluate(`_onScanPayload('MMC-2-bbbb22')`); // owes: the check-in drawer opens
    await expect(page.locator('#checkin-modal [role="dialog"]')).toBeVisible();
    await expect(page.locator('#scan-modal')).toBeHidden();
    expect(await page.evaluate('!!_scanPark')).toBe(true); // the camera still runs, parked
    expect(await page.evaluate(`_scanPark.stream.getVideoTracks()[0].readyState`)).toBe('live');
    // the drawer confirmed: this device checked them in
    await page.evaluate(`_qGet('${B}').status='active';_ciAfterConfirm(_qGet('${B}'));closeCheckinModal()`);
    await expect(page.locator('#scan-video')).toHaveJSProperty('paused', false);
    expect(await gumCount(page)).toBe(1); // no new camera start
    expect(await page.evaluate('!!_scanPark')).toBe(false);
    await page.evaluate(`document.getElementById('scan-msg').textContent='-'`);
    await page.evaluate(`_onScanPayload('MMC-2-bbbb22')`); // still held up
    await expect(page.locator('#scan-msg')).toHaveText('-');
    await expect(page.locator('#scan-except button')).toHaveCount(0);
    // Close for good: the camera goes off
    await page.evaluate('closeScanModal()');
    expect(await live(page)).toBe('none');
    expect(await page.evaluate('!!_scanPark')).toBe(false);
  });

  test('S02: the parked camera stops when the drawer closes with no scanner to come back', async ({ page }) => {
    await boot(page);
    await openScanner(page);
    await expect(page.locator('#scan-video')).toHaveJSProperty('paused', false);
    await page.evaluate(`_onScanPayload('MMC-2-bbbb22')`);
    await expect(page.locator('#checkin-modal [role="dialog"]')).toBeVisible();
    const track = await page.evaluateHandle('_scanPark.stream.getVideoTracks()[0]');
    await page.evaluate(`_scanCont=false;closeCheckinModal()`);
    await expect.poll(() => track.evaluate((t: MediaStreamTrack) => t.readyState)).toBe('ended');
    await expect(page.locator('#scan-modal')).toBeHidden();
  });

  test('S03: the camera asks for 1280 wide, continuous focus and a little zoom', async ({ page }) => {
    await boot(page);
    await openScanner(page);
    await expect(page.locator('#scan-video')).toHaveJSProperty('paused', false);
    const k = (await page.evaluate('window.__gum[0]')) as { video: { width: { ideal: number }; facingMode: string } };
    expect(k.video.width.ideal).toBe(1280);
    expect(k.video.facingMode).toBe('environment');
    await expect.poll(() => page.evaluate('window.__applied')).toEqual([{ advanced: [{ focusMode: 'continuous', zoom: 1.5 }] }]);
  });

  test('S03: with no BarcodeDetector, the worker reads a real QR code in the guide square', async ({ page }) => {
    await boot(page, { noDetector: true, init: () => localStorage.setItem('cq_scan_check', '1') });
    await page.addScriptTag({ url: '/vendor/qrcode-generator-2.0.4.js' });
    await page.evaluate(`window.__qrText='MMC-1-aaaa11'`);
    await openScanner(page);
    await expect(page.locator('#scan-msg')).toContainText('Paid Amal', { timeout: 10000 });
    expect(await page.evaluate('!!(_scanW&&_scanW.w)')).toBe(true); // read off the page's thread
    expect(await page.evaluate('typeof window.jsQR')).toBe('undefined'); // jsQR never loaded on the page
  });

  test('F02: the reader that cannot load is said as such, with Try again that works once it can', async ({ page }) => {
    await boot(page, { noDetector: true });
    await page.route(/\/vendor\/jsqr/, (r) => r.abort());
    await page.evaluate(`_scanWBad=false;_scanW=null;_jsqrPromise=null`);
    await openScanner(page);
    await expect(page.locator('#scan-msg')).toContainText('Something went wrong on our side');
    await expect(page.locator('#scan-msg')).not.toContainText('camera');
    expect(await gumCount(page)).toBe(0); // the camera was never the problem
    await page.unroute(/\/vendor\/jsqr/);
    await page.locator('#scan-retry').click();
    await expect(page.locator('#scan-video')).toHaveJSProperty('paused', false);
    await expect(page.locator('#scan-retry')).toHaveCount(0);
  });

  test('F02: a camera that will not start has Try again too; the reader is in the offline shell', async ({ page, request }) => {
    await boot(page, { init: () => { (window as unknown as Record<string, string>).__gumFail = 'NotReadableError'; } });
    await openScanner(page);
    await expect(page.locator('#scan-msg')).toContainText('Could not start the camera');
    await page.evaluate(`window.__gumFail=''`);
    await page.locator('#scan-retry').click();
    await expect(page.locator('#scan-video')).toHaveJSProperty('paused', false);
    const sw = await (await request.get('/service-worker.js')).text();
    expect(sw).toContain("'./vendor/jsqr-1.4.0.min.js'");
    expect(sw).toContain("'./vendor/jsqr-worker-1.js'");
    expect(readFileSync('vendor/jsqr-worker-1.js', 'utf8')).toContain("importScripts('jsqr-1.4.0.min.js')");
  });

  test('F03: a camera ended in the background starts again, and one that wants a tap says so', async ({ page }) => {
    await boot(page);
    await openScanner(page);
    await expect(page.locator('#scan-video')).toHaveJSProperty('paused', false);
    expect(await gumCount(page)).toBe(1);
    await page.evaluate(`(()=>{const t=_scanTrack();t.stop();t.dispatchEvent(new Event('ended'));})()`);
    await expect.poll(() => gumCount(page)).toBe(2);
    await expect.poll(() => live(page)).toBe('live');
    // the next time, the browser wants a tap first
    await page.evaluate(`window.__gumFail='NotAllowedError';(()=>{const t=_scanTrack();t.stop();t.dispatchEvent(new Event('ended'));})()`);
    const paused = page.locator('#scan-paused');
    await expect(paused).toBeVisible();
    await expect(paused).toHaveText('Camera paused. Tap to resume.');
    await expect(page.locator('#scan-msg')).not.toContainText('denied');
    await page.evaluate(`window.__gumFail=''`);
    await paused.click();
    await expect(paused).toBeHidden();
    await expect.poll(() => live(page)).toBe('live');
  });

  test('S12: the Door camera comes back after the card\'s check-in, never opening the next rider', async ({ page }) => {
    await boot(page, { init: () => localStorage.setItem('cq_role', 'door') });
    await expect(page.locator('#door-page h1')).toHaveText('Door check-in');
    await page.locator('#zg-scan').click();
    await expect(page.locator('#scan-video')).toHaveJSProperty('paused', false);
    await page.evaluate(`_onScanPayload('MMC-1-aaaa11')`);
    await expect(page.locator('#scan-modal')).toBeHidden();
    expect(await page.evaluate('!!_scanPark')).toBe(true);
    const card = page.locator('#zg-card');
    await card.getByRole('button', { name: 'Check in' }).click();
    await expect(page.locator('#scan-modal .bkm-sbox')).toBeVisible();
    await expect(page.locator('#scan-video')).toHaveJSProperty('paused', false);
    expect(await gumCount(page)).toBe(1); // the same camera, kept running
    await expect(page.locator('#zg-card .zg-in')).toHaveCount(0);
    // the same ticket still held up: let go
    await page.evaluate(`_onScanPayload('MMC-1-aaaa11')`);
    await expect(page.locator('#scan-modal .bkm-sbox')).toBeVisible();
  });
});
