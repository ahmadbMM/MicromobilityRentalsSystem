import { test, expect, type Page } from '@playwright/test';
import { stubSupabase, unlockStaff, waitForSb } from './helpers/supabase';

// Where a scan goes (scanning round, 2026-12-22, package scan-route):
//  F04 no silent scans: the scanner's say takes a kind; a duplicate on Scan several is amber; an Express run that throws is said;
//      a Petromin scan before the registrations load says it waits, and a load that fails is said;
//  S05 a scanner gun on any staff screen: a fast burst ending in Enter outside a text field is a scanned code, on an Arabic
//      layout too, and its letters never fire the desk's shortcuts; a lone key still does; the search box keeps its own path;
//  S06 a badge (bike, locker, store) code read with Keep scanning on opens its sheet and the scanner comes back with its tally;
//  the volunteers' box takes a live ticket code whole.
// Invented riders only. Sessions dated today in KSA: the scanner takes today's tickets only.
const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Riyadh' });
const slots = JSON.stringify({ _time: '00:00 - 23:59', _total: 40 });
const sessions = [{ id: 's0', day: 'Friday', session_date: today, capacity: 40, status: 'open', created_at: 1, bike_slots: slots }];
const row = (id: string, qn: number, name: string, extra: Record<string, unknown> = {}): Record<string, unknown> => ({
  id, session_id: 's0', session_day: 'Friday', session_date: today, queue_num: qn, name, phone: `05500000${qn}0`, customer_id: null,
  group_id: null, status: 'waiting', paid: true, price: 30, walk_in: true, type_preference: 'Hybrid', registered_at: '2026-01-01T10:00:00Z',
  height: 175, waiver_version: '2026-10-01', waiver_at: `${today}T06:00:00Z`, ...extra,
});
const A = 'aaaa1111-0000-4000-8000-000000000001', B = 'bbbb2222-0000-4000-8000-000000000002';

async function boot(page: Page) {
  await stubSupabase(page, {
    sessions, bikes: [], queue_entries: [row(A, 1, 'Paid Amal'), row(B, 2, 'Paid Badr')],
    'rpc:staff_id_badge_lookup': { found: false },
  });
  await unlockStaff(page);
  await page.addInitScript(() => {
    // no camera in headless Chromium: a blank canvas stands in
    navigator.mediaDevices.getUserMedia = async () => { const c = document.createElement('canvas'); c.width = 64; c.height = 64; return c.captureStream(5); };
  });
  await page.goto('/');
  await waitForSb(page);
  await page.waitForFunction('S.dataLoaded===true');
  await page.evaluate(`S.staffTab='queue';renderStaffQueue()`);
}
const openScanner = (page: Page) => page.evaluate('openScanModal()');
const banner = (page: Page) => page.locator('#scan-banner');
// A scanner gun's burst: every key a few ms apart, then Enter. The page's own focus, outside any text field.
async function gun(page: Page, keys: { key: string; code: string; shiftKey?: boolean }[]) {
  await page.evaluate((ks) => {
    const tg = document.activeElement && document.activeElement !== document.body ? document.activeElement : document.body;
    let i = 0;
    const send = () => {
      const k = ks[i++];
      tg.dispatchEvent(new KeyboardEvent('keydown', { ...k, bubbles: true, cancelable: true }));
      if (i < ks.length) setTimeout(send, 4);
    };
    send();
  }, [...keys, { key: 'Enter', code: 'Enter' }]);
}
const latin = (s: string) => [...s].map((c) => ({
  key: c, shiftKey: /[A-Z]/.test(c),
  code: /[a-z]/i.test(c) ? 'Key' + c.toUpperCase() : /\d/.test(c) ? 'Digit' + c : c === '-' ? 'Minus' : c === '.' ? 'Period' : 'Unidentified',
}));

test.describe('@staff:scan where a scan goes', () => {
  test('F04: the say takes a kind, and the colours older callers pass still give their banner', async ({ page }) => {
    await boot(page);
    await openScanner(page);
    for (const [arg, cls] of [['warn', 'scan-bn-warn'], ['err', 'scan-bn-err'], ['#ffb347', 'scan-bn-warn'], ['var(--red)', 'scan-bn-err'], ['wait', 'scan-bn-wait']]) {
      await page.evaluate((a) => (window as unknown as { _scanSayer: () => (m: string, k: string) => void })._scanSayer()('said', a), arg);
      await expect(banner(page)).toHaveClass(new RegExp(cls));
    }
  });

  test('F04: a ticket already on the Scan several list gets the amber banner', async ({ page }) => {
    await boot(page);
    await page.evaluate('_scanMulti=true');
    await openScanner(page);
    await page.evaluate(`_onScanPayload('MMC-1-aaaa1111')`);
    await expect(banner(page)).toHaveClass(/scan-bn-ok/);
    await page.evaluate(`_scanLastTxt='';_onScanPayload('MMC-1-aaaa1111')`);
    await expect(banner(page)).toHaveClass(/scan-bn-warn/);
    await expect(banner(page)).toContainText('already on the list');
  });

  test('F04: an Express run that throws is said in red', async ({ page }) => {
    await boot(page);
    await page.evaluate('_scanExpress=true;_expressRun=async()=>{throw new Error("boom")}');
    await openScanner(page);
    await page.evaluate(`_onScanPayload('MMC-1-aaaa1111')`);
    await expect(banner(page)).toHaveClass(/scan-bn-err/);
    await expect(banner(page)).toContainText('Could not check in');
  });

  test('F04: a Petromin scan before the registrations load waits on a banner, and a failed load is said', async ({ page }) => {
    await boot(page);
    await page.evaluate('S.ridersLoaded=false;loadRiders=()=>new Promise(r=>setTimeout(r,600))');
    await openScanner(page);
    await page.evaluate(`_onScanPayload('MMP-PM-001')`);
    await expect(banner(page)).toHaveClass(/scan-bn-wait/);
    await expect(banner(page)).toContainText('Getting the registrations');
    await expect(banner(page)).toHaveClass(/scan-bn-err/);
    await expect(banner(page)).toContainText('Could not load registrations');
  });

  test('S05: a gun burst outside a text field opens the check-in, and its letters fire no shortcut', async ({ page }) => {
    await boot(page);
    await page.evaluate('document.activeElement&&document.activeElement.blur&&document.activeElement.blur()');
    await gun(page, latin('MMC-1-aaaa1111')); // "a" alone is Analytics
    await expect.poll(() => page.evaluate('S._ciId')).toBe(A);
    await page.waitForTimeout(150);
    expect(await page.evaluate('S.staffTab')).toBe('queue');
  });

  test('S05: on an Arabic layout the key places give the Latin code back', async ({ page }) => {
    await boot(page);
    const ar: Record<string, string> = { b: 'لا', a: 'ش', M: '’', C: '}' };
    const keys = latin('MMC-2-bbbb2222').map((k) => ({ ...k, key: ar[k.key] ?? k.key }));
    await gun(page, keys);
    await expect.poll(() => page.evaluate('S._ciId')).toBe(B);
  });

  test('S05: a lone key is still a shortcut, and the search box keeps its own Enter', async ({ page }) => {
    await boot(page);
    await page.keyboard.press('s');
    await expect.poll(() => page.evaluate('S.staffTab')).toBe('sessions');
    await page.evaluate(`setStaffTab('queue')`);
    const box = page.locator('#sf-search-input');
    await box.click();
    await box.pressSequentially('MMC-2-bbbb2222', { delay: 3 });
    await expect(box).toHaveValue('MMC-2-bbbb2222'); // typed into the box, not taken by the page
    await box.press('Enter');
    await expect.poll(() => page.evaluate('S._ciId')).toBe(B);
  });

  test('S06: a badge read with Keep scanning on opens its card, and the scanner comes back with its tally', async ({ page }) => {
    await boot(page);
    await page.evaluate('_scanCont=true');
    await openScanner(page);
    await page.evaluate('_scanCount=3');
    await page.evaluate(`_onScanPayload('https://staff.example/?id=abcdefghjkmn')`);
    await expect(page.locator('#ibg-close')).toBeVisible();
    expect(await page.evaluate('_scanIsOpen()')).toBe(false);
    await page.click('#ibg-close');
    await expect.poll(() => page.evaluate('_scanIsOpen()')).toBe(true);
    expect(await page.evaluate('_scanCount')).toBe(3);
  });

  test('S06: with Keep scanning off the card closes to the page, as before', async ({ page }) => {
    await boot(page);
    await page.evaluate('_scanCont=false');
    await openScanner(page);
    await page.evaluate(`_onScanPayload('https://staff.example/?id=abcdefghjkmn')`);
    await expect(page.locator('#ibg-close')).toBeVisible();
    await page.click('#ibg-close');
    await page.waitForTimeout(1500);
    expect(await page.evaluate('_scanIsOpen()')).toBe(false);
  });
});

test.describe('the volunteers\' box', () => {
  test('a live ticket code typed by a gun fits the box and is searched by its ref', async ({ page }) => {
    const sent: Record<string, unknown>[] = [];
    await stubSupabase(page, {});
    await unlockStaff(page);
    await page.addInitScript(() => { localStorage.setItem('cq_role', 'volunteer'); });
    await page.route(/\/rest\/v1\/rpc\/staff_volunteer_find/, (route) => { sent.push(route.request().postDataJSON()); return route.fulfill({ json: [] }); });
    await page.goto('/');
    await waitForSb(page);
    const code = 'MMC-12-abc123xy.1a2b3c.0f1e2d3c';
    await page.fill('#vol-q', code);
    await expect(page.locator('#vol-q')).toHaveValue(code);
    await page.press('#vol-q', 'Enter');
    await expect.poll(() => sent.length).toBeGreaterThan(0);
    expect(sent[0]).toMatchObject({ p_ref: 'abc123xy', p_ref_num: 12 });
  });
});
